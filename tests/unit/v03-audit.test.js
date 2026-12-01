// Audit 0.3.0 (Arbeitspaket 2): Regressionstests zur statistischen Auswertung von R2c (PAI 0.2.0).
// Befund: R2c wurde mit Batch Means über 400 Blöcke à 250 Hände ausgewertet; Abhängigkeiten zwischen Tischen
// (nur 10 Tische, 2 Besetzungen) bleiben dabei unberücksichtigt. Maßgeblich ab 0.3.0: Intervall über Tische (t-Verteilung).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { studentTQuantile, tInterval } from '../../src/math/statistics.js';

const R = (f) => JSON.parse(readFileSync(new URL(`../results/${f}`, import.meta.url), 'utf8'));

test('V3-A1 t-Quantil exakt (Vergleich mit scipy.stats.t.ppf)', () => {
  // Referenzwerte: python3 -c "from scipy import stats; print(stats.t.ppf(p, df))"
  const ref = [[0.975, 9, 2.262157162798205], [0.975, 39, 2.022690920036761], [0.975, 7, 2.364624251592784],
    [0.975, 1, 12.706204736174694], [0.995, 4, 4.604094871349992], [0.9, 100, 1.290074761346516], [0.975, 2, 4.302652729749462]];
  for (const [p, df, q] of ref) assert.ok(Math.abs(studentTQuantile(p, df) - q) < 1e-9 * q, `p=${p} df=${df}: ${studentTQuantile(p, df)} statt ${q}`);
  assert.throws(() => studentTQuantile(0.4, 5), RangeError);
  assert.throws(() => tInterval([1]), RangeError);
});

test('V3-A2 Cluster-Intervall über Tische aus den R2c-Rohwerten = Ergebnis des Prüfskripts (scipy)', () => {
  const audit = R('audit/r2c-stats.json').pairs;
  const raw = { ...R('strategy/R2c-a.raw.json'), ...R('strategy/R2c-b.raw.json'), ...R('strategy/R2c-c.raw.json') };
  const TABLES = 10, HANDS = 10000;
  for (const [name, a] of Object.entries(audit)) {
    const [x, y] = name.split(' − ');
    const d = raw[x].map((v, i) => v - raw[y][i]);
    const tm = [...Array(TABLES)].map((_, t) => d.slice(t * HANDS, (t + 1) * HANDS).reduce((s, v) => s + v, 0) / HANDS * 100);
    const ci = tInterval(tm).ci95;
    assert.ok(Math.abs(ci[0] - a.cluster_tables.ci95_t9[0]) < 1e-6 && Math.abs(ci[1] - a.cluster_tables.ci95_t9[1]) < 1e-6, `${name}: ${ci} statt ${a.cluster_tables.ci95_t9}`);
  }
});

test('V3-A3 Audit-Befund reproduzierbar: Robustheitskosten (K5 in 0.2.0) nur mit Batch Means signifikant, über Tische nicht', () => {
  const a = R('audit/r2c-stats.json').pairs['pai-robust − pai-adaptive'];
  assert.ok(a.reported_batch250.ci95[1] < 0, 'Batch Means: obere Grenze < 0 (in 0.2.0 berichtet „kostet“)');
  assert.ok(a.cluster_tables.ci95_t9[0] < 0 && a.cluster_tables.ci95_t9[1] > 0, 'über Tische: Intervall enthält 0');
  // Die übrigen Hauptaussagen von R2c bleiben auch über Tische bestehen.
  for (const k of ['pai-robust − tag', 'pai-robust − pai-base', 'pai-robust-ml − pai-robust', 'pai-robust − pai-010', 'pai-adaptive − pai-base']) {
    assert.ok(R('audit/r2c-stats.json').pairs[k].cluster_tables.ci95_t9[0] > 0, k);
  }
});
