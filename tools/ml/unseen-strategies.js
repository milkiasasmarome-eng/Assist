// NUR FÜR TESTS: Strategietypen, die im Training NICHT vorkommen (Modul F, Testset „unbekannte Strategien“).
// Das Training verwendet ausschließlich die Grundtypen des Simulators mit log-normaler Störung (σ = 0,25) aller
// Wahrscheinlichkeiten (src/ml/dataset.js, makeStrategyPool). Die Typen hier kombinieren Preflop- und
// Postflop-Verhalten verschiedener Grundtypen oder nutzen eingebaute Muster (limpStrong, cbetBySuit), die im
// Trainingspool nie aktiv sind. Diese Datei wird von src/ml nicht importiert.

import { Rng } from '../../src/core/rng.js';
import { gauss } from '../../src/ml/util.js';

export const UNSEEN_STRATEGIES = [
  {
    name: 'passivAggro', type: 'fish',
    why: 'Preflop Fish (Limps, viele Calls), postflop Maniac (C-Bets 90 %, Bluffs 55 %) – Kombination kommt im Training nicht vor',
    params: { post: { cbet: 0.9, barrel: 0.75, stab: 0.7, bluff: 0.55, foldWeak: 0.35, foldMedBig: 0.3, raiseStrong: 0.6, checkRaise: 0.3, donk: 0.04 } },
  },
  {
    name: 'nitStation', type: 'nit',
    why: 'Preflop Nit, postflop Calling Station (Fold mit schwacher Hand 15 %)',
    params: { post: { cbet: 0.35, barrel: 0.2, stab: 0.1, bluff: 0.02, foldWeak: 0.15, foldMedBig: 0.03, raiseStrong: 0.08, checkRaise: 0.03, donk: 0.02 } },
  },
  {
    name: 'limpTrapper', type: 'tag',
    why: 'TAG mit Limp-Falle: limpt AA/KK/QQ/AK in 85 % und re-raist danach (limpStrong, im Training nie aktiv)',
    params: { limp: 0.2, overlimp: 0.2, limpRaise: 0.08, limpStrong: { prob: 0.85, classes: ['AA', 'KK', 'QQ', 'AKs', 'AKo'] } },
  },
  {
    name: 'suitCbet', type: 'lag',
    why: 'LAG mit farbabhängiger C-Bet (monoton 5 %, zweifarbig 45 %, regenbogen 95 %; cbetBySuit) und mehr Donk Bets',
    params: { cbetBySuit: { monotone: 0.05, 'two-tone': 0.45, rainbow: 0.95 }, post: { donk: 0.15 } },
  },
  {
    name: 'threeBetOrFold', type: 'tag',
    why: '3-Bet-or-Fold: 3-Bet 14 %, fast keine Calls gegen Raises, häufige Check-Raises',
    params: { threeBet: 0.14, callOpen: 0.01, defend: 0.03, fourBet: 0.07, callVs3: 0.01, post: { checkRaise: 0.3, donk: 0 } },
  },
  {
    name: 'donkRaiser', type: 'calling',
    why: 'Calling Station preflop, postflop sehr viele Donk Bets (50 %) und Check-Raises (40 %)',
    params: { post: { donk: 0.5, checkRaise: 0.4, raiseStrong: 0.7, bluff: 0.25 } },
  },
];

/** Störung aller Wahrscheinlichkeiten einer Überschreibung (ohne Muster-Objekte limpStrong/cbetBySuit zu ändern). */
function jitterOver(over, rng, sigma) {
  const f = (v) => Math.round(Math.max(0, Math.min(0.95, v * Math.exp(sigma * gauss(rng)))) * 1e4) / 1e4;
  const out = {};
  for (const [k, v] of Object.entries(over)) {
    if (k === 'open' || k === 'post') out[k] = Object.fromEntries(Object.entries(v).map(([a, b]) => [a, f(b)]));
    else if (typeof v === 'number' && v > 0 && v < 1) out[k] = f(v);
    else out[k] = structuredClone(v);
  }
  return out;
}

/** Spieler mit unbekannten Strategien: je Strategie `per` Spieler (erster exakt, weitere gestört). */
export function unseenPlayers({ seed, prefix = 'u', per = 2, sigma = 0.15 }) {
  const rng = new Rng(`${seed}:unseen`);
  const out = [];
  for (const s of UNSEEN_STRATEGIES) {
    for (let i = 0; i < per; i++) {
      out.push({ id: `${prefix}${out.length}`, type: s.type, label: s.name, params: i === 0 ? structuredClone(s.params) : jitterOver(s.params, rng, sigma) });
    }
  }
  return out;
}
