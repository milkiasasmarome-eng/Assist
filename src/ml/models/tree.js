// Entscheidungsbäume (histogrammbasiert): Klassifikationsbaum (Entropie/Log-Loss-Gewinn) für Einzelbaum und
// Random Forest, Regressionsbaum mit Gradienten/Hesse-Summen (Newton-Schritt) für Gradient Boosting.
// Merkmale werden vorab in höchstens maxBins Klassen eingeteilt (Schwellen = Mittelpunkte zwischen
// Stichprobenwerten an Quantilen). Ein Wert geht nach links, wenn x ≤ Schwelle (identisch beim Training über
// die Klassen und bei der Vorhersage über den Rohwert).

import { K, finalize, nums } from '../util.js';
import { DEFAULT_SPEC } from '../features.js';
import { Rng } from '../../core/rng.js';
import { predictAll, meanLogLoss } from './common.js';

/** Schwellen je Merkmal aus (höchstens sampleN) Trainingszeilen. */
export function makeThresholds(X, n, D, { maxBins = 32, sampleN = 20000, seed = 'bins' } = {}) {
  const rng = new Rng(seed);
  const idx = n <= sampleN ? [...Array(n).keys()] : rng.shuffle([...Array(n).keys()]).slice(0, sampleN);
  const thr = [];
  for (let j = 0; j < D; j++) {
    const vals = Float64Array.from(idx, (i) => X[i * D + j]).sort();
    const uniq = [];
    for (let t = 0; t < vals.length; t++) if (t === 0 || vals[t] !== vals[t - 1]) uniq.push(vals[t]);
    const cuts = [];
    if (uniq.length <= maxBins) {
      for (let t = 0; t + 1 < uniq.length; t++) cuts.push((uniq[t] + uniq[t + 1]) / 2);
    } else {
      const seen = new Set();
      for (let q = 1; q < maxBins; q++) {
        const v = vals[Math.floor((q / maxBins) * vals.length)];
        const u = uniq.indexOf(v);
        if (u >= 0 && u + 1 < uniq.length && !seen.has(u)) { seen.add(u); cuts.push((uniq[u] + uniq[u + 1]) / 2); }
      }
      cuts.sort((a, b) => a - b);
    }
    // Auf 10 signifikante Stellen runden (wie gespeichert), damit Training und Vorhersage dieselben Schwellen nutzen
    thr.push(Float64Array.from(cuts, (c) => Number(c.toPrecision(10))));
  }
  return thr;
}

/** Klassenindex je Zelle: Anzahl Schwellen < x. */
export function binMatrix(X, n, D, thr) {
  const B = new Uint8Array(n * D);
  for (let j = 0; j < D; j++) {
    const t = thr[j];
    for (let i = 0; i < n; i++) {
      const x = X[i * D + j];
      let lo = 0, hi = t.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (t[mid] < x) lo = mid + 1; else hi = mid; }
      B[i * D + j] = lo;
    }
  }
  return B;
}

const nlogn = (c) => (c > 0 ? c * Math.log(c) : 0);

/** Wählt m verschiedene Merkmale (partielles Fisher-Yates). */
function pickFeatures(D, m, rng, buf) {
  for (let j = 0; j < D; j++) buf[j] = j;
  if (m >= D) return D;
  for (let j = 0; j < m; j++) { const r = j + rng.int(D - j); const t = buf[j]; buf[j] = buf[r]; buf[r] = t; }
  return m;
}

function partition(idx, a, b, B, D, f, bin) {
  let i = a, j = b - 1;
  while (i <= j) {
    if (B[idx[i] * D + f] <= bin) i++;
    else { const t = idx[i]; idx[i] = idx[j]; idx[j] = t; j--; }
  }
  return i;
}

/**
 * Klassifikationsbaum. Blätter: geglättete Verteilung p = (c + a·p_Eltern)/(N + a), Wurzel geglättet zur Gleichverteilung.
 * @returns {{f:number[], t:number[], l:number[], r:number[], leaf:number[]}}  f = −1 ⇒ Blatt, l = Index des Blatts
 */
export function growClassTree(B, D, y, idx, thr, o) {
  const { maxDepth, minLeaf, mtry = D, smooth = 2, rng } = o;
  const T = { f: [], t: [], l: [], r: [], leaf: [] };
  const feats = new Int32Array(D);
  const maxB = 1 + Math.max(...thr.map((t) => t.length));
  const hist = new Float64Array(maxB * K);
  const stack = [{ a: 0, b: idx.length, depth: 0, parentP: new Float64Array(K).fill(1 / K), node: -1, side: 0 }];
  while (stack.length) {
    const nd = stack.pop();
    const id = T.f.length;
    T.f.push(-1); T.t.push(0); T.l.push(-1); T.r.push(-1);
    if (nd.node >= 0) (nd.side ? T.r : T.l)[nd.node] = id;
    const c = new Float64Array(K);
    for (let t = nd.a; t < nd.b; t++) c[y[idx[t]]]++;
    const N = nd.b - nd.a;
    const p = new Float64Array(K);
    for (let k = 0; k < K; k++) p[k] = (c[k] + smooth * nd.parentP[k]) / (N + smooth);
    let nonzero = 0;
    for (let k = 0; k < K; k++) if (c[k] > 0) nonzero++;
    let best = null;
    if (nd.depth < maxDepth && N >= 2 * minLeaf && nonzero > 1) {
      let parentNH = nlogn(N);
      for (let k = 0; k < K; k++) parentNH -= nlogn(c[k]);
      const m = pickFeatures(D, mtry, rng, feats);
      for (let q = 0; q < m; q++) {
        const f = feats[q];
        const nb = thr[f].length + 1;
        if (nb < 2) continue;
        hist.fill(0, 0, nb * K);
        for (let t = nd.a; t < nd.b; t++) { const i = idx[t]; hist[B[i * D + f] * K + y[i]]++; }
        const L = new Float64Array(K);
        let nL = 0;
        for (let bin = 0; bin < nb - 1; bin++) {
          for (let k = 0; k < K; k++) { const v = hist[bin * K + k]; L[k] += v; nL += v; }
          const nR = N - nL;
          if (nL < minLeaf) continue;
          if (nR < minLeaf) break;
          let nhL = nlogn(nL), nhR = nlogn(nR);
          for (let k = 0; k < K; k++) { nhL -= nlogn(L[k]); nhR -= nlogn(c[k] - L[k]); }
          const gain = parentNH - nhL - nhR;
          if (gain > 1e-9 && (!best || gain > best.gain)) best = { gain, f, bin };
        }
      }
    }
    if (!best) {
      T.l[id] = T.leaf.length / K;
      for (let k = 0; k < K; k++) T.leaf.push(p[k]);
      continue;
    }
    const mid = partition(idx, nd.a, nd.b, B, D, best.f, best.bin);
    T.f[id] = best.f; T.t[id] = thr[best.f][best.bin];
    stack.push({ a: mid, b: nd.b, depth: nd.depth + 1, parentP: p, node: id, side: 1 });
    stack.push({ a: nd.a, b: mid, depth: nd.depth + 1, parentP: p, node: id, side: 0 });
  }
  return T;
}

/**
 * Regressionsbaum auf Gradienten g und Hesse-Werten h (XGBoost-Gewinn), Blattwert −G/(H+λ)·eta.
 * @returns {{f:number[], t:number[], l:number[], r:number[], v:number[]}}  f = −1 ⇒ Blatt mit Wert v
 */
export function growRegTree(B, D, g, h, idx, thr, o) {
  const { maxDepth, lambda = 1, minChildH = 1, eta = 0.1, colsample = 1, rng } = o;
  const T = { f: [], t: [], l: [], r: [], v: [] };
  const feats = new Int32Array(D);
  const mtry = Math.max(1, Math.round(colsample * D));
  const m = pickFeatures(D, mtry, rng, feats); // Spaltenstichprobe je Baum
  const maxB = 1 + Math.max(...thr.map((t) => t.length));
  const hg = new Float64Array(maxB), hh = new Float64Array(maxB);
  const stack = [{ a: 0, b: idx.length, depth: 0, node: -1, side: 0 }];
  while (stack.length) {
    const nd = stack.pop();
    const id = T.f.length;
    T.f.push(-1); T.t.push(0); T.l.push(-1); T.r.push(-1); T.v.push(0);
    if (nd.node >= 0) (nd.side ? T.r : T.l)[nd.node] = id;
    let G = 0, H = 0;
    for (let t = nd.a; t < nd.b; t++) { const i = idx[t]; G += g[i]; H += h[i]; }
    let best = null;
    if (nd.depth < maxDepth && H >= 2 * minChildH) {
      const base = (G * G) / (H + lambda);
      for (let q = 0; q < m; q++) {
        const f = feats[q];
        const nb = thr[f].length + 1;
        if (nb < 2) continue;
        hg.fill(0, 0, nb); hh.fill(0, 0, nb);
        for (let t = nd.a; t < nd.b; t++) { const i = idx[t]; const bb = B[i * D + f]; hg[bb] += g[i]; hh[bb] += h[i]; }
        let GL = 0, HL = 0;
        for (let bin = 0; bin < nb - 1; bin++) {
          GL += hg[bin]; HL += hh[bin];
          const GR = G - GL, HR = H - HL;
          if (HL < minChildH) continue;
          if (HR < minChildH) break;
          const gain = (GL * GL) / (HL + lambda) + (GR * GR) / (HR + lambda) - base;
          if (gain > 1e-9 && (!best || gain > best.gain)) best = { gain, f, bin };
        }
      }
    }
    if (!best) { T.v[id] = (-G / (H + lambda)) * eta; continue; }
    const mid = partition(idx, nd.a, nd.b, B, D, best.f, best.bin);
    T.f[id] = best.f; T.t[id] = thr[best.f][best.bin];
    stack.push({ a: mid, b: nd.b, depth: nd.depth + 1, node: id, side: 1 });
    stack.push({ a: nd.a, b: mid, depth: nd.depth + 1, node: id, side: 0 });
  }
  return T;
}

/** Blattindex (Klassifikationsbaum) bzw. Knotenindex des Blatts für x. */
export function leafOf(T, x) {
  let nd = 0;
  while (T.f[nd] >= 0) nd = x[T.f[nd]] <= T.t[nd] ? T.l[nd] : T.r[nd];
  return nd;
}

/** Kompakte Serialisierung eines Baums. */
export function treeToJSON(T) {
  const o = { f: Array.from(T.f), t: nums(T.t, 10), l: Array.from(T.l), r: Array.from(T.r) }; // Array.from: typisierte Arrays würden als Objekt serialisiert
  if (T.leaf) o.leaf = nums(T.leaf, 6);
  if (T.v) o.v = nums(T.v, 7);
  return o;
}
export function treeFromJSON(j) {
  const o = { f: Int32Array.from(j.f), t: Float64Array.from(j.t), l: Int32Array.from(j.l), r: Int32Array.from(j.r) };
  if (j.leaf) o.leaf = Float64Array.from(j.leaf);
  if (j.v) o.v = Float64Array.from(j.v);
  return o;
}
export const nodeCount = (T) => T.f.length;

class TreeModel {
  constructor({ tree, T = 1, hyper = {}, spec, D }) {
    Object.assign(this, { kind: 'tree', T, hyper, spec, D });
    this.tree = tree.f instanceof Int32Array ? tree : treeFromJSON(tree);
  }
  predictInto(f, out) {
    const nd = leafOf(this.tree, f.x);
    const o = this.tree.l[nd] * K;
    for (let k = 0; k < K; k++) out[k] = this.tree.leaf[o + k];
    return finalize(out, f.mask, this.T);
  }
  paramCount() { const n = nodeCount(this.tree); const leaves = this.tree.leaf.length / K; return (n - leaves) * 2 + leaves * K; }
  toJSON() { return { kind: this.kind, D: this.D, T: this.T, hyper: this.hyper, spec: this.spec, tree: treeToJSON(this.tree) }; }
}

export function fromJSON(j) { return new TreeModel(j); }

/** Gemeinsame Vorbereitung (Schwellen, Klassenmatrix) – wird von Baum, Forest und Boosting geteilt. */
export function prepareBins(ds, maxBins = 32) {
  if (ds._bins && ds._bins.maxBins === maxBins) return ds._bins;
  const thr = makeThresholds(ds.X, ds.n, ds.D, { maxBins });
  const B = binMatrix(ds.X, ds.n, ds.D, thr);
  ds._bins = { maxBins, thr, B };
  return ds._bins;
}

export function train(train, val, hyper = {}, { spec = DEFAULT_SPEC, log = () => {} } = {}) {
  const grid = hyper.grid || [{ maxDepth: 6, minLeaf: 100 }, { maxDepth: 10, minLeaf: 50 }, { maxDepth: 14, minLeaf: 25 }];
  const { thr, B } = prepareBins(train, hyper.maxBins ?? 32);
  let best = null;
  const sel = [];
  for (const g of grid) {
    const idx = Int32Array.from({ length: train.n }, (_, i) => i);
    const tree = growClassTree(B, train.D, train.y, idx, thr, { ...g, smooth: hyper.smooth ?? 2, rng: new Rng('tree') });
    const m = new TreeModel({ tree: treeFromJSON(treeToJSON(tree)), spec, D: train.D, hyper: { ...g, smooth: hyper.smooth ?? 2, maxBins: hyper.maxBins ?? 32, grid } });
    const ll = meanLogLoss(predictAll(m, val), val);
    sel.push({ ...g, valLogLoss: ll, nodes: tree.f.length });
    log(`  tree ${JSON.stringify(g)}: val LL ${ll.toFixed(5)} (${tree.f.length} Knoten)`);
    if (!best || ll < best.ll) best = { ll, m };
  }
  best.m.selection = sel;
  return best.m;
}
