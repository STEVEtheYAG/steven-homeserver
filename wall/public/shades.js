// Each card's own colour, as text such as "nl,ca,tq,bs,os": the card, then the shade. The colours themselves are in shades.css.
// n Next up, c Chores, t To do, b Bills, o On now. None of the first five is a person's colour. Anything unreadable gets its usual shade.
((root, make) => { if (typeof module === 'object') module.exports = make(); else root.Shades = make(); })(globalThis, () => {
  const NAMES = { l: 'Lavender', a: 'Apricot', q: 'Aqua', s: 'Stone', t: 'Tan', o: 'Olive', h: 'Orchid', c: 'Cream' }, STD = 'nl,ca,tq,bs,os';
  // The phone's Today page has more cards, and keeps its own
  const PHONE = { on: 's', ev: 'l', gym: 'o', tmr: 's', rt: 'a', din: 't', house: 's', lun: 't', dont: 'q', soon: 'l' };
  const good = s => typeof s === 'string' && Object.hasOwn(NAMES, s), usual = Object.fromEntries(STD.split(',').map(b => [b[0], b[1]]));
  const parse = v => { const m = { ...usual }; if (typeof v === 'string') for (const b of v.split(',')) if (b.length === 2 && Object.hasOwn(usual, b[0]) && good(b[1])) m[b[0]] = b[1]; return m; };
  const text = m => Object.keys(usual).map(k => k + m[k]).join(',');
  const phone = c => Object.fromEntries(Object.keys(PHONE).map(k => [k, good(c?.[k]) ? c[k] : PHONE[k]]));
  return { NAMES, STD, PHONE, parse, text, phone, set: (v, id, s) => text({ ...parse(v), ...(good(s) && Object.hasOwn(usual, id) ? { [id]: s } : {}) }) };
});
