// Erzeugt src/math/data/preflop.js: Equity jeder der 169 Startklassen gegen eine zufällige Hand
// (Monte Carlo, 400.000 Durchgänge je Klasse, Seed fest) und daraus die Rangfolge.
import { writeFileSync } from 'node:fs';
import { CLASSES, combosOfClass } from '../src/core/cards.js';
import { equity } from '../src/math/equity.js';
import { Range } from '../src/math/ranges.js';

const SIMS = Number(process.argv[2] || 400000);
const rows = [];
const t0 = Date.now();
for (const [i, cls] of CLASSES.entries()) {
  const [a, b] = combosOfClass(cls)[0];
  const r = equity({ players: [[a, b], Range.all()], method: 'monte-carlo', maxSims: SIMS, minSims: SIMS, precision: 0, maxMs: 1e9, seed: 1000 + i });
  rows.push({ cls, eq: Math.round(r.equity[0] * 1e5) / 1e5, ci: Math.round(r.ci95[0] * 1e5) / 1e5, combos: combosOfClass(cls).length });
}
const ranked = [...rows].sort((x, y) => y.eq - x.eq);
let cum = 0;
for (const r of ranked) { cum += r.combos; r.topPct = Math.round((cum / 1326) * 1e4) / 1e4; }
const out = `// Erzeugt von tools/precompute-preflop.js am ${new Date().toISOString().slice(0, 10)} (${SIMS} Durchgänge je Klasse, Monte Carlo).
// eq = Equity gegen eine zufällige Hand, ci = halbe Breite des 95-%-Intervalls, topPct = kumulierter Anteil bis einschließlich dieser Klasse.
export const PREFLOP_VS_RANDOM = ${JSON.stringify(ranked)};
`;
writeFileSync(new URL('../src/math/data/preflop.js', import.meta.url), out);
console.log(`fertig in ${((Date.now() - t0) / 1000).toFixed(1)} s; Top 5:`, ranked.slice(0, 5).map((r) => r.cls + ' ' + r.eq).join(', '), '| Letzte:', ranked.at(-1).cls, ranked.at(-1).eq);
