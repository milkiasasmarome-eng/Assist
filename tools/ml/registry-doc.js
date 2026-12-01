// Erzeugt docs/MODELLREGISTER.md ausschließlich aus models/registry.json (keine handgeschriebenen Zahlen).
// Aufruf: node tools/ml/registry-doc.js
import { readFileSync, writeFileSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url);
const R = JSON.parse(readFileSync(new URL('models/registry.json', ROOT), 'utf8'));
const f = (x) => (typeof x === 'number' ? x.toFixed(4) : x && typeof x.logLoss === 'number' ? x.logLoss.toFixed(4) : '–');
const L = [];
const p = (s = '') => L.push(s);
p('# Modellregister (Modul F)');
p();
p(`Erzeugt von \`tools/ml/registry-doc.js\` aus \`models/registry.json\` (Stand ${R.updated}). Aktiv: **${R.active}**. Verlauf aktiver Modelle: ${R.activeHistory.join(' → ')}.`);
p();
p('Log Loss je Datensatz (Abschlusslauf Modul F 0.3.0, Seed `ml-v03-1`): `bekannt` = neue Spieler der Trainingstypen, `unbekannt` = Strategien außerhalb des Trainings (0.2.0-Gruppe), `Wechsel` = Strategiewechsel, `calib` = Gruppe für die Temperatur-Kalibrierung, `neu` = **neue Gegnerfamilien** (nur berichtet, nie für Auswahl oder Kalibrierung genutzt).');
p();
p('| Version | Modell | Status | bekannt | unbekannt | Wechsel | calib | neu | Übernahmeprüfung (gegen) | Prüfsumme Gewichte |');
p('|---|---|---|---|---|---|---|---|---|---|');
for (const e of R.entries) {
  const m = e.metrics || {};
  const acc = e.acceptance ? `${e.acceptance.passed ? 'bestanden' : 'nicht bestanden'} (${e.acceptance.reference})` : '– (Basis)';
  p(`| ${e.id} | ${e.label} | ${e.status} | ${f(m.testKnown)} | ${f(m.testUnseen)} | ${f(m.testShift)} | ${f(m.calib)} | ${f(m.testNew)} | ${acc} | ${e.weightsStored ? String(e.checksum).slice(0, 12) : 'keine Gewichte'} |`);
}
p();
p('Nicht bestandene Prüfungen je Kandidat (vorab festgelegte Kriterien `tools/ml/criteria.js`, Kriterienversion 1):');
p();
for (const e of R.entries.filter((x) => x.acceptance && !x.acceptance.passed)) {
  const bad = e.acceptance.checks.filter((c) => !c.ok).map((c) => `${c.name}: ${typeof c.value === 'number' ? c.value.toFixed(4) : c.value} (Grenze ${c.limit})`);
  p(`- ${e.id} gegen ${e.acceptance.reference}: ${bad.join('; ')}`);
}
p();
p('Regeln: Ein Modell ersetzt das aktive nur, wenn es die vorab festgelegten Kriterien gegen das jeweils aktive Modell erfüllt; Rücksetzung über das Register (`ModelRegistry`, Verlauf `activeHistory`). Das System arbeitet ohne neuronales Netz und ohne trainiertes Modell (Bayes-Rückfall). Einzelheiten: `docs/module/F_Machine_Learning.md`, `tests/results/ml-v03/NEUE_GEGNER.md`.');
p();
p('## Verwendung in Strategie und Coach');
p();
p('Die Strategie-Engine nutzt das aktive Modell nur als Fold-Schätzung mit Unsicherheitsband innerhalb der Robustheitsregel; die Vorhersagen werden mit dem validierten Kalibrator `adaptiveMl` korrigiert (`docs/KALIBRIERUNG_BERICHT_0.3.md`). Ob die ML-Schätzung im Standard 0.3.0 bleibt, entscheidet das präregistrierte Kriterium K8 auf `test3` (`docs/STRATEGIE_VALIDIERUNG_0.3.md`, Ergebnis in `docs/STRATEGIE_BERICHT_0.3.md`).');
writeFileSync(new URL('docs/MODELLREGISTER.md', ROOT), L.join('\n') + '\n');
console.log('docs/MODELLREGISTER.md geschrieben');
