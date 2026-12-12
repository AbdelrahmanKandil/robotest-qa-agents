import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { installGitHooks, installClaudeHooks, installAntigravityHooks, codexNotifySnippet } from '../lib/hooks.mjs';
import { runAudit } from '../lib/audit.mjs';

export async function hooksCommand(a, ctx) {
  const { cwd, root, config, env, inputPath, sub } = ctx;
  const git = installGitHooks(cwd);
  console.log(`git      ${git.note}: ${git.written.join(', ')}`);
  if (!a['git-only']) {
    const claude = installClaudeHooks(cwd);
    console.log(`claude   ${claude.note}: ${claude.written.join(', ')}`);
    const ag = installAntigravityHooks(cwd);
    console.log(`antigrav ${ag.note}: ${ag.written.join(', ')}`);
    console.log(`\ncodex: add this to ~/.codex/config.toml by hand\n${codexNotifySnippet()}`);
  }
  return 0;
}

export async function hookCommand(a, ctx) {
  const { cwd, root, config, env, inputPath, sub } = ctx;
  const readStdin = () => { try { return readFileSync(0, 'utf8'); } catch { return ''; } };
  if (sub === 'guard') {
    const payload = readStdin();
    const banned = [/rm\s+-rf\s+\/(\s|$)/, /git\s+push\s+.*--force/, /--no-verify/, /curl[^|]*\|\s*(ba)?sh/];
    const hit = banned.find((re) => re.test(payload));
    if (hit) { console.error(`robotest-qa-agents guard: refused (${hit.source}). Run it yourself if it is really intended.`); return 2; }
    return 0;
  }
  if (sub === 'post-edit') {
    const payload = readStdin();
    const m = /"file_path"\s*:\s*"([^"]+)"/.exec(payload);
    if (m && existsSync(m[1])) {
      const body = readFileSync(m[1], 'utf8');
      if (/\.(only|skip)\(|fit\(|fdescribe\(/.test(body)) {
        console.error(`robotest-qa-agents: ${m[1]} contains a focused or skipped test. Commit it and CI will pass for the wrong reason.`);
        return 2;
      }
    }
    return 0;
  }
  if (sub === 'stop') { mkdirSync(join(cwd, '.qa'), { recursive: true }); writeFileSync(join(cwd, '.qa/last-stop'), new Date().toISOString()); return 0; }
  if (sub === 'pre-commit') {
    let staged = [];
    try { staged = (await import('node:child_process')).execFileSync('git', ['diff', '--cached', '--name-only'], { cwd, encoding: 'utf8' }).split('\n').filter(Boolean); } catch { /* not a repo */ }
    const focused = staged.filter((f) => /\.(test|spec)\.[jt]sx?$|_test\.py$/.test(f) && existsSync(join(cwd, f)) && /\.(only)\(|fit\(|fdescribe\(/.test(readFileSync(join(cwd, f), 'utf8')));
    if (focused.length) { console.error(`robotest-qa-agents pre-commit: focused test in ${focused.join(', ')}`); return 1; }
    if (existsSync(join(cwd, 'tools/build.mjs'))) {
      try { (await import('node:child_process')).execFileSync('node', ['tools/build.mjs', '--check'], { cwd, stdio: 'inherit' }); }
      catch { console.error('robotest-qa-agents pre-commit: generated files are stale'); return 1; }
    }
    return 0;
  }
  if (sub === 'pre-push') {
    const mut = join(cwd, 'qa/mutations.json');
    if (!existsSync(mut)) { console.log('robotest-qa-agents pre-push: no qa/mutations.json, nothing to audit'); return 0; }
    const suite = config.suite ?? 'npm test';
    const res = await runAudit({ cwd, suite, mutations: mut });
    const min = config.trustThreshold ?? 0.9;
    console.log(`robotest-qa-agents pre-push: trust ${res.trust.toFixed(2)} (${res.caught}/${res.total}), need ${min}`);
    return res.trust >= min ? 0 : 1;
  }
  console.error('hook needs pre-commit, pre-push, guard, post-edit or stop');
  return 2;
}
