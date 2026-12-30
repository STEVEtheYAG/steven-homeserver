// Where the kitchen's cards sit, as text such as "n430,c850,t452,b": left to right, each with its width.
// n Next up, c Chores, t To do, b Bills. To do and Bills share one paper. Anything unreadable falls back to the usual layout.
((root, make) => { if (typeof module === 'object') module.exports = make(); else root.Cards = make(); })(globalThis, () => {
  const NAMES = { n: 'Next up', c: 'Chores', t: 'To do', b: 'Bills' }, STD = 'n430,c850,t452,b', LEFT = 64, WIDE = 1772, GAP = 20;
  // Narrower than this and names start to be cut short
  const MIN = { n: 360, c: 790, s: 380 }, USUAL = { n: 430, c: 850, s: 452 }, col = id => id === 't' || id === 'b' ? 's' : id;
  // Widths are shares of the row, so hiding a card never leaves a hole
  function lay(cols) {
    const room = WIDE - GAP * (cols.length - 1), pin = new Set(); let w = {};
    for (;;) {
      const left = room - cols.filter(c => pin.has(c.k)).reduce((a, c) => a + MIN[c.k], 0), sum = cols.filter(c => !pin.has(c.k)).reduce((a, c) => a + c.w, 0);
      w = Object.fromEntries(cols.map(c => [c.k, pin.has(c.k) ? MIN[c.k] : c.w / sum * left]));
      const low = cols.find(c => !pin.has(c.k) && w[c.k] < MIN[c.k]); if (!low) break; pin.add(low.k);
    }
    let x = LEFT; return cols.map((c, i) => { const v = i === cols.length - 1 ? LEFT + WIDE - x : Math.round(w[c.k]), o = { k: c.k, w: v, x }; x += v + GAP; return o; });
  }
  function parse(v) {
    const cols = [], on = new Set();
    for (const bit of typeof v === 'string' && v ? v.split(',') : STD.split(',')) {
      const m = /^([nctb])(\d{2,4})?$/.exec(bit); if (!m || on.has(m[1])) return parse(STD);
      on.add(m[1]); if (cols.some(c => c.k === col(m[1]))) continue;
      if (!+m[2]) return parse(STD); cols.push({ k: col(m[1]), w: +m[2] });
    }
    return { cols: lay(cols), on };
  }
  const text = ({ cols, on }) => cols.flatMap(c => c.k === 's' ? ['t', 'b'].filter(i => on.has(i)).map((i, n) => n ? i : i + c.w) : [c.k + c.w]).join(',');
  const move = (s, k, to) => { const l = s.cols.filter(c => c.k !== k); l.splice(to, 0, s.cols.find(c => c.k === k)); return { cols: lay(l), on: s.on }; };
  // Drag the edge between card i and the next one. Only those two change, and neither gets too narrow
  const size = (s, i, by) => { const a = s.cols[i], b = s.cols[i + 1]; if (!b) return s; const d = Math.round(Math.max(MIN[a.k] - a.w, Math.min(b.w - MIN[b.k], by))); return { cols: s.cols.map((c, n) => n === i ? { ...c, w: c.w + d } : n === i + 1 ? { ...c, w: c.w - d, x: c.x + d } : c), on: s.on }; };
  const hide = (s, id) => { const on = new Set(s.on); on.delete(id); if (!on.size) return s; return { cols: lay(s.cols.filter(c => c.k !== 's' ? on.has(c.k) : on.has('t') || on.has('b'))), on }; };
  const show = (s, id) => { if (s.on.has(id)) return s; const on = new Set(s.on).add(id), k = col(id), l = [...s.cols]; if (!l.some(c => c.k === k)) l.splice(k === 'n' ? 0 : k === 's' ? l.length : l[0]?.k === 'n' ? 1 : 0, 0, { k, w: USUAL[k] }); return { cols: lay(l), on }; };
  // Stickers are saved where they'd be in the usual layout, and shown with whichever card they stand on, so moving a card takes them along
  const near = (l, x) => l.reduce((a, c) => Math.abs(x - c.x - c.w / 2) - c.w / 2 < Math.abs(x - a.x - a.w / 2) - a.w / 2 ? c : a);
  const home = (from, x, w) => near(from.cols, x + w / 2).k;
  const shift = (from, to, x, w) => { const mid = x + w / 2, a = near(from.cols, mid), b = to.cols.find(c => c.k === a.k); return !b || a.x === b.x && a.w === b.w ? x : Math.round(Math.max(0, Math.min(1920 - w, b.x + (mid - a.x) * b.w / a.w - w / 2))); };
  return { shift, home, NAMES, STD, MIN, parse, text, move, size, hide, show };
});
