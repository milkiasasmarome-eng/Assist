// Verzeichnis der Modellarten: Training und Deserialisierung.

import * as bayes from './bayes.js';
import * as sequence from './sequence.js';
import * as logreg from './logreg.js';
import * as tree from './tree.js';
import * as forest from './forest.js';
import * as gbm from './gbm.js';
import * as mlp from './mlp.js';
import * as ensemble from './ensemble.js';

export const MODEL_KINDS = { bayes, sequence, logreg, tree, forest, gbm, mlp, ensemble };

/** Kurzbeschreibung je Modellart (Dokumentation, Bericht). */
export const MODEL_LABELS = {
  bayes: 'Bayes-Basismodell (Dirichlet je Situation und Spieler)',
  sequence: 'Sequenzmodell (Markov 1. Ordnung, Back-off, Vergessen)',
  logreg: 'Multinomiale logistische Regression (L2)',
  tree: 'Entscheidungsbaum',
  forest: 'Random Forest',
  gbm: 'Gradient Boosting (Softmax, kleine Bäume)',
  mlp: 'Neuronales Netz (MLP, Adam)',
  ensemble: 'Ensemble (Mittel kalibrierter Modelle)',
};

/** Modell aus gespeichertem JSON. */
export function modelFromJSON(j) {
  const k = MODEL_KINDS[j && j.kind];
  if (!k) throw new Error(`Unbekannte Modellart ${j && j.kind}`);
  return j.kind === 'ensemble' ? k.fromJSON(j, modelFromJSON) : k.fromJSON(j);
}

/** Rundreise über JSON: das Modell so, wie es gespeichert und wieder geladen würde. */
export function roundTrip(model) {
  const m = modelFromJSON(JSON.parse(JSON.stringify(model.toJSON())));
  for (const k of ['selection', 'fit']) if (model[k] && !m[k]) m[k] = model[k];
  return m;
}
