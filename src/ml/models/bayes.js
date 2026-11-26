// Bayes-Basismodell: Dirichlet-Multinomial je Situation und Spieler mit Populations-Prior.
//   p(a | Situation s, Spieler) = (n_a + α·π_a(s)) / (N + α)   über die legalen Aktionen
// n_a: frühere Aktionen des Spielers in s (cLife aus featurize), π(s): Populationsverteilung aus den
// Trainingszeilen (Dirichlet(1)-geglättet; unbekannte Situation ⇒ Prior der Merkmals-Spezifikation bzw. gleichverteilt).
// α wird auf den Validierungsdaten aus einem festen Raster gewählt. Funktioniert ohne jedes Training als
// Rückfallebene (fallbackBayes) nur mit dem Populations-Prior der Spezifikation.

import { K, finalize, nums } from '../util.js';
import { sitPriorOf, DEFAULT_SPEC } from '../features.js';
import { sitCounts, smoothDist, predictAll, meanLogLoss } from './common.js';

class BayesModel {
  constructor({ alpha, pop, spec, T = 1, hyper = {} }) {
    this.kind = 'bayes'; this.alpha = alpha; this.pop = pop; this.spec = spec; this.T = T; this.hyper = hyper;
    this._pop = new Map(Object.entries(pop).map(([k, v]) => [k, Float64Array.from(v)]));
  }
  prior(f) { return this._pop.get(f.sit) || sitPriorOf(this.spec, f.sit, f.mask); }
  predictInto(f, out) {
    const pi = this.prior(f);
    for (let k = 0; k < K; k++) out[k] = f.cLife[k] + this.alpha * pi[k];
    return finalize(out, f.mask, this.T);
  }
  paramCount() { return Object.keys(this.pop).length * K + 1; }
  toJSON() { return { kind: this.kind, alpha: this.alpha, T: this.T, hyper: this.hyper, spec: this.spec, pop: Object.fromEntries(Object.entries(this.pop).map(([k, v]) => [k, nums(v)])) }; }
}

export function fromJSON(j) { return new BayesModel(j); }

/** Rückfallebene ohne Training: Populations-Prior der Spezifikation, feste Stärke α. */
export function fallbackBayes(spec = DEFAULT_SPEC, alpha = 10) {
  return new BayesModel({ alpha, pop: spec.sitPrior, spec, hyper: { fallback: true } });
}

/**
 * @param {object} train  Datensatz (dataset.js)  @param {object} val
 * @param {{alphas?:number[]}} hyper
 */
export function train(train, val, hyper = {}, { spec = DEFAULT_SPEC } = {}) {
  const alphas = hyper.alphas || [1, 2, 5, 10, 20, 50];
  const pop = {};
  for (const [s, { c, mask }] of sitCounts(train)) pop[s] = Array.from(smoothDist(c, mask, 1));
  let best = null;
  const grid = [];
  for (const alpha of alphas) {
    const m = new BayesModel({ alpha, pop, spec, hyper: { alphas } });
    const ll = meanLogLoss(predictAll(m, val), val);
    grid.push({ alpha, valLogLoss: ll });
    if (!best || ll < best.ll) best = { ll, m };
  }
  best.m.selection = grid;
  return best.m;
}
