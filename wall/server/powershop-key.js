// Used by scripts/powershop.sh. Reads the sign-in from standard input, checks it works, and only then saves it.
const path = require('node:path'), { Power } = require('./power');
let s = ''; process.stdin.on('data', d => s += d).on('end', async () => {
  const v = s.trim().replace(/^(remember_user_token|_pow\w*)=/i, ''), dir = process.env.DATA_DIR || path.join(__dirname, '../data');
  try {
    if (!/^[\w.%=+/-]{20,4000}$/.test(v)) throw new Error('That doesn’t look right. Copy the whole Value and try again.');
    const p = new Power(dir, { url: process.env.POWER_URL, changed() {} }); let d;
    // Either cookie will do, and they look alike, so try it as the long-lasting one first
    p.key = { token: v };
    try { d = await p.look(); } catch (e) { const name = e.key && await p.plain(); if (!name) throw e; p.key = { sess: v, name }; d = await p.look(); }
    d = Object.keys(d).sort(); p.save(p.keyFile, p.key); console.log(`Found usage from ${d[0]} to ${d.at(-1)}.`);
    if (p.key.sess) console.log('This is the shorter sign-in. The wall keeps it going, but you may need to do this again now and then.');
  } catch (e) { console.error(e.key ? 'Powershop didn’t accept that. Log in again, then copy the new Value.' : e.cause ? 'Couldn’t reach Powershop. Is the internet working?' : e.message); process.exit(1); }
});
