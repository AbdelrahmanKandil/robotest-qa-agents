#!/usr/bin/env node
// The docs site: content/*.md -> docs/*.html, plus the shared assets a page links to.
//
//   node tools/site.mjs
//
// There is no build toolchain. The HTML this writes is committed under docs/, and GitHub Pages
// publishes that folder from the main branch with no deploy step at all. Markdown stays the
// single source, because a second hand-written copy of 20 pages drifts from the code and from
// the numbers the harness generates. The markdown itself is never published: content/ is the
// source, docs/ is the site.
//
// A page carries its article and nothing else. The header, sidebar, contents list and footer
// are empty elements filled by assets/site.js, so adding a page is one markdown file and one
// line in NAV_GROUPS.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from './lib.mjs';
import { NAV_GROUPS, LEARN, LEARN_STEPS } from './site/nav.mjs';
import { resolveRepo } from './badges.mjs';

const root = repoRoot(import.meta.url);
const argv = process.argv.slice(2);
const flag = (name, fallback) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : fallback);
const outArg = flag('--out', 'docs');
const out = outArg.startsWith('/') ? outArg : join(root, outArg);
const config = JSON.parse(readFileSync(join(root, 'qa.config.json'), 'utf8'));
const { owner, name } = resolveRepo(root, config);
const siteBase = owner ? `https://${owner.toLowerCase()}.github.io/${name}/` : '';
// Start from nothing. An asset that stops being copied used to stay behind in the published
// folder, which is how a deleted favicon and a 900KB video survived a rebuild.
if (out !== root && existsSync(out)) rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'assets'), { recursive: true });

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = (s) => esc(s)
  .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (m, a, src) => `<img src="${src.replace(/^docs\//, '').replace(/^\.\.\/assets\//, 'assets/')}" alt="${a}">`)
  .replace(/`([^`]+)`/g, '<code>$1</code>')
  .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (m, t, h) => `<a href="${h.replace(/\.md(#.*)?$/, (x, a) => (a ?? '') + '.html')}">${t}</a>`);
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// The markdown subset the docs use: headings, fenced code, tables, lists, quotes, paragraphs.
// Anything else is rendered as text rather than guessed at.
function md(text) {
  const lines = text.split('\n');
  const html = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith('```')) {
      const lang = line.slice(3).trim();
      const buf = [];
      i += 1;
      while (i < lines.length && !lines[i].startsWith('```')) { buf.push(lines[i]); i += 1; }
      i += 1;
      html.push(`<pre><code data-lang="${esc(lang)}">${esc(buf.join('\n'))}</code></pre>`);
      continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) {
      const level = h[1].length;
      html.push(`<h${level} id="${slugify(h[2])}">${inline(h[2])}</h${level}>`);
      i += 1;
      continue;
    }
    if (/^\|/.test(line) && /^\|[\s:-]+\|/.test(lines[i + 1] ?? '')) {
      const head = line.split('|').slice(1, -1).map((c) => c.trim());
      i += 2;
      const rows = [];
      while (i < lines.length && /^\|/.test(lines[i])) { rows.push(lines[i].split('|').slice(1, -1).map((c) => c.trim())); i += 1; }
      html.push(`<div class="scroll"><table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    if (/^([-*]|\d+\.)\s+/.test(line)) {
      const ordered = /^\d+\./.test(line);
      const items = [];
      const isItem = (l) => (ordered ? /^\d+\.\s+/.test(l) : /^[-*]\s+/.test(l));
      const startsBlock = (l) => /^(#|```|\||>|[-*]\s|\d+\.\s)/.test(l);
      while (i < lines.length && isItem(lines[i])) {
        let item = lines[i].replace(/^([-*]|\d+\.)\s+/, '');
        i += 1;
        // A wrapped line belongs to its item until a blank line or a new block.
        while (i < lines.length && lines[i].trim() && !startsBlock(lines[i])) { item += ' ' + lines[i].trim(); i += 1; }
        items.push(item);
      }
      const tag = ordered ? 'ol' : 'ul';
      html.push(`<${tag}>${items.map((t) => `<li>${inline(t)}</li>`).join('')}</${tag}>`);
      continue;
    }
    if (/^>\s?/.test(line)) {
      const buf = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) { buf.push(lines[i].replace(/^>\s?/, '')); i += 1; }
      html.push(`<blockquote>${inline(buf.join(' '))}</blockquote>`);
      continue;
    }
    if (!line.trim()) { i += 1; continue; }
    const para = [];
    while (i < lines.length && lines[i].trim() && !/^(#|```|\||[-*]\s|\d+\.\s)/.test(lines[i])) { para.push(lines[i]); i += 1; }
    html.push(`<p>${inline(para.join(' '))}</p>`);
  }
  return html.join('\n');
}

// ---------- pages ----------

const docs = readdirSync(join(root, 'content')).filter((f) => f.endsWith('.md')).sort();
const pages = docs.map((f) => {
  const raw = readFileSync(join(root, 'content', f), 'utf8');
  const title = (/^#\s+(.*)$/m.exec(raw)?.[1] ?? f).trim();
  const slug = f.replace(/\.md$/, '');
  return { file: f, slug, title, html: md(raw.replace(/^#\s+.*\n/, '')), raw };
});
const bySlug = Object.fromEntries(pages.map((p) => [p.slug, p]));

// The description is the first real sentence on the page, cut at a word.
const desc = (raw) => {
  const line = raw.split('\n').find((l) => l.trim() && !l.startsWith('#') && !l.startsWith('|'));
  return (line ?? 'RoboTest QA Agents documentation').replace(/[*`[\]]/g, '').slice(0, 180).trim();
};

// A link that names a page that does not exist would be a dead end, so it is a build error.
const nav = NAV_GROUPS.map((g) => ({
  label: g.label,
  links: g.links.map((l) => {
    const p = l.slug === 'index' ? { title: 'Overview' } : bySlug[l.slug];
    if (!p) throw new Error(`site: NAV_GROUPS names a page that does not exist: ${l.slug}`);
    return { slug: l.slug, title: l.title ?? p.title, n: l.n };
  }),
}));

const search = pages.map((p) => ({
  t: p.title,
  u: `${p.slug}.html`,
  b: p.raw.replace(/[#*`|>-]/g, ' ').replace(/\s+/g, ' ').slice(0, 4000),
}));

// ---------- the shell ----------

// Runs before the body paints, so a stored theme never flashes the other one.
const THEME_BOOT = `try{var t=localStorage.getItem('rqa-theme');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t)}catch(e){}`;

const shell = ({ slug, title, description, body }) => `<!doctype html>
<!-- Generated by tools/site.mjs. Edit the markdown in content/, not this file. -->
<html lang="en" data-root="." data-page="${slug}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · RoboTest QA Agents docs</title>
<meta name="description" content="${esc(description)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)} · RoboTest QA Agents docs">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${siteBase}assets/brand/og.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" sizes="16x16" href="assets/brand/favicon-16.png">
<link rel="icon" sizes="24x24" href="assets/brand/favicon-24.png">
<link rel="icon" sizes="32x32" href="assets/brand/favicon-32.png">
<link rel="icon" sizes="48x48" href="assets/brand/favicon-48.png">
<link rel="apple-touch-icon" href="assets/brand/apple-touch-icon.png">
<script>${THEME_BOOT}</script>
<link rel="stylesheet" href="assets/site.css">
<script src="assets/nav.js" defer></script>
<script src="assets/site.js" defer></script>
</head>
<body>
<header class="site" id="site-header"></header>
<div class="wrap layout">
<nav class="side" id="sidebar" aria-label="Documentation"></nav>
<main id="main">${body}</main>
<aside class="toc" id="toc" aria-label="On this page"></aside>
</div>
<footer class="site" id="site-footer"></footer>
</body>
</html>
`;

for (const p of pages) {
  writeFileSync(join(out, `${p.slug}.html`), shell({
    slug: p.slug,
    title: p.title,
    description: desc(p.raw),
    body: `<article class="prose rise"><h1>${esc(p.title)}</h1>\n${p.html}</article>`,
  }));
}

// ---------- the landing page ----------

const INSTALL_LINE = (() => {
  try { return readFileSync(join(root, 'content', '_install-prompt.txt'), 'utf8').trim(); }
  catch { return 'Run npm run prompt to generate the one-line install prompt.'; }
})();

// The landing page walks the same list as the sidebar. One source, so the hero cannot promise
// five steps while the sidebar shows seven.
const SPELLED = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const stepsHtml = LEARN_STEPS.map((step, i) =>
  `<li><span class="num">${String(i + 1).padStart(2, '0')}</span><span class="t"><a href="${step.slug}.html">${esc(step.title)}</a></span><span class="est">${step.est}</span></li>`).join('');
const stepCount = SPELLED[LEARN.length] ?? String(LEARN.length);
const cards = pages.filter((p) => p.slug !== 'README')
  .map((p) => `<a class="card" href="${p.slug}.html"><strong>${esc(p.title)}</strong><span>${esc(desc(p.raw).slice(0, 130))}</span></a>`).join('');

writeFileSync(join(out, 'index.html'), shell({
  slug: 'index',
  title: 'Documentation',
  description: 'RoboTest QA Agents documentation: the pipeline, the harness, the adapters, and how to measure whether your tests can fail.',
  body: `<section class="hero">
  <img class="hero-mark mark-light" src="assets/brand/mark.svg" alt="">
  <img class="hero-mark mark-dark" src="assets/brand/mark-dark.svg" alt="">
  <h1>RoboTest QA Agents</h1>
  <p class="deck">A QA agent team for AI coding agents, and the audit that decides whether its tests can fail.</p>
  <p class="thesis">A green suite is a hypothesis. The audit is the experiment.</p>
</section>
<section class="oneliner">
  <p class="kicker">Start with one line</p>
  <div class="cmd"><code id="oneliner">${esc(INSTALL_LINE)}</code><button type="button" id="copy" aria-label="Copy the prompt">Copy</button></div>
  <p class="alt">Paste it into Claude Code, Codex, Cursor, Antigravity or OpenCode, inside the repo you want tested. It installs the squad, wires the config to your stack and runs one audit. Or drive it yourself: <code>node tools/install.mjs --to ../my-app</code>, then <a href="11-commands.html">the command reference</a>.</p>
</section>
<section class="start">
  <p class="kicker">Start here</p>
  <h2>Learn the squad in ${stepCount} steps</h2>
  <p class="deck">One project, from install to a gate that fails on a decorative suite. Every step ends with something you can open.</p>
  <div class="pills">
    <a class="pill primary" href="11-commands.html">Start the path</a>
    <a class="pill secondary" href="05-false-green.html">Why green is not proof</a>
    <a class="pill secondary" href="03-harness.html">Harness reference</a>
  </div>
  <ol class="steps">${stepsHtml}</ol>
</section>
<figure class="demo"><img src="assets/audit-demo.gif" alt="Two suites, both green. Only one notices the defect."></figure>
<h2>All pages</h2>
<div class="cards">${cards}</div>`,
}));

// ---------- shared assets ----------

// Authored files, copied as they are: the stylesheet, the shell script, and the mark the
// header and footer draw.
cpSync(join(root, 'tools/site/site.css'), join(out, 'assets/site.css'));
cpSync(join(root, 'tools/site/site.js'), join(out, 'assets/site.js'));
// The two pixel faces, self-hosted: the published site has to render with no network, and a
// webfont from someone else's CDN would fall back or fail on the first load. The licence files
// stay beside them in tools/site/fonts and are not published.
const FONTS = ['press-start-2p.woff2', 'vt323.woff2'];
mkdirSync(join(out, 'assets/fonts'), { recursive: true });
for (const file of FONTS) {
  const from = join(root, 'tools/site/fonts', file);
  if (!existsSync(from)) throw new Error(`site: tools/site/fonts/${file} is missing, and the stylesheet needs it`);
  cpSync(from, join(out, 'assets/fonts', file));
}
writeFileSync(join(out, 'assets/nav.js'), `// Generated by tools/site.mjs from NAV_GROUPS. The sidebar on every page reads this list.\nwindow.RQA_NAV = ${JSON.stringify(nav, null, 0)};\n`);
writeFileSync(join(out, 'assets/search.js'), `// Generated by tools/site.mjs. Loaded the first time someone uses the search box.\nwindow.RQA_SEARCH = ${JSON.stringify(search)};\n`);
// Only the images a page draws. The published folder holds built HTML and the assets the site
// needs, and nothing else: no markdown, no source recordings, no editable diagram files. The
// MP4 beside the GIF is for the README and would double the folder for nothing.
const DRAWABLE = /\.(png|svg|gif|jpe?g|webp|ico)$/i;
for (const [from, to] of [['assets/demo', 'assets'], ['assets/brand', 'assets/brand'], ['assets/diagrams', 'assets/diagrams']]) {
  mkdirSync(join(out, to), { recursive: true });
  for (const file of readdirSync(join(root, from))) {
    if (DRAWABLE.test(file)) cpSync(join(root, from, file), join(out, to, file));
  }
}

// GitHub Pages runs Jekyll over a published branch folder unless this file is present. It
// would drop directories that start with an underscore and rewrite anything that looks like
// Liquid, so this file is the difference between a site and a 404.
writeFileSync(join(out, '.nojekyll'), '');

console.log(`site: ${pages.length + 1} pages in ${outArg}/, ${4 + FONTS.length} shared assets, og:image ${siteBase ? siteBase + 'assets/brand/og.png' : 'relative until the repo owner is known'}`);
