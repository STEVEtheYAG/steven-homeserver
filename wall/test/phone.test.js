const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn } = require('node:child_process');
const { Login } = require('../server/login');

test('phones get the phone page, screens get the wall, and nobody gets either without the PIN', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phone-')), login = new Login(dir), port = 18000 + process.pid % 2000; login.set('4829');
  const server = spawn(process.execPath, [path.join(__dirname, '../server/index.js')], { env: { ...process.env, DATA_DIR: dir, PORT: port }, stdio: ['ignore', 'pipe', 'ignore'] });
  t.after(() => server.kill()); await new Promise(ok => server.stdout.once('data', ok));
  const cookie = 'wall=' + login.try('4829').token, iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)', ipad = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';
  const page = async (p, ua, c = cookie) => { const s = await (await fetch(`http://localhost:${port}${p}`, { headers: { 'User-Agent': ua, Cookie: c } })).text(); return /phone\.js/.test(s) ? 'phone' : /wall\.js/.test(s) ? 'wall' : /login\.js/.test(s) ? 'pin' : s; };
  assert.equal(await page('/', iphone), 'phone'); assert.equal(await page('/', ipad), 'wall'); assert.equal(await page('/phone', ipad), 'phone'); assert.equal(await page('/?wall', iphone), 'wall');
  for (const p of ['/', '/phone', '/?wall']) assert.equal(await page(p, iphone, ''), 'pin');
  // A page already on the phone isn't sent again, and a new one travels squeezed
  const one = h => fetch(`http://localhost:${port}/phone.js`, { headers: { Cookie: cookie, ...h } }), r1 = await one(), tag = r1.headers.get('etag'); assert.equal(r1.headers.get('content-encoding'), 'gzip'); assert.match(await r1.text(), /The phone's view/); assert.equal((await one({ 'If-None-Match': tag })).status, 304); assert.equal((await one({ 'If-None-Match': tag, Cookie: '' })).status, 401);
  for (const [p, code] of [['/phone-icon.png', 200], ['/phone.webmanifest', 200], ['/phone.js', 401], ['/phone.html', 401]]) assert.equal((await fetch(`http://localhost:${port}${p}`)).status, code, p);
});

test('inside Home Assistant the phone page has a Devices button, and says so before the Menu strip goes', { skip: !fs.existsSync(path.join(__dirname, '../../home-assistant')) && 'only the wall folder is here' }, () => {
  const read = f => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8'), phone = read('wall/public/phone.js'), home = read('home-assistant/family-home.js'), config = read('home-assistant/config/configuration.yaml');
  for (const m of ['has-devices', 'devices']) { assert.ok(phone.includes(`toHA('${m}')`), m); assert.ok(home.includes(`'family:${m}'`), m); }
  for (const p of ['family-shopping', 'family-workouts']) { assert.ok(home.includes(`'/${p}'`), p); assert.ok(config.includes(`url_path: ${p}`), p); }
  assert.equal(new Set(config.match(/family-home\.js\?v=\w+/g)).size, 1);
});
