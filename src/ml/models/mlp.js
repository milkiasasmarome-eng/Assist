// Neuronales Netz: mehrschichtiges Perzeptron (ReLU) mit maskierter Softmax-Ausgabe.
// Training: Mini-Batches, Adam (Kingma & Ba 2015) mit entkoppeltem Weight Decay (Loshchilov & Hutter 2019),
// He-Initialisierung aus dem seedbaren Generator, frühes Stoppen auf den Validierungsdaten (beste Epoche wird behalten).

import { K, finalize, maskedSoftmax, nums, gauss } from '../util.js';
import { DEFAULT_SPEC } from '../features.js';
import { Rng } from '../../core/rng.js';
import { standardizer, standardize } from './common.js';

class MlpModel {
  constructor({ sizes, W, b, mu, sd, T = 1, hyper = {}, spec, fit = null }) {
    Object.assign(this, { kind: 'mlp', sizes, T, hyper, spec, fit });
    this.W = W.map((w) => Float64Array.from(w)); this.b = b.map((v) => Float64Array.from(v));
    this.mu = Float64Array.from(mu); this.sd = Float64Array.from(sd);
    this._a = sizes.map((s) => new Float64Array(s));
  }
  /** Vorwärtsrechnung auf einem standardisierten Eingang z; schreibt Logits nach out. */
  _forward(z, out, acts = this._a, pres = null) {
    acts[0].set(z);
    const L = this.W.length;
    for (let l = 0; l < L; l++) {
      const nin = this.sizes[l], nout = this.sizes[l + 1], W = this.W[l], b = this.b[l], a = acts[l];
      const dst = l === L - 1 ? out : acts[l + 1];
      for (let o = 0; o < nout; o++) {
        let s = b[o];
        const row = o * nin;
        for (let i = 0; i < nin; i++) s += W[row + i] * a[i];
        if (pres) pres[l][o] = s;
        dst[o] = l === L - 1 ? s : s > 0 ? s : 0;
      }
    }
    return out;
  }
  predictInto(f, out) {
    const z = this._a[0];
    for (let j = 0; j < z.length; j++) z[j] = (f.x[j] - this.mu[j]) / this.sd[j];
    this._forward(z, out);
    maskedSoftmax(out, f.mask, out);
    return finalize(out, f.mask, this.T);
  }
  paramCount() { return this.W.reduce((a, w) => a + w.length, 0) + this.b.reduce((a, v) => a + v.length, 0); }
  toJSON() { return { kind: this.kind, sizes: this.sizes, T: this.T, hyper: this.hyper, spec: this.spec, fit: this.fit, W: this.W.map((w) => nums(w, 8)), b: this.b.map((v) => nums(v, 8)), mu: nums(this.mu, 9), sd: nums(this.sd, 9) }; }
}

export function fromJSON(j) { return new MlpModel(j); }

function valLL(model, Zv, val) {
  const out = new Float64Array(K);
  let s = 0;
  const D = val.D;
  for (let i = 0; i < val.n; i++) {
    model._forward(Zv.subarray(i * D, i * D + D), out);
    maskedSoftmax(out, val.mask[i], out);
    s -= Math.log(Math.max(1e-15, out[val.y[i]]));
  }
  return s / val.n;
}

function fitOne(train, val, Z, Zv, st, H, spec, log) {
  const rng = new Rng(`mlp:${H.hidden.join('x')}:${H.seed}`);
  const sizes = [train.D, ...H.hidden, K];
  const L = sizes.length - 1;
  const W0 = [], b0 = [];
  for (let l = 0; l < L; l++) {
    const scale = Math.sqrt((l === L - 1 ? 1 : 2) / sizes[l]);
    W0.push(Float64Array.from({ length: sizes[l] * sizes[l + 1] }, () => gauss(rng) * scale));
    b0.push(new Float64Array(sizes[l + 1]));
  }
  const model = new MlpModel({ sizes, W: W0, b: b0, mu: st.mu, sd: st.sd, spec, hyper: H });
  const W = model.W, b = model.b; // Training aktualisiert die Gewichte des Modells direkt
  const gW = W.map((w) => new Float64Array(w.length)), gb = b.map((v) => new Float64Array(v.length));
  const mW = W.map((w) => new Float64Array(w.length)), vW = W.map((w) => new Float64Array(w.length));
  const mb = b.map((v) => new Float64Array(v.length)), vb = b.map((v) => new Float64Array(v.length));
  const acts = sizes.map((s) => new Float64Array(s));
  const pres = sizes.slice(1).map((s) => new Float64Array(s));
  const deltas = sizes.slice(1).map((s) => new Float64Array(s));
  const out = new Float64Array(K);
  const order = Int32Array.from({ length: train.n }, (_, i) => i);
  const D = train.D;
  let step = 0;
  let best = { ll: Infinity, epoch: 0, W: null, b: null };
  const curve = [];
  for (let ep = 1; ep <= H.epochs; ep++) {
    rng.shuffle(order);
    for (let s0 = 0; s0 < train.n; s0 += H.batch) {
      const s1 = Math.min(train.n, s0 + H.batch);
      for (const g of gW) g.fill(0);
      for (const g of gb) g.fill(0);
      for (let t = s0; t < s1; t++) {
        const i = order[t];
        model._forward(Z.subarray(i * D, i * D + D), out, acts, pres);
        maskedSoftmax(out, train.mask[i], out);
        const dL = deltas[L - 1];
        for (let k = 0; k < K; k++) dL[k] = train.mask[i] & (1 << k) ? out[k] - (train.y[i] === k ? 1 : 0) : 0;
        for (let l = L - 1; l >= 0; l--) {
          const nin = sizes[l], nout = sizes[l + 1], a = acts[l], dl = deltas[l], gw = gW[l], wl = W[l];
          for (let o = 0; o < nout; o++) {
            const d = dl[o];
            if (d === 0) continue;
            gb[l][o] += d;
            const row = o * nin;
            for (let q = 0; q < nin; q++) gw[row + q] += d * a[q];
          }
          if (l > 0) {
            const dp = deltas[l - 1], pp = pres[l - 1];
            for (let q = 0; q < nin; q++) {
              if (pp[q] <= 0) { dp[q] = 0; continue; }
              let s = 0;
              for (let o = 0; o < nout; o++) s += wl[o * nin + q] * dl[o];
              dp[q] = s;
            }
          }
        }
      }
      step++;
      const bs = s1 - s0, b1 = 0.9, b2 = 0.999, eps = 1e-8;
      const c1 = 1 - Math.pow(b1, step), c2 = 1 - Math.pow(b2, step);
      for (let l = 0; l < L; l++) {
        const upd = (P, G, M, V, decay) => {
          for (let q = 0; q < P.length; q++) {
            const gq = G[q] / bs;
            M[q] = b1 * M[q] + (1 - b1) * gq;
            V[q] = b2 * V[q] + (1 - b2) * gq * gq;
            P[q] -= H.lr * ((M[q] / c1) / (Math.sqrt(V[q] / c2) + eps) + decay * P[q]);
          }
        };
        upd(W[l], gW[l], mW[l], vW[l], H.weightDecay);
        upd(b[l], gb[l], mb[l], vb[l], 0);
      }
    }
    const ll = valLL(model, Zv, val);
    curve.push({ epoch: ep, valLogLoss: ll });
    log(`  mlp ${H.hidden.join('x')} Epoche ${ep}: val LL ${ll.toFixed(5)}`);
    if (ll < best.ll - 1e-6) best = { ll, epoch: ep, W: W.map((w) => w.slice()), b: b.map((v) => v.slice()) };
    else if (ep - best.epoch >= H.patience) break;
  }
  const final = new MlpModel({ sizes, W: best.W, b: best.b, mu: st.mu, sd: st.sd, spec, hyper: H, fit: { bestEpoch: best.epoch, epochsRun: curve.length, curve } });
  return { model: final, ll: best.ll };
}

export function train(train, val, hyper = {}, { spec = DEFAULT_SPEC, log = () => {} } = {}) {
  const base = { lr: 2e-3, batch: 128, epochs: 15, patience: 3, weightDecay: 1e-4, seed: 1, ...hyper };
  const grid = hyper.grid || [{ hidden: [64, 32] }];
  const st = standardizer(train.X, train.n, train.D);
  const Z = standardize(train.X, train.n, train.D, st);
  const Zv = standardize(val.X, val.n, val.D, st);
  let best = null;
  const sel = [];
  for (const g of grid) {
    const H = { ...base, ...g };
    delete H.grid;
    const r = fitOne(train, val, Z, Zv, st, H, spec, log);
    // gespeicherte (gerundete) Fassung verwenden
    const m = fromJSON(JSON.parse(JSON.stringify(r.model.toJSON())));
    m.fit = r.model.fit;
    sel.push({ hidden: g.hidden, valLogLoss: r.ll, bestEpoch: r.model.fit.bestEpoch });
    if (!best || r.ll < best.ll) best = { ll: r.ll, m };
  }
  best.m.hyper = { ...best.m.hyper, grid };
  best.m.selection = sel;
  return best.m;
}
