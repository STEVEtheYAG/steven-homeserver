// The Test now button on House Data. Runs from this server, only when someone taps it: how quickly the home router and the
// internet answer, then a short download and upload with Cloudflare's public speed test. Nothing about the family is sent.
const net = require('node:net'), crypto = require('node:crypto');
const now = () => performance.now(), rest = ms => new Promise(ok => setTimeout(ok, ms)), mid = a => [...a].sort((x, y) => x - y)[a.length >> 1];

// How long one hello takes. A refusal is still an answer, because something at that address said no
const hello = (host, port, wait = 1500) => new Promise(ok => {
  const t = now(), s = net.connect({ host, port }), end = v => { s.destroy(); ok(v); };
  s.setTimeout(wait, () => end(null)); s.once('connect', () => end(now() - t)); s.once('error', e => end(e.code === 'ECONNREFUSED' ? now() - t : null));
});
async function hellos(host, port, wait, n = 8) {
  const got = []; for (let i = 0; i < n; i++) { got.push(await hello(host, port, wait)); await rest(60); }
  const ok = got.filter(x => x !== null); return { ms: ok.length ? Math.round(mid(ok) * 10) / 10 : null, lost: n - ok.length, of: n };
}

class NetTest {
  constructor({ url = 'https://speed.cloudflare.com', ask = ['1.1.1.1', 443], port = 80, secs = 5, hold = 1500, router = () => null } = {}) { Object.assign(this, { url, ask, port, secs, hold, router, busy: null }); }
  // Two screens tapping at once share one test
  run() { return this.busy ||= this.go().finally(() => { this.busy = null; }); }
  async go() {
    const at = this.router(), router = net.isIPv4(at || '') && /^(192\.168|10|172\.(1[6-9]|2\d|3[01])|127)\./.test(at) ? await hellos(at, this.port, this.hold) : null;
    const web = await hellos(...this.ask, this.hold), out = { at: Date.now(), router: router?.ms == null && web.ms != null ? null : router, web, down: null, up: null };
    if (web.ms !== null) { out.down = await this.speed('down'); out.up = await this.speed('up'); }
    return out;
  }
  // Four at once for a few seconds. The first second is getting up to speed, so it isn't counted
  async speed(way) {
    const stop = new AbortController(), t = now(), warm = t + this.secs * 200, most = way === 'down' ? 3e8 : 1e8, blob = way === 'up' ? crypto.randomBytes(8e6) : null; let n = 0, last = 0, from = 0;
    const add = b => { const x = now(); if (x < warm) return; if (!from) { from = x; return; } n += b; last = x; if (n > most) stop.abort(); };
    const timer = setTimeout(() => stop.abort(), this.secs * 1000);
    // Uploads count only once the other end has them all, because this computer says "sent" long before they leave the house
    const one = async () => { let size = 1e5; while (!stop.signal.aborted) {
      const t1 = now(), r = blob ? await fetch(`${this.url}/__up`, { method: 'POST', body: blob.subarray(0, size), headers: { 'Content-Type': 'application/octet-stream' }, signal: stop.signal }) : await fetch(`${this.url}/__down?bytes=25000000`, { signal: stop.signal, cache: 'no-store' });
      if (!r.ok) { r.body?.cancel().catch(() => {}); throw new Error(`HTTP ${r.status}`); }
      if (!blob) for await (const b of r.body) add(b.length); else { await r.arrayBuffer(); add(size); if (now() - t1 < 250) size = Math.min(size * 2, blob.length); }
    } };
    // Stopping ends the wait even if a connection won't let go
    const over = new Promise((_, no) => stop.signal.addEventListener('abort', () => no(new Error('Time’s up')), { once: true })); over.catch(() => {});
    const why = (await Promise.allSettled([one(), one(), one(), one()].map(p => Promise.race([p, over])))).find(x => x.status === 'rejected' && !stop.signal.aborted)?.reason; clearTimeout(timer); stop.abort();
    if (why) console.warn('Network test:', way, why.message);
    // Fewer than half a second of numbers isn't a fair answer
    return last - from > this.secs * 100 || n > most ? Math.round(n * 8 / (last - from) / 100) / 10 : null;
  }
}
module.exports = { NetTest };
