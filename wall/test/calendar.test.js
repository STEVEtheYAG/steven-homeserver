// Runs against a small stand-in calendar server. Set CAL_TEST_URL to use a real CalDAV server instead (any user, any password).
const test = require('node:test'), assert = require('node:assert'), http = require('node:http'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const ics = require('../server/ics'), { Calendar, Dav } = require('../server/calendar'), { Store } = require('../server/store'), { badOp } = require('../server/rules');
const cal = (...e) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//t//EN', ...e.flatMap(x => ['BEGIN:VEVENT', 'DTSTAMP:20260101T000000Z', ...x, 'END:VEVENT']), 'END:VCALENDAR', ''].join('\r\n');
const T = 'TZID=Australia/Melbourne', at = (t, a = '2026-01-01', b = '2027-12-31') => ics.expand(t, a, b);

test('reads timed, all-day, multi-day and overseas events in Melbourne time', () => {
  assert.deepEqual(at(cal(['UID:1', 'SUMMARY:Dentist\\, checkup', `DTSTART;${T}:20260601T093000`, `DTEND;${T}:20260601T100000`])), [{ rid: '', v: { t: 'Dentist, checkup', d: '2026-06-01', s: 9.5, e: 10 } }]);
  assert.deepEqual(at(cal(['UID:1', 'SUMMARY:Trip', 'DTSTART;VALUE=DATE:20260601', 'DTEND;VALUE=DATE:20260604']))[0].v, { t: 'Trip', d: '2026-06-01', s: 0, e: 24, a: 1, z: '2026-06-03' });
  assert.deepEqual(at(cal(['UID:1', 'SUMMARY:Party', `DTSTART;${T}:20260601T200000`, 'DURATION:PT6H']))[0].v, { t: 'Party', d: '2026-06-01', s: 20, e: 2, z: '2026-06-02' });
  assert.deepEqual(at(cal(['UID:1', 'SUMMARY:Late', `DTSTART;${T}:20260601T200000`, `DTEND;${T}:20260602T000000`]))[0].v, { t: 'Late', d: '2026-06-01', s: 20, e: 24 });
  assert.equal(at(cal(['UID:1', 'SUMMARY:Call', 'DTSTART:20261223T000000Z', 'DTEND:20261223T010000Z']))[0].v.s, 11);
});
test('repeats keep their clock time through daylight saving, and stop when they should', () => {
  const w = at(cal(['UID:1', 'SUMMARY:Bins', `DTSTART;${T}:20260326T190000`, `DTEND;${T}:20260326T193000`, 'RRULE:FREQ=WEEKLY;UNTIL=20260416T090000Z']));
  assert.deepEqual(w.map(x => [x.v.d, x.v.s]), [['2026-03-26', 19], ['2026-04-02', 19], ['2026-04-09', 19], ['2026-04-16', 19]]);
  assert.equal(new Set(w.map(x => x.rid)).size, 4);
  assert.deepEqual(at(cal(['UID:1', 'SUMMARY:B', 'DTSTART;VALUE=DATE:19900229', 'RRULE:FREQ=YEARLY']), '2026-01-01', '2026-12-31').length, 1);
  assert.deepEqual(at(cal(['UID:1', 'SUMMARY:M', `DTSTART;${T}:20260105T100000`, 'RRULE:FREQ=MONTHLY;BYDAY=1MO;COUNT=3', `EXDATE;${T}:20260202T100000`])).map(x => x.v.d), ['2026-01-05', '2026-03-02']);
});
test('changing or removing one repeat leaves the others alone', () => {
  const t = cal(['UID:1', 'SUMMARY:Swim', `DTSTART;${T}:20260601T090000`, `DTEND;${T}:20260601T100000`, 'RRULE:FREQ=WEEKLY;COUNT=3', 'LOCATION:Pool']), o = at(t)[1], u = ics.change(t, o.rid, o.v, { ...o.v, s: 11, e: 12 });
  assert.deepEqual(at(u).map(x => x.v.s).sort((a, b) => a - b), [9, 9, 11]); assert.equal(u.match(/LOCATION:Pool/g).length, 2);
  const r = ics.remove(u, o.rid); assert.deepEqual(at(r).map(x => x.v.d), ['2026-06-01', '2026-06-15']);
});
test('an edit keeps alarms, notes and the zone it was made in', () => {
  const t = cal(['UID:1', 'SUMMARY:Call', 'DTSTART;TZID=Europe/London:20260601T090000', 'DTEND;TZID=Europe/London:20260601T100000', 'DESCRIPTION:Ring Mum', 'X-APPLE-THING:1', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-PT15M', 'END:VALARM']), o = at(t)[0];
  assert.equal(o.v.s, 18); const u = ics.change(t, '', o.v, { ...o.v, s: 19, e: 20 });
  for (const x of ['DTSTART;TZID=Europe/London:20260601T100000', 'Ring Mum', 'X-APPLE-THING:1', 'TRIGGER:-PT15M']) assert.ok(u.includes(x), x);
});

// ---- the stand-in server
const files = new Map(), tags = new Map(), hash = t => `"${crypto.createHash('md5').update(t).digest('hex')}"`; let down = false;
const fake = http.createServer((q, r) => { let b = ''; q.on('data', c => b += c).on('end', () => {
  const user = Buffer.from((q.headers.authorization || '').slice(6), 'base64').toString().split(':')[0], p = decodeURIComponent(q.url), say = (c, t = '', h = {}) => { r.writeHead(c, h); r.end(t); };
  if (down) return say(503); if (user === 'bad') return say(401);
  const multi = x => say(207, `<?xml version="1.0"?><multistatus xmlns="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">${x}</multistatus>`), res = (h, x) => `<response><href>${h}</href><propstat><prop>${x}</prop><status>HTTP/1.1 200 OK</status></propstat></response>`;
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\r/g, '&#13;');
  if (q.method === 'PROPFIND') { if (b.includes('principal/>')) return multi(res('/', `<current-user-principal><href>/${user}/</href></current-user-principal>`)); if (b.includes('home-set')) return multi(res(`/${user}/`, `<C:calendar-home-set><href>/${user}/</href></C:calendar-home-set>`)); return multi(res(`/${user}/`, '<resourcetype><collection/></resourcetype>') + [...tags].filter(([k]) => k.startsWith(`/${user}/`)).map(([k, v]) => res(k, `<resourcetype><collection/><C:calendar/></resourcetype><displayname>${k.split('/')[2]}</displayname><getctag>${v}</getctag>`)).join('')); }
  if (q.method === 'REPORT') { const w = [...b.matchAll(/<d:href>(.*?)<\/d:href>/g)].map(m => decodeURIComponent(m[1])); return multi([...files].filter(([k]) => k.startsWith(p) && (!w.length || w.includes(k))).map(([k, t]) => res(k, `<getetag>${esc(hash(t))}</getetag>${w.length ? `<C:calendar-data>${esc(t)}</C:calendar-data>` : ''}`)).join('')); }
  const have = files.get(p), dir = p.replace(/[^/]*$/, ''), bump = () => tags.set(dir, (tags.get(dir) || 0) + 1);
  if (q.method === 'MKCALENDAR') { tags.set(p, 1); return say(201); }
  if (q.method === 'GET') return have ? say(200, have, { ETag: hash(have) }) : say(404);
  if ((q.headers['if-match'] && (!have || q.headers['if-match'] !== hash(have))) || (q.headers['if-none-match'] && have)) return say(412);
  if (q.method === 'PUT') { files.set(p, b); bump(); return say(201, '', { ETag: hash(b) }); }
  if (q.method === 'DELETE') { if (!have) return say(404); files.delete(p); bump(); return say(204); } say(405);
}); });
let base = process.env.CAL_TEST_URL; test.before(async () => { if (!base) { await new Promise(k => fake.listen(0, '127.0.0.1', k)); base = `http://127.0.0.1:${fake.address().port}/`; } }); test.after(() => fake.close());
const day = n => ics.plus(new Intl.DateTimeFormat('en-CA', { timeZone: ics.HOME }).format(new Date()), n), num = k => k.replace(/-/g, '');
const phone = (id, name, d, h = '090000', more = []) => cal([`UID:${id}`, `SUMMARY:${name}`, `DTSTART;${T}:${num(d)}T${h}`, 'DURATION:PT1H', ...more]);

// A wall with one or two people connected. "phone" writes to the calendar the way an iPhone would
async function wall(...people) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cal-')), tail = crypto.randomUUID().slice(0, 8), accounts = [];
  for (const who of people) { const a = { who, user: `${who}-${tail}`, pass: 'x', cals: [] }, dav = new Dav(a, base); a.home = new URL(`/${a.user}/`, base).href; for (const c of ['own', 'shared']) { const url = `${a.home}${c}/`; await dav.ask('MKCALENDAR', url); a.cals.push({ url, name: c, who: c === 'own' ? who : 'family' }); } accounts.push(a); }
  fs.writeFileSync(path.join(dir, 'calendar.json'), JSON.stringify({ accounts }));
  const store = new Store(dir, path.join(__dirname, '../server/seed.json')), w = { dir, store, accounts };
  w.boot = () => { w.c = new Calendar(dir, { url: base, store, undo: 0, apply: ops => { for (const o of ops) assert.equal(badOp(o), null, JSON.stringify(o)); store.apply(ops); } }); w.c.soon = () => {}; }; w.boot();
  w.tap = (...ops) => { store.apply(ops); w.c.heard(ops); }; w.evs = () => Object.entries(store.recs).filter(([k]) => k.startsWith('ev/')).map(([, r]) => r.v); w.ev = t => w.evs().find(v => v.t === t);
  w.add = (id, t, d, who = 'steven', x = {}) => w.tap([`ev/${id}`, { o: 1000 + Math.random(), v: { id, t, d, s: 9, e: 10, who, i: 'coffee', ...x } }]); w.edit = (t, x) => { const v = w.ev(t); w.tap([`ev/${v.id}`, { o: store.recs[`ev/${v.id}`].o, v: { ...v, ...x } }]); };
  w.dav = i => new Dav(accounts[i], base); w.put = (n, text, c = 0, i = 0) => w.dav(i).ask('PUT', `${accounts[i].cals[c].url}${n}.ics`, { body: text, head: { 'Content-Type': 'text/calendar' } }); w.cut = (n, c = 0, i = 0) => w.dav(i).ask('DELETE', `${accounts[i].cals[c].url}${n}.ics`);
  w.cloud = async (c = 0, i = 0) => { const d = w.dav(i), u = accounts[i].cals[c].url, l = await d.etags(u, day(-31), day(370)); return (await d.files(u, [...l.keys()])).map(f => f.text); };
  w.run = async () => { await w.c.run(); assert.equal(w.c.why, ''); }; return w;
}
test('finds the calendars, and says when the password is wrong', async () => {
  const w = await wall('steven'); assert.equal(await w.dav(0).home(), w.accounts[0].home); assert.deepEqual((await w.dav(0).calendars()).map(c => c.rw), [true, true]);
  if (!process.env.CAL_TEST_URL) { w.c.accounts[0].user = 'bad'; await w.c.run(); assert.equal(w.c.view().why, 'key'); }
});
test('iPhone to wall: add, change, remove', async () => {
  const w = await wall('steven'); await w.put('a', phone('a', 'Dinner with Sam', day(2))); await w.run(); assert.equal(w.ev('Dinner with Sam').i, 'utensils'); assert.equal(w.ev('Dinner with Sam').who, 'steven');
  await w.put('a', phone('a', 'Dinner with Sam', day(3))); await w.run(); assert.equal(w.ev('Dinner with Sam').d, day(3)); await w.cut('a'); await w.run(); assert.equal(w.evs().length, 0);
});
test('wall to iPhone: add, change, remove, and nothing doubles up', async () => {
  const w = await wall('steven'); w.add('n1', 'Coffee', day(1)); await w.run(); assert.match((await w.cloud())[0], /SUMMARY:Coffee/); await w.run(); w.boot(); await w.run(); assert.equal((await w.cloud()).length, 1); assert.equal(w.evs().length, 1);
  w.edit('Coffee', { s: 14, e: 15.5 }); await w.run(); assert.match((await w.cloud())[0], new RegExp(`DTSTART;${T}:${num(day(1))}T140000`)); w.tap(['ev/n1', null]); await w.run(); assert.equal((await w.cloud()).length, 0); await w.run(); assert.equal(w.evs().length, 0);
});
test('all-day and long events go both ways', async () => {
  const w = await wall('steven'); w.add('h', 'Holiday', day(5), 'steven', { s: 0, e: 24, a: 1, z: day(8) }); await w.run(); assert.match((await w.cloud())[0], new RegExp(`DTEND;VALUE=DATE:${num(day(9))}`)); await w.run(); assert.equal(w.ev('Holiday').z, day(8));
});
test('one repeat can be changed or removed from the wall', async () => {
  const w = await wall('steven'); await w.put('r', phone('r', 'Swim', day(1), '090000', ['RRULE:FREQ=WEEKLY;COUNT=4'])); await w.run(); const l = w.evs().sort((a, b) => a.d < b.d ? -1 : 1); assert.equal(l.length, 4);
  w.tap([`ev/${l[1].id}`, null], [`ev/${l[2].id}`, { o: 5000, v: { ...l[2], s: 12, e: 13 } }]); await w.run(); await w.run(); w.boot(); await w.run(); assert.deepEqual(w.evs().sort((a, b) => a.d < b.d ? -1 : 1).map(v => [v.d, v.s]), [[l[0].d, 9], [l[2].d, 12], [l[3].d, 9]]);
});
test('if both changed it, the iPhone wins', async () => { const w = await wall('steven'); await w.put('a', phone('a', 'Vet', day(2))); await w.run(); await w.put('a', phone('a', 'Vet', day(2), '110000')); w.edit('Vet', { s: 15, e: 16 }); await w.run(); await w.run(); assert.equal(w.ev('Vet').s, 11); assert.match((await w.cloud())[0], /T110000/); });
test('an event in both people’s calendars shows once, as Family', async () => { const w = await wall('steven', 'tamara'); await w.put('x', phone('x', 'Wedding', day(4)), 0, 0); await w.put('x', phone('x', 'Wedding', day(4)), 0, 1); await w.run(); assert.deepEqual(w.evs().map(v => v.who), ['family']); });
test('something already on both sides is joined, not doubled', async () => { const w = await wall('steven'); w.add('n1', 'Vet', day(2)); await w.put('a', phone('a', 'Vet', day(2))); await w.run(); await w.run(); assert.equal(w.evs().length, 1); assert.equal((await w.cloud()).length, 1); });
test('changing whose it is moves it to their calendar', async () => { const w = await wall('steven', 'tamara'); w.add('n1', 'Haircut', day(2)); await w.run(); w.edit('Haircut', { who: 'tamara' }); await w.run(); await w.run(); assert.equal((await w.cloud(0, 0)).length, 0); assert.equal((await w.cloud(0, 1)).length, 1); assert.deepEqual(w.evs().map(v => v.who), ['tamara']); });
test('Ivy’s events go to the family calendar and stay Ivy’s', async () => { const w = await wall('steven'); w.add('n1', 'Study', day(2), 'ivy'); await w.run(); await w.run(); assert.equal((await w.cloud(1)).length, 1); assert.equal(w.ev('Study').who, 'ivy'); });
test('events with guests can only be looked at', async () => {
  const w = await wall('steven'); await w.put('g', phone('g', 'Party', day(2), '090000', ['ORGANIZER:mailto:a@example.com', 'ATTENDEE:mailto:b@example.com'])); await w.run(); assert.equal(w.ev('Party').ro, 1);
  w.edit('Party', { s: 20, e: 21 }); await w.run(); assert.equal(w.ev('Party').s, 9); w.tap([`ev/${w.ev('Party').id}`, null]); await w.run(); assert.ok(w.ev('Party')); assert.equal((await w.cloud()).length, 1);
});
test('losing the wall’s data never deletes from iCloud', async () => { const w = await wall('steven'); for (const n of 'abcd') await w.put(n, phone(n, `Event ${n}`, day(2))); await w.run(); w.store.apply(w.evs().map(v => [`ev/${v.id}`, null])); await w.run(); assert.equal((await w.cloud()).length, 4); assert.equal(w.evs().length, 4); });
test('iCloud being away changes nothing, and waiting changes go later', { skip: !!process.env.CAL_TEST_URL }, async () => { const w = await wall('steven'); await w.put('a', phone('a', 'Vet', day(2))); await w.run(); down = true; w.add('n1', 'Coffee', day(1)); await w.c.run(); assert.equal(w.c.why, 'net'); assert.equal(w.evs().length, 2); down = false; await w.run(); assert.equal((await w.cloud()).length, 2); });
test('a calendar that suddenly looks empty is checked twice', async () => { const w = await wall('steven'); for (const n of 'abcd') await w.put(n, phone(n, `Event ${n}`, day(2))); await w.run(); for (const n of 'abcd') await w.cut(n); await w.run(); assert.equal(w.evs().length, 4); await w.run(); assert.equal(w.evs().length, 0); });
test('the wall’s form can turn an all-day trip into set times, and back', async () => {
  const w = await wall('steven'); w.add('n1', 'Trip', day(3)); await w.run(); const at = () => w.evs()[0];
  w.edit('Trip', { s: 0, e: 24, a: 1, z: day(5) }); await w.run(); await w.run(); assert.equal(at().a, 1); assert.equal(at().z, day(5));
  assert.match((await w.cloud(0, 0))[0].text ?? JSON.stringify((await w.cloud(0, 0))[0]), /VALUE=DATE/);
  w.edit('Trip', { s: 9.25, e: 17, a: undefined, z: undefined }); await w.run(); await w.run(); const v = at(); assert.deepEqual([v.s, v.e, v.a, v.z], [9.25, 17, undefined, undefined]);
});
