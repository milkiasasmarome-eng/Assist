// System C (Prototyp) – eigene Handbewertung für 5 bis 7 Karten.
//
// Verfahren (bewusst verschieden von PAI, das Rang-Bitmasken nach Vielfachheit mit 8.192er-Tabellen nutzt, und von der
// PAI-Referenz `evaluateRef`, die alle 5-Karten-Teilmengen sortiert): „Histogramm-Verfahren“ direkt auf allen Karten.
//   1. Zählen: Karten je Rang (13 Fächer), je Farbe (4 Fächer) und Rang-je-Farbe (52 Fächer).
//   2. Kategorien in absteigender Rangfolge prüfen, ohne Abkürzungen über Ausschlussargumente:
//      Straight Flush → Four of a Kind → Full House → Flush → Straight → Three of a Kind → Two Pair → One Pair → High Card.
//   3. Wert = Kategorie · 13⁵ + Entscheidungsränge in Basis 13 (Position 1 = wichtigster Rang), z. B. Two Pair (K, 9, Kicker A)
//      = 2·13⁵ + 11·13⁴ + 7·13³ + 12·13². Höherer Wert = bessere Hand; gleicher Wert = Split.
// Die Akkumulator-Klasse erlaubt schnelles Aufzählen (Karte hinzufügen/entfernen, dann bewerten).

export const CATEGORY_NAMES = ['High Card', 'One Pair', 'Two Pair', 'Three of a Kind', 'Straight', 'Flush', 'Full House', 'Four of a Kind', 'Straight Flush'];
const B5 = 13 ** 5;

export class HandAccumulator {
  constructor() {
    this.rc = new Int8Array(13); // Karten je Rang
    this.sc = new Int8Array(4); // Karten je Farbe
    this.sr = new Uint8Array(52); // Rang r in Farbe s vorhanden: Index s·13 + r
    this.n = 0;
  }

  add(c) { const r = (c / 4) | 0, s = c % 4; this.rc[r]++; this.sc[s]++; this.sr[s * 13 + r] = 1; this.n++; }
  remove(c) { const r = (c / 4) | 0, s = c % 4; this.rc[r]--; this.sc[s]--; this.sr[s * 13 + r] = 0; this.n--; }

  /** Wert der besten 5-Karten-Hand aus den enthaltenen 5–7 Karten. */
  value() {
    const rc = this.rc, sc = this.sc, sr = this.sr;
    let fs = -1;
    for (let s = 0; s < 4; s++) if (sc[s] >= 5) fs = s;
    if (fs >= 0) {
      const h = straightHigh(sr, fs * 13);
      if (h >= 0) return 8 * B5 + h * 2197 * 13; // nur der höchste Rang entscheidet
    }
    let quad = -1, t1 = -1, t2 = -1, p1 = -1, p2 = -1;
    for (let r = 12; r >= 0; r--) {
      const k = rc[r];
      if (k === 4) quad = r;
      else if (k === 3) { if (t1 < 0) t1 = r; else if (t2 < 0) t2 = r; }
      else if (k === 2) { if (p1 < 0) p1 = r; else if (p2 < 0) p2 = r; }
    }
    if (quad >= 0) return withKickers(7 * 13 + quad, rc, quad, -1, 1, 4);
    if (t1 >= 0 && (t2 >= 0 || p1 >= 0)) return ((6 * 13 + t1) * 13 + Math.max(t2, p1)) * 2197;
    if (fs >= 0) {
      let v = 5, k = 0;
      for (let r = 12; r >= 0 && k < 5; r--) if (sr[fs * 13 + r]) { v = v * 13 + r; k++; }
      return v;
    }
    const h = straightHigh(rc, 0);
    if (h >= 0) return (4 * 13 + h) * 28561;
    if (t1 >= 0) return withKickers(3 * 13 + t1, rc, t1, -1, 2, 4);
    if (p2 >= 0) return withKickers((2 * 13 + p1) * 13 + p2, rc, p1, p2, 1, 3);
    if (p1 >= 0) return withKickers(1 * 13 + p1, rc, p1, -1, 3, 4);
    return withKickers(0, rc, -1, -1, 5, 5);
  }
}

/** Hängt die höchsten n vorhandenen Ränge außer x und y an v an und füllt auf insgesamt `slots` Stellen mit 0 auf. */
function withKickers(v, rc, x, y, n, slots) {
  let k = 0;
  for (let r = 12; r >= 0 && k < n; r--) if (r !== x && r !== y && rc[r] > 0) { v = v * 13 + r; k++; }
  for (; k < slots; k++) v *= 13;
  return v;
}

/** Höchste Straße in den Fächern arr[off..off+12] (> 0 = vorhanden); Wheel A-2-3-4-5 zählt mit Höchstrang 3 (Fünf). */
function straightHigh(arr, off) {
  let run = 0;
  for (let r = 12; r >= 0; r--) {
    if (arr[off + r] > 0) { run++; if (run >= 5) return r + 4; } else run = 0;
  }
  if (run === 4 && arr[off + 12] > 0) return 3; // 5-4-3-2 am unteren Ende plus Ass
  return -1;
}

const scratch = new HandAccumulator();
/** Wert einer Hand aus 5–7 Kartenzahlen. */
export function handValue(cards) {
  if (cards.length < 5 || cards.length > 7) throw new Error('System C: 5 bis 7 Karten erwartet');
  if (new Set(cards).size !== cards.length) throw new Error('System C: doppelte Karte in der Bewertung');
  for (const c of cards) scratch.add(c);
  const v = scratch.value();
  for (const c of cards) scratch.remove(c);
  return v;
}

export const categoryOfValue = (v) => Math.floor(v / B5);
export const categoryNameOfValue = (v) => CATEGORY_NAMES[categoryOfValue(v)];
