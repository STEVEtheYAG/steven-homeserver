// Send to phone: puts the shopping list or a day's workout in an alert on Steven's or Tamara's phone, through the Home Assistant app.
// It only runs when someone taps a name. The words are written here from what's saved, so a screen can't send anything else,
// and a workout is only ever its name and length: no weights or body numbers.
const fs = require('node:fs'), path = require('node:path'), Workouts = require('../public/workouts'), { low } = require('../public/groceries');
const WHO = ['steven', 'tamara'], ROOM = 240; // iPhones may cut an alert at about 255 characters
const no = (code, say) => Object.assign(new Error(say), { code, say });

// The list as one or more pieces of text, each short enough to be read whole
function pieces(names, room = ROOM) {
  const out = ['']; for (const n of names) { const i = out.length - 1, t = out[i] ? `${out[i]}, ${n}` : n; if (t.length <= room || !out[i]) out[i] = t; else out.push(n); }
  return out;
}
function shopping(recs) {
  const seen = new Set(), names = Object.entries(recs).filter(([k, r]) => k.startsWith('shop/') && !r.v.a[2]).sort((a, b) => a[1].o - b[1].o).map(([, r]) => String(r.v.a[0]).trim()).filter(n => n && !seen.has(low(n)) && seen.add(low(n)));
  if (!names.length) throw no(400, 'The shopping list is empty');
  const p = pieces(names), t = `Shopping list, ${names.length} ${names.length === 1 ? 'thing' : 'things'}`;
  return p.map((message, i) => ({ title: p.length > 1 ? `${t} (${i + 1} of ${p.length})` : t, message, tag: `wall-shop-${i + 1}`, open: 'shop' }));
}
function workout(recs, day, today, who = 'tamara') {
  if (!Workouts.PEOPLE.includes(who)) throw no(400, 'Not allowed');
  const { get } = Workouts.mine(k => recs[k]?.v, () => Object.keys(recs), who), days = /^\d{4}-\d\d-\d\d$/.test(day) && /^\d{4}-\d\d-\d\d$/.test(today) ? Workouts.week(today) : [];
  if (!days.includes(day)) throw no(400, 'That day isn’t in this week');
  const id = Workouts.on(get, day), name = Workouts.of(get, id, day).n, d = new Date(day + 'T12:00:00Z').toLocaleDateString('en-AU', { weekday: 'long', timeZone: 'UTC' });
  return [{ title: `${who === 'tamara' ? '' : who[0].toUpperCase() + who.slice(1) + ': '}${day === today ? 'Today' : d}’s workout`, message: `${name}${Workouts.session(id) ? `, about ${Workouts.mins(get, day)} min` : ''}. Tap to open it.`, tag: 'wall-workout', open: 'gym' }];
}

class Phones {
  constructor(dir, ha) { Object.assign(this, { file: path.join(dir, 'phones.json'), ha, sent: new Map() }); }
  // Signing in to the app puts a phone's tracker on that person in Home Assistant, and the phone's alerts have the same name.
  // phones.json, such as {"tamara":"mobile_app_iphone_2"}, is only for when that guess is wrong
  async find() {
    let mine = {}; try { mine = JSON.parse(fs.readFileSync(this.file, 'utf8')) || {}; } catch { /* nobody has needed it */ }
    const all = Object.keys((await this.ha.ask({ type: 'get_services' })).notify || {}).filter(s => s.startsWith('mobile_app_')), out = {};
    for (const w of WHO) {
      const p = [...this.ha.states.values()].find(s => s.entity_id.startsWith('person.') && [s.entity_id.slice(7), low(s.attributes.friendly_name || '')].some(n => n.split(/[_ ]/)[0] === w));
      const got = (p?.attributes.device_trackers || []).map(t => 'mobile_app_' + t.split('.')[1]).filter(s => all.includes(s) && !/ipad|macbook|imac|mac_mini|watch/.test(s));
      out[w] = typeof mine[w] === 'string' ? (all.includes(mine[w]) ? mine[w] : null) : got.find(s => /phone/.test(s)) || got[0] || null;
    }
    return out;
  }
  async ready() { const f = await this.find(); return Object.fromEntries(WHO.map(w => [w, !!f[w]])); }
  async send(recs, { to, what, day, today, who } = {}) {
    if (!WHO.includes(to) || !['shop', 'workout'].includes(what)) throw no(400, 'Not allowed');
    const list = what === 'shop' ? shopping(recs) : workout(recs, day, today, who), service = (await this.find())[to];
    if (!service) throw no(409, 'That phone isn’t set up for alerts yet');
    const call = (message, title, data) => this.ha.ask({ type: 'call_service', domain: 'notify', service, service_data: { message, ...(title ? { title } : {}), data } }, 20000);
    // Sending again replaces the last alert. Only the first part makes a sound
    for (const [i, a] of list.entries()) await call(a.message, a.title, { tag: a.tag, group: 'wall', url: '/family-home?open=' + a.open, ...(i ? { push: { 'interruption-level': 'passive' } } : {}) });
    if (what === 'shop') { const was = this.sent.get(to) || 0; this.sent.set(to, list.length); for (let i = list.length; i < was; i++) await call('clear_notification', '', { tag: `wall-shop-${i + 1}` }).catch(() => {}); }
    return list.length;
  }
}
module.exports = { Phones, pieces, shopping, workout };
