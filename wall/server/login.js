// The household PIN. Only a scrambled copy is kept, in the data folder. A screen that has signed in stays signed in for a year.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const YEAR = 365 * 864e5, FREE = 5, goodPin = p => typeof p === 'string' && /^\d{4,12}$/.test(p);
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(a, b);

class Login {
  constructor(dir, now = Date.now) { this.file = path.join(dir, 'login.json'); this.now = now; this.fails = 0; this.until = 0; this.load(); }
  load() {
    this.d = null;
    try { const d = JSON.parse(fs.readFileSync(this.file, 'utf8')); if (!d.salt || !d.pin || !d.secret) throw new Error('incomplete'); this.d = d; }
    catch (e) { if (e.code !== 'ENOENT') console.error('Can’t read login.json, so nobody can sign in. Choose the PIN again.', e.message); }
  }
  get ready() { return !!this.d; }
  // A new PIN also makes a new secret, which signs every screen out
  set(pin) {
    if (!goodPin(pin)) throw new Error('The PIN needs 4 to 12 digits, numbers only.');
    const salt = crypto.randomBytes(16).toString('hex');
    const d = { salt, pin: crypto.scryptSync(pin, salt, 32).toString('hex'), secret: crypto.randomBytes(32).toString('hex') };
    fs.writeFileSync(this.file + '.tmp', JSON.stringify(d), { mode: 0o600 }); fs.renameSync(this.file + '.tmp', this.file); this.d = d;
  }
  sign(s) { return crypto.createHmac('sha256', this.d.secret).update(s).digest('hex'); }
  // Five tries, then a wait that doubles each time, up to 15 minutes
  try(pin) {
    const left = Math.ceil((this.until - this.now()) / 1000);
    if (left > 0) return { wait: left };
    if (goodPin(pin) && same(crypto.scryptSync(pin, this.d.salt, 32), Buffer.from(this.d.pin, 'hex'))) {
      this.fails = 0; const s = `${this.now() + YEAR}.${crypto.randomBytes(9).toString('hex')}`;
      return { token: `${s}.${this.sign(s)}`, age: YEAR / 1000 };
    }
    if (++this.fails >= FREE) { const w = Math.min(900, 30 * 2 ** (this.fails - FREE)); this.until = this.now() + w * 1000; return { wait: w }; }
    return { wrong: true };
  }
  ok(cookies) {
    if (!this.d) return false;
    const t = /(?:^|;\s*)wall=(\d+\.[0-9a-f]+)\.([0-9a-f]{64})(?:;|$)/.exec(cookies || '');
    return !!t && +t[1].split('.')[0] > this.now() && same(Buffer.from(t[2]), Buffer.from(this.sign(t[1])));
  }
}
module.exports = { Login };
