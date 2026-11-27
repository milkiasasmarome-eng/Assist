// Modul G – Range-Modell eines Gegners aus seiner öffentlichen Aktionslinie.
//
// Preflop: Bänder der Equity-Rangfolge (gegen eine zufällige Hand), Breiten aus dem Gegnermodell
// (Basis oder adaptiv). Postflop: Bayes-Aktualisierung je Aktion mit Likelihoods über die Handstärke
// auf dem aktuellen Board (Perzentil gegen alle möglichen Hände, plus Draw-Zuschlag).
// Alle Annahmen sind Modellannahmen (Methode "model"), kein Solver.

import { Range } from '../math/ranges.js';
import { PREFLOP_VS_RANDOM } from '../math/data/preflop.js';
import { ALL_COMBOS, combosOfClass, comboIndex } from '../core/cards.js';
import { evaluate } from '../math/evaluator.js';

const CLASS_ROWS = PREFLOP_VS_RANDOM.map((r) => ({ cls: r.cls, end: r.topPct, start: r.topPct - r.combos / 1326, combos: combosOfClass(r.cls) }));

/** Range aus einem Band der Rangfolge [lo, hi] (Anteile aller Hände), Klassen anteilig gewichtet. */
export function bandRange(lo, hi, weight = 1) {
  const r = new Range();
  lo = Math.max(0, lo); hi = Math.min(1, hi);
  if (hi <= lo) return r;
  for (const row of CLASS_ROWS) {
    const ov = Math.min(hi, row.end) - Math.max(lo, row.start);
    if (ov <= 0) continue;
    const w = weight * Math.min(1, ov / (row.end - row.start));
    for (const [a, b] of row.combos) { const i = comboIndex(a, b); r.w[i] = Math.max(r.w[i], w); }
  }
  return r;
}

/** Fügt Klassen mit Gewicht hinzu (z. B. aus einer gestützten Hypothese "limpt mit Premium-Händen"). */
export function addClasses(range, classes, weight) {
  for (const cls of classes) for (const [a, b] of combosOfClass(cls)) { const i = comboIndex(a, b); range.w[i] = Math.max(range.w[i], weight); }
  return range;
}

/** Belastbare Schlussfolgerung (gezielte Muster): Klassen mit eigenem Gewicht je Klasse oder gemeinsamem Gewicht p. */
function addHypothesis(range, h) {
  if (h.classWeights) { for (const [cls, w] of Object.entries(h.classWeights)) if (w > 0) addClasses(range, [cls], Math.min(1, w)); }
  else addClasses(range, h.classes, h.p);
}

/**
 * Klassifiziert die Preflop-Linie eines Spielers aus den öffentlichen Aktionen.
 * @returns {{kind:string, level:number, pos:string, limpersBefore:number, facedSteal:boolean}}
 */
export function preflopLine(actions, seat, positions) {
  let raises = 0, limpers = 0, kind = 'none', level = 0, limpersBefore = 0, facedSteal = false, firstRaiserPos = null, voluntaryBefore = 0;
  for (const a of actions) {
    if (a.st !== 0) break;
    if (a.type === 'ante' || a.type === 'sb' || a.type === 'bb') continue;
    if (a.seat === seat) {
      if (a.type === 'raise') { kind = raises === 0 ? (limpers ? 'iso' : 'open') : 'reraise'; level = raises + 1; limpersBefore = limpers; }
      else if (a.type === 'call') { kind = raises === 0 ? 'limp' : raises === 1 ? (kind === 'limp' ? 'limp-call' : 'call-open') : 'call-3bet'; level = raises; facedSteal = raises === 1 && ['CO', 'BTN', 'SB'].includes(firstRaiserPos) && voluntaryBefore === 0; }
      else if (a.type === 'check') kind = 'check';
      else if (a.type === 'fold') kind = 'fold';
    }
    if (a.type === 'raise') { if (raises === 0) firstRaiserPos = positions.get(a.seat); raises++; }
    else if (a.type === 'call' && raises === 0) limpers++;
    else if (a.type === 'call' && raises === 1 && a.seat !== seat) voluntaryBefore++;
  }
  return { kind, level, pos: positions.get(seat), limpersBefore, facedSteal };
}

/**
 * Preflop-Range aus Linie und Parametern (Zahlenwerte, z. B. pickBound(...,'mean')).
 * @param {object} line  aus preflopLine
 * @param {object} p     Parameter
 * @param {{limpPremium?:{classes:string[], p?:number, classWeights?:object}, flatPremium?:object}} [hyp] belastbare Schlussfolgerungen
 */
export function preflopRange(line, p, hyp = {}) {
  const rfi = p.rfi[line.pos] ?? 0.2;
  switch (line.kind) {
    case 'open': return bandRange(0, Math.max(0.02, rfi));
    case 'iso': return bandRange(0, Math.max(0.03, rfi * 0.6));
    case 'reraise': return line.level >= 3 ? bandRange(0, 0.03) : bandRange(0, Math.max(0.02, p.threeBet));
    case 'call-open': {
      const w = line.facedSteal ? p.callOpen * 1.6 : p.callOpen;
      const r = bandRange(Math.min(p.threeBet, 0.1), Math.min(p.threeBet, 0.1) + w);
      if (hyp.flatPremium) addHypothesis(r, hyp.flatPremium);
      return r;
    }
    case 'call-3bet': {
      const cont = Math.max(0.02, rfi * (1 - p.foldTo3Bet));
      return bandRange(0.02, Math.max(0.04, cont));
    }
    case 'limp':
    case 'limp-call': {
      const r = bandRange(rfi, rfi + Math.max(0.03, p.openLimp));
      if (hyp.limpPremium) addHypothesis(r, hyp.limpPremium);
      return r;
    }
    case 'check': return bandRange(0.06, 1); // BB checkt: alles außer den Händen, die er raisen würde
    default: return bandRange(0, 1);
  }
}

// ---------------------------------------------------------------------------
// Postflop: Handstärke je Kombination und Bayes-Aktualisierung

const boardCache = new Map();
/** Sortierte Bewertungen aller Kombinationen auf einem Board (Perzentil-Grundlage). */
function boardScores(board) {
  const key = board.join(',');
  let s = boardCache.get(key);
  if (s) return s;
  const dead = new Uint8Array(52);
  for (const c of board) dead[c] = 1;
  const arr = [];
  for (const [a, b] of ALL_COMBOS) if (!dead[a] && !dead[b]) arr.push(evaluate([a, b, ...board]));
  s = Int32Array.from(arr).sort();
  if (boardCache.size > 200) boardCache.clear();
  boardCache.set(key, s);
  return s;
}

/** Perzentil der Kombination gegen alle möglichen Hände (0 = schwächste, 1 = stärkste). */
export function strength(a, b, board) {
  const s = boardScores(board);
  const v = evaluate([a, b, ...board]);
  let lo = 0, hi = s.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (s[m] < v) lo = m + 1; else hi = m; }
  const below = lo;
  hi = s.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (s[m] <= v) lo = m + 1; else hi = m; }
  let p = (below + (lo - below) / 2) / s.length;
  if (board.length < 5) p = Math.min(0.97, p + drawBonus(a, b, board));
  return p;
}

/** Zuschlag für Draws (nur Flop/Turn): Flush Draw +0,20, Open-Ender +0,15, Gutshot +0,05. */
export function drawBonus(a, b, board) {
  const cards = [a, b, ...board];
  const sc = [0, 0, 0, 0];
  for (const c of cards) sc[c & 3]++;
  let bonus = 0;
  for (let s = 0; s < 4; s++) if (sc[s] === 4 && ((a & 3) === s || (b & 3) === s)) { bonus += 0.2; break; }
  let mask = 0;
  for (const c of cards) mask |= 1 << (c >> 2);
  if (mask & (1 << 12)) mask |= 1 << 13; // Ass auch unten (Bit 13 als "1")
  const hole = (1 << (a >> 2)) | (1 << (b >> 2));
  let windows = 0;
  for (let lo = 0; lo <= 9; lo++) {
    const win = lo === 0 ? ((mask >> 13) & 1) | ((mask & 0xf) << 1) : (mask >> (lo - 1)) & 31;
    let cnt = 0; for (let k = 0; k < 5; k++) if (win & (1 << k)) cnt++;
    const holeWin = lo === 0 ? ((hole >> 12) & 1) | ((hole & 0xf) << 1) : (hole >> (lo - 1)) & 31;
    if (cnt === 4 && holeWin) windows++;
    if (cnt === 5) return bonus; // schon Straße
  }
  bonus += windows >= 2 ? 0.15 : windows === 1 ? 0.05 : 0;
  return bonus;
}

const sigmoid = (x) => 1 / (1 + Math.exp(-x));
const K = 12, EPS = 0.05;

/** Gewichtetes Quantil der Stärke in einer Range (für Schwellen aus Frequenzen). */
function weightedQuantile(items, q) {
  const sorted = [...items].sort((x, y) => x.s - y.s);
  const tot = sorted.reduce((t, x) => t + x.w, 0);
  if (tot <= 0) return 0.5;
  let acc = 0;
  for (const x of sorted) { acc += x.w; if (acc >= q * tot) return x.s; }
  return sorted[sorted.length - 1].s;
}

/**
 * Bayes-Aktualisierung einer Range für eine Aktion auf einem Board.
 * kind: 'bet' (setzt, als niemand gesetzt hat), 'check', 'call' (gegen Einsatz), 'raise' (gegen Einsatz).
 * freq: Modellfrequenz der Aktion (z. B. C-Bet-Rate) – daraus wird die Stärkeschwelle bestimmt.
 */
export function updateRange(range, board, dead, kind, freq) {
  const combos = range.combos([...board, ...dead]);
  if (!combos.length) return range;
  const items = combos.map((c) => ({ c, w: c.w, s: strength(c.a, c.b, board) }));
  const f = Math.min(0.95, Math.max(0.03, freq));
  const out = new Range();
  let theta;
  switch (kind) {
    case 'bet': case 'raise': theta = weightedQuantile(items, 1 - f); break;
    case 'check': theta = weightedQuantile(items, 1 - f); break;
    case 'call': theta = weightedQuantile(items, f); break; // f = Fold-Anteil ⇒ Calls oberhalb
    default: return range;
  }
  for (const x of items) {
    let L;
    if (kind === 'bet' || kind === 'raise') L = EPS + (1 - 2 * EPS) * sigmoid(K * (x.s - theta));
    else if (kind === 'check') L = 1 - (EPS + (1 - 2 * EPS) * sigmoid(K * (x.s - theta)));
    else L = EPS + (1 - 2 * EPS) * sigmoid(K * (x.s - theta));
    out.w[x.c.idx] = x.w * L;
  }
  // auf Maximum 1 normieren (Gewichte sind relative Wahrscheinlichkeiten)
  let mx = 0;
  for (let i = 0; i < 1326; i++) if (out.w[i] > mx) mx = out.w[i];
  if (mx > 0) for (let i = 0; i < 1326; i++) out.w[i] /= mx;
  return out;
}

/** Teil-Range der Hände, die gegen einen Einsatz weiterspielen (oberer Anteil defend nach Stärke). */
export function defendingRange(range, board, dead, defend) {
  const combos = range.combos([...board, ...dead]);
  const items = combos.map((c) => ({ c, w: c.w, s: board.length ? strength(c.a, c.b, board) : preflopStrength(c.a, c.b) }));
  const theta = weightedQuantile(items, 1 - Math.min(1, Math.max(0, defend)));
  const out = new Range();
  for (const x of items) if (x.s >= theta) out.w[x.c.idx] = x.w;
  return out;
}

const PRE = new Map(PREFLOP_VS_RANDOM.map((r) => [r.cls, 1 - r.topPct]));
import { classOf } from '../core/cards.js';
export function preflopStrength(a, b) { return PRE.get(classOf(a, b)); }
