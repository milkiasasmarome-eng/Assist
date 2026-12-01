// Erzeugt Testdaten der PAI-Schnittstelle aus dem PokerTrainer (synthetische Bot-Hände, Spielgeld, keine echten Spieler).
// Aufruf: node tools/pt-fixture.cjs <pfad-zum-pokertrainer> <ausgabe.json> [hände]
'use strict';
const path = require('path'), fs = require('fs');
const [ptDir, outFile, handsArg = '40'] = process.argv.slice(2);
const sim = require(path.resolve(ptDir, 'tests/sim-lib.js'));
const PT = sim.PT, B = PT.paiBridge;
if (!B) throw new Error('PokerTrainer ohne PAI-Schnittstelle (ab 2.1.0)');
const decisions = [], hands = [];
let nd = 0;
sim.run({ hands: Number(handsArg), seed: 20261127, onDecision: (h) => {
  const s = h.toAct, L = h.legal(s);
  const e = B.decisionEvent(h, s, { decisionId: 'fx-' + (nd++), handId: 'hfx-' + h.no + '-0', ts: 1764201600000 + nd });
  decisions.push({ event: e, expect: { pot: h.potTotal(), toCall: L.callAmt, canRaise: L.canRaise, minTo: L.canRaise ? L.minTo : null, maxTo: L.canRaise ? L.maxTo : null } });
}, onHand: (h) => { hands.push(B.handEvent(h, { handId: 'hfx-' + h.no + '-0', ts: 1764201600000 + h.no })); } });
fs.writeFileSync(outFile, JSON.stringify({ source: 'PokerTrainer ' + PT.VERSION + ' (synthetische Bot-Hände)', channel: B.CHANNEL, decisions, hands }));
console.log(`${decisions.length} Entscheidungen, ${hands.length} Hände → ${outFile}`);
