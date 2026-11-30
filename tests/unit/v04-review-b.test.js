// 0.4.0 Prüfagent B: Regressionstests B1 (gleicher Kalibrator in Messung und Coach), B2 (keine Scheinanpassung durch Kalibrator
// nur für das Basismodell), B3 (Coach nutzt ML nur mit der Modellversion der Konfiguration), B5 (Vorhersagefehler ⇒ keine ML-Schätzung).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run, F, R, C, K } from '../review3/strategy-lib.mjs';
import { newProfile } from '../../src/memory/profile.js';
import { BASE } from '../../src/strategy/opponent-model.js';
import { FEATURES_021 } from '../../src/strategy/engine.js';
import { calibratorFor, CALIBRATION_FILES } from '../../src/strategy/calibrators.js';
import { makeCalibrator } from '../../src/strategy/calibration.js';
import * as CFG from '../../src/strategy/config.js';
import { configVariant } from '../../tools/variant-spec.js';
import { createMlFold } from '../../src/strategy/ml-bridge.js';
import { computeDecision } from '../../src/coach/compute.js';
import { readFileSync } from 'node:fs';

test('V4-B1 Messwerkzeug und Coach verwenden für jede Konfiguration denselben Kalibrator', async () => {
  for (const name of ['pai-040', 'pai-040-noml', 'pai-040-base', 'pai-040-adaptive']) {
    const C = name === 'pai-040' || name === 'pai-040-adaptive' ? CFG.STANDARD : CFG.FALLBACK;
    const b = await configVariant(name, { seed: 't', samples: 50 });
    const want = calibratorFor(C);
    assert.equal(b.info.calibration, want ? want.version : null, name);
  }
});

test('V4-B2 Profil gleich den Basiswerten ⇒ keine Anpassung und gleiche Fold-Werte, auch mit einem Kalibrator nur für das Basismodell', () => {
  const cal = makeCalibrator(CALIBRATION_FILES['fold-calibration-0.4.0-noml']);
  const p = newProfile('pokertrainer/p2', 'pokertrainer', 'p2');
  const n = 4000; p.hands = n;
  const put = (k, rate, m) => { p.stats[k] = [rate * m, m]; p.recent[k] = [rate * m, m, n]; };
  for (const k of ['foldToCbetFlop', 'foldToCbetTurn', 'cbetFlop', 'cbetTurn', 'foldTo3Bet', 'foldToSteal', 'threeBet', 'openLimp', 'checkRaise']) put(k, BASE[k], 3000);
  put('vpip', 0.18, n); put('pfr', 0.06, n);
  const prof = new Map([['pokertrainer/p2', p]]);
  const actions = [F(3), F(4), R(5, 250), F(0), F(1), C(2), K(2, 1)];
  for (const [cards, board] of [['JhTh', ['9h', '4c', '2s']], ['7c6c', ['Kh', '8s', '3d']]]) {
    const r = run({ hero: 5, cards, board, actions }, { mode: 'robust', profiles: prof, foldCalibration: cal, reraise: false, features: FEATURES_021, robustRule: 'v2', samples: 1200 });
    assert.equal(r.adaptation.applied, false, cards);
    for (const o of r.options.filter((x) => x.type === 'bet')) assert.ok(Math.abs(o.foldProb - o.foldProbAdaptive) < 1e-12, `${cards} ${o.label}`);
  }
});

const ev = JSON.parse(readFileSync(new URL('../fixtures/pt-events.json', import.meta.url), 'utf8')).decisions[0].event;
test('V4-B3 Coach: falsche ML-Version (z. B. bayes-v1 aktiv) oder Bayes-Rückfall ⇒ Rückfallkonfiguration ohne ML', () => {
  const fake = (version, source, checksum = CFG.STANDARD.mlChecksum) => ({ version, source, checksum, predictFold: () => 0.5 });
  const want = CFG.STANDARD.mlModel;
  assert.equal(computeDecision(ev, { ns: 'pokertrainer', ml: fake(want, 'active'), samples: 200 }).result.config.fallback, false);
  // 0.4.0: gleichnamige Version mit anderer Prüfsumme (z. B. 'ensemble-v8' aus dem Register 0.3.0) gilt nicht als konfiguriertes Modell
  for (const [v, s, c] of [['bayes-v1', 'active'], [want, 'fallback'], ['bayes-fallback', 'fallback'], [want, undefined], [want, 'active', 'abc'], [want, 'active', null]]) {
    const r = computeDecision(ev, { ns: 'pokertrainer', ml: fake(v, s, c === undefined ? CFG.STANDARD.mlChecksum : c), samples: 200 }).result;
    assert.equal(r.config.fallback, true, `${v}/${s}/${c}`);
    assert.equal(r.config.mlModel, null, `${v}/${s}/${c}`);
  }
});

test('V4-B5 ML-Brücke: Vorhersagefehler zur Laufzeit ⇒ keine ML-Schätzung, Fehler gezählt', async () => {
  const stats = { calls: 0, errors: 0 };
  const predictor = { version: 'test', source: 'active', stats, predict() { stats.calls++; stats.errors++; return { fold: 0.42 }; } };
  const ml = await createMlFold({ predictor });
  const view = { street: 0, hero: 0, bb: 100, board: [], actions: [], players: [{ seat: 0, stack: 1000, commit: 0, folded: false }, { seat: 1, key: 'sim/x', pos: 'BB', stack: 1000, commit: 0, folded: false }], legal: { minTo: 200 }, button: 0 };
  assert.equal(ml.predictFold(view.players[1], { view, to: 200 }), null);
  assert.equal(ml.runtimeErrors, 1);
});
