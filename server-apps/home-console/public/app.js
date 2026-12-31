'use strict';
const $ = (id) => document.getElementById(id);
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } }
};
let data = null;
let sel = store.get('sel') || 'plex';
let where = null;       // 'home' or 'away': the address app links use
let api = '';           // where this page fetches from ('' = the address it was opened at)
let misses = 0;

async function ask(base, path, ms, opts) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try { return await fetch(base + path, { cache: 'no-store', signal: c.signal, ...opts }); }
  finally { clearTimeout(t); }
}
const baseFor = (w) => 'http://' + data.hosts[w] + ':' + data.port;
async function reaches(w) {
  try { return (await (await ask(baseFor(w), '/api/ping', 1500)).json()).app === 'home-console'; } catch { return false; }
}

// Home address if it answers, otherwise Tailscale.
let picking = false;
async function pickAddress() {
  if (!data || picking) return;
  picking = true;
  try {
    if (await reaches('home')) { where = 'home'; api = baseFor('home'); }
    else if (await reaches('away')) { where = 'away'; api = baseFor('away'); }
    else { where = where || (location.hostname === data.hosts.home ? 'home' : 'away'); api = ''; }
  } finally { picking = false; }
  draw();
}
async function choose(w) {
  where = w; draw();
  if (!(await reaches(w))) say(w === 'home' ? 'home address not answering' : 'tailscale not answering');
}

let message = '', messageTimer;
function say(t) { message = t; clearTimeout(messageTimer); messageTimer = setTimeout(() => { message = ''; draw(); }, 5000); draw(); }

const addr = (a) => (data.hosts[where || 'away']) + ':' + a.port + a.path;
const noteFor = (a) => a.state === 'down' ? 'down, press Restart' : a.state === 'up' ? (a.note || 'up') : a.state;

function makeKeys() {
  data.apps.forEach((a, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'k-' + a.id;
    b.append(a.name, document.createElement('span'));
    b.ondblclick = () => $('open').click();
    b.onclick = () => { sel = a.id; store.set('sel', sel); message = ''; draw(); };
    $(i < 3 ? 'mainKeys' : 'smallKeys').append(b);
  });
  for (let i = 0; i < 36; i++) $('bars').append(document.createElement('span'));
  for (const n of ['cpu', 'ram', 'temp', 'disk']) {
    const m = document.createElement('div'); m.className = 'meter'; m.id = 'm-' + n;
    const name = document.createElement('span'); name.textContent = n;
    const track = document.createElement('span'); track.className = 'track'; track.append(document.createElement('i'));
    m.append(name, track, document.createElement('span')); $('meters').append(m);
  }
}
function meter(n, v, unit) {
  const m = $('m-' + n), bar = m.querySelector('i');
  m.lastChild.textContent = v == null ? '--' : v + unit;
  bar.style.width = Math.min(100, v || 0) + '%';
  bar.className = v >= 90 ? 'hot' : v >= 75 ? 'warm' : '';
}
const mb = (v) => (v / 1e6).toFixed(1);

function draw() {
  if (!data) return;
  if (!$('mainKeys').children.length) makeKeys();
  const cur = data.apps.find((a) => a.id === sel) || data.apps[0];
  const up = data.apps.filter((a) => a.state === 'up').length, total = data.apps.length;
  $('up').textContent = up + '/' + total + ' up';
  $('up').className = up === total ? 'good' : 'bad';
  $('selName').textContent = cur.name;
  $('selName').className = cur.name.length > 11 ? 'long' : '';
  const h = data.uptime == null ? null : Math.floor(data.uptime / 3600);
  $('uptime').textContent = h == null ? '--' : h < 24 ? h + 'h' : Math.floor(h / 24) + 'd ' + h % 24 + 'h';
  $('containers').textContent = data.containers ? data.containers.running + '/' + data.containers.total : '--';
  $('selAddr').textContent = addr(cur);
  $('selNote').textContent = message || noteFor(cur);
  $('selNote').className = message || cur.state === 'down' ? 'bad' : '';
  $('open').href = (cur.https ? 'https://' : 'http://') + addr(cur);
  $('restart').disabled = !cur.canRestart || cur.state === 'restarting';
  data.apps.forEach((a, i) => {
    const b = $('k-' + a.id);
    b.classList.toggle('sel', a.id === cur.id);
    b.classList.toggle('down', a.state === 'down');
    b.setAttribute('aria-pressed', a.id === cur.id);
    b.lastChild.textContent = a.state === 'up' ? (i < 3 ? a.note || 'up' : a.port) : a.state === 'restarting' ? 'restart…' : a.state === 'checking' ? '…' : 'down';
  });
  const downs = data.speeds.map((s) => s[0]), top = Math.max(1e6, ...downs), bars = $('bars').children;
  for (let i = 0; i < 36; i++) bars[35 - i].style.height = Math.round(100 * (downs[downs.length - 1 - i] || 0) / top) + '%';
  const last = data.speeds[data.speeds.length - 1] || [0, 0];
  $('down').textContent = mb(last[0]); $('upSpeed').textContent = mb(last[1]);
  $('downLabel').textContent = data.source === 'qbit' ? 'down' : 'net down';
  meter('cpu', data.cpu, '%'); meter('ram', data.ram, '%'); meter('temp', data.temp, '°'); meter('disk', data.disk && data.disk.pct, '%');
  $('useHome').setAttribute('aria-pressed', where === 'home');
  $('useAway').setAttribute('aria-pressed', where === 'away');
}

let busy = false;
async function refresh() {
  if (busy || document.hidden) return;
  busy = true;
  try {
    const r = await ask(api, '/api/state', 5000);
    if (!r.ok) throw new Error(r.status);
    const first = !data;
    data = await r.json(); misses = 0;
    $('offline').hidden = true; $('console').hidden = false;
    draw();
    if (first) pickAddress();
  } catch {
    misses++;
    if (misses === 1 && data) pickAddress();
    if (misses >= 2) { api = ''; $('offline').hidden = false; $('console').hidden = true; if ($('pinBox').open) $('pinBox').close(); }
  } finally { busy = false; }
}

$('useHome').onclick = () => data && choose('home');
$('useAway').onclick = () => data && choose('away');
$('retry').onclick = async () => { $('retry').textContent = 'Trying…'; await pickAddress(); await refresh(); $('retry').textContent = 'Try again'; };

$('restart').onclick = () => {
  const a = data.apps.find((x) => x.id === sel) || data.apps[0];
  $('pinTitle').textContent = 'Restart ' + a.name + '?';
  $('pinText').textContent = a.id === 'plex' && data.watching ? data.watching + (data.watching === 1 ? ' person is' : ' people are') + ' watching and will be cut off.' : 'It will be unavailable for a moment.';
  $('pinError').textContent = ''; $('pin').value = '';
  $('pinBox').dataset.app = a.id;
  $('pinBox').showModal(); $('pin').focus();
};
$('cancel').onclick = () => $('pinBox').close();
$('pinForm').onsubmit = async (e) => {
  e.preventDefault();
  const go = e.submitter || $('pinForm').querySelector('.open');
  go.disabled = true;
  try {
    const r = await ask(api, '/api/restart', 8000, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: $('pinBox').dataset.app, pin: $('pin').value }) });
    const b = await r.json();
    if (!r.ok) { $('pinError').textContent = b.error; $('pin').value = ''; $('pin').focus(); return; }
    $('pinBox').close(); refresh();
  } catch { $('pinError').textContent = 'No answer from the server.'; }
  finally { go.disabled = false; }
};

document.addEventListener('visibilitychange', () => { if (!document.hidden) { refresh().then(pickAddress); } });
setInterval(refresh, 3000);
refresh();
