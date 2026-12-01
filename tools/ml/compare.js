// Modellvergleich Modul F: Datensatz bauen, alle Modelle trainieren (Raster auf den Validierungsspielern),
// kalibrieren, auf getrennten Testsets bewerten, nach den vorab festgelegten Kriterien (criteria.js) auswählen,
// im Modellregister ablegen und die Ergebnisse als JSON schreiben. Der Bericht (REPORT.md) wird aus dem JSON erzeugt.
//
// Aufruf:  nice -n 10 node tools/ml/compare.js --mode final [--replace]
//          node tools/ml/compare.js --mode dev      (eigene Seeds, Ausgabe in ein temporäres Verzeichnis)
// final schreibt tests/results/ml/compare.json, tests/results/ml/REPORT.md und models/.

import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, unlinkSync } from 'node:fs';
import { tmpdir, cpus } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RowBuilder, simulateRows, datasetHash } from '../../src/ml/dataset.js';
import { MODEL_KINDS, MODEL_LABELS, roundTrip } from '../../src/ml/models/index.js';
import { predictAll, calibrate } from '../../src/ml/models/common.js';
import { evaluatePredictions, bootstrapDelta, confusion } from '../../src/ml/metrics.js';
import { createPredictor } from '../../src/ml/predictor.js';
import { ModelRegistry, createFileStore, ML_MODULE_VERSION } from '../../src/ml/registry.js';
import { trainBehavior, evaluateBehavior, confidenceStats, behaviorToJSON, BEHAVIOR_TYPES } from '../../src/ml/behavior.js';
import { POPULATION_PRIOR } from '../../src/ml/population-prior.js';
import { FEATURE_NAMES, DEFAULT_SPEC } from '../../src/ml/features.js';
import { ACTIONS, K, quantiles, hashJSON, sha256Bytes } from '../../src/ml/util.js';
import { CRITERIA } from './criteria.js';
import { datasetConfig } from './config.js';
import { computePrior } from './build-prior.js';
import { writeReport, updateDocResults } from './report.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
/** Bericht 0.3.0: Kennzahlen aller Modelle auf Kalibrierungs- und neuer Testgruppe, paarweise Vergleiche. */
function renderV03(r) {
  const f = (x, d = 4) => (typeof x === 'number' ? x.toFixed(d) : '–');
  const L = ['# Modul F 0.3.0 – Validierung gegen neue Gegner (automatisch erzeugt)', '', `Lauf ${r.date}, Seed ${r.data.seed}. Training/Validierung: gestörte Grundtypen; Kalibrierung (Temperatur): Gruppe „calib“ (eq, polar, stark gestörte Grundtypen); abschließender Test: Gruppe „testNew“ (spr, mimic, tilt, eq/polar mit neuen Parametern) – nicht für Auswahl oder Kalibrierung verwendet.`, '',
    '| Modell | LL bekannt | LL calib | LL neu | Brier neu | Genauigkeit neu | ECE neu | ΔLL neu gegen Bayes [95 %] |', '|---|---|---|---|---|---|---|---|'];
  for (const [k, m] of Object.entries(r.models)) {
    const d = r.pairwise.testNew.vsBayes[k];
    L.push(`| ${k}${k === r.selection.selected ? ' **(gewählt)**' : ''} | ${f(m.metrics.testKnown.logLoss)} | ${f(m.metrics.calib.logLoss)} | ${f(m.metrics.testNew.logLoss)} | ${f(m.metrics.testNew.brier)} | ${f(m.metrics.testNew.accuracy * 100, 1)} % | ${f(m.metrics.testNew.ece)} | ${d ? `${f(d.delta)} [${f(d.lo)}; ${f(d.hi)}]` : '–'} |`);
  }
  L.push('', '## Neuronales Netz (mlp) gegen die anderen Modelle auf der neuen Testgruppe', '', '| Vergleich | ΔLL [95 %] | Spieler besser |', '|---|---|---|');
  for (const [k, d] of Object.entries(r.pairwise.testNew.mlpVs)) L.push(`| mlp − ${k} | ${f(d.delta)} [${f(d.lo)}; ${f(d.hi)}] | ${d.playersBetter}/${d.players} |`);
  return L.join('\n') + '\n';
}
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : d; };
const flag = (k) => process.argv.includes(`--${k}`);
const mode = arg('mode', 'dev');
const outDir = mode === 'final' ? join(ROOT, 'tests/results/ml') : mode === 'v03' ? join(ROOT, 'tests/results/ml-v03') : arg('out', join(tmpdir(), `pai-ml-${mode}`));
const modelsDir = mode === 'final' || mode === 'v03' ? join(ROOT, 'models') : join(outDir, 'models');
const only = arg('only', null); // Entwicklung: nur bestimmte Modelle (kommagetrennt)

const T0 = performance.now(), CPU0 = process.cpuUsage();
const log = (s) => console.log(`[${((performance.now() - T0) / 1000).toFixed(1).padStart(6)} s] ${s}`);
const fileHash = (rel) => sha256Bytes(readFileSync(join(ROOT, rel)));
const r6 = (x) => (typeof x === 'number' && Number.isFinite(x) ? Number(x.toPrecision(6)) : x);

// ---------------------------------------------------------------- Vorbereitung
mkdirSync(outDir, { recursive: true });
if (existsSync(join(modelsDir, 'registry.json'))) {
  if (!flag('replace') && (mode === 'final' || mode === 'v03')) { console.error('models/registry.json existiert bereits. Abschlusslauf nur mit --replace (alte Modelldateien werden entfernt).'); process.exit(2); }
  for (const f of readdirSync(modelsDir)) if (f.endsWith('.json')) unlinkSync(join(modelsDir, f));
}
const hashes = {
  criteria: await fileHash('tools/ml/criteria.js'), config: await fileHash('tools/ml/config.js'), unseenStrategies: await fileHash('tools/ml/unseen-strategies.js'),
  features: await fileHash('src/ml/features.js'), prior: POPULATION_PRIOR?.meta?.hash ?? null,
};
log(`Modus ${mode}, Kriterien ${hashes.criteria.slice(0, 12)}`);

// Prior aktuell?
const priorNow = computePrior();
const priorHash = await hashJSON(priorNow);
if (priorHash !== hashes.prior) throw new Error(`Populations-Prior veraltet (${priorHash.slice(0, 12)} ≠ ${String(hashes.prior).slice(0, 12)}): node tools/ml/build-prior.js`);
log('Populations-Prior geprüft');

// ---------------------------------------------------------------- Datensätze
const cfg = datasetConfig(mode);
const keyOf = (id) => `sim/${id}`;
const labels = new Map();
for (const part of [cfg.main, cfg.unseen, cfg.shift, cfg.calib, cfg.testNew].filter(Boolean)) for (const p of part.players) labels.set(keyOf(p.id), p.label);
const shiftInfo = new Map(cfg.shift.players.filter((p) => p.shiftTo).map((p) => [keyOf(p.id), { from: p.type, to: p.shiftTo.type, at: p.shiftAt }]));
const inSplit = (name) => { const s = new Set(Object.entries(cfg.main.split).filter(([, v]) => v === name).map(([id]) => keyOf(id))); return (k) => s.has(k); };
const snapshotAt = cfg.snapshotHands;
const mainRes = simulateRows({ ...cfg.main.gen, players: cfg.main.players }, {
  train: new RowBuilder({ include: inSplit('train'), snapshotAt }),
  val: new RowBuilder({ include: inSplit('val'), snapshotAt }),
  testKnown: new RowBuilder({ include: inSplit('testKnown'), snapshotAt, sampleEvery: 10, maxRaw: 2000 }),
});
const unseenSet = new Set(cfg.unseen.test.map(keyOf));
const unseenRes = simulateRows({ ...cfg.unseen.gen, players: cfg.unseen.players }, { testUnseen: new RowBuilder({ include: (k) => unseenSet.has(k), snapshotAt }) });
const shiftSet = new Set(cfg.shift.test.map(keyOf));
const shiftRes = simulateRows({ ...cfg.shift.gen, players: cfg.shift.players }, { testShift: new RowBuilder({ include: (k) => shiftSet.has(k), snapshotAt, phaseOf: (k, hb) => (hb >= shiftInfo.get(k).at ? 1 : 0) }) });
let calibRes = null, newRes = null;
if (cfg.calib) {
  const cSet = new Set(cfg.calib.test.map(keyOf)), nSet = new Set(cfg.testNew.test.map(keyOf));
  calibRes = simulateRows({ ...cfg.calib.gen, players: cfg.calib.players }, { calib: new RowBuilder({ include: (k) => cSet.has(k), snapshotAt }) });
  newRes = simulateRows({ ...cfg.testNew.gen, players: cfg.testNew.players }, { testNew: new RowBuilder({ include: (k) => nSet.has(k), snapshotAt }) });
}
const DS = { ...mainRes.data, ...unseenRes.data, ...shiftRes.data, ...(calibRes ? calibRes.data : {}), ...(newRes ? newRes.data : {}) };
const datasets = {};
for (const [name, ds] of Object.entries(DS)) {
  datasets[name] = { rows: ds.n, players: ds.players.length, hands: ds.hands, dropped: ds.dropped, hash: await datasetHash(ds), byStreet: [0, 1, 2, 3].map((s) => ds.st.reduce((a, v) => a + (v === s ? 1 : 0), 0)), playerKeys: ds.players };
  log(`Datensatz ${name}: ${ds.n} Zeilen, ${ds.players.length} Spieler, Hash ${datasets[name].hash.slice(0, 12)}`);
}
for (const [name, ds] of Object.entries(DS)) if (ds.n === 0) throw new Error(`Datensatz ${name} ist leer (zu wenige Hände für die Tischrotation)`);
const datasetHashAll = await hashJSON(Object.fromEntries(Object.entries(datasets).map(([k, v]) => [k, v.hash])));
// Disjunktheit nach Spieler-ID
const seen = new Map();
for (const [name, ds] of Object.entries(DS)) for (const p of ds.players) { if (seen.has(p)) throw new Error(`Spieler ${p} in ${seen.get(p)} und ${name}`); seen.set(p, name); }
log('Splits nach Spieler disjunkt');

// Teilmengen des Wechsel-Testsets
const idxWhere = (ds, f) => Int32Array.from([...Array(ds.n).keys()].filter(f));
const sh = DS.testShift;
const shiftIdx = {
  pre: idxWhere(sh, (i) => sh.phase[i] === 0),
  post: idxWhere(sh, (i) => sh.phase[i] === 1),
  postEarly: idxWhere(sh, (i) => sh.phase[i] === 1 && sh.exp[i] < cfg.shiftAt + 150),
};

// ---------------------------------------------------------------- Training
const trained = {}, info = {};
const order = CRITERIA.order.filter((k) => !only || only.split(',').includes(k) || k === 'bayes');
for (const kind of order) {
  const t = performance.now();
  let m;
  if (kind === 'ensemble') {
    const members = CRITERIA.hyper.ensemble.members.map((k) => trained[k]);
    if (members.some((x) => !x)) { log('Ensemble übersprungen (Mitglieder fehlen)'); continue; }
    m = MODEL_KINDS.ensemble.train(DS.train, DS.val, {}, { members });
  } else m = MODEL_KINDS[kind].train(DS.train, DS.val, CRITERIA.hyper[kind], { log, spec: DEFAULT_SPEC });
  const selection = m.selection || null, fit = m.fit || null;
  m = roundTrip(m);
  // 0.3.0: Temperatur auf der eigenen Kalibrierungsgruppe (andere Gegner als Training/Validierung), sonst auf val
  const cal = calibrate(m, DS.calib || DS.val);
  m = roundTrip(m);
  const trainMs = performance.now() - t;
  trained[kind] = m;
  info[kind] = { label: MODEL_LABELS[kind], trainMs: Math.round(trainMs), selection, fit, temperature: r6(m.T), calibration: { valLogLossBefore: r6(cal.before), valLogLossAfter: r6(cal.after) }, hyper: m.hyper, params: m.paramCount(), jsonBytes: JSON.stringify(m.toJSON()).length };
  log(`${kind}: trainiert in ${(trainMs / 1000).toFixed(1)} s, T = ${m.T.toFixed(3)}, Parameter ${info[kind].params}, JSON ${(info[kind].jsonBytes / 1024).toFixed(0)} KB`);
}

// ---------------------------------------------------------------- Bewertung
const SETS = ['val', 'testKnown', 'testUnseen', 'testShift', ...(DS.calib ? ['calib', 'testNew'] : [])];
const evals = {}, perPlayer = {};
const strip = (ev) => { const { perPlayer: _p, ...rest } = ev; return JSON.parse(JSON.stringify(rest, (k, v) => r6(v))); };
for (const [kind, m] of Object.entries(trained)) {
  evals[kind] = {}; perPlayer[kind] = {};
  for (const s of SETS) {
    const t = performance.now();
    const P = predictAll(m, DS[s]);
    const ms = performance.now() - t;
    const ev = evaluatePredictions(P, DS[s]);
    if (ev.invalidRows) throw new Error(`${kind}/${s}: ${ev.invalidRows} ungültige Zeilen (Maske/Summe)`);
    perPlayer[kind][s] = ev.perPlayer;
    evals[kind][s] = { ...strip(ev), batchMsPerRow: r6(ms / DS[s].n) };
    if (s === 'testKnown') evals[kind][s].confusion = confusion(P, DS[s]);
    if (s === 'testShift') for (const [part, idx] of Object.entries(shiftIdx)) evals[kind][`shift_${part}`] = strip(evaluatePredictions(P, DS[s], { idx }));
  }
  log(`${kind}: LL bekannt ${evals[kind].testKnown.logLoss.toFixed(4)}, unbekannt ${evals[kind].testUnseen.logLoss.toFixed(4)}, Wechsel ${evals[kind].testShift.logLoss.toFixed(4)}, ECE ${evals[kind].testKnown.ece.toFixed(4)}`);
}

// Latenz und Gleichheit über die Vorhersage-API (Rohform ctx + Profil zur Entscheidungszeit)
const raw = DS.testKnown.raw;
const latency = {};
for (const [kind, m] of Object.entries(trained)) {
  const pr = createPredictor(null, { model: m });
  const Prow = predictAll(m, DS.testKnown);
  let maxDiff = 0;
  for (const r of raw) {
    const p = pr.predict(r.ctx, r.profile);
    for (let k = 0; k < K; k++) maxDiff = Math.max(maxDiff, Math.abs(p[ACTIONS[k]] - Prow[r.row * K + k]));
  }
  const times = [];
  for (let rep = 0; rep < 3; rep++) for (const r of raw) { const t = performance.now(); pr.predict(r.ctx, r.profile); times.push(performance.now() - t); }
  const q = quantiles(times);
  latency[kind] = { calls: times.length, medianMs: r6(q.median), p95Ms: r6(q.p95), maxMs: r6(q.max), equivalenceMaxAbsDiff: maxDiff };
  log(`${kind}: Vorhersage-API Median ${(q.median * 1000).toFixed(1)} µs, p95 ${(q.p95 * 1000).toFixed(1)} µs, Abweichung zur Zeilenvorhersage ${maxDiff.toExponential(1)}`);
}

// ---------------------------------------------------------------- Auswahl nach vorab festgelegten Kriterien
const A = CRITERIA.accept, BS = CRITERIA.bootstrap;
const delta = (a, b, set) => { const d = bootstrapDelta(perPlayer[a][set], perPlayer[b][set], { B: BS.B, seed: `${BS.seed}:${set}`, level: BS.level }); return { delta: r6(d.delta), lo: r6(d.lo), hi: r6(d.hi), players: d.players, playersBetter: d.playersBetter }; };
function acceptance(c, ref) {
  const dK = delta(c, ref, A.knownSet), dU = delta(c, ref, A.unseenSet), dS = delta(c, ref, A.shiftSet);
  const checks = [
    { name: 'bekannte Typen: obere 95-%-Grenze ΔLL < 0', value: dK.hi, limit: A.knownMaxUpper, ok: dK.hi < A.knownMaxUpper },
    { name: 'bekannte Typen: ΔLL ≤ −0,003', value: dK.delta, limit: A.knownMaxDelta, ok: dK.delta <= A.knownMaxDelta },
    { name: `unbekannte Strategien: obere Grenze ΔLL < ${A.unseenMaxUpper}`, value: dU.hi, limit: A.unseenMaxUpper, ok: dU.hi < A.unseenMaxUpper },
    { name: `Strategiewechsel: obere Grenze ΔLL < ${A.shiftMaxUpper}`, value: dS.hi, limit: A.shiftMaxUpper, ok: dS.hi < A.shiftMaxUpper },
    { name: 'ECE bekannte Typen ≤ 0,03', value: evals[c].testKnown.ece, limit: A.maxEce, ok: evals[c].testKnown.ece <= A.maxEce },
    { name: 'Vorhersage-API Median ≤ 1 ms', value: latency[c].medianMs, limit: A.maxPredictMs, ok: latency[c].medianMs <= A.maxPredictMs },
    { name: 'Gewichte (JSON) ≤ 5 MB', value: info[c].jsonBytes, limit: A.maxJsonBytes, ok: info[c].jsonBytes <= A.maxJsonBytes },
  ];
  return { candidate: c, reference: ref, deltaKnown: dK, deltaUnseen: dU, deltaShift: dS, checks, passed: checks.every((x) => x.ok) };
}
const steps = [];
let current = CRITERIA.baseline;
for (const kind of order) {
  if (kind === CRITERIA.baseline || !trained[kind]) continue;
  const acc = acceptance(kind, current);
  steps.push(acc);
  log(`Auswahl: ${kind} gegen ${current}: ΔLL bekannt ${acc.deltaKnown.delta} [${acc.deltaKnown.lo}; ${acc.deltaKnown.hi}] ⇒ ${acc.passed ? 'angenommen' : 'abgelehnt'}`);
  if (acc.passed) current = kind;
}
const selected = current;
// Zusätzliche Vergleiche (nicht entscheidungsrelevant): jedes Modell gegen Bayes; neuronales Netz gegen jedes einfachere Modell
const pairwise = { vsBayes: {}, mlpVs: {} };
for (const k of Object.keys(trained)) if (k !== 'bayes') pairwise.vsBayes[k] = { known: delta(k, 'bayes', 'testKnown'), unseen: delta(k, 'bayes', 'testUnseen'), shift: delta(k, 'bayes', 'testShift') };
if (trained.mlp) for (const k of order.slice(0, order.indexOf('mlp'))) if (trained[k]) pairwise.mlpVs[k] = { known: delta('mlp', k, 'testKnown'), unseen: delta('mlp', k, 'testUnseen'), shift: delta('mlp', k, 'testShift') };
// 0.3.0: abschließende neue Testgruppe – NUR berichtet, nicht für die Auswahl verwendet
if (DS.testNew) {
  pairwise.testNew = { vsBayes: {}, mlpVs: {}, selectedVsBayes: null };
  for (const k of Object.keys(trained)) if (k !== 'bayes') pairwise.testNew.vsBayes[k] = delta(k, 'bayes', 'testNew');
  if (trained.mlp) for (const k of Object.keys(trained)) if (k !== 'mlp') pairwise.testNew.mlpVs[k] = delta('mlp', k, 'testNew');
}

// ---------------------------------------------------------------- Modellregister
const reg = await ModelRegistry.open(createFileStore(modelsDir));
const metricsOf = (k) => ({ val: evals[k].val.logLoss, testKnown: pick(evals[k].testKnown), testUnseen: pick(evals[k].testUnseen), testShift: pick(evals[k].testShift), calib: pick(evals[k].calib), testNew: pick(evals[k].testNew), latency: latency[k] });
function pick(e) { return e ? { logLoss: e.logLoss, brier: e.brier, accuracy: e.accuracy, ece: e.ece, n: e.n } : null; }
const crit = { criteriaHash: hashes.criteria, criteriaVersion: CRITERIA.version };
const base = await reg.register(trained.bayes, { baseline: true, datasetHash: datasetHashAll, metrics: metricsOf('bayes'), trainMs: info.bayes.trainMs, selection: info.bayes.selection, notes: 'Basismodell und Rückfallebene' });
await reg.promote(base.id, { note: 'Basismodell' });
const regIds = { bayes: base.id };
for (const st of steps) {
  const m = trained[st.candidate];
  const bytes = info[st.candidate].jsonBytes;
  const store = st.passed || bytes <= CRITERIA.storage.maxWeightBytes;
  const e = await reg.register(m, {
    datasetHash: datasetHashAll, metrics: metricsOf(st.candidate), trainMs: info[st.candidate].trainMs, selection: info[st.candidate].selection, storeWeights: store,
    acceptance: { ...crit, passed: st.passed, reference: regIds[st.reference], referenceKind: st.reference, checks: st.checks, deltaKnown: st.deltaKnown, deltaUnseen: st.deltaUnseen, deltaShift: st.deltaShift },
  });
  regIds[st.candidate] = e.id;
  if (st.passed) await reg.promote(e.id, { note: `angenommen gegen ${regIds[st.reference]}` });
}
const verify = await reg.verify();
await reg.loadActive();
const livePred = createPredictor(reg);
const sample = raw[0];
const registry = {
  dir: mode === 'final' ? 'models/' : modelsDir, active: reg.index.active, activeHistory: reg.index.activeHistory, predictorVersion: livePred.version, predictorSource: livePred.source,
  samplePrediction: { ctx: sample.ctx, probs: livePred.predict(sample.ctx, sample.profile) },
  entries: reg.entries.map((e) => ({ id: e.id, kind: e.kind, status: e.status, validated: e.validated, weightsStored: e.weightsStored, bytes: e.bytes, params: e.params, checksum: e.checksum, passed: e.acceptance ? e.acceptance.passed : null })),
  verify,
};
log(`Register: aktiv ${reg.index.active}, Prüfung ${verify.filter((v) => v.ok).length}/${verify.length} (ohne Gewichte: ${verify.filter((v) => !v.ok).map((v) => v.id).join(', ') || '–'})`);

// ---------------------------------------------------------------- Verhaltensklassifizierung
// Eigener Datensatz (nur Profile): 120 Spieler bekannter Grundtypen, disjunkt nach Spieler-ID.
const bSnap = CRITERIA.behavior.snapshotHands;
for (const p of cfg.behavior.players) labels.set(keyOf(p.id), p.label);
const bIn = (name) => { const ids = new Set(Object.entries(cfg.behavior.split).filter(([, v]) => v === name).map(([id]) => keyOf(id))); return (k) => ids.has(k); };
const behRes = simulateRows({ ...cfg.behavior.gen, players: cfg.behavior.players }, {
  train: new RowBuilder({ include: bIn('train'), snapshotAt: bSnap, rows: false }),
  val: new RowBuilder({ include: bIn('val'), snapshotAt: bSnap, rows: false }),
  test: new RowBuilder({ include: bIn('test'), snapshotAt: bSnap, rows: false }),
});
for (const [name, b] of Object.entries(behRes.data)) for (const p of b.players) { if (seen.has(p)) throw new Error(`Spieler ${p} doppelt (Verhalten/${name})`); seen.set(p, `behavior/${name}`); }
const snaps = (ds, lab) => ds.snapshots.map((s) => ({ ...s, label: lab(s) }));
const typeOf = (k) => labels.get(k);
const bTrain = snaps(behRes.data.train, (s) => typeOf(s.key)), bVal = snaps(behRes.data.val, (s) => typeOf(s.key)), bTest = snaps(behRes.data.test, (s) => typeOf(s.key));
const bm = trainBehavior(bTrain, bVal, { lambdas: CRITERIA.behavior.lambdas });
const bKnown = snaps(DS.testKnown, (s) => typeOf(s.key));
const bShift = snaps(DS.testShift, (s) => { const w = shiftInfo.get(s.key); return s.hands <= w.at ? w.from : w.to; });
const R6 = (o) => JSON.parse(JSON.stringify(o, (k, v) => r6(v)));
const bJSON = behaviorToJSON(bm);
const bText = JSON.stringify({ format: 'pai.mlbehavior/1', ...bJSON });
writeFileSync(join(modelsDir, 'behavior-classifier.json'), bText);
const behavior = {
  method: 'model', types: BEHAVIOR_TYPES, file: `${mode === 'final' ? 'models' : modelsDir}/behavior-classifier.json`, sha256: await sha256Bytes(new TextEncoder().encode(bText)),
  data: { hands: cfg.behavior.gen.hands, players: Object.fromEntries(Object.entries(behRes.data).map(([k, b]) => [k, b.players.length])), stats: behRes.stats },
  snapshots: { train: bTrain.length, val: bVal.length, test: bTest.length, testKnownMain: bKnown.length, testUnseen: DS.testUnseen.snapshots.length, testShift: bShift.length },
  selection: bm.selection, temperature: r6(bm.T), lambda: bm.lambda,
  uniformLogLoss: r6(Math.log(BEHAVIOR_TYPES.length)),
  test: R6(evaluateBehavior(bm, bTest)),
  testKnownMain: R6(evaluateBehavior(bm, bKnown)),
  testShiftActiveType: R6(evaluateBehavior(bm, bShift)),
  testUnseenConfidence: R6(confidenceStats(bm, DS.testUnseen.snapshots)),
};
log(`Verhaltensklassifizierung: LL ${behavior.test.overall.logLoss} (gleichverteilt ${behavior.uniformLogLoss}), Genauigkeit ${behavior.test.overall.accuracy}, ECE ${behavior.test.overall.ece}`);

// ---------------------------------------------------------------- Ergebnis
const cpu = process.cpuUsage(CPU0);
const result = {
  format: 'pai.mlcompare/1', module: 'F', moduleVersion: ML_MODULE_VERSION, mode, date: new Date().toISOString(),
  env: { node: process.version, platform: `${process.platform}/${process.arch}`, cpus: cpus().length },
  wallSeconds: r6((performance.now() - T0) / 1000), cpuSeconds: r6((cpu.user + cpu.system) / 1e6),
  hashes, datasetHash: datasetHashAll, criteria: CRITERIA,
  features: { count: FEATURE_NAMES.length, names: FEATURE_NAMES },
  data: {
    seed: cfg.seed, shiftAt: cfg.shiftAt, sims: { main: { ...cfg.main.gen, players: cfg.main.players.length, stats: mainRes.stats }, unseen: { ...cfg.unseen.gen, players: cfg.unseen.players.length, stats: unseenRes.stats }, shift: { ...cfg.shift.gen, players: cfg.shift.players.length, stats: shiftRes.stats } },
    datasets, shiftSubsets: Object.fromEntries(Object.entries(shiftIdx).map(([k, v]) => [k, v.length])),
    playerLabels: Object.fromEntries([...labels].filter(([k]) => seen.has(k))),
  },
  models: Object.fromEntries(Object.keys(trained).map((k) => [k, { ...info[k], latency: latency[k], metrics: evals[k] }])),
  selection: { order, steps, selected, rule: 'schrittweise nach Komplexität; Annahme nur bei allen Bedingungen gegen das bisher gewählte Modell' },
  pairwise, registry, behavior,
};
writeFileSync(join(outDir, 'compare.json'), JSON.stringify(result, null, 1));
writeReport(result, join(outDir, 'REPORT.md'));
if (mode === 'final') updateDocResults(result, join(ROOT, 'docs/module/F_Machine_Learning.md'));
if (mode === 'v03') writeFileSync(join(outDir, 'NEUE_GEGNER.md'), renderV03(result));
else writeFileSync(join(outDir, 'SUMMARY.md'), (await import('./report.js')).renderSummary(result));
log(`fertig: ${join(outDir, 'compare.json')} (CPU ${result.cpuSeconds} s), gewählt: ${selected}`);
