const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { parse, Songs, Voice } = require('../server/voice');
const SP = [{ id: 'spotify:Kitchen screen', n: 'Kitchen screen' }, { id: 'sonos:all', n: 'Everywhere' }, { id: 'media_player.study', n: 'Study' }];
const is = (say, want) => assert.deepEqual(parse(say, SP), want, say), todo = (say, t) => is(say, { do: 'todo', t }), song = (say, q, to = '') => is(say, { do: 'song', q, to });
test('to-dos, however the words come out', () => {
  todo('Add dog food to the to-do list.', 'Dog food'); todo('A dog food to the to do list', 'Dog food'); todo("I'd book Millie's vet appointment to my to-do list.", "Book Millie's vet appointment");
  todo('Hey wall, add a to-do item, call the plumber.', 'Call the plumber'); todo('Add to do: buy a rake', 'Buy a rake'); todo('Add a new to do item to fix the door', 'Fix the door'); todo('Put wash the car on the todo list please', 'Wash the car');
  todo('Add call Mum', 'Call Mum'); todo('add ' + 'x'.repeat(90) + ' to the to-do list', 'X' + 'x'.repeat(79));
});
test('shopping, and nothing made up from half a sentence', () => {
  is('Add milk to the shopping list.', { do: 'shop', t: 'Milk' }); is('Put dog food on the shopping list', { do: 'shop', t: 'Dog food' });
  for (const s of ['', 'Thank you.', 'you', 'Add', 'Add a to-do', 'add a to do item', 'What is the weather']) is(s, { do: '' });
});
test('songs, with a speaker only when there is one by that name', () => {
  song('Play Dreams by Fleetwood Mac', 'Dreams by Fleetwood Mac'); song('Put on Riptide by Vance Joy.', 'Riptide by Vance Joy'); song('Play the song Dreams on Spotify', 'Dreams');
  song('Play Espresso by Sabrina Carpenter on the kitchen screen.', 'Espresso by Sabrina Carpenter', SP[0].id); song('play Dreams everywhere', 'Dreams', SP[1].id); song('play Dreams in the study', 'Dreams', SP[2].id); song('Play Girls on Film', 'Girls on Film'); song('Can you play Add It Up', 'Add It Up');
  is('Play some music', { do: 'last', to: '' }); is('Play music on the kitchen screen', { do: 'last', to: SP[0].id }); is('Play', { do: 'last', to: '' });
});
const item = (n, by, id) => ({ uri: 'spotify:track:' + id, name: n, artists: [{ name: by }], album: { images: [{ url: 'big' }, { url: 'https://i.scdn.co/image/' + id }, { url: 'small' }] } });
function shop(answer) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vo-')), asked = [], f = globalThis.fetch; fs.writeFileSync(path.join(dir, 'spotify.json'), '{"id":"a","secret":"b"}');
  globalThis.fetch = async u => { u = new URL(u); if (u.pathname === '/api/token') return Response.json({ access_token: 't', expires_in: 3600 }); if (u.pathname === '/hear') return Response.json({ text: answer.heard }); const q = u.searchParams.get('q'); asked.push(q); return Response.json({ tracks: { items: answer(q) } }); };
  return { dir, asked, songs: new Songs(dir), done: () => globalThis.fetch = f };
}
test('a title and artist must match the artist, so Stand by Me stays a title', async () => {
  const s = shop(q => q.startsWith('track:') ? [item('Standing', 'Someone', 'x')] : [item('Stand by Me', 'Ben E. King', 'y'), item('Stand By Me', 'Ben E King', 'z')]);
  try { const l = await s.songs.find('Stand by Me'); assert.deepEqual(l.map(x => x.uri), ['spotify:track:y']); assert.deepEqual(s.asked, ['track:Stand artist:Me', 'Stand by Me']); } finally { s.done(); }
  const t = shop(() => [item('Dreams', 'Fleetwood Mac', 'd')]); try { await t.songs.find('Dreams by fleetwood mac'); assert.equal(t.asked.length, 1); } finally { t.done(); }
});
test('hearing a song only finds it. Nothing plays until the screen asks, and missing keys are said plainly', async () => {
  const a = () => [item('Dreams', 'Fleetwood Mac', 'd')]; a.heard = 'Play Dreams by Fleetwood Mac'; const s = shop(a), offered = [];
  const music = { speakers: () => SP, offer: l => (offered.push(...l), l) };
  try { const d = await new Voice(s.dir, music).hear(Buffer.alloc(1)); assert.equal(d.songs[0].n, 'Dreams'); assert.equal(offered.length, 1); fs.unlinkSync(path.join(s.dir, 'spotify.json')); const n = await new Voice(s.dir, music).hear(Buffer.alloc(1)); assert.equal(n.why, 'key'); assert.deepEqual(n.songs, []); } finally { s.done(); }
});
test('typing the same thing twice asks Spotify once', async () => {
  const s = shop(() => [item('Dreams', 'Fleetwood Mac', 'd')]); try { await s.songs.find('dreams'); await s.songs.find('Dreams '); assert.equal(s.asked.length, 1); } finally { s.done(); }
});
