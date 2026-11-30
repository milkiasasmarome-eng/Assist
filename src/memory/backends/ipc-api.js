// Schmale Schnittstelle zwischen Oberfläche (Renderer) und SQLite-Speicher im Hauptprozess der Desktop-Anwendung (0.5.0).
// Eine Quelle für die zugelassenen Methoden und ihre Argumentprüfung: der Proxy (ipc-proxy.js) im Renderer, der Dienst
// (ipc-server.js) im Hauptprozess und – als Abschrift, weil ein Preload-Skript in der Sandbox keine eigenen Module laden kann –
// desktop/preload.cjs (ein Test prüft die Gleichheit der Liste). Keine Pfade, kein SQL, keine Funktionen über die Grenze: nur
// Methodenname und eine Liste einfacher Werte; der Hauptprozess prüft jeden Aufruf erneut (der Renderer gilt als nicht
// vertrauenswürdig).

export const DB_CHANNEL = 'pai:db';
export const DB_API_VERSION = 1;
/** Größte Lieferung je Aufruf; der Proxy teilt größere Listen auf (innerhalb eines Schreibabschnitts, also atomar). */
export const LIMITS = { hands: 1000, profiles: 500, hypotheses: 500, page: 1000, backupText: 8 * 1048576,
  // 0.6.0 (S9): Größe je Wert begrenzt; Sicherung gesamt (Prüfung liest sie als Text); Schreibabschnitt mit Zeitgrenze
  metaBytes: 4 * 1048576, logBytes: 65536, profileBytes: 2 * 1048576, hypothesisBytes: 262144, backupTotal: 400 * 1048576, lockMs: 120000 };
const jsonSize = (x, max) => { try { const s = JSON.stringify(x); return typeof s === 'string' && s.length <= max; } catch { return false; } };

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const str = (max) => (x) => typeof x === 'string' && x.length <= max;
const key = str(1024);
const metaKey = (x) => typeof x === 'string' && /^[A-Za-z0-9_.-]{1,64}$/.test(x);
const int = (lo, hi) => (x) => Number.isInteger(x) && x >= lo && x <= hi;
const bool = (x) => typeof x === 'boolean';
const token = (x) => typeof x === 'string' && /^[0-9a-f]{32}$/.test(x);
const hex64 = (x) => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x);
const list = (el, max) => (x) => Array.isArray(x) && x.length <= max && x.every(el);
/** JSON-darstellbarer Wert (setMeta speichert JSON; undefined, Funktionen und Symbole werden abgewiesen). */
const jsonValue = (x) => x === null || typeof x === 'string' || typeof x === 'boolean' || (typeof x === 'number' && Number.isFinite(x)) || isObj(x) || Array.isArray(x);
const handRec = (r) => isObj(r) && key(r.id) && r.id.length > 0 && typeof r.ts === 'number' && Number.isFinite(r.ts) && hex64(r.hash)
  && typeof r.json === 'string' && r.json.length <= 4 * 1048576 && list(key, 64)(r.players);
const profile = (p) => isObj(p) && key(p.key) && p.key.length > 0 && jsonSize(p, LIMITS.profileBytes);
const hypothesis = (h) => isObj(h) && key(h.id) && h.id.length > 0 && key(h.player) && jsonSize(h, LIMITS.hypothesisBytes);
const handCursor = (x) => x === null || (Array.isArray(x) && x.length === 2 && typeof x[0] === 'number' && Number.isFinite(x[0]) && key(x[1]));
const keyCursor = (x) => x === null || key(x);
const commitInfo = (x) => isObj(x) && hex64(x.checksum) && int(0, 1e8)(x.hands);

/**
 * Zugelassene Methoden: Name → Prüfung je Argument (Anzahl exakt). Speicher-Methoden wie bei IndexedDbBackend/SqliteBackend;
 * dazu Seitenabrufe (handsPage, profilesPage) statt großer Einzelantworten, der Schreibabschnitt (lockBegin/lockEnd) und die
 * Sicherungsdatei der Übernahme aus IndexedDB (backup*; Datei fest im Nutzerdatenordner, Name vom Hauptprozess) sowie ihr
 * Zustand (stateGet/stateSet; eigene kleine Datei neben der Datenbank, damit clear() oder eine gescheiterte Wiederherstellung das
 * Kennzeichen „übernommen“ nicht löschen und keine erneute Übernahme alte Daten über neue legt).
 */
export const DB_METHODS = Object.freeze({
  info: [],
  getMeta: [metaKey], setMeta: [metaKey, (x) => jsonValue(x) && jsonSize(x, LIMITS.metaBytes)],
  putHands: [list(handRec, LIMITS.hands)], replaceHand: [handRec],
  hasHand: [key], getHand: [key], handIdsOf: [key], allHandIds: [], countHands: [], deleteHand: [key],
  handsPage: [handCursor, int(1, LIMITS.page)],
  putProfiles: [list(profile, LIMITS.profiles)], getProfile: [key], profileKeys: [], profilesPage: [keyCursor, int(1, LIMITS.page)], deleteProfile: [key],
  putHypotheses: [list(hypothesis, LIMITS.hypotheses)], hypothesesOf: [key], allHypotheses: [], deleteHypothesis: [key],
  appendLog: [(x) => isObj(x) && jsonSize(x, LIMITS.logBytes)], getLog: [int(1, 10000)],
  clear: [], forgetPlayer: [key], integrity: [], compact: [], backupFiles: [],
  lockBegin: [], lockEnd: [token, bool],
  backupBegin: [], backupWrite: [token, str(LIMITS.backupText)], backupCommit: [token, commitInfo], backupRemove: [],
  stateGet: [], stateSet: [(x) => isObj(x) && JSON.stringify(x).length <= 65536],
  // 0.6.0 (D5): geprüfte Dateikopie der Datenbank vor einer Formatmigration (Name vom Hauptprozess, nur Kennwort von der Oberfläche)
  snapshot: [(x) => typeof x === 'string' && /^[a-z0-9-]{1,32}$/.test(x)],
});
export const DB_METHOD_NAMES = Object.freeze(Object.keys(DB_METHODS));

/** Prüft Name und Argumente eines Aufrufs; wirft TypeError (Meldung ohne die Argumentwerte). */
export function checkCall(name, args) {
  if (typeof name !== 'string' || !Object.prototype.hasOwnProperty.call(DB_METHODS, name)) throw new TypeError(`Datenbankmethode nicht zugelassen: ${String(name).slice(0, 40)}`);
  const spec = DB_METHODS[name];
  if (!Array.isArray(args) || args.length !== spec.length) throw new TypeError(`${name}: ${spec.length} Argument(e) erwartet`);
  spec.forEach((ok, i) => { if (!ok(args[i])) throw new TypeError(`${name}: Argument ${i + 1} ungültig`); });
}
