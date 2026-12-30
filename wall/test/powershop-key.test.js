const test = require('node:test'), assert = require('node:assert'), http = require('node:http'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn } = require('node:child_process');
const { Power } = require('../server/power');
const REM = 'r'.repeat(60) + '==--' + 'a'.repeat(40), SES = 's'.repeat(60) + '%3D--' + 'b'.repeat(40);
// A pretend Powershop that knows both cookies and renews the plain one on every visit
const shop = () => { let n = 0, good = SES; const s = http.createServer((q, r) => {
  const c = Object.fromEntries((q.headers.cookie || '').split('; ').map(x => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)])), plain = c._pow_test === good, ok = c.remember_user_token === REM || plain;
  if (plain) good = SES + ++n; r.setHeader('Set-Cookie', [`_pow_test=${plain ? good : 'anon'}; path=/; HttpOnly`, 'cookie_test=x; path=/']);
  if (!ok) return r.end('<title>Powershop Login</title><input type="password">');
  r.end({ '/properties': '<a href="/customers/7/balance">Go</a>', '/customers/7/balance': '<a href="/customers/7/usage">Usage</a>', '/customers/7/usage': '<a href="/properties/9/usage_report">Report</a>' }[q.url] || Array.from({ length: 48 }, (_, i) => `<td class="interval" data-date="Dec 22" data-time="${(i >> 1) % 12 || 12}:${i % 2 ? '30' : '00'} ${i < 24 ? 'AM' : 'PM'} - x" data-usage="0.1 kWh">`).join('')); });
  return new Promise(ok => s.listen(0, '127.0.0.1', () => ok({ s, url: `http://127.0.0.1:${s.address().port}` }))); };
const paste = (url, dir, v) => new Promise(ok => { const p = spawn(process.execPath, [path.join(__dirname, '../server/powershop-key.js')], { env: { ...process.env, DATA_DIR: dir, POWER_URL: url } }); let o = ''; p.stdout.on('data', d => o += d); p.stderr.on('data', d => o += d); p.on('close', code => ok({ code, o })); p.stdin.end(v + '\n'); });
test('either Powershop cookie works, wrong ones are refused, and the plain one is kept going', async () => {
  const { s, url } = await shop(), dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pk-')), saved = d => JSON.parse(fs.readFileSync(path.join(d, 'powershop.json')));
  const a = dir(), b = dir(), c = dir();
  assert.equal((await paste(url, a, REM)).code, 0); assert.equal(saved(a).token, REM);
  const r = await paste(url, b, '_pow_test=' + SES); assert.equal(r.code, 0, r.o); assert.match(r.o, /shorter sign-in/); assert.ok(!r.o.includes('ssss')); assert.equal(saved(b).name, '_pow_test'); assert.ok(saved(b).sess.startsWith(SES) && saved(b).sess !== SES);
  const bad = await paste(url, c, 'x'.repeat(80)); assert.equal(bad.code, 1); assert.match(bad.o, /didn’t accept/); assert.ok(!fs.existsSync(path.join(c, 'powershop.json')));
  const before = saved(b).sess, p = new Power(b, { url, changed() {}, visit: 40 }); assert.ok(p.view().set); p.start(); await new Promise(ok => setTimeout(ok, 400)); assert.notEqual(saved(b).sess, before); assert.equal(p.why, ''); assert.equal(p.view().days.length, 1);
  p.key.sess = 'gone'; await new Promise(ok => setTimeout(ok, 150)); assert.equal(p.why, 'key'); s.close(); s.closeAllConnections();
});
