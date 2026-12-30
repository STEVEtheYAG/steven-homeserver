// Finds a free time for a to-do by looking for gaps in the calendar. No internet, no Claude: just the events on the wall.
((root, make) => { if (typeof module === 'object') module.exports = make(); else root.Times = make(); })(globalThis, () => {
  const un = k => { const [a, b, c] = k.split('-'); return new Date(a, b - 1, c); };
  const key = (y, m, d) => `${y}-${String(m).padStart(2, 0)}-${String(d).padStart(2, 0)}`;
  const add = (k, n) => { const d = un(k); d.setDate(d.getDate() + n); return key(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
  const DAYS = 14, STEP = .5, GAP = .25, PERDAY = 2;
  // Calls and errands need places to be open. Everything else goes in the evening, or in the day at weekends
  const OFFICE = /\b(call|ring|phone|book|post|bank|dentist|doctor|vet)\b/i, LONG = /\b(groceries|shopping|clean|mow|garden|tidy)\b/i;
  const length = t => LONG.test(t) ? 1 : .5;
  // Victoria's public holidays, for calls and errands. The Friday before the AFL Grand Final isn't here, because its date changes
  function closed(k) {
    const y = +k.slice(0, 4), nth = (m, wd, n) => { const f = new Date(y, m - 1, 1).getDay(); return key(y, m, 1 + (wd - f + 7) % 7 + (n - 1) * 7); };
    const a = y % 19, b = y / 100 | 0, c = y % 100, h = (19 * a + b - (b >> 2) - ((b - ((b + 8) / 25 | 0) + 1) / 3 | 0) + 15) % 30, l = (32 + 2 * (b % 4) + 2 * (c >> 2) - h - c % 4) % 7, m = (a + 11 * h + 22 * l) / 451 | 0, q = h + l - 7 * m + 114, easter = key(y, q / 31 | 0, q % 31 + 1);
    const out = new Set([`${y}-04-25`, add(easter, -2), add(easter, 1), nth(3, 1, 2), nth(6, 1, 2), nth(11, 2, 1)]), fixed = ['01-01', '01-26', '12-25', '12-26'].map(d => `${y}-${d}`); fixed.forEach(d => out.add(d));
    for (const d of fixed) if (un(d).getDay() % 6 === 0) { let n = d; while (out.has(n) || un(n).getDay() % 6 === 0) n = add(n, 1); out.add(n); } // on a weekend, the next working day is off
    return out.has(k);
  }
  const hours = (k, t) => { if (k.endsWith('-12-25') || OFFICE.test(t) && closed(k)) return null;  const w = un(k).getDay(), end = w === 0 || w === 6; return OFFICE.test(t) ? (end ? null : [9, 17]) : end ? [9, 18] : [17, 20.5]; };
  // The part of one day an event takes up. An all-day event, such as a trip, takes the whole day, unless its name says it's only a note:
  // a birthday, something due, or a public holiday on its own ("Boxing Day", but not "Boxing Day at Mum's")
  const NOTE = /\b(birthdays?|b-?day|anniversary|due|bills?|bins?|rego|payday|school holidays|term \d|daylight saving)\b/i;
  const HOLIDAY = /^(the )?(christmas|xmas|boxing|new year[’']?s?|australia|anzac|labou?r|melbourne cup|cup|good friday|easter( (saturday|sunday|monday))?|queen[’']?s birthday|king[’']?s birthday|afl grand final|friday before the afl grand final|mother[’']?s|father[’']?s|valentine[’']?s|halloween|public holiday)( day| eve)?( holiday| public holiday| observed)?( \(.*\))?$/i;
  // Exercise and something fun from the Sunday plan have a day but no time, so they don't fill it
  const note = e => /^p[fx]/.test(e.id || '') && !!e.a || NOTE.test(e.t) || HOLIDAY.test(e.t.trim());
  const taken = (e, k) => e.a && note(e) || e.d > k || (e.z || e.d) < k ? null : e.a ? [0, 24] : [e.d === k ? e.s : 0, (e.z || e.d) === k ? e.e : 24];
  // Steven and Tamara share one calendar, and Ivy's and Family events count for everyone, so every event is in the way
  const clear = (ev, k, s, e, gap = GAP) => !ev.some(x => { const p = taken(x, k); return p && p[0] < e + gap && p[1] > s - gap; });
  const fits = (job, slot, { ev, today, now }) => (slot.d > today || slot.d === today && slot.s >= now) && clear(ev, slot.d, slot.s, slot.e, 0); // stays put when something lands right beside it
  // The first gap after `from`. `day: true` skips to a later day, otherwise at least two hours later. null when there is none
  function find(job, { ev, today, now, picked = [] }, from, day) {
    const len = length(job.t), open = Math.ceil((now + .5) / STEP) * STEP;
    for (let i = 0; i < DAYS; i++) {
      const k = add(today, i), h = hours(k, job.t); if (!h || from && (k < from.d || day && k === from.d)) continue;
      if (picked.filter(p => p.d === k).length >= PERDAY) continue;
      let s = i ? h[0] : Math.max(h[0], open); if (from && k === from.d) s = Math.max(s, from.s + 2);
      for (; s + len <= h[1]; s += STEP) if (clear(ev, k, s, s + len) && !picked.some(p => p.d === k && p.s < s + len && p.e > s)) return { d: k, s, e: s + len };
    }
    return null;
  }
  return { find, fits, closed, note };
});
