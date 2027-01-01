// What may be stored, and in what shape. One bad record must never be able to blank the wall.
const { ID } = require('./ha'), { IDS, OLD, POOL, UNITS, session } = require('../public/workouts');
const PERSON = /^(steven|ivy)-/; // whose workout it is, in front of the key. Tamara's have none
const WHO = new Set(['family', 'steven', 'tamara', 'ivy']);
const str = (v, n = 80) => typeof v === 'string' && v.length <= n;
const num = (v, a, b) => typeof v === 'number' && v >= a && v <= b;
const date = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v);
const word = v => typeof v === 'string' && /^[a-z0-9-]{1,30}$/.test(v);
const flag = v => v === undefined || v === 0 || v === 1 || v === true || v === false || v === null;
const only = (o, keys) => Object.keys(o).every(k => keys.includes(k));
const row = v => Array.isArray(v?.a) && only(v, ['a']) && str(v.a[0]) && v.a[0].length > 0 && flag(v.a[2]);
const ink = v => Array.isArray(v) && v.length <= 60 && v.every(p => Array.isArray(p) && p.length <= 600 && p.every(q => Array.isArray(q) && q.length === 2 && q.every(n => num(n, -5000, 5000))));

const DAY = new Set([...IDS.filter(i => i !== 'run'), ...OLD]), SESSION = new Set([...IDS.filter(session), ...OLD]), int = (v, a, b) => Number.isInteger(v) && num(v, a, b);
const run = v => v.run === undefined || v.run === 1 && v.w === 'active'; // a run is an active day with a mark on it
const map = (o, ok) => !!o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length <= 40 && Object.entries(o).every(([k, v]) => str(k, 60) && ok(v));
const move = e => !!e && typeof e === 'object' && only(e, ['n', 'q', 'i', 'l', 'g', 's', 'r', 'u', 'b', 'h']) && (e.q === undefined ? str(e.n, 60) && e.n.length > 0 : e.n === undefined && Object.hasOwn(POOL, e.q)) && (e.i === undefined || int(e.i, 0, 9)) && flag(e.l) && ['m', 'a', 'f'].includes(e.g) && int(e.s, 1, 10) && (e.q && e.r === undefined || int(e.r, 0, 600)) && (e.u === undefined || UNITS.includes(e.u)) && (e.b === undefined || int(e.b, 1, 9)) && str(e.h ?? '', 20);

const CHECK = {
  ev: v => only(v, ['id', 't', 'd', 's', 'e', 'who', 'i', 'a', 'z', 'ro']) && flag(v.a) && flag(v.ro) && (v.z === undefined || (date(v.z) && v.z > v.d)) && str(v.t) && date(v.d) && num(v.s, 0, 24) && num(v.e, 0, 24) && WHO.has(v.who) && word(v.i),
  dont: v => row(v) && v.a.length <= 6 && WHO.has(v.a[1]) && str(v.a[3] ?? '') && str(v.a[4] ?? '', 200) && str(v.a[5] ?? ''),
  house: v => row(v) && v.a.length === 3 && WHO.has(v.a[1]),
  bills: v => row(v) && v.a.length <= 4 && str(v.a[1]) && [undefined, 1, 3].includes(v.a[3]), // a[3]: months between bills
  shop: v => row(v) && v.a.length === 3 && str(v.a[1]),
  // sc/ (how often things go on the shopping list) is missing on purpose: only the server writes it
  train: v => row(v) && v.a.length === 3 && str(v.a[1]),
  rt: v => only(v, ['id', 'n', 'f', 'd', 's', 'on', 'who']) && str(v.n) && v.n.length > 0 && ['w', '2', 'm'].includes(v.f) && Array.isArray(v.d) && v.d.length <= 4 && v.d.every(flag) && str(v.s ?? '', 200) && str(v.on ?? '', 10) && WHO.has(v.who),
  // The day a chore was last done, and the days it was given (public/chores.js). The key is the chore's id
  cp: v => only(v, ['l', 'p', 'n']) && (v.n === undefined || date(v.n)) && (v.l === undefined || date(v.l)) && (v.p === undefined || Array.isArray(v.p) && v.p.length <= 3 && v.p.every(date)),
  st: v => only(v, ['id', 'w', 'k', 'x', 'y', 'z']) && (v.z === undefined || num(v.z, 0.5, 2.5)) && ['steven', 'tamara', 'ivy', 'locky', 'millie'].includes(v.w) && word(v.k) && num(v.x, 0, 1920) && num(v.y, 0, 1080),
  mk: v => only(v, ['id', 'w', 'k']) && ['steven', 'tamara', 'ivy', 'locky'].includes(v.w) && word(v.k) && v.k.startsWith('mk-'), // a sticker someone made (public/maker.js)
  wk: v => only(v, ['id', 'k', 'w', 't', 'ink', 'on']) && date(v.k) && WHO.has(v.w) && (str(v.t) || ink(v.ink)) && flag(v.on),
  lu: v => only(v, ['t']) && str(v.t) && v.t.length > 0, // lunch, one a day: the key is the date
  hc: v => only(v, ['id', 'e']) && str(v.id) && typeof v.e === 'string' && ID.test(v.e),
  // Workouts (public/workouts.js): a changed session, the usual week, one day, and what was done
  wo: v => only(v, ['id', 'n', 'w', 'x']) && SESSION.has(v.id) && str(v.n, 40) && v.n.length > 0 && Array.isArray(v.w) && v.w.length <= 10 && v.w.every(e => Array.isArray(e) && (e.length === 2 || e.length === 3) && e.every(t => str(t, 60))) && Array.isArray(v.x) && v.x.length > 0 && v.x.length <= 14 && v.x.every(move) && (l => new Set(l).size === l.length)(v.x.filter(e => e.n).map(e => e.n)),
  ww: (v, k) => only(v, ['w', 'run']) && DAY.has(v.w) && run(v) && /^[0-6]$/.test(k),
  // was: what the day was going to be, when it's changed during the week
  wp: (v, k) => only(v, ['w', 'run', 'was']) && DAY.has(v.w) && run(v) && (v.was === undefined || DAY.has(v.was) || v.was === 'run') && date(k),
  wl: (v, k) => only(v, ['w', 'x', 'k', 'r', 'c', 'z', 't', 's', 'f', 'run']) && DAY.has(v.w) && run(v) && date(k) && flag(v.s) && flag(v.f) && map(v.x, n => Number.isInteger(n) && num(n, 1, 10)) && (v.k === undefined || map(v.k, a => Array.isArray(a) && a.length <= 10 && a.every(t => str(t, 12))))
    && (v.r === undefined || map(v.r, a => Array.isArray(a) && a.length <= 10 && a.every(n => n === '' || int(n, 0, 600)))) && (v.c === undefined || map(v.c, t => str(t, 60) && t.length > 0)) && (v.z === undefined || Array.isArray(v.z) && v.z.length <= 20 && v.z.every(t => str(t, 60))) && [undefined, 45, 60].includes(v.t),
  // Weight, what was ticked, and measurements. Shown on the phone only
  wb: (v, k) => only(v, ['kg', 'g', 'w', 'p']) && date(k) && (v.kg === undefined || num(v.kg, 30, 250)) && [v.g, v.w, v.p].every(flag),
  wm: (v, k) => only(v, ['waist', 'hips', 'shoulders', 'thigh']) && date(k) && Object.keys(v).length > 0 && Object.values(v).every(n => num(n, 20, 250)),
  m: v => only(v, ['v']) && str(v.v, 40)
};
const KEY = /^([a-z]+)\/([\w-]{1,80})$/;

function badOp(op) {
  if (!Array.isArray(op) || op.length !== 2) return 'not an operation';
  const [key, rec] = op, m = KEY.exec(key);
  if (!m || !Object.hasOwn(CHECK, m[1])) return 'unknown key';
  if (rec === null) return null;
  if (!rec || typeof rec !== 'object' || !only(rec, ['o', 'v']) || !num(rec.o, -1e6, 1e6) || !rec.v || typeof rec.v !== 'object') return `bad record ${key}`;
  const id = /^w[olpwbm]$/.test(m[1]) ? m[2].replace(PERSON, '') : m[2];
  if (rec.v.id !== undefined && String(rec.v.id) !== id) return `id mismatch ${key}`;
  return CHECK[m[1]](rec.v, id) ? null : `bad ${key}`;
}
module.exports = { badOp };
