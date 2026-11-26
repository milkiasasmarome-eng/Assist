// Ensemble: gleichgewichtetes Mittel der Wahrscheinlichkeiten bereits temperatur-kalibrierter Modelle,
// anschließend eigene Temperatur (auf den Validierungsdaten). Alle Mitglieder müssen dieselbe
// Merkmals-Spezifikation verwenden (sonst würden sie unterschiedliche Merkmale erwarten).

import { K, finalize } from '../util.js';
import { canonical } from '../../core/hash.js';

class EnsembleModel {
  constructor({ members, weights, T = 1, hyper = {}, spec }) {
    Object.assign(this, { kind: 'ensemble', members, T, hyper, spec });
    this.weights = weights || members.map(() => 1 / members.length);
    const s0 = canonical(spec);
    for (const m of members) if (canonical(m.spec) !== s0) throw new Error('Ensemble: Mitglieder mit abweichender Merkmals-Spezifikation');
    this._buf = new Float64Array(K);
  }
  predictInto(f, out) {
    out.fill(0);
    for (let j = 0; j < this.members.length; j++) {
      this.members[j].predictInto(f, this._buf);
      for (let k = 0; k < K; k++) out[k] += this.weights[j] * this._buf[k];
    }
    return finalize(out, f.mask, this.T);
  }
  paramCount() { return this.members.reduce((a, m) => a + m.paramCount(), 0) + this.members.length; }
  toJSON() { return { kind: this.kind, T: this.T, hyper: this.hyper, spec: this.spec, weights: this.weights, members: this.members.map((m) => m.toJSON()) }; }
}

/** @param {(j:object)=>object} resolve  Deserialisierung der Mitglieder (modelFromJSON) */
export function fromJSON(j, resolve) { return new EnsembleModel({ ...j, members: j.members.map(resolve) }); }

export function train(train, val, hyper = {}, { members, spec }) {
  if (!members || members.length < 2) throw new Error('Ensemble braucht mindestens zwei Mitglieder');
  return new EnsembleModel({ members, spec: spec || members[0].spec, hyper: { members: members.map((m) => m.kind), weighting: 'gleich' } });
}
