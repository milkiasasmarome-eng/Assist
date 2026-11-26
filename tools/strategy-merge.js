// Führt Läufe von tools/strategy-eval.js mit gleichem Pool, gleichen Tischen und Händen zusammen (parallel gerechnete
// Varianten) und berechnet die gepaarten Vergleiche aus den Rohwerten neu (identische Methode wie strategy-eval).
// Aufruf: node tools/strategy-merge.js <ausgabe.json> <lauf1.json> <lauf2.json> ...
import { readFileSync, writeFileSync } from 'node:fs';
import { normalQuantile } from '../src/math/statistics.js';
const [outFile, ...inputs] = process.argv.slice(2);
const runs = inputs.map((f) => ({ f, r: JSON.parse(readFileSync(f)), raw: JSON.parse(readFileSync(f.replace(/\.json$/, '') + '.raw.json')) }));
const base = runs[0].r;
for (const { f, r } of runs) if (r.pool !== base.pool || r.tables !== base.tables || r.handsPerTable !== base.handsPerTable || r.samples !== base.samples || r.block !== base.block) throw new Error(`${f}: andere Einstellungen`);
const BLOCK = base.block;
const out = { ...base, merged: inputs, variants: {}, paired: {} };
const raw = {};
for (const { r, raw: rw } of runs) for (const [k, v] of Object.entries(r.variants)) {
  if (raw[k]) { // gleiche Variante in zwei Läufen muss identisch sein (Duplicate-Seeds)
    if (raw[k].length !== rw[k].length || raw[k].some((x, i) => Math.abs(x - rw[k][i]) > 1e-9)) throw new Error(`Variante ${k} unterscheidet sich zwischen den Läufen`);
    continue;
  }
  raw[k] = rw[k]; out.variants[k] = v;
}
function paired(a, b) {
  const n = Math.min(a.length, b.length), d = [];
  for (let i = 0; i + BLOCK <= n; i += BLOCK) { let s = 0; for (let j = i; j < i + BLOCK; j++) s += a[j] - b[j]; d.push(s / BLOCK); }
  const m = d.reduce((x, y) => x + y, 0) / d.length;
  const sd = Math.sqrt(d.reduce((x, y) => x + (y - m) ** 2, 0) / Math.max(1, d.length - 1));
  const z = normalQuantile(0.975), se = sd / Math.sqrt(d.length);
  return { blocks: d.length, diffBb100: m * 100, ci95: [(m - z * se) * 100, (m + z * se) * 100] };
}
const names = Object.keys(raw);
const pairs = [['pai-robust', 'tag'], ['pai-base', 'tag'], ['pai-adaptive', 'tag'], ['pai-010', 'tag'], ['pai-robust-ml', 'tag'],
  ['pai-robust', 'pai-base'], ['pai-adaptive', 'pai-base'], ['pai-robust', 'pai-adaptive'], ['pai-robust-ml', 'pai-robust'], ['pai-robust', 'pai-010']];
for (const [a, b] of pairs) if (names.includes(a) && names.includes(b)) out.paired[`${a} − ${b}`] = paired(raw[a], raw[b]);
writeFileSync(outFile, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out.paired, null, 1));
