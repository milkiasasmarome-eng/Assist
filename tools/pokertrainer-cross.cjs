// Querprüfung der Regeln: erzeugt Hände mit der Engine des PokerTrainers (anderer Code, andere Autoren-Sitzung)
// und schreibt sie als PokerTrainer-Sicherung. PAI importiert und prüft sie danach mit eigener Regel-Engine.
// Aufruf: node tools/pokertrainer-cross.cjs <pfad-zum-pokertrainer> <hände> <ausgabe.json> [random|bot]
'use strict';
const path = require('path');
const fs = require('fs');
const [ptDir, nStr, outFile, mode] = process.argv.slice(2);
const { PT, run } = require(path.resolve(ptDir, 'tests/sim-lib.js'));
const hands = [];
const seed = 20261126;
const res = run({ hands: Number(nStr || 2000), seed, heroMode: mode || 'random', onHand: (h) => {
  hands.push(PT.training.makeHandRecord(h, { session: 1, seed, decisions: [] }));
} });
fs.writeFileSync(outFile, JSON.stringify({ format: 'PokerTrainer-Backup', version: 2, app: PT.VERSION, exported: new Date().toISOString(), checksum: '', payload: { hands } }));
console.log(JSON.stringify({ hands: hands.length, errors: res.errors.length, showdowns: res.showdowns, sidePots: res.sidePots, splitPots: res.splitPots, allIns: res.allIns }));
