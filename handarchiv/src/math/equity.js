// Equity-Berechnung: exakte Enumeration oder adaptives Monte Carlo.
// Eingabe je Spieler: konkrete Hand ("AhKd" oder [c1, c2]) oder Range (Range-Objekt oder Notation).
// Ausgabe kennzeichnet die Methode ("exact" oder "monte-carlo") und bei Monte Carlo das 95-%-Intervall.

import { parseCards, deckWithout, choose } from '../core/cards.js';
import { Rng } from '../core/rng.js';
import { stateOf, addCard, evalState2 } from './evaluator.js';
import { Range } from './ranges.js';

const Z95 = 1.959963984540054;

/**
 * @param {object} o
 * @param {Array<string|number[]|Range>} o.players  Hände oder Ranges (2 bis 9 Spieler)
 * @param {string|number[]} [o.board]  0, 3, 4 oder 5 Boardkarten
 * @param {string|number[]} [o.dead]   weitere tote Karten
 * @param {'auto'|'exact'|'monte-carlo'} [o.method]
 * @param {number} [o.exactBudget]  Höchstzahl Handbewertungen für exakte Berechnung (Standard 4e7)
 * @param {number} [o.precision]    Ziel: halbe Breite des 95-%-Intervalls (Standard 0,002)
 * @param {number} [o.maxSims]      Höchstzahl Monte-Carlo-Durchgänge (Standard 200.000)
 * @param {number} [o.minSims]      Mindestzahl (Standard 2.000)
 * @param {number} [o.maxMs]        Zeitgrenze Monte Carlo in ms (Standard 1.500)
 * @param {number|string} [o.seed]
 */
export function equity(o) {
  const t0 = now();
  const board = o.board ? parseCards(o.board) : [];
  const dead = o.dead ? parseCards(o.dead) : [];
  if (![0, 3, 4, 5].includes(board.length)) throw new Error('Board muss 0, 3, 4 oder 5 Karten haben');
  const known = [...board, ...dead];
  const players = o.players.map((p) => toPlayer(p, known));
  if (players.length < 2 || players.length > 9) throw new Error('2 bis 9 Spieler erwartet');
  checkDisjoint(players, known);
  for (const [i, p] of players.entries()) if (p.combos.length === 0) throw new Error(`Spieler ${i + 1}: keine möglichen Kombinationen`);

  const k = 5 - board.length;
  const deckSize = 52 - known.length - 2 * players.length;
  const boards = choose(deckSize, k);
  const assignments = estimateAssignments(players);
  const twoRangePath = players.length === 2;
  // Aufwand in "Bewertungs-Äquivalenten"; ein Paarvergleich kostet etwa ein Viertel einer Bewertung.
  const n0 = players[0].combos.length, n1 = players[1].combos.length;
  const work = twoRangePath
    ? choose(52 - known.length, k) * (n0 + n1 + (n0 * n1) / 4)
    : assignments * boards * players.length;
  const budget = o.exactBudget ?? 4e7;
  const method = o.method && o.method !== 'auto' ? o.method : work <= budget ? 'exact' : 'monte-carlo';

  let res;
  if (method === 'exact') {
    res = twoRangePath ? exact2(players, board, dead) : exactN(players, board, dead);
    res.method = 'exact';
  } else {
    res = monteCarlo(players, board, dead, o);
    res.method = 'monte-carlo';
  }
  res.ms = now() - t0;
  res.players = players.length;
  return res;
}

function now() {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function toPlayer(p, known) {
  if (p instanceof Range) return { range: p, combos: p.combos(known) };
  if (Array.isArray(p) || (typeof p === 'string' && /^([2-9TJQKA][cdhs]){2}$/i.test(p.replace(/\s/g, '')))) {
    const cs = parseCards(p);
    if (cs.length !== 2) throw new Error('Hand braucht genau 2 Karten');
    return { hand: cs, combos: [{ a: cs[0], b: cs[1], w: 1 }] };
  }
  const r = Range.parse(p);
  return { range: r, combos: r.combos(known) };
}

function checkDisjoint(players, known) {
  const seen = new Set(known);
  if (seen.size !== known.length) throw new Error('Doppelte Karte in Board/tot');
  for (const p of players) {
    if (!p.hand) continue;
    for (const c of p.hand) {
      if (seen.has(c)) throw new Error('Karte doppelt vergeben');
      seen.add(c);
    }
  }
}

function estimateAssignments(players) {
  let n = 1;
  for (const p of players) n *= p.combos.length;
  return n;
}

/** Alle Boardergänzungen: ruft cb(state) mit dem Zustand nach k Karten auf. */
function forEachBoard(deck, k, base, cb, used) {
  const states = [base];
  for (let d = 0; d < k; d++) states.push(new Int32Array(8));
  const idx = new Int32Array(k);
  const n = deck.length;
  if (k === 0) { cb(base, idx); return; }
  const rec = (depth, start) => {
    for (let i = start; i <= n - (k - depth); i++) {
      const c = deck[i];
      if (used && used[c]) continue;
      addCard(states[depth + 1], states[depth], c);
      idx[depth] = c;
      if (depth + 1 === k) cb(states[k], idx);
      else rec(depth + 1, i + 1);
    }
  };
  rec(0, 0);
}

/** Exakt für zwei Spieler (Hände oder Ranges): je Board jede Kombination einmal bewerten, dann Paare vergleichen. */
function exact2(players, board, dead) {
  const known = [...board, ...dead];
  const deck = deckWithout(known);
  const base = stateOf(board);
  const A = players[0].combos, B = players[1].combos;
  const sa = new Int32Array(A.length), sb = new Int32Array(B.length);
  // Konflikte zwischen Kombinationen vorab
  const conflict = new Uint8Array(A.length * B.length);
  for (let i = 0; i < A.length; i++) for (let j = 0; j < B.length; j++) {
    const x = A[i], y = B[j];
    if (x.a === y.a || x.a === y.b || x.b === y.a || x.b === y.b) conflict[i * B.length + j] = 1;
  }
  let wTot = 0, e0 = 0, w0 = 0, t = 0, evals = 0;
  const k = 5 - board.length;
  const onBoard = new Uint8Array(52);
  forEachBoard(deck, k, base, (st, idx) => {
    for (let q = 0; q < k; q++) onBoard[idx[q]] = 1;
    for (let i = 0; i < A.length; i++) { const x = A[i]; sa[i] = onBoard[x.a] || onBoard[x.b] ? -1 : evalState2(st, x.a, x.b); }
    for (let j = 0; j < B.length; j++) { const y = B[j]; sb[j] = onBoard[y.a] || onBoard[y.b] ? -1 : evalState2(st, y.a, y.b); }
    evals += A.length + B.length;
    for (let i = 0; i < A.length; i++) {
      const vi = sa[i];
      if (vi < 0) continue;
      const wi = A[i].w, row = i * B.length;
      for (let j = 0; j < B.length; j++) {
        const vj = sb[j];
        if (vj < 0 || conflict[row + j]) continue;
        const w = wi * B[j].w;
        wTot += w;
        if (vi > vj) { e0 += w; w0 += w; } else if (vi === vj) { e0 += w / 2; t += w; }
      }
    }
    for (let q = 0; q < k; q++) onBoard[idx[q]] = 0;
  });
  if (wTot === 0) throw new Error('Keine gültige Kombination der Ranges');
  const eq0 = e0 / wTot;
  return {
    equity: [eq0, 1 - eq0],
    win: [w0 / wTot, (wTot - w0 - t) / wTot],
    tie: [t / wTot, t / wTot],
    ci95: [0, 0],
    evaluations: evals,
    weightTotal: wTot,
  };
}

/** Exakt für 3+ Spieler: alle zulässigen Kombinationszuordnungen × alle Boards. */
function exactN(players, board, dead) {
  const n = players.length;
  const known = [...board, ...dead];
  const deck = deckWithout(known);
  const base = stateOf(board);
  const eq = new Float64Array(n), win = new Float64Array(n), tie = new Float64Array(n);
  const used = new Uint8Array(52);
  const chosen = new Array(n);
  const scores = new Int32Array(n);
  let wTot = 0, evals = 0;
  const k = 5 - board.length;
  const assign = (p, w) => {
    if (p === n) {
      forEachBoard(deck, k, base, (st) => {
        let best = -1, cnt = 0;
        for (let i = 0; i < n; i++) {
          const v = evalState2(st, chosen[i].a, chosen[i].b);
          scores[i] = v;
          if (v > best) { best = v; cnt = 1; } else if (v === best) cnt++;
        }
        evals += n;
        wTot += w;
        for (let i = 0; i < n; i++) if (scores[i] === best) {
          eq[i] += w / cnt;
          if (cnt === 1) win[i] += w; else tie[i] += w;
        }
      }, used);
      return;
    }
    for (const c of players[p].combos) {
      if (used[c.a] || used[c.b]) continue;
      used[c.a] = used[c.b] = 1;
      chosen[p] = c;
      assign(p + 1, w * c.w);
      used[c.a] = used[c.b] = 0;
    }
  };
  assign(0, 1);
  if (wTot === 0) throw new Error('Keine gültige Kombination der Ranges');
  return {
    equity: [...eq].map((x) => x / wTot),
    win: [...win].map((x) => x / wTot),
    tie: [...tie].map((x) => x / wTot),
    ci95: new Array(n).fill(0),
    evaluations: evals,
    weightTotal: wTot,
  };
}

/** Gewichtetes Ziehen aus einer Kombinationsliste (kumulierte Gewichte, binäre Suche). */
function makeSampler(combos) {
  const cum = new Float64Array(combos.length);
  let s = 0;
  for (let i = 0; i < combos.length; i++) { s += combos[i].w; cum[i] = s; }
  return (rng) => {
    const x = rng.float() * s;
    let lo = 0, hi = cum.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] > x) hi = mid; else lo = mid + 1; }
    return combos[lo];
  };
}

/**
 * Monte Carlo mit Zurückweisung bei Kartenkonflikten (ergibt exakt die bedingte Verteilung
 * unter Card Removal) und adaptiver Stoppregel über die Intervallbreite.
 */
function monteCarlo(players, board, dead, o) {
  const n = players.length;
  const rng = new Rng(o.seed ?? 1);
  const precision = o.precision ?? 0.002;
  const maxSims = o.maxSims ?? 200000;
  const minSims = Math.min(o.minSims ?? 2000, maxSims);
  const maxMs = o.maxMs ?? 1500;
  const known = [...board, ...dead];
  const samplers = players.map((p) => makeSampler(p.combos));
  const base = stateOf(board);
  const k = 5 - board.length;
  const usedMark = new Int32Array(52);
  for (const c of known) usedMark[c] = -1;
  const deck = deckWithout(known);
  const st = new Int32Array(8);
  const sum = new Float64Array(n), sq = new Float64Array(n), win = new Float64Array(n), tie = new Float64Array(n);
  const chosen = new Array(n), scores = new Int32Array(n);
  let sims = 0, rejected = 0, stamp = 0;
  const t0 = now();
  let halfWidth = Infinity;
  const boardCards = new Int32Array(5);
  while (sims < maxSims) {
    stamp++;
    // Hände ziehen
    let ok = true;
    for (let i = 0; i < n && ok; i++) {
      const c = samplers[i](rng);
      if (usedMark[c.a] === stamp || usedMark[c.b] === stamp || usedMark[c.a] < 0 || usedMark[c.b] < 0) ok = false;
      else { usedMark[c.a] = stamp; usedMark[c.b] = stamp; chosen[i] = c; }
    }
    if (!ok) {
      rejected++;
      if (rejected > 1000 && rejected > 50 * (sims + 1)) throw new Error('Ranges schließen sich (fast) gegenseitig aus');
      continue;
    }
    // Board ergänzen (Ziehen ohne Zurücklegen aus dem Rest)
    st.set(base);
    let got = 0;
    while (got < k) {
      const c = deck[rng.int(deck.length)];
      if (usedMark[c] === stamp) continue;
      usedMark[c] = stamp;
      boardCards[got++] = c;
      addCard(st, st, c);
    }
    let best = -1, cnt = 0;
    for (let i = 0; i < n; i++) {
      const v = evalState2(st, chosen[i].a, chosen[i].b);
      scores[i] = v;
      if (v > best) { best = v; cnt = 1; } else if (v === best) cnt++;
    }
    for (let i = 0; i < n; i++) if (scores[i] === best) {
      const share = 1 / cnt;
      sum[i] += share; sq[i] += share * share;
      if (cnt === 1) win[i]++; else tie[i]++;
    }
    sims++;
    if (sims >= minSims && (sims & 1023) === 0) {
      halfWidth = maxHalfWidth(sum, sq, sims);
      if (halfWidth <= precision || now() - t0 > maxMs) break;
    }
  }
  const ci = [];
  for (let i = 0; i < n; i++) {
    const m = sum[i] / sims;
    const v = Math.max(0, sq[i] / sims - m * m) * (sims / Math.max(1, sims - 1));
    ci.push(Z95 * Math.sqrt(v / sims));
  }
  return {
    equity: [...sum].map((x) => x / sims),
    win: [...win].map((x) => x / sims),
    tie: [...tie].map((x) => x / sims),
    ci95: ci,
    samples: sims,
    rejected,
    stoppedBy: sims >= maxSims ? 'maxSims' : Math.max(...ci) <= precision ? 'precision' : 'time',
  };
}

function maxHalfWidth(sum, sq, n) {
  let mx = 0;
  for (let i = 0; i < sum.length; i++) {
    const m = sum[i] / n;
    const v = Math.max(0, sq[i] / n - m * m);
    mx = Math.max(mx, Z95 * Math.sqrt(v / n));
  }
  return mx;
}

/**
 * Equity einer Hand gegen eine Range, aufgeschlüsselt je Gegnerkombination (für EV-Modelle).
 * Exakt, wenn das Board mindestens 3 Karten hat; sonst Monte Carlo je Kombination.
 */
export function equityVsCombos(hand, range, board = [], opts = {}) {
  const h = parseCards(hand), b = parseCards(board);
  const known = [...h, ...b];
  const rng = new Rng(opts.seed ?? 1);
  return (range instanceof Range ? range : Range.parse(range)).combos(known).map((c) => {
    const r = equity({ players: [h, [c.a, c.b]], board: b, method: b.length >= 3 ? 'exact' : 'monte-carlo', maxSims: opts.simsPerCombo ?? 3000, minSims: Math.min(1000, opts.simsPerCombo ?? 3000), seed: rng.next(), precision: 0 });
    return { a: c.a, b: c.b, w: c.w, equity: r.equity[0], method: r.method };
  });
}
