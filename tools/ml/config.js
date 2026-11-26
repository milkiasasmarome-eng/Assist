// Datensatz-Konfiguration für den Modellvergleich (Modul F). Seeds fest. Der Abschlusslauf ("final") wird genau
// einmal ausgewertet; Entwicklungsläufe ("dev") verwenden eigene Seeds und Spieler-IDs.

import { makeStrategyPool, jitterParams } from '../../src/ml/dataset.js';
import { unseenPlayers } from './unseen-strategies.js';
import { Rng } from '../../src/core/rng.js';

export const SNAPSHOT_HANDS = [25, 50, 100, 200, 400, 800];
export const BEHAVIOR_SNAPSHOTS = [25, 50, 100, 200, 400];

/** Strategiewechsel: Grundtyp vorher → nachher, Wechsel nach shiftAt eigenen Händen. */
export const SHIFTS = [['tag', 'maniac'], ['nit', 'fish'], ['calling', 'lag'], ['lag', 'nit'], ['fish', 'tag'], ['maniac', 'calling'], ['tag', 'nit'], ['fish', 'maniac']];

const MODES = {
  final: { seed: 'ml-final-1', mainHands: 9000, unseenHands: 4200, shiftHands: 3200, shiftAt: 400, behaviorHands: 9200 },
  dev: { seed: 'ml-dev-1', mainHands: 5000, unseenHands: 2600, shiftHands: 2000, shiftAt: 250, behaviorHands: 9200 },
  tiny: { seed: 'ml-tiny-1', mainHands: 1800, unseenHands: 900, shiftHands: 700, shiftAt: 60, behaviorHands: 2500 },
};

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
  return {
    mode, seed: s, snapshotHands: SNAPSHOT_HANDS, shiftAt: M.shiftAt,
    // Reihenfolge gemischt (Seed fest), damit Tische Spieler aller Splits mischen und jeder Spieler früh vorkommt
    main: { gen: { seed: `${s}:main`, ns: 'sim', hands: M.mainHands, tableSize: 6, sessionHands: 150, rotate: true }, players: new Rng(`${s}:order`).shuffle([...pool, ...filler('fm', 1)]), split },
    unseen: { gen: { seed: `${s}:unseen`, ns: 'sim', hands: M.unseenHands, tableSize: 6, sessionHands: 150, rotate: true }, players: new Rng(`${s}:order-u`).shuffle([...unseen, ...filler('fu', 7)]), test: unseen.map((p) => p.id) },
    // Verhaltensklassifizierung: 120 Spieler (je Typ 12/4/4) + 1 Füllspieler (121, teilerfremd zu 6), nur Profile
    behavior: { gen: { seed: `${s}:behavior`, ns: 'sim', hands: M.behaviorHands, tableSize: 6, sessionHands: 150, rotate: true }, players: new Rng(`${s}:order-b`).shuffle([...bpool, ...filler('fb', 1)]), split: bsplit },
    shift: { gen: { seed: `${s}:shift`, ns: 'sim', hands: M.shiftHands, tableSize: 6, sessionHands: 150, rotate: true }, players: new Rng(`${s}:order-w`).shuffle([...shift, ...filler('fw', 3)]), test: shift.map((p) => p.id) },
  };
}
