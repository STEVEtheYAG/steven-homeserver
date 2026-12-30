const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { Devices } = require('../server/devices');
test('a chosen name sticks, can be cleared, and nothing odd gets saved', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dev-')), d = new Devices(dir), id = '00:0e:58:00:00:07';
  d.name(id, ' Study speaker '); assert.equal(new Devices(dir).with([{ id }])[0].mine, 'Study speaker');
  for (const [a, b] of [['__proto__', 'x'], [id, 'x'.repeat(31)], [id, 5], [null, 'x']]) assert.throws(() => d.name(a, b));
  d.name(id, ''); assert.equal(new Devices(dir).with([{ id }])[0].mine, undefined); assert.equal(d.with(undefined), null);
});
