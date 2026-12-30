const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { Login } = require('../server/login');
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pin-')), made = (d, now) => { const l = new Login(d, now); l.set('482913'); return l; };

test('no PIN means nobody gets in', () => { const l = new Login(dir()); assert.equal(l.ready, false); assert.equal(l.ok('wall=1.a.' + '0'.repeat(64)), false); });
test('a damaged PIN file locks the wall, it does not open it', () => { const d = dir(); made(d); fs.writeFileSync(path.join(d, 'login.json'), '{'); assert.equal(new Login(d).ready, false); });
test('the right PIN signs in, and still counts after a restart', () => { const d = dir(), t = made(d).try('482913').token; assert.ok(new Login(d).ok(`x=1; wall=${t}`)); });
test('the PIN itself is never written down, and only the owner can read the file', () => { const d = dir(); made(d); const f = path.join(d, 'login.json'); assert.ok(!fs.readFileSync(f, 'utf8').includes('482913')); assert.equal(fs.statSync(f).mode & 0o777, 0o600); });
test('refuses wrong PINs, short PINs, odd input and altered cookies', () => {
  const l = made(dir()), t = l.try('482913').token; for (const p of ['000000', '', null, 482913]) assert.ok(l.try(p).wrong);
  assert.throws(() => l.set('123')); assert.equal(l.ok('wall=' + t.replace(/^\d/, '9')), false); assert.equal(l.ok('wall='), false); assert.equal(l.ok(), false);
});
test('a sign-in runs out after a year', () => { let n = 1e12; const l = made(dir(), () => n), t = 'wall=' + l.try('482913').token; assert.ok(l.ok(t)); n += 366 * 864e5; assert.equal(l.ok(t), false); });
test('changing the PIN signs every screen out', () => { const l = made(dir()), t = 'wall=' + l.try('482913').token; l.set('111222'); assert.equal(l.ok(t), false); });
test('five wrong tries make even the right PIN wait, and the wait grows', () => {
  let n = 1e12; const l = made(dir(), () => n); for (let i = 0; i < 4; i++) assert.ok(l.try('000000').wrong);
  assert.equal(l.try('000000').wait, 30); assert.ok(l.try('482913').wait); n += 31e3; assert.equal(l.try('000000').wait, 60); n += 61e3; assert.ok(l.try('482913').token);
});
test('a four digit PIN works', () => { const l = made(dir()); l.set('4829'); assert.ok(l.try('4829').token); assert.ok(l.try('4828').wrong); });
