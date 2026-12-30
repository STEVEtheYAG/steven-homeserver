// Music: one card for every speaker. Spotify and Sonos both come through Home Assistant. Spotify's own speakers (the kitchen
// screen) are played through the Spotify account; Sonos ones are handed the playlist directly, as Spotify won't control them.
const crypto = require('node:crypto'), fs = require('node:fs'), path = require('node:path');
const F = { pause: 1, vol: 4, prev: 16, next: 32, play: 16384, shuffle: 32768, browse: 131072 };
const LISTS = 'current_user_playlists', RECENT = 'current_user_recently_played', KEEP_LISTS = 10 * 6e4, KEEP_RECENT = 6e4, REFUSED = [1, 6, 24].map(h => h * 36e5), COVERS = 12, COVER = /^https:\/\/([a-z0-9-]+\.)*(scdn\.co|spotifycdn\.com)\//;
const ALL = 'sonos:all', EVERY = 'Everywhere';
const track = id => { try { return /spotify:(?:track|episode):\w+/.exec(decodeURIComponent(id || ''))?.[0] || ''; } catch { return ''; } };
const cap = s => s[0].toUpperCase() + s.slice(1), hash = s => crypto.createHash('sha256').update(s).digest('hex').slice(0, 12), no = (m, code = 400) => Object.assign(new Error(m), { code });

class Music {
  // Sonos can take 6 seconds or more to say it has started, so wait up to 16
  constructor(dir, ha, { wait = 200, tries = 80, late = 3000 } = {}) {
    Object.assign(this, { ha, wait, tries, late, nudged: 0, file: path.join(dir, 'playlists.json'), songs: path.join(dir, 'recent-songs.json'), lastFile: path.join(dir, 'last-song.json'), last: null, to: '', lists: [], at: 0, recent: [], found: [], seen: 0, fails: 0, hold: 0, turn: 0, covers: new Map() });
    try { this.lists = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { /* none saved yet */ }
    try { this.last = JSON.parse(fs.readFileSync(this.lastFile, 'utf8')); this.to = this.last.on; } catch { /* nothing heard yet */ }
    try { this.recent = JSON.parse(fs.readFileSync(this.songs, 'utf8')); } catch { /* none saved yet */ }
  }
  get spotify() { return this.ids('spotify')[0] || ''; }
  ids(platform) { return [...this.ha.states.keys()].filter(id => id.startsWith('media_player.') && this.ha.platform.get(id) === platform && !this.ha.hide.has(id)); }
  uses(id) { return id.startsWith('media_player.') && ['spotify', 'sonos'].includes(this.ha.platform.get(id)); }
  get(id) { return this.ha.states.get(id) || { state: 'unavailable', attributes: {} }; }
  // Everywhere is every Sonos speaker that's on, grouped. Alexa puts an "Everywhere" of its own in Spotify's list, without the Sonos ones, so that one is left out.
  awake() { return this.ids('sonos').filter(id => this.get(id).state !== 'unavailable'); }
  group(id) { const g = this.get(id).attributes.group_members; return Array.isArray(g) && g.includes(id) ? g : [id]; }
  // The speaker the others follow, which Home Assistant lists first
  lead() { const l = this.awake(), id = ['playing', 'paused'].map(s => l.find(x => this.get(x).state === s)).find(Boolean) || l[0]; return id ? this.group(id).find(x => l.includes(x)) : ''; }
  joined() { const l = this.awake(), g = l.length > 1 ? this.group(this.lead()) : []; return l.length > 1 && l.every(id => g.includes(id)); }
  async join() {
    if (this.joined()) return;
    const lead = this.lead(); await this.call(lead, 'join', { group_members: this.awake().filter(id => id !== lead) });
    await this.until(() => this.joined(), 'The speakers didn’t group');
  }
  // Only this speaker: the rest of its group stops, and it keeps the music
  async alone(id) {
    const rest = this.group(id).filter(x => x !== id); if (!rest.length) return;
    // With nothing playing, the one picked leaves by itself. If the speaker it follows left instead, Sonos could leave it stuck and refuse to play
    const quiet = this.get(id).state !== 'playing' && this.group(id)[0] !== id;
    await this.call(quiet ? [id] : rest, 'unjoin'); await this.until(() => this.group(id).length === 1, 'The speakers didn’t separate');
  }
  // Home Assistant can stop hearing from Sonos after the network drops, and then only asks every 10 seconds. Starting that connection again fixes it, and doesn't stop the music
  nudge() {
    const id = this.awake()[0]; if (!id || Date.now() - this.nudged < 10 * 6e4) return; this.nudged = Date.now(); console.warn('Music: Sonos is slow to answer, so connecting to it again');
    this.ha.ask({ type: 'call_service', domain: 'homeassistant', service: 'reload_config_entry', service_data: { entity_id: id } }, 30000).catch(e => console.warn('Music: couldn’t connect to Sonos again,', e.message));
  }
  async until(ok, m, sonos = true) { for (let i = 0, t = Date.now(); !ok(); i++) { if (sonos && Date.now() - t >= this.late) this.nudge(); if (i >= this.tries) throw no(m, 502); await new Promise(r => setTimeout(r, this.wait)); } }
  // Every speaker: a Sonos one is its own device, the others are names in Spotify's list
  speakers() {
    const sonos = this.ids('sonos').map(id => ({ id, n: String(this.get(id).attributes.friendly_name || id), s: this.get(id).state })), have = new Set(sonos.map(x => x.n)), many = sonos.length > 1;
    if (many) have.add(EVERY);
    const sp = this.spotify, s = sp && this.get(sp), a = s?.attributes || {};
    const names = [...new Set([...(a.source_list || []), ...(a.source ? [a.source] : [])])].filter(n => !have.has(n));
    return [...names.map(n => ({ id: 'spotify:' + n, n, s: a.source === n ? s.state : 'idle' })), ...sonos, ...(many ? [{ id: ALL, n: EVERY, s: this.awake().length < 2 ? 'unavailable' : this.joined() ? this.get(this.lead()).state : 'idle' }] : [])].sort((x, y) => x.n.localeCompare(y.n));
  }
  // The one the card is about: the chosen one, unless only another is playing
  now(l = this.speakers()) { const all = l.find(x => x.id === ALL), to = this.to === 'spotify:' + EVERY && all ? ALL : this.to, whole = all && this.joined(), as = x => whole && x && this.ids('sonos').includes(x.id) ? all : x, c = as(l.find(x => x.id === to)), p = as( l.find(x => x.s === 'playing')); return (c && (c.s === 'playing' || !p) ? c : p) || as(l.find(x => x.s === 'paused')) || l.find(x => x.s !== 'unavailable') || l[0] || null; }
  entity(sp) { return sp.id === ALL ? this.lead() || this.ids('sonos')[0] : sp.id.startsWith('spotify:') ? this.spotify : sp.id; }
  cover(id) { const a = this.get(id).attributes, u = a.entity_picture_local || a.entity_picture || ''; return /^\/api\/media_player_proxy\//.test(u) ? u : ''; }
  view() {
    const l = this.speakers(), n = this.now(l), set = !!(this.spotify || this.ids('sonos').length), v = { set, lists: !!this.spotify, on: this.ha.ok, speakers: l }, last = this.lastSong();
    if (last) v.last = { t: last.t, by: last.by, art: last.b || last !== this.last ? last.art : '' };
    if (!n) return v;
    const e = this.entity(n), a = this.get(e).attributes, live = ['playing', 'paused'].includes(n.s), can = k => live && !!(a.supported_features & F[k]);
    v.to = n.id; v.s = n.s;
    if (!live) return v;
    // Where the song is up to right now. Screens count on from here by themselves
    const len = Math.round(+a.media_duration) || 0, since = n.s === 'playing' ? (Date.now() - Date.parse(a.media_position_updated_at)) / 1000 : 0, pos = Number.isFinite(a.media_position) && Number.isFinite(since) ? Math.round(Math.min(len, Math.max(0, a.media_position + since))) : null;
    return { ...v, ...(len && pos != null ? { len, pos } : {}), t: String(a.media_title || ''), by: String(a.media_artist || ''), art: this.cover(e) ? hash(this.cover(e)) : '', vol: a.volume_level == null || !can('vol') ? null : Math.round(a.volume_level * 100), mix: can('shuffle') ? !!a.shuffle : null, can: { play: can('pause') || can('play'), prev: can('prev'), next: can('next') } };
  }
  call(entity_id, service, data = {}) { return this.ha.ask({ type: 'call_service', domain: 'media_player', service, service_data: { entity_id, ...data } }, 30000); }
  // Home Assistant only opens Spotify's library while Spotify is playing. A Sonos speaker can open it any time.
  async browse(what = LISTS) {
    const ask = (entity_id, type, id) => this.ha.ask({ type: 'media_player/browse_media', entity_id, media_content_type: type, media_content_id: id }, 30000);
    if (this.get(this.spotify).attributes.supported_features & F.browse) return ask(this.spotify, what, what);
    const so = this.ids('sonos').find(id => this.get(id).state !== 'unavailable'); if (!so) throw no('Nothing is playing on Spotify', 409);
    const { config_entry_id: e } = await this.ha.ask({ type: 'config/entity_registry/get', entity_id: this.spotify });
    return ask(so, 'spotify://' + what, `spotify://${e}/${what}`);
  }
  items(r, kind) { return (r.children || []).map(c => ({ uri: new RegExp(`spotify:${kind}:\\w+$`).exec(decodeURIComponent(c.media_content_id))?.[0], n: String(c.title || cap(kind)), pic: COVER.test(c.thumbnail || '') ? c.thumbnail : '' })).filter(x => x.uri).map(x => ({ id: hash(x.uri), ...x })); }
  save(file, l) { fs.writeFileSync(file + '.new', JSON.stringify(l)); fs.renameSync(file + '.new', file); }
  async playlists() {
    if (!this.spotify) return [];
    if (Date.now() - this.at > KEEP_LISTS && (Date.now() >= this.hold || !this.lists.length)) { // with none saved, it's worth one try
      try {
        const r = await this.browse();
        this.lists = this.items(r, 'playlist'); this.at = Date.now(); this.answered(); this.save(this.file, this.lists);
      } catch (e) { const m = this.refused(e); if (!this.lists.length) throw e; console.warn('Music: showing the last playlists,', m); }
    }
    return this.lists.map(({ id, n, pic }) => ({ id, n, pic: !!pic }));
  }
  // Songs found by voice or typing. The last few searches are kept, so a song can still be tapped while the next answer comes in
  offer(l) { const now = l.map(x => ({ ...x, id: hash(x.uri), pic: COVER.test(x.pic) ? x.pic : '' })), ids = new Set(now.map(x => x.id)); this.found = [...now, ...this.found.filter(x => !ids.has(x.id))].slice(0, 40); return now.map(({ id, n, by, pic }) => ({ id, n, by, pic: !!pic })); }
  // Spotify counts every request against a quota for all our apps, and wants them to stop once it's used up. Home Assistant hides the reason and how
  // long to wait ("Unknown error"), so any refusal means a long pause: 1 hour, then 6, then 24. One answer puts it back to normal.
  // When Spotify wasn't reached at all, because no speaker could ask (409) or Home Assistant isn't signed in to it, that doesn't count
  refused(e) {
    const w = e.code === 409 || /^Invalid Spotify account/.test(e.message) ? KEEP_RECENT : REFUSED[Math.min(this.fails++, REFUSED.length - 1)];
    this.hold = Date.now() + w; return `asking again in ${w < 36e5 ? w / 6e4 + ' min' : w / 36e5 + ' h'}, ${e.message}`;
  }
  answered() { this.fails = this.hold = 0; }
  due() { return Math.max(this.seen + KEEP_RECENT + 1, this.hold); }
  reach() { return !!this.spotify && this.get(this.spotify).state !== 'unavailable'; }
  // The last songs Spotify says were played, newest first, one for each cover. Spotify gives songs here, not albums.
  async played() {
    if (!this.spotify) return [];
    if (this.reach() && Date.now() >= this.due()) {
      try {
        const pics = new Set(), l = this.items(await this.browse(RECENT), 'track').filter(x => x.pic && !pics.has(x.pic) && pics.add(x.pic)).slice(0, COVERS);
        this.recent = l; this.seen = Date.now(); this.answered(); this.save(this.songs, l);
      } catch (e) { console.warn('Music: showing the last covers,', this.refused(e)); }
    }
    return this.recent.map(({ id, n }) => ({ id, n }));
  }
  // The song on now, kept with its cover so the front page can still show it, and play it again, once it's over
  remember() {
    const n = this.ha.ok && this.now(); if (!n || !['playing', 'paused'].includes(n.s)) return;
    const e = this.entity(n), a = this.get(e).attributes, t = String(a.media_title || ''), by = String(a.media_artist || ''), pic = this.cover(e), was = this.last; if (!t) return;
    const s = this.get(this.spotify).attributes, uri = track(a.media_content_id) || (s.media_title === t ? track(s.media_content_id) : ''), same = was && was.t === t && was.by === by && was.on === n.id, art = pic ? hash(pic) : '';
    if (same && (was.uri || !uri) && (was.art === art || !art)) return;
    if (!same) this.to = n.id;
    const l = this.last = { t, by, on: n.id, uri: uri || (same ? was.uri : ''), art: art || (same ? was.art : ''), type: same ? was.type : '', b: same ? was.b : '' };
    this.save(this.lastFile, l);
    if (art) this.picture('now').then(x => { if (this.last !== l || hash(this.cover(e)) !== art) return; l.type = x.type; l.b = x.b.toString('base64'); this.save(this.lastFile, l); }).catch(() => {});
  }
  // What was heard here last. Before anything has been, the newest one in Spotify's history, which comes without the artist
  lastSong() { const r = this.recent[0]; return this.last || (this.spotify && r ? { t: r.n, by: '', uri: r.uri, art: r.id } : null); }
  // Keeps the last song on the front page current: asks again after something changes, at most once a minute, and not at all while Spotify is unavailable
  fresh() {
    if (this.freshT || !this.reach() || !this.ha.ok) return;
    this.freshT = setTimeout(async () => { const was = JSON.stringify(this.recent); await this.played(); this.freshT = null; if (JSON.stringify(this.recent) !== was) this.ha.tell(); }, Math.max(0, this.due() - Date.now()));
    this.freshT.unref();
  }
  // Sonos stops after one song, so the covers after it are lined up too. Spotify's own queue would outlast the next choice, so it's left alone.
  async lineUp(e, songs) {
    const turn = this.turn;
    for (const p of songs) { if (turn !== this.turn) return; await this.call(e, 'play_media', { media_content_type: 'track', media_content_id: p.uri, enqueue: 'add', extra: { title: p.n } }); }
  }
  // Move Spotify to one of its own speakers, and make sure it got there, so music never starts in the wrong room
  async move(name) {
    const there = () => this.get(this.spotify).attributes.source === name;
    if (there()) return;
    await this.call(this.spotify, 'select_source', { source: name });
    await this.until(there, 'Spotify didn’t move to ' + name, false);
  }
  // Take the song to a speaker Spotify can't hand it to: stop it here, then start it there from the same spot.
  // The old speaker stops first, because both can be one Spotify account. If the new one won't start, the old one carries on.
  async carry(from, to) {
    const e = this.entity(from), a = this.get(e).attributes, s = this.get(this.spotify).attributes, other = this.entity(to), { pos } = this.view();
    const uri = track(a.media_content_id) || (s.media_title === a.media_title ? track(s.media_content_id) : ''); if (!uri) throw no('Can’t tell which song this is', 409);
    const list = e === this.spotify && a.media_playlist && this.lists.find(x => x.n === a.media_playlist), turn = ++this.turn;
    await this.call(e, 'media_pause');
    try {
      if (other === this.spotify) await this.move(to.n);
      await this.call(other, 'play_media', { media_content_type: 'track', media_content_id: uri, ...(other === this.spotify ? {} : { extra: { title: String(a.media_title || '') } }) });
      await this.until(() => this.get(other).state === 'playing', to.n + ' didn’t start', other !== this.spotify);
    } catch (x) { await this.call(e, 'media_play').catch(() => {}); throw x; }
    this.to = to.id;
    if (pos > 5) await this.call(other, 'media_seek', { seek_position: pos }).catch(x => console.warn('Music: started the song from the top,', x.message));
    // Then the rest of the playlist, or the covers, as Sonos stops after one song
    if (other !== this.spotify && turn === this.turn) (list ? this.call(other, 'play_media', { media_content_type: 'playlist', media_content_id: list.uri, enqueue: 'add', extra: { title: list.n } }) : this.lineUp(other, this.recent.filter(x => x.uri !== uri))).catch(x => console.warn('Music: couldn’t line up the next songs,', x.message));
  }
  // Sonos plays Spotify through its own sign-in, not the wall's. Without one it answers with error 800, so say what to do about it
  async act(d) {
    try { return await this.does(d); } catch (e) { if (/UPnP Error 800|music service is not available/i.test(e.message)) e.say = 'Sonos can’t play Spotify yet. Add Spotify in the Sonos app'; throw e; }
  }
  async does(d) {
    const l = this.speakers(), n = this.now(l), is = k => d?.do === k;
    if (!this.ha.ok || !n) throw no('No speaker', 502);
    const e = this.entity(n);
    if (is('to')) {
      const t = l.find(x => x.id === d.v); if (!t || t.s === 'unavailable') throw no('No such speaker');
      // A Sonos speaker joins or leaves the group first. Playing music comes along by itself inside a group, or between Spotify's own speakers. Anything else is carried over.
      const sp = x => x.id.startsWith('spotify:'), same = t.id === ALL ? !sp(n) : !sp(t) && this.group(t.id).includes(e);
      if (t.id === ALL) await this.join(); else if (!sp(t)) await this.alone(t.id);
      if (n.s === 'playing' && t.id !== n.id && !same) await (sp(t) && sp(n) ? this.move(t.n) : this.carry(n, t));
      this.to = t.id; return this.ha.tell();
    }
    if (is('list') || is('song') || is('found')) {
      const song = !is('list'), from = is('found') ? this.found : song ? this.recent : this.lists, k = from.findIndex(x => x.id === d.v), p = from[k]; if (!p) throw no(song ? 'No such song' : 'No such playlist');
      const turn = ++this.turn, rest = is('found') ? [] : from.slice(k + 1); // the others found are other guesses, not what to play next
      if (n.id.startsWith('spotify:')) await this.move(n.n); else if (n.id === ALL) await this.join();
      this.to = n.id;
      const r = await this.call(e, 'play_media', { media_content_type: song ? 'track' : 'playlist', media_content_id: p.uri, ...(e === this.spotify ? {} : { extra: { title: p.n } }) });
      if (song && e !== this.spotify && turn === this.turn) this.lineUp(e, rest).catch(x => console.warn('Music: couldn’t line up the next songs,', x.message));
      return r;
    }
    if (is('last')) {
      const p = this.lastSong(); if (!p) throw no('Nothing has been played yet');
      const uri = p.uri || this.recent.find(x => x.n === p.t)?.uri, turn = ++this.turn;
      if (n.id.startsWith('spotify:')) await this.move(n.n); else if (n.id === ALL) await this.join();
      this.to = n.id;
      if (!uri) return this.call(e, 'media_play');
      const r = await this.call(e, 'play_media', { media_content_type: uri.split(':')[1], media_content_id: uri, ...(e === this.spotify ? {} : { extra: { title: p.t } }) });
      if (e !== this.spotify && turn === this.turn) this.lineUp(e, this.recent.filter(x => x.uri !== uri)).catch(x => console.warn('Music: couldn’t line up the next songs,', x.message));
      return r;
    }
    if (!['playing', 'paused'].includes(n.s)) throw no('Nothing is playing');
    this.to = n.id;
    if (is('play')) return this.call(e, n.s === 'playing' ? 'media_pause' : 'media_play');
    if (is('next')) return this.call(e, 'media_next_track');
    if (is('prev')) return this.call(e, 'media_previous_track');
    if (is('mix') && typeof d.v === 'boolean') return this.call(e, 'shuffle_set', { shuffle: d.v });
    if (is('vol') && Number.isInteger(d.v) && d.v >= 0 && d.v <= 100 && n.id === ALL) {
      // Each one moves by the same amount, so a speaker that was quieter stays quieter
      const by = d.v / 100 - (this.get(e).attributes.volume_level || 0);
      return Promise.all(this.awake().map(id => this.call(id, 'volume_set', { volume_level: Math.round(Math.min(1, Math.max(0, (this.get(id).attributes.volume_level || 0) + by)) * 100) / 100 })));
    }
    if (is('vol') && Number.isInteger(d.v) && d.v >= 0 && d.v <= 100) return this.call(e, 'volume_set', { volume_level: d.v / 100 });
    throw no('Not allowed');
  }
  // Pictures go through the wall, so screens never see Home Assistant's address or key
  async picture(what) {
    let u = '';
    if (what === 'last') { const l = this.lastSong(); if (l?.b) return { type: l.type, b: Buffer.from(l.b, 'base64') }; what = this.last ? '' : l?.art || ''; }
    if (what === 'now') { const n = this.now(), p = n && this.cover(this.entity(n)); if (p) u = this.ha.url + p; } else u = [...this.lists, ...this.recent, ...this.found].find(x => x.id === what)?.pic || '';
    if (!u) throw no('No picture', 404);
    const k = hash(u); if (this.covers.has(k)) return this.covers.get(k);
    const r = await fetch(u, { signal: AbortSignal.timeout(10000), redirect: 'error' }), type = (r.headers.get('content-type') || '').split(';')[0];
    if (!r.ok || !/^image\/(jpeg|png|webp)$/.test(type)) throw no('No picture', 404);
    const b = Buffer.from(await r.arrayBuffer()); if (b.length > 3e6) throw no('No picture', 404);
    const x = { type, b }; this.covers.set(k, x); if (this.covers.size > 80) this.covers.delete(this.covers.keys().next().value); return x;
  }
}
module.exports = { Music };
