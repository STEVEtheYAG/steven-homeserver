// The wall's server. Plain Node, no packages.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto'), zlib = require('node:zlib');
const { Store } = require('./store'), { Weather } = require('./weather'), { badOp } = require('./rules'), { tally } = require('../public/groceries'), { Login } = require('./login'), { Home } = require('./ha'), { Cams } = require('./cams'), { Power } = require('./power'), { Music } = require('./music'), { Devices } = require('./devices'), { Calendar } = require('./calendar'), { NetTest } = require('./nettest'), { Voice } = require('./voice'), { Phones } = require('./phones');

const ROOT = path.join(__dirname, '..'), PUBLIC = path.join(ROOT, 'public'), DATA = process.env.DATA_DIR || path.join(ROOT, 'data'), PORT = +(process.env.PORT || 8090);
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const CSP = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors http://localhost:8123 http://192.168.0.215:8123 http://homeserver:8123";

// Every file is read once at start. The version is a fingerprint of them, so open screens know when to refresh.
const files = new Map(), hash = crypto.createHash('sha256');
(function walk(d) { for (const f of fs.readdirSync(d).sort()) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else { const b = fs.readFileSync(p); files.set('/' + path.relative(PUBLIC, p).split(path.sep).join('/'), b); hash.update(f).update(b); } } })(PUBLIC);
// Each file's fingerprint, and a squeezed copy of the ones made of words
const packed = new Map([...files].map(([f, b]) => [f, { tag: `"${crypto.createHash('sha1').update(b).digest('hex').slice(0, 16)}"`, gz: /\.(js|css|html|svg|webmanifest)$/.test(f) ? zlib.gzipSync(b) : null }]));
const version = hash.digest('hex').slice(0, 12), build = { version, commit: (process.env.GIT_SHA || '').slice(0, 7), at: process.env.BUILT_AT || '' };

const store = new Store(DATA, path.join(__dirname, 'seed.json'));
if (store.note) console.warn(store.note);
const login = new Login(DATA), OPEN = /^\/(login\.(css|js)|icon\.svg|phone-icon\.png|phone\.webmanifest|fonts\/[\w-]+\.woff2)$/; // what a screen may load before it signs in
if (!login.ready) console.warn('No PIN yet, so the wall is locked. Run scripts/pin.sh');
const screens = new Set();
const send = (res, name, data) => res.write(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`);
const all = (name, data) => screens.forEach(s => send(s, name, data));
const weather = new Weather(DATA, { lat: process.env.LAT || '-38.10', lon: process.env.LON || '145.17', url: process.env.WEATHER_URL }, () => all('weather', { data: weather.data, online: weather.online }));

const shown = () => [...new Set(Object.entries(store.recs).filter(([k]) => k.startsWith('hc/')).map(([, r]) => r.v.e))], news = () => all('home', homeView());
const ha = new Home(DATA, { url: process.env.HA_URL || 'http://host.docker.internal:8123', shown, watched: () => screens.size > 0, changed: news });
const phones = new Phones(DATA, ha);
const cams = new Cams({ url: process.env.CAMS_URL || 'http://eufy-bridge:3000', video: process.env.VIDEO_URL || 'http://eufy-bridge:1984', shown, changed: news });
const power = new Power(DATA, { url: process.env.POWER_URL, changed: news });
const devices = new Devices(DATA);
const nettest = new NetTest({ url: process.env.SPEED_URL, router: () => server().mon?.home?.find(d => d.what === 'router')?.ip });
const music = new Music(DATA, ha); ha.also = id => music.uses(id);
const voice = new Voice(DATA, music, { url: process.env.EARS_URL, auth: process.env.SPOTIFY_AUTH, api: process.env.SPOTIFY_API });
// Things going on and off the shopping list are counted here (sc/ records), whichever screen, voice or plan they came from
const save = ops => { ops = [...ops, ...tally(store.recs, ops)]; const rev = store.apply(ops); all('changes', { rev, ops }); if (ops.some(([k]) => k.startsWith('hc/'))) news(); };
const calendar = new Calendar(DATA, { url: process.env.CAL_URL, store, changed: news, apply: ops => { const good = ops.filter(op => { const why = badOp(op); if (why) console.warn('Calendar:', why); return !why; }); if (good.length) save(good); } });
const homeView = () => { music.remember(); music.fresh(); music.keep(); const { e, ...cam } = cams.view(), h = ha.view(); return { ...h, e: { ...h.e, ...e }, cam, power: power.view(), music: music.view(), cal: calendar.view() }; };

function server() {
  const mem = () => { try { const t = fs.readFileSync('/proc/meminfo', 'utf8'), g = k => +new RegExp(`${k}:\\s+(\\d+)`).exec(t)[1] * 1024; return [g('MemTotal') - g('MemAvailable'), g('MemTotal')]; } catch { return [os.totalmem() - os.freemem(), os.totalmem()]; } };
  const temp = () => { try { const t = fs.readdirSync('/sys/class/thermal').filter(z => z.startsWith('thermal_zone')).map(z => +fs.readFileSync(`/sys/class/thermal/${z}/temp`, 'utf8') / 1000).filter(t => t > 5 && t < 120); return t.length ? Math.round(Math.max(...t)) : null; } catch { return null; } };
  // Left here every few seconds by monitor/monitor.py, which runs on the server itself. Old numbers are worse than none
  const mon = () => { try { const f = path.join(DATA, 'stats.json'); if (fs.statSync(f).size > 1e5) return null; const m = JSON.parse(fs.readFileSync(f, 'utf8')); return Math.abs(Date.now() / 1000 - m.at) < 90 ? { ...m, home: devices.with(m.home) } : null; } catch { return null; } };
  const d = fs.statfsSync(DATA);
  return { load: Math.min(100, Math.round(os.loadavg()[0] / os.cpus().length * 100)), mem: mem(), disk: [(d.blocks - d.bfree) * d.bsize, d.blocks * d.bsize], temp: temp(), up: Math.round(os.uptime()), online: weather.online, build, mon: mon() };
}
const body = (req, max = 2e6, raw = false) => new Promise((ok, no) => { let n = 0; const b = []; req.on('data', c => { if ((n += c.length) > max) { no(Object.assign(new Error('Too big'), { code: 413 })); req.destroy(); } else b.push(c); }); req.on('end', () => ok(raw ? Buffer.concat(b) : Buffer.concat(b).toString())); req.on('error', no); });
const json = (res, code, d) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(d)); };
// Only answer to home addresses, so a web page elsewhere can't reach the wall through someone's browser
const home = h => { h = (h || '').replace(/:\d+$/, '').toLowerCase(); return h === 'localhost' || /^[a-z0-9-]+$/.test(h) || /\.(local|lan|home|ts\.net)$/.test(h) || /^(127|10|192\.168|172\.(1[6-9]|2\d|3[01])|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7]))\.[\d.]+$/.test(h); };

const app = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://wall'), p = url.pathname;
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer');
    if (!home(req.headers.host)) return json(res, 403, { error: 'This address isn’t allowed' });
    if (p === '/health') return json(res, 200, { ok: true, rev: store.rev, version });
    const me = login.ok(req.headers.cookie);
    if (p === '/api/login' && req.method === 'GET') return json(res, 200, { ready: login.ready, me });
    if (p === '/api/login' && req.method === 'POST') {
      if (req.headers['x-wall'] !== '1' || !/^application\/json/.test(req.headers['content-type'] || '')) return json(res, 403, { error: 'Not from the wall' });
      if (!login.ready) return json(res, 503, { error: 'No PIN has been chosen yet' });
      let d; try { d = JSON.parse(await body(req, 1000)); } catch (e) { return json(res, e.code || 400, { error: 'Couldn’t read that' }); }
      const r = login.try(d?.pin);
      if (r.wait) return json(res, 429, { wait: r.wait });
      if (!r.token) return json(res, 401, { error: 'That’s not the PIN. Try again.' });
      res.setHeader('Set-Cookie', `wall=${r.token}; Max-Age=${r.age}; Path=/; HttpOnly; SameSite=Strict`);
      return json(res, 200, { ok: true });
    }
    if (!me && p.startsWith('/api/')) return json(res, 401, { error: 'Sign in first' });
    if (p === '/api/live' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      res.write('retry: 2000\n\n');
      send(res, 'hello', { rev: store.rev, recs: store.recs, version, weather: { data: weather.data, online: weather.online }, home: homeView() });
      screens.add(res); req.on('close', () => screens.delete(res)); return;
    }
    if (p === '/api/server' && req.method === 'GET') return json(res, 200, server());
    if (p === '/api/nettest' && req.method === 'POST') {
      if (req.headers['x-wall'] !== '1') return json(res, 403, { error: 'Not from the wall' });
      return json(res, 200, await nettest.run());
    }
    if (p === '/api/device' && req.method === 'POST') {
      if (req.headers['x-wall'] !== '1' || !/^application\/json/.test(req.headers['content-type'] || '')) return json(res, 403, { error: 'Not from the wall' });
      let d; try { d = JSON.parse(await body(req, 1000)); } catch (e) { return json(res, e.code || 400, { error: 'Couldn’t read that' }); }
      try { devices.name(d?.id, d?.n); return json(res, 200, { ok: true }); } catch (e) { console.warn('Devices:', e.message); return json(res, e.code === 400 ? 400 : 500, { error: 'It didn’t save' }); }
    }
    if (p === '/api/home' && req.method === 'GET') return json(res, 200, { ok: ha.ok, list: [...ha.list(), ...cams.list(), ...(power.view().set ? [{ id: 'power.powershop', n: 'Electricity', s: 'power', a: {} }] : []), ...(music.view().set ? [{ id: 'music.main', n: 'Music', s: 'music', a: {} }] : [])] });
    if (p === '/api/home' && req.method === 'POST') {
      if (req.headers['x-wall'] !== '1' || !/^application\/json/.test(req.headers['content-type'] || '')) return json(res, 403, { error: 'Not from the wall' });
      let d; try { d = JSON.parse(await body(req, 1000)); } catch (e) { return json(res, e.code || 400, { error: 'Couldn’t read that' }); }
      try { await ha.act(d?.id, d?.do, d?.v); return json(res, 200, { ok: true }); } catch (e) { console.warn('Home Assistant:', e.message); return json(res, e.code || 502, { error: 'It didn’t work' }); }
    }
    // Send to phone. GET says which phones can get an alert
    if (p === '/api/send' && req.method === 'GET') { try { return json(res, 200, await phones.ready()); } catch (e) { console.warn('Send to phone:', e.message); return json(res, 502, { error: 'Can’t reach Home Assistant' }); } }
    if (p === '/api/send' && req.method === 'POST') {
      if (req.headers['x-wall'] !== '1' || !/^application\/json/.test(req.headers['content-type'] || '')) return json(res, 403, { error: 'Not from the wall' });
      let d; try { d = JSON.parse(await body(req, 1000)); } catch (e) { return json(res, e.code || 400, { error: 'Couldn’t read that' }); }
      try { return json(res, 200, { ok: true, n: await phones.send(store.recs, d || {}) }); } catch (e) { console.warn('Send to phone:', e.message); return json(res, e.say ? e.code : 502, { error: 'It didn’t send', ...(e.say ? { say: e.say } : {}) }); }
    }
    const pic = /^\/api\/cam\/(eufy\.[a-z0-9]{6,40})\/(still|live)$/.exec(p);
    if (pic && req.method === 'GET') {
      try { if (pic[2] === 'live') return await cams.live(pic[1], res); const b = await cams.still(pic[1]); res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' }); return res.end(b); } catch (e) { return json(res, e.code >= 400 ? e.code : 502, { error: 'No picture' }); }
    }
    if (p === '/api/music' && req.method === 'GET') { try { const [recent, lists] = await Promise.all([music.played(), music.playlists()]); return json(res, 200, { recent, lists }); } catch (e) { console.warn('Music:', e.message); return json(res, e.code === 409 ? 409 : 502, { error: 'Couldn’t get the playlists' }); } }
    if (p === '/api/music' && req.method === 'POST') {
      if (req.headers['x-wall'] !== '1' || !/^application\/json/.test(req.headers['content-type'] || '')) return json(res, 403, { error: 'Not from the wall' });
      let d; try { d = JSON.parse(await body(req, 1000)); } catch (e) { return json(res, e.code || 400, { error: 'Couldn’t read that' }); }
      try { await music.act(d); return json(res, 200, { ok: true }); } catch (e) { console.warn('Music:', e.message); return json(res, e.code >= 400 ? e.code : 502, { error: 'It didn’t work', ...(e.say ? { say: e.say } : {}) }); }
    }
    if (p === '/api/music/find' && req.method === 'POST') {
      if (req.headers['x-wall'] !== '1' || !/^application\/json/.test(req.headers['content-type'] || '')) return json(res, 403, { error: 'Not from the wall' });
      let d; try { d = JSON.parse(await body(req, 1000)); } catch (e) { return json(res, e.code || 400, { error: 'Couldn’t read that' }); }
      if (typeof d?.q !== 'string' || !d.q.trim() || d.q.length > 60) return json(res, 400, { error: 'Nothing to look for' });
      try { return json(res, 200, { songs: await voice.find(d.q) }); } catch (e) { console.warn('Song search:', e.message); return json(res, 502, { why: voice.why(e) }); }
    }
    if (p === '/api/voice' && req.method === 'POST') {
      if (req.headers['x-wall'] !== '1' || req.headers['content-type'] !== 'audio/wav') return json(res, 403, { error: 'Not from the wall' });
      try { return json(res, 200, await voice.hear(await body(req, 2e6, true))); } catch (e) { console.warn('Voice:', e.message); return json(res, e.code >= 400 ? e.code : 502, { error: 'It didn’t work' }); }
    }
    const art = /^\/api\/music\/art\/(now|last|[0-9a-f]{12})$/.exec(p);
    if (art && req.method === 'GET') { try { const x = await music.picture(art[1]); res.writeHead(200, { 'Content-Type': x.type, 'Cache-Control': 'private, max-age=3600' }); return res.end(x.b); } catch (e) { return json(res, e.code >= 400 ? e.code : 502, { error: 'No picture' }); } }
    if (p === '/api/cam/code' && req.method === 'POST') {
      if (req.headers['x-wall'] !== '1' || !/^application\/json/.test(req.headers['content-type'] || '')) return json(res, 403, { error: 'Not from the wall' });
      let d; try { d = JSON.parse(await body(req, 1000)); } catch (e) { return json(res, e.code || 400, { error: 'Couldn’t read that' }); }
      try { if (d?.look) await cams.look(); else if (d?.again) await cams.again(); else await cams.code(d?.code, typeof d?.pic === 'string' ? d.pic : ''); return json(res, 200, { state: cams.auth.state }); } catch (e) { console.warn('Cameras:', e.message.split(' | data=')[0].slice(0, 200)); return json(res, e.code || 502, { error: cams.why || 'It didn’t work' }); }
    }
    // The kitchen screen says when it rests. monitor/screen.py reads this and dims it
    if (p === '/api/screen' && req.method === 'POST') {
      if (req.headers['x-wall'] !== '1' || !/^application\/json/.test(req.headers['content-type'] || '')) return json(res, 403, { error: 'Not from the wall' });
      let d; try { d = JSON.parse(await body(req, 100)); } catch (e) { return json(res, e.code || 400, { error: 'Couldn’t read that' }); }
      if (typeof d?.rest !== 'boolean') return json(res, 400, { error: 'Not allowed' });
      const f = path.join(DATA, 'screen.json'); fs.writeFileSync(f + '.new', JSON.stringify({ rest: d.rest })); fs.renameSync(f + '.new', f);
      return json(res, 200, { ok: true });
    }
    if (p === '/api/changes' && req.method === 'POST') {
      if (req.headers['x-wall'] !== '1' || !/^application\/json/.test(req.headers['content-type'] || '')) return json(res, 403, { error: 'Not from the wall' });
      let d; try { d = JSON.parse(await body(req)); } catch (e) { return json(res, e.code || 400, { error: 'Couldn’t read that' }); }
      if (!Array.isArray(d?.ops) || !d.ops.length || d.ops.length > 3000) return json(res, 400, { error: 'No changes' });
      const good = [], bad = []; for (const op of d.ops) { const why = badOp(op); if (why) bad.push([String(op?.[0]).slice(0, 90), why]); else good.push(op); }
      if (bad.length) console.warn('Refused:', JSON.stringify(bad).slice(0, 500));
      if (good.length) { save(good); calendar.heard(good); }
      return json(res, 200, { rev: store.rev, bad });
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'Not allowed' });
    const page = p === '/' || p === '/phone', phone = p === '/phone' || (p === '/' && !url.searchParams.has('wall') && /iPhone|iPod|Android.*Mobile/.test(req.headers['user-agent'] || ''));
    if (!me && !page && !OPEN.test(p)) return json(res, 401, { error: 'Sign in first' });
    const f = page ? (!me ? '/login.html' : phone ? '/phone.html' : '/index.html') : p, b = files.get(f);
    if (!b) return json(res, 404, { error: 'Not found' });
    const z = packed.get(f), head = { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': f.startsWith('/fonts/') ? 'public, max-age=604800' : 'no-cache', 'Content-Security-Policy': CSP, ETag: z.tag, Vary: 'Accept-Encoding' };
    // Nothing is sent again while it hasn't changed, and words travel squeezed
    if (req.headers['if-none-match'] === z.tag) { res.writeHead(304, head); return res.end(); }
    const gz = z.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || ''); res.writeHead(200, gz ? { ...head, 'Content-Encoding': 'gzip' } : head);
    res.end(req.method === 'HEAD' ? undefined : gz ? z.gz : b);
  } catch (e) { console.error(e); if (!res.headersSent) json(res, 500, { error: 'Couldn’t save. Nothing was lost on the screen.' }); else res.end(); }
});
setInterval(() => screens.forEach(s => s.write('event: beat\ndata: 1\n\n')), 15000).unref();
app.listen(PORT, () => { console.log(`Family wall on port ${PORT}, version ${version}, data in ${DATA}`); weather.start(); ha.start(); cams.start(); power.start(); calendar.start(); });
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { screens.forEach(r => r.end()); app.close(() => process.exit(0)); setTimeout(() => process.exit(0), 2000); });
