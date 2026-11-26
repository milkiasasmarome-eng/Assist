// Kalibrierung der Bruchpunkt-Schwelle: 99,9-%-Quantil von max 2·LLR unter H0 (stationäre Bernoulli-Folge).
// Aufruf: node tools/calibrate-change.js
import { bernoulliChangePoint } from '../src/math/statistics.js';
import { Rng } from '../src/core/rng.js';
const r = new Rng(2026);
for (const n of [60, 100, 200, 400, 800, 1600, 3000]) {
  const row = [];
  for (const p of [0.05, 0.15, 0.3, 0.5]) {
    const st = [];
    for (let t = 0; t < 4000; t++) { const seq = new Array(n); for (let i = 0; i < n; i++) seq[i] = r.float() < p; const c = bernoulliChangePoint(seq, 30); st.push(c ? c.stat : 0); }
    st.sort((a, b) => a - b);
    row.push(st[Math.floor(0.999 * st.length)].toFixed(1));
  }
  console.log(n, row.join(' '));
}
