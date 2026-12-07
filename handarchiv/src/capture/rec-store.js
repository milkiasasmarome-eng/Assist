// Modul 06 (0.6.0, AP5/B4): Aufzeichnungsdatei als eigene SQLite-Datei je Aufnahme (getrennt vom Gegnergedächtnis), Bilder als
// verlustfreie PNG-Bytes (BLOB), fortlaufend und transaktional geschrieben (WAL, ein Eintrag je Bild). Ersetzt die bisherige Sammlung
// aller Bilder als Base64-Text im Arbeitsspeicher (V8-Grenze ≈ 650 Bilder, Fehler wurde verschluckt).
// Nur Node (Desktop-Hauptprozess, Werkzeuge): node:sqlite. Keine Analyse während der Aufnahme; gelesen wird erst eine abgeschlossene
// Aufzeichnung, Bild für Bild (begrenzter Lesepuffer beim Aufrufer).
//
// Format pai.aufzeichnung/2: Tabelle meta (k, v JSON) mit format, id, trainer, source, region, fps, created, status
// ('läuft' | 'abgeschlossen' | 'wiederhergestellt'), finished, frames, bytes, chain und (seit 0.1.0 des Handarchivs, optional) start;
// Tabelle frames (seq, t, w, h, sha256, chain, png).
// Zeitbezug (L-H12): created ist der Zeitpunkt, an dem die Datei angelegt wurde – VOR dem Freigabedialog. Die Bildzeiten t zählen ab
// Beginn der Bildübernahme (nach dem Dialog). start = Wanduhrzeit von t = 0, geschätzt beim Eintreffen des ersten Bildes (Eingang − t;
// höchstens um die Kodier-/Übertragungszeit des ersten Bildes zu spät). Ältere Aufzeichnungen ohne start: Bezug created (zu früh um die
// Dauer des Dialogs); die Auswertung kennzeichnet das.
// Integrität: sha256 je Bild und Kette chain_i = SHA-256(chain_{i-1} ‖ seq ‖ t ‖ sha256_i); die Kopfdaten tragen den letzten Wert.
// Nach Abbruch oder Absturz (status bleibt 'läuft') stellt recover() alle vollständig geschriebenen Bilder bis zur ersten
// Unstimmigkeit wieder her und kennzeichnet die Aufzeichnung als 'wiederhergestellt'.
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, statSync, statfsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { AUFNAHME_GRENZEN } from './grenzen.js';

export const REC_FORMAT = 'pai.aufzeichnung/2';
export const REC_LIMITS = Object.freeze({
  frameBytes: 8 * 1048576,   // ein PNG-Bild
  frames: AUFNAHME_GRENZEN.frames,         // Bilder je Aufzeichnung
  durationMs: AUFNAHME_GRENZEN.durationMs, // Aufnahmedauer
  fileBytes: AUFNAHME_GRENZEN.fileBytes,   // Dateigröße
  reserveBytes: 2 * 1024 ** 3, // freier Platz, der immer bleiben muss (kontrolliertes Ende statt vollem Datenträger)
});
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const sha = (b) => createHash('sha256').update(b).digest('hex');
const link = (prev, seq, t, h) => sha(`${prev}|${seq}|${t}|${h}`);
const SAFE_ID = /^[0-9a-f-]{36}$/;

export class RecordingStore {
  /** @param {string} dir Ordner der Aufzeichnungen (Nutzerdatenordner/aufzeichnungen) */
  constructor(dir, { limits = REC_LIMITS, freeBytes = null } = {}) {
    this.dir = dir; this.limits = limits; this.open = new Map();
    this.freeBytes = freeBytes || (() => { try { const s = statfsSync(dir); return Number(s.bavail) * Number(s.bsize); } catch { return Infinity; } });
    mkdirSync(dir, { recursive: true });
  }
  path(id) { if (!SAFE_ID.test(id)) throw new Error('Aufzeichnungskennung ungültig'); return join(this.dir, `${id}.pai-rec.sqlite`); }

  create({ trainer, source = 'bildschirm', region = null, fps = null }) {
    if (typeof trainer !== 'string' || !trainer.trim() || trainer.length > 80) throw new Error('Trainer/Quelle fehlt');
    if (this.freeBytes() < this.limits.reserveBytes) throw new Error('Zu wenig freier Speicherplatz für eine Aufnahme');
    const id = randomUUID();
    const db = new DatabaseSync(this.path(id));
    db.exec(`PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;
      CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
      CREATE TABLE frames (seq INTEGER PRIMARY KEY, t INTEGER NOT NULL, w INTEGER NOT NULL, h INTEGER NOT NULL, sha256 TEXT NOT NULL, chain TEXT NOT NULL, png BLOB NOT NULL);`);
    const meta = { format: REC_FORMAT, id, trainer: trainer.trim(), source, region, fps, created: new Date().toISOString(), status: 'läuft', frames: 0, bytes: 0, chain: '0'.repeat(64) };
    const put = db.prepare('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)');
    for (const [k, v] of Object.entries(meta)) put.run(k, JSON.stringify(v));
    this.open.set(id, { db, meta, put, ins: db.prepare('INSERT INTO frames (seq, t, w, h, sha256, chain, png) VALUES (?, ?, ?, ?, ?, ?, ?)'), t0: Date.now() });
    return { id, file: `${id}.pai-rec.sqlite` };
  }

  /** Ein Bild anhängen; bei Grenze oder Fehler { ok:false, stop:true, reason } – nie still verworfen. */
  append(id, { t, png, w, h }) {
    const r = this.open.get(id);
    if (!r) return { ok: false, stop: true, reason: 'Aufzeichnung nicht offen' };
    const b = Buffer.from(png.buffer ? png.buffer.slice(png.byteOffset, png.byteOffset + png.byteLength) : png);
    const L = this.limits;
    if (!b.subarray(0, 8).equals(PNG)) return { ok: false, stop: false, reason: 'kein PNG-Bild' };
    if (b.length > L.frameBytes) return { ok: false, stop: false, reason: 'Bild zu groß' };
    if (!Number.isSafeInteger(t) || t < 0 || (r.meta.frames && t < r.lastT)) return { ok: false, stop: false, reason: 'Zeitstempel ungültig' };
    if (r.meta.frames >= L.frames) return { ok: false, stop: true, reason: `Höchstzahl ${L.frames} Bilder erreicht` };
    if (t > L.durationMs) return { ok: false, stop: true, reason: `Höchstdauer ${L.durationMs / 60000} min erreicht` };
    if (r.meta.bytes + b.length > L.fileBytes) return { ok: false, stop: true, reason: 'Höchstgröße der Datei erreicht' };
    if (this.freeBytes() < L.reserveBytes + b.length) return { ok: false, stop: true, reason: 'Speicherplatz knapp – Aufnahme kontrolliert beendet' };
    const hsh = sha(b), seq = r.meta.frames, chain = link(r.meta.chain, seq, t, hsh);
    try {
      r.db.exec('BEGIN IMMEDIATE');
      r.ins.run(seq, t, w | 0, h | 0, hsh, chain, b);
      if (seq === 0) { r.meta.start = new Date(Date.now() - t).toISOString(); r.put.run('start', JSON.stringify(r.meta.start)); }
      r.meta.frames++; r.meta.bytes += b.length; r.meta.chain = chain; r.lastT = t;
      r.put.run('frames', JSON.stringify(r.meta.frames)); r.put.run('bytes', JSON.stringify(r.meta.bytes)); r.put.run('chain', JSON.stringify(chain));
      r.db.exec('COMMIT');
    } catch (e) {
      try { r.db.exec('ROLLBACK'); } catch { /* bereits zurückgesetzt */ }
      return { ok: false, stop: true, reason: `Schreibfehler: ${String(e && e.message || e).slice(0, 200)}` };
    }
    return { ok: true, frames: r.meta.frames, bytes: r.meta.bytes };
  }

  finish(id, status = 'abgeschlossen') {
    const r = this.open.get(id);
    if (!r) throw new Error('Aufzeichnung nicht offen');
    r.meta.status = status; r.meta.finished = new Date().toISOString();
    r.put.run('status', JSON.stringify(status)); r.put.run('finished', JSON.stringify(r.meta.finished));
    r.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    r.db.close(); this.open.delete(id);
    return this.info(id);
  }

  /** Kopfdaten einer Aufzeichnung (ohne Bilder). */
  info(id) {
    const db = new DatabaseSync(this.path(id), { readOnly: true });
    try {
      const meta = Object.fromEntries(db.prepare('SELECT k, v FROM meta').all().map((x) => [x.k, JSON.parse(x.v)]));
      if (meta.format !== REC_FORMAT) throw new Error('kein Aufzeichnungsformat pai.aufzeichnung/2');
      return { ...meta, fileBytes: statSync(this.path(id)).size };
    } finally { db.close(); }
  }

  list() {
    return readdirSync(this.dir).filter((f) => f.endsWith('.pai-rec.sqlite')).map((f) => f.slice(0, -15)).filter((id) => SAFE_ID.test(id))
      .map((id) => { try { const i = this.info(id); return { ...i, open: this.open.has(id) }; } catch (e) { return { id, status: 'unlesbar', error: e.message }; } });
  }

  /** Zeitpunkte aller Bilder (für die sequenzielle Auswertung; ohne Bilddaten). */
  times(id) {
    if (this.open.has(id)) throw new Error('Aufzeichnung läuft noch');
    return this._reader(id).prepare('SELECT t FROM frames ORDER BY seq').all().map((r) => r.t);
  }

  /** Bild seq einer nicht mehr offenen Aufzeichnung lesen (Prüfsumme je Bild geprüft). */
  frame(id, seq) {
    if (this.open.has(id)) throw new Error('Aufzeichnung läuft noch – keine Auswertung während der Aufnahme');
    const db = this._reader(id);
    const r = db.prepare('SELECT seq, t, w, h, sha256, png FROM frames WHERE seq = ?').get(seq);
    if (!r) return null;
    const png = Buffer.from(r.png);
    if (sha(png) !== r.sha256) throw new Error(`Bild ${seq}: Prüfsumme stimmt nicht`);
    return { seq: r.seq, t: r.t, w: r.w, h: r.h, png };
  }
  _reader(id) {
    if (!this.readers) this.readers = new Map();
    let db = this.readers.get(id);
    if (!db) { db = new DatabaseSync(this.path(id), { readOnly: true }); this.readers.set(id, db); if (this.readers.size > 2) { const [k, v] = this.readers.entries().next().value; v.close(); this.readers.delete(k); } }
    return db;
  }
  closeReaders() { for (const db of (this.readers || new Map()).values()) db.close(); this.readers = new Map(); }

  /** Vollständige Prüfung: jedes Bild, Kette, Kopfdaten. */
  verify(id) {
    const db = new DatabaseSync(this.path(id), { readOnly: true });
    try {
      const meta = Object.fromEntries(db.prepare('SELECT k, v FROM meta').all().map((x) => [x.k, JSON.parse(x.v)]));
      let prev = '0'.repeat(64), n = 0, bytes = 0, lastT = -1;
      for (const r of db.prepare('SELECT seq, t, sha256, chain, png FROM frames ORDER BY seq').iterate()) {
        if (r.seq !== n || r.t < lastT) return { ok: false, frames: n, reason: `Reihenfolge bei Bild ${r.seq}` };
        if (sha(Buffer.from(r.png)) !== r.sha256) return { ok: false, frames: n, reason: `Prüfsumme Bild ${r.seq}` };
        const c = link(prev, r.seq, r.t, r.sha256);
        if (c !== r.chain) return { ok: false, frames: n, reason: `Kette bei Bild ${r.seq}` };
        prev = c; n++; bytes += r.png.length; lastT = r.t;
      }
      const head = meta.frames === n && meta.chain === prev && meta.bytes === bytes;
      return { ok: head, frames: n, bytes, chain: prev, status: meta.status, reason: head ? null : 'Kopfdaten passen nicht zu den Bildern' };
    } finally { db.close(); }
  }

  /** Nach Abbruch/Absturz: gültige Bilder bis zur ersten Unstimmigkeit behalten, Rest entfernen, als 'wiederhergestellt' schließen. */
  recover(id) {
    if (this.open.has(id)) throw new Error('Aufzeichnung ist offen');
    const db = new DatabaseSync(this.path(id));
    try {
      db.exec('PRAGMA journal_mode = WAL');
      const meta = Object.fromEntries(db.prepare('SELECT k, v FROM meta').all().map((x) => [x.k, JSON.parse(x.v)]));
      if (meta.status !== 'läuft') return { ok: true, status: meta.status, frames: meta.frames, changed: false };
      let prev = '0'.repeat(64), n = 0, bytes = 0;
      for (const r of db.prepare('SELECT seq, t, sha256, chain, png FROM frames ORDER BY seq').iterate()) {
        if (r.seq !== n || sha(Buffer.from(r.png)) !== r.sha256 || link(prev, r.seq, r.t, r.sha256) !== r.chain) break;
        prev = r.chain; n++; bytes += r.png.length;
      }
      db.exec('BEGIN IMMEDIATE');
      db.prepare('DELETE FROM frames WHERE seq >= ?').run(n);
      const put = db.prepare('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)');
      for (const [k, v] of Object.entries({ frames: n, bytes, chain: prev, status: 'wiederhergestellt', finished: new Date().toISOString() })) put.run(k, JSON.stringify(v));
      db.exec('COMMIT');
      return { ok: true, status: 'wiederhergestellt', frames: n, changed: true };
    } finally { db.close(); }
  }

  /** Nebendateien (-wal, -shm) ohne zugehörige Aufzeichnungsdatei entfernen (Reste abgewiesener Importe, M7-g); liefert die Anzahl. */
  removeOrphanSidecars() {
    let n = 0;
    for (const f of readdirSync(this.dir)) {
      const m = /^(.+)\.pai-rec\.sqlite-(wal|shm)$/.exec(f);
      if (!m || !SAFE_ID.test(m[1]) || this.open.has(m[1]) || existsSync(this.path(m[1]))) continue;
      rmSync(join(this.dir, f), { force: true, maxRetries: 6, retryDelay: 100 }); n++;
    }
    return n;
  }

  remove(id) {
    if (this.open.has(id)) throw new Error('Aufzeichnung ist offen');
    const rd = this.readers && this.readers.get(id); if (rd) { rd.close(); this.readers.delete(id); } // Prüfbefund G2 (Windows: geöffnete Datei)
    // Befund W-5: Nebendateien zuerst, Hauptdatei zuletzt (ein Fehlschlag bleibt wiederholbar); mit Wiederholung, falls ein
    // Schutzprogramm die Datei unter Windows noch kurz offen hält
    for (const s of ['-shm', '-wal', '']) rmSync(this.path(id) + s, { force: true, maxRetries: 6, retryDelay: 100 });
  }
  /** Beim Beenden: offene Aufzeichnungen als abgebrochen schließen (status bleibt 'läuft' ⇒ beim nächsten Start wiederherstellbar). */
  closeAll() { for (const r of this.open.values()) { try { r.db.close(); } catch { /* schon zu */ } } this.open.clear(); this.closeReaders(); }
}
