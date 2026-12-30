const test = require('node:test'), assert = require('node:assert'), D = require('../public/dishes'), P = require('../public/plan');

test('a dinner gets the right picture', () => {
  for (const [t, k] of [['Tacos', 'taco'], ['Spag bol', 'spag'], ['Chicken curry', 'curry'], ['Butter chicken', 'curry'], ['Roast chicken', 'roast'], ['Chicken wraps', 'wrap'], ['Chicken burgers', 'burger'], ['BBQ chicken pizza', 'pizza'], ['Leftover pizza', 'left'], ['Pumpkin soup', 'soup'], ['Fish and chips', 'fish'], ['Pad thai', 'stir'], ['Sausage rolls', 'sand']]) assert.equal(D.match(t), k, t);
});
test('anything else gets a covered plate, and every picture exists', () => {
  for (const t of ['Something nice', '', undefined, 'Smoothie bowl']) assert.equal(D.match(t), 'own');
  for (const k of D.keys) assert.match(D.svg(k), /^<svg class="ds .*<\/svg>$/s);
});
test('every dinner idea has its own picture', () => { for (const t of P.IDEAS.din) assert.notEqual(D.match(t), 'own', t); });
