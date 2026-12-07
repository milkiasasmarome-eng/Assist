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
//  Reparatur innerhalb von Layout 2 (0.4.0, Arbeitspaket 9): Der veröffentlichte Entwicklungsstand cae3b43 legte die Tabelle
//    players ohne AUTOINCREMENT an; SQLite vergibt dort freigegebene Spieler-IDs neu (Prüfbefund C-1). Solche Dateien werden beim
//    Öffnen nach einer geprüften Sicherung (<datei>.players-autoinc.bak) auf AUTOINCREMENT umgebaut; die IDs bleiben erhalten.
//    Das Layout bleibt 2 (0.3.0 öffnet die reparierte Datei unverändert).
//
// Sicherungsdateien entstehen atomar: VACUUM INTO in <name>.bak.<pid>.tmp, Zählprüfung aller Tabellen und quick_check der Kopie,
// fsync, erst dann Umbenennung in <name>.bak. Ein Abbruch hinterlässt höchstens eine .tmp-Datei, nie eine unvollständige .bak.

import { DatabaseSync } from 'node:sqlite';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { existsSync, readdirSync, rmSync, openSync, fsyncSync, closeSync } from 'node:fs';
import { renameRetry, RM_RETRY } from './fs-retry.js';
import { dirname, basename, join } from 'node:path';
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
CREATE TABLE IF NOT EXISTS players (pid INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT NOT NULL UNIQUE);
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
/** Anzahl offener Sperr-Einträge (Langzeittest V4-S1: Einträge werden nach dem letzten Abschnitt entfernt). */
export function pathLockCount() { return PATH_LOCKS.size; }

export class SqliteBackend {
  constructor(path) { this.kind = 'sqlite'; this.path = path; }
  async init() {
    this.db = new DatabaseSync(this.path);
    // busy_timeout zuerst: Der Wechsel in den WAL-Modus braucht bei Dateien im Rollback-Modus (z. B. Sicherungen aus VACUUM INTO)
    // eine exklusive Sperre und scheiterte sonst sofort, wenn ein zweiter Prozess gleichzeitig öffnet (Test V4-M3).
    this.db.exec('PRAGMA busy_timeout = 60000; PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA secure_delete = ON;');
    // Schutz vor neueren Layouts (Prüfbefund C-13): nie herabstufen
    const uv = Number(this.db.prepare('PRAGMA user_version').get().user_version);
    if (uv > LAYOUT) { this.db.close(); this.db = null; throw new Error(`Datenbank-Layout ${uv} ist neuer als diese Software (Layout ${LAYOUT}); bitte aktuelle Version verwenden`); }
    if (this._hasLayout1()) this._migrateLayout1();
    this.db.exec(SCHEMA_V2);
    if (!this._playersAutoinc()) this._repairPlayersAutoinc();
    this._prepare();
    if (uv !== LAYOUT) this.db.exec(`PRAGMA user_version = ${LAYOUT}`); // erst nach erfolgreichem Aufbau
    return this;
  }
  _hasLayout1() { return !!this.db.prepare("SELECT 1 AS x FROM pragma_table_info('hands') WHERE name = 'json'").get(); }
  _playersAutoinc() {
    const r = this.db.prepare("SELECT sql FROM sqlite_schema WHERE type = 'table' AND name = 'players'").get();
    return !r || /AUTOINCREMENT/i.test(r.sql);
  }
  /**
   * Geprüfte Sicherungskopie der Datei (vor jeder Format- oder Layoutänderung): VACUUM INTO in eine temporäre Datei
   * (enthält auch Inhalte der WAL-Datei; Prüfbefund C-3), Zeilenzahl jeder Tabelle und quick_check der Kopie prüfen, fsync,
   * dann atomar umbenennen. Eine ältere Sicherung wird nie überschrieben, sondern mit Zeitstempel ergänzt. Scheitert die
   * Prüfung, wird die Kopie entfernt und der Fehler weitergegeben (die Änderung unterbleibt).
   * Aufruf nur unter BEGIN IMMEDIATE dieser Verbindung (VACUUM INTO ist in einer Transaktion nicht möglich, deshalb über eine
   * zweite, lesende Verbindung): So ist die Kopie genau der Stand, auf den die Änderung angewandt wird, und zwei gleichzeitig
   * öffnende Prozesse schreiben nie in dieselbe Datei (Test V4-M3: „disk I/O error“, als beide dieselbe .tmp-Datei nutzten).
   */
  _backupFile(tag) {
    if (this.path === ':memory:') return null;
    let bak = `${this.path}.${tag}.bak`;
    if (existsSync(bak)) bak = `${this.path}.${tag}-${new Date().toISOString().replace(/[:.]/g, '-')}.bak`;
    const tmp = `${bak}.${process.pid}.tmp`;
    // liegengebliebene Kopien früherer Abbrüche dieser Sicherung entfernen (nie vollständig geprüft, nie als Sicherung gezählt)
    const dir = dirname(this.path), pre = basename(bak);
    for (const x of readdirSync(dir)) if (x.startsWith(`${pre}.`) && x.endsWith('.tmp')) rmSync(join(dir, x), RM_RETRY);
    try {
      const src = new DatabaseSync(this.path);
      try { src.exec('PRAGMA busy_timeout = 60000'); src.prepare('VACUUM INTO ?').run(tmp); } finally { src.close(); }
      const chk = new DatabaseSync(tmp, { readOnly: true });
      try {
        const qc = chk.prepare('PRAGMA quick_check').all().map((r) => Object.values(r)[0]);
        if (qc.length !== 1 || qc[0] !== 'ok') throw new Error(`Sicherung ${tag} beschädigt: ${qc.slice(0, 3).join('; ')}`);
        const tables = this.db.prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all().map((r) => r.name);
        for (const t of tables) {
          const a = Number(chk.prepare(`SELECT COUNT(*) AS n FROM "${t}"`).get().n), b = Number(this.db.prepare(`SELECT COUNT(*) AS n FROM "${t}"`).get().n);
          if (a !== b) throw new Error(`Sicherung ${tag} unvollständig (Tabelle ${t}: ${a}/${b} Zeilen)`);
        }
      } finally { chk.close(); }
      const fd = openSync(tmp, 'r+');
      try { fsyncSync(fd); } finally { closeSync(fd); }
      renameRetry(tmp, bak); // Befund W-5: frisch geschriebene Datei kann unter Windows kurz gesperrt sein
    } catch (e) { try { rmSync(tmp, RM_RETRY); } catch { /* Rest wird beim nächsten Lauf entfernt */ } throw e; }
    return bak;
  }
  /**
   * Reparatur innerhalb Layout 2 (Prüfbefund C-1, Dateien aus cae3b43): players mit AUTOINCREMENT neu aufbauen, IDs erhalten.
   * Unter BEGIN IMMEDIATE erneut prüfen (zwei gleichzeitig öffnende Prozesse reparieren nicht doppelt).
   */
  _repairPlayersAutoinc() {
    this.db.exec('BEGIN IMMEDIATE');
    let bak = null;
    try {
      if (this._playersAutoinc()) { this.db.exec('ROLLBACK'); return; }
      const rows = Number(this.db.prepare('SELECT COUNT(*) AS n FROM players').get().n);
      if (rows > 0) bak = this._backupFile('players-autoinc');
      this.db.exec(`CREATE TABLE players_ai (pid INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT NOT NULL UNIQUE);
        INSERT INTO players_ai(pid, key) SELECT pid, key FROM players ORDER BY pid;
        DROP TABLE players; ALTER TABLE players_ai RENAME TO players;`);
      const n = Number(this.db.prepare('SELECT COUNT(*) AS n FROM players').get().n);
      if (n !== rows) throw new Error(`Reparatur der Spieler-Tabelle unvollständig (${n}/${rows})`);
      this.db.prepare('INSERT INTO log(json) VALUES(?)').run(JSON.stringify({ ts: Date.now(), kind: 'layout-repair', what: 'players-autoincrement', players: n }));
      this.db.exec('COMMIT');
    } catch (e) { try { this.db.exec('ROLLBACK'); } catch { /* bereits beendet */ } throw e; }
    this.repairedPlayersAutoinc = { backup: bak };
  }
  /** Layout 1 → 2: geprüfte Sicherungskopie der Datei, dann Umbau in einer Transaktion, danach VACUUM. */
  _migrateLayout1() {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      // Zwei Prozesse öffnen gleichzeitig: der zweite findet nach dem Warten auf die Sperre bereits Layout 2 vor
      if (!this._hasLayout1()) { this.db.exec('ROLLBACK'); return; }
      // Scheitert die Sicherung, unterbleibt die Migration.
      const bak = this._backupFile('layout1');
      this.migratedFromLayout1 = { backup: bak };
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
      pageFirst: q('SELECT id, ts, hash, body FROM hands ORDER BY ts, id LIMIT ?'),
      pageAfter: q('SELECT id, ts, hash, body FROM hands WHERE (ts, id) > (?, ?) ORDER BY ts, id LIMIT ?'),
      profPage: q('SELECT key, body FROM profiles WHERE key > ? ORDER BY key LIMIT ?'),
    };
  }
  /**
   * Spieler-ID zu einem Schlüssel. Zwischengespeichert nur innerhalb eines Schreibabschnitts (inLock; der Speicher wird zu
   * Beginn jedes Abschnitts, nach ROLLBACK und nach forgetPlayer geleert). Außerhalb der Sperre kann eine andere Verbindung
   * den Spieler inzwischen gelöscht und neu angelegt haben (Prüfbefund C-1, Gegenbeispiel V4-D1): dort immer frisch lesen.
   */
  _pid(key, create = true) {
    const cache = this.inLock;
    if (cache) { const p = this.pids.get(key); if (p !== undefined) return p; }
    if (create) this.s.putPlayer.run(key);
    const r = this.s.pidOf.get(key);
    if (!r) return null;
    const p = Number(r.pid);
    if (cache) { if (this.pids.size > 200000) this.pids.clear(); this.pids.set(key, p); }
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
    try { fn(); this.db.exec('COMMIT'); } catch (e) { this.db.exec('ROLLBACK'); this.pids = new Map(); throw e; }
  }
  /**
   * Exklusiver Schreibabschnitt über Prozessgrenzen: BEGIN IMMEDIATE hält die Schreibsperre der Datei bis zum Ende;
   * andere Prozesse warten (busy_timeout). Fehler ⇒ ROLLBACK des ganzen Abschnitts. In einem Prozess: Warteschlange.
   */
  withWriteLock(fn) {
    const run = async () => {
      this.db.exec('BEGIN IMMEDIATE');
      this.inLock = true;
      // Spieler-IDs nur innerhalb eines Schreibabschnitts zwischenspeichern (Prüfbefund C-1): andere Instanzen können
      // Spieler gelöscht oder angelegt haben; nach ROLLBACK sind zwischengespeicherte IDs ungültig.
      this.pids = new Map();
      try {
        const out = await fn(); this.inLock = false; this.db.exec('COMMIT');
        if (this.pendingCompact) {
          this.pendingCompact = false;
          try { this.lastCompact = await this.compact(); } catch (e) { this.lastCompact = { ok: false, error: e.message }; }
        }
        return out;
      }
      catch (e) { this.inLock = false; this.pids = new Map(); try { this.db.exec('ROLLBACK'); } catch { /* bereits beendet */ } throw e; }
    };
    const prev = PATH_LOCKS.get(this.path) || Promise.resolve();
    const p = prev.then(run, run);
    const tail = p.catch(() => {});
    PATH_LOCKS.set(this.path, tail);
    // Eintrag entfernen, sobald kein weiterer Abschnitt wartet (sonst ein Eintrag je jemals geöffneter Datei)
    tail.then(() => { if (PATH_LOCKS.get(this.path) === tail) PATH_LOCKS.delete(this.path); });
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
  /**
   * Eine Seite Hände in Reihenfolge (ts, id) nach dem Cursor [ts, id] (null = Anfang); für den Strom über die Prozessgrenze der
   * Desktop-Anwendung (0.5.0, ipc-proxy.js), gleiche Reihenfolge und gleicher Inhalt wie iterHands.
   */
  async handsPage(after, limit) {
    const rows = after ? this.s.pageAfter.all(after[0], after[1], limit) : this.s.pageFirst.all(limit);
    return rows.map((r) => ({ id: r.id, ts: r.ts, hash: Buffer.from(r.hash).toString('hex'), json: safeDecode(r.body) }));
  }
  /**
   * Eine Seite Profile nach Schlüssel (nach afterKey; null = Anfang), gleiche Reihenfolge und wie allProfiles ohne beschädigte
   * Profile; last = letzter gelesener Schlüssel (Cursor, auch wenn das letzte Profil beschädigt war), null am Ende.
   */
  async profilesPage(afterKey, limit) {
    const rows = this.s.profPage.all(afterKey ?? '', limit), items = [];
    for (const r of rows) { try { items.push(JSON.parse(decodeBody(r.body))); } catch { /* beschädigt: wie allProfiles */ } }
    return { items, last: rows.length === limit ? rows[rows.length - 1].key : null };
  }
  async countHands() { return Number(this.s.count.get().n); }
  async deleteHand(id) { this._tx(() => { const r = this.s.ridOf.get(id); if (r) this.s.delHP.run(r.rid); this.s.delHand.run(id); }); }
  async putProfiles(list) { this._tx(() => { for (const p of list) this.s.putProfile.run(p.key, encodeBody(JSON.stringify(p))); }); }
  // Beschädigte Profile gelten als fehlend (abgeleitete Daten; verify() meldet die Abweichung, rebuild() stellt sie her; C-9)
  async getProfile(key) { const r = this.s.getProfile.get(key); if (!r) return null; try { return JSON.parse(decodeBody(r.body)); } catch { return null; } }
  /** Nur die Schlüssel aller Profile (ohne Dekodierung; Stichprobenprüfung bei großen Speichern). */
  async profileKeys() { return this.db.prepare('SELECT key FROM profiles ORDER BY key').all().map((r) => r.key); }
  async allProfiles() { const out = []; for (const r of this.s.allProfiles.all()) { try { out.push(JSON.parse(decodeBody(r.body))); } catch { /* beschädigt */ } } return out; }
  async deleteProfile(key) { this.s.delProfile.run(key); }
  /** Spieler physisch vergessen: Indexeinträge und Zeile in der Spieler-Tabelle (nach der Pseudonymisierung der Rohdaten). */
  /** Handarchiv: Spielerschlüssel (auch Dublettenindex) ohne zugeordnete Hand entfernen, z. B. nach deleteHands. */
  async pruneOrphans() { this._tx(() => { this.db.prepare('DELETE FROM players WHERE pid NOT IN (SELECT DISTINCT pid FROM hand_players)').run(); }); this.pids = new Map(); }
  async forgetPlayer(key) {
    const pid = this._pid(key, false);
    if (pid === null) return;
    this._tx(() => {
      this.s.delHPPlayer.run(pid);
      this.db.prepare('DELETE FROM players WHERE pid = ?').run(pid);
      // verwaiste Schlüssel (z. B. Mitspieler, deren Hände mit „remove-hands“ gelöscht wurden; Prüfbefund C-14)
      this.db.prepare('DELETE FROM players WHERE pid NOT IN (SELECT DISTINCT pid FROM hand_players)').run();
    });
    this.pids = new Map();
  }
  /**
   * Vorhandene Sicherungsdateien von Layout-Migration und -Reparatur (enthalten gelöschte Spieler weiterhin), einschließlich
   * liegengebliebener temporärer Kopien (<name>.bak.<pid>.tmp) nach einem Abbruch während der Sicherung.
   */
  backupFiles() {
    if (this.path === ':memory:') return [];
    const dir = dirname(this.path), base = basename(this.path);
    try { return readdirSync(dir).filter((f) => f.startsWith(`${base}.`) && (f.endsWith('.bak') || (f.includes('.bak.') && f.endsWith('.tmp')))).sort().map((f) => join(dir, f)); } catch { return []; }
  }
  /**
   * Physische Integrität (Arbeitspaket 9, 0.4.0): quick_check und verwaiste Datensätze – Zuordnungen ohne Hand oder mit
   * abweichendem Zeitstempel, Zuordnungen ohne Spieler, Spieler ohne Zuordnung. Synchron, ohne Sperre (eine Lesetransaktion).
   */
  integrity() {
    const one = (sql) => Number(this.db.prepare(sql).get().n);
    const qc = this.db.prepare('PRAGMA quick_check').all().map((r) => Object.values(r)[0]);
    const r = {
      quickCheck: qc.length === 1 && qc[0] === 'ok' ? 'ok' : qc.slice(0, 10),
      orphanIndex: one('SELECT COUNT(*) AS n FROM hand_players hp LEFT JOIN hands h ON h.rid = hp.rid WHERE h.rid IS NULL OR h.ts <> hp.ts'),
      unknownPlayers: one('SELECT COUNT(*) AS n FROM hand_players hp LEFT JOIN players p ON p.pid = hp.pid WHERE p.pid IS NULL'),
      orphanPlayers: one('SELECT COUNT(*) AS n FROM players WHERE pid NOT IN (SELECT pid FROM hand_players)'),
      playersAutoincrement: this._playersAutoinc(),
    };
    r.ok = r.quickCheck === 'ok' && !r.orphanIndex && !r.unknownPlayers && !r.orphanPlayers && r.playersAutoincrement;
    return r;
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
    if (this.inLock) { this.pendingCompact = true; return { deferred: true }; } // VACUUM nicht in einer Transaktion: nach COMMIT
    // Ergebnis des Checkpoints prüfen (Prüfbefund C-2): bei offenen Lesern anderer Verbindungen bleibt die WAL-Datei stehen.
    // Kurze Wartezeit statt 60 s Blockade.
    this.db.exec('PRAGMA busy_timeout = 2000');
    try {
      const c1 = this.db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get();
      let vacuum = true;
      try { this.db.exec('VACUUM'); } catch { vacuum = false; }
      const c2 = this.db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get();
      const ok = Number(c1.busy) === 0 && Number(c2.busy) === 0 && vacuum;
      return { ok, busy: Number(c2.busy), vacuum };
    } finally { this.db.exec('PRAGMA busy_timeout = 60000'); }
  }
  async close() { if (this.db) { this.db.close(); this.db = null; } }
}
