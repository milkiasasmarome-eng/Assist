// ML-Profil (pai.mlprofile/1): online, chronologisch fortgeschriebene Zählungen eines Spielers aus
// abgeschlossenen Händen. Enthält die Profilkennzahlen (wie src/memory/profile.js, lifetime) und zusätzlich
// Aktionszähler je Entscheidungssituation (gesamt und exponentiell vergessen). Ein Profil wird erst NACH einer
// Hand fortgeschrieben; Merkmale einer Entscheidung sehen daher nur frühere Hände.

import { extractHand } from '../memory/extract.js';
import { publicView } from '../data/hand.js';
import { situationOf } from '../patterns/miner.js';
import { ACTION_INDEX, K } from './util.js';

export const ML_PROFILE_FORMAT = 'pai.mlprofile/1';

/** Profilkennzahlen, die das ML-Profil führt (Schlüssel aus STAT_DEFS in extract.js). */
export const TRACKED_STATS = ['vpip', 'pfr', 'rfi', 'openLimp', 'overlimp', 'threeBet', 'foldTo3Bet', 'limpCall', 'blindDefense',
  'cbetFlop', 'foldToCbetFlop', 'checkRaise', 'donkFlop', 'doubleBarrel', 'wtsd', 'afq'];
const TRACKED = new Set(TRACKED_STATS);

/** Halbwertszeiten (in Entscheidungen des Spielers) der vergessenden Situationszähler. */
export const HALF_LIVES = [100, 400];

export function newMLProfile() {
  return { format: ML_PROFILE_FORMAT, hands: 0, decisions: 0, stats: {}, sit: {}, rec: Object.fromEntries(HALF_LIVES.map((H) => [H, {}])) };
}

/**
 * Schreibt ein Profil mit der Beobachtung einer abgeschlossenen Hand fort (Ausgabe von extractHand für den Spieler).
 * Hände müssen je Spieler zeitlich aufsteigend kommen.
 */
export function updateMLProfile(p, obs) {
  p.hands++;
  for (const k in obs.stats) {
    if (!TRACKED.has(k)) continue;
    const [x, n] = obs.stats[k];
    const L = p.stats[k] || (p.stats[k] = [0, 0]);
    L[0] += x; L[1] += n;
  }
  for (const e of obs.events) {
    const a = ACTION_INDEX[e.action];
    const sit = situationOf(e);
    const c = p.sit[sit] || (p.sit[sit] = [0, 0, 0, 0, 0]);
    c[a]++;
    for (const H of HALF_LIVES) {
      const R = p.rec[H][sit] || (p.rec[H][sit] = [0, 0, 0, 0, 0, p.decisions]);
      const f = Math.pow(0.5, (p.decisions - R[K]) / H);
      for (let k = 0; k < K; k++) R[k] *= f;
      R[a] += 1;
      R[K] = p.decisions;
    }
    p.decisions++;
  }
  return p;
}

/** Vergessene Zähler einer Situation zum aktuellen Stand (Entscheidung Nr. p.decisions). */
export function decayedCounts(p, H, sit) {
  const out = new Float64Array(K);
  const R = p.rec && p.rec[H] && p.rec[H][sit];
  if (!R) return out;
  const f = Math.pow(0.5, (p.decisions - R[K]) / H);
  for (let k = 0; k < K; k++) out[k] = R[k] * f;
  return out;
}

const cache = new WeakMap();

/**
 * Normalisiert ein Profil: pai.mlprofile/1 unverändert; ein Profil aus src/memory/profile.js ({stats:{k:[x,n]}, hands})
 * oder eine Profilsicht aus viewProfile ({stats:{k:{x,n}}, hands}) wird übernommen – dann OHNE Situationszähler
 * (Merkmale der Situation fallen auf den Populations-Prior zurück). null/undefined ⇒ leeres Profil.
 */
export function asMLProfile(p) {
  if (!p) return EMPTY;
  if (p.format === ML_PROFILE_FORMAT) return p;
  if (cache.has(p)) return cache.get(p);
  const out = newMLProfile();
  out.hands = Number.isFinite(p.hands) ? p.hands : 0;
  out.decisions = Number.isFinite(p.decisions) ? p.decisions : 0;
  out.source = 'memory-profile';
  for (const k of TRACKED_STATS) {
    const v = p.stats && p.stats[k];
    if (Array.isArray(v)) out.stats[k] = [v[0], v[1]];
    else if (v && Number.isFinite(v.x) && Number.isFinite(v.n)) out.stats[k] = [v.x, v.n];
  }
  cache.set(p, out);
  return out;
}
const EMPTY = Object.freeze({ ...newMLProfile(), stats: Object.freeze({}), sit: Object.freeze({}) });

/** ML-Profil eines Spielers aus Rohdaten-Händen (chronologisch, Oracle wird entfernt). */
export function mlProfileFromHands(hands, key) {
  const p = newMLProfile();
  const sorted = [...hands].sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const h of sorted) {
    for (const o of extractHand(publicView(h)).values()) if (o.key === key) updateMLProfile(p, o);
  }
  return p;
}
