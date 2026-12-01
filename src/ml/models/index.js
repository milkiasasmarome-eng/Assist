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

/**
 * Prüfbefund C M-1 (0.4.0): Passt ein gespeichertes Modell zum heutigen Merkmalscode? Prüft Spec-Format, Merkmalszahl, die Eingangsgröße
 * jedes (Teil-)Modells und dass kein Baumknoten auf ein Merkmal außerhalb des Vektors zeigt. Gibt eine Liste von Abweichungen zurück
 * (leer = kompatibel). Die Reihenfolge der Merkmalsnamen ist nicht im Modell gespeichert; sie sichert Test V4-C1 (Fingerabdruck).
 */
export function compatibilityIssues(j, D, format = 'pai.mlspec/1') {
  const issues = [];
  const walk = (m, path) => {
    if (!m || typeof m !== 'object') return;
    if (m.spec && (m.spec.format !== format || m.spec.features !== D)) issues.push(`${path}: Spec ${m.spec.format}/${m.spec.features} statt ${format}/${D}`);
    if (m.D !== undefined && m.D !== D) issues.push(`${path}: D=${m.D} statt ${D}`);
    if (Array.isArray(m.sizes) && m.sizes[0] !== D) issues.push(`${path}: Eingang ${m.sizes[0]} statt ${D}`);
    if (Array.isArray(m.theta) && m.T && m.theta.length % (D + 1) !== 0 && m.theta.length % D !== 0) issues.push(`${path}: theta passt nicht zu D=${D}`);
    const trees = [...(m.trees || []), ...((m.rounds || []).flat())];
    for (const t of trees) if (t && Array.isArray(t.f)) { const mx = Math.max(-1, ...t.f); if (mx >= D) { issues.push(`${path}: Baumknoten auf Merkmal ${mx} ≥ ${D}`); break; } }
    if (Array.isArray(m.members)) m.members.forEach((x, i) => walk(x, `${path}.members[${i}]`));
  };
  walk(j, j && j.id ? j.id : 'Modell');
  return issues;
}
