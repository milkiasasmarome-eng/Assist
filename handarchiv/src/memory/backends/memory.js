// Speicher im Arbeitsspeicher (Tests, Rückfallebene). Gleiche Schnittstelle wie SQLite und IndexedDB.

export class MemoryBackend {
  constructor() { this.kind = 'memory'; this.volatile = true; this.clearSync(); } // volatile: nur Arbeitsspeicher, Migration ohne Dateisicherung zulässig
  clearSync() {
    this.meta = new Map(); this.hands = new Map(); this.byPlayer = new Map();
    this.profiles = new Map(); this.hyps = new Map(); this.log = [];
  }
  async init() { return this; }
  /** Exklusiver Schreibabschnitt für alle Instanzen auf diesem Speicher-Objekt. */
  withWriteLock(fn) {
    const p = (this._lock || Promise.resolve()).then(fn, fn);
    this._lock = p.catch(() => {});
    return p;
  }
  async getMeta(k) { return this.meta.has(k) ? structuredClone(this.meta.get(k)) : undefined; }
  async setMeta(k, v) { this.meta.set(k, structuredClone(v)); }
  async putHands(recs) {
    for (const r of recs) {
      this.hands.set(r.id, { id: r.id, ts: r.ts, hash: r.hash, json: r.json });
      for (const key of r.players) {
        let s = this.byPlayer.get(key);
        if (!s) this.byPlayer.set(key, (s = new Map()));
        s.set(r.id, r.ts);
      }
    }
  }
  async replaceHand(r) {
    const old = this.hands.get(r.id);
    if (old) for (const s of this.byPlayer.values()) s.delete(r.id);
    await this.putHands([r]);
  }
  async hasHand(id) { return this.hands.has(id); }
  async getHand(id) { const h = this.hands.get(id); return h ? { ...h } : null; }
  async handIdsOf(key) {
    const s = this.byPlayer.get(key);
    return s ? [...s.entries()].sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)).map((x) => x[0]) : [];
  }
  async allHandIds() { return [...this.hands.values()].sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : 1)).map((h) => h.id); }
  async countHands() { return this.hands.size; }
  async deleteHand(id) { this.hands.delete(id); for (const s of this.byPlayer.values()) s.delete(id); }
  async putProfiles(list) { for (const p of list) this.profiles.set(p.key, structuredClone(p)); }
  async getProfile(key) { const p = this.profiles.get(key); return p ? structuredClone(p) : null; }
  async allProfiles() { return [...this.profiles.values()].map((p) => structuredClone(p)); }
  async deleteProfile(key) { this.profiles.delete(key); }
  async putHypotheses(list) { for (const h of list) this.hyps.set(h.id, structuredClone(h)); }
  async hypothesesOf(key) { return [...this.hyps.values()].filter((h) => h.player === key).map((h) => structuredClone(h)); }
  async allHypotheses() { return [...this.hyps.values()].map((h) => structuredClone(h)); }
  async deleteHypothesis(id) { this.hyps.delete(id); }
  async appendLog(e) { this.log.push(structuredClone(e)); }
  async getLog(limit = 100) { return this.log.slice(-limit); }
  async clear() { this.clearSync(); }
  async close() {}
}
