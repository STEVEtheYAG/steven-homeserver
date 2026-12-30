// Surprise stickers: three a day, dealt from the date, so every screen shows the same ones and nothing needs saving.
// Each character has a shuffled deck, so a drawing only comes round again once the rest of the deck has been seen.
((root, make) => { if (typeof module === 'object') module.exports = make(); else root.Surprise = make(); })(globalThis, () => {
  const dice = s => { let a = 2166136261; for (const c of s) a = Math.imul(a ^ c.charCodeAt(0), 16777619); return () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  const shuffle = (l, r) => { l = [...l]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
  const XMAS = ['xmas', 'santa'], SIZE = [.8, 1, 1.25];
  // decks: { steven: ['cap', 'run', …], … }. Christmas drawings only come out on Christmas Eve and Christmas Day, and then they're all you get
  const deal = (date, decks, n = 3) => {
    const N = Math.round(Date.parse(date + 'T00:00:00Z') / 864e5), r = dice('day' + date), eve = /-12-2[45]$/.test(date);
    return shuffle(Object.keys(decks), r).slice(0, n).flatMap(w => {
      const l = decks[w].filter(k => XMAS.includes(k) === eve); if (!l.length) return [];
      const d = shuffle(l, dice(w + Math.floor(N / l.length))), i = N % l.length; // `next`: what to use instead if today's is already on the wall
      return [{ w, k: d[i], next: [...d.slice(i), ...d.slice(0, i)], z: SIZE[Math.floor(r() * SIZE.length)] }];
    });
  };
  // Any clear spot for a w by h sticker that touches nothing in `busy` ([left, top, right, bottom]), or null when it's too full
  const spot = (w, h, busy, r = Math.random, gap = 8) => {
    const free = []; for (let y = 120; y <= 940 - h; y += 14) for (let x = 40; x <= 1836 - w; x += 14) if (clear([x, y, x + w, y + h], busy, gap)) free.push([x, y]);
    return free.length ? free[Math.floor(r() * free.length)] : null;
  };
  const clear = ([a, b, c, d], busy, gap = 0) => !busy.some(([e, f, g, h]) => a < g + gap && c > e - gap && b < h + gap && d > f - gap);
  return { dice, deal, spot, clear };
});
