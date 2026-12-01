// Gradient Boosting mit Softmax (Friedman 2001; Newton-Schritte wie XGBoost, Chen & Guestrin 2016):
//   F_k(x) = b_k + Σ_r η·f_{r,k}(x),  p = maskierte Softmax(F)
// Je Runde und Klasse ein kleiner Regressionsbaum auf g = p_k − 1[y = k], h = p_k(1 − p_k) (nur Zeilen, in denen k
// legal ist). Zeilen-Teilstichprobe je Runde, Spaltenstichprobe je Baum, frühes Stoppen auf den Validierungsdaten.

import { K, finalize, maskedSoftmax, nums } from '../util.js';
import { DEFAULT_SPEC } from '../features.js';
import { Rng } from '../../core/rng.js';
import { growRegTree, prepareBins, treeToJSON, treeFromJSON, leafOf, nodeCount } from './tree.js';

class GbmModel {
  constructor({ base, rounds, T = 1, hyper = {}, spec, D, fit = null }) {
    Object.assign(this, { kind: 'gbm', T, hyper, spec, D, fit });
    this.base = Float64Array.from(base);
    this.rounds = rounds.map((r) => r.map((t) => (t.f instanceof Int32Array ? t : treeFromJSON(t))));
  }
  predictInto(f, out) {
    for (let k = 0; k < K; k++) out[k] = this.base[k];
    for (const r of this.rounds) for (let k = 0; k < K; k++) { const t = r[k]; out[k] += t.v[leafOf(t, f.x)]; }
    maskedSoftmax(out, f.mask, out);
    return finalize(out, f.mask, this.T);
  }
  paramCount() { let s = K; for (const r of this.rounds) for (const t of r) { const n = nodeCount(t); s += n * 2; } return s; }
  toJSON() { return { kind: this.kind, D: this.D, T: this.T, hyper: this.hyper, spec: this.spec, fit: this.fit, base: nums(this.base, 9), rounds: this.rounds.map((r) => r.map(treeToJSON)) }; }
}

export function fromJSON(j) { return new GbmModel(j); }

function rowsLL(F, ds) {
  const z = new Float64Array(K);
  let s = 0;
  for (let i = 0; i < ds.n; i++) {
    for (let k = 0; k < K; k++) z[k] = F[i * K + k];
    maskedSoftmax(z, ds.mask[i], z);
    s -= Math.log(Math.max(1e-15, z[ds.y[i]]));
  }
  return s / ds.n;
}

export function train(train, val, hyper = {}, { spec = DEFAULT_SPEC, log = () => {} } = {}) {
  const H = { maxDepth: 3, eta: 0.1, lambda: 1, minChildH: 2, subsample: 0.5, colsample: 0.5, maxRounds: 400, checkEvery: 10, patience: 50, maxBins: 32, ...hyper };
  const { thr, B } = prepareBins(train, H.maxBins);
  const n = train.n, D = train.D;
  const cnt = new Float64Array(K);
  for (let i = 0; i < n; i++) cnt[train.y[i]]++;
  const base = Float64Array.from(cnt, (c) => Number(Math.log((c + 1) / (n + K)).toPrecision(9)));
  const F = new Float64Array(n * K), Fv = new Float64Array(val.n * K);
  for (let i = 0; i < n; i++) F.set(base, i * K);
  for (let i = 0; i < val.n; i++) Fv.set(base, i * K);
  // Optionaler Trainings-Seed (0.4.0, Stabilitätsanalyse): ohne hyper.seed exakt wie bisher ('gbm'), daher bleiben
  // gespeicherte Modelle (gbm-v6) reproduzierbar; mit Seed nur andere Zeilen-/Spaltenstichproben.
  const rng = new Rng(H.seed === undefined || H.seed === null ? 'gbm' : `gbm:${H.seed}`);
  const g = new Float64Array(n), h = new Float64Array(n);
  const p = new Float64Array(n * K), z = new Float64Array(K);
  const all = Int32Array.from({ length: n }, (_, i) => i);
  const rounds = [];
  let best = { ll: rowsLL(Fv, val), rounds: 0 };
  const curve = [{ rounds: 0, valLogLoss: best.ll }];
  for (let r = 0; r < H.maxRounds; r++) {
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < K; k++) z[k] = F[i * K + k];
      maskedSoftmax(z, train.mask[i], z);
      p.set(z, i * K);
    }
    const sub = rng.shuffle(all.slice()).subarray(0, Math.round(H.subsample * n));
    const trees = [];
    for (let k = 0; k < K; k++) {
      const bit = 1 << k;
      const idxArr = [];
      for (const i of sub) if (train.mask[i] & bit) { const pk = p[i * K + k]; g[i] = pk - (train.y[i] === k ? 1 : 0); h[i] = Math.max(1e-6, pk * (1 - pk)); idxArr.push(i); }
      const t = treeFromJSON(treeToJSON(growRegTree(B, D, g, h, Int32Array.from(idxArr), thr, { maxDepth: H.maxDepth, lambda: H.lambda, minChildH: H.minChildH, eta: H.eta, colsample: H.colsample, rng })));
      trees.push(t);
      for (let i = 0; i < n; i++) if (train.mask[i] & bit) F[i * K + k] += t.v[leafOf(t, train.X.subarray(i * D, i * D + D))];
      for (let i = 0; i < val.n; i++) if (val.mask[i] & bit) Fv[i * K + k] += t.v[leafOf(t, val.X.subarray(i * D, i * D + D))];
    }
    rounds.push(trees);
    if ((r + 1) % H.checkEvery === 0) {
      const ll = rowsLL(Fv, val);
      curve.push({ rounds: r + 1, valLogLoss: ll });
      if (ll < best.ll - 1e-7) best = { ll, rounds: r + 1 };
      log(`  gbm Runde ${r + 1}: val LL ${ll.toFixed(5)}`);
      if (r + 1 - best.rounds >= H.patience) break;
    }
  }
  const model = new GbmModel({ base, rounds: rounds.slice(0, best.rounds), spec, D, hyper: H, fit: { trainedRounds: rounds.length, bestRounds: best.rounds, curve } });
  model.selection = curve;
  return model;
}
