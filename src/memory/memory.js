// Permanentes Gegnergedächtnis (Modul D) über einem austauschbaren Speicher (Modul I).
// Grundsatz: Rohdaten (geprüfte Hände ohne Oracle) sind die Quelle der Wahrheit, Profile sind abgeleitet.

import { validateHand, publicView } from '../data/hand.js';
import { extractHand, STAT_KEYS } from './extract.js';
import { newProfile, applyObservation, viewProfile, DEFAULTS, PROFILE_VERSION } from './profile.js';
import { canonical, sha256 } from '../core/hash.js';
import { SCHEMA, VERSION } from '../core/version.js';
import { MIGRATIONS } from './migrate.js';

export const TOMBSTONE = 'deleted-';

export class OpponentMemory {
  /**
   * @param {object} backend  MemoryBackend | SqliteBackend | IndexedDbBackend
   * @param {{cfg?:object, onBeforeMigration?:(backup:object)=>Promise<void>|void, migrations?:object[]}} [o]
   */
  static async open(backend, o = {}) {
    const m = new OpponentMemory(backend, o);
    await backend.init();
    await m._migrate(o.onBeforeMigration, o.migrations || MIGRATIONS);
    m.population = (await backend.getMeta('population')) || {};
    m.cache = new Map();
    if (await backend.getMeta('needsRebuild')) { await m.rebuild(); await backend.setMeta('needsRebuild', false); }
    return m;
  }

  constructor(backend, o) {
    this.b = backend;
    this.cfg = { ...DEFAULTS, ...(o.cfg || {}) };
  }

  async _migrate(onBefore, migrations) {
    let v = await this.b.getMeta('storeVersion');
    if (v === undefined) {
      if ((await this.b.countHands()) === 0) { await this.b.setMeta('storeVersion', SCHEMA.store); return; }
      v = 0;
    }
    const target = Math.max(SCHEMA.store, ...migrations.map((x) => x.to));
    if (v > target) throw new Error(`Speicherversion ${v} ist neuer als diese Software (${target})`);
    if (v >= target) return;
    if (onBefore) await onBefore(await this.exportBackup({ raw: true }));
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
   * @returns {Promise<{added:number, duplicates:number, conflicts:{id:string}[], rejected:{id:any,error:string}[], rebuilt:string[]}>}
   */
  async ingest(hands, { validate = true } = {}) {
    const res = { added: 0, duplicates: 0, conflicts: [], rejected: [], rebuilt: [] };
    const sorted = [...hands].sort((a, b) => (a.ts ?? 0) - (b.ts ?? 0));
    const recs = [];
    const touched = new Map();
    const needRebuild = new Set();
    const seenIds = new Set();
    const pop = structuredClone(this.population);
    for (const raw of sorted) {
      const h = publicView(raw);
      if (validate) {
        const v = validateHand(h);
        if (!v.ok) { res.rejected.push({ id: raw && raw.id, error: v.errors.join('; ') }); continue; }
      }
      const json = canonical(h);
      const hash = await sha256(json);
      if (seenIds.has(h.id) || (await this.b.hasHand(h.id))) {
        const old = seenIds.has(h.id) ? recs.find((r) => r.id === h.id) : await this.b.getHand(h.id);
        if (old && old.hash === hash) res.duplicates++;
        else res.conflicts.push({ id: h.id });
        continue;
      }
      seenIds.add(h.id);
      const obs = extractHand(h);
      const players = [];
      for (const o of obs.values()) {
        if (o.key.split('/')[1].startsWith(TOMBSTONE)) continue;
        players.push(o.key);
        // Arbeitskopien: Cache und Populationswerte werden erst nach erfolgreichem Schreiben ersetzt
        let p = touched.get(o.key);
        if (!p) {
          const cached = this.cache.get(o.key);
          p = cached ? structuredClone(cached) : await this.b.getProfile(o.key);
          if (!p) p = newProfile(o.key, h.source.ns, o.key.slice(h.source.ns.length + 1));
          touched.set(o.key, p);
        }
        addPopulation(pop, o.stats);
        if (p.lastSeen !== null && h.ts < p.lastSeen) { needRebuild.add(o.key); continue; }
        applyObservation(p, o, h, this.cfg);
      }
      recs.push({ id: h.id, ts: h.ts, hash, json, players });
      res.added++;
    }
    // Absturzsicherheit: Kennzeichen vor dem Schreiben; bleibt es stehen, rechnet open() alles aus den Rohdaten neu.
    if (recs.length) {
      await this.b.setMeta('needsRebuild', true);
      await this.b.putHands(recs);
      if (touched.size) await this.b.putProfiles([...touched.values()]);
      await this.b.setMeta('population', pop);
      await this.b.setMeta('needsRebuild', false);
      for (const [k, p] of touched) this.cache.set(k, p);
      this.population = pop;
    }
    for (const key of needRebuild) { await this.rebuildPlayer(key); res.rebuilt.push(key); }
    await this.b.appendLog({ ts: Date.now(), kind: 'ingest', added: res.added, duplicates: res.duplicates, conflicts: res.conflicts.length, rejected: res.rejected.length });
    return res;
  }

  /** Rohes Profil (gespeicherte Zähler). */
  async rawProfile(key) {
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

  /** Alle Rohdaten-Hände eines Spielers in zeitlicher Reihenfolge. */
  async handsOf(key) {
    const ids = await this.b.handIdsOf(key);
    const out = [];
    for (const id of ids) out.push(JSON.parse((await this.b.getHand(id)).json));
    return out;
  }

  /** Profil eines Spielers vollständig aus Rohdaten neu berechnen (chronologisch). */
  async rebuildPlayer(key) {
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
  async rebuild() {
    const ids = await this.b.allHandIds();
    const profiles = new Map();
    const pop = {};
    for (const id of ids) {
      const h = JSON.parse((await this.b.getHand(id)).json);
      for (const o of extractHand(h).values()) {
        if (o.key.split('/')[1].startsWith(TOMBSTONE)) continue;
        let p = profiles.get(o.key);
        if (!p) profiles.set(o.key, (p = newProfile(o.key, h.source.ns, o.key.slice(h.source.ns.length + 1))));
        applyObservation(p, o, h, this.cfg);
        addPopulation(pop, o.stats);
      }
    }
    const old = await this.b.allProfiles();
    for (const p of old) if (!profiles.has(p.key)) await this.b.deleteProfile(p.key);
    await this.b.putProfiles([...profiles.values()]);
    this.population = pop;
    await this.b.setMeta('population', pop);
    this.cache = new Map(profiles);
    await this.b.appendLog({ ts: Date.now(), kind: 'rebuild', hands: ids.length, profiles: profiles.size });
    return { hands: ids.length, profiles: profiles.size };
  }

  /**
   * Integritätsprüfung: Prüfsumme jeder Hand, Schema-Gültigkeit und Übereinstimmung der Profile mit einer
   * Neuberechnung aus den Rohdaten.
   */
  async verify({ profiles = true } = {}) {
    const report = { hands: 0, hashErrors: [], invalid: [], profileMismatches: [] };
    const ids = await this.b.allHandIds();
    const rebuilt = new Map();
    for (const id of ids) {
      const r = await this.b.getHand(id);
      report.hands++;
      if ((await sha256(r.json)) !== r.hash) { report.hashErrors.push(id); continue; }
      const h = JSON.parse(r.json);
      const v = validateHand(h);
      if (!v.ok) { report.invalid.push({ id, error: v.errors[0] }); continue; }
      if (profiles) for (const o of extractHand(h).values()) {
        if (o.key.split('/')[1].startsWith(TOMBSTONE)) continue;
        let p = rebuilt.get(o.key);
        if (!p) rebuilt.set(o.key, (p = newProfile(o.key, h.source.ns, o.key.slice(h.source.ns.length + 1))));
        applyObservation(p, o, h, this.cfg);
      }
    }
    if (profiles) {
      for (const p of await this.b.allProfiles()) {
        const q = rebuilt.get(p.key);
        if (!q || canonical(q.stats) !== canonical(p.stats) || q.hands !== p.hands) report.profileMismatches.push(p.key);
      }
    }
    report.ok = !report.hashErrors.length && !report.invalid.length && !report.profileMismatches.length;
    return report;
  }

  /**
   * Gezielte Löschung eines Spielers: Profil, Hypothesen und Index entfernen; in den Rohdaten wird der
   * Spieler je Hand durch ein zufälliges, nicht verknüpfbares Kennzeichen ersetzt (Hände anderer Spieler bleiben gültig).
   */
  async deletePlayer(key) {
    const ids = await this.b.handIdsOf(key);
    const playerId = key.slice(key.indexOf('/') + 1);
    for (const id of ids) {
      const h = JSON.parse((await this.b.getHand(id)).json);
      const tomb = TOMBSTONE + randomId();
      for (const s of h.seats) if (s.player === playerId) { s.player = tomb; s.name = ''; }
      const json = canonical(h);
      const players = h.seats.filter((s) => !s.player.startsWith(TOMBSTONE)).map((s) => `${h.source.ns}/${s.player}`);
      await this.b.replaceHand({ id, ts: h.ts, hash: await sha256(json), json, players });
    }
    for (const hyp of await this.b.hypothesesOf(key)) await this.b.deleteHypothesis(hyp.id);
    await this.b.deleteProfile(key);
    this.cache.delete(key);
    await this.rebuild(); // Populationswerte ohne den Spieler
    await this.b.appendLog({ ts: Date.now(), kind: 'delete-player', hands: ids.length });
    return { hands: ids.length };
  }

  /** Vollständige Sicherung (Rohdaten + Hypothesen + Meta) mit Prüfsumme. Profile sind ableitbar und nicht enthalten. */
  async exportBackup({ raw = false } = {}) {
    const ids = await this.b.allHandIds();
    const hands = [];
    for (const id of ids) {
      const r = await this.b.getHand(id);
      hands.push(raw ? { id: r.id, ts: r.ts, hash: r.hash, json: r.json } : { hash: r.hash, hand: JSON.parse(r.json) });
    }
    const payload = { storeVersion: (await this.b.getMeta('storeVersion')) ?? 0, profileVersion: PROFILE_VERSION, hands, hypotheses: await this.b.allHypotheses() };
    return { format: 'PAI-Backup', version: 1, app: VERSION, exported: new Date().toISOString(), checksum: await sha256(canonical(payload)), payload };
  }

  /** Stellt eine Sicherung in einen LEEREN Speicher wieder her. Prüft Gesamt- und Einzelprüfsummen. */
  async importBackup(json) {
    if (!json || json.format !== 'PAI-Backup' || json.version !== 1) throw new Error('Keine PAI-Sicherung (Version 1)');
    if ((await sha256(canonical(json.payload))) !== json.checksum) throw new Error('Prüfsumme der Sicherung stimmt nicht');
    if ((await this.b.countHands()) > 0) throw new Error('Wiederherstellung nur in einen leeren Speicher');
    const hands = [];
    for (const x of json.payload.hands) {
      if ((await sha256(canonical(x.hand))) !== x.hash) throw new Error(`Prüfsumme der Hand ${x.hand && x.hand.id} stimmt nicht`);
      hands.push(x.hand);
    }
    const r = await this.ingest(hands);
    if (r.rejected.length || r.conflicts.length) throw new Error(`Wiederherstellung unvollständig: ${r.rejected.length} abgelehnt, ${r.conflicts.length} Konflikte`);
    await this.b.putHypotheses(json.payload.hypotheses || []);
    return { hands: r.added };
  }

  async close() { await this.b.close(); }
}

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
