'use strict';
// Home Console: one small server, no third-party packages.
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const E = process.env;
const PORT = Number(E.PORT || 7576);
const LAN_HOST = E.LAN_HOST || '127.0.0.1';
const TS_HOST = E.TS_HOST || 'homeserver';
const PIN = E.PIN || '';
const SOCK = E.DOCKER_SOCK || '/var/run/docker.sock';
const DRIVE = E.DRIVE_PATH || '/drive';
const PROC = E.PROC_PATH || '/proc';
const SYS = E.SYS_PATH || '/sys';
const b64 = (v) => Buffer.from(v || '', 'base64').toString('utf8');
const QBIT_USER = b64(E.QBIT_USER_B64);
const QBIT_PASS = b64(E.QBIT_PASS_B64);

// match: how the app's Docker container is recognised by name.
const APPS = [
  { id: 'plex', name: 'Plex', port: 32400, path: '/web', probe: '/identity', match: /plex/ },
  { id: 'sonarr', name: 'Sonarr', port: 8989, match: /sonarr/ },
  { id: 'qbittorrent', name: 'qBittorrent', port: 8080, match: /qbit/ },
  { id: 'audiobookshelf', name: 'Audiobook', port: 13378, match: /audiobookshelf/ },
  { id: 'chaptarr', name: 'Chaptarr', port: 8789, match: /chaptarr/ },
  { id: 'radarr', name: 'Radarr', port: 7878, match: /radarr/ },
  { id: 'seerr', name: 'Seerr', port: 5055, match: /seerr/ },
  { id: 'prowlarr', name: 'Prowlarr', port: 9696, match: /prowlarr/ },
  { id: 'bazarr', name: 'Bazarr', port: 6767, match: /bazarr/ },
  { id: 'tautulli', name: 'Tautulli', port: 8181, match: /tautulli/ },
  { id: 'kuma', name: 'Kuma', port: 3001, match: /kuma/ },
  { id: 'duplicati', name: 'Duplicati', port: 8200, match: /duplicati/ },
  { id: 'portainer', name: 'Portainer', port: 9443, https: true, match: /portainer/ },
  { id: 'paperless', name: 'Receipts', port: 8010, match: /^paperless$/ },
  { id: 'pulsarr', name: 'Pulsarr', port: 3003, match: /^pulsarr$/ },
  { id: 'homeassistant', name: 'Home Assistant', port: 8123, match: /^homeassistant$/ },
  { id: 'family-wall', name: 'Family wall', port: 8090, match: /^family-wall$/ },
  { id: 'homarr', name: 'Homarr', port: 7575, match: /^homarr$/ }
].map((a) => {
  const fixed = Number(E['PORT_' + a.id.toUpperCase().replace(/-/g, '_')]);
  return { ...a, inner: a.port, port: fixed || a.port, fixed: !!fixed, state: 'checking', note: '', container: null, restartingUntil: 0 };
});
const byId = Object.fromEntries(APPS.map((a) => [a.id, a]));
const base = (a) => (a.https ? 'https' : 'http') + '://127.0.0.1:' + a.port;

const LEN = 36;
const S = { speeds: [], source: 'server', cpu: null, ram: null, temp: null, disk: null, watching: null, uptime: null, containers: null };

// ---------- small HTTP client ----------
function request(url, { method = 'GET', headers = {}, body, timeout = 5000, socketPath } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const secure = u.protocol === 'https:';
    const req = (secure ? https : http).request({
      method, headers, timeout, path: u.pathname + u.search,
      ...(socketPath ? { socketPath } : { host: u.hostname, port: u.port }),
      // Only ever talks to 127.0.0.1, where Portainer uses a self-signed certificate.
      ...(secure ? { rejectUnauthorized: false } : {})
    }, (res) => {
      const parts = []; let size = 0;
      res.on('data', (d) => { size += d.length; if (size > 8e6) req.destroy(new Error('reply too large')); else parts.push(d); });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(parts).toString('utf8') }));
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('timed out')));
    req.on('error', reject);
    req.end(body);
  });
}
async function getJson(url, opts) {
  const r = await request(url, opts);
  if (r.status !== 200) throw new Error('HTTP ' + r.status);
  return JSON.parse(r.text);
}

// ---------- Docker: list containers and restart one. Nothing else. ----------
async function refreshContainers() {
  const list = await getJson('http://docker/containers/json?all=1', { socketPath: SOCK });
  S.containers = { running: list.filter((c) => c.State === 'running').length, total: list.length };
  for (const a of APPS) {
    const names = (c) => (c.Names || []).map((n) => n.replace(/^\//, '').toLowerCase());
    const hit = list.find((c) => names(c).includes(a.id)) || list.find((c) => names(c).some((n) => a.match.test(n)));
    a.container = hit ? hit.Id : null;
    if (hit && !a.fixed) {
      const p = (hit.Ports || []).find((x) => x.PrivatePort === a.inner && x.PublicPort);
      a.port = p ? p.PublicPort : a.inner;
    }
  }
}
async function restart(a) {
  a.state = 'restarting';
  a.restartingUntil = Date.now() + 120000;
  try {
    const r = await request('http://docker/containers/' + a.container + '/restart?t=15', { method: 'POST', socketPath: SOCK, timeout: 90000 });
    if (r.status !== 204) throw new Error('Docker answered ' + r.status);
    console.log('restarted', a.id);
  } catch (e) { console.error('restart failed for', a.id + ':', e.message); }
  finally { a.restartingUntil = 0; probe(a); }
}

// ---------- app status ----------
async function probe(a) {
  if (a.restartingUntil > Date.now()) return;
  try {
    const r = await request(base(a) + (a.probe || '/'), { timeout: 6000 });
    a.state = r.status >= 500 ? 'down' : 'up';
  } catch { a.state = 'down'; }
}
async function statusTick() {
  try { await refreshContainers(); } catch (e) { S.containers = null; warn('docker', e); }
  await Promise.all(APPS.map(probe));
}

// ---------- notes shown on the keys ----------
const plural = (n, word) => n + ' ' + word;
async function notesTick() {
  const jobs = [];
  if (E.SONARR_KEY) jobs.push((async () => {
    const start = new Date(), end = new Date(Date.now() + 7 * 864e5);
    const eps = await getJson(base(byId.sonarr) + '/api/v3/calendar?start=' + start.toISOString() + '&end=' + end.toISOString(), { headers: { 'X-Api-Key': E.SONARR_KEY } });
    byId.sonarr.note = eps.length ? plural(eps.length, 'this week') : 'none due';
  })().catch((e) => { byId.sonarr.note = ''; warn('sonarr', e); }));
  if (E.RADARR_KEY) jobs.push((async () => {
    const q = await getJson(base(byId.radarr) + '/api/v3/queue/status', { headers: { 'X-Api-Key': E.RADARR_KEY } });
    byId.radarr.note = q.totalCount ? plural(q.totalCount, 'in queue') : 'queue empty';
  })().catch((e) => { byId.radarr.note = ''; warn('radarr', e); }));
  if (E.TAUTULLI_KEY) jobs.push((async () => {
    const r = await getJson(base(byId.tautulli) + '/api/v2?cmd=get_activity&apikey=' + encodeURIComponent(E.TAUTULLI_KEY));
    const n = Number(r.response.data.stream_count || 0);
    S.watching = n;
    byId.plex.note = n ? plural(n, 'watching') : 'idle';
  })().catch((e) => { S.watching = null; byId.plex.note = ''; warn('tautulli', e); }));
  await Promise.all(jobs);
}

// ---------- qBittorrent ----------
let qCookie = '', qRejected = false;
async function qbit(p) {
  const root = base(byId.qbittorrent);
  const get = () => request(root + p, { headers: { Referer: root, ...(qCookie ? { Cookie: qCookie } : {}) } });
  let r = await get();
  if (r.status === 401 || r.status === 403) {
    // Never repeat a rejected password: qBittorrent bans the address after a few tries.
    if (qRejected || !QBIT_USER) throw new Error('no working login');
    const login = await request(root + '/api/v2/auth/login', {
      method: 'POST', headers: { Referer: root, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ username: QBIT_USER, password: QBIT_PASS }).toString()
    });
    const cookie = (login.headers['set-cookie'] || []).map((c) => c.split(';')[0]).join('; ');
    if (!cookie || login.status >= 400) { qRejected = true; throw new Error('login rejected, run setup.sh again to fix it'); }
    qCookie = cookie;
    r = await get();
  }
  if (r.status !== 200) throw new Error('HTTP ' + r.status);
  return JSON.parse(r.text);
}

// ---------- server health ----------
let lastCpu = null, lastNet = null;
function readCpu() {
  const v = fs.readFileSync(PROC + '/stat', 'utf8').split('\n')[0].trim().split(/\s+/).slice(1, 9).map(Number);
  const idle = v[3] + v[4], total = v.reduce((x, y) => x + y, 0);
  if (lastCpu && total > lastCpu.total) S.cpu = Math.round(100 * (1 - (idle - lastCpu.idle) / (total - lastCpu.total)));
  lastCpu = { idle, total };
}
function readRam() {
  const t = fs.readFileSync(PROC + '/meminfo', 'utf8');
  const g = (k) => Number(new RegExp('^' + k + ':\\s+(\\d+)', 'm').exec(t)[1]);
  S.ram = Math.round(100 * (1 - g('MemAvailable') / g('MemTotal')));
}
function readUptime() { S.uptime = Math.floor(Number(fs.readFileSync(PROC + '/uptime', 'utf8').split(' ')[0])); }
function readTemp() {
  const root = SYS + '/class/hwmon';
  for (const d of fs.readdirSync(root)) {
    try {
      const name = fs.readFileSync(path.join(root, d, 'name'), 'utf8').trim();
      if (name === 'coretemp' || name === 'k10temp') {
        S.temp = Math.round(Number(fs.readFileSync(path.join(root, d, 'temp1_input'), 'utf8')) / 1000);
        return;
      }
    } catch { /* try the next sensor */ }
  }
}
function readDisk() {
  const d = fs.statfsSync(DRIVE);
  S.disk = { pct: Math.round(100 * (1 - d.bavail / d.blocks)), freeTB: Math.round(d.bavail * d.bsize / 1e11) / 10 };
}
function netSpeed() {
  const now = Date.now(); let rx = 0, tx = 0;
  for (const line of fs.readFileSync(PROC + '/net/dev', 'utf8').split('\n').slice(2)) {
    const [name, rest] = line.split(':');
    // Physical cards only, so Docker and Tailscale traffic isn't counted twice.
    if (!rest || !/^\s*(en|eth|wl)/.test(name)) continue;
    const f = rest.trim().split(/\s+/).map(Number); rx += f[0]; tx += f[8];
  }
  const prev = lastNet; lastNet = { now, rx, tx };
  if (!prev || now === prev.now) return [0, 0];
  const s = (now - prev.now) / 1000;
  return [Math.max(0, (rx - prev.rx) / s), Math.max(0, (tx - prev.tx) / s)];
}
let liveCount = 0;
async function liveTick() {
  for (const f of [readCpu, readRam, readTemp, readUptime]) try { f(); } catch (e) { warn(f.name, e); }
  if (liveCount++ % 20 === 0) try { readDisk(); } catch (e) { S.disk = null; warn('drive', e); }
  let speed = [0, 0];
  try { speed = netSpeed(); } catch (e) { warn('network', e); }
  let source = 'server';
  try {
    const t = await qbit('/api/v2/transfer/info');
    speed = [t.dl_info_speed, t.up_info_speed]; source = 'qbit';
    if (liveCount % 3 === 1) {
      const n = (await qbit('/api/v2/torrents/info?filter=downloading')).length;
      byId.qbittorrent.note = n ? plural(n, 'active') : 'idle';
    }
  } catch (e) { byId.qbittorrent.note = ''; warn('qbittorrent', e); }
  if (source !== S.source) { S.speeds = []; S.source = source; }
  S.speeds.push(speed); if (S.speeds.length > LEN) S.speeds.shift();
}

const warned = {};
function warn(what, e) { if (warned[what] !== e.message) { warned[what] = e.message; console.warn(what + ':', e.message); } }
function every(ms, fn) { const run = async () => { try { await fn(); } catch (e) { warn(fn.name, e); } setTimeout(run, ms); }; run(); }

// ---------- web server ----------
// Home network and Tailscale only, even if someone forwards the port by mistake.
function allowed(ip) {
  ip = (ip || '').replace(/^::ffff:/, '');
  if (ip === '::1' || ip.toLowerCase().startsWith('fd7a:115c:a1e0:')) return true;
  const p = ip.split('.').map(Number);
  if (p.length !== 4) return false;
  return p[0] === 127 || p[0] === 10 || (p[0] === 192 && p[1] === 168) || (p[0] === 172 && p[1] >= 16 && p[1] < 32) || (p[0] === 100 && p[1] >= 64 && p[1] < 128);
}
const ORIGINS = new Set([LAN_HOST, TS_HOST, ...(E.EXTRA_HOSTS || '').split(',')].filter(Boolean).map((h) => 'http://' + h + ':' + PORT));

const PUB = path.join(__dirname, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const FILES = Object.fromEntries(fs.readdirSync(PUB).filter((f) => TYPES[path.extname(f)]).map((f) => ['/' + f, { body: fs.readFileSync(path.join(PUB, f)), type: TYPES[path.extname(f)] }]));
FILES['/'] = FILES['/index.html'];

let wrong = 0, lockedUntil = 0;
function checkPin(given) {
  if (Date.now() < lockedUntil) return { code: 429, error: 'Too many wrong PINs. Try again in ' + Math.ceil((lockedUntil - Date.now()) / 60000) + ' min.' };
  const h = (s) => crypto.createHash('sha256').update(String(s)).digest();
  if (PIN && crypto.timingSafeEqual(h(given), h(PIN))) { wrong = 0; return null; }
  if (++wrong >= 5) { wrong = 0; lockedUntil = Date.now() + 5 * 60000; return { code: 429, error: 'Too many wrong PINs. Try again in 5 min.' }; }
  return { code: 403, error: 'Wrong PIN.' };
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let t = '';
    req.on('data', (d) => { t += d; if (t.length > 2000) { reject(new Error('too large')); req.destroy(); } });
    req.on('end', () => resolve(t)); req.on('error', reject);
  });
}
const server = http.createServer(async (req, res) => {
  const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
  try {
    if (!allowed(req.socket.remoteAddress)) { res.destroy(); return; }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Vary', 'Origin');
    if (ORIGINS.has(req.headers.origin)) {
      res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
    const url = req.url.split('?')[0];
    // Steven's start page is a local file, so its browser sends "Origin: null". It may read live stats, nothing else.
    const asks = req.method === 'OPTIONS' ? req.headers['access-control-request-method'] : req.method;
    if (req.headers.origin === 'null' && url === '/api/state' && asks === 'GET') {
      res.setHeader('Access-Control-Allow-Origin', 'null');
      if (req.method === 'OPTIONS' && req.headers['access-control-request-private-network'] === 'true') res.setHeader('Access-Control-Allow-Private-Network', 'true');
    }
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
    if (req.method === 'GET' && url === '/api/ping') return send(200, { app: 'home-console' });
    if (req.method === 'GET' && url === '/api/state') {
      return send(200, {
        hosts: { home: LAN_HOST, away: TS_HOST }, port: PORT, ...S,
        apps: APPS.map((a) => ({ id: a.id, name: a.name, port: a.port, path: a.path || '', https: !!a.https, state: a.state, note: a.note, canRestart: !!a.container }))
      });
    }
    if (req.method === 'POST' && url === '/api/restart') {
      // Requiring JSON makes browsers block this from any other website.
      if (!/^application\/json/.test(req.headers['content-type'] || '')) return send(415, { error: 'JSON only.' });
      let b; try { b = JSON.parse(await readBody(req)); } catch { return send(400, { error: 'Bad request.' }); }
      const bad = checkPin(b && b.pin); if (bad) return send(bad.code, { error: bad.error });
      const a = Object.hasOwn(byId, b.id) ? byId[b.id] : null;
      if (!a || !a.container) return send(404, { error: 'No Docker container found for that app.' });
      if (a.restartingUntil > Date.now()) return send(409, { error: 'Already restarting.' });
      restart(a);
      return send(202, { ok: true });
    }
    const f = req.method === 'GET' && Object.hasOwn(FILES, url) && FILES[url];
    if (!f) return send(404, { error: 'Not found.' });
    res.writeHead(200, {
      'Content-Type': f.type, 'Cache-Control': f.type.startsWith('font') ? 'max-age=31536000' : 'no-cache',
      'Content-Security-Policy': "default-src 'self'; connect-src 'self' " + [...ORIGINS].join(' ') + "; frame-ancestors 'none'"
    });
    res.end(f.body);
  } catch (e) { console.error(e.message); if (!res.headersSent) send(500, { error: 'Server error.' }); }
});

if (!/^\d{4,8}$/.test(PIN)) { console.error('PIN must be 4 to 8 digits. Run setup.sh.'); process.exit(1); }
server.listen(PORT, () => {
  console.log('Home Console on port', PORT);
  every(3000, liveTick);
  every(15000, statusTick);
  setTimeout(() => every(30000, notesTick), 2000);
});
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => process.exit(0));
