#!/usr/bin/env node
// Rasterise the mark into the PNG sizes a browser and a social platform need.
//
// This is the only step that needs something the repo does not depend on: a browser to
// render SVG. Run it where playwright (or puppeteer) is available:
//
//   NODE_PATH=examples/robotestai/node_modules npm run brand:png
//
// The SVG outputs from `npm run brand` are the ones the site and the README use, so a
// missing browser degrades to "the site still works, the social card is stale" rather than
// to a broken build.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from './lib.mjs';

const root = repoRoot(import.meta.url);
const dir = join(root, 'assets', 'brand');
const sizes = JSON.parse(readFileSync(join(dir, 'sizes.json'), 'utf8')).sizes;

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  // ESM ignores NODE_PATH, so fall back to a checkout in this repo that already has a browser
  try {
    ({ chromium } = await import(`file://${join(root, 'examples', 'robotestai', 'node_modules', 'playwright', 'index.mjs')}`));
  } catch {
    chromium = null;
  }
}
if (!chromium) {
  console.log('brand:png: playwright is not installed here, so no PNGs were written.');
  console.log('brand:png: the SVG files from `npm run brand` are current; run this where a browser exists.');
  process.exit(0);
}

const browser = await chromium.launch();
const written = [];
for (const item of sizes) {
  // `size` is a number for a square icon and "WxH" for a card. A card keeps its own aspect:
  // the README hero and the social card are both wider than they are tall.
  const [w, h] = typeof item.size === 'string' ? item.size.split('x').map(Number) : [item.size, item.size];
  const plate = item.plate ?? '#ffffff';
  const pad = Math.round(Math.min(w, h) * (item.pad ?? 0));
  const box = Math.max(1, w - pad * 2);
  const boxH = Math.max(1, h - pad * 2);
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  // The SVG is inlined, not loaded through <img src="file://...">: Chromium refuses a file://
  // subresource from a setContent page, and the screenshot it returns is the broken-image icon,
  // which is how every PNG here came out green until someone looked at one.
  const svg = readFileSync(join(dir, item.src), 'utf8').replace(/<svg([^>]*?)width="[^"]*"([^>]*?)height="[^"]*"/, '<svg$1$2');
  // Every icon sits on a plate: a near-black mark on a dark tab bar has nothing to sit on.
  await page.setContent(
    `<body style="margin:0;background:${plate};display:grid;place-items:center;width:${w}px;height:${h}px">` +
    `<div style="width:${box}px;height:${boxH}px">${svg.replace('<svg', '<svg style="display:block;width:100%;height:100%"')}</div>` +
    `</body>`,
  );
  await page.waitForTimeout(120);
  const drawn = await page.evaluate(() => document.querySelector('svg')?.getBoundingClientRect().width ?? 0);
  if (!drawn) { console.error(`brand:png: ${item.file}: the SVG did not render, nothing written`); await page.close(); continue; }
  // A transparent plate means the drawing keeps its own background, which is what the hero
  // needs: the card it draws is the plate.
  const png = await page.screenshot({ omitBackground: plate === 'transparent' });
  await page.close();
  writeFileSync(join(dir, item.file), png);
  written.push(`${item.file} (${png.length > 1024 ? Math.round(png.length / 1024) + ' KB' : png.length + ' B'})`);
}
await browser.close();
console.log(`brand:png: wrote ${written.length} files from the derived drawings: ${written.join(', ')}`);
if (!existsSync(join(dir, 'mark.svg'))) console.log('brand:png: warning: mark.svg vanished mid-run');
