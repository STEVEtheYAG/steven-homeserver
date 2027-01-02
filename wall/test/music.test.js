const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { Music } = require('../server/music');
const S = 'media_player.spotify_x', L = 'media_player.lounge', FULL = 131072 | 2048 | 512 | 32768 | 16384 | 32 | 16 | 4 | 2 | 1;
function make(sp = {}, so = {}, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mu-'))) {
  const st = (state, attributes) => ({ state, attributes }), sent = [];
  const ha = { ok: true, url: 'http://ha', hide: new Set(), platform: new Map([[S, 'spotify'], [L, 'sonos'], ['media_player.tv', 'samsung']]), tell() {}, states: new Map([[S, st(sp.s || 'idle', { supported_features: sp.s ? FULL : 2048, source_list: ['Kitchen screen', 'Phone'], ...sp.a })], [L, st(so.s || 'idle', { friendly_name: 'Lounge', supported_features: FULL, ...so.a })], ['media_player.tv', st('playing', {})]]) };
  ha.ask = async d => { sent.push(d); if (d.type === 'media_player/browse_media') return { children: [{ title: 'Mix', media_content_id: d.entity_id === L ? 'spotify://E/spotify:playlist:abc' : 'spotify:playlist:abc', thumbnail: 'https://evil.example/x.jpg' }] }; if (d.type === 'config/entity_registry/get') return { config_entry_id: 'E' }; if (d.service === 'select_source' && !sp.stuck) ha.states.set(S, st('paused', { ...ha.states.get(S).attributes, source: d.service_data.source, supported_features: FULL })); };
  return { m: new Music(dir, ha, { wait: 1, tries: 3 }), sent, ha, dir };
}
test('only Spotify and Sonos count as music, and a shared name shows once', () => {
  const { m } = make({ a: { source_list: ['Lounge', 'Phone'] } }); assert.deepEqual(m.speakers().map(s => s.id), [L, 'spotify:Phone']); assert.ok(m.uses(L)); assert.ok(!m.uses('media_player.tv'));
});
test('playlists come through a Sonos speaker while Spotify is quiet, and only Spotify’s own pictures are fetched', async () => {
  const { m, sent } = make(); const l = await m.playlists(); assert.equal(l.length, 1); assert.equal(l[0].pic, false); assert.equal(m.lists[0].uri, 'spotify:playlist:abc');
  assert.deepEqual(sent.at(-1), { type: 'media_player/browse_media', entity_id: L, media_content_type: 'spotify://current_user_playlists', media_content_id: 'spotify://E/current_user_playlists' });
});
test('with no Sonos and nothing playing it says so, or shows the last list', async () => {
  const a = make(); await a.m.playlists(); const b = make({}, { s: 'unavailable' }, a.dir); assert.equal((await b.m.playlists()).length, 1); await assert.rejects(make({}, { s: 'unavailable' }).m.playlists(), { code: 409 });
});
test('music never starts in the wrong room', async () => {
  const a = make(); const [p] = await a.m.playlists(); await a.m.act({ do: 'to', v: 'spotify:Phone' }); await a.m.act({ do: 'list', v: p.id }); assert.deepEqual(a.sent.slice(-2).map(d => d.service), ['select_source', 'play_media']); assert.equal(a.sent.at(-2).service_data.source, 'Phone');
  const b = make({ stuck: true }); const [q] = await b.m.playlists(); await b.m.act({ do: 'to', v: 'spotify:Phone' }); await assert.rejects(b.m.act({ do: 'list', v: q.id })); assert.ok(!b.sent.some(d => d.service === 'play_media'));
});
test('a playing speaker takes over the card, and nothing odd gets through', async () => {
  const { m, sent } = make({}, { s: 'playing', a: { media_title: 'Song', volume_level: .3, entity_picture: 'https://evil.example/a.png' } }); m.to = 'spotify:Phone'; const v = m.view(); assert.equal(v.to, L); assert.equal(v.vol, 30); assert.equal(v.art, '');
  for (const d of [{ do: 'vol', v: 101 }, { do: 'vol', v: '5' }, { do: 'to', v: 'media_player.tv' }, { do: 'list', v: 'x' }, { do: 'mix', v: 1 }, {}, null]) await assert.rejects(m.act(d)); assert.equal(sent.length, 0);
  await m.act({ do: 'play' }); assert.equal(sent[0].service, 'media_pause');
});
test('recently played shows each cover once, plays the song, and lines up the rest on Sonos only', async () => {
  const song = (n, c) => ({ title: n, media_content_id: `spotify://E/spotify:track:${n}`, thumbnail: c && `https://i.scdn.co/image/${c}` });
  const { m, sent, ha, dir } = make(), ask = ha.ask;
  ha.ask = async d => { const r = await ask(d); return d.media_content_type === 'spotify://current_user_recently_played' ? { children: [song('A', 'one'), song('B', 'one'), song('C', 'two'), song('D'), song('F', 'three')] } : r; };
  const l = await m.played(); assert.deepEqual(l.map(x => x.n), ['A', 'C', 'F']); assert.equal((await make({}, { s: 'unavailable' }, dir).m.played()).length, 3);
  const plays = () => sent.filter(d => d.service === 'play_media').map(d => [d.service_data.entity_id, d.service_data.media_content_id, d.service_data.enqueue]);
  m.to = L; await m.act({ do: 'song', v: l[1].id }); await new Promise(r => setTimeout(r, 5)); assert.deepEqual(plays(), [[L, 'spotify:track:C', undefined], [L, 'spotify:track:F', 'add']]);
  sent.length = 0; m.to = 'spotify:Phone'; await m.act({ do: 'song', v: l[0].id }); await new Promise(r => setTimeout(r, 5)); assert.deepEqual(plays(), [[S, 'spotify:track:A', undefined]]);
  await assert.rejects(m.act({ do: 'song', v: 'x' }));
});
test('no covers when Spotify can’t be asked, and the playlists still come', async () => {
  const { m, ha } = make(), ask = ha.ask; ha.ask = async d => { if (/recently/.test(d.media_content_type)) throw new Error('no'); return ask(d); };
  assert.deepEqual(await m.played(), []); assert.equal((await m.playlists()).length, 1);
});
test('with nothing heard yet, the last song comes from Spotify’s history, and screens hear when it changes', async () => {
  const { m, ha } = make(); let told = 0; ha.tell = () => told++; ha.ask = async () => ({ children: ['a', 'b'].map(n => ({ title: n, media_content_id: 'spotify:track:' + n, thumbnail: 'https://i.scdn.co/image/' + n })) });
  assert.equal(m.view().last, undefined); m.fresh(); m.fresh(); await new Promise(r => setTimeout(r, 20)); assert.equal(told, 1); assert.equal(m.view().last.t, 'a');
});
test('the last song is kept after it ends and a restart, and play starts it where it was', async () => {
  const song = { media_title: 'Song', media_artist: 'Band', media_content_id: 'x-sonos-spotify:spotify%3atrack%3aabc?sid=9&flags=8224' };
  const a = make({}, { s: 'playing', a: song }); a.m.remember(); a.ha.states.set(L, { state: 'idle', attributes: { friendly_name: 'Lounge' } });
  assert.equal(a.m.view().t, undefined); assert.deepEqual(a.m.view().last, { t: 'Song', by: 'Band', art: '' });
  const b = make({}, {}, a.dir); assert.equal(b.m.view().to, L); await b.m.act({ do: 'last' });
  assert.deepEqual(b.sent.map(d => [d.service, d.service_data.entity_id, d.service_data.media_content_type, d.service_data.media_content_id]), [['play_media', L, 'track', 'spotify:track:abc']]);
});
test('a song cast from a phone gets its address from Spotify, and one without any just resumes', async () => {
  const cast = { media_title: 'Song', media_artist: 'Band', media_content_id: 'x-sonos-vli:RINCON_1:2,spotify:0a1b' };
  const a = make({ s: 'playing', a: { source: 'Lounge', media_title: 'Song', media_content_id: 'spotify:track:abc' } }, { s: 'playing', a: cast }); a.m.remember(); assert.equal(a.m.last.uri, 'spotify:track:abc');
  const b = make({}, { s: 'playing', a: cast }); b.m.remember(); b.ha.states.set(L, { state: 'idle', attributes: { friendly_name: 'Lounge' } }); await b.m.act({ do: 'last' }); assert.equal(b.sent.at(-1).service, 'media_play');
  await assert.rejects(make().m.act({ do: 'last' }));
});
test('it says where the song is up to, and leaves that out when it isn’t known', () => {
  const at = s => new Date(Date.now() - s * 1000).toISOString(), v = (s, a) => { const { len, pos } = make({}, { s, a: { media_title: 'x', ...a } }).m.view(); return [len, pos]; };
  assert.deepEqual(v('playing', { media_duration: 240, media_position: 100, media_position_updated_at: at(20) }), [240, 120]);
  assert.deepEqual(v('playing', { media_duration: 240, media_position: 230, media_position_updated_at: at(60) }), [240, 240]);
  assert.deepEqual(v('paused', { media_duration: 240, media_position: 100, media_position_updated_at: at(20) }), [240, 100]);
  assert.deepEqual(v('playing', {}), [undefined, undefined]);
});
// Two Sonos speakers that group the way Home Assistant says they do: the leader is listed first on both
function pair({ a = 'idle', b = 'idle', together = false, sp = {}, stuck = false } = {}) {
  const x = make(sp), { ha, sent } = x, A = 'media_player.dining', B = 'media_player.study', ask = ha.ask; ha.states.delete(L); ha.platform.delete(L);
  const put = (id, n, s, v, g) => { ha.platform.set(id, 'sonos'); ha.states.set(id, { state: s, attributes: { friendly_name: n, supported_features: FULL, volume_level: v, media_title: 'Song', group_members: g } }); };
  put(A, 'Dining Room', a, .3, together ? [A, B] : [A]); put(B, 'Study', b, .1, together ? [A, B] : [B]);
  const set = (id, g, state) => { const o = ha.states.get(id); ha.states.set(id, { state, attributes: { ...o.attributes, group_members: g } }); };
  ha.ask = async d => {
    const r = await ask(d), { entity_id: e, group_members: g } = d.service_data || {}; if (stuck) return r;
    if (d.service === 'join') { const s = ha.states.get(e).state; for (const id of [e, ...g]) set(id, [e, ...g], s); }
    if (d.service === 'unjoin') { const keep = [A, B].find(id => !e.includes(id)), s = ha.states.get(keep).state; set(keep, [keep], s); for (const id of e) set(id, [id], 'idle'); }
    return r;
  };
  return { ...x, A, B, calls: () => sent.filter(d => d.type === 'call_service').map(d => [d.service, d.service_data.entity_id]) };
}
const EV = { source_list: ['Everywhere', 'Fire TV'] };
test('Everywhere is the Sonos speakers, never the one in Spotify’s list, unless there’s no pair to group', () => {
  assert.deepEqual(pair({ sp: { a: EV } }).m.speakers().map(s => s.id), ['media_player.dining', 'sonos:all', 'spotify:Fire TV', 'media_player.study']);
  assert.ok(make({ a: EV }).m.speakers().some(s => s.id === 'spotify:Everywhere'));
  assert.equal(pair({ b: 'unavailable' }).m.speakers().find(s => s.id === 'sonos:all').s, 'unavailable');
});
test('Everywhere groups them behind the one that’s playing, and a playlist goes to the leader', async () => {
  const { m, A, B, calls } = pair({ b: 'playing' }); await m.act({ do: 'to', v: 'sonos:all' }); assert.deepEqual(calls(), [['join', B]]); assert.equal(m.view().to, 'sonos:all'); assert.equal(m.view().s, 'playing');
  const [p] = await m.playlists(); await m.act({ do: 'list', v: p.id }); assert.deepEqual(calls().slice(1), [['play_media', B]]);
  await m.act({ do: 'to', v: A }); assert.deepEqual(calls().at(-1), ['unjoin', [B]]); assert.equal(m.view().to, A); assert.equal(m.view().s, 'playing');
});
test('an Everywhere picked before this change still works, and groups before it plays', async () => {
  const { m, A, calls } = pair({ sp: { a: EV } }); m.to = 'spotify:Everywhere'; assert.equal(m.view().to, 'sonos:all');
  const [p] = await m.playlists(); await m.act({ do: 'list', v: p.id }); assert.deepEqual(calls(), [['join', A], ['play_media', A]]);
});
test('a group made in the Sonos app shows as Everywhere, and its volume keeps the difference between speakers', async () => {
  const { m, sent } = pair({ a: 'playing', b: 'playing', together: true }); m.to = 'media_player.study'; assert.equal(m.view().to, 'sonos:all'); assert.equal(m.view().vol, 30);
  await m.act({ do: 'vol', v: 35 }); assert.deepEqual(sent.map(d => d.service_data.volume_level), [.35, .15]);
});
test('if the speakers don’t group, nothing starts and it says so', async () => {
  const { m, calls } = pair({ stuck: true }), [p] = await m.playlists(); await assert.rejects(m.act({ do: 'to', v: 'sonos:all' }), { code: 502 });
  m.to = 'sonos:all'; await assert.rejects(m.act({ do: 'list', v: p.id })); assert.ok(!calls().some(c => c[0] === 'play_media'));
});
test('a song found by voice plays by itself, and its cover only comes from Spotify', async () => {
  const { m, sent } = make(); const [a, b] = m.offer([{ uri: 'spotify:track:one', n: 'One', by: 'A', pic: 'https://i.scdn.co/image/1' }, { uri: 'spotify:track:two', n: 'Two', by: 'B', pic: 'https://evil.example/2' }]);
  assert.equal(a.pic, true); assert.equal(b.pic, false); assert.equal(a.uri, undefined); m.to = L; await m.act({ do: 'found', v: b.id }); await new Promise(r => setTimeout(r, 5));
  assert.deepEqual(sent.filter(d => d.service === 'play_media').map(d => d.service_data.media_content_id), ['spotify:track:two']); await assert.rejects(m.act({ do: 'found', v: 'x' }));
});
const playing = () => { const x = make({ s: 'playing', a: { source: 'Kitchen screen', media_title: 'Song', media_content_id: 'spotify:track:abc', media_duration: 200, media_position: 60, media_position_updated_at: new Date().toISOString() } }), ask = x.ha.ask;
  x.ha.ask = async d => { const r = await ask(d), id = d.service_data?.entity_id, st = x.ha.states.get(id), to = { media_pause: 'paused', media_play: 'playing', play_media: x.dead && id === L ? st?.state : 'playing' }[d.service]; if (to && !d.service_data.enqueue) x.ha.states.set(id, { ...st, state: to }); return r; }; return x; };
test('choosing a Sonos speaker takes the song there from the same spot, and lines up the rest', async () => {
  const x = playing(); x.m.recent = [{ id: 'a', n: 'Next', uri: 'spotify:track:next' }]; await x.m.act({ do: 'to', v: L }); await new Promise(r => setTimeout(r, 5));
  assert.deepEqual(x.sent.map(d => [d.service, d.service_data.entity_id, d.service_data.media_content_id ?? d.service_data.seek_position]), [['media_pause', S, undefined], ['play_media', L, 'spotify:track:abc'], ['media_seek', L, 60], ['play_media', L, 'spotify:track:next']]);
  assert.equal(x.m.view().to, L);
});
test('and carries on with the playlist it came from when that is known', async () => {
  const x = playing(); x.ha.states.get(S).attributes.media_playlist = 'Mix'; x.m.lists = [{ id: 'l', n: 'Mix', uri: 'spotify:playlist:mix' }]; await x.m.act({ do: 'to', v: L });
  const d = x.sent.at(-1).service_data; assert.deepEqual([d.media_content_id, d.enqueue], ['spotify:playlist:mix', 'add']);
});
test('if the new speaker won’t start, the old one plays on', async () => {
  const x = playing(); x.dead = true; await assert.rejects(x.m.act({ do: 'to', v: L })); assert.deepEqual([x.sent.at(-1).service, x.sent.at(-1).service_data.entity_id], ['media_play', S]); assert.equal(x.m.view().to, 'spotify:Kitchen screen');
});
test('a song on Sonos can come back to a Spotify speaker', async () => {
  const x = playing(); x.ha.states.set(S, { state: 'idle', attributes: { ...x.ha.states.get(S).attributes, source: undefined } }); x.ha.states.set(L, { state: 'playing', attributes: { friendly_name: 'Lounge', supported_features: FULL, media_title: 'Song', media_content_id: 'x-sonos-spotify:spotify%3atrack%3aabc?sid=9' } });
  await x.m.act({ do: 'to', v: 'spotify:Kitchen screen' }); assert.deepEqual(x.sent.map(d => [d.service, d.service_data.entity_id]), [['media_pause', L], ['select_source', S], ['play_media', S]]);
});
test('a song on a Spotify speaker goes to Everywhere, and to one Sonos speaker, once they are grouped right', async () => {
  const go = async (v, together) => {
    const x = pair({ together, sp: { s: 'playing', a: { source: 'Kitchen screen', media_title: 'Song', media_content_id: 'spotify:track:abc' } } }), ask = x.ha.ask;
    x.ha.ask = async d => { const r = await ask(d), id = d.service_data?.entity_id, s = { media_pause: 'paused', play_media: 'playing' }[d.service]; if (s && !d.service_data.enqueue) x.ha.states.set(id, { ...x.ha.states.get(id), state: s }); return r; };
    await x.m.act({ do: 'to', v }); return [x.calls().slice(0, 3), x.m.view().to];
  };
  assert.deepEqual(await go('sonos:all', false), [[['join', 'media_player.dining'], ['media_pause', S], ['play_media', 'media_player.dining']], 'sonos:all']);
  assert.deepEqual(await go('media_player.study', true), [[['unjoin', ['media_player.study']], ['media_pause', S], ['play_media', 'media_player.study']], 'media_player.study']);
});
test('a song from the search before is still there to tap', async () => {
  const { m, sent } = make(), one = n => m.offer([{ uri: 'spotify:track:' + n, n, by: '', pic: '' }])[0]; const a = one('one'); one('two'); m.to = L; await m.act({ do: 'found', v: a.id }); assert.equal(sent.at(-1).service_data.media_content_id, 'spotify:track:one');
});
test('when Sonos has no Spotify sign-in, it says what to do, and the old speaker carries on', async () => {
  const { m, ha } = pair({ sp: { s: 'playing', a: { source: 'Kitchen screen', media_title: 'Song', media_content_id: 'spotify:track:abc' } } }), ask = ha.ask, did = [];
  ha.ask = async d => { did.push(d.service + ' ' + d.service_data?.entity_id); if (d.service === 'play_media') throw new Error('Error on media_player.study (UPnP error code 800): UPnP Error 800 received'); return ask(d); };
  await assert.rejects(m.act({ do: 'to', v: 'sonos:all' }), e => /Add Spotify in the Sonos app/.test(e.say)); assert.equal(did.at(-1), 'media_play ' + S);
});
test('a slow Sonos gets long enough to start', () => { const m = new Music(os.tmpdir(), { states: new Map(), platform: new Map(), hide: new Set() }); assert.ok(m.wait * m.tries >= 15000); });
test('picking the speaker that follows, with nothing playing, takes that one out of the group', async () => {
  const { m, sent, B } = pair({ together: true }); await m.act({ do: 'to', v: 'media_player.study' });
  const u = sent.filter(d => d.service === 'unjoin'); assert.equal(u.length, 1); assert.deepEqual(u[0].service_data.entity_id, ['media_player.study']); assert.equal(m.view().to, 'media_player.study');
  const on = pair({ a: 'playing', b: 'playing', together: true }); await on.m.act({ do: 'to', v: 'media_player.study' });
  assert.deepEqual(on.sent.find(d => d.service === 'unjoin').service_data.entity_id, ['media_player.dining']);
});
test('when Sonos news is late, Home Assistant connects to it again, once', async () => {
  const { m, sent } = pair({ stuck: true }); m.late = 0; await assert.rejects(m.act({ do: 'to', v: 'sonos:all' })); await assert.rejects(m.act({ do: 'to', v: 'sonos:all' }));
  assert.equal(sent.filter(d => d.service === 'reload_config_entry').length, 1);
});
// Counts what Spotify is asked for, on a clock the test moves
function refusing(t, what = /recently/) {
  const x = make(), ask = x.ha.ask, c = { now: 1e12, no: true, why: 'Unknown error', asked: 0 }; t.mock.method(Date, 'now', () => c.now); t.mock.method(console, 'warn', () => {});
  x.ha.ask = async d => { if (d.type !== 'media_player/browse_media' || !what.test(d.media_content_type)) return ask(d); c.asked++; if (c.no) throw new Error(c.why); return { children: [{ title: 'A', media_content_id: 'spotify:track:a', thumbnail: 'https://i.scdn.co/image/a' }] }; };
  return { ...x, c, after: async min => { c.now += min * 6e4; await x.m.played(); return c.asked; } };
}
test('each time Spotify refuses, the wait gets longer, and one answer puts it back to normal', async t => {
  const { c, after } = refusing(t), h = 60; assert.equal(await after(0), 1);
  assert.equal(await after(h - 1), 1); assert.equal(await after(1), 2);
  assert.equal(await after(6 * h - 1), 2); assert.equal(await after(1), 3);
  assert.equal(await after(24 * h - 1), 3); assert.equal(await after(1), 4); // and it stays at a day
  assert.equal(await after(24 * h - 1), 4); c.no = false; assert.equal(await after(1), 5);
  assert.equal(await after(.5), 5); assert.equal(await after(.6), 6); // once a minute again
  c.no = true; assert.equal(await after(1.1), 7); assert.equal(await after(h - 1), 7); assert.equal(await after(1), 8); // and the next refusal starts from an hour
});
test('the front page waits just as long after a refusal', async t => {
  const { m, after } = refusing(t); await after(0); const st = t.mock.method(globalThis, 'setTimeout', () => ({ unref() {} })); m.fresh(); m.fresh(); assert.equal(st.mock.callCount(), 1); assert.equal(st.mock.calls[0].arguments[1], 36e5);
});
test('playlists wait too, as it is the same quota, and the saved ones still show', async t => {
  const { m, c, after } = refusing(t, /recently|playlists/); m.lists = [{ id: 'a', n: 'Mix', uri: 'spotify:playlist:a', pic: '' }];
  assert.equal(await after(0), 1); assert.equal((await m.playlists()).length, 1); assert.equal(c.asked, 1); m.lists = []; await assert.rejects(m.playlists()); assert.equal(c.asked, 2);
});
test('Spotify isn’t asked while it is unavailable, and the last covers stay', async t => {
  const { m, ha, c, after } = refusing(t); c.no = false; await after(0); const was = ha.states.get(S); ha.states.set(S, { state: 'unavailable', attributes: {} });
  assert.equal(await after(120), 1); assert.equal((await m.played()).length, 1); m.fresh(); assert.ok(!m.freshT); ha.states.set(S, was); assert.equal(await after(0), 2);
});
test('when Spotify was never reached, that isn’t a refusal', async t => {
  const { m, ha, c, after } = refusing(t), was = ha.states.get(L); ha.states.set(L, { state: 'unavailable', attributes: {} }); await after(0); await after(1.1); assert.equal(c.asked, 0); assert.equal(m.fails, 0);
  ha.states.set(L, was); c.why = 'Invalid Spotify account specified'; assert.equal(await after(1.1), 1); assert.equal(m.fails, 0); c.no = false; assert.equal(await after(1.1), 2);
});

// ---- Moving in a song, next and previous, and songs that follow by themselves
const now = () => new Date().toISOString(), tick = (ms = 10) => new Promise(r => setTimeout(r, ms));
const more = m => { m.by = async (by, page) => page ? [] : ['one', 'two', 'three', 'four', 'five', 'six'].map(n => ({ uri: 'spotify:track:' + n, n, by })); };
const song = (t, pos, o) => ({ source: 'Kitchen screen', media_title: t, media_artist: 'Band', media_content_id: 'spotify:track:' + t, media_duration: 200, media_position: pos, media_position_updated_at: now(), ...o });
const did = sent => sent.filter(d => d.domain === 'media_player').map(d => [d.service, d.service_data.media_content_id ?? d.service_data.seek_position, d.service_data.enqueue].filter(x => x !== undefined));
test('the song can be moved, but not past its end, and not when its length isn’t known', async () => {
  const { m, sent } = make({}, { s: 'playing', a: song('a', 5) }); assert.equal(m.view().can.seek, true);
  await m.act({ do: 'seek', v: 90 }); await m.act({ do: 'seek', v: 999 }); assert.deepEqual(did(sent), [['media_seek', 90], ['media_seek', 199]]);
  for (const v of [-1, 1.5, '9', null]) await assert.rejects(m.act({ do: 'seek', v }));
  const tv = make({}, { s: 'playing', a: { media_title: 'TV' } }); assert.equal(tv.m.view().can.seek, false); await assert.rejects(tv.m.act({ do: 'seek', v: 9 }));
});
test('a song picked on the kitchen screen is followed by others: one is lined up just before the end', async () => {
  const { m, ha, sent, dir } = make({ s: 'paused', a: { source: 'Kitchen screen' } }); more(m); m.to = 'spotify:Kitchen screen'; const on = (t, pos) => { ha.states.set(S, { state: 'playing', attributes: { supported_features: FULL, source_list: [], ...song(t, pos) } }); m.keep(); return tick(); };
  const [p] = m.offer([{ uri: 'spotify:track:a', n: 'a', by: 'Band', pic: '' }]); await m.act({ do: 'found', v: p.id });
  await on('a', 10); assert.deepEqual(did(sent), [['play_media', 'spotify:track:a']]); // not too early, as Spotify's queue can't be emptied
  await on('a', 192); await on('a', 195); const q = did(sent); assert.equal(q.length, 2); assert.equal(q[1][2], 'add');
  const b = q[1][1].split(':')[2]; await on(b, 1); assert.equal(m.air.t, b); await on(b, 190); const c = did(sent)[2]; assert.equal(c[2], 'add'); assert.notEqual(c[1], q[1][1]);
  assert.equal(make({}, {}, dir).m.air.t, b); // a restart keeps it
  m.air.from = 0; await on('from a phone', 190); assert.equal(m.air, null); await on('from a phone', 195); assert.equal(did(sent).length, 3);
});
test('next and previous work on a song played by itself', async () => {
  const { m, ha, sent } = make({ s: 'playing', a: song('a', 1) }); more(m); m.to = 'spotify:Kitchen screen'; const on = (t, pos) => { ha.states.set(S, { state: 'playing', attributes: { supported_features: FULL, source_list: [], ...song(t, pos) } }); m.keep(); return tick(); };
  m.begin(S, 'spotify:track:a', 'a'); await on('a', 1); await m.act({ do: 'prev' }); assert.deepEqual(did(sent).at(-1), ['media_seek', 0]);
  await m.act({ do: 'next' }); const b = did(sent).at(-1); assert.equal(b[0], 'play_media'); assert.notEqual(b[1], 'spotify:track:a');
  await on('a', 2); assert.ok(m.air); // Spotify still says the old one for a moment
  await on(b[1].split(':')[2], 50); await m.act({ do: 'prev' }); assert.deepEqual(did(sent).at(-1), ['media_seek', 0]);
  await on(b[1].split(':')[2], 1); await m.act({ do: 'prev' }); assert.deepEqual(did(sent).at(-1), ['play_media', 'spotify:track:a']);
  await on('a', 1); await m.act({ do: 'next' }); assert.deepEqual(did(sent).at(-1), b);
});
test('the last song in a Sonos line-up gets more after it, once, and next waits for them', async () => {
  const q = (t, at, of, o) => ({ ...song(t, 50), queue_position: at, queue_size: of, ...o }), x = make({}, { s: 'playing', a: q('a', 1, 2) }), { m, ha, sent } = x; more(m); m.settle = 1;
  const on = a => { ha.states.set(L, { state: 'playing', attributes: { friendly_name: 'Lounge', supported_features: FULL, ...a } }); m.keep(); return tick(20); };
  await on(q('a', 1, 2)); await on(q('b', 2, 2, { repeat: 'all' })); await on(q('b', undefined, undefined)); assert.equal(sent.length, 0);
  await on(q('b', 2, 2)); await on(q('b', 2, 2)); assert.equal(did(sent).length, 5); assert.ok(did(sent).every(d => d[2] === 'add'));
  sent.length = 0; m.settle = 1e5; await on(q('z', 7, 7)); await m.act({ do: 'next' }); assert.deepEqual(did(sent).map(d => d[0]), [...Array(5).fill('play_media'), 'media_next_track']);
  clearTimeout(m.topT); sent.length = 0; ha.states.get(L).attributes.media_position = 0; ha.states.get(L).attributes.queue_position = 1; await m.act({ do: 'prev' }); assert.deepEqual(did(sent), [['media_seek', 0]]);
  ha.states.get(L).attributes.queue_position = 3; await m.act({ do: 'prev' }); assert.deepEqual(did(sent).at(-1), ['media_previous_track']);
});
test('more songs: the artist, with lately played ones mixed in, and nothing heard already unless it has all been', async () => {
  const { m } = make(); more(m); m.recent = ['r1', 'r2'].map(n => ({ uri: 'spotify:track:' + n, n })); m.heard = ['one', 'two'];
  const l = (await m.more('Band', 'spotify:track:three')).map(x => x.n); assert.equal(l.length, 5); assert.ok(!l.some(n => ['one', 'two', 'three'].includes(n))); assert.match(l[2], /^r/);
  m.by = async () => { throw new Error('429'); }; assert.deepEqual((await m.more('Band', '')).map(x => x.n).sort(), ['r1', 'r2']); m.heard = ['r1', 'r2']; assert.equal((await m.more('Band', '')).length, 2);
  m.recent = []; m.heard = []; assert.deepEqual(await m.more('Band', ''), []);
});
test('if Spotify still shows the old song after a skip, Home Assistant is asked to look once more', async t => {
  const { m, ha, sent } = make({ s: 'playing', a: song('a', 1) }); t.mock.timers.enable({ apis: ['setTimeout'] }); const asks = () => sent.filter(d => d.service === 'update_entity').length;
  m.check(); t.mock.timers.tick(1600); assert.equal(asks(), 1); m.check(); ha.states.get(S).attributes.media_content_id = 'spotify:track:b'; t.mock.timers.tick(1600); assert.equal(asks(), 1);
});
