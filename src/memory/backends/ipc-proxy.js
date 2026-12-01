// Speicher-Proxy für die Oberfläche der Desktop-Anwendung (0.5.0): gleiche Schnittstelle wie IndexedDbBackend, ausgeführt vom
// SqliteBackend im Hauptprozess (ipc-server.js). Übertragung über eine einzige Funktion call(name, args) → Promise<Umschlag>, in
// Electron window.paiDesktop.db.call aus desktop/preload.cjs (Methodenliste ipc-api.js), in Tests eine simulierte Übertragung.
// Läuft im Browser ohne Node; prüft die Argumente schon vor dem Senden (der Hauptprozess prüft erneut).
//
// Unterschiede zur direkten Nutzung, ohne Änderung des Verhaltens von OpponentMemory:
// - withWriteLock: lockBegin/lockEnd im Hauptprozess (BEGIN IMMEDIATE … COMMIT/ROLLBACK über den ganzen Abschnitt).
// - große Listen (putHands, putProfiles, putHypotheses) in Teilen; außerhalb eines Abschnitts in einem eigenen Abschnitt (atomar).
// - iterHands und allProfiles seitenweise (keine Einzelantwort mit allen Händen bzw. Profilen).
// - close() schließt nur diesen Proxy; die Datei schließt der Hauptprozess beim Beenden.
import { checkCall, LIMITS } from './ipc-api.js';

export class IpcProxyBackend {
  /** @param {(name:string, args:any[]) => Promise<{ok:boolean, value?:any, error?:{name:string,message:string}}>} call */
  constructor(call) {
    if (typeof call !== 'function') throw new TypeError('IpcProxyBackend: Übertragungsfunktion fehlt');
    this.kind = 'sqlite-desktop';
    this._send = call;
    this._token = null;
    this.lastCompact = null;
    this.info = null;
  }
  async _c(name, ...args) {
    if (this._closed) throw new Error('Speicher geschlossen');
    checkCall(name, args);
    const r = await this._send(name, args);
    if (!r || typeof r !== 'object' || typeof r.ok !== 'boolean') throw new Error(`Ungültige Antwort des Datenbankdienstes (${name})`);
    if (!r.ok) {
      const e = new Error((r.error && r.error.message) || `Datenbankfehler (${name})`);
      if (r.error && r.error.name === 'TypeError') e.name = 'TypeError';
      throw e;
    }
    return r.undef === true ? undefined : r.value;
  }
  async init() { this._closed = false; this.info = await this._c('info'); return this; }
  async stats() { this.info = await this._c('info'); return this.info; }

  /** Exklusiver Schreibabschnitt (im Hauptprozess eine Transaktion); in diesem Proxy eine Warteschlange. */
  withWriteLock(fn) {
    const run = () => this._locked(fn);
    const p = (this._lock || Promise.resolve()).then(run, run);
    this._lock = p.then(() => {}, () => {}); // nur die Reihenfolge, nicht das Ergebnis festhalten
    return p;
  }
  async _locked(fn) {
    const token = await this._c('lockBegin');
    this._token = token;
    let out;
    try { out = await fn(); } catch (e) {
      this._token = null;
      try { await this._c('lockEnd', token, false); } catch { /* Abschnitt bereits verworfen */ }
      throw e;
    }
    this._token = null;
    const r = await this._c('lockEnd', token, true); // COMMIT; schlägt er fehl, ist der Abschnitt zurückgerollt
    if (r && r.lastCompact) this.lastCompact = r.lastCompact;
    return out;
  }
  /** Liste in Teilen senden; mehrere Teile außerhalb eines Abschnitts in einem eigenen Abschnitt (alles oder nichts). */
  async _chunked(name, items, n) {
    if (items.length <= n) { await this._c(name, items); return; }
    const send = async () => { for (let i = 0; i < items.length; i += n) await this._c(name, items.slice(i, i + n)); };
    if (this._token) await send(); else await this._locked(send);
  }

  async getMeta(k) { return this._c('getMeta', k); }
  /** 0.6.0 (D5): dauerhafte Sicherung vor einer Migration als Dateikopie im Nutzerdatenordner (Hauptprozess). */
  async _backupFile(tag) { return this._c('snapshot', tag); }
  async setMeta(k, v) { await this._c('setMeta', k, v); }
  async putHands(recs) { await this._chunked('putHands', recs.map(({ id, ts, hash, json, players }) => ({ id, ts, hash, json, players })), LIMITS.hands); }
  async replaceHand(r) { await this._c('replaceHand', { id: r.id, ts: r.ts, hash: r.hash, json: r.json, players: r.players }); }
  async hasHand(id) { return this._c('hasHand', id); }
  async getHand(id) { return this._c('getHand', id); }
  async handIdsOf(key) { return this._c('handIdsOf', key); }
  async allHandIds() { return this._c('allHandIds'); }
  /** Alle Hände in Reihenfolge (ts, id), seitenweise. */
  async *iterHands() {
    let after = null;
    for (;;) {
      const page = await this._c('handsPage', after, LIMITS.page);
      for (const r of page) yield r;
      if (page.length < LIMITS.page) return;
      const last = page[page.length - 1];
      after = [last.ts, last.id];
    }
  }
  async countHands() { return this._c('countHands'); }
  async deleteHand(id) { await this._c('deleteHand', id); }
  async putProfiles(list) { await this._chunked('putProfiles', list, LIMITS.profiles); }
  async getProfile(key) { return this._c('getProfile', key); }
  async profileKeys() { return this._c('profileKeys'); }
  async allProfiles() {
    const out = [];
    let after = null;
    do { const r = await this._c('profilesPage', after, LIMITS.page); out.push(...r.items); after = r.last; } while (after !== null);
    return out;
  }
  async deleteProfile(key) { await this._c('deleteProfile', key); }
  async putHypotheses(list) { await this._chunked('putHypotheses', list, LIMITS.hypotheses); }
  async hypothesesOf(key) { return this._c('hypothesesOf', key); }
  async allHypotheses() { return this._c('allHypotheses'); }
  async deleteHypothesis(id) { await this._c('deleteHypothesis', id); }
  async appendLog(e) { await this._c('appendLog', e); }
  async getLog(limit = 100) { return this._c('getLog', limit); }
  async clear() { await this._c('clear'); }
  async forgetPlayer(key) { await this._c('forgetPlayer', key); }
  async integrity() { return this._c('integrity'); }
  async compact() { return this._c('compact'); }
  async backupFiles() { return this._c('backupFiles'); }

  /**
   * Sicherung (PAI-Backup) als feste Datei im Nutzerdatenordner speichern (Übernahme aus IndexedDB). Der Text entsteht
   * stückweise (kein Gesamttext im Speicher); der Hauptprozess prüft Format, Prüfsumme und Handzahl vor dem Umbenennen.
   */
  async saveBackup(backup) {
    const token = await this._c('backupBegin');
    try {
      let buf = '';
      for (const piece of backupText(backup)) {
        buf += piece;
        if (buf.length >= LIMITS.backupText / 2) { await this._c('backupWrite', token, buf); buf = ''; }
      }
      if (buf) await this._c('backupWrite', token, buf);
      return await this._c('backupCommit', token, { checksum: backup.checksum, hands: backup.payload.hands.length });
    } catch (e) { throw new Error(`Sicherung nicht gespeichert: ${e.message}`); }
  }
  async removeBackups() { return this._c('backupRemove'); }
  /** Zustand der Übernahme aus IndexedDB (eigene Datei neben der Datenbank; null = noch nie übernommen). */
  async migrationState() { return this._c('stateGet'); }
  async setMigrationState(v) { await this._c('stateSet', v); }

  async close() {
    // offenen Abschnitt nicht stehen lassen (der Hauptprozess verwirft ihn ohnehin beim Neuladen)
    if (this._token) { const t = this._token; this._token = null; try { await this._c('lockEnd', t, false); } catch { /* egal */ } }
    this._closed = true;
  }
}

/**
 * JSON-Text einer Sicherung in Stücken; gleichwertig zu JSON.stringify(backup) (andere Reihenfolge der Schlüssel; die Prüfsumme
 * gilt dem kanonischen payload und ist davon unabhängig).
 */
export function* backupText(backup, per = 200) {
  const { payload, ...head } = backup;
  const { hands, ...rest } = payload;
  yield `${JSON.stringify(head).slice(0, -1)},"payload":${JSON.stringify(rest).slice(0, -1)},"hands":[`;
  for (let i = 0; i < hands.length; i += per) yield (i ? ',' : '') + hands.slice(i, i + per).map((h) => JSON.stringify(h)).join(',');
  yield ']}}';
}
