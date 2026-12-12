#!/usr/bin/env node
// The mark lives in exactly one file: assets/brand/mark.svg.
//
// Everything else that shows the mark is derived from it by this script, so replacing the
// brand is one file and one command:
//
//   cp your-mark.svg assets/brand/mark.svg
//   npm run brand        # favicon, README banner, social preview, all SVG
//   npm run brand:png    # the PNG sizes a browser or a social platform needs
//
// Nothing here needs a dependency. The PNG step needs a browser to rasterise, which is why
// it is a separate command; it prints what it cannot do instead of failing quietly.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from './lib.mjs';

const root = repoRoot(import.meta.url);
const dir = join(root, 'assets', 'brand');
const markPath = join(dir, 'mark.svg');
if (!existsSync(markPath)) {
  console.error('brand: assets/brand/mark.svg is missing. It is the single source for the mark.');
  process.exit(1);
}
const mark = readFileSync(markPath, 'utf8').trim();

// ---- the mark has to be usable as an icon before anything is derived from it
const problems = [];
if (!/<svg[\s>]/.test(mark)) problems.push('not an SVG document');
const vb = mark.match(/viewBox="([\d.\s-]+)"/);
if (!vb) problems.push('no viewBox, so it cannot scale');
else {
  const [x, y, w, h] = vb[1].trim().split(/[\s,]+/).map(Number);
  if (Math.abs(w - h) > 0.5) problems.push(`viewBox is ${w}x${h}; the mark must be square so the icon, the avatar and the banner agree`);
}
if (/<text[\s>]/.test(mark)) problems.push('contains <text>: a mark must not carry type, it will not scale to 16px');
if (/(href|src)="https?:/.test(mark)) problems.push('links to a remote file; the mark must be self-contained');
if (mark.length > 40 * 1024) problems.push(`${Math.round(mark.length / 1024)} KB is too heavy for a favicon; simplify the paths`);
if (problems.length) {
  console.error('brand: assets/brand/mark.svg is not usable as a mark:');
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}

const FONT = "ui-sans-serif, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const MONO = "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace";
const INK = '#141414';
const ACCENT = '#F45700';
const MUTED = '#5c5c5c';
const LINE = '#e6e6e6';
const PAPER = '#ffffff';

// The mark is embedded by reference, so a swap reaches these files without regenerating them.
// Inline the mark: browsers refuse to load an external file from inside an <img>-embedded SVG,
// so every derived file has to carry the mark's own geometry.
const innerOf = (svg) => svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
const inner = innerOf(mark);

// The mark is two colours: orange, and the near-black ink. Near-black cells disappear on a dark
// page, so anything that can sit on a dark background gets the ink swapped for the light ink.
// The swap is a CSS rule on the ink's own attributes, so the drawing in mark.svg is never
// rewritten to make a variant.
const DARK_INK = '#e6edf3';
// scope matters: a rule inside the lockup's dark group still applies to the whole SVG document,
// so an unscoped swap re-inks the light group too and its wordmark disappears on white.
const inkSwap = (to, scope = '') =>
  `<style>${scope}[fill="${INK}"]{fill:${to}}${scope}[stroke="${INK}"]{stroke:${to}}</style>`;
const withStyle = (svg, style) => svg.replace(/(<svg[^>]*>)/, `$1${style}`);
const markDark = withStyle(mark, inkSwap(DARK_INK));
const innerDark = innerOf(withStyle(mark, inkSwap(DARK_INK, '.dark ')));
// Six cells cannot resolve in sixteen pixels: the gaps are a third of a pixel and the grid turns
// into one block anyway. The small drawing keeps what does resolve (the three dots, the three
// connectors) and collapses the grid into three rows with a gap between them, taking the dots,
// the connectors and the grid's own bounds from mark.svg rather than redrawing them by hand.
const smallMark = (ink) => {
  const vb = (mark.match(/viewBox="[^"]*"/) ?? ['viewBox="0 0 1 1"'])[0];
  const circles = mark.match(/<circle[^>]*\/>/g) ?? [];
  const paths = mark.match(/<path[^>]*\/>/g) ?? [];
  const rects = [...mark.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)]
    .map((m) => ({ x: +m[1], y: +m[2], w: +m[3], h: +m[4] }));
  if (!rects.length) return mark;
  const x0 = Math.min(...rects.map((r) => r.x));
  const x1 = Math.max(...rects.map((r) => r.x + r.w));
  const y0 = Math.min(...rects.map((r) => r.y));
  const y1 = Math.max(...rects.map((r) => r.y + r.h));
  const gap = Math.round((y1 - y0) * 0.13);
  const rowH = (y1 - y0 - gap * 2) / 3;
  const rows = [0, 1, 2]
    .map((i) => `<rect x="${x0}" y="${(y0 + i * (rowH + gap)).toFixed(1)}" width="${x1 - x0}" height="${rowH.toFixed(1)}" rx="6"/>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" ${vb} fill="none">` +
    `<g stroke="${ink}" stroke-width="24" stroke-linecap="round">${paths.join('')}</g>` +
    `<g fill="${ACCENT}">${circles.join('')}</g>` +
    `<g fill="${ink}">${rows}</g>` +
    `</svg>\n`;
};

const mvb = mark.match(/viewBox="([\d.\s-]+)"/)[1].trim().split(/[\s,]+/).map(Number);
const markAt = (x, y, size, body = inner) => {
  const scale = size / mvb[2];
  return `<g transform="translate(${x} ${y}) scale(${scale.toFixed(4)}) translate(${-mvb[0]} ${-mvb[1]})">${body}</g>`;
};

const plate = (w, h, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img">` +
  `<rect width="${w}" height="${h}" fill="${PAPER}"/>${body}</svg>\n`;

// The README lockup: transparent, and it switches with the reader's colour scheme.
// Two literal-colour groups rather than CSS variables: a var() that fails to resolve falls
// back to black, which is invisible on a dark page. display:none either applies or it does not.
// Each group carries its own background, so the lockup is readable even where the
// prefers-color-scheme switch does not reach it (a proxy, a viewer, a screenshot tool).
const lockupGroup = (ink, muted, line, plateFill, cardFill, body = inner) =>
  `<rect x="8" y="8" width="1184" height="224" rx="20" fill="${cardFill}"/>` +
  (plateFill ? `<rect x="44" y="48" width="144" height="144" rx="24" fill="${plateFill}"/>` : '') +
  markAt(56, 60, 120, body) +
  `<text x="208" y="126" font-family="${FONT}" font-size="40" font-weight="700" fill="${ink}">RoboTest QA Agents</text>` +
  `<text x="208" y="168" font-family="${FONT}" font-size="22" fill="${muted}">A QA agent team, and the audit that decides whether its tests can fail.</text>` +
  `<line x1="56" y1="204" x2="1144" y2="204" stroke="${line}"/>` +
  `<text x="56" y="230" font-family="${MONO}" font-size="15" fill="${muted}">one source -> Claude Code · Codex · Cursor · Antigravity · OpenCode</text>`;

const lockup = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="240" viewBox="0 0 1200 240" role="img">` +
  `<style>.dark{display:none}@media (prefers-color-scheme:dark){.light{display:none}.dark{display:inline}}</style>` +
  `<g class="light">${lockupGroup(INK, MUTED, LINE, '#f6f8fa', '#ffffff')}</g>` +
  `<g class="dark">${lockupGroup(DARK_INK, '#adbac7', '#444c56', '#21262d', '#161b22', innerDark)}</g>` +
  `</svg>\n`;

const banner = plate(1200, 240, [
  markAt(56, 60, 120),
  `<text x="208" y="126" font-family="${FONT}" font-size="40" font-weight="700" fill="${INK}">RoboTest QA Agents</text>`,
  `<text x="208" y="168" font-family="${FONT}" font-size="22" fill="${MUTED}">A QA agent team, and the audit that decides whether its tests can fail.</text>`,
  `<line x1="56" y1="204" x2="1144" y2="204" stroke="${LINE}"/>`,
  `<text x="56" y="230" font-family="${MONO}" font-size="15" fill="${MUTED}">one source -> Claude Code · Codex · Cursor · Antigravity · OpenCode</text>`,
].join(''));

const og = plate(1200, 630, [
  markAt(80, 96, 96),
  `<text x="200" y="156" font-family="${FONT}" font-size="40" font-weight="700" fill="${INK}">RoboTest QA Agents</text>`,
  `<text x="80" y="300" font-family="${FONT}" font-size="58" font-weight="700" fill="${INK}">A green suite is a hypothesis.</text>`,
  `<text x="80" y="372" font-family="${FONT}" font-size="58" font-weight="700" fill="${INK}">The audit is the experiment.</text>`,
  `<text x="80" y="452" font-family="${FONT}" font-size="26" fill="${MUTED}">Break the product on purpose, count what the suite notices.</text>`,
  `<line x1="80" y1="520" x2="1120" y2="520" stroke="${LINE}"/>`,
  `<text x="80" y="562" font-family="${MONO}" font-size="18" fill="${MUTED}">Claude Code · Codex · Cursor · Antigravity · OpenCode</text>`,
].join(''));

writeFileSync(join(dir, 'mark-dark.svg'), `${markDark}\n`);
writeFileSync(join(dir, 'mark-small.svg'), smallMark(INK));
writeFileSync(join(dir, 'mark-small-dark.svg'), smallMark(DARK_INK));
writeFileSync(join(dir, 'lockup.svg'), lockup);
writeFileSync(join(dir, 'banner.svg'), banner);
writeFileSync(join(dir, 'og.svg'), og);

// What a browser tab, a home screen, a README and a social card each need, in one place.
// Every raster carries a plate. A near-black mark on a dark tab bar is invisible, and the raster
// is the fallback for every browser that will not take an SVG icon, so the plate is what makes
// the tab readable rather than a caveat in the docs. The tab sizes take the dark plate with the
// light ink, which reads on a light tab bar and a dark one; the launcher sizes take a white
// plate, because a home screen or a store listing expects an app tile.
// The small drawing is used at 16 and 24 only.
const sizes = [
  { file: 'favicon-16.png', size: 16, src: 'mark-small-dark.svg', plate: INK, pad: 0.05, use: 'browser tab at 1x; the simplified drawing, because six cells cannot resolve in sixteen pixels' },
  { file: 'favicon-24.png', size: 24, src: 'mark-small-dark.svg', plate: INK, pad: 0.06, use: 'a tab at 1.5x, and the Windows taskbar' },
  { file: 'favicon-32.png', size: 32, src: 'mark-dark.svg', plate: INK, pad: 0.07, use: 'browser tab at 2x, and the size people judge a mark at' },
  { file: 'favicon-48.png', size: 48, src: 'mark-dark.svg', plate: INK, pad: 0.08, use: 'older tabs and bookmark bars' },
  { file: 'apple-touch-icon.png', size: 180, src: 'mark.svg', plate: PAPER, pad: 0.14, use: 'iOS home screen; opaque, so it takes a plate' },
  { file: 'icon-512.png', size: 512, src: 'mark.svg', plate: PAPER, pad: 0.14, use: 'PWA manifest, GitHub social preview fallback' },
  { file: 'icon-1024.png', size: 1024, src: 'mark.svg', plate: PAPER, pad: 0.14, use: 'the master raster, for slides and store listings' },
  { file: 'og.png', size: '1200x630', src: 'og.svg', plate: PAPER, pad: 0, use: 'the social card (og:image); platforms do not accept SVG here' },
];
writeFileSync(join(dir, 'sizes.json'), `${JSON.stringify({ source: 'assets/brand/mark.svg', sizes }, null, 2)}\n`);

const missing = sizes.filter((s) => s.file !== 'og.png' && !existsSync(join(dir, s.file))).map((s) => s.file);
console.log(`brand: derived mark-dark.svg, mark-small.svg, mark-small-dark.svg, lockup.svg, banner.svg, og.svg and sizes.json from mark.svg (${Math.round(mark.length / 1024)} KB)`);
console.log(`brand: PNGs ${missing.length ? `missing: ${missing.join(', ')} - run npm run brand:png` : 'present'}`);
