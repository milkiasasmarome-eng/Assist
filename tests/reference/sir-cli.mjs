// CLI für die unabhängige Referenzprüfung der Stichprobenziehung (tests/reference/sir_check.py).
// Eingabe (stdin, JSON): { hole, board, ranges: { seat: [[combo, w], ...] }, N, seed, path: 'sample'|'sir' }
// Ausgabe: Randverteilung je Gegner (Kombination → Anteil), Hero-Equity (Anteil am Pot, Gleichstände geteilt), Diagnose.
import { _sampleForTest as sample, _sampleSirForTest as sampleSir } from '../../src/strategy/engine.js';
import { Range } from '../../src/math/ranges.js';
import { parseCards, cardsStr, comboIndex } from '../../src/core/cards.js';
import { Rng } from '../../src/core/rng.js';

const inp = JSON.parse(await new Promise((r) => { let s = ''; process.stdin.on('data', (d) => (s += d)); process.stdin.on('end', () => r(s)); }));
const view = { hole: parseCards(inp.hole), board: parseCards(inp.board) };
const seats = Object.keys(inp.ranges).map(Number);
const ranges = {};
for (const s of seats) {
  const r = new Range();
  for (const [c, w] of inp.ranges[s]) { const [a, b] = parseCards(c); r.w[comboIndex(a, b)] = w; }
  ranges[s] = r;
}
const vill = seats.map((seat) => ({ seat }));
const known = [...view.hole, ...view.board];
const S = inp.path === 'sir' ? sampleSir(view, vill, ranges, inp.N, new Rng(inp.seed), known, 5 - view.board.length) : sample(view, vill, ranges, inp.N, new Rng(inp.seed));
const freq = Object.fromEntries(seats.map((s) => [s, {}]));
let eq = 0;
for (const x of S) {
  x.vh.forEach((c, i) => { const k = cardsStr([Math.max(c.a, c.b), Math.min(c.a, c.b)]); freq[seats[i]][k] = (freq[seats[i]][k] || 0) + 1 / S.length; });
  let best = x.heroScore, cnt = 1, lose = false;
  for (const v of x.vScores) { if (v > best) { lose = true; break; } if (v === best) cnt++; }
  eq += lose ? 0 : 1 / cnt;
}
console.log(JSON.stringify({ freq, equity: eq / S.length, n: S.length, diag: S.diag }));
