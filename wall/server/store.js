// The household's data: one JSON file, written safely, with a journal of every change and daily backups.
const fs = require('node:fs'), path = require('node:path');

class Store {
  constructor(dir, seedFile) {
    this.dir = dir; this.file = path.join(dir, 'wall.json');
    this.backups = path.join(dir, 'backups'); this.journal = path.join(dir, 'changes');
    for (const d of [dir, this.backups, this.journal]) fs.mkdirSync(d, { recursive: true });
    this.rev = 0; this.recs = {}; this.note = '';
    this.load(seedFile);
  }
  read(f) {
    const d = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (!Number.isInteger(d.rev) || !d.recs || typeof d.recs !== 'object') throw new Error('not a wall file');
    return d;
  }
  load(seedFile) {
    if (!fs.existsSync(this.file)) {
      const old = this.newestBackup();
      if (old) { Object.assign(this, this.pick(old)); this.note = 'Main file was missing. Restored from a backup.'; }
      else this.recs = this.read(seedFile).recs;
      return this.write();
    }
    try { const d = this.read(this.file); this.rev = d.rev; this.recs = d.recs; }
    catch (e) {
      // Keep the damaged file for inspection, never overwrite it
      fs.copyFileSync(this.file, `${this.file}.damaged-${Date.now()}`);
      const old = this.newestBackup();
      if (!old) throw new Error(`wall.json is damaged and there is no backup: ${e.message}`);
      Object.assign(this, this.pick(old)); this.note = 'Main file was damaged. Restored from a backup.'; this.write();
    }
  }
  pick(d) { return { rev: d.rev + 1000, recs: d.recs }; }
  newestBackup() {
    for (const f of fs.readdirSync(this.backups).filter(f => /^wall-.*\.json$/.test(f)).sort().reverse()) {
      try {
        const d = this.read(path.join(this.backups, f));
        // Replay the changes made since that backup
        for (const j of fs.readdirSync(this.journal).sort()) for (const line of fs.readFileSync(path.join(this.journal, j), 'utf8').split('\n')) {
          let c; try { c = JSON.parse(line); } catch { continue; }
          if (c.rev > d.rev) { d.rev = c.rev; for (const [k, r] of c.ops) if (r === null) delete d.recs[k]; else d.recs[k] = r; }
        }
        return d;
      } catch { /* try the one before */ }
    }
    return null;
  }
  safeWrite(file, text) {
    const tmp = `${file}.tmp`, fd = fs.openSync(tmp, 'w');
    try { fs.writeSync(fd, text); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    fs.renameSync(tmp, file);
  }
  write() { this.safeWrite(this.file, JSON.stringify({ rev: this.rev, recs: this.recs })); }
  day() { return new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Melbourne' }); }
  apply(ops) {
    const day = this.day(), b = path.join(this.backups, `wall-${day}.json`);
    if (!fs.existsSync(b)) { this.safeWrite(b, JSON.stringify({ rev: this.rev, recs: this.recs })); this.tidy(); }
    const rev = this.rev + 1, fd = fs.openSync(path.join(this.journal, `${day}.jsonl`), 'a');
    try { fs.writeSync(fd, JSON.stringify({ rev, at: new Date().toISOString(), ops }) + '\n'); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    this.rev = rev;
    for (const [k, r] of ops) if (r === null) delete this.recs[k]; else this.recs[k] = r;
    this.write();
    return rev;
  }
  tidy() { // keep 60 days of backups and changes
    for (const d of [this.backups, this.journal]) for (const f of fs.readdirSync(d).filter(f => /\d{4}-\d\d-\d\d\.jsonl?$/.test(f)).sort().slice(0, -60)) fs.unlinkSync(path.join(d, f));
  }
}
module.exports = { Store };
