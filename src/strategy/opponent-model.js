// Modul G – Gegnermodell: Parameter je Gegner für das mathematische Basismodell und das adaptive Modell.
//
// Basismodell: feste, dokumentierte Populationswerte (unabhängig von Beobachtungen).
// Adaptives Modell: Beta-Posterior je Parameter aus dem Profil (Prior = Basiswert, Stärke PRIOR_M),
// aus der Relevanz-Sicht des Profils (0.3.0): nach Händen gewichtet (Halbwertszeit 300 Hände) wie "recent" in 0.2.0,
// zusätzlich nach längeren Pausen mit verträglichkeitsabhängigem Gewicht der älteren Beobachtungen (profile.js,
// Szenario S7) – so folgt das Modell Strategiewechseln, ohne alte Beobachtungen zu löschen. Für jeden Parameter werden Mittel und 95-%-Grenzen geliefert, damit die
// Strategie-Engine prüfen kann, ob eine Anpassung über den ganzen plausiblen Bereich trägt (Robustheit).

import { betaQuantile } from '../math/statistics.js';
import { relevanceCounts, DEFAULTS as PROFILE_DEFAULTS } from '../memory/profile.js';

export const PRIOR_M = 10;
export const MIN_N = 15; // Mindestzahl (effektiver) Gelegenheiten, bevor ein Parameter überhaupt angepasst wird

/** Basiswerte (Population). Quelle: Annahmen für Spielgeld-/Simulationsgegner, nicht aus Daten geschätzt. */
export const BASE = Object.freeze({
  rfi: { UTG: 0.14, UTG1: 0.15, UTG2: 0.16, LJ: 0.17, HJ: 0.2, CO: 0.27, BTN: 0.42, SB: 0.35, BB: 0 },
  openLimp: 0.05,
  callOpen: 0.12,      // Breite der Call-Range gegen einen Open (Anteil aller Hände)
  threeBet: 0.06,
  foldTo3Bet: 0.55,
  foldToSteal: 0.6,
  cbetFlop: 0.6,
  cbetTurn: 0.45,
  foldToCbetFlop: 0.45,
  foldToCbetTurn: 0.45,
  betWhenCheckedTo: 0.35,
  checkRaise: 0.08,
  foldToRaise: 0.5,
  // 0.3.0 Re-Raise-Modell (Annahmen für Spielgeld-/Simulationsgegner, nicht aus Daten geschätzt):
  limpRaise: 0.06,     // Anteil der Limp-Range, der gegen einen Raise re-raist
  fourBet: 0.12,       // Anteil der Eröffnungs-Range, der gegen eine 3-Bet 4-bettet (Profilkennzahl fourBetOpener, nur Eröffner)
  foldTo4Bet: 0.5,     // 3-Bettor foldet gegen eine 4-Bet
  raiseVsBet: 0.08,    // Anteil der Range, der postflop gegen eine Bet raist (ohne vorherigen Check)
});

/** Zuordnung Modellparameter → Profilkennzahl. */
const STAT_OF = {
  limpRaise: 'limpRaise', fourBet: 'fourBetOpener', foldTo4Bet: 'foldTo4Bet', raiseVsBet: 'raiseVsBet',
  openLimp: 'openLimp', threeBet: 'threeBet', foldTo3Bet: 'foldTo3Bet', foldToSteal: 'foldToSteal',
  cbetFlop: 'cbetFlop', cbetTurn: 'cbetTurn', foldToCbetFlop: 'foldToCbetFlop', foldToCbetTurn: 'foldToCbetTurn',
  checkRaise: 'checkRaise',
};

function posterior(x, n, base) {
  const a = base * PRIOR_M + x, b = (1 - base) * PRIOR_M + (n - x);
  return { mean: a / (a + b), lo: betaQuantile(0.025, a, b), hi: betaQuantile(0.975, a, b), n };
}

function fixed(v) { return { mean: v, lo: v, hi: v, n: 0, source: 'basis' }; }

/**
 * Parameter eines Gegners.
 * @param {object|null} raw  rohes Profil (memory.rawProfile) oder null
 * @param {'base'|'adaptive'} mode
 * @returns {object} je Parameter {mean, lo, hi, n, source}
 */
export function opponentParams(raw, mode = 'base', o = {}) {
  const out = { rfi: {} };
  const pending = raw && o.now != null && raw.lastSeen != null ? Math.max(0, o.now - raw.lastSeen) : 0;
  const take = (stat, base) => {
    if (mode === 'base' || !raw) return fixed(base);
    let x = 0, n = 0;
    if (raw.rel && o.relevance !== false) {
      const r = relevanceCounts(raw.rel[stat], raw.hands, PROFILE_DEFAULTS, pending);
      x = r.x; n = r.n;
    } else {
      // Profil im Format 0.2.0 (ohne Relevanz-Sicht) bzw. Relevanz-Sicht abgeschaltet (0.4.0, Merkmal relevance = false):
      // hand-gewichtete recent-Sicht wie in 0.2.0
      const R = raw.recent && raw.recent[stat];
      if (R) { const f = Math.pow(Math.pow(0.5, 1 / 300), raw.hands - R[2]); x = R[0] * f; n = R[1] * f; }
    }
    if (n < MIN_N) return { ...fixed(base), n, source: 'basis (zu wenige Beobachtungen)' };
    return { ...posterior(x, n, base), source: 'profil' };
  };
  for (const [pos, b] of Object.entries(BASE.rfi)) out.rfi[pos] = take(`rfi@${pos}`, b);
  for (const [k, stat] of Object.entries(STAT_OF)) out[k] = take(stat, BASE[k]);
  // Call-Breite gegen Open: VPIP − PFR als Näherung (Bandbreite, kein Anteil einer Gelegenheit)
  if (mode === 'adaptive' && raw && raw.stats.vpip && raw.stats.vpip[1] >= MIN_N) {
    const v = raw.stats.vpip, p = raw.stats.pfr || [0, 0];
    const w = Math.max(0.02, Math.min(0.5, v[0] / v[1] - p[0] / Math.max(1, p[1])));
    const n = v[1];
    const shrink = n / (n + PRIOR_M);
    const mean = shrink * w + (1 - shrink) * BASE.callOpen;
    const half = 1.96 * Math.sqrt((mean * (1 - mean)) / n);
    out.callOpen = { mean, lo: Math.max(0.01, mean - half), hi: Math.min(0.6, mean + half), n, source: 'profil (VPIP−PFR)' };
  } else out.callOpen = fixed(BASE.callOpen);
  // Aggression bei Check zu ihm: aus afq (Näherung), sonst Basis
  out.betWhenCheckedTo = mode === 'adaptive' && raw ? take('afq', BASE.betWhenCheckedTo) : fixed(BASE.betWhenCheckedTo);
  out.foldToRaise = fixed(BASE.foldToRaise); // zu selten beobachtbar; bewusst nicht angepasst
  return out;
}

/** Wählt aus Parametern die Variante mean/lo/hi (für Sensitivität). */
export function pickBound(params, bound) {
  const sel = (p) => (p && typeof p === 'object' && 'mean' in p ? p[bound] ?? p.mean : p);
  const out = { rfi: {} };
  for (const [k, v] of Object.entries(params)) {
    if (k === 'rfi') for (const [pos, p] of Object.entries(v)) out.rfi[pos] = sel(p);
    else out[k] = sel(v);
  }
  return out;
}

/** Werte der Basisparameter als einfache Zahlen. */
export function baseValues() { return pickBound(opponentParams(null, 'base'), 'mean'); }
