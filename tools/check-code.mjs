#!/usr/bin/env node
// The mechanical half of content/20-code-standard.md: the rules a program can check, so a
// reviewer can spend their attention on the rules a program cannot.
//
//   node tools/check-code.mjs
//
// Every rule here exists because something in this repo broke it once. The entry-guard rule
// is the clearest: `import.meta.url === `file://${...}`` is always true on Linux, so importing
// tools/badges.mjs re-ran its command line inside build and verify.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { repoRoot } from './lib.mjs';

const root = repoRoot(import.meta.url);
const AREAS = ['harness', 'tools', 'pocket', 'tests'];
const LINE_CAP = 400;

const problems = [];
const rows = [];
const fail = (rule, detail) => { problems.push(`${rule}: ${detail}`); rows.push({ rule, status: 'FAIL', detail }); };
const pass = (rule, detail) => rows.push({ rule, status: 'pass', detail });

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === '.git') continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (entry.endsWith('.mjs')) out.push(full);
  }
  return out;
}

const files = AREAS.flatMap((area) => walk(join(root, area)));
const rel = (file) => relative(root, file).split('\\').join('/');
const source = Object.fromEntries(files.map((f) => [rel(f), readFileSync(f, 'utf8')]));
const imports = (text) => [...text.matchAll(/^import\s[^'"]*from\s+['"]([^'"]+)['"]/gm)].map((m) => m[1]);

// A comment that names a pattern is documentation, not a violation, so the text rules run on
// the code with its comments removed.
const code = (text) => text
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .split('\n').map((line) => (/^\s*\/\//.test(line) ? '' : line)).join('\n');

// ---------- every file parses ----------
{
  const broken = [];
  for (const file of files) {
    try { execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' }); }
    catch (err) { broken.push(`${rel(file)}: ${String(err.stderr ?? err.message).split('\n')[0]}`); }
  }
  broken.length ? broken.forEach((b) => fail('parses', b)) : pass('parses', `${files.length} modules parse as ESM`);
}

// ---------- entry guards ----------
{
  // `import.meta.url === `file://${fileURLToPath(import.meta.url)}`` compares a URL to a
  // hand-built string. It is true on Linux, so the guard never guards anything.
  const offenders = Object.entries(source).filter(([, text]) => /import\.meta\.url\s*===\s*`file:\/\/\$\{/.test(code(text)));
  offenders.length
    ? offenders.forEach(([f]) => fail('entry guard', `${f}: compares import.meta.url to a hand-built file:// string, which is always true. Use isEntry() from tools/lib.mjs`))
    : pass('entry guard', 'no hand-built file:// comparisons; entry scripts use isEntry()');
}

// ---------- libraries stay quiet ----------
{
  const offenders = Object.entries(source)
    .filter(([f]) => f.startsWith('harness/lib/'))
    .flatMap(([f, text]) => {
      const hits = [];
      if (/console\.(log|error|warn|info)\s*\(/.test(code(text))) hits.push(`${f}: prints`);
      if (/process\.exit\s*\(/.test(code(text))) hits.push(`${f}: exits the process`);
      return hits;
    });
  offenders.length
    ? offenders.forEach((o) => fail('quiet library', `${o}. harness/lib returns data or throws; the CLI prints and sets the exit code`))
    : pass('quiet library', 'harness/lib never prints and never exits');
}

// ---------- boundaries ----------
const BOUNDARY = [
  { from: /^harness\/lib\//, to: [/^harness\/lib\//] },
  { from: /^harness\//, to: [/^harness\//] },
  { from: /^tools\//, to: [/^tools\//, /^harness\/lib\//] },
  { from: /^pocket\//, to: [/^pocket\//] },
  { from: /^tests\//, to: [/./] },
];
{
  const offenders = [];
  for (const [file, text] of Object.entries(source)) {
    const rule = BOUNDARY.find((b) => b.from.test(file));
    if (!rule) continue;
    for (const spec of imports(text)) {
      if (!spec.startsWith('.')) continue; // node: built-ins and nothing else may be bare
      const target = rel(resolve(dirname(join(root, file)), spec));
      if (!rule.to.some((allowed) => allowed.test(target))) offenders.push(`${file}: imports ${target}`);
      if (!existsSync(join(root, target))) offenders.push(`${file}: imports ${target}, which does not exist`);
    }
  }
  offenders.length
    ? offenders.forEach((o) => fail('boundaries', o))
    : pass('boundaries', 'harness/lib depends on nothing above it, tools may read harness/lib, pocket stands alone');
}

// ---------- no cycles ----------
{
  const graph = {};
  for (const [file, text] of Object.entries(source)) {
    graph[file] = imports(text).filter((s) => s.startsWith('.')).map((s) => rel(resolve(dirname(join(root, file)), s)));
  }
  const state = {};
  const cycles = [];
  const visit = (node, trail) => {
    if (state[node] === 'done') return;
    if (state[node] === 'open') { cycles.push([...trail.slice(trail.indexOf(node)), node].join(' -> ')); return; }
    state[node] = 'open';
    for (const next of graph[node] ?? []) if (graph[next]) visit(next, [...trail, node]);
    state[node] = 'done';
  };
  for (const node of Object.keys(graph)) visit(node, []);
  cycles.length
    ? cycles.forEach((c) => fail('no cycles', c))
    : pass('no cycles', `${Object.keys(graph).length} modules, no import loop`);
}

// ---------- ESM only ----------
{
  const offenders = Object.entries(source)
    .filter(([, text]) => /\brequire\s*\(/.test(code(text)) && !/createRequire\s*\(/.test(code(text)))
    .map(([f]) => `${f}: calls require without createRequire`);
  offenders.length
    ? offenders.forEach((o) => fail('esm only', o))
    : pass('esm only', 'require appears only behind createRequire, for the one optional dependency');
}

// ---------- zero dependencies ----------
{
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const deps = Object.keys(pkg.dependencies ?? {}).length + Object.keys(pkg.devDependencies ?? {}).length;
  deps === 0
    ? pass('no dependencies', 'package.json declares none; Node built-ins only')
    : fail('no dependencies', `package.json declares ${deps}: ${Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).join(', ')}`);
}

// ---------- one file, one job ----------
{
  const long = files
    .map((f) => ({ file: rel(f), lines: readFileSync(f, 'utf8').split('\n').length }))
    .filter((f) => f.lines > LINE_CAP);
  long.length
    ? long.forEach((f) => fail('file size', `${f.file}: ${f.lines} lines, over the ${LINE_CAP} line cap. Split it, or add the reason to content/20-code-standard.md`))
    : pass('file size', `every module is under ${LINE_CAP} lines`);
}

// ---------- a score never reads the clock ----------
{
  const offenders = ['harness/lib/score.mjs', 'harness/lib/audit.mjs', 'harness/lib/verdict.mjs']
    .filter((f) => source[f] && /Date\.now\(|new Date\(/.test(source[f]));
  offenders.length
    ? offenders.forEach((f) => fail('deterministic score', `${f}: reads the clock, so the same inputs can score differently`))
    : pass('deterministic score', 'the score, the verdict and the handoff parse are computed from their inputs only');
}

// ---------- report ----------
const width = Math.max(...rows.map((r) => r.rule.length));
for (const r of rows) console.log(`${r.status === 'pass' ? 'PASS' : 'FAIL'}  ${r.rule.padEnd(width)}  ${r.detail}`);
console.log(`\n${rows.filter((r) => r.status === 'pass').length} passed, ${problems.length} failed`);
if (problems.length) {
  console.error('\n' + problems.join('\n'));
  process.exit(1);
}
