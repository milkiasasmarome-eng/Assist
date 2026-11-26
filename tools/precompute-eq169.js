// Erzeugt src/math/data/eq169.js: Heads-up-Preflop-Equity jeder Startklasse gegen jede andere
// (Monte Carlo, 3.000 Durchgänge je Paar, feste Seeds; Klassen-Näherung: Farbinteraktionen gemittelt
// über zufällig gezogene, konfliktfreie Kombinationen beider Klassen).
import { writeFileSync } from 'node:fs';
import { CLASSES, combosOfClass } from '../src/core/cards.js';
import { equity } from '../src/math/equity.js';
import { Range } from '../src/math/ranges.js';
const SIMS = Number(process.argv[2] || 3000);
const n = CLASSES.length;
const eq = new Float64Array(n * n);
const t0 = Date.now();
for (let i = 0; i < n; i++) {
  eq[i * n + i] = 0.5;
  const ri = Range.fromCombos(combosOfClass(CLASSES[i]));
  for (let j = i + 1; j < n; j++) {
    const rj = Range.fromCombos(combosOfClass(CLASSES[j]));
    const r = equity({ players: [ri, rj], method: 'monte-carlo', maxSims: SIMS, minSims: SIMS, precision: 0, maxMs: 1e9, seed: i * 1000 + j });
    eq[i * n + j] = r.equity[0];
    eq[j * n + i] = 1 - r.equity[0];
  }
  if (i % 20 === 0) process.stderr.write(`${i}/${n} ${((Date.now() - t0) / 1000).toFixed(0)} s\n`);
}
const q = [...eq].map((x) => Math.round(x * 10000));
writeFileSync(new URL('../src/math/data/eq169.js', import.meta.url),
  `// Erzeugt von tools/precompute-eq169.js (${SIMS} Monte-Carlo-Durchgänge je Klassenpaar, Standardfehler ≈ ${(0.5 / Math.sqrt(SIMS)).toFixed(3)}).\n` +
  `// EQ169[i*169+j] = Equity der Klasse CLASSES[i] gegen CLASSES[j] in Zehntausendsteln.\n` +
  `export const EQ169 = Int16Array.from(${JSON.stringify(q)});\n`);
console.log(`fertig in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
