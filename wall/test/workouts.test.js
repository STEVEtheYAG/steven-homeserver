const test = require('node:test'), assert = require('node:assert'), W = require('../public/workouts'), { badOp } = require('../server/rules');
const MON = '2026-12-21', TUE = '2026-12-22', WED = '2026-12-23', FRI = '2026-12-25', SAT = '2026-12-26';
const store = () => { const R = {}, get = k => R[k]; return { R, get, go(ops) { for (const [k, v] of ops) { assert.equal(badOp([k, v && { o: 0, v }]), null, JSON.stringify([k, v])); if (v) R[k] = v; else delete R[k]; } return ops; } }; };
const names = s => W.week(MON).map(d => W.on(s.get, d));

test('the week starts as five sessions, a walk and a rest', () => { const s = store(); assert.deepEqual(names(s), ['ga', 'gb', '3', 'walk', 'gc', 'gd', 'rest']); assert.deepEqual(W.count(s.get, SAT), [0, 5]); });
test('ticking everything finishes the day, and unticking reopens it', () => {
  const s = store(); for (const e of W.items(s.get, TUE)) s.go(W.tick(s.get, TUE, e.n)); assert.equal(s.R['wl/' + TUE].f, 1); assert.deepEqual(W.count(s.get, TUE), [1, 5]);
  s.go(W.tick(s.get, TUE, W.items(s.get, TUE)[1].n)); assert.ok(!s.R['wl/' + TUE].f);
});
test('all done and back again', () => { const s = store(); s.go(W.finish(s.get, WED)); assert.ok(W.log(s.get, WED).f); s.go(W.finish(s.get, WED)); assert.ok(!W.log(s.get, WED).f); });
test('moving a session swaps the two days, and nothing is lost or doubled', () => {
  const s = store(); s.go(W.move(s.get, TUE, 'gc', false, MON)); assert.deepEqual(names(s), ['ga', 'gc', '3', 'walk', 'gb', 'gd', 'rest']); assert.deepEqual(W.on(s.get, '2026-12-29'), 'gb');
  s.go(W.move(s.get, WED, 'spare', false, MON)); assert.equal(names(s)[2], 'spare');
});
test('a day that has gone by is not swapped', () => { const s = store(); s.go(W.move(s.get, SAT, 'gb', false, SAT)); assert.equal(W.on(s.get, TUE), 'gb'); assert.equal(W.on(s.get, SAT), 'gb'); });
test('every week changes the pattern, and a done day keeps what was done', () => {
  const s = store(); s.go(W.finish(s.get, TUE)); s.go(W.move(s.get, FRI, 'gb', true, WED)); assert.equal(W.on(s.get, '2027-01-01'), 'gb'); assert.equal(W.on(s.get, '2026-12-29'), 'gc'); assert.equal(W.on(s.get, TUE), 'gb'); assert.deepEqual(W.move(s.get, TUE, 'gd', false, MON), []);
});
test('every week also works for a session that was only on that day', () => { const s = store(); s.go(W.move(s.get, TUE, 'gc', false, MON)); s.go(W.move(s.get, TUE, 'gc', true, MON)); assert.equal(W.on(s.get, '2026-12-29'), 'gc'); assert.deepEqual([...names(s)].sort(), ['3', 'ga', 'gb', 'gc', 'gd', 'rest', 'walk']); });
const J = '2027-01-05', JM = '2027-01-04', keys = s => Object.keys(s.R), item = (s, k, n) => W.items(s.get, k).find(e => e.n === n), days = n => Array.from({ length: n }, (_, i) => W.add('2026-12-28', i));
test('sessions can be changed and put back, and still take turns', () => {
  const s = store(), n = () => W.of(s.get, 'gb', J).x.map(e => e.n); assert.equal(n()[0], 'Lat pulldown'); s.go(W.step(s.get, 'gb', 'Lat pulldown', 'r', 1, J)); s.go(W.step(s.get, 'gb', 'Seated row', 's', 1, J)); assert.deepEqual(W.of(s.get, 'gb', J).x.slice(0, 2).map(e => [e.s, e.r]), [[3, 11], [4, 10]]);
  s.go(W.drop(s.get, 'gb', 'Tricep pushdown', J)); assert.ok(!n().includes('Tricep pushdown')); s.go(W.join(s.get, 'gb', 'Leg extension', J)); assert.equal(n().indexOf('Leg extension'), 3); assert.notEqual(W.of(s.get, 'gb', W.add(J, 28)).x[0].n, 'Lat pulldown'); s.go(W.reset('gb')); assert.equal(W.of(s.get, 'gb', J).x[0].r, 10);
});
test('the guided order goes set by set, then round by round', () => {
  const s = store(), l = W.steps(s.get, JM); assert.deepEqual(l.slice(1, 12).map(x => [x.n, x.set, x.rest]).filter((_, i) => i < 4 || i > 5), [['Hip thrust', 1, 90], ['Hip thrust', 2, 90], ['Hip thrust', 3, 90], ['Shoulder press machine', 1, 90], ['Cable kickback', 1, 0], ['Cable lateral raise', 1, 0], ['Cable face pull', 1, 45], ['Cable kickback', 2, 0], ['Cable lateral raise', 2, 0]]);
  let n = 0; for (let x; (x = W.next(s.get, JM)) && n < 99; n++) s.go(W.mark(s.get, JM, x.n, x.set)); assert.equal(n, l.length); assert.ok(W.log(s.get, JM).f);
});
test('every gym day for two years: no doubles, no standing crunches, no stretch, and it fits the time', () => {
  const s = store(); for (const k of days(728)) { const id = W.on(s.get, k); if (!W.session(id)) continue; const l = W.items(s.get, k).map(e => e.n); assert.equal(new Set(l).size, l.length, k); assert.ok(!l.some(n => /crunch.*cable|cable crunch|^stretch/i.test(n)));
    const work = k >= '2027-01-04' && ![0, 6].includes(new Date(k + 'T12:00').getDay()); assert.equal(W.length(s.get, k), work ? 45 : 60); assert.ok(W.mins(s.get, k) <= (work ? 45 : 60), `${k} ${W.mins(s.get, k)}`); assert.ok(W.phases(s.get, k).length >= 3); }
});
test('phases have plain names', () => { const s = store(); assert.deepEqual(W.phases(s.get, JM).map(p => p.n), ['Warm-up', 'Strength', 'Cable circuit', 'Dumbbell superset', 'Abs and waist']); });
test('circuits change every two weeks and strength every four', () => { const s = store(), g = k => W.of(s.get, 'ga', k).x.map(e => e.n), a = g('2026-12-28'), b = g('2027-01-11'), c = g('2027-01-25'); assert.deepEqual(g(JM), a); assert.equal(b[0], a[0]); assert.notEqual(b[3], a[3]); assert.notEqual(c[0], a[0]); });
test('the length can be chosen, and the short one is the first circuit', () => { const s = store(); s.go(W.setLength(s.get, JM, 60)); assert.equal(W.items(s.get, JM).at(-1).g, 'f'); s.go(W.setLength(s.get, JM, 45)); assert.equal(W.log(s.get, JM).t, undefined); s.go(W.setLength(s.get, JM, 20)); assert.equal(W.items(s.get, JM).length, 4); s.go(W.short(s.get, JM)); assert.equal(W.length(s.get, JM), 45); });
test('ticking a set keeps its numbers, and carries the weight on', () => {
  const s = store(), n = 'Hip thrust'; s.go(W.lift(s.get, JM, n, 0, '40')); s.go(W.done(s.get, keys(s), JM, n, 0)); assert.deepEqual([s.R['wl/' + JM].k[n], s.R['wl/' + JM].r[n]], [['40'], [10]]); assert.deepEqual(W.shown(s.get, keys(s), JM, item(s, JM, n)).map(v => v.kg), ['40', '40', '40']);
  s.go(W.reps(s.get, JM, n, 0, '9')); s.go(W.copy(s.get, keys(s), JM, n)); assert.deepEqual([s.R['wl/' + JM].k[n], s.R['wl/' + JM].r[n], s.R['wl/' + JM].x[n]], [['40', '40', '40'], [9, 9, 9], 1]);
});
const did = (s, k, n, kg, r) => { s.go(W.lift(s.get, k, n, 0, kg)); r.forEach((v, i) => { s.go(W.lift(s.get, k, n, i, kg)); s.go(W.reps(s.get, k, n, i, v)); s.go(W.done(s.get, keys(s), k, n, i)); }); }, aim = (s, k, n) => W.aim(s.get, keys(s), k, item(s, k, n));
test('all reps earns more weight, a miss stays, two misses come down', () => {
  const s = store(), n = 'Hip thrust', A = '2026-12-28', B = JM, C = '2027-01-11'; assert.equal(aim(s, A, n).kg, ''); did(s, A, n, '40', [10, 10, 10]); assert.equal(aim(s, B, n).kg, '45');
  did(s, B, n, '45', [10, 9, 8]); assert.equal(aim(s, C, n).kg, '45'); did(s, C, n, '45', [10, 8, 7]); assert.equal(aim(s, '2027-01-18', n).kg, '40');
});
test('small muscles earn reps first, and an old weight without reps stays put', () => {
  const s = store(), n = 'Cable lateral raise'; did(s, '2026-12-28', n, '5', [10, 10, 10]); assert.deepEqual([aim(s, JM, n).kg, aim(s, JM, n).r], ['5', 12]); did(s, JM, n, '5', [12, 12, 12]); s.go(W.swap(s.get, '2027-01-11', W.items(s.get, '2027-01-11').find(e => e.b === 1 && e.n.startsWith('Cable f') || e.n === 'Cable front raise').n, n)); assert.equal(aim(s, '2027-01-11', n).kg, '7.5');
  s.R['wl/' + TUE] = { w: '2', x: { 'Lat pulldown': 3 }, k: { 'Lat pulldown': ['25 kg', '25 kg', '25 kg'] }, f: 1 }; assert.equal(aim(s, '2026-12-29', 'Lat pulldown').kg, '25');
});
test('swapping: cables first, just today or from now on, or anything typed in', () => {
  const s = store(), n = 'Hip thrust', o = W.options(s.get, JM, n); assert.match(o[0], /^Cable/); s.go(W.swap(s.get, JM, n, o[0])); assert.equal(W.items(s.get, JM)[1].n, o[0]); assert.equal(W.items(s.get, W.add(JM, -7))[1].n, n); s.go(W.swap(s.get, JM, o[0], n)); assert.equal(W.log(s.get, JM).c, undefined);
  s.go(W.swap(s.get, JM, n, 'Frog pumps', true)); assert.deepEqual(['2027-01-04', '2027-03-01'].map(k => W.items(s.get, k)[1].n), ['Frog pumps', 'Frog pumps']); assert.equal(W.items(s.get, JM)[1].r, 10); assert.deepEqual(W.swap(s.get, JM, 'Frog pumps', 'cable kickback'), []);
});
test('a fresh mix leaves started moves alone and keeps the shape', () => { const s = store(), was = W.items(s.get, JM); s.go(W.done(s.get, keys(s), JM, 'Hip thrust', 0)); s.go(W.mix(s.get, JM, () => 0)); const l = W.items(s.get, JM); assert.equal(l[1].n, 'Hip thrust'); assert.equal(l.length, was.length); assert.equal(new Set(l.map(e => e.n)).size, l.length); assert.ok(l.slice(2).every((e, i) => e.n !== was[i + 2].n)); });
test('skipping counts as dealt with, but not on its own', () => { const s = store(), l = W.items(s.get, JM); for (const e of l) s.go(W.skip(s.get, JM, e.n)); assert.ok(!W.log(s.get, JM).f); s.go(W.tick(s.get, JM, l[1].n)); assert.ok(W.log(s.get, JM).f); });
test('the Sunday plan sets the workout days', () => {
  const s = store(), w = JM, ex = [['Gym'], [], ['Pilates', 'Walk'], ['Walk'], ['Gym'], [], ['Yoga']]; s.go(W.allot(s.get, w, ex, w)); assert.deepEqual(W.week(w).map(d => W.on(s.get, d)), ['ga', 'rest', '3', 'walk', 'gb', 'rest', 'active']);
  s.go(W.finish(s.get, w)); s.go(W.allot(s.get, w, Array(7).fill([]), w)); assert.deepEqual(W.week(w).map(d => W.on(s.get, d)), ['ga', 'gb', '3', 'walk', 'gc', 'gd', 'rest']);
});
test('days logged with the first version keep their name', () => { const s = store(); s.R['wl/' + MON] = { w: '1', x: { 'Goblet squat': 3 }, f: 1 }; s.R['ww/1'] = { w: '4' }; assert.equal(W.on(s.get, MON), '1'); assert.equal(W.of(s.get, '1').n, 'Full body'); assert.deepEqual(W.items(s.get, MON).map(e => e.n), ['Goblet squat']); assert.equal(W.on(s.get, JM), 'gc'); });
test('weight, ticks and measurements', () => {
  const s = store(); s.go(W.weigh(s.get, JM, '61,4')); s.go(W.weigh(s.get, J, '61')); assert.equal(W.averages(s.get, J).at(-1).kg, 61.2); assert.equal(W.weigh(s.get, JM, '6'), null); s.go(W.weigh(s.get, J, '')); assert.equal(s.R['wb/' + J], undefined);
  s.go(W.finish(s.get, JM)); s.go(W.toggle(s.get, JM, 'w')); assert.deepEqual(W.ticks(s.get, JM), { g: true, w: true, p: false }); s.go(W.toggle(s.get, JM, 'g')); assert.equal(W.ticks(s.get, JM).g, false);
  assert.ok(W.measureDue(s.get, keys(s), JM)); s.go(W.measure(s.get, JM, 'waist', '70.5')); assert.ok(!W.measureDue(s.get, keys(s), W.add(JM, 27))); assert.ok(W.measureDue(s.get, keys(s), W.add(JM, 28))); assert.equal(W.measure(s.get, JM, 'waist', '7'), null);
});
test('the check-in is about next week on a Sunday, and lists what goes up', () => { const s = store(); did(s, '2026-12-28', 'Hip thrust', '40', [10, 10, 10]); assert.equal(W.checkWeek('2027-01-03'), JM); assert.ok(W.checkDue(s.get, keys(s), '2027-01-03')); assert.deepEqual(W.review(s.get, keys(s), JM).rows[0], { n: 'Hip thrust', up: 1, say: 'Up from 40 to 45 kg' }); });
test('bad workout records are refused', () => { for (const op of [['wl/soon', { o: 0, v: { w: '1', x: {} } }], ['wl/' + MON, { o: 0, v: { w: '9', x: {} } }], ['wl/' + MON, { o: 0, v: { w: '1', x: [] } }], ['ww/7', { o: 0, v: { w: '1' } }], ['wo/ga', { o: 0, v: { id: 'ga', n: 'x', w: [], x: [] } }], ['wo/ga', { o: 0, v: { id: 'ga', n: 'x', w: [], x: [{ q: 'nope', g: 'm', s: 3 }] } }], ['wb/' + MON, { o: 0, v: { kg: 5 } }], ['wm/' + MON, { o: 0, v: { neck: 30 } }], ['wl/' + MON, { o: 0, v: { w: 'ga', x: {}, r: { a: ['9'] } } }], ['wo/walk', { o: 0, v: { id: 'walk', n: 'x', w: [], x: [{ n: 'a', g: 'm', s: 1, r: 1 }] } }]]) assert.ok(badOp(op), JSON.stringify(op)); });
test('every session as written can be saved', () => { for (const w of W.LIB) assert.equal(badOp(['wo/' + w.id, { o: 0, v: w }]), null, w.n); });
// ---- one person each
const person = (s, who) => { const m = W.mine(s.get, () => Object.keys(s.R), who); return { ...m, go: ops => s.go(m.ops(ops)) }; };
test('everyone else starts with an empty week, and Tamara’s is as it was', () => {
  const s = store(), a = person(s, 'steven'), t = person(s, 'tamara'); assert.ok(a.none()); assert.ok(W.week(MON).every(d => a.blank(d) && W.on(a.get, d) === 'rest')); assert.deepEqual(W.count(a.get, SAT), [0, 0]);
  assert.ok(!t.none()); assert.ok(W.week(MON).every(d => !t.blank(d) && W.on(t.get, d) === W.on(s.get, d)));
});
test('one person’s sessions, ticks and weights never touch another’s', () => {
  const s = store(), p = Object.fromEntries(W.PEOPLE.map(w => [w, person(s, w)])), was = names(s);
  p.steven.go(p.steven.put(MON, 'gb', false, MON)); p.steven.go(W.done(p.steven.get, p.steven.keys(), MON, W.items(p.steven.get, MON)[1].n, 0)); p.steven.go(W.weigh(p.steven.get, MON, '80')); p.steven.go(W.measure(p.steven.get, MON, 'waist', '80')); p.steven.go(W.step(p.steven.get, 'gb', W.of(p.steven.get, 'gb', MON).x[0].n, 's', 1, MON));
  assert.ok(Object.keys(s.R).length >= 5); assert.ok(Object.keys(s.R).every(k => /^w[a-z]\/steven-/.test(k))); assert.deepEqual(names(s), was); assert.equal(W.log(s.get, MON), null); assert.ok(!W.changed(s.get, 'gb')); assert.ok(W.changed(p.steven.get, 'gb')); assert.ok(p.ivy.none());
  p.tamara.go(W.finish(p.tamara.get, TUE)); assert.ok(s.R['wl/' + TUE].f); assert.equal(W.log(p.steven.get, TUE), null); assert.deepEqual(p.tamara.keys(), ['wl/' + TUE]); assert.ok(p.steven.keys().includes('wl/' + MON));
});
test('filling an empty week: the same session can go on two days, and rest counts as picked', () => {
  const s = store(), a = person(s, 'ivy'); a.go(a.put(MON, 'walk', true, MON)); a.go(a.put(WED, 'walk', true, MON)); assert.equal(W.on(a.get, MON), 'walk'); assert.equal(W.on(a.get, WED), 'walk'); assert.equal(W.on(a.get, '2026-12-30'), 'walk');
  a.go(a.put(TUE, 'rest', false, MON)); assert.ok(!a.blank(TUE)); assert.ok(a.blank(FRI)); assert.equal(W.on(a.get, FRI), 'rest');
});
test('names only go in front of workout records, and only the household’s', () => { for (const k of ['wl/locky-' + MON, 'wl/steven-soon', 'wp/ivy-steven-' + MON]) assert.ok(badOp([k, { o: 0, v: k[1] === 'p' ? { w: 'ga' } : { w: 'ga', x: {} } }]), k); assert.equal(badOp(['wl/steven-' + MON, null]), null); });

test('a run is saved as an active day with a mark, so an older wall still understands it', () => {
  const s = store(), p = person(s, 'steven'); p.go(p.put(WED, 'run', false, MON)); assert.deepEqual(s.R['wp/steven-' + WED], { w: 'active', run: 1 }); assert.equal(W.on(p.get, WED), 'run');
  p.go(W.finish(p.get, WED)); assert.equal(s.R['wl/steven-' + WED].run, 1); assert.equal(W.on(p.get, WED), 'run'); assert.ok(W.log(p.get, WED).f); p.go(W.finish(p.get, WED)); assert.ok(!W.log(p.get, WED).f);
  p.go(p.put(FRI, 'run', true, MON)); assert.equal(W.on(p.get, W.add(FRI, 7)), 'run');
  assert.ok(badOp(['wp/' + WED, { o: 0, v: { w: 'run' } }])); assert.ok(badOp(['wp/' + WED, { o: 0, v: { w: 'ga', run: 1 } }]));
});
test('a day changed during the week remembers what it was, until it is put back', () => {
  const s = store(), p = person(s, 'tamara'); assert.equal(W.wasOn(p.get, WED), '');
  p.go(p.put(WED, 'walk', false, TUE)); assert.equal(W.wasOn(p.get, WED), '3'); assert.equal(W.wasOn(p.get, '2026-12-24'), 'walk'); // the two days trade places, so both changed
  p.go(p.put(WED, 'rest', false, TUE)); assert.equal(W.wasOn(p.get, WED), '3');
  p.go(p.put(WED, '3', false, TUE)); assert.equal(W.on(p.get, WED), '3'); assert.equal(W.wasOn(p.get, WED), '');
  const q = person(store(), 'tamara'); q.go(q.put(WED, 'active', true, TUE)); assert.equal(W.wasOn(q.get, WED), '3'); assert.equal(W.wasOn(q.get, W.add(WED, 7)), '');
});
test('filling in an empty day, planning a later week or the Sunday plan is not a change', () => {
  const s = store(), p = person(s, 'steven'); p.go(p.put(WED, 'run', false, TUE)); assert.equal(W.wasOn(p.get, WED), '');
  p.go(p.put(WED, 'rest', false, TUE)); assert.equal(W.wasOn(p.get, WED), 'run');
  const t = person(s, 'tamara'); t.go(t.put(W.add(WED, 7), 'active', false, TUE)); assert.equal(W.wasOn(t.get, W.add(WED, 7)), '');
  t.go(W.allot(t.get, W.add(MON, 7), [['Run'], [], [], [], [], [], []], SAT)); assert.equal(W.on(t.get, W.add(MON, 7)), 'run'); assert.equal(W.wasOn(t.get, W.add(MON, 7)), '');
  p.go(p.put(W.add(MON, 7), 'run', false, '2026-12-27')); p.go(p.put(W.add(MON, 7), 'walk', false, '2026-12-27')); assert.equal(W.wasOn(p.get, W.add(MON, 7)), 'run'); // Sunday night, Monday changed
});
