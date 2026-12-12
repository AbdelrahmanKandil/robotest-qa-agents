import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { classify, isWorthNotifying, tail } from '../pocket/detect.mjs';
import { webhookKind, webhookBody, send } from '../pocket/notify.mjs';
import { startPocket } from '../pocket/server.mjs';

const WAIT = 'Some work done\n\nDo you want to proceed?\n❯ 1. Yes\n  2. No, tell the agent what to do differently';
const WORK = '⏺ Reading src/orders.mjs\n  esc to interrupt';
const IDLE = 'Added the discount test.\nAll 12 tests pass.';

test('detect: a numbered approval prompt is waiting, not working', () => {
  assert.deepEqual(classify(WAIT), { state: 'waiting', reason: 'numbered choice' });
});

test('detect: a spinner or an interrupt hint means the agent is still working', () => {
  assert.equal(classify(WORK).state, 'working');
  assert.equal(classify('⠹ thinking').reason, 'spinner');
});

test('detect: quiet output past the idle window means the turn ended', () => {
  const now = Date.now();
  assert.deepEqual(classify(IDLE, { idleMs: 4000, lastChangeAt: now - 9000, now }), {
    state: 'idle',
    reason: 'no output for 9s',
  });
});

test('detect: fresh output is working, not idle', () => {
  const now = Date.now();
  assert.equal(classify(IDLE, { idleMs: 4000, lastChangeAt: now - 500, now }).state, 'working');
});

test('detect: only waiting and idle are worth waking a phone for', () => {
  assert.equal(isWorthNotifying('working', 'waiting'), true);
  assert.equal(isWorthNotifying('working', 'idle'), true);
  assert.equal(isWorthNotifying('idle', 'working'), false);
  assert.equal(isWorthNotifying('waiting', 'waiting'), false);
});

test('detect: the tail is bounded so a long pane cannot flood the matcher', () => {
  const many = Array.from({ length: 200 }, (_, i) => `line ${i}`).join('\n');
  assert.equal(tail(many, 3).split('\n').length, 3);
});

test('notify: slack and telegram are recognised, everything else is generic', () => {
  assert.equal(webhookKind('https://hooks.slack.com/services/T/B/x'), 'slack');
  assert.equal(webhookKind('https://api.telegram.org/bot123/sendMessage?chat_id=42'), 'telegram');
  assert.equal(webhookKind('https://example.com/hook'), 'generic');
  assert.equal(webhookKind(null), null);
});

test('notify: the payload matches what each service expects', () => {
  assert.deepEqual(webhookBody('slack', { session: 'agent', state: 'waiting', reason: 'yes/no prompt' }), {
    text: '[agent] waiting - yes/no prompt',
  });
  const telegram = webhookBody('telegram', { session: 'agent', state: 'idle', reason: 'no output for 5s' });
  assert.equal(telegram.chat_id, null);
  assert.equal(telegram.text, '[agent] idle - no output for 5s');
});

test('notify: a telegram webhook without chat_id is refused before it is sent', async () => {
  let called = false;
  const res = await send('https://api.telegram.org/bot123/sendMessage', { session: 'a', state: 'idle' }, {
    fetchImpl: async () => { called = true; return { ok: true, status: 200 }; },
  });
  assert.equal(res.ok, false);
  assert.match(res.error, /chat_id/);
  assert.equal(called, false);
});

test('notify: an outbound webhook really posts json, and a failing service is reported as failing', async () => {
  const seen = [];
  const hook = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => { seen.push(JSON.parse(body)); res.writeHead(200); res.end('ok'); });
  });
  await new Promise((r) => hook.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${hook.address().port}/hook`;
  const ok = await send(url, { session: 'agent', state: 'waiting', reason: 'approval request' });
  assert.equal(ok.ok, true);
  assert.equal(seen[0].session, 'agent');
  assert.equal(seen[0].state, 'waiting');
  await new Promise((r) => hook.close(r));
  const dead = await send(url, { session: 'agent', state: 'idle' });
  assert.equal(dead.ok, false);
});

// --- the server, driven the way a phone drives it
const fixture = {
  sessions: () => [{ name: 'agent', windows: 1, attached: 0 }],
  capture: () => WAIT,
};

test('pocket: pairing, tokens, keys and revocation over real http', async (t) => {
  const app = await startPocket({ fixture });
  t.after(() => app.close());

  const post = (path, body, token) => fetch(`${app.url}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { 'x-pocket-token': token } : {}) },
    body: JSON.stringify(body),
  });
  const get = (path, token) => fetch(`${app.url}${path}`, { headers: token ? { 'x-pocket-token': token } : {} });

  const wrong = await post('/api/pair', { code: 'WRONG1' });
  assert.equal(wrong.status, 401);

  const paired = await post('/api/pair', { code: app.code, name: 'test phone' });
  assert.equal(paired.status, 200);
  const { token, deviceId } = await paired.json();
  assert.match(token, /^[0-9a-f]{48}$/);

  assert.equal((await get('/api/state')).status, 401, 'no token, no state');
  assert.equal((await get('/api/state', 'f'.repeat(48))).status, 401, 'a made-up token is refused');

  const state = await (await get('/api/state', token)).json();
  assert.equal(state.sessions.length, 1);
  assert.equal(state.sessions[0].state, 'waiting');

  const session = await (await get('/api/session?name=agent', token)).json();
  assert.equal(session.state, 'waiting');
  assert.match(session.text, /Do you want to proceed/);

  const badKey = await post('/api/keys', { name: 'agent', keys: ['rm -rf /'] }, token);
  assert.equal(badKey.status, 400, 'keys are an allowlist, not a shell');

  const goodKey = await post('/api/keys', { name: 'agent', keys: ['Enter'] }, token);
  assert.equal(goodKey.status, 200);

  const devices = await (await get('/api/devices', token)).json();
  assert.equal(devices.devices.length, 1);
  assert.equal(devices.devices[0].id, deviceId);

  const revoked = await post('/api/devices/revoke', { id: deviceId }, token);
  assert.equal(revoked.status, 200);
  assert.equal((await get('/api/state', token)).status, 401, 'a revoked device is out');
});

test('pocket: the page and its assets are served without a token, the api is not', async (t) => {
  const app = await startPocket({ fixture });
  t.after(() => app.close());
  const page = await fetch(`${app.url}/`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /qa-pocket/);
  const css = await fetch(`${app.url}/style.css`);
  assert.equal(css.status, 200);
  assert.match(css.headers.get('content-type'), /text\/css/);
  assert.equal((await fetch(`${app.url}/api/state`)).status, 401);
});
