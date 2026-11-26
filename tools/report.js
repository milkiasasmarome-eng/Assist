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
writeFileSync(new URL('../docs/TESTPROTOKOLL.md', import.meta.url), lines.join('\n'));
console.log(`docs/TESTPROTOKOLL.md geschrieben (${tests.length} Unit-Tests, ${ref ? ref.checks.length : 0} Referenzprüfungen, ${Object.keys(long).length} Langläufer).`);
