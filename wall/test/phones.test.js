const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { Phones, pieces, shopping, workout } = require('../server/phones');
const item = (o, t, done = 0) => ({ o, v: { a: [t, '', done] } });
const shop = (...n) => Object.fromEntries(n.map((t, i) => ['shop/' + i, item(i, t)]));
const person = (w, ...t) => ['person.' + w, { entity_id: 'person.' + w, state: 'home', attributes: { friendly_name: w, device_trackers: t } }];
const make = (people, services) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'send-')), sent = [];
  const ha = { states: new Map(people), ask: async d => d.type === 'get_services' ? { notify: Object.fromEntries(services.map(s => [s, {}])), light: {} } : void sent.push(d) };
  return { p: new Phones(dir, ha), sent, dir, ha };
};
const both = () => make([person('steven', 'device_tracker.stevens_macbook', 'device_tracker.iphone'), person('tamara', 'device_tracker.iphone_2')], ['persistent_notification', 'mobile_app_iphone', 'mobile_app_iphone_2', 'mobile_app_stevens_macbook']);

test('the list goes to the phone that was picked, and nowhere else', async () => {
  const { p, sent } = both(); assert.deepEqual(await p.ready(), { steven: true, tamara: true });
  await p.send({ ...shop('Milk', 'Bread', 'milk'), 'shop/x': item(9, 'Bought', 1) }, { to: 'tamara', what: 'shop' });
  assert.equal(sent.length, 1); assert.equal(sent[0].domain, 'notify'); assert.equal(sent[0].service, 'mobile_app_iphone_2');
  assert.equal(sent[0].service_data.title, 'Shopping list, 2 things'); assert.equal(sent[0].service_data.message, 'Milk, Bread'); assert.equal(sent[0].service_data.data.url, '/family-home?open=shop');
  await p.send(shop('Milk'), { to: 'steven', what: 'shop' }); assert.equal(sent[1].service, 'mobile_app_iphone');
});
test('a phone that isn’t set up says so, and nothing is sent', async () => {
  const { p, sent } = make([person('steven', 'device_tracker.iphone')], ['mobile_app_iphone']);
  assert.deepEqual(await p.ready(), { steven: true, tamara: false }); await assert.rejects(p.send(shop('Milk'), { to: 'tamara', what: 'shop' }), { code: 409 }); assert.equal(sent.length, 0);
});
test('phones.json overrides the guess, and a broken one is ignored', async () => {
  const { p, dir } = both(); const f = path.join(dir, 'phones.json');
  fs.writeFileSync(f, '{"tamara":"mobile_app_iphone"}'); assert.equal((await p.find()).tamara, 'mobile_app_iphone'); fs.writeFileSync(f, '{"tamara":"mobile_app_gone"}'); assert.equal((await p.find()).tamara, null); fs.writeFileSync(f, 'x'); assert.equal((await p.find()).tamara, 'mobile_app_iphone_2');
});
test('a long list is split so nothing is cut, and old parts are cleared next time', async () => {
  const names = Array.from({ length: 60 }, (_, i) => `Thing number ${i}`), parts = pieces(names); assert.ok(parts.length > 1); assert.ok(parts.every(t => t.length <= 240)); assert.equal(parts.join(', '), names.join(', '));
  const { p, sent } = both(); const n = await p.send(shop(...names), { to: 'tamara', what: 'shop' }); assert.equal(n, parts.length);
  assert.equal(sent[0].service_data.data.push, undefined); assert.equal(sent[1].service_data.data.push['interruption-level'], 'passive'); sent.length = 0;
  await p.send(shop('Milk'), { to: 'tamara', what: 'shop' }); assert.equal(sent.length, n); assert.equal(sent[1].service_data.message, 'clear_notification'); assert.equal(sent[1].service_data.data.tag, 'wall-shop-2');
});
test('a workout alert is only its name and length', () => {
  const [a] = workout({ 'wm/2026-12-28': { o: 0, v: { kg: 71.3 } } }, '2027-01-01', '2027-01-01'); assert.equal(a.title, 'Today’s workout'); assert.match(a.message, /^[\w ,]+, about \d+ min\. Tap to open it\.$/); assert.doesNotMatch(a.message, /kg|71/);
  assert.equal(workout({}, '2026-12-29', '2027-01-01')[0].title, 'Tuesday’s workout');
});
test('only the two phones, the two things and this week are allowed, and an empty list isn’t sent', async () => {
  const { p, sent } = both(), r = shop('Milk');
  for (const d of [{}, undefined, { to: 'ivy', what: 'shop' }, { to: 'tamara', what: 'x' }, { to: '__proto__', what: 'shop' }, { to: 'tamara', what: 'workout' }, { to: 'tamara', what: 'workout', day: '2026-01-01', today: '2027-01-01' }]) await assert.rejects(p.send(r, d), { code: 400 });
  assert.throws(() => shopping({}), { code: 400 }); assert.equal(sent.length, 0);
});
test('someone else’s workout says whose it is, and only the household counts', () => {
  const r = { 'wp/steven-2027-01-01': { o: 0, v: { w: 'gb' } } }; assert.equal(workout(r, '2027-01-01', '2027-01-01', 'steven')[0].title, 'Steven: Today’s workout'); assert.match(workout(r, '2027-01-01', '2027-01-01', 'steven')[0].message, /^Back and waist, about/);
  assert.equal(workout(r, '2027-01-01', '2027-01-01')[0].title, 'Today’s workout'); assert.throws(() => workout(r, '2027-01-01', '2027-01-01', 'locky'), { code: 400 });
});
