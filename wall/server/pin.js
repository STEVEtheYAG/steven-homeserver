// Used by scripts/pin.sh. Reads the new PIN from standard input, so it never shows up in a command or a log.
const { Login } = require('./login');
let s = ''; process.stdin.on('data', d => s += d).on('end', () => {
  try { new Login(process.env.DATA_DIR || require('node:path').join(__dirname, '../data')).set(s.trim()); } catch (e) { console.error(e.message); process.exit(1); }
});
