// SQLite-Speicher für Node (node:sqlite, in Node 22 als experimentell gekennzeichnet).
// Eine Datei, Transaktionen, Indizes je Spieler. Für große Datenmengen (Millionen Hände) gedacht.

import { DatabaseSync } from 'node:sqlite';

const SCHEMA = `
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
    this.db.exec(SCHEMA);
    const q = (sql) => this.db.prepare(sql);
    this.s = {
      getMeta: q('SELECT v FROM meta WHERE k = ?'), setMeta: q('INSERT INTO meta(k, v) VALUES(?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v'),
      putHand: q('INSERT INTO hands(id, ts, hash, json) VALUES(?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET ts = excluded.ts, hash = excluded.hash, json = excluded.json'),
      putHP: q('INSERT OR IGNORE INTO hand_players(player, hand_id, ts) VALUES(?, ?, ?)'),
      delHP: q('DELETE FROM hand_players WHERE hand_id = ?'),
      hasHand: q('SELECT 1 AS x FROM hands WHERE id = ?'), getHand: q('SELECT id, ts, hash, json FROM hands WHERE id = ?'),
      idsOf: q('SELECT hand_id FROM hand_players WHERE player = ? ORDER BY ts, hand_id'),
      allIds: q('SELECT id FROM hands ORDER BY ts, id'), count: q('SELECT COUNT(*) AS n FROM hands'),
      delHand: q('DELETE FROM hands WHERE id = ?'),
      putProfile: q('INSERT INTO profiles(key, json) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET json = excluded.json'),
      getProfile: q('SELECT json FROM profiles WHERE key = ?'), allProfiles: q('SELECT json FROM profiles ORDER BY key'),
      delProfile: q('DELETE FROM profiles WHERE key = ?'), delHPPlayer: q('DELETE FROM hand_players WHERE player = ?'),
      putHyp: q('INSERT INTO hypotheses(id, player, json) VALUES(?, ?, ?) ON CONFLICT(id) DO UPDATE SET player = excluded.player, json = excluded.json'),
      hypsOf: q('SELECT json FROM hypotheses WHERE player = ? ORDER BY id'), allHyps: q('SELECT json FROM hypotheses ORDER BY id'),
      delHyp: q('DELETE FROM hypotheses WHERE id = ?'),
      log: q('INSERT INTO log(json) VALUES(?)'), getLog: q('SELECT json FROM log ORDER BY id DESC LIMIT ?'),
    };
    return this;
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
  async putHands(recs) {
    this._tx(() => {
      for (const r of recs) {
        this.s.putHand.run(r.id, r.ts, r.hash, r.json);
        for (const p of r.players) this.s.putHP.run(p, r.id, r.ts);
      }
    });
  }
  async replaceHand(r) {
    this._tx(() => {
      this.s.delHP.run(r.id);
      this.s.putHand.run(r.id, r.ts, r.hash, r.json);
      for (const p of r.players) this.s.putHP.run(p, r.id, r.ts);
    });
  }
  async hasHand(id) { return !!this.s.hasHand.get(id); }
  async getHand(id) { const r = this.s.getHand.get(id); return r ? { ...r } : null; }
  async handIdsOf(key) { return this.s.idsOf.all(key).map((r) => r.hand_id); }
  async allHandIds() { return this.s.allIds.all().map((r) => r.id); }
  async countHands() { return this.s.count.get().n; }
  async deleteHand(id) { this._tx(() => { this.s.delHP.run(id); this.s.delHand.run(id); }); }
  async putProfiles(list) { this._tx(() => { for (const p of list) this.s.putProfile.run(p.key, JSON.stringify(p)); }); }
  async getProfile(key) { const r = this.s.getProfile.get(key); return r ? JSON.parse(r.json) : null; }
  async allProfiles() { return this.s.allProfiles.all().map((r) => JSON.parse(r.json)); }
  async deleteProfile(key) { this.s.delProfile.run(key); }
  async putHypotheses(list) { this._tx(() => { for (const h of list) this.s.putHyp.run(h.id, h.player, JSON.stringify(h)); }); }
  async hypothesesOf(key) { return this.s.hypsOf.all(key).map((r) => JSON.parse(r.json)); }
  async allHypotheses() { return this.s.allHyps.all().map((r) => JSON.parse(r.json)); }
  async deleteHypothesis(id) { this.s.delHyp.run(id); }
  async appendLog(e) { this.s.log.run(JSON.stringify(e)); }
  async getLog(limit = 100) { return this.s.getLog.all(limit).map((r) => JSON.parse(r.json)).reverse(); }
  async clear() { this.db.exec('DELETE FROM meta; DELETE FROM hands; DELETE FROM hand_players; DELETE FROM profiles; DELETE FROM hypotheses; DELETE FROM log;'); }
  /** Physisch verdichten: freigegebene Seiten überschreiben (secure_delete), WAL leeren, Datei neu aufbauen. */
  async compact() {
    if (this.inLock) { this.pendingCompact = true; return; } // VACUUM nicht innerhalb einer Transaktion: nach COMMIT
    this.db.exec('PRAGMA wal_checkpoint(TRUNCATE); VACUUM; PRAGMA wal_checkpoint(TRUNCATE);');
  }
  async close() { if (this.db) { this.db.close(); this.db = null; } }
}
