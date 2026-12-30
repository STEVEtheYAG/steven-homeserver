const test = require('node:test'), assert = require('node:assert'), { frames } = require('../public/frames');
const part = b => Buffer.concat([Buffer.from(`--frame\r\nContent-Type: image/jpeg\r\nContent-Length: ${b.length}\r\n\r\n`), b, Buffer.from('\r\n')]);
test('pictures come out whole however the video is chopped up', () => {
  const a = [Buffer.from([1, 2, 13, 10, 13, 10, 3]), Buffer.from('second'), Buffer.from('third')], all = Buffer.concat(a.map(part));
  for (const n of [1, 7, 50, all.length]) { const out = [], f = frames(x => out.push(Buffer.from(x))); for (let i = 0; i < all.length; i += n) f(all.subarray(i, i + n)); assert.deepEqual(out, a); }
});
test('anything that is not video is refused', () => { assert.throws(() => frames(() => {})(Buffer.from('<html>\r\n\r\n'))); assert.throws(() => frames(() => {})(Buffer.alloc(2e4, 65))); });
