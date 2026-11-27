// System C (Prototyp) – Kartenkodierung und Kombinatorik, eigenständig implementiert.
// Unabhängigkeit: importiert nichts aus PAI (src/core, src/math, src/strategy, src/data). Die Kodierung ist Teil des
// Austauschformats pai.benchmark/* (Karte = Rang · 4 + Farbe, Rang 0 = Zwei … 12 = Ass, Farbe 0 = c, 1 = d, 2 = h, 3 = s)
// und wird hier nach der Formatbeschreibung (docs/SYSTEM_C_SPEZIFIKATION.md, Abschnitt 3.3) neu geschrieben.

export const RANK_CHARS = '23456789TJQKA';
export const SUIT_CHARS = 'cdhs';

/** Karte aus Text ("Ah") oder Zahl (0–51); wirft bei ungültiger Eingabe. */
export function toCard(x) {
  if (typeof x === 'number') {
    if (!Number.isInteger(x) || x < 0 || x > 51) throw new Error(`System C: ungültige Kartenzahl ${x}`);
    return x;
  }
  if (typeof x !== 'string' || x.length !== 2) throw new Error(`System C: ungültige Karte ${String(x)}`);
  const r = RANK_CHARS.indexOf(x[0].toUpperCase());
  const s = SUIT_CHARS.indexOf(x[1].toLowerCase());
  if (r < 0 || s < 0) throw new Error(`System C: ungültige Karte ${x}`);
  return r * 4 + s;
}

/** Kartenliste aus "AhKd", "Ah Kd", ["Ah","Kd"] oder [50, 45]; prüft auf Doppelte. */
export function toCards(input) {
  let out;
  if (Array.isArray(input)) out = input.map(toCard);
  else if (typeof input === 'string') {
    const t = input.replace(/[\s,]+/g, '');
    if (t.length % 2) throw new Error(`System C: ungültige Kartenfolge ${input}`);
    out = [];
    for (let i = 0; i < t.length; i += 2) out.push(toCard(t.slice(i, i + 2)));
  } else throw new Error('System C: Karten erwartet');
  if (new Set(out).size !== out.length) throw new Error(`System C: doppelte Karte in ${JSON.stringify(input)}`);
  return out;
}

export const rankOfCard = (c) => Math.floor(c / 4);
export const suitOfCard = (c) => c % 4;
export const cardText = (c) => RANK_CHARS[rankOfCard(c)] + SUIT_CHARS[suitOfCard(c)];
export const cardsText = (cs) => cs.map(cardText).join('');

/** Restdeck ohne die angegebenen Karten, aufsteigend. */
export function remainingDeck(excluded) {
  const ex = new Set(excluded);
  const d = [];
  for (let c = 0; c < 52; c++) if (!ex.has(c)) d.push(c);
  return d;
}

/** Binomialkoeffizient als ganze Zahl (exakt für die hier vorkommenden Größen < 2^53). */
export function binom(n, k) {
  if (k < 0 || k > n) return 0;
  k = Math.min(k, n - k);
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return Math.round(r);
}

/** Ruft cb(auswahl) für jede k-Teilmenge von arr auf (lexikografisch, auswahl wird wiederverwendet). */
export function forEachSubset(arr, k, cb) {
  const n = arr.length;
  const pick = new Array(k);
  if (k === 0) { cb(pick); return; }
  const idx = new Int32Array(k);
  for (let i = 0; i < k; i++) idx[i] = i;
  for (;;) {
    for (let i = 0; i < k; i++) pick[i] = arr[idx[i]];
    cb(pick);
    let j = k - 1;
    while (j >= 0 && idx[j] === n - k + j) j--;
    if (j < 0) return;
    idx[j]++;
    for (let i = j + 1; i < k; i++) idx[i] = idx[i - 1] + 1;
  }
}

/** Größter gemeinsamer Teiler und kleinstes gemeinsames Vielfaches (ganze Zahlen). */
export const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
export const lcm = (a, b) => (a / gcd(a, b)) * b;
export function lcmUpTo(n) { let l = 1; for (let i = 2; i <= n; i++) l = lcm(l, i); return l; }

/** Gekürzter Bruch {num, den} (den > 0). */
export function fraction(num, den) {
  if (!Number.isSafeInteger(num) || !Number.isSafeInteger(den) || den === 0) throw new Error('System C: Bruch außerhalb des exakten Ganzzahlbereichs');
  const g = gcd(num, den) || 1;
  const s = den < 0 ? -1 : 1;
  return { num: (s * num) / g, den: (s * den) / g };
}
