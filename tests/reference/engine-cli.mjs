// Brücke für den Python-Referenzabgleich: liest Aufgaben (JSON) von stdin, schreibt Ergebnisse als JSON.
// Aufgaben: {type:"eval", hands:[[c..7],...]} | {type:"equity", players, board, method} | {type:"stats", ...}
import { readFileSync } from 'node:fs';
import { evaluate } from '../../src/math/evaluator.js';
import { equity } from '../../src/math/equity.js';
import { Range } from '../../src/math/ranges.js';
import * as S from '../../src/math/statistics.js';

const input = JSON.parse(readFileSync(process.argv[2] || 0, 'utf8'));
const out = [];
for (const t of input) {
  if (t.type === 'eval') {
    const flat = t.flat, n = t.n;
    const scores = new Array(flat.length / n);
    for (let i = 0; i < scores.length; i++) scores[i] = evaluate(flat.slice(i * n, i * n + n));
    out.push({ scores });
  } else if (t.type === 'equity') {
    const players = t.players.map((p) => (p.startsWith('R:') ? Range.parse(p.slice(2)) : p));
    const r = equity({ players, board: t.board || '', method: t.method || 'exact' });
    out.push({ equity: r.equity, method: r.method, ms: r.ms });
  } else if (t.type === 'stats') {
    out.push({
      betaInc: t.betaInc.map(([x, a, b]) => S.betaInc(x, a, b)),
      betaQ: t.betaQ.map(([p, a, b]) => S.betaQuantile(p, a, b)),
      normQ: t.normQ.map((p) => S.normalQuantile(p)),
      normCdf: t.normCdf.map((x) => S.normalCdf(x)),
      wilson: t.wilson.map(([x, n]) => S.wilson(x, n)),
      binUpper: t.binUpper.map(([x, n, p]) => S.binomialUpper(x, n, p)),
      binLower: t.binLower.map(([x, n, p]) => S.binomialLower(x, n, p)),
    });
  }
}
process.stdout.write(JSON.stringify(out));
