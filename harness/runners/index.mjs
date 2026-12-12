// One runner per agent CLI. Each takes a prompt and returns the same shape, so the
// scoring code never learns which tool ran.
import { exec } from '../lib/exec.mjs';
import { readFileSync } from 'node:fs';

const quote = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;

const runners = {
  claude: (prompt, o) =>
    exec(`claude -p ${quote(prompt)} --output-format json`, o),
  codex: (prompt, o) =>
    exec(`codex exec --skip-git-repo-check ${quote(prompt)}`, o),
  cursor: (prompt, o) =>
    exec(`cursor-agent -p ${quote(prompt)} --output-format json`, o),
  opencode: (prompt, o) =>
    exec(`opencode run ${quote(prompt)}`, o),
  // Antigravity: the CLI's non-interactive flag has changed between releases. Set
  // QA_AGY_BIN / QA_AGY_ARGS if your build differs; the default is the documented one.
  antigravity: (prompt, o) =>
    exec(`${process.env.QA_AGY_BIN ?? 'agy'} ${process.env.QA_AGY_ARGS ?? '--print'} ${quote(prompt)}`, o),
  // Replays a recorded transcript so the pipeline, scoring and reports can be tested
  // without credentials. This is what CI runs.
  stub: (prompt, o) => {
    const file = process.env.QA_STUB_TRANSCRIPT || o.stub;
    if (!file) throw new Error('stub runner needs --stub <file> or QA_STUB_TRANSCRIPT');
    const body = readFileSync(file, 'utf8');
    return Promise.resolve({
      command: `stub ${file}`,
      cwd: o.cwd,
      exitCode: 0,
      stdout: body.replaceAll('{{PROMPT}}', prompt),
      stderr: '',
      durationMs: 0,
      timedOut: false,
    });
  },
};

export function getRunner(tool) {
  const runner = runners[tool];
  if (!runner) throw new Error(`unknown tool "${tool}". Known: ${Object.keys(runners).join(', ')}`);
  return runner;
}
export const knownTools = Object.keys(runners);
