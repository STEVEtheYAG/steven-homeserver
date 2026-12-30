const test = require('node:test'), assert = require('node:assert'), P = require('../public/plan'), Times = require('../public/times'), { badOp } = require('../server/rules');
let n = 0; const o = { today: '2027-01-10', rid: () => 'r' + ++n }, W = '2027-01-11';
const apply = (R, ops) => { for (const op of ops) { assert.equal(badOp(op), null, JSON.stringify(op)); if (op[1]) R[op[0]] = op[1]; else delete R[op[0]]; } return R; };
const vals = (R, c) => Object.entries(R).filter(([k]) => k.startsWith(c + '/')).map(([, r]) => r.v);
const full = R => { const D = P.begin(R, W); D.din = ['Tacos', 'Spag bol', '', '', 'Pizza']; D.lun[0] = 'Salad'; D.shop = ['Milk', 'mince']; D.fun[6] = 'Beach'; D.date = { i: 4, t: 'Dinner out', s: 23 }; D.ex.s[0] = ['Gym']; D.ex.t[0] = ['Gym', 'Walk']; return D; };
const base = () => ({ 'shop/a': { o: 0, v: { a: ['Mince', '', 0] } }, 'rt/k': { o: 0, v: { id: 'k', n: 'Kitchen', f: 'w', d: [1], s: '', who: 'family' } }, 'ev/x': { o: 0, v: { id: 'x', t: 'Dentist', d: '2027-01-12', s: 10, e: 11, who: 'steven', i: 'calendar-days' } } });

test('the week to plan: next week at the weekend, this week otherwise', () => { assert.equal(P.week('2027-01-10'), W); assert.equal(P.week('2027-01-09'), W); assert.equal(P.week('2027-01-11'), W); assert.equal(P.week('2027-01-15'), W); assert.equal(P.week('2026-12-27'), '2026-12-28'); });
test('answers land on the wall in shapes the server accepts, and nothing else is touched', () => {
  const R = apply(base(), P.finish(base(), full(base()), o));
  assert.deepEqual(vals(R, 'wk').map(v => [v.k, v.t, v.on]), [['2027-01-11', 'Tacos', 1], ['2027-01-12', 'Spag bol', 1], ['2027-01-15', 'Pizza', 1]]);
  assert.deepEqual(R['lu/2027-01-11'].v, { t: 'Salad' }); assert.deepEqual(vals(R, 'shop').map(v => v.a[0]), ['Mince', 'Milk']);
  assert.deepEqual(vals(R, 'ev').map(v => v.t).sort(), ['Beach', 'Date: Dinner out', 'Dentist', 'Gym (Steven)', 'Gym (Tamara)', 'Walk (Tamara)']);
  assert.equal(vals(R, 'ev').find(v => /Date/.test(v.t)).e, 24); assert.equal(R['m/plan'].v.v, W); assert.ok(P.done(R, W)); assert.ok(R['rt/k']);
});
test('going through it again changes nothing unless an answer changed', () => {
  const R = apply(base(), P.finish(base(), full(base()), o)), D = P.begin(R, W); assert.deepEqual(P.finish(R, D, o), []);
  D.din[0] = 'Curry'; D.din[1] = ''; D.lun[0] = ''; D.fun[6] = ''; D.date.s = 19; D.ex.t[0] = ['Walk']; apply(R, P.finish(R, D, o));
  assert.deepEqual(vals(R, 'wk').map(v => v.t), ['Pizza', 'Curry']); assert.equal(R['lu/2027-01-11'], undefined);
  assert.deepEqual(vals(R, 'ev').map(v => v.t).sort(), ['Date: Dinner out', 'Dentist', 'Gym (Steven)', 'Walk (Tamara)']); assert.equal(vals(R, 'ev').find(v => /Date/.test(v.t)).s, 19);
});
test('someone else’s dinner ideas and later changes are kept', () => {
  const R = { 'wk/i': { o: 0, v: { id: 'i', k: W, w: 'ivy', t: 'tacos' } }, 'wk/j': { o: 1, v: { id: 'j', k: W, w: 'ivy', ink: [[[1, 1]]], on: 1 } } }, D = P.begin(R, W);
  assert.deepEqual(P.finish(R, D, o).map(x => x[0]), ['m/plan']); D.din[0] = 'Tacos'; const a = apply(structuredClone(R), P.finish(R, D, o));
  assert.equal(vals(a, 'wk').length, 2); assert.equal(a['wk/i'].v.on, 1); assert.equal(a['wk/j'].v.on, undefined);
  const late = structuredClone(R); late['ev/pf-z'] = { o: 0, v: { id: 'pf-z', t: 'Zoo', d: W, s: 0, e: 24, a: 1, who: 'steven', i: 'calendar-days' } }; assert.ok(!P.finish(late, D, o).some(([k]) => k === 'ev/pf-z'));
});
test('days already gone are left alone', () => { const D = full({}), ops = P.finish({}, D, { ...o, today: '2027-01-13' }); assert.deepEqual(ops.filter(([k]) => /^(wk|lu)/.test(k)).map(x => x[1].v.t), ['Pizza']); assert.ok(!ops.some(x => /Gym/.test(x[1]?.v.t))); });
test('chores: minus removes, plus adds', () => { const R = base(), D = P.begin(R, W); D.off = ['rt/k', 'rt/gone']; D.plus = [{ n: 'Windows', f: 'm' }]; apply(R, P.finish(R, D, o)); assert.deepEqual(vals(R, 'rt').map(v => [v.n, v.f]), [['Windows', 'm']]); });
test('quick picks: recent first, no doubles, groceries from meals', () => { const R = { 'wk/a': { o: 0, v: { id: 'a', k: '2027-01-02', w: 'family', t: 'Laksa', on: 1 } } }; const l = P.picks(R, 'din'); assert.equal(l[0], 'Laksa'); assert.equal(new Set(l).size, l.length); assert.deepEqual(P.foodFor(['Tacos', '', 'Spag bol']), ['Mince', 'Taco shells', 'Lettuce', 'Cheese', 'Pasta', 'Pasta sauce']); });
test('planned exercise doesn’t block a day when finding times for to-dos', () => { assert.ok(Times.note({ id: 'pxs-1', a: 1, t: 'Gym (Steven)' })); assert.ok(!Times.note({ id: 'c1', a: 1, t: 'Camping' })); assert.ok(!Times.note({ id: 'pd-1', t: 'Date: Movie' })); });
test('the month to plan, and the Sunday it’s asked', () => { assert.equal(P.month('2026-12-27'), '2027-01'); assert.equal(P.month('2026-12-24'), '2026-12'); assert.equal(P.month('2027-01-10'), '2027-01'); assert.ok(P.monthDue('2026-12-27')); assert.ok(P.monthDue('2027-01-31')); assert.ok(!P.monthDue('2026-12-20')); assert.ok(!P.monthDue('2026-12-26')); assert.equal(P.days('2027-02').length, 28); });
test('month answers become calendar events the server accepts', () => {
  const M = { m: '2027-01', add: [{ t: 'Beach house', i: 'car', w: 'Trip', days: ['2027-01-24', '2027-01-23', '2027-01-30'], s: null }, { t: 'Dinner', i: 'utensils', w: 'Dinner', days: ['2027-01-14', '2027-01-15'], s: 23 }, { t: 'Gone', i: 'car', w: '', days: ['2027-01-01'], s: null }] }, R = apply({}, P.finishMonth({}, M, o));
  assert.deepEqual(vals(R, 'ev').map(v => [v.t, v.d, v.z, v.a, v.e]), [['Beach house', '2027-01-23', '2027-01-24', 1, 24], ['Beach house', '2027-01-30', undefined, 1, 24], ['Dinner', '2027-01-14', undefined, undefined, 24], ['Dinner', '2027-01-15', undefined, undefined, 24]]);
  assert.ok(P.monthDone(R, '2027-01')); assert.ok(!P.monthDone(R, '2027-02')); assert.deepEqual(P.finishMonth(R, { m: '2027-01', add: [] }, o), []);
});
test('names read naturally', () => { assert.deepEqual([['Birthday', 'Nan'], ['Birthday', 'Nan’s'], ['Birthday', 'Nan’s birthday'], ['Trip', 'Lorne'], ['Visitors', 'Sam'], ['', 'Zoo'], ['Work', '']].map(a => P.title(...a)), ['Nan’s birthday', 'Nan’s birthday', 'Nan’s birthday', 'Lorne', 'Visitors: Sam', 'Zoo', 'Work']); });
test('chores get their days on Finish, new ones too, and a removed one takes its days with it', () => {
  const R = base(); R['rt/b'] = { o: 1, v: { id: 'b', n: 'Bins', f: 'w', d: [], s: '', on: 'Sunday', who: 'family' } }; const D = P.begin(R, W); D.days = { k: '2027-01-12', b: '', n: '2027-01-13', gone: '2027-01-13' }; D.plus = [{ n: 'Windows', f: 'w', id: 'n', who: 'ivy' }];
  apply(R, P.finish(R, D, o)); assert.deepEqual(R['cp/k'].v, { p: ['2027-01-12'] }); assert.deepEqual(R['cp/n'].v, { p: ['2027-01-13'] }); assert.equal(R['rt/n'].v.who, 'ivy'); assert.equal(R['rt/b'].v.on, undefined); assert.ok(!R['cp/b'] && !R['cp/gone']);
  const E = P.begin(R, W); assert.deepEqual(P.finish(R, E, o), []); E.off = ['rt/k']; apply(R, P.finish(R, E, o)); assert.ok(!R['rt/k'] && !R['cp/k']);
});
