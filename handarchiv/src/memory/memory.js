// Permanentes Gegnergedächtnis (Modul D) über einem austauschbaren Speicher (Modul I).
// Grundsatz: Rohdaten (geprüfte Hände ohne Oracle) sind die Quelle der Wahrheit, Profile sind abgeleitet.

import { validateHand, publicView, knownFieldsOnly } from '../data/hand.js';
import { extractHand, STAT_KEYS } from './extract.js';
import { newProfile, applyObservation, viewProfile, DEFAULTS, PROFILE_VERSION } from './profile.js';
import { canonical, sha256 } from '../core/hash.js';
import { SCHEMA, VERSION } from '../core/version.js';
import { MIGRATIONS } from './migrate.js';
import { dedupKeys, indexKeysOf, classify } from './dedup.js';

/** Eigener Spieler (hand.hero) geht nie in die Populationswerte ein (0.6.0, Befund B6); sein Profil ist als self gekennzeichnet. */
const popCounts = (h, o) => h.hero == null || h.hero !== o.seat;

export const TOMBSTONE = 'deleted-';
const REVIEW_MAX = 2000, REVIEW_BYTES = 3.5 * 1048576; // Grenzen der Prüfliste (setMeta ≤ 4 MiB über IPC)
/**
 * Größe des Profil-Zwischenspeichers (Anzahl Profile). Bis 0.4.0 unbegrenzt: Bei 1 Mio. Händen und 4.800 Spielern hielt er alle
 * Profile (≈ 1 GB Heap) zusätzlich zu den Arbeitskopien einer Lieferung (Ursache des Spitzen-RSS, DATENBANK_BERICHT_0.5.md).
 * Der Zwischenspeicher beschleunigt nur; fehlende Profile werden aus dem Speicher gelesen (gleiches Ergebnis, Test V5-R1).
 */
export const CACHE_LIMIT = 1000;

/** Map mit Obergrenze: Lesen und Schreiben machen einen Eintrag zum jüngsten; über der Grenze fällt der älteste heraus. */
export class ProfileCache extends Map {
  constructor(limit = CACHE_LIMIT, entries) { super(); this.limit = limit; if (entries) for (const [k, v] of entries) this.set(k, v); }
  get(k) {
    if (!super.has(k)) return undefined;
    const v = super.get(k);
    super.delete(k); super.set(k, v);
    return v;
  }
  set(k, v) {
    super.delete(k); super.set(k, v);
    while (this.size > this.limit) super.delete(this.keys().next().value);
    return this;
  }
}

export class OpponentMemory {
  /**
   * @param {object} backend  MemoryBackend | SqliteBackend | IndexedDbBackend
   * @param {{cfg?:object, onBeforeMigration?:(backup:object)=>Promise<void>|void, migrations?:object[], cacheLimit?:number}} [o]
   */
  static async open(backend, o = {}) {
    const m = new OpponentMemory(backend, o);
    await backend.init();
    m.migrations = o.migrations || MIGRATIONS;
    m.cache = m._newCache();
    m.population = {};
    m.generation = -1;
    // Migration unter der Schreibsperre: zwei gleichzeitig öffnende Instanzen migrieren nicht doppelt (Prüfrunde 3)
    await m._write(() => m._migrate(o.onBeforeMigration, m.migrations));
    m.population = (await backend.getMeta('population')) || {};
    m.generation = (await backend.getMeta('generation')) ?? 0;
    if (await backend.getMeta('needsRebuild')) await m._write(async () => { await m._rebuild(); await backend.setMeta('needsRebuild', false); });
    const pend = await backend.getMeta('pendingDelete');
    if (pend) await m._write(() => m._deletePlayer(pend.key, { mode: pend.mode })); // unterbrochene Löschung abschließen (P2-N4)
    return m;
  }

  /**
   * Schreibender Abschnitt (Prüfbefund P2-H1): exklusiv über die Sperre des Speichers (eine Instanz: Warteschlange;
   * SQLite: BEGIN IMMEDIATE über den ganzen Abschnitt; Browser: Web Locks API). Zu Beginn wird geprüft, ob eine andere
   * Instanz inzwischen geschrieben hat (Zähler "generation" in meta); dann werden Cache und Populationswerte neu geladen.
   */
  async _write(fn) {
    const lock = this.b.withWriteLock ? (f) => this.b.withWriteLock(f) : (f) => f();
    const run = async () => {
      try {
        return await lock(async () => {
          await this._sync();
          const out = await fn();
          this.generation = (this.generation || 0) + 1;
          await this.b.setMeta('generation', this.generation);
          return out;
        });
      } catch (e) {
        // Nach einem Fehler (SQLite: ROLLBACK; andere Speicher: evtl. Teilschreibungen) den eigenen Cache verwerfen und
        // den Zähler erhöhen, damit auch andere Instanzen neu laden (Prüfrunde 3, Gedächtnis-Befunde).
        this.cache = this._newCache();
        this.generation = -1;
        try { await lock(async () => { const g = (await this.b.getMeta('generation')) ?? 0; await this.b.setMeta('generation', g + 1); }); } catch { /* Speicher nicht erreichbar */ }
        throw e;
      }
    };
    const p = (this._queue || Promise.resolve()).then(run, run);
    this._queue = p.catch(() => {});
    return p;
  }

  /** Lesender Abschnitt mit konsistentem Stand (keine gleichzeitigen Schreibvorgänge), ohne Zählererhöhung. */
  async _read(fn) {
    const lock = this.b.withWriteLock ? (f) => this.b.withWriteLock(f) : (f) => f();
    const run = () => lock(async () => { await this._sync(); return fn(); });
    const p = (this._queue || Promise.resolve()).then(run, run);
    this._queue = p.catch(() => {});
    return p;
  }

  /** Alle Daten dieses Speichers löschen (unter der Sperre; Speicherversion bleibt gesetzt). */
  async clearAll() {
    return this._write(async () => {
      await this.b.clear();
      await this.b.setMeta('storeVersion', SCHEMA.store);
      this.cache = this._newCache();
      this.population = {};
    });
  }

  /** Cache verwerfen, wenn eine andere Instanz auf denselben Speicher geschrieben hat. */
  async _sync() {
    const g = (await this.b.getMeta('generation')) ?? 0;
    if (g !== this.generation) {
      this.cache = this._newCache();
      this.population = (await this.b.getMeta('population')) || {};
      this.generation = g;
    }
  }

  constructor(backend, o) {
    this.b = backend;
    this.cfg = { ...DEFAULTS, ...(o.cfg || {}) };
    // Profil-Zwischenspeicher begrenzt (0.5.0, Ressourcen bei 8 GB): Standard CACHE_LIMIT Profile, zuletzt benutzte bleiben
    this.cacheLimit = o.cacheLimit ?? CACHE_LIMIT;
    if (!(this.cacheLimit === Infinity || (Number.isInteger(this.cacheLimit) && this.cacheLimit >= 1))) throw new RangeError('cacheLimit: ganze Zahl ≥ 1 oder Infinity');
    this.corrupt = new Set(); // IDs beschädigter Rohdatensätze, die beim Lesen übersprungen wurden
  }

  _newCache(entries) { return new ProfileCache(this.cacheLimit, entries); }

  async _migrate(onBefore, migrations) {
    let v = await this.b.getMeta('storeVersion');
    if (v === undefined) {
      if ((await this.b.countHands()) === 0) { await this.b.setMeta('storeVersion', SCHEMA.store); return; }
      v = 0;
    }
    const target = Math.max(SCHEMA.store, ...migrations.map((x) => x.to));
    if (v > target) throw new Error(`Speicherversion ${v} ist neuer als diese Software (${target})`);
    if (v >= target) return;
    // AGENTS.md Punkt 6 / Prüfbericht D, M-3: Sicherung vor jeder Formatmigration ist Pflicht – Rückruf (Browser: Download) oder,
    // ohne Rückruf, geprüfte Dateikopie des Backends (SQLite); ohne beides wird nicht migriert
    // (0.6.0, D5: die Desktop-Oberfläche legt im Rückruf zusätzlich eine dauerhafte Dateikopie im Nutzerdatenordner an)
    if (onBefore) await onBefore(await this._exportBackup({ raw: true }), { storeVersion: v, backend: this.b });
    else if (typeof this.b._backupFile === 'function') this.lastMigrationBackup = await this.b._backupFile(`store-v${v}`);
    else if (!this.b.volatile) throw new Error(`Migration von Speicherversion ${v} ohne Sicherung verweigert (onBeforeMigration fehlt)`);
    while (v < target) {
      const step = migrations.find((x) => x.from === v);
      if (!step) throw new Error(`Keine Migration von Version ${v}`);
      await step.up(this.b);
      v = step.to;
      await this.b.setMeta('storeVersion', v);
      await this.b.appendLog({ ts: Date.now(), kind: 'migration', to: v });
    }
  }

  /**
   * Nimmt Hände auf: prüfen, Oracle entfernen, Dubletten erkennen, Profile fortschreiben.
   * Reihenfolge innerhalb und zwischen Lieferungen: (Zeitstempel, ID). Kommt eine Hand vor der zuletzt
   * angewandten Hand eines Spielers, wird dessen Profil chronologisch neu berechnet.
   * @returns {Promise<{added:number, duplicates:number, conflicts:{id:string}[], rejected:{id:any,error:string}[], rebuilt:string[]}>}
   */
  async ingest(hands, o = {}) {
    const r = await this._ingestParts(hands, o);
    if (r.review.length) await this._write(() => this._queueReview(r.review));
    for (const x of r.review) delete x.hand; // die Rückgabe nennt nur Kennung und Grund
    return r;
  }

  async _sameExceptProvenance(h, id, inBatch) {
    const strip = (x) => { const { time, fields, ...src } = x.source || {}; return canonical({ ...x, source: src }); };
    const old = inBatch || await this.b.getHand(id).then((r) => (r ? JSON.parse(r.json) : null), () => null);
    return !!old && strip(old) === strip(h);
  }

  /** Prüfliste (0.6.0, B6): zurückgestellte Hände – weder gespeichert noch in Profilen; Entscheidung durch den Nutzer. */
  async _queueReview(items) {
    const q = (await this.b.getMeta('reviewQueue')) || [];
    for (const x of items) if (!q.some((y) => y.id === x.id)) q.push({ id: x.id, of: x.of, rule: x.rule, reason: x.reason, at: Date.now(), hand: x.hand });
    let dropped = 0;
    while (q.length > REVIEW_MAX || JSON.stringify(q).length > REVIEW_BYTES) { q.shift(); dropped++; } // älteste zuerst, gezählt und gemeldet
    await this.b.setMeta('reviewQueue', q);
    if (dropped) await this.b.setMeta('reviewDropped', ((await this.b.getMeta('reviewDropped')) || 0) + dropped);
  }
  async reviewList() { return ((await this.b.getMeta('reviewQueue')) || []).map(({ hand, ...x }) => ({ ...x, players: hand.seats.map((s) => s.name) })); }
  /** action: 'discard' (verwerfen) oder 'accept' (als eigene Hand übernehmen – ausdrückliche Nutzerentscheidung). */
  async resolveReview(id, action) {
    const q = (await this.b.getMeta('reviewQueue')) || [];
    const i = q.findIndex((x) => x.id === id);
    if (i < 0) throw new Error('Nicht in der Prüfliste');
    const [x] = q.splice(i, 1);
    let r = null;
    if (action === 'accept') r = await this._write(() => this._ingest([x.hand], { dedup: false }));
    else if (action !== 'discard') throw new Error('Entscheidung: accept oder discard');
    await this._write(() => this.b.setMeta('reviewQueue', q));
    return { id, action, added: r ? r.added : 0 };
  }

  async _ingestParts(hands, o = {}) {
    // große Lieferungen in Teilen à 5.000 Hände, damit die Sperre andere Prozesse nicht zu lange blockiert
    const B = 5000;
    if (hands.length <= B) return this._write(() => this._ingest(hands, o));
    const sorted = [...hands].sort(byTsId);
    const tot = { added: 0, duplicates: 0, conflicts: [], rejected: [], undecidable: [], crossDuplicates: [], review: [], rebuilt: [] };
    for (let i = 0; i < sorted.length; i += B) {
      const r = await this._write(() => this._ingest(sorted.slice(i, i + B), o));
      tot.added += r.added; tot.duplicates += r.duplicates; tot.conflicts.push(...r.conflicts); tot.rejected.push(...r.rejected); tot.undecidable.push(...r.undecidable); tot.crossDuplicates.push(...r.crossDuplicates); tot.review.push(...r.review); tot.rebuilt.push(...r.rebuilt);
    }
    return tot;
  }

  async _ingest(hands, { validate = true, allowTombstones = false, payoutBudget, dedup = true } = {}) {
    // Nach einem Schreibfehler in diesem Prozess zuerst aus Rohdaten heilen (Prüfbefund M-4)
    if (this.dirty) { await this._rebuild(); await this.b.setMeta('needsRebuild', false); this.dirty = false; }
    const res = { added: 0, duplicates: 0, conflicts: [], rejected: [], undecidable: [], crossDuplicates: [], review: [], rebuilt: [] };
    const sorted = [...hands].sort(byTsId);
    const batch = new Map(); // Hände dieser Lieferung (noch nicht gespeichert) für den Dublettenvergleich
    const batchIdx = new Map();
    const recs = [];
    const touched = new Map();
    const needRebuild = new Set();
    const seen = new Map();
    const pop = structuredClone(this.population);
    for (const raw of sorted) {
      const h = publicView(raw);
      if (validate) {
        const v = validateHand(h, payoutBudget === undefined ? { allowTombstones } : { allowTombstones, payoutBudget });
        // 0.6.0 (D1): nicht abschließend validierbare Hände getrennt ausweisen, nie übernehmen
        if (v.status === 'undecidable') { res.undecidable.push({ id: raw && raw.id, error: v.errors.join('; ') }); continue; }
        if (!v.ok) { res.rejected.push({ id: raw && raw.id, error: v.errors.join('; ') }); continue; }
      }
      const [json, hashText] = canonicalPair(h); // ein Durchlauf für beide Texte (0.4.0, identisch zu canonical/contentHash)
      const hash = await sha256(hashText);
      if (seen.has(h.id) || (await this.b.hasHand(h.id))) {
        const oldHash = seen.has(h.id) ? seen.get(h.id) : (await this.b.getHand(h.id)).hash;
        if (oldHash === hash) res.duplicates++;
        // 0.6.0 (Prüfbefund H3): Unterschied nur in später ergänzten Herkunftsangaben (Zeitart, Feldkennzeichnung) ⇒ dieselbe Hand
        else if (await this._sameExceptProvenance(h, h.id, seen.has(h.id) ? batch.get(h.id) : null)) res.duplicates++;
        else res.conflicts.push({ id: h.id });
        continue;
      }
      // 0.6.0 (B6): dieselbe Hand aus einer anderen Quelle nicht doppelt zählen; Unklares zur Prüfung zurückstellen
      const keys = await dedupKeys(h);
      const ik = indexKeysOf(keys);
      if (dedup) {
        const lookup = async (k) => [...(batchIdx.get(k) || []), ...(await this.b.handIdsOf(k))];
        const cand = { byFull: await lookup(ik[0]), byState: ik[1] ? await lookup(ik[1]) : [] };
        const load = async (id) => batch.get(id) || (await this.b.getHand(id).then((r) => (r ? JSON.parse(r.json) : null)));
        const d = await classify(h, keys, cand, load);
        if (d.kind === 'duplicate') { res.crossDuplicates.push({ id: h.id, of: d.of, rule: d.rule }); continue; }
        if (d.kind === 'review') { res.review.push({ id: h.id, of: d.of, rule: d.rule, reason: d.reason, hand: h }); continue; }
      }
      batch.set(h.id, h);
      for (const k of ik) (batchIdx.get(k) || batchIdx.set(k, []).get(k)).push(h.id);
      seen.set(h.id, hash);
      const obs = extractHand(h);
      const players = [];
      for (const o of obs.values()) {
        if (isTombstone(o.key)) continue;
        players.push(o.key);
        // Arbeitskopien: Cache und Populationswerte werden erst nach erfolgreichem Schreiben ersetzt
        let p = touched.get(o.key);
        if (!p) {
          // Kopie je Profil und Lieferung (nicht je Hand): Gleichzeitige Leser (Coach, Ansichten) sehen bis zum erfolgreichen
          // Schreiben den gespeicherten Stand, nie einen halb fortgeschriebenen (Prüfbefund C-4; die Fortschreibung ohne Kopie
          // aus dem ersten 0.3.0-Entwurf wurde zurückgenommen).
          const cached = this.cache.get(o.key);
          p = cached ? structuredClone(cached) : await this.b.getProfile(o.key);
          if (!p) p = newProfile(o.key, h.source.ns, o.key.slice(h.source.ns.length + 1));
          touched.set(o.key, p);
        }
        if (popCounts(h, o)) addPopulation(pop, o.stats);
        if (p.lastSeen !== null && byTsId(h, { ts: p.lastSeen, id: p.lastHand ?? '' }) < 0) { needRebuild.add(o.key); continue; }
        applyObservation(p, o, h, this.cfg);
      }
      recs.push({ id: h.id, ts: h.ts, hash, json, players: [...players, ...ik] });
      res.added++;
    }
    // Absturzsicherheit: Kennzeichen vor dem Schreiben; bleibt es stehen, rechnet open() alles aus den Rohdaten neu.
    if (recs.length) {
      try {
        await this.b.setMeta('needsRebuild', true);
        await this.b.putHands(recs);
        if (touched.size) await this.b.putProfiles([...touched.values()]);
        await this.b.setMeta('population', pop);
      } catch (e) {
        this.dirty = true;
        throw e;
      }
      for (const [k, p] of touched) this.cache.set(k, p);
      this.population = pop;
    }
    // Hände außer der Reihe: Spieler chronologisch neu; erst danach gilt der Stand als vollständig (Prüfbefund P2-M4)
    try {
      for (const key of needRebuild) { await this._rebuildPlayer(key); res.rebuilt.push(key); }
      if (recs.length) await this.b.setMeta('needsRebuild', false);
    } catch (e) {
      this.dirty = true;
      throw e;
    }
    await this.b.appendLog({ ts: Date.now(), kind: 'ingest', added: res.added, duplicates: res.duplicates, conflicts: res.conflicts.length, rejected: res.rejected.length });
    return res;
  }

  /**
   * Rohes Profil (gespeicherte Zähler). Vor dem Zwischenspeicher wird der Zähler "generation" geprüft: Hat eine andere Instanz
   * inzwischen geschrieben (z. B. den Spieler gelöscht), wird der Zwischenspeicher verworfen (0.4.0, Gegenbeispiel V4-D2).
   */
  async rawProfile(key) {
    await this._sync();
    if (this.cache.has(key)) return this.cache.get(key);
    const p = await this.b.getProfile(key);
    if (p) this.cache.set(key, p);
    return p;
  }

  /** Aufbereitete Sicht (Raten, Intervalle, Belastbarkeit). null, wenn unbekannt. */
  async profile(key, o = {}) {
    const p = await this.rawProfile(key);
    return p ? viewProfile(p, this.population, { ...o, cfg: this.cfg }) : null;
  }

  async players({ ns } = {}) {
    const all = await this.b.allProfiles();
    return all.filter((p) => !ns || p.ns === ns).map((p) => ({ key: p.key, names: p.names, hands: p.hands, firstSeen: p.firstSeen, lastSeen: p.lastSeen, self: p.self }));
  }

  /**
   * Alle Rohdaten-Hände eines Spielers in zeitlicher Reihenfolge. Beschädigte Datensätze (nicht lesbar) werden übersprungen
   * und in this.corrupt vermerkt (Prüfbefund C-9); verify() meldet sie als Prüfsummenfehler.
   */
  async handsOf(key) {
    const ids = await this.b.handIdsOf(key);
    const out = [];
    for (const id of ids) { const h = await this._readHand(id); if (h) out.push(h); }
    return out;
  }
  /** Eine Hand lesen; beschädigt ⇒ null (und Vermerk). */
  async _readHand(id) {
    const r = await this.b.getHand(id);
    if (!r) return null;
    try { return JSON.parse(r.json); } catch { this.corrupt.add(id); return null; }
  }

  /** Profil eines Spielers vollständig aus Rohdaten neu berechnen (chronologisch). */
  async rebuildPlayer(key) { return this._write(() => this._rebuildPlayer(key)); }

  async _rebuildPlayer(key) {
    const hands = await this.handsOf(key);
    const p = newProfile(key, key.split('/')[0], key.slice(key.indexOf('/') + 1));
    for (const h of hands) {
      const o = [...extractHand(h).values()].find((x) => x.key === key);
      if (o) applyObservation(p, o, h, this.cfg);
    }
    if (p.hands === 0) { await this.b.deleteProfile(key); this.cache.delete(key); return null; }
    await this.b.putProfiles([p]);
    this.cache.set(key, p);
    return p;
  }

  /** Alle Profile und die Populationswerte aus Rohdaten neu berechnen (z. B. nach Änderung der Extraktion). */
  async rebuild() { return this._write(() => this._rebuild()); }

  async _rebuild() {
    const ids = await this.b.allHandIds();
    const profiles = new Map();
    const pop = {};
    for (const id of ids) {
      const h = await this._readHand(id);
      if (!h) continue; // beschädigt: übersprungen, in verify() gemeldet
      for (const o of extractHand(h).values()) {
        if (isTombstone(o.key)) continue;
        let p = profiles.get(o.key);
        if (!p) profiles.set(o.key, (p = newProfile(o.key, h.source.ns, o.key.slice(h.source.ns.length + 1))));
        applyObservation(p, o, h, this.cfg);
        if (popCounts(h, o)) addPopulation(pop, o.stats);
      }
    }
    const old = await this.b.allProfiles();
    for (const p of old) if (!profiles.has(p.key)) await this.b.deleteProfile(p.key);
    await this.b.putProfiles([...profiles.values()]);
    this.population = pop;
    await this.b.setMeta('population', pop);
    this.cache = this._newCache(profiles);
    await this.b.appendLog({ ts: Date.now(), kind: 'rebuild', hands: ids.length, profiles: profiles.size });
    return { hands: ids.length, profiles: profiles.size };
  }

  /**
   * Integritätsprüfung: Prüfsumme und Gültigkeit jeder Hand, vollständiger Vergleich jedes Profils mit einer
   * Neuberechnung aus den Rohdaten, fehlende Profile, Spieler-Index und Populationswerte.
   */
  async verify(o = {}) { return this._read(() => this._verify(o)); }

  async _verify({ profiles = true, storage = true } = {}) {
    const report = { hands: 0, hashErrors: [], invalid: [], profileMismatches: [], missingProfiles: [], indexErrors: [], dedupIndexErrors: [], dedupIndexChecked: 0, populationMismatch: false };
    // Physische Integrität des Speichers (SQLite: quick_check, verwaiste Zuordnungen und Spieler; 0.4.0)
    if (storage && this.b.integrity) report.storage = await this.b.integrity();
    const rebuilt = new Map();
    const handsOfKey = new Map();
    const pop = {};
    // Strom über alle Hände (SQLite: ohne alle IDs gleichzeitig im Speicher), sonst über die ID-Liste
    const stream = this.b.iterHands ? this.b.iterHands() : (async function* (b) { for (const id of await b.allHandIds()) yield await b.getHand(id); })(this.b);
    for await (const r of stream) {
      const id = r.id;
      report.hands++;
      let h;
      try { h = JSON.parse(r.json); } catch { report.hashErrors.push(id); continue; }
      const [json, hashText] = canonicalPair(h);
      if ((await sha256(hashText)) !== r.hash || json !== r.json) { report.hashErrors.push(id); continue; }
      const v = validateHand(h, { allowTombstones: true });
      if (!v.ok) { report.invalid.push({ id, error: v.errors[0] }); continue; }
      if (Object.prototype.hasOwnProperty.call(h, 'oracle')) { report.invalid.push({ id, error: 'enthält verdeckte Karten (oracle)' }); continue; }
      // 0.6.0 (Prüfbefund H2): Dublettenindex – die ersten 2.000 Hände vollständig, danach eine feste Stichprobe von ≈ 2 %
      if (report.hands <= 2000 || parseInt(r.hash.slice(0, 4), 16) % 50 === 0) {
        report.dedupIndexChecked++;
        for (const k of indexKeysOf(await dedupKeys(h))) if (!(await this.b.handIdsOf(k)).includes(id)) { report.dedupIndexErrors.push(id); break; }
      }
      if (profiles) for (const o of extractHand(h).values()) {
        if (isTombstone(o.key)) continue;
        let p = rebuilt.get(o.key);
        if (!p) rebuilt.set(o.key, (p = newProfile(o.key, h.source.ns, o.key.slice(h.source.ns.length + 1))));
        applyObservation(p, o, h, this.cfg);
        if (popCounts(h, o)) addPopulation(pop, o.stats);
        (handsOfKey.get(o.key) || handsOfKey.set(o.key, []).get(o.key)).push(id);
      }
    }
    if (profiles) {
      const stored = new Map((await this.b.allProfiles()).map((p) => [p.key, p]));
      for (const [k, p] of stored) {
        const q = rebuilt.get(k);
        if (!q || canonical(q) !== canonical(p)) report.profileMismatches.push(k);
      }
      for (const k of rebuilt.keys()) if (!stored.has(k)) report.missingProfiles.push(k);
      for (const [k, list] of handsOfKey) {
        const idx = await this.b.handIdsOf(k);
        if (idx.length !== list.length || idx.some((x, i) => x !== list[i])) report.indexErrors.push(k);
      }
      report.populationMismatch = canonical(pop) !== canonical((await this.b.getMeta('population')) || {});
    }
    report.ok = !report.hashErrors.length && !report.invalid.length && !report.profileMismatches.length && !report.missingProfiles.length && !report.indexErrors.length && !report.dedupIndexErrors.length && !report.populationMismatch && (!report.storage || report.storage.ok);
    return report;
  }

  /**
   * Systematische Stichprobe (Arbeitspaket 9): jedes k-te Profil (nach Schlüssel sortiert) vollständig aus seinen Rohdaten
   * neu berechnen und mit dem gespeicherten vergleichen; Index-Reihenfolge prüfen. Für sehr große Speicher, in denen die
   * vollständige Neuberechnung aller Profile zu viel Arbeitsspeicher bräuchte.
   */
  async verifySample({ every = 20, offset = null } = {}) {
    // Prüfbefund C-10: every ganzzahlig ≥ 1; Versatz zufällig (im Bericht), damit wiederholte Stichproben andere Profile prüfen
    if (!Number.isInteger(every) || every < 1) throw new RangeError('verifySample: every muss eine ganze Zahl ≥ 1 sein');
    const off = offset ?? Math.floor(Math.random() * every);
    return this._read(async () => {
      // nur Schlüssel laden (bei 1 Mio. Händen dekodierte alle Profile sonst > 1 GB Arbeitsspeicher)
      const keys = (this.b.profileKeys ? await this.b.profileKeys() : (await this.b.allProfiles()).map((p) => p.key)).sort();
      const sample = keys.filter((_, i) => i % every === off % every);
      const report = { profiles: keys.length, sampled: sample.length, every, offset: off % every, mismatches: [], indexErrors: [], corrupt: [], hands: 0 };
      if (keys.length && !sample.length) throw new Error('verifySample: Stichprobe leer');
      for (const key of sample) {
        const hands = await this.handsOf(key);
        report.hands += hands.length;
        for (let i = 1; i < hands.length; i++) if (byTsId(hands[i - 1], hands[i]) > 0) { report.indexErrors.push(key); break; }
        const p = newProfile(key, hands[0]?.source.ns ?? key.split('/')[0], key.slice(key.indexOf('/') + 1));
        for (const h of hands) { const o = [...extractHand(h).values()].find((x) => x.key === key); if (o) applyObservation(p, o, h, this.cfg); }
        if (canonical(p) !== canonical(await this.b.getProfile(key))) report.mismatches.push(key);
      }
      report.corrupt = [...this.corrupt];
      report.ok = !report.mismatches.length && !report.indexErrors.length && !report.corrupt.length;
      return report;
    });
  }

  /**
   * Gezielte Löschung eines Spielers. Profil, Hypothesen und Index werden entfernt.
   * mode "pseudonymize" (Standard): In den Rohdaten wird der Spieler je Hand durch ein zufälliges Kennzeichen
   *   ersetzt; die Hände bleiben für die Kennzahlen der anderen Spieler erhalten. Achtung: Über Platz, Stack-Verlauf
   *   und Zeit lassen sich diese Hände wieder zu einer Kette verbinden – das ist eine Pseudonymisierung, keine Anonymisierung.
   * mode "remove-hands": Alle Hände mit diesem Spieler werden gelöscht (Kennzahlen anderer Spieler ändern sich).
   * Danach wird der Speicher verdichtet (SQLite: secure_delete, Checkpoint, VACUUM). Ältere Sicherungsdateien
   * enthalten den Spieler weiterhin und müssen gesondert gelöscht werden.
   */
  async deletePlayer(key, o = {}) {
    this.b.lastCompact = null;
    const r = await this._write(() => this._deletePlayer(key, o));
    // Verdichtung läuft nach dem COMMIT (SQLite); ihr Ergebnis wird geprüft, nicht angenommen (Prüfbefund C-2)
    const c = r.compactResult && r.compactResult.deferred ? this.b.lastCompact : r.compactResult;
    delete r.compactResult;
    const warn = [];
    if (!this.b.compact) { r.compacted = null; warn.push('Dieser Speicher (Browser/Arbeitsspeicher) verdichtet selbst; gelöschte Datensätze können bis dahin in den Dateien des Browsers liegen.'); }
    else if (!c || !c.ok) { r.compacted = false; warn.push(`Physische Verdichtung nicht vollständig (${c ? c.error || (c.busy ? 'andere Verbindung liest noch' : 'VACUUM nicht möglich') : 'kein Ergebnis'}); Reste können bis zur nächsten Verdichtung in der WAL-Datei liegen – alle Verbindungen schließen und erneut löschen bzw. verdichten.`); }
    else r.compacted = true;
    const baks = this.b.backupFiles ? await this.b.backupFiles() : []; // await: im Desktop-Proxy asynchron (0.5.0)
    if (baks.length) warn.push(`Sicherungsdateien enthalten den Spieler weiterhin: ${baks.join(', ')}`);
    r.warning = warn.length ? warn.join(' ') : null;
    return r;
  }

  /**
   * Handarchiv: Hände gezielt entfernen (kontrollierte Löschung einer Aufzeichnung auf Nutzerwunsch). Profile und Populationswerte
   * werden danach vollständig aus den verbleibenden Rohdaten neu berechnet; Verdichtung wie bei deletePlayer.
   */
  async deleteHands(ids) {
    const r = await this._write(async () => {
      let n = 0;
      for (const id of ids) if (await this.b.hasHand(id)) { await this.b.deleteHand(id); n++; }
      // Spieler ohne verbleibende Hände aus dem Spielerindex entfernen (sonst verwaiste Einträge, siehe integrity())
      if (this.b.pruneOrphans) await this.b.pruneOrphans();
      await this._rebuild();
      await this.b.appendLog({ ts: Date.now(), kind: 'delete-hands', hands: n });
      return { hands: n };
    });
    if (this.b.compact) { try { r.compacted = (await this.b.compact()).ok; } catch { r.compacted = false; } }
    return r;
  }

  async _deletePlayer(key, { mode = 'pseudonymize' } = {}) {
    // 0.6.0 (Prüfbefund M4): zurückgestellte Hände mit diesem Spieler (Klarnamen) ebenfalls entfernen
    { const q = (await this.b.getMeta('reviewQueue')) || []; const keep = q.filter((x) => !(x.hand && x.hand.seats.some((st) => `${x.hand.source.ns}/${st.player}` === key))); if (keep.length !== q.length) await this.b.setMeta('reviewQueue', keep); }
    if (!['pseudonymize', 'remove-hands'].includes(mode)) throw new Error(`Unbekannter Löschmodus ${mode}`);
    // Absturzsicher (P2-N4): erst Auftrag vermerken und Profil mit Klarnamen sowie Hypothesen entfernen, dann Rohdaten
    await this.b.setMeta('pendingDelete', { key, mode });
    for (const hyp of await this.b.hypothesesOf(key)) await this.b.deleteHypothesis(hyp.id);
    await this.b.deleteProfile(key);
    this.cache.delete(key);
    const ids = await this.b.handIdsOf(key);
    const playerId = key.slice(key.indexOf('/') + 1);
    for (const id of ids) {
      if (mode === 'remove-hands') { await this.b.deleteHand(id); continue; }
      // Prüfbericht D, M-1: nur bekannte Felder behalten, Dateiname entfernen (Zusatzfelder/Dateinamen können den Klarnamen enthalten)
      const h = knownFieldsOnly(JSON.parse((await this.b.getHand(id)).json), { keepFile: false });
      const tomb = TOMBSTONE + randomId();
      for (const s of h.seats) if (s.player === playerId) { s.player = tomb; s.name = ''; }
      const json = canonical(h);
      const players = [...h.seats.filter((s) => !s.player.startsWith(TOMBSTONE)).map((s) => `${h.source.ns}/${s.player}`), ...indexKeysOf(await dedupKeys(h))];
      await this.b.replaceHand({ id, ts: h.ts, hash: await contentHash(h), json, players });
    }
    if (this.b.forgetPlayer) await this.b.forgetPlayer(key); // Spieler-Tabelle (SQLite-Layout 2): Schlüssel physisch entfernen
    await this._rebuild(); // Populationswerte (und bei remove-hands die Profile anderer Spieler) neu
    await this.b.setMeta('pendingDelete', null);
    await this.b.appendLog({ ts: Date.now(), kind: 'delete-player', mode, hands: ids.length });
    let compactResult = null;
    if (this.b.compact) {
      try { compactResult = await this.b.compact(); } catch (e) { compactResult = { ok: false, error: e.message }; }
    }
    return { hands: ids.length, mode, compactResult };
  }

  /**
   * Vollständige Sicherung (Rohdaten + Hypothesen) mit Prüfsumme. Profile sind ableitbar und nicht enthalten.
   * raw: Rohform {id, ts, hash, json} (vor Migrationen, ohne erneute Prüfung wiederherstellbar).
   */
  /**
   * Alle gespeicherten Hände (öffentliche Sicht), ohne Prüfsumme und Sicherungshülle – für den Aufbau abgeleiteter Zustände wie der
   * ML-Profile im Coach (Prüfbericht E, M-2: vorher über exportBackup mit Kanonisierung und SHA-256 des gesamten Bestands).
   */
  async allHands() {
    return this._read(async () => {
      const out = [];
      const stream = this.b.iterHands ? this.b.iterHands() : (async function* (b) { for (const id of await b.allHandIds()) yield await b.getHand(id); })(this.b);
      for await (const r of stream) { try { out.push(JSON.parse(r.json)); } catch { /* beschädigt: verify meldet es */ } }
      return out;
    });
  }

  async exportBackup(o = {}) { return this._read(() => this._exportBackup(o)); }

  async _exportBackup({ raw = false } = {}) {
    const ids = await this.b.allHandIds();
    const hands = [];
    const skipped = [];
    for (const id of ids) {
      const r = await this.b.getHand(id);
      if (raw) { hands.push({ id: r.id, ts: r.ts, hash: r.hash, json: r.json }); continue; }
      let hand;
      try { hand = JSON.parse(r.json); } catch { skipped.push(id); continue; } // beschädigt: nicht sicherbar, gemeldet (C-9)
      hands.push({ hash: r.hash, hand });
    }
    const payload = { reviewQueue: (await this.b.getMeta('reviewQueue')) || [], storeVersion: (await this.b.getMeta('storeVersion')) ?? 0, profileVersion: PROFILE_VERSION, raw, hands, hypotheses: await this.b.allHypotheses() };
    const out = { format: 'PAI-Backup', version: 1, app: VERSION, exported: new Date().toISOString(), checksum: await sha256(canonical(payload)), payload };
    if (skipped.length) out.skippedCorrupt = skipped; // außerhalb der Prüfsumme: Hinweis für den Nutzer
    return out;
  }

  /**
   * Stellt eine Sicherung in einen LEEREN Speicher wieder her. Erst wird alles geprüft (Gesamt- und
   * Einzelprüfsummen, doppelte IDs, Gültigkeit), dann geschrieben; bei einem Fehler wird der Speicher geleert.
   * Rohform (Sicherung vor Migration): Hände werden unverändert geschrieben, Speicherversion übernommen;
   * stimmt sie nicht mit dieser Software überein, ist ein erneutes Öffnen nötig (Migration, Neuberechnung).
   */
  async importBackup(json) { return this._write(() => this._importBackup(json)); }

  async _importBackup(json) {
    if (!json || json.format !== 'PAI-Backup' || json.version !== 1) throw new Error('Keine PAI-Sicherung (Version 1)');
    if ((await sha256(canonical(json.payload))) !== json.checksum) throw new Error('Prüfsumme der Sicherung stimmt nicht');
    if ((await this.b.countHands()) > 0) throw new Error('Wiederherstellung nur in einen leeren Speicher');
    const sv = json.payload.storeVersion;
    const target = Math.max(SCHEMA.store, ...(this.migrations || MIGRATIONS).map((x) => x.to));
    if (!Number.isInteger(sv) || sv < 0) throw new Error('Sicherung ohne gültige Speicherversion');
    if (sv > target) throw new Error(`Sicherung stammt aus einer neueren Version (Speicherversion ${sv}, diese Software ${target}) und kann nicht übernommen werden`);
    for (let v = sv; v < target; v++) if (!(this.migrations || MIGRATIONS).some((x) => x.from === v)) throw new Error(`Keine Migration von Speicherversion ${v}`);
    const entries = json.payload.hands || [];
    const ids = new Set();
    const prepared = [];
    for (const x of entries) {
      const hand = x.hand ?? (typeof x.json === 'string' ? JSON.parse(x.json) : null);
      if (!hand) throw new Error('Unbekannter Handeintrag in der Sicherung');
      // Prüfbericht D, H-1: verdeckte Karten (oracle) gelangen nie in den Speicher, auch nicht über die Rohform
      if (Object.prototype.hasOwnProperty.call(hand, 'oracle')) throw new Error(`Hand ${hand.id} enthält verdeckte Karten (oracle) und wird nicht übernommen`);
      if ((await contentHash(hand)) !== x.hash) throw new Error(`Prüfsumme der Hand ${hand.id} stimmt nicht`);
      if (ids.has(hand.id)) throw new Error(`Hand ${hand.id} doppelt in der Sicherung`);
      ids.add(hand.id);
      { // Rohform ebenfalls prüfen (P2-N5), seit 0.4.0 auch bei älterer Speicherversion (Prüfbericht D, H-1; Handformat seit 0.2.0 unverändert)
        const v = validateHand(hand, { allowTombstones: true });
        if (!v.ok) throw new Error(`Hand ${hand.id} ungültig: ${v.errors[0]}`);
      }
      prepared.push({ hand, raw: !!x.json });
    }
    try {
      const rawMode = prepared.some((p) => p.raw);
      if (rawMode) {
        const hashById = new Map(prepared.map((p, i) => [p.hand.id, entries[i].hash])); // linear (Prüfbefund P2-M3)
        const recs = [];
        for (const { hand } of prepared) recs.push({ id: hand.id, ts: hand.ts, hash: hashById.get(hand.id), json: canonical(hand),
          players: [...hand.seats.filter((s) => !s.player.startsWith(TOMBSTONE)).map((s) => `${hand.source.ns}/${s.player}`), ...indexKeysOf(await dedupKeys(hand))] });
        await this.b.putHands(recs);
        await this.b.setMeta('storeVersion', json.payload.storeVersion);
        await this.b.setMeta('needsRebuild', true);
        const reopenRequired = json.payload.storeVersion !== SCHEMA.store;
        if (!reopenRequired) { await this._rebuild(); await this.b.setMeta('needsRebuild', false); }
        await this.b.putHypotheses(json.payload.hypotheses || []);
        return { hands: recs.length, reopenRequired };
      }
      // Wiederherstellung gibt den gesicherten Stand unverändert wieder (keine Dublettenprüfung; Altdaten prüft die Migration 3→4)
      const r = await this._ingest(prepared.map((p) => p.hand), { allowTombstones: true, dedup: false });
      if (r.rejected.length || r.conflicts.length || r.undecidable.length) throw new Error(`Wiederherstellung unvollständig: ${r.rejected.length} abgelehnt, ${r.conflicts.length} Konflikte, ${r.undecidable.length} nicht abschließend validierbar`);
      await this.b.putHypotheses(json.payload.hypotheses || []);
      if (Array.isArray(json.payload.reviewQueue) && json.payload.reviewQueue.length) await this.b.setMeta('reviewQueue', json.payload.reviewQueue);
      return { hands: r.added, reopenRequired: false };
    } catch (e) {
      const sv = await this.b.getMeta('storeVersion');
      await this.b.clear();
      if (sv !== undefined) await this.b.setMeta('storeVersion', sv); // keine Scheinmigration danach (Prüfbefund P2-N6)
      this.cache = this._newCache();
      this.population = {};
      throw e;
    }
  }

  async close() { await this.b.close(); }
}

/** Reihenfolge (Zeitstempel, ID) – identisch in Ingest, Neuberechnung und Speicher-Backends. */
export function byTsId(a, b) {
  return a.ts - b.ts || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/**
 * Inhalts-Prüfsumme einer Hand: SHA-256 über kanonisches JSON OHNE Import-Metadaten (Datei, Importzeit,
 * App-Version). Derselbe Inhalt aus einer erneut importierten Sicherung ist damit eine Dublette, kein Konflikt.
 */
export async function contentHash(h) {
  const { file, importedAt, app, ...src } = h.source || {};
  return sha256(canonical({ ...h, source: src }));
}

const plain = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
/**
 * [canonical(h), canonical(Inhalt ohne Import-Metadaten)] in einem Durchlauf (0.4.0, Arbeitspaket 9: Import und Prüfung
 * berechneten die großen Teile einer Hand zweimal). Ergebnis zeichengleich zu canonical(h) und dem Text, über den
 * contentHash(h) die Prüfsumme bildet (Test V4-E1); bei ungewöhnlicher Form Rückfall auf die beiden Einzelaufrufe.
 */
export function canonicalPair(h) {
  if (!plain(h) || !plain(h.source)) {
    const { file, importedAt, app, ...src } = (h && h.source) || {};
    return [canonical(h), canonical({ ...h, source: src })];
  }
  const { file, importedAt, app, ...src } = h.source;
  const keys = Object.keys(h).filter((k) => h[k] !== undefined).sort();
  const a = [], b = [];
  for (const k of keys) {
    const kk = `${JSON.stringify(k)}:`;
    if (k === 'source') { a.push(kk + canonical(h.source)); b.push(kk + canonical(src)); }
    else { const c = kk + canonical(h[k]); a.push(c); b.push(c); }
  }
  return [`{${a.join(',')}}`, `{${b.join(',')}}`];
}

const isTombstone = (key) => key.slice(key.indexOf('/') + 1).startsWith(TOMBSTONE);

function addPopulation(pop, stats) {
  for (const k of STAT_KEYS) {
    const v = stats[k];
    if (!v) continue;
    const a = pop[k] || (pop[k] = [0, 0]);
    a[0] += v[0]; a[1] += v[1];
  }
}

function randomId() {
  const b = new Uint8Array(8);
  globalThis.crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}
