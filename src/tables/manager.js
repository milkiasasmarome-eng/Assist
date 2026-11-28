// Modul 09 – Mehrtischverwaltung (Kern). Technische Obergrenze 4 Tische, unabhängig von jeder Konfiguration. Freigegeben ist
// standardmäßig nur Stufe 1 (ein Tisch); höhere Stufen erst nach bestandener Abnahme der vorherigen Stufe und ausdrücklicher
// Nutzerfreigabe (Auftrag 5.0 §15/§20). Je Tisch: eigene ID, eigenes Layoutprofil, eigener Zustand, eigene begrenzte Warteschlange,
// eigene Fehlerbehandlung; ein Fehler an einem Tisch berührt die anderen nicht. Veraltete Einträge werden ungültig.
export const HARD_MAX_TABLES = 4;
export const STAGE_DEFAULT = 1;

export class TableLimitError extends Error { constructor(m) { super(m); this.name = 'TableLimitError'; this.code = 'TABLE_LIMIT'; } }

export class TableManager {
  constructor({ stage = STAGE_DEFAULT, approvedStages = [1], queueMax = 20, staleMs = 15000, now = () => Date.now() } = {}) {
    // Stufe nur wirksam, wenn sie und alle darunter freigegeben sind; nie über der technischen Grenze
    let s = 1;
    while (s < Math.min(stage, HARD_MAX_TABLES) && approvedStages.includes(s + 1) && approvedStages.includes(s)) s++;
    this.limit = s;
    this.queueMax = queueMax; this.staleMs = staleMs; this.now = now;
    this.tables = new Map();
  }

  /** Tisch anmelden. Bei mehr sichtbaren Tischen wählt der Nutzer, welche verarbeitet werden – über die Grenze hinaus wird abgelehnt. */
  open(id, { layoutId, source }) {
    if (typeof id !== 'string' || !id) throw new Error('Tisch-ID erforderlich');
    if (this.tables.has(id)) throw new Error(`Tisch ${id} ist bereits angemeldet`);
    if (this.tables.size >= this.limit) throw new TableLimitError(`Höchstens ${this.limit} Tisch(e) in der freigegebenen Stufe (technische Grenze ${HARD_MAX_TABLES})`);
    const t = { id, layoutId: String(layoutId || ''), source: String(source || ''), state: null, queue: [], dropped: 0, errors: 0, lastError: null, status: 'bereit', updated: this.now() };
    this.tables.set(id, t);
    return t;
  }

  close(id) { return this.tables.delete(id); }

  /** Eingang je Tisch; volle Warteschlange verwirft das älteste Element (gezählt), nie Elemente anderer Tische. */
  enqueue(id, item) {
    const t = this.tables.get(id);
    if (!t) throw new Error(`Unbekannter Tisch ${id}`);
    t.queue.push({ item, at: this.now() });
    while (t.queue.length > this.queueMax) { t.queue.shift(); t.dropped++; }
  }

  /** Verarbeitet je Tisch höchstens `batch` Elemente mit fn(state, item, table) → neuer Zustand; Fehler bleiben beim Tisch. */
  process(fn, batch = 5) {
    for (const t of this.tables.values()) {
      for (let k = 0; k < batch && t.queue.length; k++) {
        const { item, at } = t.queue.shift();
        if (this.now() - at > this.staleMs) { t.dropped++; continue; } // veraltet ⇒ nicht mehr verarbeiten
        try { t.state = fn(t.state, item, t); t.status = 'aktiv'; t.updated = this.now(); }
        catch (e) { t.errors++; t.lastError = e.message; t.status = 'Fehler'; }
      }
    }
  }

  /** Zustände mit Veraltungsmarke; veraltete Zustände sind ausdrücklich ungültig. */
  snapshot() {
    return [...this.tables.values()].map((t) => ({ id: t.id, layoutId: t.layoutId, source: t.source, status: this.now() - t.updated > this.staleMs ? 'veraltet' : t.status, valid: this.now() - t.updated <= this.staleMs && t.status !== 'Fehler', state: t.state, dropped: t.dropped, errors: t.errors, lastError: t.lastError }));
  }
}
