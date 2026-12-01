// Sequenzmodell: Markov-Kette 1. Ordnung über die eigene Voraktion in derselben Hand, mit Back-off auf die
// Situation, kombiniert mit exponentiell vergessenen Aktionszählern des Spielers (Rekurrenz über seine
// Entscheidungsfolge – passt sich Strategiewechseln an).
//   P0(a | s)        Population je Situation (Dirichlet(1))
//   P1(a | s, prev)  = (c(s,prev,a) + β·P0(a|s)) / (N(s,prev) + β)            Population, Back-off auf s
//   r_a              = [(ñ_a + α·P0(a|s)) / (Ñ + α)] / P0(a|s)                  Spielerfaktor aus vergessenen Zählern
//   p(a | s, prev, Spieler) ∝ P1(a | s, prev) · r_a                            über die legalen Aktionen
// ñ: Zähler mit Halbwertszeit H Entscheidungen (H ∈ {100, 400} aus dem Profil oder ∞ = alle früheren Hände).
// β, α, H werden auf den Validierungsdaten aus festen Rastern gewählt.

import { K, finalize, nums } from '../util.js';
import { sitPriorOf, DEFAULT_SPEC, PREV } from '../features.js';
import { HALF_LIVES } from '../profile-stats.js';
import { sitCounts, smoothDist, predictAll, meanLogLoss } from './common.js';

class SequenceModel {
  constructor({ beta, alpha, H, pop0, pop1, spec, T = 1, hyper = {} }) {
    Object.assign(this, { kind: 'sequence', beta, alpha, H, pop0, pop1, spec, T, hyper });
    this._p0 = new Map(Object.entries(pop0).map(([k, v]) => [k, Float64Array.from(v)]));
    this._c1 = new Map(Object.entries(pop1).map(([k, v]) => [k, Float64Array.from(v)]));
    this._hi = H === null ? -1 : HALF_LIVES.indexOf(H);
    if (H !== null && this._hi < 0) throw new Error(`Sequenzmodell: Halbwertszeit ${H} nicht im Profil vorhanden`);
  }
  predictInto(f, out) {
    const p0 = this._p0.get(f.sit) || sitPriorOf(this.spec, f.sit, f.mask);
    const c1 = this._c1.get(`${f.sit}|${PREV[f.prev]}`);
    const c = this._hi < 0 ? f.cLife : f.cRec[this._hi];
    let n1 = 0, nn = 0;
    for (let k = 0; k < K; k++) if (f.mask & (1 << k)) { n1 += c1 ? c1[k] : 0; nn += c[k]; }
    for (let k = 0; k < K; k++) {
      if (!(f.mask & (1 << k)) || !(p0[k] > 0)) { out[k] = 0; continue; }
      const P1 = ((c1 ? c1[k] : 0) + this.beta * p0[k]) / (n1 + this.beta);
      const r = ((c[k] + this.alpha * p0[k]) / (nn + this.alpha)) / p0[k];
      out[k] = P1 * r;
    }
    return finalize(out, f.mask, this.T);
  }
  paramCount() { return (Object.keys(this.pop0).length + Object.keys(this.pop1).length) * K + 3; }
  toJSON() {
    const m = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, nums(v)]));
    return { kind: this.kind, beta: this.beta, alpha: this.alpha, H: this.H, T: this.T, hyper: this.hyper, spec: this.spec, pop0: m(this.pop0), pop1: m(this.pop1) };
  }
}

export function fromJSON(j) { return new SequenceModel(j); }

export function train(train, val, hyper = {}, { spec = DEFAULT_SPEC } = {}) {
  const betas = hyper.betas || [2, 10, 50];
  const alphas = hyper.alphas || [5, 20, 50];
  const Hs = hyper.halfLives || [100, 400, null];
  const pop0 = {}, pop1 = {};
  for (const [s, { c, mask }] of sitCounts(train)) pop0[s] = Array.from(smoothDist(c, mask, 1));
  for (const [s, { c }] of sitCounts(train, (i) => `${train.sitKeys[train.sit[i]]}|${PREV[train.prev[i]]}`)) pop1[s] = Array.from(c);
  let best = null;
  const grid = [];
  for (const beta of betas) for (const alpha of alphas) for (const H of Hs) {
    const m = new SequenceModel({ beta, alpha, H, pop0, pop1, spec, hyper: { betas, alphas, halfLives: Hs } });
    const ll = meanLogLoss(predictAll(m, val), val);
    grid.push({ beta, alpha, H, valLogLoss: ll });
    if (!best || ll < best.ll) best = { ll, m };
  }
  best.m.selection = grid;
  return best.m;
}
