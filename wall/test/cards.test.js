const test = require('node:test'), assert = require('node:assert'), C = require('../public/cards'), { badOp } = require('../server/rules');
const full = s => { const l = s.cols; assert.equal(l[0].x, 64); assert.equal(l.at(-1).x + l.at(-1).w, 1836); l.forEach((c, i) => { assert.ok(c.w >= C.MIN[c.k], c.k); if (i) assert.equal(c.x, l[i - 1].x + l[i - 1].w + 20); }); return s; };
test('the usual layout is exactly where the cards have always been', () => assert.deepEqual(C.parse('').cols, [{ k: 'n', w: 430, x: 64 }, { k: 'c', w: 850, x: 514 }, { k: 's', w: 452, x: 1384 }]));
test('anything unreadable falls back to the usual layout', () => { for (const v of [null, 7, 'x', 'n', 'n430,n430', 'n0', 'c850,<b>', 'b,t452', 'n430,c850,t452,b,']) assert.equal(C.text(C.parse(v)), C.STD, String(v)); });
test('moving, hiding and bringing back always fills the row', () => {
  let s = full(C.move(C.parse(''), 'c', 0)); assert.deepEqual(s.cols.map(c => c.k), ['c', 'n', 's']);
  s = full(C.hide(s, 'n')); s = full(C.hide(s, 'b')); assert.ok(!s.on.has('b') && s.cols.some(c => c.k === 's')); s = full(C.hide(s, 't')); assert.deepEqual(s.cols.map(c => c.k), ['c']);
  assert.equal(C.hide(s, 'c'), s); // never an empty wall
  s = full(C.show(s, 'b')); assert.ok(!s.on.has('t')); s = full(C.show(full(C.show(s, 'n')), 't')); assert.equal(s.cols[0].k, 'n'); assert.equal(s.on.size, 4);
});
test('every order and hidden set survives being saved, and the server takes it', () => {
  const ids = ['n', 'c', 't', 'b']; for (let m = 1; m < 16; m++) { let s = C.parse(''); ids.forEach((id, i) => { if (!(m >> i & 1)) s = C.hide(s, id); }); for (const { k } of s.cols) for (let to = 0; to < s.cols.length; to++) { const t = full(C.move(s, k, to)), v = C.text(t); assert.deepEqual(full(C.parse(v)), t, v); assert.equal(badOp(['m/cards', { o: 0, v: { v } }]), null); } }
});
test('an edge stops before a card gets too narrow', () => { for (const by of [-9999, -30, 0, 12.6, 9999]) for (const i of [0, 1]) full(C.size(C.parse(''), i, by)); assert.equal(C.size(C.parse(''), 0, -9999).cols[0].w, C.MIN.n); });
test('stickers go with their card and come back to the same spot', () => { const u = C.parse(''), m = C.move(u, 'c', 0); for (const x of [42, 142, 338, 900, 1496, 1692]) { assert.equal(C.shift(u, u, x, 138), x); const v = C.shift(u, m, x, 138); assert.ok(Math.abs(C.shift(m, u, v, 138) - x) <= 1, String(x)); } assert.equal(C.shift(u, m, 142, 138), 1012); assert.equal(C.home(u, 142, 138), 'n'); assert.ok(!C.hide(u, 'n').cols.some(c => c.k === C.home(u, 142, 138))); });
