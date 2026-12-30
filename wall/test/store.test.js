const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { Store } = require('../server/store'), { badOp } = require('../server/rules');
const seed = path.join(__dirname, '../server/seed.json'), dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'wall-'));
const job = (id, name) => [`dont/${id}`, { o: 1, v: { a: [name, 'family', 0, 'To do', ''] } }];

test('starts from the whiteboard, and every starting record is valid', () => {
  const s = new Store(dir(), seed); assert.ok(Object.keys(s.recs).length > 40);
  for (const e of Object.entries(s.recs)) assert.equal(badOp(e), null, e[0]);
});
test('keeps changes after a restart', () => { const d = dir(); new Store(d, seed).apply([job('a', 'Milk')]); assert.equal(new Store(d, seed).recs['dont/a'].v.a[0], 'Milk'); });
test('a damaged file loses nothing, and is kept', () => {
  const d = dir(), s = new Store(d, seed); s.apply([job('a', 'Milk')]); s.apply([job('b', 'Eggs')]); s.apply([['dont/a', null]]);
  fs.writeFileSync(path.join(d, 'wall.json'), '{"rev":3,"rec'); const t = new Store(d, seed);
  assert.deepEqual(t.recs, s.recs); assert.ok(t.rev > s.rev); assert.ok(fs.readdirSync(d).some(f => f.includes('damaged')));
});
test('a deleted file comes back from backup, not from the starting data', () => { const d = dir(), s = new Store(d, seed); s.apply([job('a', 'Milk')]); fs.unlinkSync(path.join(d, 'wall.json')); assert.deepEqual(new Store(d, seed).recs, s.recs); });
test('refuses bad records', () => {
  for (const op of [['x/1', null], ['constructor/a', null], ['dont/../a', null], ['dont/a', { o: 0, v: { a: ['', 'family', 0] } }], ['ev/1', { o: 0, v: { id: '1', t: 'x', d: 'soon', s: 9, e: 10, who: 'ivy', i: 'car' } }], ['st/1', { o: 0, v: { id: '1', w: 'ivy', k: '"><script>', x: 1, y: 1 } }], ['wk/1', { o: 0, v: { id: '1', k: '2026-12-22', w: 'ivy', ink: [[['a', 1]]] } }]]) assert.ok(badOp(op), JSON.stringify(op));
});
test('a sticker can carry a size, within reason', () => {
  const st = z => ['st/1', { o: 0, v: { id: '1', w: 'ivy', k: 'wine', x: 1, y: 1, z } }];
  assert.equal(badOp(st(1.5)), null); assert.ok(badOp(st(9))); assert.ok(badOp(st('big')));
});
test('Locky has stickers, but isn’t someone a job or event can belong to', () => {
  assert.equal(badOp(['st/1', { o: 0, v: { id: '1', w: 'locky', k: 'tee', x: 1, y: 1 } }]), null);
  assert.ok(badOp(['dont/a', { o: 0, v: { a: ['Milk', 'locky', 0] } }]));
});
