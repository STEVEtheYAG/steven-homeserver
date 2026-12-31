// Which fingers are on the glass, and what each one is dragging. Touchscreens sometimes never say that a finger has lifted. The browser then
// treats every later touch as a second finger, and sends no clicks for it. So a finger that goes quiet stops counting, and tapped() spots
// the taps that need a click of their own.
((root, make) => { if (typeof module === 'object') module.exports = make(); else root.Fingers = make(); })(globalThis, () => {
  const QUIET = 4000, LONGEST = 60000, SLIP = 12, TAP = 500;
  return class Fingers {
    constructor(now = Date.now) { this.now = now; this.all = new Map(); }
    gone(f) { const t = this.now(); return t - f.seen > QUIET || t - f.from > LONGEST; }
    // Lets go of fingers that went quiet. Whatever they were dragging is put down where it is
    sweep() { for (const f of [...this.all.values()]) if (this.gone(f)) this.drop(f, 'lost'); }
    drop(f, why) { this.all.delete(f.id); const g = f.grab; f.grab = null; g?.end?.(why, f); return f; }
    down(e, target) {
      this.sweep(); const old = this.all.get(e.pointerId); if (old) this.drop(old, 'lost');
      // The browser says this is the only finger, so any other is a leftover
      if (e.isPrimary && e.pointerType === 'touch') for (const f of [...this.all.values()]) if (f.touch) this.drop(f, 'lost');
      const t = this.now(), f = { id: e.pointerId, touch: e.pointerType === 'touch', first: !!e.isPrimary, alone: !this.all.size, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, far: 0, from: t, seen: t, target, grab: null, beside: false };
      this.all.forEach(o => o.alone = false); this.all.set(f.id, f); return f;
    }
    move(e) { const f = this.all.get(e.pointerId); if (!f) return null; f.seen = this.now(); f.x = e.clientX; f.y = e.clientY; f.far = Math.max(f.far, Math.hypot(f.x - f.x0, f.y - f.y0)); if (f.grab && f.far >= SLIP) this.all.forEach(o => { if (o !== f) o.beside = true; }); return f; }
    up(e, why = 'up') { const f = this.move(e); return f && this.drop(f, why); }
    // One finger drags one thing, and one thing follows one finger
    grab(id, key, move, end) { const f = this.all.get(id); if (!f || f.grab || this.holds(key)) return false; f.grab = { key, move, end }; return true; }
    holds(key) { this.sweep(); return [...this.all.values()].some(f => f.grab && (key === undefined || f.grab.key === key)); }
    get held() { this.sweep(); return this.all.size > 0; }
    // A quick, still touch the browser won't click for, because it saw another finger at the time. Not a palm resting beside a drag
    tapped(f, scale = 1) { return f.touch && (!f.first || !f.alone) && !f.beside && f.far < SLIP * Math.max(1, scale) && this.now() - f.from < TAP && !this.holds(); }
  };
});
