// Modul 02 – Zwischenspeicher der Offline-Auswertung (eigene Datei, getrennt von Archiv und Aufzeichnungen): Ergebnisse je Bild
// (Layoutzuordnung/Bilderkennung, Texterkennung) werden sofort gesichert. Eine abgebrochene Auswertung setzt beim nächsten Lauf an
// derselben Stelle fort; bereits gelesene Bilder werden nicht erneut ausgewertet. Der Schlüssel enthält die Prüfkette der Aufzeichnung
// und eine Prüfsumme der Auswertungseinstellungen (Version, Layoutprofile, Grammatiken): Änderungen daran verwerfen alte Einträge.
// Der Zwischenspeicher ist abgeleitet und jederzeit löschbar.
import { DatabaseSync } from 'node:sqlite';

export class FrameCache {
  /** @param {string} file SQLite-Datei; @param {string} scope Aufzeichnung (Prüfkette) + Einstellungs-Prüfsumme */
  constructor(file, scope) {
    this.db = new DatabaseSync(file);
    this.db.exec(`PRAGMA busy_timeout = 10000; PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;
      CREATE TABLE IF NOT EXISTS cache (scope TEXT NOT NULL, art TEXT NOT NULL, seq INTEGER NOT NULL, v TEXT NOT NULL, PRIMARY KEY (scope, art, seq));`);
    this.scope = scope;
    this.sel = this.db.prepare('SELECT v FROM cache WHERE scope = ? AND art = ? AND seq = ?');
    this.ins = this.db.prepare('INSERT OR REPLACE INTO cache (scope, art, seq, v) VALUES (?, ?, ?, ?)');
  }
  get(art, seq) { const r = this.sel.get(this.scope, art, seq); return r ? JSON.parse(r.v) : null; }
  put(art, seq, v) { this.ins.run(this.scope, art, seq, JSON.stringify(v)); }
  count() { return this.db.prepare('SELECT art, COUNT(*) AS n FROM cache WHERE scope = ? GROUP BY art').all(this.scope).reduce((o, r) => ({ ...o, [r.art]: r.n }), {}); }
  /** Einträge einer Aufzeichnung entfernen (nach erfolgreicher Übernahme oder beim Löschen der Aufzeichnung). */
  dropScope(prefix) { this.db.prepare("DELETE FROM cache WHERE scope LIKE ? ESCAPE '\\'").run(prefix.replace(/[\\%_]/g, '\\$&') + '%'); }
  /**
   * Alle Einträge entfernen, deren Aufzeichnung (Prüfkette vor dem ersten „:“) nicht in `keep` steht – beim Start: nur der Zwischenstand
   * noch ausstehender Auswertungen bleibt (H1-c: keine Erkennungsergebnisse übernommener, gesperrter oder gelöschter Aufzeichnungen,
   * auch nicht aus älteren Programmständen). Liefert die Zahl entfernter Einträge.
   * @param {Set<string>} keep
   */
  dropExcept(keep) {
    const del = this.db.prepare('DELETE FROM cache WHERE scope = ?');
    let n = 0;
    for (const { scope } of this.db.prepare('SELECT DISTINCT scope FROM cache').all()) if (!keep.has(String(scope).split(':')[0])) n += Number(del.run(scope).changes);
    return n;
  }
  /** Datei verdichten (nur aufrufen, wenn keine Auswertung den Zwischenspeicher benutzt). */
  compact() { this.db.exec('PRAGMA wal_checkpoint(TRUNCATE); VACUUM;'); }
  close() { this.db.close(); }
}
