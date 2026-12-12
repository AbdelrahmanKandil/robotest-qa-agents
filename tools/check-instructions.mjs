#!/usr/bin/env node
// The mechanical half of content/21-instruction-style.md. Our product is prompts, so the rules for
// writing them get the same treatment as the rules for writing code.
//
//   node tools/check-instructions.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseFrontmatter, repoRoot } from './lib.mjs';

const root = repoRoot(import.meta.url);
const AGENT_LINES = 90;
const SKILL_LINES = 200;
const DESCRIPTION_CHARS = 240;
const TRIGGER = /\buse (when|whenever|after|before|at|on|with|if|for|once|to)\b/i;

const rows = [];
const problems = [];
const fail = (rule, detail) => { problems.push(`${rule}: ${detail}`); rows.push({ rule, status: 'FAIL', detail }); };
const pass = (rule, detail) => rows.push({ rule, status: 'pass', detail });

const bodyLines = (text) => text.split('\n').length;
const agents = readdirSync(join(root, 'src/agents')).filter((f) => f.endsWith('.md')).sort();
const skills = readdirSync(join(root, 'src/skills'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();

// ---------- descriptions route, so they say what and when ----------
{
  const offenders = [];
  for (const file of agents) {
    const { data } = parseFrontmatter(readFileSync(join(root, 'src/agents', file), 'utf8'), file);
    const description = data.description ?? '';
    if (description.length > DESCRIPTION_CHARS) offenders.push(`${file}: description is ${description.length} characters, over ${DESCRIPTION_CHARS}`);
    if (!TRIGGER.test(description)) offenders.push(`${file}: description does not say when to use it`);
  }
  for (const name of skills) {
    const { data } = parseFrontmatter(readFileSync(join(root, 'src/skills', name, 'SKILL.md'), 'utf8'), name);
    if (!TRIGGER.test(data.description ?? '')) offenders.push(`${name}: description does not say when to use it`);
  }
  offenders.length
    ? offenders.forEach((o) => fail('description', o))
    : pass('description', `${agents.length} agents and ${skills.length} skills say what they do and when to load them`);
}

// ---------- the main path has to fit in a working context ----------
{
  const offenders = [];
  for (const file of agents) {
    const lines = bodyLines(readFileSync(join(root, 'src/agents', file), 'utf8'));
    if (lines > AGENT_LINES) offenders.push(`${file}: ${lines} lines, over ${AGENT_LINES}`);
  }
  for (const name of skills) {
    const lines = bodyLines(readFileSync(join(root, 'src/skills', name, 'SKILL.md'), 'utf8'));
    if (lines > SKILL_LINES) offenders.push(`${name}: ${lines} lines, over ${SKILL_LINES}`);
  }
  offenders.length
    ? offenders.forEach((o) => fail('main path', o))
    : pass('main path', `every agent is under ${AGENT_LINES} lines and every skill under ${SKILL_LINES}`);
}

// ---------- the gate is stated once ----------
{
  const offenders = agents.filter((file) => /PASS only when/.test(readFileSync(join(root, 'src/agents', file), 'utf8')));
  offenders.length
    ? offenders.forEach((f) => fail('one gate', `${f} restates the gate; it lives in AGENTS.md`))
    : pass('one gate', 'the gate is stated in AGENTS.md and nowhere in src/agents/');
}

// ---------- an example block names its own agent ----------
{
  const offenders = [];
  for (const file of agents) {
    const name = file.replace(/\.md$/, '');
    const text = readFileSync(join(root, 'src/agents', file), 'utf8');
    if (!text.includes(`"agent":"${name}"`)) offenders.push(`${name}: the handoff example does not name this agent`);
  }
  offenders.length
    ? offenders.forEach((o) => fail('handoff example', o))
    : pass('handoff example', 'every agent shows a handoff block signed with its own name');
}

const width = Math.max(...rows.map((r) => r.rule.length));
for (const r of rows) console.log(`${r.status === 'pass' ? 'PASS' : 'FAIL'}  ${r.rule.padEnd(width)}  ${r.detail}`);
console.log(`\n${rows.filter((r) => r.status === 'pass').length} passed, ${problems.length} failed`);
if (problems.length) {
  console.error('\n' + problems.join('\n'));
  process.exit(1);
}
