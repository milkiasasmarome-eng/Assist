// Random Forest (Breiman 2001): Klassifikationsbäume auf Teilstichproben der Zeilen (ohne Zurücklegen) mit
// zufälliger Merkmalsauswahl je Knoten (mtry); Vorhersage = Mittel der Blattverteilungen, danach Maske und Temperatur.

import { K, finalize } from '../util.js';
import { DEFAULT_SPEC } from '../features.js';
import { Rng } from '../../core/rng.js';
import { growClassTree, prepareBins, treeToJSON, treeFromJSON, leafOf, nodeCount } from './tree.js';
import { predictAll, meanLogLoss } from './common.js';

class ForestModel {
  constructor({ trees, T = 1, hyper = {}, spec, D }) {
    Object.assign(this, { kind: 'forest', T, hyper, spec, D });
    this.trees = trees.map((t) => (t.f instanceof Int32Array ? t : treeFromJSON(t)));
  }
  predictInto(f, out) {
    out.fill(0);
    for (const t of this.trees) {
      const o = t.l[leafOf(t, f.x)] * K;
      for (let k = 0; k < K; k++) out[k] += t.leaf[o + k];
    }
    return finalize(out, f.mask, this.T);
  }
  paramCount() { let s = 0; for (const t of this.trees) { const leaves = t.leaf.length / K; s += (nodeCount(t) - leaves) * 2 + leaves * K; } return s; }
  toJSON() { return { kind: this.kind, D: this.D, T: this.T, hyper: this.hyper, spec: this.spec, trees: this.trees.map(treeToJSON) }; }
}

export function fromJSON(j) { return new ForestModel(j); }

export function train(train, val, hyper = {}, { spec = DEFAULT_SPEC, log = () => {} } = {}) {
  const grid = hyper.grid || [{ maxDepth: 12, minLeaf: 20 }, { maxDepth: 16, minLeaf: 10 }];
  const nTrees = hyper.trees ?? 40;
  const frac = hyper.sample ?? 0.5;
  const mtry = hyper.mtry ?? Math.round(Math.sqrt(train.D));
  const { thr, B } = prepareBins(train, hyper.maxBins ?? 32);
  let best = null;
  const sel = [];
  for (const g of grid) {
    // Optionaler Trainings-Seed (0.4.0): ohne hyper.seed exakt wie bisher
    const seeded = hyper.seed !== undefined && hyper.seed !== null;
    const rng = new Rng(`forest:${g.maxDepth}:${g.minLeaf}${seeded ? `:${hyper.seed}` : ''}`);
    const trees = [];
    const all = Int32Array.from({ length: train.n }, (_, i) => i);
    const m = Math.round(frac * train.n);
    for (let t = 0; t < nTrees; t++) {
      const perm = rng.shuffle(all.slice());
      const idx = perm.slice(0, m);
      trees.push(treeFromJSON(treeToJSON(growClassTree(B, train.D, train.y, idx, thr, { ...g, mtry, smooth: hyper.smooth ?? 2, rng }))));
    }
    const model = new ForestModel({ trees, spec, D: train.D, hyper: { ...g, trees: nTrees, sample: frac, mtry, smooth: hyper.smooth ?? 2, maxBins: hyper.maxBins ?? 32, grid, ...(seeded ? { seed: hyper.seed } : {}) } });
    const ll = meanLogLoss(predictAll(model, val), val);
    const nodes = trees.reduce((a, t) => a + nodeCount(t), 0);
    sel.push({ ...g, valLogLoss: ll, nodes });
    log(`  forest ${JSON.stringify(g)}: val LL ${ll.toFixed(5)} (${nodes} Knoten)`);
    if (!best || ll < best.ll) best = { ll, m: model };
  }
  best.m.selection = sel;
  return best.m;
}
