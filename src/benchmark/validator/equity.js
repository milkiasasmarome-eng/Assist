// System C (Prototyp) – exakte Equity per vollständiger Enumeration (Ergebnis als gekürzter Bruch) und eine eigene
// Monte-Carlo-Gegenprobe für Fälle, die für die Enumeration zu groß sind (nur als statistische Prüfung, nie als Referenzwahrheit).
//
// Wahrscheinlichkeitsmodell (wie üblich, z. B. PokerStove): Jede zulässige Kombination eines Range-Spielers hat das Gewicht w
// (ganze Zahl), alle Boardergänzungen aus dem Restdeck sind gleich wahrscheinlich. Da jede Kombination gleich viele Karten
// entfernt, ist die Anzahl der Ergänzungen je zulässiger Zuordnung konstant; deshalb wird hier die Schleife „Ergänzung außen,
// Zuordnung innen“ verwendet (jede Hand wird je Ergänzung nur einmal bewertet).
// Split: Bei k gleich starken Gewinnern erhält jeder 1/k. Gerechnet wird in Einheiten 1/L mit L = kgV(1..n), also ganzzahlig.

import { HandAccumulator } from './evaluator.js';
import { toCards, remainingDeck, binom, forEachSubset, lcmUpTo, fraction } from './cards.js';
import { SeedRng } from './rng.js';

export const DEFAULT_BUDGET = 6e7;

/**
 * @param {object} o
 * @param {Array<{cards:any}|{combos:{cards:any,w?:number}[]}|'random'>} o.players  konkrete Hand, explizite Range oder "random"
 * @param {any} [o.board]  0, 3, 4 oder 5 Karten
 * @param {any} [o.dead]
 * @param {number} [o.budget] Höchstzahl Bewertungen bzw. Zuordnungsprüfungen; größere Fälle werden abgelehnt (kein Rückfall)
 * @returns {{method:'exact', equity:number[], fractions:{num:number,den:number}[], win:number[], tie:number[], runouts:number, weightTotal:number, evaluations:number}}
 */
export function exactEquity(o) {
  const board = o.board ? toCards(o.board) : [];
  const dead = o.dead ? toCards(o.dead) : [];
  if (![0, 3, 4, 5].includes(board.length)) throw new Error('System C: Board muss 0, 3, 4 oder 5 Karten haben');
  const n = o.players.length;
  if (n < 2 || n > 9) throw new Error('System C: 2 bis 9 Spieler erwartet');
  const fixed = [];
  const known = new Set([...board, ...dead]);
  if (known.size !== board.length + dead.length) throw new Error('System C: doppelte Karte in Board/tot');
  const kinds = o.players.map((p) => (p === 'random' ? 'random' : p.cards ? 'hand' : 'range'));
  o.players.forEach((p, i) => {
    if (kinds[i] !== 'hand') return;
    const cs = toCards(p.cards);
    if (cs.length !== 2) throw new Error('System C: eine Hand braucht genau 2 Karten');
    for (const c of cs) { if (known.has(c)) throw new Error('System C: Karte doppelt vergeben'); known.add(c); }
    fixed[i] = cs;
  });
  const combos = [];
  o.players.forEach((p, i) => {
    if (kinds[i] === 'hand') return;
    let list;
    if (kinds[i] === 'random') {
      list = [];
      const d = remainingDeck([...known]);
      forEachSubset(d, 2, (s) => list.push({ a: s[0], b: s[1], w: 1 }));
    } else {
      list = [];
      for (const c of p.combos) {
        const cs = toCards(c.cards);
        const w = c.w ?? 1;
        if (!Number.isSafeInteger(w) || w < 0) throw new Error('System C: Gewichte müssen ganze Zahlen ≥ 0 sein (exakte Rechnung)');
        if (cs.length !== 2 || w === 0 || known.has(cs[0]) || known.has(cs[1])) continue;
        list.push({ a: cs[0], b: cs[1], w });
      }
    }
    if (!list.length) throw new Error(`System C: Spieler ${i + 1} hat keine zulässige Kombination`);
    combos[i] = list;
  });
  const rangeIdx = [...Array(n).keys()].filter((i) => kinds[i] !== 'hand');
  const deck = remainingDeck([...known]);
  const k = 5 - board.length;
  const R = binom(deck.length, k);
  let perRunout = 0, assign = 1;
  for (let i = 0; i < n; i++) perRunout += kinds[i] === 'hand' ? 1 : combos[i].length;
  for (const i of rangeIdx) assign *= combos[i].length;
  const budget = o.budget ?? DEFAULT_BUDGET;
  if (R * perRunout > budget || R * assign > budget) throw new Error(`System C: Fall zu groß für die exakte Enumeration (${R} Ergänzungen, ${perRunout} Bewertungen je Ergänzung, ${assign} Zuordnungen)`);

  const L = lcmUpTo(n);
  const share = new Array(n).fill(0), winW = new Array(n).fill(0), tieW = new Array(n).fill(0);
  let total = 0, evaluations = 0;
  const acc = new HandAccumulator();
  for (const c of board) acc.add(c);
  const onBoard = new Uint8Array(52);
  const vals = new Array(n);
  const rangeVals = rangeIdx.map((i) => new Float64Array(combos[i].length));
  const used = new Uint8Array(52);
  const sc = new Float64Array(n);

  forEachSubset(deck, k, (run) => {
    for (const c of run) { acc.add(c); onBoard[c] = 1; }
    for (let i = 0; i < n; i++) if (kinds[i] === 'hand') { acc.add(fixed[i][0]); acc.add(fixed[i][1]); vals[i] = acc.value(); acc.remove(fixed[i][0]); acc.remove(fixed[i][1]); evaluations++; }
    rangeIdx.forEach((i, j) => {
      const list = combos[i], out = rangeVals[j];
      for (let q = 0; q < list.length; q++) {
        const x = list[q];
        if (onBoard[x.a] || onBoard[x.b]) { out[q] = -1; continue; }
        acc.add(x.a); acc.add(x.b); out[q] = acc.value(); acc.remove(x.a); acc.remove(x.b); evaluations++;
      }
    });
    // Zuordnungen (kartesisches Produkt der Range-Spieler, gegenseitige Konflikte übersprungen)
    const rec = (j, w) => {
      if (j === rangeIdx.length) {
        let best = -1, nw = 0;
        for (let i = 0; i < n; i++) { const v = kinds[i] === 'hand' ? vals[i] : sc[i]; if (v > best) { best = v; nw = 1; } else if (v === best) nw++; }
        const part = (L / nw) * w;
        for (let i = 0; i < n; i++) {
          const v = kinds[i] === 'hand' ? vals[i] : sc[i];
          if (v === best) { share[i] += part; if (nw === 1) winW[i] += w; else tieW[i] += w; }
        }
        total += L * w;
        return;
      }
      const i = rangeIdx[j], list = combos[i], vv = rangeVals[j];
      for (let q = 0; q < list.length; q++) {
        const x = list[q];
        if (vv[q] < 0 || used[x.a] || used[x.b]) continue;
        used[x.a] = 1; used[x.b] = 1; sc[i] = vv[q];
        rec(j + 1, w * x.w);
        used[x.a] = 0; used[x.b] = 0;
      }
    };
    rec(0, 1);
    for (const c of run) { acc.remove(c); onBoard[c] = 0; }
  });
  if (total === 0) throw new Error('System C: keine zulässige Zuordnung (Ranges schließen sich aus)');
  if (!Number.isSafeInteger(total) || share.some((s) => !Number.isSafeInteger(s))) throw new Error('System C: Zähler außerhalb des exakten Ganzzahlbereichs');
  const wTot = total / L;
  return {
    method: 'exact',
    equity: share.map((s) => s / total),
    fractions: share.map((s) => fraction(s, total)),
    win: winW.map((x) => x / wTot), tie: tieW.map((x) => x / wTot),
    runouts: R, weightTotal: wTot, evaluations,
  };
}

const Z975 = 1.959963984540054; // Quantil der Standardnormalverteilung (Konstante)

/**
 * Eigene Monte-Carlo-Schätzung (nur Gegenprobe, Kennzeichnung "monte-carlo"): Held mit konkreter Hand gegen m zufällige Hände.
 * @param {{hero:any, opponents?:number, board?:any, samples:number, seed:string}} o
 */
export function monteCarloVsRandom(o) {
  const hero = toCards(o.hero), board = o.board ? toCards(o.board) : [];
  const m = o.opponents ?? 1;
  const rng = new SeedRng(o.seed);
  const deck = remainingDeck([...hero, ...board]);
  const k = 5 - board.length;
  const acc = new HandAccumulator();
  let sum = 0, sum2 = 0;
  const need = 2 * m + k;
  const d = deck.slice();
  for (let s = 0; s < o.samples; s++) {
    for (let i = 0; i < need; i++) { const j = i + rng.below(d.length - i); const t = d[i]; d[i] = d[j]; d[j] = t; }
    for (const c of board) acc.add(c);
    for (let i = 0; i < k; i++) acc.add(d[2 * m + i]);
    acc.add(hero[0]); acc.add(hero[1]);
    const hv = acc.value();
    acc.remove(hero[0]); acc.remove(hero[1]);
    let best = -1, nb = 0;
    for (let q = 0; q < m; q++) {
      acc.add(d[2 * q]); acc.add(d[2 * q + 1]);
      const v = acc.value();
      acc.remove(d[2 * q]); acc.remove(d[2 * q + 1]);
      if (v > best) { best = v; nb = 1; } else if (v === best) nb++;
    }
    let x = 0;
    if (hv > best) x = 1; else if (hv === best) x = 1 / (nb + 1);
    sum += x; sum2 += x * x;
    for (const c of board) acc.remove(c);
    for (let i = 0; i < k; i++) acc.remove(d[2 * m + i]);
  }
  const mean = sum / o.samples;
  const v = Math.max(0, sum2 / o.samples - mean * mean);
  const se = Math.sqrt(v / (o.samples - 1));
  return { method: 'monte-carlo', equity: mean, se, ci95HalfWidth: Z975 * se, samples: o.samples, seed: o.seed };
}
