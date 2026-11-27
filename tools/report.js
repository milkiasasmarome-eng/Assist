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
const ms = J('memory-scenarios.json');
p('## 5. Gegnergedächtnis über die Zeit (`tools/memory-scenarios.js`)');
p();
if (ms) {
  p(`${ms.passed}/${ms.total} bestanden, ${ms.date}.`);
  p();
  p('| Szenario | Kriterium (vorab festgelegt) | Ergebnis | Messwerte |');
  p('|---|---|---|---|');
  for (const [k, v] of Object.entries(ms.results)) { const { passed, ...rest } = v; p(`| ${k} | ${ms.criteria[k]} | ${mark(passed)} | ${JSON.stringify(rest).replace(/\|/g, '/').slice(0, 400)} |`); }
} else p('Nicht ausgeführt.');
p();
p('## 6. Skalierung (`tools/scale-test.js`)');
p();
const scales = [30000, 100000, 1000000].map((n) => J(`scale-${n}.json`)).filter(Boolean);
if (scales.length) {
  p('| Hände | Spieler | Erzeugung s | Import s | Hände/s | Profile | Profilabruf ms (Median/p95) | Prüfung | DB MB | JSON Lines gzip (2.000 Hände) | Spitzen-RSS MB | Ergebnis |');
  p('|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of scales) p(`| ${r.n} | ${r.players} | ${r.generateSeconds} | ${r.ingestSeconds} | ${r.ingestHandsPerSecond} | ${r.profilesStored} | ${r.profileMs ? `${r.profileMs.median} / ${r.profileMs.p95}` : '–'} | ${r.verify ? `${r.verify.full ? 'vollständig' : 'Prüfsummen/Gültigkeit'} ${r.verify.ok ? 'ok' : 'FEHLER'} (${r.verify.seconds} s)` : '–'} | ${r.dbMB} | ${r.jsonl ? `${r.jsonl.rawMB} → ${r.jsonl.gzipMB} MB (×${r.jsonl.ratio})` : '–'} | ${r.peakRssMB} | ${mark(r.passed)}${r.error ? ` ${r.error.split('\n')[0]}` : ''} |`);
} else p('Nicht ausgeführt.');
p();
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
p('## 8. Modul F (Machine Learning) und Modul B (Computer Vision, offline)');
p();
const ml = J('ml/compare.json');
p(ml ? `Modul F: Abschlusslauf ${ml.date}, Modus ${ml.mode}, aktives Modell laut Register: siehe \`docs/MODELLREGISTER.md\`; vollständiger Bericht \`tests/results/ml/REPORT.md\`.` : 'Modul F: nicht ausgeführt.');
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
