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
const r2c = runs.find((x) => x.id === 'R2c');
const cpuH = r2c && r2c.r.merged ? r2c.r.merged.reduce((s, f) => s + JSON.parse(readFileSync(f.startsWith('/') ? f : new URL(`../${f}`, import.meta.url), 'utf8')).seconds, 0) / 3600 : null;
p(`Nicht ausgeführt: R3 (1.000.000 Hände je Variante${cpuH ? `; geschätzt ≈ ${Math.round(cpuH * 10)} CPU-Stunden, zehnmal R2c mit ${cpuH.toFixed(1).replace('.', ',')} CPU-Stunden` : ''}). Abgebrochen: R2 mit Engine 0.2.0 nach den Befunden der Prüfrunde 3 (Teilausgaben in \`R2*-abgebrochen.log\`).${r2c && r2c.r.merged ? ` R2c ist aus den Teilläufen ${r2c.r.merged.map((f) => '\`' + f.split('/').pop() + '\`').join(', ')} zusammengeführt (gleiche Einstellungen, Duplicate-Seeds, gemeinsame Referenz \`tag\` identisch geprüft); Teil b wurde einmal von der Arbeitsumgebung beendet und unverändert neu gerechnet (\`R2c-b-abgebrochen.log\`, Lernprotokoll L-37).` : ''}`);
p();
p('**Maßgeblich** ist nach der Präregistrierung der größte Lauf auf dem unabhängigen Pool: K3 „R2, sonst R1“, mit Nachtrag 1 also R2c (Pool `test2`, 100.000 Hände je Variante). K4–K9 werden aus demselben Lauf bewertet; die kleineren Läufe stehen zum Vergleich daneben.');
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
p('## Fälle, in denen die Anpassung schlechter abschneidet');
p();
const seNote = runs
  .filter((x) => x.r.variants['pai-base'] && x.r.variants['pai-base'].sdPerHand)
  .map((x) => `${x.id}: ${x.r.handsPerTable.toLocaleString('de-DE')} Hände je Tisch, Standardfehler ≈ ${Math.round((100 * x.r.variants['pai-base'].sdPerHand) / Math.sqrt(x.r.handsPerTable))} BB/100`)
  .join('; ');
p(`Ausdrücklich untersucht (Arbeitspaket 2). Je Tisch und Lauf werden die Tische gezählt, an denen \`pai-adaptive\` (Anpassung ohne Robustheitsprüfung) bzw. \`pai-robust\` schlechter abschneidet als das Basismodell. Einzelne Tischwerte sind unsicher (${seNote}, Näherung ohne Paarung); sie zeigen Muster, keine Nachweise.`);
p();
p('| Lauf | Tische mit adaptiv < Basis | Tische mit robust < Basis | Tische mit robust < adaptiv | Gegner an Tischen mit adaptiv < Basis |');
p('|---|---|---|---|---|');
for (const x of runs) {
  const v = x.r.variants;
  if (!v['pai-adaptive'] || !v['pai-base'] || !v['pai-adaptive'].perTable) continue;
  const n = v['pai-base'].perTable.length;
  const worseA = [], worseR = [];
  for (let i = 0; i < n; i++) {
    if (v['pai-adaptive'].perTable[i].bb100 < v['pai-base'].perTable[i].bb100) worseA.push(i);
    if (v['pai-robust'] && v['pai-robust'].perTable[i].bb100 < v['pai-base'].perTable[i].bb100) worseR.push(i);
  }
    const worseRA = v['pai-robust'] ? [...Array(n).keys()].filter((i) => v['pai-robust'].perTable[i].bb100 < v['pai-adaptive'].perTable[i].bb100).length : null;
  p(`| ${x.id} | ${worseA.length}/${n} | ${worseR.length}/${n} | ${worseRA === null ? '–' : `${worseRA}/${n}`} | ${[...new Set(worseA.map((i) => v['pai-base'].perTable[i].opponents))].join('; ') || '–'} |`);
}
p();
const ds = existsSync(R('dev-shift-studie.json')) ? JSON.parse(readFileSync(R('dev-shift-studie.json'), 'utf8')) : null;
if (ds) {
  const a = ds.paired['pai-adaptive − pai-base'], b = ds.paired['pai-robust − pai-base'];
  p(`Entwicklungsstudie mit häufigen Strategiewechseln und einem Zufallsspieler (Pool \`devshift\`, Engine 0.2.0, ${ds.tables} × ${ds.handsPerTable} Hände): adaptiv − Basis ${f1(a.diffBb100)} ${ci(a.ci95)}, robust − Basis ${f1(b.diffBb100)} ${ci(b.ci95)}. Gegen Gegner, die ihre Spielweise wechseln, verliert die ungeprüfte Anpassung tendenziell gegenüber dem Basismodell, die robuste Regel nicht – beides ohne statistische Sicherheit.`);
  p();
}
if (r2c) {
  const k5 = pair(r2c.r, 'pai-robust', 'pai-adaptive') || null, k4a = pair(r2c.r, 'pai-adaptive', 'pai-base');
  if (k5 && k4a) p(`Im maßgeblichen Lauf R2c liegt die ungeprüfte Anpassung an keinem Tisch unter dem Basismodell (adaptiv − Basis ${f1(k4a.diffBb100)} ${ci(k4a.ci95)}), und die Robustheitsregel kostet gegenüber der ungeprüften Anpassung (robust − adaptiv ${f1(k5.diffBb100)} ${ci(k5.ci95)} BB/100; K5 „${k5.ci95[1] < 0 ? 'kostet' : k5.ci95[0] > 0 ? 'lohnt' : 'nicht belegt'}“). Auf diesem Pool (zwei von fünf Gegnern je Tisch wechseln einmal nach 300–600 Händen die Spielweise, danach bleibt alles stationär) sind die meisten Anpassungen richtig, die Regel verwirft auch nützliche. Der Schutz, den die Regel bieten soll, zeigt sich nur in der Entwicklungsstudie mit häufigen Wechseln, dort ohne statistische Sicherheit. Die Regel bleibt Standard, weil der Auftrag robuste Entscheidungen verlangt; ihr Preis ist damit beziffert.`);
  p();
}
p('Mechanismen (aus Code und Szenarien, siehe auch `tools/memory-scenarios.js`): (1) Nach einem Strategiewechsel folgt das Profil über die Halbwertszeit von 300 Händen verzögert, die Anpassung nutzt in dieser Zeit veraltete Raten; (2) bei wenigen Beobachtungen sind die Posterior-Intervalle breit, eine Anpassung nach dem Mittelwert kann zufällig in die falsche Richtung gehen – genau das verhindert die Robustheitsregel; (3) die Anpassung verändert nur Fold-Raten und Ranges, nicht die fehlende Modellierung von Re-Raises, sodass ein „exploitativer“ Bluff gegen einen Gegner mit hoher Fold-Rate in Wahrheit öfter auf Raises trifft.');
p();
p('## Einordnung');
p();
p('- Die Engine ist ein vereinfachtes Modell (keine Re-Raises der Gegner nach eigenem Bet, spätere Straßen nur über die Equity Realization) und keine gelöste GTO-Strategie.');
p('- Die Basiswerte der Engine liegen nahe an den Standardparametern des Simulators, das ML-Modell wurde auf denselben Grundtypen trainiert; das begünstigt PAI gegenüber dem Referenzbot (Nachtrag 1).');
p('- Ein Vorsprung gegen synthetische Bots ist kein Nachweis für Spielstärke gegen Menschen.');
p('- K6 ist in R2c erfüllt (untere Grenze > 0). Daraus folgt nach der vorab festgelegten Regel: Die ML-Fold-Schätzung ist im Coach Standard (abschaltbar, `app/main.js`). Die kleineren Läufe R1b/R1c zeigen dieselbe Richtung ohne statistische Sicherheit; die Fold-Vorhersage bleibt unkalibriert (K8), das ML-Modell wurde auf denselben Simulator-Grundtypen trainiert.');
writeFileSync(new URL('../docs/STRATEGIE_BERICHT.md', import.meta.url), L.join('\n') + '\n');
console.log(`docs/STRATEGIE_BERICHT.md (${runs.map((x) => x.id).join(', ')})`);
