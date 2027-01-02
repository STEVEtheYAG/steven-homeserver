// The Talk tab. Words come from the speech container beside the wall (ears/), then are matched to a few set phrases here.
// Nothing is saved: not the sound, and not the words.
const fs = require('node:fs'), path = require('node:path');
const no = (m, code = 400) => Object.assign(new Error(m), { code });
const plain = s => String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f'’.]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/^ ?the /, '').trim();
const tidy = s => { s = s.replace(/^[\s,.:;"“”-]+|[\s,.:;!?"“”-]+$/g, ''); return s && (s[0].toUpperCase() + s.slice(1)).slice(0, 80).trim(); };

// "to-do" is heard as to do, todo, to-do and two do
const TODO = '(?:to|two)[\\s-]?do(?:s|\'s)?', JOB = `(?:(?:list|item|items|job|task)s?)`;
// The small word at the start goes missing or comes out as "a", "at" or "I'd" often enough to allow for it
const ADD = '(?:add|added|and|at|a|an|i\'d|put|pop|stick|write|chuck)';
const LISTS = [
  ['shop', new RegExp(`^(?:${ADD}\\s+)?(.+?)[\\s,]+(?:to|on|onto|in|into)\\s+(?:the\\s+|my\\s+|our\\s+)?(?:shopping|grocery|groceries)(?:\\s+list)?$`, 'i')],
  ['todo', new RegExp(`^(?:${ADD}\\s+)?(.+?)[\\s,]+(?:to|on|onto|in|into)\\s+(?:the\\s+|my\\s+|our\\s+)?${TODO}(?:\\s+${JOB})?$`, 'i')],
  ['todo', new RegExp(`^(?:${ADD}\\s+)?(?:a\\s+|an\\s+|the\\s+)?(?:new\\s+)?${TODO}(?:\\s+${JOB})?(?:\\s+(?:called|saying))?[\\s,.:]+(?:to\\s+)?(.+)$`, 'i')]
];

function parse(heard, speakers = []) {
  let s = String(heard).replace(/[“”"]/g, '').replace(/’/g, "'").replace(/\s+/g, ' ').trim().replace(/[.!?,\s]+$/, '');
  s = s.replace(/^(?:hey|hi|ok|okay)[\s,]+wall[\s,.!]+/i, '').replace(/^(?:please|can you|could you|can we)[\s,]+/i, '').replace(/[\s,]+please$/i, '');
  const p = /^(?:play|put on)\b[\s,:]*(.*)$/i.exec(s);
  if (p) {
    let q = p[1].replace(/[\s,]+(?:on|from) spotify$/i, ''), to = '';
    // "on the kitchen screen" only counts when there's a speaker called that, so Girls on Film is still a song
    for (const x of speakers) { const r = new RegExp(`(?:^|[\\s,]+)(?:(?:on|in)\\s+(?:the\\s+|my\\s+)?)${plain(x.n) === 'everywhere' ? '?' : ''}${plain(x.n).split(' ').join('[\\W_]+')}$`, 'i'); if (r.test(q)) { to = x.id; q = q.replace(r, ''); break; } }
    q = q.replace(/[\s,]+on spotify$/i, '').replace(/^(?:the\s+)?(?:song|track)\s+/i, '').trim();
    if (!q || /^(?:some\s+|the\s+|my\s+)?(?:music|songs?|spotify|something)$/i.test(q)) return { do: 'last', to };
    return { do: 'song', q, to };
  }
  for (const [k, r] of LISTS) { const m = r.exec(s), t = m && tidy(m[1]); if (t && !/^(?:items?|lists?|jobs?|tasks?)$/i.test(t)) return { do: k, t }; }
  // "Add call the plumber" with no list named is a to-do. Only a clear "add" will do here
  const m = /^add\s+(.+)$/i.exec(s), t = m && tidy(m[1]);
  return t && !/^(?:a\s+)?(?:new\s+)?(?:to|two)[\s-]?do/i.test(t) ? { do: 'todo', t } : { do: '' };
}

// Song names go to Spotify's own search, as Home Assistant can't search it. It only reads the public catalogue.
class Songs {
  constructor(dir, { auth = 'https://accounts.spotify.com', api = 'https://api.spotify.com' } = {}) { Object.assign(this, { file: path.join(dir, 'spotify.json'), auth, api, token: '', until: 0, had: new Map() }); }
  get key() { try { return JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { return null; } }
  get set() { return !!this.key; }
  async sign(k = this.key) {
    if (!k) throw no('Song search isn’t set up', 409);
    const r = await fetch(this.auth + '/api/token', { method: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(`${k.id}:${k.secret}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=client_credentials', signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw no('Spotify didn’t accept the ID and secret', r.status === 400 || r.status === 401 ? 401 : 502);
    const d = await r.json(); this.token = d.access_token; this.until = Date.now() + (d.expires_in - 60) * 1000;
  }
  async ask(q, again, offset = 0) {
    if (!this.token || Date.now() > this.until) await this.sign();
    const r = await fetch(`${this.api}/v1/search?${new URLSearchParams({ q, type: 'track', market: 'AU', limit: '10', ...(offset ? { offset: String(offset) } : {}) })}`, { headers: { Authorization: 'Bearer ' + this.token }, signal: AbortSignal.timeout(8000) });
    if (r.status === 401 && !again) { this.token = ''; return this.ask(q, true, offset); }
    if (!r.ok) throw no('Spotify answered ' + r.status, 502);
    return ((await r.json()).tracks?.items || []).filter(x => x && /^spotify:track:\w+$/.test(x.uri) && x.is_playable !== false).map(x => ({ uri: x.uri, n: String(x.name), by: (x.artists || []).map(a => a.name).join(', '), pic: x.album?.images?.at(-2)?.url || x.album?.images?.[0]?.url || '' }));
  }
  // The last few answers are kept, so deleting a letter doesn't ask Spotify again
  async find(q) {
    const k = q.trim().toLowerCase(); if (this.had.has(k)) return this.had.get(k);
    const l = await this.look(q.trim()); this.had.set(k, l); if (this.had.size > 50) this.had.delete(this.had.keys().next().value); return l;
  }
  // More by one artist, ten at a time. "A, B" can be two artists or one name with a comma, so the whole name goes first
  async by(artist, page = 0) {
    if (!this.set) return []; const k = `by|${artist}|${page}`; if (this.had.has(k)) return this.had.get(k);
    let l = []; for (const a of new Set([artist, artist.split(', ')[0]])) { const who = plain(a); l = who ? (await this.ask(`artist:"${a.replace(/"/g, '')}"`, false, page * 10)).filter(x => ` ${plain(x.by)} `.includes(` ${who} `)) : []; if (l.length) break; }
    this.had.set(k, l); if (this.had.size > 50) this.had.delete(this.had.keys().next().value); return l;
  }
  async look(q) {
    // "Dreams by Fleetwood Mac" is a title and a band, but "Stand by Me" is only a title, so the band has to match
    const m = /^(.+)\s+by\s+(.+)$/i.exec(q); let l = [];
    if (m) { const who = plain(m[2]); l = (await this.ask(`track:${m[1]} artist:${m[2]}`)).filter(x => ` ${plain(x.by)} `.includes(` ${who} `)); }
    if (!l.length) l = await this.ask(q);
    const seen = new Set(); return l.filter(x => { const k = plain(x.n) + '|' + plain(x.by); return !seen.has(k) && seen.add(k); }).slice(0, 5);
  }
}

class Voice {
  constructor(dir, music, { url = 'http://family-ears:8070', ...o } = {}) { Object.assign(this, { music, url, songs: new Songs(dir, o) }); if (music) music.by = (a, page) => this.songs.by(a, page); }
  async words(b) {
    let r; try { r = await fetch(this.url + '/hear', { method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: b, signal: AbortSignal.timeout(20000) }); } catch { throw no('Speech isn’t running', 503); }
    if (!r.ok) throw no('Speech answered ' + r.status, 502);
    return String((await r.json()).text || '').slice(0, 300);
  }
  // Typed into the Music pop-up
  async find(q) { return this.music.offer((await this.songs.find(q)).slice(0, 4)); }
  why(e) { return [401, 409].includes(e.code) ? 'key' : 'net'; }
  // Works out what was asked. The screen then does it, so Cancel always means nothing happens
  async hear(b) {
    const heard = await this.words(b), d = { heard, ...parse(heard, this.music.speakers()) };
    if (d.do === 'song') { try { d.songs = this.music.offer(await this.songs.find(d.q)); } catch (e) { console.warn('Song search:', e.message); d.why = this.why(e); d.songs = []; } }
    return d;
  }
}
module.exports = { Voice, Songs, parse };
