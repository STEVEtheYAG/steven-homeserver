// Forecast from Open-Meteo: free for home use, no key. The last good one is kept on disk with the time it arrived.
const fs = require('node:fs'), path = require('node:path');
const kind = c => c <= 1 ? ['sun', 'Fine'] : c === 2 ? ['cloud-sun', 'Partly cloudy'] : c === 3 ? ['cloud', 'Cloudy'] : c <= 48 ? ['cloud-fog', 'Foggy'] : c <= 57 ? ['cloud-drizzle', 'Drizzle'] : c <= 67 ? ['cloud-rain', 'Rain'] : c <= 77 ? ['cloud-snow', 'Snow'] : c <= 82 ? ['cloud-drizzle', 'Showers'] : c <= 86 ? ['cloud-snow', 'Snow'] : ['cloud-lightning', 'Storms'];

class Weather {
  constructor(dir, { lat, lon, url = 'https://api.open-meteo.com/v1/forecast', every = 20 * 6e4 }, changed) {
    Object.assign(this, { file: path.join(dir, 'weather.json'), lat, lon, url, every, changed, data: null, online: null });
    try { this.data = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { /* first run */ }
  }
  start() { const go = async () => { const ok = await this.get(); this.timer = setTimeout(go, ok ? this.every : 6e4); this.timer.unref(); }; go(); }
  async get() {
    const was = this.online;
    try {
      const q = new URLSearchParams({ latitude: this.lat, longitude: this.lon, timezone: 'Australia/Melbourne', forecast_days: 7, current: 'temperature_2m,weather_code,is_day', daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max' });
      const r = await fetch(`${this.url}?${q}`, { signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json(), d = j.daily;
      const days = d.time.map((t, i) => ({ d: t, i: kind(d.weather_code[i])[0], w: kind(d.weather_code[i])[1], hi: Math.round(d.temperature_2m_max[i]), lo: Math.round(d.temperature_2m_min[i]), rain: d.precipitation_probability_max[i] ?? 0 }));
      if (days.length < 7 || !days.every(x => Number.isFinite(x.hi) && Number.isFinite(x.lo)) || !Number.isFinite(j.current.temperature_2m)) throw new Error('incomplete forecast');
      this.data = { at: Date.now(), now: Math.round(j.current.temperature_2m), cur: { i: kind(j.current.weather_code)[0], w: kind(j.current.weather_code)[1], day: j.current.is_day !== 0 }, days }; this.online = true;
      fs.writeFileSync(`${this.file}.tmp`, JSON.stringify(this.data)); fs.renameSync(`${this.file}.tmp`, this.file);
      this.changed(); return true;
    } catch (e) { this.online = false; if (was !== false) { console.warn('Weather:', e.message); this.changed(); } return false; }
  }
}
module.exports = { Weather };
