// Reads and edits one iCloud calendar file. Edits touch only what changed, so alarms, notes and places set on the phone survive.
const crypto = require('node:crypto'), ICAL = require('./vendor/ical.min.cjs');
const HOME = 'Australia/Melbourne', p2 = n => String(n).padStart(2, '0');

// ---- time zones. A "wall clock" is { y, m, d, h, i }
const zones = new Map();
function zone(tz) {
  if (!zones.has(tz)) { let f = null; try { f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }); } catch { /* not a zone this computer knows */ } zones.set(tz, f); }
  return zones.get(tz);
}
const clock = (ms, tz) => { const o = {}; for (const { type, value } of zone(tz).formatToParts(ms)) o[type] = +value; return { y: o.year, m: o.month, d: o.day, h: o.hour, i: o.minute, s: o.second }; };
const utc = c => Date.UTC(c.y, c.m - 1, c.d, c.h || 0, c.i || 0, c.s || 0);
const off = (ms, tz) => utc(clock(ms, tz)) - Math.floor(ms / 1000) * 1000;
const toMs = (c, tz) => { const g = utc(c); return g - off(g - off(g, tz), tz); };
const day = c => `${c.y}-${p2(c.m)}-${p2(c.d)}`;
const plus = (k, n) => new Date(Date.parse(k + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const gap = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const fromDay = (k, mins = 0) => { const [y, m, d] = plus(k, Math.floor(mins / 1440)).split('-').map(Number), r = ((mins % 1440) + 1440) % 1440; return { y, m, d, h: Math.floor(r / 60), i: r % 60 }; };

// ---- reading
const open = text => { const c = new ICAL.Component(ICAL.parse(text)); return Array.isArray(c) ? c[0] : c; };
const events = c => c.getAllSubcomponents('vevent');
const cOf = t => ({ y: t.year, m: t.month, d: t.day, h: t.hour, i: t.minute, s: t.second });
// Which zone a time is in: 'UTC', a known name, a zone described only in the file, or null for "wherever you are"
const tzOf = (prop, t) => t.isDate ? null : t.zone?.tzid === 'UTC' ? 'UTC' : prop?.getParameter('tzid') || null;
function msOf(t, tz) {
  if (!tz) return toMs(cOf(t), HOME);
  if (zone(tz)) return toMs(cOf(t), tz);
  return t.zone && t.zone.tzid !== 'floating' ? t.toJSDate().getTime() : toMs(cOf(t), HOME);
}
// The name of one repeat: the date, or the moment it was first due
const ridOf = (t, tz) => t.isDate ? day(cOf(t)).replace(/-/g, '') : new Date(msOf(t, tz)).toISOString().replace(/[-:]|\.\d+/g, '');
const isRepeat = e => !!(e.getFirstProperty('rrule') || e.getFirstProperty('rdate'));

function span(e) {
  const sp = e.getFirstProperty('dtstart'); if (!sp) return null;
  const s = sp.getFirstValue(), tz = tzOf(sp, s), ep = e.getFirstProperty('dtend'), du = e.getFirstPropertyValue('duration');
  if (s.isDate) { const a = day(cOf(s)), n = ep ? gap(a, day(cOf(ep.getFirstValue()))) : du ? Math.round(du.toSeconds() / 86400) : 1; return { all: true, s, tz, a, n: Math.max(1, n) }; }
  const ms = msOf(s, tz); let len = 0;
  if (ep) { const t = ep.getFirstValue(); len = msOf(t, tzOf(ep, t)) - ms; } else if (du) len = du.toSeconds() * 1000;
  return { all: false, s, tz, ms, len: Math.max(0, len) };
}
const title = e => (String(e.getFirstPropertyValue('summary') ?? '').replace(/\s+/g, ' ').trim() || 'No title').slice(0, 80).trim();
const allDay = (a, n) => ({ d: a, s: 0, e: 24, a: 1, ...(n > 1 ? { z: plus(a, n - 1) } : {}) });
function timed(ms, len) {
  const a = clock(ms, HOME), b = clock(ms + len, HOME); let z = day(b), e = b.h + b.i / 60;
  if (len && !b.h && !b.i) { z = plus(z, -1); e = 24; }
  return { d: day(a), s: a.h + a.i / 60, e, ...(z > day(a) ? { z } : {}) };
}
const floating = t => new ICAL.Time({ year: t.year, month: t.month, day: t.day, hour: t.hour, minute: t.minute, second: t.second, isDate: t.isDate }, ICAL.Timezone.localTimezone);

// Every time a repeating event starts, as its own clock, up to the last day wanted
function* starts(e, sp, to) {
  const first = floating(sp.s), seen = new Set(), stop = plus(to, 2);
  const fresh = t => { const k = t.toString(); if (seen.has(k)) return false; seen.add(k); return true; };
  if (fresh(first)) yield first;
  for (const p of e.getAllProperties('rrule')) {
    const rule = ICAL.Recur.fromData(p.getFirstValue().toJSON());
    if (rule.until) {
      const u = p.getFirstValue().until;
      if (u.isDate || sp.all) rule.until = new ICAL.Time({ year: u.year, month: u.month, day: u.day, hour: sp.all ? 0 : 23, minute: sp.all ? 0 : 59, second: sp.all ? 0 : 59, isDate: sp.all }, ICAL.Timezone.localTimezone);
      else if (u.zone?.tzid === 'UTC') { const c = clock(utc(cOf(u)), sp.tz && zone(sp.tz) ? sp.tz : HOME); rule.until = new ICAL.Time({ year: c.y, month: c.m, day: c.d, hour: c.h, minute: c.i, second: c.s, isDate: false }, ICAL.Timezone.localTimezone); }
      else rule.until = floating(u);
    }
    const it = rule.iterator(first);
    for (let n = 0, t; n < 30000 && (t = it.next()); n++) { if (day(cOf(t)) > stop) break; if (fresh(t)) yield t.clone(); }
  }
  for (const p of e.getAllProperties('rdate')) for (const t of p.getValues()) { const x = t.start || t; if (fresh(floating(x))) yield floating(x); }
}
function skipped(e) { const s = new Set(); for (const p of e.getAllProperties('exdate')) for (const t of p.getValues()) s.add(ridOf(t, tzOf(p, t))); return s; }

// Everything in one file that falls between two days: [{ rid, v }]. rid is '' unless the event repeats
function expand(text, from, to) {
  const evs = events(open(text)), out = [], put = (rid, e, w) => { if ((w.z || w.d) >= from && w.d <= to && e.getFirstPropertyValue('status') !== 'CANCELLED') out.push({ rid, v: { t: title(e), ...w } }); };
  const at = (sp, t) => { if (sp.all) return allDay(day(cOf(t)), sp.n); const x = t.clone(); x.zone = sp.s.zone; return timed(msOf(x, sp.tz), sp.len); };
  const own = new Set();
  for (const e of evs) {
    const p = e.getFirstProperty('recurrence-id'); if (!p) continue;
    const t = p.getFirstValue(), rid = ridOf(t, tzOf(p, t)), sp = span(e); own.add(rid); if (sp) put(rid, e, at(sp, floating(sp.s)));
  }
  for (const e of evs) {
    if (e.getFirstProperty('recurrence-id')) continue;
    const sp = span(e); if (!sp) continue;
    if (!isRepeat(e)) { put('', e, at(sp, floating(sp.s))); continue; }
    const no = skipped(e);
    for (const t of starts(e, sp, to)) { const x = t.clone(); x.zone = sp.s.zone; const rid = ridOf(x, sp.tz); if (!own.has(rid) && !no.has(rid)) put(rid, e, at(sp, t)); }
  }
  return out;
}
const uid = text => String(events(open(text))[0]?.getFirstPropertyValue('uid') || '');
// Events with guests are left alone: changing one would send people invitations
const guests = text => events(open(text)).some(e => e.getFirstProperty('attendee'));

// ---- writing
const VTZ = ICAL.parse(['BEGIN:VCALENDAR', 'BEGIN:VTIMEZONE', `TZID:${HOME}`, 'BEGIN:STANDARD', 'DTSTART:20080406T030000', 'RRULE:FREQ=YEARLY;BYMONTH=4;BYDAY=1SU', 'TZNAME:AEST', 'TZOFFSETFROM:+1100', 'TZOFFSETTO:+1000', 'END:STANDARD', 'BEGIN:DAYLIGHT', 'DTSTART:20081005T020000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=1SU', 'TZNAME:AEDT', 'TZOFFSETFROM:+1000', 'TZOFFSETTO:+1100', 'END:DAYLIGHT', 'END:VTIMEZONE', 'END:VCALENDAR'].join('\r\n'));
const knowsHome = c => { if (!c.getAllSubcomponents('vtimezone').some(z => z.getFirstPropertyValue('tzid') === HOME)) c.jCal[2].unshift(JSON.parse(JSON.stringify(VTZ[2][0]))); return new ICAL.Component(c.jCal); };
const stamp = () => ICAL.Time.fromJSDate(new Date(), true);
function touch(e) { e.updatePropertyWithValue('dtstamp', stamp()); e.updatePropertyWithValue('last-modified', stamp()); e.updatePropertyWithValue('sequence', (+e.getFirstPropertyValue('sequence') || 0) + 1); }
function setTime(e, name, c, tz, isDate) {
  e.removeAllProperties(name); const p = new ICAL.Property(name);
  p.setValue(new ICAL.Time({ year: c.y, month: c.m, day: c.d, hour: isDate ? 0 : c.h, minute: isDate ? 0 : c.i, second: isDate ? 0 : c.s || 0, isDate }, tz === 'UTC' ? ICAL.Timezone.utcTimezone : ICAL.Timezone.localTimezone));
  if (tz && tz !== 'UTC' && !isDate) p.setParameter('tzid', tz);
  e.addProperty(p);
}
// Put the wall's day and hours on an event, in the zone it already used
function setSpan(e, v) {
  const sp = e.getFirstProperty('dtstart'), old = sp?.getFirstValue(), last = v.z || v.d; e.removeAllProperties('duration');
  if (v.a) { setTime(e, 'dtstart', fromDay(v.d), null, true); setTime(e, 'dtend', fromDay(plus(last, 1)), null, true); return; }
  let tz = old && !old.isDate ? tzOf(sp, old) : HOME; if (tz && !zone(tz)) tz = HOME;
  const put = (n, k, h) => { const c = fromDay(k, Math.round(h * 60)); setTime(e, n, tz && tz !== HOME ? clock(toMs(c, HOME), tz) : c, tz, false); };
  put('dtstart', v.d, v.s); put('dtend', last, v.e);
}
const done = c => { c = knowsHome(c); return c.toString().replace(/\r?\n/g, '\r\n').replace(/(\r\n)*$/, '\r\n'); };
function create(v) {
  const c = new ICAL.Component('vcalendar'); c.updatePropertyWithValue('version', '2.0'); c.updatePropertyWithValue('prodid', '-//Family wall//EN'); c.updatePropertyWithValue('calscale', 'GREGORIAN');
  const e = new ICAL.Component('vevent'), id = crypto.randomUUID().toUpperCase(); e.updatePropertyWithValue('uid', id); e.updatePropertyWithValue('created', stamp()); e.updatePropertyWithValue('dtstamp', stamp());
  e.updatePropertyWithValue('summary', v.t); setSpan(e, v); c.addSubcomponent(e); return { uid: id, text: done(c) };
}
const findRepeat = (c, rid) => events(c).find(e => { const p = e.getFirstProperty('recurrence-id'); if (!p) return false; const t = p.getFirstValue(); return ridOf(t, tzOf(p, t)) === rid; });
const findMain = c => events(c).find(e => !e.getFirstProperty('recurrence-id'));
// The start of one repeat, on the main event's own clock
function due(sp, rid) {
  if (sp.all) return { y: +rid.slice(0, 4), m: +rid.slice(4, 6), d: +rid.slice(6, 8) };
  const ms = Date.parse(rid.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/, '$1-$2-$3T$4:$5:$6Z'));
  return clock(ms, sp.tz && zone(sp.tz) ? sp.tz : HOME);
}
function change(text, rid, was, v) {
  const c = open(text); let e = rid ? findRepeat(c, rid) : findMain(c);
  if (!e && rid) { // the first change to one repeat makes a copy of it, leaving the others alone
    const m = findMain(c); if (!m) throw new Error('That repeat is gone');
    const sp = span(m); if (!sp.all && sp.tz && !zone(sp.tz)) throw new Error('Unknown time zone');
    e = new ICAL.Component(JSON.parse(JSON.stringify(m.jCal))); for (const n of ['rrule', 'rdate', 'exdate', 'exrule']) e.removeAllProperties(n);
    c.addSubcomponent(e); setTime(e, 'recurrence-id', due(sp, rid), sp.tz, sp.all); setSpan(e, was);
  }
  if (!e) throw new Error('That event is gone');
  if (v.t !== was.t) e.updatePropertyWithValue('summary', v.t);
  if (['d', 's', 'e', 'a', 'z'].some(k => (v[k] ?? null) !== (was[k] ?? null))) setSpan(e, v);
  touch(e); return done(c);
}
// Take out one repeat. Returns null when nothing is left, so the whole file should go
function remove(text, rid) {
  if (!rid) return null;
  const c = open(text), o = findRepeat(c, rid), m = findMain(c); if (o) c.removeSubcomponent(o);
  if (!m) return events(c).length ? done(c) : null;
  const sp = span(m); if (!sp.all && sp.tz && !zone(sp.tz)) throw new Error('Unknown time zone');
  const p = new ICAL.Property('exdate'), x = due(sp, rid); // built like the start, so the phone matches it
  p.setValue(new ICAL.Time({ year: x.y, month: x.m, day: x.d, hour: x.h || 0, minute: x.i || 0, second: x.s || 0, isDate: sp.all }, sp.tz === 'UTC' ? ICAL.Timezone.utcTimezone : ICAL.Timezone.localTimezone));
  if (sp.tz && sp.tz !== 'UTC') p.setParameter('tzid', sp.tz); m.addProperty(p); touch(m); return done(c);
}
const copy = text => { const c = open(text), id = crypto.randomUUID().toUpperCase(); events(c).forEach(e => e.updatePropertyWithValue('uid', id)); return { uid: id, text: done(c) }; };
module.exports = { expand, uid, guests, create, change, remove, copy, plus, HOME };
