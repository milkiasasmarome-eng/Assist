// Ursachenanalyse 0.4.0 (Arbeitspaket 2): Woraus bestehen die Raises der Simulationsgegner gegen einen eigenen Postflop-Bet?
// Das Re-Raise-Modell der Engine 0.3.0 nimmt an, dass genau der stärkste Anteil r der Range raist (reine Value-Range). Dieses
// Werkzeug spielt Entwicklungstische (Held = Simulator-Referenzbot, keine PAI-Entscheidung) und ordnet jede Hand, mit der ein
// Gegner auf einen Bet des Helden raist, nach der Handklassifikation des Simulators ein (stark/mittel/Draw/schwach) und nach
// ihrem Rang in der Verteidigungsrange (Anteil der Gegnerhände, die die Hand schlägt, auf demselben Board).
// Aufruf: node tools/analysis/raise-composition-04.js [Hände je Tisch=2000] [Tische=6] → tests/results/v04/raise-composition.json
import { writeFileSync, mkdirSync } from 'node:fs';
import { generate } from '../../src/sim/generate.js';
import { POOLS03 } from '../pools-0.3.js';
import { handFeatures } from '../../src/math/board.js';
import { CATEGORY, evaluate } from '../../src/math/evaluator.js';
import { parseCards } from '../../src/core/cards.js';

const H = Number(process.argv[2] || 2000), T = Number(process.argv[3] || 6);
const cls = (hole, board) => {
  const f = handFeatures(hole, board, { legacyBoardStraights: true });
  if (f.category >= CATEGORY.STRAIGHT || f.pairType === 'set' || (f.category >= CATEGORY.TWO_PAIR && f.pairType !== 'none')) return 'stark';
  if (f.pairType === 'overpair' || f.pairType === 'top-pair') return 'mittel';
  if (f.flushDraw || f.straightDraw === 'open-ended') return 'Draw';
  return 'schwach';
};
const counts = { raise: { stark: 0, mittel: 0, Draw: 0, schwach: 0 }, call: { stark: 0, mittel: 0, Draw: 0, schwach: 0 } };
const pct = { raise: [], call: [] };
let bets = 0, raised = 0;
for (let t = 0; t < T; t++) {
  const seed = `dev03-${t}`;
  const players = [{ id: 'hero', type: 'tag' }, ...POOLS03.dev03(t)];
  generate({ seed, players, hands: H, fixedTable: players.map((p) => p.id), onHand: (h) => {
    const heroSeat = h.seats.find((s) => s.player === 'hero').seat;
    const board = parseCards(h.board || '');
    for (let i = 0; i < h.actions.length; i++) {
      const a = h.actions[i];
      if (a.st < 1 || a.seat !== heroSeat || !(a.type === 'bet' || a.type === 'raise')) continue;
      bets++;
      const b = board.slice(0, a.st + 2);
      const seen = new Set();
      for (let k = i + 1; k < h.actions.length; k++) {
        const x = h.actions[k];
        if (x.st !== a.st || x.seat === heroSeat) break;
        if (seen.has(x.seat) || x.type === 'fold') { seen.add(x.seat); continue; }
        seen.add(x.seat);
        const hole = parseCards(h.oracle.holes[x.seat]);
        const kind = x.type === 'raise' ? 'raise' : x.type === 'call' ? 'call' : null;
        if (!kind) continue;
        if (kind === 'raise') raised++;
        counts[kind][cls(hole, b)]++;
        // Rang der Hand unter allen möglichen Gegnerhänden auf diesem Board (ohne bekannte Karten des Helden und des Boards)
        const dead = new Set([...b, ...parseCards(h.oracle.holes[heroSeat])].map(String));
        const mine = evaluate([...hole, ...b]);
        let worse = 0, n = 0;
        const deck = [];
        for (let c = 0; c < 52; c++) if (!dead.has(String(c))) deck.push(c);
        for (let p = 0; p < deck.length; p++) for (let q = p + 1; q < deck.length; q++) { const s = evaluate([deck[p], deck[q], ...b]); n++; if (s < mine) worse++; }
        pct[kind].push(worse / n);
      }
    }
  } });
}
const q = (xs, p) => { const s = [...xs].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : null; };
const share = (o) => { const n = Object.values(o).reduce((x, y) => x + y, 0); return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, n ? +(v / n).toFixed(4) : null])); };
const out = { tool: 'tools/analysis/raise-composition-04.js', date: new Date().toISOString(), pool: 'dev03', tables: T, hands: H, heroBets: bets, villainRaises: raised,
  raiseClasses: share(counts.raise), callClasses: share(counts.call), counts,
  raiseStrengthRank: { median: q(pct.raise, 0.5), p10: q(pct.raise, 0.1), p25: q(pct.raise, 0.25), shareBelow70: +(pct.raise.filter((x) => x < 0.7).length / Math.max(1, pct.raise.length)).toFixed(4) },
  callStrengthRank: { median: q(pct.call, 0.5), p10: q(pct.call, 0.1), p25: q(pct.call, 0.25) },
  note: 'Rang = Anteil aller möglichen Gegnerhände auf dem Board, die die Hand schlägt (1 = stärkste). Das Re-Raise-Modell 0.3.0 unterstellt Raises nur aus dem stärksten Anteil r der Range.' };
mkdirSync('tests/results/v04', { recursive: true });
writeFileSync('tests/results/v04/raise-composition.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
