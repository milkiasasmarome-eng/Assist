// Modul G (Teil): Bewertung von Alternativen gegen einen Open-Limp – Basismodell gegen adaptives Gegnermodell.
//
// VEREINFACHTES MODELL, KEIN SOLVER. Annahmen (alle in der Ausgabe aufgeführt):
//  1. Gegner limpt, Held sitzt danach, die Blinds steigen aus (1,5 BB tote Chips).
//  2. Call (Overlimp): Trifft der Held Set oder besser auf dem Flop und hat der Gegner eine "Commit-Hand"
//     (Overpair, Top Pair mit A/K-Kicker, Two Pair mit beiden Hole Cards, Set), gehen die effektiven Stacks
//     hinein und Turn/River entscheiden. Trifft der Held, der Gegner aber nicht: Held gewinnt den Pot.
//     Trifft der Held nicht: er gibt auf (verliert den Call) – konservativ, Showdown-Equity ohne Treffer bleibt ungenutzt.
//  3. Iso-Raise: Premium-Hände des Gegners (Top 3 %) 4-betten, der Held foldet. Hände bis Perzentil callLimit
//     callen, der Rest foldet. Nach Call: wie 2, zusätzlich gewinnt eine C-Bet, wenn der Gegner nichts getroffen hat.
// Ausgabe: EV je Aktion in BB mit Monte-Carlo-Standardfehler, Methode "model".

import { parseCards, classOf, deckWithout } from '../core/cards.js';
import { Rng } from '../core/rng.js';
import { evaluate, categoryOf, CATEGORY } from '../math/evaluator.js';
import { Range, classPercentile } from '../math/ranges.js';
import { potOdds, impliedOddsNeeded } from '../math/odds.js';
import { betaPosterior } from '../math/statistics.js';

export const MODEL_ASSUMPTIONS = [
  'Blinds steigen aus (1,5 BB tote Chips).',
  'Set-Mining: Stacks nur bei Commit-Hand des Gegners; ohne Treffer gibt der Held auf.',
  'Iso-Raise: Premium-Hände (Top 3 %) 4-betten, Hände bis Perzentil callLimit callen.',
  'Keine Mehrwege-Pots, keine Turn-/River-Bluffs, keine Raises nach dem Flop außer All-in bei Commit.',
];

/**
 * Basismodell: Limp-Range = Hände zwischen Raise-Range und Raise+Limp-Anteil (nach Equity-Rang),
 * d. h. "Limps sind mittlere Hände". Premium-Hände werden geraist.
 */
export function baseLimpRange(rfiRate, limpRate) {
  const r = new Range();
  for (const c of Range.all().combos()) {
    const q = classPercentile(classOf(c.a, c.b));
    if (q > rfiRate && q <= rfiRate + limpRate) r.w[c.idx] = 1;
  }
  return r;
}

/**
 * Adaptives Modell: wie das Basismodell, aber für Klassen mit Showdown-Belegen ersetzt die geschätzte
 * Wahrscheinlichkeit P(Limp | Klasse) das 0/1-Gewicht. evidence = {classes, k, n} (k Limps unter n aufgedeckten Fällen).
 * bound: 'mean' | 'lo' | 'hi' (Sensitivität über das 95-%-Glaubwürdigkeitsintervall).
 */
export function adaptiveLimpRange(rfiRate, limpRate, evidence, bound = 'mean') {
  const r = baseLimpRange(rfiRate, limpRate);
  if (!evidence || evidence.n === 0) return { range: r, pLimp: null };
  const post = betaPosterior(evidence.k, evidence.n, 0.5, 2);
  const p = bound === 'lo' ? post.lo : bound === 'hi' ? post.hi : post.mean;
  const set = new Set(evidence.classes);
  for (const c of Range.all().combos()) if (set.has(classOf(c.a, c.b))) r.w[c.idx] = p;
  return { range: r, pLimp: { mean: post.mean, lo: post.lo, hi: post.hi, used: p } };
}

function isCommit(hole, flop) {
  const v = evaluate([...hole, ...flop]);
  const cat = categoryOf(v);
  const fr = flop.map((c) => c >> 2), hr = hole.map((c) => c >> 2);
  const top = Math.max(...fr);
  if (cat >= CATEGORY.THREE_OF_A_KIND) {
    // Trips nur über Hole Cards (Set oder Trips mit Hole Card), nicht reine Board-Trips
    return hr.some((r) => fr.includes(r)) || hr[0] === hr[1];
  }
  if (hr[0] === hr[1] && hr[0] > top) return true; // Overpair
  if (cat === CATEGORY.TWO_PAIR && fr.includes(hr[0]) && fr.includes(hr[1]) && hr[0] !== hr[1]) return true;
  if (hr.includes(top)) { const kick = hr[0] === top ? hr[1] : hr[0]; return kick >= 11; } // Top Pair, Kicker K oder A
  return false;
}

function heroHits(hole, flop) {
  const fr = flop.map((c) => c >> 2), hr = hole.map((c) => c >> 2);
  const cat = categoryOf(evaluate([...hole, ...flop]));
  if (hr[0] === hr[1]) return fr.includes(hr[0]) || cat >= CATEGORY.STRAIGHT;
  if (cat >= CATEGORY.STRAIGHT) return true;
  if (cat === CATEGORY.THREE_OF_A_KIND) return hr.some((r) => fr.includes(r));
  return cat === CATEGORY.TWO_PAIR && fr.includes(hr[0]) && fr.includes(hr[1]);
}

function villainHasSomething(hole, flop) {
  const fr = flop.map((c) => c >> 2), hr = hole.map((c) => c >> 2);
  return hr[0] === hr[1] || hr.some((r) => fr.includes(r));
}

/**
 * EV der Alternativen in BB (relativ zum Folden).
 * @param {{hero:string, range:Range, effBB:number, isoTo?:number, callLimit?:number, sims?:number, seed?:number}} o
 */
export function evaluateVsLimp(o) {
  const hero = parseCards(o.hero);
  const isoTo = o.isoTo ?? 4.5, callLimit = o.callLimit ?? 0.35, sims = o.sims ?? 60000;
  const dead = 1.5, eff = o.effBB;
  const combos = o.range.combos(hero);
  if (!combos.length) throw new Error('Leere Gegner-Range');
  const cum = []; let s = 0;
  for (const c of combos) { s += c.w; cum.push(s); }
  const rng = new Rng(o.seed ?? 1);
  const pick = () => { const x = rng.float() * s; let lo = 0, hi = cum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] > x) hi = m; else lo = m + 1; } return combos[lo]; };
  const acc = { call: [0, 0], iso: [0, 0] };
  const add = (k, v) => { acc[k][0] += v; acc[k][1] += v * v; };
  let hits = 0;
  for (let i = 0; i < sims; i++) {
    const v = pick();
    const vh = [v.a, v.b];
    const deck = deckWithout([...hero, ...vh]);
    // Flop, Turn, River ziehen
    const b = [];
    while (b.length < 5) { const c = deck[rng.int(deck.length)]; if (!b.includes(c)) b.push(c); }
    const flop = b.slice(0, 3);
    const hit = heroHits(hero, flop);
    if (hit) hits++;
    const commit = isCommit(vh, flop);
    const showdown = (risk, pot) => {
      const hv = evaluate([...hero, ...b]), vv = evaluate([...vh, ...b]);
      return hv > vv ? pot - risk : hv === vv ? pot / 2 - risk : -risk;
    };
    // Call (Overlimp): Einsatz 1 BB
    let ev;
    if (hit) ev = commit ? showdown(eff, 2 * eff + dead) : 1 + dead;
    else ev = -1;
    add('call', ev);
    // Iso-Raise auf isoTo
    const q = classPercentile(classOf(v.a, v.b));
    if (q <= 0.03) ev = -isoTo;
    else if (q > callLimit) ev = 1 + dead;
    else if (hit) ev = commit ? showdown(eff, 2 * eff + dead) : isoTo + dead;
    else ev = villainHasSomething(vh, flop) ? -isoTo : isoTo + dead;
    add('iso', ev);
  }
  const res = (k) => { const m = acc[k][0] / sims; const sd = Math.sqrt(Math.max(0, acc[k][1] / sims - m * m)); return { ev: m, se: sd / Math.sqrt(sims) }; };
  const call = res('call'), iso = res('iso');
  const options = [{ action: 'fold', ev: 0, se: 0 }, { action: 'call', ...call }, { action: 'iso-raise', ...iso }].sort((a, b) => b.ev - a.ev);
  const margin = options[0].ev - options[1].ev;
  const pHit = hits / sims;
  const po = potOdds(2.5, 1);
  return {
    method: 'model', options, best: options[0].action,
    robust: margin > 2 * Math.hypot(options[0].se, options[1].se),
    potOdds: po, pFlopHit: pHit, impliedNeeded: impliedOddsNeeded(2.5, 1, pHit),
    assumptions: MODEL_ASSUMPTIONS, sims,
  };
}
