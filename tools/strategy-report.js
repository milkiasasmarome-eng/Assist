// Erzeugt docs/STRATEGIE_BERICHT.md aus den Ergebnisdateien der strategischen Validierung und bewertet die vorab
// festgelegten Kriterien K1–K9 (docs/STRATEGIE_VALIDIERUNG.md) maschinell – keine handgeschriebenen Zahlen.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const R = (f) => new URL(`../tests/results/strategy/${f}`, import.meta.url);
const runs = [
  ['R1', 'R1.json', 'test', '0.2.0', 'vor dem Nachtrag; Test-Pool nicht vollständig unabhängig (V-M1)'],
  ['R1b', 'R1b.json', 'test', '0.2.1', 'Vergleich mit R1; Test-Pool nicht vollständig unabhängig'],
  ['R1c', 'R1c.json', 'test2', '0.2.1', 'primärer Nachweis (Nachtrag 1)'],
  ['R2c', 'R2c.json', 'test2', '0.2.1', 'primärer Nachweis mit 100.000 Händen je Variante'],
].filter(([, f]) => existsSync(R(f))).map(([id, f, pool, engine, note]) => ({ id, pool, engine, note, r: JSON.parse(readFileSync(R(f), 'utf8')) }));
// fehlende gepaarte Vergleiche (K5, K7 in R1) aus den Rohwerten mit derselben Methode wie strategy-eval nachrechnen
import { normalQuantile } from '../src/math/statistics.js';
function pairedFromRaw(a, b, BLOCK) {
  const n = Math.min(a.length, b.length), d = [];
  for (let i = 0; i + BLOCK <= n; i += BLOCK) { let s = 0; for (let j = i; j < i + BLOCK; j++) s += a[j] - b[j]; d.push(s / BLOCK); }
  const m = d.reduce((x, y) => x + y, 0) / d.length;
  const sd = Math.sqrt(d.reduce((x, y) => x + (y - m) ** 2, 0) / Math.max(1, d.length - 1));
  const z = normalQuantile(0.975), se = sd / Math.sqrt(d.length);
  return { blocks: d.length, diffBb100: m * 100, ci95: [(m - z * se) * 100, (m + z * se) * 100], nachgerechnet: true };
}
for (const x of runs) {
  const rawF = R(x.r === null ? '' : `${x.id}.raw.json`);
  if (!existsSync(rawF)) continue;
  const raw = JSON.parse(readFileSync(rawF, 'utf8'));
  for (const [a, b] of [['pai-robust', 'pai-adaptive'], ['pai-robust', 'pai-010']]) if (!x.r.paired[`${a} − ${b}`] && raw[a] && raw[b]) x.r.paired[`${a} − ${b}`] = pairedFromRaw(raw[a], raw[b], x.r.block);
}
const f1 = (x) => (x == null || !Number.isFinite(x) ? '–' : x.toFixed(1).replace('.', ','));
const ci = (c) => `[${f1(c[0])}; ${f1(c[1])}]`;
const verdict = (p, pos, neg, mid) => (!p ? 'nicht gemessen' : p.ci95[0] > 0 ? pos : p.ci95[1] < 0 ? neg : mid);
const pair = (r, a, b) => r.paired[`${a} − ${b}`] || null;
const PAI = (r) => Object.keys(r.variants).filter((k) => k.startsWith('pai-'));
const L = [];
const p = (s = '') => L.push(s);
p('# Strategische Validierung – Ergebnisbericht');
p();
p(`Erzeugt von \`tools/strategy-report.js\` am ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC aus \`tests/results/strategy/\`. Kriterien und Laufplan: [STRATEGIE_VALIDIERUNG.md](STRATEGIE_VALIDIERUNG.md) (vorab festgelegt, Nachtrag 1 nach Prüfrunde 3). Alle Gegner sind Simulator-Bots; die Ergebnisse sagen nichts über Spiel gegen Menschen aus. Der Bericht „Prüfrunde 3“ beschreibt die Korrekturen zwischen Engine 0.2.0 und 0.2.1.`);
p();
p('Nicht ausgeführt: R3 (1.000.000 Hände je Variante; geschätzt > 15 h Rechenzeit). Abgebrochen: R2 mit Engine 0.2.0 nach den Befunden der Prüfrunde 3 (Teilausgaben in `R2*-abgebrochen.log`).');
p();
p('## Kriterien je Lauf');
p();
p('| Kriterium | ' + runs.map((x) => `${x.id} (${x.pool}, Engine ${x.engine}, ${x.r.tables}×${x.r.handsPerTable})`).join(' | ') + ' |');
p('|---|' + runs.map(() => '---').join('|') + '|');
const row = (name, fn) => p(`| ${name} | ${runs.map((x) => fn(x.r)).join(' | ')} |`);
row('K1 ungültig / unzulässig / Chip-Fehler = 0', (r) => { const bad = PAI(r).filter((k) => { const t = r.variants[k].technical; return t.invalidDecisions || t.illegalActionAttempts || t.chipErrors; }); return bad.length ? `❌ ${bad.join(', ')}` : '✅ bestanden'; });
row('K2 Entscheidungszeit p95 ≤ 2.000 ms', (r) => { const m = Math.max(...PAI(r).map((k) => (r.variants[k].technical.decisionMs ? r.variants[k].technical.decisionMs.p95 : 0))); return `${m <= 2000 ? '✅' : '❌'} max. p95 ${f1(m)} ms`; });
row('K3 pai-robust − tag', (r) => { const q = pair(r, 'pai-robust', 'tag'); return q ? `${verdict(q, '**besser**', '**schlechter**', 'nicht unterscheidbar')} ${f1(q.diffBb100)} ${ci(q.ci95)}` : 'nicht gemessen'; });
row('K4 pai-robust − pai-base', (r) => { const q = pair(r, 'pai-robust', 'pai-base'); return q ? `${verdict(q, 'nützlich', 'schädlich', 'nicht belegt')} ${f1(q.diffBb100)} ${ci(q.ci95)}` : 'nicht gemessen'; });
row('K5 pai-robust − pai-adaptive', (r) => { const q = pair(r, 'pai-robust', 'pai-adaptive'); return q ? `${verdict(q, 'lohnt', 'kostet', 'nicht belegt')} ${f1(q.diffBb100)} ${ci(q.ci95)}` : 'nicht ausgegeben (R1: aus Rohdaten nachgerechnet siehe PRUEFRUNDE3)'; });
row('K6 pai-robust-ml − pai-robust', (r) => { const q = pair(r, 'pai-robust-ml', 'pai-robust'); return q ? `${q.ci95[0] > 0 ? 'ML wird Standard' : 'ML bleibt optional'} ${f1(q.diffBb100)} ${ci(q.ci95)}` : 'nicht gemessen'; });
row('K7 pai-robust − pai-010', (r) => { const q = pair(r, 'pai-robust', 'pai-010'); return q ? `${verdict(q, 'Verbesserung', 'Verschlechterung', 'nicht belegt')} ${f1(q.diffBb100)} ${ci(q.ci95)}` : 'nicht ausgegeben'; });
row('K8 Fold-Vorhersage (vorhergesagt/beobachtet)', (r) => ['pai-base', 'pai-robust'].map((k) => { const c = r.variants[k] && r.variants[k].foldCalibration; return c ? `${k}: ${c.meanPredicted}/${c.observed} ${Math.abs(c.meanPredicted - c.observed) <= 0.05 ? 'kalibriert' : 'nicht kalibriert'}` : `${k}: –`; }).join('; '));
row('K9 River-Fehlerrate Call/Fold', (r) => PAI(r).filter((k) => r.variants[k].riverCallFold).map((k) => `${k} ${f1(r.variants[k].riverCallFold.errorRate * 100)} % (${r.variants[k].riverCallFold.decisions})`).join('; '));
p();
p('Bewertungsregeln (vorab): K3 „besser“, wenn die untere Grenze des 95-%-KI der gepaarten Differenz > 0 ist, „schlechter“, wenn die obere < 0 ist, sonst „nicht unterscheidbar“; K4–K7 entsprechend; K6: ML wird nur bei unterer Grenze > 0 Standard; K8 „kalibriert“ bei |vorhergesagt − beobachtet| ≤ 0,05. Freigabebedingungen sind nur K1 und K2.');
p();
for (const x of runs) {
  const r = x.r;
  p(`## ${x.id} – Pool \`${x.pool}\`, Engine ${x.engine} (${x.note})`);
  p();
  p(`${r.tables} Tische × ${r.handsPerTable} Hände, ${r.samples} Stichproben je Entscheidung, Blöcke à ${r.block} Hände, ${r.date}.`);
  p();
  p('| Variante | BB/100 | 95-%-KI | SD/Hand | Entscheidungen | angepasst | ms p95 | ML-Modell |');
  p('|---|---|---|---|---|---|---|---|');
  for (const [k, v] of Object.entries(r.variants)) p(`| ${k} | ${f1(v.bb100)} | ${ci(v.ci95)} | ${f1(v.sdPerHand)} | ${v.technical.decisions} | ${v.technical.adaptedDecisions} | ${v.technical.decisionMs ? f1(v.technical.decisionMs.p95) : '–'} | ${v.ml ? `${v.ml.version} (${v.ml.source})` : '–'} |`);
  p();
  p('| Gepaarter Vergleich | Differenz BB/100 | 95-%-KI |');
  p('|---|---|---|');
  for (const [k, v] of Object.entries(r.paired)) p(`| ${k}${v.nachgerechnet ? ' (aus Rohwerten nachgerechnet)' : ''} | ${f1(v.diffBb100)} | ${ci(v.ci95)} |`);
  p();
  const any = Object.values(r.variants).find((v) => v.perTable);
  if (any) {
    p('Je Tisch (BB/100; Tisch-Intervalle mit wenigen Blöcken sind zu schmal, siehe Prüfrunde 3 V-N2):');
    p();
    p(`| Tisch | Gegner | ${Object.keys(r.variants).join(' | ')} |`);
    p(`|---|---|${Object.keys(r.variants).map(() => '---').join('|')}|`);
    for (let i = 0; i < any.perTable.length; i++) p(`| ${any.perTable[i].table} | ${any.perTable[i].opponents} | ${Object.values(r.variants).map((v) => (v.perTable ? f1(v.perTable[i].bb100) : '–')).join(' | ')} |`);
    p();
  }
}
p('## Einordnung');
p();
p('- Die Engine ist ein vereinfachtes Modell (keine Re-Raises der Gegner nach eigenem Bet, spätere Straßen nur über die Equity Realization) und keine gelöste GTO-Strategie.');
p('- Die Basiswerte der Engine liegen nahe an den Standardparametern des Simulators, das ML-Modell wurde auf denselben Grundtypen trainiert; das begünstigt PAI gegenüber dem Referenzbot (Nachtrag 1).');
p('- Ein Vorsprung gegen synthetische Bots ist kein Nachweis für Spielstärke gegen Menschen.');
writeFileSync(new URL('../docs/STRATEGIE_BERICHT.md', import.meta.url), L.join('\n') + '\n');
console.log(`docs/STRATEGIE_BERICHT.md (${runs.map((x) => x.id).join(', ')})`);
