// The phone screen is the product. Everything here is sized for a 390px viewport first.
const $ = (id) => document.getElementById(id);
const store = {
  get token() { try { return localStorage.getItem('pocket-token'); } catch { return null; } },
  set token(v) { try { localStorage.setItem('pocket-token', v); } catch {} },
  clear() { try { localStorage.removeItem('pocket-token'); } catch {} },
};

let current = null;      // session name
let ctrl = false;        // sticky ctrl modifier
let pinned = true;       // follow the tail unless the reader scrolled up
let poll = null;

async function api(path, opts = {}) {
  const res = await fetch(path, {
    ...opts,
    headers: { 'content-type': 'application/json', 'x-pocket-token': store.token || '', ...(opts.headers || {}) },
  });
  const body = await res.json().catch(() => ({}));
  if (res.status === 401) { show('pair'); throw new Error('not paired'); }
  if (!res.ok) throw new Error(body.error || `request failed (${res.status})`);
  return body;
}

const screens = ['pair', 'list', 'term'];
function show(name) {
  for (const s of screens) $(s).hidden = s !== name;
  $('keys').hidden = name !== 'term';
  $('back').hidden = name !== 'term';
  if (name === 'term') $('title').textContent = current;
  else { $('title').textContent = 'qa-pocket'; $('state').hidden = true; }
}

function setState(state, reason) {
  const el = $('state');
  el.hidden = !state;
  el.className = `pill ${state}`;
  el.textContent = state;
  el.title = reason || '';
}

async function loadSessions() {
  const data = await api('/api/state');
  const ul = $('sessions');
  ul.innerHTML = '';
  for (const s of data.sessions) {
    const li = document.createElement('li');
    li.innerHTML = `<span class="dot ${s.state}"></span><span class="name"></span>
      <span class="meta">${s.state}${s.attached ? ' · attached' : ''}</span>`;
    li.querySelector('.name').textContent = s.name;
    li.addEventListener('click', () => open(s.name));
    ul.append(li);
  }
  $('empty').hidden = data.sessions.length > 0;
  if (!data.tmux) $('empty').hidden = false, ($('empty').textContent = 'tmux is not installed on the host, so there is nothing to drive yet.');
}

async function open(name) {
  current = name;
  show('term');
  pinned = true;
  await refresh();
  clearInterval(poll);
  poll = setInterval(() => refresh().catch(() => {}), 1500);
}

async function refresh() {
  if (!current) return;
  const data = await api(`/api/session?name=${encodeURIComponent(current)}`);
  const pane = $('pane');
  const atBottom = pane.scrollTop + pane.clientHeight >= pane.scrollHeight - 24;
  pane.textContent = data.text.trimEnd();
  if (pinned || atBottom) pane.scrollTop = pane.scrollHeight;
  setState(data.state, data.reason);
}

async function press(keys) {
  await api('/api/keys', { method: 'POST', body: JSON.stringify({ name: current, keys }) });
  await refresh().catch(() => {});
}

async function typeText() {
  const field = $('type');
  const text = field.value;
  if (!text) return;
  if (ctrl) {
    await press([`C-${text[0].toLowerCase()}`]);
    ctrl = false;
    $('ctrl').setAttribute('aria-pressed', 'false');
  } else {
    await api('/api/prompt', { method: 'POST', body: JSON.stringify({ name: current, text }) });
  }
  field.value = '';
  await refresh().catch(() => {});
}

// --- wiring
$('pairform').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('pairerr').hidden = true;
  try {
    const res = await fetch('/api/pair', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: $('code').value.trim(), name: navigator.platform || 'phone' }),
    });
    const body = await res.json();
    if (!res.ok) throw new Error(body.error || 'pairing failed');
    store.token = body.token;
    await boot();
  } catch (err) {
    $('pairerr').textContent = err.message;
    $('pairerr').hidden = false;
  }
});

$('back').addEventListener('click', () => { clearInterval(poll); current = null; show('list'); loadSessions().catch(() => {}); });

$('keys').addEventListener('click', (e) => {
  const key = e.target.dataset?.key;
  if (key) {
    if (ctrl && /^[a-z]$/i.test(key)) {
      press([`C-${key.toLowerCase()}`]);
      ctrl = false; $('ctrl').setAttribute('aria-pressed', 'false');
    } else press([key]);
  }
});
$('ctrl').addEventListener('click', () => {
  ctrl = !ctrl;
  $('ctrl').setAttribute('aria-pressed', String(ctrl));
});
$('send').addEventListener('click', typeText);
$('type').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); typeText(); } });
$('pane').addEventListener('scroll', () => {
  const p = $('pane');
  pinned = p.scrollTop + p.clientHeight >= p.scrollHeight - 24;
});

// a state change or a turn end arriving while the list is open refreshes it
if ('EventSource' in window) {
  const watch = () => {
    const es = new EventSource(`/api/events?token=${encodeURIComponent(store.token || '')}`);
    es.addEventListener('state', () => { if (!current) loadSessions().catch(() => {}); else refresh().catch(() => {}); });
    es.addEventListener('notify', (e) => {
      const msg = JSON.parse(e.data);
      if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
        new Notification(`${msg.session}: ${msg.state}`, { body: msg.reason || '' });
      }
    });
    es.onerror = () => { es.close(); setTimeout(watch, 4000); };
  };
  watch();
}

async function boot() {
  if (!store.token) return show('pair');
  try { await loadSessions(); show('list'); } catch { store.clear(); show('pair'); }
}
boot();
