// Two-way sync with iCloud calendars, over CalDAV. iCloud can't tell us about changes, so this looks every minute.
// Each picked calendar's files are kept here with a link from every event on the wall to its place in iCloud.
// If both sides changed the same event, the iPhone wins. Nothing is ever deleted from iCloud unless someone tapped Remove on the wall.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), ics = require('./ics');
const BACK = 31, AHEAD = 370, UNDO = 10000, SITE = 'https://caldav.icloud.com/';
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: ics.HOME }).format(new Date());
const pick = v => ({ t: v.t, d: v.d, s: v.s, e: v.e, ...(v.a ? { a: 1 } : {}), ...(v.z ? { z: v.z } : {}) });
const same = (a, b) => ['t', 'd', 's', 'e', 'a', 'z'].every(k => typeof a[k] === 'number' && typeof b[k] === 'number' ? Math.abs(a[k] - b[k]) < 0.005 : (a[k] ?? null) === (b[k] ?? null));

// ---- XML, just enough for what a calendar server sends
const plain = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>|&(#x?[0-9a-f]+|\w+);/gi, (m, c, e) => c !== undefined ? c : e[0] === '#' ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e] ?? m);
const xesc = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt()};`);
function xml(text) {
  const root = { n: '', kids: [], text: '' }, up = [root];
  for (const m of text.matchAll(/<!\[CDATA\[[\s\S]*?\]\]>|<!--[\s\S]*?-->|<[?!][^>]*>|<(\/?)([\w.-]+:)?([\w.-]+)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>|[^<]+/g)) {
    const top = up.at(-1);
    if (m[3]) { if (m[1]) { if (up.length > 1) up.pop(); } else { const k = { n: m[3].toLowerCase(), at: m[4], kids: [], text: '' }; top.kids.push(k); if (!m[5]) up.push(k); } } else if (!/^<[?!](?!\[CDATA)/.test(m[0])) top.text += plain(m[0]);
  }
  return root;
}
const all = (x, n) => x.kids.flatMap(k => [...(k.n === n ? [k] : []), ...all(k, n)]), one = (x, n) => all(x, n)[0];
// The answers in a reply: address, and the properties the server really has
const answers = x => all(x, 'response').map(r => ({ href: (r.kids.find(k => k.n === 'href')?.text || '').trim(), gone: / 404\b/.test(r.kids.find(k => k.n === 'status')?.text || ''), prop: { n: '', text: '', kids: r.kids.filter(k => k.n === 'propstat' && !/ [45]\d\d\b/.test(one(k, 'status')?.text || '')).flatMap(k => one(k, 'prop')?.kids || []) } }));
const NS = 'xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:cs="http://calendarserver.org/ns/"';

class Dav {
  constructor(acct, site = SITE) { this.acct = acct; this.site = site; }
  allowed(u) { const s = new URL(this.site); return u.origin === s.origin || (s.hostname.endsWith('.icloud.com') && u.protocol === 'https:' && u.hostname.endsWith('.icloud.com')); }
  async ask(method, url, { body, depth, head = {} } = {}) {
    let u = new URL(url, this.site);
    for (let i = 0; i < 5; i++) {
      if (!this.allowed(u)) throw new Error('iCloud sent us somewhere else');
      const r = await fetch(u, { method, body, redirect: 'manual', signal: AbortSignal.timeout(30000), headers: { 'User-Agent': 'family-wall', Authorization: 'Basic ' + Buffer.from(`${this.acct.user}:${this.acct.pass}`).toString('base64'), ...(body ? { 'Content-Type': 'application/xml; charset=utf-8' } : {}), ...(depth !== undefined ? { Depth: String(depth) } : {}), ...head } });
      if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { u = new URL(r.headers.get('location'), u); await r.body?.cancel(); continue; }
      const text = await r.text();
      if (r.status === 401) throw Object.assign(new Error('Apple didn’t accept the sign-in'), { key: true, status: 401 });
      if (!r.ok) throw Object.assign(new Error(`The calendar server answered ${r.status} to ${method}`), { status: r.status });
      return { text, url: u.href, etag: r.headers.get('etag') };
    }
    throw new Error('Too many redirects');
  }
  async find(url, depth, props) { const r = await this.ask('PROPFIND', url, { depth, body: `<?xml version="1.0" encoding="utf-8"?><d:propfind ${NS}><d:prop>${props}</d:prop></d:propfind>` }); return { at: r.url, list: answers(xml(r.text)) }; }
  async home() {
    const a = await this.find(this.site, 0, '<d:current-user-principal/>'), h = one(one(a.list[0]?.prop || xml(''), 'current-user-principal') || xml(''), 'href')?.text.trim(); if (!h) throw new Error('Couldn’t find that Apple account’s calendars');
    const b = await this.find(new URL(h, a.at).href, 0, '<c:calendar-home-set/>'), s = one(one(b.list[0]?.prop || xml(''), 'calendar-home-set') || xml(''), 'href')?.text.trim(); if (!s) throw new Error('Couldn’t find that Apple account’s calendars');
    return new URL(s, b.at).href;
  }
  async calendars() {
    const r = await this.find(this.acct.home, 1, '<d:resourcetype/><d:displayname/><d:current-user-privilege-set/><c:supported-calendar-component-set/><cs:getctag/><d:sync-token/>');
    return r.list.filter(x => one(one(x.prop, 'resourcetype') || xml(''), 'calendar')).filter(x => { const c = one(x.prop, 'supported-calendar-component-set'); return !c || !all(c, 'comp').length || all(c, 'comp').some(k => /name=["']VEVENT["']/i.test(k.at)); })
      .map(x => { const p = one(x.prop, 'current-user-privilege-set'), can = p ? all(p, 'privilege').flatMap(k => k.kids.map(q => q.n)) : ['all']; return { url: new URL(x.href, r.at).href, name: (one(x.prop, 'displayname')?.text || 'Calendar').trim(), rw: can.some(q => ['all', 'write', 'write-content', 'bind'].includes(q)), tag: (one(x.prop, 'getctag')?.text || one(x.prop, 'sync-token')?.text || '').trim() }; });
  }
  async etags(cal, from, to) {
    const z = k => k.replace(/-/g, '') + 'T000000Z';
    const r = await this.ask('REPORT', cal, { depth: 1, body: `<?xml version="1.0" encoding="utf-8"?><c:calendar-query ${NS}><d:prop><d:getetag/></d:prop><c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT"><c:time-range start="${z(ics.plus(from, -1))}" end="${z(ics.plus(to, 2))}"/></c:comp-filter></c:comp-filter></c:filter></c:calendar-query>` });
    return new Map(answers(xml(r.text)).filter(x => x.href && !x.gone && one(x.prop, 'getetag')).map(x => [new URL(x.href, r.url).href, one(x.prop, 'getetag').text.trim()]));
  }
  async files(cal, hrefs) {
    const out = [];
    for (let i = 0; i < hrefs.length; i += 50) {
      const r = await this.ask('REPORT', cal, { depth: 1, body: `<?xml version="1.0" encoding="utf-8"?><c:calendar-multiget ${NS}><d:prop><d:getetag/><c:calendar-data/></d:prop>${hrefs.slice(i, i + 50).map(h => `<d:href>${xesc(new URL(h).pathname)}</d:href>`).join('')}</c:calendar-multiget>` });
      for (const x of answers(xml(r.text))) { const t = one(x.prop, 'calendar-data')?.text; if (t?.trim()) out.push({ href: new URL(x.href, r.url).href, etag: one(x.prop, 'getetag')?.text.trim() || '', text: t.trim() + '\r\n' }); }
    }
    return out;
  }
  async put(href, text, etag) {
    const r = await this.ask('PUT', href, { body: text, head: { 'Content-Type': 'text/calendar; charset=utf-8', ...(etag ? { 'If-Match': etag } : { 'If-None-Match': '*' }) } });
    if (r.etag && !r.etag.startsWith('W/')) return { etag: r.etag, text };
    const g = await this.ask('GET', href); return { etag: g.etag || '', text: g.text };
  }
  async del(href, etag) { try { await this.ask('DELETE', href, { head: etag ? { 'If-Match': etag } : {} }); } catch (e) { if (e.status !== 404 && e.status !== 410) throw e; } }
}

// ---- a picture for each event, from its name
const ICONS = [[/millie|puppy|\bdog\b|\bvet\b|worming/i, 'paw-print'], [/birthday|\bbday\b/i, 'cake'], [/dinner|lunch|breakfast|brunch|restaurant|bbq/i, 'utensils'], [/doctor|\bdr\b|\bgp\b|dentist|check-?up|appointment|hospital|physio|scan|midwife/i, 'stethoscope'], [/\bwork\b|meeting|shift|interview/i, 'briefcase'], [/gym|run\b|yoga|pilates|swim|workout|exercise|training/i, 'dumbbell'], [/coffee|catch.?up/i, 'coffee'], [/shopping|groceries|woolworths|coles|aldi/i, 'shopping-cart'], [/\bcar\b|\brego\b|mechanic/i, 'car'], [/\bbill\b|\bdue\b|payment/i, 'receipt']];
const icon = t => ICONS.find(([re]) => re.test(t))?.[1] || 'calendar-days';

class Calendar {
  // store: the household data. apply(ops): save changes and show them on every screen
  constructor(dir, { url, store, apply, changed = () => {}, every = 60000, undo = UNDO }) {
    Object.assign(this, { url: url || SITE, store, apply, changed, every, undo, accounts: [], cache: new WeakMap(), ok: false, why: '', at: 0, keyFile: path.join(dir, 'calendar.json'), file: path.join(dir, 'calendar-links.json'), s: { objs: {}, links: {}, gone: {}, tags: {}, empty: {}, rw: {} } });
    try { this.accounts = JSON.parse(fs.readFileSync(this.keyFile, 'utf8')).accounts || []; } catch { /* not connected yet */ }
    try { Object.assign(this.s, JSON.parse(fs.readFileSync(this.file, 'utf8'))); } catch { /* first run */ }
  }
  static save(f, d) { fs.writeFileSync(f + '.tmp', JSON.stringify(d), { mode: 0o600 }); fs.renameSync(f + '.tmp', f); }
  keep() { const t = JSON.stringify(this.s); if (t !== this.kept) { Calendar.save(this.file, this.s); this.kept = t; } }
  view() { return { set: this.accounts.length > 0, ok: this.ok, why: this.why, at: this.at, n: this.cals().length, to: ['family', 'steven', 'tamara', 'ivy'].filter(w => this.target(w)) }; }
  cals() { return this.accounts.flatMap(a => a.cals.map(c => ({ ...c, rw: this.s.rw[c.url] ?? false, acct: a }))); }
  start() { if (this.accounts.length) this.soon(1000); }
  soon(ms) { const at = Date.now() + ms; if (this.timer && this.due <= at) return; clearTimeout(this.timer); this.due = at; this.timer = setTimeout(async () => { this.timer = null; await this.run(); this.soon(this.why === 'key' ? 30 * 60000 : this.every); }, ms); this.timer.unref(); }
  // Called with every change a screen makes
  heard(ops) {
    if (!this.accounts.length) return; let mine = false;
    for (const [k, r] of ops) if (k.startsWith('ev/')) { mine = true; const id = k.slice(3); if (r === null) { if (this.s.links[id]) this.s.gone[id] = Date.now(); } else delete this.s.gone[id]; }
    if (mine) { this.keep(); if (this.why !== 'key') this.soon(1500); }
  }
  async run() {
    if (this.busy) return this.busy;
    this.busy = (async () => {
      const was = JSON.stringify([this.ok, this.why]); let err = null;
      for (const a of this.accounts) try { await this.pull(a); } catch (e) { err = this.worst(err, e, a); }
      try { this.match(); await this.push(e => { err = this.worst(err, e); }); } catch (e) { err = this.worst(err, e); }
      this.keep(); this.ok = !err; this.why = err ? err.key ? 'key' : 'net' : ''; if (!err) this.at = Date.now();
      if (JSON.stringify([this.ok, this.why]) !== was) this.changed();
    })().finally(() => { this.busy = null; });
    return this.busy;
  }
  worst(a, e, acct) { console.warn(`Calendar${acct ? ` (${acct.who})` : ''}:`, e.message, e.cause?.code || ''); return a?.key ? a : e; }
  range() { const t = today(); return [ics.plus(t, -BACK), ics.plus(t, AHEAD)]; }
  seen(o) { const [from, to] = this.range(); let c = this.cache.get(o); if (c?.on !== from) { c = { on: from, list: null }; try { c.list = ics.expand(o.text, from, to); } catch (e) { console.warn('Calendar: skipped an event that couldn’t be read.', e.message); } this.cache.set(o, c); } return c.list; }
  setObj(href, cal, etag, text) { let id = '', busy = false; try { id = ics.uid(text); busy = ics.guests(text); } catch { /* seen() reports it */ } return this.s.objs[href] = { cal, etag, text, uid: id, guests: busy }; }

  // iCloud to here
  async pull(a) {
    const dav = new Dav(a, this.url), now = new Map((await dav.calendars()).map(c => [c.url, c])), [from, to] = this.range(); let lost = null;
    for (const c of a.cals) {
      const live = now.get(c.url); if (!live) { lost = new Error(`The calendar “${c.name}” wasn’t there. Its events were left as they are`); continue; }
      this.s.rw[c.url] = live.rw; const tag = live.tag && `${from} ${live.tag}`; if (tag && this.s.tags[c.url] === tag) continue;
      const list = await dav.etags(c.url, from, to), mine = Object.entries(this.s.objs).filter(([, o]) => o.cal === c.url);
      const missing = mine.filter(([h, o]) => !list.has(h) && this.seen(o)?.length);
      // A calendar that suddenly looks empty is checked twice before believing it
      if (!list.size && missing.length > 3 && !this.s.empty[c.url]) { this.s.empty[c.url] = 1; continue; }
      delete this.s.empty[c.url];
      const want = [...list].filter(([h, e]) => this.s.objs[h]?.etag !== e).map(([h]) => h);
      for (const f of await dav.files(c.url, want)) this.setObj(f.href, c.url, f.etag, f.text);
      for (const [h] of missing) delete this.s.objs[h];
      this.s.tags[c.url] = tag || 'seen';
    }
    if (lost) throw lost;
  }
  // Compare iCloud with the wall and bring the wall up to date
  match() {
    const cals = this.cals(), rank = new Map(cals.map((c, i) => [c.url, { ...c, i }])), S = this.s, recs = this.store.recs, [from, to] = this.range();
    for (const [h, o] of Object.entries(S.objs)) if (!rank.has(o.cal)) delete S.objs[h];
    const byUid = new Map(); for (const [href, o] of Object.entries(S.objs)) { if (!byUid.has(o.uid)) byUid.set(o.uid, []); byUid.get(o.uid).push([href, o]); }
    const want = new Map(), unread = new Set();
    for (const list of byUid.values()) {
      // The same event in two people's calendars shows once, as Family
      list.sort((a, b) => (rank.get(b[1].cal).rw - rank.get(a[1].cal).rw) || rank.get(a[1].cal).i - rank.get(b[1].cal).i);
      const [href, o] = list[0], c = rank.get(o.cal), who = new Set(list.map(([, x]) => rank.get(x.cal).who)).size > 1 ? 'family' : c.who, occ = this.seen(o); if (!occ) { unread.add(href); continue; }
      for (const { rid, v } of occ) want.set(`${o.uid}|${rid}`, { href, rid, v, who, ro: !c.rw || o.guests });
    }
    const linked = new Map(Object.entries(S.links).map(([id, l]) => [l.key, id])), ops = []; let top = Object.values(recs).reduce((m, r) => Math.max(m, r.o), 0);
    const loose = new Map(); for (const [k, r] of Object.entries(recs)) if (k.startsWith('ev/') && !S.links[k.slice(3)]) loose.set(`${r.v.t.trim().toLowerCase()}|${r.v.d}|${r.v.a ? 'a' : r.v.s}`, k.slice(3));
    for (const [key, w] of want) {
      let id = linked.get(key);
      if (!id) { const twin = `${w.v.t.toLowerCase()}|${w.v.d}|${w.v.a ? 'a' : w.v.s}`; id = loose.get(twin); if (id) { loose.delete(twin); S.links[id] = { who: recs[`ev/${id}`].v.who }; } else id = 'c' + crypto.createHash('sha256').update(key).digest('hex').slice(0, 20); }
      const l = S.links[id] ||= {}, rec = recs[`ev/${id}`]; if (S.gone[id] && !w.ro) { Object.assign(l, { key, href: w.href, rid: w.rid, cal: w.who, base: w.v }); continue; } delete S.gone[id];
      const news = !l.base || !same(l.base, w.v), who = l.who || w.who, take = !rec || news || w.ro || !!rec.v.ro;
      if (take) { const v = { id, ...w.v, who, i: rec && rec.v.t === w.v.t ? rec.v.i : icon(w.v.t), ...(w.ro ? { ro: 1 } : {}) }; if (!rec || JSON.stringify(Object.entries(rec.v).sort()) !== JSON.stringify(Object.entries(v).sort())) ops.push([`ev/${id}`, { o: rec ? rec.o : ++top, v }]); }
      else if (l.cal && l.cal !== w.who && rec.v.who === l.cal) ops.push([`ev/${id}`, { o: rec.o, v: { ...rec.v, who } }]); // the event was moved to another person's calendar
      Object.assign(l, { key, href: w.href, rid: w.rid, cal: w.who, base: w.v });
    }
    for (const [id, l] of Object.entries(S.links)) {
      if (want.has(l.key) || unread.has(l.href)) continue;
      const v = recs[`ev/${id}`]?.v, d = v || l.base; if (v && ((d.z || d.d) < from || d.d > to) && S.objs[l.href]) continue;
      if (v && (v.z || v.d) >= from) ops.push([`ev/${id}`, null]); delete S.links[id]; delete S.gone[id]; // older events stay on the wall
    }
    this.keep(); if (ops.length) this.apply(ops);
  }
  target(who) { const c = this.cals().filter(c => c.rw); return c.find(x => x.who === who) || (['family', 'ivy'].includes(who) ? c.find(x => x.who === 'family') || c[0] : undefined); }
  // Here to iCloud
  async push(fail) {
    const S = this.s, all = this.cals(); if (all.some(c => !S.tags[c.url])) return; // wait until every calendar has been read once
    const davOf = url => { const c = all.find(c => c.url === url); return c && new Dav(c.acct, this.url); };
    const step = async (href, f) => { try { await f(); } catch (e) { if (e.status === 412 || e.status === 404) { const o = S.objs[href]; if (o) { o.etag = ''; delete S.tags[o.cal]; } this.soon(3000); } else fail(e); } this.keep(); };
    const put = async (href, o, text) => { const r = await davOf(o.cal).put(href, text, o.etag); this.setObj(href, o.cal, r.etag, r.text); };
    for (const [id, at] of Object.entries(S.gone)) {
      const l = S.links[id], o = l && S.objs[l.href]; if (!o) { delete S.gone[id]; delete S.links[id]; continue; }
      const left = at + this.undo - Date.now(); if (left > 0) { this.soon(left + 100); continue; } // leave time for Undo
      await step(l.href, async () => { const text = ics.remove(o.text, l.rid); if (text === null) { await davOf(o.cal).del(l.href, o.etag); delete S.objs[l.href]; } else await put(l.href, o, text); delete S.gone[id]; delete S.links[id]; });
    }
    for (const [k, r] of Object.entries(this.store.recs)) {
      if (!k.startsWith('ev/')) continue; const id = k.slice(3), v = r.v, l = S.links[id];
      if (!l) {
        const c = (v.z || v.d) >= today() && v.d <= this.range()[1] && this.target(v.who); if (!c) continue;
        await step('', async () => { const n = ics.create(v), href = new URL(`${n.uid}.ics`, c.url.replace(/\/?$/, '/')).href, got = await davOf(c.url).put(href, n.text); this.setObj(href, c.url, got.etag, got.text); S.links[id] = { key: `${n.uid}|`, href, rid: '', cal: c.who, base: pick(v), ...(v.who !== c.who ? { who: v.who } : {}) }; });
        continue;
      }
      const o = S.objs[l.href]; if (!o || v.ro || S.gone[id]) continue;
      if (!same(l.base, v)) await step(l.href, async () => { await put(l.href, o, ics.change(o.text, l.rid, l.base, v)); l.base = pick(v); });
      if (v.who !== (l.who || l.cal)) {
        const c = this.target(v.who), now = S.objs[l.href];
        if (!c || c.url === o.cal || l.rid || !now) { l.who = v.who; continue; } // one repeat can't move alone, so only its colour changes
        await step(l.href, async () => { const n = ics.copy(now.text), href = new URL(`${n.uid}.ics`, c.url.replace(/\/?$/, '/')).href, old = l.href, got = await davOf(c.url).put(href, n.text); this.setObj(href, c.url, got.etag, got.text); const { cal, etag } = now; Object.assign(l, { key: `${n.uid}|`, href, cal: c.who }); if (c.who === v.who) delete l.who; else l.who = v.who; this.keep(); await davOf(cal).del(old, etag); delete S.objs[old]; });
      }
    }
  }
}
module.exports = { Calendar, Dav, xml };
