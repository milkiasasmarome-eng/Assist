// Multinomiale logistische Regression mit L2-Regularisierung und maskierter Softmax.
//   z_k = b_k + w_k · x̃   (x̃ standardisiert),   p = softmax über die legalen Aktionen
//   Ziel: (1/n) Σ −ln p_y + (λ/2) Σ_k ||w_k||²   (Achsenabschnitte nicht bestraft), Optimierung mit L-BFGS.
// Gradient: ∂/∂z_k = p_k − 1[k = y] (p_k = 0 für illegale k).
// fitSoftmax ist allgemein (beliebige Klassenzahl, Maske optional) und wird auch von der
// Verhaltensklassifizierung genutzt.

import { K, finalize, maskedSoftmax, nums } from '../util.js';
import { DEFAULT_SPEC } from '../features.js';
import { lbfgs } from './lbfgs.js';
import { standardizer, standardize, predictAll, meanLogLoss } from './common.js';

/**
 * @param {Float64Array} Z  n × D (bereits standardisiert)
 * @param {Uint8Array} y  Klassen
 * @param {Uint8Array|null} mask  Bitmaske je Zeile oder null (alle Klassen legal)
 * @param {number} Kc  Klassenzahl
 * @param {number} lambda
 * @returns {{theta:Float64Array, iters:number, converged:boolean, f:number}}  theta[k*(D+1)+j], j = D ist der Achsenabschnitt
 */
export function fitSoftmax(Z, n, D, y, mask, Kc, lambda, o = {}) {
  const fg = (th, g) => softmaxLoss(th, Z, n, D, y, mask, Kc, lambda, g);
  const x0 = o.init ? Float64Array.from(o.init) : new Float64Array(Kc * (D + 1));
  const r = lbfgs(fg, x0, { maxIter: o.maxIter ?? 300, gtol: o.gtol ?? 1e-6, ftol: o.ftol ?? 1e-12 });
  return { theta: r.x, iters: r.iters, converged: r.converged, f: r.f, gnorm: r.gnorm };
}

/**
 * Zielfunktion (1/n) Σ −ln p_y + (λ/2) Σ ||w_k||² und ihr Gradient (nach g, falls angegeben).
 * Parameter theta[k*(D+1)+j], j = D ist der Achsenabschnitt (nicht bestraft).
 */
export function softmaxLoss(th, Z, n, D, y, mask, Kc, lambda, g = null) {
  const P = D + 1;
  const all = (1 << Kc) - 1;
  const z = new Float64Array(Kc);
  if (g) g.fill(0);
  let f = 0;
  for (let i = 0; i < n; i++) {
    const m = mask ? mask[i] : all;
    const row = i * D;
    for (let k = 0; k < Kc; k++) {
      if (!(m & (1 << k))) { z[k] = 0; continue; }
      let s = th[k * P + D];
      const w = k * P;
      for (let j = 0; j < D; j++) s += th[w + j] * Z[row + j];
      z[k] = s;
    }
    maskedSoftmax(z, m, z);
    f -= Math.log(Math.max(1e-300, z[y[i]]));
    if (!g) continue;
    for (let k = 0; k < Kc; k++) {
      if (!(m & (1 << k))) continue;
      const gk = z[k] - (k === y[i] ? 1 : 0);
      if (gk === 0) continue;
      const w = k * P;
      for (let j = 0; j < D; j++) g[w + j] += gk * Z[row + j];
      g[w + D] += gk;
    }
  }
  f /= n;
  if (g) for (let t = 0; t < g.length; t++) g[t] /= n;
  for (let k = 0; k < Kc; k++) for (let j = 0; j < D; j++) { const v = th[k * P + j]; f += 0.5 * lambda * v * v; if (g) g[k * P + j] += lambda * v; }
  return f;
}

class LogRegModel {
  constructor({ theta, mu, sd, D, T = 1, hyper = {}, spec, fit = null }) {
    Object.assign(this, { kind: 'logreg', D, T, hyper, spec, fit });
    this.theta = Float64Array.from(theta); this.mu = Float64Array.from(mu); this.sd = Float64Array.from(sd);
    this._z = new Float64Array(D);
  }
  predictInto(f, out) {
    const D = this.D, P = D + 1, th = this.theta, zz = this._z;
    for (let j = 0; j < D; j++) zz[j] = (f.x[j] - this.mu[j]) / this.sd[j];
    for (let k = 0; k < K; k++) {
      if (!(f.mask & (1 << k))) { out[k] = 0; continue; }
      let s = th[k * P + D];
      for (let j = 0; j < D; j++) s += th[k * P + j] * zz[j];
      out[k] = s;
    }
    maskedSoftmax(out, f.mask, out);
    return finalize(out, f.mask, this.T);
  }
  paramCount() { return this.theta.length; }
  toJSON() { return { kind: this.kind, D: this.D, T: this.T, hyper: this.hyper, spec: this.spec, fit: this.fit, theta: nums(this.theta, 9), mu: nums(this.mu, 9), sd: nums(this.sd, 9) }; }
}

export function fromJSON(j) { return new LogRegModel(j); }

export function train(train, val, hyper = {}, { spec = DEFAULT_SPEC, log = () => {} } = {}) {
  const lambdas = [...(hyper.lambdas || [1e-3, 1e-4, 1e-5])].sort((a, b) => b - a); // groß → klein (Warmstart)
  const st = standardizer(train.X, train.n, train.D);
  const Z = standardize(train.X, train.n, train.D, st);
  let init = null, best = null;
  const grid = [];
  for (const lambda of lambdas) {
    const t0 = performance.now();
    const r = fitSoftmax(Z, train.n, train.D, train.y, train.mask, K, lambda, { init, maxIter: hyper.maxIter ?? 300, gtol: hyper.gtol ?? 1e-5, ftol: hyper.ftol ?? 1e-9 });
    init = r.theta;
    const m = new LogRegModel({ theta: r.theta, mu: st.mu, sd: st.sd, D: train.D, spec, hyper: { lambda, lambdas, maxIter: hyper.maxIter ?? 300, gtol: hyper.gtol ?? 1e-5, ftol: hyper.ftol ?? 1e-9 }, fit: { iters: r.iters, converged: r.converged, objective: r.f, gradNorm: r.gnorm } });
    const ll = meanLogLoss(predictAll(m, val), val);
    grid.push({ lambda, valLogLoss: ll, iters: r.iters, converged: r.converged, objective: r.f, gradNorm: r.gnorm, ms: Math.round(performance.now() - t0) });
    log(`  logreg λ=${lambda}: val LL ${ll.toFixed(5)} (${r.iters} Iterationen)`);
    if (!best || ll < best.ll) best = { ll, m };
  }
  best.m.selection = grid;
  return best.m;
}
