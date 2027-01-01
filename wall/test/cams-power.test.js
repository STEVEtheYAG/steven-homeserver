const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http');
const { Cams } = require('../server/cams'), { Power, read } = require('../server/power'), { badOp } = require('../server/rules');
const cell = (d, t, u, c = 'interval') => `<td class="${c}" data-date="${d}" data-time="${t}" data-usage="${u}"></td>`;

test('half hours land in the right slot and year', () => {
  const r = read(cell('Dec 31', '12:00 AM - 12:30 AM', '0.188 kWh') + cell('Jan 01', ' 6:30 AM -  7:00 AM', '1.5 kWh', 'interval peak_interval') + cell('Jan 02', '11:30 PM - 12:00 AM', '0 kWh') + '<td class="interval"></td>' + cell('Jan 02', 'x', '1 kWh'), '2027-01-02');
  assert.deepEqual(Object.keys(r).sort(), ['2026-12-31', '2027-01-01', '2027-01-02']); assert.equal(r['2026-12-31'][0], .188); assert.equal(r['2027-01-01'][13], 1.5); assert.equal(r['2027-01-02'][47], 0); assert.equal(r['2027-01-02'][0], null);
});
test('a part day is never shown', () => { const p = new Power(fs.mkdtempSync(path.join(os.tmpdir(), 'pw-')), { changed() {} }); p.days = { '2026-12-21': Array(48).fill(.5), '2026-12-22': [...Array(20).fill(.5), ...Array(28).fill(null)] }; assert.deepEqual(p.view().days.map(d => [d.d, d.t]), [['2026-12-21', 24]]); });
test('the sign-in never goes to another site', async () => {
  let hit = 0; const evil = http.createServer((q, r) => { hit++; r.end(); }).listen(0), s = http.createServer((q, r) => { r.writeHead(302, { location: `http://127.0.0.1:${evil.address().port}/` }); r.end(); }).listen(0);
  const p = new Power(fs.mkdtempSync(path.join(os.tmpdir(), 'pw-')), { url: `http://127.0.0.1:${s.address().port}`, changed() {} }); p.key = { token: 'x' }; assert.equal(await p.get(), false); assert.equal(hit, 0); assert.equal(p.why, 'off'); evil.close(); s.close();
});
const cam = (shown = ['eufy.t8410aaaa']) => { const c = new Cams({ url: 'http://x', video: 'http://x', shown: () => shown, changed() {} }); c.sent = []; c.ask = async d => { c.sent.push(d); return d.cmd === 'devices.list' ? { devices: [{ sn: 'T8410AAAA', name: 'Living', power: 'wired', stream: '/s' }, { sn: 'T8B00BBBB', name: 'Dining', power: 'battery', state: { battery: 64 }, stream: '/s' }, { sn: 'T8224"><x', stream: '/s' }, { sn: 'HOMEBASE' }] } : { auth: { state: 'ok' } }; }; return c; };
test('screens only get cameras eufy shares with the wall', async () => { const c = cam(); c.ok = true; await c.fill(); assert.deepEqual(c.list().map(x => x.id), ['eufy.t8410aaaa', 'eufy.t8b00bbbb']); assert.deepEqual(Object.keys(c.view().e), ['eufy.t8410aaaa']); assert.ok(!JSON.stringify(c.view()).includes('T8410')); assert.equal(c.on('eufy.t8410aaaa').sn, 'T8410AAAA'); assert.deepEqual(c.view().all.map(x => x.a.wired), [true, false]); assert.throws(() => c.on('eufy.t8224zzzz'), { code: 404 }); c.ok = false; assert.deepEqual(c.view().all, []); assert.throws(() => c.on('eufy.t8410aaaa'), { code: 503 }); });
test('a code is only sent when eufy asked for one', async () => { const c = cam(); await assert.rejects(c.code('123456'), { code: 400 }); c.auth = { state: 'require_2fa' }; await assert.rejects(c.code('12 34; x'), { code: 400 }); c.ok = false; assert.equal(await c.code('123456'), 'ok'); assert.deepEqual(c.sent[0], { cmd: 'auth.submit', code: '123456' }); });
test('camera and electricity cards can be stored', () => { for (const e of ['eufy.t8410p1234', 'power.powershop']) assert.equal(badOp(['hc/a', { o: 0, v: { id: 'a', e } }]), null); });
const PIC = x => 'data:image/png;base64,' + x.repeat(80);
test('letters are only sent for the picture on the screen, and never when old', async () => {
  const c = cam(); c.signin({ state: 'require_captcha', image: PIC('B') });
  assert.equal(await c.code('DPQ8', 'A'.repeat(60)), 'require_captcha'); assert.equal(c.sent.length, 0); assert.match(c.view().auth.why, /letters changed/);
  c.auth.old = true; c.signin({ state: 'require_captcha', image: PIC('B') }); assert.equal(c.auth.old, true); await assert.rejects(c.code('DPQ8', 'B'.repeat(60)), { code: 400 }); assert.equal(c.sent.length, 0);
  c.signin({ state: 'require_captcha', image: PIC('C') }); assert.ok(!c.auth.old); assert.equal(await c.code('DPQ8', 'C'.repeat(60)), 'ok'); assert.equal(c.sent[0].captcha, 'DPQ8'); assert.equal(c.why, '');
});
test('the wall says why eufy refused, without personal details', async () => {
  const { reason } = require('../server/cams'), f = (n, m) => reason(new Error(`/passport/login failed (200/${n}): ${m}`));
  assert.match(f(26161, 'x'), /too many tries.*26161/); assert.match(f(10019, 'x'), /locked/); assert.match(f(26108, 'Email address or password incorrect'), /password is wrong/); assert.match(reason(new Error('The connection dropped')), /restarted/);
  assert.equal(f(77, 'Odd a@b.co | data={"token":"abc"}'), 'eufy said no: Odd the account (eufy code 77)'); assert.ok(!reason(new Error('login returned no session: {"auth_token":"abc"}')).includes('abc'));
  const c = cam(); c.signin({ state: 'require_captcha', image: PIC('B') }); c.ask = async () => { throw new Error('/passport/login failed (200/26161): slow down'); };
  await assert.rejects(c.code('DPQ8', 'B'.repeat(60))); assert.match(c.view().auth.why, /few hours/); assert.equal(c.view().auth.old, true); c.signin({ state: 'ok' }); assert.equal(c.why, '');
});
test('a press of the doorbell is kept when the camera sees movement straight after', async () => {
  const c = cam(); await c.fill().catch(() => {}); c.ok = true; await c.fill(); const sn = [...c.cams.values()][0].sn, id = [...c.cams.keys()][0];
  c.hear({ event: 'personDetected', deviceSn: sn }); assert.equal(c.card(c.cams.get(id)).a.rang, undefined);
  c.hear({ event: 'doorbellPress', deviceSn: sn }); c.hear({ event: 'motion', deviceSn: sn }); const a = c.card(c.cams.get(id)).a; assert.equal(a.what, 'move'); assert.ok(a.rang > 0); clearTimeout(c.t);
});
