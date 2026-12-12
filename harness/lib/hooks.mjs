import { chmodSync, existsSync, mkdirSync, writeFileSync, readFileSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

// Hooks, per host. What each one refuses to do is the point: a hook that only logs is
// decoration, and a hook that silently rewrites code is a liability.
const gitPreCommit = `#!/bin/sh
# robotest-qa-agents: refuse a commit that ships a focused test or stale generated files.
exec node harness/cli.mjs hook pre-commit
`;
const gitPrePush = `#!/bin/sh
# robotest-qa-agents: refuse a push when the suite's trust score fell below the threshold.
exec node harness/cli.mjs hook pre-push
`;

export function installGitHooks(cwd) {
  const dir = join(cwd, '.githooks');
  mkdirSync(dir, { recursive: true });
  const written = [];
  for (const [name, body] of [['pre-commit', gitPreCommit], ['pre-push', gitPrePush]]) {
    const p = join(dir, name);
    writeFileSync(p, body);
    chmodSync(p, 0o755);
    written.push(join('.githooks', name));
  }
  try {
    execFileSync('git', ['config', 'core.hooksPath', '.githooks'], { cwd, stdio: 'ignore' });
  } catch {
    return { written, note: 'not a git repo: hooks written but core.hooksPath not set' };
  }
  return { written, note: 'core.hooksPath = .githooks' };
}

// Claude Code hooks: PostToolUse on edits, PreToolUse on Bash, Stop at the end of a turn.
// Written to .claude/settings.json only when that file does not exist; otherwise the
// fragment goes to .claude/settings.robotest-qa-agents.json for the user to merge.
export function installClaudeHooks(cwd) {
  const fragment = {
    hooks: {
      PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'node harness/cli.mjs hook guard' }] }],
      PostToolUse: [{ matcher: 'Edit|Write|MultiEdit', hooks: [{ type: 'command', command: 'node harness/cli.mjs hook post-edit' }] }],
      Stop: [{ hooks: [{ type: 'command', command: 'node harness/cli.mjs hook stop' }] }],
    },
  };
  const target = join(cwd, '.claude/settings.json');
  mkdirSync(join(cwd, '.claude'), { recursive: true });
  if (existsSync(target)) {
    const alt = join(cwd, '.claude/settings.robotest-qa-agents.json');
    writeFileSync(alt, JSON.stringify(fragment, null, 2) + '\n');
    return { written: ['.claude/settings.robotest-qa-agents.json'], note: 'settings.json exists; merge the fragment by hand' };
  }
  writeFileSync(target, JSON.stringify(fragment, null, 2) + '\n');
  return { written: ['.claude/settings.json'], note: 'Claude Code hooks installed' };
}

// Antigravity reads hooks from .agents/hooks.json.
export function installAntigravityHooks(cwd) {
  const fragment = {
    hooks: {
      post_tool_use: [{ matcher: 'edit_file', command: 'node harness/cli.mjs hook post-edit' }],
      before_shell: [{ command: 'node harness/cli.mjs hook guard' }],
    },
  };
  const dir = join(cwd, '.agents');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'hooks.json'), JSON.stringify(fragment, null, 2) + '\n');
  return { written: ['.agents/hooks.json'], note: 'Antigravity hooks written; check the event names against your build' };
}

export function codexNotifySnippet() {
  return `# ~/.codex/config.toml  (Codex has no project hook file; this is the documented hook)
notify = ["node", "harness/cli.mjs", "hook", "stop"]`;
}

export function appendNote(cwd, text) {
  appendFileSync(join(cwd, '.qa/hooks.log'), `${new Date().toISOString()} ${text}\n`);
}
export const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
