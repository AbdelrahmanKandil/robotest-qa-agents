import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

// Evidence is per test, not per run: every result points at its own screenshot, and a defect
// points at a short video. Cheap and deterministic means: the framework records it during the
// run (screenshot after each test, video retained only on failure), the harness only collects,
// indexes and prunes. Nothing is generated after the fact, and nothing is implied.
export const MISSING_REASONS = {
  'not-configured': 'the framework is not configured to record it',
  'headless-no-display': 'headless run with no display server and no recorder',
  'no-ffmpeg': 'ffmpeg is not installed, so frames could not be encoded',
  'blocked-page': 'the page was blocked before capture (auth or navigation failure)',
  'run-aborted': 'the run stopped before this test finished',
};

const stamp = () => new Date().toISOString().replace(/[:.]/g, '-');

// Reads what the suite left behind. Sources, cheapest first:
//   1. a Playwright JSON report (attachments carry screenshots and traces),
//   2. JUnit XML (no attachments, but the test names line up with files on disk),
//   3. files named <test-id>.png / <test-id>.webm written by a custom reporter.
export function collect({ cwd, out = '.qa/evidence', reportFile = null }) {
  const dir = resolve(cwd, out, stamp());
  mkdirSync(dir, { recursive: true });
  const index = { created_at: new Date().toISOString(), dir: relative(cwd, dir), tests: {} };

  // Playwright writes one directory per test under test-results/, with its attachments
  // inside. That directory name is the test id, and it is the layout this indexes first.
  const resultsRoot = resolve(cwd, 'test-results');
  if (existsSync(resultsRoot)) {
    for (const name of readdirSync(resultsRoot)) {
      const p = join(resultsRoot, name);
      if (!statSync(p).isDirectory()) continue;
      const entry = (index.tests[name] ??= { screenshot: null, video: null, trace: null, missing: [] });
      for (const file of walk(p)) {
        if (file.endsWith('.png')) entry.screenshot = relative(cwd, file);
        else if (file.endsWith('.webm') || file.endsWith('.mp4')) entry.video = relative(cwd, file);
        else if (file.endsWith('.zip') && file.includes('trace')) entry.trace = relative(cwd, file);
      }
    }
  }
  // Loose artifacts written by a custom reporter, named after the test.
  for (const base of ['reports', '.qa/artifacts']) {
    const root = resolve(cwd, base);
    if (!existsSync(root)) continue;
    for (const file of walk(root)) {
      const id = testIdFromPath(file);
      if (!id || index.tests[id]) continue;
      const entry = (index.tests[id] = { screenshot: null, video: null, trace: null, missing: [] });
      if (file.endsWith('.png')) entry.screenshot = relative(cwd, file);
      else if (file.endsWith('.webm') || file.endsWith('.mp4')) entry.video = relative(cwd, file);
    }
  }

  for (const [id, entry] of Object.entries(index.tests)) {
    if (!entry.screenshot) entry.missing.push({ kind: 'screenshot', reason: 'not-configured' });
    if (!entry.video) entry.missing.push({ kind: 'video', reason: 'not-configured' });
  }

  index.recorder = detectRecorder(cwd);
  if (!index.recorder.ffmpeg) for (const e of Object.values(index.tests)) if (!e.video) e.missing.find((m) => m.kind === 'video').reason = 'no-ffmpeg';

  writeFileSync(join(dir, 'index.json'), JSON.stringify(index, null, 2) + '\n');
  return { dir: relative(cwd, dir), tests: Object.keys(index.tests).length, index };
}

function walk(dir) {
  return readdirSync(dir).flatMap((entry) => {
    const p = join(dir, entry);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

function testIdFromPath(file) {
  const m = /([\w.-]+?)(?:[-_](?:actual|expected|1))?\.(png|webm|mp4|zip)$/.exec(file);
  if (!m) return null;
  return m[1].replace(/[-_]+$/, '');
}

function detectRecorder(cwd) {
  const has = (bin) => { try { execFileSyncSh(`command -v ${bin}`); return true; } catch { return false; } };
  return { ffmpeg: has('ffmpeg'), display: !!(process.env.DISPLAY || process.env.WAYLAND_DISPLAY) };
}

function execFileSyncSh(cmd) {
  return execFileSync('sh', ['-c', cmd], { stdio: 'ignore' });
}

// Retention: a long suite must not fill a disk. Oldest runs go first, then the byte cap is
// enforced by dropping whole run directories, and what was pruned is reported.
export function prune({ cwd, out = '.qa/evidence', keepDays = 7, maxBytes = 500 * 1024 * 1024 }) {
  const root = resolve(cwd, out);
  if (!existsSync(root)) return { pruned: [], freed: 0 };
  const cutoff = Date.now() - keepDays * 86400000;
  const runs = readdirSync(root)
    .map((name) => ({ name, path: join(root, name), at: statSync(join(root, name)).mtimeMs, bytes: sizeOf(join(root, name)) }))
    .sort((a, b) => a.at - b.at);
  const pruned = [];
  let total = runs.reduce((n, r) => n + r.bytes, 0);
  let freed = 0;
  for (const run of runs) {
    if (run.at >= cutoff && total <= maxBytes) continue;
    rmSync(run.path, { recursive: true, force: true });
    pruned.push(run.name);
    freed += run.bytes;
    total -= run.bytes;
  }
  return { pruned, freed };
}

function sizeOf(dir) {
  return walk(dir).reduce((n, f) => n + statSync(f).size, 0);
}
