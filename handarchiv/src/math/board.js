// Board Texture und Handmerkmale (Draws, Paartyp, Outs) – Grundlage für Kontextmerkmale der Mustererkennung.

import { parseCards, deckWithout } from '../core/cards.js';
import { evaluate, categoryOf, CATEGORY } from './evaluator.js';

/** Textur eines Boards mit 3 bis 5 Karten. */
export function boardTexture(boardInput) {
  const b = parseCards(boardInput);
  if (b.length < 3) throw new Error('Board braucht mindestens 3 Karten');
  const ranks = b.map((c) => c >> 2);
  const suitCount = [0, 0, 0, 0];
  for (const c of b) suitCount[c & 3]++;
  const maxSuit = Math.max(...suitCount);
  const rankCount = new Map();
  for (const r of ranks) rankCount.set(r, (rankCount.get(r) || 0) + 1);
  const maxRank = Math.max(...rankCount.values());
  let mask = 0;
  for (const r of ranks) mask |= 1 << r;
  // Straßenfenster (inkl. Wheel), in denen das Board ≥ 3 Ränge hat ⇒ Straight mit zwei Hole Cards möglich
  let windows3 = 0, windows2 = 0;
  for (let low = -1; low <= 8; low++) {
    let cnt = 0;
    for (let r = low; r < low + 5; r++) {
      const rr = r === -1 ? 12 : r;
      if (mask & (1 << rr)) cnt++;
    }
    if (cnt >= 3) windows3++;
    else if (cnt === 2) windows2++;
  }
  const high = Math.max(...ranks);
  const broadway = ranks.filter((r) => r >= 8).length;
  const suitClass = b.length === 3
    ? (maxSuit === 3 ? 'monotone' : maxSuit === 2 ? 'two-tone' : 'rainbow')
    : (maxSuit >= 3 ? 'flush-possible' : maxSuit === 2 ? 'flush-draw' : 'rainbow');
  const paired = maxRank >= 2;
  // Einfache, dokumentierte Nässe-Skala 0..1 (Draw-Potenzial): Straßenfenster und Farbstruktur
  const wet = Math.min(1, (windows3 * 0.18 + windows2 * 0.04) + (maxSuit >= 3 ? 0.45 : maxSuit === 2 ? 0.2 : 0) - (paired ? 0.1 : 0));
  return {
    cards: b.length,
    suitClass,
    paired,
    trips: maxRank >= 3,
    highRank: high,
    broadwayCards: broadway,
    straightPossible: windows3 > 0,
    straightWindows: windows3,
    wetness: Math.max(0, Math.round(wet * 100) / 100),
    bucket: wet >= 0.5 ? 'wet' : wet >= 0.25 ? 'semi-wet' : 'dry',
  };
}

/**
 * Merkmale einer Hand auf einem Board: Kategorie, Paartyp, Draws mit exakt gezählten Outs.
 * Outs = ungesehene Karten (nur eigene Hand und Board bekannt), mit denen die Hand zu Straight/Flush wird.
 */
/**
 * @param {object} [o]
 * @param {boolean} [o.legacyBoardStraights]  true: Straßen aus Board + Karte allein zählen als Draw (Verhalten bis 0.1.0;
 *   nur die Simulator-Bots nutzen es, damit ihre synthetische Strategie und alle Simulationen reproduzierbar bleiben)
 */
export function handFeatures(holeInput, boardInput, o = {}) {
  const h = parseCards(holeInput), b = parseCards(boardInput);
  if (h.length !== 2 || b.length < 3) throw new Error('2 Hole Cards und mindestens 3 Boardkarten erwartet');
  const cur = evaluate([...h, ...b]);
  const cat = categoryOf(cur);
  const out = { category: cat, score: cur };
  const boardRanks = b.map((c) => c >> 2).sort((x, y) => y - x);
  const uniqB = [...new Set(boardRanks)];
  const hr = h.map((c) => c >> 2).sort((x, y) => y - x);
  // Paartyp
  let pairType = 'none';
  if (hr[0] === hr[1]) {
    if (hr[0] > uniqB[0]) pairType = 'overpair';
    else if (boardRanks.includes(hr[0])) pairType = 'set';
    else pairType = hr[0] > uniqB[uniqB.length - 1] ? 'middle-pocket' : 'underpair';
  } else {
    const hit = hr.filter((r) => boardRanks.includes(r));
    if (hit.length === 2) pairType = 'two-pair-both';
    else if (hit.length === 1) {
      const r = hit[0];
      pairType = r === uniqB[0] ? 'top-pair' : r === uniqB[uniqB.length - 1] ? 'bottom-pair' : 'middle-pair';
    }
  }
  out.pairType = pairType;
  if (b.length < 5) {
    const unseen = deckWithout([...h, ...b]);
    let flushOuts = 0, straightOuts = 0;
    const straightRanks = new Set();
    for (const c of unseen) {
      const v = evaluate([...h, ...b, c]);
      const nc = categoryOf(v);
      if (cat < CATEGORY.FLUSH && (nc === CATEGORY.FLUSH || nc === CATEGORY.STRAIGHT_FLUSH)) flushOuts++;
      else if (cat < CATEGORY.STRAIGHT && nc === CATEGORY.STRAIGHT) {
        // nur, wenn die Straße nicht schon aus Board + Karte allein entsteht (Prüfbefund P2-N10)
        if (!o.legacyBoardStraights && b.length >= 4 && categoryOf(evaluate([...b, c])) >= CATEGORY.STRAIGHT) continue;
        straightOuts++; straightRanks.add(c >> 2);
      }
    }
    // Draws nur zählen, wenn eine Hole Card beteiligt ist (Board allein wäre für alle gleich)
    const boardOnlyFlush = hasFlushDrawOnBoardOnly(h, b);
    out.flushDraw = flushOuts >= 8 && !boardOnlyFlush;
    out.straightDraw = straightRanks.size >= 2 ? 'open-ended' : straightRanks.size === 1 ? 'gutshot' : 'none';
    out.outs = { flush: flushOuts, straight: straightOuts };
    out.unseen = unseen.length;
  }
  out.overcards = hr.filter((r) => r > uniqB[0]).length;
  return out;
}

function hasFlushDrawOnBoardOnly(h, b) {
  const sc = [0, 0, 0, 0];
  for (const c of b) sc[c & 3]++;
  for (let s = 0; s < 4; s++) {
    if (sc[s] >= 4 && !h.some((c) => (c & 3) === s)) return true;
  }
  return false;
}
