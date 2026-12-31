// Wall calendar. Design: docs/DESIGN.md (+ Steven's PR 3 reviews). Data lives in store.js.
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const params = new URLSearchParams(location.search);

// ---------- Categories (colour + line icon, never colour alone) ----------
const CATS = {
  home:   { name: 'Home',     ico: 'house',       c: 'var(--cat-home)' },
  baby:   { name: 'Baby',     ico: 'baby',        c: 'var(--cat-baby)' },
  work:   { name: 'Work',     ico: 'briefcase',   c: 'var(--cat-work)' },
  millie: { name: 'Millie',   ico: 'paw-print',   c: 'var(--cat-millie)' },
  health: { name: 'Health',   ico: 'heart-pulse', c: 'var(--cat-health)' },
  bills:  { name: 'Bills',    ico: 'receipt',     c: 'var(--cat-bills)' },
  bday:   { name: 'Birthday', ico: 'cake',        c: 'var(--cat-bday)' },
};
const catIcon = (cat, size = 20) => { const s = el('span', 'cat-ico'); s.style.setProperty('--c', CATS[cat].c); s.append(icon(CATS[cat].ico, size)); return s; };

// ---------- Calendars (bookmark tabs) and people ----------
const TABS = [
  { id: 'all', name: 'All' },
  { id: 'steven', name: 'Steven', c: '#8FB3E9' },
  { id: 'tamara', name: 'Tamara', c: '#8ECCA9' },
  { id: 'ivy', name: 'Ivy', c: '#BCA6E8' },
  { id: 'baby', name: 'Baby', c: 'var(--cat-baby)' },
];
const PEOPLE = [{ id: 'family', name: 'Family' }, ...TABS.filter((t) => t.id !== 'all')];

// ---------- Time helpers ----------
const now = () => new Date();
const same = (a, b) => a.toDateString() === b.toDateString();
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const startOf = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const atTime = (d, hhmm) => { const [h, m] = hhmm.split(':').map(Number); const x = new Date(d); x.setHours(h, m, 0, 0); return x; };
const fmtTime = (d) => d.toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' }).replace(' ', '').toLowerCase();
const fmtClock = (d) => d.toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s?[ap]m/i, '');
const fmtLong = (d) => d.toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' });
const minsBetween = (a, b) => Math.round((b - a) / 60000);
const pad = (n) => String(n).padStart(2, '0');
const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const fromKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };

// ---------- Demo data (off by default; Settings → Demo data) ----------
function sampleData() {
  const t = startOf(new Date());
  const d = (n) => addDays(t, n);
  const ev = (day, title, cat, who, start, end, extra = {}) => ({ title, cat, who, start: atTime(day, start), end: atTime(day, end), ...extra });
  const all = (day, title, cat, who, extra = {}) => ({ title, cat, who, start: day, end: addDays(day, 1), allDay: true, ...extra });
  const F = ['family'];
  const at = (mins) => new Date(Date.now() + mins * 60000);
  return {
    events: [
      ev(d(0), 'Breakfast with Mum', 'home', F, '08:30', '09:30'),
      ev(d(0), 'Vet – Millie', 'millie', ['steven'], '10:00', '10:45'),
      ev(d(0), 'Family appointment', 'home', ['baby', 'tamara'], '11:00', '11:30'),
      ev(d(0), 'Ivy – uni shift', 'work', ['ivy'], '12:00', '16:00'),
      ev(d(0), 'Private appointment', 'baby', ['baby'], '14:00', '15:00', { private: true }),
      ev(d(0), 'Swim', 'health', ['tamara'], '14:30', '15:30'),
      ev(d(0), 'Dinner prep', 'home', F, '17:30', '18:30'),
      all(d(0), 'Bins out tonight', 'home', F),
      ev(d(1), 'Stand-up', 'work', ['steven'], '09:00', '09:30'),
      ev(d(1), 'Puppy training', 'millie', F, '17:00', '18:00'),
      ev(d(2), 'Electricity bill due', 'bills', F, '09:00', '09:15'),
      ev(d(2), 'Family check-in', 'home', ['baby', 'tamara'], '13:00', '14:00'),
      ev(d(2), 'Ivy – rent due', 'bills', ['ivy'], '10:00', '10:15'),
      all(d(3), "Nan's birthday", 'bday', F),
      ev(d(3), 'Gym', 'health', ['steven'], '06:30', '07:30'),
      ev(d(3), 'Lunch with Nan', 'bday', F, '12:30', '14:00'),
      ev(d(5), 'Christmas lunch', 'home', F, '12:00', '16:00'),
      ev(d(-2), 'Car rego', 'bills', ['steven'], '10:00', '10:30'),
      ev(d(8), 'Private check-in', 'baby', ['baby'], '10:00', '11:00', { private: true }),
    ],
    todos: [
      { t: 'Book car service', suggest: 'Tue 10am' },
      { t: 'Order Millie food', suggest: 'Sat morning' },
      { t: 'Buy glow rods', suggest: 'Sat morning' },
    ],
    reminders: [
      { t: 'Pay water bill', when: at(-26 * 60) },
      { t: 'Millie worming tablet', when: at(-20) },
      { t: 'Bins out', when: atTime(t, '19:00') },
    ],
    chores: [{ t: 'Vacuum downstairs' }, { t: 'Walk Millie' }, { t: 'Wipe benches' }],
  };
}

// ---------- State ----------
const state = { cal: 'all', view: (() => { const v = startOf(now()); v.setDate(1); return v; })(), focus: startOf(now()) };
const D = () => Store.data;

// Private items only show on the Baby tab. Person tabs show their own events plus family ones.
function visible(e) {
  if (state.cal === 'baby') return true; // private-inclusive calendar, as specified
  if (e.private || e.cat === 'baby') return false;
  if (state.cal === 'all') return true;
  return e.who.includes(state.cal) || e.who.includes('family');
}
const eventsOn = (day) => D().events.filter((e) => visible(e) && e.start < addDays(startOf(day), 1) && e.end > startOf(day)).sort((a, b) => a.start - b.start);

// ---------- Greeting + Today panel ----------
function greeting(h) {
  if (h >= 5 && h < 12) return 'Good morning';
  if (h >= 12 && h < 17) return 'Good afternoon';
  return 'Good evening';
}

function renderClock() {
  const n = now();
  $('calendar-clock').textContent = fmtTime(n);
  $('calendar-date').textContent = fmtLong(n);
  const [t, ap] = n.toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit', hour12: true }).split(/\s/);
  $('today-clock').replaceChildren(document.createTextNode(t), el('small', null, (ap || '').toLowerCase()));
  Liquid.clock(n);
  $('greeting').textContent = greeting(n.getHours());
}

function renderToday() {renderClock();Liquid.renderAgenda();}
// ---------- Hourly grid: Today panel (live) and day pop-up ----------
const H_START = 6, H_END = 23;
const TOP_PAD = 12;
const hourPx = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hour')) || 72;
const yOf = (d) => ((d.getHours() + d.getMinutes() / 60) - H_START) * hourPx();

// Overlapping events sit side by side, split evenly.
function layoutColumns(evs) {
  const out = []; let cluster = []; let clusterEnd = 0;
  const flush = () => {
    const cols = [];
    cluster.forEach((e) => {
      let c = cols.findIndex((end) => end <= e.start);
      if (c === -1) { c = cols.length; cols.push(0); }
      cols[c] = e.end; out.push({ e, col: c });
    });
    out.slice(-cluster.length).forEach((o) => { o.cols = cols.length; });
    cluster = [];
  };
  evs.forEach((e) => {
    if (cluster.length && e.start >= clusterEnd) flush();
    cluster.push(e); clusterEnd = Math.max(clusterEnd, +e.end);
  });
  if (cluster.length) flush();
  return out;
}

function bar(e, editable = false) {
  const b = el(editable ? 'button' : 'div', 'bar' + (e.allDay ? ' allday' : ''));
  b.style.setProperty('--c', CATS[e.cat].c);
  b.append(icon(CATS[e.cat].ico, 14), el('span', null, e.allDay || editable ? e.title : fmtTime(e.start) + '  ' + e.title));
  b.title = e.allDay ? e.title : fmtTime(e.start) + ' ' + e.title;
  if (editable) b.addEventListener('click', (ev) => { ev.stopPropagation(); openForm({ event: e }); });
  return b;
}

function renderHours(hours, allday, day) {
  const n = now(), px = hourPx();
  const evs = eventsOn(day);
  allday.replaceChildren(...evs.filter((e) => e.allDay).map((e) => bar(e, true)));
  hours.replaceChildren();
  hours.dataset.day = dateKey(day);
  const dayPast = startOf(day) < startOf(n);
  for (let h = H_START; h < H_END; h++) {
    const row = el('div', 'hour');
    if (dayPast || (same(day, n) && h < n.getHours())) row.classList.add('past');
    const lbl = new Date(day); lbl.setHours(h, 0);
    row.append(el('span', null, lbl.toLocaleTimeString('en-AU', { hour: 'numeric', hour12: true }).replace(' ', '').toLowerCase()));
    hours.append(row);
  }
  const timed = evs.filter((e) => !e.allDay);
  if (!timed.length) {
    const hint = el('div', 'empty-day', 'Nothing on. Tap a time to add something.');
    hint.style.top = `${(same(day, n) && n.getHours() >= H_START ? yOf(n) + hourPx() * 0.6 : yOf(atTime(day, '09:00'))) + TOP_PAD}px`;
    hours.append(hint);
  }
  layoutColumns(timed).forEach(({ e, col, cols }) => {
    const b = el('button', 'block');
    if (e.end <= n) b.classList.add('past');
    else if (e.start <= n) b.classList.add('now');
    b.style.setProperty('--c', CATS[e.cat].c);
    const top = Math.max(0, yOf(e.start)) + TOP_PAD, h = Math.max(34, yOf(e.end) - Math.max(0, yOf(e.start)));
    Object.assign(b.style, { top: `${top}px`, height: `${h - 4}px`, left: `calc(${(col / cols) * 100}% + 8px)`, width: `calc(${100 / cols}% - 12px)` });
    const t = el('b'); t.append(icon(CATS[e.cat].ico, 20), document.createTextNode(e.title));
    b.append(t);
    if (h > px * 0.8) b.append(el('small', null, `${fmtTime(e.start)} – ${fmtTime(e.end)}`));
    b.addEventListener('click', (ev) => { ev.stopPropagation(); openForm({ event: e }); });
    hours.append(b);
  });
  if (same(day, n) && n.getHours() >= H_START && n.getHours() < H_END) {
    const line = el('div', 'now-line'); line.style.top = `${yOf(n) + TOP_PAD}px`;
    line.append(el('span', null, fmtTime(n)));
    hours.append(line);
  }
}

// Tap an empty spot on a timeline to add an event at that time (rounded to 30 min).
function onSlotTap(hours) {
  hours.addEventListener('click', (ev) => {
    if (ev.target.closest('.block')) return;
    const y = ev.clientY - hours.getBoundingClientRect().top - TOP_PAD;
    const mins = Math.max(0, Math.round(((y / hourPx()) * 60) / 30) * 30) + H_START * 60;
    const day = fromKey(hours.dataset.day);
    const start = new Date(day); start.setHours(0, Math.min(mins, (H_END - 1) * 60), 0, 0);
    openForm({ date: day, start });
  });
}

function scrollToNow(sc, day) {
  if(sc.id==='today-scroll') return;
  const ref = same(day, now()) ? now() : atTime(day, '08:00');
  const target = Math.max(0, yOf(ref) - sc.clientHeight / 3);
  sc.style.scrollBehavior = 'auto'; sc.scrollTop = target; sc.style.scrollBehavior = '';
}

// Live tracker: if someone scrolls the Today timeline, leave it for 30 s, then snap back to now.
let todayTouched = false, todayTouchTimer;
$('today-scroll').addEventListener('pointerdown', () => {
  todayTouched = true; clearTimeout(todayTouchTimer);
  todayTouchTimer = setTimeout(() => { todayTouched = false; scrollToNow($('today-scroll'), now()); }, 30_000);
});

// ---------- Month grid ----------
function renderMonth() {
  $('month-title').textContent = state.view.toLocaleDateString('en-AU', { month: 'long', year: 'numeric' });
  const grid = $('grid'); grid.replaceChildren();
  const lead = (state.view.getDay() + 6) % 7; // back to Monday
  const start = addDays(state.view, -lead);
  const weeks = Math.ceil((lead + new Date(state.view.getFullYear(), state.view.getMonth() + 1, 0).getDate()) / 7);
  for (let i = 0; i < weeks * 7; i++) {
    const d = addDays(start, i);
    const b = el('button', 'day');
    if (d.getMonth() !== state.view.getMonth()) b.classList.add('other');
    if (same(d, now())) b.classList.add('today-tile');
    if (same(d, state.focus)) b.classList.add('focus');
    b.append(el('span', 'num', d.getDate()));
    const evs = eventsOn(d).sort((a, z) => (z.allDay || 0) - (a.allDay || 0) || a.start - z.start);
    evs.slice(0, 24).forEach((e) => b.append(bar(e)));
    b.dataset.total = evs.length;
    b.addEventListener('click', () => openDay(d));
    grid.append(b);
  }
  fitTiles();
}

// Show only the bars that fit the tile, then "+N" (tile height depends on the screen).
function fitTiles() {
  if ($('calendar-page').hidden) return;
  document.querySelectorAll('#grid .day').forEach((t) => {
    const total = Number(t.dataset.total);
    const bars = [...t.querySelectorAll('.bar')];
    const more = () => { t.querySelector('.more')?.remove(); if (total > bars.length) t.append(el('span', 'more', `+${total - bars.length}`)); };
    more();
    while (bars.length && t.scrollHeight > t.clientHeight + 1) { bars.pop().remove(); more(); }
  });
}
addEventListener('resize', () => { if(!$('calendar-page').hidden)renderMonth(); renderCountdowns(); scrollToNow($('today-scroll'), now()); });

// ---------- Day pop-up ----------
let dayOpen = false;
function openDay(d) {
  closeAll();
  state.focus = startOf(d); dayOpen = true;
  renderMonth(); renderDay();
  $('scrim').hidden = false; $('day-pop').hidden = false;
  scrollToNow($('hours-scroll'), state.focus);
}
function renderDay() {
  $('day-title').textContent = fmtLong(state.focus);
  renderHours($('hours'), $('allday'), state.focus);
}
function stepDay(n) { state.focus = addDays(state.focus, n); renderDay(); renderMonth(); scrollToNow($('hours-scroll'), state.focus); }
function closeDay() { dayOpen = false; $('day-pop').hidden = true; }

// ---------- Event form (add / edit / delete) ----------
let formEvent = null, formWho = [], formCat = 'home', formReturnToDay = false;

function choiceButtons(box, items, isOn, onTap) {
  box.replaceChildren(...items.map((it) => {
    const b = el('button', isOn(it.id) ? 'on' : '');
    b.type = 'button';
    if (it.c) b.style.setProperty('--c', it.c);
    if (it.ico) b.append(icon(it.ico, 22));
    b.append(document.createTextNode(it.name));
    b.addEventListener('click', () => onTap(it.id));
    return b;
  }));
}
function renderChoices() {
  choiceButtons($('ev-who'), PEOPLE, (id) => formWho.includes(id), (id) => {
    formWho = formWho.includes(id) ? formWho.filter((x) => x !== id) : [...formWho.filter((x) => id === 'family' ? false : x !== 'family'), id];
    if (!formWho.length) formWho = ['family'];
    renderChoices();
  });
  choiceButtons($('ev-cat'), Object.entries(CATS).map(([id, c]) => ({ id, ...c })), (id) => id === formCat, (id) => { formCat = id; renderChoices(); });
}

function openForm({ event = null, date = state.focus, start = null } = {}) {
  formReturnToDay = dayOpen;
  closeAll(); closeClaude();
  formEvent = event;
  $('ev-heading').textContent = event ? 'Edit event' : 'New event';
  $('ev-delete').hidden = !event;
  const s = event ? event.start : (start || atTime(date, same(date, now()) ? `${pad(Math.min(22, now().getHours() + 1))}:00` : '09:00'));
  const e = event ? event.end : new Date(s.getTime() + 60 * 60000);
  $('ev-title').value = event ? event.title : '';
  $('ev-date').value = dateKey(s);
  $('ev-allday').checked = !!event?.allDay;
  $('ev-start').value = hhmm(s); $('ev-end').value = hhmm(event?.allDay ? addDays(s, 0) : e);
  $('ev-private').checked = !!event?.private;
  formWho = event ? [...event.who] : [state.cal === 'all' ? 'family' : state.cal];
  formCat = event ? event.cat : (state.cal === 'baby' ? 'baby' : 'home');
  $('ev-times').hidden = $('ev-allday').checked;
  renderChoices();
  $('ev-modal').hidden = false;
  if (!event) setTimeout(() => $('ev-title').focus(), 50);
}
function closeForm() {
  $('ev-modal').hidden = true; formEvent = null;
  if (formReturnToDay) { formReturnToDay = false; openDay(state.focus); }
}
function saveForm(ev) {
  ev.preventDefault();
  const title = $('ev-title').value.trim();
  if (!title) return;
  const day = fromKey($('ev-date').value);
  const allDay = $('ev-allday').checked;
  let start = allDay ? day : atTime(day, $('ev-start').value || '09:00');
  let end = allDay ? addDays(day, 1) : atTime(day, $('ev-end').value || '10:00');
  if (end <= start) end = new Date(start.getTime() + 60 * 60000);
  const data = { title, cat: formCat, who: formWho, start, end, allDay, private: $('ev-private').checked || formCat === 'baby' };
  if (formEvent) { Object.assign(formEvent, data); Store.changed(); toast(`Saved “${title}”`, null); }
  else { Store.add('events', data); toast(`Added “${title}”`, null); }
  state.focus = startOf(start);
  closeForm(); renderAll();
}
function deleteForm() {
  if (!formEvent) return;
  const item = Store.remove('events', formEvent.id);
  toast(`Deleted “${item.title}”`, () => { Store.restore('events', item); renderAll(); });
  closeForm(); renderAll();
}

// ---------- Tabs ----------
function renderTabs() {
  const nav = $('tabs'); nav.replaceChildren(); nav.hidden=true;
  TABS.forEach((t) => {
    const b = el('button', 'tab' + (t.id === state.cal ? ' active' : ''));
    b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(t.id === state.cal));
    if (t.c) { const dot = el('span', 'dot'); dot.style.setProperty('--c', t.c); b.append(dot); }
    b.append(document.createTextNode(t.name));
    b.addEventListener('click', () => setCal(t.id));
    nav.append(b);
  });
}
function setCal(cal) {
  state.cal = cal;
  document.body.classList.toggle('baby', cal === 'baby');
  renderTabs(); renderAll();
}

// ---------- Countdown chips (soonest first): Christmas, New Year, plus birthdays in the next 60 days ----------
function countdownList() {
  const t = startOf(now());
  const fixed = [{ ico: 'tree-pine', label: 'Christmas', month: 11, day: 25 }, { ico: 'party-popper', label: 'New Year', month: 0, day: 1 }].map((c) => {
    let d = new Date(t.getFullYear(), c.month, c.day); if (d < t) d = new Date(t.getFullYear() + 1, c.month, c.day);
    return { ...c, d };
  });
  const seen = new Set();
  const bdays = D().events.filter((e) => e.cat === 'bday' && visible(e) && e.start >= t && e.start < addDays(t, 60))
    .filter((e) => { const k = dateKey(e.start); if (seen.has(k)) return false; seen.add(k); return true; })
    .map((e) => ({ ico: 'cake', label: e.title.replace(/birthday/i, 'bday'), d: startOf(e.start) }));
  return [...fixed, ...bdays].map((c) => ({ ...c, days: Math.round((c.d - t) / 864e5) })).sort((a, b) => a.days - b.days);
}
function renderCountdowns() {
  const box = $('countdowns');
  box.replaceChildren(...countdownList().map((c) => {
    const chip = el('span', 'chip' + (c.days <= 1 ? ' urgent' : ''));
    chip.append(icon(c.ico, 22), document.createTextNode(`${c.label} ${c.days === 0 ? 'today' : `${c.days}d`}`));
    return chip;
  }));
  // Countdown widget wraps and scrolls; retain every countdown regardless of size.
}

// ---------- Home dock (Home Assistant shell) + Settings ----------
const HOME_TILES = [
  { ico: 'lightbulb', name: 'Lights' },
  { ico: 'cctv', name: 'Cameras' },
  { ico: 'wifi', name: 'Internet' },
  { ico: 'zap', name: 'Energy' },
  { ico: 'bot', name: 'Robo vac' },
  { ico: 'shopping-cart', name: 'Grocery list' },
  { ico: 'chef-hat', name: 'Cooking' },
  { ico: 'sun', name: 'Climate' },
  { ico: 'house', name: 'Appliances' },
  { ico: 'briefcase', name: 'Server' },
];
let homeOpen = null;
let activePage = 'home';
function setPage(page) {
  closeAll();
  activePage = page;
  $('hub-page').hidden = page === 'calendar';
  $('calendar-page').hidden = page !== 'calendar';
  if (true) {
    state.cal = 'all';
    document.body.classList.remove('baby');
    todayTouched = false;
  }
  Hub.showPage(page);
  renderTabs(); renderHome(); renderAll();
  if (page === 'calendar') requestAnimationFrame(fitTiles);
}
function renderHome() { Hub.renderNav(); }
function quickDestination(name) {Liquid.quick(name);}
const demoLights = [
  {name:'Kitchen', on:true, brightness:80},
  {name:'Living room', on:true, brightness:45},
  {name:'Hallway', on:false, brightness:60}
];
function renderDemoLights(body) {
  const notice = el('div', 'ha-notice', 'Simulation · Home Assistant not connected');
  const grid = el('div', 'ha-lights');
  demoLights.forEach((light) => {
    const card = el('div','ha-light' + (light.on ? ' is-on' : ''));
    const head = el('div','ha-light-head');
    const title = el('div','ha-light-name');
    title.append(icon('lightbulb',24), el('strong',null,light.name));
    const toggle = el('button','ha-switch');
    toggle.type='button';
    toggle.setAttribute('role','switch');
    toggle.setAttribute('aria-label',light.name+' light');
    toggle.setAttribute('aria-checked',String(light.on));
    toggle.append(el('span',null,light.on?'On':'Off'));
    toggle.addEventListener('click',()=>{
      light.on=!light.on;
      renderDemoLights(body);
    });
    head.append(title,toggle);
    const line = el('label','ha-brightness');
    const caption = el('span',null,light.on?'Brightness':'Light is off');
    const value = el('b',null,light.brightness+'%');
    const range = el('input');
    range.type='range'; range.min='1'; range.max='100'; range.value=light.brightness; range.disabled=!light.on;
    range.setAttribute('aria-label',light.name+' brightness');
    range.addEventListener('input',()=>{light.brightness=Number(range.value); value.textContent=light.brightness+'%';});
    line.append(caption,value,range);
    card.append(head,line); grid.append(card);
  });
  const allOff = el('button','pill-btn ha-all-off','Turn all off');
  allOff.addEventListener('click',()=>{demoLights.forEach(l=>l.on=false);renderDemoLights(body);});
  body.replaceChildren(notice,grid,allOff); updateLightStatus(); Hub.refresh();
}
function homeBody(t) {
  const body = $('home-body');
  if(t.name === 'Lights' && Store.demo){ renderDemoLights(body); return; }
  if(['Grocery list','Cooking'].includes(t.name)){ body.replaceChildren(el('p','muted','This household section is planned for a later build.')); return; }
  if (t.name !== 'Settings') {
    const ico = el('span', 'home-ico'); ico.append(icon(t.ico, 48));
    body.replaceChildren(ico, el('p', null, 'Not connected yet.'), el('p', 'muted', 'This will show live controls once Home Assistant is set up.'));
    return;
  }
  const row = el('label', 'set-row toggle');
  const cb = el('input'); cb.type = 'checkbox'; cb.checked = Store.demo;
  cb.addEventListener('change', () => { Store.setDemo(cb.checked); renderAll(); toast(cb.checked ? 'Demo data on. Changes are not saved.' : 'Demo data off. Showing your own data.', null); });
  row.append(el('span', null, 'Demo data'), cb);
  body.replaceChildren(row, el('p', 'muted', 'Your own events and lists are saved on this device. iCloud sync comes later.'));
}
function openHome(t, btn) {
  const anchor = btn.getBoundingClientRect();
  closeAll();
  homeOpen = t.name; renderHome();
  $('home-title').textContent = t.name;
  homeBody(t);
  const r = anchor, rail = $('rail').getBoundingClientRect(), pop = $('home');
  pop.hidden = false;
  pop.style.left = `${rail.right + 12}px`;
  pop.style.top = `${Math.max(12, Math.min(innerHeight - pop.offsetHeight - 12, r.top + r.height / 2 - pop.offsetHeight / 2))}px`;
  $('scrim').hidden = false;
}
function closeHome() { if (homeOpen) { homeOpen = null; renderHome(); } $('home').hidden = true; }

// ---------- To-do (with chores) and Reminders pop-outs ----------
const remState = (r) => {
  const n = now();
  if (r.when < n && minsBetween(r.when, n) > 60) return 'overdue';
  if (r.when <= n || same(r.when, n)) return 'due';
  return 'later';
};
const choreWeekKey = d => dateKey(addDays(startOf(d),-((d.getDay()+6)%7)));
const choreDone = c => {
 if(!Number.isInteger(c.weekday))return c.doneOn===dateKey(now());
 if(!c.doneOn||typeof c.doneOn!=='string')return false;
 return choreWeekKey(fromKey(c.doneOn))===choreWeekKey(now());
};
const choreForToday = c => {
 if(!Number.isInteger(c.weekday))return true;
 const day=(now().getDay()+6)%7;
 return c.weekday===day || (c.weekday<day&&!choreDone(c)) || c.doneOn===dateKey(now());
};

let panelKind = null, editing = null;
function openPanel(kind) {
  closeAll();
  panelKind = kind; editing = null;
  $('panel-title').textContent = kind === 'todo' ? 'To-do' : 'Reminders';
  renderPanel();
  $('scrim').hidden = false;
  $('panel').classList.add('open'); $('panel').setAttribute('aria-hidden', 'false');
}
function closePanel() { panelKind = null; editing = null; $('panel').classList.remove('open'); $('panel').setAttribute('aria-hidden', 'true'); }
function closeAll() { closePanel(); closeHome(); closeDay(); $('scrim').hidden = true; }

const actBtn = (ico, label, fn) => { const b = el('button', 'row-act'); b.setAttribute('aria-label', label); b.append(icon(ico, 22)); b.addEventListener('click', fn); return b; };
const miniBtn = (ico, label, fn) => { const b = el('button', 'mini-btn'); b.setAttribute('aria-label', label); b.append(icon(ico, 24)); b.addEventListener('click', fn); return b; };

// One inline form for adding and editing list items. withWhen adds day + time (reminders).
function addRow(kind, placeholder, { item = null, withWhen = false } = {}) {
  const f = el('form', 'add-row');
  const inp = el('input'); inp.placeholder = placeholder; inp.maxLength = 80; inp.value = item?.t || '';
  f.append(inp);
  let dIn, tIn;
  if (withWhen) {
    const w = item?.when || atTime(now(), `${pad(Math.min(22, now().getHours() + 1))}:00`);
    dIn = el('input'); dIn.type = 'date'; dIn.value = dateKey(w);
    tIn = el('input'); tIn.type = 'time'; tIn.step = 900; tIn.value = hhmm(w);
    f.append(dIn, tIn);
  }
  const ok = el('button', 'pill-btn primary'); ok.type = 'submit'; ok.append(icon(item ? 'check' : 'plus', 22), document.createTextNode(item ? 'Save' : 'Add'));
  f.append(ok);
  f.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const t = inp.value.trim(); if (!t) return;
    const patch = { t }; if (withWhen) patch.when = atTime(fromKey(dIn.value), tIn.value || '09:00');
    if (item) { Object.assign(item, patch); Store.changed(); editing = null; } else Store.add(kind, patch);
    renderPanel(); renderDock();
    if (!item) f.parentElement?.querySelector?.('input')?.focus();
  });
  return f;
}

function removeItem(kind, item, label) {
  Store.remove(kind, item.id);
  toast(`Deleted “${label}”`, () => { Store.restore(kind, item); renderPanel(); renderDock(); });
  renderPanel(); renderDock();
}

function listItem(kind, item, { done, onTick, extra, label }) {
  const li = el('li');
  if (editing === item.id) { li.append(addRow(kind, '', { item, withWhen: kind === 'reminders' })); return li; }
  const row = el('div', 'item');
  const tick = el('button', 'task' + (done ? ' done' : ''));
  const box = el('span', 'box'); if (done) box.append(icon('check', 26));
  const txt = el('span', 't'); txt.append(el('div', null, item.t)); if (extra) txt.append(extra);
  tick.append(box, txt);
  tick.addEventListener('click', onTick);
  row.append(tick, actBtn('pencil', 'Edit', () => { editing = item.id; renderPanel(); }), actBtn('trash-2', 'Delete', () => removeItem(kind, item, label || item.t)));
  li.append(row);
  return li;
}

function renderPanel() {
  const ul = $('panel-list'); ul.replaceChildren();
  const d = D();
  if (panelKind === 'todo') {
    ul.append(el('li', 'panel-sec', 'Recurring chores'));
    [...d.chores].sort((a, b) => choreDone(a) - choreDone(b)).forEach((c) => ul.append(listItem('chores', c, {
      done: choreDone(c),
      onTick: () => { c.doneOn = choreDone(c) ? null : dateKey(now()); Store.changed(); renderPanel(); },
    })));
    const ca = el('li'); ca.append(addRow('chores', 'Add a chore, e.g. Vacuum')); ul.append(ca);

    ul.append(el('li', 'panel-sec', 'To-do'));
    d.todos.filter((x) => !x.done).forEach((item) => {
      let extra = null;
      if (false && item.suggest) {
        extra = el('div', 'suggest' + (item.accepted ? ' accepted' : ''));
        const em = el('em'); em.append(icon(item.accepted ? 'check' : 'sparkles', 20), document.createTextNode(item.accepted ? item.suggest : `Claude: ${item.suggest}`));
        extra.append(em);
        if (!item.accepted) extra.append(miniBtn('check', 'Accept', (ev) => { ev.stopPropagation(); item.accepted = true; Store.changed(); renderPanel(); }));
      }
      ul.append(listItem('todos', item, {
        done: false,
        extra,
        onTick: () => {
          item.done = true; Store.changed(); renderPanel(); renderDock();
          toast(`Done “${item.t}”`, () => { item.done = false; Store.changed(); renderPanel(); renderDock(); });
        },
      }));
    });
    const ta = el('li'); ta.append(addRow('todos', 'Add a to-do, e.g. Book car service')); ul.append(ta);
  } else {
    const order = { overdue: 0, due: 1, later: 2 };
    d.reminders.filter((r) => !r.done).sort((a, b) => order[remState(a)] - order[remState(b)] || a.when - b.when).forEach((r) => {
      const st = remState(r);
      const when = st === 'overdue' ? `Overdue · ${r.when.toLocaleDateString('en-AU', { weekday: 'short' })} ${fmtTime(r.when)}`
        : same(r.when, now()) ? `Today ${fmtTime(r.when)}` : `${r.when.toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' })} ${fmtTime(r.when)}`;
      const li = listItem('reminders', r, {
        done: false,
        extra: el('div', 'when', when),
        onTick: () => {
          r.done = true; Store.changed(); renderPanel(); renderDock();
          toast(`Done “${r.t}”`, () => { r.done = false; Store.changed(); renderPanel(); renderDock(); });
        },
      });
      li.querySelector('.task')?.classList.add('rem', st);
      ul.append(li);
    });
    if (!d.reminders.some((r) => !r.done)) ul.append(el('li', 'empty-note', 'No reminders.'));
    const ra = el('li'); ra.append(addRow('reminders', 'Add a reminder, e.g. Pay water bill', { withWhen: true })); ul.append(ra);
  }
  renderDock();
}

function updateLightStatus() {
  const status = $('hub-lights-status');
  if(status) status.textContent = Store.demo ? demoLights.filter(l=>l.on).length + ' on · demo' : 'Not connected';
}
function widgetCheck(item, done, onTick) {
  const btn = el('button','widget-task'+(done?' done':''));
  btn.setAttribute('aria-pressed',String(done));
  const box = el('span','widget-check');
  if(done) box.append(icon('check',18));
  btn.append(box, el('span','widget-task-name',item.t));
  btn.addEventListener('click',onTick);
  return btn;
}
function renderHubWidgets() {Liquid.renderLists();}
function renderDock(){renderHubWidgets(); Hub.refresh();}

// ---------- Ask Claude placeholder (§3.5) ----------
let claudeTimer;
function openClaude() {
  closeAll();
  $('claude').hidden = false;
  $('mic-ring').className = 'mic-ring idle';
  $('claude-status').textContent = 'Tap the mic and ask';
  clearTimeout(claudeTimer); claudeTimer = setTimeout(closeClaude, 60_000);
}
function closeClaude() { $('claude').hidden = true; clearTimeout(claudeTimer); }

// ---------- Undo toast ----------
let toastTimer, toastUndo;
function toast(msg, undo) {
  $('toast-msg').textContent = msg; toastUndo = undo;
  $('toast-undo').hidden = !undo;
  $('toast').hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, 5000);
}

// ---------- Weather: Open-Meteo, free and no key. Carrum Downs, VIC. ----------
const WX_URL = 'https://api.open-meteo.com/v1/forecast?latitude=-38.10&longitude=145.17'
  + '&current=temperature_2m,weather_code,wind_speed_10m,wind_direction_10m,is_day'
  + '&daily=temperature_2m_max,temperature_2m_min,weather_code,sunrise,sunset&wind_speed_unit=kmh'
  + '&timezone=Australia%2FMelbourne&forecast_days=7';
let wx = null;

function wxIcon(code, isDay = 1) { // WMO weather codes
  if (code === 0) return isDay ? 'sun' : 'moon';
  if (code <= 2) return isDay ? 'cloud-sun' : 'cloud';
  if (code === 3) return 'cloud';
  if (code <= 48) return 'cloud-fog';
  if (code <= 67 || (code >= 80 && code <= 82)) return 'cloud-rain';
  if (code <= 77 || code === 85 || code === 86) return 'snowflake';
  return 'cloud-lightning';
}
const compass = (deg) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8];

async function renderWeather() {
  try {
    const r = await fetch(WX_URL);
    if (!r.ok) throw new Error(r.status);
    const { current: c, daily: d } = await r.json();
    wx = { ico: wxIcon(c.weather_code, c.is_day ?? 1), t: Math.round(c.temperature_2m), hi: Math.round(d.temperature_2m_max[0]), lo: Math.round(d.temperature_2m_min[0]),
      wind: Math.round(c.wind_speed_10m ?? 0), dir: compass(c.wind_direction_10m ?? 0) };
    $('wx-icon').replaceChildren(icon(wx.ico, 52));
    $('wx-temp').textContent = `${wx.t}°`;
    $('wx-lo').textContent = `${wx.lo}°`; $('wx-hi').textContent = `${wx.hi}°`;
    $('wx-wind').textContent = `${wx.wind} km/h ${wx.dir}`;
    Liquid.updateWeather(wx,d);
  } catch (e) {
    Liquid.offlineWeather();
    if (!wx) { $('wx-temp').textContent = '--°'; $('wx-wind').textContent = 'Weather offline'; }
  }
  if (ambientOn) renderAmbient();
}

// ---------- Ambient / idle (§3.3, §5) ----------
const IDLE_MS = (Number(params.get('idle')) || 120) * 1000; // ?idle=10 for testing
let idleTimer, ambientOn = false, woken = false;
const drift = { x: 0, y: 0, dx: 1, dy: 1 };
const isOvernight = () => { const h = now().getHours(); return h >= 22 || h < 6; };

function renderAmbient() {
  const n = now();
  $('amb-clock').textContent = fmtClock(n);
  $('amb-date').textContent = fmtLong(n);
  $('amb-weather').replaceChildren(...(wx ? [icon(wx.ico, 44), document.createTextNode(`${wx.t}°`)] : []));
  const upcoming = D().events.filter((e) => visible(e) && !e.allDay && e.end > n && e.start < addDays(startOf(n), 2)).sort((a, b) => a.start - b.start).slice(0, 3);
  const ul = $('amb-events'); ul.replaceChildren();
  if (!upcoming.length) ul.append(el('li', 'muted', 'Nothing on. Enjoy it.'));
  upcoming.forEach((e) => {
    const li = el('li');
    li.append(el('time', null, same(e.start, n) ? fmtTime(e.start) : `Tmrw ${fmtTime(e.start)}`), catIcon(e.cat, 28), el('span', null, e.title));
    ul.append(li);
  });
  const ex = $('amb-extras'); ex.replaceChildren();
  const rem = D().reminders.filter((r) => !r.done && same(r.when, n) && r.when > n).sort((a, b) => a.when - b.when)[0];
  if (rem) { const s = el('span'); s.append(icon('bell', 24), document.createTextNode(`${rem.t} ${fmtTime(rem.when)}`)); ex.append(s); }
  const cd = countdownList()[0];
  const s = el('span'); s.append(icon(cd.ico, 24), document.createTextNode(`${cd.label} ${cd.days === 0 ? 'today' : `in ${cd.days} day${cd.days === 1 ? '' : 's'}`}`)); ex.append(s);
  document.body.classList.toggle('overnight', isOvernight());
}

function enterAmbient() {
  if(document.querySelector('dialog[open]')){poke();return;}
  if(!isOvernight()){if(activePage!=='home'&&!Hub.busy()&&$('ev-modal').hidden)setPage('home');poke();return;}
  if (ambientOn || !$('ev-modal').hidden || Hub.busy()) { poke(); return; } // never sleep in the middle of typing
  closeAll(); closeClaude();
  if(activePage !== 'home') setPage('home');
  if (state.cal !== 'all') setCal('all'); // guest-safe: never sleep on a private tab
  state.focus = startOf(now()); state.view = new Date(state.focus.getFullYear(), state.focus.getMonth(), 1);
  ambientOn = true; woken = false;
  document.body.classList.remove('woken');
  document.body.classList.add('dim', 'ambient-on');
  renderAmbient();
  $('ambient').hidden = false;
}

function exitAmbient() {
  if (isOvernight() && !woken) { woken = true; document.body.classList.add('woken'); return; } // overnight: first tap brightens ambient only
  ambientOn = false;
  document.body.classList.remove('dim', 'woken', 'ambient-on');
  $('ambient').hidden = true;
  todayTouched = false;
  renderAll();
}

function poke() { clearTimeout(idleTimer); idleTimer = setTimeout(enterAmbient, IDLE_MS); }

function driftTick() { // 1 px per minute inside a ±40 px box
  drift.x += drift.dx; drift.y += drift.dy;
  if (Math.abs(drift.x) >= 40) drift.dx *= -1;
  if (Math.abs(drift.y) >= 40) drift.dy *= -1;
  $('amb-block').style.transform = `translate(${drift.x}px, ${drift.y}px)`;
}

function hourlyBlackout() {
  if (!ambientOn) return;
  $('blackout').hidden = false;
  setTimeout(() => { $('blackout').hidden = true; }, 2000);
}

// ---------- Swipe ----------
function onSwipe(node, cb) {
  let x0 = null, y0 = 0;
  node.addEventListener('pointerdown', (e) => { x0 = e.clientX; y0 = e.clientY; });
  node.addEventListener('pointerup', (e) => {
    if (x0 == null) return;
    const dx = e.clientX - x0, dy = e.clientY - y0; x0 = null;
    if (Math.abs(dx) > 80 && Math.abs(dx) > Math.abs(dy) * 1.5) cb(dx > 0 ? 'right' : 'left');
  });
}

// ---------- Wiring ----------
function renderAll() {
  $('demo-mark').hidden = !Store.demo;
  $('calendar-demo-mark').hidden = !Store.demo;
  renderToday(); renderCountdowns(); renderDock(); renderMonth();
  if (dayOpen) renderDay();
  if (panelKind) renderPanel();
}
const stepMonth = (n) => { state.view.setMonth(state.view.getMonth() + n); renderMonth(); };

$('prev').addEventListener('click', () => stepMonth(-1));
$('next').addEventListener('click', () => stepMonth(1));
$('go-today').addEventListener('click', () => { state.focus = startOf(now()); state.view = new Date(state.focus.getFullYear(), state.focus.getMonth(), 1); renderMonth(); });
$('month-title').addEventListener('click', () => {
  document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {});
});
onSwipe($('main-pane'), (dir) => stepMonth(dir === 'left' ? 1 : -1));

$('add-today').addEventListener('click', () => openForm({ date: startOf(now()) }));
$('add-event').addEventListener('click', () => openForm({ date: state.focus }));
$('day-add').addEventListener('click', () => openForm({ date: state.focus }));

onSlotTap($('hours'));
$('ev-form').addEventListener('submit', saveForm);
$('ev-cancel').addEventListener('click', closeForm);
$('ev-delete').addEventListener('click', deleteForm);
$('ev-allday').addEventListener('change', () => { $('ev-times').hidden = $('ev-allday').checked; });
$('ev-modal').addEventListener('click', (e) => { if (e.target === $('ev-modal')) closeForm(); });

$('day-prev').addEventListener('click', () => stepDay(-1));
$('day-next').addEventListener('click', () => stepDay(1));
$('day-close').addEventListener('click', closeAll);
onSwipe($('day-pop'), (dir) => stepDay(dir === 'left' ? 1 : -1));

$('home-close').addEventListener('click', closeAll);

$('open-todo').addEventListener('click', () => openPanel('todo'));
$('open-rem').addEventListener('click', () => openPanel('rem'));
$('open-chores').addEventListener('click', () => openPanel('todo'));
$('hub-open-calendar').addEventListener('click', () => setPage('calendar'));
document.querySelectorAll('.quick-tile').forEach(btn=>btn.addEventListener('click',()=>quickDestination(btn.dataset.dest)));
$('panel-close').addEventListener('click', closeAll);
onSwipe($('panel'), (dir) => { if (dir === 'right') closeAll(); });
$('scrim').addEventListener('click', closeAll);

$('claude-close').addEventListener('click', closeClaude);
$('mic-ring').addEventListener('click', () => {
  const r = $('mic-ring'); const listening = r.classList.toggle('listening'); r.classList.toggle('idle', !listening);
  $('claude-status').textContent = listening ? 'Listening…' : 'Tap the mic and ask';
});
$('claude').addEventListener('click', (e) => { if (e.target === $('claude')) closeClaude(); });
$('toast-undo').addEventListener('click', () => { toastUndo?.(); $('toast').hidden = true; });
$('ambient').addEventListener('click', exitAmbient);

['pointerdown', 'keydown'].forEach((ev) => document.addEventListener(ev, poke, { passive: true }));
document.addEventListener('contextmenu', (e) => e.preventDefault()); // kiosk
if (params.has('kiosk')) document.body.classList.add('kiosk');
if (params.has('noblur')) document.body.classList.add('no-blur');
if (params.has('demo')) Store.setDemo(params.get('demo') !== '0'); // ?demo turns demo data on, ?demo=0 off

// Clocks: the Today timeline and now line update every minute; the clock text every 5 s.
setInterval(() => {
  if (ambientOn && !isOvernight()) exitAmbient();
  if (ambientOn) { renderAmbient(); driftTick(); }
  else { renderToday(); renderDock(); if (dayOpen) renderDay(); }
  if (now().getMinutes() === 0) hourlyBlackout();
}, 60_000);
setInterval(() => { if (ambientOn) $('amb-clock').textContent = fmtClock(now()); else renderClock(); }, 5_000);
setInterval(renderCountdowns, 10 * 60_000);
setInterval(renderWeather, 15 * 60_000);

// Start: ambient is the default home. ?awake skips it.
Store.load();
Hub.init();
renderTabs(); renderHome(); renderAll(); renderWeather();
document.fonts?.ready.then(() => { renderCountdowns(); fitTiles(); });
if (params.has('awake')) poke(); else enterAmbient();




