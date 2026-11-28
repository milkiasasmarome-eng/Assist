// Modul F 0.4.0 (Arbeitspaket 5, Prognoseseite): Hilfsfunktionen der Analyse tools/ml/analysis-04.js, Trainings-Seed-Option,
// unverändertes Modellregister mit Rückkehrmöglichkeit, Ergebnisdatei tests/results/ml-v04/analysis.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generate } from '../../src/sim/generate.js';
import { extractHand } from '../../src/memory/extract.js';
import { publicView } from '../../src/data/hand.js';
import { featurize } from '../../src/ml/features.js';
import { mlProfileFromHands } from '../../src/ml/profile-stats.js';
import { makeStrategyPool, RowBuilder, datasetHash } from '../../src/ml/dataset.js';
import { MODEL_KINDS, roundTrip } from '../../src/ml/models/index.js';
import { predictAll } from '../../src/ml/models/common.js';
import { fallbackBayes } from '../../src/ml/models/bayes.js';
import { ModelRegistry, createFileStore, createMemoryStore } from '../../src/ml/registry.js';
import { createPredictor } from '../../src/ml/predictor.js';
import { ACTIONS, K } from '../../src/ml/util.js';
import { Rng } from '../../src/core/rng.js';
import { datasetConfig } from '../../tools/ml/config.js';
import {
  maskFeatures, FrozenRowBuilder, binaryCalibration, eceFromBins, permuteColumns, permutationImportance, featureGroups,
  fresh04Players, fresh04Config, selectRows, usedFeatures, playerLoss,
} from '../../tools/ml/analysis-04.js';
import { prepareBins } from '../../src/ml/models/tree.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const sha = (rel) => createHash('sha256').update(readFileSync(join(ROOT, rel))).digest('hex');

const POOL = makeStrategyPool({ seed: 'ml04-unit', prefix: 'q', perType: 2 });
const HANDS = generate({ seed: 'ml04-unit', players: [...POOL, { id: 'fill', type: 'tag' }], hands: 420, rotate: true }).hands;
const KEYS = new Set(POOL.map((p) => `sim/${p.id}`));
const include = (k) => KEYS.has(k);
function build(Builder, o = {}) { const b = new Builder({ include, sampleEvery: 3, maxRaw: 600, ...o }); for (const h of HANDS) b.addHand(h); return b.finish(); }
const BASE = build(RowBuilder);
const rowX = (ds, i) => Array.from(ds.X.subarray(i * ds.D, (i + 1) * ds.D));

test('V4-ML1: maskFeatures ist bitgleich zu featurize mit leerem, Gedächtnis- und kennzahlenlosem Profil', () => {
  assert.ok(BASE.raw.length > 100);
  const E = maskFeatures(BASE, 'empty'), N = maskFeatures(BASE, 'noSit'), S = maskFeatures(BASE, 'noStats');
  for (const r of BASE.raw) {
    const i = r.row;
    assert.deepEqual(rowX(BASE, i), Array.from(featurize(r.ctx, r.profile).x), 'Ausgangszeile');
    assert.deepEqual(rowX(E, i), Array.from(featurize(r.ctx, null).x), 'empty');
    const mem = { hands: r.profile.hands, stats: Object.fromEntries(Object.entries(r.profile.stats).map(([k, [x, n]]) => [k, { x, n }])) };
    assert.deepEqual(rowX(N, i), Array.from(featurize(r.ctx, mem).x), 'noSit = Gedächtnisprofil');
    assert.deepEqual(rowX(S, i), Array.from(featurize(r.ctx, { ...r.profile, stats: {} }).x), 'noStats');
    for (const ds of [E, N]) { for (let k = 0; k < K; k++) { assert.equal(ds.cLife[i * K + k], 0); for (const c of ds.cRec) assert.equal(c[i * K + k], 0); } }
    for (let k = 0; k < K; k++) assert.equal(S.cLife[i * K + k], BASE.cLife[i * K + k]);
  }
  assert.throws(() => maskFeatures(BASE, 'unbekannt'));
});

test('V4-ML2: FrozenRowBuilder – Zeilen 1:1, ohne Einfrieren identisch, eingefrorenes Profil = erste k Hände (keine Leckage), k = 0 = leeres Profil', async () => {
  const none = build(FrozenRowBuilder, { freezeAt: 1e9 });
  assert.equal(await datasetHash(none), await datasetHash(BASE));
  const k = 15;
  const fz = build(FrozenRowBuilder, { freezeAt: k });
  assert.equal(fz.n, BASE.n);
  for (let i = 0; i < BASE.n; i++) {
    assert.equal(fz.y[i], BASE.y[i]); assert.equal(fz.mask[i], BASE.mask[i]); assert.equal(fz.player[i], BASE.player[i]); assert.equal(fz.exp[i], BASE.exp[i]);
    assert.equal(fz.frozenExp[i], Math.min(BASE.exp[i], k));
    if (BASE.exp[i] <= k) assert.deepEqual(rowX(fz, i), rowX(BASE, i));
  }
  // Profil eingefrorener Spieler = Profil aus genau den ersten k eigenen Händen (strikt früher als die Entscheidung)
  const handsOf = new Map();
  for (const h of HANDS) for (const o of extractHand(publicView(h)).values()) { if (!handsOf.has(o.key)) handsOf.set(o.key, []); handsOf.get(o.key).push(h); }
  const firstHands = (key, n) => handsOf.get(key).slice(0, n);
  let checked = 0;
  for (const r of fz.raw) {
    if (fz.exp[r.row] <= k) continue;
    assert.equal(r.profile.hands, k);
    const exp = mlProfileFromHands(firstHands(r.key, k), r.key);
    assert.deepEqual(Array.from(featurize(r.ctx, r.profile).x), Array.from(featurize(r.ctx, exp).x));
    assert.deepEqual(rowX(fz, r.row), Array.from(featurize(r.ctx, exp).x));
    checked++;
  }
  assert.ok(checked > 50, `geprüfte Stichproben ${checked}`);
  const f0 = build(FrozenRowBuilder, { freezeAt: 0 });
  const E = maskFeatures(BASE, 'empty');
  assert.deepEqual(Array.from(f0.X), Array.from(E.X));
});

test('V4-ML3: ECE mit Mindestblockgröße – handgerechnete Beispiele, Gewichte', () => {
  const a = binaryCalibration([0.15, 0.15, 0.55, 0.85], [0, 1, 1, 1], { minBlock: 2 });
  assert.equal(a.blocks.length, 2);
  assert.ok(Math.abs(a.ece - 0.325) < 1e-12, String(a.ece));
  const b = binaryCalibration([0.15, 0.15, 0.95], [0, 1, 1], { minBlock: 2 });
  assert.equal(b.blocks.length, 1); // Rest wird dem letzten Block zugeschlagen
  assert.ok(Math.abs(b.ece - 0.25) < 1e-12, String(b.ece)); // |2/3 − 1,25/3|
  // Gewicht 2 = Zeile doppelt
  const c = binaryCalibration([0.15, 0.55], [1, 0], { minBlock: 1, w: [2, 1] });
  const d = binaryCalibration([0.15, 0.15, 0.55], [1, 1, 0], { minBlock: 1 });
  assert.ok(Math.abs(c.ece - d.ece) < 1e-12);
  assert.equal(eceFromBins(new Float64Array(10), new Float64Array(10), new Float64Array(10), 5).ece, null);
  // perfekt kalibrierte Klassen ⇒ 0
  assert.equal(binaryCalibration([0.5, 0.5, 0.5, 0.5], [0, 1, 0, 1], { minBlock: 1 }).ece, 0);
});

test('V4-ML4: Permutation innerhalb gleicher Maske; Modell ohne Merkmalsnutzung ⇒ Wichtigkeit exakt 0; genutztes Merkmal ⇒ > 0', () => {
  const groups = featureGroups();
  const all = Object.values(groups).flat().sort((x, y) => x - y);
  assert.deepEqual(all, [...Array(BASE.D).keys()], 'Gruppen zerlegen alle Merkmale');
  const P = permuteColumns(BASE, groups['Profilkennzahlen'], new Rng('t'));
  const byMask = (ds, c) => { const m = new Map(); for (let i = 0; i < ds.n; i++) { const a = m.get(ds.mask[i]) || []; a.push(ds.X[i * ds.D + c]); m.set(ds.mask[i], a); } return [...m].map(([k, v]) => [k, v.sort((x, y) => x - y)]).sort((x, y) => x[0] - y[0]); };
  for (const c of groups['Profilkennzahlen']) assert.deepEqual(byMask(P, c), byMask(BASE, c));
  assert.notDeepEqual(Array.from(P.X), Array.from(BASE.X));
  const bay = fallbackBayes();
  const imp = permutationImportance(bay, BASE, groups['Profilkennzahlen'], { seed: 't', repeats: 1, B: 50 });
  assert.equal(imp.all.delta, 0); assert.equal(imp.fold.delta, 0);
  const tr = selectRows(BASE, Int32Array.from([...Array(BASE.n).keys()].filter((i) => i % 4 !== 0)));
  const va = selectRows(BASE, Int32Array.from([...Array(BASE.n).keys()].filter((i) => i % 4 === 0)));
  const g = roundTrip(MODEL_KINDS.gbm.train(tr, va, { maxRounds: 10, checkEvery: 5 }));
  const used = usedFeatures(g);
  assert.ok(used.size > 0);
  const j = [...used][0];
  const ig = permutationImportance(g, BASE, [j], { seed: 't', repeats: 1, B: 50 });
  assert.notEqual(ig.all.delta, 0);
  const L = playerLoss(predictAll(g, BASE), BASE);
  assert.equal(L.n.reduce((a, v) => a + v, 0), BASE.n);
});

test('V4-ML5: Trainings-Seed für gbm und forest – ohne Seed exakt wie bisher, verschiedene Seeds ⇒ verschiedene Modelle', () => {
  const tr = selectRows(BASE, Int32Array.from([...Array(BASE.n).keys()].filter((i) => i % 4 !== 0)));
  const va = selectRows(BASE, Int32Array.from([...Array(BASE.n).keys()].filter((i) => i % 4 === 0)));
  // Vergleich über Prüfsummen (kurze Fehlermeldungen); „Bäume“ = Modell ohne Hyperparameter-Eintrag
  const H = (o) => createHash('sha256').update(JSON.stringify(o)).digest('hex');
  const J = (m) => { const j = roundTrip(m).toJSON(); const { hyper, ...rest } = j; return { all: H(j), trees: H(rest), hyper }; };
  const gH = { maxRounds: 10, checkEvery: 5 };
  const g0 = J(MODEL_KINDS.gbm.train(tr, va, gH)), gU = J(MODEL_KINDS.gbm.train(tr, va, { ...gH, seed: undefined })), gN = J(MODEL_KINDS.gbm.train(tr, va, { ...gH, seed: null }));
  assert.equal(gU.all, g0.all, 'seed undefined = ohne Seed');
  assert.equal(gN.trees, g0.trees, 'seed null = ohne Seed');
  assert.equal('seed' in g0.hyper, false);
  const g1 = J(MODEL_KINDS.gbm.train(tr, va, { ...gH, seed: 1 })), g2 = J(MODEL_KINDS.gbm.train(tr, va, { ...gH, seed: 2 }));
  assert.notEqual(g1.trees, g2.trees); assert.notEqual(g1.trees, g0.trees);
  const fH = { trees: 3, grid: [{ maxDepth: 5, minLeaf: 30 }] };
  const f0 = J(MODEL_KINDS.forest.train(tr, va, fH)), fU = J(MODEL_KINDS.forest.train(tr, va, { ...fH, seed: undefined }));
  assert.equal(fU.all, f0.all);
  assert.equal('seed' in f0.hyper, false);
  const f1 = J(MODEL_KINDS.forest.train(tr, va, { ...fH, seed: 1 })), f2 = J(MODEL_KINDS.forest.train(tr, va, { ...fH, seed: 2 }));
  assert.notEqual(f1.trees, f2.trees); assert.notEqual(f1.trees, f0.trees);
  assert.equal(f1.hyper.seed, 1);
});

test('V4-ML5b: Abgeleitete Datensätze erben den Klassen-Zwischenspeicher (_bins) nicht – Baum-Training auf Teildaten korrekt', () => {
  const ds = { ...BASE };
  prepareBins(ds, 32); // Zwischenspeicher wie nach einem Training
  assert.ok(ds._bins);
  const half = Int32Array.from([...Array(ds.n).keys()].filter((i) => i % 2 === 0));
  const sub = selectRows(ds, half);
  assert.equal(sub._bins, undefined);
  for (const d of [maskFeatures(ds, 'empty'), permuteColumns(ds, [0], new Rng('b'))]) assert.equal(d._bins, undefined);
  // Training auf der Teilmenge = Training auf einer frisch gebauten Kopie derselben Zeilen (ohne Zwischenspeicher)
  const fresh = selectRows({ ...BASE }, half);
  const H = { maxRounds: 6, checkEvery: 3 };
  const a = JSON.stringify(roundTrip(MODEL_KINDS.gbm.train(sub, fresh, H)).toJSON()), b = JSON.stringify(roundTrip(MODEL_KINDS.gbm.train(fresh, fresh, H)).toJSON());
  assert.ok(a === b, 'gbm auf abgeleitetem Datensatz weicht ab');
});

test('V4-ML6: Modellregister unverändert (gbm-v6 aktiv, Gewichte unverändert), Rückkehr möglich, Kandidaten nicht übernehmbar; ensemble-v8 aus 0.2.0 ladbar', async () => {
  assert.equal(sha('models/gbm-v6.json'), 'b872908a36fe2408a2d344b66ffe63d10c0de6503ea7c17a8a06f738cbd9a7fe');
  const reg = await ModelRegistry.open(createFileStore(join(ROOT, 'models')));
  assert.equal(reg.index.active, 'gbm-v6');
  assert.deepEqual(reg.index.activeHistory, ['bayes-v1', 'sequence-v2', 'logreg-v3', 'gbm-v6']);
  assert.equal(reg.entries.length, 8);
  assert.equal(reg.entries.filter((e) => e.status === 'active').length, 1);
  await reg.loadActive();
  assert.equal(reg.loadError, null);
  assert.equal(createPredictor(reg).version, 'gbm-v6');
  // Kopie im Arbeitsspeicher: Rückkehr auf logreg-v3, Kandidaten ohne bestandene Prüfung nicht übernehmbar
  const files = Object.fromEntries((await reg.store.list()).filter((f) => f.endsWith('.json')).map((f) => [f, readFileSync(join(ROOT, 'models', f), 'utf8')]));
  const mem = await ModelRegistry.open(createMemoryStore(files));
  for (const id of ['mlp-v7', 'tree-v4', 'ensemble-v8', 'forest-v5']) await assert.rejects(mem.promote(id));
  const rb = await mem.rollback({ note: 'Test' });
  assert.deepEqual([rb.from, rb.to], ['gbm-v6', 'logreg-v3']);
  // Referenz 0.2.0
  const ref = await ModelRegistry.open(createFileStore(join(ROOT, 'models/ref-0.2.0')));
  const e8 = await ref.loadModel('ensemble-v8');
  assert.equal(e8.kind, 'ensemble');
  const p = createPredictor(null, { model: e8 }).predict(BASE.raw[0].ctx, BASE.raw[0].profile);
  assert.ok(Math.abs(ACTIONS.reduce((s, a) => s + p[a], 0) - 1) < 1e-9);
});

test('V4-ML7: Gruppe fresh04 – Größe aus dem Code, Spieler disjunkt zu allen Gruppen des Modus v03, eigener Seed', () => {
  const P = fresh04Players();
  const test = P.filter((p) => p.label !== 'Füllspieler');
  assert.equal(test.length, 30); assert.equal(P.length, 31);
  const counts = {};
  for (const p of test) counts[p.label] = (counts[p.label] || 0) + 1;
  assert.deepEqual(counts, { spr: 5, mimic: 5, tilt: 5, eq: 5, polar: 5, 'gestört σ0,6': 5 });
  const cfg = datasetConfig('v03');
  const ids = new Set([cfg.main, cfg.unseen, cfg.shift, cfg.calib, cfg.testNew, cfg.behavior].flatMap((x) => x.players.map((p) => p.id)));
  for (const p of P) assert.ok(!ids.has(p.id), p.id);
  const f = fresh04Config();
  assert.equal(f.test.length, 30);
  assert.ok(![cfg.main, cfg.unseen, cfg.shift, cfg.calib, cfg.testNew].some((x) => x.gen.seed === f.gen.seed));
});

const RES = join(ROOT, 'tests/results/ml-v04/analysis.json');
test('V4-ML8: Ergebnis analysis.json – alle Schritte, gleiche Werkzeugfassung, Prüfsummen wie 0.3.0, Register unverändert, kein Modell aktiviert', { skip: existsSync(RES) ? false : 'analysis.json fehlt – nicht geprüft' }, () => {
  const r = JSON.parse(readFileSync(RES, 'utf8'));
  assert.equal(r.format, 'pai.mlanalysis/1');
  assert.deepEqual(r.missingSteps, []);
  assert.equal(r.sameToolVersion, true);
  assert.deepEqual(r.hashCheckV03, { config: true, criteria: true, unseenStrategies: true, features: true });
  assert.equal(r.hashes.config, '85fee711725827dab193790884dcf62ee9a3c3c8edd2f4ab30cb3e643b6689ff');
  assert.equal(r.hashes.gbmV6File, sha('models/gbm-v6.json'));
  assert.equal(r.hashes.registryFile, sha('models/registry.json'));
  assert.equal(r.registryUnchanged, true);
  assert.equal(r.activeModel, 'gbm-v6');
  for (const g of ['testKnown', 'testUnseen']) assert.equal(r.groups[g].sameAsV03, true, g);
  assert.equal(r.groups.testNew.sameAsV03, false); // korrigierter TiltBot (B-10), gekennzeichnet
  assert.equal(r.groups.fresh04.sameAsV03, null);
  // Kennzahlen auf testKnown stimmen mit dem 0.3.0-Lauf überein (gleiche Daten, gleiche Modelle)
  const v03 = JSON.parse(readFileSync(join(ROOT, 'tests/results/ml-v03/compare.json'), 'utf8'));
  for (const [m, k] of [['bayes-v1', 'bayes'], ['sequence-v2', 'sequence'], ['logreg-v3', 'logreg'], ['tree-v4', 'tree'], ['gbm-v6', 'gbm'], ['mlp-v7', 'mlp']]) {
    assert.ok(Math.abs(r.evals[m].testKnown.logLoss - v03.models[k].metrics.testKnown.logLoss) < 1e-5, m);
    assert.ok(Math.abs(r.evals[m].testUnseen.logLoss - v03.models[k].metrics.testUnseen.logLoss) < 1e-5, m);
  }
  assert.ok(r.notRun.length > 0); // offene Punkte sind ausgewiesen
});
