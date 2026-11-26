// Langläufer: Vollenumeration, Performance, große Simulationen, Datenbanklast.
// Aufruf: node tests/long.js [abschnitt ...]   (ohne Angabe: alle)
// Ergebnis: tests/results/long.json (wird je Abschnitt ergänzt)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { addCard, evalState, categoryOf } from '../src/math/evaluator.js';
import { equity } from '../src/math/equity.js';
import { VERSION } from '../src/core/version.js';

const RESULT = new URL('./results/long.json', import.meta.url);
const all = existsSync(RESULT) ? JSON.parse(readFileSync(RESULT, 'utf8')) : {};
const want = process.argv.slice(2);
const sections = {};
const now = () => performance.now();
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const p95 = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.ceil(0.95 * s.length) - 1)]; };

sections.C2 = () => {
  const expected = [23294460, 58627800, 31433400, 6461620, 6180020, 4047644, 3473184, 224848, 41584];
  const counts = new Array(9).fill(0);
  const s = Array.from({ length: 8 }, () => new Int32Array(8));
  const t0 = now();
  for (let a = 0; a < 52; a++) { addCard(s[1], s[0], a);
    for (let b = a + 1; b < 52; b++) { addCard(s[2], s[1], b);
      for (let c = b + 1; c < 52; c++) { addCard(s[3], s[2], c);
        for (let d = c + 1; d < 52; d++) { addCard(s[4], s[3], d);
          for (let e = d + 1; e < 52; e++) { addCard(s[5], s[4], e);
            for (let f = e + 1; f < 52; f++) { addCard(s[6], s[5], f);
              for (let g = f + 1; g < 52; g++) { addCard(s[7], s[6], g); counts[categoryOf(evalState(s[7]))]++; } } } } } } }
  const ms = now() - t0;
  const total = counts.reduce((x, y) => x + y);
  return { passed: JSON.stringify(counts) === JSON.stringify(expected) && total === 133784560, counts, expected, total, seconds: +(ms / 1000).toFixed(1) };
};

sections.C11 = () => {
  const exact = [], mc = [];
  const cases = [['AhAs', 'KdKc'], ['AhKh', '2c2d'], ['Td9d', '7h7c'], ['AcKd', 'QsJs'], ['5h5d', 'AsKc']];
  for (let r = 0; r < 3; r++) for (const p of cases) { const t = now(); equity({ players: p, method: 'exact' }); exact.push(now() - t); }
  for (let i = 0; i < 40; i++) { const t = now(); equity({ players: ['AhKh', 'random'], method: 'monte-carlo', maxSims: 10000, minSims: 10000, precision: 0, seed: i }); mc.push(now() - t); }
  const mc3 = [];
  for (let i = 0; i < 20; i++) { const t = now(); equity({ players: ['AhKh', 'random', 'random'], method: 'monte-carlo', maxSims: 10000, minSims: 10000, precision: 0, seed: i }); mc3.push(now() - t); }
  const res = {
    exactHUPreflop: { runs: exact.length, medianMs: +median(exact).toFixed(1), p95Ms: +p95(exact).toFixed(1) },
    monteCarlo10k: { runs: mc.length, medianMs: +median(mc).toFixed(1), p95Ms: +p95(mc).toFixed(1) },
    monteCarlo10k3way: { runs: mc3.length, medianMs: +median(mc3).toFixed(1), p95Ms: +p95(mc3).toFixed(1) },
  };
  res.passed = res.exactHUPreflop.medianMs <= 1500 && res.monteCarlo10k.medianMs <= 100;
  return res;
};

export function register(name, fn) { sections[name] = fn; }

const extra = ['./long-data.js'];
for (const m of extra) {
  if (existsSync(new URL(m, import.meta.url))) {
    const mod = await import(m);
    for (const [k, fn] of Object.entries(mod.sections)) sections[k] = fn;
  }
}

const env = { node: process.version, platform: `${process.platform}/${process.arch}`, version: VERSION };
for (const [name, fn] of Object.entries(sections)) {
  if (want.length && !want.includes(name)) continue;
  process.stdout.write(`${name} … `);
  const t = now();
  const r = await fn();
  r.date = new Date().toISOString();
  r.env = env;
  r.wallSeconds = +((now() - t) / 1000).toFixed(1);
  all[name] = r;
  console.log(r.passed === null ? 'Auswertung' : r.passed ? 'bestanden' : 'NICHT bestanden', JSON.stringify(r).slice(0, 400));
  writeFileSync(RESULT, JSON.stringify(all, null, 1));
}
