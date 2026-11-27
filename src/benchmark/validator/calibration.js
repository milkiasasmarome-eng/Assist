// System C (Prototyp) – Kalibrierungskennzahlen für Wahrscheinlichkeitsvorhersagen (z. B. P(Fold)), Spezifikation Abschnitt 6.6.
// Brier-Score, Log Loss (p auf [ε, 1 − ε] begrenzt), ECE über Blöcke gleicher Besetzung mit Mindestblockgröße (L-49),
// Zuverlässigkeitsdiagramm (Blockmittel gegen beobachtete Häufigkeit) und Blocktest (z-Wert mit der Varianz Σ p(1 − p) der
// Poisson-Binomialverteilung, Holm-korrigiert über alle Blöcke aller Kontexte eines Berichts). Urteil je Kontext: "kalibriert", "nicht kalibriert", "zu wenig Daten".

import { normCdf, holm } from './stats.js';

export const CALIBRATION_DEFAULTS = Object.freeze({ minBlock: 50, maxBlocks: 10, eceMax: 0.05, alpha: 0.01, eps: 1e-12 });

export function brier(ps, ys) {
  let s = 0;
  for (let i = 0; i < ps.length; i++) s += (ps[i] - ys[i]) ** 2;
  return s / ps.length;
}

export function logLoss(ps, ys, eps = CALIBRATION_DEFAULTS.eps) {
  let s = 0;
  for (let i = 0; i < ps.length; i++) { const p = Math.min(1 - eps, Math.max(eps, ps[i])); s -= ys[i] ? Math.log(p) : Math.log(1 - p); }
  return s / ps.length;
}

/** Blöcke gleicher Besetzung nach aufsteigender Vorhersage; jeder Block hat mindestens minBlock Beobachtungen. */
export function reliabilityBlocks(ps, ys, o = {}) {
  const { minBlock, maxBlocks } = { ...CALIBRATION_DEFAULTS, ...o };
  const n = ps.length;
  const B = Math.min(maxBlocks, Math.floor(n / minBlock));
  if (B < 1) return null;
  const idx = [...Array(n).keys()].sort((a, b) => ps[a] - ps[b] || a - b);
  const blocks = [];
  for (let b = 0; b < B; b++) {
    const from = Math.round((b * n) / B), to = Math.round(((b + 1) * n) / B);
    let sp = 0, sy = 0, v = 0;
    for (let k = from; k < to; k++) { const i = idx[k]; sp += ps[i]; sy += ys[i]; v += ps[i] * (1 - ps[i]); }
    const m = to - from;
    const z = v > 0 ? (sy - sp) / Math.sqrt(v) : (sy === sp ? 0 : Infinity);
    blocks.push({ n: m, pLo: ps[idx[from]], pHi: ps[idx[to - 1]], meanPredicted: sp / m, observed: sy / m, z, p: 2 * (1 - normCdf(Math.abs(z))) });
  }
  return blocks;
}

export function ece(blocks) {
  const n = blocks.reduce((s, b) => s + b.n, 0);
  return blocks.reduce((s, b) => s + (b.n / n) * Math.abs(b.meanPredicted - b.observed), 0);
}

/**
 * Kalibrierungsbericht gesamt und je Kontext. Die Holm-Korrektur der Blocktests läuft über die Familie ALLER Blöcke aller
 * Kontexte (Fehlalarmrate je Bericht ≤ α); der Gesamtbericht bildet eine eigene Familie.
 * @param {number[]} ps @param {(0|1)[]} ys @param {string[]} [contexts]
 */
export function calibrationReport(ps, ys, contexts = null, o = {}) {
  const opt = { ...CALIBRATION_DEFAULTS, ...o };
  const build = (P, Y) => {
    const blocks = reliabilityBlocks(P, Y, opt);
    if (!blocks) return { n: P.length, verdict: 'zu wenig Daten', reason: `weniger als ${opt.minBlock} Beobachtungen`, blocks: [] };
    return { n: P.length, brier: brier(P, Y), logLoss: logLoss(P, Y, opt.eps), ece: ece(blocks), blocks };
  };
  const judge = (reports) => {
    const all = reports.flatMap((r) => r.blocks);
    if (!all.length) return;
    const h = holm(all.map((b) => b.p), opt.alpha);
    all.forEach((b, i) => { b.pHolm = h.adjusted[i]; b.significant = h.reject[i]; });
    for (const r of reports) {
      if (!r.blocks.length) continue;
      const bad = r.ece > opt.eceMax || r.blocks.some((b) => b.significant);
      r.verdict = bad ? 'nicht kalibriert' : 'kalibriert';
      r.criteria = { eceMax: opt.eceMax, alphaHolm: opt.alpha, minBlock: opt.minBlock, holmFamilyBlocks: all.length };
    }
  };
  const overall = build(ps, ys);
  judge([overall]);
  const out = { overall, contexts: {} };
  if (contexts) {
    const groups = new Map();
    contexts.forEach((c, i) => { const g = groups.get(c) || []; g.push(i); groups.set(c, g); });
    for (const [c, ii] of groups) out.contexts[c] = build(ii.map((i) => ps[i]), ii.map((i) => ys[i]));
    judge(Object.values(out.contexts));
  }
  return out;
}
