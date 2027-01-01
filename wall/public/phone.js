// The phone's view of the wall: add things, tick things, and see what's on. Same records as the wall, kept in step live.
(() => { 'use strict';
const $ = i => document.getElementById(i), esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`), ic = n => `<svg class="i" aria-hidden="true"><use href="#${n}"/></svg>`;
const WHO = { steven: ['Steven', '#c4d8ea', '#1f3d5a'], tamara: ['Tamara', '#f0c6bd', '#5a2820'], ivy: ['Ivy', '#c6ddc8', '#1f4430'], family: ['Family', '#f4e2ae', '#4a3a10'] };
// Steven and Tamara share one calendar. Chores and to-dos stay separate
const duo = w => w === 'tamara' ? 'steven' : w, EVW = { steven: 'Steven & Tamara', ivy: 'Ivy', family: 'Family' };
const tint = w => `--c:${(WHO[w] || WHO.family)[1]};--t:${(WHO[w] || WHO.family)[2]}`;
const real = () => new Date(new Date().toLocaleString('en-US', { timeZone: 'Australia/Melbourne' }));
const key = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, 0)}-${String(d.getDate()).padStart(2, 0)}`, un = k => { const [a, b, c] = k.split('-'); return new Date(a, b - 1, c); };
const add = (k, n) => { const d = un(k); d.setDate(d.getDate() + n); return key(d); }, today = () => key(real()), now = () => real().getHours() + real().getMinutes() / 60;
const day = (k, o = { weekday: 'long', day: 'numeric', month: 'short' }) => un(k).toLocaleDateString('en-AU', o).replace(',', '');
const fmt = h => { const m = Math.round(h * 60) % 1440, H = Math.floor(m / 60); return `${H % 12 || 12}:${String(m % 60).padStart(2, 0)} ${H < 12 ? 'am' : 'pm'}`; };
const clock = h => { const m = Math.round(h * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, 0)}:${String(m % 60).padStart(2, 0)}`; }, hours = t => { const [h, m] = t.split(':'); return +h + m / 60; };
const rid = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8), cap = t => t[0].toUpperCase() + t.slice(1);
const mem = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };

// ---- the household's records, and the changes made here that the server doesn't have yet
let R = {}, loaded = false, live = false, version = null, es, beat = 0, sending = false, retry;
const unsent = new Map(mem.get('phone-unsent', [])); // key -> { rec, had: the server knew it when we changed it }
const known = new Set();
const keep = () => mem.set('phone-unsent', [...unsent]);
const put = (k, rec) => { if (rec) R[k] = rec; else delete R[k]; };
const items = c => Object.entries(R).filter(([k]) => k.startsWith(c + '/')).map(([k, r]) => ({ k, o: r.o, v: r.v })).sort((a, b) => a.o - b.o);
const first = c => (items(c)[0]?.o ?? 1) - 1, last = c => (items(c).at(-1)?.o ?? -1) + 1;

function change(ops, say) {
  const before = ops.map(([k]) => [k, R[k] ? structuredClone(R[k]) : null]), after = ops.map(([k, r]) => [k, JSON.stringify(r)]);
  commit(ops);
  // Undo leaves alone anything someone else has changed since
  if (say) toast(live ? say : 'Saved on this phone for now', () => commit(before.filter(([k], i) => JSON.stringify(R[k] ?? null) === after[i][1])));
}
function commit(ops) { for (const [k, rec] of ops) { put(k, rec); unsent.set(k, { rec, had: known.has(k) }); } keep(); draw(); status(); send(); }
async function send() {
  if (sending || !live || !unsent.size) return; sending = true; clearTimeout(retry);
  const batch = [...unsent];
  try {
    const r = await fetch('/api/changes', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Wall': '1' }, body: JSON.stringify({ ops: batch.map(([k, u]) => [k, u.rec]) }), signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error(r.status);
    const d = await r.json(), bad = new Set((d.bad || []).map(b => b[0]));
    for (const [k, u] of batch) { if (!bad.has(k)) u.rec ? known.add(k) : known.delete(k); if (unsent.get(k) === u) unsent.delete(k); }
    keep(); sending = false;
    if (bad.size) { toast('That didn’t save. Try it on the wall.'); connect(); } else send();
  } catch { sending = false; retry = setTimeout(send, 3000); }
  status(); if (tab === 'plan') draw();
}
function hello(d) {
  if (d.home) houseNews(d.home);
  if (version && version !== d.version && !unsent.size) return location.reload();
  version = d.version; calTo = d.home?.cal?.to || []; R = d.recs; known.clear(); Object.keys(R).forEach(k => known.add(k));
  // A change made offline is dropped if the wall has since cleared that item away
  for (const [k, u] of unsent) if (u.had && !known.has(k)) unsent.delete(k); else put(k, u.rec);
  keep(); live = loaded = true; nudge(); status(); draw(); fromAlert(); toHA('has-devices'); send();
}
function connect() {
  es?.close(); beat = Date.now(); es = new EventSource('/api/live');
  es.addEventListener('hello', e => { beat = Date.now(); hello(JSON.parse(e.data)); });
  es.addEventListener('changes', e => { beat = Date.now(); for (const [k, r] of JSON.parse(e.data).ops) { r ? known.add(k) : known.delete(k); if (!unsent.has(k)) put(k, r); } draw(); });
  es.addEventListener('home', e => { beat = Date.now(); houseNews(JSON.parse(e.data)); });
  es.addEventListener('beat', () => beat = Date.now());
  es.onerror = () => { live = false; status(); if (es.readyState === 2) signedOut().then(o => o ? location.reload() : setTimeout(connect, 3000)); };
}
const signedOut = () => fetch('/api/login', { signal: AbortSignal.timeout(5000) }).then(r => r.json()).then(d => d.me === false, () => false);
function status() { const o = $('off'); o.hidden = live; if (!live) o.textContent = `Can’t reach the wall. Check you’re on the home wifi.${unsent.size ? ' Your changes are kept here until then.' : ''}`; }
// The phone pauses this page in the background, so start fresh when it's opened again
document.addEventListener('visibilitychange', () => { if (!document.hidden) connect(); });
setInterval(() => { if (!document.hidden && Date.now() - beat > 40000) { live = false; status(); connect(); } }, 10000);

// ---- ticking
// A ticked row holds still for 2 seconds (steady.js), then goes
const HO = new Steady.Hold(); let hoT; const still = (k, on) => { HO.tap(k, on); clearTimeout(hoT); hoT = setTimeout(draw, Steady.STAY + 50); };
function tick(k) { const r = structuredClone(R[k]); if (!r) return; still(k, r.v.a[2]); r.v.a[2] = r.v.a[2] ? 0 : 1; change([[k, r]], r.v.a[2] ? `${r.v.a[0]}, done` : null); }
// Chores: today's, what slipped, a week of dots and the month's non-negotiables, the same as on the wall (chores.js)
let cday = '', cmall = false, cwho = '', cweek = '', csel = '', cdrag = null, cjust = false;
const cwork = (w, days = {}, extra = [], off = []) => Chores.week([...items('rt').filter(z => !off.includes(z.k)).map(({ k, v }) => ({ k, q: v })), ...extra].map(z => { const id = z.k.slice(3), x = R['cp/' + id]?.v; return { ...z, x: id in days ? Chores.place(x, w, days[id]) : x, q: days[id] === '' ? { ...z.q, on: '' } : z.q }; }), w, today());
const cset = (id, x) => ['cp/' + id, x && { o: 0, v: x }];
function chore(k) {
  const r = structuredClone(R[k]); if (!r) return; const id = k.slice(3), v = r.v, was = R['cp/' + id]?.v, t = Chores.tick(v, was, today()); still(k, t.off); v.d = t.d;
  change([[k, r], ...(JSON.stringify(t.x) === JSON.stringify(was || null) ? [] : [cset(id, t.x)])], t.off ? `Took the tick off ${v.n}` : `${v.n}, done for this ${v.f === 'm' ? 'month' : 'week'}`);
}
const cbadge = (k, w) => `<button class="cwb" data-cwho="${esc(k)}" aria-label="${w === 'family' ? 'Anyone' : WHO[w][0]}. Tap to change who">${w === 'family' ? '<b class="w any">Any</b>' : badge(w)}</button>`;
const cpick = () => `<p class="cpk">${['steven', 'tamara', 'ivy', 'family'].map(w => `<button data-cset="${w}" aria-label="${w === 'family' ? 'Anyone' : WHO[w][0]}">${w === 'family' ? '<b class="w any">Any</b>' : badge(w)}</button>`).join('')}</p>`;
const choreRow = z => `<div class="row ch ${z.done ? 'd' : ''}">${cwho === z.k ? `<span>${esc(z.q.n)}</span>${cpick()}` : `<button data-chore="${esc(z.k)}" aria-pressed="${!!z.done}"><i>${z.done ? ic('check') : ''}</i><span>${esc(z.q.n)}${z.late ? `<small>From ${day(z.day, { weekday: 'long' })}</small>` : ''}</span></button>${z.q.f === 'm' ? '' : cbadge(z.k, z.q.who)}`}</div>`;
const cdue = (l, k, t) => [...l.filter(z => z.day === k).sort((a, b) => HO.was(a.k, a.done) - HO.was(b.k, b.done)), ...(k === t ? l.filter(z => z.day && z.day < t && !HO.was(z.k, z.done)).sort((a, b) => a.day < b.day ? -1 : 1) : [])];
function choresPage() {
  const t = today(), w = Chores.mon(t); if (cday && !(cday >= w && cday <= add(w, 6))) cday = '';
  const k = cday || t, l = cwork(w), loose = l.filter(z => !z.day && !z.done).length, name = d => day(d, { weekday: 'long' });
  const M = items('rt').filter(z => z.v.f === 'm').map(({ k, v }) => ({ k, q: v, done: Chores.ticks(v) > 0 })), n = M.filter(z => z.done).length, pc = M.length ? Math.round(n / M.length * 100) : 0;
  return `<section class="card cy"><div class="cb"><b>${k === t ? 'Today' : name(k)}</b>${k === t ? `<span>${name(t)}</span>` : '<button data-cday="">Back to today</button>'}</div>${cdue(l, k, t).map(choreRow).join('') || `<p class="none">Nothing set for ${k === t ? 'today' : name(k)}.</p>`}
    <div class="cs">${WD.map(i => { const d = add(w, i), m = l.filter(z => z.day === d); return `<button class="${d === t ? 't' : ''} ${d === k ? 'on' : ''}" data-cday="${d}" aria-pressed="${d === k}" aria-label="${name(d)}, ${m.filter(z => z.done).length} of ${m.length} done">${day(d, { weekday: 'short' })}<span>${m.slice(0, 4).map(z => `<i class="${z.done ? 'on' : ''}"></i>`).join('')}</span></button>`; }).join('')}</div></section>
    <button class="${loose ? 'go' : 'alt'}" data-cweek>${loose ? `Give ${loose} chore${loose === 1 ? '' : 's'} a day` : 'Change days'}</button>`
    + (M.length ? `<section class="card cy"><button class="cb cg" data-cmall aria-expanded="${cmall}"><svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="32"/>${n ? `<circle class="v" cx="40" cy="40" r="32" pathLength="100" stroke-dasharray="${pc} 100" transform="rotate(-90 40 40)"/>` : ''}</svg><b>${un(t).toLocaleDateString('en-AU', { month: 'long' })} Non-negotiables<small>${n === M.length ? 'All done!' : `${n} of ${M.length} done`}</small></b><b>${pc}%</b></button>${(cmall ? M : M.filter(z => !HO.was(z.k, z.done))).map(choreRow).join('')}</section>` : '');
}
// Giving chores a day: drag one onto a day, or tap it and then the day. In the Sunday plan the answers wait for Finish, elsewhere they save at once
const planning = () => tab === 'plan' && !!D && D.step === STEP.rt;
const cwk = () => planning() ? D.w : cweek, csrc = () => planning() ? cwork(D.w, D.days ||= {}, D.plus.filter(x => x.id && x.f !== 'm').map(x => ({ k: 'rt/' + x.id, q: { n: x.n, f: x.f, d: [], who: x.who || 'family' } })), D.off) : cwork(cweek);
function cput(k, d) {
  const id = k.slice(3), r = R[k]; csel = '';
  if (planning()) { D.days[id] = d; hold(); return draw(true); }
  if (!r) return draw(true); const was = R['cp/' + id]?.v, x = Chores.place(was, cweek, d), ops = [];
  if (!d && r.v.on) { const { on, ...v } = r.v; ops.push([k, { o: r.o, v }]); }
  if (JSON.stringify(x) !== JSON.stringify(was || null)) ops.push(cset(id, x)); if (ops.length) commit(ops); draw(true);
}
function weekBoard() {
  const w = cwk(), t = today(), l = csrc(), sel = l.find(z => z.k === csel), loose = l.filter(z => !z.day && !z.done);
  const chip = z => z.done ? `<div class="cc ok"><span>${esc(z.q.n)}</span>${ic('check')}</div>` : `<div class="cc ${csel === z.k ? 'on' : ''}" data-cc="${esc(z.k)}">${cwho === z.k ? `<span>${esc(z.q.n)}</span>${cpick()}` : `<button data-csel="${esc(z.k)}" aria-pressed="${csel === z.k}">${esc(z.q.n)}</button>${cbadge(z.k, z.q.who)}`}</div>`;
  const tray = f => { const m = loose.filter(z => z.q.f === f); return m.length ? `<h2>${f === 'w' ? 'Weekly' : 'Due this fortnight'}</h2><div class="ct2">${m.map(chip).join('')}</div>` : ''; };
  return `<p class="say">${sel ? `Now tap a day for ${esc(sel.q.n)}.` : loose.length ? 'Drag a chore onto a day, or tap it and then the day.' : 'Every chore has a day.'}</p><div class="cwk">${WD.map(i => { const d = add(w, i), old = d < t; return `<div class="cd ${old ? 'old' : ''} ${d === t ? 't' : ''}" ${old ? '' : `data-cd="${d}"`}><h3>${day(d, { weekday: 'short' })} <span>${un(d).getDate()}</span></h3>${l.filter(z => z.day === d).map(chip).join('')}${sel && !old ? `<button class="cx" data-cto="${d}" aria-label="Put it on ${day(d, { weekday: 'long' })}"></button>` : ''}</div>`; }).join('')}<div class="cd bk" data-cd="">${sel?.day ? '<button class="cx" data-cto="">No day</button>' : '<em>No day</em>'}</div></div>${tray('w')}${tray('2')}`;
}
const cweekPage = () => { const w = Chores.mon(today()), now = cweek === w; return `<div class="tp"><button data-cback aria-label="Back">${ic('chevron-left')}</button><span></span></div><h1>${now ? 'This' : 'Next'} week’s chores</h1><div class="g two"><button class="p ${now ? 'on' : ''}" data-cwk="${w}" aria-pressed="${now}">This week</button><button class="p ${now ? '' : 'on'}" data-cwk="${add(w, 7)}" aria-pressed="${!now}">Next week</button></div>${weekBoard()}<button class="go" data-cback>Done</button>`; };
function choreTap(d) {
  if (cwho && !d.cset && !d.cwho) { cwho = ''; draw(true); }
  if (d.cwho) { cwho = cwho === d.cwho ? '' : d.cwho; draw(true); }
  else if (d.cset) { const k = cwho, r = structuredClone(R[k]); cwho = ''; if (r) { r.v.who = d.cset; commit([[k, r]]); } else if (planning()) { const x = D.plus.find(x => 'rt/' + x.id === k); if (x) x.who = d.cset; hold(); } draw(true); }
  else if (d.csel) { csel = csel === d.csel ? '' : d.csel; draw(true); }
  else if ('cto' in d) { if (csel) cput(csel, d.cto); }
  else if ('cday' in d) { cday = d.cday === today() ? '' : d.cday; draw(true); }
  else if ('cmall' in d) { cmall = !cmall; draw(true); }
  else if ('cweek' in d) { cweek = Plan.week(today()); csel = ''; $('toast').hidden = true; draw(true); scrollTo(0, 0); }
  else if (d.cwk) { cweek = d.cwk; csel = ''; draw(true); }
  else if ('cback' in d) { cweek = csel = ''; draw(true); scrollTo(0, 0); }
  else return false; return true;
}
document.addEventListener('pointerdown', e => { const c = e.target.closest('[data-cc]'); cjust = false; if (c && e.isPrimary && !cdrag) cdrag = { c, k: c.dataset.cc, id: e.pointerId, x: e.clientX, y: e.clientY }; });
document.addEventListener('pointermove', e => {
  const G = cdrag; if (!G || e.pointerId !== G.id) return;
  if (!G.g) { if (Math.hypot(e.clientX - G.x, e.clientY - G.y) < 8) return; G.g = G.c.cloneNode(true); G.g.className = 'cc cf'; G.g.removeAttribute('data-cc'); G.c.classList.add('gone'); document.body.append(G.g); }
  G.g.style.left = e.clientX + 'px'; G.g.style.top = e.clientY - 26 + 'px';
  G.to = document.elementsFromPoint(e.clientX, e.clientY - 20).map(n => n.closest('[data-cd]')).find(Boolean); document.querySelectorAll('.cd.ov').forEach(n => n !== G.to && n.classList.remove('ov')); G.to?.classList.add('ov');
});
for (const ev of ['pointerup', 'pointercancel']) document.addEventListener(ev, e => { const G = cdrag; if (!G || e.pointerId !== G.id) return; cdrag = null; if (!G.g) return void setTimeout(draw); G.g.remove(); cjust = true; setTimeout(() => cjust = false, 60); if (ev === 'pointerup' && G.to) cput(G.k, G.to.dataset.cd); else draw(true); });

// ---- screens
let tab = 'today', list = mem.get('phone-list', 'shop'), binning = false, F, shown = '';
const LISTS = { shop: ['Shopping', 'What do we need?'], dont: ['To do', 'Don’t forget to…'], bills: ['Bills', 'Which bill?'] };
if (!LISTS[list] && list !== 'rt') list = 'dont'; // House is part of To do now
const KINDS = { ev: ['Event', 'What’s on?'], dont: ['To do', 'Don’t forget to…'], shop: ['Shopping', 'What do we need?'], wk: ['Dinner', 'What could we have?'], bills: ['Bill', 'Which bill?'] };
// House jobs saved before the lists were joined keep their own records, and show in To do
const listed = c => c === 'dont' ? [...items('dont').filter(z => !z.v.a[5]), ...items('house')] : items(c);
const nextHour = () => Math.max(7, Math.min(21, Math.ceil(now() + .01)));
const blank = kind => ({ kind, t: '', d: today(), s: nextHour(), e: nextHour() + 1, who: kind === 'ev' ? mem.get('phone-ev', 'family') : mem.get('phone-who', 'family'), rep: false, due: '', n: 0, id: null }); F = blank('ev');

const badge = (w, ev) => WHO[w] ? `<b class="w" style="${tint(w)}" aria-label="${ev ? EVW[w] : WHO[w][0]}">${ev && w === 'steven' ? 'S+T' : WHO[w][0][0]}</b>` : '';
const check = ({ k, v }, sub = '', w = '', bin = false, pic = '') => `<button class="row ${bin ? 'bin' : v.a[2] ? 'd' : ''}" data-${bin ? 'bin' : 'tick'}="${esc(k)}" ${bin ? `aria-label="Remove ${esc(v.a[0])}"` : `aria-pressed="${!!v.a[2]}"`}><i>${bin ? ic('trash-2') : v.a[2] ? ic('check') : ''}</i>${pic}<span>${esc(v.a[0])}${sub ? `<small>${esc(sub)}</small>` : ''}</span>${badge(w)}</button>`;
// a: all day. z: last day of a longer event. ro: from a calendar we can only read
const span = v => { const u = v.z && v.z > v.d ? ` until ${day(v.z, { weekday: 'short', day: 'numeric', month: 'short' })}` : ''; return v.a ? `All day${u}` : u ? `From ${day(v.d, { weekday: 'short' })} ${fmt(v.s)}${u} ${fmt(v.e)}` : `${fmt(v.s)} to ${fmt(v.e)}`; };
const eventRow = ({ k, v }) => { const tag = v.ro ? 'div' : 'button'; return `<${tag} class="row" ${v.ro ? '' : `data-edit="${esc(k)}"`}><span>${esc(v.t)}<small>${span(v)}</small></span>${badge(duo(v.who), 1)}</${tag}>`; };
const events = d => items('ev').filter(z => z.v.d <= d && d <= (z.v.z || z.v.d)).sort((a, b) => (a.v.d < d ? 0 : a.v.s) - (b.v.d < d ? 0 : b.v.s));
const curve = p => p.length < 2 ? `M${p[0]}l.1 .1` : 'M' + p[0] + p.slice(1).map((q, i) => `Q${p[i]} ${(p[i][0] + q[0]) / 2} ${(p[i][1] + q[1]) / 2}`).join('') + 'L' + p[p.length - 1];
const meal = ({ k, v }) => `<button class="row" data-meal="${esc(k)}" aria-pressed="${!!v.on}"><span>${v.t ? esc(v.t) : `<svg class="ink" viewBox="0 0 1200 480" role="img" aria-label="Handwritten idea">${v.ink.map(p => p.length ? `<path d="${curve(p)}" fill="none" stroke="#1f2a2c" stroke-width="14" stroke-linecap="round"/>` : '').join('')}</svg>`}${v.on ? '<small>Decided</small>' : ''}</span>${badge(v.w)}</button>`;
const billRow = ({ k, v }, bin) => { if (bin) return check({ k, v }, '', '', true); const d = Bills.next(v.a, today()); return `<div class="row"><span>${esc(v.a[0])}</span><b class="due">${d ? d === today() ? 'Today' : day(d, { day: 'numeric', month: 'short' }).replace('.', '') : 'No date'}</b></div>`; };
const card = (h, body, none, btn = '') => `<section class="card"><header><h2>${h}</h2>${btn}</header>${body || `<p class="none">${none}</p>`}</section>`;

// ---- the plan: one question at a time, mostly taps. Answers stay on this phone until Finish puts them all on the wall
let D = mem.get('phone-plan', null), cur = -1, exw = 's', adding = '', other = false, opened = '';
const STEP = { week: 1, din: 2, lun: 3, shop: 4, fun: 5, date: 6, ex: 7, rt: 8, done: 9 }, WD = [0, 1, 2, 3, 4, 5, 6];
const hold = () => mem.set('phone-plan', D), at = i => Plan.add(D.w, i), past = i => at(i) < today(), dname = i => day(at(i), { weekday: 'long' });
const going = () => { if (D && (D.w !== Plan.week(today()) || !D.was)) { D = null; hold(); } return D && D.step < 9; };
const wizard = () => tab === 'plan' && !!D && D.step > 0;
// The day that's picked when a question opens: the first one still to answer
function aim() {
  const s = D.step, open = l => l.findIndex((t, i) => !t && !past(i)); adding = ''; other = false;
  cur = s === STEP.week ? Math.max(0, WD.findIndex(i => !past(i))) : s === STEP.din ? open(D.din) : s === STEP.lun ? open(D.lun) : s === STEP.fun ? Math.max(D.fun.findIndex(Boolean), -1) : s === STEP.date ? D.date.i ?? -1 : -1;
  if (s === STEP.fun && cur < 0) cur = 5;
}
function step(n) { if (D.step === 9) return; if ($('pq')) $('pq').value = ''; $('toast').hidden = true; gtab = 'usual'; gus = null; D.step = n; if (n < 1) { D.step = 1; hold(); D.paused = true; } else delete D.paused; delete D.edit; csel = ''; hold(); aim(); draw(true); scrollTo(0, 0); }
// Skip leaves that question as it was before the plan started
function skip() { const k = ['din', 'lun', 'shop', 'fun', 'date', 'ex'][D.step - 2]; D[k] = structuredClone(D.was[k]); step(D.step + 1); }
function next() {
  if ($('pq')?.value.trim()) return typedIn();
  if (D.step === STEP.date && D.date.t && D.date.i === null) return toast('Tap a day for your date');
  if (D.step === STEP.rt) { if (D.look) return finishPlan(); D.look = true; delete D.edit; csel = ''; hold(); draw(true); return scrollTo(0, 0); }
  step(D.step + 1);
}
// The usuals are worked out once when they come on screen, so tiles never move under a finger
let gtab = 'usual', gus = null, pics = false; const GTAB = [['usual', 'Usuals'], ...Groceries.AISLES.map(a => [a.id, a.n])], usuals = () => gus ??= Groceries.usuals(items('sc').map(z => z.v));
const onList = t => listed('shop').find(z => !z.v.a[2] && Groceries.low(z.v.a[0]) === Groceries.low(t));
// Aisles to pick from, then a tile for each thing. on: picked, attr: what a tap does, off: can't be tapped
const tile = (t, on, attr, off) => `<button class="${on ? 'on' : ''}" ${attr}="${esc(t)}" aria-pressed="${on}" ${off ? 'disabled' : ''}>${Groceries.of(t)}<span>${esc(t)}</span>${on ? `<i>${ic('check')}</i>` : ''}</button>`;
const aisles = (on, attr, off = () => false) => `<div class="gat">${GTAB.map(([k, n]) => `<button class="ga-${k}" data-gtab="${k}" aria-pressed="${gtab === k}">${esc(n)}</button>`).join('')}</div><div class="gg">${(gtab === 'usual' ? usuals() : Groceries.AISLES.find(a => a.id === gtab).x.map(x => x[0])).map(t => tile(t, on(t), attr, off(t))).join('')}</div>`;
const exSame = (f, i) => JSON.stringify(D.ex[f][i]) === JSON.stringify(D.was.ex[f][i]);
function finishPlan() {
  const ops = Plan.finish(R, D, { today: today(), rid, icon: t => /dinner|lunch|brunch|picnic/i.test(t) ? 'utensils' : 'calendar-days' });
  // The exercise days decide which workout is on which day. Tamara's set the whole week, Steven's only the days answered, as Steven also picks on the Workouts page
  for (const [f, w] of [['t', 'tamara'], ['s', 'steven']]) if (JSON.stringify(D.ex[f]) !== JSON.stringify(D.was.ex[f])) { const m = Workouts.mine(wall1, wall2, w); ops.push(...m.ops(Workouts.allot(m.get, D.w, D.ex[f], today()).filter(([k]) => f === 't' || !exSame(f, WD.find(i => k.endsWith(at(i)))))).map(([k, v]) => [k, v && { o: 0, v }])); }
  // Who said they're happy with this week
  const ok = ['s', 't'].filter(f => D.ok?.[f]).join(''); if (ok || R['m/happy']?.v.v.startsWith(D.w)) ops.push(['m/happy', ok ? { o: 0, v: { v: `${D.w}:${ok}` } } : null]);
  const n = l => l.filter(Boolean).length, ex = [...D.ex.s, ...D.ex.t].flat().length, c = (x, one) => `${x} ${x === 1 ? one : one === 'lunch' ? 'lunches' : one === 'grocery' ? 'groceries' : one + 's'}`;
  const rt = items('rt').length - D.off.filter(k => R[k]).length + D.plus.length;
  D.sum = [[n(D.din), c(n(D.din), 'dinner'), 'On the Food page'], [n(D.lun), c(n(D.lun), 'lunch'), 'On the Food page'], [D.shop.length, c(D.shop.length, 'grocery'), 'On the shopping list'],
    ...D.fun.map((t, i) => [t, `${t}, ${dname(i)}`, 'On the calendar']), [D.date.t, `Date, ${D.date.t ? `${dname(D.date.i)} ${fmt(D.date.s)}` : ''}`, 'On the calendar'], [ex, c(ex, 'workout'), 'On the calendar'], [rt, c(rt, 'chore'), 'On the chores board']].filter(x => x[0]).map(x => x.slice(1));
  D.step = 9; hold(); if (ops.length) commit(ops); draw(true); scrollTo(0, 0);
}
// Put an answer in for the picked day. Meals move on to the next empty day by themselves
function answer(t) {
  const s = D.step, need = () => (toast('Tap a day first'), false);
  if (s === STEP.shop) { const i = D.shop.findIndex(x => x.toLowerCase() === t.toLowerCase()); i < 0 ? D.shop.push(t) : D.shop.splice(i, 1); }
  else if (s === STEP.date) D.date.t = D.date.t === t ? '' : t;
  else if (cur < 0) return need();
  else if (s === STEP.din || s === STEP.lun) { const l = s === STEP.din ? D.din : D.lun; l[cur] = t; let n = l.findIndex((x, i) => i > cur && !x && !past(i)); if (n < 0) n = l.findIndex((x, i) => !x && !past(i)); cur = n; }
  else if (s === STEP.fun) D.fun[cur] = D.fun[cur] === t ? '' : t;
  else if (s === STEP.ex) { const l = D.ex[exw][cur], i = l.indexOf(t); i < 0 ? l.push(t) : l.splice(i, 1); }
  hold(); draw(true); return true;
}
function typedIn() {
  const q = $('pq'), t = cap(q?.value.trim() || ' ').trim(); if (!t) return q?.focus();
  if (adding) { D.plus.push({ n: t, f: adding, id: rid() }); hold(); q.value = ''; draw(true); return $('pq')?.focus(); }
  if (D.step === STEP.shop && D.shop.some(x => x.toLowerCase() === t.toLowerCase())) { q.value = ''; return toast(`${t} is already picked`); }
  if (D.step !== STEP.shop && D.step !== STEP.date && cur < 0) return toast('Tap a day first');
  q.value = ''; answer(t); if (D.step === STEP.shop) $('pq')?.focus();
}
const planned = v => ({ pf: 1, pd: 1 })[Plan.kind(v)] || /^px/.test(Plan.kind(v) || '');
// Days side by side. Each entry is [words, colour]
function cols(n, get) {
  return `<div class="cols n${n}" lang="en">${WD.slice(0, n).map(i => { const l = get(i), g = past(i); return `<button class="col ${i === cur ? 'cu' : ''}" data-col="${i}" aria-pressed="${i === cur}" ${g ? 'disabled' : ''} aria-label="${day(at(i))}${l.length ? ': ' + esc(l.map(x => x[0]).join(', ')) : ''}"><span class="ct">${day(at(i), { weekday: 'short' })}<b>${un(at(i)).getDate()}</b></span>${l.slice(0, 3).map(([t, c]) => `<span class="cp ${Math.max(...t.split(/[\s\u00a0-]+/).map(w => w.length)) > (n === 5 ? 7 : 6) ? 'sm' : ''}" ${c ? `style="${c}"` : ''}>${esc(t)}</span>`).join('')}${l.length > 3 ? `<span class="cp">+${l.length - 3}</span>` : ''}${!l.length && n === 5 && !g ? `<em>${ic('plus')}</em>` : ''}</button>`; }).join('')}</div>`;
}
const GREEN = '--c:#0c7a58;--t:#fff', onDay = i => events(at(i)).filter(z => !planned(z.v)).map(z => [z.v.t, tint(duo(z.v.who))]);
const chips = (l, on = []) => { const s = on.map(x => x.toLowerCase()); return `<div class="chips">${l.map(t => `<button class="${s.includes(t.toLowerCase()) ? 'on' : ''}" data-pick="${esc(t)}" aria-pressed="${s.includes(t.toLowerCase())}">${esc(t)}</button>`).join('')}</div>`; };
const type = (p, go = 'Add') => `<div class="quick"><input id="pq" type="text" maxlength="60" autocomplete="off" autocapitalize="sentences" enterkeyhint="done" aria-label="${p}" placeholder="${p}"><button class="go" data-ptype aria-label="${go}">${ic('plus')}</button></div>`;
const clear = on => on ? `<button class="alt" data-pclear>${ic('x')}Clear ${dname(cur)}</button>` : '';
const inked = i => items('wk').some(z => z.v.k === at(i) && z.v.on && !z.v.t);
const Q = {
  week() {
    const l = cur < 0 ? [] : events(at(cur));
    return `<h1>Here’s what’s on this week</h1><p class="say">Tap a day to see it bigger.</p>${cols(7, i => events(at(i)).map(z => [z.v.t, planned(z.v) ? GREEN : tint(duo(z.v.who))])).replace('n7', 'n7 tall')}`
      + (cur < 0 ? '' : `<section class="card"><header><h2>${day(at(cur))}</h2></header>${l.map(z => `<div class="row"><span>${esc(z.v.t)}<small>${span(z.v)}</small></span>${badge(duo(z.v.who), 1)}</div>`).join('') || '<p class="none">Nothing on yet.</p>'}</section><button class="alt padd" data-padd="${cur}">${ic('plus')}Add something on ${dname(cur)}</button>`);
  },
  din() { return `<h1>What’s for dinner?</h1>${cols(5, i => D.din[i] ? [[D.din[i]]] : inked(i) ? [['Written on the wall']] : [])}<p class="say">${cur < 0 ? 'All done. Tap a day to change it.' : 'Tap a meal and it fills the yellow day.'}</p>${chips(Plan.picks(R, 'din'), cur < 0 ? [] : [D.din[cur]])}${type('Something else…')}${clear(D.din[cur])}`; },
  lun() {
    const t = D.lun[cur] || D.lun.filter(Boolean).at(-1), same = t && WD.slice(0, 5).some(i => !past(i) && D.lun[i] !== t);
    return `<h1>What about lunches?</h1>${cols(5, i => D.lun[i] ? [[D.lun[i]]] : [])}<p class="say">${cur < 0 ? 'All done. Tap a day to change it.' : 'Tap a lunch and it fills the yellow day.'}</p>${chips(Plan.picks(R, 'lun'), cur < 0 ? [] : [D.lun[cur]])}${type('Something else…')}${same ? `<button class="alt" data-psame="${esc(t)}">${esc(t)} all week</button>` : ''}${clear(D.lun[cur])}`;
  },
  shop() {
    const have = listed('shop').filter(z => !z.v.a[2]).map(z => z.v.a[0]), low = Groceries.low, h = new Set(have.map(low)), pick = new Set(D.shop.map(low));
    const food = Plan.foodFor([...D.din, ...D.lun]).filter(t => !h.has(low(t))), shown = new Set([...food, ...usuals(), ...Groceries.AISLES.flatMap(a => a.x.map(x => x[0]))].map(low)), own = D.shop.filter(t => !shown.has(low(t)));
    return `<h1>What do we need to buy?</h1>${type('Add an item…')}${own.length ? `<div class="gg">${own.map(t => tile(t, true, 'data-pick')).join('')}</div>` : ''}${food.length ? `<p class="say">For your meals. Tap what you need.</p><div class="gg">${food.map(t => tile(t, pick.has(low(t)), 'data-pick')).join('')}</div><p class="say">Anything else?</p>` : ''}${aisles(t => h.has(low(t)) || pick.has(low(t)), 'data-pick', t => h.has(low(t)))}${have.length ? `<p class="say">Already on the list: ${esc(have.join(', '))}</p>` : ''}${D.shop.length ? `<p class="cnt">${D.shop.length} to add: ${esc(D.shop.join(', '))}</p>` : ''}`;
  },
  fun() { return `<h1>What’s something fun you’ll do?</h1>${cols(7, i => [...D.fun[i] ? [[D.fun[i], GREEN]] : [], ...onDay(i)])}<p class="say">Tap a day, then pick something.</p>${chips(Plan.picks(R, 'fun'), [D.fun[cur] || ''])}${type('Something else…')}${clear(D.fun[cur])}`; },
  date() {
    const d = D.date, T = [[10, 'Morning'], [12, 'Lunch'], [19, '7 pm']], o = other || !T.some(([h]) => h === d.s);
    return `<h1>When’s your date?</h1>${cols(7, i => [...d.i === i ? [[`${d.t || 'Date'} ${fmt(d.s).replace(':00', '').replace(' ', '\u00a0')}`, GREEN]] : [], ...D.fun[i] ? [[D.fun[i]]] : [], ...onDay(i)])}<p class="say">Tap a day, then what and when.</p>${chips(Plan.uniq([...d.t ? [d.t] : [], ...Plan.picks(R, 'date', 6)], 7), [d.t])}${type('Something else…')}<h2>What time?</h2><div class="g four">${T.map(([h, n]) => `<button class="p ${!o && d.s === h ? 'on' : ''}" data-ptime="${h}" aria-pressed="${!o && d.s === h}">${n}</button>`).join('')}<button class="p ${o ? 'on' : ''}" data-ptime="x" aria-pressed="${o}">Other</button></div>${o ? `<label><small>Starts</small><input type="time" id="ptime" value="${clock(d.s)}" required></label>` : ''}`;
  },
  ex() {
    return `<h1>Which days will you exercise?</h1><div class="g two">${[['s', 'steven'], ['t', 'tamara']].map(([k, w]) => `<button class="p who ${exw === k ? 'on' : ''}" style="${tint(w)}" data-pex="${k}" aria-pressed="${exw === k}">${WHO[w][0]}</button>`).join('')}</div>${cols(7, i => D.ex[exw][i].map(t => [t, tint(exw === 's' ? 'steven' : 'tamara')]))}<p class="say">Tap a day, then the exercise. Gym, Pilates, Run and Walk set up that day’s workout.</p>${chips(Plan.uniq([...(D.ex[exw][cur] || []), ...Plan.picks(R, 'ex')], 9), D.ex[exw][cur] || [])}${type('Something else…')}`;
  },
  rt() {
    if (D.look) return lookPage();
    if (!D.edit) return `<h1>Which day for each chore?</h1>${weekBoard()}<button class="alt" data-pedit>Add or remove chores</button>`;
    return `<h1>Any chores to add or remove?</h1><p class="say">Your usual list. Monthly ones have no day.</p>` + ['w', '2', 'm'].map(f => { const l = items('rt').filter(z => z.v.f === f), p = D.plus.map((x, i) => [x, i]).filter(([x]) => x.f === f), n = l.filter(z => !D.off.includes(z.k)).length + p.length, N = Chores.NAMES[f].toLowerCase();
      return `<section class="cat f${f}"><h2>${Chores.NAMES[f]}<span>${n}</span></h2>${l.map(({ k, v }) => { const o = D.off.includes(k); return `<div class="cr ${o ? 'off' : ''}"><span>${esc(v.n)}${v.on ? `<small>${esc(v.on)}</small>` : ''}</span>${f === 'w' && !o && l.filter(z => z.v.n === v.n).length + D.plus.filter(x => x.n === v.n).length < 2 ? `<button data-p2="${esc(k)}" aria-label="Do ${esc(v.n)} twice a week">Twice a week</button>` : ''}<button data-poff="${esc(k)}" aria-label="${o ? 'Put back' : 'Remove'} ${esc(v.n)}">${o ? 'Put back' : `<i>${ic('minus')}</i>`}</button></div>`; }).join('')}${p.map(([x, i]) => `<div class="cr"><span>${esc(x.n)}<small>New</small></span><button data-pun="${i}" aria-label="Remove ${esc(x.n)}"><i>${ic('minus')}</i></button></div>`).join('')}${adding === f ? `<div class="cadd">${type(`New ${N} chore…`)}</div>` : `<button class="ad" data-pnew="${f}">${ic('plus')}Add a ${N} chore</button>`}</section>`; }).join('') + '<button class="alt" data-pedit>Back to the days</button>';
  },
  done() { return `<div class="tick">${ic('check')}</div><h1 class="mid">${live && !unsent.size ? 'Your week is on the wall' : 'Your week is saved'}</h1>${live ? '' : '<p class="say mid">It goes on the wall when this phone is back on the home wifi.</p>'}<section class="card">${D.sum.map(([a, b]) => `<div class="row dn"><i>${ic('check')}</i><span>${esc(a)}<small>${b}</small></span></div>`).join('')}</section>`; }
};
// The last look before it goes on the wall: both people's workouts and the chores, day by day
function lookPage() {
  const l = csrc(), none = l.filter(z => !z.day && !z.done).length, m = Object.fromEntries([['s', 'steven'], ['t', 'tamara']].map(([f, w]) => [f, Workouts.mine(wall1, wall2, w)])), same = (f, i) => f === 's' ? exSame(f, i) : WD.every(i => exSame(f, i));
  const ex = (f, i) => D.ex[f][i].length || !same(f, i) ? D.ex[f][i] : m[f].blank(at(i)) || Workouts.on(m[f].get, at(i)) === 'rest' ? [] : [Workouts.of(m[f].get, Workouts.on(m[f].get, at(i)), at(i)).n];
  return `<h1>Happy with the week?</h1><p class="say">Look at it together. Go back to change anything.</p><div class="lw">${WD.map(i => { const a = ex('s', i), b = ex('t', i), c = l.filter(z => z.day === at(i)); return `<div><b>${day(at(i), { weekday: 'short' })}</b><p>${a.map(t => `<u style="${tint('steven')}">${esc(t)}</u>`).join('')}${b.map(t => `<u style="${tint('tamara')}">${esc(t)}</u>`).join('')}${c.map(z => `<u>${esc(z.q.n)}</u>`).join('')}${a.length + b.length + c.length ? '' : '<em>Nothing planned</em>'}</p></div>`; }).join('')}</div>${none ? `<p class="say">${none} chore${none === 1 ? ' has' : 's have'} no day yet. That’s fine.</p>` : ''}<div class="g two">${[['s', 'steven'], ['t', 'tamara']].map(([f, w]) => `<button class="p who lk ${D.ok?.[f] ? 'on' : ''}" style="${tint(w)}" data-pok="${f}" aria-pressed="${!!D.ok?.[f]}">${WHO[w][0]}<small>${D.ok?.[f] ? 'Happy with it' : 'Tap when happy'}</small></button>`).join('')}</div>`;
}
function planPage() {
  if (mbusy()) return mpage();
  if (wizard() && !D.paused) { const k = Object.keys(STEP)[D.step - 1], n = D.step - 1; return (D.step < 9 ? `<div class="tp"><button data-pback aria-label="Back">${ic('chevron-left')}</button>${n ? `<div class="pg" role="img" aria-label="Question ${n} of 7">${[1, 2, 3, 4, 5, 6, 7].map(i => `<i class="${i <= n ? 'f' : ''}"></i>`).join('')}</div><span>${n} of 7</span>` : '<span></span>'}<button data-pstop aria-label="Stop for now">${ic('x')}</button></div>` : '') + Q[k](); }
  if (mgoing() || monthDue()) return monthOffer();
  const t = today(), w = Plan.week(t), d = un(t), on = going(), was = Plan.done(R, w), nxt = w > t;
  return `<div class="hd"><b>${d.getDate()}</b><span>${day(t, { weekday: 'long' })}<small>${d.toLocaleDateString('en-AU', { month: 'long' })}</small></span></div><h1 class="big">${on ? 'Carry on planning' : was ? `${nxt ? 'Next' : 'This'} week is planned` : 'Let’s plan the week'}</h1><p class="say">${on ? 'Your answers so far are saved.' : was ? 'You can go through it again to change anything.' : '7 quick questions. Stop any time, your answers are saved.'}</p><p class="say"><b>${day(w)} to ${day(Plan.add(w, 6))}</b></p><button class="go" data-pstart>${on ? 'Carry on' : was ? 'Change the plan' : 'Start'}</button>${on ? '<button class="alt" data-pfresh>Start again</button>' : ''}${monthOffer()}`;
}
function planNav() {
  const s = D.step; return s === 9 ? '<button class="go" data-pclose>Close</button>' : s === 1 ? '<button class="go" data-pnext>Looks right</button>' : s === 8 ? `<button class="go" data-pnext>${D.look ? 'Put it on the wall' : 'Next'}</button>` : '<button class="alt" data-pskip>Skip</button><button class="go" data-pnext>Next</button>';
}
function planTap(d) {
  if (monthTap(d)) return true; if (choreTap(d)) return true;
  if ('pstart' in d) { if (M) { M.paused = true; mhold(); } weekStart(); }
  else if ('pfresh' in d) { D = Plan.begin(R, Plan.week(today())); step(1); }
  else if ('pclose' in d) { D = null; hold(); go('today'); }
  else if (!D) return false;
  else if ('pstop' in d) { D.paused = true; hold(); draw(true); scrollTo(0, 0); }
  else if ('pback' in d) { if (D.look) { delete D.look; hold(); draw(true); scrollTo(0, 0); } else step(D.step - 1); }
  else if (d.pok) { D.ok = { ...D.ok, [d.pok]: !D.ok?.[d.pok] }; hold(); draw(true); }
  else if (d.p2) { const q = R[d.p2]?.v; if (q) D.plus.push({ n: q.n, f: 'w', id: rid(), who: q.who }); hold(); draw(true); }
  else if ('pskip' in d) skip(); else if ('pnext' in d) next(); else if ('ptype' in d) typedIn();
  else if (d.col) { $('toast').hidden = true; cur = +d.col; if (D.step === STEP.date) { D.date.i = D.date.i === cur ? null : cur; cur = D.date.i ?? -1; hold(); } draw(true); }
  else if (d.pick) answer(d.pick);
  else if ('pclear' in d) { (D.step === STEP.din ? D.din : D.step === STEP.lun ? D.lun : D.fun)[cur] = ''; hold(); draw(true); }
  else if (d.psame) { WD.slice(0, 5).forEach(i => { if (!past(i)) D.lun[i] = d.psame; }); cur = -1; hold(); draw(true); }
  else if (d.ptime) { other = d.ptime === 'x'; if (!other) D.date.s = +d.ptime; hold(); draw(true); }
  else if (d.pex) { exw = d.pex; draw(true); }
  else if (d.poff) { const i = D.off.indexOf(d.poff); i < 0 ? D.off.push(d.poff) : D.off.splice(i, 1); hold(); draw(true); }
  else if (d.pun) { D.plus.splice(+d.pun, 1); hold(); draw(true); }
  else if ('pedit' in d) { D.edit = !D.edit; adding = ''; hold(); draw(true); scrollTo(0, 0); }
  else if (d.pnew) { adding = d.pnew; draw(true); $('pq').focus(); }
  else if (d.padd) { F = { ...blank('ev'), d: at(+d.padd), s: 10, e: 11, back: true }; go('add'); }
  else return false; return true;
}
// ---- the month: tap the days, say what it is. Answers wait on this phone, like the week's
let M = mem.get('phone-month', null), pickd = [], mwhat = '', mtime = null, mother = false, calTo = [];
const MSTEP = { grid: 1, time: 2, check: 3, done: 4 }, mhold = () => mem.set('phone-month', M), mname = m => un(m + '-01').toLocaleDateString('en-AU', { month: 'long' });
const mdate = k => day(k, { weekday: 'short', day: 'numeric' }), mbusy = () => tab === 'plan' && !!M && !M.paused;
const mgoing = () => { if (M && (M.m !== Plan.month(today()) || !Array.isArray(M.add))) { M = null; mhold(); } return M && M.step < MSTEP.done; };
const pic = n => ic(document.getElementById(n) ? n : 'calendar-days');
const mclear = () => { pickd = []; mwhat = ''; mtime = null; mother = false; if ($('pq')) $('pq').value = ''; };
const mgo = n => { M.step = n; delete M.paused; $('toast').hidden = true; mhold(); draw(true); scrollTo(0, 0); };
const mstart = () => { M = { m: Plan.month(today()), step: 1, add: [] }; if (D && D.step < 9) { D.paused = true; hold(); } mclear(); mgo(1); };
const monthDue = () => Plan.monthDue(today()) && !Plan.monthDone(R, Plan.month(today()));
// "23 and 24", or "23 to 26" for days in a row
const mdays = l => { const n = l.map(k => un(k).getDate()); return n.length < 3 ? n.join(' and ') : l.at(-1) === Plan.add(l[0], l.length - 1) ? `${n[0]} to ${n.at(-1)}` : `${n.slice(0, -1).join(', ')} and ${n.at(-1)}`; };
const mgrid = (sel, tap = true) => {
  const f = M.m + '-01', len = Plan.days(M.m), t = today();
  return `<div class="mo"><div class="mw" aria-hidden="true">${WD.map(i => `<span>${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i]}</span>`).join('')}</div><div class="mg">${'<i></i>'.repeat((un(f).getDay() + 6) % 7)}${len.map(k => {
    const l = [...M.add.filter(x => x.days.includes(k)).map(x => ({ t: x.t, i: x.i, s: GREEN })), ...events(k).map(z => ({ t: z.v.t, i: z.v.i, s: planned(z.v) ? GREEN : tint(duo(z.v.who)) }))], on = sel.includes(k);
    return `<button class="${on ? 'on' : ''}" ${tap ? `data-mday="${k}" aria-pressed="${on}"` : ''} ${k < t || !tap ? 'disabled' : ''} aria-label="${day(k)}${l.length ? ': ' + esc(l.map(x => x.t).join(', ')) : ''}"><b>${un(k).getDate()}</b><span>${l.slice(0, l.length > 2 ? 1 : 2).map(x => `<em style="${x.s}">${pic(x.i)}</em>`).join('')}${l.length > 2 ? `<small>+${l.length - 1}</small>` : ''}</span></button>`; }).join('')}</div></div>`;
};
const mrow = (x, i) => `<div class="row"><em class="pi" style="${GREEN}">${pic(x.i)}</em><span>${esc(x.t)}<small>${x.days.length > 1 ? mdays(x.days) : mdate(x.days[0])}, ${x.s === null ? 'all day' : fmt(x.s)}</small></span><button class="rm" data-mrm="${i}" aria-label="Remove ${esc(x.t)}">${ic('x')}</button></div>`;
const MQ = {
  1() {
    const has = pickd.flatMap(k => [...events(k).map(z => [k, z.v.t, span(z.v), z.v.i, planned(z.v) ? GREEN : tint(duo(z.v.who))]), ...M.add.filter(x => x.days.includes(k)).map(x => [k, x.t, 'New', x.i, GREEN])]), W = Plan.WHATS.find(w => w.n === mwhat);
    if (!pickd.length) return `<h1>${mname(M.m)}</h1><p class="say">${M.add.length ? 'Tap more days, or tap Next.' : 'What’s on your calendar is already here. Tap any days something’s happening.'}</p>${mgrid([])}<p class="say">Tap a day with a picture to see what it is.</p>`;
    return `<h1>What’s on ${mdays(pickd)} ${mname(M.m)}?</h1>${mgrid(pickd)}${has.length ? `<section class="card">${has.map(([k, t, s, i, c]) => `<div class="row"><em class="pi" style="${c}">${pic(i)}</em><span>${esc(t)}<small>${pickd.length > 1 ? `${mdate(k)}, ` : ''}${s}</small></span></div>`).join('')}</section>` : ''}<div class="chips">${Plan.WHATS.map(w => `<button class="${mwhat === w.n ? 'on' : ''}" data-mwhat="${w.n}" aria-pressed="${mwhat === w.n}">${ic(w.i)}${w.n}</button>`).join('')}</div><input id="pq" type="text" maxlength="60" autocomplete="off" autocapitalize="sentences" enterkeyhint="done" aria-label="Name" placeholder="${W ? W.ask : 'Or type what it is…'}">`;
  },
  2() {
    const x = M.now, T = [[null, 'All day', ''], [10, 'Morning', '10 am'], [12, 'Lunch', '12 pm'], [19, 'Dinner', '7 pm']], o = mother || !T.some(([h]) => h === mtime);
    return `<h1>What time?</h1><section class="card"><div class="row"><em class="pi" style="${GREEN}">${pic(x.i)}</em><span>${esc(x.t)}<small>${x.days.length > 1 ? `${mdays(x.days)} ${mname(M.m)}` : day(x.days[0])}</small></span></div></section><div class="g two tm">${T.map(([h, n, s]) => `<button class="p ${!o && mtime === h ? 'on' : ''}" data-mtime="${h ?? 'all'}" aria-pressed="${!o && mtime === h}"><span>${n}${s ? `<small>${s}</small>` : ''}</span></button>`).join('')}</div>${o ? `<label><small>Starts</small><input type="time" id="mtime" value="${clock(mtime ?? 10)}" required></label>` : '<button class="alt" data-mtime="x">Another time</button>'}`;
  },
  3() { return `<h1>Here’s your ${mname(M.m)}</h1>${mgrid([], false)}<section class="card">${M.add.map(mrow).join('') || '<p class="none">Nothing new to add.</p>'}</section>`; },
  4() {
    const w = Plan.week(today()), wk = Plan.done(R, w);
    return `<div class="tick">${ic('check')}</div><h1 class="mid">${live && !unsent.size ? `${mname(M.m)} is on the wall` : `${mname(M.m)} is saved`}</h1>${!live ? '<p class="say mid">It goes on the wall when this phone is back on the home wifi.</p>' : M.n && calTo.includes('steven') ? '<p class="say mid">It’ll be on your iPhone calendar in a minute too.</p>' : ''}${wk ? '' : `<section class="card"><header><h2>Next: the week</h2></header><p class="none">${day(w)} to ${day(Plan.add(w, 6))}<br>7 quick questions</p></section>`}`;
  }
};
const mpage = () => (M.step < 4 ? `<div class="tp"><button data-mback aria-label="Back">${ic('chevron-left')}</button><span></span><button data-mstop aria-label="Stop for now">${ic('x')}</button></div>` : '') + MQ[M.step]();
function mnav() {
  const two = (a, at, b, bt) => `<button class="alt wide" ${at}>${a}</button><button class="go" ${bt}>${b}</button>`;
  if (M.step === 1) return pickd.length ? two('Clear', 'data-mclear', 'Add it', 'data-madd') : M.add.length ? '<button class="go" data-mcheck>Next</button>' : two('Skip', 'data-mskip', 'Next', 'data-mcheck');
  if (M.step === 2) return '<button class="go" data-mtimeok>Add it</button>';
  if (M.step === 3) return two('Add more', 'data-mmore', 'Looks right', 'data-mdone');
  return Plan.done(R, Plan.week(today())) ? '<button class="go" data-mclose>Close</button>' : two('Later', 'data-mclose', 'Plan the week', 'data-mweek');
}
function madd() {
  const t = $('pq')?.value.trim() || ''; if (!t && !mwhat) { toast('Tap what it is, or type it'); return; }
  const w = Plan.WHATS.find(x => x.n === mwhat); M.now = { t: Plan.title(mwhat, t && cap(t)), i: w?.i || 'calendar-days', w: mwhat, days: [...pickd] };
  mtime = w?.s ?? null; mother = false;
  if (pickd.length > 1 && mtime === null) return mkeep(); // several days, like a trip, don't need a time
  mgo(MSTEP.time);
}
function mkeep() { const x = M.now; delete M.now; M.add.push({ ...x, s: mtime }); mclear(); mgo(1); toast(`${x.t} added`); }
function mfinish(skipped) { const ops = Plan.finishMonth(R, skipped ? { ...M, add: [] } : M, { today: today(), rid }); M.n = skipped ? 0 : M.add.length; if (ops.length) commit(ops); }
function weekStart() { if (going()) { delete D.paused; hold(); aim(); draw(true); scrollTo(0, 0); } else { D = Plan.begin(R, Plan.week(today())); step(1); } }
function monthTap(d) {
  if ('mstart' in d) { if (mgoing()) { if (M.step === 2 && !M.now) M.step = 1; mclear(); if (M.step === 2) mtime = Plan.WHATS.find(x => x.n === M.now.w)?.s ?? null; mgo(M.step); } else mstart(); }
  else if ('mfresh' in d) mstart();
  else if (!M) return false;
  else if (d.mday) { const i = pickd.indexOf(d.mday); i < 0 ? pickd.push(d.mday) : pickd.splice(i, 1); pickd.sort(); if (!pickd.length) mclear(); $('toast').hidden = true; draw(true); }
  else if (d.mwhat) { mwhat = mwhat === d.mwhat ? '' : d.mwhat; draw(true); }
  else if ('mclear' in d) { mclear(); draw(true); }
  else if ('madd' in d) madd();
  else if (d.mtime) { mother = d.mtime === 'x'; mtime = mother ? mtime ?? 10 : d.mtime === 'all' ? null : +d.mtime; draw(true); }
  else if ('mtimeok' in d) mkeep();
  else if ('mcheck' in d) mgo(MSTEP.check); else if ('mmore' in d) mgo(1);
  else if (d.mrm) { M.add.splice(+d.mrm, 1); mhold(); draw(true); }
  else if ('mdone' in d) { mfinish(); mgo(MSTEP.done); }
  else if ('mskip' in d) { mfinish(true); M = null; mhold(); draw(true); scrollTo(0, 0); }
  else if ('mback' in d) { if (M.step === 1 && pickd.length) { mclear(); draw(true); } else if (M.step === 1) { M.paused = true; mhold(); draw(true); } else if (M.step === 2) { const x = M.now; delete M.now; mgo(1); pickd = x.days; mwhat = x.w; draw(true); if (x.t !== x.w) $('pq').value = x.t; } else mgo(1); }
  else if ('mstop' in d) { mclear(); if (M.step === 2) { delete M.now; M.step = 1; } M.paused = true; mhold(); draw(true); scrollTo(0, 0); }
  else if ('mclose' in d) { M = null; mhold(); go('today'); }
  else if ('mweek' in d) { M = null; mhold(); weekStart(); }
  else return false; return true;
}
// The Plan tab when nothing is under way
function monthOffer() {
  const m = Plan.month(today()), on = mgoing(), due = monthDue(), d = un(today());
  if (!on && !due) return `<button class="alt padd" data-mstart>${ic('calendar-days')}${Plan.monthDone(R, m) ? `Add more to ${mname(m)}` : `Plan ${mname(m)}`}</button>`;
  return `<div class="hd"><b>${d.getDate()}</b><span>${day(today(), { weekday: 'long' })}<small>${d.toLocaleDateString('en-AU', { month: 'long' })}</small></span></div><h1 class="big">${on ? `Carry on with ${mname(m)}` : 'Let’s plan out our month'}</h1><p class="say">${on ? 'Your answers so far are saved.' : `${mname(m)} first, then the week. Stop any time, your answers are saved.`}</p><button class="go" data-mstart>${on ? 'Carry on' : 'Start'}</button>${on ? '<button class="alt" data-mfresh>Start again</button>' : ''}<button class="alt" data-pstart>${going() ? 'Carry on with the week' : 'Just plan the week'}</button>`;
}

// Sunday's nudge: the app opens on the plan until the week is done, or where you left off
function nudge() { if (opened === today()) return; opened = today(); const on = going(), mo = mgoing(); if (M?.step === 4) { M = null; mhold(); } if (tab !== 'add' && (mo && !M.paused || monthDue() || on && !D.paused || Plan.isSunday(today()) && !Plan.done(R, Plan.week(today())))) { tab = 'plan'; if (D) aim(); shown = ''; } }

// ---- workouts: the week, one day, then one move at a time. Same plan and rules as the wall
let gday = '', gmove = '', gend = 0, gtick, gopen = '', gview = '', galways = false, gheld = 0;
// Whose workouts these are. The phone remembers, and '' shows the cards. Until someone's picked, the Today page shows Tamara's
const wall1 = k => R[k]?.v, wall2 = () => Object.keys(R); let gwho = Workouts.PEOPLE.includes(mem.get('phone-gwho', '')) ? mem.get('phone-gwho', '') : '', gcards = !gwho, gme = Workouts.mine(wall1, wall2, gwho || 'tamara'), gevery = false;
const wget = k => gme.get(k), wkeys = () => gme.keys(), wapply = (ops, say) => { if (ops?.length) change(gme.ops(ops).map(([k, v]) => [k, v && { o: 0, v }]), say); };
const GT = { pink: ['#f0c6bd', '#5a2820'], blue: ['#c4d8ea', '#1f3d5a'], green: ['#c6ddc8', '#1f4430'], yellow: ['#f4e2ae', '#4a3a10'], grey: ['#ebe6da', '#4d5557'] }, gtint = c => `--c:${GT[c][0]};--t:${GT[c][1]}`, glook = id => gtint(Workouts.LOOK[id][0]);
const gseen = () => gme.own ? 'phone-wseen' : 'phone-wseen-' + gme.who, sentNew = () => { const s = wget('m/wsent')?.v; return !!s && s > mem.get(gseen(), ''); };
const grest = () => { clearInterval(gtick); gtick = setInterval(() => { const l = Math.ceil((gend - Date.now()) / 1000), b = $('grest'); if (l <= 0) { gend = 0; clearInterval(gtick); if (b) draw(true); } else if (b) b.textContent = gclock(l); }, 250); }, gclock = l => `${Math.floor(l / 60)}:${String(l % 60).padStart(2, 0)}`;
const gback = (label, to = '') => `<div class="tp"><button data-gback="${to}" aria-label="Back">${ic('chevron-left')}</button><span>${esc(label)}</span></div>`;
// A card for each person, with what they have on today
const gymWho = t => `<h1>Who’s working out?</h1>${Workouts.PEOPLE.map(w => { const m = Workouts.mine(wall1, wall2, w), n = esc(Workouts.of(m.get, Workouts.on(m.get, t), t).n); return `<button class="gwho" style="${tint(w)}" data-gwho="${w}"><i>${WHO[w][0][0]}</i><span>${WHO[w][0]}<small>${m.none() ? 'No plan yet' : m.blank(t) ? 'Nothing planned today' : `${Workouts.log(m.get, t)?.f ? 'Done today' : 'Today'}: ${n}`}</small></span>${ic('chevron-right')}</button>`; }).join('')}`;
// Which session is on a day
function gymPick() {
  const id = Workouts.on(wget, gday), none = gme.blank(gday), D = day(gday, { weekday: 'long' });
  return gback('Workouts') + `<h1>Pick for ${gday === add(today(), 1) ? 'tomorrow' : D}</h1><p class="say">${none ? '' : `${esc(Workouts.of(wget, id, gday).n)} is planned. `}A change shows on the kitchen screen and on everyone’s Today page.</p><div class="g two">${[[false, 'Just this day'], [true, `Every ${D}`]].map(([v, n]) => `<button class="p ${gevery === v ? 'on' : ''}" data-gevery="${v ? 1 : ''}" aria-pressed="${gevery === v}">${n}</button>`).join('')}</div>
    <section class="card">${Workouts.IDS.map(i => `<button class="row" data-gput="${i}" aria-pressed="${i === id && !none}"><span>${esc(Workouts.of(wget, i, gday).n)}${i === id && !none ? '<small>On this day now</small>' : ''}</span>${ic(i === id && !none ? 'check' : 'plus')}</button>`).join('')}</section>`;
}
function gymPage() {
  const t = today(), tom = add(t, 1); if (![...Workouts.week(t), ...Workouts.week(tom)].includes(gday)) { gday = t; gmove = gview = ''; } const days = Workouts.week(gday);
  if (gcards) return gymWho(t);
  if (gview === 'pick') return gymPick();
  if (gview === 'check') return gymCheck(t);
  const all = Workouts.items(wget, gday), e = gmove && all.find(e => e.n === gmove); if (!e) gmove = ''; else return gview === 'swap' && e.at !== undefined ? gymSwap(e) : gymMove(e, all);
  const id = Workouts.on(wget, gday), w = Workouts.of(wget, id, gday), l = Workouts.log(wget, gday), ses = Workouts.session(id), ph = ses ? Workouts.phases(wget, gday) : [], nx = ses && Workouts.next(wget, gday), [n, N] = Workouts.count(wget, t), len = Workouts.length(wget, gday), b = Workouts.body(wget, gday), tk = Workouts.ticks(wget, gday);
  const here = ph.find(p => p.x.some(e => e.n === nx?.n))?.id, open = gopen || here, part = p => { const d = p.x.every(e => Workouts.over(wget, gday, e)), o = open === p.id;
    return `<section class="ph ${d ? 'd' : ''} ${p.id === here && !l?.f ? 'cur' : ''}" style="${gtint(p.c)}"><button data-gph="${p.id}" aria-expanded="${o}"><i>${d ? ic('check') : ph.indexOf(p) + 1}</i><span><b>${esc(p.n)}</b><small>${esc(o ? p.how : p.x.map(e => e.w ? e.w.map(x => x[0]).join(', ') : e.n).join(', '))}</small></span><em>${p.m} min</em></button>${o ? p.x.map(gymRow).join('') : ''}</section>`; };
  const none = gme.blank(gday), pick = l?.f ? '' : `<button class="${none ? 'go' : 'alt'}" data-gpick>${none ? 'Pick a session' : 'Change this day'}</button>`;
  return `<div class="ghd"><h1>${WHO[gwho][0]}</h1><button class="alt" data-gpeople>Change person</button></div>${Workouts.log(wget, tom)?.f ? '' : `<button class="alt" data-gtom>${days.includes(t) ? `Change tomorrow${gme.blank(tom) ? '' : `: ${esc(Workouts.of(wget, Workouts.on(wget, tom), tom).n)}`}` : 'Back to today'}</button>`}${sentNew() ? `<button class="sent" data-gseen>${ic('check')}<span>Your week is ready<small>${N} sessions, sent from the wall</small></span></button>` : ''}${Workouts.checkDue(wget, wkeys(), t) ? `<button class="sent" data-gcheck>${ic('list')}<span>Weekly check-in<small>See what changes ${un(t).getDay() ? 'this' : 'next'} week</small></span></button>` : ''}
    <div class="gw">${days.map(d => { const i = Workouts.on(wget, d), f = Workouts.log(wget, d)?.f; return `<button class="${d === gday ? 'on' : ''}" style="${glook(i)}" data-gday="${d}" aria-pressed="${d === gday}" aria-label="${day(d)}, ${gme.blank(d) ? 'empty' : esc(Workouts.of(wget, i, d).n)}${f ? ', done' : ''}"><small>${day(d, { weekday: 'short' })}</small><b>${f ? ic('check') : un(d).getDate()}</b></button>`; }).join('')}</div>
    <section class="card gh" style="${glook(id)}"><h2>${none ? 'Nothing planned' : esc(w.n)}</h2><p>${gday === t ? 'Today' : day(gday, { weekday: 'long' })}${Workouts.wasOn(wget, gday) ? `, was ${esc(Workouts.of(wget, Workouts.wasOn(wget, gday), gday).n)}` : ''}${l?.f ? ', done' : ses ? `, about ${Workouts.mins(wget, gday)} min` : ''}</p></section>
    ${gday > t ? '' : `<div class="did"><label><small>Weight, kg</small><input type="text" inputmode="decimal" data-gkg maxlength="6" autocomplete="off" enterkeyhint="done" placeholder="Add" value="${b.kg ?? ''}"></label>${[['g', 'Gym'], ['w', 'Walk'], ['p', 'Pilates']].map(([f, n]) => `<button data-gdid="${f}" aria-pressed="${tk[f]}" class="${tk[f] ? 'on' : ''}">${n}</button>`).join('')}</div>`}
    ${ses && !l?.f && !Workouts.OLD.includes(id) ? `<div class="g">${[20, 45, 60].map(m => `<button class="p ${len === m ? 'on' : ''}" data-glen="${m}" aria-pressed="${len === m}">${m === 20 ? 'Short' : m === 45 ? '45 min' : 'Up to 60'}</button>`).join('')}</div>` : ''}`
    + (ses ? ph.map(part).join('') : all.length ? `<section class="card">${all.map(gymRow).join('')}</section>` : none ? '' : '<p class="say">Nothing to do today.</p>') + (ses ? '' : pick)
    + (ses && nx && !l?.f ? `<button class="go pin" data-gopen="${esc(nx.n)}">${Object.keys(l?.x || {}).length ? 'Carry on' : 'Start'}</button>` : '')
    + (id === '3' || id === 'spare' ? card('Reformer safety', Workouts.SAFE.map(x => `<p class="gsafe">${x}</p>`).join('')) : '')
    + (id === 'rest' ? '' : `<button class="${ses && !l?.f && nx ? 'alt' : 'go'}" data-gdone>${l?.f ? 'Not done yet' : 'All done'}</button>`)
    + (ses && !l?.f && !Workouts.OLD.includes(id) ? '<button class="alt" data-gmix>Bored? Give me a fresh mix</button>' : '')
    + (id === 'rest' ? '' : sendBtn('workout')) + (ses ? pick : '') + `<button class="alt" data-gcheck>Progress and check-in</button>${ses ? '<button class="alt" data-gcopy>Copy the list for Notes</button>' : ''}${N ? `<p class="say">${n} of ${N} sessions done this week.</p>` : ''}`;
}
const gymRow = e => { const d = Workouts.did(wget, gday, e), z = Workouts.skipped(wget, gday, e), c = Workouts.sets(wget, gday, e), a = Workouts.aim(wget, wkeys(), gday, e); return `<div class="row gm ${d ? 'd' : ''}"><button data-gtick="${esc(e.n)}" aria-pressed="${d}" aria-label="${esc(e.n)}, done"><i>${d ? ic('check') : c || ''}</i></button><button data-gopen="${esc(e.n)}"><span>${e.w ? e.w.map(([n, t]) => `${esc(n)}, ${esc(t)}`).join('<br>') : esc(e.n)}<small>${esc([z ? 'Skipped' : '', Workouts.say(e), a.kg && `${a.kg} kg`].filter(Boolean).join(', '))}</small></span>${ic('chevron-right')}</button></div>`; };
function gymMove(e, all) {
  const n = Workouts.sets(wget, gday, e), i = all.indexOf(e), p = Workouts.phases(wget, gday).find(p => p.x.some(x => x.n === e.n)), kg = Workouts.unit(e.n), lifts = 'maf'.includes(e.g) && Workouts.session(Workouts.on(wget, gday)), cnt = lifts && Workouts.counts(e), a = Workouts.aim(wget, wkeys(), gday, e), v = Workouts.shown(wget, wkeys(), gday, e), s = Workouts.next(wget, gday), z = Workouts.skipped(wget, gday, e), after = all[i + 1], shut = Workouts.log(wget, gday)?.f;
  const low = cnt && v.slice(0, n).some(x => x.r < e.r), ses = Workouts.session(Workouts.on(wget, gday)), word = /sec/.test(e.u || '') ? 'sec' : 'reps';
  return gback(ses ? `${p.n}, ${p.x.findIndex(x => x.n === e.n) + 1} of ${p.x.length}` : 'Back') + `<h1>${esc(e.n)}</h1><p class="say">${esc(Workouts.say(e))}${e.b ? `${Workouts.say(e) ? ', ' : ''}one set each round` : ''}${e.h ? `<br><b>${esc(Workouts.SPRING[e.h] || e.h)}</b>` : ''}${Workouts.CUE[e.n] ? `<br>${esc(Workouts.CUE[e.n])}` : ''}${a.was ? `<br>${esc(a.was)}` : ''}${a.say ? `<br><b>${esc(a.say)}</b>` : ''}</p>`
    + (e.w ? `<section class="card">${e.w.map(([a, b]) => `<div class="row"><span>${esc(a)}</span><b class="due">${esc(b)}</b></div>`).join('')}</section>` : '')
    + v.map((x, s) => { const box = (f, val, label, lab) => `<label class="${f === 'r' && s < n && x.r < e.r ? 'low' : ''}"><input type="text" inputmode="${label === 'Springs' ? 'text' : 'decimal'}" data-g${f}="${s}" maxlength="12" autocomplete="off" enterkeyhint="done" aria-label="${lab}, set ${s + 1}" value="${esc(val)}" placeholder="–"><small>${label}</small></label>`;
      return `<div class="gs ${s < n ? 'd' : ''} ${lifts && kg && cnt ? '' : 'one'}"><b>${e.s > 1 ? `${e.u === 'rounds' ? 'Round' : 'Set'} ${s + 1}` : 'Done'}</b>${lifts && kg ? box('kg', x.kg, kg, kg === 'kg' ? 'Weight' : kg) : ''}${cnt ? box('r', x.r, word, 'Reps') : ''}${lifts && (kg || cnt) ? '' : '<span></span>'}<button data-gset="${s}" aria-pressed="${s < n}" aria-label="Set ${s + 1} done"><i>${s < n ? ic('check') : ''}</i></button></div>${s === 0 && lifts && e.s > 1 && (kg || cnt) && n < e.s ? `<button class="gcp" data-gcopyset>Copy set 1 to ${e.s === 2 ? 'set 2' : e.s === 3 ? 'sets 2 and 3' : 'the rest'}</button>` : ''}`; }).join('')
    + (gend > Date.now() ? `<div class="grest"><small>Rest</small><b id="grest">${gclock(Math.ceil((gend - Date.now()) / 1000))}</b></div>` : '')
    + (low && n >= e.s ? '<p class="gnote">Not all the reps this time, so next time stays at this weight. That’s fine.</p>' : '')
    + (!ses ? '' : shut || !s ? '<button class="go" data-gback="">Back to the list</button>' : s.n !== e.n ? `<button class="go" data-gopen="${esc(s.n)}">Next: ${esc(s.n)}${s.b ? `, round ${s.set}` : ''}</button>` : '')
    + (ses && e.at !== undefined ? `<div class="g two"><button class="alt" data-gswap>Swap move</button><button class="alt" data-gskip>${z ? 'Don’t skip' : 'Skip'}</button></div>` : '');
}
function gymSwap(e) {
  return gback(e.n, 'move') + `<h1>Swap for</h1><p class="say">Same muscles. Cable moves come first.</p><div class="g two">${[[false, 'Just today'], [true, 'From now on']].map(([v, n]) => `<button class="p ${galways === v ? 'on' : ''}" data-galways="${v ? 1 : ''}" aria-pressed="${galways === v}">${n}</button>`).join('')}</div>
    <section class="card">${[...(e.o ? [e.o] : []), ...Workouts.options(wget, gday, e.n).filter(n => n !== e.o)].map(n => `<button class="row" data-gto="${esc(n)}"><span>${esc(n)}<small>${n === e.o ? 'What it was' : esc(Workouts.about(n))}</small></span>${ic('chevron-right')}</button>`).join('')}</section>
    <h2>Or type your own</h2><div class="quick"><input id="gq" type="text" maxlength="60" autocomplete="off" autocapitalize="sentences" enterkeyhint="done" aria-label="Your own exercise" placeholder="Any exercise…"><button class="go" data-gown aria-label="Use it">${ic('check')}</button></div>`;
}
// Weight, measurements, and what changes in the week ahead
function gymCheck(t) {
  const w = Workouts.checkWeek(t), av = Workouts.averages(wget, t), got = av.filter(a => a.kg), ms = Workouts.measured(wget, wkeys(), t), was = ms.filter(m => m.d < t), due = Workouts.measureDue(wget, wkeys(), t), { rows, news } = Workouts.review(wget, wkeys(), w), [n, N] = Workouts.count(wget, un(t).getDay() ? add(w, -1) : t), next = un(t).getDay() ? 'This week' : 'Next week';
  const lo = Math.min(...got.map(a => a.kg)), hi = Math.max(...got.map(a => a.kg)), mid = (lo + hi) / 2, half = Math.max(1, (hi - lo) / 2), pts = av.map((a, i) => a.kg && [24 + i * 40, 60 - (a.kg - mid) / half * 32, a.kg]).filter(Boolean), diff = got.length > 1 ? Math.round((got.at(-1).kg - got[0].kg) * 10) / 10 : 0;
  const chart = got.length < 2 ? `<p class="none">${got.length ? `This week’s average is ${got[0].kg} kg. The line starts after a second week.` : 'Add your weight on the Workouts page a few mornings a week, and the trend shows here.'}</p>` : `<svg viewBox="0 0 328 124" class="gln" role="img" aria-label="Weekly average weight, from ${got[0].kg} to ${got.at(-1).kg} kilos"><path d="M8 104H320" stroke="#1f2a2c22" stroke-width="2"/><polyline points="${pts.map(p => p.slice(0, 2).join()).join(' ')}" fill="none" stroke="#1c62b8" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>${pts.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i === pts.length - 1 ? 7 : 4}" fill="#1c62b8"/>`).join('')}${[pts[0], pts.at(-1)].map(([x, y, k]) => `<text x="${x}" y="${y - 13}" text-anchor="middle" class="v">${k}</text>`).join('')}<text x="8" y="121">${day(av.find(a => a.kg).w, { day: 'numeric', month: 'short' })}</text><text x="320" y="121" text-anchor="end">This week</text></svg><p class="none">${diff ? `${diff < 0 ? 'Down' : 'Up'} ${Math.abs(diff)} kg since ${day(got[0].w, { day: 'numeric', month: 'short' })}.` : 'Steady.'}</p>`;
  return gback('Workouts') + `<h1>Your check-in</h1><p class="say">${n} of ${N} sessions done ${un(t).getDay() ? 'last' : 'this'} week.</p>` + card('Weight, weekly average', chart)
    + card(due ? 'Measurements are due' : 'Measurements', `<div class="gms">${Workouts.PARTS.map(([f, l]) => { const p = was.filter(m => m[f]).at(-1), v = wget('wm/' + t)?.[f]; return `<label><small>${l}</small><input type="text" inputmode="decimal" data-gm="${f}" maxlength="6" autocomplete="off" enterkeyhint="done" placeholder="cm" value="${v ?? ''}"><small>${p ? v ? `${v - p[f] > 0 ? '+' : ''}${Math.round((v - p[f]) * 10) / 10} cm` : `Was ${p[f]}` : ''}</small></label>`; }).join('')}</div><p class="none">Every 4 weeks is enough.${was.length ? ` Last done ${day(was.at(-1).d, { day: 'numeric', month: 'short' })}.` : ''}</p>`)
    + card(`${next}’s weights`, rows.slice(0, 8).map(r => `<div class="row"><span>${esc(r.n)}<small>${esc(r.say)}</small></span>${r.up ? `<b class="due ${r.up > 0 ? 'gup' : ''}">${r.up > 0 ? 'Up' : 'Down'}</b>` : ''}</div>`).join(''), 'Log weights and reps this week, and the changes show here.')
    + (news.length ? card(`New ${next.toLowerCase()}`, `<p class="none">${esc(news.slice(0, 8).join(', '))}</p>`) : '') + '<button class="go" data-gok>Looks good</button>';
}
// The page is on plain http at home, where Safari only allows the older way to copy
const shopWords = () => listed('shop').filter(z => !z.v.a[2]).map(z => z.v.a[0]).join('\n');
function gcopy(words = Workouts.words(wget, gday)) { const a = document.createElement('textarea'); a.value = words; a.readOnly = true; a.style.cssText = 'position:fixed;top:0;opacity:0;font-size:16px'; document.body.append(a); a.select(); a.setSelectionRange(0, a.value.length); let ok = false; try { ok = document.execCommand('copy'); } catch { /* not allowed */ } a.remove(); toast(ok ? 'Copied. Paste it into Notes' : 'Couldn’t copy on this phone'); }
function gymTap(d) {
  const top = () => { draw(true); scrollTo(0, 0); }, n = gmove;
  if (d.gwho || 'gpeople' in d) $('toast').hidden = true;
  if (d.gwho) { gwho = d.gwho; mem.set('phone-gwho', gwho); gme = Workouts.mine(wall1, wall2, gwho); gcards = false; gday = today(); gmove = gview = gopen = ''; gend = 0; top(); }
  else if ('gpeople' in d) { gcards = true; gmove = gview = ''; gend = 0; top(); }
  else if ('gtom' in d) { const t = today(); if (Workouts.week(gday).includes(t)) { gday = add(t, 1); gview = 'pick'; gevery = false; } else gday = t; gmove = gopen = ''; top(); }
  else if ('gpick' in d) { gview = 'pick'; gevery = false; top(); }
  else if ('gevery' in d) { gevery = !!d.gevery; draw(true); }
  else if (d.gput) { const D = day(gday, { weekday: 'long' }), ops = gme.put(gday, d.gput, gevery, today()); gview = gopen = ''; wapply(ops, `${D} is ${Workouts.of(wget, d.gput, gday).n}${gevery ? ', every week' : ''}`); top(); }
  else if (d.gday) { gday = d.gday; gmove = gview = gopen = ''; draw(true); }
  else if (d.gopen) { if (d.gopen !== gmove && gend < Date.now()) gend = 0; gmove = d.gopen; gview = gopen = ''; top(); }
  else if ('gback' in d) { if (d.gback !== 'move') { gmove = ''; gend = 0; } gview = ''; top(); }
  else if (d.gph) { const here = document.querySelector(`[data-gph="${d.gph}"]`)?.getAttribute('aria-expanded') === 'true'; gopen = here ? '-' : d.gph; draw(true); }
  else if (d.gtick) wapply(Workouts.tick(wget, gday, d.gtick));
  else if (d.gset) { const s = +d.gset, e = Workouts.items(wget, gday).find(e => e.n === n); if (!e) return true; const on = s >= Workouts.sets(wget, gday, e), r = on && Workouts.steps(wget, gday).find(x => x.n === n && x.set === s + 1)?.rest; gend = r ? Date.now() + r * 1000 : 0; wapply(Workouts.done(wget, wkeys(), gday, n, s)); if (gend) grest(); draw(true); }
  else if ('gcopyset' in d) { wapply(Workouts.copy(wget, wkeys(), gday, n)); draw(true); }
  else if ('gswap' in d) { gview = 'swap'; galways = false; top(); }
  else if ('galways' in d) { galways = !!d.galways; draw(true); }
  else if (d.gto) gswap(d.gto);
  else if ('gown' in d) { const t = $('gq').value.trim(); t ? gswap(cap(t)) : $('gq').focus(); }
  else if ('gskip' in d) { const e = Workouts.items(wget, gday).find(e => e.n === n), was = e && Workouts.skipped(wget, gday, e); wapply(Workouts.skip(wget, gday, n)); if (!was) { gmove = Workouts.next(wget, gday)?.n || ''; gend = 0; } top(); }
  else if ('gmix' in d) { const o = Workouts.mix(wget, gday); if (o.length) wapply(o, 'Here’s a fresh mix'); else toast('Everything’s already started'); gopen = ''; draw(true); }
  else if (d.glen) { wapply(Workouts.setLength(wget, gday, +d.glen)); gopen = ''; draw(true); }
  else if (d.gdid) wapply(Workouts.toggle(wget, gday, d.gdid));
  else if ('gcheck' in d) { gview = 'check'; gmove = ''; top(); }
  else if ('gok' in d) { gview = ''; wapply([['m/wcheck', { v: Workouts.checkWeek(today()) }]]); top(); }
  else if ('gdone' in d) { const f = Workouts.log(wget, gday)?.f; wapply(Workouts.finish(wget, gday), f ? null : `${Workouts.of(wget, Workouts.on(wget, gday), gday).n}, done`); }
  else if ('gseen' in d) { mem.set(gseen(), wget('m/wsent')?.v || ''); draw(true); }
  else if ('gcopy' in d) gcopy();
  else return false; return true;
}
function gswap(to) {
  const ops = Workouts.swap(wget, gday, gmove, to, galways); if (!ops.length) return toast('That one’s already in this session');
  gmove = Workouts.MOVES[to] ? to : Object.keys(Workouts.MOVES).find(m => m.toLowerCase() === to.toLowerCase()) || to; gview = ''; gend = 0; wapply(ops, `${gmove} it is${galways ? ', from now on' : ''}`); draw(true); scrollTo(0, 0);
}
// Numbers typed into the workout boxes. Returns true if it was one of them
function gymType(i) {
  const d = i.dataset, v = i.value, later = () => setTimeout(() => { if (!gtyping()) draw(true); }, 400), bad = m => { toast(m); later(); return true; }; let o;
  if ('gkg' in d && d.gkg === '') { o = Workouts.weigh(wget, gday, v); if (!o) return bad('That weight doesn’t look right'); }
  else if (d.gkg) o = Workouts.lift(wget, gday, gmove, +d.gkg, v); else if (d.gr) o = Workouts.reps(wget, gday, gmove, +d.gr, v);
  else if (d.gm) { o = Workouts.measure(wget, today(), d.gm, v); if (!o) return bad('That measurement doesn’t look right'); } else return false;
  // Leaving a box by tapping a button: the page keeps still for a moment, or the tap would miss
  gheld = Date.now() + 350; wapply(o); later(); return true;
}
const gtyping = () => { const a = document.activeElement; return a?.matches?.('[data-gkg],[data-gr],[data-gm],#gq'); };

// The cards on Today: their order, and the ones switched off. Kept on this phone only, so everyone can have their own
const TC = { ev: 'On today', gym: 'Workout', tmr: 'Tomorrow', rt: 'Chores today', din: 'Dinner tonight', house: 'House', lun: 'Lunch today', dont: 'To do', soon: 'Next 7 days' }, IN_HA = window !== window.top;
if (IN_HA) document.body.classList.add('inha');
// Home Assistant shows a Menu strip above this page until it hears there's a Devices button here
const toHA = m => { if (IN_HA) parent.postMessage('family:' + m, '*'); };
let arr = false, adrag = false, alog = [], acol = '', TL = mem.get('phone-cards', null);
const tlist = () => { const o = Array.isArray(TL?.o) ? TL.o.filter((k, i, l) => TC[k] && l.indexOf(k) === i) : [], all = Object.keys(TC); all.forEach((k, i) => { if (!o.includes(k)) o.splice(all.slice(0, i).reduce((a, p) => Math.max(a, o.indexOf(p) + 1), 0), 0, k); }); return { o, h: Array.isArray(TL?.h) ? TL.h.filter(k => TC[k]) : [], c: Shades.phone(TL?.c) }; };
const tset = v => { const was = tlist(); alog.push(was); TL = { c: was.c, ...v }; mem.set('phone-cards', TL); draw(true); };
const arrange = () => { const { o, h, c } = tlist(); return `<div class="hd ah"><span>Edit Today<small>Drag the dots to move</small></span><button data-arr>${ic('check')}Done</button></div><div class="al">${o.map(k => `<div class="ar ${h.includes(k) ? 'off' : ''}" data-ak="${k}"><em>${ic('grip-vertical')}</em><span>${TC[k]}</span><button class="ap sh-${c[k]}" data-acol="${k}" aria-expanded="${acol === k}" aria-label="Colour of ${TC[k]}"><u></u></button><button data-eye="${k}" aria-pressed="${!h.includes(k)}" aria-label="Show ${TC[k]}">${ic(h.includes(k) ? 'eye-off' : 'eye')}</button></div>${acol === k ? `<div class="ah2">${Object.entries(Shades.NAMES).map(([s, n]) => `<button class="sh-${s}" data-ahue="${s}" aria-pressed="${s === c[k]}"><u>${s === c[k] ? ic('check') : ''}</u>${n}</button>`).join('')}</div>` : ''}`).join('')}</div><div class="g two"><button class="alt" data-aundo ${alog.length ? '' : 'disabled'}>Undo</button><button class="alt" data-astd>Reset</button></div>${IN_HA ? '<a class="alt" href="/?wall&edit">Edit the kitchen screen</a>' : ''}`; };
function arrTap(d) {
  if ('devices' in d) { toHA('devices'); return true; }
  if ('arr' in d) { arr = !arr; alog = []; acol = ''; draw(true); scrollTo(0, 0); return true; }
  if (d.acol) { acol = acol === d.acol ? '' : d.acol; draw(true); return true; }
  if (d.ahue) { const v = tlist(); if (v.c[acol] !== d.ahue) tset({ ...v, c: { ...v.c, [acol]: d.ahue } }); return true; }
  if (d.eye) { const { o, h } = tlist(); tset({ o, h: h.includes(d.eye) ? h.filter(k => k !== d.eye) : [...h, d.eye] }); return true; }
  if ('aundo' in d) { const v = alog.pop(); if (v) { TL = v; mem.set('phone-cards', TL); draw(true); } return true; }
  if ('astd' in d) { tset({ o: Object.keys(TC), h: [], c: { ...Shades.PHONE } }); return true; }
}
document.addEventListener('pointerdown', e => {
  const row = e.target.closest('.ar em')?.parentNode; if (!row || adrag) return;
  if (acol) { acol = ''; row.parentNode.querySelector('.ah2')?.remove(); }
  const l = [...row.parentNode.children], from = l.indexOf(row), H = row.offsetHeight + 8, y0 = e.clientY, id = e.pointerId; let to = from; adrag = true; row.setPointerCapture(id); row.classList.add('up');
  row.onpointermove = q => { if (q.pointerId !== id) return; const y = Math.max(-from * H, Math.min((l.length - 1 - from) * H, q.clientY - y0)); to = from + Math.round(y / H); row.style.transform = `translateY(${y}px)`; l.forEach((x, i) => { if (x !== row) x.style.transform = i > from && i <= to ? `translateY(${-H}px)` : i < from && i >= to ? `translateY(${H}px)` : ''; }); };
  row.onpointerup = row.onpointercancel = q => { if (q.pointerId !== id) return; adrag = false; row.onpointermove = row.onpointerup = row.onpointercancel = null; if (q.type === 'pointercancel' || to === from) return draw(true); const v = tlist(); v.o.splice(to, 0, v.o.splice(from, 1)[0]); tset(v); };
});
// Steven's and Tamara's workouts tomorrow, with any change, and tomorrow's chores
const pair = k => ['steven', 'tamara'].map(w => { const m = Workouts.mine(wall1, wall2, w), n = i => Workouts.of(m.get, i, k).n, o = Workouts.wasOn(m.get, k); return { w, n: m.blank(k) ? '' : n(Workouts.on(m.get, k)), was: o && n(o) }; });
const tomorrow = k => card('Tomorrow', pair(k).filter(x => x.n).map(x => `<div class="row ${x.was ? 'nw' : ''}">${badge(x.w)}<span>${esc(x.n)}${x.was ? `<small>Changed, was ${esc(x.was)}</small>` : ''}</span></div>`).join('') + cwork(Chores.mon(k)).filter(z => z.day === k && !z.done).map(z => `<div class="row">${z.q.who === 'family' ? '<b class="w any">Any</b>' : badge(z.q.who)}<span>${esc(z.q.n)}</span></div>`).join(''), 'Nothing planned.');
// ---- the house: aircons, TVs and the vacuum, with the same buttons and the same patience as the wall (steady.js)
let HA = { ok: false, e: {} }; const hwait = new Map(), hdom = id => id.split('.')[0], hgone = c => ['unavailable', 'unknown', 'gone'].includes(c.s);
const hsig = c => JSON.stringify(c && { ...c, a: { ...c.a, watts: 0, kwh: 0, outside: 0, current_temperature: 0 } });
function houseNews(d) {
  for (const [id, w] of hwait) if (d.e[id] && Steady.answered(w.act, w.s, d.e[id].s, hsig(d.e[id]) !== w.was)) { clearTimeout(w.t); hwait.delete(id); }
  HA = d; if (loaded && tab === 'today' && !arr) draw();
}
const hlist = () => Object.values(HA.e || {}).filter(c => ['climate', 'vacuum'].includes(hdom(c.id)) || hdom(c.id) === 'media_player' && c.a?.device_class === 'tv').sort((a, b) => hdom(a.id).localeCompare(hdom(b.id)) || a.n.localeCompare(b.n));
const hname = c => c.n.replace(/ air conditioner$/i, ' aircon');
function houseRow(c) {
  const k = hdom(c.id), a = c.a || {}, s = c.s, w = hwait.get(c.id), on = !['off', 'standby'].includes(s), B = (act, t, v = '', x = '', l = '') => `<button class="hs ${x}" data-hs="${esc(c.id)}|${act}|${v}" ${w ? 'disabled' : ''} ${l ? `aria-label="${l}"` : ''}>${t}</button>`;
  if (hgone(c)) return `<div class="row hr"><span>${esc(hname(c))}<small>Not answering</small></span></div>`;
  const MODE = { cool: 'Cooling', heat: 'Heating', dry: 'Drying', fan_only: 'Fan only' }, VAC = { docked: 'On its dock', cleaning: 'Cleaning', paused: 'Paused', returning: 'Heading home', idle: 'Stopped', error: 'Needs a hand' };
  const say = w ? Steady.DOING[w.act] || 'Changing…' : k === 'climate' ? [on ? MODE[s] || 'Auto' : 'Off', a.current_temperature != null ? `${a.current_temperature}° in the room` : ''].filter(Boolean).join(', ') : k === 'vacuum' ? VAC[s] || cap(s) : on ? a.media_title || 'On' : 'Off';
  const p = a.target_temp_step || 1, t = a.temperature, set = d => Math.min(a.max_temp ?? 30, Math.max(a.min_temp ?? 16, t + d));
  const btn = k === 'vacuum' ? s === 'cleaning' ? B('dock', 'Send home') : s === 'returning' ? '' : B('start', 'Start') : B(on ? 'off' : 'on', on ? 'Turn off' : 'Turn on', '', on ? 'lit' : '');
  return `<div class="row hr"><span>${esc(hname(c))}<small>${esc(say)}</small></span>${btn}</div>${k === 'climate' && on && t != null ? `<div class="hst">${B('temp', ic('minus'), set(-p), '', 'Cooler')}<b>${t}°</b>${B('temp', ic('plus'), set(p), '', 'Warmer')}</div>` : ''}`;
}
const houseCard = () => !HA.set ? '' : card('House', HA.ok ? hlist().map(houseRow).join('') : '', HA.ok ? 'Nothing to control yet.' : 'Can’t reach Home Assistant right now.');
async function houseTap(v) {
  const [id, act, x] = v.split('|'), c = HA.e[id]; if (!c || hwait.has(id)) return;
  const me = { act, s: c.s, was: hsig(c) }, no = () => { if (hwait.get(id) !== me) return; clearTimeout(me.t); hwait.delete(id); draw(true); toast(`${hname(c)} didn’t respond. Try again`); };
  me.t = setTimeout(no, Steady.patience(act, hdom(id))); hwait.set(id, me); draw(true);
  try { const r = await fetch('/api/home', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Wall': '1' }, body: JSON.stringify({ id, do: act, ...(x === '' ? {} : { v: +x }) }), signal: AbortSignal.timeout(35000) }); if (!r.ok) throw 0; } catch { no(); }
}
const PAGE = {
  plan: planPage, gym: gymPage,
  today() {
    if (arr) return arrange();
    const t = today(), d = un(t), chores = cdue(cwork(Chores.mon(t)), t, t), todo = listed('dont').filter(z => !HO.was(z.k, z.v.a[2]));
    const soon = [1, 2, 3, 4, 5, 6, 7].map(n => add(t, n)).map(k => [k, events(k)]).filter(([, l]) => l.length);
    const T = {
      ev: card('On today', events(t).map(eventRow).join(''), 'Nothing on today.'),
      gym: (Workouts.session(Workouts.on(wget, t)) ? card('Workout', `<button class="row" data-tab="gym"><span>${esc(Workouts.of(wget, Workouts.on(wget, t), t).n)}<small>${Workouts.log(wget, t)?.f ? 'Done' : `About ${Workouts.mins(wget, t)} min`}</small></span>${ic('chevron-right')}</button>`) : ''),
      tmr: tomorrow(add(t, 1)),
      rt: (chores.some(z => !HO.was(z.k, z.done)) ? card('Chores today', chores.map(choreRow).join('')) : ''),
      din: card('Dinner tonight', items('wk').filter(z => z.v.k === t).map(meal).join(''), 'No ideas yet.'),
      house: houseCard(),
      lun: (R['lu/' + t] ? card('Lunch today', `<p class="none">${esc(R['lu/' + t].v.t)}</p>`) : ''),
      dont: (todo.length ? card('To do', todo.map(z => check(z, '', z.v.a[1])).join('')) : ''),
      soon: card('Next 7 days', soon.map(([k, l]) => `<p class="day">${day(k)}</p>${l.map(eventRow).join('')}`).join(''), 'Nothing coming up.'),
    };
    return `<div class="hd"><b>${d.getDate()}</b><span>${day(t, { weekday: 'long' })}<small>${d.toLocaleDateString('en-AU', { month: 'long' })}</small></span><button data-arr>${ic('pencil')}Edit</button>${IN_HA ? `<button class="dv" data-devices>Devices</button>` : ''}</div>`
      + tlist().o.filter(k => !tlist().h.includes(k)).map(k => T[k].replace('class="card', `class="card sh sh-${tlist().c[k]}`)).join('')
      + '<a class="link" href="/?wall">See the whole wall</a>';
  },
  add() {
    const f = F, t = today(), pick = f.d !== t && f.d !== add(t, 1), who = `<h2>Who</h2><div class="g four">${Object.keys(WHO).map(w => `<button class="p who ${f.who === w ? 'on' : ''}" style="${tint(w)}" data-who="${w}" aria-pressed="${f.who === w}">${WHO[w][0]}</button>`).join('')}</div>`;
    const form = {
      ev: () => `<h2>Who</h2><div class="g">${Object.keys(EVW).map(w => `<button class="p who ${duo(f.who) === w ? 'on' : ''}" style="${tint(w)}" data-who="${w}" aria-pressed="${duo(f.who) === w}">${EVW[w]}</button>`).join('')}</div><h2>When</h2><div class="g two"><button class="p ${f.d === t ? 'on' : ''}" data-d="${t}">Today</button><button class="p ${f.d === add(t, 1) ? 'on' : ''}" data-d="${add(t, 1)}">Tomorrow</button></div>
        <label><small>${pick ? day(f.d) : 'Or pick a day'}</small><input type="date" data-f="d" value="${f.d}" required></label>
        ${f.a ? '' : `<div class="g two"><label><small>Starts</small><input type="time" data-f="s" value="${clock(f.s)}" required></label><label><small>Ends</small><input type="time" data-f="e" value="${clock(f.e)}" required></label></div>`}${f.id ? '' : `<button class="p ${f.rep ? 'on' : ''}" data-rep aria-pressed="${f.rep}">Every week, for 9 weeks</button>`}`,
      dont: () => who, shop: () => '',
      wk: () => `${who.replace(/<button[^>]*data-who="family".*?<\/button>/, '').replace('four', '')}<h2>Which night</h2><div class="g four">${[0, 1, 2, 3, 4, 5, 6].map(n => add(t, n)).map((k, n) => `<button class="p ${f.d === k ? 'on' : ''}" data-d="${k}">${n ? day(k, { weekday: 'short' }) : 'Tonight'}</button>`).join('')}</div>`,
      bills: () => `<label><small>Due, if you know it</small><input type="date" data-f="due" value="${f.due}"></label><h2>How often</h2><div class="g two">${[[1, 'Every month'], [3, 'Every 3 months']].map(([n, l]) => `<button class="p ${(f.n || Bills.every([f.t])) === n ? 'on' : ''}" data-n="${n}" aria-pressed="${(f.n || Bills.every([f.t])) === n}">${l}</button>`).join('')}</div>`
    }[f.kind]();
    return `<h1>${f.id ? 'Change event' : 'Add to the wall'}</h1><input id="t" type="text" maxlength="60" autocomplete="off" autocapitalize="sentences" enterkeyhint="done" aria-label="Name" placeholder="${KINDS[f.kind][1]}" value="${esc(f.t)}">
      ${f.id ? '' : `<div class="g">${Object.entries(KINDS).map(([k, [n]]) => `<button class="p ${f.kind === k ? 'on' : ''}" data-kind="${k}" aria-pressed="${f.kind === k}">${n}</button>`).join('')}</div>`}${form}
      <button class="go pin" data-save>${f.id ? 'Save' : 'Put it on the wall'}</button>${f.id ? `<button class="alt" data-del>Remove this event</button><button class="alt" data-cancel>Go back</button>` : ''}`;
  },
  lists() {
    const tabs = `<h1>Lists</h1><div class="g two">${Object.entries(LISTS).map(([k, [n]]) => { const left = listed(k).filter(z => !z.v.a[2]).length; return `<button class="p ${list === k ? 'on' : ''}" data-list="${k}" aria-pressed="${list === k}">${n}${left && k !== 'bills' ? ` ${left}` : ''}</button>`; }).join('')}${(n => `<button class="p ${list === 'rt' ? 'on' : ''}" data-list="rt" aria-pressed="${list === 'rt'}">Chores${n ? ` ${n}` : ''}</button>`)(cdue(cwork(Chores.mon(today())), today(), today()).filter(z => !z.done).length)}</div>`;
    if (list === 'rt') return cweek ? cweekPage() : tabs + choresPage();
    if (list === 'shop' && pics) { const n = listed('shop').filter(z => !z.v.a[2]).length; return `<div class="tp"><button data-pics="0" aria-label="Back">${ic('chevron-left')}</button><span></span></div><h1>What do we need?</h1>${aisles(t => !!onList(t), 'data-buy')}<button class="gbar" data-pics="0"><span>${n} on the list</span><span>See list</span></button>`; }
    return `${tabs}
      <div class="quick"><input id="q" type="text" maxlength="60" autocomplete="off" autocapitalize="sentences" enterkeyhint="done" aria-label="Add to ${LISTS[list][0]}" placeholder="${LISTS[list][1]}"><button class="go" data-quick aria-label="Add">${ic('plus')}</button></div>${list === 'shop' ? `<button class="alt gb" data-pics="1">${['Bananas', 'Milk', 'Bread'].map(t => Groceries.of(t)).join('')}Tap pictures to add</button>` : ''}${list === 'shop' && listed('shop').some(z => !z.v.a[2]) ? `<div class="g two"><button class="alt" data-copyshop>Copy list</button>${sendBtn('shop')}</div>` : ''}`
      + card(LISTS[list][0], (list === 'bills' ? listed(list).sort((a, b) => (Bills.next(a.v.a, today()) || '9').localeCompare(Bills.next(b.v.a, today()) || '9')) : listed(list)).map(z => list === 'bills' ? billRow(z, binning) : check(z, '', list === 'dont' ? z.v.a[1] : '', binning, list === 'shop' ? Groceries.of(z.v.a[0]) : '')).join(''), 'Nothing here.', `<button data-binning>${binning ? 'Finished' : 'Remove some'}</button>`);
  }
};
function draw(force) {
  if (adrag || cdrag) return;
  const wz = mbusy() || wizard() && !D.paused; $('nav').className = wz ? 'wz' : '';
  $('nav').innerHTML = wz && loaded ? mbusy() ? mnav() : planNav() : [['today', 'calendar-days', 'Today'], ['plan', 'pencil', 'Plan'], ['add', 'plus', 'Add'], ['lists', 'list', 'Lists'], ['gym', 'dumbbell', 'Workouts']].map(([k, i, n]) => `<button class="${tab === k ? 'on' : ''} ${k === 'gym' && sentNew() ? 'dot' : ''}" data-tab="${k}" ${tab === k ? 'aria-current="page"' : ''}>${ic(i)}${n}</button>`).join('');
  if (!loaded) return $('page').innerHTML = '<p>Getting the wall…</p>';
  if (tab === 'add' && !force) return; // someone may be typing or in a date picker, and nothing here comes from the wall
  if (!force && (['ptime', 'mtime'].includes(document.activeElement?.id) || gtyping() || Date.now() < gheld)) return;
  const h = PAGE[tab](); if (h === shown && !force) return; shown = h;
  // Keep what's being typed when the list changes underneath
  const q = $('q') || $('pq'), typed = q?.value, focus = document.activeElement === q && q;
  $('page').innerHTML = h;
  const q2 = $('q') || $('pq'); if (q && q2?.id === q.id && typed && (!force || q.id === 'pq')) q2.value = typed; if (!force && focus) q2?.focus({ preventScroll: true });
}
let gone; function toast(m, undo) { clearTimeout(gone); const t = $('toast'); t.hidden = false; t.innerHTML = `<span>${esc(m)}</span>${undo ? '<button>Undo</button>' : ''}`; if (undo) t.querySelector('button').onclick = () => { t.hidden = true; undo(); }; gone = setTimeout(() => t.hidden = true, 5000); }

// ---- Send to phone: ask whose, then the server writes the alert and sends it through the Home Assistant app
const sendBtn = w => `<button class="alt" data-send="${w}">Send to phone</button>`;
let sending2 = false;
function sendSheet(what) {
  const el = document.createElement('div'); el.className = 'sns'; let ok = null; document.body.append(el);
  const show = () => el.innerHTML = `<div role="dialog" aria-modal="true" aria-label="Send to phone"><h2>${what === 'shop' ? 'Send the shopping list to' : 'Send this workout to'}</h2>${['steven', 'tamara'].map(w => `<button data-to="${w}" ${sending2 || !ok?.[w] ? 'disabled' : ''}><u style="${tint(w)}">${WHO[w][0][0]}</u><span>${WHO[w][0]}’s phone${ok === 0 ? '<small>Can’t reach Home Assistant</small>' : ok && !ok[w] ? '<small>Not set up for alerts yet</small>' : ''}</span></button>`).join('')}<button class="no">Cancel</button></div>`;
  show(); fetch('/api/send', { signal: AbortSignal.timeout(17000) }).then(r => r.ok ? r.json() : 0, () => 0).then(r => { ok = r; show(); });
  el.onclick = async e => {
    e.stopPropagation(); const w = e.target.closest('button')?.dataset.to, day = gday; if (e.target === el || e.target.closest('.no')) return el.remove(); if (!w || sending2) return;
    sending2 = true; show(); const n = WHO[w][0];
    // The server sends what it has, so anything just ticked has to be saved first
    for (let i = 0; i < 40 && unsent.size; i++) await new Promise(r => setTimeout(r, 100));
    try { if (unsent.size) throw 0; const r = await fetch('/api/send', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Wall': '1' }, body: JSON.stringify({ to: w, what, day, today: today(), ...(what === 'workout' ? { who: gme.who } : {}) }), signal: AbortSignal.timeout(60000) }); if (!r.ok) throw await r.json().catch(() => 0); toast(`Sent to ${n}’s phone`); }
    catch (x) { toast(x?.say || `That didn’t send to ${n}’s phone. Try again`); }
    sending2 = false; el.remove();
  };
}
// An alert opens the page it's about
const fromAlert = () => { const k = { '#shop': 'lists', '#gym': 'gym' }[location.hash]; if (!k || !loaded) return; history.replaceState(null, '', location.pathname + location.search); if (k === 'lists') list = 'shop'; else { gday = today(); gmove = gview = ''; } go(k); };
addEventListener('hashchange', fromAlert);

// ---- adding and changing. Every record has the same shape the wall makes
const due = d => d ? un(d).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }).replace('.', '') : '';
function record(kind, t, f = {}) {
  const id = rid(), who = f.who || 'family';
  if (kind === 'shop') return ['shop/' + id, { o: first('shop'), v: { a: [t, '', 0] } }];
  if (kind === 'dont') return ['dont/' + id, { o: first('dont'), v: { a: [t, who, 0, 'To do', ''] } }];
  if (kind === 'bills') return ['bills/' + id, { o: last('bills'), v: { a: [t, due(f.due), 0, ...(f.n ? [f.n] : [])] } }];
  if (kind === 'wk') return ['wk/' + id, { o: last('wk'), v: { id, k: f.d, w: who, t } }];
}
function save() {
  const f = F, t = f.t.trim(); if (!t) { toast('Type a name first'); return $('t').focus(); } const name = cap(t);
  if (f.kind === 'ev') {
    const e = f.e === 0 ? 24 : f.e; if (!(e > f.s) && !f.long) return toast('The end needs to be after the start');
    if (f.id) { const r = structuredClone(R['ev/' + f.id]); if (!r) { toast('That event has been removed'); return go('today'); }
      if (r.v.z) r.v.z = add(r.v.z, Math.round((un(f.d) - un(r.v.d)) / 864e5)); // a longer event keeps its length
      Object.assign(r.v, { t: name, d: f.d, s: f.s, e, who: duo(r.v.who) === duo(f.who) ? r.v.who : duo(f.who) }); change([['ev/' + f.id, r]], `Changed ${name}`); F = blank('ev'); return go('today'); }
    const o = last('ev'); change(Array.from({ length: f.rep ? 9 : 1 }, (_, n) => { const id = rid(); return ['ev/' + id, { o: o + n, v: { d: add(f.d, n * 7), t: name, s: f.s, e, who: duo(f.who), i: 'calendar-days', id } }]; }), `${name} is on the wall`);
  } else {
    if (f.kind === 'wk') { if (f.who === 'family') return toast('Pick whose idea it is'); if (items('wk').filter(z => z.v.k === f.d).length >= 4) return toast('That night already has four ideas'); }
    change([record(f.kind, name, f)], `${name} is on the wall`);
  }
  mem.set(f.kind === 'ev' ? 'phone-ev' : 'phone-who', f.who); if (f.back) { F = blank('ev'); go('plan'); cur = Math.max(0, WD.find(i => at(i) === f.d) ?? 0); return draw(true); } F = { ...blank(f.kind), d: f.d, who: f.who }; draw(true);
}
function quick() { const t = $('q').value.trim(); if (!t) return $('q').focus(); $('q').value = ''; change([record(list, cap(t), { who: mem.get('phone-who', 'family') })], `${cap(t)} is on the wall`); $('q').focus(); }
function go(k) { pics = arr = false; cweek = csel = cwho = cday = ''; tab = k; binning = false; draw(true); scrollTo(0, 0); }

document.addEventListener('click', e => {
  const b = e.target.closest('button'), d = b?.dataset; if (cjust) { cjust = false; return; } if (!b || !loaded) return; if (HO.twice(d.tick || d.chore)) return;
  if (d.send) return sendSheet(d.send);
  if ('copyshop' in d) return gcopy(shopWords());
  if (d.hs) return houseTap(d.hs);
  if (planTap(d) || gymTap(d) || arrTap(d)) return;
  if (d.tab) { if (d.tab === 'add' && F.id) F = blank('ev'); if (d.tab === 'add' && F.d < today()) F.d = today(); go(d.tab); }
  else if (d.tick) tick(d.tick);
  else if (d.chore) chore(d.chore);
  else if (d.bin) { const r = R[d.bin]; if (r) change([[d.bin, null]], `${r.v.a[0]} removed`); }
  else if (d.meal) { const m = R[d.meal]; if (!m) return; const on = !m.v.on; change(items('wk').filter(z => z.v.k === m.v.k && (z.k === d.meal || z.v.on)).map(z => { const r = structuredClone(R[z.k]); delete r.v.on; if (on && z.k === d.meal) r.v.on = 1; return [z.k, r]; }), on ? 'Dinner decided' : null); }
  else if (d.edit) { const v = R[d.edit]?.v; if (v) { F = { ...blank('ev'), id: v.id, t: v.t, d: v.d, s: v.s, e: v.e, who: v.who, a: v.a, long: v.z > v.d }; go('add'); } }
  else if (d.gtab) { gtab = d.gtab; draw(true); }
  else if ('pics' in d) { pics = d.pics === '1'; gtab = 'usual'; gus = null; $('toast').hidden = true; draw(true); scrollTo(0, 0); }
  else if (d.buy) { const had = onList(d.buy), old = items('shop').filter(z => z.v.a[2] && Groceries.low(z.v.a[0]) === Groceries.low(d.buy)); $('toast').hidden = true; change(had ? [[had.k, null]] : [...old.map(z => [z.k, null]), record('shop', d.buy)]); }
  else if (d.list) { pics = false; list = d.list; mem.set('phone-list', list); binning = false; draw(true); }
  else if ('binning' in d) { binning = !binning; draw(); }
  else if ('quick' in d) quick();
  else if ('save' in d) save();
  else if ('del' in d) { const k = 'ev/' + F.id, n = F.t; F = blank('ev'); go('today'); if (R[k]) change([[k, null]], `${n} removed`); }
  else if ('cancel' in d) { F = blank('ev'); go('today'); }
  else if (d.kind) { F.kind = d.kind; if (d.kind === 'wk' && F.d > add(today(), 6)) F.d = today(); draw(true); }
  else if (d.d) { F.d = d.d; draw(true); }
  else if (d.n) { F.n = +d.n; draw(true); }
  else if (d.who) { F.who = d.who; draw(true); }
  else if ('rep' in d) { F.rep = !F.rep; draw(true); }
});
document.addEventListener('input', e => { if (e.target.id === 't') F.t = e.target.value; });
document.addEventListener('change', e => {
  if (gymType(e.target)) return;
  if (e.target.id === 'mtime') { if (e.target.value) { mtime = hours(e.target.value); mother = true; } return; }
  if (e.target.id === 'ptime') { if (e.target.value && D) { D.date.s = hours(e.target.value); other = true; hold(); draw(true); } return; }
  const k = e.target.dataset?.f, v = e.target.value; if (!k) return;
  if (k === 'due') F.due = v; else if (!v) e.target.value = k === 'd' ? F.d : clock(F[k]); // these can't be empty
  else if (k === 'd') { F.d = v; e.target.previousElementSibling.textContent = day(v); document.querySelectorAll('[data-d]').forEach(b => b.classList.toggle('on', b.dataset.d === v)); }
  else if (k === 's') { const len = Math.max(.25, F.e - F.s); F.s = hours(v); if (F.long) return; F.e = Math.min(24, F.s + len); document.querySelector('[data-f=e]').value = clock(F.e); }
  else F.e = hours(v);
});
document.addEventListener('keydown', e => { if (e.key !== 'Enter') return; if (e.target.id === 't' || gtyping() && e.target.id !== 'gq') e.target.blur(); if (e.target.id === 'q') quick(); if (e.target.id === 'gq') document.querySelector('[data-gown]').click(); if (e.target.id === 'pq') mbusy() ? e.target.blur() : typedIn(); });
let day0 = today(); setInterval(() => { if (today() !== day0) { day0 = today(); draw(); } }, 30000);
draw(); connect();
})();
