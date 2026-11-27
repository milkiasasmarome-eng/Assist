// Modul J – Sitzung als Benchmark-Datei (pai.benchmark/2, JSON Lines) aus der eigenen Simulation exportieren.
// Entscheidungsteil = Wissen zur Entscheidungszeit (versiegelt); spätere Teile (Aktion, Board, Showdown, Ergebnis und –
// nur in der Simulation – die verdeckten Karten als "oracle") werden nach der Hand angehängt.
// Aufruf: node tools/benchmark-export.js <pool> <hände> <ausgabe.jsonl> [modus]
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { generate } from '../src/sim/generate.js';
import { PaiAgent } from '../src/strategy/agent.js';
import { POOLS } from './strategy-pools.js';
import { decisionTimeFrom, sealDecision, attachLaterKnown, toJsonl, validateRecord } from '../src/benchmark/session.js';

const [pool = 'dev', handsArg = '200', outFile = 'tests/results/tmp/benchmark.jsonl', mode = 'robust'] = process.argv.slice(2);
let pending = [];
const agent = new PaiAgent({ mode, selfId: 'hero', samples: 600, seed: 'bm', onDecision: (view, res, v) => pending.push({ view, res, ts: v.ts }) });
const players = [{ id: 'hero', agent: () => agent }, ...POOLS[pool](0)];
const collected = [];
generate({ seed: `bm-${pool}`, players, hands: Number(handsArg), fixedTable: players.map((p) => p.id),
  onHand: (h) => { agent.observe(h); collected.push({ h, decisions: pending }); pending = []; } });

const session = `bm-${pool}-${mode}`;
const records = [];
for (const { h, decisions } of collected) {
  const heroSeat = h.seats.find((s) => s.player === 'hero').seat;
  const paid = h.actions.filter((a) => a.seat === heroSeat).reduce((x, a) => x + a.amount, 0);
  let k = 0;
  for (const d of decisions) {
    const rec = await sealDecision({ session, hand: h.id, decision: `${h.id}#${k++}`, ts: h.ts }, decisionTimeFrom(d.view, d.res));
    records.push(attachLaterKnown(rec, {
      actualAction: d.res.action, finalBoard: h.board, shown: h.shown,
      outcome: { netBB: ((h.result.collected[heroSeat] || 0) - paid) / h.game.bb, showdown: h.result.showdown },
      oracle: h.oracle ? { holes: h.oracle.holes, quelle: 'Simulation (nur nachträgliche Prüfung)' } : null,
    }));
  }
}
let bad = 0;
for (const r of records) if (!(await validateRecord(r)).ok) bad++;
mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, toJsonl(records, { session, pool, hands: Number(handsArg), mode }));
console.log(`${records.length} Entscheidungen aus ${collected.length} Händen → ${outFile} (${bad} ungültig)`);
