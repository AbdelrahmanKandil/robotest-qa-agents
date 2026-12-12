#!/usr/bin/env node
// Checks the generated files against each vendor's documented contract, and where a
// real CLI is installed, against the CLI's own loader.
//
//   node tools/verify.mjs          schema checks (+ CLI checks when the CLI is on PATH)
//   node tools/verify.mjs --no-cli schema checks only
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseFrontmatter, read, parseJsonFile, loadSource, repoRoot } from './lib.mjs';
import { syncBadges } from './badges.mjs';
import { checkClaims, checkStatedNumbers } from './claims.mjs';
import { checkReservedNames } from './check-names.mjs';

const root = repoRoot(import.meta.url);
const config = parseJsonFile(join(root, 'qa.config.json'));
const useCli = !process.argv.includes('--no-cli');
const rows = [];
const problems = [];
const ok = (tool, check, detail) => rows.push({ tool, check, status: 'pass', detail });
const bad = (tool, check, detail) => { rows.push({ tool, check, status: 'FAIL', detail }); problems.push(`${tool}: ${check} - ${detail}`); };
const skip = (tool, check, detail) => rows.push({ tool, check, status: 'skip', detail });

const { agents: emitted } = loadSource(root, config);
const names = emitted.map((a) => a.name);
const srcBody = Object.fromEntries(emitted.map((a) => [a.name, a.body.trim()]));
const srcRole = Object.fromEntries(emitted.map((a) => [a.name, a.role]));

const has = (cmd) => {
  try { execFileSync('sh', ['-c', `command -v ${cmd}`], { stdio: 'ignore' }); return true; } catch { return false; }
};

// ---------- claude ----------
if (config.targets.includes('claude')) {
  const dir = join(root, '.claude/agents');
  const allowed = new Set(['Read', 'Grep', 'Glob', 'Edit', 'Write', 'Bash', 'WebFetch', 'WebSearch', 'Task', 'Skill']);
  const models = new Set(['haiku', 'sonnet', 'opus', 'fable', 'inherit']);
  for (const n of names) {
    const f = join(dir, `${n}.md`);
    if (!existsSync(f)) { bad('claude', n, 'missing file'); continue; }
    const { data, body } = parseFrontmatter(read(f), f);
    if (data.name !== n) bad('claude', n, `name field is ${data.name}`);
    if (!data.description || data.description.length > 400) bad('claude', n, 'description missing or over 400 chars');
    const tools = Array.isArray(data.tools) ? data.tools : [];
    const unknown = tools.filter((t) => !allowed.has(t));
    if (unknown.length) bad('claude', n, `unknown tools ${unknown.join(',')}`);
    if (!models.has(data.model)) bad('claude', n, `model ${data.model} not in ${[...models].join('|')}`);
    for (const s of data.skills ?? []) if (!existsSync(join(root, '.claude/skills', s, 'SKILL.md'))) bad('claude', n, `preloaded skill ${s} missing`);
    if (body.trim() !== srcBody[n]) bad('claude', n, 'prompt body drifted from src');
  }
  ok('claude', 'schema', `${names.length} agents, frontmatter fields valid`);
  if (useCli && has('claude')) {
    for (const target of ['.claude/agents', '.claude/skills']) {
      try {
        const out = execFileSync('claude', ['plugin', 'validate', join(root, target), '--json'], { encoding: 'utf8', timeout: 60000 });
        const res = JSON.parse(out);
        res.success ? ok('claude', `cli: plugin validate ${target}`, 'success') : bad('claude', `cli: ${target}`, JSON.stringify(res.contents));
      } catch (e) { bad('claude', `cli: ${target}`, (e.stdout || e.message).toString().slice(0, 300)); }
    }
  } else skip('claude', 'cli: plugin validate', 'claude not on PATH');
}

// ---------- codex ----------
if (config.targets.includes('codex')) {
  const dir = join(root, '.codex/agents');
  for (const n of names) {
    const f = join(dir, `${n}.toml`);
    if (!existsSync(f)) { bad('codex', n, 'missing file'); continue; }
    const text = read(f);
    for (const key of ['name', 'description', 'developer_instructions']) {
      if (!new RegExp(`^${key} = `, 'm').test(text)) bad('codex', n, `missing required field ${key}`);
    }
    if (!/^name = "[a-z0-9_]+"$/m.test(text)) bad('codex', n, 'name must be a bare lowercase identifier');
    if (!text.includes("developer_instructions = '''")) bad('codex', n, 'instructions must be a literal multiline string');
  }
  ok('codex', 'schema', `${names.length} agents, required fields present`);
  // Independent TOML parse when python's tomli is available.
  let parsed = null;
  try {
    const out = execFileSync('python3', ['-c', 'import json,sys,tomli;print(json.dumps(tomli.load(open(sys.argv[1],"rb"))))', join(dir, `${names[0]}.toml`)], { encoding: 'utf8', timeout: 20000 });
    parsed = JSON.parse(out);
  } catch { /* optional */ }
  if (parsed) {
    const same = names.every((n) => {
      try {
        const out = execFileSync('python3', ['-c', 'import json,sys,tomli;print(json.dumps(tomli.load(open(sys.argv[1],"rb"))))', join(dir, `${n}.toml`)], { encoding: 'utf8', timeout: 20000 });
        const t = JSON.parse(out);
        return t.name && t.description && t.developer_instructions.trim() === srcBody[n];
      } catch { return false; }
    });
    same ? ok('codex', 'toml parse', 'every file parses as TOML and instructions match src')
         : bad('codex', 'toml parse', 'a file failed to parse or drifted');
  } else skip('codex', 'toml parse', 'python tomli not installed (pip install --user tomli)');
  if (useCli && has('codex')) {
    try {
      const out = execFileSync('codex', ['debug', 'prompt-input', 'verify'], { encoding: 'utf8', timeout: 60000 });
      const loaded = out.includes('# QA squad: operating rules') || out.includes('QA squad: operating rules');
      loaded ? ok('codex', 'cli: AGENTS.md loaded', 'AGENTS.md appears in the model-visible prompt')
             : bad('codex', 'cli: AGENTS.md loaded', 'AGENTS.md not found in codex debug prompt-input');
      const missing = names.filter((n) => !out.includes(n));
      missing.length ? bad('codex', 'cli: agent table', `missing ${missing.join(',')}`)
                     : ok('codex', 'cli: agent table', 'all agents listed in AGENTS.md');
    } catch (e) { bad('codex', 'cli: debug prompt-input', (e.stdout || e.message).toString().slice(0, 200)); }
  } else skip('codex', 'cli: AGENTS.md loaded', 'codex not on PATH');
}

// ---------- opencode ----------
if (config.targets.includes('opencode')) {
  const dir = join(root, '.opencode/agents');
  const actions = new Set(['edit', 'shell', 'subagent', 'webfetch', 'write']);
  for (const n of names) {
    const f = join(dir, `${n}.md`);
    if (!existsSync(f)) { bad('opencode', n, 'missing file'); continue; }
    const { data } = parseFrontmatter(read(f), f);
    if (!data.description) bad('opencode', n, 'missing description');
    if (!['primary', 'subagent', 'all'].includes(data.mode)) bad('opencode', n, `mode ${data.mode}`);
    if ((data.mode === 'primary') !== (srcRole[n] === 'primary')) bad('opencode', n, 'mode does not match role');
  }
  ok('opencode', 'schema', `${names.length} agents, mode matches role`);
  if (useCli && has('opencode')) {
    try {
      const out = execFileSync('opencode', ['agent', 'list'], { encoding: 'utf8', timeout: 60000 });
      const missing = names.filter((n) => !new RegExp(`^${n} \\((primary|subagent|all)\\)$`, 'm').test(out));
      missing.length ? bad('opencode', 'cli: agent list', `not loaded: ${missing.join(',')}`)
                     : ok('opencode', 'cli: agent list', 'all agents loaded by the CLI');
      const wrong = names.filter((n) => !new RegExp(`^${n} \\(${srcRole[n] === 'primary' ? 'primary' : 'subagent'}\\)$`, 'm').test(out));
      if (wrong.length) bad('opencode', 'cli: agent mode', `wrong mode: ${wrong.join(',')}`);
    } catch (e) { bad('opencode', 'cli: agent list', (e.stdout || e.message).toString().slice(0, 200)); }
  } else skip('opencode', 'cli: agent list', 'opencode not on PATH');
}

// ---------- cursor ----------
if (config.targets.includes('cursor')) {
  for (const n of names) {
    const f = join(root, '.cursor/agents', `${n}.md`);
    if (!existsSync(f)) { bad('cursor', n, 'missing file'); continue; }
    const { data, body } = parseFrontmatter(read(f), f);
    if (data.name !== n) bad('cursor', n, `name field is ${data.name}`);
    if (!data.description) bad('cursor', n, 'missing description');
    if (data.model !== 'inherit') bad('cursor', n, `model must be inherit, got ${data.model}`);
    if (!['true', 'false'].includes(String(data.readonly))) bad('cursor', n, 'readonly must be true or false');
    if (body.trim() !== srcBody[n]) bad('cursor', n, 'prompt body drifted from src');
  }
  ok('cursor', 'schema', `${names.length} agents, frontmatter fields valid`);
  skip('cursor', 'cli: loader', 'no offline CLI validator for .cursor/agents (Cursor CLI loads it at run time)');
}

// ---------- antigravity ----------
if (config.targets.includes('antigravity')) {
  const tools = new Set(['view_file', 'grep_search', 'find_by_name', 'edit_file', 'run_command', 'search_web', 'read_url', 'define_subagent']);
  for (const n of names) {
    const f = join(root, '.agents/agents', `${n}.md`);
    if (!existsSync(f)) { bad('antigravity', n, 'missing file'); continue; }
    const { data, body } = parseFrontmatter(read(f), f);
    if (data.name !== n) bad('antigravity', n, `name field is ${data.name}`);
    if (!['pro', 'flash'].includes(data.model)) bad('antigravity', n, `model ${data.model}`);
    if (String(data.mainAgent) !== String(srcRole[n] === 'primary')) bad('antigravity', n, 'mainAgent does not match role');
    const t = Array.isArray(data.tools) ? data.tools : [];
    const unknown = t.filter((x) => !tools.has(x));
    if (unknown.length) bad('antigravity', n, `unknown tools ${unknown.join(',')}`);
    if (body.trim() !== srcBody[n]) bad('antigravity', n, 'prompt body drifted from src');
  }
  ok('antigravity', 'schema', `${names.length} agents, frontmatter fields valid`);
  skip('antigravity', 'cli: loader', 'Antigravity CLI not installed here; checked against the documented schema only');
}

// ---------- parity across targets ----------
for (const n of names) {
  const bodies = ['claude', 'cursor', 'antigravity', 'opencode']
    .map((t) => join(root, `.${t === 'antigravity' ? 'agents' : t}/agents`, `${n}.md`))
    .filter((f) => existsSync(f))
    .map((f) => parseFrontmatter(read(f), f).body.trim());
  if (new Set(bodies).size > 1) bad('parity', n, 'prompt body differs between targets');
}
ok('parity', 'one source', `${names.length} agents identical across ${config.targets.length} targets`);

for (const skillDir of readdirSync(join(root, 'src/skills'))) {
  const a = join(root, '.claude/skills', skillDir, 'SKILL.md');
  const b = join(root, '.agents/skills', skillDir, 'SKILL.md');
  if (!existsSync(a) || !existsSync(b) || read(a) !== read(b)) bad('parity', skillDir, 'skill copies differ');
}
ok('parity', 'skills', 'claude and .agents copies identical');

// ---------- the contract every agent carries ----------
// The contract is what stops a prompt from quietly dropping a phase. It is prose, so the only
// mechanical check is that every agent still declares all seven fields.
{
  const fields = ['Prompt parameters', 'Mandatory phases', 'Conditional phases', 'Minimal prompt', 'Mutation boundary', 'Terminal outcomes', 'Output'];
  const offenders = [];
  for (const agent of emitted) {
    const block = /## Contract\n([\s\S]*?)(?:\n## |$)/.exec(agent.body);
    if (!block) { offenders.push(`${agent.name}: no ## Contract section`); continue; }
    for (const field of fields) {
      if (!new RegExp(`\\*\\*${field}:\\*\\*`).test(block[1])) offenders.push(`${agent.name}: contract is missing "${field}"`);
    }
    if (!/Prompt text can narrow this run/.test(block[1])) offenders.push(`${agent.name}: contract does not say that a prompt cannot remove a phase`);
  }
  offenders.length
    ? offenders.forEach((o) => bad('repo', 'agent contract', o))
    : ok('repo', 'agent contract', `${emitted.length} agents declare phases, a mutation boundary and terminal outcomes`);
}

// ---------- numbers stated in prose ----------
// A spelled-out count is the one nothing derives. "Learn the squad in five steps" sat beside a
// sidebar of seven; "the five commands" was true of nothing. The phrasings that claim a whole
// list are checked against the tree.
{
  const stated = checkStatedNumbers(root, config);
  const declared = checkClaims(root);
  const problems = [...stated.problems, ...declared.problems];
  problems.length
    ? problems.forEach((p) => bad('repo', 'stated numbers', p))
    : ok('repo', 'stated numbers', stated.lists.map((l) => `${l.count} ${l.label.split(' ')[0]}`).join(', ') + ', and every stated count agrees');
}

// ---------- names we do not use ----------
{
  const names = checkReservedNames(root);
  names.problems.length
    ? names.problems.forEach((p) => bad('repo', 'reserved names', p))
    : ok('repo', 'reserved names', `${names.terms} names and phrases from the framework this repo was built after, none of them in ${names.files} files`);
}

// ---------- images a reader actually sees ----------
// GitHub renders an SVG referenced from markdown, and does not render one inside a raw HTML
// <img>: that is why the hero at the top of the README showed a broken box. Every image the
// README and the docs point at has to exist, and no HTML image may be an SVG.
{
  const { readdirSync } = await import('node:fs');
  const files = ['README.md', ...readdirSync(join(root, 'content')).filter((f) => f.endsWith('.md')).map((f) => `content/${f}`)];
  const offenders = [];
  for (const file of files) {
    const text = read(file, join(root, file));
    const refs = [
      ...[...text.matchAll(/!\[[^\]]*\]\(([^)\s]+)/g)].map((m) => ({ src: m[1], html: false })),
      ...[...text.matchAll(/<img[^>]*\ssrc="([^"]+)"/g)].map((m) => ({ src: m[1], html: true })),
      ...[...text.matchAll(/<source[^>]*\ssrcset="([^"]+)"/g)].map((m) => ({ src: m[1], html: true })),
    ];
    for (const { src, html } of refs) {
      if (/^https?:/.test(src)) continue;
      if (!existsSync(join(root, dirname(file), src))) { offenders.push(`${file}: ${src} does not exist`); continue; }
      if (html && src.endsWith('.svg')) offenders.push(`${file}: ${src} is an SVG inside HTML, which GitHub will not render`);
    }
  }
  offenders.length
    ? offenders.forEach((o) => bad('repo', 'images', o))
    : ok('repo', 'images', 'every image the README and docs point at exists, and none is an SVG inside HTML');
}

// ---------- brand rasters are all registered and all present ----------
// Every PNG here is generated from an SVG by `npm run brand:png`, which needs a browser and is
// therefore run by hand and committed. The registry in sizes.json is the contract: a raster
// nobody listed, or a listed raster that is missing, fails.
{
  const dir = join(root, 'assets/brand');
  const registry = JSON.parse(read(join(dir, 'sizes.json'))).sizes.map((s) => s.file);
  const present = readdirSync(dir).filter((f) => f.endsWith('.png'));
  const offenders = [
    ...registry.filter((f) => !existsSync(join(dir, f))).map((f) => `${f} is listed in sizes.json and missing`),
    ...present.filter((f) => !registry.includes(f)).map((f) => `${f} is in assets/brand and not in sizes.json`),
  ];
  offenders.length
    ? offenders.forEach((o) => bad('repo', 'brand rasters', o))
    : ok('repo', 'brand rasters', `${present.length} PNGs, every one generated from an SVG and registered in sizes.json`);
}

// ---------- the site fonts are present, declared and published ----------
// The site has to render with no network, so both pixel faces are self-hosted. A font that
// quietly disappears falls back to the system sans and the design stops being the design, and
// no other check would notice.
{
  const dir = join(root, 'tools/site/fonts');
  const wanted = ['press-start-2p.woff2', 'vt323.woff2'];
  const css = read(join(root, 'tools/site/site.css'));
  const noticesFile = join(root, 'THIRD_PARTY_NOTICES.md');
  const notices = existsSync(noticesFile) ? read(noticesFile) : '';
  const offenders = [];
  for (const f of wanted) {
    if (!existsSync(join(dir, f))) offenders.push(`${f} is missing from tools/site/fonts`);
    if (!css.includes(`fonts/${f}`)) offenders.push(`${f} is not declared in tools/site/site.css`);
    if (!existsSync(join(root, 'docs/assets/fonts', f))) offenders.push(`${f} did not reach docs/assets/fonts`);
    if (!notices.includes(f)) offenders.push(`${f} has no entry in THIRD_PARTY_NOTICES.md`);
  }
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.woff2') && !wanted.includes(n))) {
    offenders.push(`${f} is in tools/site/fonts and no check covers it`);
  }
  const licences = readdirSync(dir).filter((n) => /^OFL-.*\.txt$/.test(n));
  if (licences.length !== wanted.length) offenders.push(`${licences.length} licence files for ${wanted.length} fonts`);
  offenders.length
    ? offenders.forEach((o) => bad('repo', 'site fonts', o))
    : ok('repo', 'site fonts', `${wanted.length} woff2 faces, declared in the stylesheet, published to docs/assets/fonts, each with its OFL text and an entry in THIRD_PARTY_NOTICES.md`);
}

// ---------- README badges ----------
{
  const b = syncBadges(root, config, { check: true });
  if (b.problems.length) bad('repo', 'readme badges', b.problems[0]);
  else if (b.notes.length) skip('repo', 'readme badges', b.notes[0]);
  else ok('repo', 'readme badges', `ci + licence + node ${b.nodeFloor}+ + ${b.deps} dependencies, urls well formed, in sync`);
}

// ---------- report ----------
const width = Math.max(...rows.map((r) => r.tool.length));
for (const r of rows) {
  const mark = r.status === 'pass' ? 'PASS' : r.status === 'skip' ? 'SKIP' : 'FAIL';
  console.log(`${mark}  ${r.tool.padEnd(width)}  ${r.check.padEnd(34)}  ${r.detail}`);
}
console.log(`\n${rows.filter((r) => r.status === 'pass').length} passed, ${rows.filter((r) => r.status === 'skip').length} skipped, ${problems.length} failed`);
if (problems.length) {
  console.error('\n' + problems.join('\n'));
  process.exit(1);
}
