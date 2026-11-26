// Erkennung nachhaltiger Strategieveränderungen je Kennzahl (Bernoulli-GLR über die zeitlich geordnete
// Folge der Gelegenheiten, höchstens eine Beobachtung je Hand). Schwelle aus Simulation unter der
// Nullhypothese: 99,9-%-Quantil je Kennzahl (≈ 14–20 je nach Länge), damit die Fehlalarmrate über alle
// 9 Standardkennzahlen eines Spielers bei ≈ 1 % liegt (nach unabhängiger Prüfung, Befund H-4), plus Mindest-Effekt.

import { extractHand } from '../memory/extract.js';
import { bernoulliChangePoint, wilson } from '../math/statistics.js';

export const CHANGE_DEFAULTS = { minSegment: 30, minEffect: 0.08 };
// Ohne afq: mehrere, voneinander abhängige Beobachtungen je Hand und starke Abhängigkeit von der Gegnermischung
// (Prüfbefund H-4). Alle aufgeführten Kennzahlen haben höchstens eine Gelegenheit je Hand.
export const DEFAULT_CHANGE_STATS = ['vpip', 'pfr', 'rfi', 'openLimp', 'threeBet', 'foldTo3Bet', 'cbetFlop', 'foldToCbetFlop', 'wtsd'];

/** Schwelle für 2·LLR abhängig von der Folgenlänge n (99,9-%-Quantil unter H0, siehe tools/calibrate-change.js). */
export const changeThreshold = (n) => Math.min(21.5, Math.max(16, 18 + 1.5 * Math.log(n / 100)));

/** Ergebnisfolgen je Kennzahl aus chronologisch sortierten Händen eines Spielers. */
export function outcomeSequences(hands, key, stats = DEFAULT_CHANGE_STATS) {
  const seqs = Object.fromEntries(stats.map((s) => [s, []]));
  for (const h of hands) {
    const o = [...extractHand(h).values()].find((x) => x.key === key);
    if (!o) continue;
    for (const s of stats) {
      const v = o.stats[s];
      if (!v || v[1] === 0) continue;
      // höchstens eine Beobachtung je Hand (Unabhängigkeitsannahme der Schwelle): "mindestens ein Treffer"
      seqs[s].push({ ts: h.ts, hit: v[0] > 0 ? 1 : 0, hand: h.id });
    }
  }
  return seqs;
}

/** Prüft jede Folge auf einen Bruchpunkt. */
export function detectChanges(seqs, o = {}) {
  const cfg = { ...CHANGE_DEFAULTS, ...o };
  const out = [];
  for (const [stat, seq] of Object.entries(seqs)) {
    const bits = seq.map((x) => x.hit);
    const cp = bernoulliChangePoint(bits, cfg.minSegment);
    if (!cp || cp.k < 0) { out.push({ stat, n: bits.length, changed: false }); continue; }
    const thr = changeThreshold(bits.length);
    const effect = Math.abs(cp.p2 - cp.p1);
    const changed = cp.stat > thr && effect >= cfg.minEffect;
    const x1 = bits.slice(0, cp.k).reduce((a, b) => a + b, 0), x2 = bits.slice(cp.k).reduce((a, b) => a + b, 0);
    out.push({
      stat, n: bits.length, changed, llr2: +cp.stat.toFixed(2), threshold: +thr.toFixed(2), effect: +effect.toFixed(3),
      before: { rate: cp.p1, n: cp.k, ci95: wilson(x1, cp.k) },
      after: { rate: cp.p2, n: bits.length - cp.k, ci95: wilson(x2, bits.length - cp.k) },
      changeAt: { index: cp.k, ts: seq[cp.k].ts, hand: seq[cp.k].hand },
    });
  }
  return out;
}
