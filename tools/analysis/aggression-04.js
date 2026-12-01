// Ursachenanalyse 0.4.0: Aktionshäufigkeit des Helden je Straße für mehrere Varianten auf denselben Entwicklungstischen
// (Duplicate-Seeds). Aufruf: node tools/analysis/aggression-04.js <hände> <tische> <variante>... → tests/results/v04/aggression.json
import { writeFileSync, existsSync, readFileSync } from 'node:fs';
import { generate } from '../../src/sim/generate.js';
import { POOLS03 } from '../pools-0.3.js';
import { buildVariant } from '../variant-spec.js';

const [H, T, ...variants] = process.argv.slice(2);
const file = 'tests/results/v04/aggression.json';
const out = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { tool: 'tools/analysis/aggression-04.js', pool: 'dev03', results: {} };
for (const variant of variants) {
  const c = {}; let net = 0, hands = 0;
  for (let t = 0; t < Number(T); t++) {
    const seed = `dev03-${t}`;
    const { agent } = await buildVariant(variant, { seed, samples: 600 });
    const players = [{ id: 'hero', agent: () => agent }, ...POOLS03.dev03(t)];
    generate({ seed, players, hands: Number(H), fixedTable: players.map((p) => p.id), onHand: (h) => { hands++; const s = h.seats.find((x) => x.player === 'hero'); net += (h.net?.[s.seat] ?? 0); } });
    for (const d of agent.log) { const k = ['pre', 'flop', 'turn', 'river'][d.street]; c[k] ||= {}; const a = d.action === 'bet' || d.action === 'raise' ? 'aggressiv' : d.action; c[k][a] = (c[k][a] || 0) + 1; }
  }
  const share = Object.fromEntries(Object.entries(c).map(([k, o]) => { const n = Object.values(o).reduce((x, y) => x + y, 0); return [k, { n, ...Object.fromEntries(Object.entries(o).map(([a, v]) => [a, +(v / n).toFixed(3)])) }]; }));
  out.results[variant] = { hands: Number(H) * Number(T), byStreet: share };
  console.log(variant, JSON.stringify(share));
}
out.date = new Date().toISOString();
writeFileSync(file, JSON.stringify(out, null, 1));
