const test = require('node:test'), assert = require('node:assert'), G = require('../public/groceries'), P = require('../public/plan'), { badOp } = require('../server/rules');
const put = (k, t, d = 0) => [k, { o: 0, v: { a: [t, '', d] } }], run = (R, ops) => { for (const [k, r] of [...ops, ...G.tally(R, ops)]) if (r) R[k] = r; else delete R[k]; };

test('every tile, usual and meal idea has a real picture, and an aisle fits on the wall', () => {
  for (const a of G.AISLES) { assert.ok(a.x.length <= 15, a.n); for (const [n, p] of a.x) { assert.ok(G.PIC[p], n); assert.equal(G.match(n), p); } }
  for (const t of [...G.START, ...P.IDEAS.shop, ...P.foodFor(['Tacos', 'Spag bol', 'Stir fry']), ...P.foodFor(['Roast chicken', 'Burgers', 'Pizza']), ...P.foodFor(['Curry', 'Wraps', 'Salad']), ...P.foodFor(['Sandwiches', 'BBQ', 'Fish', 'Eggs'])]) assert.notEqual(G.match(t), 'bagfood', t);
});
test('typed things get a sensible picture, anything else a grocery bag', () => {
  for (const [t, p] of [['full cream milk', 'milk'], ['Toothpaste', 'paste'], ['Tomato paste', 'sauce'], ['Peanut butter', 'spread'], ['Ice-cream', 'icecream'], ['Sweet potato', 'sweetpotato'], ['Dog chews', 'bone'], ['Orange juice', 'juice'], ['Something odd', 'bagfood'], ['', 'bagfood']]) assert.equal(G.match(t), p, t);
  for (const k of Object.keys(G.PIC)) assert.ok(!/<script|on\w+=/i.test(G.PIC[k]));
});
test('usuals start with common things and learn from the counts', () => {
  assert.deepEqual(G.usuals([]), G.START);
  const u = G.usuals([{ t: 'Mince', n: 5 }, { t: 'milk', n: 9 }, { t: 'Kombucha', n: 3 }, { t: 'Typo', n: 1 }, { t: 'Batteries', n: 1 }]);
  assert.deepEqual(u.slice(0, 3), ['Milk', 'Mince', 'Kombucha']); assert.ok(!u.includes('Typo')); assert.ok(!u.includes('Batteries')); assert.equal(u.length, 15); assert.equal(new Set(u).size, 15);
});
test('counting: on is one more, taken off is one less, bought and cleared changes nothing', () => {
  const R = {}, n = () => R['sc/dog-food']?.v.n;
  run(R, [put('shop/a', 'Dog food')]); assert.equal(n(), 1);
  run(R, [put('shop/a', 'Dog food', 1)]); assert.equal(n(), 1);
  run(R, [['shop/a', null]]); assert.equal(n(), 1);
  run(R, [put('shop/b', 'dog food')]); assert.equal(n(), 2);
  run(R, [['shop/b', null]]); assert.equal(n(), 1);
  run(R, [put('shop/c', 'Dog food'), put('shop/d', 'Milk'), put('shop/e', '!!!')]); assert.equal(n(), 2); assert.equal(R['sc/milk'].v.n, 1); assert.deepEqual(Object.keys(R).filter(k => k.startsWith('sc/')).sort(), ['sc/dog-food', 'sc/milk']);
  run(R, [['shop/d', null]]); assert.ok(!('sc/milk' in R));
});
test('a screen can’t write the counts itself', () => assert.ok(badOp(['sc/milk', { o: 0, v: { t: 'Milk', n: 5 } }])));
