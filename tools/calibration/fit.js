// Fold-Kalibrierung 0.3.0 (Arbeitspaket 4). Vorgehen (vorab festgelegt in docs/KALIBRIERUNG_0.3.md):
//  1. Methodenwahl NUR auf dev03: 5-fache Kreuzvalidierung nach Tisch (Gruppen), kleinster Log Loss.
//  2. Anpassung der gewählten Methode auf ganz dev03.
//  3. Einmalige Validierung auf val03 (andere Gegner): Übernahme, wenn die oberen 95-%-Grenzen von ΔLog Loss und ΔBrier
//     (kalibriert − roh, Cluster-Bootstrap über Hand-Blöcke) < 0 sind und der ECE sinkt. Getrennt für Basis- und adaptives Modell.
// Aufruf: node tools/calibration/fit.js tests/results/v03/calib/dev03.jsonl tests/results/v03/calib/val03.jsonl [--write]
import { readFileSync, writeFileSync } from 'node:fs';
import { Rng } from '../../src/core/rng.js';

const [devFile, valFile] = process.argv.slice(2);
const WRITE = process.argv.includes('--write');
const opt = (k) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : null; };
// --only adaptive --as adaptiveMl --merge: Kalibrator für die adaptiven Vorhersagen MIT ML-Fold-Schätzung, in die
// bestehende Datei übernehmen (eigene Daten: Läufe pai-robust-ml ohne Kalibrierung)
const ONLY = opt('only'), AS = opt('as'), MERGE = process.argv.includes('--merge');
// Prüfbefund A5: kein stilles Überschreiben des Berichts 0.3.0 – ohne --report Abbruch (0.3.0-Pfad nur noch ausdrücklich angeben)
const REPORT_FILE = opt('report');
if (!REPORT_FILE) { process.stderr.write('--report <datei> fehlt (Berichte früherer Versionen werden nicht überschrieben)\n'); process.exit(2); }
const MIN_BLOCK = 50; // Nachtrag 2 (docs/KALIBRIERUNG_0.3.md)
const load = (f) => readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const dev = load(devFile), val = load(valFile);
const clampP = (p) => Math.min(1 - 1e-4, Math.max(1e-4, p));
const logit = (p) => Math.log(clampP(p) / (1 - clampP(p)));
const sigm = (z) => 1 / (1 + Math.exp(-z));
const CTX = { street: ['flop', 'turn', 'river'], size: ['s<0.5', 's0.8-1.2', 's>=1.2', 'allin'], multi: ['multi'], heroRaise: ['raise'], heroIP: ['ip'], pre3: ['3bet', '4bet+'] };
const FEATURES = ['bias', 'logit', ...Object.entries(CTX).flatMap(([k, vs]) => vs.map((v) => `${k}=${v}`))];
// Prüfbefund A4 (0.4.0): Trennung am ERSTEN „=“ (vorher wurde 'size=s>=1.2' falsch zerlegt, das Merkmal war nie aktiv). Gleiche
// Zerlegung wie featureVector in src/strategy/calibration.js; bestehende Kalibratoren haben für das Merkmal Gewicht 0 und bleiben gleich.
const splitFeature = (f) => { const i = f.indexOf('='); return [f.slice(0, i), f.slice(i + 1)]; };
const fv = (p, r) => FEATURES.map((f) => { if (f === 'bias') return 1; if (f === 'logit') return logit(p); const [k, v] = splitFeature(f); return r[k] === v ? 1 : 0; });
// Kein Kontextmerkmal darf in den Anpassungsdaten ständig 0 sein (sonst ist es wirkungslos, siehe A4); Abbruch außer mit --allow-constant
{ const dead = FEATURES.slice(2).filter((f) => { const [k, v] = splitFeature(f); return !dev.some((r) => r[k] === v); });
  if (dead.length) { process.stderr.write(`Kontextmerkmale in den Anpassungsdaten ständig 0: ${dead.join(', ')}\n`); if (!process.argv.includes('--allow-constant')) process.exit(2); } }

/** Logistische Regression (Newton, L2 λ = 1e-3 außer Achsenabschnitt). */
function fitLogistic(X, y, iters = 50) {
  const d = X[0].length;
  let w = new Float64Array(d); w[1] = 1;
  for (let it = 0; it < iters; it++) {
    const g = new Float64Array(d), H = Array.from({ length: d }, () => new Float64Array(d));
    for (let i = 0; i < X.length; i++) {
      let z = 0; for (let j = 0; j < d; j++) z += w[j] * X[i][j];
      const p = sigm(z), e = p - y[i], v = p * (1 - p);
      for (let j = 0; j < d; j++) { g[j] += e * X[i][j]; for (let k = 0; k < d; k++) H[j][k] += v * X[i][j] * X[i][k]; }
    }
    for (let j = 1; j < d; j++) { g[j] += 1e-3 * w[j]; H[j][j] += 1e-3; }
    const step = solve(H, g);
    let mx = 0; for (let j = 0; j < d; j++) { w[j] -= step[j]; mx = Math.max(mx, Math.abs(step[j])); }
    if (mx < 1e-9) break;
  }
  return Array.from(w);
}
function solve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    const pv = M[c][c] || 1e-12;
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / pv; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r, i) => r[n] / (r[i] || 1e-12));
}
/** Isotone Regression (Pool Adjacent Violators), Ergebnis als Stützstellen (Blockmittel von p, Blockwert von y). */
function fitIsotonic(ps, ys) {
  const idx = ps.map((_, i) => i).sort((a, b) => ps[a] - ps[b]);
  const blocks = [];
  for (const i of idx) {
    blocks.push({ sx: ps[i], sy: ys[i], n: 1 });
    while (blocks.length > 1 && blocks[blocks.length - 2].sy / blocks[blocks.length - 2].n >= blocks[blocks.length - 1].sy / blocks[blocks.length - 1].n) {
      const b = blocks.pop(), a = blocks[blocks.length - 1]; a.sx += b.sx; a.sy += b.sy; a.n += b.n;
    }
  }
  // Mindestblockgröße (Nachtrag 2, Prüfbefunde A-3/B-2): Blöcke mit weniger als MIN_BLOCK Reaktionen werden mit dem
  // Nachbarblock zusammengelegt, dessen Mittel näher liegt (bei Randblöcken mit dem einzigen Nachbarn). Zusammenlegen
  // benachbarter Blöcke erhält die Monotonie. Sonst beruhten die Ränder teils auf einer einzigen Beobachtung.
  while (blocks.length > 1) {
    let k = -1;
    for (let i = 0; i < blocks.length; i++) if (blocks[i].n < MIN_BLOCK && (k < 0 || blocks[i].n < blocks[k].n)) k = i;
    if (k < 0) break;
    const m = (b) => b.sy / b.n;
    const j = k === 0 ? 1 : k === blocks.length - 1 ? k - 1 : Math.abs(m(blocks[k - 1]) - m(blocks[k])) <= Math.abs(m(blocks[k + 1]) - m(blocks[k])) ? k - 1 : k + 1;
    const a = blocks[Math.min(j, k)], b = blocks[Math.max(j, k)];
    a.sx += b.sx; a.sy += b.sy; a.n += b.n;
    blocks.splice(Math.max(j, k), 1);
  }
  // Glättung der Ränder: Werte auf [0,005; 0,995] (Log Loss endlich)
  return { x: blocks.map((b) => b.sx / b.n), y: blocks.map((b) => Math.min(0.995, Math.max(0.005, b.sy / b.n))), n: blocks.map((b) => b.n) };
}
function isoPredict(m, p) {
  const { x, y } = m;
  if (p <= x[0]) return y[0];
  if (p >= x[x.length - 1]) return y[y.length - 1];
  let lo = 0, hi = x.length - 1;
  while (hi - lo > 1) { const md = (lo + hi) >> 1; if (x[md] <= p) lo = md; else hi = md; }
  const t = (p - x[lo]) / (x[hi] - x[lo]);
  return y[lo] + t * (y[hi] - y[lo]);
}

const METHODS = {
  roh: { fit: () => null, pred: (m, p) => p },
  platt: { fit: (rows, key) => ({ method: 'logistic', features: ['bias', 'logit'], weights: fitLogistic(rows.map((r) => [1, logit(r[key])]), rows.map((r) => r.y)) }),
    pred: (m, p) => sigm(m.weights[0] + m.weights[1] * logit(p)) },
  'logistisch-kontext': { fit: (rows, key) => ({ method: 'logistic', features: FEATURES, weights: fitLogistic(rows.map((r) => fv(r[key], r)), rows.map((r) => r.y)) }),
    pred: (m, p, r) => { const v = fv(p, r); let z = 0; for (let i = 0; i < v.length; i++) z += m.weights[i] * v[i]; return sigm(z); } },
  isoton: { fit: (rows, key) => ({ method: 'isotonic', ...fitIsotonic(rows.map((r) => r[key]), rows.map((r) => r.y)) }), pred: (m, p) => isoPredict(m, p) },
  'isoton-strasse': { fit: (rows, key) => { const by = {}; for (const st of ['pre', 'flop', 'turn', 'river']) { const rs = rows.filter((r) => r.street === st); if (rs.length >= 50) by[st] = fitIsotonic(rs.map((r) => r[key]), rs.map((r) => r.y)); } return { method: 'isotonic-street', all: fitIsotonic(rows.map((r) => r[key]), rows.map((r) => r.y)), byStreet: by }; },
    pred: (m, p, r) => isoPredict(m.byStreet[r.street] || m.all, p) },
};

function metrics(ps, ys) {
  const n = ps.length;
  let brier = 0, ll = 0;
  const bins = Array.from({ length: 10 }, () => [0, 0, 0]);
  for (let i = 0; i < n; i++) {
    const p = clampP(ps[i]), y = ys[i];
    brier += (p - y) ** 2; ll -= y * Math.log(p) + (1 - y) * Math.log(1 - p);
    const b = bins[Math.min(9, Math.floor(p * 10))]; b[0]++; b[1] += p; b[2] += y;
  }
  let ece = 0; for (const b of bins) if (b[0]) ece += (b[0] / n) * Math.abs(b[1] / b[0] - b[2] / b[0]);
  return { n, brier: brier / n, logLoss: ll / n, ece, meanPredicted: ps.reduce((a, b) => a + b, 0) / n, observed: ys.reduce((a, b) => a + b, 0) / n,
    bins: bins.map((b, i) => ({ bin: `${i / 10}–${(i + 1) / 10}`, n: b[0], predicted: b[0] ? +(b[1] / b[0]).toFixed(4) : null, observed: b[0] ? +(b[2] / b[0]).toFixed(4) : null })) };
}
const clusterBlock = (r) => `${r.table}:${Math.floor(r.hand / 100)}`;
const clusterVillain = (r) => r.villain; // Nachtrag 2 (Prüfbefund M-1): Gegner als Cluster, vorsichtiger bei wenigen Gegnern
function bootstrapDiff(rows, pa, pb, reps = 1000, seed = 'cal-boot', cluster = clusterBlock) {
  const groups = new Map();
  rows.forEach((r, i) => { const k = cluster(r); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); });
  const keys = [...groups.keys()], rng = new Rng(seed);
  const stat = (sel) => { let db = 0, dl = 0, n = 0; for (const i of sel) { const y = rows[i].y, a = clampP(pa[i]), b = clampP(pb[i]); db += (a - y) ** 2 - (b - y) ** 2; dl += -(y * Math.log(a) + (1 - y) * Math.log(1 - a)) + (y * Math.log(b) + (1 - y) * Math.log(1 - b)); n++; } return [db / n, dl / n]; };
  const full = stat(rows.map((_, i) => i));
  const bs = [], ls = [];
  for (let r = 0; r < reps; r++) { const sel = []; for (let k = 0; k < keys.length; k++) sel.push(...groups.get(keys[rng.int(keys.length)])); const [b, l] = stat(sel); bs.push(b); ls.push(l); }
  bs.sort((a, b) => a - b); ls.sort((a, b) => a - b);
  const q = (a, x) => a[Math.min(a.length - 1, Math.floor(x * a.length))];
  return { dBrier: full[0], dBrierCI: [q(bs, 0.025), q(bs, 0.975)], dLogLoss: full[1], dLogLossCI: [q(ls, 0.025), q(ls, 0.975)], clusters: keys.length };
}
function byContext(rows, ps, key) {
  const out = {};
  for (let i = 0; i < rows.length; i++) { const k = rows[i][key] ?? '–'; const o = out[k] || (out[k] = [0, 0, 0]); o[0]++; o[1] += ps[i]; o[2] += rows[i].y; }
  return Object.fromEntries(Object.entries(out).sort((a, b) => b[1][0] - a[1][0]).map(([k, [n, sp, sy]]) => [k, { n, predicted: +(sp / n).toFixed(4), observed: +(sy / n).toFixed(4), gap: +((sp - sy) / n).toFixed(4) }]));
}

const report = { tool: 'tools/calibration/fit.js', date: new Date().toISOString(), dev: { rows: dev.length, file: devFile }, val: { rows: val.length, file: valFile }, models: {} };
const adopted = {};
for (const [which0, key] of [['base', 'pBase'], ['adaptive', 'pAdapt']].filter(([w]) => !ONLY || w === ONLY)) {
  const which = AS && which0 === ONLY ? AS : which0;
  // Nachtrag 2 (Prüfbefund B-1): adaptive Kalibratoren nur auf Reaktionen von Gegnern, deren Vorhersage angepasst war
  // (Profilparameter bzw. ML-Wert); für die übrigen verwendet die Engine den Basis-Kalibrator.
  const keep = which0 === 'base' ? () => true : AS === 'adaptiveMl' ? (r) => r.vMl === true : (r) => r.vAdapted === true && !r.vMl;
  const D = dev.filter((r) => r[key] != null && keep(r)), V = val.filter((r) => r[key] != null && keep(r));
  // 1. Kreuzvalidierung nach Tisch auf dev03
  const tables = [...new Set(D.map((r) => r.table))].sort((a, b) => a - b);
  const cv = {};
  for (const [name, M] of Object.entries(METHODS)) {
    const pp = [], yy = [];
    for (let f = 0; f < 5; f++) {
      const testT = new Set(tables.filter((_, i) => i % 5 === f));
      if (!testT.size) continue;
      const tr = D.filter((r) => !testT.has(r.table)), te = D.filter((r) => testT.has(r.table));
      const m = M.fit(tr, key);
      for (const r of te) { pp.push(M.pred(m, r[key], r)); yy.push(r.y); }
    }
    cv[name] = metrics(pp, yy);
  }
  const ranked = Object.entries(cv).filter(([n]) => n !== 'roh').sort((a, b) => a[1].logLoss - b[1].logLoss);
  const chosen = ranked[0][0];
  const model = METHODS[chosen].fit(D, key);
  // 3. Validierung auf val03 (einmalig)
  const raw = V.map((r) => r[key]), cal = V.map((r) => METHODS[chosen].pred(model, r[key], r));
  const mRaw = metrics(raw, V.map((r) => r.y)), mCal = metrics(cal, V.map((r) => r.y));
  const boot = bootstrapDiff(V, cal, raw);
  const bootV = bootstrapDiff(V, cal, raw, 1000, 'cal-boot-villain', clusterVillain);
  const accept = boot.dLogLossCI[1] < 0 && boot.dBrierCI[1] < 0 && bootV.dLogLossCI[1] < 0 && bootV.dBrierCI[1] < 0 && mCal.ece < mRaw.ece;
  // beschreibend (Nachtrag 2): Kalibrierung je Bereich der Rohvorhersage und je Gegner nach der Kalibrierung
  const rangeRows = (ps) => { const o = {}; V.forEach((r, i) => { const b = Math.min(9, Math.floor(r[key] * 10)); const k = `${b / 10}–${(b + 1) / 10}`; const x = o[k] || (o[k] = [0, 0, 0]); x[0]++; x[1] += ps[i]; x[2] += r.y; }); return Object.fromEntries(Object.entries(o).sort().map(([k, [n, sp, sy]]) => [k, { n, predicted: +(sp / n).toFixed(4), observed: +(sy / n).toFixed(4) }])); };
  // alle Methoden zusätzlich auf val03 (nur beschreibend, nicht zur Wahl)
  const allVal = Object.fromEntries(Object.entries(METHODS).map(([n, M]) => { const m = M.fit(D, key); const ps = V.map((r) => M.pred(m, r[key], r)); const mm = metrics(ps, V.map((r) => r.y)); return [n, { brier: +mm.brier.toFixed(5), logLoss: +mm.logLoss.toFixed(5), ece: +mm.ece.toFixed(5), meanPredicted: +mm.meanPredicted.toFixed(4) }]; }));
  const devRaw = metrics(D.map((r) => r[key]), D.map((r) => r.y));
  report.models[which] = {
    cvDev: Object.fromEntries(Object.entries(cv).map(([n, m]) => [n, { brier: +m.brier.toFixed(5), logLoss: +m.logLoss.toFixed(5), ece: +m.ece.toFixed(5) }])),
    rows: { dev: D.length, val: V.length }, minBlock: MIN_BLOCK,
    chosen, model, valRaw: mRaw, valCalibrated: mCal, bootstrap: boot, bootstrapVillain: bootV, accepted: accept, allMethodsVal: allVal,
    byRawRange: { raw: rangeRows(raw), calibrated: rangeRows(cal) },
    valByVillainCalibrated: byContext(V, cal, 'villain'),
    analysis: {
      devRaw: { meanPredicted: +devRaw.meanPredicted.toFixed(4), observed: +devRaw.observed.toFixed(4) },
      dev: Object.fromEntries(['street', 'size', 'multi', 'heroRaise', 'heroIP', 'pre3'].map((k) => [k, byContext(D, D.map((r) => r[key]), k)])),
      devByVillain: byContext(D, D.map((r) => r[key]), 'villain'),
      valRaw: Object.fromEntries(['street', 'size', 'multi', 'heroRaise', 'heroIP', 'pre3'].map((k) => [k, byContext(V, raw, k)])),
      valCalibrated: Object.fromEntries(['street', 'size', 'multi', 'pre3'].map((k) => [k, byContext(V, cal, k)])),
      valByVillainRaw: byContext(V, raw, 'villain'),
      contextShift: Object.fromEntries(['street', 'size', 'multi', 'pre3'].map((k) => { const c = (R) => { const o = {}; for (const r of R) o[r[k]] = (o[r[k]] || 0) + 1 / R.length; return o; }; return [k, { dev: c(D), val: c(V) }]; })),
    },
  };
  if (accept) adopted[which] = model;
  process.stderr.write(`${which}: gewählt ${chosen}; val roh LL ${mRaw.logLoss.toFixed(4)} → ${mCal.logLoss.toFixed(4)}, Brier ${mRaw.brier.toFixed(4)} → ${mCal.brier.toFixed(4)}, ECE ${mRaw.ece.toFixed(4)} → ${mCal.ece.toFixed(4)}; Mittel ${mRaw.meanPredicted.toFixed(3)} → ${mCal.meanPredicted.toFixed(3)} (beobachtet ${mRaw.observed.toFixed(3)}); übernommen: ${accept}\n`);
}
// 0.4.0: eigene Ausgabepfade für Kalibratoren anderer Engine-Konfigurationen (--report, --out, --tag), Standard wie 0.3.0
const OUT_FILE = opt('out') || 'src/strategy/data/fold-calibration.js';
const TAG = opt('tag') || '0.3.0';
writeFileSync(REPORT_FILE, JSON.stringify(report, null, 1));
if (WRITE) {
  let data = Object.keys(adopted).length ? { adopted: true, version: `foldcal-${TAG}-${report.date.slice(0, 10)}`, method: Object.fromEntries(Object.entries(report.models).filter(([k]) => adopted[k]).map(([k, v]) => [k, v.chosen])), models: adopted, fittedOn: opt('fitted') || 'dev03', validatedOn: opt('validated') || 'val03' } : { adopted: false };
  if (MERGE) {
    // Prüfbefund A5: --merge führt mit der Zieldatei (--out) zusammen, nicht immer mit fold-calibration.js
    const { pathToFileURL } = await import('node:url'); const { resolve } = await import('node:path');
    const prev = (await import(pathToFileURL(resolve(OUT_FILE)).href + '?' + Date.now())).default;
    if (prev.adopted) data = { ...prev, method: { ...prev.method, ...(data.method || {}) }, models: { ...prev.models, ...(data.models || {}) } };
  }
  writeFileSync(OUT_FILE, `// Erzeugt von tools/calibration/fit.js am ${report.date.slice(0, 10)} – nicht von Hand ändern.\n// Angepasst auf ${opt('fitted') || 'dev03'}, validiert auf ${opt('validated') || 'val03'} (Bericht: ${REPORT_FILE}).\nexport default ${JSON.stringify(data)};\n`);
}
