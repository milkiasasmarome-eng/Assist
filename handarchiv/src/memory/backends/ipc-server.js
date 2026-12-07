// Datenbankdienst im Hauptprozess der Desktop-Anwendung (0.5.0): der vorhandene SqliteBackend hinter der schmalen Schnittstelle
// aus ipc-api.js. Nur für Node/Electron-Hauptprozess (node:sqlite, node:fs); die Oberfläche spricht über ipc-proxy.js.
//
// - Datei fest: <dir>/pai-gedaechtnis.sqlite (dir = app.getPath('userData')); der Renderer nennt nie einen Pfad.
// - Jeder Aufruf wird hier erneut geprüft (checkCall) und über eine feste Zuordnung ausgeführt (kein backend[name]).
// - Schreibabschnitt über die Prozessgrenze: lockBegin öffnet SqliteBackend.withWriteLock (BEGIN IMMEDIATE) und hält ihn,
//   bis lockEnd(token, ok) COMMIT oder ROLLBACK auslöst. Stirbt oder navigiert der Renderer, verwirft abortOwner seine offenen
//   Abschnitte (ROLLBACK) – die Datei bleibt im letzten bestätigten Stand. Aufrufe anderer Fenster warten, bis ein fremder
//   Abschnitt beendet ist (eine Verbindung, keine Vermischung von Transaktionen).
// - Sicherung der Übernahme aus IndexedDB: Text in Teilen in eine temporäre Datei, beim Abschluss fsync, Prüfung von Format,
//   Prüfsumme (SHA-256 über das kanonische payload) und Handzahl, dann atomare Umbenennung in die feste Sicherungsdatei.
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { openSync, writeSync, fsyncSync, closeSync, rmSync, readFileSync, statSync, existsSync, readdirSync, mkdirSync } from 'node:fs';
import { renameRetry, RM_RETRY } from './fs-retry.js';
import { SqliteBackend } from './sqlite.js';
import { checkCall, LIMITS } from './ipc-api.js';
import { canonical, sha256 } from '../../core/hash.js';

export const DB_FILE = 'pai-gedaechtnis.sqlite';
export const MIGRATION_BACKUP = 'pai-sicherung-indexeddb-vor-sqlite.json';
export const MIGRATION_STATE = 'pai-gedaechtnis.uebernahme.json';

export function createDbService({ dir, file = DB_FILE, lockMs = LIMITS.lockMs } = {}) {
  if (!dir) throw new Error('createDbService: Verzeichnis fehlt');
  mkdirSync(dir, { recursive: true });
  const path = join(dir, file);
  const bakPath = join(dir, MIGRATION_BACKUP);
  const statePath = join(dir, MIGRATION_STATE);
  let backend = null, opening = null, closed = false;
  const sessions = new Map(); // Schreibabschnitte: token → {owner, done, release, fail, aborted}
  const uploads = new Map();  // Sicherungsdateien in Arbeit: token → {owner, tmp, fd, bytes}
  const open = () => {
    if (closed) throw new Error('Datenbankdienst beendet');
    if (backend) return backend;
    if (!opening) opening = new SqliteBackend(path).init().then((b) => { backend = b; return b; }, (e) => { opening = null; throw e; });
    return opening;
  };
  const size = (f) => (existsSync(f) ? statSync(f).size : 0);
  const migrationBackups = () => { try { return readdirSync(dir).filter((f) => f === MIGRATION_BACKUP || (f.startsWith(`${MIGRATION_BACKUP}.`) && f.endsWith('.tmp'))).sort().map((f) => join(dir, f)); } catch { return []; } };

  // Fenster, deren Schreibabschnitt wegen der Zeitgrenze verworfen wurde (bis lockEnd/lockBegin keine Schreibaufrufe)
  const expired = new Set();
  const WRITES = new Set(['setMeta', 'putHands', 'replaceHand', 'deleteHand', 'putProfiles', 'deleteProfile', 'putHypotheses', 'deleteHypothesis', 'appendLog', 'clear', 'forgetPlayer', 'compact']);
  async function lockBegin(owner) {
    const b = await open();
    const s = { owner, token: randomBytes(16).toString('hex'), aborted: false };
    let acquired;
    const ready = new Promise((r) => { acquired = r; });
    sessions.set(s.token, s);
    s.done = b.withWriteLock(() => new Promise((res, rej) => {
      s.release = res; s.fail = rej;
      if (s.aborted) rej(new Error('Schreibabschnitt abgebrochen (Fenster geschlossen oder neu geladen)'));
      b.lastCompact = null;
      acquired();
    }));
    s.done.catch(() => {}).then(() => { clearTimeout(s.timer); if (sessions.get(s.token) === s) sessions.delete(s.token); });
    // 0.6.0 (S9, Prüfbefund H1): ein Schreibabschnitt ohne Aktivität blockiert andere Fenster nicht unbegrenzt – nach der Leerlaufgrenze
    // verworfen; danach weist der Dienst weitere Schreibaufrufe dieses Fensters ab, bis es den Abschnitt beendet (keine Teilzustände)
    s.arm = () => {
      clearTimeout(s.timer);
      s.timer = setTimeout(() => { if (sessions.get(s.token) === s) { sessions.delete(s.token); s.aborted = true; expired.add(owner); if (s.fail) s.fail(new Error(`Schreibabschnitt nach ${lockMs / 1000} s ohne Aktivität verworfen`)); } }, lockMs);
      if (s.timer.unref) s.timer.unref();
    };
    s.arm();
    expired.delete(owner);
    try { await Promise.race([ready, s.done]); } catch (e) { sessions.delete(s.token); throw e; }
    return s.token;
  }
  async function lockEnd(owner, token, ok) {
    const s = sessions.get(token);
    if ((!s || s.owner !== owner) && expired.has(owner)) { expired.delete(owner); throw new Error('Schreibabschnitt wegen Zeitgrenze verworfen – nichts gespeichert, bitte wiederholen'); }
    if (!s || s.owner !== owner) throw new Error('Unbekannter Schreibabschnitt');
    sessions.delete(token);
    if (ok) s.release(); else s.fail(new Error('Schreibabschnitt verworfen'));
    try { await s.done; } catch (e) { if (ok) throw e; }
    return { lastCompact: backend.lastCompact ?? null };
  }
  /** Aufrufe eines anderen Fensters warten, bis dessen offener Schreibabschnitt beendet ist. */
  async function gate(owner) {
    for (;;) {
      const foreign = [...sessions.values()].find((s) => s.owner !== owner);
      if (!foreign) return;
      await foreign.done.catch(() => {});
    }
  }

  function backupBegin(owner) {
    const token = randomBytes(16).toString('hex');
    const tmp = `${bakPath}.${token}.tmp`;
    uploads.set(token, { owner, tmp, fd: openSync(tmp, 'w'), bytes: 0 });
    return token;
  }
  function upload(owner, token) {
    const u = uploads.get(token);
    if (!u || u.owner !== owner) throw new Error('Unbekannte Sicherung');
    return u;
  }
  function dropUpload(token) {
    const u = uploads.get(token);
    if (!u) return;
    uploads.delete(token);
    try { if (u.fd !== null) closeSync(u.fd); } catch { /* bereits geschlossen */ }
    // Befund W-5: mit Wiederholung; ein Rest bleibt als .tmp liegen und darf das Beenden des Programms nicht abbrechen
    try { rmSync(u.tmp, RM_RETRY); } catch { /* liegengebliebene Teil-Sicherung, kein gültiger Stand */ }
  }
  async function backupCommit(owner, token, { checksum, hands }) {
    const u = upload(owner, token);
    try {
      fsyncSync(u.fd); closeSync(u.fd); u.fd = null;
      const j = JSON.parse(readFileSync(u.tmp, 'utf8'));
      if (!j || j.format !== 'PAI-Backup' || j.version !== 1 || !j.payload) throw new Error('Sicherung: kein PAI-Backup Version 1');
      if (j.checksum !== checksum || (await sha256(canonical(j.payload))) !== checksum) throw new Error('Sicherung: Prüfsumme stimmt nicht');
      if (!Array.isArray(j.payload.hands) || j.payload.hands.length !== hands) throw new Error(`Sicherung: ${j.payload.hands?.length} statt ${hands} Hände`);
      renameRetry(u.tmp, bakPath);
      uploads.delete(token);
      const fd = openSync(dir, 'r'); try { fsyncSync(fd); } catch { /* Verzeichnis-fsync nicht überall möglich */ } finally { closeSync(fd); }
      return { file: bakPath, bytes: size(bakPath), hands };
    } catch (e) { dropUpload(token); throw e; }
  }

  /** Zustand der Übernahme atomar schreiben (temporäre Datei, fsync, Umbenennen, fsync des Verzeichnisses). */
  function stateSet(v) {
    const tmp = `${statePath}.${process.pid}.tmp`, buf = Buffer.from(JSON.stringify(v), 'utf8');
    const fd = openSync(tmp, 'w');
    try { for (let off = 0; off < buf.length;) off += writeSync(fd, buf, off, buf.length - off); fsyncSync(fd); } finally { closeSync(fd); }
    renameRetry(tmp, statePath);
    const d = openSync(dir, 'r'); try { fsyncSync(d); } catch { /* nicht überall möglich */ } finally { closeSync(d); }
    return true;
  }
  function stateGet() {
    if (!existsSync(statePath)) return null;
    try { return JSON.parse(readFileSync(statePath, 'utf8')); } catch { return { state: 'unreadable' }; }
  }

  // Feste Zuordnung Name → Ausführung (Argumente bereits geprüft)
  const H = {
    info: async () => { await open(); return { file: path, bytes: size(path), walBytes: size(`${path}-wal`), migrationBackup: existsSync(bakPath) ? { file: bakPath, bytes: size(bakPath) } : null }; },
    getMeta: (b, k) => b.getMeta(k), setMeta: (b, k, v) => b.setMeta(k, v),
    putHands: (b, recs) => b.putHands(recs), replaceHand: (b, r) => b.replaceHand(r),
    hasHand: (b, id) => b.hasHand(id), getHand: (b, id) => b.getHand(id), handIdsOf: (b, k) => b.handIdsOf(k), allHandIds: (b) => b.allHandIds(),
    countHands: (b) => b.countHands(), deleteHand: (b, id) => b.deleteHand(id), handsPage: (b, after, n) => b.handsPage(after, n),
    putProfiles: (b, l) => b.putProfiles(l), getProfile: (b, k) => b.getProfile(k), profileKeys: (b) => b.profileKeys(),
    profilesPage: (b, after, n) => b.profilesPage(after, n), deleteProfile: (b, k) => b.deleteProfile(k),
    putHypotheses: (b, l) => b.putHypotheses(l), hypothesesOf: (b, k) => b.hypothesesOf(k), allHypotheses: (b) => b.allHypotheses(), deleteHypothesis: (b, id) => b.deleteHypothesis(id),
    appendLog: (b, e) => b.appendLog(e), getLog: (b, n) => b.getLog(n),
    clear: (b) => b.clear(), forgetPlayer: (b, k) => b.forgetPlayer(k), integrity: (b) => b.integrity(), compact: (b) => b.compact(),
    backupFiles: (b) => [...b.backupFiles(), ...migrationBackups()],
  };

  /**
   * Ein Aufruf aus dem Renderer. owner: Kennung des Absenders (webContents.id). Ergebnis immer als Umschlag
   * {ok:true, value[, undef:true]} | {ok:false, error:{name, message}} – Fehler gelangen mit ihrer Meldung zum Proxy, ohne Stapel und Pfade
   * des Hauptprozesses.
   */
  async function handle(owner, name, args) {
    try {
      checkCall(name, args);
      for (const s of sessions.values()) if (s.owner === owner && s.arm) s.arm(); // Aktivität verlängert die Leerlaufgrenze
      if (expired.has(owner) && WRITES.has(name)) throw new Error('Schreibabschnitt wegen Zeitgrenze verworfen – Schreibaufruf abgewiesen');
      if (name === 'lockEnd') return { ok: true, value: await lockEnd(owner, args[0], args[1]) };
      if (name === 'snapshot') { const b = await open(); const f = b._backupFile(args[0]); return { ok: true, value: f ? { file: f.split(/[\\/]/).pop(), bytes: size(f) } : null }; }
      if (name === 'backupWrite') {
        const u = upload(owner, args[0]), buf = Buffer.from(args[1], 'utf8');
        if (u.bytes + buf.length > LIMITS.backupTotal) { dropUpload(args[0]); throw new Error(`Sicherung größer als ${LIMITS.backupTotal / 1048576} MB – nicht angenommen`); }
        for (let off = 0; off < buf.length;) off += writeSync(u.fd, buf, off, buf.length - off);
        u.bytes += buf.length;
        return { ok: true, value: u.bytes };
      }
      if (name === 'backupCommit') return { ok: true, value: await backupCommit(owner, args[0], args[1]) };
      await gate(owner);
      if (name === 'lockBegin') return { ok: true, value: await lockBegin(owner) };
      if (name === 'backupBegin') return { ok: true, value: backupBegin(owner) };
      if (name === 'backupRemove') { for (const f of migrationBackups()) rmSync(f, { force: true }); return { ok: true, value: true }; }
      if (name === 'info') return { ok: true, value: await H.info() };
      if (name === 'stateGet') return { ok: true, value: stateGet() };
      if (name === 'stateSet') return { ok: true, value: stateSet(args[0]) };
      const b = await open();
      const v = await H[name](b, ...args);
      return v === undefined ? { ok: true, value: null, undef: true } : { ok: true, value: v };
    } catch (e) {
      return { ok: false, error: { name: e && e.name === 'TypeError' ? 'TypeError' : 'Error', message: String((e && e.message) || e).slice(0, 2000) } };
    }
  }
  /** Offene Abschnitte und Sicherungen eines Absenders verwerfen (Renderer beendet, abgestürzt oder neu geladen). */
  function abortOwner(owner) {
    let n = 0;
    expired.delete(owner); // neue Seite im selben Fenster beginnt ohne Altlast
    for (const s of [...sessions.values()]) {
      if (s.owner !== owner) continue;
      s.aborted = true; n++;
      if (s.fail) s.fail(new Error('Schreibabschnitt abgebrochen (Fenster geschlossen oder neu geladen)'));
    }
    for (const [t, u] of [...uploads]) if (u.owner === owner) { dropUpload(t); n++; }
    return n;
  }
  async function close() {
    const pending = [...sessions.values()].map((s) => s.done.catch(() => {}));
    for (const s of [...sessions.values()]) abortOwner(s.owner);
    for (const t of [...uploads.keys()]) dropUpload(t);
    await Promise.all(pending);
    closed = true;
    if (backend) { await backend.close(); backend = null; }
  }
  /** Beim Beenden des Programms: Verbindung sofort schließen (SQLite verwirft eine offene Transaktion), Teil-Sicherungen löschen. */
  function shutdown() {
    closed = true;
    for (const s of sessions.values()) s.aborted = true;
    for (const t of [...uploads.keys()]) dropUpload(t);
    if (backend && backend.db) { try { backend.db.close(); } catch { /* bereits geschlossen */ } backend.db = null; }
  }
  return { handle, abortOwner, close, closeSync: shutdown, path, backupPath: bakPath, statePath, openSessions: () => sessions.size };
}
