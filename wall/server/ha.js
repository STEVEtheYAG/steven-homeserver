// Home Assistant, over its own live connection. The key stays in the data folder on the server: screens only ever see
// the devices they show, and can only do what DO lists, to devices that are on the wall. Vacuums, aircons and TVs are always on it, for the Smart Hub.
const fs = require('node:fs'), path = require('node:path');

const KEEP = ['brightness', 'supported_color_modes', 'unit_of_measurement', 'device_class', 'temperature', 'current_temperature', 'min_temp', 'max_temp', 'target_temp_step', 'media_title', 'media_artist', 'current_position', 'fan_speed', 'hvac_modes', 'fan_modes', 'fan_mode', 'swing_modes', 'swing_mode', 'preset_modes', 'preset_mode'];
// An aircon's other parts in Home Assistant, by how their names end. Only these switches can be used
const PARTS = { outside: /^sensor\..*_outdoor_temperature$/, watts: /^sensor\..*_real_time_power$/, kwh: /^sensor\..*_total_energy_consumption$/, light: /^switch\..*_screen_display$/, beep: /^switch\..*_prompt_tone$/ };
// A vacuum's wearing parts: how much is left of each, in percent
const WEAR = { filter: /^sensor\..*_filter_lifespan$/, side: /^sensor\..*_side_brush_lifespan$/, main: /^sensor\..*_main_brush_lifespan$/ };
const SHOW = new Set(['vacuum', 'light', 'switch', 'fan', 'input_boolean', 'cover', 'climate', 'media_player', 'scene', 'script', 'sensor', 'binary_sensor', 'person', 'weather', 'lock']);
const flick = { on: ['turn_on'], off: ['turn_off'] };
// kind -> action -> [Home Assistant service, name of the value it takes, lowest, highest], or the list on the device the value must be in. Locks are look only.
const DO = {
  vacuum: { start: ['start'], pause: ['pause'], dock: ['return_to_base'] },
  light: { ...flick, level: ['turn_on', 'brightness_pct', 1, 100] }, switch: flick, fan: flick, input_boolean: flick,
  cover: { open: ['open_cover'], close: ['close_cover'], stop: ['stop_cover'] },
  climate: { ...flick, temp: ['set_temperature', 'temperature', 5, 35], mode: ['set_hvac_mode', 'hvac_mode', 'hvac_modes'], fan: ['set_fan_mode', 'fan_mode', 'fan_modes'], swing: ['set_swing_mode', 'swing_mode', 'swing_modes'], preset: ['set_preset_mode', 'preset_mode', 'preset_modes'], light: ['light'], beep: ['beep'] },
  media_player: { ...flick, play: ['media_play_pause'], up: ['volume_up'], down: ['volume_down'] }, scene: { on: ['turn_on'] }, script: { on: ['turn_on'] }
};
const kind = id => id.split('.')[0], ID = /^[a-z_]+\.[a-z0-9_]{1,100}$/;

class Home {
  // shown() lists the devices on the wall, watched() says whether any screen is open, changed() tells the screens
  constructor(dir, { url, shown, watched, changed, wait = 3000 }) {
    Object.assign(this, { url, shown, watched, changed, wait, key: '', ok: false, why: '', states: new Map(), hide: new Set(), device: new Map(), platform: new Map(), n: 0, calls: new Map() });
    try { this.key = JSON.parse(fs.readFileSync(path.join(dir, 'home-assistant.json'), 'utf8')).key || ''; } catch { /* not connected yet */ }
  }
  start() { if (!this.key) return; this.connect(); setInterval(() => this.look(), 30000).unref(); }
  connect() {
    let ws; const again = ms => { clearTimeout(this.retry); this.retry = setTimeout(() => this.connect(), ms); this.retry.unref(); };
    try { ws = this.ws = new WebSocket(this.url.replace(/^http/, 'ws') + '/api/websocket'); } catch (e) { this.why = e.message; return again(60000); }
    const slow = setTimeout(() => ws.close(), 15000);
    ws.onmessage = e => { try { this.hear(JSON.parse(e.data), ws, slow); } catch (x) { console.warn('Home Assistant:', x.message); } };
    ws.onerror = () => {};
    ws.onclose = () => {
      clearTimeout(slow); if (this.ws !== ws) return;
      const was = this.ok; this.ok = false; for (const c of this.calls.values()) c.no(new Error('The connection dropped')); this.calls.clear();
      if (was) console.warn('Home Assistant: disconnected'); if (was || this.said !== this.why) { this.said = this.why; this.changed(); }
      again(this.why === 'key' ? 10 * 6e4 : this.wait);
    };
  }
  hear(m, ws, slow) {
    if (m.type === 'auth_required') return ws.send(JSON.stringify({ type: 'auth', access_token: this.key }));
    if (m.type === 'auth_invalid') { this.why = 'key'; console.warn('Home Assistant refused the key. Run scripts/home-key.sh'); return ws.close(); }
    if (m.type === 'auth_ok') { clearTimeout(slow); this.why = ''; return this.fill().catch(e => { console.warn('Home Assistant:', e.message); ws.close(); }); }
    if (m.type === 'result') { const c = this.calls.get(m.id); this.calls.delete(m.id); return c && (m.success ? c.ok(m.result) : c.no(new Error(m.error?.message || 'Refused'))); }
    if (m.type === 'event' && m.event.event_type === 'state_changed') {
      const { entity_id: id, new_state: s } = m.event.data; s ? this.states.set(id, s) : this.states.delete(id);
      if (this.shows(id) || this.also?.(id)) this.tell();
    } else if (m.type === 'event' && m.event.event_type === 'entity_registry_updated') { clearTimeout(this.regT); this.regT = setTimeout(() => this.registry().then(() => this.tell(), () => {}), 1000); }
  }
  ask(d, ms = 15000) {
    return new Promise((ok, no) => {
      if (this.ws?.readyState !== 1) return no(new Error('Not connected'));
      const id = ++this.n, t = setTimeout(() => { this.calls.delete(id); no(new Error('No answer')); }, ms);
      this.calls.set(id, { ok: r => { clearTimeout(t); ok(r); }, no: e => { clearTimeout(t); no(e); } });
      this.ws.send(JSON.stringify({ id, ...d }));
    });
  }
  async fill() {
    // Listen first, so nothing that changes while the full list arrives is missed
    await this.ask({ type: 'subscribe_events', event_type: 'state_changed' }); await this.ask({ type: 'subscribe_events', event_type: 'entity_registry_updated' }).catch(() => {});
    const [all] = await Promise.all([this.ask({ type: 'get_states' }), this.registry()]);
    this.states = new Map(all.map(s => [s.entity_id, s])); this.ok = true; console.log(`Home Assistant: connected, ${all.length} things`); this.changed();
  }
  // Which device each thing belongs to, and which are only settings or hidden
  async registry() {
    const { entities } = await this.ask({ type: 'config/entity_registry/list_for_display' });
    this.hide = new Set(entities.filter(e => e.ec !== undefined || e.hb).map(e => e.ei)); this.device = new Map(entities.filter(e => e.di).map(e => [e.ei, e.di])); this.platform = new Map(entities.map(e => [e.ei, e.pl]));
  }
  battery(id) {
    const d = this.device.get(id); if (!d) return null;
    for (const [e, x] of this.device) if (x === d && e.startsWith('sensor.') && this.states.get(e)?.attributes.device_class === 'battery') return e;
    return null;
  }
  part(id, what) {
    const d = this.device.get(id); if (!d || kind(id) !== 'climate') return null;
    for (const [e, x] of this.device) if (x === d && PARTS[what].test(e)) return e;
    return null;
  }
  wears(id, re) { const d = this.device.get(id); if (d) for (const [e, x] of this.device) if (x === d && re.test(e)) return e; return null; }
  hub(id) { const k = kind(id); return !this.hide.has(id) && (k === 'vacuum' || k === 'climate' || (k === 'media_player' && this.states.get(id)?.attributes.device_class === 'tv')); }
  on() { return [...new Set([...this.shown(), ...[...this.states.keys()].filter(id => this.hub(id))])]; }
  shows(id) { return this.on().some(e => e === id || this.battery(e) === id || (kind(e) === 'vacuum' && Object.values(WEAR).some(re => this.wears(e, re) === id)) || (kind(e) === 'climate' && this.device.get(e) === this.device.get(id) && Object.keys(PARTS).some(p => this.part(e, p) === id))); }
  tell() { clearTimeout(this.tellT); this.tellT = setTimeout(() => this.changed(), 150); }
  card(id) {
    const s = this.states.get(id); if (!s) return { id, s: 'gone' };
    const a = {}; for (const k of KEEP) if (s.attributes[k] != null) a[k] = s.attributes[k];
    const b = kind(id) === 'vacuum' && this.battery(id), v = b ? parseFloat(this.states.get(b)?.state) : NaN; if (Number.isFinite(v)) a.battery = Math.round(v);
    if (kind(id) === 'vacuum') for (const p in WEAR) { const n = parseFloat(this.states.get(this.wears(id, WEAR[p]))?.state); if (Number.isFinite(n)) a[p] = Math.round(n); }
    if (kind(id) === 'climate') for (const p in PARTS) { const x = this.states.get(this.part(id, p))?.state, n = parseFloat(x); if (x === 'on' || x === 'off') a[p] = x; else if (Number.isFinite(n)) a[p] = p === 'watts' ? Math.round(n) : Math.round(n * 10) / 10; }
    return { id, n: String(s.attributes.friendly_name || id), s: String(s.state), at: Date.parse(s.last_changed) || 0, a };
  }
  view() { return { set: !!this.key, ok: this.ok, why: this.why, e: this.ok ? Object.fromEntries(this.on().filter(id => !/^(eufy|power|music)\./.test(id)).map(id => [id, this.card(id)])) : {} }; }
  list() { return [...this.states.keys()].filter(id => SHOW.has(kind(id)) && !this.hide.has(id)).map(id => this.card(id)).sort((a, b) => a.n.localeCompare(b.n)); }
  // Vacuums don't always report on their own, so ask while one is busy and a screen is open
  look(ids = this.on().filter(id => kind(id) === 'vacuum' && ['cleaning', 'returning', 'paused'].includes(this.states.get(id)?.state))) {
    if (this.ok && ids.length && this.watched()) this.ask({ type: 'call_service', domain: 'homeassistant', service: 'update_entity', service_data: { entity_id: ids } }).catch(() => {});
  }
  async act(id, what, value) {
    const k = typeof id === 'string' && ID.test(id) ? kind(id) : '', d = Object.hasOwn(DO, k) && typeof what === 'string' && Object.hasOwn(DO[k], what) ? DO[k][what] : null;
    if (!d || !this.on().includes(id)) throw Object.assign(new Error('Not allowed'), { code: 400 });
    const [service, name, lo, hi] = d, data = { entity_id: id };
    if (k === 'climate' && Object.hasOwn(PARTS, what)) {
      const e = this.part(id, what); if (!e || !['on', 'off'].includes(value)) throw Object.assign(new Error('Not allowed'), { code: 400 });
      return void await this.ask({ type: 'call_service', domain: 'switch', service: 'turn_' + value, service_data: { entity_id: e } }, 30000);
    }
    if (typeof lo === 'string') { if (typeof value !== 'string' || !(this.states.get(id)?.attributes[lo] || []).includes(value)) throw Object.assign(new Error('Not one of its settings'), { code: 400 }); data[name] = value; }
    else if (name) { if (typeof value !== 'number' || !(value >= lo && value <= hi)) throw Object.assign(new Error('Out of range'), { code: 400 }); data[name] = value; }
    await this.ask({ type: 'call_service', domain: k, service, service_data: data }, 30000);
    if (k === 'vacuum') for (const ms of [6000, 20000]) setTimeout(() => this.look([id]), ms).unref();
  }
}
module.exports = { Home, ID };
