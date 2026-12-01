// Datensatz für die Aktionsvorhersage: je Gegner-Entscheidung eine Zeile (Merkmale zum Entscheidungszeitpunkt,
// Maske der legalen Aktionen, beobachtete Aktion als Ziel). Profile werden chronologisch fortgeschrieben – erst
// NACH jeder Hand –, daher enthalten Merkmale nur Informationen aus früheren Händen. Das Oracle-Feld synthetischer
// Hände wird vor der Verarbeitung entfernt (publicView).

import { extractHand } from '../memory/extract.js';
import { publicView } from '../data/hand.js';
import { generate } from '../sim/generate.js';
import { makeParams } from '../sim/players.js';
import { Rng } from '../core/rng.js';
import { featurize, legalMask, profileFeatures, DEFAULT_SPEC, D } from './features.js';
import { newMLProfile, updateMLProfile, HALF_LIVES } from './profile-stats.js';
import { ACTION_INDEX, K, popcount, GrowF64, gauss, sha256Parts } from './util.js';

export const DATASET_FORMAT = 'pai.mldataset/1';

const PROB_KEYS = ['limp', 'overlimp', 'iso', 'threeBet', 'callOpen', 'defend', 'fourBet', 'callVs3', 'limpCall', 'limpRaise'];
const POST_KEYS = ['cbet', 'barrel', 'stab', 'bluff', 'foldWeak', 'foldMedBig', 'raiseStrong', 'checkRaise', 'donk'];
const r4 = (x) => Math.round(x * 1e4) / 1e4;

/**
 * Zufällig gestörte Parameter eines Grundtyps (multiplikativ, log-normal mit Streuung sigma, gekappt auf [0, 0.95]).
 * Ergebnis ist eine Überschreibung für makeParams(type, over).
 */
export function jitterParams(type, rng, sigma = 0.25) {
  const base = makeParams(type);
  const f = () => Math.exp(sigma * gauss(rng));
  const clamp = (x) => r4(Math.max(0, Math.min(0.95, x)));
  const over = { open: {}, post: {} };
  for (const [pos, v] of Object.entries(base.open)) over.open[pos] = clamp(v * f());
  for (const k of PROB_KEYS) over[k] = clamp(base[k] * f());
  for (const k of POST_KEYS) over.post[k] = clamp(base.post[k] * f());
  return over;
}

/**
 * Spielerpool aus Grundtypen des Simulators (Trainingsverteilung). Jeder Spieler hat eigene, gestörte Parameter.
 * @param {{seed:string|number, prefix:string, perType:number, types?:string[], sigma?:number}} o
 * @returns {{id:string, type:string, params:object, label:string}[]}
 */
export function makeStrategyPool(o) {
  const types = o.types || ['tag', 'nit', 'lag', 'fish', 'maniac', 'calling'];
  const rng = new Rng(`${o.seed}:pool:${o.prefix}`);
  const out = [];
  for (let i = 0; i < o.perType; i++) {
    for (const t of types) out.push({ id: `${o.prefix}${out.length}`, type: t, label: t, params: jitterParams(t, rng, o.sigma ?? 0.25) });
  }
  return out;
}

/**
 * Baut Entscheidungszeilen aus Händen in zeitlicher Reihenfolge.
 * Optionen: spec (Merkmals-Spezifikation), include(key) ⇒ nur diese Spieler erzeugen Zeilen,
 * snapshotAt (Handzahlen, nach denen der Profilteil der Merkmale für die Verhaltensklassifizierung gesichert wird),
 * phaseOf(key, handsBefore) ⇒ 0/1 (z. B. vor/nach Strategiewechsel), sampleEvery (jede m-te Zeile zusätzlich als
 * Rohform {ctx, profile} sichern, für Latenz- und Gleichheitsprüfungen; 0 = aus), rows: false (keine Zeilen, nur Profile
 * und Momentaufnahmen).
 */
export class RowBuilder {
  constructor(o = {}) {
    this.spec = o.spec || DEFAULT_SPEC;
    this.include = o.include || null;
    this.snapshotAt = new Set(o.snapshotAt || []);
    this.phaseOf = o.phaseOf || null;
    this.sampleEvery = o.sampleEvery || 0;
    this.maxRaw = o.maxRaw ?? 3000;
    this.rows = o.rows !== false; // false: nur Profile und Momentaufnahmen (Verhaltensklassifizierung)
    this.profiles = new Map();
    this.sitIds = new Map();
    this.playerIds = new Map();
    this.X = new GrowF64(1 << 16);
    this.cLife = new GrowF64(1 << 12);
    this.cRec = HALF_LIVES.map(() => new GrowF64(1 << 12));
    this.cols = { y: [], mask: [], sit: [], prev: [], player: [], st: [], exp: [], phase: [] };
    this.dropped = { foldWhenCheck: 0, forced: 0 };
    this.hands = 0;
    this.snapshots = [];
    this.raw = [];
  }

  _id(map, k) { let v = map.get(k); if (v === undefined) { v = map.size; map.set(k, v); } return v; }

  addHand(hand) {
    const h = publicView(hand);
    const pending = [];
    for (const o of extractHand(h).values()) {
      if (this.include && !this.include(o.key)) continue;
      let P = this.profiles.get(o.key);
      if (!P) { P = newMLProfile(); this.profiles.set(o.key, P); }
      const pid = this._id(this.playerIds, o.key);
      const phase = this.phaseOf ? this.phaseOf(o.key, P.hands) : 0;
      for (let j = 0; this.rows && j < o.events.length; j++) {
        const e = o.events[j];
        const { action, size, ...ctx } = e;
        ctx.prev = j > 0 ? o.events[j - 1].action : 'none';
        const mask = legalMask(ctx);
        const a = ACTION_INDEX[action];
        if (!(mask & (1 << a))) { this.dropped.foldWhenCheck++; continue; }
        if (popcount(mask) < 2) { this.dropped.forced++; continue; }
        const f = featurize(ctx, P, this.spec);
        this.X.pushArr(f.x);
        this.cLife.pushArr(f.cLife);
        f.cRec.forEach((c, i) => this.cRec[i].pushArr(c));
        const C = this.cols;
        C.y.push(a); C.mask.push(mask); C.sit.push(this._id(this.sitIds, f.sit)); C.prev.push(f.prev);
        C.player.push(pid); C.st.push(ctx.st); C.exp.push(P.hands); C.phase.push(phase);
        if (this.sampleEvery && C.y.length % this.sampleEvery === 0 && this.raw.length < this.maxRaw) {
          this.raw.push({ row: C.y.length - 1, key: o.key, hand: h.id, ts: h.ts, ctx, profile: structuredClone(P) });
        }
      }
      pending.push([P, o]);
    }
    for (const [P, o] of pending) {
      updateMLProfile(P, o);
      if (this.snapshotAt.has(P.hands)) this.snapshots.push({ key: o.key, hands: P.hands, features: Array.from(profileFeatures(P, this.spec)) });
    }
    this.hands++;
  }

  finish() {
    const C = this.cols;
    return {
      format: DATASET_FORMAT, n: C.y.length, D, K,
      X: this.X.done(), cLife: this.cLife.done(), cRec: this.cRec.map((g) => g.done()), halfLives: HALF_LIVES,
      y: Uint8Array.from(C.y), mask: Uint8Array.from(C.mask), sit: Uint16Array.from(C.sit), prev: Uint8Array.from(C.prev),
      player: Int32Array.from(C.player), st: Uint8Array.from(C.st), exp: Int32Array.from(C.exp), phase: Uint8Array.from(C.phase),
      sitKeys: [...this.sitIds.keys()], players: [...this.playerIds.keys()],
      dropped: { ...this.dropped }, hands: this.hands, snapshots: this.snapshots, raw: this.raw,
    };
  }
}

/** Zeilen aus einer Liste von Händen (werden nach Zeit und ID sortiert). */
export function buildRows(hands, o = {}) {
  const b = new RowBuilder(o);
  const sorted = [...hands].sort((a, c) => a.ts - c.ts || (a.id < c.id ? -1 : a.id > c.id ? 1 : 0));
  for (const h of sorted) b.addHand(h);
  return b.finish();
}

/**
 * Simuliert Hände (src/sim/generate.js) und speist sie fortlaufend in mehrere RowBuilder (z. B. je Split einer).
 * @param {object} gen  Optionen für generate (ohne onHand)
 * @param {Object<string, RowBuilder>} builders
 */
export function simulateRows(gen, builders) {
  const res = generate({ ...gen, onHand: (h) => { for (const b of Object.values(builders)) b.addHand(h); } });
  if (res.stats.violations || res.stats.chipErrors) throw new Error(`Simulation fehlerhaft: ${JSON.stringify(res.stats)}`);
  return { stats: res.stats, data: Object.fromEntries(Object.entries(builders).map(([k, b]) => [k, b.finish()])) };
}

/** Sicht auf Zeile i (gleiche Form wie das Ergebnis von featurize). */
export function rowView(ds, i) {
  const a = i * ds.D, c = i * K;
  return { x: ds.X.subarray(a, a + ds.D), mask: ds.mask[i], sit: ds.sitKeys[ds.sit[i]], prev: ds.prev[i], cLife: ds.cLife.subarray(c, c + K), cRec: ds.cRec.map((r) => r.subarray(c, c + K)) };
}

/** Prüfsumme (SHA-256) über alle Spalten eines Datensatzes und seine Schlüssellisten. */
export function datasetHash(ds) {
  return sha256Parts([JSON.stringify({ format: ds.format, n: ds.n, D: ds.D, sitKeys: ds.sitKeys, players: ds.players }),
    ds.X, ds.y, ds.mask, ds.sit, ds.prev, ds.cLife, ...ds.cRec, ds.player, ds.st, ds.exp, ds.phase]);
}
