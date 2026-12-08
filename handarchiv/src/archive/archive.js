// Modul 06 – Persistentes Handarchiv (eine SQLite-Datei im Nutzerdatenordner). Enthält
//  - das Gegnergedächtnis des Ausgangsprojekts (Tabellen meta/hands/players/profiles/…; vollständige, regelgeprüfte Hände als
//    unveränderliche Rohdaten, Profile abgeleitet),
//  - die Archivtabellen ha_* derselben Datei: Umgebungen (Layoutprofile, Grammatiken, Festlegungen), Aufzeichnungen, Auswertungen,
//    Trainingssitzungen, Status jeder erkannten Hand (vollständig/teilweise/verworfen/Dublette, mit Gründen), Teilbeobachtungen,
//    Spieleridentitäten je Sitzung, bestätigte Zusammenführungen, Berichte und ein Protokoll der Nutzeraktionen.
// Beobachtungen werden angehängt, nie überschrieben (Ausnahme: kontrollierte Löschung auf Nutzerwunsch, protokolliert). Abgeleitet und
// jederzeit neu berechenbar: Profile, Statistiken, Muster, Berichte, Excel-Dateien.
// Schreibzugriffe auf ha_* laufen unter derselben Dateisperre wie das Gedächtnis (BEGIN IMMEDIATE, eine Warteschlange je Datei).
import { existsSync, openSync, fsyncSync, closeSync, renameSync, rmSync, copyFileSync, mkdirSync, statSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { normalizeTage } from './retention.js';
import { DatabaseSync } from 'node:sqlite';
import { OpponentMemory } from '../memory/memory.js';
import { SqliteBackend } from '../memory/backends/sqlite.js';
import { ARCHIVE_MIGRATIONS } from '../memory/migrate.js';
import { renameRetry, RM_RETRY } from '../memory/backends/fs-retry.js';

const LOCKED = new Set(['EBUSY', 'EPERM', 'EACCES']);
/** Dauerhaft gesperrte Datei (anderes Programm hält sie offen) ⇒ verständliche Meldung; sonst Fehler unverändert (Windows M5/M6/M8). */
export const lockError = (e, text) => (e && LOCKED.has(e.code) ? Object.assign(new Error(`${text} (${e.code})`, { cause: e }), { code: e.code }) : e);
import { normalizeQuelle, pruefeAngebot, freigabe, layoutSignatur } from '../policy/quelle.js';

// Format /2 (Korrekturrahmen K2): Nachweise und Quellenzuordnung (H1), Anwesenheit und Situation je Hand (H3), Herkunft und eigener
// Spieler je Umgebung (M3), Nachweis je Zusammenführung (M2). Ältere Archive werden beim Öffnen mit vorheriger geprüfter Sicherung
// migriert (src/memory/migrate.js, ARCHIVE_MIGRATIONS); ohne Sicherungsordner wird die Migration verweigert.
export const ARCHIVE_FORMAT = 'pai.handarchiv/2';
export const ARCHIVE_FORMATS = ['pai.handarchiv/1', ARCHIVE_FORMAT];
export const SAME_HAND_WINDOW_MS = 60 * 1000; // gleiche Spiel-/Handnummer derselben Umgebung innerhalb ±60 s ⇒ dieselbe Hand

const SCHEMA = `
CREATE TABLE IF NOT EXISTS ha_meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ha_umgebungen (id TEXT PRIMARY KEY, name TEXT NOT NULL, layout_id TEXT NOT NULL, version TEXT, identitaet TEXT NOT NULL DEFAULT 'sitzung',
  generisch_stabil INTEGER NOT NULL DEFAULT 0, autorisiert INTEGER NOT NULL DEFAULT 0, mitgeliefert INTEGER NOT NULL DEFAULT 0, aktiv INTEGER NOT NULL DEFAULT 1,
  layout TEXT NOT NULL, grammatik TEXT, angelegt TEXT NOT NULL, geaendert TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ha_aufnahmen (id TEXT PRIMARY KEY, chain TEXT NOT NULL UNIQUE, trainer TEXT, quelle TEXT, erstellt TEXT, beendet TEXT, bilder INTEGER, bytes INTEGER,
  status TEXT NOT NULL, uebernommen TEXT, ergebnis TEXT);
CREATE TABLE IF NOT EXISTS ha_auswertungen (nr INTEGER PRIMARY KEY AUTOINCREMENT, aufnahme TEXT NOT NULL, version TEXT NOT NULL, gestartet TEXT NOT NULL, beendet TEXT,
  status TEXT NOT NULL, zusammenfassung TEXT, fehler TEXT);
CREATE TABLE IF NOT EXISTS ha_sitzungen (id TEXT PRIMARY KEY, aufnahme TEXT NOT NULL, umgebung TEXT NOT NULL, kontext INTEGER NOT NULL, start_abs INTEGER, ende_abs INTEGER,
  start_ms INTEGER, ende_ms INTEGER, bilder INTEGER, qualitaet TEXT, hinweise TEXT, sitzwechsel TEXT);
CREATE TABLE IF NOT EXISTS ha_haende (nr INTEGER PRIMARY KEY AUTOINCREMENT, sitzung TEXT NOT NULL, aufnahme TEXT NOT NULL, umgebung TEXT NOT NULL, spiel INTEGER, hand INTEGER,
  t_ms INTEGER, abs_ms INTEGER, status TEXT NOT NULL, hand_id TEXT, gruende TEXT);
CREATE INDEX IF NOT EXISTS ha_haende_suche ON ha_haende (umgebung, spiel, hand);
CREATE INDEX IF NOT EXISTS ha_haende_aufnahme ON ha_haende (aufnahme);
CREATE TABLE IF NOT EXISTS ha_teilhaende (id TEXT PRIMARY KEY, sitzung TEXT NOT NULL, aufnahme TEXT NOT NULL, umgebung TEXT NOT NULL, spiel INTEGER, hand INTEGER, abs_ms INTEGER,
  qualitaet TEXT NOT NULL, inhalt TEXT NOT NULL, zeilen TEXT NOT NULL, alle TEXT NOT NULL, max_strasse INTEGER NOT NULL, ersetzt_durch TEXT, angelegt TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS ha_teil_suche ON ha_teilhaende (umgebung, spiel, hand);
CREATE TABLE IF NOT EXISTS ha_spieler (key TEXT PRIMARY KEY, umgebung TEXT NOT NULL, name TEXT NOT NULL, art TEXT NOT NULL, generisch INTEGER NOT NULL, pruefung TEXT,
  erstmals INTEGER, zuletzt INTEGER, eigener INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS ha_spieler_sitzungen (key TEXT NOT NULL, sitzung TEXT NOT NULL, name TEXT NOT NULL, PRIMARY KEY (key, sitzung));
CREATE TABLE IF NOT EXISTS ha_zusammenfuehrung (key TEXT PRIMARY KEY, ziel TEXT NOT NULL, bestaetigt TEXT NOT NULL, grund TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ha_berichte (id TEXT PRIMARY KEY, sitzung TEXT NOT NULL, erstellt TEXT NOT NULL, version TEXT NOT NULL, inhalt TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS ha_protokoll (nr INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT NOT NULL, art TEXT NOT NULL, daten TEXT NOT NULL);
`;

const J = (v) => (v === undefined ? null : JSON.stringify(v));
const P = (s) => (s == null ? null : JSON.parse(s));

export class Archive {
  /** @param {string} file Archivdatei; @param {{now?:()=>number}} [o] */
  /** @param {string} file Archivdatei; @param {{now?:()=>number, sicherungen?:string}} [o] sicherungen: Ordner für die Sicherung vor einer Migration */
  static async open(file, o = {}) {
    mkdirSync(dirname(file), { recursive: true });
    const a = new Archive();
    a.file = file; a.now = o.now || Date.now; a.migriert = null;
    a.backend = new SqliteBackend(file);
    a.memory = await OpponentMemory.open(a.backend);
    a.db = a.backend.db;
    let von = null;
    await a.backend.withWriteLock(async () => {
      a.db.exec(SCHEMA);
      const f = a.db.prepare("SELECT v FROM ha_meta WHERE k = 'format'").get();
      if (!f) { // neues Archiv: gleich im aktuellen Format anlegen
        for (const m of ARCHIVE_MIGRATIONS) m.up(a.db);
        a._meta('format', ARCHIVE_FORMAT); a._meta('angelegt', new Date(a.now()).toISOString());
      } else if (JSON.parse(f.v) !== ARCHIVE_FORMAT) {
        von = JSON.parse(f.v);
        if (!ARCHIVE_FORMATS.includes(von)) throw new Error(`Archivformat ${von} wird von dieser Version nicht unterstützt`);
      }
    });
    if (von) {
      if (!o.sicherungen) { await a.close(); throw new Error(`Archiv im Format ${von}: Migration auf ${ARCHIVE_FORMAT} ohne Sicherungsordner verweigert (AGENTS.md Grundsatz 6)`); }
      const b = await a.backup(o.sicherungen, `vor-Migration-${ARCHIVE_FORMAT.split('/')[1]}`, { format: von });
      await a.write(() => {
        for (const m of ARCHIVE_MIGRATIONS.slice(ARCHIVE_FORMATS.indexOf(von))) { m.up(a.db); a._log('migration', { von: m.from, nach: m.to, beschreibung: m.description, sicherung: b.name }); }
        a._meta('format', ARCHIVE_FORMAT);
      });
      a.migriert = { von, nach: ARCHIVE_FORMAT, sicherung: b.file };
    }
    await a._ladeFreigaben();
    return a;
  }

  _meta(k, v) { this.db.prepare('INSERT OR REPLACE INTO ha_meta (k, v) VALUES (?, ?)').run(k, JSON.stringify(v)); }
  _log(art, daten) { this.db.prepare('INSERT INTO ha_protokoll (ts, art, daten) VALUES (?, ?, ?)').run(new Date(this.now()).toISOString(), art, JSON.stringify(daten)); }
  /** Schreibabschnitt für ha_* (dieselbe Sperre wie das Gedächtnis). */
  write(fn) { return this.backend.withWriteLock(async () => fn()); }
  all(sql, ...p) { return this.db.prepare(sql).all(...p); }
  get(sql, ...p) { return this.db.prepare(sql).get(...p); }

  // ---------- Umgebungen ----------
  /** Umgebung anlegen oder aktualisieren (Layoutprofil + Grammatik + Festlegungen). env: Ergebnis von buildEnvironment. */
  async saveEnvironment(env, { mitgeliefert = false } = {}) {
    return this.write(() => {
      const ts = new Date(this.now()).toISOString();
      const old = this.get('SELECT * FROM ha_umgebungen WHERE id = ?', env.id);
      // NEU-2 (Identität): eine vorhandene Umgebungskennung eines ANDEREN Layouts wird nie still überschrieben
      if (old && old.layout_id !== env.layoutId) throw new Error(`Umgebungskennung „${env.id}“ ist bereits von „${old.name}“ (Layout ${old.layout_id}) belegt – bitte eine andere Kennung wählen`);
      // Herkunft (quelle.json) gibt es nur bei mitgelieferten Profilen; eigene Kalibrierungen sind immer „unbekannt“ (H1)
      const quelle = mitgeliefert ? normalizeQuelle(env.quelleSource ?? null) : normalizeQuelle(null);
      this.db.prepare(`INSERT OR REPLACE INTO ha_umgebungen (id, name, layout_id, version, identitaet, generisch_stabil, autorisiert, mitgeliefert, aktiv, layout, grammatik, angelegt, geaendert,
        quelle, eigener_name, eigener_bestaetigt) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(env.id, env.name, env.layoutId, env.version, env.identitaet, env.generischStabil ? 1 : 0,
        mitgeliefert ? 1 : 0, old ? old.aktiv : 1, JSON.stringify(env.layoutSource), J(env.grammarSource), old ? old.angelegt : ts, ts, JSON.stringify(quelle),
        old ? old.eigener_name : null, old ? old.eigener_bestaetigt : null);
      this._log(old ? 'umgebung-geaendert' : 'umgebung-angelegt', { id: env.id, identitaet: env.identitaet, generischStabil: env.generischStabil, quellklasse: quelle.quellklasse });
    }).then(() => this._ladeFreigaben());
  }
  /**
   * Festlegungen einer Umgebung ändern (Identitätsregel, aktiv). Die frühere Bestätigung „autorisiert“ ist wirkungslos: Freigabe nur über
   * nachweisAnlegen (H1). Das Feld bleibt aus Formatgründen bestehen und wird immer 0 geschrieben.
   */
  async setEnvironmentSettings(id, s) {
    return this.write(() => {
      const e = this.get('SELECT * FROM ha_umgebungen WHERE id = ?', id);
      if (!e) throw new Error('Umgebung unbekannt');
      const v = {
        identitaet: s.identitaet === undefined ? e.identitaet : s.identitaet === 'stabil' ? 'stabil' : 'sitzung',
        generisch_stabil: s.generischStabil === undefined ? e.generisch_stabil : s.generischStabil ? 1 : 0,
        autorisiert: 0,
        aktiv: s.aktiv === undefined ? e.aktiv : s.aktiv ? 1 : 0,
        version: s.version === undefined ? e.version : String(s.version).slice(0, 40),
      };
      this.db.prepare('UPDATE ha_umgebungen SET identitaet = ?, generisch_stabil = ?, autorisiert = ?, aktiv = ?, version = ?, geaendert = ? WHERE id = ?')
        .run(v.identitaet, v.generisch_stabil, v.autorisiert, v.aktiv, v.version, new Date(this.now()).toISOString(), id);
      this._log('umgebung-festlegung', { id, ...v });
    }).then(() => this._ladeFreigaben());
  }
  environments() {
    return this.all('SELECT * FROM ha_umgebungen ORDER BY name').map((e) => {
      const f = this._freigaben && this._freigaben.get(e.id);
      let quelle; try { quelle = normalizeQuelle(P(e.quelle)); } catch { quelle = normalizeQuelle(null); }
      return {
        id: e.id, name: e.name, layoutId: e.layout_id, version: e.version, identitaet: e.identitaet, generischStabil: !!e.generisch_stabil,
        mitgeliefert: !!e.mitgeliefert, aktiv: !!e.aktiv, layout: P(e.layout), grammatik: P(e.grammatik), angelegt: e.angelegt, geaendert: e.geaendert,
        quelle, freigegeben: !!(f && f.freigegeben), freigabeGrund: f ? f.grund : 'nicht geprüft', eigenerName: e.eigener_name ?? null, eigenerBestaetigt: e.eigener_bestaetigt ?? null,
      };
    });
  }

  // ---------- Freigabe der Quellen (H1) ----------
  /** Freigabestand aller Umgebungen neu berechnen (nach Änderungen an Umgebungen oder Nachweisen). */
  async _ladeFreigaben() {
    const map = new Map();
    for (const e of this.all('SELECT id, layout, grammatik, quelle FROM ha_umgebungen')) {
      let quelle; try { quelle = normalizeQuelle(P(e.quelle)); } catch { quelle = normalizeQuelle(null); }
      const layoutSig = await layoutSignatur(P(e.layout), P(e.grammatik));
      const eintraege = this.all('SELECT * FROM ha_nachweise WHERE umgebung = ? ORDER BY nr', e.id);
      map.set(e.id, { ...freigabe({ quelle, layoutSig }, eintraege), layoutSig });
    }
    this._freigaben = map;
    return map;
  }
  /** Ist die Umgebung derzeit freigegeben (zulässige Quellklasse, gültiger bestätigter Nachweis, kein Widerruf)? */
  istFreigegeben(envId) { const f = this._freigaben && this._freigaben.get(envId); return !!(f && f.freigegeben); }
  freigegebeneUmgebungen() { return new Set([...(this._freigaben || new Map())].filter(([, f]) => f.freigegeben).map(([k]) => k)); }
  /** Nachweisprotokoll einer Umgebung (append-only). */
  nachweise(envId) { return this.all('SELECT * FROM ha_nachweise WHERE umgebung = ? ORDER BY nr', envId); }
  /**
   * Nachweis anlegen. Die Prüfsumme der Programmdatei bildet der aufrufende Hauptprozess aus der vom Nutzer gewählten Datei; bestaetigt
   * ist die ausdrückliche Bestätigung (nur Computergegner, kein Echtgeld). Allein reicht keines davon: Quellklasse und Prüfsumme müssen zur
   * mitgelieferten Herkunftsangabe der aktuellen Profilfassung passen.
   */
  async nachweisAnlegen(envId, { art = 'programmdatei-sha256', sha256 = null, bestaetigt = false, text = null } = {}) {
    const e = this.get('SELECT * FROM ha_umgebungen WHERE id = ?', envId);
    if (!e) throw new Error('Umgebung unbekannt');
    if (bestaetigt !== true) throw new Error('Ohne ausdrückliche Bestätigung der Bedingungen kein Nachweis');
    let quelle; try { quelle = normalizeQuelle(P(e.quelle)); } catch (err) { throw new Error(`Herkunftsangabe ungültig: ${err.message}`); }
    const p = pruefeAngebot(quelle, { art, sha256 });
    if (!p.ok) throw new Error(p.grund);
    const layoutSig = await layoutSignatur(P(e.layout), P(e.grammatik));
    await this.write(() => {
      this.db.prepare('INSERT INTO ha_nachweise (umgebung, art, quellklasse, programm, version, datei_sha256, layout_sig, bestaetigt, text, ts) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)')
        .run(envId, 'nachweis', quelle.quellklasse, quelle.programm, quelle.version, sha256 ? String(sha256).toLowerCase() : null, layoutSig, text ? String(text).slice(0, 500) : null, new Date(this.now()).toISOString());
      this._log('nachweis', { umgebung: envId, quellklasse: quelle.quellklasse, programm: quelle.programm, version: quelle.version, datei_sha256: sha256 });
    });
    await this._ladeFreigaben();
    return this._freigaben.get(envId);
  }
  async nachweisWiderrufen(envId, grund = 'vom Nutzer widerrufen') {
    if (!this.get('SELECT id FROM ha_umgebungen WHERE id = ?', envId)) throw new Error('Umgebung unbekannt');
    await this.write(() => {
      this.db.prepare("INSERT INTO ha_nachweise (umgebung, art, bestaetigt, text, ts) VALUES (?, 'widerruf', 0, ?, ?)").run(envId, String(grund).slice(0, 500), new Date(this.now()).toISOString());
      this._log('nachweis-widerrufen', { umgebung: envId, grund });
    });
    await this._ladeFreigaben();
    return this._freigaben.get(envId);
  }
  /** Aufzeichnung ausdrücklich freigegebenen Umgebungen zuordnen (beim Aufnahmestart oder nachträglich). */
  async quellenZuordnen(aufnahmeId, umgebungen, art = 'nachtraeglich') {
    const ids = [...new Set((umgebungen || []).map(String))];
    for (const u of ids) if (!this.istFreigegeben(u)) throw new Error(`Umgebung ${u} ist nicht freigegeben – Zuordnung nicht möglich`);
    await this.write(() => {
      const ts = new Date(this.now()).toISOString();
      for (const u of ids) this.db.prepare('INSERT OR IGNORE INTO ha_quellen (aufnahme, umgebung, art, ts) VALUES (?, ?, ?, ?)').run(String(aufnahmeId).slice(0, 80), u, art === 'aufnahmestart' ? 'aufnahmestart' : 'nachtraeglich', ts);
      this._log('quellen-zugeordnet', { aufnahme: aufnahmeId, umgebungen: ids, art });
    });
    return this.zugeordneteQuellen(aufnahmeId);
  }
  /** Eigenen Spielernamen einer Umgebung ausdrücklich festlegen (M3) oder aufheben (name null). Gilt für künftige Auswertungen. */
  async setOwnPlayer(envId, name) {
    if (!this.get('SELECT id FROM ha_umgebungen WHERE id = ?', envId)) throw new Error('Umgebung unbekannt');
    const n = name == null ? null : String(name).trim().slice(0, 80);
    if (n === '') throw new Error('Name leer');
    await this.write(() => {
      this.db.prepare('UPDATE ha_umgebungen SET eigener_name = ?, eigener_bestaetigt = ?, geaendert = ? WHERE id = ?').run(n, n ? new Date(this.now()).toISOString() : null, new Date(this.now()).toISOString(), envId);
      this._log('eigener-spieler', { umgebung: envId, name: n });
    });
  }
  zugeordneteQuellen(aufnahmeId) { return this.all('SELECT umgebung FROM ha_quellen WHERE aufnahme = ? ORDER BY umgebung', aufnahmeId).map((r) => r.umgebung); }
  /** Umgebungen, für die eine Aufzeichnung ausgewertet und übernommen werden darf: zugeordnet UND derzeit freigegeben. */
  zulaessigFuer(aufnahmeId) { return this.zugeordneteQuellen(aufnahmeId).filter((u) => this.istFreigegeben(u)); }
  async deleteEnvironment(id) {
    return this.write(() => {
      const used = this.get('SELECT COUNT(*) AS n FROM ha_sitzungen WHERE umgebung = ?', id).n;
      if (used) throw new Error(`Umgebung wird von ${used} Trainingssitzungen verwendet – zuerst deaktivieren statt löschen`);
      this.db.prepare('DELETE FROM ha_umgebungen WHERE id = ?').run(id);
      this._log('umgebung-geloescht', { id });
    }).then(() => this._ladeFreigaben());
  }

  // ---------- Aufzeichnungen und Übernahme ----------
  recordingByChain(chain) { const r = this.get('SELECT * FROM ha_aufnahmen WHERE chain = ?', chain); return r ? { ...r, ergebnis: P(r.ergebnis) } : null; }
  // Gegenprüfung K2 (Speicher): „übernommen“ steht auch bei „kalibrierung-erforderlich“ (keine Daten) – Ergebnisstatus mitliefern
  recordings() { return this.all("SELECT id, chain, trainer, quelle, erstellt, beendet, bilder, bytes, status, uebernommen, json_extract(ergebnis, '$.status') AS ergebnis_status FROM ha_aufnahmen ORDER BY erstellt DESC"); }
  /** K2 (M7-h): Stand je Aufzeichnung für die Aufbewahrung (gesperrte Kontexte zählen: solche Dateien werden nie zur Löschung vorgeschlagen). */
  aufbewahrungsStand() {
    return this.all('SELECT id, chain, status, uebernommen, ergebnis FROM ha_aufnahmen').map((r) => { const e = P(r.ergebnis); return { id: r.id, chain: r.chain, status: r.status, uebernommen: r.uebernommen, ergebnis: (e && e.status) || null, gesperrt: Number((e && e.summary && e.summary.gesperrt) || 0) }; });
  }
  /** Aufbewahrungsfrist in Tagen (null = nie löschen, Vorgabe). */
  aufbewahrung() { const r = this.get("SELECT v FROM ha_meta WHERE k = 'aufbewahrungTage'"); return r ? JSON.parse(r.v) : null; }
  async setAufbewahrung(tage) {
    const t = normalizeTage(tage);
    return this.write(() => { this._meta('aufbewahrungTage', t); this._log('aufbewahrung', { tage: t }); return t; });
  }
  /** Löschung einer Aufzeichnungsdatei im Änderungsprotokoll vermerken (Archivdaten bleiben). */
  async dateiGeloescht(info) { return this.write(() => { this._log('aufzeichnung-datei-geloescht', info); return true; }); }
  analyses(id) { return this.all('SELECT * FROM ha_auswertungen WHERE aufnahme = ? ORDER BY nr', id).map((r) => ({ ...r, zusammenfassung: P(r.zusammenfassung) })); }

  /** Beginn einer Auswertung vermerken (für Status und Fortsetzung). Lehnt eine bereits übernommene Aufzeichnung ab (Doppelimport). */
  async beginAnalysis(info, version) {
    return this.write(() => {
      const dup = this.get('SELECT id, status FROM ha_aufnahmen WHERE chain = ?', info.chain);
      if (dup && dup.status === 'übernommen') return { duplicate: true, id: dup.id };
      if (dup && dup.id !== info.id) return { duplicate: true, id: dup.id, reason: 'Gleiche Aufzeichnung (gleiche Prüfkette) unter anderer Kennung bereits vorhanden' };
      if (!dup) this.db.prepare('INSERT INTO ha_aufnahmen (id, chain, trainer, quelle, erstellt, beendet, bilder, bytes, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(info.id, info.chain, info.trainer || null, info.source || null, info.created || null, info.finished || null, info.frames ?? null, info.bytes ?? null, 'in Auswertung');
      else this.db.prepare("UPDATE ha_aufnahmen SET status = 'in Auswertung' WHERE id = ?").run(info.id);
      const r = this.db.prepare('INSERT INTO ha_auswertungen (aufnahme, version, gestartet, status) VALUES (?, ?, ?, ?)').run(info.id, version, new Date(this.now()).toISOString(), 'läuft');
      return { duplicate: false, nr: Number(r.lastInsertRowid) };
    });
  }
  /**
   * Auswertungen, die noch als „läuft“ eingetragen sind, als „abgebrochen“ schließen (L-H25). Nur aufrufen, wenn sicher keine Auswertung
   * läuft: beim Programmstart vor dem Einreihen und nach einer Wiederherstellung. Die Aufzeichnung bleibt zur Fortsetzung vorgemerkt.
   * @returns {Promise<number>} Anzahl geschlossener Einträge
   */
  async closeInterruptedAnalyses(reason = 'Programm während der Auswertung beendet') {
    return this.write(() => {
      const open = this.all("SELECT nr, aufnahme FROM ha_auswertungen WHERE status = 'läuft'");
      const ts = new Date(this.now()).toISOString();
      // K2 (M5/M6/M8): eine Unterbrechung ist kein Fehler – Status „unterbrochen“, kein Fehlertext; der Grund steht als Hinweis
      for (const r of open) {
        this.db.prepare("UPDATE ha_auswertungen SET status = 'unterbrochen', beendet = ?, fehler = NULL, zusammenfassung = ? WHERE nr = ? AND status = 'läuft'").run(ts, J({ hinweis: String(reason).slice(0, 500) }), r.nr);
        this.db.prepare("UPDATE ha_aufnahmen SET status = 'unterbrochen' WHERE id = ? AND status = 'in Auswertung'").run(r.aufnahme);
      }
      return open.length;
    });
  }
  /**
   * Auswertung beenden ohne Übernahme. status: 'fehlgeschlagen' (Fehler; zählt als Fehlversuch), 'abgebrochen' (Unterbrechung durch
   * Aufnahme, Pause oder Nutzer; kein Fehlversuch) oder 'gesperrt' (keine freigegebene Quelle zugeordnet; wird erst nach Nachweis oder
   * Zuordnung erneut eingereiht).
   */
  async failAnalysis(id, nr, error, status = 'fehlgeschlagen') {
    const auf = { abgebrochen: 'abgebrochen', unterbrochen: 'unterbrochen', gesperrt: 'Quelle nicht freigegeben' }[status] || 'Auswertung fehlgeschlagen';
    return this.write(() => {
      this.db.prepare('UPDATE ha_auswertungen SET status = ?, beendet = ?, fehler = ? WHERE nr = ?').run(status, new Date(this.now()).toISOString(), error == null ? null : String(error).slice(0, 2000), nr);
      this.db.prepare('UPDATE ha_aufnahmen SET status = ? WHERE id = ? AND status <> ?').run(auf, id, 'übernommen');
    });
  }

  /**
   * Ergebnis einer Auswertung (analyzeRecording) übernehmen. Vollständige Hände gehen ins Gedächtnis (Prüfung, Dubletten), alle
   * erkannten Hände erhalten einen Statuseintrag, Teilbeobachtungen werden getrennt gespeichert und nie doppelt gezählt.
   */
  async ingestAnalysis(res, nr) {
    const id = res.recording;
    const head = this.get('SELECT status FROM ha_aufnahmen WHERE id = ?', id);
    if (!head) throw new Error('Aufzeichnung nicht angemeldet (beginAnalysis fehlt)');
    if (head.status === 'übernommen') return { duplicate: true };
    // H1, zweite Sperre (unabhängig von der Auswertung): Daten nur aus Kontexten, deren Umgebung dieser Aufzeichnung zugeordnet UND derzeit
    // freigegeben ist. Ein Verstoß bricht die ganze Übernahme ab, bevor irgendetwas geschrieben wird (auch nicht ins Gedächtnis).
    const zulaessig = new Set(this.zulaessigFuer(id));
    for (const c of res.contexts) {
      const hatDaten = (c.hands && c.hands.length) || (c.partials && c.partials.length) || (c.players && c.players.length) || (c.rejected && c.rejected.length);
      if (hatDaten && (c.gesperrt || !zulaessig.has(c.env))) throw new Error(`Übernahme abgelehnt: Umgebung „${c.env}“ ist für diese Aufzeichnung nicht freigegeben (Nachweis und Zuordnung erforderlich)`);
    }
    // M1: Ein Sitzungsschlüssel darf nie zu zwei Sitzungen gehören (Kollision ⇒ abbrechen statt still zusammenlegen); ebenso Sitzungskennungen
    for (const c of res.contexts.filter((x) => !x.gesperrt)) {
      const s0 = this.get('SELECT aufnahme FROM ha_sitzungen WHERE id = ?', c.sessionId);
      if (s0 && s0.aufnahme !== id) throw new Error(`Sitzungskennung ${c.sessionId} gehört bereits zu Aufzeichnung ${s0.aufnahme} – Übernahme abgebrochen`);
      for (const pl of c.players || []) {
        if (pl.kind !== 'sitzung') continue;
        const other = this.get('SELECT sitzung FROM ha_spieler_sitzungen WHERE key = ? AND sitzung <> ? LIMIT 1', pl.key, c.sessionId);
        if (other) throw new Error(`Schlüsselkollision: ${pl.key} gehört bereits zu Sitzung ${other.sitzung} – Übernahme abgebrochen, nichts zusammengelegt`);
      }
    }
    if (res.contexts.length && res.contexts.every((c) => c.gesperrt)) {
      const summary = { gesperrt: res.contexts.length, complete: 0, partial: 0, rejected: 0, players: 0, sessions: 0 };
      await this.write(() => {
        const ts = new Date(this.now()).toISOString();
        this.db.prepare("UPDATE ha_aufnahmen SET status = 'Quelle nicht freigegeben', ergebnis = ? WHERE id = ?").run(J({ status: res.status, frames: res.frames, unmatchedFrames: res.unmatchedFrames, summary }), id);
        if (nr) this.db.prepare("UPDATE ha_auswertungen SET status = 'gesperrt', beendet = ?, zusammenfassung = ?, fehler = ? WHERE nr = ?").run(ts, J(summary), 'keine freigegebene Quelle – keine Daten übernommen', nr);
        this._log('uebernahme-gesperrt', { aufnahme: id, kontexte: res.contexts.length });
      });
      return summary;
    }
    // 1. vollständige Hände ins Gedächtnis (eigene Sperre; erneuter Lauf nach Absturz ⇒ Dubletten, also wiederholbar)
    const hands = res.contexts.flatMap((c) => c.hands.map((x) => x.hand));
    const mem = hands.length ? await this.memory.ingest(hands) : { added: 0, duplicates: 0, rejected: [], undecidable: [], crossDuplicates: [], review: [], conflicts: [] };
    const memStatus = new Map();
    for (const x of mem.rejected) memStatus.set(x.id, ['verworfen', [`Gedächtnisprüfung: ${x.error}`]]);
    for (const x of mem.undecidable) memStatus.set(x.id, ['verworfen', [`nicht abschließend prüfbar: ${x.error}`]]);
    for (const x of mem.review) memStatus.set(x.id, ['zur Prüfung', [x.reason || 'mögliche Dublette aus anderer Quelle']]);
    for (const x of mem.crossDuplicates) memStatus.set(x.id || x.hand, ['Dublette', [`bereits vorhanden (${x.of || x.rule || 'andere Quelle'})`]]);
    for (const x of mem.conflicts) memStatus.set(x.id, ['verworfen', [`Konflikt: ${x.reason || 'gleiche Kennung, anderer Inhalt'}`]]);
    // 2. Archiv in einem Schreibabschnitt
    return this.write(async () => {
      const ts = new Date(this.now()).toISOString();
      const out = { complete: 0, duplicates: 0, rejected: 0, partial: 0, partialSkipped: 0, partialReplaced: 0, review: 0, players: 0, sessions: 0, gesperrt: res.contexts.filter((x) => x.gesperrt).length };
      const insHand = this.db.prepare('INSERT INTO ha_haende (sitzung, aufnahme, umgebung, spiel, hand, t_ms, abs_ms, status, hand_id, gruende, anwesend, situation) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
      const cov = (x) => [x.anwesend ? J(x.anwesend) : null, ['fold-preflop', 'im-pot', 'unbekannt'].includes(x.situation) ? x.situation : null];
      const insPart = this.db.prepare(`INSERT OR IGNORE INTO ha_teilhaende (id, sitzung, aufnahme, umgebung, spiel, hand, abs_ms, qualitaet, inhalt, zeilen, alle, max_strasse, ersetzt_durch, angelegt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`);
      const near = (abs) => (abs == null ? [-1e18, 1e18] : [abs - SAME_HAND_WINDOW_MS, abs + SAME_HAND_WINDOW_MS]);
      for (const c of res.contexts.filter((x) => !x.gesperrt)) {
        const absStart = c.absStart ?? null;
        this.db.prepare(`INSERT OR REPLACE INTO ha_sitzungen (id, aufnahme, umgebung, kontext, start_abs, ende_abs, start_ms, ende_ms, bilder, qualitaet, hinweise, sitzwechsel)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(c.sessionId, id, c.env, c.index, absStart == null ? null : absStart + c.startMs, absStart == null ? null : absStart + c.endMs,
          c.startMs, c.endMs, c.frames, J(c.quality), J(c.notes), J(c.seatChanges || []));
        out.sessions++;
        for (const x of c.hands) {
          const h = x.hand, st = memStatus.get(h.id);
          let status = 'vollständig', why = null;
          if (st) [status, why] = st; else if (!mem.addedIds || mem.addedIds.has(h.id)) status = 'vollständig';
          insHand.run(c.sessionId, id, c.env, x.game, x.hand.source.hand ?? null, x.tMs, x.absMs, status, h.id, J(why), ...cov(x));
          if (status === 'vollständig' || status === 'Dublette') {
            // Teilbeobachtungen derselben Hand (frühere Aufzeichnungen) gelten ab jetzt als ersetzt
            const [lo, hi] = near(x.absMs);
            out.partialReplaced += Number(this.db.prepare('UPDATE ha_teilhaende SET ersetzt_durch = ? WHERE umgebung = ? AND spiel = ? AND hand = ? AND ersetzt_durch IS NULL AND (abs_ms IS NULL OR abs_ms BETWEEN ? AND ?)')
              .run(h.id, c.env, x.game, x.hand.source.hand, lo, hi).changes);
          }
          out[status === 'vollständig' ? 'complete' : status === 'Dublette' ? 'duplicates' : status === 'zur Prüfung' ? 'review' : 'rejected']++;
        }
        for (const x of c.rejected) {
          const p = c.partials.find((q) => q.game === x.game && q.hand === x.hand && q.tMs === x.tMs);
          insHand.run(c.sessionId, id, c.env, x.game, x.hand, x.tMs, x.absMs, p ? 'teilweise' : 'verworfen', p ? p.id : null, J(x.reasons), ...cov(x));
          if (!p) out.rejected++;
        }
        for (const p of c.partials) {
          const [lo, hi] = near(p.absMs);
          // bereits vollständig vorhanden (z. B. aus einer anderen Aufzeichnung derselben Partie) ⇒ nicht zusätzlich zählen
          const full = this.get("SELECT hand_id FROM ha_haende WHERE umgebung = ? AND spiel = ? AND hand = ? AND status IN ('vollständig', 'Dublette') AND (abs_ms IS NULL OR abs_ms BETWEEN ? AND ?) LIMIT 1", c.env, p.game, p.hand, lo, hi);
          const same = this.get('SELECT id FROM ha_teilhaende WHERE umgebung = ? AND spiel = ? AND hand = ? AND (abs_ms IS NULL OR abs_ms BETWEEN ? AND ?) LIMIT 1', c.env, p.game, p.hand, lo, hi);
          if (full || same) { out.partialSkipped++; continue; }
          insPart.run(p.id, c.sessionId, id, c.env, p.game, p.hand, p.absMs, p.quality, p.content, JSON.stringify(p.rows), JSON.stringify(p.allRows), p.maxStreet, ts);
          out.partial++;
        }
        for (const pl of c.players) {
          const at = absStart == null ? null : absStart + c.startMs;
          const old = this.get('SELECT key FROM ha_spieler WHERE key = ?', pl.key);
          if (!old) { this.db.prepare('INSERT INTO ha_spieler (key, umgebung, name, art, generisch, pruefung, erstmals, zuletzt, eigener) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(pl.key, c.env, pl.name, pl.kind, pl.generic ? 1 : 0, pl.review, at, at, pl.self ? 1 : 0); out.players++; }
          else this.db.prepare('UPDATE ha_spieler SET zuletzt = MAX(COALESCE(zuletzt, 0), COALESCE(?, 0)), erstmals = MIN(COALESCE(erstmals, ?), COALESCE(?, erstmals)), eigener = MAX(eigener, ?) WHERE key = ?').run(at, at, at, pl.self ? 1 : 0, pl.key);
          this.db.prepare('INSERT OR IGNORE INTO ha_spieler_sitzungen (key, sitzung, name) VALUES (?, ?, ?)').run(pl.key, c.sessionId, pl.name);
        }
      }
      const summary = { ...out, memory: { added: mem.added, duplicates: mem.duplicates, crossDuplicates: mem.crossDuplicates.length, rejected: mem.rejected.length, undecidable: mem.undecidable.length, review: mem.review.length } };
      this.db.prepare("UPDATE ha_aufnahmen SET status = 'übernommen', uebernommen = ?, ergebnis = ? WHERE id = ?").run(ts, J({ status: res.status, frames: res.frames, unmatchedFrames: res.unmatchedFrames, notes: res.notes || [], summary }), id);
      if (nr) this.db.prepare("UPDATE ha_auswertungen SET status = 'abgeschlossen', beendet = ?, zusammenfassung = ? WHERE nr = ?").run(ts, J(summary), nr);
      this._log('uebernahme', { aufnahme: id, ...summary });
      return summary;
    });
  }

  // ---------- Abfragen ----------
  // Alle Abfragen für Anzeige, Profile, Berichte und Export liefern nur Daten freigegebener Umgebungen (H1: auch Altdaten aus der Zeit vor
  // der Freigabeprüfung bleiben gespeichert – Rohdaten unverändert –, werden aber nicht mehr angezeigt, profiliert, berichtet oder exportiert).
  // gesperrt: true liefert ausdrücklich die gesperrten Daten (nur für Zählungen in Übersicht und Prüfung).
  _frei(env) { return this.istFreigegeben(env); }
  sessions({ gesperrt = false } = {}) {
    return this.all('SELECT s.*, u.name AS umgebung_name FROM ha_sitzungen s LEFT JOIN ha_umgebungen u ON u.id = s.umgebung ORDER BY COALESCE(s.start_abs, 0), s.id')
      .filter((s) => this._frei(s.umgebung) !== gesperrt)
      .map((s) => ({ ...s, qualitaet: P(s.qualitaet), hinweise: P(s.hinweise), sitzwechsel: P(s.sitzwechsel) }));
  }
  handStatus({ sitzung = null, aufnahme = null } = {}) {
    const w = sitzung ? 'WHERE sitzung = ?' : aufnahme ? 'WHERE aufnahme = ?' : '';
    return this.all(`SELECT * FROM ha_haende ${w} ORDER BY nr`, ...(sitzung ? [sitzung] : aufnahme ? [aufnahme] : [])).filter((r) => this._frei(r.umgebung))
      .map((r) => ({ ...r, gruende: P(r.gruende), anwesend: P(r.anwesend ?? null) }));
  }
  partials({ key = null, includeReplaced = false } = {}) {
    const rows = this.all(`SELECT * FROM ha_teilhaende ${includeReplaced ? '' : 'WHERE ersetzt_durch IS NULL'} ORDER BY COALESCE(abs_ms, 0), id`)
      .filter((r) => this._frei(r.umgebung)).map((r) => ({ ...r, zeilen: P(r.zeilen), alle: P(r.alle) }));
    return key ? rows.filter((r) => r.zeilen.some((z) => z.player === key)) : rows;
  }
  players() { return this.all('SELECT * FROM ha_spieler ORDER BY umgebung, name, key').filter((p) => this._frei(p.umgebung)); }
  /** Spieler (nur freigegebene Umgebung) oder null. */
  player(key) { const p = this.get('SELECT * FROM ha_spieler WHERE key = ?', key); return p && this._frei(p.umgebung) ? p : null; }
  playerSessions(key) { return this.all('SELECT ps.*, s.start_abs, s.umgebung FROM ha_spieler_sitzungen ps JOIN ha_sitzungen s ON s.id = ps.sitzung WHERE ps.key = ? ORDER BY COALESCE(s.start_abs, 0)', key).filter((r) => this._frei(r.umgebung)); }
  /** Bestätigte Zusammenführungen: key → Zielschlüssel (Kette aufgelöst). */
  merges() {
    const m = new Map(this.all('SELECT key, ziel FROM ha_zusammenfuehrung').map((r) => [r.key, r.ziel]));
    // NEU-1: Zyklen und Selbstverweise ergeben keine Zusammenführung (früher: Spieler verschwanden, Hände doppelt gezählt)
    const res = (k) => { const seen = new Set([k]); let z = k; while (m.has(z)) { z = m.get(z); if (seen.has(z)) return null; seen.add(z); } return z; };
    return new Map([...m.keys()].map((k) => [k, res(k)]).filter(([k, z]) => z && z !== k));
  }
  /**
   * Vorschläge zur Zusammenführung: gleicher, nicht generischer Name in derselben Umgebung über verschiedene Sitzungen (Umgebung ohne
   * Festlegung „feste Bot-Identitäten“). Nur Vorschlag – zusammengeführt wird ausschließlich nach Bestätigung durch den Nutzer.
   */
  mergeSuggestions() {
    const merged = this.merges();
    const groups = new Map();
    for (const p of this.players()) {
      if (p.generisch || p.eigener || p.art !== 'sitzung' || merged.has(p.key)) continue;
      const g = `${p.umgebung}\u0000${p.name}`;
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(p.key);
    }
    return [...groups].filter(([, ks]) => ks.length > 1).map(([g, ks]) => { const [umgebung, name] = g.split('\u0000'); return { umgebung, name, keys: ks, grund: 'gleicher Name in derselben Trainingsumgebung, verschiedene Sitzungen' }; });
  }
  /**
   * Zusammenführung bestätigen (M2-a, NEU-1): nur innerhalb einer freigegebenen Umgebung; nie der eigene Spieler mit einem Gegner; generische
   * Namen nur mit ausdrücklichem Identitätsnachweis (Text des Nutzers); keine Ketten oder Zyklen (Quell- und Zielschlüssel dürfen nicht
   * bereits zusammengeführt sein).
   */
  async confirmMerge(keys, ziel, grund, { nachweis = null } = {}) {
    // Gegenprüfung K2 (Identität): Wer in derselben Hand gleichzeitig am Tisch saß, ist nicht dieselbe Person – starker Gegenbeleg
    const ks0 = [...new Set(keys)], wo = new Map();
    for (const k of ks0) {
      for (const h of await this.memory.handsOf(k)) { const id = `h:${h.id}`; if (wo.has(id) && wo.get(id) !== k) throw new Error(`${wo.get(id)} und ${k} saßen in derselben Hand am Tisch – keine Zusammenführung`); wo.set(id, k); }
      for (const t of this.partials({ key: k, includeReplaced: true })) { const id = `t:${t.id}`; if (wo.has(id) && wo.get(id) !== k) throw new Error(`${wo.get(id)} und ${k} saßen in derselben Hand am Tisch – keine Zusammenführung`); wo.set(id, k); }
    }
    return this.write(() => {
      const ks = [...new Set(keys)];
      const ps = ks.map((k) => this.get('SELECT * FROM ha_spieler WHERE key = ?', k));
      if (ps.some((p) => !p)) throw new Error('Spieler unbekannt');
      if (new Set(ps.map((p) => p.umgebung)).size !== 1) throw new Error('Zusammenführung nur innerhalb derselben Trainingsumgebung');
      if (!this.istFreigegeben(ps[0].umgebung)) throw new Error('Umgebung nicht freigegeben');
      if (!ks.includes(ziel) || ks.length < 2) throw new Error('Ziel muss einer der (mindestens zwei) Spieler sein');
      if (ps.some((p) => p.eigener || p.art === 'eigener')) throw new Error('Der eigene Spieler wird nicht zusammengeführt (eigene Identität über „Eigener Spielername“ festlegen)');
      const nw = nachweis == null ? '' : String(nachweis).trim();
      if (ps.some((p) => p.generisch) && nw.length < 10) throw new Error('Generischer Name: Zusammenführung nur mit Identitätsnachweis (Beschreibung, woran dieselbe Identität erkennbar ist)');
      const vorhanden = new Set(this.all('SELECT key FROM ha_zusammenfuehrung').map((r) => r.key));
      const ziele = new Set(this.all('SELECT ziel FROM ha_zusammenfuehrung').map((r) => r.ziel));
      for (const k of ks) {
        if (vorhanden.has(k)) throw new Error(`${k} ist bereits zusammengeführt – zuerst aufheben`);
        if (k !== ziel && ziele.has(k)) throw new Error(`${k} ist Ziel einer anderen Zusammenführung – nur dieser Schlüssel kann Ziel sein`);
      }
      const ts = new Date(this.now()).toISOString();
      for (const k of ks) if (k !== ziel) this.db.prepare('INSERT INTO ha_zusammenfuehrung (key, ziel, bestaetigt, grund, nachweis) VALUES (?, ?, ?, ?, ?)').run(k, ziel, ts, String(grund || 'vom Nutzer bestätigt').slice(0, 200), nw ? nw.slice(0, 500) : null);
      this._log('zusammenfuehrung', { keys: ks, ziel, nachweis: nw || null });
    });
  }
  async undoMerge(key) { return this.write(() => { this.db.prepare('DELETE FROM ha_zusammenfuehrung WHERE key = ?').run(key); this._log('zusammenfuehrung-aufgehoben', { key }); }); }

  async saveReport(r) {
    return this.write(() => { this.db.prepare('INSERT OR REPLACE INTO ha_berichte (id, sitzung, erstellt, version, inhalt) VALUES (?, ?, ?, ?, ?)').run(r.id, r.sitzung, r.erstellt, r.version, JSON.stringify(r)); });
  }
  reports(sitzung = null) {
    const frei = new Set(this.sessions().map((x) => x.id));
    return this.all(`SELECT inhalt FROM ha_berichte ${sitzung ? 'WHERE sitzung = ?' : ''} ORDER BY erstellt`, ...(sitzung ? [sitzung] : [])).map((r) => JSON.parse(r.inhalt)).filter((r) => frei.has(r.sitzung));
  }
  log(limit = 200) { return this.all('SELECT * FROM ha_protokoll ORDER BY nr DESC LIMIT ?', limit).map((r) => ({ ...r, daten: P(r.daten) })); }

  // ---------- Kontrollierte Löschung ----------
  /** Alle aus einer Aufzeichnung übernommenen Daten entfernen (Hände im Gedächtnis, Teilbeobachtungen, Sitzungen, Berichte). */
  async deleteRecordingData(id) {
    const own = this.all("SELECT hand_id FROM ha_haende WHERE aufnahme = ? AND status = 'vollständig' AND hand_id IS NOT NULL", id).map((r) => r.hand_id);
    const mem = own.length ? await this.memory.deleteHands(own) : { hands: 0 };
    return this.write(() => {
      const sess = this.all('SELECT id FROM ha_sitzungen WHERE aufnahme = ?', id).map((r) => r.id);
      // Teilbeobachtungen anderer Aufzeichnungen, die durch diese Hände ersetzt waren, wieder freigeben
      for (const h of own) this.db.prepare('UPDATE ha_teilhaende SET ersetzt_durch = NULL WHERE ersetzt_durch = ?').run(h);
      this.db.prepare('DELETE FROM ha_teilhaende WHERE aufnahme = ?').run(id);
      this.db.prepare('DELETE FROM ha_haende WHERE aufnahme = ?').run(id);
      for (const s of sess) { this.db.prepare('DELETE FROM ha_spieler_sitzungen WHERE sitzung = ?').run(s); this.db.prepare('DELETE FROM ha_berichte WHERE sitzung = ?').run(s); }
      this.db.prepare('DELETE FROM ha_sitzungen WHERE aufnahme = ?').run(id);
      this.db.prepare('DELETE FROM ha_spieler WHERE key NOT IN (SELECT key FROM ha_spieler_sitzungen)').run();
      this.db.prepare('DELETE FROM ha_zusammenfuehrung WHERE key NOT IN (SELECT key FROM ha_spieler) OR ziel NOT IN (SELECT key FROM ha_spieler)').run();
      this.db.prepare('DELETE FROM ha_auswertungen WHERE aufnahme = ?').run(id);
      this.db.prepare('DELETE FROM ha_aufnahmen WHERE id = ?').run(id);
      this._log('aufnahme-daten-geloescht', { aufnahme: id, haende: mem.hands, sitzungen: sess.length });
      return { hands: mem.hands, sessions: sess.length };
    });
  }
  /** Spieler löschen (Gedächtnis: pseudonymisieren; Archiv: Teilbeobachtungen und Zuordnungen entfernen). */
  async deletePlayer(key) {
    const r = await this.memory.deletePlayer(key, { mode: 'pseudonymize' });
    await this.write(() => {
      for (const p of this.all('SELECT id, zeilen FROM ha_teilhaende')) {
        const z = JSON.parse(p.zeilen);
        if (!z.some((x) => x.player === key)) continue;
        this.db.prepare('UPDATE ha_teilhaende SET zeilen = ? WHERE id = ?').run(JSON.stringify(z.map((x) => (x.player === key ? { ...x, name: '', player: null } : x))), p.id);
      }
      this.db.prepare('DELETE FROM ha_spieler_sitzungen WHERE key = ?').run(key);
      this.db.prepare('DELETE FROM ha_zusammenfuehrung WHERE key = ? OR ziel = ?').run(key, key);
      this.db.prepare('DELETE FROM ha_spieler WHERE key = ?').run(key);
      this._log('spieler-geloescht', { hands: r.hands });
    });
    return r;
  }

  // ---------- Prüfung, Sicherung, Wiederherstellung ----------
  async verify() {
    const mem = await this.memory.verify();
    const integ = this.backend.integrity();
    const one = (sql) => Number(this.get(sql).n);
    const ha = {
      handsWithoutMemory: one("SELECT COUNT(*) AS n FROM ha_haende WHERE status = 'vollständig' AND hand_id NOT IN (SELECT id FROM hands)"),
      partialsWithoutSession: one('SELECT COUNT(*) AS n FROM ha_teilhaende WHERE sitzung NOT IN (SELECT id FROM ha_sitzungen)'),
      sessionsWithoutRecording: one('SELECT COUNT(*) AS n FROM ha_sitzungen WHERE aufnahme NOT IN (SELECT id FROM ha_aufnahmen)'),
      // H1 (Gegenprüfung): jede Sitzung gehört zu einer registrierten Umgebung (sonst wäre ihre Freigabe nicht prüfbar)
      sessionsWithoutEnvironment: one('SELECT COUNT(*) AS n FROM ha_sitzungen WHERE umgebung NOT IN (SELECT id FROM ha_umgebungen)'),
      // Gegenprüfung K2 (Identität): Zusammenführungen ohne Selbstverweis, Kreis oder Kette
      mergeAnomalies: (() => { const m = new Map(this.all('SELECT key, ziel FROM ha_zusammenfuehrung').map((r) => [r.key, r.ziel])); return [...m].filter(([k, z]) => k === z || m.has(z)).length; })(),
    };
    return { ok: mem.ok && integ.ok && !ha.handsWithoutMemory && !ha.partialsWithoutSession && !ha.sessionsWithoutRecording && !ha.sessionsWithoutEnvironment && !ha.mergeAnomalies, memory: { ok: mem.ok, errors: (mem.errors || []).slice(0, 20) }, integrity: integ, archive: ha };
  }

  /**
   * Geprüfte Sicherung der gesamten Archivdatei in einen Ordner: Sicherung_Handarchiv_<Datum>_<Inhalt>.sqlite. VACUUM INTO (enthält
   * auch die WAL-Inhalte), quick_check, Zeilenzahl jeder Tabelle gegen das Original, fsync, atomares Umbenennen. Nie überschreiben.
   */
  async backup(dir, inhalt = 'Vollsicherung', { format = ARCHIVE_FORMAT } = {}) {
    mkdirSync(dir, { recursive: true });
    const stamp = new Date(this.now()).toISOString().replace(/[:]/g, '-').replace(/\..*$/, '').replace('T', '_');
    const base = `Sicherung_Handarchiv_${stamp}_${String(inhalt).replace(/[^A-Za-z0-9ÄÖÜäöüß-]+/g, '-').slice(0, 40)}`;
    // Nie überschreiben: gleiche Bezeichnung in derselben Sekunde (z. B. Migration direkt nach einer Wiederherstellung) ⇒ Zählsuffix
    return this.write(() => {
      // Zielname erst unter der Schreibsperre wählen: zwei gleichzeitige Sicherungen bekommen nie denselben Namen
      let target = join(dir, `${base}.sqlite`);
      for (let i = 2; existsSync(target); i++) { if (i > 99) throw new Error('Sicherungsdatei existiert bereits'); target = join(dir, `${base}_${i}.sqlite`); }
      const name = basename(target);
      const tmp = `${target}.${process.pid}.tmp`;
      try {
        const src = new DatabaseSync(this.file);
        try { src.exec('PRAGMA busy_timeout = 60000'); src.prepare('VACUUM INTO ?').run(tmp); } finally { src.close(); }
        const counts = checkCopy(tmp, this.db, [format]);
        const fd = openSync(tmp, 'r+'); try { fsyncSync(fd); } finally { closeSync(fd); }
        renameRetry(tmp, target); // frisch geschriebene Datei kann unter Windows kurz gesperrt sein
        this._log('sicherung', { datei: name, tabellen: Object.keys(counts).length });
        return { file: target, name, bytes: statSync(target).size, counts };
      } catch (e) { try { rmSync(tmp, RM_RETRY); } catch { /* bleibt liegen, wird nie als Sicherung gezählt */ } throw lockError(e, 'Sicherungsdatei ist von einem anderen Programm gesperrt – bitte später erneut versuchen'); }
    });
  }

  async close() { await this.memory.close(); }
}

/** Kopie prüfen: quick_check, Archivformat, Zeilenzahl je Tabelle wie im Original (ref = offene Verbindung) bzw. Rückgabe der Zahlen. */
export function checkCopy(file, ref = null, formate = ARCHIVE_FORMATS) {
  const chk = new DatabaseSync(file, { readOnly: true });
  try {
    const qc = chk.prepare('PRAGMA quick_check').all().map((r) => Object.values(r)[0]);
    if (qc.length !== 1 || qc[0] !== 'ok') throw new Error(`Sicherung beschädigt: ${qc.slice(0, 3).join('; ')}`);
    const f = chk.prepare("SELECT v FROM ha_meta WHERE k = 'format'").get();
    if (!f || !formate.includes(JSON.parse(f.v))) throw new Error('Datei ist keine Sicherung des Handarchivs (oder in einem nicht unterstützten Format)');
    const tables = chk.prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all().map((r) => r.name);
    const counts = {};
    for (const t of tables) {
      counts[t] = Number(chk.prepare(`SELECT COUNT(*) AS n FROM "${t}"`).get().n);
      if (ref) { const b = Number(ref.prepare(`SELECT COUNT(*) AS n FROM "${t}"`).get().n); if (counts[t] !== b) throw new Error(`Sicherung unvollständig (Tabelle ${t}: ${counts[t]}/${b} Zeilen)`); }
    }
    return counts;
  } finally { chk.close(); }
}

/**
 * Wiederherstellung (Archiv muss geschlossen sein): Sicherung prüfen, aktuellen Stand vorher selbst sichern
 * (Sicherung_Handarchiv_<Datum>_vor-Wiederherstellung.sqlite im Sicherungsordner), dann Datei atomar ersetzen.
 */
export async function restoreArchive(backupFile, archiveFile, safetyDir) {
  const counts = checkCopy(backupFile);
  let safety = null;
  if (existsSync(archiveFile)) {
    const a = await Archive.open(archiveFile, { sicherungen: safetyDir });
    try { safety = await a.backup(safetyDir, 'vor-Wiederherstellung'); } finally { await a.close(); }
  }
  const tmp = `${archiveFile}.wiederherstellung.tmp`;
  try {
    renameRetry(backupFile, tmp, { rename: copyFileSync }); // Kopie mit denselben Wiederholungen wie das Umbenennen
    checkCopy(tmp);
    const fd = openSync(tmp, 'r+'); try { fsyncSync(fd); } finally { closeSync(fd); }
    for (const s of ['-wal', '-shm']) rmSync(archiveFile + s, RM_RETRY);
    renameRetry(tmp, archiveFile);
  } catch (e) {
    try { rmSync(tmp, RM_RETRY); } catch { /* Rest */ }
    throw lockError(e, `Archiv oder Sicherung ist von einem anderen Programm geöffnet oder gesperrt – das Archiv ist unverändert${safety ? `, vorheriger Stand zusätzlich gesichert: ${safety.file}` : ''}. Andere Programme schließen und erneut versuchen`);
  }
  const a = await Archive.open(archiveFile, { sicherungen: safetyDir }); // Sicherung älteren Formats ⇒ Migration mit eigener Sicherung
  try { const v = await a.verify(); return { ok: v.ok, counts, safety: safety && safety.file, verify: v }; } finally { await a.close(); }
}
