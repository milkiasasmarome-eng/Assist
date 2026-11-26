// Ranges: Gewicht je Startkombination (1.326 Einträge, Gewicht 0..1).
// Notation: "AA", "AKs", "AKo", "AK", "22+", "A2s+", "ATo+", "55-99", "A2s-A5s", "AhKh",
// Gewichte "AKs:0.5" oder "AKs:50%", "random"/"any"/"100%" für alle Hände.

import { ALL_COMBOS, RANKS, comboIndex, combosOfClass, classOf, parseCards, CLASSES, cardStr } from '../core/cards.js';

export class Range {
  constructor(weights) {
    this.w = weights ? Float64Array.from(weights) : new Float64Array(1326);
  }

  static all() {
    const r = new Range();
    r.w.fill(1);
    return r;
  }

  /** Range aus Notation. Wirft mit verständlicher Meldung bei Syntaxfehlern. */
  static parse(text) {
    const r = new Range();
    const tokens = String(text).split(/[\s,;]+/).filter(Boolean);
    for (const tok of tokens) {
      let [body, wt] = tok.split(':');
      let weight = 1;
      if (wt !== undefined) {
        weight = wt.endsWith('%') ? Number(wt.slice(0, -1)) / 100 : Number(wt);
        if (!(weight >= 0 && weight <= 1)) throw new Error(`Ungültiges Gewicht in "${tok}"`);
      }
      for (const idx of expandToken(body)) r.w[idx] = Math.max(r.w[idx], weight);
    }
    return r;
  }

  /** Range aus einzelnen Kombinationen [[a,b], ...]. */
  static fromCombos(list, weight = 1) {
    const r = new Range();
    for (const [a, b] of list) r.w[comboIndex(a, b)] = weight;
    return r;
  }

  clone() { return new Range(this.w); }

  /** Kombinationen mit Gewicht > 0, ohne Karten aus dead. */
  combos(dead = []) {
    const blocked = new Uint8Array(52);
    for (const c of dead) blocked[c] = 1;
    const out = [];
    for (let i = 0; i < 1326; i++) {
      const w = this.w[i];
      if (w <= 0) continue;
      const [a, b] = ALL_COMBOS[i];
      if (blocked[a] || blocked[b]) continue;
      out.push({ a, b, w, idx: i });
    }
    return out;
  }

  /** Summe der Gewichte (= Anzahl Kombinationen bei Gewicht 1), optional nach Card Removal. */
  count(dead = []) {
    let s = 0;
    for (const c of this.combos(dead)) s += c.w;
    return s;
  }

  /** Anteil an allen 1.326 Kombinationen. */
  fraction() {
    let s = 0;
    for (let i = 0; i < 1326; i++) s += this.w[i];
    return s / 1326;
  }

  /** Gewicht je Klasse (Mittel über ihre Kombinationen) für die 13×13-Matrix. */
  classWeights() {
    const out = {};
    for (const cls of CLASSES) {
      const cs = combosOfClass(cls);
      let s = 0;
      for (const [a, b] of cs) s += this.w[comboIndex(a, b)];
      out[cls] = s / cs.length;
    }
    return out;
  }

  /** Kompakte Klassenliste, z. B. "AA,KK,AKs,AQs:0.5". */
  toString() {
    const parts = [];
    for (const [cls, w] of Object.entries(this.classWeights())) {
      if (w <= 0) continue;
      parts.push(w >= 0.9999 ? cls : `${cls}:${round(w)}`);
    }
    return parts.join(',');
  }

  /** Ersetzt jedes Gewicht durch f(Gewicht, Kombination). Für Bayes-Aktualisierung. */
  map(f) {
    const r = new Range();
    for (let i = 0; i < 1326; i++) {
      if (this.w[i] > 0) r.w[i] = Math.max(0, Math.min(1, f(this.w[i], ALL_COMBOS[i], i)));
    }
    return r;
  }
}

const round = (x) => Math.round(x * 1000) / 1000;

function expandToken(tokRaw) {
  const tok = tokRaw.trim();
  const low = tok.toLowerCase();
  if (low === 'random' || low === 'any' || low === '100%' || low === 'xx') return [...Array(1326).keys()];
  // Konkrete Kombination "AhKh"
  if (/^[2-9TJQKA][cdhs][2-9TJQKA][cdhs]$/i.test(tok)) {
    const [a, b] = parseCards(tok);
    return [comboIndex(a, b)];
  }
  // Bereich "55-99" oder "A2s-A5s"
  if (tok.includes('-')) {
    const [x, y] = tok.toUpperCase().split('-');
    return rangeBetween(normCls(x), normCls(y), tok);
  }
  const t = tok.toUpperCase();
  const plus = t.endsWith('+');
  const base = plus ? t.slice(0, -1) : t;
  const m = /^([2-9TJQKA])([2-9TJQKA])([SO]?)$/.exec(base);
  if (!m) throw new Error(`Unbekannte Range-Notation: "${tokRaw}"`);
  const r1 = RANKS.indexOf(m[1]), r2 = RANKS.indexOf(m[2]);
  const kind = m[3].toLowerCase();
  const hi = Math.max(r1, r2), lo = Math.min(r1, r2);
  const classes = [];
  if (hi === lo) {
    if (kind) throw new Error(`Paar ohne s/o: "${tokRaw}"`);
    if (plus) for (let r = lo; r <= 12; r++) classes.push(RANKS[r] + RANKS[r]);
    else classes.push(RANKS[hi] + RANKS[hi]);
  } else {
    const kinds = kind ? [kind] : ['s', 'o'];
    const top = plus ? hi - 1 : lo;
    for (let r = lo; r <= top; r++) for (const k of kinds) classes.push(RANKS[hi] + RANKS[r] + k);
  }
  return classesToIdx(classes);
}

function normCls(s) {
  const m = /^([2-9TJQKA])([2-9TJQKA])([SO]?)$/.exec(s);
  if (!m) throw new Error(`Unbekannte Range-Notation: "${s}"`);
  const r1 = RANKS.indexOf(m[1]), r2 = RANKS.indexOf(m[2]);
  return { hi: Math.max(r1, r2), lo: Math.min(r1, r2), kind: m[3].toLowerCase() };
}

function rangeBetween(a, b, tok) {
  const classes = [];
  if (a.hi === a.lo && b.hi === b.lo) {
    const from = Math.min(a.hi, b.hi), to = Math.max(a.hi, b.hi);
    for (let r = from; r <= to; r++) classes.push(RANKS[r] + RANKS[r]);
    return classesToIdx(classes);
  }
  if (a.hi !== b.hi || a.kind !== b.kind || a.hi === a.lo || b.hi === b.lo) {
    throw new Error(`Bereich muss gleiche hohe Karte und gleiche Art haben: "${tok}"`);
  }
  const from = Math.min(a.lo, b.lo), to = Math.max(a.lo, b.lo);
  const kinds = a.kind ? [a.kind] : ['s', 'o'];
  for (let r = from; r <= to; r++) for (const k of kinds) classes.push(RANKS[a.hi] + RANKS[r] + k);
  return classesToIdx(classes);
}

function classesToIdx(classes) {
  const out = [];
  for (const cls of classes) for (const [a, b] of combosOfClass(cls)) out.push(comboIndex(a, b));
  return out;
}

/**
 * Blocker-Effekt: wie viel einer Range durch bekannte Karten entfällt.
 * @returns {{before:number, after:number, removed:number, removedShare:number}}
 */
export function blockerEffect(range, blockers) {
  const before = range.count();
  const after = range.count(blockers);
  return { before, after, removed: before - after, removedShare: before > 0 ? (before - after) / before : 0 };
}

/** Anzahl Kombinationen einer Klasse nach Card Removal (z. B. AK bei Ass auf dem Board → 12). */
export function classCombosLeft(cls, dead) {
  const blocked = new Set(dead);
  return combosOfClass(cls).filter(([a, b]) => !blocked.has(a) && !blocked.has(b)).length;
}

export { classOf, cardStr };

import { PREFLOP_VS_RANDOM } from './data/preflop.js';

/** Rangfolge der 169 Klassen nach Equity gegen eine zufällige Hand (Index 0 = AA). */
export const PREFLOP_ORDER = PREFLOP_VS_RANDOM.map((r) => r.cls);
const PERCENTILE = new Map(PREFLOP_VS_RANDOM.map((r) => [r.cls, r.topPct]));

/** Anteil aller Kombinationen, die mindestens so stark sind wie diese Klasse (0..1, AA ≈ 0,0045). */
export function classPercentile(cls) {
  const p = PERCENTILE.get(cls);
  if (p === undefined) throw new Error(`Unbekannte Klasse ${cls}`);
  return p;
}

/** Range der stärksten p Prozent (0..1) nach Equity gegen eine zufällige Hand. */
export function topPercent(p) {
  const r = new Range();
  for (const row of PREFLOP_VS_RANDOM) {
    if (row.topPct - row.combos / 1326 >= p - 1e-12) break;
    for (const [a, b] of combosOfClass(row.cls)) r.w[comboIndex(a, b)] = 1;
  }
  return r;
}
