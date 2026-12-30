const test = require('node:test'), assert = require('node:assert'), { find, fits, closed, note } = require('../public/times');
const ev = (d, s, e, who = 'family', x = {}) => ({ id: d + s, t: 'x', d, s, e, who, i: 'cake', ...x });
const at = (list = [], x = {}) => ({ ev: list, today: '2026-12-23', now: 10, ...x }); // a Wednesday
const job = (t = 'Fix shelf', who = 'family') => ({ t, who });

test('a weekday job goes in the evening, and a call goes in office hours', () => {
  assert.deepEqual(find(job(), at()), { d: '2026-12-23', s: 17, e: 17.5 });
  assert.deepEqual(find(job('Call back'), at()), { d: '2026-12-23', s: 10.5, e: 11 });
  assert.equal(find(job('Call back'), at([], { today: '2027-01-09' })).d, '2027-01-11'); // Saturday waits for Monday
  assert.deepEqual(find(job('Groceries'), at([], { today: '2026-12-26', now: 8 })), { d: '2026-12-26', s: 9, e: 10 });
});
test('events are never overlapped, and leave a little room each side', () => {
  assert.equal(find(job(), at([ev('2026-12-23', 17, 18)])).s, 18.5);
  assert.equal(find(job(), at([ev('2026-12-23', 16, 21)])).d, '2026-12-24');
  assert.equal(find(job(), at([ev('2026-12-23', 20, 9, 'family', { z: '2026-12-26' })])).d, '2026-12-23');
  assert.equal(find(job(), at([ev('2026-12-23', 12, 9, 'family', { z: '2026-12-25' })])).d, '2026-12-26');
});
test('a trip blocks its days, but birthdays, due dates and holidays don’t', () => {
  const trip = (t, x = {}) => at([ev('2026-12-26', 0, 24, 'family', { t, a: 1, ...x })], { today: '2026-12-26', now: 8 });
  assert.equal(find(job(), trip('Torquay trip')).d, '2026-12-27');
  assert.equal(find(job(), trip('Torquay', { z: '2026-12-28' })).d, '2026-12-29');
  assert.equal(find(job('x', 'steven'), at([ev('2026-12-26', 0, 24, 'tamara', { t: 'Away', a: 1 })], { today: '2026-12-26', now: 8 })).d, '2026-12-27');
  assert.ok(!fits(job(), { d: '2026-12-26', s: 10, e: 11 }, trip('Torquay')));
  for (const t of ['Ivy’s birthday', 'Mum bday', 'Gas bill due', 'Boxing Day', 'Christmas Eve', 'New Year’s Day', 'Christmas Day (substitute day)', 'Easter Monday', 'King’s Birthday', 'School holidays']) { assert.ok(note({ t }), t); assert.equal(find(job(), trip(t)).d, '2026-12-26', t); }
  for (const t of ['Torquay', 'Boxing Day at Mum’s', 'Camping', 'Holiday in Bali', 'Easter camping']) assert.ok(!note({ t }), t);
});
test('only the right people’s events count', () => {
  assert.equal(find(job('x', 'steven'), at([ev('2026-12-23', 16, 21, 'tamara')])).d, '2026-12-24');
  assert.equal(find(job('x', 'family'), at([ev('2026-12-23', 16, 21, 'tamara')])).d, '2026-12-24');
});
test('another time, another day, two a day at most, and none when full', () => {
  const a = find(job(), at());
  assert.deepEqual(find(job(), at(), a), { d: '2026-12-23', s: 19, e: 19.5 });
  assert.equal(find(job(), at(), a, true).d, '2026-12-24');
  assert.equal(find(job(), at([], { picked: [a] })).s, 17.5);
  assert.equal(find(job(), at([], { picked: [a, { d: a.d, s: 17.5, e: 18 }] })).d, '2026-12-24');
  assert.equal(find(job(), at([ev('2026-12-20', 0, 24, 'family', { z: '2027-02-01' })])), null);
});
test('a suggestion stops fitting once it is past or taken', () => {
  const a = find(job(), at());
  assert.ok(fits(job(), a, at())); assert.ok(!fits(job(), a, at([], { now: 17.2 }))); assert.ok(!fits(job(), a, at([ev(a.d, 17, 18)])));
});
test('nothing lands on Christmas Day, and calls skip public holidays', () => {
  assert.equal(find(job(), at([], { today: '2026-12-25' })).d, '2026-12-26');
  assert.equal(find(job('Post parcel'), at([], { today: '2026-12-25' })).d, '2026-12-29'); // Boxing Day is a Saturday, so Monday is off too
  for (const d of ['2027-01-01', '2027-01-26', '2027-03-08', '2027-03-26', '2027-03-29', '2027-06-14', '2027-11-02', '2027-12-27', '2027-12-28', '2026-04-03', '2026-04-06']) assert.ok(closed(d), d);
  for (const d of ['2026-12-24', '2026-12-29', '2027-01-04', '2027-12-29']) assert.ok(!closed(d), d);
});
