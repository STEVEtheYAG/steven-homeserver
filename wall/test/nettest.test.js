const test = require('node:test'), assert = require('node:assert'), http = require('node:http');
const { NetTest } = require('../server/nettest');
const site = (code = 200) => new Promise(ok => { const s = http.createServer(async (q, r) => {
  s.hits.push(q.method + q.url); if (code !== 200) { q.resume(); r.writeHead(code); return r.end(); }
  if (q.method === 'POST') { try { for await (const b of q) s.got += b.length; } catch { return; /* the test stopped sending */ } return r.end('ok'); }
  let left = 250; const go = () => { while (left-- > 0) if (!r.write(Buffer.alloc(1e5))) return r.once('drain', go); r.end(); }; go(); r.on('error', () => {});
}); s.hits = []; s.got = 0; s.listen(0, '127.0.0.1', () => ok(s)); });
const shut = s => { s.closeAllConnections(); s.close(); };
const make = (s, more) => new NetTest({ url: `http://127.0.0.1:${s.address().port}`, ask: ['127.0.0.1', s.address().port], port: s.address().port, secs: 1, router: () => '127.0.0.1', ...more });

test('a good connection gives every number', async () => { const s = await site(), r = await make(s).run(); assert.ok(r.down > 0 && r.up > 0, JSON.stringify(r)); assert.ok(r.web.ms >= 0 && r.router.ms >= 0); assert.equal(r.web.lost, 0); assert.ok(s.got > 0); shut(s); });
test('two taps share one test', async () => { const s = await site(), t = make(s, { secs: .3 }), a = t.run(); assert.equal(a, t.run()); await a; assert.equal(t.busy, null); shut(s); });
test('no internet: no speed test is tried', async () => { const s = await site(), r = await make(s, { ask: ['nobody.invalid', 9], hold: 100 }).run(); assert.equal(r.web.ms, null); assert.equal(r.down, null); assert.deepEqual(s.hits, []); shut(s); });
test('the speed site saying no still gives the rest', async () => { const s = await site(429), r = await make(s).run(); assert.equal(r.down, null); assert.equal(r.up, null); assert.ok(r.web.ms >= 0); shut(s); });
test('only a home address counts as the router', async () => { const s = await site(429); for (const a of ['8.8.8.8', 'evil.example', null]) assert.equal((await make(s, { router: () => a, secs: .2 }).run()).router, null); shut(s); });
