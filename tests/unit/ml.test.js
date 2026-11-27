// Modul F – Machine Learning: Datensatz ohne Leckage, Masken, Modelle, Register mit Rollback, Vorhersage-API.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generate } from '../../src/sim/generate.js';
import { extractHand } from '../../src/memory/extract.js';
import { newProfile, applyObservation } from '../../src/memory/profile.js';
import { situationOf as minerSituation } from '../../src/patterns/miner.js';
import { featurize, legalMask, FEATURE_NAMES, D, DEFAULT_SPEC, CONTEXT_FEATURES } from '../../src/ml/features.js';
import { mlProfileFromHands, newMLProfile } from '../../src/ml/profile-stats.js';
import { makeStrategyPool, buildRows, RowBuilder, datasetHash, rowView } from '../../src/ml/dataset.js';
import { MODEL_KINDS, roundTrip } from '../../src/ml/models/index.js';
import { predictAll, calibrate } from '../../src/ml/models/common.js';
import { softmaxLoss, fitSoftmax } from '../../src/ml/models/logreg.js';
import { lbfgs } from '../../src/ml/models/lbfgs.js';
import { evaluatePredictions, bootstrapDelta } from '../../src/ml/metrics.js';
import { ModelRegistry, createMemoryStore, createFileStore } from '../../src/ml/registry.js';
import { createPredictor } from '../../src/ml/predictor.js';
import { trainBehavior, classifyBehavior } from '../../src/ml/behavior.js';
import { POPULATION_PRIOR } from '../../src/ml/population-prior.js';
import { computePrior } from '../../tools/ml/build-prior.js';
import { ACTIONS, K, hashJSON } from '../../src/ml/util.js';
import { Rng } from '../../src/core/rng.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

// Gemeinsame kleine Simulation (12 Spieler bekannter Typen + 1 Füllspieler, 13 teilerfremd zu 6)
const POOL = makeStrategyPool({ seed: 'ml-unit', prefix: 't', perType: 2 });
const HANDS = generate({ seed: 'ml-unit', players: [...POOL, { id: 'fill', type: 'tag' }], hands: 700, rotate: true }).hands;
const KEYS = POOL.map((p) => `sim/${p.id}`);
const TRAIN = new Set(KEYS.filter((_, i) => i % 3 !== 2)), VAL = new Set(KEYS.filter((_, i) => i % 3 === 2));
let cached = null;
function splits() {
  if (cached) return cached;
  const tr = new RowBuilder({ include: (k) => TRAIN.has(k), sampleEvery: 7, maxRaw: 300 });
  const va = new RowBuilder({ include: (k) => VAL.has(k) });
  for (const h of HANDS) { tr.addHand(h); va.addHand(h); }
  cached = { train: tr.finish(), val: va.finish() };
  return cached;
}
const SMALL = {
  bayes: {}, sequence: {}, logreg: { lambdas: [1e-3], maxIter: 60 }, tree: { grid: [{ maxDepth: 5, minLeaf: 40 }] },
  forest: { trees: 4, grid: [{ maxDepth: 6, minLeaf: 30 }] }, gbm: { maxRounds: 12, checkEvery: 4 }, mlp: { epochs: 2, grid: [{ hidden: [16] }] },
};
let models = null;
function trainedModels() {
  if (models) return models;
  const { train, val } = splits();
  models = {};
  for (const [k, h] of Object.entries(SMALL)) {
    let m = roundTrip(MODEL_KINDS[k].train(train, val, h));
    calibrate(m, val);
    models[k] = roundTrip(m);
  }
  let e = MODEL_KINDS.ensemble.train(train, val, {}, { members: [models.logreg, models.forest, models.gbm, models.mlp] });
  calibrate(e, val);
  models.ensemble = roundTrip(e);
  return models;
}

const CTX = { st: 1, pos: 'BTN', facing: 'none', canCheck: true, canRaise: true, stack: '80–150', nOpp: 1, isPFA: true, ip: true, tex: 'dry+paired', suit: 'rainbow', prev: 'raise' };

test('F1: featurize – Merkmalsvektor, Maske, Situationsschlüssel; action/size werden nicht gelesen', () => {
  assert.equal(FEATURE_NAMES.length, D);
  assert.equal(new Set(FEATURE_NAMES).size, D, 'Merkmalsnamen eindeutig');
  const f = featurize(CTX, null);
  assert.equal(f.x.length, D);
  assert.ok([...f.x].every(Number.isFinite));
  assert.equal(f.sit, minerSituation(CTX));
  const bit = (a) => 1 << ACTIONS.indexOf(a);
  assert.equal(f.mask, bit('check') | bit('bet'));
  assert.equal(legalMask({ st: 0, canCheck: true, canRaise: true }), bit('check') | bit('raise'), 'Option des Big Blind: raise');
  assert.equal(legalMask({ st: 2, canCheck: false, canRaise: true }), bit('fold') | bit('call') | bit('raise'));
  assert.equal(legalMask({ st: 3, canCheck: false, canRaise: false }), bit('fold') | bit('call'));
  const g = featurize({ ...CTX, action: 'bet', size: '>150%' }, null);
  assert.deepEqual([...g.x], [...f.x], 'Ergebnisfelder der Entscheidung beeinflussen die Merkmale nicht');
  // Einzelne Merkmale an der dokumentierten Stelle
  const at = (name) => f.x[FEATURE_NAMES.indexOf(name)];
  assert.equal(at('st=1'), 1); assert.equal(at('pos=BTN'), 1); assert.equal(at('tex=dry'), 1); assert.equal(at('paired'), 1); assert.equal(at('prev=raise'), 1); assert.equal(at('ln(1+Hände)'), 0);
  assert.equal(at('profil:vpip'), DEFAULT_SPEC.statPrior.vpip, 'leeres Profil ⇒ Populations-Prior');
  assert.throws(() => featurize({ ...CTX, st: 5 }, null), TypeError);
  assert.throws(() => featurize({ ...CTX, facing: 'bet', canCheck: true }, null), TypeError);
  assert.throws(() => featurize({ ...CTX, canCheck: 'ja' }, null), TypeError);
});

test('F2: Keine Leckage – Zeilen ändern sich nicht, wenn spätere Hände hinzukommen; Oracle wird nicht verwendet', async () => {
  const opts = { include: (k) => TRAIN.has(k) };
  const small = buildRows(HANDS.slice(0, 250), opts), full = buildRows(HANDS, opts);
  assert.ok(small.n > 500 && full.n > small.n);
  assert.deepEqual(full.sitKeys.slice(0, small.sitKeys.length), small.sitKeys);
  for (const col of ['y', 'mask', 'prev', 'st', 'exp']) assert.deepEqual([...full[col].subarray(0, small.n)], [...small[col]], col);
  assert.deepEqual([...full.X.subarray(0, small.n * D)], [...small.X], 'Merkmale früherer Zeilen identisch');
  // Oracle verändern oder entfernen ⇒ identische Zeilen
  const garbled = HANDS.slice(0, 250).map((h) => ({ ...h, oracle: { holes: Object.fromEntries(Object.keys(h.oracle.holes).map((s) => [s, 'AsAh'])) } }));
  const noOracle = HANDS.slice(0, 250).map(({ oracle, ...h }) => h);
  const h0 = await datasetHash(small);
  assert.equal(await datasetHash(buildRows(garbled, opts)), h0);
  assert.equal(await datasetHash(buildRows(noOracle, opts)), h0);
  // Erste Entscheidung jedes Spielers: Profilteil = leeres Profil (nur Prior)
  const firstRow = new Map();
  for (let i = 0; i < small.n; i++) if (!firstRow.has(small.player[i])) firstRow.set(small.player[i], i);
  const empty = featurize({ st: 0, facing: 'unopened', canCheck: false, canRaise: true, pos: 'UTG', stack: '80–150', nOpp: 5, limpers: 0 }, null);
  for (const i of firstRow.values()) {
    assert.equal(small.exp[i], 0);
    const x = rowView(small, i).x;
    for (let j = CONTEXT_FEATURES; j < CONTEXT_FEATURES + 17; j++) assert.equal(x[j], empty.x[j]);
  }
});

test('F2b: Keine Leckage aus der laufenden Hand – Profil zur Entscheidung = Profil aus strikt früheren Händen', () => {
  const { train } = splits();
  assert.ok(train.raw.length >= 100);
  for (const r of train.raw.slice(0, 120)) {
    const before = HANDS.filter((h) => h.ts < r.ts);
    assert.deepEqual(r.profile, mlProfileFromHands(before, r.key), `${r.key} in ${r.hand}`);
    assert.equal(train.exp[r.row], r.profile.hands);
    const f = featurize(r.ctx, mlProfileFromHands(before, r.key));
    assert.deepEqual([...f.x], [...rowView(train, r.row).x]);
  }
});

test('F3: ML-Profil chronologisch; Adapter für Profile aus src/memory/profile.js', () => {
  const key = KEYS[0];
  const p = mlProfileFromHands(HANDS, key);
  const b = new RowBuilder({ include: (k) => k === key });
  for (const h of HANDS) b.addHand(h);
  assert.deepEqual(p, b.profiles.get(key));
  assert.ok(p.hands > 50 && p.decisions > p.hands);
  // Profil aus dem Gegnergedächtnis: gleiche Kennzahlen ⇒ gleicher Profilteil der Merkmale, ohne Situationszähler
  const mem = newProfile(key, 'sim', key.split('/')[1]);
  for (const h of HANDS) { const o = [...extractHand(h).values()].find((x) => x.key === key); if (o) applyObservation(mem, o, h); }
  const a = featurize(CTX, p), c = featurize(CTX, mem);
  for (let j = CONTEXT_FEATURES; j < CONTEXT_FEATURES + 17; j++) assert.ok(Math.abs(a.x[j] - c.x[j]) < 1e-12, FEATURE_NAMES[j]);
  assert.deepEqual([...c.cLife], [0, 0, 0, 0, 0], 'Profil aus memory/profile.js hat keine Situationszähler');
});

test('F4: Reproduzierbarer Datensatz-Hash, Splits nach Spieler disjunkt', async () => {
  const { train, val } = splits();
  const again = new RowBuilder({ include: (k) => TRAIN.has(k), sampleEvery: 7, maxRaw: 300 });
  for (const h of HANDS) again.addHand(h);
  assert.equal(await datasetHash(again.finish()), await datasetHash(train));
  assert.equal(train.players.filter((p) => val.players.includes(p)).length, 0);
  assert.equal(train.dropped.foldWhenCheck, 0);
});

test('F5: Alle Modelle – nur legale Aktionen > 0, Summe 1, JSON-Rundreise ohne Abweichung, API = Zeilenvorhersage', () => {
  const ms = trainedModels();
  const { train, val } = splits();
  for (const [k, m] of Object.entries(ms)) {
    const P = predictAll(m, val);
    const ev = evaluatePredictions(P, val);
    assert.equal(ev.invalidRows, 0, k);
    for (let i = 0; i < val.n; i++) for (let q = 0; q < K; q++) {
      const v = P[i * K + q];
      if (val.mask[i] & (1 << q)) assert.ok(v > 0, `${k}: legale Aktion mit p = 0`); else assert.equal(v, 0, `${k}: illegale Aktion mit p > 0`);
    }
    assert.ok(ev.logLoss < Math.log(3), `${k}: schlechter als Gleichverteilung (${ev.logLoss})`);
    const again = predictAll(roundTrip(m), val);
    assert.deepEqual([...again], [...P], `${k}: Rundreise`);
    const pr = createPredictor(null, { model: m });
    const Pt = predictAll(m, train);
    for (const r of train.raw) {
      const p = pr.predict(r.ctx, r.profile);
      for (let q = 0; q < K; q++) assert.equal(p[ACTIONS[q]], Pt[r.row * K + q], `${k}: Vorhersage-API weicht von Zeilenvorhersage ab`);
    }
  }
});

test('F6: Reproduzierbares Training (gleicher Seed ⇒ identische Gewichte)', () => {
  const { train, val } = splits();
  for (const k of ['tree', 'forest', 'gbm', 'mlp', 'logreg']) {
    const a = JSON.stringify(MODEL_KINDS[k].train(train, val, SMALL[k]).toJSON());
    const b = JSON.stringify(MODEL_KINDS[k].train(train, val, SMALL[k]).toJSON());
    assert.equal(a, b, k);
  }
});

test('F7: Gradient der maskierten Softmax (logistische Regression) gegen finite Differenzen; L-BFGS auf Rosenbrock', () => {
  const rng = new Rng('grad');
  const n = 40, Dd = 3, Kc = 4;
  const Z = Float64Array.from({ length: n * Dd }, () => rng.float() * 2 - 1);
  const mask = Uint8Array.from({ length: n }, (_, i) => [0b1111, 0b0111, 0b1010, 0b1101][i % 4]);
  const y = Uint8Array.from({ length: n }, (_, i) => { const legal = [0, 1, 2, 3].filter((k) => mask[i] & (1 << k)); return legal[rng.int(legal.length)]; });
  const th = Float64Array.from({ length: Kc * (Dd + 1) }, () => rng.float() - 0.5);
  const g = new Float64Array(th.length);
  softmaxLoss(th, Z, n, Dd, y, mask, Kc, 0.01, g);
  for (let t = 0; t < th.length; t++) {
    const e = 1e-6, a = Float64Array.from(th), b = Float64Array.from(th);
    a[t] += e; b[t] -= e;
    const num = (softmaxLoss(a, Z, n, Dd, y, mask, Kc, 0.01) - softmaxLoss(b, Z, n, Dd, y, mask, Kc, 0.01)) / (2 * e);
    assert.ok(Math.abs(num - g[t]) < 1e-7, `Parameter ${t}: ${num} vs ${g[t]}`);
  }
  const rosen = (x, gr) => { const [u, v] = x; gr[0] = -2 * (1 - u) - 400 * u * (v - u * u); gr[1] = 200 * (v - u * u); return (1 - u) ** 2 + 100 * (v - u * u) ** 2; };
  const r = lbfgs(rosen, Float64Array.from([-1.2, 1]), { maxIter: 500, gtol: 1e-10 });
  assert.ok(Math.abs(r.x[0] - 1) < 1e-5 && Math.abs(r.x[1] - 1) < 1e-5, `Rosenbrock-Minimum ${r.x}`);
});

const hasSklearn = spawnSync('python3', ['-I', '-c', 'import sklearn, numpy'], { encoding: 'utf8' }).status === 0;
test('F8: Logistische Regression gegen scikit-learn (unabhängige Referenz)', { skip: hasSklearn ? false : 'python3/scikit-learn nicht verfügbar – nicht geprüft' }, () => {
  const rng = new Rng('sk');
  const n = 300, Dd = 4, Kc = 3;
  const Z = Float64Array.from({ length: n * Dd }, () => rng.float() * 2 - 1);
  const y = Uint8Array.from({ length: n }, (_, i) => { const s = Z[i * Dd] + 0.5 * Z[i * Dd + 1] + 0.3 * (rng.float() - 0.5) * 4; return s < -0.4 ? 0 : s < 0.4 ? 1 : 2; });
  const C = 0.5, lambda = 1 / (C * n);
  const r = fitSoftmax(Z, n, Dd, y, null, Kc, lambda, { maxIter: 2000, gtol: 1e-12, ftol: 0 });
  const X = [...Array(n)].map((_, i) => [...Z.subarray(i * Dd, i * Dd + Dd)]);
  const out = spawnSync('python3', ['-I', join(ROOT, 'tools/ml/sklearn_ref.py')], { input: JSON.stringify({ X, y: [...y], C }), encoding: 'utf8' });
  assert.equal(out.status, 0, out.stderr);
  const ref = JSON.parse(out.stdout);
  let maxDiff = 0;
  const z = new Float64Array(Kc);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < Kc; k++) { let s = r.theta[k * (Dd + 1) + Dd]; for (let j = 0; j < Dd; j++) s += r.theta[k * (Dd + 1) + j] * Z[i * Dd + j]; z[k] = s; }
    const m = Math.max(...z); const e = [...z].map((v) => Math.exp(v - m)); const S = e.reduce((a, b) => a + b, 0);
    for (let k = 0; k < Kc; k++) maxDiff = Math.max(maxDiff, Math.abs(e[k] / S - ref.proba[i][k]));
  }
  assert.ok(maxDiff < 1e-5, `größte Abweichung zu scikit-learn ${ref.version}: ${maxDiff}`);
  console.log(`F8: größte Abweichung zu scikit-learn ${ref.version}: ${maxDiff.toExponential(2)}`);
});

function acceptanceFor(reg, passed) { return { passed, reference: reg.index.active, checks: [] }; }

test('F9: Modellregister – Übernahme nur mit bestandenen Tests, Rollback, Prüfsumme, Rückfall des Predictors', async () => {
  const ms = trainedModels();
  const store = createMemoryStore();
  const reg = await ModelRegistry.open(store, { now: () => '2026-11-27T00:00:00Z' });
  const b = await reg.register(ms.bayes, { baseline: true, datasetHash: 'x' });
  assert.equal(b.status, 'candidate');
  await reg.promote(b.id);
  assert.equal(reg.activeEntry().id, b.id);
  // nicht bestanden ⇒ abgelehnt
  const bad = await reg.register(ms.mlp, { acceptance: acceptanceFor(reg, false) });
  await assert.rejects(reg.promote(bad.id), /nicht bestanden/);
  // bestanden, aber gegen ein anderes Referenzmodell ⇒ abgelehnt
  const stale = await reg.register(ms.tree, { acceptance: { passed: true, reference: 'gbm-v99' } });
  await assert.rejects(reg.promote(stale.id), /Vergleich bezog sich/);
  // bestanden gegen das aktive Modell ⇒ übernommen
  const good = await reg.register(ms.logreg, { acceptance: acceptanceFor(reg, true) });
  await reg.promote(good.id);
  assert.equal(reg.activeEntry().id, good.id);
  assert.equal(reg.get(b.id).status, 'archived');
  const good2 = await reg.register(ms.gbm, { acceptance: acceptanceFor(reg, true) });
  await reg.promote(good2.id);
  // Rollback auf die vorherige validierte Version
  let rb = await reg.rollback({ note: 'Test' });
  assert.deepEqual([rb.from, rb.to], [good2.id, good.id]);
  assert.equal(reg.activeEntry().id, good.id);
  // Beschädigte frühere Version wird beim Rollback übersprungen
  const manip = JSON.parse(store._map.get(good2.file)); manip.T = 0.5; store._map.set(good2.file, JSON.stringify(manip));
  rb = await reg.rollback();
  assert.equal(rb.to, b.id, 'zurückgenommene gbm-Version wird nie wieder aktiviert ⇒ Rückkehr zum Basismodell');
  // Seit Prüfrunde 3 (F-3) wird eine zurückgenommene Version gar nicht mehr betrachtet; das Überspringen beschädigter
  // Versionen prüft tests/unit/review3-ml.test.js (R6).
  assert.deepEqual(rb.skipped.map((s) => s.id), []);
  await assert.rejects(reg.loadModel(good2.id), /Prüfsumme/);
  // Register wieder öffnen: Zustand bleibt erhalten
  const reg2 = await ModelRegistry.open(store);
  assert.equal(reg2.activeEntry().id, b.id);
  // Aktives Modell beschädigt ⇒ Predictor fällt auf das Bayes-Basismodell mit Populations-Prior zurück
  const j = JSON.parse(store._map.get(b.file)); j.alpha = 999; store._map.set(b.file, JSON.stringify(j));
  await reg2.loadActive();
  assert.equal(reg2.activeModel, null);
  assert.match(reg2.loadError, /Prüfsumme/);
  const pr = createPredictor(reg2);
  assert.equal(pr.source, 'fallback');
  const p = pr.predict(CTX, null);
  assert.ok(Math.abs(Object.values(p).reduce((a, v) => a + v, 0) - 1) < 1e-12);
  assert.equal(p.fold, 0); assert.equal(p.call, 0); assert.equal(p.raise, 0);
  // Ohne Gewichte registriert ⇒ nicht übernehmbar
  const meta = await reg2.register(ms.forest, { storeWeights: false, acceptance: { passed: true, reference: reg2.index.active } });
  await assert.rejects(reg2.promote(meta.id), /nicht gespeichert/);
});

test('F10: Vorhersage-API – ohne Register, mit Gedächtnisprofil, Summen, Latenz < 1 ms', async () => {
  const ms = trainedModels();
  const pr0 = createPredictor(null);
  assert.equal(pr0.source, 'fallback');
  assert.equal(pr0.method, 'model');
  const mem = newProfile('sim/x', 'sim', 'x');
  for (const ctx of [CTX, { st: 0, facing: 'raise', canCheck: false, canRaise: true, pos: 'BB', stack: '80–150', nOpp: 2, limpers: 0 }, { st: 3, facing: 'bet', canCheck: false, canRaise: false, pos: 'SB', stack: '<20', nOpp: 1, isPFA: false, ip: false, tex: 'wet', suit: 'flush-possible' }]) {
    for (const prof of [null, mem, mlProfileFromHands(HANDS, KEYS[3])]) {
      const p = pr0.predict(ctx, prof);
      const m = legalMask(ctx);
      assert.ok(Math.abs(ACTIONS.reduce((a, k) => a + p[k], 0) - 1) < 1e-12);
      ACTIONS.forEach((a, k) => assert.ok(m & (1 << k) ? p[a] > 0 : p[a] === 0, `${a}`));
    }
  }
  assert.throws(() => pr0.predict({ st: 9 }, null), TypeError, 'ungültige Situation wird gemeldet, nicht verschleiert');
  // Latenz mit dem aufwendigsten Modell (Ensemble)
  const reg = await ModelRegistry.open(createMemoryStore());
  await reg.promote((await reg.register(ms.bayes, { baseline: true })).id);
  await reg.promote((await reg.register(ms.ensemble, { acceptance: { passed: true, reference: reg.index.active } })).id);
  await reg.loadActive();
  const pr = createPredictor(reg);
  assert.equal(pr.source, 'active'); assert.equal(pr.version, reg.index.active);
  const raw = splits().train.raw;
  const times = [];
  for (let rep = 0; rep < 3; rep++) for (const r of raw) { const t = performance.now(); pr.predict(r.ctx, r.profile); times.push(performance.now() - t); }
  times.sort((a, b) => a - b);
  assert.ok(times[times.length >> 1] < 1, `Median ${times[times.length >> 1]} ms`);
});

test('F11: Kennzahlen auf handgerechnetem Beispiel; Bootstrap deterministisch', () => {
  // zwei Zeilen: Maske {check, bet} y = check, p = (0.8, 0.2); Maske {fold, call, raise} y = raise, p = (0.5, 0.25, 0.25)
  const ds = { n: 2, y: Uint8Array.from([1, 4]), mask: Uint8Array.from([0b01010, 0b10101]), player: Int32Array.from([0, 1]), players: ['a', 'b'], st: Uint8Array.from([1, 0]) };
  const P = Float64Array.from([0, 0.8, 0, 0.2, 0, 0.5, 0, 0.25, 0, 0.25]);
  const ev = evaluatePredictions(P, ds);
  assert.ok(Math.abs(ev.logLoss - (-(Math.log(0.8) + Math.log(0.25)) / 2)) < 1e-12);
  assert.ok(Math.abs(ev.brier - ((0.04 + 0.04) + (0.25 + 0.0625 + 0.5625)) / 2) < 1e-12);
  assert.equal(ev.accuracy, 0.5);
  // ECE (15 Klassen): Zeile 1 Konfidenz 0.8 richtig, Zeile 2 Konfidenz 0.5 falsch ⇒ (|1 − 0.8| + |0 − 0.5|)/2
  assert.ok(Math.abs(ev.ece - 0.35) < 1e-12);
  assert.equal(ev.invalidRows, 0);
  const a = { ll: Float64Array.from([1, 2, 3]), n: Float64Array.from([10, 10, 10]) }, b = { ll: Float64Array.from([2, 2, 4]), n: Float64Array.from([10, 10, 10]) };
  const d1 = bootstrapDelta(a, b, { B: 500, seed: 's' }), d2 = bootstrapDelta(a, b, { B: 500, seed: 's' });
  assert.deepEqual(d1, d2);
  assert.ok(Math.abs(d1.delta - (-2 / 30)) < 1e-12 && d1.lo <= d1.delta && d1.delta <= d1.hi);
});

test('F12: Verhaltensklassifizierung – Wahrscheinlichkeiten je Typ, Summe 1, besser als Gleichverteilung', () => {
  const b = new RowBuilder({ snapshotAt: [50, 100], rows: false, include: (k) => KEYS.includes(k) });
  for (const h of HANDS) b.addHand(h);
  const lab = new Map(POOL.map((p) => [`sim/${p.id}`, p.type]));
  const snaps = b.finish().snapshots.map((s) => ({ ...s, label: lab.get(s.key) }));
  const m = trainBehavior(snaps, snaps, { lambdas: [1e-2] });
  const r = classifyBehavior(m, mlProfileFromHands(HANDS, KEYS[0]));
  assert.equal(r.method, 'model');
  assert.deepEqual(Object.keys(r.probs), m.types);
  assert.ok(Math.abs(Object.values(r.probs).reduce((a, v) => a + v, 0) - 1) < 1e-12);
  let ll = 0;
  for (const sn of snaps) ll -= Math.log(classifyBehaviorFromFeatures(m, sn));
  assert.ok(ll / snaps.length < Math.log(6), `LL ${ll / snaps.length} nicht besser als Gleichverteilung ${Math.log(6)}`);
});

/** Wahrscheinlichkeit des wahren Typs für eine Momentaufnahme (Merkmale direkt). */
function classifyBehaviorFromFeatures(m, sn) {
  const z = m.types.map((_, k) => { let s = m.theta[k * (m.D + 1) + m.D]; for (let j = 0; j < m.D; j++) s += m.theta[k * (m.D + 1) + j] * ((sn.features[j] - m.mu[j]) / m.sd[j]); return s / m.T; });
  const mx = Math.max(...z); const e = z.map((v) => Math.exp(v - mx)); const S = e.reduce((a, b) => a + b, 0);
  return e[m.types.indexOf(sn.label)] / S;
}

test('F13: Populations-Prior entspricht der Erzeugung (tools/ml/build-prior.js)', async () => {
  assert.ok(POPULATION_PRIOR && POPULATION_PRIOR.meta && POPULATION_PRIOR.meta.hash, 'Prior fehlt: node tools/ml/build-prior.js');
  assert.equal(await hashJSON(computePrior()), POPULATION_PRIOR.meta.hash);
  for (const [sit, p] of Object.entries(POPULATION_PRIOR.sit)) assert.ok(Math.abs(p.reduce((a, v) => a + v, 0) - 1) < 1e-4, sit);
});

test('F14: Dateispeicher – Register übersteht Neustart; ausgeliefertes Register models/ unbeschädigt und ladbar', async () => {
  const ms = trainedModels();
  const dir = mkdtempSync(join(tmpdir(), 'pai-ml-'));
  try {
    const reg = await ModelRegistry.open(createFileStore(dir));
    await reg.promote((await reg.register(ms.bayes, { baseline: true })).id);
    const reg2 = await ModelRegistry.open(createFileStore(dir));
    assert.equal(reg2.activeEntry().kind, 'bayes');
    assert.ok((await reg2.loadActive()) !== null);
    await assert.rejects(createFileStore(dir).write('../x.json', '{}'), /Unzulässiger Dateiname/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  const shipped = join(ROOT, 'models');
  if (existsSync(join(shipped, 'registry.json'))) {
    const reg = await ModelRegistry.open(createFileStore(shipped));
    for (const v of await reg.verify()) {
      const e = reg.get(v.id);
      assert.ok(v.ok || !e.weightsStored, `${v.id}: ${v.error}`);
      if (e.status === 'active' || e.validated) assert.ok(v.ok, `aktive/validierte Version ${v.id} nicht ladbar`);
    }
    await reg.loadActive();
    const pr = createPredictor(reg);
    assert.equal(pr.source, 'active');
    const p = pr.predict(CTX, mlProfileFromHands(HANDS, KEYS[1]));
    assert.ok(Math.abs(Object.values(p).reduce((a, v) => a + v, 0) - 1) < 1e-12);
  }
});
