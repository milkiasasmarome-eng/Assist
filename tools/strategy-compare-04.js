// Auswertung des Abschlusstests 0.4.0 (test5) nach docs/STRATEGIE_VALIDIERUNG_0.4.md: harte Kriterien H0a/H0b,
// konfirmatorische Hypothesen H1, H2 mit Holm-Korrektur, H3 sekundär (familienweit α = 0,025 einseitig), Nichtunterlegenheitsgrenze −10 BB/100,
// beschreibende Vergleiche. Varianten mit unterschiedlich vielen Tischen werden auf den gemeinsamen Tischen gepaart.
// Aufruf: node tools/strategy-compare-04.js <dir> [hände-je-tisch] [besetzungen]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tInterval, studentTUpperTail } from '../src/math/statistics.js';

const [dir, handsArg, lineupsArg] = process.argv.slice(2);
const VARIANTS = ['tag', 'pai-010', 'pai-020', 'pai-030', 'pai-040', 'pai-040-noml', 'pai-040-base', 'pai-040-adaptive'];
const MARGIN = 10, ALPHA = 0.025;
const res = {}, raw = {};
for (const v of VARIANTS) { const f = join(dir, `${v}.json`); if (existsSync(f)) { res[v] = JSON.parse(readFileSync(f, 'utf8')); raw[v] = JSON.parse(readFileSync(join(dir, `${v}.raw.json`), 'utf8')); } }
const H = Number(handsArg || Object.values(res)[0].handsPerTable), LINEUPS = Number(lineupsArg || 10);
for (const [v, r] of Object.entries(raw)) if (r.length !== res[v].tables * H) { console.error(`Rohreihe ${v}: ${r.length} statt ${res[v].tables * H}`); process.exit(2); }
const tables = (v) => res[v].tables;
const tm = (xs, T) => [...Array(T)].map((_, t) => { let s = 0; for (let i = t * H; i < (t + 1) * H; i++) s += xs[i]; return (s / H) * 100; });
const r2 = (x) => Math.round(x * 100) / 100;
const verdict = (ci) => (ci[0] > 0 ? 'besser' : ci[1] < 0 ? 'schlechter' : 'nicht unterscheidbar');
function paired(a, b) {
  if (!raw[a] || !raw[b]) return null;
  const T = Math.min(tables(a), tables(b));
  const d = tm(raw[a].slice(0, T * H).map((x, i) => x - raw[b][i]), T);
  const c = tInterval(d);
  const byLineup = [...Array(LINEUPS)].map((_, l) => { const v = d.filter((_, t) => t % LINEUPS === l); return v.length ? v.reduce((x, y) => x + y, 0) / v.length : null; }).filter((x) => x !== null);
  const lc = byLineup.length > 2 ? tInterval(byLineup) : null;
  return { tables: T, diff: r2(c.mean), ci95: c.ci95.map(r2), sd: r2(c.sd), verdict: verdict(c.ci95), lineupCluster: lc ? { ci95: lc.ci95.map(r2), verdict: verdict(lc.ci95) } : null, byLineup: byLineup.map(r2), worstLineup: r2(Math.min(...byLineup)), _d: d };
}
const out = { tool: 'tools/strategy-compare-04.js', dir, date: new Date().toISOString(), handsPerTable: H, lineups: LINEUPS, margin: MARGIN, alpha: ALPHA, variants: {}, paired: {}, hypotheses: {} };
for (const [v, r] of Object.entries(res)) {
  const t = tm(raw[v], tables(v)); const c = tInterval(t);
  out.variants[v] = { tables: tables(v), hands: tables(v) * H, bb100: r2(r.bb100), ci95: c.ci95.map(r2), worstTable: r2(Math.min(...t)), technical: r.technical, foldAll: r.foldAll, river: r.riverCallFold, info: r.info, seconds: r.seconds };
}
const P = (a, b) => { const p = paired(a, b); if (p) { const { _d, ...rest } = p; out.paired[`${a} − ${b}`] = rest; } return p; };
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
const oneSided = (p, shift) => { if (!p) return null; const n = p._d.length, m = p._d.reduce((a, b) => a + b, 0) / n; const sd = Math.sqrt(p._d.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)); const t = (m - shift) / (sd / Math.sqrt(n)); return { t: r2(t), df: n - 1, p: studentTUpperTail(t, n - 1) }; };
const fam = [
  ['H1', 'Nichtunterlegenheit pai-040 − pai-020 > −10', paired('pai-040', 'pai-020'), -MARGIN],
  ['H2', 'Rückfall pai-040-noml − tag > 0', paired('pai-040-noml', 'tag'), 0],
].map(([id, text, p, shift]) => ({ id, text, test: oneSided(p, shift), diff: p ? r2(p._d.reduce((a, b) => a + b, 0) / p._d.length) : null, ci95: p ? tInterval(p._d).ci95.map(r2) : null, lineupCluster: p && p.lineupCluster }));
const ordered = fam.filter((h) => h.test).sort((a, b) => a.test.p - b.test.p);
let stop = false;
ordered.forEach((h, i) => { const lvl = ALPHA / (ordered.length - i); h.holmLevel = +lvl.toFixed(5); h.rejected = !stop && h.test.p <= lvl; if (!h.rejected) stop = true; });
// H3 sekundär (nicht in der Holm-Familie, unkorrigierter einseitiger p-Wert, keine Entscheidung)
{ const p = paired('pai-040', 'pai-030'); const t = oneSided(p, 0); out.hypotheses.H3 = { text: 'sekundär: Verbesserung pai-040 − pai-030 > 0 (unkorrigiert)', diff: p ? r2(p._d.reduce((a, b) => a + b, 0) / p._d.length) : null, ci95: p ? tInterval(p._d).ci95.map(r2) : null, lineupCluster: p && p.lineupCluster, t: t?.t, df: t?.df, p: t ? +t.p.toExponential(3) : null, belegt: t ? t.p <= ALPHA : false, missing: !t, secondary: true }; }
for (const h of fam) out.hypotheses[h.id] = { text: h.text, diff: h.diff, ci95: h.ci95, lineupCluster: h.lineupCluster, t: h.test?.t, df: h.test?.df, p: h.test ? +h.test.p.toExponential(3) : null, holmLevel: h.holmLevel ?? null, belegt: !!h.rejected, missing: !h.test };
out.releaseCondition = out.hypotheses.H0a.passed && out.hypotheses.H0b.passed && out.hypotheses.H1.belegt && out.hypotheses.H2.belegt;
writeFileSync(join(dir, 'ergebnis.json'), JSON.stringify(out, null, 1));
for (const [v, x] of Object.entries(out.variants)) console.log(`${v.padEnd(17)} ${String(x.bb100).padStart(8)} [${x.ci95.join('; ')}] ${x.tables} Tische`);
for (const [k, p] of Object.entries(out.paired)) console.log(`${k.padEnd(30)} ${String(p.diff).padStart(8)} [${p.ci95.join('; ')}] ${p.verdict} (${p.tables} Tische)`);
console.log(JSON.stringify(out.hypotheses, null, 1), '\nFreigabebedingung H0a, H0b, H1, H2:', out.releaseCondition);
