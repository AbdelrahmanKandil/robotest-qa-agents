// qa-pocket: drive an agent CLI from your phone by holding the terminal, not the agent.
//
// The mechanism is tmux. qa-pocket never speaks to Claude Code, Codex, Cursor, Antigravity
// or OpenCode directly: it captures a pane and sends keys to it, so every CLI works
// unchanged and a contributor installs tmux and nothing else. No native modules, no
// websocket library, no mobile app.
//
// It binds 127.0.0.1 unless you ask for the LAN, and pairing is a one-time code that mints
// a per-device token you can revoke.

import { createServer } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as tmux from './tmux.mjs';
import { classify, isWorthNotifying } from './detect.mjs';
import { send as sendWebhook, webhookKind } from './notify.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const webDir = join(here, 'web');
const MAX_BODY = 64 * 1024;

const safeEqual = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};

export function startPocket({
  port = 0,
  host = '127.0.0.1',
  webhook = null,
  idleMs = 4000,
  fixture = null,
  log = () => {},
} = {}) {
  const code = randomBytes(3).toString('hex').toUpperCase();
  const devices = new Map();
  const seen = new Map();
  const streams = new Set();
  const attempts = { count: 0, windowStart: Date.now() };

  const sessions = async () => (fixture ? fixture.sessions() : tmux.listSessions());
  const captureOf = async (name) => (fixture ? { text: fixture.capture(name) } : tmux.capture(name));

  const readBody = (req) =>
    new Promise((resolve) => {
      let size = 0;
      const chunks = [];
      req.on('data', (c) => {
        size += c.length;
        if (size > MAX_BODY) {
          req.destroy();
          resolve({ error: 'body too large' });
          return;
        }
        chunks.push(c);
      });
      req.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf8');
        if (!raw) return resolve({});
        try {
          resolve(JSON.parse(raw));
        } catch {
          resolve({ error: 'invalid json' });
        }
      });
    });

  const json = (res, status, obj) => {
    const body = JSON.stringify(obj);
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(body);
  };

  const tokenOf = (req) => {
    // EventSource cannot set headers, so the stream carries its token in the query string
    const q = new URL(req.url, 'http://x').searchParams.get('token');
    if (q) return q;
    const header = req.headers['x-pocket-token'];
    if (header) return String(header);
    const cookie = req.headers.cookie || '';
    const m = cookie.match(/(?:^|;\s*)pocket=([^;]+)/);
    return m ? decodeURIComponent(m[1]) : null;
  };
  const authed = (req) => {
    const token = tokenOf(req);
    if (!token) return null;
    for (const device of devices.values()) {
      if (safeEqual(device.token, token)) {
        device.lastSeen = Date.now();
        return device;
      }
    }
    return null;
  };

  // One poller keeps every session's state current, so the list, the SSE stream and the
  // webhook all read the same judgement instead of each computing their own.
  const tick = async () => {
    const list = await sessions();
    const now = Date.now();
    const out = [];
    for (const s of list) {
      const prev = seen.get(s.name);
      const cap = await captureOf(s.name);
      const text = cap.error ? '' : cap.text;
      const changed = !prev || prev.text !== text;
      const lastChangeAt = changed ? now : prev.lastChangeAt;
      const { state, reason } = classify(text, { idleMs, lastChangeAt, now });
      const entry = { text, lastChangeAt, state, reason, at: now };
      seen.set(s.name, entry);
      if (prev && isWorthNotifying(prev.state, state) && webhook) {
        const message = { session: s.name, state, reason, text: state === 'waiting' ? lastLines(text, 6) : null };
        sendWebhook(webhook, message).then((r) => log(`webhook ${s.name} ${state}: ${r.ok ? 'sent' : r.error || r.skipped || r.status}`));
        for (const res of streams) res.write(`event: notify\ndata: ${JSON.stringify(message)}\n\n`);
      }
      if (prev && prev.state !== state) {
        for (const res of streams) res.write(`event: state\ndata: ${JSON.stringify({ name: s.name, state, reason })}\n\n`);
      }
      out.push({ ...s, state, reason, changedAt: lastChangeAt });
    }
    for (const name of seen.keys()) if (!list.some((s) => s.name === name)) seen.delete(name);
    return out;
  };
  const lastLines = (text, n) => String(text ?? '').trimEnd().split('\n').slice(-n).join('\n');

  const timer = setInterval(() => tick().catch((err) => log(`poll failed: ${err.message}`)), 1000);
  timer.unref?.();

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const path = url.pathname;

    // static, no auth: the page has to load before it can pair
    if (req.method === 'GET' && (path === '/' || path === '/index.html')) {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return res.end(readFileSync(join(webDir, 'index.html')));
    }
    if (req.method === 'GET' && (path === '/app.js' || path === '/style.css')) {
      const type = path.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'text/css; charset=utf-8';
      res.writeHead(200, { 'content-type': type });
      return res.end(readFileSync(join(webDir, path.slice(1))));
    }

    if (req.method === 'POST' && path === '/api/pair') {
      const now = Date.now();
      if (now - attempts.windowStart > 60_000) Object.assign(attempts, { count: 0, windowStart: now });
      if (attempts.count >= 8) return json(res, 429, { error: 'too many attempts, wait a minute' });
      attempts.count += 1;
      const body = await readBody(req);
      if (body.error) return json(res, 400, { error: body.error });
      if (!body.code || !safeEqual(String(body.code).toUpperCase(), code)) {
        return json(res, 401, { error: 'wrong code' });
      }
      const device = {
        id: randomBytes(6).toString('hex'),
        name: String(body.name || 'phone').slice(0, 40),
        token: randomBytes(24).toString('hex'),
        addedAt: Date.now(),
        lastSeen: Date.now(),
      };
      devices.set(device.id, device);
      attempts.count = 0;
      log(`paired ${device.name} (${device.id})`);
      return json(res, 200, {
        deviceId: device.id,
        token: device.token,
        note: 'keep this token on the device; it can be revoked from the terminal',
      });
    }

    if (!path.startsWith('/api/')) return json(res, 404, { error: 'not found' });
    const device = authed(req);
    if (!device) return json(res, 401, { error: 'pair this device first' });

    if (req.method === 'GET' && path === '/api/state') {
      const list = await tick();
      return json(res, 200, {
        tmux: fixture ? true : await tmux.available(),
        tmuxVersion: fixture ? 'fixture' : await tmux.version(),
        lan: host !== '127.0.0.1',
        webhook: webhook ? webhookKind(webhook) : null,
        idleMs,
        keys: tmux.KEYS,
        sessions: list,
      });
    }

    if (req.method === 'GET' && path === '/api/session') {
      const name = url.searchParams.get('name');
      if (!name) return json(res, 400, { error: 'name is required' });
      const cap = await captureOf(name);
      if (cap.error) return json(res, 404, { error: cap.error });
      const prev = seen.get(name);
      const now = Date.now();
      const changed = !prev || prev.text !== cap.text;
      const { state, reason } = classify(cap.text, { idleMs, lastChangeAt: changed ? now : prev.lastChangeAt, now });
      seen.set(name, { text: cap.text, lastChangeAt: changed ? now : prev.lastChangeAt, state, reason, at: now });
      return json(res, 200, { name, text: cap.text, state, reason, keys: tmux.KEYS });
    }

    if (req.method === 'POST' && (path === '/api/keys' || path === '/api/prompt')) {
      const body = await readBody(req);
      if (body.error) return json(res, 400, { error: body.error });
      if (!body.name) return json(res, 400, { error: 'name is required' });
      // fixture mode is what the test suite drives; it never touches a real pane
      const keysOf = (name, keys) => (fixture ? { ok: true } : tmux.sendKeys(name, keys));
      const textOf = (name, text) => (fixture ? { ok: true } : tmux.sendText(name, text));
      let result;
      if (path === '/api/keys') {
        const keys = Array.isArray(body.keys) ? body.keys : [];
        if (!keys.length) return json(res, 400, { error: 'keys is required' });
        if (fixture) {
          const bad = keys.filter((k) => !tmux.KEYS.includes(k));
          result = bad.length ? { error: `unsupported key: ${bad.join(', ')}` } : { ok: true };
        } else result = await keysOf(body.name, keys);
      } else {
        if (typeof body.text !== 'string') return json(res, 400, { error: 'text is required' });
        result = await textOf(body.name, body.text);
        if (!result.error && body.enter !== false) result = await keysOf(body.name, ['Enter']);
      }
      return json(res, result.error ? 400 : 200, result);
    }

    if (req.method === 'GET' && path === '/api/events') {
      res.writeHead(200, {
        'content-type': 'text/event-stream',
        'cache-control': 'no-store',
        connection: 'keep-alive',
      });
      res.write('event: hello\ndata: {}\n\n');
      streams.add(res);
      req.on('close', () => streams.delete(res));
      return;
    }

    if (req.method === 'GET' && path === '/api/devices') {
      return json(res, 200, {
        devices: [...devices.values()].map(({ id, name, addedAt, lastSeen }) => ({ id, name, addedAt, lastSeen })),
      });
    }

    if (req.method === 'POST' && path === '/api/devices/revoke') {
      const body = await readBody(req);
      if (!body.id) return json(res, 400, { error: 'id is required' });
      const gone = devices.delete(body.id);
      return json(res, gone ? 200 : 404, { revoked: gone, id: body.id });
    }

    return json(res, 404, { error: 'not found' });
  });

  return new Promise((resolve) => {
    server.listen(port, host, () => {
      const address = server.address();
      resolve({
        server,
        port: address.port,
        host,
        code,
        devices,
        url: `http://${host === '0.0.0.0' ? '127.0.0.1' : host}:${address.port}`,
        close: () => {
          clearInterval(timer);
          for (const res of streams) res.end();
          return new Promise((done) => server.close(done));
        },
      });
    });
  });
}

export { webhookKind };
