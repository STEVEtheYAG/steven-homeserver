// Names people give to devices on the home network, kept beside the wall's other data.
const fs = require('node:fs'), path = require('node:path');
const MAC = /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/;
class Devices {
  constructor(dir) { this.file = path.join(dir, 'devices.json'); try { this.names = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { this.names = {}; } }
  name(id, n) {
    if (typeof id !== 'string' || !MAC.test(id) || typeof n !== 'string' || n.length > 30) throw Object.assign(new Error('Not a device'), { code: 400 });
    const next = { ...this.names }; n = n.trim(); if (n) next[id] = n; else delete next[id];
    if (Object.keys(next).length > 300) throw Object.assign(new Error('Too many names'), { code: 400 });
    fs.writeFileSync(this.file + '.new', JSON.stringify(next), { mode: 0o600 }); fs.renameSync(this.file + '.new', this.file); this.names = next;
  }
  // A name someone chose wins over whatever the device calls itself
  with(list) { return Array.isArray(list) ? list.map(d => ({ ...d, mine: this.names[d.id] })) : null; }
}
module.exports = { Devices };
