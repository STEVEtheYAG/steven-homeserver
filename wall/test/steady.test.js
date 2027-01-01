const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), S = require('../public/steady'), { badOp } = require('../server/rules');
const read = f => fs.readFileSync(path.join(__dirname, '../public', f), 'utf8');
test('a ticked row keeps its place for 2 seconds, and a quick second tap on it is ignored', () => {
  const h = new S.Hold(); h.tap('a', false, 1000); assert.equal(h.was('a', true, 1100), false); assert.ok(h.twice('a', 1400)); assert.ok(!h.twice('a', 1500)); assert.ok(!h.twice('b', 1100));
  assert.equal(h.was('a', true, 2999), false); assert.equal(h.was('a', true, 3000), true); assert.equal(h.was('b', 1, 1100), true);
});
test('ticking a second job keeps the first one still too, and unticking goes back to where it was', () => {
  const h = new S.Hold(); h.tap('a', 0, 0); h.tap('b', 0, 1500); assert.equal(h.was('a', true, 3400), false); assert.equal(h.was('a', true, 3500), true);
  const k = new S.Hold(); k.tap('a', 0, 0); k.tap('a', 1, 700); assert.equal(k.was('a', false, 800), false); k.tap('c', 1, 9000); assert.equal(k.was('c', false, 9100), true); assert.equal(k.m.size, 1);
});
test('a device has answered only when it did what was asked', () => {
  assert.ok(!S.answered('off', 'cool', 'cool', true)); assert.ok(S.answered('off', 'cool', 'off', true)); assert.ok(S.answered('off', 'on', 'standby', true)); assert.ok(S.answered('off', 'on', 'unavailable', true)); assert.ok(!S.answered('on', 'off', 'unavailable', true)); assert.ok(S.answered('on', 'off', 'heat', true));
  assert.ok(!S.answered('start', 'docked', 'docked', true)); assert.ok(S.answered('start', 'docked', 'cleaning', true)); assert.ok(S.answered('temp', 'cool', 'cool', true)); assert.ok(!S.answered('temp', 'cool', 'cool', false));
  assert.ok(S.patience('on', 'media_player') > S.patience('on', 'climate')); assert.equal(S.patience('temp', 'climate'), 8000);
});
test('no name box on the wall takes more than the server keeps', () => {
  const ev = n => ['ev/a', { o: 0, v: { id: 'a', t: 'x'.repeat(n), d: '2027-01-01', s: 9, e: 10, who: 'family', i: 'car' } }]; assert.equal(badOp(ev(80)), null); assert.ok(badOp(ev(81)));
  const l = [...read('wall.js').matchAll(/id="ttl"[^>]*maxlength="(\d+)"/g)].map(m => +m[1]); assert.ok(l.length >= 2); for (const n of l) assert.ok(n <= 80, `${n} letters`);
});
test('Next up drops today’s last events one at a time and always says how many', () => {
  const js = read('wall.js'), css = read('wall.css'), f = js.slice(js.indexOf('function fitUp('), js.indexOf('function paint(')); assert.match(f, /m\.hidden=false;m\.textContent=`\$\{n\} more today`/); assert.ok(!/'less'/.test(f)); assert.ok(!/\.mtda[^{]*\{[^}]*display:none/.test(css));
});
test('both pages load steady.js before they use it', () => { for (const [h, j] of [['index.html', 'wall.js'], ['phone.html', 'phone.js']]) { const t = read(h); assert.ok(t.indexOf('steady.js') > 0 && t.indexOf('steady.js') < t.indexOf(`src="${j}"`)); } });
