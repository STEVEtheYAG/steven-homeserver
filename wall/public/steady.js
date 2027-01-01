// Two things that keep taps honest. The wall and the phone both use this.
// Hold: a ticked row stays where it is for a moment, so a second tap can't land on the job that moved up into its place.
// Every new tick keeps the earlier ones still too, and a second tap on the same row straight away is ignored.
// answered: whether a device has done what it was asked, or only changed something else in the meantime.
((root, make) => { if (typeof module === 'object') module.exports = make(); else root.Steady = make(); })(globalThis, () => {
  const STAY = 2000, TWICE = 500;
  class Hold {
    constructor() { this.m = new Map(); }
    tidy(now) { for (const [k, h] of this.m) if (h.end <= now) this.m.delete(k); }
    // was: whether it was ticked before this tap, which decides its place until the wait is over
    tap(id, was, now = Date.now()) { this.tidy(now); this.m.set(id, { was: this.m.get(id)?.was ?? !!was, at: now }); for (const h of this.m.values()) h.end = now + STAY; }
    was(id, on, now = Date.now()) { const h = this.m.get(id); return h && h.end > now ? h.was : !!on; }
    twice(id, now = Date.now()) { const h = this.m.get(id); return !!h && now - h.at < TWICE; }
  }
  const OFF = ['off', 'standby'], GONE = ['unavailable', 'unknown', 'gone'];
  // Some TVs drop off the network once they're off, so that counts as off too.
  // now and was are a device's state, such as "cool" or "off". changed: anything about it is different
  const answered = (act, was, now, changed) => !changed ? false : act === 'on' ? ![...OFF, ...GONE].includes(now) : act === 'off' ? [...OFF, ...GONE].includes(now) : ['start', 'dock', 'pause'].includes(act) ? now !== was : true;
  const DOING = { on: 'Turning on…', off: 'Turning off…', start: 'Starting…', pause: 'Pausing…', dock: 'Sending home…' };
  // How long to give it. TVs are slow to wake up
  const patience = (act, kind) => !DOING[act] ? 8000 : kind === 'media_player' ? 20000 : 12000;
  return { STAY, Hold, answered, DOING, patience };
});
