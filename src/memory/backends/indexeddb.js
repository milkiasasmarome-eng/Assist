// IndexedDB-Speicher für den Browser (GitHub Pages, lokal im jeweiligen Browserprofil).
// In Node-Tests mit fake-indexeddb geprüft. idbFactory kann injiziert werden.

const STORES = ['meta', 'hands', 'handPlayers', 'profiles', 'hypotheses', 'log'];

function req(r) {
  return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
function done(tx) {
  return new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error('Transaktion abgebrochen')); });
}

export class IndexedDbBackend {
  constructor(name = 'poker-adaptive-intelligence', idbFactory = globalThis.indexedDB, keyRange = globalThis.IDBKeyRange) {
    this.kind = 'indexeddb'; this.name = name; this.idb = idbFactory; this.KR = keyRange;
  }
  /**
   * Exklusiver Schreibabschnitt: Web Locks API (über alle Tabs derselben Herkunft), sonst Warteschlange in diesem Tab.
   * Sperrname je Datenbank.
   */
  withWriteLock(fn) {
    const locks = globalThis.navigator && globalThis.navigator.locks;
    if (locks && typeof locks.request === 'function') return locks.request(`pai-memory:${this.name}`, { mode: 'exclusive' }, () => fn());
    const p = (this._lock || Promise.resolve()).then(fn, fn);
    this._lock = p.catch(() => {});
    return p;
  }
  async init() {
    if (!this.idb) throw new Error('IndexedDB nicht verfügbar');
    const open = this.idb.open(this.name, 1);
    open.onupgradeneeded = () => {
      const db = open.result;
      db.createObjectStore('meta', { keyPath: 'k' });
      const h = db.createObjectStore('hands', { keyPath: 'id' });
      h.createIndex('ts', 'ts');
      const hp = db.createObjectStore('handPlayers', { keyPath: ['player', 'handId'] });
      hp.createIndex('player_ts', ['player', 'ts']);
      hp.createIndex('handId', 'handId');
      db.createObjectStore('profiles', { keyPath: 'key' });
      const hy = db.createObjectStore('hypotheses', { keyPath: 'id' });
      hy.createIndex('player', 'player');
      db.createObjectStore('log', { autoIncrement: true });
    };
    this.db = await req(open);
    return this;
  }
  _tx(stores, mode = 'readonly') { return this.db.transaction(stores, mode); }
  async getMeta(k) { const r = await req(this._tx(['meta']).objectStore('meta').get(k)); return r ? r.v : undefined; }
  async setMeta(k, v) { const tx = this._tx(['meta'], 'readwrite'); tx.objectStore('meta').put({ k, v }); await done(tx); }
  async putHands(recs) {
    const tx = this._tx(['hands', 'handPlayers'], 'readwrite');
    const H = tx.objectStore('hands'), P = tx.objectStore('handPlayers');
    for (const r of recs) {
      H.put({ id: r.id, ts: r.ts, hash: r.hash, json: r.json });
      for (const player of r.players) P.put({ player, handId: r.id, ts: r.ts });
    }
    await done(tx);
  }
  async replaceHand(r) {
    const tx = this._tx(['hands', 'handPlayers'], 'readwrite');
    const P = tx.objectStore('handPlayers');
    const keys = await req(P.index('handId').getAllKeys(r.id));
    for (const k of keys) P.delete(k);
    tx.objectStore('hands').put({ id: r.id, ts: r.ts, hash: r.hash, json: r.json });
    for (const player of r.players) P.put({ player, handId: r.id, ts: r.ts });
    await done(tx);
  }
  async hasHand(id) { return (await req(this._tx(['hands']).objectStore('hands').count(id))) > 0; }
  async getHand(id) { return (await req(this._tx(['hands']).objectStore('hands').get(id))) || null; }
  async handIdsOf(key) {
    const range = IDBKeyRangeFor(this.KR, [key, -Infinity], [key, Infinity]);
    const rows = await req(this._tx(['handPlayers']).objectStore('handPlayers').index('player_ts').getAll(range));
    return rows.sort((a, b) => a.ts - b.ts || (a.handId < b.handId ? -1 : 1)).map((r) => r.handId);
  }
  async allHandIds() {
    const rows = await req(this._tx(['hands']).objectStore('hands').getAll());
    return rows.sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : 1)).map((r) => r.id);
  }
  async countHands() { return req(this._tx(['hands']).objectStore('hands').count()); }
  async deleteHand(id) {
    const tx = this._tx(['hands', 'handPlayers'], 'readwrite');
    const P = tx.objectStore('handPlayers');
    const keys = await req(P.index('handId').getAllKeys(id));
    for (const k of keys) P.delete(k);
    tx.objectStore('hands').delete(id);
    await done(tx);
  }
  async putProfiles(list) { const tx = this._tx(['profiles'], 'readwrite'); const s = tx.objectStore('profiles'); for (const p of list) s.put(p); await done(tx); }
  async getProfile(key) { return (await req(this._tx(['profiles']).objectStore('profiles').get(key))) || null; }
  async allProfiles() { return req(this._tx(['profiles']).objectStore('profiles').getAll()); }
  async deleteProfile(key) { const tx = this._tx(['profiles'], 'readwrite'); tx.objectStore('profiles').delete(key); await done(tx); }
  async putHypotheses(list) { const tx = this._tx(['hypotheses'], 'readwrite'); const s = tx.objectStore('hypotheses'); for (const h of list) s.put(h); await done(tx); }
  async hypothesesOf(key) { return req(this._tx(['hypotheses']).objectStore('hypotheses').index('player').getAll(key)); }
  async allHypotheses() { return req(this._tx(['hypotheses']).objectStore('hypotheses').getAll()); }
  async deleteHypothesis(id) { const tx = this._tx(['hypotheses'], 'readwrite'); tx.objectStore('hypotheses').delete(id); await done(tx); }
  async appendLog(e) { const tx = this._tx(['log'], 'readwrite'); tx.objectStore('log').add(e); await done(tx); }
  async getLog(limit = 100) { const all = await req(this._tx(['log']).objectStore('log').getAll()); return all.slice(-limit); }
  async clear() { const tx = this._tx(STORES, 'readwrite'); for (const s of STORES) tx.objectStore(s).clear(); await done(tx); }
  async close() { if (this.db) { this.db.close(); this.db = null; } }
}

function IDBKeyRangeFor(KR, lo, hi) {
  if (!KR) throw new Error('IDBKeyRange nicht verfügbar');
  return KR.bound(lo, hi);
}
