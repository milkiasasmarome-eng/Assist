// Verhaltensklassifizierung: Spielertyp (Grundtyp des Simulators) aus Profilkennzahlen früherer Hände.
// Eingabe: profileFeatures (ln(1+Hände), geglättete Raten). Modell: multinomiale logistische Regression (L2) mit
// Temperatur-Kalibrierung auf den Validierungsspielern. Ausgabe: Wahrscheinlichkeit je Typ (method: "model").
// Grenze: Die Typen sind die Grundtypen des Simulators; echte Spieler lassen sich nicht sicher in diese Klassen
// einordnen. Für unbekannte Strategien zeigt die Bewertung, wie (über)sicher die Zuordnung ist.

import { fitSoftmax } from './models/logreg.js';
import { standardizer, standardize } from './models/common.js';
import { profileFeatures, DEFAULT_SPEC } from './features.js';
import { maskedSoftmax, nums } from './util.js';
import { Rng } from '../core/rng.js';

export const BEHAVIOR_TYPES = ['tag', 'nit', 'lag', 'fish', 'maniac', 'calling'];

function probsOf(m, x, out = new Float64Array(m.types.length)) {
  const D = m.D, P = D + 1, Kc = m.types.length;
  for (let k = 0; k < Kc; k++) {
    let s = m.theta[k * P + D];
    for (let j = 0; j < D; j++) s += m.theta[k * P + j] * ((x[j] - m.mu[j]) / m.sd[j]);
    out[k] = s / m.T;
  }
  return maskedSoftmax(out, (1 << Kc) - 1, out);
}

function matrix(snaps, types) {
  const D = snaps[0].features.length;
  const X = new Float64Array(snaps.length * D);
  const y = new Uint8Array(snaps.length);
  snaps.forEach((s, i) => { X.set(s.features, i * D); y[i] = types.indexOf(s.label); });
  return { X, y, n: snaps.length, D };
}

function ll(m, snaps) {
  let s = 0;
  for (const sn of snaps) s -= Math.log(Math.max(1e-15, probsOf(m, sn.features)[m.types.indexOf(sn.label)]));
  return s / snaps.length;
}

/**
 * @param {{features:number[], label:string}[]} trainSnaps  @param {object[]} valSnaps
 */
export function trainBehavior(trainSnaps, valSnaps, { lambdas = [1e-1, 1e-2, 1e-3], types = BEHAVIOR_TYPES, spec = DEFAULT_SPEC } = {}) {
  const tr = matrix(trainSnaps, types);
  const st = standardizer(tr.X, tr.n, tr.D);
  const Z = standardize(tr.X, tr.n, tr.D, st);
  let best = null;
  const grid = [];
  for (const lambda of lambdas) {
    const r = fitSoftmax(Z, tr.n, tr.D, tr.y, null, types.length, lambda, { maxIter: 500 });
    const m = { kind: 'behavior', types, D: tr.D, theta: Float64Array.from(r.theta), mu: st.mu, sd: st.sd, T: 1, lambda, spec };
    const v = ll(m, valSnaps);
    grid.push({ lambda, valLogLoss: v, iters: r.iters });
    if (!best || v < best.v) best = { v, m };
  }
  // Temperatur (goldener Schnitt über ln T)
  const m = best.m;
  const f = (lt) => { m.T = Math.exp(lt); return ll(m, valSnaps); };
  let a = Math.log(0.25), b = Math.log(4);
  const gr = (Math.sqrt(5) - 1) / 2;
  for (let it = 0; it < 40; it++) { const c = b - gr * (b - a), d = a + gr * (b - a); if (f(c) < f(d)) b = d; else a = c; }
  m.T = Math.exp((a + b) / 2);
  m.selection = grid;
  return m;
}

/** Wahrscheinlichkeit je Spielertyp für ein Profil. */
export function classifyBehavior(m, profileStats) {
  const x = profileFeatures(profileStats, m.spec || DEFAULT_SPEC);
  const p = probsOf(m, x);
  return { method: 'model', probs: Object.fromEntries(m.types.map((t, k) => [t, p[k]])) };
}

/** Top-Label-ECE einer Liste von (Wahrscheinlichkeiten, wahrer Index). */
function eceOf(items, bins) {
  const eN = new Float64Array(bins), eC = new Float64Array(bins), eA = new Float64Array(bins);
  for (const { p, y } of items) {
    let best = 0;
    for (let k = 1; k < p.length; k++) if (p[k] > p[best]) best = k;
    const b = Math.min(bins - 1, Math.floor(p[best] * bins));
    eN[b]++; eC[b] += p[best]; eA[b] += best === y ? 1 : 0;
  }
  let e = 0;
  for (let b = 0; b < bins; b++) if (eN[b]) e += (eN[b] / items.length) * Math.abs(eA[b] / eN[b] - eC[b] / eN[b]);
  return e;
}

/**
 * Referenz-ECE bei perfekter Kalibrierung: Etiketten werden aus den eigenen Vorhersagen gezogen (y* ~ p), die ECE
 * wird R-mal berechnet. Zeigt, welche ECE allein durch die endliche Stichprobe zu erwarten ist.
 */
export function eceUnderPerfectCalibration(probs, { bins = 10, R = 500, seed = 'ece-null' } = {}) {
  const rng = new Rng(seed);
  const vals = new Float64Array(R);
  for (let r = 0; r < R; r++) {
    const items = probs.map((p) => { let u = rng.float(), y = p.length - 1; for (let k = 0; k < p.length; k++) { u -= p[k]; if (u < 0) { y = k; break; } } return { p, y }; });
    vals[r] = eceOf(items, bins);
  }
  vals.sort();
  return { mean: vals.reduce((a, v) => a + v, 0) / R, q95: vals[Math.floor(0.95 * R)], R };
}

/** Kennzahlen auf Momentaufnahmen mit bekanntem Typ (label) – gesamt und je Handzahl. */
export function evaluateBehavior(m, snaps, { bins = 10 } = {}) {
  const groups = new Map();
  const all = { n: 0, ll: 0, acc: 0, brier: 0, eN: new Float64Array(bins), eC: new Float64Array(bins), eA: new Float64Array(bins) };
  const add = (g, sn) => {
    const p = probsOf(m, sn.features);
    const y = m.types.indexOf(sn.label);
    let best = 0;
    for (let k = 1; k < p.length; k++) if (p[k] > p[best]) best = k;
    g.n++; g.ll -= Math.log(Math.max(1e-15, p[y])); g.acc += best === y ? 1 : 0;
    for (let k = 0; k < p.length; k++) g.brier += (p[k] - (k === y ? 1 : 0)) ** 2;
    const b = Math.min(bins - 1, Math.floor(p[best] * bins));
    g.eN[b]++; g.eC[b] += p[best]; g.eA[b] += best === y ? 1 : 0;
  };
  for (const sn of snaps) {
    if (!groups.has(sn.hands)) groups.set(sn.hands, { n: 0, ll: 0, acc: 0, brier: 0, eN: new Float64Array(bins), eC: new Float64Array(bins), eA: new Float64Array(bins) });
    add(groups.get(sn.hands), sn); add(all, sn);
  }
  const fin = (g) => {
    let ece = 0;
    for (let b = 0; b < bins; b++) if (g.eN[b]) ece += (g.eN[b] / g.n) * Math.abs(g.eA[b] / g.eN[b] - g.eC[b] / g.eN[b]);
    return { n: g.n, logLoss: g.ll / g.n, accuracy: g.acc / g.n, brier: g.brier / g.n, ece };
  };
  const probs = snaps.map((sn) => Array.from(probsOf(m, sn.features)));
  return { overall: { ...fin(all), eceIfCalibrated: eceUnderPerfectCalibration(probs, { bins }) }, byHands: Object.fromEntries([...groups].sort((a, b) => a[0] - b[0]).map(([h, g]) => [h, fin(g)])) };
}

/** Mittlere maximale Wahrscheinlichkeit und Entropie (für Spieler ohne bekannten Typ). */
export function confidenceStats(m, snaps) {
  const byHands = new Map();
  for (const sn of snaps) {
    const p = probsOf(m, sn.features);
    const mx = Math.max(...p);
    const H = -p.reduce((a, v) => a + (v > 0 ? v * Math.log(v) : 0), 0);
    const g = byHands.get(sn.hands) || { n: 0, maxP: 0, entropy: 0, types: {} };
    g.n++; g.maxP += mx; g.entropy += H;
    const t = m.types[p.indexOf(mx)];
    g.types[t] = (g.types[t] || 0) + 1;
    byHands.set(sn.hands, g);
  }
  return Object.fromEntries([...byHands].sort((a, b) => a[0] - b[0]).map(([h, g]) => [h, { n: g.n, meanMaxP: g.maxP / g.n, meanEntropy: g.entropy / g.n, argmax: g.types }]));
}

export function behaviorToJSON(m) { return { kind: 'behavior', types: m.types, D: m.D, T: m.T, lambda: m.lambda, theta: nums(m.theta, 9), mu: nums(m.mu, 9), sd: nums(m.sd, 9) }; }
