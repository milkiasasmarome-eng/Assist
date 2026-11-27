// Datensatz-Konfiguration für den Modellvergleich (Modul F). Seeds fest. Der Abschlusslauf ("final") wird genau
// einmal ausgewertet; Entwicklungsläufe ("dev") verwenden eigene Seeds und Spieler-IDs.

import { makeStrategyPool, jitterParams } from '../../src/ml/dataset.js';
import { unseenPlayers } from './unseen-strategies.js';
import { Rng } from '../../src/core/rng.js';
import { familyPlayer } from '../../src/sim/families.js';

export const SNAPSHOT_HANDS = [25, 50, 100, 200, 400, 800];
export const BEHAVIOR_SNAPSHOTS = [25, 50, 100, 200, 400];

/** Strategiewechsel: Grundtyp vorher → nachher, Wechsel nach shiftAt eigenen Händen. */
export const SHIFTS = [['tag', 'maniac'], ['nit', 'fish'], ['calling', 'lag'], ['lag', 'nit'], ['fish', 'tag'], ['maniac', 'calling'], ['tag', 'nit'], ['fish', 'maniac']];

const MODES = {
  final: { seed: 'ml-final-1', mainHands: 9000, unseenHands: 4200, shiftHands: 3200, shiftAt: 400, behaviorHands: 9200 },
  dev: { seed: 'ml-dev-1', mainHands: 5000, unseenHands: 2600, shiftHands: 2000, shiftAt: 250, behaviorHands: 9200 },
  tiny: { seed: 'ml-tiny-1', mainHands: 1800, unseenHands: 900, shiftHands: 700, shiftAt: 60, behaviorHands: 2500 },
  // 0.3.0 (Arbeitspaket 7): neue Seeds, zusätzlich eigene Kalibrierungsgruppe und neue abschließende Testgruppe
  v03: { seed: 'ml-v03-1', mainHands: 9000, unseenHands: 4200, shiftHands: 3200, shiftAt: 400, behaviorHands: 9200, v03: true, calibHands: 5200, newHands: 5200 },
};

/**
 * 0.3.0: Kalibrierungsgegner (nur Temperatur-Kalibrierung, nie Auswahl, nie Test): Familien eq und polar mit
 * Kalibrierungsparametern + gestörte Grundtypen. 25 Spieler (teilerfremd zu 6).
 */
function calibPlayers(seed) {
  const rng = new Rng(`${seed}:calib`);
  const fam = [];
  const eqP = [{ open: 0.18 }, { open: 0.26, bluff: 0.25 }, { open: 0.3, callMargin: 0.0 }, { open: 0.2, valueEq: 0.7 }, { open: 0.24, threeBet: 0.08 }];
  const poP = [{ bluff: 0.2 }, { type: 'lag', bluff: 0.35 }, { type: 'fish', callMed: 0.85 }, { type: 'nit', gamma: 0.8 }, { type: 'calling', bluff: 0.1 }];
  eqP.forEach((p, i) => fam.push({ ...familyPlayer(`kc${i}`, 'eq', p), label: 'eq' }));
  poP.forEach((p, i) => fam.push({ ...familyPlayer(`kp${i}`, 'polar', p), label: 'polar' }));
  const types = ['tag', 'nit', 'lag', 'fish', 'maniac', 'calling'];
  for (let i = 0; i < 15; i++) { const t = types[i % 6]; fam.push({ id: `kj${i}`, type: t, label: t, params: jitterParams(t, rng, 0.35) }); }
  return fam;
}
/**
 * 0.3.0: abschließende Testgegner (genau einmal ausgewertet): Familien spr, mimic, tilt (in keinem Training, keiner
 * Kalibrierung, keiner Entwicklung von Modul F) und eq/polar mit neuen Parametern. 31 Spieler (teilerfremd zu 6).
 */
function newTestPlayers() {
  const P = [];
  const add = (fam, list, label) => list.forEach((p, i) => P.push({ ...familyPlayer(`nt${fam}${i}`, fam, p), label: label || fam }));
  add('spr', [{ type: 'lag' }, { type: 'fish', lowSpr: 4 }, { type: 'tag', highSpr: 6 }, { type: 'calling', highSpr: 10 }, { type: 'maniac', lowSpr: 5 }, { type: 'nit', lowSpr: 2 }]);
  add('mimic', [{ type: 'fish' }, { type: 'tag', k: 2.5 }, { type: 'calling', k: 1 }, { type: 'lag', k: 2 }, { type: 'nit', k: 3 }, { type: 'maniac', k: 1.2 }]);
  add('tilt', [{ type: 'tag', tiltType: 'maniac' }, { type: 'nit', tiltType: 'lag', tiltBB: 15 }, { type: 'calling', tiltType: 'maniac', tiltBB: 30 }, { type: 'fish', tiltType: 'lag' }, { type: 'lag', tiltType: 'maniac', tiltHands: 80 }, { type: 'tag', tiltType: 'nit', tiltBB: 20 }]);
  add('eq', [{ open: 0.34, bluff: 0.33, callMargin: -0.03 }, { open: 0.14, valueEq: 0.62, raiseEq: 0.75 }, { open: 0.22, threeBet: 0.12, size: 0.8 }, { open: 0.28, bluff: 0.05 }], 'eq (neu)');
  add('polar', [{ type: 'maniac', bluff: 0.55, callMed: 0.4 }, { type: 'tag', bluff: 0.45, big: 1.3 }, { type: 'calling', callMed: 0.95, bluff: 0.12 }, { type: 'nit', gamma: 2 }], 'polar (neu)');
  P.push({ id: 'ntx0', type: 'tag', label: 'Füllspieler' });
  return P;
}

/**
 * @param {'final'|'dev'|'tiny'} mode
 * Spieler: Hauptsimulation 36 Training, 12 Validierung, 18 Test (bekannte Typen, je Typ 6/2/3) + 1 Füllspieler
 * (67 Spieler, reihum besetzte 6er-Tische; 67 ist teilerfremd zu 6, daher wechseln die Tischbesetzungen).
 * Unbekannte Strategien: 24 Testspieler (6 Strategien × 4) + 7 Füllspieler (31 Spieler). Strategiewechsel: 16 Testspieler
 * (8 Wechselpaare × 2) + 3 Füllspieler (19 Spieler). Beide Poolgrößen sind teilerfremd zu 6.
 * Zeilen von Füllspielern werden nicht verwendet.
 */
export function datasetConfig(mode = 'final') {
  const M = MODES[mode];
  if (!M) throw new Error(`Unbekannter Modus ${mode}`);
  const s = M.seed;
  const pool = makeStrategyPool({ seed: s, prefix: 'k', perType: 11 });
  // je Typ: 6 Training, 2 Validierung, 3 Test (Reihenfolge im Pool: Typen abwechselnd)
  const split = {};
  pool.forEach((p, i) => { const r = Math.floor(i / 6); split[p.id] = r < 6 ? 'train' : r < 8 ? 'val' : 'testKnown'; });
  const fillRng = new Rng(`${s}:fill`);
  const filler = (prefix, n) => [...Array(n)].map((_, i) => { const t = ['tag', 'nit', 'lag', 'fish', 'maniac', 'calling'][i % 6]; return { id: `${prefix}${i}`, type: t, label: t, params: jitterParams(t, fillRng) }; });
  const bpool = makeStrategyPool({ seed: s, prefix: 'b', perType: 20 });
  const bsplit = {};
  bpool.forEach((p, i) => { const r = Math.floor(i / 6); bsplit[p.id] = r < 12 ? 'train' : r < 16 ? 'val' : 'test'; });
  const unseen = unseenPlayers({ seed: s, prefix: 'u', per: 4 });
  const shiftRng = new Rng(`${s}:shift`);
  const shift = [0, 1].flatMap((rep) => SHIFTS.map(([a, b], i) => ({ id: `w${rep * SHIFTS.length + i}`, type: a, label: `${a}→${b}`, params: jitterParams(a, shiftRng), shiftAt: M.shiftAt, shiftTo: { type: b, params: jitterParams(b, shiftRng) } })));
  const extra = M.v03 ? {
    calib: { gen: { seed: `${s}:calib`, ns: 'sim', hands: M.calibHands, tableSize: 6, sessionHands: 150, rotate: true }, players: new Rng(`${s}:order-c`).shuffle(calibPlayers(s)), test: calibPlayers(s).map((p) => p.id) },
    testNew: { gen: { seed: `${s}:new`, ns: 'sim', hands: M.newHands, tableSize: 6, sessionHands: 150, rotate: true }, players: new Rng(`${s}:order-n`).shuffle(newTestPlayers()), test: newTestPlayers().filter((p) => p.id !== 'ntx0').map((p) => p.id) },
  } : {};
  return {
    mode, seed: s, snapshotHands: SNAPSHOT_HANDS, shiftAt: M.shiftAt, ...extra,
    // Reihenfolge gemischt (Seed fest), damit Tische Spieler aller Splits mischen und jeder Spieler früh vorkommt
    main: { gen: { seed: `${s}:main`, ns: 'sim', hands: M.mainHands, tableSize: 6, sessionHands: 150, rotate: true }, players: new Rng(`${s}:order`).shuffle([...pool, ...filler('fm', 1)]), split },
    unseen: { gen: { seed: `${s}:unseen`, ns: 'sim', hands: M.unseenHands, tableSize: 6, sessionHands: 150, rotate: true }, players: new Rng(`${s}:order-u`).shuffle([...unseen, ...filler('fu', 7)]), test: unseen.map((p) => p.id) },
    // Verhaltensklassifizierung: 120 Spieler (je Typ 12/4/4) + 1 Füllspieler (121, teilerfremd zu 6), nur Profile
    behavior: { gen: { seed: `${s}:behavior`, ns: 'sim', hands: M.behaviorHands, tableSize: 6, sessionHands: 150, rotate: true }, players: new Rng(`${s}:order-b`).shuffle([...bpool, ...filler('fb', 1)]), split: bsplit },
    shift: { gen: { seed: `${s}:shift`, ns: 'sim', hands: M.shiftHands, tableSize: 6, sessionHands: 150, rotate: true }, players: new Rng(`${s}:order-w`).shuffle([...shift, ...filler('fw', 3)]), test: shift.map((p) => p.id) },
  };
}
