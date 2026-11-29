// Gegner-Pools 0.4.0 (Entwicklungsseite, festgelegt am 27.11.2026 vor jeder Verwendung).
//  val04  Validierung von Übernahmeentscheidungen in 0.4.0 (Arbeitspakete 3–6): 6 Besetzungen à 5 Gegner, neue Spieler-IDs
//         (Präfix v4), neue Parametersätze; nur für vorab festgelegte Vergleiche, nie zur Entwicklung einzelner Parameter.
// Entwicklung weiter auf dev03 und robstudy (tools/pools-0.3.js). test3/test4 nur für Ursachenanalyse und Regression.
// Die abschließende Testgruppe 0.4.0 wird von einem getrennten Agenten in tools/pools-0.4-final.js verwaltet (Test V4-P1).
import { familyPlayer } from '../src/sim/families.js';

const val04 = (t) => {
  const sets = [
    [familyPlayer('v4a1', 'eq', { open: 0.21, valueEq: 0.69, bluff: 0.12 }), { id: 'v4a2', type: 'fish', params: { callOpen: 0.32, post: { foldWeak: 0.38, bluff: 0.08 } } }, familyPlayer('v4a3', 'spr', { type: 'tag', lowSpr: 3.5 }), { id: 'v4a4', type: 'lag', params: { threeBet: 0.12, post: { foldWeak: 0.58 } } }, familyPlayer('v4a5', 'mimic', { type: 'calling', k: 1.2 })],
    [{ id: 'v4b1', type: 'nit', params: { callOpen: 0.08, post: { foldWeak: 0.78, bluff: 0.06 } } }, familyPlayer('v4b2', 'polar', { type: 'lag', bluff: 0.33, callMed: 0.6 }), { id: 'v4b3', type: 'calling', params: { callOpen: 0.4, post: { foldWeak: 0.22 } } }, familyPlayer('v4b4', 'tilt', { type: 'tag', tiltType: 'maniac', tiltBB: 18 }), familyPlayer('v4b5', 'eq', { open: 0.33, bluff: 0.25, callMargin: -0.02 })],
    [familyPlayer('v4c1', 'mimic', { type: 'tag', k: 1.7 }), { id: 'v4c2', type: 'maniac', params: { threeBet: 0.15, post: { foldWeak: 0.32, bluff: 0.42 } } }, familyPlayer('v4c3', 'spr', { type: 'fish', lowSpr: 5 }), { id: 'v4c4', type: 'tag', params: { post: { cbet: 0.66, foldWeak: 0.64 } }, shiftAt: 800, shiftTo: { type: 'calling' } }, familyPlayer('v4c5', 'polar', { type: 'nit', bluff: 0.2, callMed: 0.65 })],
    [{ id: 'v4d1', type: 'fish', params: { limp: 0.38, post: { foldWeak: 0.36, bluff: 0.1 } } }, familyPlayer('v4d2', 'eq', { open: 0.17, threeBet: 0.07, raiseEq: 0.84 }), { id: 'v4d3', type: 'lag', params: { callOpen: 0.25, post: { barrel: 0.58, foldWeak: 0.52 } } }, familyPlayer('v4d4', 'spr', { type: 'calling', highSpr: 7 }), familyPlayer('v4d5', 'mimic', { type: 'lag', k: 1.1 })],
    [familyPlayer('v4e1', 'tilt', { type: 'nit', tiltType: 'lag', tiltBB: 14 }), { id: 'v4e2', type: 'calling', params: { threeBet: 0.04, post: { foldWeak: 0.26, bluff: 0.04 } } }, familyPlayer('v4e3', 'polar', { type: 'calling', bluff: 0.1, callMed: 0.8 }), { id: 'v4e4', type: 'tag', params: { threeBet: 0.08, post: { foldWeak: 0.57, raiseStrong: 0.32 } } }, familyPlayer('v4e5', 'eq', { open: 0.25, valueEq: 0.63, size: 0.7 })],
    [{ id: 'v4f1', type: 'maniac', params: { post: { foldWeak: 0.4, bluff: 0.3 } } }, familyPlayer('v4f2', 'spr', { type: 'lag', lowSpr: 2.8, highSpr: 7.5 }), { id: 'v4f3', type: 'nit', params: { threeBet: 0.035, post: { foldWeak: 0.8 } }, shiftAt: 700, shiftTo: { type: 'fish' } }, familyPlayer('v4f4', 'mimic', { type: 'fish', k: 1.3 }), { id: 'v4f5', type: 'fish', params: { callOpen: 0.28, post: { foldWeak: 0.3, donk: 0.18 } } }],
  ];
  return sets[t % sets.length];
};

// muend05 (0.5.1, festgelegt am 29.11.2026 vor jeder Verwendung, docs/STRATEGIE_VERGLEICH_0.5.1.md): ein Gegner limpt Premium-Hände
// (gezieltes Muster, p = 0,85) bis zu seiner 3.000. Hand, danach nicht mehr; übrige Gegner wie Tisch S8a. Nur für den beschreibenden
// Vergleich Musterende e-CUSUM gegen kumulativ, nie zur Entwicklung.
const muend05 = (t) => [
  { id: `me${t}x`, type: 'tag', params: { limpStrong: { prob: 0.85, classes: ['AA', 'KK', 'QQ', 'AKs', 'AKo'] } }, shiftAt: 3000, shiftTo: { type: 'tag', params: {} } },
  { id: `me${t}a`, type: 'tag' }, { id: `me${t}b`, type: 'lag' }, { id: `me${t}c`, type: 'fish' }, { id: `me${t}d`, type: 'nit' },
];

export const POOLS04 = { val04, muend05 };
export const LINEUPS04 = { val04: 6, muend05: 1 };
