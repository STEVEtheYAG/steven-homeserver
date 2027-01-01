const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { Home } = require('../server/ha'), { badOp } = require('../server/rules');
const make = (shown = ['vacuum.v', 'light.l', 'lock.k']) => { const h = new Home(fs.mkdtempSync(path.join(os.tmpdir(), 'ha-')), { url: 'http://x', shown: () => shown, watched: () => true, changed() {} }); h.sent = []; h.ask = async d => { h.sent.push(d); }; return h; };
const st = (id, state, attributes = {}) => [id, { entity_id: id, state, attributes }];

test('no key means not set up, and no connection is tried', () => { const h = make(); h.start(); assert.equal(h.ws, undefined); assert.equal(h.view().set, false); });
test('only listed actions, on devices that are on the wall', async () => {
  const h = make(); await h.act('light.l', 'on'); assert.deepEqual(h.sent[0], { type: 'call_service', domain: 'light', service: 'turn_on', service_data: { entity_id: 'light.l' } });
  for (const [id, a, v] of [['light.other', 'on'], ['lock.k', 'unlock'], ['light.l', 'constructor'], ['light.l', 'reload'], ['homeassistant.x', 'stop'], [['light.l'], 'on'], ['light.l', 'level', 500], ['light.l', 'level', '50'], ['light.l', 'level'], [null, null]]) await assert.rejects(h.act(id, a, v), { code: 400 });
  assert.equal(h.sent.length, 1); await h.act('light.l', 'level', 40); assert.equal(h.sent[1].service_data.brightness_pct, 40);
});
test('screens see only chosen devices, trimmed, with the vacuum’s battery', () => {
  const h = make(['vacuum.v', 'light.gone']); h.ok = true; h.states = new Map([st('vacuum.v', 'docked', { friendly_name: 'V', access_token: 'no' }), st('sensor.vb', '86.6', { device_class: 'battery' }), st('light.secret', 'on')]); h.device = new Map([['vacuum.v', 'd'], ['sensor.vb', 'd']]);
  const e = h.view().e; assert.deepEqual(Object.keys(e), ['vacuum.v', 'light.gone']); assert.deepEqual(e['vacuum.v'].a, { battery: 87 }); assert.equal(e['light.gone'].s, 'gone'); assert.ok(h.shows('sensor.vb'));
});
test('settings and hidden things stay out of the list', () => { const h = make(); h.states = new Map([st('light.a', 'on'), st('sensor.b', '1'), st('automation.c', 'on')]); h.hide = new Set(['sensor.b']); assert.deepEqual(h.list().map(c => c.id), ['light.a']); });
test('a card record must hold a real device name', () => { const ok = e => badOp(['hc/a', { o: 0, v: { id: 'a', e } }]); assert.equal(ok('vacuum.flanker_boi'), null); for (const e of ['x', 'a.b"><i>', '../a.b', 5, undefined]) assert.ok(ok(e)); });
test('the vacuum can always be used, for the Smart Hub, and nothing else can', async () => { const h = make([]); h.ok = true; h.states = new Map([st('vacuum.v', 'docked'), st('light.l', 'on'), st('vacuum.old', 'docked')]); h.hide = new Set(['vacuum.old']); assert.deepEqual(Object.keys(h.view().e), ['vacuum.v']); await h.act('vacuum.v', 'start'); await assert.rejects(h.act('light.l', 'on'), { code: 400 }); await assert.rejects(h.act('vacuum.old', 'start'), { code: 400 }); });
test('aircons and TVs are always on the wall for the Smart Hub, speakers are not', async () => {
  const h = make([]); h.ok = true; h.states = new Map([st('climate.a', 'cool'), st('media_player.tv', 'on', { device_class: 'tv' }), st('media_player.sonos', 'idle', { device_class: 'speaker' }), st('climate.old', 'off')]); h.hide = new Set(['climate.old']);
  assert.deepEqual(Object.keys(h.view().e), ['climate.a', 'media_player.tv']);
  await h.act('climate.a', 'temp', 22.5); await h.act('media_player.tv', 'up'); await h.act('media_player.tv', 'off');
  assert.deepEqual(h.sent.map(d => [d.domain, d.service, d.service_data]), [['climate', 'set_temperature', { entity_id: 'climate.a', temperature: 22.5 }], ['media_player', 'volume_up', { entity_id: 'media_player.tv' }], ['media_player', 'turn_off', { entity_id: 'media_player.tv' }]]);
  await assert.rejects(h.act('media_player.sonos', 'up')); await assert.rejects(h.act('climate.old', 'on')); await assert.rejects(h.act('climate.a', 'temp', 50));
});
test('aircon settings must be ones the aircon has, and only its own light and beep can be switched', async () => {
  const h = make([]); h.ok = true; h.states = new Map([st('climate.a', 'cool', { hvac_modes: ['off', 'cool'], fan_modes: ['low', 'auto'], swing_modes: ['off', 'both'], preset_modes: ['none', 'eco'] }), st('switch.a_screen_display', 'off'), st('switch.b_prompt_tone', 'on'), st('switch.a_anion', 'off'), st('sensor.a_real_time_power', '586.5'), st('sensor.a_outdoor_temperature', '26.6')]);
  h.device = new Map([['climate.a', 1], ['switch.a_screen_display', 1], ['switch.a_anion', 1], ['sensor.a_real_time_power', 1], ['sensor.a_outdoor_temperature', 1], ['switch.b_prompt_tone', 2]]);
  const a = h.view().e['climate.a'].a; assert.equal(a.watts, 587); assert.equal(a.outside, 26.6); assert.equal(a.light, 'off'); assert.equal(a.beep, undefined); assert.ok(h.shows('sensor.a_real_time_power')); assert.ok(!h.shows('switch.b_prompt_tone'));
  await h.act('climate.a', 'mode', 'cool'); await h.act('climate.a', 'fan', 'low'); await h.act('climate.a', 'swing', 'both'); await h.act('climate.a', 'preset', 'eco'); await h.act('climate.a', 'light', 'on');
  assert.deepEqual(h.sent.map(d => [d.domain, d.service, Object.values(d.service_data)]), [['climate', 'set_hvac_mode', ['climate.a', 'cool']], ['climate', 'set_fan_mode', ['climate.a', 'low']], ['climate', 'set_swing_mode', ['climate.a', 'both']], ['climate', 'set_preset_mode', ['climate.a', 'eco']], ['switch', 'turn_on', ['switch.a_screen_display']]]);
  for (const [w, v] of [['mode', 'heat'], ['mode', 5], ['mode'], ['fan', 'turbo'], ['light', 'x'], ['light'], ['beep', 'on'], ['watts', 'on'], ['outside', 'on']]) await assert.rejects(h.act('climate.a', w, v));
  assert.equal(h.sent.length, 5);
});
test('the vacuum says how much is left of its parts, and a change in one reaches the screens', () => {
  const h = make(['vacuum.v']); h.ok = true; h.states = new Map([st('vacuum.v', 'docked', {}), st('sensor.v_filter_lifespan', '0'), st('sensor.v_side_brush_lifespan', '4.4'), st('sensor.v_main_brush_lifespan', 'unavailable')]); h.device = new Map(['vacuum.v', 'sensor.v_filter_lifespan', 'sensor.v_side_brush_lifespan', 'sensor.v_main_brush_lifespan'].map(e => [e, 'd']));
  assert.deepEqual(h.card('vacuum.v').a, { filter: 0, side: 4 }); assert.ok(h.shows('sensor.v_filter_lifespan'));
});
