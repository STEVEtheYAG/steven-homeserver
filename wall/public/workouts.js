// The household's workouts: the sessions, which day each one is on, and what's been done. The wall and the phone both use this.
// Records: wo/<id> a session that's been changed, ww/<0-6> the usual session for a weekday (Sunday is 0), wp/<date> just that day, wl/<date> what was done.
// Those are Tamara's. Everyone else's are the same with their name in front, such as wl/steven-<date>, and `mine` turns one into the other.
// Phone only: wb/<date> weight and what was ticked that day, wm/<date> measurements.
// In a log: w session, x sets done, k weights, r reps, c moves swapped that day, z skipped, t minutes chosen, s short version, f finished.
// Everything has a starting value here, so a record only exists once something is changed. `get` looks up a record's value by its key, `keys` lists them all.
((root, make) => { if (typeof module === 'object') module.exports = make(); else root.Workouts = make(); })(globalThis, () => {
  // Every gym move: [muscle, equipment, reps, unit, how]. Equipment: c cable, m machine, d dumbbell, k kettlebell, b bodyweight, x cardio, r reformer. sm: small muscles, which earn two more reps before more weight
  const MOVES = Object.fromEntries(Object.entries({
    'Hip thrust': ['gl', 'm', 10, , 'Shoulders on the bench, squeeze for a second at the top'], 'Smith machine squat': ['gl', 'm', 10, , 'Feet a little forward, sit back and down'], 'Smith machine reverse lunge': ['gl', 'm', 8, 'each leg', 'Step back, push up through the front heel'],
    'Cable kickback': ['gl', 'c', 10, 'each leg', 'Ankle strap, lean forward a little, don’t arch your back'], 'Cable pull-through': ['gl', 'c', 12, , 'Face away, push hips back, then squeeze through'], 'Cable hip abduction': ['gl', 'c', 10, 'each leg', 'Ankle strap, lift out to the side, stay tall'], 'Cable Romanian deadlift': ['gl', 'c', 12, , 'Low pulley, hips back, flat back'],
    'Dumbbell Romanian deadlift': ['gl', 'd', 10, , 'Slide the weights down your thighs, flat back'], 'Bulgarian split squat': ['gl', 'd', 8, 'each leg', 'Back foot on the bench, lean forward a little'], 'Dumbbell reverse lunge': ['gl', 'd', 8, 'each leg', 'Step back, push through the front heel'], 'Step-ups': ['gl', 'd', 8, 'each leg', 'Whole foot on the box, don’t push off the floor'], 'Curtsy lunge': ['gl', 'd', 8, 'each leg', 'Step back and across, hips facing forward'], 'Dumbbell glute bridge': ['gl', 'd', 15, , 'Weight on your hips, squeeze at the top'], 'Kettlebell swing': ['gl', 'k', 15, , 'Snap your hips, arms just follow'], 'Hip abduction machine': ['gl', 'm', 15, , 'Lean forward a little, push knees out slowly'],
    'Leg press': ['lg', 'm', 10, , 'Feet high on the plate for more glutes'], 'Leg curl machine': ['lg', 'm', 12, , 'Slow on the way back'], 'Leg extension': ['lg', 'm', 12, , 'Pause at the top'], 'Goblet squat': ['lg', 'd', 12, , 'Weight at your chest, elbows inside knees'], 'Cable goblet squat': ['lg', 'c', 12, , 'Low pulley, hold the handle at your chest'], 'Calf raise': ['lg', 'd', 15, , 'All the way up, slowly down'],
    'Shoulder press machine': ['sh', 'm', 10, , 'Back flat on the pad, don’t shrug'], 'Standing shoulder press': ['sh', 'd', 10, , 'Ribs down, press straight up'], 'Cable shoulder press': ['sh', 'c', 10, , 'Low pulleys, press up and slightly in'], 'Arnold press': ['sh', 'd', 10, , 'Start palms facing you, turn as you press'], 'Cable lateral raise': ['sh', 'c', 10, 'each side', 'Lead with your elbow, stop at shoulder height', 1], 'Cable front raise': ['sh', 'c', 12, , 'Straight arms to shoulder height, no swinging', 1], 'Lateral raise': ['sh', 'd', 12, , 'Light and slow, stop at shoulder height', 1],
    'Cable face pull': ['rd', 'c', 15, , 'Rope to your forehead, elbows high', 1], 'Cable reverse fly': ['rd', 'c', 12, , 'Cross the cables, open your arms wide', 1], 'Cable Y raise': ['rd', 'c', 12, , 'Low pulleys, arms up into a Y', 1], 'Reverse fly': ['rd', 'd', 12, , 'Hinge forward, open your arms wide', 1], 'Reverse fly machine': ['rd', 'm', 12, , 'Soft elbows, squeeze shoulder blades', 1],
    'Lat pulldown': ['bk', 'c', 10, , 'Pull elbows to your back pockets'], 'Close-grip pulldown': ['bk', 'c', 10, , 'Pull to your chest, stay tall'], 'Seated row': ['bk', 'c', 10, , 'Pull to your belly button, squeeze'], 'One-arm cable row': ['bk', 'c', 10, 'each side', 'Hips still, pull elbow back'], 'Straight-arm pulldown': ['bk', 'c', 12, , 'Straight arms, pull the bar to your thighs'], 'One-arm dumbbell row': ['bk', 'd', 10, 'each side', 'Hand on the bench, pull elbow to your hip'], 'Chest-supported row': ['bk', 'd', 10, , 'Lie on a raised bench, pull elbows back'], 'Assisted pull-up': ['bk', 'b', 8, , 'Use less help as you get stronger'], 'Back extension': ['bk', 'b', 12, , 'Stop when your body is straight'],
    'Chest press machine': ['ch', 'm', 10, , 'Shoulder blades back, slow return'], 'Dumbbell chest press': ['ch', 'd', 10, , 'Elbows a little below shoulders'], 'Cable chest press': ['ch', 'c', 12, , 'One foot forward, press and squeeze'], 'Cable fly': ['ch', 'c', 12, , 'Soft elbows, bring hands together', 1], 'Push-ups': ['ch', 'b', 10, , 'Hands on a bench to make it easier'],
    'Tricep pushdown': ['ar', 'c', 12, , 'Elbows stay by your sides', 1], 'Cable bicep curl': ['ar', 'c', 12, , 'Elbows still, slow on the way down', 1], 'Overhead cable tricep extension': ['ar', 'c', 12, , 'Face away, elbows by your ears', 1], 'Bicep curl': ['ar', 'd', 10, , 'No swinging', 1], 'Hammer curl': ['ar', 'd', 10, , 'Palms facing in', 1],
    'Cable Pallof press': ['ab', 'c', 10, 'each side', 'Press out and don’t let it twist you', 1], 'Cable woodchop': ['ab', 'c', 10, 'each side', 'High to low, turn from your ribs', 1], 'Low-to-high cable chop': ['ab', 'c', 10, 'each side', 'Low to high, turn from your ribs', 1], 'Dead bug': ['ab', 'b', 8, 'each side', 'Lower back stays on the floor'], 'Side plank': ['ab', 'b', 20, 'sec each side', 'Hips high, straight line'], 'Bird dog': ['ab', 'b', 8, 'each side', 'Hips level, reach long'], 'Reverse crunch': ['ab', 'b', 12, , 'Curl your hips up, slowly down'], 'Hanging knee raise': ['ab', 'b', 10, , 'No swinging, curl your hips up'], 'Plank': ['ab', 'b', 40, 'sec', 'Squeeze glutes, ribs down'],
    'Rower, 30 sec hard / 30 easy': ['cv', 'x', 6, 'min', 'Push with your legs first'], 'Bike, 30 sec hard / 30 easy': ['cv', 'x', 6, 'min', 'Turn it up for the hard half'], 'Incline walk': ['cv', 'x', 6, 'min', 'Don’t hold the rails'], 'Stair climber, steady': ['cv', 'x', 6, 'min', 'Whole foot on the step']
  }).map(([n, [m, k, r, u, cue, sm]]) => [n, { m, k, r, ...(u ? { u } : {}), cue, ...(sm ? { sm } : {}) }]));
  // Moves that take turns, so sessions don't get stale. Strength changes every 4 weeks, so there's time to get stronger, and circuits every 2
  const POOL = {
    glute: ['Hip thrust', 'Smith machine squat', 'Leg press', 'Smith machine reverse lunge'], press: ['Shoulder press machine', 'Standing shoulder press', 'Cable shoulder press'], pull: ['Lat pulldown', 'Close-grip pulldown', 'Assisted pull-up'], row: ['Seated row', 'Chest-supported row', 'One-arm cable row'], leg: ['Leg press', 'Goblet squat', 'Smith machine squat'], ham: ['Leg curl machine', 'Dumbbell Romanian deadlift', 'Cable Romanian deadlift'], chest: ['Chest press machine', 'Dumbbell chest press', 'Cable chest press'],
    cglute: ['Cable kickback', 'Cable pull-through', 'Cable hip abduction', 'Cable Romanian deadlift'], cleg: ['Cable goblet squat', 'Cable hip abduction', 'Cable pull-through'], cside: ['Cable lateral raise', 'Cable front raise', 'Cable Y raise'], crear: ['Cable face pull', 'Cable reverse fly', 'Cable Y raise'], cback: ['Straight-arm pulldown', 'Close-grip pulldown', 'One-arm cable row'], carm: ['Tricep pushdown', 'Cable bicep curl', 'Overhead cable tricep extension'],
    dglute: ['Bulgarian split squat', 'Dumbbell reverse lunge', 'Step-ups', 'Curtsy lunge'], dtop: ['One-arm dumbbell row', 'Lateral raise', 'Arnold press', 'Reverse fly'], dpower: ['Kettlebell swing', 'Goblet squat', 'Dumbbell Romanian deadlift', 'Dumbbell glute bridge'],
    acable: ['Cable Pallof press', 'Cable woodchop', 'Low-to-high cable chop'], afloor: ['Dead bug', 'Side plank', 'Reverse crunch', 'Bird dog', 'Hanging knee raise'], finish: ['Incline walk', 'Bike, 30 sec hard / 30 easy', 'Stair climber, steady', 'Rower, 30 sec hard / 30 easy']
  };
  // g: main, abs or finisher. s sets of r, in units u. b: moves done one after another, in rounds. h: reformer springs. q: takes turns through that pool, starting i along. l: only in the long version
  const S = (q, i = 0, l) => ({ q, i, g: 'm', s: 3, ...(l ? { l } : {}) }), C = (b, s, ...l) => l.map(([q, i = 0]) => ({ q, i, g: q[0] === 'a' ? 'a' : 'm', s, b })), END = [...C(3, 2, ['acable'], ['afloor']), { q: 'finish', i: 0, g: 'f', s: 1, l: 1 }];
  const end = n => END.map(e => ({ ...e, i: n }));
  const LIB = [
    { id: 'ga', n: 'Glutes and shoulders', w: [['Bike', '3 min'], ['Glute bridges', '15'], ['Arm circles', '10 each way']], x: [S('glute'), S('press'), S('ham', 0, 1), ...C(1, 3, ['cglute'], ['cside'], ['crear']), ...C(2, 3, ['dglute'], ['dtop']), ...end(0)] },
    { id: 'gb', n: 'Back and waist', w: [['Rower', '3 min'], ['Arm circles', '10 each way'], ['Face pulls, light', '15']], x: [S('pull'), S('row'), S('press', 1, 1), ...C(1, 3, ['cback'], ['cside', 1], ['carm']), ...C(2, 3, ['dpower'], ['dtop', 1]), ...end(1)] },
    {"id": "3", "n": "Pilates", "w": [["Standing arm circles", "10 each way"], ["Bodyweight squats", "15"], ["Footwork, easy", "20"], ["Arms in straps, easy", "10"]], "x": [{"n": "Footwork", "g": "m", "s": 3, "r": 20, "b": 1, "h": "H + M"}, {"n": "Bridges", "g": "m", "s": 3, "r": 15, "b": 1, "h": "H + M"}, {"n": "Scooter", "g": "m", "s": 3, "r": 12, "u": "each leg", "b": 1, "h": "M"}, {"n": "Arms in straps", "g": "m", "s": 3, "r": 15, "b": 1, "h": "Yellow"}, {"n": "Knee stretches", "g": "m", "s": 3, "r": 15, "b": 1, "h": "H"}, {"n": "Plank to pike", "g": "a", "s": 3, "r": 10, "b": 1, "h": "M"}, {"n": "Curl-up hold with arm pumps, straps", "g": "a", "s": 3, "r": 30, "u": "sec", "b": 1, "h": "Yellow"}, {"n": "Fast scooter, 30 sec each leg", "g": "f", "s": 3, "r": 0, "u": "rounds"}]},
    { id: 'gc', n: 'Glutes and legs', w: [['Incline walk', '3 min'], ['Bodyweight squats', '15'], ['Standing kickbacks', '10 each leg']], x: [S('glute', 1), S('ham'), S('leg', 0, 1), ...C(1, 3, ['cglute', 2], ['cleg'], ['crear', 1]), ...C(2, 3, ['dglute', 2], ['dtop', 2]), ...end(2)] },
    { id: 'gd', n: 'Shoulders, back and arms', w: [['Rower', '3 min'], ['Arm circles', '10 each way'], ['Wall push-ups', '10']], x: [S('press', 2), S('row', 1), S('chest', 0, 1), ...C(1, 3, ['cside', 2], ['cback', 1], ['carm', 1]), ...C(2, 3, ['dtop', 3], ['dpower', 1]), ...end(3)] },
    {"id": "spare", "n": "Spare Pilates", "w": [["Standing arm circles", "10 each way"], ["Bodyweight squats", "15"], ["Footwork, easy", "20"], ["Bridges, easy", "10"]], "x": [{"n": "Leg circles", "g": "m", "s": 3, "r": 10, "u": "each way", "b": 1, "h": "H"}, {"n": "Side-lying leg press", "g": "m", "s": 3, "r": 15, "u": "each leg", "b": 1, "h": "H"}, {"n": "Pulling straps", "g": "m", "s": 3, "r": 12, "b": 1, "h": "M"}, {"n": "Short box round back", "g": "m", "s": 3, "r": 12, "b": 1, "h": "All on"}, {"n": "Elephant", "g": "m", "s": 3, "r": 15, "b": 1, "h": "H"}, {"n": "Plank to pike", "g": "m", "s": 3, "r": 8, "b": 1, "h": "M"}, {"n": "Footwork, small fast pulses", "g": "f", "s": 3, "r": 30, "u": "sec"}]}
  ];
  for (const w of LIB) for (const e of w.x) if (e.h) MOVES[e.n] = { m: 'rf', k: 'r', r: e.r, ...(e.u ? { u: e.u } : {}), h: e.h };
  const DAYS = { walk: { id: 'walk', n: 'Walk', w: [], x: [{ n: 'Walk', g: 'm', s: 1, r: 0 }] }, run: { id: 'run', n: 'Run', w: [], x: [{ n: 'Run', g: 'm', s: 1, r: 0 }] }, active: { id: 'active', n: 'Active day', w: [], x: [{ n: 'Get moving', g: 'm', s: 1, r: 0 }] }, rest: { id: 'rest', n: 'Rest', w: [], x: [] } };
  // The first version's sessions. Days already logged keep their name, and days still to come use the new one
  const OLD = { 1: ['ga', 'Full body'], 2: ['gb', 'Back and shoulders'], 4: ['gc', 'Lower body'], 5: ['gd', 'Full body 2'] }, now = id => OLD[id]?.[0] || id;
  const WEEK = ['rest', 'ga', 'gb', '3', 'walk', 'gc', 'gd'], IDS = [...LIB.map(w => w.id), 'walk', 'run', 'active', 'rest'], UNITS = ['each leg', 'each side', 'each way', 'sec', 'sec each side', 'min', 'times', 'rounds'];
  const LOOK = { ga: ['pink', 'hug'], gb: ['blue', 'hug'], gc: ['pink', 'hug'], gd: ['blue', 'hug'], 1: ['pink', 'hug'], 2: ['blue', 'hug'], 3: ['green', 'yoga'], 4: ['pink', 'hug'], 5: ['blue', 'hug'], spare: ['green', 'yoga'], walk: ['yellow', 'hike'], run: ['yellow', 'hike'], active: ['yellow', 'hike'], rest: ['grey', 'mug'] };
  // Seconds of rest after a strength set, and after a round. WORK: back at work, so weekdays from then are 45 minutes at most
  const REST = 90, ROUND = 45, WORK = '2027-01-04', GYM = ['ga', 'gb', 'gc', 'gd'], ZERO = '2026-12-28';
  const CUE = { ...Object.fromEntries(Object.entries(MOVES).map(([n, m]) => [n, m.cue])), 'Footwork': 'Lie down, push through feet, don’t lock knees', 'Bridges': 'Feet on bar, lift hips, keep carriage still. Headrest flat', 'Scooter': 'One knee on carriage, push that leg back', 'Arms in straps': 'Lie down, press straight arms to hips', 'Knee stretches': 'Kneel, hands on bar, push with legs', 'Plank to pike': 'Hands on bar, feet on carriage end, lift hips', 'Leg circles': 'Feet in straps, keep hips still', 'Side-lying leg press': 'Lie on side, one foot on bar, push', 'Pulling straps': 'Lie on long box facing the straps, pull to hips', 'Short box round back': 'Sit on box, feet under strap, curl back', 'Elephant': 'Hands on bar, feet flat, pull carriage in with abs' };
  const SPRING = { M: 'Medium spring', H: 'Heavy spring', 'H + M': 'Heavy and medium springs', Yellow: 'Yellow spring', 'All on': 'All springs on' };
  const SAFE = ['Change springs only when the carriage is fully in', 'Have a heavy spring on when getting on or off', 'Move slowly: 2 sec out, 3 sec back', 'Keep a hand on the footbar when standing'];

  const un = k => { const [a, b, c] = k.split('-'); return new Date(a, b - 1, c); }, key = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, 0)}-${String(d.getDate()).padStart(2, 0)}`, num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return n >= 0 ? n : NaN; };
  const add = (k, n) => { const d = un(k); d.setDate(d.getDate() + n); return key(d); }, dow = k => un(k).getDay(), week = k => { const m = add(k, -((dow(k) + 6) % 7)); return [0, 1, 2, 3, 4, 5, 6].map(i => add(m, i)); }, apart = (a, b) => Math.round((un(b) - un(a)) / 864e5);
  const log = (get, k) => get('wl/' + k) || null, usual = (get, i) => now(get('ww/' + i)?.w ?? WEEK[i]);
  // The session as written, before it's known which moves have their turn
  const raw = (get, id) => DAYS[id] || get('wo/' + id) || LIB.find(w => w.id === id) || (OLD[id] ? { id, n: OLD[id][1], w: [], x: [] } : DAYS.rest);
  const move1 = n => { const { r, u } = MOVES[n]; return { r, ...(u ? { u } : {}) }; };
  // The session with the moves for that day's week. at: the move's place as written
  function of(get, id, k = key(new Date())) {
    const w = raw(get, id), n = Math.floor(apart(ZERO, week(k)[0]) / 7), used = new Set(w.x.map(e => e.n));
    return { ...w, x: w.x.map((e, at) => {
      if (!e.q) return { ...e, at }; const p = POOL[e.q], turn = Math.floor(n / (e.b ? 2 : 4)) + (e.i || 0), l = p.map((_, j) => p[(((turn + j) % p.length) + p.length) % p.length]), t = l.find(t => !used.has(t)) || l[0]; used.add(t);
      const m = move1(t), { i, r, u, ...x } = e; return { ...x, n: t, ...m, ...(r && (u || '') === (m.u || '') ? { r } : {}), at };
    }) };
  }
  // A finished day keeps the session that was done, even if the week is changed later
  const on = (get, k) => { const l = log(get, k); return l?.f || OLD[l?.w] && Object.keys(l.x).length ? l.w : now(get('wp/' + k)?.w ?? usual(get, dow(k))); };
  const session = id => !DAYS[id], kind = id => id === '3' || id === 'spare' ? 'p' : id === 'walk' ? 'w' : session(id) ? 'g' : '';
  const say = (e, short) => { if (e.u === 'rounds') return `${e.s} rounds`; if (e.u === 'times') return `${e.r} times`; if (!e.r) return ''; const u = !e.u ? '' : ' ' + (short ? e.u.replace(/each .*/, 'each') : e.u); return `${e.s > 1 ? e.s + ' × ' : ''}${e.r}${u}`; };
  const rounds = w => { const b = w.x.filter(e => e.b); return b.length ? Math.max(...b.map(e => e.s)) : 0; };
  // Minutes for the day: what was chosen, or 45 on a work day and 60 otherwise
  const length = (get, k) => { const l = log(get, k), d = dow(k); return l?.s ? 20 : l?.t || (d > 0 && d < 6 && k >= WORK ? 45 : 60); };
  // The short version: the warm-up, then the first circuit. Pilates does 2 rounds of it
  const brief = (w, id) => w.x.filter(e => e.b === 1).map(e => ({ ...e, s: id === '3' || id === 'spare' ? Math.min(2, e.s) : e.s }));
  const swapped = (l, x) => !l?.c ? x : x.map(e => { const t = l.c[e.n]; if (!t) return e; const { h, ...r } = e; return { ...r, o: e.n, n: t, ...(MOVES[t] ? { u: undefined, ...move1(t), ...(MOVES[t].h ? { h: MOVES[t].h } : {}) } : {}) }; });
  function items(get, k) {
    const id = on(get, k), l = log(get, k); if (OLD[id]) return Object.entries(l?.x || {}).map(([n, s]) => ({ n, g: 'm', s, r: 0 }));
    const w = of(get, id, k), t = length(get, k); if (!session(id)) return w.x;
    return [{ n: 'Warm-up', g: 'w', s: 1, r: 0, w: w.w }, ...swapped(l, t === 20 && w.x.some(e => e.b === 1) ? brief(w, id) : w.x.filter(e => t === 60 || !e.l))];
  }
  // How long a move takes: one set in seconds, with getting into place
  const work = e => { const ref = MOVES[e.n]?.k === 'r', two = /^each|each side/.test(e.u || '') ? 2 : 1; return e.u === 'min' ? e.r * 60 : e.u === 'rounds' ? 60 : (/sec/.test(e.u || '') ? e.r : e.r * (ref ? 5 : 3)) * two + (ref ? 20 : 10); };
  // The day in parts, each with a name, a colour and its minutes
  function phases(get, k) {
    const out = []; for (const e of items(get, k)) { const id = e.b ? 'b' + e.b : e.g; if (out.at(-1)?.id === id) out.at(-1).x.push(e); else out.push({ id, x: [e] }); }
    return out.map(({ id, x }) => {
      const ks = new Set(x.map(e => MOVES[e.n]?.k)), N = Math.max(...x.map(e => e.s)), pair = x.length === 2, cap = t => t[0].toUpperCase() + t.slice(1), all = k => ks.size === 1 && ks.has(k), abs = x.every(e => e.g === 'a');
      const what = ks.has('r') ? 'reformer' : all('c') ? 'cable' : [...ks].every(k => k === 'd' || k === 'k') ? 'dumbbell' : '', n = id === 'w' ? 'Warm-up' : id === 'f' ? 'Finisher' : abs ? 'Abs and waist' : x[0].b ? cap(`${what} ${x.length === 1 ? 'move' : pair ? 'superset' : 'circuit'}`.trim()) : 'Strength';
      const sec = id === 'w' ? 300 : x[0].b ? x.reduce((t, e) => t + work(e) * e.s, 0) + ROUND * (N - 1) + 30 : x.reduce((t, e) => t + work(e) * e.s + (e.g === 'f' ? ROUND * (e.s - 1) + 30 : REST * (e.s - 1) + 60), 0);
      return { id, n, c: id === 'w' ? 'grey' : id === 'f' ? 'grey' : abs ? 'yellow' : what === 'cable' || what === 'reformer' ? 'blue' : x[0].b ? 'green' : 'pink', m: Math.max(1, Math.round(sec / 60)), sec, how: id === 'w' || id === 'f' ? '' : x[0].b ? `${N} rounds, one move after another` : 'One move at a time', x };
    });
  }
  const mins = (get, k) => Math.round(phases(get, k).reduce((t, p) => t + p.sec, 0) / 60);
  const sets = (get, k, e) => Math.min(e.s, log(get, k)?.x?.[e.n] || 0), did = (get, k, e) => sets(get, k, e) >= e.s, skipped = (get, k, e) => !!log(get, k)?.z?.includes(e.n), over = (get, k, e) => did(get, k, e) || skipped(get, k, e);
  const fresh = (get, k) => { const id = on(get, k), l = log(get, k); return l && l.w === id ? structuredClone(l) : { w: id, x: {}, ...(l?.t ? { t: l.t } : {}) }; };
  const some = o => o && Object.keys(o).length, full = l => { const o = { w: l.w, x: l.x }; for (const f of ['k', 'r', 'c', 'z']) if (some(l[f])) o[f] = l[f]; if (l.t) o.t = l.t; if (l.s) o.s = 1; if (l.f) o.f = 1; return o; };
  const at = (k, l) => key => key === 'wl/' + k ? l : undefined;
  // Everything below gives back changes to make: [key, value or null]
  const settle = (get, k, l) => { const g = q => at(k, l)(q) ?? get(q), all = items(g, k); if (all.some(e => did(g, k, e)) && all.every(e => over(g, k, e))) l.f = 1; else delete l.f; return [['wl/' + k, full(l)]]; };
  const unskip = (l, n) => { if (l.z) l.z = l.z.filter(z => z !== n); };
  function mark(get, k, n, c) { const l = fresh(get, k), e = items(get, k).find(e => e.n === n); if (!e) return []; if (c > 0) l.x[n] = Math.min(c, e.s); else delete l.x[n]; unskip(l, n); return settle(get, k, l); }
  const tick = (get, k, n) => { const e = items(get, k).find(e => e.n === n); return e ? mark(get, k, n, did(get, k, e) ? 0 : e.s) : []; };
  function skip(get, k, n) { const l = fresh(get, k); if (!items(get, k).some(e => e.n === n)) return []; if (l.z?.includes(n)) unskip(l, n); else l.z = [...(l.z || []), n]; return settle(get, k, l); }
  // Done for the day, whatever was left out. Tapping again takes it back
  function finish(get, k) { const l = fresh(get, k); if (l.f) { delete l.f; if (items(get, k).every(e => over(get, k, e))) { l.x = {}; delete l.z; } } else l.f = 1; return [['wl/' + k, full(l)]]; }
  function short(get, k) { const l = fresh(get, k); if (l.s) delete l.s; else l.s = 1; return settle(get, k, l); }
  function setLength(get, k, t) { const l = fresh(get, k); delete l.s; delete l.t; if (t === 20) l.s = 1; else if (t !== length(q => q === 'wl/' + k ? null : get(q), k)) l.t = t; return settle(get, k, l); }

  // ---- weights and reps
  const put = (l, f, n, i, v) => { const a = [...(l[f]?.[n] || [])]; while (a.length <= i) a.push(''); a[i] = v; while (a.length && a.at(-1) === '') a.pop(); l[f] = { ...l[f] }; if (a.length) l[f][n] = a; else delete l[f][n]; };
  function lift(get, k, n, i, v) { const l = fresh(get, k); put(l, 'k', n, i, String(v).trim().slice(0, 12)); return [['wl/' + k, full(l)]]; }
  function reps(get, k, n, i, v) { const l = fresh(get, k), r = Math.round(num(v)); put(l, 'r', n, i, r >= 0 ? Math.min(600, r) : ''); return [['wl/' + k, full(l)]]; }
  // What goes in the box beside a set: kg, springs, km, or nothing for bodyweight
  const unit = n => { const m = MOVES[n]; return !m ? 'kg' : m.k === 'r' ? 'Springs' : m.k === 'x' ? 'km' : m.k === 'b' ? '' : 'kg'; };
  // The times before this one, newest first
  const past = (get, keys, k, n) => keys.filter(q => q.startsWith('wl/') && q.slice(3) < k).sort().reverse().map(q => ({ d: q.slice(3), l: get(q) })).filter(({ l }) => l?.x?.[n] || l?.k?.[n]).map(({ d, l }) => ({ d, x: l.x?.[n] || 0, k: l.k?.[n] || [], r: l.r?.[n] || [] }));
  function last(get, keys, k, n) { for (const p of past(get, keys, k, n)) { const a = p.k.filter(Boolean); if (a.length) return a.at(-1); } return ''; }
  const up = (n, w) => { const m = MOVES[n]; return m?.k === 'd' ? w < 10 ? 1 : 2.5 : m?.k === 'k' ? 4 : m?.k === 'm' && /gl|lg/.test(m.m) ? 5 : 2.5; }, tidy = w => String(Math.round(w * 100) / 100);
  // What to aim for today. All the reps last time earns more weight, a miss stays put, and two misses in a row come down a little
  function aim(get, keys, k, e) {
    const u = unit(e.n), h = past(get, keys, k, e.n), T = e.r, small = MOVES[e.n]?.sm, sec = /sec/.test(e.u || ''), what = sec ? 'seconds' : 'reps';
    if (u === 'Springs' || u === 'km' || !'maf'.includes(e.g) || e.u === 'rounds' || !T) { const w = last(get, keys, k, e.n); return { kg: '', r: T, was: w ? `Last time: ${w}${u === 'km' && /^[\d.,]+$/.test(w) ? ' km' : ''}` : '', say: '' }; }
    const score = p => { const r = p.r.slice(0, p.x).filter(v => v !== ''); return !p.x || r.length < p.x ? null : Math.min(...r); };
    if (!u) {
      const p = h.find(p => score(p) !== null); if (!p) return { kg: '', r: T, was: '', say: '' }; const s = score(p), top = sec ? 60 : 20, by = sec ? 5 : 2, best = Math.max(T, s);
      return s >= T && s < top ? { kg: '', r: Math.min(top, s + by), was: `Last time: ${s} ${what}`, say: `Try ${Math.min(top, s + by)} ${what}`, up: 1 } : { kg: '', r: Math.min(top, best), was: `Last time: ${s} ${what}`, say: s < T ? `Get all ${T} ${what}` : `Stay at ${top} ${what}, slower`, up: 0 };
    }
    const l = h.map(p => ({ ...p, w: num(p.k.slice(0, p.x || undefined).filter(Boolean).at(-1)) })).filter(p => p.w > 0), p = l[0];
    if (!p) return { kg: '', r: T, was: '', say: 'First time. Pick a weight where the last 2 reps are hard' };
    const s = score(p), w = p.w, need = small ? T + 2 : T, was = `Last time: ${tidy(w)} kg${s === null ? '' : s >= T ? ', all reps done' : `, ${s} of ${T} on the hardest set`}`;
    if (s === null) return { kg: tidy(w), r: T, was, say: `Stay at ${tidy(w)} kg`, up: 0 };
    if (s >= need && p.x > 1) { const n = w + up(e.n, w); return { kg: tidy(n), r: T, was, say: `Try ${tidy(n)} kg`, up: 1, from: tidy(w) }; }
    if (s >= T) return { kg: tidy(w), r: need, was, say: `Stay at ${tidy(w)} kg, aim for ${need} reps`, up: 0 };
    const q = l[1]; if (q && q.w <= w && score(q) !== null && score(q) < T) { const b = up(e.n, w - .01), n = Math.max(b, Math.min(w - b, Math.round(w * .9 / b) * b)); if (n < w) return { kg: tidy(n), r: T, was, say: `Drop to ${tidy(n)} kg and get all ${T}`, up: -1, from: tidy(w) }; }
    return { kg: tidy(w), r: T, was, say: `Stay at ${tidy(w)} kg, get all ${T} reps`, up: 0 };
  }
  // What each set's boxes show: what was typed, else the set before, else today's aim
  function shown(get, keys, k, e) {
    const l = log(get, k), a = aim(get, keys, k, e), out = [];
    for (let i = 0; i < e.s; i++) { const kg = l?.k?.[e.n]?.[i], r = l?.r?.[e.n]?.[i]; out.push({ kg: kg || out[i - 1]?.kg || a.kg, r: r === undefined || r === '' ? a.r : r, own: !!kg || !(r === undefined || r === '') }); }
    return out;
  }
  const counts = e => !!e.r && !['min', 'rounds', 'times'].includes(e.u) && 'maf'.includes(e.g);
  function keepSets(get, keys, k, l, e, from, to, v) { for (let i = from; i < to; i++) { if (v[i].kg && unit(e.n)) put(l, 'k', e.n, i, v[i].kg); if (counts(e)) put(l, 'r', e.n, i, v[i].r); } }
  // Tick a set and keep the numbers beside it. Tapping a ticked one takes it and the ones after it back
  function done(get, keys, k, n, i) { const e = items(get, k).find(e => e.n === n); if (!e) return []; const c = sets(get, k, e), l = fresh(get, k); if (i < c) return mark(get, k, n, i); keepSets(get, keys, k, l, e, c, i + 1, shown(get, keys, k, e)); l.x[n] = i + 1; unskip(l, n); return settle(get, k, l); }
  function copy(get, keys, k, n) { const e = items(get, k).find(e => e.n === n); if (!e) return []; const l = fresh(get, k), v = shown(get, keys, k, e); keepSets(get, keys, k, l, e, 0, e.s, v.map(() => v[0])); return [['wl/' + k, full(l)]]; }

  // ---- changing a move
  const NAMES = { gl: 'Glutes', lg: 'Legs', sh: 'Shoulders', rd: 'Rear shoulders', bk: 'Back', ch: 'Chest', ar: 'Arms', ab: 'Abs', cv: 'Cardio', rf: 'Reformer' }, KIT = { c: 'cable', m: 'machine', d: 'dumbbells', k: 'kettlebell', b: 'bodyweight', x: 'machine', r: '' }, NEAR = { gl: 'lg', lg: 'gl', sh: 'rd', rd: 'sh' };
  const about = n => { const m = MOVES[n]; return m ? [NAMES[m.m], KIT[m.k]].filter(Boolean).join(', ') : ''; };
  // Others for the same muscles, cables first
  function options(get, k, n, max = 6) {
    const l = items(get, k), e = l.find(e => e.n === n); if (!e) return []; const have = new Set(l.map(e => e.n)), m = (MOVES[n] || MOVES[e.o])?.m || (e.g === 'a' ? 'ab' : e.g === 'f' ? 'cv' : ''), f = t => Object.keys(MOVES).filter(q => MOVES[q].m === t && !have.has(q)).sort((a, b) => 'cmdkbxr'.indexOf(MOVES[a].k) - 'cmdkbxr'.indexOf(MOVES[b].k));
    return [...f(m), ...f(NEAR[m])].slice(0, max);
  }
  // Swap for today, or from now on. Anything can be typed in, and it keeps the sets and reps of the move it replaces
  function swap(get, k, n, to, always) {
    const l = items(get, k), e = l.find(e => e.n === n); to = String(to).trim().slice(0, 60); if (!e || e.at === undefined || !to || l.some(x => x.n.toLowerCase() === to.toLowerCase())) return [];
    to = Object.keys(MOVES).find(m => m.toLowerCase() === to.toLowerCase()) || to; const g = fresh(get, k), was = e.o || n; g.c = { ...g.c }; unskip(g, n);
    if (always) { delete g.c[was]; const ops = edit(get, on(get, k), w => { const { q, i, h, n: _, ...x } = w.x[e.at]; w.x[e.at] = { ...x, n: to, r: e.r, ...(e.u ? { u: e.u } : {}), ...(MOVES[to] ? { u: undefined, ...move1(to) } : {}), ...(MOVES[to]?.h ? { h: MOVES[to].h } : {}) }; if (!w.x[e.at].u) delete w.x[e.at].u; }); return [...ops, ...(log(get, k) ? [['wl/' + k, full(g)]] : [])]; }
    if (to === was) delete g.c[was]; else g.c[was] = to; return settle(get, k, g);
  }
  // Different moves for everything not started yet, with the same shape of session
  function mix(get, k, rnd = Math.random) {
    const l = fresh(get, k), x = items(get, k), have = new Set(x.map(e => e.n)); l.c = { ...l.c }; let n = 0;
    for (const e of x) { if (e.at === undefined || sets(get, k, e)) continue; const p = (e.q ? POOL[e.q] : options(get, k, e.n, 9)).filter(t => !have.has(t)); if (!p.length) continue; const t = p[Math.floor(rnd() * p.length)], was = e.o || e.n; have.add(t); have.delete(e.n); if (t === was) delete l.c[was]; else l.c[was] = t; n++; }
    return n ? settle(get, k, l) : [];
  }

  // Put a session on a day. If it was already on another day still to come that week, the two swap, so nothing is lost or doubled
  // With swap off, it's only ever put on the day asked for
  function move(get, k, id, every, t, trade = true) {
    const was = on(get, k), ops = []; if (log(get, k)?.f) return ops;
    const put = (d, w) => ops.push(['wp/' + d, { w }]), days = week(k);
    if (every) {
      const i = dow(k), old = usual(get, i), j = id === old || !trade ? -1 : [1, 2, 3, 4, 5, 6, 0].find(j => j !== i && usual(get, j) === id);
      ops.push(['ww/' + i, { w: id }]); if (j >= 0) ops.push(['ww/' + j, { w: old }]);
      // This week follows the new pattern on those days, except where something's already been done
      for (const d of days) if ([i, j].includes(dow(d)) && !log(get, d)?.f && get('wp/' + d)) ops.push(['wp/' + d, null]);
    } else if (id !== was) {
      const o = trade && days.find(d => d !== k && d >= t && on(get, d) === id && !log(get, d)?.f); put(k, id); if (o) { put(o, was); if (log(get, o)) ops.push(['wl/' + o, null]); }
    }
    if (id !== was && log(get, k)) ops.push(['wl/' + k, null]);
    return ops;
  }
  // A run is saved as an active day with run: 1, so a version of the wall from before runs still understands it
  const pack = v => v?.w === 'run' ? { ...v, w: 'active', run: 1 } : v, unpack = v => { if (!v?.run) return v; const { run, ...r } = v; return { ...r, w: 'run' }; };
  // Remember what a day was going to be when it's changed after the week has started, so the other person can see it. Only for what's left of this week, and tomorrow
  function note(get, ops, t) {
    const m = new Map(ops), after = q => m.has(q) ? m.get(q) ?? undefined : get(q);
    for (const d of new Set([...week(t).filter(d => d >= t), add(t, 1)])) {
      if (log(get, d)?.f) continue; const old = on(get, d), id = on(after, d), first = get('wp/' + d)?.was ?? old;
      if (id !== old) m.set('wp/' + d, { w: id, ...(first === id ? {} : { was: first }) });
    }
    return [...m];
  }
  const wasOn = (get, k) => { const w = get('wp/' + k)?.was; return w && w !== on(get, k) && !log(get, k)?.f ? w : ''; };
  // The Sunday plan's exercise days. ex: what was picked for each day, Monday first. No picks at all goes back to the usual week
  function allot(get, w, ex, t) {
    const ops = [], any = ex.some(l => l.length), days = week(w); let g = 0, p = 0;
    days.forEach((d, i) => {
      const s = ex[i].join(' '), id = /gym|weights|strength/i.test(s) ? GYM[g++ % 4] : /pilates|reformer/i.test(s) ? ['3', 'spare'][p++ % 2] : /walk/i.test(s) ? 'walk' : /\brun/i.test(s) ? 'run' : s ? 'active' : 'rest';
      if (d < t || log(get, d)?.f) return; const was = on(get, d), to = any ? id : usual(get, dow(d));
      if (any && to !== was) ops.push(['wp/' + d, { w: id }]); if (!any && get('wp/' + d)) ops.push(['wp/' + d, null]); if (to !== was && log(get, d)) ops.push(['wl/' + d, null]);
    });
    return ops;
  }
  function edit(get, id, fn) { if (!session(id) || OLD[id]) return []; const w = structuredClone(raw(get, id)); fn(w); return [['wo/' + id, w]]; }
  const place = (get, id, n, k) => of(get, id, k).x.findIndex(e => e.n === n);
  const step = (get, id, n, f, d, k) => { const i = place(get, id, n, k), m = of(get, id, k).x[i]; return i < 0 ? [] : edit(get, id, w => { const e = w.x[i]; if (f === 's') e.s = Math.max(1, Math.min(6, e.s + d)); else { const by = /sec/.test(m.u || '') ? 5 : 1; e.r = Math.max(by, Math.min(60, m.r + d * by)); if (e.q) { if (m.u) e.u = m.u; else delete e.u; } } }); };
  const drop = (get, id, n, k) => { const i = place(get, id, n, k); return i >= 0 && raw(get, id).x.length > 1 ? edit(get, id, w => { w.x.splice(i, 1); }) : []; };
  const all = () => Object.entries(MOVES).map(([n, m]) => ({ n, g: m.m === 'ab' ? 'a' : m.m === 'cv' ? 'f' : 'm', s: m.m === 'cv' ? 1 : 3, ...move1(n), ...(m.h ? { h: m.h } : {}) })).sort((a, b) => a.n.localeCompare(b.n));
  // New moves join the end of their part: strength before the circuits, abs before the finisher
  const join = (get, id, n, k) => { const e = all().find(e => e.n === n); return !e || raw(get, id).x.length >= 14 || place(get, id, n, k) >= 0 ? [] : edit(get, id, w => { const rank = x => x.g === 'f' ? 3 : x.g === 'a' ? 2 : x.b ? 1 : 0, i = w.x.findIndex(x => rank(x) > rank(e)); w.x.splice(i < 0 ? w.x.length : i, 0, e); }); };
  const changed = (get, id) => !!get('wo/' + id), reset = id => [['wo/' + id, null]];
  // One set at a time, in the order to do them: straight sets, or round by round for blocks. rest: seconds to wait afterwards
  function steps(get, k) {
    const out = [], l = items(get, k).filter(e => !skipped(get, k, e)); let i = 0;
    while (i < l.length) {
      if (l[i].b) { let j = i; while (j < l.length && l[j].b === l[i].b) j++; const c = l.slice(i, j), N = Math.max(...c.map(e => e.s)); for (let r = 1; r <= N; r++) { const now = c.filter(e => e.s >= r); now.forEach((e, x) => out.push({ n: e.n, set: r, of: e.s, b: 1, rest: x === now.length - 1 ? ROUND : 0 })); } i = j; }
      else { const e = l[i++]; for (let r = 1; r <= e.s; r++) out.push({ n: e.n, set: r, of: e.s, rest: e.g === 'w' ? 0 : e.g === 'f' ? ROUND : REST }); }
    }
    if (out.length) out.at(-1).rest = 0; return out;
  }
  const next = (get, k) => steps(get, k).find(s => sets(get, k, { n: s.n, s: s.of }) < s.set) || null;
  const count = (get, k) => { const l = week(k).filter(d => session(on(get, d))); return [l.filter(d => log(get, d)?.f).length, l.length]; };
  // Plain words, for pasting into Notes
  const words = (get, k) => [of(get, on(get, k), k).n, ...(session(on(get, k)) ? phases(get, k) : []).flatMap(p => ['', `${p.n}, ${p.m} min`, ...(p.id === 'w' ? p.x[0].w.map(([n, t]) => `- ${n}, ${t}`) : p.x.map(e => `- ${e.n}${say(e) ? `, ${say(e)}` : ''}${e.h ? ` (${SPRING[e.h] || e.h})` : ''}`))])].join('\n');

  // ---- weight, ticks, measurements and the weekly check-in. Phone only
  const body = (get, k) => get('wb/' + k) || {}, save = (k, b) => [['wb/' + k, some(b) ? b : null]];
  // A finished session ticks itself
  const ticks = (get, k) => { const b = body(get, k), a = log(get, k)?.f ? kind(on(get, k)) : ''; return Object.fromEntries(['g', 'w', 'p'].map(f => [f, b[f] === undefined ? a === f : !!b[f]])); };
  const toggle = (get, k, f) => save(k, { ...body(get, k), [f]: ticks(get, k)[f] ? 0 : 1 });
  function weigh(get, k, v) { const n = Math.round(num(v) * 10) / 10, { kg, ...b } = body(get, k); return !String(v).trim() ? save(k, b) : n >= 30 && n <= 250 ? save(k, { ...b, kg: n }) : null; }
  // Day to day weight jumps about, so only the week's average counts. Oldest first
  const averages = (get, k, n = 8) => Array.from({ length: n }, (_, i) => { const d = week(add(k, -7 * (n - 1 - i))), l = d.map(d => body(get, d).kg).filter(Boolean); return { w: d[0], kg: l.length ? Math.round(l.reduce((a, b) => a + b) / l.length * 10) / 10 : null }; });
  const PARTS = [['waist', 'Waist'], ['hips', 'Hips'], ['shoulders', 'Shoulders'], ['thigh', 'Thigh']];
  const measured = (get, keys, t) => keys.filter(q => q.startsWith('wm/') && q.slice(3) <= t).sort().map(q => ({ d: q.slice(3), ...get(q) }));
  const measureDue = (get, keys, t) => { const l = measured(get, keys, t).at(-1); return !l || apart(l.d, t) >= 28; };
  function measure(get, k, f, v) { const n = Math.round(num(v) * 10) / 10, { [f]: _, ...b } = get('wm/' + k) || {}; return !String(v).trim() ? [['wm/' + k, some(b) ? b : null]] : n >= 20 && n <= 250 ? [['wm/' + k, { ...b, [f]: n }]] : null; }
  // On Sunday the check-in is about the week coming, otherwise the week we're in
  const checkWeek = t => dow(t) ? week(t)[0] : add(t, 1), checkDue = (get, keys, t) => (get('m/wcheck')?.v || '') < checkWeek(t) && keys.some(q => q.startsWith('wl/') && q.slice(3) < checkWeek(t) && some(get(q)?.x));
  function review(get, keys, w) {
    const seen = new Set(), rows = [], before = new Set(week(add(w, -7)).filter(d => session(on(get, d))).flatMap(d => items(get, d).map(e => e.n))), news = [];
    for (const d of week(w)) if (session(on(get, d))) for (const e of items(get, d)) { if (e.g === 'w' || seen.has(e.n)) continue; seen.add(e.n); const a = aim(get, keys, d, e); if (a.up !== undefined) rows.push({ n: e.n, up: a.up, say: a.up && a.from ? `${a.up > 0 ? 'Up' : 'Down'} from ${a.from} to ${a.kg} kg` : a.say }); else if (!before.has(e.n)) news.push(e.n); }
    return { rows: rows.sort((a, b) => Math.abs(b.up) - Math.abs(a.up)), news };
  }
  // ---- whose workouts. Tamara's records have no name in them, as Tamara was here first. Everyone else starts with an empty week and fills it in
  const PEOPLE = ['tamara', 'steven', 'ivy'], OWN = /^(w[olpwbm])\/(?:(steven|ivy)-)?(.+)$/;
  // One person's view of the records: get and keys to look things up, ops to turn changes back into theirs
  function mine(all, list, who) {
    const own = who === 'tamara', to = q => own ? q : OWN.test(q) ? q.replace('/', `/${who}-`) : ['m/wcheck', 'm/wsent'].includes(q) ? `${q}-${who}` : q;
    const get = q => unpack(all(to(q))) ?? (!own && q.startsWith('ww/') ? { w: 'rest' } : undefined), ops = l => l && l.map(([q, v]) => [to(q), pack(v)]);
    // blank: nobody has said what this day is yet. none: that goes for every day
    const blank = k => !own && !all(to('wp/' + k)) && !all(to('ww/' + dow(k))) && !log(get, k), keys = () => list().flatMap(q => { const m = OWN.exec(q); return !m ? [q] : (m[2] || 'tamara') === who ? [`${m[1]}/${m[3]}`] : []; });
    return { who, own, get, keys, ops, blank, none: () => !own && !keys().some(q => /^w[wpl]\//.test(q)), put: (k, id, every, t) => blank(k) ? id === 'rest' && !every ? [['wp/' + k, { w: id }]] : move(get, k, id, every, t, own) : note(get, move(get, k, id, every, t, own), t) };
  }
  return { PEOPLE, mine, LIB, IDS, OLD: Object.keys(OLD), POOL, MOVES, LOOK, CUE, SPRING, SAFE, UNITS, REST, PARTS, WORK, add, week, of, on, log, usual, session, kind, say, rounds, length, setLength, items, phases, mins, sets, did, skipped, over, mark, tick, skip, finish, short, lift, reps, unit, counts, last, aim, shown, done, copy, about, options, swap, mix, move, note, wasOn, allot, step, drop, join, all, changed, reset, steps, next, count, words, body, ticks, toggle, weigh, averages, measured, measureDue, measure, checkWeek, checkDue, review };
});
