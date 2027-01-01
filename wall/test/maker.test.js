const test = require('node:test'), assert = require('node:assert'), M = require('../public/maker.js'), { badOp } = require('../server/rules');
const PEOPLE = Object.keys(M.US), ACTS = Object.keys(M.ACT), head = { back: '', hair: '', head: '', br: '#000', sk: '#eee' }, CH = Object.fromEntries(PEOPLE.map(w => [w, head]));
const rec = (k, w = 'ivy') => ['mk/a', { o: 0, v: { id: 'a', w, k } }];
test('every activity is in one group, and every pick of someone’s is a real one', () => {
  assert.deepEqual(M.SORT.flatMap(x => x[1]).sort(), [...ACTS].sort());
  for (const w of PEOPLE) { const l = M.US[w].acts.split(' '); assert.equal(l.length, 8); for (const a of l) assert.ok(M.ACT[a], a); }
});
test('everyone can do everything, and the server takes it as a saved sticker and on the wall', () => {
  for (const w of PEOPLE) for (const a of ACTS) {
    const k = M.code(M.fresh(a)), [n, o, c] = M.look(w, k, CH), out = JSON.stringify([n, o, c, typeof o.fr === 'function' ? o.fr('happy', c) : o.fr]);
    assert.ok(n && o.p && c, a); assert.doesNotMatch(out, /undefined|NaN/, `${w} ${a}`);
    assert.equal(badOp(rec(k, w)), null, k); assert.equal(badOp(['st/1', { o: 0, v: { id: '1', w, k, x: 1, y: 1 } }]), null, k);
  }
});
test('a surprise is always something that person can pick, and reads back the same', () => {
  for (const w of PEOPLE) for (let i = 0; i < 200; i++) { const s = M.any(w), k = M.code(s); assert.deepEqual(M.read(w, k), s); assert.ok(badOp(rec(k, w)) === null); assert.doesNotMatch(JSON.stringify(M.look(w, k, CH)), /undefined|NaN/); }
});
test('an odd name falls back to the usual instead of breaking the wall', () => {
  for (const k of ['mk-', 'mk-nope-00', 'mk-constructor-0', 'mk-run-zzzzzzzzzzz', 'mk-run', 'mk-run-0']) assert.ok(M.look('steven', k, CH)[0], k);
  assert.deepEqual(M.read('steven', 'mk-run-zzzzzzzzzzz'), { ...M.fresh('run'), h: 'z' });
});
test('only people’s own made stickers are kept', () => { assert.ok(badOp(rec('wine'))); assert.ok(badOp(rec('mk-run-0', 'millie'))); assert.ok(badOp(rec('mk-"><b'))); });
