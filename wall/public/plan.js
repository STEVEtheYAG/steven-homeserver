// The Sunday plan. The phone asks, this turns the answers into the records the wall already shows. No screens in here.
((root, make) => { if (typeof module === 'object') module.exports = make(require('./chores')); else root.Plan = make(root.Chores); })(globalThis, Chores => {
  const un = k => { const [a, b, c] = k.split('-'); return new Date(a, b - 1, c); };
  const add = (k, n) => { const d = un(k); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, 0)}-${String(d.getDate()).padStart(2, 0)}`; };
  // The Monday of the week to plan: next week at the weekend, otherwise the week we're in
  const week = t => { const n = (un(t).getDay() + 6) % 7; return add(t, n > 4 ? 7 - n : -n); };
  const isSunday = t => un(t).getDay() === 0, done = (R, w) => (R['m/plan']?.v.v || '') >= w;
  const of = (R, c) => Object.entries(R).filter(([k]) => k.startsWith(c + '/')).map(([k, r]) => ({ k, o: r.o, v: r.v }));
  const low = t => t.trim().toLowerCase(), WHO = { s: 'Steven', t: 'Tamara' }, copy = x => JSON.parse(JSON.stringify(x));
  // Things put on the calendar by a plan have an id that says so: pf- fun, pd- date, pxs- and pxt- exercise
  const MINE = /^(pf|pd|pxs|pxt)-/, kind = v => MINE.exec(v.id || '')?.[1];
  const bare = { pf: t => t, pd: t => t.replace(/^Date: /, ''), pxs: t => t.replace(/ \(Steven\)$/, ''), pxt: t => t.replace(/ \(Tamara\)$/, '') };
  const nights = (R, d) => of(R, 'wk').filter(z => z.v.k === d).sort((a, b) => a.o - b.o);

  // A new set of answers, filled in with whatever is already on the wall for that week
  function begin(R, w) {
    const D = { w, step: 1, din: [], lun: [], shop: [], fun: Array(7).fill(''), date: { i: null, t: '', s: 19 }, ex: { s: Array.from({ length: 7 }, () => []), t: Array.from({ length: 7 }, () => []) }, off: [], plus: [], days: {}, had: [] };
    for (let i = 0; i < 5; i++) { D.din.push(nights(R, add(w, i)).find(z => z.v.on)?.v.t || ''); D.lun.push(R['lu/' + add(w, i)]?.v.t || ''); }
    for (const { k, v } of of(R, 'ev')) {
      const p = kind(v), i = [0, 1, 2, 3, 4, 5, 6].find(i => add(w, i) === v.d); if (!p || i === undefined) continue; const t = bare[p](v.t);
      if (p === 'pf') { if (D.fun[i]) continue; D.fun[i] = t; } else if (p === 'pd') { if (D.date.t) continue; D.date = { i, t, s: v.s }; } else D.ex[p[2]][i].push(t);
      D.had.push(k);
    }
    D.was = copy({ din: D.din, lun: D.lun, shop: [], fun: D.fun, date: D.date, ex: D.ex }); return D;
  }

  // The changes that put the answers on the wall. Days that have already gone are left alone, and so is anything added elsewhere since
  function finish(R, D, { today, rid, icon = () => 'calendar-days' }) {
    const ops = [], ord = c => of(R, c).map(z => z.o), end = c => Math.max(-1, ...ord(c)) + 1, start = c => Math.min(1, ...ord(c)) - 1; let wk = end('wk');
    for (let i = 0; i < 5; i++) {
      const d = add(D.w, i), t = D.din[i], l = nights(R, d); if (d < today) continue;
      if (t !== D.was.din[i] && (t || D.was.din[i])) {
        const hit = t && l.find(z => z.v.t && low(z.v.t) === low(t));
        for (const z of l) {
          if (z === hit) { if (!z.v.on) ops.push([z.k, { o: z.o, v: { ...z.v, on: 1 } }]); }
          else if (z.v.on && z.v.id.startsWith('pm-')) ops.push([z.k, null]);
          else if (z.v.on && (t || z.v.t)) { const { on, ...v } = z.v; ops.push([z.k, { o: z.o, v }]); }
        }
        if (t && !hit) { const id = 'pm-' + rid(); ops.push(['wk/' + id, { o: wk++, v: { id, k: d, w: 'family', t, on: 1 } }]); }
      }
      if (D.lun[i] !== D.was.lun[i]) { if (D.lun[i]) ops.push(['lu/' + d, { o: 0, v: { t: D.lun[i] } }]); else if (R['lu/' + d]) ops.push(['lu/' + d, null]); }
    }
    const list = new Set(of(R, 'shop').filter(z => !z.v.a[2]).map(z => low(z.v.a[0]))); let so = start('shop');
    for (const t of D.shop) if (!list.has(low(t))) { list.add(low(t)); ops.push(['shop/' + rid(), { o: so--, v: { a: [t, '', 0] } }]); }

    const want = [], day = i => add(D.w, i), whole = (p, i, t, who, ic) => want.push({ p, v: { d: day(i), t, s: 0, e: 24, a: 1, who, i: ic } });
    D.fun.forEach((t, i) => t && whole('pf', i, t, 'steven', icon(t)));
    if (D.date.t && D.date.i !== null) want.push({ p: 'pd', v: { d: day(D.date.i), t: `Date: ${D.date.t}`, s: D.date.s, e: Math.min(24, D.date.s + 2), who: 'steven', i: icon(D.date.t) } });
    for (const w of 'st') D.ex[w].forEach((l, i) => l.forEach(t => whole('px' + w, i, `${t} (${WHO[w]})`, 'steven', 'dumbbell')));
    const keep = new Set(), now = D.had.filter(k => R[k]).map(k => ({ k, v: R[k].v })); let eo = end('ev');
    for (const { p, v } of want) {
      const same = now.find(z => !keep.has(z.k) && kind(z.v) === p && z.v.d === v.d && low(bare[p](z.v.t)) === low(bare[p](v.t)) && (p !== 'pd' || z.v.s === v.s));
      if (same) { keep.add(same.k); continue; } if (v.d < today) continue;
      const id = `${p}-${rid()}`; ops.push(['ev/' + id, { o: eo++, v: { ...v, id } }]);
    }
    for (const z of now) if (!keep.has(z.k) && z.v.d >= today) ops.push([z.k, null]);

    for (const k of D.off) if (R[k]) ops.push([k, null]);
    let ro = end('rt'); for (const { n, f, id = rid(), who = 'family' } of D.plus) ops.push(['rt/' + id, { o: ro++, v: { id, n, f, d: [], s: '', who } }]);
    // The day picked for each chore. Taking a chore away takes its days with it
    for (const k of D.off) if (R['cp/' + k.slice(3)]) ops.push(['cp/' + k.slice(3), null]);
    for (const [id, d] of Object.entries(D.days || {})) {
      const q = R['rt/' + id]; if (D.off.includes('rt/' + id) || !q && !D.plus.some(x => x.id === id)) continue;
      const was = R['cp/' + id]?.v, x = Chores.place(was, D.w, d); if (JSON.stringify(x) !== JSON.stringify(was || null)) ops.push(['cp/' + id, x && { o: 0, v: x }]);
      if (!d && q?.v.on) { const { on, ...v } = q.v; ops.push(['rt/' + id, { o: q.o, v }]); }
    }
    if (!done(R, D.w)) ops.push(['m/plan', { o: 0, v: { v: D.w } }]);
    return ops;
  }

  // ---- the month. From the last 7 days of a month on, it's the next one that gets planned
  const month = t => add(t, 7).slice(0, 7), monthDue = t => isSunday(t) && add(t, 7).slice(0, 7) !== t.slice(0, 7), monthDone = (R, m) => (R['m/month']?.v.v || '') >= m;
  const days = m => { const l = []; for (let k = m + '-01'; k.startsWith(m); k = add(k, 1)) l.push(k); return l; };
  // s: the time each kind usually starts, none for things that take all day. ask: what the box says once it's picked
  const WHATS = [{ n: 'Trip', i: 'car', ask: 'Where to?' }, { n: 'Birthday', i: 'cake', ask: 'Whose birthday?' }, { n: 'Dinner', i: 'utensils', s: 19, ask: 'Where, or who with?' }, { n: 'Visitors', i: 'coffee', ask: 'Who’s coming?' }, { n: 'Check-up', i: 'stethoscope', s: 10, ask: 'What for?' }, { n: 'Work', i: 'briefcase', ask: 'What’s on at work?' }];
  // "Nan" on Birthday is "Nan’s birthday", "Sam" on Visitors is "Visitors: Sam", and a trip is just the place
  function title(what, t) {
    if (!t || !what) return t || what; if (what === 'Trip' || low(t).includes(low(what))) return t;
    return (what === 'Birthday' ? `${/[’']s?$/.test(t) ? t : t + '’s'} birthday` : `${what}: ${t}`).slice(0, 80);
  }
  function finishMonth(R, M, { today, rid }) {
    const ops = []; let o = Math.max(-1, ...of(R, 'ev').map(z => z.o)) + 1;
    const put = (d, z, x) => { const id = 'mo-' + rid(), at = x.s ?? null; ops.push(['ev/' + id, { o: o++, v: { id, t: x.t, d, ...(at === null ? { s: 0, e: 24, a: 1, ...(z > d ? { z } : {}) } : { s: at, e: Math.min(24, at + (x.w === 'Dinner' ? 2 : 1)) }), who: 'steven', i: x.i } }]); };
    for (const x of M.add) {
      const l = x.days.filter(k => k >= today).sort();
      for (let i = 0; i < l.length;) { let j = i; if ((x.s ?? null) === null) while (l[j + 1] === add(l[j], 1)) j++; put(l[i], l[j], x); i = j + 1; } // all-day things on days in a row are one event
    }
    if (!monthDone(R, M.m)) ops.push(['m/month', { o: 0, v: { v: M.m } }]);
    return ops;
  }

  // ---- quick picks: what this house has used lately comes first, then some ideas
  const IDEAS = {
    din: ['Tacos', 'Spag bol', 'Stir fry', 'Roast chicken', 'Burgers', 'Pizza', 'Leftovers', 'Takeaway'], lun: ['Chicken wraps', 'Leftovers', 'Salad', 'Sandwiches', 'Buy lunch'],
    fun: ['Beach', 'Movie', 'Games night', 'Millie adventure', 'Brunch', 'See friends'], date: ['Dinner out', 'Movie', 'Picnic', 'Night in'], ex: ['Gym', 'Pilates', 'Walk', 'Run', 'Yoga'],
    shop: ['Milk', 'Eggs', 'Bread', 'Fruit', 'Dog food', 'Coffee']
  };
  const uniq = (l, n) => { const s = new Set(); return l.filter(t => t && !s.has(low(t)) && s.add(low(t))).slice(0, n); };
  function picks(R, step, max = 8) {
    const ev = p => of(R, 'ev').filter(z => p.includes(kind(z.v))).sort((a, b) => a.v.d < b.v.d ? 1 : -1).map(z => bare[kind(z.v)](z.v.t));
    const past = { din: () => of(R, 'wk').filter(z => z.v.t && z.v.on).sort((a, b) => a.v.k < b.v.k ? 1 : -1).map(z => z.v.t), lun: () => of(R, 'lu').sort((a, b) => a.k < b.k ? 1 : -1).map(z => z.v.t), fun: () => ev(['pf']), date: () => ev(['pd']), ex: () => ev(['pxs', 'pxt']) }[step]();
    return uniq([...uniq(past, max - 3), ...IDEAS[step]], max);
  }
  const FOOD = [[/taco|burrito|nacho/i, ['Mince', 'Taco shells', 'Lettuce', 'Cheese']], [/spag|bol|pasta|lasagn/i, ['Mince', 'Pasta', 'Pasta sauce']], [/stir.?fry/i, ['Stir fry veg', 'Rice', 'Chicken']], [/roast/i, ['Potatoes', 'Carrots']], [/chicken/i, ['Chicken']], [/burger/i, ['Burger buns', 'Mince', 'Lettuce']], [/pizza/i, ['Pizza bases', 'Cheese']], [/curry/i, ['Curry paste', 'Rice', 'Coconut milk']], [/wrap/i, ['Wraps', 'Lettuce']], [/salad/i, ['Lettuce', 'Tomatoes', 'Cucumber']], [/sandwich|toast/i, ['Bread', 'Ham', 'Cheese']], [/sausage|bbq/i, ['Sausages', 'Bread']], [/fish|salmon/i, ['Fish', 'Lemons']], [/egg|omelette/i, ['Eggs']]];
  const foodFor = meals => uniq(meals.filter(Boolean).flatMap(m => FOOD.filter(([re]) => re.test(m)).flatMap(([, l]) => l)), 10);
  return { add, week, isSunday, done, begin, finish, picks, foodFor, uniq, month, monthDue, monthDone, days, WHATS, title, finishMonth, IDEAS, kind, bare };
});
