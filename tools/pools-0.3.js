// Gegner-Pools 0.3.0 (festgelegt am 27.11.2026, VOR jeder Verwendung). Strikte Trennung:
//  dev03   Entwicklung, Kalibrierungs-Anpassung, Robustheitsstudie (darf beliebig oft verwendet werden)
//  val03   Validierung von Übernahmeentscheidungen (Kalibrator, Robustheitsregel) – nur für vorab festgelegte Vergleiche
//  test3   abschließender Strategietest (genau ein Lauf je Variante nach dem Einfrieren). Enthält zwei Familien, die in
//          keiner Strategie-Entwicklung, Kalibrierung oder Robustheitsstudie vorkommen (spr, mimic), dazu eq/polar mit neuen
//          Parametern und ParamAgent-Kombinationen, die in dev/devshift/test/test2/dev03/val03 nicht vorkommen.
//          Korrektur (Prüfbefund B-12): 11 Gegner sind verhaltensgleich mit Spielern der ML-Testgruppe „testNew“ von Modul F
//          (z1, z9, z18, z33 ≡ ntspr*, z2, z8, z11, z19, z24, z30 ≡ ntmimic*, z28 ≡ ntpolar1); val03 v1/v7 ≡ nttilt0/1.
//          Dort wurden sie nur für die ML-Abschlussbewertung verwendet, nie für Training, Auswahl oder Kalibrierung.
//          8 verschiedene Besetzungen (Tisch t ⇒ Besetzung t mod 8).
// Keine Spieler-ID, kein Typ-/Parametersatz kommt in zwei dieser Pools vor (Test V3-P1).
import { familyPlayer } from '../src/sim/families.js';
import { ParamAgent, makeParams } from '../src/sim/players.js';

/** Allmählicher Wechsel: Parameter von a nach b über span eigene Hände (linear interpoliert). */
function drift(id, a, b, span) {
  const A = makeParams(a), B = makeParams(b);
  const mix = (t) => { const o = structuredClone(A); for (const k of ['threeBet', 'callOpen', 'defend', 'iso', 'fourBet', 'limp', 'overlimp', 'limpCall']) o[k] = A[k] + (B[k] - A[k]) * t; for (const pos of Object.keys(A.open)) o.open[pos] = A.open[pos] + (B.open[pos] - A.open[pos]) * t; for (const k of Object.keys(A.post)) if (typeof A.post[k] === 'number') o.post[k] = A.post[k] + (B.post[k] - A.post[k]) * t; return o; };
  // generate() ruft die Fabrik je Hand mit der Zahl bisher gespielter Hände auf
  return { id, agent: (rs, played) => new ParamAgent(mix(Math.min(1, played / span)), rs) };
}
/** Widersprüchliche Historie: Typ a, ab Hand s1 Typ b, ab Hand s2 wieder a. */
function flipFlop(id, a, b, s1, s2) {
  const A = makeParams(a), B = makeParams(b);
  return { id, agent: (rs, played) => new ParamAgent(played >= s1 && played < s2 ? B : A, rs) };
}

const dev03 = (t) => {
  const sets = [
    [{ id: 'e1', type: 'tag' }, familyPlayer('e2', 'eq', { open: 0.2 }), { id: 'e3', type: 'fish' }, familyPlayer('e4', 'polar', { bluff: 0.25 }), { id: 'e5', type: 'calling' }],
    [familyPlayer('e6', 'eq', { open: 0.3, bluff: 0.3, callMargin: 0.02 }), { id: 'e7', type: 'nit' }, familyPlayer('e8', 'polar', { type: 'lag', callMed: 0.5 }), { id: 'e9', type: 'maniac' }, { id: 'e10', type: 'lag' }],
    [{ id: 'e11', type: 'fish', shiftAt: 300, shiftTo: { type: 'lag' } }, familyPlayer('e12', 'eq', { open: 0.15, valueEq: 0.72 }), { id: 'e13', type: 'tag' }, familyPlayer('e14', 'polar', { bluff: 0.1, gamma: 0.6 }), { id: 'e15', type: 'calling' }],
  ];
  return sets[t % sets.length];
};

const val03 = (t) => {
  const sets = [
    [familyPlayer('v1', 'tilt', { type: 'tag', tiltType: 'maniac' }), { id: 'v2', type: 'calling', params: { callOpen: 0.4, post: { foldWeak: 0.25, bluff: 0.1 } } }, familyPlayer('v3', 'eq', { open: 0.25, threeBet: 0.08 }), { id: 'v4', type: 'nit', params: { post: { foldWeak: 0.75, cbet: 0.65 } } }, familyPlayer('v5', 'polar', { type: 'fish', bluff: 0.4 })],
    [{ id: 'v6', type: 'lag', params: { threeBet: 0.13, post: { bluff: 0.2, foldWeak: 0.6 } } }, familyPlayer('v7', 'tilt', { type: 'nit', tiltType: 'lag', tiltBB: 15 }), { id: 'v8', type: 'fish', params: { limp: 0.45, post: { foldWeak: 0.45 } } }, familyPlayer('v9', 'eq', { open: 0.18, callMargin: 0.08 }), { id: 'v10', type: 'tag', shiftAt: 700, shiftTo: { type: 'calling' } }],
  ];
  return sets[t % sets.length];
};

const test3 = (t) => {
  const sets = [
    [familyPlayer('z1', 'spr', { type: 'lag' }), familyPlayer('z2', 'mimic', { type: 'fish' }), { id: 'z3', type: 'tag', params: { threeBet: 0.07, post: { cbet: 0.7, foldWeak: 0.65, bluff: 0.18 } } }, familyPlayer('z4', 'polar', { type: 'nit', bluff: 0.35, callMed: 0.6 }), { id: 'z5', type: 'calling', params: { callOpen: 0.28, post: { foldWeak: 0.3, raiseStrong: 0.2 } } }],
    [familyPlayer('z6', 'eq', { open: 0.28, threeBet: 0.1, bluff: 0.25, size: 0.75 }), { id: 'z7', type: 'nit', params: { post: { foldWeak: 0.8, bluff: 0.08 } }, shiftAt: 500, shiftTo: { type: 'maniac', params: { post: { foldWeak: 0.3 } } } }, familyPlayer('z8', 'mimic', { type: 'tag', k: 2.5 }), familyPlayer('z9', 'spr', { type: 'fish', lowSpr: 4 }), { id: 'z10', type: 'fish', params: { limp: 0.3, overlimp: 0.5, post: { foldWeak: 0.4, donk: 0.3 } } }],
    [familyPlayer('z11', 'mimic', { type: 'calling', k: 1 }), familyPlayer('z12', 'polar', { type: 'lag', bluff: 0.2, gamma: 1.8 }), { id: 'z13', type: 'lag', params: { fourBet: 0.06, post: { checkRaise: 0.18, foldWeak: 0.5, barrel: 0.55 } } }, familyPlayer('z14', 'spr', { type: 'tag', highSpr: 6, bluff: 0.25 }), { id: 'z15', type: 'maniac', params: { post: { foldWeak: 0.45, bluff: 0.4 } } }],
    [{ id: 'z16', type: 'calling', params: { threeBet: 0.05, post: { foldWeak: 0.15, bluff: 0.12 } } }, familyPlayer('z17', 'eq', { open: 0.16, valueEq: 0.6, raiseEq: 0.78, callMargin: 0.0 }), familyPlayer('z18', 'spr', { type: 'nit', lowSpr: 2 }), familyPlayer('z19', 'mimic', { type: 'lag', k: 2 }), { id: 'z20', type: 'tag', params: { limpStrong: { prob: 0.7, classes: ['AA', 'KK', 'AKs'] } } }],
    [familyPlayer('z21', 'polar', { type: 'calling', bluff: 0.15, callMed: 0.9 }), { id: 'z22', type: 'fish', shiftAt: 800, shiftTo: { type: 'nit', params: { post: { foldWeak: 0.9 } } } }, familyPlayer('z23', 'eq', { open: 0.35, bluff: 0.35, callMargin: -0.02 }), familyPlayer('z24', 'mimic', { type: 'nit', k: 3 }), { id: 'z25', type: 'lag', params: { post: { donk: 0.2, stab: 0.6, foldWeak: 0.7 } } }],
    [familyPlayer('z26', 'spr', { type: 'maniac', lowSpr: 5, bluff: 0.3 }), { id: 'z27', type: 'nit', params: { threeBet: 0.05, callOpen: 0.1, post: { foldWeak: 0.7, foldMedBig: 0.15 } } }, familyPlayer('z28', 'polar', { type: 'tag', bluff: 0.45, big: 1.3 }), familyPlayer('z29', 'eq', { open: 0.22, threeBet: 0.04, valueEq: 0.7 }), familyPlayer('z30', 'mimic', { type: 'maniac', k: 1.2 })],
    [{ id: 'z31', type: 'tag', params: { callOpen: 0.15, post: { cbet: 0.5, foldWeak: 0.55, checkRaise: 0.2 } }, shiftAt: 600, shiftTo: { type: 'fish' } }, familyPlayer('z32', 'mimic', { type: 'fish', k: 0.8 }), familyPlayer('z33', 'spr', { type: 'calling', highSpr: 10 }), familyPlayer('z34', 'eq', { open: 0.2, raiseEq: 0.9, bluff: 0.1 }), { id: 'z35', type: 'calling', params: { limp: 0.3, post: { foldWeak: 0.25, bluff: 0.02 } } }],
    [familyPlayer('z36', 'polar', { type: 'maniac', bluff: 0.5, callMed: 0.4 }), familyPlayer('z37', 'spr', { type: 'lag', lowSpr: 3.5, highSpr: 7 }), { id: 'z38', type: 'fish', params: { open: { BTN: 0.2, CO: 0.15 }, post: { foldWeak: 0.55, bluff: 0.2 } } }, familyPlayer('z39', 'mimic', { type: 'tag', k: 1.8 }), { id: 'z40', type: 'nit', params: { limpStrong: { prob: 0.5, classes: ['QQ', 'JJ', 'AKo'] }, post: { foldWeak: 0.85 } } }],
  ];
  return sets[t % sets.length];
};

// Robustheitsstudie (Arbeitspaket 6, nur Entwicklung): je Besetzung eine Gegnerkategorie.
const robstudy = (t) => {
  const sets = [
    // 0 gleichbleibende Strategien
    [{ id: 'r1', type: 'tag' }, { id: 'r2', type: 'lag' }, { id: 'r3', type: 'fish' }, { id: 'r4', type: 'calling' }, { id: 'r5', type: 'nit' }],
    // 1 abrupte Wechsel
    [{ id: 'r6', type: 'calling', shiftAt: 300, shiftTo: { type: 'nit' } }, { id: 'r7', type: 'nit', shiftAt: 300, shiftTo: { type: 'maniac' } }, { id: 'r8', type: 'lag', shiftAt: 300, shiftTo: { type: 'fish' } }, { id: 'r9', type: 'fish', shiftAt: 300, shiftTo: { type: 'tag' } }, { id: 'r10', type: 'tag', shiftAt: 300, shiftTo: { type: 'calling' } }],
    // 2 langsame Veränderungen (über 1.500 Hände)
    [drift('r11', 'fish', 'nit', 1500), drift('r12', 'nit', 'lag', 1500), drift('r13', 'calling', 'tag', 1500), drift('r14', 'tag', 'maniac', 1500), drift('r15', 'lag', 'calling', 1500)],
    // 3 seltene Verhaltensmuster
    [{ id: 'r16', type: 'fish', params: { limpStrong: { prob: 0.85, classes: ['AA', 'KK', 'QQ', 'AKs'] } } }, { id: 'r17', type: 'tag', params: { limpStrong: { prob: 0.6, classes: ['AA', 'KK'] } } }, { id: 'r18', type: 'lag', params: { post: { sizeTell: 1 } } }, { id: 'r19', type: 'tag', params: { post: { cbetBySuit: { monotone: 0.05 } } } }, { id: 'r20', type: 'nit' }],
    // 4 widersprüchliche Historie (A → B → A)
    [flipFlop('r21', 'nit', 'maniac', 400, 800), flipFlop('r22', 'fish', 'tag', 400, 800), flipFlop('r23', 'calling', 'lag', 300, 900), flipFlop('r24', 'tag', 'fish', 500, 1000), flipFlop('r25', 'lag', 'nit', 400, 800)],
    // 5 gemischt mit neuen Familien (Entwicklungsparameter)
    [familyPlayer('r26', 'eq', { open: 0.24 }), familyPlayer('r27', 'polar', { bluff: 0.2 }), { id: 'r28', type: 'fish' }, familyPlayer('r29', 'eq', { open: 0.32, bluff: 0.28 }), { id: 'r30', type: 'tag' }],
  ];
  return sets[t % sets.length];
};
export const ROBSTUDY_CATEGORIES = ['gleichbleibend', 'abrupter Wechsel', 'langsame Veränderung', 'seltene Muster', 'widersprüchliche Historie', 'neue Familien (Entwicklung)'];

// Bestätigungspool 0.3.1 (festgelegt am 27.11.2026 nach dem Ergebnis von test3 und VOR jeder Verwendung; Präregistrierung
// docs/STRATEGIE_VALIDIERUNG_0.3.1.md). Neue Spieler-IDs, neue Parametersätze aller Familien und neue ParamAgent-Kombinationen;
// kein Typ-/Parametersatz aus dev/devshift/test/test2/dev03/val03/test3/robstudy (Test V3-P2). Die Familien selbst sind bekannt
// (eq, polar, tilt, spr, mimic): test4 prüft neue Gegner, keine neuen Gegnerarten. 8 Besetzungen (Tisch t ⇒ Besetzung t mod 8).
const test4 = (t) => {
  const sets = [
    [familyPlayer('q1', 'spr', { type: 'calling', lowSpr: 3 }), familyPlayer('q2', 'eq', { open: 0.26, valueEq: 0.64, bluff: 0.16 }), { id: 'q3', type: 'lag', params: { threeBet: 0.11, post: { foldWeak: 0.5, bluff: 0.22 } } }, familyPlayer('q4', 'mimic', { type: 'nit', k: 1.4 }), { id: 'q5', type: 'fish', params: { callOpen: 0.36, post: { foldWeak: 0.32 } } }],
    [familyPlayer('q6', 'polar', { type: 'tag', bluff: 0.3, callMed: 0.55 }), { id: 'q7', type: 'calling', params: { threeBet: 0.03, post: { foldWeak: 0.18, bluff: 0.06 } } }, familyPlayer('q8', 'tilt', { type: 'lag', tiltType: 'maniac', tiltBB: 20 }), { id: 'q9', type: 'nit', params: { callOpen: 0.12, post: { foldWeak: 0.82 } } }, familyPlayer('q10', 'spr', { type: 'maniac', lowSpr: 2.5, bluff: 0.2 })],
    [{ id: 'q11', type: 'tag', params: { threeBet: 0.09, post: { cbet: 0.62, foldWeak: 0.6 } }, shiftAt: 900, shiftTo: { type: 'lag' } }, familyPlayer('q12', 'mimic', { type: 'calling', k: 2 }), familyPlayer('q13', 'eq', { open: 0.18, threeBet: 0.06, raiseEq: 0.86 }), { id: 'q14', type: 'maniac', params: { post: { foldWeak: 0.38, bluff: 0.36 } } }, familyPlayer('q15', 'polar', { type: 'fish', bluff: 0.25, gamma: 1.4 })],
    [familyPlayer('q16', 'eq', { open: 0.4, bluff: 0.3, callMargin: -0.04 }), { id: 'q17', type: 'fish', params: { limp: 0.4, post: { foldWeak: 0.42, bluff: 0.14 } } }, familyPlayer('q18', 'spr', { type: 'nit', highSpr: 8 }), { id: 'q19', type: 'lag', params: { fourBet: 0.07, post: { checkRaise: 0.16, barrel: 0.62 } } }, familyPlayer('q20', 'mimic', { type: 'maniac', k: 0.8 })],
    [{ id: 'q21', type: 'calling', params: { callOpen: 0.45, post: { foldWeak: 0.27 } } }, familyPlayer('q22', 'polar', { type: 'lag', bluff: 0.4, callMed: 0.45, big: 1.2 }), { id: 'q23', type: 'nit', params: { threeBet: 0.04, limpStrong: { prob: 0.6, classes: ['AA', 'KK', 'QQ'] } } }, familyPlayer('q24', 'tilt', { type: 'tag', tiltType: 'fish', tiltBB: 12 }), familyPlayer('q25', 'eq', { open: 0.22, valueEq: 0.62, size: 0.8 })],
    [familyPlayer('q26', 'mimic', { type: 'lag', k: 1.3 }), { id: 'q27', type: 'tag', params: { post: { foldWeak: 0.52, bluff: 0.12, raiseStrong: 0.25 } } }, familyPlayer('q28', 'spr', { type: 'tag', lowSpr: 4.5, highSpr: 9 }), { id: 'q29', type: 'fish', shiftAt: 600, shiftTo: { type: 'calling' } }, familyPlayer('q30', 'polar', { type: 'nit', bluff: 0.15, callMed: 0.7 })],
    [{ id: 'q31', type: 'maniac', params: { threeBet: 0.16, post: { foldWeak: 0.26 } } }, familyPlayer('q32', 'eq', { open: 0.3, threeBet: 0.09, valueEq: 0.68, raiseEq: 0.8 }), familyPlayer('q33', 'mimic', { type: 'fish', k: 1.6 }), { id: 'q34', type: 'nit', params: { post: { foldWeak: 0.72, foldMedBig: 0.22 } } }, familyPlayer('q35', 'spr', { type: 'calling', lowSpr: 6 })],
    [familyPlayer('q36', 'tilt', { type: 'nit', tiltType: 'maniac', tiltBB: 22 }), { id: 'q37', type: 'lag', params: { callOpen: 0.3, post: { donk: 0.15, foldWeak: 0.6 } } }, familyPlayer('q38', 'polar', { type: 'calling', bluff: 0.08, callMed: 0.85 }), { id: 'q39', type: 'tag', params: { limp: 0.15, post: { cbet: 0.74, foldWeak: 0.62 } } }, familyPlayer('q40', 'eq', { open: 0.14, valueEq: 0.74, callMargin: 0.06 })],
  ];
  return sets[t % sets.length];
};

export const POOLS03 = { dev03, val03, test3, robstudy, test4 };
export const LINEUPS03 = { dev03: 3, val03: 2, test3: 8, robstudy: 6, test4: 8 };
