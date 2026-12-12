// The tmux gap, closed without installing tmux.
//
// A fake `tmux` sits on PATH for this file only and answers the five subcommands qa-pocket
// uses, recording every argv it was called with. That tests the wrapper's contract, which
// is the part that would break on a laptop: the exact flags, the allowlist, and what
// happens when tmux is not there at all. It does not prove real tmux behaves.

import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, copyFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const repo = new URL('..', import.meta.url).pathname;
const exec = promisify(execFile);

const box = mkdtempSync(join(tmpdir(), 'rqa-tmux-'));
copyFileSync(join(repo, 'tests/fixtures/tmux'), join(box, 'tmux'));
chmodSync(join(box, 'tmux'), 0o755);
const stateFile = join(box, 'state.json');
const logFile = join(box, 'log.jsonl');
process.env.PATH = `${box}:${process.env.PATH}`;
process.env.QA_FAKE_TMUX_STATE = stateFile;
process.env.QA_FAKE_TMUX_LOG = logFile;

const calls = () => readFileSync(logFile, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
const since = (n) => calls().slice(n);

const tmux = await import('../pocket/tmux.mjs');
const { startPocket } = await import('../pocket/server.mjs');

test('tmux wrapper: it is found, and it reports the version it found', async () => {
  assert.equal(await tmux.available(), true);
  assert.equal(await tmux.version(), 'tmux 3.4-fake');
});

test('tmux wrapper: every call is the exact argv we intend, in order', async () => {
  const start = calls().length;
  assert.deepEqual(await tmux.newSession('agent'), { ok: true });
  assert.deepEqual(await tmux.listSessions(), [{ name: 'agent', windows: 1, attached: 0 }]);
  assert.deepEqual(await tmux.capture('agent'), { text: '' });
  assert.deepEqual(await tmux.sendText('agent', 'npm test'), { ok: true });
  assert.deepEqual(await tmux.sendKeys('agent', ['Enter']), { ok: true });
  assert.deepEqual(await tmux.capture('agent'), { text: 'npm test\n' });
  assert.deepEqual(await tmux.killSession('agent'), { ok: true });

  assert.deepEqual(since(start), [
    ['new-session', '-d', '-s', 'agent'],
    ['list-sessions', '-F', '#{session_name}\t#{session_windows}\t#{session_attached}'],
    ['capture-pane', '-p', '-J', '-t', 'agent', '-S', '-600'],
    ['send-keys', '-t', 'agent', '-l', '--', 'npm test'],
    ['send-keys', '-t', 'agent', 'Enter'],
    ['capture-pane', '-p', '-J', '-t', 'agent', '-S', '-600'],
    ['kill-session', '-t', 'agent'],
  ]);
});

test('tmux wrapper: a key outside the allowlist never reaches tmux', async () => {
  await tmux.newSession('guard');
  const before = calls().length;
  const res = await tmux.sendKeys('guard', ['rm -rf /']);
  assert.match(res.error, /unsupported key/);
  assert.equal(calls().length, before, 'no tmux call was made for a rejected key');
  await tmux.killSession('guard');
});

test('qa-pocket: a whole session is driven through the wrapper over http', async (t) => {
  await tmux.newSession('agent');
  const app = await startPocket({ idleMs: 60_000 });
  t.after(async () => { await app.close(); await tmux.killSession('agent'); });

  const paired = await fetch(`${app.url}/api/pair`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code: app.code, name: 'fake tmux test' }),
  }).then((r) => r.json());
  const auth = { 'x-pocket-token': paired.token, 'content-type': 'application/json' };

  const state = await fetch(`${app.url}/api/state`, { headers: auth }).then((r) => r.json());
  assert.deepEqual(state.sessions.map((s) => s.name), ['agent']);
  assert.equal(state.tmux, true);
  assert.equal(state.tmuxVersion, 'tmux 3.4-fake');

  const before = calls().length;
  const sent = await fetch(`${app.url}/api/prompt`, {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({ name: 'agent', text: 'node --test' }),
  }).then((r) => r.json());
  assert.deepEqual(sent, { ok: true });

  const pane = await fetch(`${app.url}/api/session?name=agent`, { headers: auth }).then((r) => r.json());
  assert.equal(pane.text, 'node --test\n', 'the typed text and the Enter both landed');

  const sent2 = await fetch(`${app.url}/api/keys`, {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({ name: 'agent', keys: ['Escape', 'C-c'] }),
  }).then((r) => r.json());
  assert.deepEqual(sent2, { ok: true });
  const after = since(before).map((c) => c[0]);
  assert.deepEqual(after, ['send-keys', 'send-keys', 'capture-pane', 'send-keys']);

  const finalPane = await fetch(`${app.url}/api/session?name=agent`, { headers: auth }).then((r) => r.json());
  assert.equal(finalPane.text, 'node --test\n<Escape><C-c>');
});

test('qa-pocket: no tmux means one plain sentence and a clean exit, not a stack trace', async () => {
  const empty = mkdtempSync(join(tmpdir(), 'rqa-no-tmux-'));
  const result = await exec(process.execPath, [join(repo, 'pocket/cli.mjs')], {
    env: { ...process.env, PATH: empty },
  }).then(({ stdout, stderr }) => ({ code: 0, stdout, stderr }), (err) => ({ code: err.code, stdout: err.stdout, stderr: err.stderr }));
  assert.equal(result.code, 2);
  assert.match(result.stderr, /needs tmux, and tmux is not on PATH/);
  assert.match(result.stderr, /brew install tmux/);
  assert.doesNotMatch(result.stderr, /at .*\.mjs:\d+/, 'no stack trace');
  assert.doesNotMatch(result.stderr, /^Error:/m);
  assert.equal(result.stdout, '', 'it does not pretend to start');
});
