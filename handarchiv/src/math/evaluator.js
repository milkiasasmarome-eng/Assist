// Handbewertung für 5 bis 7 Karten.
// Ergebnis: Ganzzahl, höher = besser. Aufbau: Kategorie << 20 | fünf 4-Bit-Felder (Rang 0..12).
// Verfahren: Rang-Bitmasken nach Vielfachheit (m0: vorhanden, m1: ≥2, m2: ≥3, m3: =4) und
// Farbmasken; Straßen und Top-Karten über vorberechnete Tabellen mit 8.192 Einträgen.
// In 7 Karten schließen sich Flush und Full House/Vierling aus (5 + 3 > 7 Karten),
// deshalb ist ein Flush ohne Straight Flush sofort die beste Hand.

export const CATEGORY = Object.freeze({
  HIGH_CARD: 0, ONE_PAIR: 1, TWO_PAIR: 2, THREE_OF_A_KIND: 3, STRAIGHT: 4,
  FLUSH: 5, FULL_HOUSE: 6, FOUR_OF_A_KIND: 7, STRAIGHT_FLUSH: 8,
});
export const CATEGORY_NAMES = ['High Card', 'One Pair', 'Two Pair', 'Three of a Kind', 'Straight', 'Flush', 'Full House', 'Four of a Kind', 'Straight Flush'];

const SIZE = 8192;
const POP = new Uint8Array(SIZE);
const HIGH = new Int8Array(SIZE);
const STRAIGHT = new Int8Array(SIZE);
const TOP5 = new Int32Array(SIZE);

(function init() {
  for (let m = 0; m < SIZE; m++) {
    let p = 0, hi = -1;
    for (let r = 0; r < 13; r++) if (m & (1 << r)) { p++; hi = r; }
    POP[m] = p;
    HIGH[m] = hi;
    let s = -1;
    for (let h = 12; h >= 4; h--) if (((m >> (h - 4)) & 31) === 31) { s = h; break; }
    if (s < 0 && (m & 0x100f) === 0x100f) s = 3; // A-2-3-4-5
    STRAIGHT[m] = s;
    let enc = 0, k = 0;
    for (let r = 12; r >= 0 && k < 5; r--) if (m & (1 << r)) { enc |= r << (16 - 4 * k); k++; }
    TOP5[m] = enc;
  }
})();

/** Bewertung aus Masken (Kern, ohne Speicherzugriffe außer Tabellen). */
export function evalMasks(m0, m1, m2, m3, s0, s1, s2, s3) {
  let f = 0;
  if (POP[s0] >= 5) f = s0; else if (POP[s1] >= 5) f = s1; else if (POP[s2] >= 5) f = s2; else if (POP[s3] >= 5) f = s3;
  if (f) {
    const sf = STRAIGHT[f];
    if (sf >= 0) return (8 << 20) | (sf << 16);
    return (5 << 20) | TOP5[f];
  }
  if (m3) {
    const q = HIGH[m3];
    return (7 << 20) | (q << 16) | ((TOP5[m0 & ~(1 << q)] >> 16) << 12);
  }
  if (m2) {
    const t = HIGH[m2];
    const rest = m1 & ~(1 << t);
    if (rest) return (6 << 20) | (t << 16) | (HIGH[rest] << 12);
    const st = STRAIGHT[m0];
    if (st >= 0) return (4 << 20) | (st << 16);
    return (3 << 20) | (t << 16) | ((TOP5[m0 & ~(1 << t)] >> 12) << 8);
  }
  const st = STRAIGHT[m0];
  if (st >= 0) return (4 << 20) | (st << 16);
  if (m1) {
    const p1 = HIGH[m1];
    const r = m1 & ~(1 << p1);
    if (r) {
      const p2 = HIGH[r];
      return (2 << 20) | (p1 << 16) | (p2 << 12) | ((TOP5[m0 & ~(1 << p1) & ~(1 << p2)] >> 16) << 8);
    }
    return (1 << 20) | (p1 << 16) | ((TOP5[m0 & ~(1 << p1)] >> 8) << 4);
  }
  return TOP5[m0];
}

/** Bewertet 5 bis 7 Karten (Array von Kartenzahlen). */
export function evaluate(cards) {
  const n = cards.length;
  if (n < 5 || n > 7) throw new Error('evaluate: 5 bis 7 Karten erwartet');
  let m0 = 0, m1 = 0, m2 = 0, m3 = 0, s0 = 0, s1 = 0, s2 = 0, s3 = 0;
  for (let i = 0; i < n; i++) {
    const c = cards[i];
    const b = 1 << (c >> 2);
    if (m2 & b) m3 |= b; else if (m1 & b) m2 |= b; else if (m0 & b) m1 |= b; else m0 |= b;
    switch (c & 3) { case 0: s0 |= b; break; case 1: s1 |= b; break; case 2: s2 |= b; break; default: s3 |= b; }
  }
  return evalMasks(m0, m1, m2, m3, s0, s1, s2, s3);
}

/**
 * Zustand für schrittweises Hinzufügen von Karten (Enumeration).
 * Int32Array der Länge 8: m0, m1, m2, m3, s0, s1, s2, s3.
 */
export function stateOf(cards) {
  const st = new Int32Array(8);
  for (const c of cards) addCard(st, st, c);
  return st;
}

/** Schreibt in out den Zustand src plus Karte c (out darf src sein). */
export function addCard(out, src, c) {
  const b = 1 << (c >> 2);
  let m0 = src[0], m1 = src[1], m2 = src[2], m3 = src[3];
  if (m2 & b) m3 |= b; else if (m1 & b) m2 |= b; else if (m0 & b) m1 |= b; else m0 |= b;
  out[0] = m0; out[1] = m1; out[2] = m2; out[3] = m3;
  out[4] = src[4]; out[5] = src[5]; out[6] = src[6]; out[7] = src[7];
  out[4 + (c & 3)] |= b;
}

/** Bewertung von Zustand plus zwei Karten (häufigster Fall: Board + Hole Cards). */
export function evalState2(st, a, b) {
  let m0 = st[0], m1 = st[1], m2 = st[2], m3 = st[3], s0 = st[4], s1 = st[5], s2 = st[6], s3 = st[7];
  let x = 1 << (a >> 2);
  if (m2 & x) m3 |= x; else if (m1 & x) m2 |= x; else if (m0 & x) m1 |= x; else m0 |= x;
  switch (a & 3) { case 0: s0 |= x; break; case 1: s1 |= x; break; case 2: s2 |= x; break; default: s3 |= x; }
  x = 1 << (b >> 2);
  if (m2 & x) m3 |= x; else if (m1 & x) m2 |= x; else if (m0 & x) m1 |= x; else m0 |= x;
  switch (b & 3) { case 0: s0 |= x; break; case 1: s1 |= x; break; case 2: s2 |= x; break; default: s3 |= x; }
  return evalMasks(m0, m1, m2, m3, s0, s1, s2, s3);
}

/** Bewertung eines Zustands ohne weitere Karten. */
export function evalState(st) {
  return evalMasks(st[0], st[1], st[2], st[3], st[4], st[5], st[6], st[7]);
}

export const categoryOf = (score) => score >> 20;
export const categoryName = (score) => CATEGORY_NAMES[score >> 20];

/** Lesbare Beschreibung, z. B. "Two Pair, K und 9, Kicker A". */
export function describe(score) {
  const R = '23456789TJQKA';
  const s = (i) => R[(score >> (16 - 4 * i)) & 15];
  const c = score >> 20;
  switch (c) {
    case 8: return s(0) === 'A' ? 'Royal Flush' : `Straight Flush bis ${s(0)}`;
    case 7: return `Four of a Kind ${s(0)}, Kicker ${s(1)}`;
    case 6: return `Full House ${s(0)} über ${s(1)}`;
    case 5: return `Flush ${s(0)}${s(1)}${s(2)}${s(3)}${s(4)}`;
    case 4: return `Straight bis ${s(0)}`;
    case 3: return `Three of a Kind ${s(0)}, Kicker ${s(1)}${s(2)}`;
    case 2: return `Two Pair ${s(0)} und ${s(1)}, Kicker ${s(2)}`;
    case 1: return `One Pair ${s(0)}, Kicker ${s(1)}${s(2)}${s(3)}`;
    default: return `High Card ${s(0)}${s(1)}${s(2)}${s(3)}${s(4)}`;
  }
}

// ---------------------------------------------------------------------------
// Unabhängige Referenzbewertung (bewusst anderes Verfahren: alle 5-Karten-Teilmengen,
// Sortieren und Gruppieren). Langsam, dient nur als Gegenprobe in Tests.

function eval5Ref(c) {
  const ranks = c.map((x) => x >> 2).sort((a, b) => b - a);
  const suits = c.map((x) => x & 3);
  const flush = suits.every((s) => s === suits[0]);
  const uniq = [...new Set(ranks)];
  let straightHigh = -1;
  if (uniq.length === 5) {
    if (ranks[0] - ranks[4] === 4) straightHigh = ranks[0];
    else if (ranks[0] === 12 && ranks[1] === 3 && ranks[4] === 0) straightHigh = 3;
  }
  const cnt = new Map();
  for (const r of ranks) cnt.set(r, (cnt.get(r) || 0) + 1);
  const groups = [...cnt.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const ordered = groups.map((g) => g[0]);
  const shape = groups.map((g) => g[1]).join('');
  let cat;
  if (straightHigh >= 0 && flush) cat = 8;
  else if (shape === '41') cat = 7;
  else if (shape === '32') cat = 6;
  else if (flush) cat = 5;
  else if (straightHigh >= 0) cat = 4;
  else if (shape === '311') cat = 3;
  else if (shape === '221') cat = 2;
  else if (shape === '2111') cat = 1;
  else cat = 0;
  const keys = cat === 8 || cat === 4 ? [straightHigh] : ordered;
  let v = cat << 20;
  keys.forEach((r, i) => { v |= r << (16 - 4 * i); });
  return v;
}

export function evaluateRef(cards) {
  const n = cards.length;
  let best = -1;
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++)
    for (let d = c + 1; d < n; d++) for (let e = d + 1; e < n; e++) {
      const v = eval5Ref([cards[a], cards[b], cards[c], cards[d], cards[e]]);
      if (v > best) best = v;
    }
  return best;
}
