// Modul F 0.4.0, Arbeitspaket 5 – Prognoseseite: Bewertung des aktiven Modells gbm-v6 gegen einfachere Modelle, das
// neuronale Netz und ensemble-v8 aus 0.2.0 (models/ref-0.2.0) auf denselben Daten (Gruppen des Modus v03 aus
// tools/ml/config.js, unverändert, plus neue Gruppe fresh04). Gemessen werden Prognosegenauigkeit, Kalibrierung (P(fold)
// gesondert), Stabilität der Rangfolge (Bootstrap über Spieler), Generalisierung, Permutations-Wichtigkeit und das
// Verhalten bei unvollständigen Daten. Es wird KEIN Modell trainiert, registriert oder aktiviert; models/ wird nur gelesen.
// Der strategische Nutzen wird hier nicht gemessen (Strategie-Simulation des Hauptagenten).
//
// Ablauf in Schritten (jeder Schritt ein eigener Prozess; Datensätze und Teilergebnisse im Zwischenspeicher --cache,
// Standard <tmp>/pai-ml04-cache), damit jeder Schritt unter Last in einen Vordergrundbefehl passt:
//   echo 15 > /proc/self/autogroup; nice -n 15 node tools/ml/analysis-04.js --step <Schritt> [--cache DIR] [--doc]
//   Schritte: sim-main, sim-new, sim-fresh, sim-unseen, eval, frozen, masked, perm-feature, perm-group-gbm,
//   perm-group-other, render (führt zusammen ⇒ tests/results/ml-v04/analysis.json, TABELLEN.md; --doc füllt die
//   Tabellenblöcke in docs/ML_BERICHT_0.4.md); --step all führt alle nacheinander aus.
// Alle Zufallszahlen über src/core/rng.js mit festen Seeds (reproduzierbar).

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RowBuilder, simulateRows, datasetHash, jitterParams } from '../../src/ml/dataset.js';
import { predictAll } from '../../src/ml/models/common.js';
import { fallbackBayes } from '../../src/ml/models/bayes.js';
import { evaluatePredictions, bootstrapDelta } from '../../src/ml/metrics.js';
import { createPredictor } from '../../src/ml/predictor.js';
import { ModelRegistry, createFileStore, MODEL_FILE_FORMAT } from '../../src/ml/registry.js';
import { FEATURE_NAMES, DEFAULT_SPEC, CONTEXT_FEATURES, PROFILE_FEATURES, PROFILE_STATS, sitPriorOf, featurize } from '../../src/ml/features.js';
import { newMLProfile } from '../../src/ml/profile-stats.js';
import { ACTIONS, K, hashJSON, sha256Bytes } from '../../src/ml/util.js';
import { Rng } from '../../src/core/rng.js';
import { familyPlayer } from '../../src/sim/families.js';
import { datasetConfig } from './config.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const ANALYSIS_FORMAT = 'pai.mlanalysis/1';

// ------------------------------------------------------------------------------------------------ feste Einstellungen
/** Profile werden nach so vielen eigenen Händen eingefroren („wenige Hände je Gegner“). */
export const FREEZE_AT = [0, 10, 50, 200];
/** Modelle der Auswertungen mit eingefrorenen und maskierten Profilen (Rechenzeit). */
export const INCOMPLETE_MODELS = ['fallback', 'bayes-v1', 'sequence-v2', 'logreg-v3', 'gbm-v6', 'mlp-v7', 'ensemble-v8@0.2'];
/** Auswertung der eingefrorenen Profile nur auf Entscheidungen mit mindestens so vielen früheren Händen. */
export const FREEZE_MIN_EXP = 200;
export const EXP_BUCKETS = [[0, 1, '0'], [1, 10, '1–9'], [10, 25, '10–24'], [25, 50, '25–49'], [50, 100, '50–99'], [100, 200, '100–199'], [200, 400, '200–399'], [400, Infinity, '≥400']];
/** Mindestblockgröße (Zeilen) der Kalibrierungsblöcke für P(fold): gesamt und je Kontext. */
export const MIN_BLOCK = 200, MIN_BLOCK_CTX = 100;

/** Spaltenpositionen im Merkmalsvektor (features.js). */
export const COL = {
  hands: CONTEXT_FEATURES,
  stats: CONTEXT_FEATURES + 1,
  sit: CONTEXT_FEATURES + PROFILE_FEATURES,
  sitRec: CONTEXT_FEATURES + PROFILE_FEATURES + K + 1,
};

/** Merkmalsgruppen für die gruppenweise Permutations-Wichtigkeit (Zerlegung aller 78 Merkmale). */
export function featureGroups() {
  const idx = (pred) => FEATURE_NAMES.map((n, i) => [n, i]).filter(([n]) => pred(n)).map(([, i]) => i);
  return {
    'Straße': idx((n) => n.startsWith('st=')),
    'facing': idx((n) => n.startsWith('facing=')),
    'canCheck/canRaise': idx((n) => n === 'canCheck' || n === 'canRaise'),
    'Position': idx((n) => n.startsWith('pos=')),
    'Stack': idx((n) => n.startsWith('stack=')),
    'Gegnerzahl': idx((n) => n.startsWith('nOpp')),
    'PFA/IP': idx((n) => n === 'isPFA' || n === 'ip'),
    'Board': idx((n) => n.startsWith('tex=') || n === 'paired' || n.startsWith('suit=')),
    'Limper': idx((n) => n === 'limpers/4'),
    'Voraktion': idx((n) => n.startsWith('prev=')),
    'Handzahl': idx((n) => n === 'ln(1+Hände)'),
    'Profilkennzahlen': idx((n) => n.startsWith('profil:')),
    'Situationshistorie gesamt': idx((n) => n.startsWith('sit:')),
    'Situationshistorie vergessen': idx((n) => n.startsWith('sitRecent:')),
  };
}

/**
 * 0.4.0: neue Auswertungsgruppe „fresh04“ (Parameter vor der ersten Auswertung festgelegt, genau einmal ausgewertet, nie
 * für Auswahl, Training oder Kalibrierung): Familien spr, mimic, tilt, eq, polar mit neuen Parametern und stark gestörte
 * Grundtypen (σ = 0,6, Training σ = 0,25). 30 Testspieler + 1 Füllspieler. Jeder Aufruf erzeugt neue Spielerinstanzen.
 */
export function fresh04Players() {
  const P = [];
  const add = (fam, list) => list.forEach((p, i) => P.push({ ...familyPlayer(`f4${fam}${i}`, fam, p), label: fam }));
  add('spr', [{ type: 'nit', lowSpr: 3 }, { type: 'maniac', highSpr: 12 }, { type: 'calling', lowSpr: 6 }, { type: 'tag', lowSpr: 1.5, highSpr: 5, bluff: 0.3 }, { type: 'fish', bluff: 0.05 }]);
  add('mimic', [{ type: 'lag', k: 3 }, { type: 'calling', k: 2 }, { type: 'nit', k: 0.5 }, { type: 'maniac', k: 2.5 }, { type: 'tag', k: 1 }]);
  add('tilt', [{ type: 'nit', tiltType: 'maniac', tiltBB: 10 }, { type: 'calling', tiltType: 'lag', tiltBB: 20, tiltHands: 60 }, { type: 'tag', tiltType: 'fish', tiltBB: 15 }, { type: 'fish', tiltType: 'maniac', tiltBB: 40 }, { type: 'lag', tiltType: 'nit', tiltBB: 25 }]);
  add('eq', [{ open: 0.4, bluff: 0.4, callMargin: -0.05 }, { open: 0.12, valueEq: 0.75 }, { open: 0.26, threeBet: 0.15, size: 1.0 }, { open: 0.3, callMargin: 0.1, bluff: 0.1 }, { open: 0.18, raiseEq: 0.7, bluff: 0.25 }]);
  add('polar', [{ type: 'lag', bluff: 0.5, callMed: 0.5 }, { type: 'nit', bluff: 0.1, gamma: 0.5 }, { type: 'fish', callMed: 0.9, big: 0.6 }, { type: 'maniac', bluff: 0.6, raiseStrong: 0.8 }, { type: 'calling', callMed: 1.0, gamma: 1.8 }]);
  const rng = new Rng('ml-v04-fresh:jitter');
  ['tag', 'nit', 'lag', 'fish', 'maniac'].forEach((t, i) => P.push({ id: `f4j${i}`, type: t, label: 'gestört σ0,6', params: jitterParams(t, rng, 0.6) }));
  P.push({ id: 'f4x0', type: 'tag', label: 'Füllspieler' });
  return P;
}
export function fresh04Config() {
  return {
    gen: { seed: 'ml-v04-fresh', ns: 'sim', hands: 5200, tableSize: 6, sessionHands: 150, rotate: true },
    players: new Rng('ml-v04-fresh:order').shuffle(fresh04Players()),
    test: fresh04Players().filter((p) => p.id !== 'f4x0').map((p) => p.id),
  };
}

// ------------------------------------------------------------------------------------------------ Datensatz-Hilfen
/** Teildatensatz aus Zeilenindizes (Wiederholungen erlaubt, z. B. Bootstrap über Trainingsspieler). */
export function selectRows(ds, idx) {
  const n = idx.length, Dd = ds.D;
  const X = new Float64Array(n * Dd), cLife = new Float64Array(n * K), cRec = ds.cRec.map(() => new Float64Array(n * K));
  const y = new Uint8Array(n), mask = new Uint8Array(n), sit = new Uint16Array(n), prev = new Uint8Array(n);
  const player = new Int32Array(n), st = new Uint8Array(n), exp = new Int32Array(n), phase = new Uint8Array(n);
  for (let t = 0; t < n; t++) {
    const i = idx[t];
    X.set(ds.X.subarray(i * Dd, i * Dd + Dd), t * Dd);
    cLife.set(ds.cLife.subarray(i * K, i * K + K), t * K);
    ds.cRec.forEach((r, h) => cRec[h].set(r.subarray(i * K, i * K + K), t * K));
    y[t] = ds.y[i]; mask[t] = ds.mask[i]; sit[t] = ds.sit[i]; prev[t] = ds.prev[i]; player[t] = ds.player[i]; st[t] = ds.st[i]; exp[t] = ds.exp[i]; phase[t] = ds.phase[i];
  }
  return withoutCache({ ...ds, n, X, cLife, cRec, y, mask, sit, prev, player, st, exp, phase, raw: [], snapshots: [] });
}

/** Abgeleitete Datensätze dürfen den Klassen-Zwischenspeicher des Originals (tree.js prepareBins: ds._bins) nicht erben. */
export function withoutCache(ds) { delete ds._bins; return ds; }

/**
 * Gezielt fehlende Profilinformation (Kopie des Datensatzes, bitgleich zu featurize mit dem entsprechenden Profil):
 *  - 'empty'   kein Profil (neuer Gegner)                         ≡ featurize(ctx, null)
 *  - 'noSit'   Kennzahlen vorhanden, Situationszähler fehlen      ≡ Profil im Format von src/memory/profile.js
 *  - 'noStats' Situationszähler vorhanden, Kennzahlen fehlen      ≡ ML-Profil mit stats = {}
 */
export function maskFeatures(ds, mode, spec = DEFAULT_SPEC) {
  if (!['empty', 'noSit', 'noStats'].includes(mode)) throw new Error(`maskFeatures: unbekannter Modus ${mode}`);
  const out = withoutCache({ ...ds, X: ds.X.slice(), cLife: ds.cLife.slice(), cRec: ds.cRec.map((r) => r.slice()) });
  const Dd = ds.D, X = out.X;
  const statVal = PROFILE_STATS.map((k) => (0 + spec.statPrior[k] * spec.statStrength) / (0 + spec.statStrength));
  for (let i = 0; i < ds.n; i++) {
    const o = i * Dd;
    if (mode === 'empty') X[o + COL.hands] = Math.log1p(0);
    if (mode === 'empty' || mode === 'noStats') for (let j = 0; j < statVal.length; j++) X[o + COL.stats + j] = statVal[j];
    if (mode === 'empty' || mode === 'noSit') {
      const m = ds.mask[i];
      const prior = sitPriorOf(spec, ds.sitKeys[ds.sit[i]], m);
      for (const base of [COL.sit, COL.sitRec]) {
        for (let k = 0; k < K; k++) X[o + base + k] = m & (1 << k) ? Math.log((0 + spec.sitStrength * prior[k]) / (0 + spec.sitStrength)) : 0;
        X[o + base + K] = Math.log1p(0);
      }
      out.cLife.fill(0, i * K, i * K + K);
      for (const r of out.cRec) r.fill(0, i * K, i * K + K);
    }
  }
  return out;
}

/**
 * RowBuilder mit eingefrorenen Profilen: Das Profil eines Spielers wird nach freezeAt eigenen Händen nicht mehr
 * fortgeschrieben (Merkmale aller späteren Entscheidungen nutzen nur die ersten freezeAt Hände – strikt frühere Hände,
 * keine Leckage). Die Zeilen entsprechen 1:1 denen eines gewöhnlichen RowBuilder mit derselben Auswahl; trueExp ist die
 * tatsächliche Zahl früherer Hände (exp des gewöhnlichen RowBuilder).
 */
export class FrozenRowBuilder extends RowBuilder {
  constructor(o = {}) {
    super(o);
    if (!(o.freezeAt >= 0)) throw new Error('FrozenRowBuilder: freezeAt fehlt');
    this.freezeAt = o.freezeAt;
    this.frozen = new Map();
    this.trueHands = new Map();
    this.trueExp = [];
  }
  addHand(hand) {
    const before = new Map([...this.profiles].map(([k, P]) => [k, P.hands]));
    const r0 = this.cols.y.length;
    super.addHand(hand);
    const keys = [...this.playerIds.keys()];
    for (let r = r0; r < this.cols.y.length; r++) this.trueExp.push(this.trueHands.get(keys[this.cols.player[r]]) ?? 0);
    for (const [k, P] of this.profiles) {
      const b = before.get(k);
      if (b !== undefined && P.hands === b) continue; // nicht an dieser Hand beteiligt
      this.trueHands.set(k, (this.trueHands.get(k) ?? 0) + 1);
      if (!this.frozen.has(k)) {
        if (P.hands === this.freezeAt) this.frozen.set(k, structuredClone(P));
        else if (this.freezeAt === 0) this.frozen.set(k, newMLProfile());
      }
      const F = this.frozen.get(k);
      if (F && P.hands !== F.hands) this.profiles.set(k, structuredClone(F));
    }
  }
  finish() {
    const ds = super.finish();
    ds.frozenExp = ds.exp; // Handzahl des eingefrorenen Profils
    ds.exp = Int32Array.from(this.trueExp);
    ds.freezeAt = this.freezeAt;
    return ds;
  }
}

// ------------------------------------------------------------------------------------------------ Kennzahlen
const LN_EPS = 1e-15;
const clampP = (p) => Math.min(1 - LN_EPS, Math.max(LN_EPS, p));

/** ECE aus Klassensummen gleich breiter Klassen; benachbarte Klassen werden zusammengefasst, bis jeder Block ≥ minBlock. */
export function eceFromBins(N, SP, SO, minBlock, bins = N.length) {
  const blocks = [];
  let cur = null;
  for (let b = 0; b < bins; b++) {
    if (!(N[b] > 0)) continue;
    if (!cur) cur = { lo: b / bins, hi: 0, n: 0, sp: 0, so: 0 };
    cur.n += N[b]; cur.sp += SP[b]; cur.so += SO[b]; cur.hi = (b + 1) / bins;
    if (cur.n >= minBlock) { blocks.push(cur); cur = null; }
  }
  if (cur) {
    if (blocks.length) { const L = blocks[blocks.length - 1]; L.n += cur.n; L.sp += cur.sp; L.so += cur.so; L.hi = cur.hi; } else blocks.push(cur);
  }
  const tot = blocks.reduce((a, b) => a + b.n, 0);
  let ece = 0;
  for (const b of blocks) ece += (b.n / tot) * Math.abs(b.so / b.n - b.sp / b.n);
  return { ece: tot ? ece : null, blocks: blocks.map((b) => ({ range: `${b.lo.toFixed(1)}–${b.hi.toFixed(1)}`, n: b.n, meanPred: b.sp / b.n, observed: b.so / b.n })) };
}

/** Binäre Kalibrierung (Vorhersage p, Ereignis y ∈ {0,1}) mit Mindestblockgröße; optional Gewichte je Zeile. */
export function binaryCalibration(p, y, { bins = 10, minBlock = MIN_BLOCK, w = null } = {}) {
  const N = new Float64Array(bins), SP = new Float64Array(bins), SO = new Float64Array(bins);
  for (let t = 0; t < p.length; t++) {
    const wt = w ? w[t] : 1;
    if (!wt) continue;
    const b = Math.min(bins - 1, Math.floor(p[t] * bins));
    N[b] += wt; SP[b] += wt * p[t]; SO[b] += wt * y[t];
  }
  return eceFromBins(N, SP, SO, minBlock, bins);
}

/** Zeilen, in denen fold legal ist: P(fold), Ereignis und Spieler. */
export function foldData(P, ds, idx = null) {
  const rows = [];
  const n = idx ? idx.length : ds.n;
  for (let t = 0; t < n; t++) { const i = idx ? idx[t] : t; if (ds.mask[i] & 1) rows.push(i); }
  const p = new Float64Array(rows.length), y = new Uint8Array(rows.length), player = new Int32Array(rows.length);
  rows.forEach((i, t) => { p[t] = P[i * K]; y[t] = ds.y[i] === 0 ? 1 : 0; player[t] = ds.player[i]; });
  return { rows: Int32Array.from(rows), p, y, player };
}

/** Log Loss je Spieler (Summe und Anzahl), gesamt oder binär für P(fold) auf Zeilen mit legalem Fold. */
export function playerLoss(P, ds, { fold = false, idx = null } = {}) {
  const ll = new Float64Array(ds.players.length), n = new Float64Array(ds.players.length);
  const N = idx ? idx.length : ds.n;
  for (let t = 0; t < N; t++) {
    const i = idx ? idx[t] : t;
    const pl = ds.player[i];
    if (fold) {
      if (!(ds.mask[i] & 1)) continue;
      const p = clampP(P[i * K]);
      ll[pl] -= ds.y[i] === 0 ? Math.log(p) : Math.log(1 - p);
    } else ll[pl] -= Math.log(Math.max(LN_EPS, P[i * K + ds.y[i]]));
    n[pl]++;
  }
  return { ll, n };
}
const sumLL = (L) => { let a = 0, b = 0; for (let p = 0; p < L.n.length; p++) { a += L.ll[p]; b += L.n[p]; } return b ? a / b : null; };

/** Kennzahlen je Aktion: Anteil beobachtet/vorhergesagt, Trefferquote (recall), Genauigkeit (precision), Brier, ECE. */
export function perActionMetrics(P, ds, idx = null) {
  const out = {};
  const n = idx ? idx.length : ds.n;
  for (let k = 0; k < K; k++) {
    let nL = 0, obs = 0, sp = 0, hit = 0, predK = 0, predKok = 0, br = 0;
    const p = [], y = [];
    for (let t = 0; t < n; t++) {
      const i = idx ? idx[t] : t;
      const m = ds.mask[i];
      if (!(m & (1 << k))) continue;
      nL++;
      const pk = P[i * K + k], yk = ds.y[i] === k ? 1 : 0;
      obs += yk; sp += pk; br += (pk - yk) * (pk - yk);
      let best = -1, bp = -1;
      for (let c = 0; c < K; c++) if (m & (1 << c) && P[i * K + c] > bp) { bp = P[i * K + c]; best = c; }
      if (best === k) { predK++; if (yk) predKok++; }
      if (yk && best === k) hit++;
      p.push(pk); y.push(yk);
    }
    if (!nL) continue;
    out[ACTIONS[k]] = { legalRows: nL, observed: obs / nL, meanPred: sp / nL, recall: obs ? hit / obs : null, precision: predK ? predKok / predK : null, brier: br / nL, ece: binaryCalibration(p, y, { minBlock: MIN_BLOCK }).ece };
  }
  return out;
}

/** Mittlere Entropie der Vorhersagen (nats); bei guter Kalibrierung ≈ Log Loss. */
export function meanEntropy(P, ds, idx = null) {
  let s = 0;
  const n = idx ? idx.length : ds.n;
  for (let t = 0; t < n; t++) { const i = idx ? idx[t] : t; for (let k = 0; k < K; k++) { const p = P[i * K + k]; if (p > 0) s -= p * Math.log(p); } }
  return s / n;
}

const FACING_COLS = FEATURE_NAMES.map((nm, i) => [nm, i]).filter(([nm]) => nm.startsWith('facing='));
const NOPP_COLS = ['nOpp=1', 'nOpp=2', 'nOpp=3+'].map((nm) => FEATURE_NAMES.indexOf(nm));
const STREETS = ['preflop', 'flop', 'turn', 'river'];
export const expBucketOf = (e) => EXP_BUCKETS.find(([a, b]) => e >= a && e < b)[2];
/** Kontexte einer Zeile für die Zuverlässigkeit von P(fold): Straße, facing, Gegnerzahl, Erfahrung (frühere Hände). */
export function contextsOf(ds, i) {
  const o = i * ds.D;
  const fac = FACING_COLS.find(([, c]) => ds.X[o + c] === 1);
  const nopp = NOPP_COLS.findIndex((c) => ds.X[o + c] === 1);
  return [`Straße ${STREETS[ds.st[i]]}`, `facing ${fac ? fac[0].slice(7) : '?'}`, `Gegner ${['1', '2', '3+'][nopp] ?? '?'}`, `Hände ${expBucketOf(ds.exp[i])}`];
}

/**
 * P(fold) gesondert: binärer Log Loss, Brier, mittlere Vorhersage gegen beobachtete Fold-Rate, ECE mit Mindestblockgröße
 * (dazu die bei perfekter Kalibrierung mit derselben Stichprobe erwartete ECE und ein Bootstrap-Intervall über Spieler)
 * sowie Zuverlässigkeit je Kontext (mittlere Abweichung Vorhersage − Beobachtung mit Bootstrap-Intervall über Spieler).
 */
export function foldReport(P, ds, { seed, eceB = 400, perfectSims = 200, contexts = true } = {}) {
  // eceB: Zahl der Bootstrap-Wiederholungen über Spieler für die Intervalle der mittleren Abweichung (gesamt, je Kontext).
  // Die ECE selbst erhält kein Bootstrap-Intervall (Betragsstatistik, unter Wiederziehen nach oben verzerrt);
  // Vergleichsmaßstab ist die bei perfekter Kalibrierung erwartete ECE.
  const fd = foldData(P, ds);
  const nF = fd.p.length;
  if (!nF) return null;
  let ll = 0, br = 0, sp = 0, so = 0;
  for (let t = 0; t < nF; t++) { const p = clampP(fd.p[t]); ll -= fd.y[t] ? Math.log(p) : Math.log(1 - p); br += (fd.p[t] - fd.y[t]) ** 2; sp += fd.p[t]; so += fd.y[t]; }
  const cal = binaryCalibration(fd.p, fd.y, { minBlock: MIN_BLOCK });
  // ECE bei perfekter Kalibrierung (Ereignisse aus den eigenen Vorhersagen gezogen)
  const rng = new Rng(`${seed}:perfect`);
  const ys = new Uint8Array(nF);
  const perf = [];
  for (let s = 0; s < perfectSims; s++) { for (let t = 0; t < nF; t++) ys[t] = rng.float() < fd.p[t] ? 1 : 0; perf.push(binaryCalibration(fd.p, ys, { minBlock: MIN_BLOCK }).ece); }
  perf.sort((a, b) => a - b);
  // Bootstrap über Spieler: Klassensummen je Spieler
  const bins = 10, nP = ds.players.length;
  const pb = { N: new Float64Array(nP * bins), SP: new Float64Array(nP * bins), SO: new Float64Array(nP * bins) };
  const ctxKeys = new Map();
  const ctxAgg = []; // je Kontext: Float64Array(nP * 3) (n, Summe p, Summe y)
  for (let t = 0; t < nF; t++) {
    const pl = fd.player[t], b = Math.min(bins - 1, Math.floor(fd.p[t] * bins));
    pb.N[pl * bins + b]++; pb.SP[pl * bins + b] += fd.p[t]; pb.SO[pl * bins + b] += fd.y[t];
    if (contexts) for (const c of contextsOf(ds, fd.rows[t])) {
      let j = ctxKeys.get(c);
      if (j === undefined) { j = ctxAgg.length; ctxKeys.set(c, j); ctxAgg.push({ a: new Float64Array(nP * 3), pb: { N: new Float64Array(nP * bins), SP: new Float64Array(nP * bins), SO: new Float64Array(nP * bins) } }); }
      const A = ctxAgg[j];
      A.a[pl * 3] += 1; A.a[pl * 3 + 1] += fd.p[t]; A.a[pl * 3 + 2] += fd.y[t];
      A.pb.N[pl * bins + b]++; A.pb.SP[pl * bins + b] += fd.p[t]; A.pb.SO[pl * bins + b] += fd.y[t];
    }
  }
  const players = [...new Set(fd.player)];
  const brng = new Rng(`${seed}:boot`);
  const diffBoot = [];
  const ctxBoot = ctxAgg.map(() => []);
  const mult = new Float64Array(nP);
  const N = new Float64Array(bins), SP = new Float64Array(bins), SO = new Float64Array(bins);
  for (let r = 0; r < eceB; r++) {
    mult.fill(0);
    for (let q = 0; q < players.length; q++) mult[players[brng.int(players.length)]]++;
    N.fill(0); SP.fill(0); SO.fill(0);
    for (const pl of players) if (mult[pl]) for (let b = 0; b < bins; b++) { N[b] += mult[pl] * pb.N[pl * bins + b]; SP[b] += mult[pl] * pb.SP[pl * bins + b]; SO[b] += mult[pl] * pb.SO[pl * bins + b]; }
    { let n = 0, s1 = 0, s2 = 0; for (let b = 0; b < bins; b++) { n += N[b]; s1 += SP[b]; s2 += SO[b]; } if (n) diffBoot.push((s1 - s2) / n); }
    ctxAgg.forEach((A, j) => {
      let n = 0, s1 = 0, s2 = 0;
      for (const pl of players) if (mult[pl]) { n += mult[pl] * A.a[pl * 3]; s1 += mult[pl] * A.a[pl * 3 + 1]; s2 += mult[pl] * A.a[pl * 3 + 2]; }
      if (n) ctxBoot[j].push((s1 - s2) / n);
    });
  }
  const q = (arr, p) => { if (!arr.length) return null; const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.max(0, Math.floor(p * s.length)))]; };
  const out = {
    rows: nF, players: players.length, logLoss: ll / nF, brier: br / nF, meanPred: sp / nF, observed: so / nF,
    diff: (sp - so) / nF, diffCI: diffBoot.length ? [q(diffBoot, 0.025), q(diffBoot, 0.975)] : null,
    ece: cal.ece, ecePerfect: { mean: perf.reduce((a, v) => a + v, 0) / perf.length, q95: q(perf, 0.95) }, blocks: cal.blocks,
  };
  if (contexts) {
    out.contexts = {};
    for (const [c, j] of [...ctxKeys].sort((a, b) => a[0].localeCompare(b[0]))) {
      const A = ctxAgg[j];
      let n = 0, s1 = 0, s2 = 0, pls = 0;
      for (const pl of players) if (A.a[pl * 3]) { n += A.a[pl * 3]; s1 += A.a[pl * 3 + 1]; s2 += A.a[pl * 3 + 2]; pls++; }
      const Nc = new Float64Array(bins), SPc = new Float64Array(bins), SOc = new Float64Array(bins);
      for (const pl of players) for (let b = 0; b < bins; b++) { Nc[b] += A.pb.N[pl * bins + b]; SPc[b] += A.pb.SP[pl * bins + b]; SOc[b] += A.pb.SO[pl * bins + b]; }
      out.contexts[c] = { n, players: pls, meanPred: s1 / n, observed: s2 / n, diff: (s1 - s2) / n, diffCI: ctxBoot[j].length ? [q(ctxBoot[j], 0.025), q(ctxBoot[j], 0.975)] : null, ece: eceFromBins(Nc, SPc, SOc, MIN_BLOCK_CTX).ece };
    }
  }
  return out;
}

/** Bootstrap über Spieler: Anteil der Wiederholungen, in denen jedes Modell den kleinsten Log Loss hat. */
export function rankStability(losses, { B = 1000, seed = 'ml04-rank' } = {}) {
  const names = Object.keys(losses);
  const nP = losses[names[0]].n.length;
  const players = [];
  for (let p = 0; p < nP; p++) if (losses[names[0]].n[p] > 0) players.push(p);
  const rng = new Rng(seed);
  const best = Object.fromEntries(names.map((m) => [m, 0]));
  const rankSum = Object.fromEntries(names.map((m) => [m, 0]));
  const mult = new Float64Array(nP);
  for (let r = 0; r < B; r++) {
    mult.fill(0);
    for (let q = 0; q < players.length; q++) mult[players[rng.int(players.length)]]++;
    const v = names.map((m) => { let a = 0, b = 0; for (const p of players) if (mult[p]) { a += mult[p] * losses[m].ll[p]; b += mult[p] * losses[m].n[p]; } return [m, a / b]; });
    v.sort((x, y) => x[1] - y[1]);
    best[v[0][0]]++;
    v.forEach(([m], i) => { rankSum[m] += i + 1; });
  }
  return Object.fromEntries(names.map((m) => [m, { pBest: best[m] / B, meanRank: rankSum[m] / B }]));
}

/** Spalten innerhalb gleicher Aktionsmaske gemeinsam permutieren (gleiche Permutation für alle Spalten der Gruppe). */
export function permuteColumns(ds, cols, rng) {
  const X = ds.X.slice(), Dd = ds.D;
  const strata = new Map();
  for (let i = 0; i < ds.n; i++) { const m = ds.mask[i]; let a = strata.get(m); if (!a) strata.set(m, (a = [])); a.push(i); }
  for (const rows of strata.values()) {
    const perm = rng.shuffle(rows.slice());
    for (let t = 0; t < rows.length; t++) { const i = rows[t], j = perm[t]; for (const c of cols) X[i * Dd + c] = ds.X[j * Dd + c]; }
  }
  return withoutCache({ ...ds, X });
}

/**
 * Permutations-Wichtigkeit: mittlere Zunahme des Log Loss (gesamt und binär für P(fold)), wenn die Spalten cols innerhalb
 * gleicher Aktionsmaske permutiert werden; Intervall über Spieler (gepaarter Bootstrap).
 */
export function permutationImportance(model, ds, cols, { seed, repeats = 2, B = 1000, base = null } = {}) {
  const P0 = base || predictAll(model, ds);
  const L0 = playerLoss(P0, ds), F0 = playerLoss(P0, ds, { fold: true });
  const nP = ds.players.length;
  const La = { ll: new Float64Array(nP), n: L0.n }, Fa = { ll: new Float64Array(nP), n: F0.n };
  for (let r = 0; r < repeats; r++) {
    const P = predictAll(model, permuteColumns(ds, cols, new Rng(`${seed}:${r}`)));
    const L = playerLoss(P, ds), F = playerLoss(P, ds, { fold: true });
    for (let p = 0; p < nP; p++) { La.ll[p] += L.ll[p] / repeats; Fa.ll[p] += F.ll[p] / repeats; }
  }
  const summarize = (A, Z, s) => {
    const d = bootstrapDelta(A, Z, { B, seed: s });
    let worse = 0;
    for (let p = 0; p < nP; p++) if (Z.n[p] > 0 && A.ll[p] - Z.ll[p] > 0) worse++;
    return { delta: d.delta, lo: d.lo, hi: d.hi, players: d.players, playersWorse: worse };
  };
  return { all: summarize(La, L0, `${seed}:bootA`), fold: summarize(Fa, F0, `${seed}:bootF`) };
}

/** Merkmale, die ein Baum-Ensemble (gbm/forest/tree) tatsächlich verwendet; null für andere Modelle. */
export function usedFeatures(model) {
  const trees = model.kind === 'gbm' ? model.rounds.flat() : model.kind === 'forest' ? model.trees : model.kind === 'tree' ? [model.tree] : null;
  if (!trees) return null;
  const s = new Set();
  for (const t of trees) for (const f of t.f) if (f >= 0) s.add(f);
  return s;
}

/** Prüfsumme wie im Modellregister (registry.js: hashJSON über {format, id, ...toJSON()}). */
export const registryChecksum = (model, id) => hashJSON({ format: MODEL_FILE_FORMAT, id, ...model.toJSON() });

// ------------------------------------------------------------------------------------------------ Hauptlauf in Schritten
const r6 = (x) => (typeof x === 'number' && Number.isFinite(x) ? Number(x.toPrecision(6)) : x);
const R6 = (o) => JSON.parse(JSON.stringify(o, (k, v) => r6(v)));
const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null);

/** Umfang 0.4.0 (an die verfügbare Rechenzeit angepasst: 2 Kerne, vorrangig Strategie-Simulationen, nice 15). */
export const GROUPS = ['testKnown', 'testUnseen', 'testNew', 'fresh04'];
export const FROZEN_GROUPS = ['testKnown', 'testNew'];
export const MASK_GROUPS = ['testKnown', 'testNew', 'fresh04'];
export const SETTINGS = { B: 2000, rankB: 1000, eceB: 400, perfectSims: 100, permRepeats: 2, permFeatureRepeats: 1, permEnsembleRepeats: 1, permB: 1000 };
export const ROLE = {
  testKnown: 'bekannte Typen (Übernahmeprüfung 0.3.0)',
  testUnseen: 'unbekannte Strategien 0.2.0 (Übernahmeprüfung 0.3.0)',
  testNew: 'neue Familien 0.3.0 – bereits einmal ausgewertet, mit korrigiertem TiltBot (B-10) neu erzeugt; nicht unberührt',
  fresh04: 'neue Gruppe 0.4.0 – Parameter vorab festgelegt, hier erstmals ausgewertet; nur berichtet',
};
export const STEPS = ['sim-main', 'sim-new', 'sim-fresh', 'sim-unseen', 'eval', 'frozen', 'masked', 'perm-feature', 'perm-group-gbm', 'perm-group-other', 'render'];
/** Nicht ausgeführt (Rechenzeit) – offen, nicht bestanden. */
export const NOT_RUN = [
  'Trainings-Seeds (gbm, forest, mlp) und Bootstrap über Trainingsspieler: nicht ausgeführt (Rechenzeit unter Last); die Seed-Option in gbm.js/forest.js ist vorbereitet (Standard bitgleich, Test V4-ML5)',
  'forest-v5 und Ensemble 0.3.0 (in 0.3.0 ohne Gewichte registriert; Nachtraining braucht train/val/calib): nicht ausgewertet',
  'Nachtraining von gbm-v6 mit Prüfsummenvergleich: nicht ausgeführt',
  'Gruppen val, calib, testShift: nicht neu ausgewertet (Werte 0.3.0 in tests/results/ml-v03/compare.json)',
];

const ARR = ['X', 'cLife', 'y', 'mask', 'sit', 'prev', 'player', 'st', 'exp', 'phase'];
const TYPED = { Float64Array, Uint8Array, Uint16Array, Int32Array };
/** Datensatz in den Zwischenspeicher schreiben (Spalten binär, Rest JSON). */
export function saveDataset(dir, name, ds) {
  const meta = { name, format: ds.format, n: ds.n, D: ds.D, K: ds.K, sitKeys: ds.sitKeys, players: ds.players, halfLives: ds.halfLives, hands: ds.hands, dropped: ds.dropped, nRec: ds.cRec.length, raw: ds.raw || [], hash: ds.hash || null, types: {} };
  const cols = Object.fromEntries([...ARR.map((k) => [k, ds[k]]), ...ds.cRec.map((r, i) => [`cRec${i}`, r])]);
  for (const [k, a] of Object.entries(cols)) { meta.types[k] = a.constructor.name; writeFileSync(join(dir, `${name}.${k}.bin`), new Uint8Array(a.buffer, a.byteOffset, a.byteLength)); }
  writeFileSync(join(dir, `${name}.json`), JSON.stringify(meta));
}
export function loadDataset(dir, name) {
  const meta = JSON.parse(readFileSync(join(dir, `${name}.json`), 'utf8'));
  const get = (k) => { const b = readFileSync(join(dir, `${name}.${k}.bin`)); return new TYPED[meta.types[k]](b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
  const ds = { format: meta.format, n: meta.n, D: meta.D, K: meta.K, sitKeys: meta.sitKeys, players: meta.players, halfLives: meta.halfLives, hands: meta.hands, dropped: meta.dropped, raw: meta.raw, snapshots: [], hash: meta.hash };
  for (const k of ARR) ds[k] = get(k);
  ds.cRec = [...Array(meta.nRec).keys()].map((i) => get(`cRec${i}`));
  return ds;
}

function setup() {
  const cfg = datasetConfig('v03');
  const fresh = fresh04Config();
  const labels = new Map();
  for (const part of [cfg.main, cfg.unseen, cfg.testNew, fresh]) for (const p of part.players) labels.set(`sim/${p.id}`, p.label);
  return { cfg, fresh, labels };
}

async function loadModels() {
  const reg = await ModelRegistry.open(createFileStore(join(ROOT, 'models')));
  const ref = await ModelRegistry.open(createFileStore(join(ROOT, 'models/ref-0.2.0')));
  if (reg.index.active !== 'gbm-v6') throw new Error(`Aktives Modell ist ${reg.index.active}, erwartet gbm-v6`);
  const M = { fallback: fallbackBayes(DEFAULT_SPEC) }, info = { fallback: { label: 'Rückfall ohne Modell (Bayes auf Populations-Prior, α = 10)', source: 'src/ml/models/bayes.js fallbackBayes' } };
  for (const id of ['bayes-v1', 'sequence-v2', 'logreg-v3', 'tree-v4', 'gbm-v6', 'mlp-v7']) {
    M[id] = await reg.loadModel(id); // prüft die Prüfsumme
    const e = reg.get(id);
    info[id] = { label: e.label, source: `models/${id}.json (Register 0.3.0, Status ${e.status})`, checksum: e.checksum, status: e.status };
  }
  M['ensemble-v8@0.2'] = await ref.loadModel('ensemble-v8');
  const e8 = ref.get('ensemble-v8');
  info['ensemble-v8@0.2'] = { label: 'Ensemble 0.2.0 (aktives Modell 0.2.0: logreg, forest, gbm, mlp; trainiert auf Seed ml-final-1, Temperatur auf dessen val)', source: `models/ref-0.2.0/ensemble-v8.json (Register 0.2.0, Status ${e8.status})`, checksum: e8.checksum, status: e8.status };
  for (const m of Object.keys(M)) Object.assign(info[m], { kind: M[m].kind, T: M[m].T, params: M[m].paramCount() });
  return { M, info, activeModel: reg.index.active, activeHistory: reg.index.activeHistory };
}

/** Simulationsschritte: ein Datensatz je Schritt (wie compare.js, Modus v03), bei FROZEN_GROUPS zusätzlich eingefrorene Profile. */
async function simStep(step, { cfg, fresh }, cache, log) {
  const keyOf = (id) => `sim/${id}`;
  const v03 = JSON.parse(readFileSync(join(ROOT, 'tests/results/ml-v03/compare.json'), 'utf8'));
  const setOf = (ids) => { const s = new Set(ids.map(keyOf)); return (k) => s.has(k); };
  const S = {
    'sim-main': { name: 'testKnown', part: cfg.main, include: setOf(Object.entries(cfg.main.split).filter(([, v]) => v === 'testKnown').map(([id]) => id)), raw: true },
    'sim-new': { name: 'testNew', part: cfg.testNew, include: setOf(cfg.testNew.test) },
    'sim-unseen': { name: 'testUnseen', part: cfg.unseen, include: setOf(cfg.unseen.test) },
    'sim-fresh': { name: 'fresh04', part: fresh, include: setOf(fresh.test) },
  }[step];
  const frozen = FROZEN_GROUPS.includes(S.name);
  const builders = { [S.name]: new RowBuilder({ include: S.include, snapshotAt: cfg.snapshotHands, ...(S.raw ? { sampleEvery: 10, maxRaw: 2000 } : {}) }) };
  if (frozen) for (const f of FREEZE_AT) builders[`frz${f}`] = new FrozenRowBuilder({ include: S.include, freezeAt: f });
  const res = simulateRows({ ...S.part.gen, players: S.part.players }, builders);
  const base = res.data[S.name];
  if (!base.n) throw new Error(`Datensatz ${S.name} leer`);
  base.hash = await datasetHash(base);
  const ref = v03.data.datasets[S.name];
  const out = { dataset: { name: S.name, rows: base.n, players: base.players.length, hands: base.hands, hash: base.hash, hashV03: ref ? ref.hash : null, sameAsV03: ref ? ref.hash === base.hash : null, playerKeys: base.players } };
  log(`Datensatz ${S.name}: ${base.n} Zeilen, ${base.players.length} Spieler, Hash ${base.hash.slice(0, 12)}${ref ? (ref.hash === base.hash ? ' = 0.3.0' : ` ≠ 0.3.0 (${ref.hash.slice(0, 12)})`) : ' (neu)'}`);
  saveDataset(cache, S.name, base);
  if (frozen) {
    const idx = Int32Array.from([...Array(base.n).keys()].filter((i) => base.exp[i] >= FREEZE_MIN_EXP));
    saveDataset(cache, `${S.name}.full`, selectRows(base, idx));
    for (const f of FREEZE_AT) {
      const fz = res.data[`frz${f}`];
      if (fz.n !== base.n || fz.players.join() !== base.players.join()) throw new Error(`Eingefrorene Zeilen ${S.name}/${f} passen nicht`);
      for (let i = 0; i < base.n; i++) {
        if (fz.y[i] !== base.y[i] || fz.mask[i] !== base.mask[i] || fz.exp[i] !== base.exp[i] || fz.player[i] !== base.player[i]) throw new Error(`Zeile ${i} ${S.name}/${f} weicht ab`);
        if (base.exp[i] <= f) for (let j = 0; j < base.D; j++) if (fz.X[i * base.D + j] !== base.X[i * base.D + j]) throw new Error(`Merkmale ${S.name}/${f} Zeile ${i} vor dem Einfrieren verschieden`);
      }
      saveDataset(cache, `${S.name}.frz${f}`, selectRows(fz, idx));
    }
    out.frozen = { rows: idx.length, minExp: FREEZE_MIN_EXP, levels: FREEZE_AT, aligned: true };
    log(`Eingefrorene Profile ${S.name}: ${idx.length} Entscheidungen mit ≥ ${FREEZE_MIN_EXP} früheren Händen, ausgerichtet und geprüft`);
  }
  return out;
}

/** Bewertung aller Modelle auf allen Gruppen: Kennzahlen, P(fold), Paarvergleiche, Rang, Familien, Erfahrung, API-Proben. */
async function evalStep({ labels }, cache, log) {
  const S = SETTINGS, REF = 'gbm-v6';
  const DS = Object.fromEntries(GROUPS.map((g) => [g, loadDataset(cache, g)]));
  const seen = new Map();
  for (const [g, ds] of Object.entries(DS)) for (const p of ds.players) { if (seen.has(p)) throw new Error(`Spieler ${p} in ${seen.get(p)} und ${g}`); seen.set(p, g); }
  const { M, info, activeModel, activeHistory } = await loadModels();
  const MODELS = Object.keys(M);
  const PRED = {}, evals = {}, losses = {}, foldLosses = {}, fold = {};
  for (const m of MODELS) {
    PRED[m] = {}; evals[m] = {}; losses[m] = {}; foldLosses[m] = {}; fold[m] = {};
    for (const g of GROUPS) {
      const P = predictAll(M[m], DS[g]);
      PRED[m][g] = P;
      const ev = evaluatePredictions(P, DS[g]);
      if (ev.invalidRows) throw new Error(`${m}/${g}: ${ev.invalidRows} ungültige Zeilen`);
      losses[m][g] = ev.perPlayer;
      foldLosses[m][g] = playerLoss(P, DS[g], { fold: true });
      evals[m][g] = { n: ev.n, logLoss: ev.logLoss, brier: ev.brier, accuracy: ev.accuracy, ece: ev.ece, classwiseEce: ev.classwiseEce, byStreet: ev.byStreet, entropy: meanEntropy(P, DS[g]), perAction: perActionMetrics(P, DS[g]) };
      fold[m][g] = foldReport(P, DS[g], { seed: `ml04-fold:${m}:${g}`, eceB: S.eceB, perfectSims: S.perfectSims });
    }
    log(`${m}: LL bekannt ${evals[m].testKnown.logLoss.toFixed(4)}, neu ${evals[m].testNew.logLoss.toFixed(4)}, fresh04 ${evals[m].fresh04.logLoss.toFixed(4)}`);
  }
  const pairwise = {}, ranks = {}, mlpVs = {};
  for (const g of GROUPS) {
    pairwise[g] = {}; mlpVs[g] = {};
    for (const m of MODELS) {
      if (m !== REF) {
        const d = bootstrapDelta(losses[m][g], losses[REF][g], { B: S.B, seed: `ml04-boot:${g}` });
        const f = bootstrapDelta(foldLosses[m][g], foldLosses[REF][g], { B: S.B, seed: `ml04-bootf:${g}` });
        pairwise[g][m] = { all: { delta: d.delta, lo: d.lo, hi: d.hi, players: d.players, playersBetter: d.playersBetter }, fold: { delta: f.delta, lo: f.lo, hi: f.hi, players: f.players, playersBetter: f.playersBetter } };
      }
      if (m !== 'mlp-v7' && m !== 'fallback') { const d = bootstrapDelta(losses['mlp-v7'][g], losses[m][g], { B: S.B, seed: `ml04-mlp:${g}` }); mlpVs[g][m] = { delta: d.delta, lo: d.lo, hi: d.hi, playersBetter: d.playersBetter, players: d.players }; }
    }
    ranks[g] = rankStability(Object.fromEntries(MODELS.filter((m) => m !== 'fallback').map((m) => [m, losses[m][g]])), { B: S.rankB, seed: `ml04-rank:${g}` });
  }
  log('Paarvergleiche und Rangstabilität fertig');
  // je Strategie bzw. Familie
  const byLabel = {};
  for (const g of GROUPS) {
    const ds = DS[g];
    byLabel[g] = {};
    for (const L of [...new Set(ds.players.map((p) => labels.get(p)))].sort()) {
      const idx = Int32Array.from([...Array(ds.n).keys()].filter((i) => labels.get(ds.players[ds.player[i]]) === L));
      byLabel[g][L] = { rows: idx.length, players: new Set([...idx].map((i) => ds.player[i])).size, models: {} };
      const ref0 = evaluatePredictions(PRED[REF][g], ds, { idx });
      for (const m of MODELS) {
        const e = m === REF ? ref0 : evaluatePredictions(PRED[m][g], ds, { idx });
        const fd = foldData(PRED[m][g], ds, idx);
        const row = { logLoss: e.logLoss, entropy: meanEntropy(PRED[m][g], ds, idx), fold: fd.p.length ? { meanPred: mean([...fd.p]), observed: mean([...fd.y]), rows: fd.p.length } : null };
        if (m !== REF) { const d = bootstrapDelta(e.perPlayer, ref0.perPlayer, { B: S.B, seed: `ml04-lab:${g}:${L}` }); row.vsRef = { delta: d.delta, lo: d.lo, hi: d.hi, playersBetter: d.playersBetter, players: d.players }; }
        byLabel[g][L].models[m] = row;
      }
    }
  }
  // natürliche Erfahrung: frühere Hände des Gegners zum Entscheidungszeitpunkt
  const byExp = {};
  for (const g of MASK_GROUPS) {
    const ds = DS[g];
    byExp[g] = {};
    for (const [a, b, L] of EXP_BUCKETS) {
      const idx = Int32Array.from([...Array(ds.n).keys()].filter((i) => ds.exp[i] >= a && ds.exp[i] < b));
      if (!idx.length) continue;
      byExp[g][L] = { rows: idx.length, models: {} };
      for (const m of MODELS) {
        const e = evaluatePredictions(PRED[m][g], ds, { idx });
        const fd = foldData(PRED[m][g], ds, idx);
        byExp[g][L].models[m] = { logLoss: e.logLoss, foldMeanPred: mean([...fd.p]), foldObserved: mean([...fd.y]), foldRows: fd.p.length };
      }
    }
  }
  log('Familien und Erfahrung fertig');
  // beschädigte oder unvollständige Profile über die Vorhersage-API (Rückfallverhalten)
  const raw = DS.testKnown.raw;
  const clone = (p) => structuredClone(p);
  const noSit = (p) => ({ ...clone(p), sit: {}, rec: Object.fromEntries(Object.keys(p.rec).map((H) => [H, {}])) });
  const PROBES = {
    'kein Profil (null)': { make: () => null, ref: () => null },
    'Gedächtnisprofil (ohne Situationszähler)': { make: (p) => ({ hands: p.hands, stats: Object.fromEntries(Object.entries(p.stats).map(([k, [x, n]]) => [k, { x, n }])) }), ref: noSit },
    'leeres Objekt {}': { make: () => ({}), ref: () => null },
    'Kennzahlen vpip/pfr NaN': { make: (p) => { const q = clone(p); q.stats.vpip = [NaN, NaN]; q.stats.pfr = [NaN, NaN]; return q; }, ref: (p) => { const q = clone(p); delete q.stats.vpip; delete q.stats.pfr; return q; } },
    'Kennzahl negativ (vpip = [−5, 10])': { make: (p) => { const q = clone(p); q.stats.vpip = [-5, 10]; return q; }, ref: (p) => { const q = clone(p); delete q.stats.vpip; return q; } },
    'Kennzahl x > n (vpip = [30, 10])': { make: (p) => { const q = clone(p); q.stats.vpip = [30, 10]; return q; }, ref: (p) => { const q = clone(p); delete q.stats.vpip; return q; } },
    'Handzahl NaN': { make: (p) => ({ ...clone(p), hands: NaN }), ref: (p) => ({ ...clone(p), hands: 0 }) },
    'Handzahl unendlich': { make: (p) => ({ ...clone(p), hands: Infinity }), ref: (p) => clone(p) },
    'Situationszähler NaN': { make: (p) => { const q = clone(p); for (const c of Object.values(q.sit)) c.fill(NaN); return q; }, ref: noSit },
    'ML-Profil ohne sit/rec-Felder': { make: (p) => { const q = clone(p); delete q.sit; delete q.rec; return q; }, ref: noSit },
  };
  const probes = {};
  for (const [nm, pr] of Object.entries(PROBES)) {
    probes[nm] = {};
    for (const m of ['gbm-v6', 'logreg-v3', 'mlp-v7', 'ensemble-v8@0.2', 'fallback']) {
      const api = createPredictor(null, { model: M[m] }), apiRef = createPredictor(null, { model: M[m] });
      let valid = 0, invalid = 0, thrown = 0, uniform = 0, dSum = 0, dMax = 0, nF = 0;
      for (const r of raw) {
        let p;
        try { p = api.predict(r.ctx, pr.make(r.profile)); } catch { thrown++; continue; }
        const vals = ACTIONS.map((a) => p[a]);
        if (vals.every((v) => Number.isFinite(v) && v >= 0) && Math.abs(vals.reduce((a, v) => a + v, 0) - 1) < 1e-9) valid++; else invalid++;
        const legal = vals.filter((v) => v > 0);
        if (legal.length > 1 && legal.every((v) => Math.abs(v - legal[0]) < 1e-12)) uniform++;
        const q = apiRef.predict(r.ctx, pr.ref(r.profile));
        if (featurize(r.ctx, null).mask & 1) { const d = Math.abs(p.fold - q.fold); dSum += d; dMax = Math.max(dMax, d); nF++; }
      }
      probes[nm][m] = { calls: raw.length, valid, invalid, thrown, fallbackCalls: api.stats.errors, uniform, foldAbsDiffToRef: nF ? dSum / nF : null, foldMaxDiffToRef: nF ? dMax : null, lastError: api.stats.lastError };
    }
  }
  log('Robustheitsproben über die Vorhersage-API fertig');
  return { models: info, activeModel, activeHistory, evals, fold, pairwise, ranks, mlpVs, byLabel, byExp, probes };
}

/** Eingefrorene Profile („wenige Hände je Gegner“): gleiche Entscheidungen, Profil nach k Händen. */
async function frozenStep(cache, log) {
  const { M } = await loadModels();
  const frozen = {};
  for (const g of FROZEN_GROUPS) {
    const full = loadDataset(cache, `${g}.full`);
    frozen[g] = { rows: full.n, minExp: FREEZE_MIN_EXP, levels: {} };
    const Pfull = Object.fromEntries(INCOMPLETE_MODELS.map((m) => [m, predictAll(M[m], full)]));
    let P0 = null;
    for (const lev of [...FREEZE_AT, 'voll']) {
      const ds = lev === 'voll' ? full : loadDataset(cache, `${g}.frz${lev}`);
      frozen[g].levels[lev] = {};
      for (const m of INCOMPLETE_MODELS) {
        const P = lev === 'voll' ? Pfull[m] : predictAll(M[m], ds);
        if (lev === 0) (P0 ||= {})[m] = { L: playerLoss(P, ds) };
        const e = evaluatePredictions(P, ds);
        const fr = foldReport(P, ds, { seed: `ml04-frz:${g}:${lev}:${m}`, eceB: 0, perfectSims: 0, contexts: false });
        let dAbs = 0, dMax = 0, ext = 0, nF = 0;
        for (let i = 0; i < ds.n; i++) if (ds.mask[i] & 1) { const d = Math.abs(P[i * K] - Pfull[m][i * K]); dAbs += d; dMax = Math.max(dMax, d); if (P[i * K] < 0.02 || P[i * K] > 0.98) ext++; nF++; }
        frozen[g].levels[lev][m] = { logLoss: e.logLoss, ece: e.ece, fold: { logLoss: fr.logLoss, meanPred: fr.meanPred, observed: fr.observed, ece: fr.ece }, foldAbsDiffToFull: dAbs / nF, foldMaxDiffToFull: dMax, foldExtremeShare: ext / nF };
      }
      log(`eingefroren ${g} k = ${lev} fertig`);
    }
    const d = bootstrapDelta(P0['gbm-v6'].L, P0.fallback.L, { B: SETTINGS.B, seed: `ml04-frz0:${g}` });
    frozen[g].gbmVsFallbackAt0 = { delta: d.delta, lo: d.lo, hi: d.hi, players: d.players, playersBetter: d.playersBetter };
  }
  return { frozen };
}

/** Gezielt fehlende Profilteile (maskFeatures, bitgleich zu featurize mit entsprechendem Profil). */
async function maskedStep(cache, log) {
  const { M } = await loadModels();
  const masked = {};
  for (const g of MASK_GROUPS) {
    const ds = loadDataset(cache, g);
    const idxExp = Int32Array.from([...Array(ds.n).keys()].filter((i) => ds.exp[i] >= FREEZE_MIN_EXP));
    masked[g] = {};
    for (const mode of ['vollständig', 'noStats', 'noSit', 'empty']) {
      const dm = mode === 'vollständig' ? ds : maskFeatures(ds, mode);
      masked[g][mode] = {};
      for (const m of INCOMPLETE_MODELS) {
        const P = predictAll(M[m], dm);
        const e = evaluatePredictions(P, dm), eX = evaluatePredictions(P, dm, { idx: idxExp });
        const fd = foldData(P, dm, idxExp);
        masked[g][mode][m] = { logLoss: e.logLoss, logLossExp200: eX.logLoss, eceExp200: eX.ece, foldMeanPredExp200: mean([...fd.p]), foldObservedExp200: mean([...fd.y]) };
      }
    }
    log(`maskiert ${g} fertig`);
  }
  return { masked };
}

/** Permutations-Wichtigkeit. */
async function permStep(step, cache, log) {
  const { M } = await loadModels();
  const groups = featureGroups();
  const out = { method: 'Permutation innerhalb gleicher Aktionsmaske, Zunahme Log Loss (nats), Intervall: gepaarter Bootstrap über Spieler' };
  if (step === 'perm-feature') {
    const g = 'testNew', ds = loadDataset(cache, g), base = predictAll(M['gbm-v6'], ds);
    const used = usedFeatures(M['gbm-v6']);
    out.usedByGbm = [...used].sort((a, b) => a - b).map((j) => FEATURE_NAMES[j]);
    out.repeats = SETTINGS.permFeatureRepeats;
    out.perFeature = { [g]: {} };
    for (let j = 0; j < FEATURE_NAMES.length; j++) {
      out.perFeature[g][FEATURE_NAMES[j]] = used.has(j) ? permutationImportance(M['gbm-v6'], ds, [j], { seed: `ml04-perm:${g}:${j}`, repeats: SETTINGS.permFeatureRepeats, B: SETTINGS.permB, base }) : { unused: true };
    }
    log('Wichtigkeit je Merkmal (gbm-v6, testNew) fertig');
    return out;
  }
  const plan = step === 'perm-group-gbm' ? MASK_GROUPS.map((g) => [g, 'gbm-v6', SETTINGS.permRepeats]) : [['testNew', 'logreg-v3', SETTINGS.permRepeats], ['testNew', 'mlp-v7', SETTINGS.permRepeats], ['testNew', 'ensemble-v8@0.2', SETTINGS.permEnsembleRepeats]];
  out.perGroup = {};
  const cacheDS = {};
  for (const [g, m, rep] of plan) {
    const ds = (cacheDS[g] ||= loadDataset(cache, g));
    const base = predictAll(M[m], ds);
    (out.perGroup[g] ||= {})[m] = { repeats: rep };
    for (const [nm, cols] of Object.entries(groups)) out.perGroup[g][m][nm] = permutationImportance(M[m], ds, cols, { seed: `ml04-permg:${g}:${nm}`, repeats: rep, B: SETTINGS.permB, base });
    log(`Wichtigkeit je Gruppe ${m} auf ${g} fertig`);
  }
  return out;
}

/** Teilergebnisse zusammenführen ⇒ analysis.json, TABELLEN.md, Tabellenblöcke im Bericht. */
async function renderStep(cache, outDir, doc, hashes) {
  const part = (s) => (existsSync(join(cache, `part-${s}.json`)) ? JSON.parse(readFileSync(join(cache, `part-${s}.json`), 'utf8')) : null);
  const parts = Object.fromEntries(STEPS.filter((s) => s !== 'render').map((s) => [s, part(s)]));
  const missing = Object.entries(parts).filter(([, v]) => !v).map(([k]) => k);
  const v03 = JSON.parse(readFileSync(join(ROOT, 'tests/results/ml-v03/compare.json'), 'utf8'));
  const present = Object.values(parts).filter(Boolean);
  const ev = parts.eval;
  const pg = { ...(parts['perm-group-gbm']?.perGroup || {}) };
  for (const [g, x] of Object.entries(parts['perm-group-other']?.perGroup || {})) pg[g] = { ...(pg[g] || {}), ...x };
  const result = {
    format: ANALYSIS_FORMAT, module: 'F', moduleVersion: '0.4.0', workPackage: 'AP5 Prognoseseite', date: new Date().toISOString(),
    env: { node: process.version, platform: `${process.platform}/${process.arch}`, cpus: cpus().length, note: 'Rechner mit parallelen Strategie-Simulationen; jeder Schritt mit nice 15 im Vordergrund; Laufzeiten unter Last' },
    steps: Object.fromEntries(Object.entries(parts).filter(([, v]) => v).map(([k, v]) => [k, { date: v.date, cpuSeconds: v.cpuSeconds, wallSeconds: v.wallSeconds, toolHash: v.hashes.analysis }])),
    missingSteps: missing, notRun: NOT_RUN,
    cpuSeconds: present.reduce((a, v) => a + v.cpuSeconds, 0), wallSeconds: present.reduce((a, v) => a + v.wallSeconds, 0),
    sameToolVersion: new Set(present.map((v) => v.hashes.analysis)).size === 1,
    hashes, hashCheckV03: Object.fromEntries(['config', 'criteria', 'unseenStrategies', 'features'].map((k) => [k, hashes[k] === v03.hashes[k]])),
    registryUnchanged: present.every((v) => v.hashes.registryFile === hashes.registryFile && v.hashes.gbmV6File === hashes.gbmV6File),
    activeModel: ev?.activeModel ?? null, activeHistory: ev?.activeHistory ?? null, settings: { ...SETTINGS, FREEZE_AT, FREEZE_MIN_EXP, MIN_BLOCK, MIN_BLOCK_CTX, EXP_BUCKETS: EXP_BUCKETS.map((b) => b[2]) },
    groups: Object.fromEntries(['sim-main', 'sim-unseen', 'sim-new', 'sim-fresh'].filter((s) => parts[s]).map((s) => { const d = parts[s].dataset; return [d.name, { role: ROLE[d.name], ...d, frozen: parts[s].frozen ?? null }]; })),
    models: ev?.models ?? null, evals: ev?.evals ?? null, fold: ev?.fold ?? null, pairwise: ev?.pairwise ?? null, ranks: ev?.ranks ?? null, mlpVs: ev?.mlpVs ?? null, byLabel: ev?.byLabel ?? null, byExp: ev?.byExp ?? null, probes: ev?.probes ?? null,
    frozen: parts.frozen?.frozen ?? null, masked: parts.masked?.masked ?? null,
    importance: { method: parts['perm-feature']?.method ?? parts['perm-group-gbm']?.method ?? null, usedByGbm: parts['perm-feature']?.usedByGbm ?? null, featureRepeats: parts['perm-feature']?.repeats ?? null, perFeature: parts['perm-feature']?.perFeature ?? {}, perGroup: pg },
  };
  for (const g of Object.values(result.groups)) delete g.playerKeys;
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'analysis.json'), JSON.stringify(R6(result), null, 1));
  const tables = renderTables(R6(result));
  writeFileSync(join(outDir, 'TABELLEN.md'), renderTablesFile(result, tables));
  if (doc) updateDoc(join(ROOT, 'docs/ML_BERICHT_0.4.md'), tables);
  return { missing };
}

async function runStep(step, { cache, outDir, doc }) {
  mkdirSync(cache, { recursive: true });
  const T0 = performance.now(), CPU0 = process.cpuUsage();
  const log = (s) => { const c = process.cpuUsage(CPU0); console.log(`[${step} ${((performance.now() - T0) / 1000).toFixed(1).padStart(6)} s | CPU ${((c.user + c.system) / 1e6).toFixed(1).padStart(5)} s] ${s}`); };
  const fileHash = (rel) => sha256Bytes(readFileSync(join(ROOT, rel)));
  const hashes = {
    config: await fileHash('tools/ml/config.js'), criteria: await fileHash('tools/ml/criteria.js'), unseenStrategies: await fileHash('tools/ml/unseen-strategies.js'),
    features: await fileHash('src/ml/features.js'), analysis: await fileHash('tools/ml/analysis-04.js'), gbmV6File: await fileHash('models/gbm-v6.json'), registryFile: await fileHash('models/registry.json'),
  };
  if (step === 'render') { const r = await renderStep(cache, outDir, doc, hashes); log(`zusammengeführt ⇒ ${join(outDir, 'analysis.json')}; fehlende Schritte: ${r.missing.join(', ') || '–'}`); return; }
  const ctx = setup();
  let out;
  if (step.startsWith('sim-')) out = await simStep(step, ctx, cache, log);
  else if (step === 'eval') out = await evalStep(ctx, cache, log);
  else if (step === 'frozen') out = await frozenStep(cache, log);
  else if (step === 'masked') out = await maskedStep(cache, log);
  else if (step.startsWith('perm-')) out = await permStep(step, cache, log);
  else throw new Error(`Unbekannter Schritt ${step} (${STEPS.join(', ')}, all)`);
  const c = process.cpuUsage(CPU0);
  writeFileSync(join(cache, `part-${step}.json`), JSON.stringify(R6({ step, date: new Date().toISOString(), hashes, cpuSeconds: (c.user + c.system) / 1e6, wallSeconds: (performance.now() - T0) / 1000, ...out })));
  log(`fertig ⇒ ${join(cache, `part-${step}.json`)}`);
}

async function main() {
  const argv = process.argv;
  const arg = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
  const o = { cache: arg('cache', join(tmpdir(), 'pai-ml04-cache')), outDir: arg('out', join(ROOT, 'tests/results/ml-v04')), doc: argv.includes('--doc') };
  const step = arg('step', null);
  if (!step) throw new Error(`--step fehlt (${STEPS.join(', ')}, all)`);
  for (const s of step === 'all' ? STEPS : [step]) await runStep(s, o);
}

// ------------------------------------------------------------------------------------------------ Tabellen
const f4 = (x, d = 4) => (typeof x === 'number' && Number.isFinite(x) ? x.toFixed(d) : '–');
const pc = (x, d = 1) => (typeof x === 'number' && Number.isFinite(x) ? `${(x * 100).toFixed(d)} %` : '–');
const ci = (o, d = 4) => (o ? `${f4(o.delta, d)} [${f4(o.lo, d)}; ${f4(o.hi, d)}]` : '–');
const pp = (x) => f4(x * 100, 1);
export const MODEL_ORDER = ['fallback', 'bayes-v1', 'sequence-v2', 'logreg-v3', 'tree-v4', 'gbm-v6', 'mlp-v7', 'ensemble-v8@0.2'];
const name = (m) => (m === 'gbm-v6' ? '**gbm-v6 (aktiv)**' : m);

/** Markdown-Tabellen aus analysis.json (keine handgeschriebenen Zahlen); fehlende Teile werden ausgelassen. */
export function renderTables(r) {
  const T = {};
  const G = Object.keys(r.groups).filter((g) => GROUPS.includes(g)).sort((a, b) => GROUPS.indexOf(a) - GROUPS.indexOf(b));
  T.daten = ['| Gruppe | Rolle | Spieler | Entscheidungen | Hände | Datensatz-Hash | gleich 0.3.0 |', '|---|---|---|---|---|---|---|',
    ...G.map((g) => { const d = r.groups[g]; return `| ${g} | ${d.role} | ${d.players} | ${d.rows} | ${d.hands} | \`${d.hash.slice(0, 12)}\` | ${d.sameAsV03 === null ? 'neu' : d.sameAsV03 ? 'ja' : 'nein'} |`; })].join('\n') + '\n';
  if (!r.evals) return T;
  const models = MODEL_ORDER.filter((m) => r.models[m]);
  T.modelle = ['| Modell | Beschreibung | Quelle | Parameter | Temperatur |', '|---|---|---|---|---|', ...models.map((m) => { const x = r.models[m]; return `| ${name(m)} | ${x.label} | ${x.source} | ${x.params} | ${f4(x.T, 3)} |`; })].join('\n') + '\n';
  T.genauigkeit = [];
  for (const g of G) {
    T.genauigkeit.push(`**${g}** (${r.groups[g].rows} Entscheidungen, ${r.groups[g].players} Spieler)`, '', '| Modell | Log Loss | Brier | Genauigkeit | ECE (Top-Label, 15 Klassen) | mittlere Entropie |', '|---|---|---|---|---|---|');
    for (const m of models) { const e = r.evals[m][g]; T.genauigkeit.push(`| ${name(m)} | ${f4(e.logLoss)} | ${f4(e.brier)} | ${pc(e.accuracy)} | ${f4(e.ece)} | ${f4(e.entropy)} |`); }
    T.genauigkeit.push('');
  }
  T.genauigkeit = T.genauigkeit.join('\n');
  T.differenzen = ['ΔLL gegen gbm-v6 (negativ = besser als gbm-v6), 95-%-Bootstrap-Intervall über Spieler, gepaart; in Klammern Spieler, bei denen das Modell besser ist.', '', '| Modell | ' + G.map((g) => `ΔLL ${g}`).join(' | ') + ' |', '|---|' + G.map(() => '---').join('|') + '|',
    ...models.filter((m) => m !== 'gbm-v6').map((m) => `| ${m} | ${G.map((g) => `${ci(r.pairwise[g][m].all)} (${r.pairwise[g][m].all.playersBetter}/${r.pairwise[g][m].all.players})`).join(' | ')} |`)].join('\n') + '\n';
  T.rang = ['Anteil der Bootstrap-Wiederholungen (Spieler mit Zurücklegen), in denen das Modell den kleinsten Log Loss hat; in Klammern mittlerer Rang (1 = bestes von ' + (models.length - 1) + ').', '', '| Modell | ' + G.join(' | ') + ' |', '|---|' + G.map(() => '---').join('|') + '|',
    ...models.filter((m) => m !== 'fallback').map((m) => `| ${name(m)} | ${G.map((g) => `${pc(r.ranks[g][m].pBest, 0)} (${f4(r.ranks[g][m].meanRank, 1)})`).join(' | ')} |`)].join('\n') + '\n';
  const aM = ['gbm-v6', 'ensemble-v8@0.2', 'logreg-v3', 'mlp-v7', 'bayes-v1', 'fallback'].filter((m) => r.models[m]);
  T.jeAktion = ['Je Aktion: beobachteter Anteil / mittlere Vorhersage (Zeilen, in denen die Aktion legal ist), Trefferquote (recall), ECE mit Mindestblockgröße 200.', '',
    '| Modell | Gruppe | ' + ACTIONS.map((a) => `${a}: beob./vorh., recall, ECE`).join(' | ') + ' |', '|---|---|' + ACTIONS.map(() => '---').join('|') + '|',
    ...aM.flatMap((m) => ['testNew', 'fresh04'].filter((g) => G.includes(g)).map((g) => `| ${name(m)} | ${g} | ${ACTIONS.map((a) => { const x = r.evals[m][g].perAction[a]; return x ? `${pc(x.observed)} / ${pc(x.meanPred)}, ${pc(x.recall, 0)}, ${f4(x.ece, 3)}` : '–'; }).join(' | ')} |`))].join('\n') + '\n';
  T.fold = ['P(fold) auf Zeilen mit legalem Fold: binärer Log Loss, Brier, ECE mit Mindestblockgröße 200 und die bei perfekter Kalibrierung derselben Vorhersagen erwartete ECE (Mittel / 95-%-Quantil; eine ECE darüber deutet auf Fehlkalibrierung, Abhängigkeit innerhalb der Spieler nicht berücksichtigt), mittlere Vorhersage, beobachtete Fold-Rate, Abweichung in Prozentpunkten [95-%-Bootstrap über Spieler], ΔLL(fold) gegen gbm-v6 [95 %].', ''];
  for (const g of G) {
    T.fold.push(`**${g}** (${r.fold['gbm-v6'][g].rows} Zeilen mit legalem Fold)`, '', '| Modell | LL(fold) | Brier(fold) | ECE(fold) | ECE perfekt (Mittel / 95 %) | vorhergesagt | beobachtet | Abw. [95 %] | ΔLL(fold) gegen gbm-v6 [95 %] |', '|---|---|---|---|---|---|---|---|---|');
    for (const m of models) { const x = r.fold[m][g]; T.fold.push(`| ${name(m)} | ${f4(x.logLoss)} | ${f4(x.brier)} | ${f4(x.ece)} | ${f4(x.ecePerfect.mean)} / ${f4(x.ecePerfect.q95)} | ${f4(x.meanPred, 3)} | ${f4(x.observed, 3)} | ${x.diffCI ? `${pp(x.diff)} [${pp(x.diffCI[0])}; ${pp(x.diffCI[1])}]` : '–'} | ${m === 'gbm-v6' ? '–' : ci(r.pairwise[g][m].fold)} |`); }
    T.fold.push('');
  }
  T.fold = T.fold.join('\n');
  const ctxModels = ['gbm-v6', 'ensemble-v8@0.2', 'logreg-v3', 'fallback'];
  T.foldKontext = ['Zuverlässigkeit von P(fold) je Kontext: Abweichung mittlere Vorhersage − beobachtete Fold-Rate in Prozentpunkten [95-%-Bootstrap über Spieler]; ECE je Kontext mit Mindestblockgröße 100. Kontexte mit < 300 Zeilen ausgelassen.', ''];
  for (const g of MASK_GROUPS.filter((x) => G.includes(x))) {
    T.foldKontext.push(`**${g}**`, '', '| Kontext | Zeilen | beobachtet | ' + ctxModels.map((m) => `${m}: Abw. [95 %], ECE`).join(' | ') + ' |', '|---|---|---|' + ctxModels.map(() => '---').join('|') + '|');
    for (const [c, b] of Object.entries(r.fold['gbm-v6'][g].contexts)) {
      if (b.n < 300) continue;
      T.foldKontext.push(`| ${c} | ${b.n} | ${pc(b.observed)} | ${ctxModels.map((m) => { const x = r.fold[m][g].contexts[c]; return x ? `${pp(x.diff)} [${pp(x.diffCI[0])}; ${pp(x.diffCI[1])}], ${f4(x.ece, 3)}` : '–'; }).join(' | ')} |`);
    }
    T.foldKontext.push('');
  }
  T.foldKontext = T.foldKontext.join('\n');
  T.luecke = ['Generalisierungslücke: Log Loss auf der Gruppe minus Log Loss auf testKnown (bekannte Typen).', '', '| Modell | ' + G.filter((g) => g !== 'testKnown').join(' | ') + ' |', '|---|' + G.filter((g) => g !== 'testKnown').map(() => '---').join('|') + '|',
    ...models.map((m) => `| ${name(m)} | ${G.filter((g) => g !== 'testKnown').map((g) => f4(r.evals[m][g].logLoss - r.evals[m].testKnown.logLoss)).join(' | ')} |`)].join('\n') + '\n';
  const famM = ['ensemble-v8@0.2', 'logreg-v3', 'mlp-v7', 'bayes-v1'];
  T.familien = ['Log Loss je Strategie bzw. Familie; ΔLL gegen gbm-v6 [95-%-Bootstrap über die Spieler der Familie]; „LL − Entropie“ von gbm-v6 > 0 bedeutet zu sichere Vorhersagen; P(fold) vorhergesagt/beobachtet von gbm-v6.', ''];
  for (const g of ['testUnseen', 'testNew', 'fresh04'].filter((x) => G.includes(x))) {
    T.familien.push(`**${g}**`, '', '| Familie | Spieler | Zeilen | LL gbm-v6 | LL − Entropie (gbm-v6) | P(fold) vorh./beob. (gbm-v6) | ' + famM.map((m) => `ΔLL ${m}`).join(' | ') + ' |', '|---|---|---|---|---|---|' + famM.map(() => '---').join('|') + '|');
    for (const [L, x] of Object.entries(r.byLabel[g])) {
      const gb = x.models['gbm-v6'];
      T.familien.push(`| ${L} | ${x.players} | ${x.rows} | ${f4(gb.logLoss)} | ${f4(gb.logLoss - gb.entropy)} | ${gb.fold ? `${pc(gb.fold.meanPred)} / ${pc(gb.fold.observed)}` : '–'} | ${famM.map((m) => ci(x.models[m].vsRef)).join(' | ')} |`);
    }
    T.familien.push('');
  }
  T.familien = T.familien.join('\n');
  T.mlp = ['Neuronales Netz mlp-v7 gegen die übrigen Modelle: ΔLL = mlp − Modell [95 %] (positiv = Netz schlechter); in Klammern Spieler, bei denen das Netz besser ist.', '', '| Modell | ' + G.join(' | ') + ' |', '|---|' + G.map(() => '---').join('|') + '|',
    ...models.filter((m) => r.mlpVs[G[0]][m]).map((m) => `| ${m} | ${G.map((g) => `${ci(r.mlpVs[g][m])} (${r.mlpVs[g][m].playersBetter}/${r.mlpVs[g][m].players})`).join(' | ')} |`)].join('\n') + '\n';
  const exM = INCOMPLETE_MODELS.filter((m) => m !== 'sequence-v2');
  if (r.byExp) {
    T.erfahrung = ['Log Loss nach Zahl früherer Hände des Gegners zum Entscheidungszeitpunkt (natürliche Daten); P(fold) vorhergesagt/beobachtet von gbm-v6.', ''];
    for (const g of Object.keys(r.byExp)) {
      T.erfahrung.push(`**${g}**`, '', '| frühere Hände | Zeilen | ' + exM.map((m) => `LL ${m}`).join(' | ') + ' | P(fold) gbm-v6 vorh./beob. |', '|---|---|' + exM.map(() => '---').join('|') + '|---|');
      for (const [L, x] of Object.entries(r.byExp[g])) { const gb = x.models['gbm-v6']; T.erfahrung.push(`| ${L} | ${x.rows} | ${exM.map((m) => f4(x.models[m].logLoss)).join(' | ')} | ${gb.foldRows ? `${pc(gb.foldMeanPred)} / ${pc(gb.foldObserved)}` : '–'} |`); }
      T.erfahrung.push('');
    }
    T.erfahrung = T.erfahrung.join('\n');
  }
  if (r.frozen) {
    T.eingefroren = [`Gleiche Entscheidungen (Gegner mit ≥ ${FREEZE_MIN_EXP} früheren Händen), Profil nach k eigenen Händen eingefroren („wenige Hände je Gegner“); k = 0 entspricht einem unbekannten Gegner. LL gesamt; für gbm-v6 zu P(fold): ECE, mittlere Vorhersage gegen Beobachtung, mittlere absolute Abweichung zur Vorhersage mit vollständigem Profil, Anteil extremer Vorhersagen (< 0,02 oder > 0,98).`, ''];
    for (const [g, fz] of Object.entries(r.frozen)) {
      T.eingefroren.push(`**${g}** (${fz.rows} Entscheidungen)`, '', '| k | ' + exM.map((m) => `LL ${m}`).join(' | ') + ' | gbm-v6: ECE(fold), vorh./beob., |Δ| zu voll, extrem |', '|---|' + exM.map(() => '---').join('|') + '|---|');
      for (const [lev, x] of Object.entries(fz.levels)) { const gb = x['gbm-v6']; T.eingefroren.push(`| ${lev} | ${exM.map((m) => f4(x[m].logLoss)).join(' | ')} | ${f4(gb.fold.ece, 3)}, ${pc(gb.fold.meanPred)} / ${pc(gb.fold.observed)}, ${f4(gb.foldAbsDiffToFull, 3)}, ${pc(gb.foldExtremeShare, 2)} |`); }
      T.eingefroren.push('', `gbm-v6 gegen Rückfall bei k = 0: ΔLL ${ci(fz.gbmVsFallbackAt0)} (${fz.gbmVsFallbackAt0.playersBetter}/${fz.gbmVsFallbackAt0.players} Spieler besser).`, '');
    }
    T.eingefroren = T.eingefroren.join('\n');
  }
  if (r.masked) {
    T.maskiert = [`Gezielt fehlende Profilteile: noStats = Kennzahlen fehlen (Situationszähler vorhanden), noSit = Situationszähler fehlen (wie ein Profil aus src/memory/profile.js), empty = kein Profil. LL auf allen Zeilen / auf Zeilen mit ≥ ${FREEZE_MIN_EXP} früheren Händen; P(fold) vorhergesagt/beobachtet auf diesen Zeilen.`, ''];
    for (const g of Object.keys(r.masked)) {
      T.maskiert.push(`**${g}**`, '', '| Profil | ' + exM.map((m) => `${m}: LL alle / ≥${FREEZE_MIN_EXP}`).join(' | ') + ` | P(fold) gbm-v6 vorh./beob. (≥${FREEZE_MIN_EXP}) |`, '|---|' + exM.map(() => '---').join('|') + '|---|');
      for (const [mode, x] of Object.entries(r.masked[g])) T.maskiert.push(`| ${mode} | ${exM.map((m) => `${f4(x[m].logLoss)} / ${f4(x[m].logLossExp200)}`).join(' | ')} | ${pc(x['gbm-v6'].foldMeanPredExp200)} / ${pc(x['gbm-v6'].foldObservedExp200)} |`);
      T.maskiert.push('');
    }
    T.maskiert = T.maskiert.join('\n');
  }
  if (r.probes) {
    const pm = Object.keys(Object.values(r.probes)[0]);
    T.proben = [`Vorhersage-API (createPredictor mit dem jeweiligen Modell) auf ${Object.values(Object.values(r.probes)[0])[0].calls} Entscheidungen aus testKnown mit absichtlich unvollständigen oder beschädigten Profilen. „gültig“ = endlich, ≥ 0, Summe 1; „Rückfall“ = Aufrufe, in denen der Predictor die Modellausgabe verwarf (Bayes-Rückfall oder, wenn auch dieser scheitert, Gleichverteilung); „gleichverteilt“ = Ausgabe gleichverteilt über die legalen Aktionen; |Δ| = mittlere/maximale absolute Abweichung von P(fold) gegenüber einem Referenzprofil, in dem der beschädigte Wert fehlt.`, '',
      '| Probe | ' + pm.map((m) => `${m}: gültig, Rückfall, |Δ| mittel/max`).join(' | ') + ' |', '|---|' + pm.map(() => '---').join('|') + '|',
      ...Object.entries(r.probes).map(([n, x]) => `| ${n} | ${pm.map((m) => { const p = x[m]; return `${p.valid}/${p.calls}${p.thrown ? ` (${p.thrown} Ausnahmen)` : ''}, ${p.fallbackCalls}${p.uniform ? ` (gleichverteilt ${p.uniform})` : ''}, ${f4(p.foldAbsDiffToRef, 3)}/${f4(p.foldMaxDiffToRef, 3)}`; }).join(' | ')} |`)].join('\n') + '\n';
  }
  const imp = r.importance;
  if (imp && Object.keys(imp.perFeature || {}).length) {
    const topF = (g, key, n = 10) => Object.entries(imp.perFeature[g]).filter(([, v]) => v && !v.unused && v[key]).sort((a, b) => b[1][key].delta - a[1][key].delta).slice(0, n);
    T.wichtigkeitMerkmal = [`gbm-v6 verwendet ${imp.usedByGbm.length} von ${FEATURE_NAMES.length} Merkmalen; nicht verwendete haben Wichtigkeit 0. Permutation einer Spalte innerhalb gleicher Aktionsmaske, ${imp.featureRepeats} Wiederholung; Zunahme des Log Loss in nats [95-%-Bootstrap über Spieler]; „Spieler“ = Spieler mit Verschlechterung.`, ''];
    for (const g of Object.keys(imp.perFeature)) for (const key of ['all', 'fold']) {
      T.wichtigkeitMerkmal.push(`**${g}, ${key === 'all' ? 'Log Loss gesamt' : 'binärer Log Loss P(fold)'} – die 10 wichtigsten Merkmale**`, '', '| Rang | Merkmal | ΔLL [95 %] | Spieler |', '|---|---|---|---|');
      topF(g, key).forEach(([n, v], i) => T.wichtigkeitMerkmal.push(`| ${i + 1} | \`${n}\` | ${ci(v[key], 4)} | ${v[key].playersWorse}/${v[key].players} |`));
      T.wichtigkeitMerkmal.push('');
    }
    T.wichtigkeitMerkmal = T.wichtigkeitMerkmal.join('\n');
  }
  if (imp && Object.keys(imp.perGroup || {}).length) {
    T.wichtigkeitGruppe = ['Gruppenweise Permutation (alle Spalten einer Gruppe gemeinsam, innerhalb gleicher Aktionsmaske): Zunahme Log Loss gesamt; P(fold) in nats [95-%-Bootstrap über Spieler]; Wiederholungen je Modell in der Kopfzeile.', ''];
    for (const [g, byM] of Object.entries(imp.perGroup)) {
      const ms = Object.keys(byM);
      T.wichtigkeitGruppe.push(`**${g}**`, '', '| Gruppe | ' + ms.map((m) => `${m} (${byM[m].repeats}×): gesamt; P(fold)`).join(' | ') + ' |', '|---|' + ms.map(() => '---').join('|') + '|');
      const names = Object.keys(byM[ms[0]]).filter((n) => n !== 'repeats').sort((a, b) => byM[ms[0]][b].all.delta - byM[ms[0]][a].all.delta);
      for (const n of names) T.wichtigkeitGruppe.push(`| ${n} | ${ms.map((m) => `${ci(byM[m][n].all)}; ${ci(byM[m][n].fold)}`).join(' | ')} |`);
      T.wichtigkeitGruppe.push('');
    }
    T.wichtigkeitGruppe = T.wichtigkeitGruppe.join('\n');
  }
  T.lauf = [`Zusammengeführt ${r.date}, Node ${r.env.node}, ${r.env.cpus} Kerne (${r.env.note}). CPU gesamt ${f4(r.cpuSeconds, 0)} s, Wandzeit gesamt ${f4(r.wallSeconds, 0)} s; alle Schritte mit derselben Werkzeugfassung: ${r.sameToolVersion ? 'ja' : 'NEIN'}; Prüfsummen gleich 0.3.0: config ${r.hashCheckV03.config ? 'ja' : 'nein'}, criteria ${r.hashCheckV03.criteria ? 'ja' : 'nein'}, features ${r.hashCheckV03.features ? 'ja' : 'nein'}; \`tools/ml/config.js\` \`${r.hashes.config.slice(0, 16)}…\`, \`models/gbm-v6.json\` \`${r.hashes.gbmV6File.slice(0, 16)}…\`; Register in allen Schritten unverändert: ${r.registryUnchanged ? 'ja' : 'NEIN'}; aktiv: ${r.activeModel}. Fehlende Schritte: ${r.missingSteps.join(', ') || 'keine'}.`, '',
    '| Schritt | Datum | CPU s | Wand s |', '|---|---|---|---|', ...Object.entries(r.steps).map(([k, v]) => `| ${k} | ${v.date} | ${f4(v.cpuSeconds, 1)} | ${f4(v.wallSeconds, 0)} |`), '', '**Nicht ausgeführt (offen):**', '', ...r.notRun.map((x) => `- ${x}`)].join('\n') + '\n';
  return T;
}

export const renderTablesFile = (r, tables) => `# Modul F 0.4.0 – Prognoseseite (automatisch erzeugt aus analysis.json)\n\nZusammengeführt ${r.date}. Erzeugt von \`tools/ml/analysis-04.js\`; Erläuterung: [docs/ML_BERICHT_0.4.md](../../../docs/ML_BERICHT_0.4.md).\n\n${Object.entries(tables).map(([k, v]) => `## ${k}\n\n${v}`).join('\n')}`;

/** Ersetzt die Blöcke <!-- T:name --> … <!-- /T:name --> eines Dokuments durch die erzeugten Tabellen. */
export function updateDoc(path, tables) {
  if (!existsSync(path)) { console.warn(`${path} fehlt – Tabellen nur in TABELLEN.md`); return; }
  let s = readFileSync(path, 'utf8');
  for (const [k, v] of Object.entries(tables)) {
    const re = new RegExp(`(<!-- T:${k} -->\\n)[\\s\\S]*?(<!-- /T:${k} -->)`);
    if (re.test(s)) s = s.replace(re, (_, a, b) => `${a}${v.endsWith('\n') ? v : `${v}\n`}${b}`);
  }
  writeFileSync(path, s);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
