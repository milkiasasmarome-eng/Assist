// Bewertungskennzahlen für Wahrscheinlichkeitsvorhersagen über legale Aktionen.
//  - Log Loss: mittleres −ln p(y) (Untergrenze 1e-15)
//  - Brier Score: Σ_k (p_k − 1[k = y])² je Zeile, gemittelt (illegale Aktionen tragen 0 bei)
//  - Genauigkeit: argmax = y
//  - ECE (Top-Label, Guo et al. 2017): 15 gleich breite Klassen der Konfidenz max_k p_k, Σ (n_b/n)·|Trefferquote − Konfidenz|
//  - Reliability-Bins (klassenweise): alle Paare (Zeile, legale Aktion), 10 gleich breite Klassen von p_k:
//    mittlere Vorhersage gegen beobachtete Häufigkeit; daraus klassenweise ECE
//  - je Spieler: Summen des Log Loss (Grundlage für Bootstrap über Spieler)

import { K, ACTIONS } from './util.js';
import { Rng } from '../core/rng.js';

/**
 * @param {Float64Array} P  n × 5
 * @param {object} ds  Datensatz (y, mask, player, st, phase, players)
 * @param {{idx?:Int32Array|number[], eceBins?:number, relBins?:number}} [o]
 */
export function evaluatePredictions(P, ds, o = {}) {
  const idx = o.idx || null;
  const n = idx ? idx.length : ds.n;
  const eb = o.eceBins ?? 15, rb = o.relBins ?? 10;
  const eN = new Float64Array(eb), eC = new Float64Array(eb), eA = new Float64Array(eb);
  const rN = new Float64Array(rb), rP = new Float64Array(rb), rO = new Float64Array(rb);
  const perPlayerLL = new Float64Array(ds.players.length), perPlayerN = new Float64Array(ds.players.length);
  const st = { 0: [0, 0], 1: [0, 0], 2: [0, 0], 3: [0, 0] };
  let ll = 0, brier = 0, acc = 0, bad = 0;
  for (let t = 0; t < n; t++) {
    const i = idx ? idx[t] : t;
    const y = ds.y[i], m = ds.mask[i];
    let best = -1, bp = -1, sum = 0;
    for (let k = 0; k < K; k++) {
      const p = P[i * K + k];
      if (!(m & (1 << k)) && p !== 0) bad++;
      sum += p;
      if (m & (1 << k)) {
        if (p > bp) { bp = p; best = k; }
        const d = p - (k === y ? 1 : 0);
        brier += d * d;
        const b = Math.min(rb - 1, Math.floor(p * rb));
        rN[b]++; rP[b] += p; rO[b] += k === y ? 1 : 0;
      }
    }
    if (Math.abs(sum - 1) > 1e-9) bad++;
    const l = -Math.log(Math.max(1e-15, P[i * K + y]));
    ll += l;
    if (best === y) acc++;
    const b = Math.min(eb - 1, Math.floor(bp * eb));
    eN[b]++; eC[b] += bp; eA[b] += best === y ? 1 : 0;
    perPlayerLL[ds.player[i]] += l; perPlayerN[ds.player[i]]++;
    st[ds.st[i]][0] += l; st[ds.st[i]][1]++;
  }
  let ece = 0, cece = 0;
  for (let b = 0; b < eb; b++) if (eN[b]) ece += (eN[b] / n) * Math.abs(eA[b] / eN[b] - eC[b] / eN[b]);
  const pairs = rN.reduce((a, v) => a + v, 0);
  const reliability = [];
  for (let b = 0; b < rb; b++) {
    if (rN[b]) cece += (rN[b] / pairs) * Math.abs(rO[b] / rN[b] - rP[b] / rN[b]);
    reliability.push({ bin: `${(b / rb).toFixed(1)}–${((b + 1) / rb).toFixed(1)}`, n: rN[b], meanPred: rN[b] ? rP[b] / rN[b] : null, observed: rN[b] ? rO[b] / rN[b] : null });
  }
  const confidence = [];
  for (let b = 0; b < eb; b++) if (eN[b]) confidence.push({ bin: `${(b / eb).toFixed(3)}–${((b + 1) / eb).toFixed(3)}`, n: eN[b], confidence: eC[b] / eN[b], accuracy: eA[b] / eN[b] });
  const byStreet = {};
  for (const [s, [a, c]] of Object.entries(st)) if (c) byStreet[['preflop', 'flop', 'turn', 'river'][s]] = { n: c, logLoss: a / c };
  return {
    n, logLoss: ll / n, brier: brier / n, accuracy: acc / n, ece, classwiseEce: cece, invalidRows: bad,
    byStreet, reliability, confidence, perPlayer: { ll: perPlayerLL, n: perPlayerN },
  };
}

/**
 * Gepaarter Bootstrap über Spieler: Δ = (ΣLL_A − ΣLL_B) / Σn über eine Stichprobe von Spielern mit Zurücklegen.
 * @param {{ll:Float64Array,n:Float64Array}} a  @param {{ll:Float64Array,n:Float64Array}} b  (gleiche Spieler, gleiche Zeilen)
 */
export function bootstrapDelta(a, b, { B = 2000, seed = 'ml-boot', level = 0.95 } = {}) {
  const players = [];
  for (let p = 0; p < a.n.length; p++) if (a.n[p] > 0) {
    if (a.n[p] !== b.n[p]) throw new Error('bootstrapDelta: Zeilenzahlen je Spieler verschieden');
    players.push(p);
  }
  const P = players.length;
  const d = players.map((p) => a.ll[p] - b.ll[p]), n = players.map((p) => a.n[p]);
  const point = d.reduce((s, v) => s + v, 0) / n.reduce((s, v) => s + v, 0);
  const rng = new Rng(seed);
  const stats = new Float64Array(B);
  for (let r = 0; r < B; r++) {
    let sd = 0, sn = 0;
    for (let q = 0; q < P; q++) { const j = rng.int(P); sd += d[j]; sn += n[j]; }
    stats[r] = sd / sn;
  }
  stats.sort();
  const lo = stats[Math.floor(((1 - level) / 2) * B)], hi = stats[Math.min(B - 1, Math.ceil((1 - (1 - level) / 2) * B) - 1)];
  const better = d.filter((v) => v < 0).length;
  return { delta: point, lo, hi, players: P, playersBetter: better, B, level };
}

/** Konfusionsmatrix (Zeilen = beobachtet, Spalten = argmax). */
export function confusion(P, ds) {
  const M = ACTIONS.map(() => new Array(K).fill(0));
  for (let i = 0; i < ds.n; i++) {
    let best = 0, bp = -1;
    for (let k = 0; k < K; k++) if (P[i * K + k] > bp) { bp = P[i * K + k]; best = k; }
    M[ds.y[i]][best]++;
  }
  return M;
}
