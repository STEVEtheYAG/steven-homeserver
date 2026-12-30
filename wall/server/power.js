// Electricity use from Powershop's own usage page. There is no official way in, so this reads the page the account holder sees,
// using the sign-in that scripts/powershop.sh saved. It never sees the password. Best is the "remember me" one (key.token), which
// lasts weeks. The plain one (key.sess) ends when it's left alone, so that one gets a quick visit every 20 minutes to keep it going.
const fs = require('node:fs'), path = require('node:path');
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], KEEP = 60, SITE = 'https://secure.powershop.com.au';
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Melbourne' }).format(new Date());

// Each half hour is a table cell: <td class="interval" data-date="Dec 22" data-time="12:00 AM - 12:30 AM" data-usage="0.123 kWh">
function read(html, now = today()) {
  const days = {};
  for (const [, cell] of html.matchAll(/<td\b([^>]*\bclass="[^"]*\binterval\b[^"]*"[^>]*)>/gi)) {
    const get = k => new RegExp(`data-${k}="([^"]*)"`, 'i').exec(cell)?.[1].trim() || '', d = /^([a-z]{3})[a-z]*\.? (\d{1,2})$/i.exec(get('date')), t = /^(\d{1,2}):(\d\d)\s*([ap])m/i.exec(get('time')), u = /^([\d.]+)\s*kwh/i.exec(get('usage'));
    const m = d ? MON.indexOf(d[1].toLowerCase()) : -1; if (m < 0 || !t || !u || !Number.isFinite(+u[1])) continue;
    // The page leaves the year out: it's the latest one that isn't in the future
    const md = `${String(m + 1).padStart(2, '0')}-${d[2].padStart(2, '0')}`, y = +now.slice(0, 4), k = `${y}-${md}` <= now ? `${y}-${md}` : `${y - 1}-${md}`;
    (days[k] ||= Array(48).fill(null))[(+t[1] % 12 + (t[3].toLowerCase() === 'p' ? 12 : 0)) * 2 + (+t[2] >= 30 ? 1 : 0)] = +u[1];
  }
  return days;
}
class Power {
  constructor(dir, { url = SITE, changed, every = 3 * 36e5, visit = 20 * 6e4 }) {
    Object.assign(this, { url, changed, every, visit, key: null, days: {}, at: 0, why: '', keyFile: path.join(dir, 'powershop.json'), file: path.join(dir, 'power.json') });
    try { this.key = JSON.parse(fs.readFileSync(this.keyFile, 'utf8')); } catch { /* not connected yet */ }
    try { ({ days: this.days, at: this.at } = JSON.parse(fs.readFileSync(this.file, 'utf8'))); } catch { /* first run */ }
  }
  get set() { return !!(this.key?.token || this.key?.sess); }
  start() {
    if (!this.set) return;
    if (this.key.sess) setInterval(() => { if (!this.busy && this.why !== 'key') this.page('/properties').then(() => this.keep(), e => { if (e.key) { this.why = 'key'; this.changed(); } }); }, this.visit).unref();
    const go = async () => { const ok = await this.get(); setTimeout(go, ok || this.why === 'key' ? this.every : 15 * 6e4).unref(); }; go();
  }
  keep() { if (this.fresh) { this.fresh = false; this.save(this.keyFile, this.key); } }
  save(f, d) { fs.writeFileSync(f + '.tmp', JSON.stringify(d), { mode: 0o600 }); fs.renameSync(f + '.tmp', f); }
  // One page, following Powershop's own redirects only, and keeping the sign-in fresh when they renew it
  async page(p, jar = {}) {
    let u = new URL(p, this.url);
    for (let i = 0; i < 6; i++) {
      if (u.origin !== new URL(this.url).origin) throw new Error('Powershop sent us somewhere else');
      const r = await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(30000), headers: { 'User-Agent': 'family-wall (home use)', Accept: 'text/html', Cookie: Object.entries({ ...jar, ...(this.key.token ? { remember_user_token: this.key.token } : { [this.key.name]: this.key.sess }) }).map(([k, v]) => `${k}=${v}`).join('; ') } });
      for (const c of r.headers.getSetCookie()) { const [, k, v] = /^([^=;]+)=([^;]*)/.exec(c) || []; if (!k) continue; const mine = this.key.token ? 'remember_user_token' : this.key.name; if (k === mine) { if (v) { this.key[this.key.token ? 'token' : 'sess'] = v; this.fresh = true; } } else jar[k] = v; }
      if (r.status >= 300 && r.status < 400) { u = new URL(r.headers.get('location'), u); await r.body?.cancel(); continue; }
      if (r.status === 401 || /sign_?in|login/i.test(u.pathname)) throw Object.assign(new Error('The sign-in has run out'), { key: true });
      if (!r.ok) throw new Error(`Powershop answered with error ${r.status}`);
      const html = await r.text(); if (/type="password"/i.test(html)) throw Object.assign(new Error('The sign-in has run out'), { key: true });
      return { html, path: u.pathname };
    }
    throw new Error('Powershop kept redirecting');
  }
  // Powershop's own name for its plain sign-in, from the login page
  async plain() {
    const r = await fetch(this.url, { redirect: 'manual', signal: AbortSignal.timeout(30000), headers: { 'User-Agent': 'family-wall (home use)', Accept: 'text/html' } }); await r.body?.cancel();
    return r.headers.getSetCookie().map(c => c.split('=')[0]).find(k => /^_pow/i.test(k));
  }
  // Which electricity account to read: each account on the first page, then its Usage page, until one has a half-hourly report.
  // Gas accounts and homes that were moved out of don't have one.
  async find(jar) {
    const links = (html, re) => [...new Set([...html.matchAll(/href="([^"]+)"/g)].map(m => m[1].replace(/&amp;/g, '&')).filter(h => re.test(h)))];
    const first = await this.page('/properties', jar), from = links(first.html, /\/customers\/\d+\/(balance|usage)\b/); if (/\/customers\/\d+/.test(first.path)) from.unshift(first.path);
    for (const a of from.slice(0, 8)) {
      const acct = (await this.page(a, jar)).html, use = links(acct, /\/customers\/\d+\/usage\b/)[0]; if (!use) continue;
      const m = /\/properties\/(\d+)\/usage_report/.exec((await this.page(use, jar)).html); if (m) return m[1];
    }
    throw new Error('Couldn’t find an electricity account with a smart meter on Powershop');
  }
  async look() {
    const jar = {};
    if (!this.key.home) { this.key.home = await this.find(jar); this.fresh = true; }
    const got = read((await this.page(`/properties/${this.key.home}/usage_report`, jar)).html); if (!Object.keys(got).length) throw new Error('No usage on Powershop’s page. It may have changed');
    return got;
  }
  async get() {
    if (this.busy) return this.busy;
    return this.busy = (async () => {
      try {
        const got = await this.look(); Object.assign(this.days, got); for (const k of Object.keys(this.days).sort().slice(0, -KEEP)) delete this.days[k];
        this.at = Date.now(); this.why = ''; this.save(this.file, { days: this.days, at: this.at }); return true;
      } catch (e) { this.why = e.key ? 'key' : 'off'; console.warn('Powershop:', e.message); return false; }
      finally { this.keep(); this.busy = null; this.changed(); }
    })();
  }
  // A day counts only when nearly every half hour is in, so a part day is never shown as a low one. Clocks going forward leave 46.
  view() { const e = Object.entries(this.days).sort(([a], [b]) => a < b ? -1 : 1).filter(([, h]) => h.filter(x => x !== null).length >= 46).slice(-14); return { set: this.set, why: this.why, at: this.at, days: e.map(([d, h]) => ({ d, t: Math.round(h.reduce((a, b) => a + (b || 0), 0) * 10) / 10, h })) }; }
}
module.exports = { Power, read };
