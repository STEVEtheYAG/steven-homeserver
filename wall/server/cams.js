// eufy cameras, through the camera link running beside the wall (scripts/cameras.sh). Only this server can reach the link:
// screens get pictures and video from here, after signing in, and only of cameras shared with the wall's own eufy account.
const http = require('node:http');
const SEEN = new Set(['motion', 'personDetected', 'strangerDetected', 'doorbellPress', 'petDetection', 'dogDetected', 'vehicleDetected', 'packageDelivered', 'soundDetected', 'cryingDetected']);
const idOf = sn => 'eufy.' + sn.toLowerCase(), SN = /^[A-Za-z0-9]{6,40}$/;

// Why eufy said no, in words for the wall. Only eufy's own short message is passed on, never anything personal in it.
const FRESH = 3 * 6e4, NEWER = 'The letters changed. Type these new ones.';
function reason(e) {
  const m = String(e?.message || e), n = +(/\(\d+\/(-?\d+)\)/.exec(m)?.[1] || 0), safe = m.split(' | data=')[0].replace(/^\S*\/\S* failed \([^)]*\):\s*/, '').replace(/\S+@\S+/g, 'the account').replace(/[{[].*/s, '').slice(0, 110).trim();
  const tag = n ? ` (eufy code ${n})` : '';
  if (m === 'The connection dropped' || m === 'Not connected') return 'The camera link restarted, so those letters no longer count. New ones appear here in a minute.';
  if (m === 'No answer') return 'eufy took too long to answer. Wait a minute, then get new letters.';
  if (n === 26161 || /too (frequent|many)|frequently/i.test(m)) return `eufy says there were too many tries${tag}. Leave it alone for a few hours, then get new letters.`;
  if (n === 10019 || /locked|disabled/i.test(m)) return `eufy has locked sign-ins for now${tag}. Leave it for at least 10 minutes, then get new letters.`;
  if (n === 26108 || /password/i.test(m)) return `eufy says the email or password is wrong${tag}. Run cameras.sh on the server again.`;
  return `eufy said no: ${safe || 'no reason given'}${tag}`;
}

class Cams {
  constructor({ url, video, shown, changed, wait = 5000, most = 5 * 6e4 }) { Object.assign(this, { url, video, shown, changed, wait, most, ok: false, set: false, auth: { state: 'off' }, cams: new Map(), why: '', found: null, n: 0, calls: new Map(), kept: new Map() }); }
  start() { this.connect(); setInterval(() => this.fill().catch(() => {}), 10 * 6e4).unref(); }
  connect() {
    let ws; try { ws = this.ws = new WebSocket(this.url.replace(/^http/, 'ws') + '/ws'); } catch { return; }
    ws.onmessage = e => { try { this.hear(JSON.parse(e.data)); } catch (x) { console.warn('Cameras:', x.message); } };
    ws.onerror = () => {};
    ws.onclose = () => {
      if (this.ws !== ws) return;
      const was = this.ok || this.auth.state !== 'off'; this.ok = false; this.found = null; clearTimeout(this.stale); this.auth = { state: 'off' };
      for (const c of this.calls.values()) c.no(new Error('The connection dropped')); this.calls.clear();
      if (was) { console.warn('Cameras: the camera link stopped answering'); this.changed(); }
      // Until the cameras are set up there is nothing to find, so look less often
      setTimeout(() => this.connect(), this.set ? this.wait : this.wait * 6).unref();
    };
  }
  hear(m) {
    if (m.id !== undefined) { const c = this.calls.get(m.id); this.calls.delete(m.id); return c && (m.ok ? c.ok(m) : c.no(new Error(String(m.error || 'Refused')))); }
    if (m.event === 'hello') { this.set = true; return this.signin(m.auth); }
    if (m.event === 'auth') return this.signin(m);
    if (m.event === 'ready') return this.signin({ state: 'ok' });
    const c = typeof m.deviceSn === 'string' && this.cams.get(idOf(m.deviceSn)); if (!c) return;
    if (SEEN.has(m.event)) { c.saw = Date.now(); if (m.event === 'doorbellPress') c.rang = c.saw; c.what = m.event === 'doorbellPress' ? 'ring' : /person|stranger/i.test(m.event) ? 'person' : 'move'; this.tell(c); }
    else if (m.event === 'batteryLevel' && Number.isFinite(+m.to)) { c.battery = Math.round(+m.to); this.tell(c); }
    else if (m.event === 'eventImageUpdated' || m.event === 'lastScreenUpdated') { this.kept.delete(c.id); c.pic++; this.tell(c); }
  }
  signin(a) {
    const image = a.state === 'require_captcha' && /^data:image\/[a-z+]+;base64,[A-Za-z0-9+/=]+$/.test(a.image || '') ? a.image : '';
    const same = image && image === this.auth.image; if (!same) { clearTimeout(this.stale); if (image) { this.stale = setTimeout(() => { this.auth = { ...this.auth, old: true }; this.changed(); }, FRESH); this.stale.unref(); } }
    const old = same && this.auth.old; if (a.state === 'ok') this.why = '';
    this.auth = { state: ['ok', 'require_2fa', 'require_captcha', 'reauth'].includes(a.state) ? a.state : 'pending', image, ...(old ? { old } : {}) }; this.ok = a.state === 'ok'; this.changed();
    if (this.ok) this.fill().catch(e => console.warn('Cameras:', e.message));
  }
  ask(d, ms = 20000) {
    return new Promise((ok, no) => {
      if (this.ws?.readyState !== 1) return no(new Error('Not connected'));
      const id = ++this.n, t = setTimeout(() => { this.calls.delete(id); no(new Error('No answer')); }, ms);
      this.calls.set(id, { ok: r => { clearTimeout(t); ok(r); }, no: e => { clearTimeout(t); no(e); } }); this.ws.send(JSON.stringify({ id, ...d }));
    });
  }
  async fill() {
    if (!this.ok) return;
    const { devices } = await this.ask({ cmd: 'devices.list' }, 60000), next = new Map();
    for (const d of devices || []) {
      if (!d.stream || !SN.test(d.sn || '')) continue;
      const id = idOf(d.sn), old = this.cams.get(id), b = +d.state?.battery;
      next.set(id, { pic: 0, saw: 0, what: '', ...old, id, sn: d.sn, n: String(d.name || d.modelName || 'Camera').slice(0, 60), h264: /^T84[01]0/.test(d.model || d.sn), wired: d.power !== 'battery', battery: d.power === 'battery' && Number.isFinite(b) ? Math.round(b) : null });
    }
    if (!this.cams.size && next.size) console.log(`Cameras: connected, ${next.size} found`);
    this.cams = next; this.found = next.size; this.changed();
  }
  tell() { clearTimeout(this.t); this.t = setTimeout(() => this.changed(), 150); }
  card({ id, n, wired, battery, saw, what, pic, rang }) { return { id, n, s: 'camera', a: { wired, battery, saw, what, pic, ...(rang ? { rang } : {}) } }; }
  view() { return { set: this.set, ok: this.ok, auth: { ...this.auth, why: this.why, found: this.ok ? this.found : null }, all: this.ok ? this.list() : [], e: Object.fromEntries(this.shown().filter(id => id.startsWith('eufy.')).map(id => [id, this.cams.has(id) ? this.card(this.cams.get(id)) : { id, s: this.ok && this.cams.size ? 'gone' : 'unavailable' }])) }; }
  list() { return [...this.cams.values()].map(c => this.card(c)); }
  // eufy emails a code, or shows a picture of letters, the first time. Someone at home types it on the wall.
  // eufy's letters only last a few minutes, and every wrong try brings a lockout closer, so old ones are never sent.
  async code(v, image) {
    const t = typeof v === 'string' ? v.trim() : ''; if (!/^[A-Za-z0-9]{3,12}$/.test(t)) throw Object.assign(new Error('Not a code'), { code: 400 });
    if (!/^require/.test(this.auth.state)) throw Object.assign(new Error('Nothing to answer'), { code: 400 });
    const letters = this.auth.state === 'require_captcha';
    if (letters && image && this.auth.image && !this.auth.image.endsWith(image)) { this.why = NEWER; this.changed(); return this.auth.state; }
    if (this.auth.old) throw Object.assign(new Error('Those letters are too old'), { code: 400 });
    return this.step({ cmd: 'auth.submit', [letters ? 'captcha' : 'code']: t }, letters ? 'eufy didn’t accept those letters. Try these new ones.' : 'eufy didn’t accept that code. Try again.');
  }
  async step(d, no) {
    this.why = '';
    try { const { auth } = await this.ask(d, 60000); if (/^require/.test(auth?.state)) this.why = auth.state === 'require_2fa' && d.captcha ? '' : no; this.signin(auth || {}); return this.auth.state; }
    catch (e) { this.why = reason(e); this.auth = this.auth.image ? { ...this.auth, old: true } : this.auth; this.changed(); throw e; }
  }
  again() { return this.step({ cmd: 'auth.retrigger' }, ''); }
  look() { return this.fill(); }
  on(id) { const c = this.cams.get(id); if (!c) throw Object.assign(new Error('No such camera'), { code: 404 }); if (!this.ok) throw Object.assign(new Error('Not connected'), { code: 503 }); return c; }
  // A battery camera is never woken for a still. A plugged-in one gives a fresh picture, at most once a minute.
  async still(id) {
    const c = this.on(id), k = this.kept.get(id); if (k && Date.now() - k.at < 6e4) return k.jpg;
    const jpg = (async () => { const r = await fetch(`${this.url}/snapshot/${c.sn}?mode=${c.wired ? 'auto' : 'stored'}`, { signal: AbortSignal.timeout(40000) }); if (!r.ok || !/^image\//.test(r.headers.get('content-type') || '')) throw Object.assign(new Error('No picture yet'), { code: 404 }); return Buffer.from(await r.arrayBuffer()); })();
    this.kept.set(id, { at: Date.now(), jpg }); jpg.catch(() => { if (this.kept.get(id)?.jpg === jpg) this.kept.delete(id); }); return jpg;
  }
  // The camera is read straight from the link: its own list of streams is only written when it starts, so it lacks cameras shared later.
  // Live video, as a stream of JPEGs any browser can show. Closing the page closes the camera; nothing runs longer than `most`.
  async live(id, res) {
    const c = this.on(id), name = `wall_${c.sn}`;
    const made = await fetch(`${this.video}/api/streams?name=${name}&src=${encodeURIComponent(`ffmpeg:http://127.0.0.1:3000/stream/${c.sn}#video=mjpeg#width=1280#async${c.h264 ? '#input=eufy_h264' : ''}`)}`, { method: 'PATCH', signal: AbortSignal.timeout(8000) });
    if (!made.ok) throw new Error(`Live view answered ${made.status}`); if (res.destroyed) return;
    const up = http.get(`${this.video}/api/stream.mjpeg?src=${name}`, r => {
      if (r.statusCode !== 200) { r.resume(); console.warn(`Cameras: live view answered ${r.statusCode}`); if (!res.headersSent) { res.writeHead(502); } return res.end(); }
      res.writeHead(200, { 'Content-Type': r.headers['content-type'] || 'multipart/x-mixed-replace; boundary=frame', 'Cache-Control': 'no-store' }); r.pipe(res);
    });
    const stop = () => { clearTimeout(t); up.destroy(); res.end(); }, t = setTimeout(stop, this.most);
    up.on('error', () => { clearTimeout(t); if (!res.headersSent) res.writeHead(502); res.end(); }); res.on('close', stop);
  }
}
module.exports = { Cams, idOf, reason };
