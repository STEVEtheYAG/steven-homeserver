// Used by scripts/home-key.sh. Reads the key from standard input, checks it works, and only then saves it.
const fs = require('node:fs'), path = require('node:path');
let s = ''; process.stdin.on('data', d => s += d).on('end', async () => {
  const key = s.trim(), url = process.env.HA_URL || 'http://host.docker.internal:8123';
  try {
    if (!/^[\w.-]{20,1000}$/.test(key)) throw new Error('That doesn’t look like a Home Assistant key. Copy the whole thing and try again.');
    let r; try { r = await fetch(`${url}/api/`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(10000) }); } catch { throw new Error('Couldn’t reach Home Assistant. Is it running?'); }
    if (r.status === 401) throw new Error('Home Assistant didn’t accept that key. Make a new one and try again.');
    if (!r.ok) throw new Error(`Home Assistant answered with error ${r.status}.`);
    const f = path.join(process.env.DATA_DIR || path.join(__dirname, '../data'), 'home-assistant.json');
    fs.writeFileSync(f + '.tmp', JSON.stringify({ key }), { mode: 0o600 }); fs.renameSync(f + '.tmp', f);
  } catch (e) { console.error(e.message); process.exit(1); }
});
