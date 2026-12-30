// Data layer. Saves to this browser (localStorage) for now.
// iCloud sync will replace load() and save() later; the rest of the app only talks to Store.
const Store = (() => {
  const KEY = 'wallcal.data.v1', DEMO_KEY = 'wallcal.demo';
  const empty = () => ({ events: [], todos: [], reminders: [], chores: [] });
  let demo = localStorage.getItem(DEMO_KEY) === '1';
  let data = empty();

  const revive = (d) => {
    d.events.forEach((e) => { e.start = new Date(e.start); e.end = new Date(e.end); });
    d.reminders.forEach((r) => { r.when = new Date(r.when); });
    return d;
  };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  function load() {
    if (demo) { data = { ...empty(), ...sampleData() }; Object.values(data).flat().forEach((x) => { x.id ??= uid(); }); return; }
    try { data = revive({ ...empty(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }); } catch { data = empty(); }
  }
  // Demo data is never saved, so switching demo off brings your own data back untouched.
  function save() { if (!demo) localStorage.setItem(KEY, JSON.stringify(data)); }

  return {
    get data() { return data; },
    get demo() { return demo; },
    setDemo(on) { demo = on; localStorage.setItem(DEMO_KEY, on ? '1' : '0'); load(); },
    add(kind, item) { item.id = uid(); data[kind].push(item); save(); return item; },
    restore(kind, item) { data[kind].push(item); save(); },
    changed() { save(); },
    remove(kind, id) { const item = data[kind].find((x) => x.id === id); data[kind] = data[kind].filter((x) => x.id !== id); save(); return item; },
    load,
  };
})();
