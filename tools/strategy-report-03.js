// Erzeugt die Tabellen des Strategie-Berichts 0.3.0 aus den Ergebnisdateien (keine handgeschriebenen Zahlen).
// Liest tests/results/v03/test3/ergebnis.json, tests/results/v03/robstudy/ergebnis.json und die Rohreihen der Robustheitsstudie.
// Schreibt docs/STRATEGIE_BERICHT_0.3.tabellen.md (wird in docs/STRATEGIE_BERICHT_0.3.md eingebunden bzw. verlinkt).
// Aufruf: node tools/strategy-report-03.js
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tInterval } from '../src/math/statistics.js';
import { ROBSTUDY_CATEGORIES } from './pools-0.3.js';

const R = (f) => new URL(`../tests/results/v03/${f}`, import.meta.url);
const J = (f) => (existsSync(R(f)) ? JSON.parse(readFileSync(R(f), 'utf8')) : null);
const f1 = (x) => (x == null || !Number.isFinite(x) ? '–' : x.toFixed(1).replace('.', ','));
const ci = (c) => (c ? `[${f1(c[0])}; ${f1(c[1])}]` : '–');
const L = [];
const p = (s = '') => L.push(s);
const t3 = J('test3/ergebnis.json'), rs = J('robstudy/ergebnis.json');
p('<!-- erzeugt von tools/strategy-report-03.js – nicht von Hand ändern -->');
p();
if (t3) {
  p(`### Varianten auf \`test3\` (${t3.tables} Tische × ${t3.handsPerTable} Hände, ${t3.lineups} Besetzungen; Auswertung ${t3.date})`);
  p();
  p('| Variante | BB/100 | 95-%-KI über Tische | schlechtester Tisch | Entscheidungen | ungültig/unzulässig/Chip-Fehler | angepasst | Zeit Median / p95 ms | „alle folden“ vorhergesagt / beobachtet | Re-Raise vorhergesagt / beobachtet | River Call/Fold-Fehler |');
  p('|---|---|---|---|---|---|---|---|---|---|---|');
  for (const [k, v] of Object.entries(t3.variants)) {
    const t = v.technical, fa = v.foldAll;
    p(`| ${k} | ${f1(v.bb100)} | ${ci(v.ci95)} | ${f1(v.worstTable)} | ${t.decisions} | ${t.invalidDecisions}/${t.illegalActionAttempts}/${t.chipErrors} | ${t.adaptedDecisions} | ${t.decisionMs ? `${t.decisionMs.median} / ${t.decisionMs.p95}` : '–'} | ${fa ? `${fa.meanPredicted} / ${fa.observed}` : '–'} | ${fa && fa.raisePredicted != null ? `${fa.raisePredicted} / ${fa.raiseObserved}` : '–'} | ${v.river ? `${f1(v.river.errorRate * 100)} % (${v.river.decisions})` : '–'} |`);
  }
  p();
  p('### Gepaarte Vergleiche (Duplicate-Seeds)');
  p();
  p('| Vergleich | Differenz BB/100 | 95-%-KI über Tische | Urteil | 95-%-KI über Besetzungen | Urteil | je Besetzung |');
  p('|---|---|---|---|---|---|---|');
  for (const [k, v] of Object.entries(t3.paired)) if (v) p(`| ${k} | ${f1(v.diffBb100)} | ${ci(v.ci95)} | ${v.verdict} | ${v.lineupCluster ? ci(v.lineupCluster.ci95) : '–'} | ${v.lineupCluster ? v.lineupCluster.verdict : '–'} | ${v.byLineup.map(f1).join(' / ')} |`);
  p();
  p(`### Kriterien (vorab festgelegt) und Standard 0.3.0`);
  p();
  const C = t3.criteria, std = t3.standard;
  const row = (k, text, val) => p(`| ${k} | ${text} | ${val} |`);
  p('| Nr. | Kriterium | Ergebnis |');
  p('|---|---|---|');
  row('K1', 'keine ungültigen Entscheidungen, Aktionsversuche, Chip-Fehler', C.K1.passed ? '✅ bestanden' : '❌ nicht bestanden');
  row('K2', 'Entscheidungszeit p95 ≤ 2.000 ms', `${C.K2.passed ? '✅ bestanden' : '❌ nicht bestanden'} (${Object.entries(C.K2.p95).map(([k, v]) => `${k} ${v} ms`).join(', ')})`);
  const pk = (x) => (x && !x.missing ? `${f1(x.diff)} ${ci(x.ci95)} – ${x.verdict}${x.lineupCluster ? `; Besetzungen ${ci(x.lineupCluster.ci95)} ${x.lineupCluster.verdict}` : ''}` : 'nicht berechenbar');
  row('K3', `Standard − tag (${C.K3.comparison})`, pk(C.K3));
  row('K4', `Standard − pai-020 (${C.K4.comparison})`, pk(C.K4));
  row('K5', 'pai-robust − pai-base (Anpassungsschicht)', pk(C.K5));
  row('K6', 'pai-ctx − pai-robust (Übernahmeregel, Nachtrag 1)', `${f1(C.K6.diff)} ${ci(C.K6.ci95)}; Besetzungen ${C.K6.lineupCluster ? ci(C.K6.lineupCluster.ci95) : '–'} ⇒ ${C.K6.decision}`);
  row('K7', 'Robustheit gegen ungeprüfte Anpassung', Object.entries(C.K7).map(([k, x]) => `${k}: ${pk(x)}`).join('<br>'));
  row('K8', `ML (${C.K8.comparison}, Übernahmeregel)`, `${f1(C.K8.diff)} ${ci(C.K8.ci95)}; Besetzungen ${C.K8.lineupCluster ? ci(C.K8.lineupCluster.ci95) : '–'} ⇒ ${C.K8.decision}`);
  row('K9', `Fold-Kalibrierung des Standards (${C.K9.variant}): \\|vorhergesagt − beobachtet\\| ≤ 0,05`, `${C.K9.meanPredicted} gegen ${C.K9.observed} (Lücke ${C.K9.gap}) ⇒ ${C.K9.calibrated ? '✅ kalibriert' : '❌ nicht kalibriert'}; Brier ${C.K9.brier}, ECE ${C.K9.ece}; Re-Raise ${C.K9.raisePredicted} gegen ${C.K9.raiseObserved}`);
  row('K10', `Standard − pai-010`, pk(C.K10));
  row('K11', 'River Call/Fold-Fehlerrate (beschreibend)', Object.entries(C.K11).map(([k, v]) => `${k} ${v ? f1(v.errorRate * 100) : '–'} %`).join(', '));
  row('K12', 'Generalisierung über Besetzungen (Standard − tag)', C.K12 ? `${C.K12.positiveLineups}/${C.K12.of} Besetzungen positiv (${C.K12.byLineup.map(f1).join(' / ')}); Intervall über Besetzungen ${C.K12.lineupCluster ? ci(C.K12.lineupCluster.ci95) : '–'}` : '–');
  p();
  p(`**Standard 0.3.0 nach den Regeln:** \`${std.variant}\` (Robustheitsregel \`${std.robustRule}\`, ML ${std.ml ? 'an' : 'aus'}).`);
  p();
}
if (rs) {
  p(`### Robustheitsstudie (\`robstudy\`, ${rs.tables} Tische × ${rs.handsPerTable} Hände, ${rs.lineups} Kategorien à ${rs.tables / rs.lineups} Tische)`);
  p();
  const cats = ROBSTUDY_CATEGORIES;
  const pairs = ['pai-ctx − pai-robust', 'pai-robust − pai-adaptive', 'pai-ctx − pai-adaptive', 'pai-robust − pai-base', 'pai-adaptive − pai-base', 'pai-ctx − pai-base', 'pai-ctx-ml − pai-robust-ml', 'pai-robust-ml − pai-robust', 'pai-ctx-ml − pai-ctx'];
  p('| Variante | BB/100 | 95-%-KI über Tische | „alle folden“ vorhergesagt / beobachtet |');
  p('|---|---|---|---|');
  for (const [k, v] of Object.entries(rs.variants)) p(`| ${k} | ${f1(v.bb100)} | ${ci(v.ci95)} | ${v.foldAll ? `${v.foldAll.meanPredicted} / ${v.foldAll.observed}` : '–'} |`);
  p();
  p(`| Vergleich | gesamt BB/100 | 95-%-KI Tische | ${cats.join(' | ')} |`);
  p(`|---|---|---|${cats.map(() => '---').join('|')}|`);
  for (const k of pairs) { const v = rs.paired[k]; if (v) p(`| ${k} | ${f1(v.diffBb100)} | ${ci(v.ci95)} | ${v.byLineup.map(f1).join(' | ')} |`); }
  p();
  // wenige Beobachtungen: erste 300 Hände je Tisch gegen den Rest (aus den Rohreihen)
  const raw = {};
  for (const v of ['pai-base', 'pai-adaptive', 'pai-robust', 'pai-ctx', 'pai-robust-ml', 'pai-ctx-ml']) { const f = R(`robstudy/${v}.raw.json`); if (existsSync(f)) raw[v] = JSON.parse(readFileSync(f, 'utf8')); }
  const H = rs.handsPerTable, T = rs.tables, EARLY = 300;
  const phase = (a, b, from, to) => { const xs = []; for (let t = 0; t < T; t++) { let s = 0; for (let i = t * H + from; i < t * H + to; i++) s += raw[a][i] - raw[b][i]; xs.push((s / (to - from)) * 100); } return tInterval(xs); };
  if (['pai-base', 'pai-adaptive', 'pai-robust', 'pai-ctx'].every((v) => raw[v])) {
    p(`**Wenige Beobachtungen:** gepaarte Differenz in den ersten ${EARLY} Händen je Tisch gegen die übrigen ${H - EARLY} (Intervall über ${T} Tische):`);
    p();
    p('| Vergleich | Hände 1–300 | 95-%-KI | Hände 301–1.500 | 95-%-KI |');
    p('|---|---|---|---|---|');
    for (const k of pairs) { const [a, b] = k.split(' − '); if (!raw[a] || !raw[b]) continue; const e = phase(a, b, 0, EARLY), l = phase(a, b, EARLY, H); p(`| ${k} | ${f1(e.mean)} | ${ci(e.ci95)} | ${f1(l.mean)} | ${ci(l.ci95)} |`); }
    p();
  }
}
const t4 = J('test4/ergebnis.json');
if (t4) {
  p(`### Bestätigung 0.3.1 auf \`test4\` (${t4.tables} Tische × ${t4.handsPerTable} Hände, ${t4.lineups} Besetzungen; Auswertung ${t4.date})`);
  p();
  p('| Variante | BB/100 | 95-%-KI über Tische | schlechtester Tisch | ungültig/unzulässig/Chip-Fehler | Zeit Median / p95 ms | „alle folden“ vorhergesagt / beobachtet | Re-Raise vorhergesagt / beobachtet |');
  p('|---|---|---|---|---|---|---|---|');
  for (const [k, v] of Object.entries(t4.variants)) { const t = v.technical, fa = v.foldAll; p(`| ${k} | ${f1(v.bb100)} | ${ci(v.ci95)} | ${f1(v.worstTable)} | ${t.invalidDecisions}/${t.illegalActionAttempts}/${t.chipErrors} | ${t.decisionMs ? `${t.decisionMs.median} / ${t.decisionMs.p95}` : '–'} | ${fa ? `${fa.meanPredicted} / ${fa.observed}` : '–'} | ${fa && fa.raisePredicted != null ? `${fa.raisePredicted} / ${fa.raiseObserved}` : '–'} |`); }
  p();
  p('| Vergleich | Differenz BB/100 | 95-%-KI über Tische | Urteil | 95-%-KI über Besetzungen | Urteil | je Besetzung |');
  p('|---|---|---|---|---|---|---|');
  for (const [k, v] of Object.entries(t4.paired)) if (v) p(`| ${k} | ${f1(v.diffBb100)} | ${ci(v.ci95)} | ${v.verdict} | ${v.lineupCluster ? ci(v.lineupCluster.ci95) : '–'} | ${v.lineupCluster ? v.lineupCluster.verdict : '–'} | ${v.byLineup.map(f1).join(' / ')} |`);
  p();
  const C = t4.criteria;
  const pk = (x) => (x && !x.missing ? `${f1(x.diff)} ${ci(x.ci95)} – ${x.verdict}${x.lineupCluster ? `; Besetzungen ${ci(x.lineupCluster.ci95)} ${x.lineupCluster.verdict}` : ''}` : 'nicht berechenbar');
  p('| Nr. | Kriterium | Ergebnis |');
  p('|---|---|---|');
  p(`| T1 | keine ungültigen Entscheidungen, Aktionsversuche, Chip-Fehler | ${C.T1.passed ? '✅ bestanden' : '❌ nicht bestanden'} |`);
  p(`| T2 | Entscheidungszeit p95 ≤ 2.000 ms | ${C.T2.passed ? '✅ bestanden' : '❌ nicht bestanden'} (${Object.entries(C.T2.p95).map(([k, v]) => `${k} ${v} ms`).join(', ')}) |`);
  p(`| T3 | ${C.T3.comparison} (Übernahmeregel) | ${pk(C.T3)} ⇒ ${C.T3.decision} |`);
  p(`| T4 | ${C.T4.comparison} | ${pk(C.T4)} |`);
  p(`| T5 | ${C.T5.comparison} | ${pk(C.T5)} |`);
  p(`| T6 | ${C.T6.comparison} | ${pk(C.T6)} |`);
  p(`| T7 | ${C.T7.comparison}; pai-031 − tag | ${pk(C.T7)}; ${pk(C.T7.alsoCandidate)} |`);
  p(`| T8 | Fold-Kalibrierung ${C.T8.variant}: \\|vorhergesagt − beobachtet\\| ≤ 0,05 | ${C.T8.meanPredicted} gegen ${C.T8.observed} (Lücke ${C.T8.gap}) ⇒ ${C.T8.calibrated ? '✅ kalibriert' : '❌ nicht kalibriert'}; Brier ${C.T8.brier}, ECE ${C.T8.ece} |`);
  p();
  p(`**Standard nach Regel T3:** \`${t4.standard.variant}\`.`);
  p();
}
writeFileSync(new URL('../docs/STRATEGIE_BERICHT_0.3.tabellen.md', import.meta.url), L.join('\n') + '\n');
console.log('docs/STRATEGIE_BERICHT_0.3.tabellen.md geschrieben');
