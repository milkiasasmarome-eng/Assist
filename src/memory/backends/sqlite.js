// SQLite-Speicher für Node (node:sqlite, in Node 22 als experimentell gekennzeichnet).
// Eine Datei, Transaktionen, Indizes je Spieler. Für große Datenmengen (Millionen Hände) gedacht.
//
// Physisches Layout (PRAGMA user_version):
//  1 (0.1.0–0.2.0): Hände als JSON-Text, Spieler-Index mit Text-Schlüsseln (Spieler, Hand-ID).
//  2 (0.3.0, Arbeitspaket 9): normalisiert und komprimiert – Spieler-Tabelle mit Ganzzahl-Schlüssel, Index
//    hand_players(pid, ts, rid) WITHOUT ROWID, Hände als BLOB (Format-Byte 1 = deflateRaw mit festem Wörterbuch DICT_V1),
//    SHA-256 als 32 Byte, Profile komprimiert. Die Schnittstelle bleibt gleich (getHand liefert {id, ts, hash, json}),
//    der Inhalt ist verlustfrei identisch (Prüfsummen unverändert). Layout 1 wird beim Öffnen migriert; vorher wird eine
//    Kopie der Datei als <datei>.layout1.bak angelegt (Datenformat nur mit Migration und Sicherung, AGENTS.md Nr. 6).

import { DatabaseSync } from 'node:sqlite';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { copyFileSync, existsSync } from 'node:fs';
import { DICT_V1 } from './dict-v1.js';

export const LAYOUT = 2;
const DICT = Buffer.from(DICT_V1, 'utf8');
/** Kodierung eines JSON-Textes: Format-Byte 1 + deflateRaw (Stufe 6, Wörterbuch DICT_V1). */
export function encodeBody(json) { return Buffer.concat([Buffer.from([1]), deflateRawSync(Buffer.from(json, 'utf8'), { level: 6, dictionary: DICT })]); }
/** Dekodierung; beschädigte Daten liefern einen ungültigen JSON-Text (verify meldet die Hand als Prüfsummenfehler). */
export function safeDecode(buf) { try { return decodeBody(buf); } catch { return '\u0000beschädigt'; } }
export function decodeBody(buf) {
  const b = Buffer.from(buf);
  if (b[0] === 1) return inflateRawSync(b.subarray(1), { dictionary: DICT }).toString('utf8');
  if (b[0] === 0) return b.subarray(1).toString('utf8');
  throw new Error(`Unbekanntes Kodierungsformat ${b[0]}`);
}

const SCHEMA_V2 = `
CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS players (pid INTEGER PRIMARY KEY, key TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS hands (rid INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, ts REAL NOT NULL, hash BLOB NOT NULL, body BLOB NOT NULL);
CREATE INDEX IF NOT EXISTS hands_ts ON hands(ts, id);
CREATE TABLE IF NOT EXISTS hand_players (pid INTEGER NOT NULL, ts REAL NOT NULL, rid INTEGER NOT NULL, PRIMARY KEY (pid, ts, rid)) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS hp_rid ON hand_players(rid);
CREATE TABLE IF NOT EXISTS profiles (key TEXT PRIMARY KEY, body BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS hypotheses (id TEXT PRIMARY KEY, player TEXT NOT NULL, json TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS hyp_player ON hypotheses(player);
CREATE TABLE IF NOT EXISTS log (id INTEGER PRIMARY KEY AUTOINCREMENT, json TEXT NOT NULL);
`;

// Layout 1 (nur zur Dokumentation; wird beim Öffnen migriert)
const SCHEMA_LAYOUT1 = `
CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS hands (id TEXT PRIMARY KEY, ts REAL NOT NULL, hash TEXT NOT NULL, json TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS hand_players (player TEXT NOT NULL, hand_id TEXT NOT NULL, ts REAL NOT NULL, PRIMARY KEY (player, hand_id));
CREATE INDEX IF NOT EXISTS hp_player_ts ON hand_players(player, ts);
CREATE INDEX IF NOT EXISTS hp_hand ON hand_players(hand_id);
CREATE INDEX IF NOT EXISTS hands_ts ON hands(ts);
CREATE TABLE IF NOT EXISTS profiles (key TEXT PRIMARY KEY, json TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS hypotheses (id TEXT PRIMARY KEY, player TEXT NOT NULL, json TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS hyp_player ON hypotheses(player);
CREATE TABLE IF NOT EXISTS log (id INTEGER PRIMARY KEY AUTOINCREMENT, json TEXT NOT NULL);
`;

// Sperre je Datei innerhalb eines Prozesses: mehrere Verbindungen auf dieselbe Datei warten aufeinander, statt sich mit
// BEGIN IMMEDIATE gegenseitig synchron zu blockieren (Prüfrunde 3). Über Prozesse hinweg wirkt busy_timeout.
const PATH_LOCKS = new Map();

export class SqliteBackend {
  constructor(path) { this.kind = 'sqlite'; this.path = path; }
  async init() {
    this.db = new DatabaseSync(this.path);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA secure_delete = ON; PRAGMA busy_timeout = 60000;');
    const hasOld = this.db.prepare("SELECT 1 AS x FROM pragma_table_info('hands') WHERE name = 'json'").get();
    if (hasOld) this._migrateLayout1();
    this.db.exec(SCHEMA_V2);
    this.db.exec(`PRAGMA user_version = ${LAYOUT}`);
    this._prepare();
    return this;
  }
  /** Layout 1 → 2: Sicherungskopie der Datei, dann Umbau in einer Transaktion, danach VACUUM. */
  _migrateLayout1() {
    this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    const bak = `${this.path}.layout1.bak`;
    if (this.path !== ':memory:' && !existsSync(bak)) copyFileSync(this.path, bak);
    this.migratedFromLayout1 = { backup: this.path === ':memory:' ? null : bak };
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.exec(`ALTER TABLE hands RENAME TO hands_l1; ALTER TABLE hand_players RENAME TO hand_players_l1; ALTER TABLE profiles RENAME TO profiles_l1;
        DROP INDEX IF EXISTS hp_player_ts; DROP INDEX IF EXISTS hp_hand; DROP INDEX IF EXISTS hands_ts;`);
      this.db.exec(SCHEMA_V2);
      const insH = this.db.prepare('INSERT INTO hands(id, ts, hash, body) VALUES(?, ?, ?, ?)');
      for (const r of this.db.prepare('SELECT id, ts, hash, json FROM hands_l1 ORDER BY ts, id').iterate()) insH.run(r.id, r.ts, Buffer.from(r.hash, 'hex'), encodeBody(r.json));
      this.db.exec(`INSERT OR IGNORE INTO players(key) SELECT DISTINCT player FROM hand_players_l1;
        INSERT OR IGNORE INTO hand_players(pid, ts, rid) SELECT p.pid, hp.ts, h.rid FROM hand_players_l1 hp JOIN players p ON p.key = hp.player JOIN hands h ON h.id = hp.hand_id;`);
      const insP = this.db.prepare('INSERT INTO profiles(key, body) VALUES(?, ?)');
      for (const r of this.db.prepare('SELECT key, json FROM profiles_l1').iterate()) insP.run(r.key, encodeBody(r.json));
      const n1 = this.db.prepare('SELECT COUNT(*) AS n FROM hands_l1').get().n, n2 = this.db.prepare('SELECT COUNT(*) AS n FROM hands').get().n;
      const m1 = this.db.prepare('SELECT COUNT(*) AS n FROM hand_players_l1').get().n, m2 = this.db.prepare('SELECT COUNT(*) AS n FROM hand_players').get().n;
      if (n1 !== n2 || m1 !== m2) throw new Error(`Layout-Migration unvollständig (${n1}/${n2} Hände, ${m1}/${m2} Indexeinträge)`);
      this.db.exec('DROP TABLE hands_l1; DROP TABLE hand_players_l1; DROP TABLE profiles_l1;');
      this.db.prepare("INSERT INTO log(json) VALUES(?)").run(JSON.stringify({ ts: Date.now(), kind: 'layout-migration', from: 1, to: LAYOUT, hands: n2 }));
      this.db.exec('COMMIT');
    } catch (e) { try { this.db.exec('ROLLBACK'); } catch { /* bereits beendet */ } throw e; }
    this.db.exec('VACUUM; PRAGMA wal_checkpoint(TRUNCATE);');
  }
  _prepare() {
    const q = (sql) => this.db.prepare(sql);
    this.pids = new Map();
    this.s = {
      getMeta: q('SELECT v FROM meta WHERE k = ?'), setMeta: q('INSERT INTO meta(k, v) VALUES(?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v'),
      putHand: q('INSERT INTO hands(id, ts, hash, body) VALUES(?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET ts = excluded.ts, hash = excluded.hash, body = excluded.body'),
      ridOf: q('SELECT rid FROM hands WHERE id = ?'),
      putPlayer: q('INSERT OR IGNORE INTO players(key) VALUES(?)'), pidOf: q('SELECT pid FROM players WHERE key = ?'),
      putHP: q('INSERT OR IGNORE INTO hand_players(pid, ts, rid) VALUES(?, ?, ?)'),
      delHP: q('DELETE FROM hand_players WHERE rid = ?'),
      hasHand: q('SELECT 1 AS x FROM hands WHERE id = ?'), getHand: q('SELECT id, ts, hash, body FROM hands WHERE id = ?'),
      idsOf: q('SELECT h.id AS id FROM hand_players hp JOIN hands h ON h.rid = hp.rid WHERE hp.pid = ? ORDER BY hp.ts, h.id'),
      allIds: q('SELECT id FROM hands ORDER BY ts, id'), count: q('SELECT COUNT(*) AS n FROM hands'),
      delHand: q('DELETE FROM hands WHERE id = ?'),
      putProfile: q('INSERT INTO profiles(key, body) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET body = excluded.body'),
      getProfile: q('SELECT body FROM profiles WHERE key = ?'), allProfiles: q('SELECT body FROM profiles ORDER BY key'),
      delProfile: q('DELETE FROM profiles WHERE key = ?'), delHPPlayer: q('DELETE FROM hand_players WHERE pid = ?'),
      putHyp: q('INSERT INTO hypotheses(id, player, json) VALUES(?, ?, ?) ON CONFLICT(id) DO UPDATE SET player = excluded.player, json = excluded.json'),
      hypsOf: q('SELECT json FROM hypotheses WHERE player = ? ORDER BY id'), allHyps: q('SELECT json FROM hypotheses ORDER BY id'),
      delHyp: q('DELETE FROM hypotheses WHERE id = ?'),
      log: q('INSERT INTO log(json) VALUES(?)'), getLog: q('SELECT json FROM log ORDER BY id DESC LIMIT ?'),
    };
  }
  _pid(key, create = true) {
    let p = this.pids.get(key);
    if (p !== undefined) return p;
    if (create) this.s.putPlayer.run(key);
    const r = this.s.pidOf.get(key);
    if (!r) return null;
    p = Number(r.pid);
    if (this.pids.size > 200000) this.pids.clear();
    this.pids.set(key, p);
    return p;
  }
  _putHand(r) {
    this.s.putHand.run(r.id, r.ts, Buffer.from(r.hash, 'hex'), encodeBody(r.json));
    const rid = Number(this.s.ridOf.get(r.id).rid);
    for (const p of r.players) this.s.putHP.run(this._pid(p), r.ts, rid);
    return rid;
  }
  _tx(fn) {
    if (this.inLock) { fn(); return; } // bereits in der Schreibtransaktion des Sperrabschnitts
    this.db.exec('BEGIN');
    try { fn(); this.db.exec('COMMIT'); } catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }
  /**
   * Exklusiver Schreibabschnitt über Prozessgrenzen: BEGIN IMMEDIATE hält die Schreibsperre der Datei bis zum Ende;
   * andere Prozesse warten (busy_timeout). Fehler ⇒ ROLLBACK des ganzen Abschnitts. In einem Prozess: Warteschlange.
   */
  withWriteLock(fn) {
    const run = async () => {
      this.db.exec('BEGIN IMMEDIATE');
      this.inLock = true;
      try {
        const out = await fn(); this.inLock = false; this.db.exec('COMMIT');
        if (this.pendingCompact) {
          this.pendingCompact = false;
          try { await this.compact(); this.lastCompactError = null; } catch (e) { this.lastCompactError = e; }
        }
        return out;
      }
      catch (e) { this.inLock = false; try { this.db.exec('ROLLBACK'); } catch { /* bereits beendet */ } throw e; }
    };
    const prev = PATH_LOCKS.get(this.path) || Promise.resolve();
    const p = prev.then(run, run);
    PATH_LOCKS.set(this.path, p.catch(() => {}));
    return p;
  }
  async getMeta(k) { const r = this.s.getMeta.get(k); return r ? JSON.parse(r.v) : undefined; }
  async setMeta(k, v) { this.s.setMeta.run(k, JSON.stringify(v)); }
  async putHands(recs) { this._tx(() => { for (const r of recs) this._putHand(r); }); }
  async replaceHand(r) {
    this._tx(() => {
      const old = this.s.ridOf.get(r.id);
      if (old) this.s.delHP.run(old.rid);
      this._putHand(r);
    });
  }
  async hasHand(id) { return !!this.s.hasHand.get(id); }
  async getHand(id) { const r = this.s.getHand.get(id); return r ? { id: r.id, ts: r.ts, hash: Buffer.from(r.hash).toString('hex'), json: safeDecode(r.body) } : null; }
  async handIdsOf(key) { const pid = this._pid(key, false); return pid === null ? [] : this.s.idsOf.all(pid).map((r) => r.id); }
  async allHandIds() { return this.s.allIds.all().map((r) => r.id); }
  /** Alle Hände in Reihenfolge (ts, id) als Strom – ohne alle IDs gleichzeitig im Speicher (Arbeitspaket 9). */
  async *iterHands() { for (const r of this.db.prepare('SELECT id, ts, hash, body FROM hands ORDER BY ts, id').iterate()) yield { id: r.id, ts: r.ts, hash: Buffer.from(r.hash).toString('hex'), json: safeDecode(r.body) }; }
  async countHands() { return Number(this.s.count.get().n); }
  async deleteHand(id) { this._tx(() => { const r = this.s.ridOf.get(id); if (r) this.s.delHP.run(r.rid); this.s.delHand.run(id); }); }
  async putProfiles(list) { this._tx(() => { for (const p of list) this.s.putProfile.run(p.key, encodeBody(JSON.stringify(p))); }); }
  async getProfile(key) { const r = this.s.getProfile.get(key); return r ? JSON.parse(decodeBody(r.body)) : null; }
  async allProfiles() { return this.s.allProfiles.all().map((r) => JSON.parse(decodeBody(r.body))); }
  async deleteProfile(key) { this.s.delProfile.run(key); }
  /** Spieler physisch vergessen: Indexeinträge und Zeile in der Spieler-Tabelle (nach der Pseudonymisierung der Rohdaten). */
  async forgetPlayer(key) {
    const pid = this._pid(key, false);
    if (pid === null) return;
    this._tx(() => { this.s.delHPPlayer.run(pid); this.db.prepare('DELETE FROM players WHERE pid = ?').run(pid); });
    this.pids.delete(key);
  }
  async putHypotheses(list) { this._tx(() => { for (const h of list) this.s.putHyp.run(h.id, h.player, JSON.stringify(h)); }); }
  async hypothesesOf(key) { return this.s.hypsOf.all(key).map((r) => JSON.parse(r.json)); }
  async allHypotheses() { return this.s.allHyps.all().map((r) => JSON.parse(r.json)); }
  async deleteHypothesis(id) { this.s.delHyp.run(id); }
  async appendLog(e) { this.s.log.run(JSON.stringify(e)); }
  async getLog(limit = 100) { return this.s.getLog.all(limit).map((r) => JSON.parse(r.json)).reverse(); }
  async clear() { this.db.exec('DELETE FROM meta; DELETE FROM hands; DELETE FROM hand_players; DELETE FROM players; DELETE FROM profiles; DELETE FROM hypotheses; DELETE FROM log;'); this.pids = new Map(); }
  /** Speicherbedarf je Tabelle/Index (dbstat, falls verfügbar) für die Speicheranalyse. */
  sizes() {
    try { return Object.fromEntries(this.db.prepare('SELECT name, SUM(pgsize) AS bytes FROM dbstat GROUP BY name ORDER BY bytes DESC').all().map((r) => [r.name, Number(r.bytes)])); }
    catch { return null; }
  }
  /** Physisch verdichten: freigegebene Seiten überschreiben (secure_delete), WAL leeren, Datei neu aufbauen. */
  async compact() {
    if (this.inLock) { this.pendingCompact = true; return; } // VACUUM nicht innerhalb einer Transaktion: nach COMMIT
    this.db.exec('PRAGMA wal_checkpoint(TRUNCATE); VACUUM; PRAGMA wal_checkpoint(TRUNCATE);');
  }
  async close() { if (this.db) { this.db.close(); this.db = null; } }
}
