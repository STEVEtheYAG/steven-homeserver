// Used by scripts/calendar.sh. Standard input is four lines: whose, Apple email, app-specific password, picked calendars.
// "look" checks the sign-in and lists the calendars. "save" keeps the sign-in and the picks.
const fs = require('node:fs'), path = require('node:path'), { Calendar, Dav } = require('./calendar');
const dir = process.env.DATA_DIR || path.join(__dirname, '../data'), file = path.join(dir, 'calendar.json');
let s = ''; process.stdin.on('data', d => s += d).on('end', async () => {
  const [who, user, pass, picks = ''] = s.split('\n').map(x => x.trim());
  try {
    if (!['steven', 'tamara'].includes(who)) throw new Error('Whose calendar is it?');
    if (!/^\S+@\S+$/.test(user) || !pass) throw new Error('Type the Apple Account email and the app-specific password.');
    const a = { who, user, pass }, dav = new Dav(a, process.env.CAL_URL); a.home = await dav.home(); const list = await dav.calendars();
    if (!list.length) throw new Error('No calendars found in that iCloud account.');
    if (process.argv[2] !== 'save') { list.forEach((c, i) => console.log(`  ${i + 1}. ${c.name}${c.rw ? '' : ' (look only)'}`)); return; }
    a.cals = [...new Set(picks.toLowerCase().split(/[\s,]+/).filter(Boolean))].map(p => { const m = /^(\d+)(f?)$/.exec(p), c = m && list[m[1] - 1]; if (!c) throw new Error(`“${p}” isn’t on the list.`); return { url: c.url, name: c.name, who: m[2] ? 'family' : who }; });
    if (!a.cals.length) throw new Error('No calendars picked.');
    let d = { accounts: [] }; try { d = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* the first one */ }
    d.accounts = [...d.accounts.filter(x => x.who !== who), a].sort((x, y) => x.who < y.who ? -1 : 1); Calendar.save(file, d);
    console.log(`Showing ${a.cals.map(c => c.name).join(', ')}.`);
  } catch (e) { console.error(e.key ? 'Apple didn’t accept that. Use an app-specific password, not your normal one.' : e.cause ? 'Couldn’t reach iCloud. Is the internet working?' : e.message); process.exit(1); }
});
