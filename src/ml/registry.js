// Modellregister (pai.mlregistry/1): Versionen mit Modellart, Hyperparametern, Datensatz-Hash, Kennzahlen,
// Status (candidate/active/archived) und SHA-256-Prüfsumme der Gewichte.
// Regeln:
//  - Ein Kandidat wird nur aktiv, wenn seine Vergleichstests bestanden sind (acceptance.passed) und sich der Vergleich
//    auf das derzeit aktive Modell bezog (acceptance.reference). Ausnahme: das Basismodell (baseline), wenn noch
//    kein Modell aktiv ist.
//  - Vor jeder Übernahme und Rückkehr wird die Prüfsumme der Gewichte geprüft.
//  - rollback() kehrt zur zuletzt aktiven, validierten und unbeschädigten früheren Version zurück.
//  - Ohne (ladbares) aktives Modell bleibt alles nutzbar: der Predictor fällt auf das Bayes-Basismodell zurück.
// Speicher über eine kleine Schnittstelle {read, write, list}: createMemoryStore() (Browser/Tests) oder
// createFileStore(dir) (Node, Verzeichnis models/).

import { hashJSON } from './util.js';
import { modelFromJSON, MODEL_LABELS, compatibilityIssues } from './models/index.js';
import { D as FEATURES_D } from './features.js';

export const ML_MODULE_VERSION = '0.2.0';
export const REGISTRY_FORMAT = 'pai.mlregistry/1';
export const MODEL_FILE_FORMAT = 'pai.mlmodel/1';
const INDEX = 'registry.json';

/** Speicher im Arbeitsspeicher (auch im Browser). */
export function createMemoryStore(initial = {}) {
  const m = new Map(Object.entries(initial));
  return {
    kind: 'memory',
    async read(name) { return m.has(name) ? m.get(name) : null; },
    async write(name, text) { m.set(name, text); },
    async list() { return [...m.keys()].sort(); },
    _map: m,
  };
}

/** Dateispeicher (nur Node): ein Verzeichnis, atomares Schreiben über temporäre Datei und Umbenennen. */
export function createFileStore(dir) {
  let fsP = null;
  const fs = () => (fsP ||= import('node:fs/promises'));
  const path = (name) => {
    if (!/^[A-Za-z0-9._-]+$/.test(name)) throw new Error(`Unzulässiger Dateiname ${name}`);
    return `${dir.replace(/\/$/, '')}/${name}`;
  };
  return {
    kind: 'file', dir,
    async read(name) { try { return await (await fs()).readFile(path(name), 'utf8'); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } },
    async write(name, text) {
      const f = await fs();
      await f.mkdir(dir, { recursive: true });
      const tmp = `${path(name)}.tmp`;
      await f.writeFile(tmp, text);
      await f.rename(tmp, path(name));
    },
    async list() { const f = await fs(); try { return (await f.readdir(dir)).sort(); } catch { return []; } },
  };
}

export class ModelRegistry {
  constructor(store, index, o = {}) {
    this.store = store; this.index = index; this.now = o.now || (() => new Date().toISOString());
    this.activeModel = null; this.loadError = null;
  }

  static async open(store, o = {}) {
    const text = await store.read(INDEX);
    let index;
    if (text === null) index = { format: REGISTRY_FORMAT, module: 'F', moduleVersion: ML_MODULE_VERSION, seq: 0, active: null, activeHistory: [], entries: [], log: [] };
    else {
      index = JSON.parse(text);
      if (index.format !== REGISTRY_FORMAT) throw new Error(`Unbekanntes Registerformat ${index.format}`);
    }
    return new ModelRegistry(store, index, o);
  }

  get entries() { return this.index.entries; }
  get(id) { return this.index.entries.find((e) => e.id === id) || null; }
  activeEntry() { return this.index.active ? this.get(this.index.active) : null; }

  _event(e, status, note) {
    const at = this.now();
    e.history.push({ at, status, note: note || null });
    this.index.log.push({ at, id: e.id, status, note: note || null });
  }
  async _save() { this.index.updated = this.now(); await this.store.write(INDEX, JSON.stringify(this.index, null, 1)); }

  /**
   * Registriert ein Modell als Kandidat und speichert seine Gewichte.
   * @param {object} model
   * @param {{hyper?:object, datasetHash?:string, metrics?:object, acceptance?:object, baseline?:boolean, trainMs?:number, selection?:object, notes?:string, storeWeights?:boolean}} meta
   */
  async register(model, meta = {}) {
    const seq = ++this.index.seq;
    const id = `${model.kind}-v${seq}`;
    const payload = { format: MODEL_FILE_FORMAT, id, ...model.toJSON() };
    const text = JSON.stringify(payload);
    const checksum = await hashJSON(payload);
    const store = meta.storeWeights !== false;
    const file = store ? `${id}.json` : null;
    if (store) await this.store.write(file, text);
    const e = {
      id, version: seq, moduleVersion: ML_MODULE_VERSION, kind: model.kind, label: MODEL_LABELS[model.kind] || model.kind,
      hyper: meta.hyper ?? model.hyper ?? null, temperature: model.T ?? 1, datasetHash: meta.datasetHash ?? null, specHash: await hashJSON(model.spec || null),
      metrics: meta.metrics ?? null, acceptance: meta.acceptance ?? null, baseline: !!meta.baseline, trainMs: meta.trainMs ?? null,
      selection: meta.selection ?? null, notes: meta.notes ?? null,
      params: typeof model.paramCount === 'function' ? model.paramCount() : null, bytes: text.length,
      status: 'candidate', validated: false, checksum, file, weightsStored: store, createdAt: this.now(), history: [],
    };
    this._event(e, 'candidate', store ? 'registriert' : 'registriert (ohne Gewichte, nicht übernehmbar)');
    this.index.entries.push(e);
    await this._save();
    return e;
  }

  /** Lädt die Gewichte einer Version und prüft die Prüfsumme. Wirft bei Fehlen oder Abweichung. */
  async loadModel(id) {
    const e = this.get(id);
    if (!e) throw new Error(`Version ${id} unbekannt`);
    if (!e.file) throw new Error(`Gewichte von ${id} wurden nicht gespeichert`);
    const text = await this.store.read(e.file);
    if (text === null) throw new Error(`Gewichte von ${id} fehlen (${e.file})`);
    let json;
    try { json = JSON.parse(text); } catch { throw new Error(`Gewichte von ${id} sind kein gültiges JSON`); }
    const sum = await hashJSON(json);
    if (sum !== e.checksum) throw new Error(`Prüfsumme von ${id} weicht ab (beschädigt oder verändert)`);
    if (json.kind !== e.kind) throw new Error(`Modellart von ${id} passt nicht zum Register`);
    // Prüfbefund C M-1: nicht zum Merkmalscode passende Modelle werden nicht still verwendet (⇒ loadError, Rückfall)
    const issues = compatibilityIssues(json, FEATURES_D);
    if (issues.length) throw new Error(`Modell ${id} passt nicht zum Merkmalscode: ${issues.slice(0, 3).join('; ')}`);
    return modelFromJSON(json);
  }

  /**
   * Übernimmt einen Kandidaten als aktives Modell – nur mit bestandenen Vergleichstests gegen das derzeit aktive Modell.
   * @returns {Promise<object>} Eintrag
   */
  async promote(id, { note } = {}) {
    const e = this.get(id);
    if (!e) throw new Error(`Version ${id} unbekannt`);
    if (e.status === 'active') return e;
    if (e.rolledBack) throw new Error(`Übernahme von ${id} abgelehnt: Version wurde zurückgenommen, erneute Prüfung nötig`);
    const cur = this.activeEntry();
    if (e.baseline && !cur) {
      // Basismodell ohne Vorgänger: zulässig
    } else {
      if (!e.acceptance || e.acceptance.passed !== true) throw new Error(`Übernahme von ${id} abgelehnt: Vergleichstests nicht bestanden`);
      const ref = e.acceptance.reference ?? null;
      if (ref !== (cur ? cur.id : null)) throw new Error(`Übernahme von ${id} abgelehnt: Vergleich bezog sich auf ${ref}, aktiv ist ${cur ? cur.id : 'keins'}`);
    }
    await this.loadModel(id); // Prüfsumme
    if (cur) { cur.status = 'archived'; this._event(cur, 'archived', `ersetzt durch ${id}`); }
    e.status = 'active'; e.validated = true;
    this._event(e, 'active', note || (e.baseline && !cur ? 'Basismodell' : `ersetzt ${cur ? cur.id : '–'}`));
    this.index.active = id;
    this.index.activeHistory.push(id);
    await this._save();
    return e;
  }

  /** Rückkehr zur zuletzt aktiven, validierten, unbeschädigten früheren Version. */
  async rollback({ note } = {}) {
    const cur = this.activeEntry();
    if (!cur) throw new Error('Rollback nicht möglich: kein aktives Modell');
    const hist = this.index.activeHistory;
    const skipped = [];
    for (let i = hist.length - 1; i >= 0; i--) {
      const id = hist[i];
      if (id === cur.id) continue;
      const e = this.get(id);
      if (!e || !e.validated || e.rolledBack) continue; // zurückgenommene Versionen nie wieder aktivieren (F-3)
      try { await this.loadModel(id); } catch (err) { skipped.push({ id, error: err.message }); continue; }
      cur.status = 'archived'; cur.rolledBack = true;
      this._event(cur, 'archived', `Rollback auf ${id}${note ? `: ${note}` : ''}`);
      e.status = 'active';
      this._event(e, 'active', `Rollback von ${cur.id}`);
      this.index.active = id;
      hist.push(id);
      await this._save();
      this.activeModel = null;
      return { from: cur.id, to: id, skipped };
    }
    throw new Error(`Rollback nicht möglich: keine frühere validierte Version${skipped.length ? ` (beschädigt: ${skipped.map((s) => s.id).join(', ')})` : ''}`);
  }

  /** Lädt das aktive Modell (Prüfsumme). Bei Fehlern: null und loadError, damit der Predictor zurückfallen kann. */
  async loadActive() {
    this.activeModel = null; this.loadError = null;
    const e = this.activeEntry();
    if (!e) return null;
    try { this.activeModel = await this.loadModel(e.id); } catch (err) { this.loadError = err.message; }
    return this.activeModel;
  }

  /** Prüft die Prüfsummen aller Versionen. */
  async verify() {
    const out = [];
    for (const e of this.index.entries) {
      try { await this.loadModel(e.id); out.push({ id: e.id, ok: true }); } catch (err) { out.push({ id: e.id, ok: false, error: err.message }); }
    }
    return out;
  }
}
