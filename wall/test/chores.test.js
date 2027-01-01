const test = require('node:test'), assert = require('node:assert'), C = require('../public/chores'), { badOp } = require('../server/rules');
const q = (f, d, on) => ({ id: 'a', n: 'A', f, d, s: '', who: 'family', ...(on ? { on } : {}) });
test('4, 2 and 1 ticks, added and taken away, and old gaps are fine', () => {
  assert.deepEqual(['w', '2', 'm'].map(f => C.left(q(f, []))), [4, 2, 1]); assert.equal(C.left(q('w', [1, 0, 1])), 2);
  assert.deepEqual(C.tap(q('w', [1, 0, 1]), 3), [1, 1, 1]); assert.deepEqual(C.tap(q('w', [1, 1, 1]), 0), [1, 1]); assert.deepEqual(C.tap(q('m', [1]), 0), []); assert.deepEqual(C.tap(q('m', [1])), [1]);
  for (const f of ['w', '2', 'm']) assert.equal(badOp(['rt/a', { o: 0, v: q(f, Array(C.need(q(f, []))).fill(1)) }]), null);
});
test('pick one: furthest behind, not the same again, nothing when all done', () => { const a = q('w', [1, 1]), b = q('w', []), c = q('m', []), d = q('m', [1]); assert.ok([b, c].includes(C.pick([a, b, c, d]))); assert.equal(C.pick([a, b, c, d], b), c); assert.equal(C.pick([d]), null); assert.equal(C.pick([a], a), null); });
// Monday 11 January 2027 and the weeks around it
const W = '2027-01-11', NEXT = '2027-01-18', T = '2027-01-14', one = (c, x, w = W, t = T) => C.week([{ q: c, x }], w, t)[0];
test('weeks start on Monday, over the new year too', () => { assert.equal(C.mon('2027-01-17'), W); assert.equal(C.mon(W), W); assert.equal(C.mon('2027-01-03'), '2026-12-28'); });
test('a weekly chore waits for a day, gets one, slips, and keeps its weekday next week', () => {
  assert.equal(one(q('w', [])).day, ''); const x = C.place(null, W, '2027-01-12'); assert.deepEqual(x, { p: ['2027-01-12'] });
  assert.ok(one(q('w', []), x).late); assert.ok(!one(q('w', []), x, W, '2027-01-12').late); assert.equal(one(q('w', []), x, NEXT, NEXT).day, '2027-01-19');
  assert.equal(C.place(x, W, ''), null); assert.deepEqual(C.place(x, W, T).p, [T]);
});
test('done lasts for the week, even when the month changes in it', () => {
  const r = C.tick(q('w', []), { p: ['2026-12-31'] }, '2026-12-31'); assert.deepEqual(r, { off: false, d: [1], x: { l: '2026-12-31', p: ['2026-12-31'] } });
  assert.ok(C.done(q('w', []), r.x, '2027-01-02')); assert.ok(!C.done(q('w', []), r.x, '2027-01-04'));
  assert.deepEqual(C.tick(q('w', [1]), r.x, '2027-01-02'), { off: true, d: [], x: { p: ['2026-12-31'] } });
  assert.equal(C.tick(q('m', []), undefined, T).x, null); assert.ok(C.done(q('m', [1]), undefined, T)); assert.equal(C.tick(q('w', [1, 1, 1, 1]), null, T).d.length, 4);
});
test('fortnightly: skips the week after it’s done, or after a week it’s planned for', () => {
  const f = q('2', []); assert.ok(one(f)); assert.ok(!one(f, { l: '2027-01-08' })); assert.ok(one(f, { l: '2027-01-03' })); assert.ok(one(f, { l: '2027-01-12' }).done);
  assert.ok(!one(f, { l: '2027-01-12' }, NEXT)); assert.ok(!one(f, { p: ['2027-01-16'] }, NEXT)); assert.ok(one(f, { p: ['2027-01-16'] }, NEXT, NEXT)); assert.ok(one(f, { l: '2027-01-08', p: [T] }));
});
test('a set day counts until another is picked, and monthly ones are never in the week', () => { const b = q('w', [], 'Sunday'); assert.equal(one(b).day, '2027-01-17'); assert.equal(one(b, { p: [T] }).day, T); assert.equal(one(q('m', [])), undefined); });
test('taken off its day stays off for that week only, and a new day brings it back', () => {
  const x = { p: ['2027-01-05'] }, off = C.place(x, W, ''); assert.equal(one(q('w', []), x).day, '2027-01-12'); assert.equal(one(q('w', []), off).day, ''); assert.equal(one(q('w', []), off, NEXT).day, '2027-01-19');
  assert.equal(one(q('w', []), C.tick(q('w', []), off, T).x).day, ''); assert.deepEqual(C.place(off, W, T), { p: ['2027-01-05', T] }); assert.equal(badOp(['cp/a', { o: 0, v: off }]), null); assert.ok(badOp(['cp/a', { o: 0, v: { n: 'x' } }]));
});
test('a fortnightly chore on its usual day isn’t due again the week after', () => {
  const f = q('2', []), x = { l: '2026-12-29', p: ['2026-12-29'] }; assert.equal(one(f, x).day, '2027-01-12'); assert.ok(!one(f, x, NEXT)); assert.ok(one(f, { p: ['2026-12-29'], n: W }, NEXT));
});
test('what is kept is what the server takes', () => {
  let x = null; for (const w of ['2026-12-28', '2027-01-04', W, NEXT]) x = C.place(x, w, w); assert.equal(x.p.length, 3); assert.equal(badOp(['cp/a', { o: 0, v: { l: T, ...x } }]), null); assert.equal(badOp(['cp/a', null]), null);
  for (const v of [{ l: 'today' }, { p: ['x'] }, { p: [T, T, T, T] }, { p: T }, { z: 1 }]) assert.ok(badOp(['cp/a', { o: 0, v }]), JSON.stringify(v));
});
