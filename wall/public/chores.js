// Weekly and fortnightly chores get a day each week, picked by dragging. Monthly ones have no day. The wall and the phone both use this.
// A chore (rt/) keeps its ticks for the month. Beside it, cp/ with the same id keeps l, the day it was last done, and p, the days it was given.
// They're separate records so an older version of the wall can still save chores.
((root, make) => { if (typeof module === 'object') module.exports = make(); else root.Chores = make(); })(globalThis, () => {
  const NAMES = { w: 'Weekly', 2: 'Fortnightly', m: 'Monthly' }, NEED = { w: 4, 2: 2, m: 1 };
  const need = q => NEED[q.f], ticks = q => Math.min(need(q), q.d.filter(Boolean).length), left = q => need(q) - ticks(q);
  // Boxes fill from the left. Tapping an empty one adds a tick, tapping a ticked one takes one away, and the name (no box) adds one
  const tap = (q, box) => { const n = ticks(q); return Array(box != null && box < n ? n - 1 : Math.min(need(q), n + 1)).fill(1); };
  const un = k => { const [a, b, c] = k.split('-'); return new Date(a, b - 1, c); };
  const add = (k, n) => { const d = un(k); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, 0)}-${String(d.getDate()).padStart(2, 0)}`; };
  const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], mon = t => add(t, -((un(t).getDay() + 6) % 7)), inWeek = (d, w) => !!d && d >= w && d <= add(w, 6);
  // Done for now: this month for a monthly one, this week for the rest
  const done = (q, x, t) => q.f === 'm' ? ticks(q) > 0 : inWeek(x?.l, mon(t));
  // The day it has in the week starting w. A set day, like Bins on Sunday, counts until another is picked
  const given = (x, w) => (x?.p || []).find(d => inWeek(d, w)) || '';
  // With nothing picked for the week, it stays on the weekday it had last. n is the Monday of a week it was taken off its day on purpose
  const carried = (x, w) => { const l = x?.n === w ? '' : (x?.p || []).filter(d => d < w).at(-1); return l ? add(w, (un(l).getDay() + 6) % 7) : ''; };
  const dayOf = (q, x, w) => given(x, w) || (DAYS.includes(q.on) ? add(w, DAYS.indexOf(q.on)) : '') || carried(x, w);
  // Fortnightly ones sit out the week after they're done, or after a week they're still planned for
  const needed = (q, x, w, t) => q.f === 'w' || q.f === '2' && (!!given(x, w) || inWeek(x?.l, w) || !inWeek(x?.l, add(w, -7)) && !(mon(t) === add(w, -7) && (given(x, add(w, -7)) || needed(q, x, add(w, -7), t) && carried(x, add(w, -7)))));
  // Everything for one week: its day, whether it's done, and whether its day went by without it
  const week = (list, w, t) => list.filter(z => needed(z.q, z.x, w, t)).map(z => { const day = dayOf(z.q, z.x, w), ok = inWeek(z.x?.l, w); return { ...z, day, done: ok, late: !ok && !!day && day < t }; });
  const tidy = x => x.l || x.p?.length ? x : null, off = x => x?.n ? { n: x.n } : {};
  // Give it a day in that week, or none. The last few are kept, so the next week knows its weekday
  const place = (x, w, d) => { const p = [...(x?.p || []).filter(k => !inWeek(k, w)), ...(d ? [d] : [])].sort().slice(-3); return tidy({ ...(x?.l ? { l: x.l } : {}), p, ...(d ? x?.n === w ? {} : off(x) : p.length ? { n: w } : {}) }); };
  // Tick it, or take the tick off if it's done
  const tick = (q, x, t) => { const un1 = done(q, x, t), d = un1 ? Array(Math.max(0, ticks(q) - 1)).fill(1) : tap(q); return { off: un1, d, x: q.f === 'm' ? x || null : tidy({ ...(un1 ? {} : { l: t }), p: x?.p || [], ...off(x) }) }; };
  // For "Pick one for me": one of those furthest behind, never the one just turned down
  const pick = (list, not, rnd = Math.random) => { const l = list.filter(q => left(q) && q !== not), low = Math.min(...l.map(q => ticks(q) / need(q))), c = l.filter(q => ticks(q) / need(q) === low); return c[Math.floor(rnd() * c.length)] || null; };
  return { NAMES, need, ticks, left, tap, pick, DAYS, add, mon, done, dayOf, needed, week, place, tick };
});
