// Bills come round by themselves. The saved date ("26 Aug") is one time it was due, and the next one is worked out from it,
// so nothing needs ticking or changing. Monthly unless set to every 3 months; water is quarterly. The wall and the phone both use this.
((root, make) => { if (typeof module === 'object') module.exports = make(); else root.Bills = make(); })(globalThis, () => {
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const every = b => +b[3] || (/\bwater\b/i.test(b[0]) ? 3 : 1);
  const when = b => { const m = /^(\d{1,2}) ([A-Za-z]{3})/.exec(b[1]), i = m ? MON.indexOf(m[2]) : -1; return i < 0 ? null : { d: +m[1], m: i }; };
  const key = (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  // The next due day on or after `today` (yyyy-mm-dd), or '' without a date. The 31st means the last day in shorter months
  const next = (b, today) => {
    const w = when(b), n = every(b); if (!w) return ''; const [y, m] = today.split('-').map(Number);
    for (let i = m - 1; i <= m - 1 + n; i++) { if ((i - w.m + 12) % n) continue; const Y = y + Math.floor(i / 12), M = i % 12, k = key(Y, M, Math.min(w.d, new Date(Y, M + 1, 0).getDate())); if (k >= today) return k; }
    return '';
  };
  const due = (b, k) => next(b, k) === k;
  return { MON, every, when, next, due };
});
