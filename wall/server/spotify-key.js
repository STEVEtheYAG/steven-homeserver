// Used by scripts/spotify-key.sh. Reads the ID and secret from standard input, checks they work, and only then saves them.
const fs = require('node:fs'), { Songs } = require('./voice');
let s = ''; process.stdin.on('data', d => s += d).on('end', async () => {
  const [id = '', secret = ''] = s.trim().split(/\s+/), songs = new Songs(process.env.DATA_DIR || require('node:path').join(__dirname, '../data'), { auth: process.env.SPOTIFY_AUTH });
  try {
    if (!/^[0-9a-f]{32}$/i.test(id) || !/^[0-9a-f]{32}$/i.test(secret)) throw new Error('Each one should be 32 letters and numbers. Copy the whole thing and try again.');
    try { await songs.sign({ id, secret }); } catch (e) { throw new Error(e.code === 401 ? 'Spotify didn’t accept those. Check you copied both from the same app.' : 'Couldn’t reach Spotify. Is the internet working?'); }
    fs.writeFileSync(songs.file + '.tmp', JSON.stringify({ id, secret }), { mode: 0o600 }); fs.renameSync(songs.file + '.tmp', songs.file);
  } catch (e) { console.error(e.message); process.exit(1); }
});
