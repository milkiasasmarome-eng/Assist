// Karten als Ganzzahlen 0..51: Karte = Rang * 4 + Farbe.
// Rang 0 = Zwei ... 12 = Ass. Farbe 0 = c (Kreuz), 1 = d (Karo), 2 = h (Herz), 3 = s (Pik).

export const RANKS = '23456789TJQKA';
export const SUITS = 'cdhs';

/** @param {number} c */
export const rankOf = (c) => c >> 2;
/** @param {number} c */
export const suitOf = (c) => c & 3;

/** Wandelt "Ah" in 50 um. Wirft bei ungültiger Eingabe. */
export function parseCard(s) {
  if (typeof s !== 'string' || s.length !== 2) throw new Error(`Ungültige Karte: ${s}`);
  const r = RANKS.indexOf(s[0].toUpperCase());
  const u = SUITS.indexOf(s[1].toLowerCase());
  if (r < 0 || u < 0) throw new Error(`Ungültige Karte: ${s}`);
  return r * 4 + u;
}

/**
 * Wandelt "AhKd", "Ah Kd", ["Ah","Kd"] oder [50, 45] in ein Array von Kartenzahlen.
 * Prüft auf doppelte Karten.
 */
export function parseCards(input) {
  let out;
  if (Array.isArray(input)) {
    out = input.map((x) => (typeof x === 'number' ? checkInt(x) : parseCard(x)));
  } else if (typeof input === 'string') {
    const t = input.replace(/[\s,]+/g, '');
    if (t.length % 2) throw new Error(`Ungültige Kartenfolge: ${input}`);
    out = [];
    for (let i = 0; i < t.length; i += 2) out.push(parseCard(t.slice(i, i + 2)));
  } else {
    throw new Error('Karten erwartet');
  }
  const seen = new Set();
  for (const c of out) {
    if (seen.has(c)) throw new Error(`Doppelte Karte: ${cardStr(c)}`);
    seen.add(c);
  }
  return out;
}

function checkInt(x) {
  if (!Number.isInteger(x) || x < 0 || x > 51) throw new Error(`Ungültige Kartenzahl: ${x}`);
  return x;
}

export const cardStr = (c) => RANKS[c >> 2] + SUITS[c & 3];
export const cardsStr = (cs) => cs.map(cardStr).join('');

/** Bitmaske (BigInt-frei): zwei 26-Bit-Hälften wären umständlich, daher Set-basierte Hilfen. */
export function deckWithout(excluded) {
  const ex = new Uint8Array(52);
  for (const c of excluded) ex[c] = 1;
  const d = [];
  for (let c = 0; c < 52; c++) if (!ex[c]) d.push(c);
  return d;
}

/** Alle 1.326 Startkombinationen als [hoch, niedrig] (nach Kartenzahl). */
export const ALL_COMBOS = (() => {
  const a = [];
  for (let i = 51; i >= 1; i--) for (let j = i - 1; j >= 0; j--) a.push([i, j]);
  return a;
})();

/** Index 0..1325 einer Kombination (unabhängig von der Reihenfolge). */
export function comboIndex(a, b) {
  const hi = Math.max(a, b), lo = Math.min(a, b);
  // Zeilen hi = 51..1, innerhalb lo = hi-1..0
  let idx = 0;
  for (let h = 51; h > hi; h--) idx += h;
  return idx + (hi - 1 - lo);
}

/** Klassenname einer Kombination: "AA", "AKs", "AKo". */
export function classOf(a, b) {
  let r1 = a >> 2, r2 = b >> 2;
  if (r1 < r2) [r1, r2] = [r2, r1];
  if (r1 === r2) return RANKS[r1] + RANKS[r2];
  return RANKS[r1] + RANKS[r2] + ((a & 3) === (b & 3) ? 's' : 'o');
}

/** Die 169 Startklassen in Matrix-Reihenfolge (Zeile = hoher Rang absteigend). */
export const CLASSES = (() => {
  const out = [];
  for (let i = 12; i >= 0; i--) {
    for (let j = 12; j >= 0; j--) {
      if (i === j) out.push(RANKS[i] + RANKS[j]);
      else if (j < i) out.push(RANKS[i] + RANKS[j] + 's');
      else out.push(RANKS[j] + RANKS[i] + 'o');
    }
  }
  return out;
})();

/** Alle Kombinationen einer Klasse ("AKs" → 4, "AKo" → 12, "AA" → 6). */
export function combosOfClass(cls) {
  const r1 = RANKS.indexOf(cls[0]), r2 = RANKS.indexOf(cls[1]);
  if (r1 < 0 || r2 < 0) throw new Error(`Ungültige Klasse: ${cls}`);
  const kind = cls.length === 2 ? 'p' : cls[2];
  const out = [];
  if (r1 === r2) {
    if (cls.length !== 2) throw new Error(`Ungültige Klasse: ${cls}`);
    for (let s1 = 0; s1 < 4; s1++) for (let s2 = s1 + 1; s2 < 4; s2++) out.push([r1 * 4 + s2, r1 * 4 + s1]);
    return out;
  }
  if (kind !== 's' && kind !== 'o') throw new Error(`Ungültige Klasse: ${cls}`);
  const hi = Math.max(r1, r2), lo = Math.min(r1, r2);
  for (let s1 = 0; s1 < 4; s1++) {
    for (let s2 = 0; s2 < 4; s2++) {
      if ((kind === 's') !== (s1 === s2)) continue;
      out.push([hi * 4 + s1, lo * 4 + s2]);
    }
  }
  return out;
}

/** Binomialkoeffizient für kleine Werte (exakt bis 2^53). */
export function choose(n, k) {
  if (k < 0 || k > n) return 0;
  k = Math.min(k, n - k);
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
}
