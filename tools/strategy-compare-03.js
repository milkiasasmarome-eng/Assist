// Auswertung der Läufe von tools/strategy-eval-03.js nach docs/STRATEGIE_VALIDIERUNG_0.3.md (test3) bzw. für die
// Robustheitsstudie (robstudy). Liest <dir>/<variante>.json und .raw.json; schreibt <dir>/ergebnis.json und gibt eine Übersicht aus.
// Aufruf: node tools/strategy-compare-03.js <dir> <pool> [hände-je-tisch] [besetzungen]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { normalQuantile, tInterval } from '../src/math/statistics.js';


const [dir, pool, handsArg, lineupsArg] = process.argv.slice(2);
const VARIANTS = ['tag', 'pai-010', 'pai-020', 'pai-base', 'pai-adaptive', 'pai-robust', 'pai-ctx', 'pai-robust-ml', 'pai-ctx-ml', 'pai-030', 'pai-031', 'pai-031-noml'];
const res = {}, raw = {};
for (const v of VARIANTS) {
  const f = join(dir, `${v}.json`);
  if (!existsSync(f)) continue;
  res[v] = JSON.parse(readFileSync(f, 'utf8'));
  raw[v] = JSON.parse(readFileSync(join(dir, `${v}.raw.json`), 'utf8'));
}
const anyV = Object.values(res)[0];
// Prüfbefund A-7: gleich lange Rohreihen erzwingen (sonst stillschweigend NaN ⇒ „nicht unterscheidbar“)
{
  const lens = Object.fromEntries(Object.entries(raw).map(([v, r]) => [v, r.length]));
  const want = anyV.tables * anyV.handsPerTable;
  const bad = Object.entries(lens).filter(([, n]) => n !== want);
  if (bad.length) { console.error(`Rohreihen mit falscher Länge (erwartet ${want}): ${JSON.stringify(Object.fromEntries(bad))}`); process.exit(2); }
}
const HANDS = Number(handsArg || anyV.handsPerTable), TABLES = anyV.tables, LINEUPS = Number(lineupsArg || (pool === 'test3' || pool === 'test4' ? 8 : pool === 'robstudy' ? 6 : 1));

// t-Intervall über Tische (Cluster): src/math/statistics.js `tInterval` (exaktes t-Quantil, Test V3-A1 gegen scipy).
const tableMeans = (xs) => [...Array(TABLES)].map((_, t) => { const s = xs.slice(t * HANDS, (t + 1) * HANDS); return (s.reduce((a, b) => a + b, 0) / s.length) * 100; });
function batch(xs, B = 250) {
  const bl = []; for (let i = 0; i + B <= xs.length; i += B) { let s = 0; for (let j = i; j < i + B; j++) s += xs[j]; bl.push(s / B); }
  const m = bl.reduce((a, b) => a + b, 0) / bl.length, sd = Math.sqrt(bl.reduce((a, b) => a + (b - m) ** 2, 0) / (bl.length - 1));
  const h = normalQuantile(0.975) * sd / Math.sqrt(bl.length);
  return { mean: m * 100, ci95: [(m - h) * 100, (m + h) * 100] };
}
const verdict = (ci) => (ci[0] > 0 ? 'besser' : ci[1] < 0 ? 'schlechter' : 'nicht unterscheidbar');
const r2 = (x) => Math.round(x * 100) / 100;
function paired(a, b) {
  if (!raw[a] || !raw[b]) return null;
  const d = raw[a].map((x, i) => x - raw[b][i]);
  const tm = tableMeans(d);
  const cl = tInterval(tm);
  const byLineup = [...Array(LINEUPS)].map((_, l) => { const v = tm.filter((_, t) => t % LINEUPS === l); return v.reduce((x, y) => x + y, 0) / v.length; });
  const lc = LINEUPS > 2 ? tInterval(byLineup) : null;
  return { diffBb100: r2(cl.mean), ci95: cl.ci95.map(r2), verdict: verdict(cl.ci95), batch250: { ...batch(d), ci95: batch(d).ci95.map(r2) }, lineupCluster: lc ? { ci95: lc.ci95.map(r2), verdict: verdict(lc.ci95) } : null, byLineup: byLineup.map(r2), tables: tm.map(r2) };
}
function single(v) {
  const tm = tableMeans(raw[v]);
  const cl = tInterval(tm);
  return { bb100: r2(res[v].bb100), ci95: cl.ci95.map(r2), worstTable: r2(Math.min(...tm)), sdTables: r2(cl.sd), technical: res[v].technical, foldAll: res[v].foldAll, river: res[v].riverCallFold, info: res[v].info, seconds: res[v].seconds };
}
function ece(dirV) {
  const f = join(dir, `${dirV}.folds.json`);
  if (!existsSync(f)) return null;
  const pairs = JSON.parse(readFileSync(f, 'utf8'));
  const bins = Array.from({ length: 10 }, () => [0, 0, 0]);
  for (const [p, o] of pairs) { const b = bins[Math.min(9, Math.floor(p * 10))]; b[0]++; b[1] += p; b[2] += o; }
  let e = 0; for (const b of bins) if (b[0]) e += (b[0] / pairs.length) * Math.abs(b[1] / b[0] - b[2] / b[0]);
  return { ece: +e.toFixed(4), bins: bins.map((b, i) => ({ bin: `${i / 10}–${(i + 1) / 10}`, n: b[0], predicted: b[0] ? +(b[1] / b[0]).toFixed(3) : null, observed: b[0] ? +(b[2] / b[0]).toFixed(3) : null })) };
}

const out = { pool, dir, date: new Date().toISOString(), handsPerTable: HANDS, tables: TABLES, lineups: LINEUPS, variants: {}, paired: {}, criteria: {} };
for (const v of Object.keys(res)) out.variants[v] = { ...single(v), foldCalibrationBins: ece(v) };
const P = (a, b) => (out.paired[`${a} − ${b}`] = paired(a, b));
for (const v of Object.keys(res)) if (v !== 'tag') P(v, 'tag');
P('pai-robust', 'pai-base'); P('pai-adaptive', 'pai-base'); P('pai-ctx', 'pai-base');
P('pai-ctx', 'pai-robust'); P('pai-ctx', 'pai-adaptive'); P('pai-robust', 'pai-adaptive');
P('pai-robust-ml', 'pai-robust'); P('pai-ctx-ml', 'pai-ctx'); P('pai-ctx-ml', 'pai-robust-ml');
for (const v of ['pai-robust', 'pai-ctx', 'pai-robust-ml', 'pai-ctx-ml']) { P(v, 'pai-020'); P(v, 'pai-010'); }
P('pai-020', 'pai-010'); P('pai-base', 'pai-020');
// Bestätigung 0.3.1 (test4, docs/STRATEGIE_VALIDIERUNG_0.3.1.md)
P('pai-031', 'pai-030'); P('pai-031', 'pai-020'); P('pai-030', 'pai-020'); P('pai-031-noml', 'pai-030'); P('pai-031-noml', 'pai-020');
P('pai-031-noml', 'pai-ctx'); // Ergänzung nach T3 (beschreibend, nicht präregistriert): Wirkung der Kalibratoren ohne ML
for (const k of Object.keys(out.paired)) if (out.paired[k] === null) delete out.paired[k];

if (pool === 'test3') {
  const C = out.criteria;
  const pai = Object.keys(res).filter((v) => v.startsWith('pai-'));
  C.K1 = { passed: pai.every((v) => res[v].technical.invalidDecisions === 0 && res[v].technical.illegalActionAttempts === 0 && res[v].technical.chipErrors === 0) && Object.values(res).every((r) => r.technical.illegalActionAttempts === 0 && r.technical.chipErrors === 0) };
  // K2 nur bestanden, wenn für jede PAI-Variante Zeiten gemessen wurden (Prüfbefund A-7, Nachtrag 1)
  C.K2 = { passed: pai.every((v) => res[v].technical.decisionMs && res[v].technical.decisionMs.p95 <= 2000), p95: Object.fromEntries(pai.map((v) => [v, res[v].technical.decisionMs?.p95 ?? null])) };
  // Übernahmeregeln K6/K8 (Nachtrag 1, M-4): untere Grenze > 0 über Tische UND über die 8 Besetzungen
  const lohnt = (p) => !!(p && p.ci95[0] > 0 && p.lineupCluster && p.lineupCluster.ci95[0] > 0);
  const k6 = out.paired['pai-ctx − pai-robust'];
  const rule = lohnt(k6) ? 'ctx' : 'v2';
  C.K6 = { comparison: 'pai-ctx − pai-robust', ...k6 && { diff: k6.diffBb100, ci95: k6.ci95, lineupCluster: k6.lineupCluster }, decision: rule === 'ctx' ? 'lohnt – Regel ctx wird Standard' : 'nicht belegt – Regel v2 bleibt Standard' };
  const base = rule === 'ctx' ? 'pai-ctx' : 'pai-robust', mlv = `${base}-ml`;
  const k8 = out.paired[`${mlv} − ${base}`];
  const ml = lohnt(k8);
  C.K8 = { comparison: `${mlv} − ${base}`, ...k8 && { diff: k8.diffBb100, ci95: k8.ci95, lineupCluster: k8.lineupCluster }, decision: ml ? 'lohnt – ML bleibt Standard' : 'nicht belegt – ML optional (aus)' };
  const std = ml ? mlv : base;
  out.standard = { variant: std, robustRule: rule, ml };
  const pr = (b) => out.paired[`${std} − ${b}`] || (b === std ? null : paired(std, b));
  C.K3 = { comparison: `${std} − tag`, ...pick(pr('tag')) };
  C.K4 = { comparison: `${std} − pai-020`, ...pick(pr('pai-020')) };
  C.K5 = { comparison: 'pai-robust − pai-base', ...pick(out.paired['pai-robust − pai-base']) };
  C.K7 = { 'pai-ctx − pai-adaptive': pick(out.paired['pai-ctx − pai-adaptive']), 'pai-robust − pai-adaptive': pick(out.paired['pai-robust − pai-adaptive']) };
  const fa = res[std].foldAll;
  C.K9 = { variant: std, ...fa, gap: fa ? +(fa.meanPredicted - fa.observed).toFixed(4) : null, calibrated: fa ? Math.abs(fa.meanPredicted - fa.observed) <= 0.05 : null, ece: out.variants[std].foldCalibrationBins?.ece ?? null };
  C.K10 = { comparison: `${std} − pai-010`, ...pick(pr('pai-010')) };
  C.K11 = Object.fromEntries(pai.map((v) => [v, res[v].riverCallFold]));
  const vt = pr('tag');
  C.K12 = vt ? { byLineup: vt.byLineup, positiveLineups: vt.byLineup.filter((x) => x > 0).length, of: LINEUPS, lineupCluster: vt.lineupCluster } : null;
}
if (pool === 'test4') {
  // Präregistrierte Kriterien T1–T8 (docs/STRATEGIE_VALIDIERUNG_0.3.1.md)
  const C = out.criteria;
  const pai = Object.keys(res).filter((v) => v.startsWith('pai-'));
  C.T1 = { passed: pai.every((v) => res[v].technical.invalidDecisions === 0 && res[v].technical.illegalActionAttempts === 0 && res[v].technical.chipErrors === 0) && Object.values(res).every((r) => r.technical.illegalActionAttempts === 0 && r.technical.chipErrors === 0) };
  C.T2 = { passed: pai.every((v) => res[v].technical.decisionMs && res[v].technical.decisionMs.p95 <= 2000), p95: Object.fromEntries(pai.map((v) => [v, res[v].technical.decisionMs?.p95 ?? null])) };
  const lohnt = (p) => !!(p && p.ci95[0] > 0 && p.lineupCluster && p.lineupCluster.ci95[0] > 0);
  const t3 = out.paired['pai-031 − pai-030'];
  C.T3 = { comparison: 'pai-031 − pai-030', ...pick(t3), decision: lohnt(t3) ? 'lohnt – Kandidat wird Standard 0.3.1' : 'nicht belegt – Standard bleibt 0.3.0' };
  C.T4 = { comparison: 'pai-031 − pai-020', ...pick(out.paired['pai-031 − pai-020']) };
  C.T5 = { comparison: 'pai-030 − pai-020 (Wiederholung K4)', ...pick(out.paired['pai-030 − pai-020']) };
  C.T6 = { comparison: 'pai-031-noml − tag', ...pick(out.paired['pai-031-noml − tag']) };
  C.T7 = { comparison: 'pai-030 − tag (Wiederholung K3)', ...pick(out.paired['pai-030 − tag']), alsoCandidate: pick(out.paired['pai-031 − tag']) };
  const fa = res['pai-031'] && res['pai-031'].foldAll;
  C.T8 = { variant: 'pai-031', ...fa, gap: fa ? +(fa.meanPredicted - fa.observed).toFixed(4) : null, calibrated: fa ? Math.abs(fa.meanPredicted - fa.observed) <= 0.05 : null, ece: out.variants['pai-031']?.foldCalibrationBins?.ece ?? null };
  out.standard = { variant: lohnt(t3) ? 'pai-031' : 'pai-030' };
}
function pick(p) { return p ? { diff: p.diffBb100, ci95: p.ci95, verdict: p.verdict, batch250: p.batch250.ci95, lineupCluster: p.lineupCluster } : { missing: true }; }

writeFileSync(join(dir, 'ergebnis.json'), JSON.stringify(out, null, 1));
for (const [v, x] of Object.entries(out.variants)) console.log(`${v.padEnd(14)} ${String(x.bb100).padStart(8)} BB/100 [${x.ci95.join('; ')}]  schlechtester Tisch ${x.worstTable}  fold ${x.foldAll ? `${x.foldAll.meanPredicted}/${x.foldAll.observed}` : '–'}`);
for (const [k, p] of Object.entries(out.paired)) if (p) console.log(`${k.padEnd(32)} ${String(p.diffBb100).padStart(8)} [${p.ci95.join('; ')}] ${p.verdict}`);
if (out.standard) console.log('Standard 0.3.0:', JSON.stringify(out.standard), '\n', JSON.stringify(out.criteria, null, 1).slice(0, 3000));
