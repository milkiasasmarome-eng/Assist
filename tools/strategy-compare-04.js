// Auswertung des Abschlusstests 0.4.0 (test5) nach docs/STRATEGIE_VALIDIERUNG_0.4.md: harte Kriterien H0a/H0b,
// konfirmatorische Hypothesen H1 (mit Besetzungsbedingung H1L), H2 mit Holm-Korrektur, H3 sekundär (familienweit α = 0,025 einseitig),
// Nichtunterlegenheitsgrenze −10 BB/100, beschreibende Vergleiche. Varianten mit unterschiedlich vielen Tischen werden auf den gemeinsamen
// Tischen gepaart. Prüfbefunde A1–A3, A7 (0.4.0): entartete Reihen (SD 0) ohne Abbruch, vorab festgelegte Tischzahlen, endliche Werte,
// gleiche Pools/Besetzungen je Tisch, Besetzung aus perTable[].lineup, Holm-angepasste Intervalle.
// Aufruf: node tools/strategy-compare-04.js <dir> [hände-je-tisch] [--plan=frei]   (--plan=frei nur für Werkzeugtests)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { oneSidedTTest, safeTInterval } from '../src/math/statistics.js';

const args = process.argv.slice(2);
const FREE = args.includes('--plan=frei');
const [dir, handsArg] = args.filter((a) => !a.startsWith('--'));
const VARIANTS = ['tag', 'pai-010', 'pai-020', 'pai-030', 'pai-040', 'pai-040-noml', 'pai-040-base', 'pai-040-adaptive'];
// Vorab festgelegte Tischzahlen (docs/STRATEGIE_VALIDIERUNG_0.4.md); die vier Hauptvarianten sind Pflicht.
const PLAN = { 'pai-040': 100, 'pai-020': 100, tag: 50, 'pai-040-noml': 50, 'pai-010': 50, 'pai-030': 50, 'pai-040-base': 20, 'pai-040-adaptive': 20 };
const REQUIRED = ['tag', 'pai-020', 'pai-040', 'pai-040-noml'];
const MARGIN = 10, ALPHA = 0.025;
const fail = (msg) => { console.error(`Abbruch: ${msg}`); process.exit(2); };
const res = {}, raw = {};
for (const v of VARIANTS) { const f = join(dir, `${v}.json`); if (existsSync(f)) { res[v] = JSON.parse(readFileSync(f, 'utf8')); raw[v] = JSON.parse(readFileSync(join(dir, `${v}.raw.json`), 'utf8')); } }
if (!Object.keys(res).length) fail('keine Ergebnisdateien');
const H = Number(handsArg || Object.values(res)[0].handsPerTable);
for (const v of REQUIRED) if (!res[v] && !FREE) fail(`Hauptvariante ${v} fehlt`);
for (const [v, r] of Object.entries(raw)) {
  if (res[v].handsPerTable !== H) fail(`${v}: ${res[v].handsPerTable} Hände je Tisch statt ${H}`);
  if (!FREE && res[v].tables !== PLAN[v]) fail(`${v}: ${res[v].tables} Tische statt vorab festgelegter ${PLAN[v]}`);
  if (r.length !== res[v].tables * H) fail(`Rohreihe ${v}: ${r.length} statt ${res[v].tables * H}`);
  if (!r.every((x) => typeof x === 'number' && Number.isFinite(x))) fail(`Rohreihe ${v}: nicht endliche oder fehlende Werte`);
  if (!Array.isArray(res[v].perTable) || res[v].perTable.length !== res[v].tables) fail(`${v}: perTable fehlt oder unvollständig`);
}
// Gleicher Pool und gleiche Besetzung je Tisch über alle Varianten
{ const vs = Object.keys(res); const pool0 = res[vs[0]].pool;
  for (const v of vs) if (res[v].pool !== pool0) fail(`${v}: Pool ${res[v].pool} statt ${pool0}`);
  const maxT = Math.max(...vs.map((v) => res[v].tables));
  for (let t = 0; t < maxT; t++) { const ls = vs.filter((v) => res[v].tables > t).map((v) => res[v].perTable[t].lineup); if (new Set(ls).size > 1) fail(`Tisch ${t}: unterschiedliche Besetzungen`); } }
const lineupOf = (v, t) => res[v].perTable[t].lineup;
const tables = (v) => res[v].tables;
const tm = (xs, T) => [...Array(T)].map((_, t) => { let s = 0; for (let i = t * H; i < (t + 1) * H; i++) s += xs[i]; return (s / H) * 100; });
const r2 = (x) => Math.round(x * 100) / 100;
const safeInterval = (xs) => safeTInterval(xs);
const verdict = (ci) => (ci[0] > 0 ? 'besser' : ci[1] < 0 ? 'schlechter' : 'nicht unterscheidbar');
function paired(a, b) {
  if (!raw[a] || !raw[b]) return null;
  const T = Math.min(tables(a), tables(b));
  const d = tm(raw[a].slice(0, T * H).map((x, i) => x - raw[b][i]), T);
  const c = safeInterval(d);
  const groups = new Map(); d.forEach((x, t) => { const l = lineupOf(a, t); if (!groups.has(l)) groups.set(l, []); groups.get(l).push(x); });
  const byLineup = [...groups.values()].map((v) => v.reduce((x, y) => x + y, 0) / v.length);
  const lc = byLineup.length > 2 ? safeInterval(byLineup) : null;
  return { tables: T, diff: r2(c.mean), ci95: c.ci95.map(r2), sd: r2(c.sd), verdict: verdict(c.ci95), identicalHands: raw[a].slice(0, T * H).every((x, i) => x === raw[b][i]), lineups: byLineup.length, lineupCluster: lc ? { ci95: lc.ci95.map(r2), verdict: verdict(lc.ci95) } : null, byLineup: byLineup.map(r2), worstLineup: r2(Math.min(...byLineup)), _d: d, _l: byLineup };
}
const out = { tool: 'tools/strategy-compare-04.js', dir, date: new Date().toISOString(), handsPerTable: H, plan: FREE ? 'frei (Werkzeugtest)' : PLAN, margin: MARGIN, alpha: ALPHA, variants: {}, paired: {}, hypotheses: {} };
for (const [v, r] of Object.entries(res)) {
  const t = tm(raw[v], tables(v)); const c = safeInterval(t);
  out.variants[v] = { tables: tables(v), hands: tables(v) * H, bb100: r2(r.bb100), ci95: c.ci95.map(r2), worstTable: r2(Math.min(...t)), technical: r.technical, foldAll: r.foldAll, river: r.riverCallFold, info: r.info, seconds: r.seconds };
}
const P = (a, b) => { const p = paired(a, b); if (p) { const { _d, _l, ...rest } = p; out.paired[`${a} − ${b}`] = rest; } return p; };
for (const v of Object.keys(res)) if (v !== 'tag') P(v, 'tag');
for (const v of Object.keys(res)) if (!['tag', 'pai-010'].includes(v)) P(v, 'pai-010');
for (const v of ['pai-030', 'pai-040', 'pai-040-noml', 'pai-040-base', 'pai-040-adaptive']) P(v, 'pai-020');
for (const v of ['pai-040', 'pai-040-noml']) P(v, 'pai-030');
P('pai-040', 'pai-040-noml'); P('pai-040-noml', 'pai-040-base'); P('pai-040-adaptive', 'pai-040-noml');
// Harte Kriterien
const pai = Object.keys(res).filter((v) => v.startsWith('pai-'));
out.hypotheses.H0a = { passed: Object.values(res).every((r) => r.technical.invalidDecisions === 0 && r.technical.illegalActionAttempts === 0 && r.technical.chipErrors === 0) };
out.hypotheses.H0b = { passed: pai.every((v) => res[v].technical.decisionMs && res[v].technical.decisionMs.p95 <= 2000), p95: Object.fromEntries(pai.map((v) => [v, res[v].technical.decisionMs?.p95 ?? null])) };
// Konfirmatorisch: einseitige t-Tests über Tische, Holm
const oneSidedT = (xs, shift) => oneSidedTTest(xs, shift);
const oneSided = (p, shift) => (p ? oneSidedT(p._d, shift) : null);
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
// Holm-angepasstes zweiseitiges Intervall zum Niveau 1 − 2·Stufe (Prüfbefund A7)
const adjInterval = (xs, lvl) => safeTInterval(xs, 1 - 2 * lvl).ci95.map(r2);
const fam = [
  ['H1', 'Nichtunterlegenheit pai-040 − pai-020 > −10 (über Tische; zusätzlich H1L über Besetzungen)', paired('pai-040', 'pai-020'), -MARGIN],
  ['H2', 'Rückfall pai-040-noml − tag > 0', paired('pai-040-noml', 'tag'), 0],
].map(([id, text, p, shift]) => ({ id, text, p, shift, test: oneSided(p, shift), diff: p ? r2(mean(p._d)) : null, ci95: p ? safeInterval(p._d).ci95.map(r2) : null, lineupCluster: p && p.lineupCluster }));
const ordered = fam.filter((h) => h.test).sort((a, b) => a.test.p - b.test.p);
let stop = false;
ordered.forEach((h, i) => { const lvl = ALPHA / (ordered.length - i); h.holmLevel = +lvl.toFixed(5); h.rejected = !stop && h.test.p <= lvl; if (!h.rejected) stop = true; });
// H1L: dieselbe Nichtunterlegenheit über die Mittelwerte der Besetzungen, zum selben Holm-Niveau (Pflichtbedingung, Prüfbefund B7)
for (const h of fam) if (h.id === 'H1' && h.p && h.p._l.length > 2) { h.lineupTest = oneSidedT(h.p._l, h.shift); h.lineupBelegt = h.holmLevel != null && h.lineupTest.p <= h.holmLevel; }
// H3 sekundär (nicht in der Holm-Familie, unkorrigierter einseitiger p-Wert, keine Entscheidung)
{ const p = paired('pai-040', 'pai-030'); const t = oneSided(p, 0); out.hypotheses.H3 = { text: 'sekundär: Verbesserung pai-040 − pai-030 > 0 (unkorrigiert)', diff: p ? r2(mean(p._d)) : null, ci95: p ? safeInterval(p._d).ci95.map(r2) : null, lineupCluster: p && p.lineupCluster, t: t ? r2(t.t) : null, df: t?.df, p: t ? +t.p.toExponential(3) : null, belegt: t ? t.p <= ALPHA : false, missing: !t, secondary: true }; }
for (const h of fam) out.hypotheses[h.id] = { text: h.text, diff: h.diff, ci95: h.ci95, holmCi: h.holmLevel != null && h.p ? adjInterval(h.p._d, h.holmLevel) : null, lineupCluster: h.lineupCluster, t: h.test ? r2(h.test.t) : null, df: h.test?.df, p: h.test ? +h.test.p.toExponential(3) : null, degenerate: !!h.test?.degenerate, identicalHands: h.p ? h.p.identicalHands : null, holmLevel: h.holmLevel ?? null, belegt: !!h.rejected, missing: !h.test, ...(h.id === 'H1' ? { H1L: h.lineupTest ? { lineups: h.p._l.length, t: r2(h.lineupTest.t), df: h.lineupTest.df, p: +h.lineupTest.p.toExponential(3), holmCi: adjInterval(h.p._l, h.holmLevel ?? ALPHA / 2), belegt: !!h.lineupBelegt } : { belegt: false, missing: true } } : {}) };
out.releaseCondition = out.hypotheses.H0a.passed && out.hypotheses.H0b.passed && out.hypotheses.H1.belegt && out.hypotheses.H1.H1L.belegt && out.hypotheses.H2.belegt;
writeFileSync(join(dir, 'ergebnis.json'), JSON.stringify(out, null, 1));
for (const [v, x] of Object.entries(out.variants)) console.log(`${v.padEnd(17)} ${String(x.bb100).padStart(8)} [${x.ci95.join('; ')}] ${x.tables} Tische`);
for (const [k, p] of Object.entries(out.paired)) console.log(`${k.padEnd(30)} ${String(p.diff).padStart(8)} [${p.ci95.join('; ')}] ${p.verdict} (${p.tables} Tische)`);
console.log(JSON.stringify(out.hypotheses, null, 1), '\nFreigabebedingung H0a, H0b, H1, H1L, H2:', out.releaseCondition);
