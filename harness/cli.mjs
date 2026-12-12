#!/usr/bin/env node
// rqa - run a QA pipeline on any agent CLI and score it, or measure what a suite would
// notice. Every command is documented in content/11-commands.md.
//
// This file is the entry point and nothing else: it reads the flags, builds the context every
// command needs, and dispatches. Each command group lives in harness/commands/<name>.mjs and
// returns an exit code instead of exiting, so a command can be called from a test.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { knownTools } from './runners/index.mjs';
import { loadEnv } from './lib/env.mjs';
import { findRoot } from './lib/root.mjs';
import { HELP } from './help.mjs';
import { reviewCommand } from './commands/review.mjs';
import { storyCommand } from './commands/story.mjs';
import { hooksCommand, hookCommand } from './commands/hooks.mjs';
import { integrationsCommand, pullCommand, pushCommand } from './commands/integrations.mjs';
import { evalCommand, evidenceCommand } from './commands/eval.mjs';
import { configCommand } from './commands/config.mjs';
import { securityCommand } from './commands/security.mjs';
import { reportCommand } from './commands/report.mjs';
import { auditCommand } from './commands/audit.mjs';
import { runCommand } from './commands/run.mjs';

// Flags are `--name value` or a bare `--name` for a boolean. Anything else is positional.
function args(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) out[key] = true;
      else { out[key] = next; i++; }
    } else out._.push(a);
  }
  return out;
}

const COMMANDS = {
  review: reviewCommand,
  story: storyCommand,
  hooks: hooksCommand,
  hook: hookCommand,
  integrations: integrationsCommand,
  pull: pullCommand,
  push: pushCommand,
  eval: evalCommand,
  evidence: evidenceCommand,
  config: configCommand,
  security: securityCommand,
  report: reportCommand,
  audit: auditCommand,
  run: runCommand,
};

const a = args(process.argv.slice(2));
const [cmd, sub] = a._;
const cwd = resolve(a.cwd ?? '.');
const root = findRoot(cwd);
const config = existsSync(join(root, 'qa.config.json')) ? JSON.parse(readFileSync(join(root, 'qa.config.json'), 'utf8')) : {};
const env = loadEnv(root);

// Files the harness reads (--mutations, --cases, --run, --findings, --suite, --target) are
// relative to the directory you run the command from. --cwd is the repo under test, a different
// directory whenever you audit an example or a subproject, so resolving inputs against it
// doubled the path. A path written relative to the target still resolves, and the harness says
// which one it used instead of guessing silently.
const invocation = process.cwd();
function inputPath(p) {
  const fromHere = resolve(invocation, p);
  if (existsSync(fromHere)) return fromHere;
  const fromCwd = resolve(cwd, p);
  if (fromCwd !== fromHere && existsSync(fromCwd)) {
    console.error(`note: ${p} is not in ${invocation}, using ${fromCwd}`);
    return fromCwd;
  }
  return fromHere;
}

if (!cmd || cmd === 'help' || a.help) {
  console.log(HELP);
  process.exit(0);
}

if (cmd === 'tools') {
  console.log(knownTools.join('\n'));
  process.exit(0);
}

const handler = COMMANDS[cmd];
if (!handler) {
  console.error(`unknown command "${cmd}"\n\n${HELP}`);
  process.exit(2);
}

process.exit((await handler(a, { cwd, root, config, env, invocation, inputPath, sub })) ?? 0);
