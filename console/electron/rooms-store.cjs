// Rooms on disk: one JSON file per room in Loom's data folder (rooms/<id>.json). Replaces the window's
// localStorage, which held every room in one string, was rewritten on every streamed word, capped at
// 5 to 10 MB and was lost when cleared. Writes are atomic (temp file, then rename) and come from the
// main process, so the window never waits for the disk.
const fs = require('node:fs');
const path = require('node:path');

const KEEP_ITEMS = 300; // per room, as before
const safeId = (id) => String(id ?? '').replace(/[^A-Za-z0-9._:-]/g, '_').slice(0, 120);

class RoomsStore {
  constructor(dataDir) {
    this.dir = path.join(dataDir, 'rooms');
    fs.mkdirSync(this.dir, { recursive: true });
  }
  file(id) { return path.join(this.dir, `${safeId(id)}.json`); }

  /** Every room, newest first. A broken file is skipped, never fatal. */
  load() {
    const out = [];
    for (const f of fs.readdirSync(this.dir)) {
      if (!f.endsWith('.json')) continue;
      try { out.push(JSON.parse(fs.readFileSync(path.join(this.dir, f), 'utf8'))); } catch { /* skip a half-written or broken file */ }
    }
    return out.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
  }

  save(room) {
    if (!room?.id) return;
    const slim = { ...room, items: Array.isArray(room.items) ? room.items.slice(-KEEP_ITEMS) : [] };
    const f = this.file(room.id);
    const tmp = `${f}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(slim));
    fs.renameSync(tmp, f);
  }

  remove(id) { try { fs.unlinkSync(this.file(id)); } catch { /* already gone */ } }

  /** Bytes on disk, for the Machine page's storage check. */
  size() {
    let n = 0;
    for (const f of fs.readdirSync(this.dir)) { try { n += fs.statSync(path.join(this.dir, f)).size; } catch { /* gone */ } }
    return n;
  }
}

module.exports = { RoomsStore };
