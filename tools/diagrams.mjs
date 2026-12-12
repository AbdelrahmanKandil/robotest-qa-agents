#!/usr/bin/env node
// Diagrams from one source of geometry.
//
// Each diagram is declared once, as boxes, arrows and text on a canvas. The same
// declaration is written three ways:
//
//   assets/diagrams/<name>.excalidraw   editable, opens on excalidraw.com
//   assets/diagrams/<name>.svg          committed, follows the reader's light or dark theme
//   assets/diagrams/<name>.png          2x, for places that cannot take SVG (rendered by tools/diagrams-png.mjs)
//
// Nothing here measures text: every label is a list of lines, so the layout cannot
// drift between the three outputs. If a line is too long for its box the build says so.

import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from './lib.mjs';

const root = repoRoot(import.meta.url);
const outDir = join(root, 'assets', 'diagrams');
mkdirSync(outDir, { recursive: true });

const C = {
  ink: '#1f2328', muted: '#57606a', line: '#d0d7de', panel: '#f6f8fa', paper: '#ffffff',
  accent: '#1a7f37', accentBg: '#eaf5ee', warn: '#9a6700', warnBg: '#fdf6e3',
};
const DARK = {
  ink: '#e6edf3', muted: '#9198a1', line: '#30363d', panel: '#161b22', paper: '#0d1117',
  accent: '#3fb950', accentBg: '#12261a', warn: '#d29922', warnBg: '#2a2113',
};
// single quotes inside the stack: these land in XML attribute values
const FONT = "ui-sans-serif, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const MONO = "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace";

let seed = 20261212;
const nextSeed = () => {
  seed = (seed * 48271) % 2147483647;
  return seed;
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const warnings = [];

// The SVG is parsed as XML, so a stray quote inside an attribute silently turns the
// whole diagram into a browser error page. Check the markup we generated before writing it.
function assertWellFormed(svg, name) {
  const body = svg.replace(/<style>[\s\S]*?<\/style>/g, '');
  // attribute names may carry digits (x1, y1), so the class allows them after the first letter
  const token = /<[a-zA-Z][a-zA-Z0-9]*(?:\s+[a-zA-Z][a-zA-Z0-9:_-]*="[^"<>]*")*\s*\/?>|<\/[a-zA-Z]+>|[^<]+/g;
  let consumed = 0;
  for (const m of body.matchAll(token)) {
    if (m.index !== consumed) {
      throw new Error(`${name}.svg: malformed markup at ${consumed}: ${body.slice(consumed, consumed + 80)}`);
    }
    consumed = m.index + m[0].length;
  }
  if (consumed !== body.length) {
    throw new Error(`${name}.svg: malformed markup at ${consumed}: ${body.slice(consumed, consumed + 80)}`);
  }
}

class Scene {
  constructor(name, width, height) {
    this.name = name;
    this.width = width;
    this.height = height;
    this.el = [];
    this.svg = [];
    this.n = 0;
  }

  id(kind) {
    this.n += 1;
    return `${this.name}-${kind}-${this.n}`;
  }

  // A rectangle with an optional stacked label. `tone` picks the palette pair.
  // Long lines are wrapped at word boundaries with a fixed average-char metric, so the
  // label can never spill outside its box in any of the three outputs.
  box({ x, y, w, h, lines = [], size = 14, tone = 'panel', dashed = false, mono = false, align = 'center', pad = 14, weight = 400 }) {
    const per = mono ? 0.62 : 0.56;
    const maxChars = Math.max(8, Math.floor((w - pad * 2) / (size * per)));
    lines = lines.flatMap((line) => {
      const out = [];
      let cur = '';
      for (const word of String(line).split(/\s+/)) {
        if (!cur.length) cur = word;
        else if ((cur + ' ' + word).length <= maxChars) cur += ' ' + word;
        else { out.push(cur); cur = word; }
      }
      if (cur.length) out.push(cur);
      return out;
    });
    const id = this.id('box');
    const stroke = tone === 'accent' ? C.accent : tone === 'warn' ? C.warn : C.line;
    const fill = tone === 'accent' ? C.accentBg : tone === 'warn' ? C.warnBg : tone === 'none' ? 'transparent' : C.panel;
    const textId = lines.length ? this.id('text') : null;
    const lineH = Math.round(size * 1.28);
    const blockH = lines.length * lineH;
    for (const l of lines) {
      if (l.length * size * per > w - pad * 2) {
        warnings.push(`${this.name}: single word too wide for its box: "${l}"`);
      }
    }
    this.el.push({
      id, type: 'rectangle', x, y, width: w, height: h, angle: 0,
      strokeColor: stroke, backgroundColor: fill === 'transparent' ? 'transparent' : fill,
      fillStyle: 'solid', strokeWidth: 1, strokeStyle: dashed ? 'dashed' : 'solid',
      roughness: 0, opacity: 100, groupIds: [], frameId: null, roundness: { type: 3 },
      seed: nextSeed(), version: 1, versionNonce: nextSeed(), isDeleted: false,
      boundElements: textId ? [{ type: 'text', id: textId }] : [], updated: 1, link: null, locked: false,
    });
    const fillToken = tone === 'accent' ? 'accentBg' : tone === 'warn' ? 'warnBg' : tone === 'none' ? 'paper' : 'panel';
    this.svg.push(
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="var(--${fillToken})"` +
      ` stroke="var(--${tone === 'accent' ? 'accent' : tone === 'warn' ? 'warn' : 'line'})"` +
      `${dashed ? ' stroke-dasharray="6 5"' : ''}/>`,
    );
    if (lines.length) {
      const first = y + (h - blockH) / 2 + lineH * 0.5 + size * 0.34;
      this.el.push({
        id: textId, type: 'text', x, y: y + (h - blockH) / 2, width: w, height: blockH, angle: 0,
        strokeColor: C.ink, backgroundColor: 'transparent', fillStyle: 'solid', strokeWidth: 1,
        strokeStyle: 'solid', roughness: 0, opacity: 100, groupIds: [], frameId: null, roundness: null,
        seed: nextSeed(), version: 1, versionNonce: nextSeed(), isDeleted: false, boundElements: [],
        updated: 1, link: null, locked: false, text: lines.join('\n'), originalText: lines.join('\n'),
        fontSize: size, fontFamily: mono ? 3 : 2, textAlign: align, verticalAlign: 'middle',
        containerId: id, lineHeight: 1.28, baseline: Math.round(size * 0.9),
      });
      const anchor = align === 'center' ? 'middle' : 'start';
      const tx = align === 'center' ? x + w / 2 : x + pad;
      this.svg.push(
        `<text x="${tx}" y="${first}" text-anchor="${anchor}" font-family="${mono ? MONO : FONT}" font-size="${size}"` +
        ` fill="var(--ink)"${weight !== 400 ? ` font-weight="${weight}"` : ''}>` +
        lines.map((l, i) => `<tspan x="${tx}" dy="${i === 0 ? 0 : lineH}">${esc(l)}</tspan>`).join('') +
        '</text>',
      );
    }
    return this;
  }

  // A free line of text with no box.
  text({ x, y, lines, size = 14, tone = 'ink', weight = 400, mono = false, anchor = 'start' }) {
    const lineH = Math.round(size * 1.3);
    const text = Array.isArray(lines) ? lines : [lines];
    const id = this.id('label');
    this.el.push({
      id, type: 'text', x, y, width: Math.max(...text.map((l) => l.length)) * size * 0.56,
      height: text.length * lineH, angle: 0, strokeColor: C[tone], backgroundColor: 'transparent',
      fillStyle: 'solid', strokeWidth: 1, strokeStyle: 'solid', roughness: 0, opacity: 100,
      groupIds: [], frameId: null, roundness: null, seed: nextSeed(), version: 1,
      versionNonce: nextSeed(), isDeleted: false, boundElements: [], updated: 1, link: null,
      locked: false, text: text.join('\n'), originalText: text.join('\n'), fontSize: size,
      fontFamily: mono ? 3 : 2, textAlign: anchor === 'middle' ? 'center' : 'left',
      verticalAlign: 'top', containerId: null, lineHeight: 1.3, baseline: Math.round(size * 0.9),
    });
    this.svg.push(
      `<text x="${x}" y="${y + size}" text-anchor="${anchor}" font-family="${mono ? MONO : FONT}" font-size="${size}"` +
      ` fill="var(--${tone})"${weight !== 400 ? ` font-weight="${weight}"` : ''}>` +
      text.map((l, i) => `<tspan x="${x}" dy="${i === 0 ? 0 : lineH}">${esc(l)}</tspan>`).join('') +
      '</text>',
    );
    return this;
  }

  arrow({ x1, y1, x2, y2, head = true, dashed = false }) {
    const id = this.id('arrow');
    const dx = x2 - x1;
    const dy = y2 - y1;
    this.el.push({
      id, type: 'arrow', x: x1, y: y1, width: Math.abs(dx), height: Math.abs(dy), angle: 0,
      strokeColor: C.muted, backgroundColor: 'transparent', fillStyle: 'solid', strokeWidth: 1.25,
      strokeStyle: dashed ? 'dashed' : 'solid', roughness: 0, opacity: 100, groupIds: [],
      frameId: null, roundness: { type: 2 }, seed: nextSeed(), version: 1, versionNonce: nextSeed(),
      isDeleted: false, boundElements: [], updated: 1, link: null, locked: false,
      points: [[0, 0], [dx, dy]], lastCommittedPoint: null, startBinding: null, endBinding: null,
      startArrowhead: null, endArrowhead: head ? 'arrow' : null,
    });
    this.svg.push(
      `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="var(--muted)" stroke-width="1.25"` +
      `${dashed ? ' stroke-dasharray="6 5"' : ''}${head ? ' marker-end="url(#arrowhead)"' : ''}/>`,
    );
    return this;
  }

  write() {
    const scene = {
      type: 'excalidraw', version: 2, source: 'https://github.com/robotest-qa-agents/robotest-qa-agents',
      elements: this.el,
      appState: { gridSize: null, viewBackgroundColor: '#ffffff' },
      files: {},
    };
    writeFileSync(join(outDir, `${this.name}.excalidraw`), `${JSON.stringify(scene, null, 2)}\n`);
    const style =
      `:root{--ink:${C.ink};--muted:${C.muted};--line:${C.line};--panel:${C.panel};` +
      `--paper:${C.paper};--accent:${C.accent};--accentBg:${C.accentBg};--warn:${C.warn};--warnBg:${C.warnBg}}` +
      `@media (prefers-color-scheme:dark){:root{--ink:${DARK.ink};--muted:${DARK.muted};--line:${DARK.line};` +
      `--panel:${DARK.panel};--paper:${DARK.paper};--accent:${DARK.accent};--accentBg:${DARK.accentBg};` +
      `--warn:${DARK.warn};--warnBg:${DARK.warnBg}}}`;
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${this.width} ${this.height}" width="${this.width}" height="${this.height}"` +
      ` role="img" aria-label="${esc(this.name)} diagram">` +
      `<style>${style}</style>` +
      '<defs><marker id="arrowhead" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">' +
      '<path d="M0 0 L10 5 L0 10 z" fill="var(--muted)"/></marker></defs>' +
      `<rect width="${this.width}" height="${this.height}" fill="var(--paper)"/>` +
      this.svg.join('') +
      '</svg>\n';
    assertWellFormed(svg, this.name);
    writeFileSync(join(outDir, `${this.name}.svg`), svg);
    return this;
  }
}

// ---------------------------------------------------------------- architecture
{
  const s = new Scene('architecture', 1040, 760);
  s.text({ x: 20, y: 12, size: 17, weight: 700, lines: ['One source, five agent layouts, and a harness that scores the result'] });
  s.text({ x: 20, y: 40, size: 12, tone: 'muted', lines: ['The agent layer is generated. The harness is separate, and it is the only thing that decides whether a run passed.'] });

  s.box({ x: 300, y: 76, w: 440, h: 74, tone: 'accent', size: 13, lines: ['src/agents/*.md - one canonical agent', 'name - description - role - model tier - tools - skills'] });
  s.arrow({ x1: 520, y1: 150, x2: 520, y2: 186 });
  s.box({ x: 400, y: 186, w: 240, h: 44, size: 13, mono: true, lines: ['node tools/build.mjs'] });
  s.arrow({ x1: 520, y1: 230, x2: 520, y2: 262 });
  s.arrow({ x1: 120, y1: 262, x2: 920, y2: 262, head: false });
  const targets = [
    ['Claude Code', '.claude/agents/*.md'],
    ['Codex', '.codex/agents/*.toml'],
    ['Cursor', '.cursor/agents/*.md'],
    ['Antigravity', '.agents/agents/*.md'],
    ['OpenCode', '.opencode/agents/*.md'],
  ];
  targets.forEach(([name, path], i) => {
    const x = 12 + i * 202;
    s.arrow({ x1: x + 95, y1: 262, x2: x + 95, y2: 284 });
    s.box({ x, y: 284, w: 190, h: 70, size: 12.5, lines: [name, path] });
  });
  s.arrow({ x1: 520, y1: 354, x2: 520, y2: 392 });
  s.box({ x: 250, y: 392, w: 540, h: 68, size: 13, lines: ['node tools/verify.mjs', 'schema per vendor, prompt parity across the five layouts, and the vendor CLI loader where one exists'] });
  s.arrow({ x1: 520, y1: 460, x2: 520, y2: 500 });

  s.box({ x: 20, y: 500, w: 1000, h: 240, tone: 'none', dashed: true, lines: [] });
  s.text({ x: 40, y: 516, size: 11, weight: 700, tone: 'muted', lines: ['THE HARNESS - OUTSIDE THE AGENT LAYER'] });
  s.text({ x: 40, y: 534, size: 12, tone: 'muted', lines: ['Agents propose. The harness observes the repository and decides.'] });
  s.box({
    x: 44, y: 566, w: 460, h: 150, size: 13, align: 'left', tone: 'panel',
    lines: ['rqa run', 'runner: claude | codex | cursor | opencode | antigravity | stub', 'the agent works in the repo and prints a handoff json block', 'checks run against the repo: files, commands, exit code, trust', 'verdict PASS | FAIL | BLOCKED, plus report.md and report.json'],
  });
  s.box({
    x: 536, y: 566, w: 460, h: 150, size: 13, align: 'left', tone: 'panel',
    lines: ['rqa audit', 'copy the repo to a temp directory', 'apply one mutation, run the suite, record caught or survived', 'restore, repeat for every mutation', 'trust = mutations caught / mutations applied'],
  });
  s.write();
}

// ---------------------------------------------------------------- pipeline
{
  const s = new Scene('pipeline', 1060, 780);
  s.text({ x: 20, y: 12, size: 17, weight: 700, lines: ['The pipeline: four steps that never skip, nine that can'] });
  s.text({ x: 20, y: 40, size: 12, tone: 'muted', lines: ['A skipped step is named in the report. Nothing is silently absent from a run.'] });

  s.text({ x: 20, y: 76, size: 11, weight: 700, tone: 'accent', lines: ['ALWAYS RUNS'] });
  const mandatory = [
    ['qa-story-analyst', 'criteria, cases with oracles, risk, scope'],
    ['qa-runner', 'runs the suite, captures command and exit code, triages each failure'],
    ['qa-reviewer', 'reviews artifacts, tests and diff, records the review'],
    ['qa-orchestrator', 'owns the verdict, enforces the gate'],
  ];
  mandatory.forEach(([name, why], i) => {
    const y = 98 + i * 78;
    s.box({ x: 20, y, w: 470, h: 62, tone: 'accent', size: 13, lines: [name, why] });
    if (i < mandatory.length - 1) s.arrow({ x1: 255, y1: y + 62, x2: 255, y2: y + 78 });
  });

  s.text({ x: 560, y: 76, size: 11, weight: 700, tone: 'warn', lines: ['SKIPPABLE, AND THE CONDITION'] });
  const optional = [
    ['qa-tracker-search', 'the story is a file in the repo'],
    ['qa-researcher', 'nothing is unknown'],
    ['qa-story-keeper', 'the story has not moved'],
    ['qa-automation', 'the tests exist and only need running'],
    ['framework specialist', 'the change is not in that stack'],
    ['qa-healer', 'nothing is red'],
    ['qa-auditor', 'the task waives it, and then the report says so'],
    ['qa-tracker-push', 'results do not live in a tracker'],
    ['qa-ci', 'a workflow already gates on trust'],
  ];
  optional.forEach(([name, when], i) => {
    s.box({ x: 560, y: 98 + i * 58, w: 480, h: 46, tone: 'warn', dashed: true, size: 12.5, lines: [`${name} - ${when}`] });
  });

  s.box({ x: 20, y: 690, w: 1020, h: 66, size: 13, tone: 'panel', lines: ['qa-orchestrator owns the verdict: PASS, FAIL or BLOCKED', 'A run that skipped the auditor says so on the first line of the report, not in a footnote.'] });
  s.write();
}

// ---------------------------------------------------------------- trust audit
{
  // The two numbers come from the demo output, so the diagram cannot outlive them.
  const read = (f) => {
    const p = join(root, 'demo', 'out', f);
    if (!existsSync(p)) return null;
    const text = readFileSync(p, 'utf8');
    const rows = text.split('\n').filter((l) => /\b(caught|SURVIVED)\b/.test(l));
    const caught = rows.filter((l) => /\bcaught\b/.test(l)).length;
    const total = rows.length;
    if (!total) return null;
    const stated = text.match(/trust\s+([\d.]+)/);
    const trust = stated ? stated[1] : (caught / total).toFixed(2);
    return { trust, caught, total };
  };
  const weak = read('weak.txt');
  const strong = read('strong.txt');
  const s = new Scene('trust-audit', 1060, 556);
  s.text({ x: 20, y: 12, size: 17, weight: 700, lines: ['The audit: break the product on purpose, count what the suite notices'] });
  s.text({ x: 20, y: 40, size: 12, tone: 'muted', lines: ['No service, no database, no instrumentation. One mutation at a time, in a copy of the repo.'] });

  s.box({ x: 20, y: 84, w: 190, h: 58, size: 13, lines: ['copy the repo', 'to a temp directory'] });
  s.arrow({ x1: 210, y1: 113, x2: 244, y2: 113 });
  s.box({ x: 244, y: 84, w: 210, h: 58, size: 13, lines: ['apply one mutation', 'small, behavioural, still runs'] });
  s.arrow({ x1: 454, y1: 113, x2: 488, y2: 113 });
  s.box({ x: 488, y: 84, w: 170, h: 58, size: 13, lines: ['run the suite', 'same command as CI'] });
  s.arrow({ x1: 658, y1: 104, x2: 700, y2: 74 });
  s.arrow({ x1: 658, y1: 124, x2: 700, y2: 154 });
  s.box({ x: 700, y: 44, w: 220, h: 58, tone: 'accent', size: 13, lines: ['caught', 'the suite went red, as it should'] });
  s.box({ x: 700, y: 124, w: 220, h: 58, tone: 'warn', size: 13, lines: ['survived', 'the suite stayed green'] });
  s.arrow({ x1: 920, y1: 74, x2: 956, y2: 96 });
  s.arrow({ x1: 920, y1: 153, x2: 956, y2: 131 });
  s.box({ x: 956, y: 90, w: 94, h: 46, size: 12, mono: true, lines: ['restore'] });
  s.text({ x: 20, y: 190, size: 12, tone: 'muted', lines: ['repeat for every mutation in the file, then:', 'trust = mutations caught / mutations applied'] });

  const cell = (x, tone, label, data, verdict) => {
    s.box({
      x, y: 250, w: 480, h: 132, tone, size: 13, align: 'left',
      lines: [
        label,
        data ? `trust ${data.trust} - ${data.caught} of ${data.total} mutations caught` : 'trust unavailable: demo output missing',
        verdict,
      ],
    });
  };
  cell(20, 'warn', 'The suite an agent writes when nobody says what failure looks like', weak, 'Eight defects left it green, including the discount threshold and stock that never decrements.');
  cell(560, 'accent', 'The same task, one instruction: assert the outcome, not the evidence', strong, 'Hand-computed money values, the stock after an order, the boundary at 20.00, the error codes.');

  s.text({ x: 20, y: 404, size: 12, tone: 'muted', lines: ['Same product, same task, same agent. The difference is what the tests are allowed to assert.'] });
  s.box({ x: 20, y: 448, w: 1020, h: 74, tone: 'none', dashed: true, size: 12.5, align: 'left', lines: ['A mutation must be small, behavioural, valid and outside the tests.', 'The question is not whether the code changed, it is whether the tests know anything about the product.'] });
  s.write();
}

const files = ['architecture', 'pipeline', 'trust-audit'];
if (warnings.length) {
  console.log(`diagrams: ${files.length} written, ${warnings.length} warning(s)`);
  for (const w of warnings) console.log(`  ! ${w}`);
} else {
  console.log(`diagrams: ${files.length} written to assets/diagrams (excalidraw + svg), no label overflow`);
}
