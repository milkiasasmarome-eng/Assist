// Regressionstests zu Prüfbericht C (0.4.0: ML, Leckage, ML-Einbindung).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { generate } from '../../src/sim/generate.js';
import { createMlFold } from '../../src/strategy/ml-bridge.js';
import { FEATURE_NAMES, D } from '../../src/ml/features.js';
import { compatibilityIssues } from '../../src/ml/models/index.js';
import * as CFG from '../../src/strategy/config.js';

const HANDS = generate({ seed: 'review-c', players: [{ id: 'a', type: 'lag' }, { id: 'b', type: 'nit' }, { id: 'c', type: 'calling' }, { id: 'd', type: 'tag' }, { id: 'e', type: 'maniac' }, { id: 'f', type: 'tag' }], hands: 150, rotate: true }).hands;
const snap = (ml) => JSON.stringify([...ml.profiles.entries()].sort((x, y) => (x[0] < y[0] ? -1 : 1)));

test('V4-C1 H-1: ML-Profile nach „Neuladen“ (Aufbau aus gespeicherten Händen) = durchgehende Sitzung', async () => {
  const sub = CFG.STANDARD.mlRegistry;
  const cont = await createMlFold({ subdir: sub });
  for (const h of HANDS) cont.observe(h);
  // Sitzung 1: 75 Hände, dann Neuladen: neue Brücke, Aufbau aus allen gespeicherten Händen (ungeordnet übergeben), dann weiter
  const s2 = await createMlFold({ subdir: sub });
  const stored = HANDS.slice(0, 75).reverse();
  assert.equal(s2.observeMany(stored), 75);
  for (const h of HANDS.slice(75)) s2.observe(h);
  assert.equal(snap(s2), snap(cont));
  // gleiche Vorhersagen
  const p = [...cont.profiles.keys()][0];
  assert.ok(p);
});

test('V4-C2 M-2: Dubletten (erneuter Import) zählen nicht doppelt', async () => {
  const ml = await createMlFold({ subdir: CFG.STANDARD.mlRegistry });
  ml.observeMany(HANDS.slice(0, 40));
  const once = snap(ml);
  assert.equal(ml.observeMany(HANDS.slice(0, 40)), 0);
  assert.equal(ml.observe(HANDS[3]), false);
  assert.equal(snap(ml), once);
  assert.equal(ml.observedHands, 40);
});

test('V4-C3 M-1: Modelle, die nicht zum Merkmalscode passen, werden abgewiesen; Fingerabdruck der Merkmalsreihenfolge', () => {
  const ens = JSON.parse(readFileSync(new URL('../../models/ref-0.2.0/ensemble-v8.json', import.meta.url), 'utf8'));
  const gbm = JSON.parse(readFileSync(new URL('../../models/gbm-v6.json', import.meta.url), 'utf8'));
  assert.deepEqual(compatibilityIssues(ens, D), []);
  assert.deepEqual(compatibilityIssues(gbm, D), []);
  const bad = structuredClone(gbm); bad.D = 120; bad.spec.features = 120;
  assert.ok(compatibilityIssues(bad, D).length >= 1);
  const badTree = structuredClone(gbm); badTree.rounds[0][0].f[0] = D + 5;
  assert.ok(compatibilityIssues(badTree, D).some((x) => /Baumknoten/.test(x)));
  const badMember = structuredClone(ens); badMember.members[3].sizes[0] = 77;
  assert.ok(compatibilityIssues(badMember, D).some((x) => /members\[3\]/.test(x)));
  // Die Merkmalsreihenfolge ist nicht im Modell gespeichert: jede Änderung an FEATURE_NAMES muss bewusst erfolgen (alle Modelle
  // wurden mit genau dieser Reihenfolge trainiert); bei Änderung Modelle neu trainieren und diesen Fingerabdruck anpassen.
  const fp = createHash('sha256').update(JSON.stringify(FEATURE_NAMES)).digest('hex').slice(0, 16);
  assert.equal(D, 78);
  assert.equal(fp, FINGERPRINT, `Merkmalsreihenfolge geändert (${fp})`);
});

test('V4-C4 H-2: keine Platzhalter in den freigaberelevanten Dokumenten', () => {
  for (const f of ['STRATEGIE_WIEDERAUFBAU_0.4.md', 'STRATEGIE_VALIDIERUNG_0.4.md']) {
    const s = readFileSync(new URL(`../../docs/${f}`, import.meta.url), 'utf8');
    assert.doesNotMatch(s, /ML_ENTSCHEIDUNG|EINGEFROREN_COMMIT|VARIANTEN_TABELLE|ERGEBNISSE_WIEDERAUFBAU/, f);
  }
});

const FINGERPRINT = '47671b9502de9192';
