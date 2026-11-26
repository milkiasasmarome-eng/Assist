// Gemeinsame Bausteine der Modelle: Vorhersage über einen Datensatz, Temperatur-Kalibrierung, Standardisierung.

import { rowView } from '../dataset.js';
import { K, finalize } from '../util.js';

/** Wahrscheinlichkeiten für alle Zeilen eines Datensatzes (n × 5, zeilenweise). */
export function predictAll(model, ds) {
  const P = new Float64Array(ds.n * K);
  const out = new Float64Array(K);
  for (let i = 0; i < ds.n; i++) {
    model.predictInto(rowView(ds, i), out);
    P.set(out, i * K);
  }
  return P;
}

/** Mittlerer Log Loss von Wahrscheinlichkeiten P auf ds (Untergrenze 1e-15). */
export function meanLogLoss(P, ds, idx = null) {
  let s = 0;
  const n = idx ? idx.length : ds.n;
  for (let t = 0; t < n; t++) { const i = idx ? idx[t] : t; s -= Math.log(Math.max(1e-15, P[i * K + ds.y[i]])); }
  return s / n;
}

/** Wendet eine Temperatur auf bereits normierte Zeilen an (Kopie). */
export function applyTemperature(P, ds, T) {
  const Q = new Float64Array(P.length);
  const r = new Float64Array(K);
  for (let i = 0; i < ds.n; i++) {
    for (let k = 0; k < K; k++) r[k] = P[i * K + k];
    finalize(r, ds.mask[i], T);
    Q.set(r, i * K);
  }
  return Q;
}

/**
 * Temperatur-Skalierung (Guo et al. 2017): T minimiert den Log Loss auf den Validierungsdaten,
 * p_T ∝ p^(1/T) über die legalen Aktionen. Goldener Schnitt über ln T ∈ [ln 0.25, ln 4].
 * @param {Float64Array} P  unkalibrierte Wahrscheinlichkeiten (T = 1) auf ds
 */
export function fitTemperature(P, ds) {
  const f = (lt) => meanLogLoss(applyTemperature(P, ds, Math.exp(lt)), ds);
  let a = Math.log(0.25), b = Math.log(4);
  const gr = (Math.sqrt(5) - 1) / 2;
  let c = b - gr * (b - a), d = a + gr * (b - a), fc = f(c), fd = f(d);
  for (let it = 0; it < 30; it++) {
    if (fc < fd) { b = d; d = c; fd = fc; c = b - gr * (b - a); fc = f(c); } else { a = c; c = d; fc = fd; d = a + gr * (b - a); fd = f(d); }
  }
  const T = Math.exp((a + b) / 2);
  return { T, before: f(0), after: f(Math.log(T)) };
}

/** Kalibriert ein Modell in place auf ds (setzt model.T). */
export function calibrate(model, ds) {
  const T0 = model.T;
  model.T = 1;
  const P = predictAll(model, ds);
  const r = fitTemperature(P, ds);
  model.T = r.T;
  return { ...r, previousT: T0 };
}

/** Mittelwert und Standardabweichung je Merkmal (Standardabweichung 0 ⇒ 1). */
export function standardizer(X, n, D) {
  const mu = new Float64Array(D), sd = new Float64Array(D);
  for (let i = 0; i < n; i++) for (let j = 0; j < D; j++) mu[j] += X[i * D + j];
  for (let j = 0; j < D; j++) mu[j] /= n;
  for (let i = 0; i < n; i++) for (let j = 0; j < D; j++) { const v = X[i * D + j] - mu[j]; sd[j] += v * v; }
  for (let j = 0; j < D; j++) { sd[j] = Math.sqrt(sd[j] / n); if (!(sd[j] > 1e-9)) sd[j] = 1; }
  return { mu, sd };
}

export function standardize(X, n, D, { mu, sd }) {
  const Z = new Float64Array(n * D);
  for (let i = 0; i < n; i++) for (let j = 0; j < D; j++) Z[i * D + j] = (X[i * D + j] - mu[j]) / sd[j];
  return Z;
}

/** Klassenzähler je Schlüssel aus den Trainingszeilen: Map key → {c: Float64Array(5), mask}. keyOf(i) Standard: Situation. */
export function sitCounts(ds, keyOf = (i) => ds.sitKeys[ds.sit[i]]) {
  const m = new Map();
  for (let i = 0; i < ds.n; i++) {
    const s = keyOf(i);
    let e = m.get(s);
    if (!e) { e = { c: new Float64Array(K), mask: ds.mask[i] }; m.set(s, e); }
    e.c[ds.y[i]]++;
  }
  return m;
}

/** Dirichlet(1)-geglättete Verteilung über die legalen Aktionen. */
export function smoothDist(c, mask, a = 1) {
  const p = new Float64Array(K);
  let s = 0;
  for (let k = 0; k < K; k++) if (mask & (1 << k)) { p[k] = c[k] + a; s += p[k]; }
  for (let k = 0; k < K; k++) p[k] /= s;
  return p;
}
