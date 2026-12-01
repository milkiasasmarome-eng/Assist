// Erzeugt den Kalibrator-Kandidaten 0.3.1 (Strategie-Bericht 0.3.0, Abschnitt 6; Präregistrierung docs/STRATEGIE_VALIDIERUNG_0.3.1.md).
// Inhalt: die auf dev03 angepassten Kalibratoren `base` und `adaptive` aus tests/results/v03/calibration-report.json (unverändert,
// keine Neuanpassung; sie verfehlten in 0.3.0 die Übernahmeregel über den Gegner-Cluster-Bootstrap mit 10 Gegnern) und der
// übernommene Kalibrator `adaptiveMl` aus src/strategy/data/fold-calibration.js. Nur für die Varianten pai-031/pai-031-noml in test4;
// der Coach verwendet weiter activeCalibrator() (0.3.0), bis die präregistrierte Übernahmeregel T3 erfüllt ist.
// Aufruf: node tools/calibration/candidate-031.js
import { readFileSync, writeFileSync } from 'node:fs';
import DATA from '../../src/strategy/data/fold-calibration.js';

const rep = JSON.parse(readFileSync(new URL('../../tests/results/v03/calibration-report.json', import.meta.url), 'utf8'));
const out = {
  adopted: true, status: 'kandidat', version: 'foldcal-0.3.1-kandidat-2026-11-27',
  method: { base: rep.models.base.chosen, adaptive: rep.models.adaptive.chosen, adaptiveMl: DATA.method.adaptiveMl },
  models: { base: rep.models.base.model, adaptive: rep.models.adaptive.model, adaptiveMl: DATA.models.adaptiveMl },
  fittedOn: 'dev03', validatedOn: 'val03 (Log Loss/Brier; Übernahmeregel 0.3.0 für base/adaptive nicht erfüllt)', source: { report: rep.date, active: DATA.version },
};
const file = new URL('../../src/strategy/data/fold-calibration-0.3.1-kandidat.js', import.meta.url);
writeFileSync(file, `// Erzeugt von tools/calibration/candidate-031.js – nicht von Hand ändern. Kandidat, NICHT aktiv (nur Varianten pai-031*).\nexport default ${JSON.stringify(out)};\n`);
console.log('geschrieben:', file.pathname, out.version, Object.keys(out.models).join(', '));
