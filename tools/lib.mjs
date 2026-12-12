// Small shared helpers: frontmatter parsing, file walking, hashing.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Where the repo is, resolved from the calling module's own URL. One helper, so every tool
// agrees on the answer and a moved file cannot change what it means.
export function repoRoot(moduleUrl) {
  return join(dirname(fileURLToPath(moduleUrl)), '..');
}

// True only when this module is the file node was asked to run. The usual short form,
// `import.meta.url === `file://${fileURLToPath(import.meta.url)}``, is always true on Linux,
// which turns an import into a side effect: the importing tool re-runs this one's CLI.
export function isEntry(moduleUrl) {
  const entry = process.argv[1];
  return Boolean(entry) && resolve(entry) === fileURLToPath(moduleUrl);
}

// Parses the YAML subset this repo uses: `key: value`, `key: [a, b]`, `key:` + list.
// Anything else is a build error, on purpose: a typo in frontmatter should fail loudly
// here rather than be silently ignored by one of the five tools.
export function parseFrontmatter(text, file = '<memory>') {
  if (!text.startsWith('---\n')) {
    throw new Error(`${file}: frontmatter must start on line 1 with ---`);
  }
  const end = text.indexOf('\n---\n', 3);
  if (end === -1) throw new Error(`${file}: frontmatter is not closed with ---`);
  const raw = text.slice(4, end);
  const body = text.slice(end + 5);
  const data = {};
  let lastKey = null;
  for (const line of raw.split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (/^\s+-\s+/.test(line)) {
      if (!lastKey || !Array.isArray(data[lastKey])) {
        throw new Error(`${file}: list item without a list key: ${line}`);
      }
      data[lastKey].push(line.replace(/^\s+-\s+/, '').trim());
      continue;
    }
    if (/^\s+/.test(line)) continue; // nested mapping under a key; not read by this parser
    const m = /^([A-Za-z][A-Za-z0-9_-]*):\s*(.*)$/.exec(line);
    if (!m) throw new Error(`${file}: cannot parse frontmatter line: ${line}`);
    const [, key, value] = m;
    lastKey = key;
    if (value === '') {
      data[key] = [];
    } else if (value.startsWith('[') && value.endsWith(']')) {
      data[key] = value
        .slice(1, -1)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    } else {
      data[key] = value.replace(/^["']|["']$/g, '');
    }
  }
  return { data, body: body.replace(/^\n/, '') };
}

export function listMarkdown(dir) {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .sort()
    .map((f) => join(dir, f));
}

export function listDirs(dir) {
  return readdirSync(dir)
    .filter((f) => statSync(join(dir, f)).isDirectory())
    .sort();
}

export const sha = (s) => createHash('sha256').update(s).digest('hex').slice(0, 12);
export const read = (p) => readFileSync(p, 'utf8');

export function parseJsonFile(p) {
  try {
    return JSON.parse(read(p));
  } catch (err) {
    throw new Error(`${p}: ${err.message}`);
  }
}

// One loader for build and verify, so both agree on which agents are installed.
// Core agents always ship; framework specialists ship only when qa.config.json selects
// them, which is what keeps "adopt only your stack" honest.
export function loadSource(root, config) {
  const frameworks = new Set(config.frameworks ?? []);
  const agents = listMarkdown(join(root, config.paths.agents)).map((file) => {
    const { data, body } = parseFrontmatter(read(file), file);
    const tools = data.tools ?? [];
    return {
      name: data.name,
      title: data.title ?? data.name,
      description: data.description,
      role: data.role,
      layer: data.layer,
      model: data.model,
      tools,
      skills: data.skills ?? [],
      body,
      file,
    };
  });
  const emitted = agents.filter((a) => a.layer === 'core' || frameworks.has(a.name.replace(/^qa-/, '')));
  const needed = new Set(emitted.flatMap((a) => a.skills));
  const skills = listDirs(join(root, config.paths.skills))
    .map((dir) => {
      const file = join(root, config.paths.skills, dir, 'SKILL.md');
      const { data, body } = parseFrontmatter(read(file), file);
      return { name: dir, description: data.description, body, file };
    })
    .filter((s) => needed.has(s.name) || (config.alwaysSkills ?? []).includes(s.name));
  return { agents: emitted, allAgents: agents, skills, frameworks };
}
