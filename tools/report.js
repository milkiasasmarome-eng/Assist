// Erzeugt docs/TESTPROTOKOLL.md ausschließlich aus den gespeicherten Testergebnissen
// (tests/results/unit.txt, reference.json, long.json) – keine handgeschriebenen Zahlen.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const R = (f) => new URL(`../tests/results/${f}`, import.meta.url);
const unit = existsSync(R('unit.txt')) ? readFileSync(R('unit.txt'), 'utf8') : '';
const ref = existsSync(R('reference.json')) ? JSON.parse(readFileSync(R('reference.json'), 'utf8')) : null;
const long = existsSync(R('long.json')) ? JSON.parse(readFileSync(R('long.json'), 'utf8')) : {};

const lines = [];
const p = (s = '') => lines.push(s);
const mark = (ok) => (ok === true ? '✅ bestanden' : ok === false ? '❌ nicht bestanden' : 'ℹ️ Auswertung');
p('# Testprotokoll');
p();
p(`Erzeugt von \`tools/report.js\` am ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC aus den Ergebnisdateien in \`tests/results/\`. Nicht ausgeführte Tests erscheinen nicht und gelten als nicht geprüft.`);
p();
p('## 1. Unit- und Integrationstests (`npm test`)');
p();
const tests = [...unit.matchAll(/^(✔|✖) (.+?) \(([\d.]+)ms\)$/gm)].map((m) => ({ ok: m[1] === '✔', name: m[2], ms: +m[3] }));
const sum = (re) => { const m = unit.match(re); return m ? m[1] : '?'; };
p(`Ergebnis: **${sum(/ℹ pass (\d+)/)} bestanden, ${sum(/ℹ fail (\d+)/)} fehlgeschlagen** von ${sum(/ℹ tests (\d+)/)} (Dauer ${(+sum(/ℹ duration_ms ([\d.]+)/) / 1000).toFixed(1)} s).`);
p();
// 0.4.0: Ergebnis je Testdatei aus demselben Lauf (tools/test-files-reporter.mjs), falls vorhanden
const uf = existsSync(R('unit-files.json')) ? JSON.parse(readFileSync(R('unit-files.json'), 'utf8')) : null;
if (uf) {
  p(`Je Testdatei (${uf.date}, ${uf.tool}): ${Object.entries(uf.files).map(([f, x]) => `\`${f.replace('tests/unit/', '')}\` ${x.pass}/${x.pass + x.fail}`).join(', ')}.`);
  p();
}
p('| Test | Ergebnis | Dauer |');
p('|---|---|---|');
for (const t of tests) p(`| ${t.name.replace(/\|/g, '/')} | ${t.ok ? '✅' : '❌'} | ${t.ms < 1000 ? `${t.ms.toFixed(0)} ms` : `${(t.ms / 1000).toFixed(1)} s`} |`);
p();
p('## 2. Abgleich mit unabhängigen Referenzen (`npm run test:reference`)');
p();
if (ref) {
  p(`Datum ${ref.date}, Dauer ${ref.seconds} s, Gesamt: ${ref.passed ? '✅ bestanden' : '❌ nicht bestanden'}.`);
  p();
  p('| ID | Prüfung | Ergebnis | Detail |');
  p('|---|---|---|---|');
  for (const c of ref.checks) p(`| ${c.id} | ${c.name} | ${mark(c.passed)} | ${c.detail} |`);
} else p('Nicht ausgeführt.');
p();
p('## 3. Langläufer (`npm run test:long`)');
p();
const names = {
  C2: '7-Karten-Vollenumeration (133.784.560 Hände)', C11: 'Performance Equity', A1: 'Simulator-Invarianten (≥ 100.000 Hände, 6er und 9er mit Ante)',
  D2: 'Kennzahlen gegen Simulator-Wahrheit (20.000 gegen 200.000 Hände)', D11: 'Skalierung: 5.000 Profile, 100.000 Hände (SQLite)',
  E3: 'Strategiewechsel-Erkennung (20 Wechsler, 200 stationär)', E4: 'Automatische Mustersuche (84 Musterspieler, 84 Zufallsspieler)', E6: 'Nullsimulation der Hypothesenprüfung (400 Läufe)', AX: 'Regel-Querprüfung gegen die PokerTrainer-Engine (3.000 Hände)', G1: 'Basismodell vs. adaptives Modell gegen bekannte Wahrheit',
};
for (const [k, r] of Object.entries(long)) {
  p(`### ${k} – ${names[k] || k}`);
  p();
  p(`${mark(r.passed)} · ${r.date} · ${r.env ? `Node ${r.env.node}, ${r.env.platform}, Version ${r.env.version}` : ''} · Laufzeit ${r.wallSeconds} s`);
  p();
  const { env, date, wallSeconds, passed, ...rest } = r;
  p('```json');
  p(JSON.stringify(rest, null, 1).slice(0, 6000));
  p('```');
  p();
}
// ---- 0.2.0: weitere Ergebnisdateien (nur wenn vorhanden; sonst „nicht ausgeführt“)
const J = (f) => (existsSync(R(f)) ? JSON.parse(readFileSync(R(f), 'utf8')) : null);
const f1 = (x, d = 1) => (x == null || !Number.isFinite(x) ? '–' : x.toFixed(d));
p('## 4. Strategische Validierung (präregistriert, `docs/STRATEGIE_VALIDIERUNG.md`)');
p();
p('Laufplan und Kriterien: `docs/STRATEGIE_VALIDIERUNG.md` (mit Nachtrag 1); Bewertung je Kriterium: `docs/STRATEGIE_BERICHT.md`. R2 (Engine 0.2.0) wurde nach Prüfrunde 3 abgebrochen (Teilausgaben `strategy/R2*-abgebrochen.log`); R3 (1.000.000 Hände je Variante) nicht ausgeführt.');
p();
for (const [name, file] of [['R1 (Pool test, Engine 0.2.0, 10 × 1.000 Hände)', 'strategy/R1.json'], ['R1b (Pool test, Engine 0.2.1, 10 × 1.000 Hände)', 'strategy/R1b.json'], ['R1c (Pool test2, Engine 0.2.1, 10 × 1.000 Hände)', 'strategy/R1c.json'], ['R2c (Pool test2, Engine 0.2.1, 10 × 10.000 Hände, aus drei Teilläufen zusammengeführt)', 'strategy/R2c.json']]) {
  const r = J(file);
  p(`### ${name}`);
  p();
  if (!r) { p('Nicht ausgeführt.'); p(); continue; }
  p(`Pool \`${r.pool}\`, ${r.tables} Tische × ${r.handsPerTable} Hände, ${r.samples} Stichproben je Entscheidung, Blöcke à ${r.block} Hände, Datum ${r.date}.`);
  p();
  p('| Variante | BB/100 | 95-%-KI | SD/Hand | Entscheidungen | ungültig | unzulässig | Chip-Fehler | angepasst | ms p95 / max | River-Fehlerrate | Fold-Vorhersage (vorhergesagt / beobachtet, Brier) |');
  p('|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const [k, v] of Object.entries(r.variants)) {
    const t = v.technical, c = v.foldCalibration, rv = v.riverCallFold;
    p(`| ${k} | ${f1(v.bb100)} | [${f1(v.ci95[0])}; ${f1(v.ci95[1])}] | ${f1(v.sdPerHand)} | ${t.decisions} | ${t.invalidDecisions} | ${t.illegalActionAttempts} | ${t.chipErrors} | ${t.adaptedDecisions} | ${t.decisionMs ? `${t.decisionMs.p95} / ${t.decisionMs.max}` : '–'} | ${rv ? `${f1(rv.errorRate * 100)} % (${rv.decisions})` : '–'} | ${c ? `${c.meanPredicted} / ${c.observed}, ${c.brier}` : '–'} |`);
  }
  p();
  p('| Gepaarter Vergleich | Differenz BB/100 | 95-%-KI |');
  p('|---|---|---|');
  for (const [k, v] of Object.entries(r.paired)) p(`| ${k} | ${f1(v.diffBb100)} | [${f1(v.ci95[0])}; ${f1(v.ci95[1])}] |`);
  p();
  const any = Object.values(r.variants).find((v) => v.perTable);
  if (any) {
    p('BB/100 je Tisch:');
    p();
    p(`| Tisch | Gegner | ${Object.keys(r.variants).join(' | ')} |`);
    p(`|---|---|${Object.keys(r.variants).map(() => '---').join('|')}|`);
    for (let i = 0; i < any.perTable.length; i++) p(`| ${any.perTable[i].table} | ${any.perTable[i].opponents} | ${Object.values(r.variants).map((v) => (v.perTable ? f1(v.perTable[i].bb100) : '–')).join(' | ')} |`);
    p();
  }
}
// ---- 0.3.0
const ci = (c) => (c ? `[${f1(c[0])}; ${f1(c[1])}]` : '–');
for (const [title, dir, pre] of [['## 4b. Strategischer Abschlusstest 0.3.0 (Pool `test3`, präregistriert in `docs/STRATEGIE_VALIDIERUNG_0.3.md`)', 'v03/test3', true], ['## 4c. Robustheitsstudie 0.3.0 (Pool `robstudy`, Arbeitspaket 6)', 'v03/robstudy', false], ['## 4d. Bestätigung 0.3.1 (Pool `test4`, präregistriert in `docs/STRATEGIE_VALIDIERUNG_0.3.1.md`)', 'v03/test4', true]]) {
  const e = J(`${dir}/ergebnis.json`);
  p(title);
  p();
  if (!e) { p('Nicht ausgeführt.'); p(); continue; }
  p(`Auswertung \`tools/strategy-compare-03.js\`, ${e.date || ''}. Primär: Intervall über Tische (t); sekundär: über Besetzungen bzw. Kategorien.`);
  p();
  p('| Variante | BB/100 | 95-%-KI (Tische) | schlechtester Tisch | Entscheidungen | ungültig | unzulässig | Chip-Fehler | angepasst | ms Median / p95 | Fold vorhergesagt / beobachtet |');
  p('|---|---|---|---|---|---|---|---|---|---|---|');
  for (const [k, v] of Object.entries(e.variants)) { const t = v.technical; p(`| ${k} | ${f1(v.bb100)} | ${ci(v.ci95)} | ${f1(v.worstTable)} | ${t.decisions} | ${t.invalidDecisions} | ${t.illegalActionAttempts} | ${t.chipErrors} | ${t.adaptedDecisions} | ${t.decisionMs ? `${t.decisionMs.median} / ${t.decisionMs.p95}` : '–'} | ${v.foldAll ? `${v.foldAll.meanPredicted} / ${v.foldAll.observed}` : '–'} |`); }
  p();
  p('| Vergleich | Differenz BB/100 | 95-%-KI Tische | Urteil | 95-%-KI Besetzungen | je Besetzung/Kategorie |');
  p('|---|---|---|---|---|---|');
  for (const [k, v] of Object.entries(e.paired)) if (v) p(`| ${k} | ${f1(v.diffBb100)} | ${ci(v.ci95)} | ${v.verdict} | ${v.lineupCluster ? `${ci(v.lineupCluster.ci95)} ${v.lineupCluster.verdict}` : '–'} | ${v.byLineup.map((x) => f1(x)).join(' / ')} |`);
  p();
  if (pre && e.criteria) {
    p(e.standard.robustRule ? `Standard 0.3.0 nach den Regeln: **${e.standard.variant}** (Regel ${e.standard.robustRule}, ML ${e.standard.ml ? 'an' : 'aus'}).` : `Standard nach Regel T3: **${e.standard.variant}**.`);
    p();
    p('| Kriterium | Ergebnis |');
    p('|---|---|');
    for (const [k, v] of Object.entries(e.criteria)) p(`| ${k} | ${JSON.stringify(v).replace(/\|/g, '/').slice(0, 500)} |`);
    p();
  }
}
const ms = J('memory-scenarios.json');
p('## 5. Gegnergedächtnis über die Zeit (`tools/memory-scenarios.js`)');
p();
if (ms && ms.definition030) {
  p(`Lauf ${ms.date}, Version ${ms.version}. Definitionen 0.3.0 (\`docs/GEDAECHTNIS_KRITERIEN_0.3.md\`): ${ms.definition030.passed}/${ms.definition030.total}; Definitionen 0.2.0: ${ms.definition020.passed}/${ms.definition020.total}.`);
  p();
  for (const [lab, D] of [['0.3.0', ms.definition030], ['0.2.0', ms.definition020]]) {
    p(`| Szenario (${lab}) | Kriterium (vorab festgelegt) | Ergebnis | Messwerte |`);
    p('|---|---|---|---|');
    for (const [k, v] of Object.entries(D.results)) { const { passed, ...rest } = v; p(`| ${k} | ${D.criteria[k] || ''} | ${passed === null || passed === undefined ? 'beschreibend' : mark(passed)} | ${JSON.stringify(rest).replace(/\|/g, '/').slice(0, 400)} |`); }
    p();
  }
} else p('Nicht ausgeführt.');
p();
p('## 6. Skalierung (`tools/scale-test.js`)');
p();
for (const [lab, pref] of [['0.3.0 (SQLite-Layout 2)', 'v03/scale/'], ['0.2.0 (Layout 1, zum Vergleich)', '']]) {
  const scales = [30000, 100000, 1000000].map((n) => J(`${pref}scale-${n}.json`)).filter(Boolean);
  p(`**${lab}**`);
  p();
  if (!scales.length) { p('Nicht ausgeführt.'); p(); continue; }
  p('| Hände | Spieler | Import s | Hände/s | Profile | Profilabruf ms (Median/p95) | Handverlauf ms (Median) | Prüfung | Stichprobe | DB MB | Spitzen-RSS MB | Ergebnis |');
  p('|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of scales) p(`| ${r.n} | ${r.players} | ${r.ingestSeconds} | ${r.ingestHandsPerSecond} | ${r.profilesStored} | ${r.profileMs ? `${r.profileMs.median} / ${r.profileMs.p95}` : '–'} | ${r.handHistoryMs ? r.handHistoryMs.median : '–'} | ${r.verify ? `${r.verify.full ? 'vollständig' : 'Prüfsummen/Gültigkeit'} ${r.verify.ok ? 'ok' : 'FEHLER'} (${r.verify.seconds} s)` : '–'} | ${r.verifySample ? `${r.verifySample.sampled}/${r.verifySample.of} ${r.verifySample.ok ? 'ok' : 'FEHLER'}` : '–'} | ${r.dbMB} | ${r.peakRssMB} | ${mark(r.passed)} |`);
  p();
}
p('## 7. Oberflächentest (`npm run test:e2e`)');
p();
const e2e = J('e2e.json');
if (e2e) {
  p(`${e2e.passed}/${e2e.total} bestanden, ${e2e.date}.`);
  p();
  p('| Prüfung | Ergebnis | Detail |');
  p('|---|---|---|');
  for (const c of e2e.checks) p(`| ${c.name} | ${c.ok ? '✅' : '❌'} | ${String(c.info || '').replace(/\|/g, '/').slice(0, 160)} |`);
} else p('Nicht ausgeführt.');
p();
// 0.4.0 (Arbeitspaket 14): Barrierefreiheit (axe-core) und Logik der Sprachausgabe; offene manuelle Prüfungen nie als bestanden
const ax = J('a11y.json');
p('## 7a. Barrierefreiheit und Sprachausgabe (`npm run test:a11y`)');
p();
if (ax) {
  const s = ax.summary;
  p(`${ax.date}, ${ax.tool}, Regeln ${ax.tags.join(', ')}: ${s.scans} Prüfungen, ${s.scansWithViolations} mit Verstößen, ${s.violations} Verstöße (${s.nodes} Elemente).`);
  p();
  if (s.rules.length) { p('| Regel | Schwere | Prüfungen | Elemente |'); p('|---|---|---|---|'); for (const r of s.rules) p(`| ${r.id} | ${r.impact} | ${r.scans} | ${r.nodes} |`); p(); }
  for (const e of s.needsReview || []) p(`- Manuell zu prüfen (nicht bestanden, nicht durchgefallen): ${e.id} in ${e.scans} Prüfungen, ${e.nodes} Elemente.`);
  p();
  p(`Sprachausgabe (Logik, Ersatzobjekt ohne Audio): ${ax.speech.passed}/${ax.speech.total} bestanden.`);
  p();
  p('| Prüfung | Ergebnis | Detail |');
  p('|---|---|---|');
  for (const c of ax.speech.checks) p(`| ${c.name} | ${c.ok ? '✅' : '❌'} | ${String(c.info || '').replace(/\|/g, '/').slice(0, 160)} |`);
  p();
  for (const o of ax.open || []) p(`- Offen: ${o}`);
} else p('Nicht ausgeführt.');
p();
const ei = J('e2e-integration.json');
p('## 7b. Gemeinsamer End-to-End-Test PokerTrainer ↔ PAI (`tests/e2e-integration.mjs`)');
p();
if (ei) {
  p(`${ei.passed}/${ei.total} bestanden, ${ei.date}${ei.trainer ? `, Trainer ${JSON.stringify(ei.trainer).slice(0, 120)}` : ''}.`);
  p();
  p('| Prüfung | Ergebnis | Detail |');
  p('|---|---|---|');
  for (const c of ei.checks) p(`| ${c.name} | ${c.ok ? '✅' : '❌'} | ${String(c.info || '').replace(/\|/g, '/').slice(0, 160)} |`);
} else p('Nicht ausgeführt.');
p();
const bv = J('benchmark/referenz-v1.verify.json');
p('## 7c. Referenzdatensatz für System C (`tools/benchmark-reference.js --verify`)');
p();
p(bv ? `${bv.reproduced ? '✅ reproduziert' : '❌ nicht reproduziert'}: ${bv.records} Datensätze, ungültig ${bv.invalid}, Listen-Prüfsumme \`${String(bv.listHash).slice(0, 16)}…\` (${bv.date}).` : 'Nicht ausgeführt.');
p();
p('## 8. Modul F (Machine Learning) und Modul B (Computer Vision, offline)');
p();
const ml = J('ml/compare.json');
p(ml ? `Modul F 0.2.0: Abschlusslauf ${ml.date}, Modus ${ml.mode}; Bericht \`tests/results/ml/REPORT.md\`.` : 'Modul F 0.2.0: nicht ausgeführt.');
p();
const ml3 = J('ml-v03/compare.json');
p(ml3 ? `Modul F 0.3.0: Lauf ${ml3.date}, Modus ${ml3.mode} (neue Gegnergruppen); aktives Modell laut Register \`docs/MODELLREGISTER.md\`; Bericht \`tests/results/ml-v03/NEUE_GEGNER.md\`.` : 'Modul F 0.3.0: nicht ausgeführt.');
p();
const cal = J('v03/calibration-report.json'), calMl = J('v03/calibration-report-adaptiveMl.json');
if (cal) {
  p('Fold-Kalibrierung 0.3.0 (Bericht `docs/KALIBRIERUNG_BERICHT_0.3.md`):');
  p();
  p('| Modell | Methode | Log Loss roh → kalibriert | obere Grenze ΔLL Tisch×Block / Gegner | übernommen |');
  p('|---|---|---|---|---|');
  for (const [k, m] of Object.entries({ ...cal.models, ...(calMl ? calMl.models : {}) })) p(`| ${k} | ${m.chosen} | ${m.valRaw.logLoss.toFixed(4)} → ${m.valCalibrated.logLoss.toFixed(4)} | ${m.bootstrap.dLogLossCI[1].toFixed(4)} / ${m.bootstrapVillain ? m.bootstrapVillain.dLogLossCI[1].toFixed(4) : '–'} | ${m.accepted ? 'ja' : 'nein'} |`);
}
p();
const vi = J('vision/report.json');
if (vi) {
  p(`Modul B: ${vi.criteria.filter((c) => c.passed).length}/${vi.criteria.length} Kriterien bestanden (${vi.created}); Bericht \`tests/results/vision/REPORT.md\`.`);
  p();
  p('| Kriterium | Beschreibung | Schwelle | Wert | Ergebnis |');
  p('|---|---|---|---|---|');
  for (const c of vi.criteria) p(`| ${c.id} | ${c.text} | ${c.op} ${c.threshold} | ${c.value} | ${mark(c.passed)} |`);
} else p('Modul B: nicht ausgeführt.');
p();
writeFileSync(new URL('../docs/TESTPROTOKOLL.md', import.meta.url), lines.join('\n'));
console.log(`docs/TESTPROTOKOLL.md geschrieben (${tests.length} Unit-Tests, ${ref ? ref.checks.length : 0} Referenzprüfungen, ${Object.keys(long).length} Langläufer).`);
