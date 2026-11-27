// Modul G – Strategie-Engine 0.2.0: Bewertung aller legalen Alternativen über modellabhängige Erwartungswerte.
//
// VEREINFACHTES MODELL, KEIN GTO-SOLVER. Bausteine:
//  1. Gegner-Ranges aus der öffentlichen Linie (range-model.js), Parameter aus opponent-model.js
//     (Basismodell = feste Populationswerte; adaptiv = Beta-Posterior aus dem Profil).
//  2. Monte-Carlo-Stichproben (Gegnerkarten aus den Ranges, Runout) mit gemeinsamen Zufallszahlen für alle
//     Alternativen und alle Modellvarianten.
//  3. Je Alternative der Gewinn relativ zum Folden:
//     Check  = R · Anteil · Pot
//     Call   = R · Anteil · (Pot + Call) − Call
//     Bet/Raise auf "to": Gegner verteidigen mit dem stärksten Anteil d ihrer Range (d = 1 − Fold-Rate, abhängig
//       von der Einsatzgröße); folden alle: + Pot; sonst R · Anteil gegen die Verteidiger · neuer Pot − Einsatz.
//     Verteidigung gegen Bets/Raises ohne All-in: Verteidigungsanteil d = (1 − f0) · (1 + s_std)/(1 + s)
//       (MDF-Verhältnis, f0 = Fold-Rate bei Standardgröße s_std); Preflop-All-in: Gegner callen, wenn ihre
//       Klassen-Equity gegen die wahrgenommene Hero-Range (Tabelle EQ169) die Pot Odds erreicht.
//     R = Equity Realization nach Straße und Position (dokumentierte Annahme), stetig von R0 (tiefe Stacks)
//       bis 1 (kein Geld mehr hinter dem Pot): R = 1 − (1 − R0) · min(1, SPR danach).
//     Aktionsabstraktion: All-in wird nur angeboten, wenn es eine übliche Größe ist (Postflop ≤ 1,5 Pot,
//       Preflop ab einem 3-Bet-Pot oder bei ≤ 25 BB effektiv) oder die einzige Raise-Größe ist.
//     Je Stichprobe Side-Pot-Abrechnung über die Endbeiträge (nicht gecallter Überschuss zurück, Side Pots nur für
//     Berechtigte); Gegner, die den offenen Einsatz noch bringen müssen, entscheiden auch bei Check/Call des Helden;
//     all-in befindliche Gegner bleiben immer im Pot.
//     Nicht modelliert: Re-Raises der Gegner nach eigenem Bet, Aktionen späterer Straßen außer über R.
//  4. Entscheidungsregel "robust": Die adaptive Wahl ersetzt die Basiswahl nur, wenn ihr Vorteil unter dem
//     Mittelwert UND unter beiden Grenzen der Parameter-Unsicherheit größer als eine Mindestschwelle und als
//     2 Monte-Carlo-Standardfehler ist. Sonst bleibt die Basisentscheidung (bevorzugt robuste Entscheidungen).

import { Rng } from '../core/rng.js';
import { deckWithout, cardsStr, classOf, CLASSES, ALL_COMBOS } from '../core/cards.js';
import { EQ169 } from '../math/data/eq169.js';
import { evaluate } from '../math/evaluator.js';
import { potOdds, mdf } from '../math/odds.js';
import { opponentParams, pickBound } from './opponent-model.js';
import { preflopLine, preflopRange, updateRange, strength, preflopStrength, bandRange } from './range-model.js';
import { BASE } from './opponent-model.js';

export const ENGINE_VERSION = 'pai-g-0.2.1';
export const MODEL_NOTE = 'Vereinfachtes Modell (Monte Carlo über modellierte Gegner-Ranges), keine gelöste GTO-Strategie.';

/** Equity Realization (Annahme): Anteil der rohen Equity, der ohne All-in im Mittel realisiert wird. */
export const REALIZATION = { ip: [0.85, 0.9, 0.95, 1], oop: [0.7, 0.8, 0.85, 1] };
// Verteidigungsanteil in Abhängigkeit von der Einsatzgröße s (Erhöhung ÷ Pot) im Verhältnis der MDF,
// normiert auf die beobachtete bzw. angenommene Fold-Rate f0 bei einer typischen Größe
// (Postflop 0,66 Pot, Preflop 1,0): d(s) = (1 − f0) · (1 + s_std) / (1 + s), begrenzt auf [0,02; 0,98].
const S_STD = { pre: 1.0, post: 0.66 };
export function defendShare(f0, s, phase) {
  const d = (1 - f0) * (1 + S_STD[phase]) / (1 + Math.max(0, s));
  return Math.min(0.98, Math.max(0.02, d));
}
const CLASS_IDX = new Map(CLASSES.map((c, i) => [c, i]));
const COMBO_CLASS = Int16Array.from(ALL_COMBOS.map(([a, b]) => CLASS_IDX.get(classOf(a, b))));
/** Equity jeder Startklasse gegen eine Range (Klassen-Näherung aus EQ169, ohne Card Removal). */
export function classEquityVs(range) {
  const wc = new Float64Array(169);
  for (let i = 0; i < 1326; i++) if (range.w[i] > 0) wc[COMBO_CLASS[i]] += range.w[i];
  let tot = 0; for (let j = 0; j < 169; j++) tot += wc[j];
  const out = new Float64Array(169);
  if (tot <= 0) return out.fill(0.5);
  for (let i = 0; i < 169; i++) { let e = 0; for (let j = 0; j < 169; j++) if (wc[j]) e += wc[j] * EQ169[i * 169 + j]; out[i] = e / tot / 10000; }
  return out;
}
/** Wahrgenommene Preflop-Range des Helden aus Sicht der Gegner (Breite nach Raise-Stufe, Basiswerte). */
function heroPerceivedPre(view) {
  const raises = view.actions.filter((a) => a.st === 0 && a.type === 'raise').length;
  const pos = view.positions.get(view.hero);
  const width = raises === 0 ? (BASE.rfi[pos] ?? 0.2) : raises === 1 ? BASE.threeBet : raises === 2 ? 0.03 : 0.02;
  return bandRange(0, Math.max(0.02, width));
}
const BET_FRACS = [0.33, 0.66, 1.0];
const RAISE_X = [2.5, 3.5];

/**
 * @param {object} view  Entscheidungssicht (siehe view.js): hero, hole, board, street, bb, players, actions, positions, legal
 * @param {object} [ctx]
 * @param {'base'|'adaptive'|'robust'} [ctx.mode]
 * @param {Map<string,object>} [ctx.profiles]  rohe Profile je Spieler-Schlüssel
 * @param {Map<string,object>} [ctx.hypotheses] gestützte Hypothesen je Spieler (z. B. {limpPremium})
 * @param {number} [ctx.samples]  Monte-Carlo-Stichproben (Standard 1500)
 * @param {number|string} [ctx.seed]
 * @param {boolean} [ctx.explain]
 * @param {{predictFold:(villain:object, situation:object)=>number|null}} [ctx.ml]
 */
export function decide(view, ctx = {}) {
  const t0 = now();
  const mode = ctx.mode || 'robust';
  const L = view.legal;
  const hero = view.players.find((p) => p.seat === view.hero);
  const villains = view.players.filter((p) => p.seat !== view.hero && !p.folded);
  const options = legalOptions(view, L);
  // zusätzliche Größen (z. B. tatsächlich gewählte Größe für die Nachbewertung)
  if (L.canRaise && Array.isArray(ctx.extraTo)) for (const t of ctx.extraTo) {
    const to = Math.max(L.minTo, Math.min(L.maxTo, Math.round(t)));
    if (!options.some((o) => o.to === to)) options.push({ type: L.type, to, allIn: to === L.maxTo, extra: true });
  }
  const ip = isInPosition(view);
  const R0 = (ip ? REALIZATION.ip : REALIZATION.oop)[view.street];
  const profiles = ctx.profiles || new Map();
  const variants = mode === 'base' ? ['base'] : ['base', 'mean', 'lo', 'hi'];
  const paramsBy = {};
  for (const v of villains) {
    const raw = profiles.get(v.key) || null;
    const adaptive = opponentParams(raw, 'adaptive', { now: ctx.now ?? view.ts ?? null });
    paramsBy[v.seat] = {
      base: pickBound(opponentParams(null, 'base'), 'mean'),
      mean: pickBound(adaptive, 'mean'), lo: pickBound(adaptive, 'lo'), hi: pickBound(adaptive, 'hi'),
      info: adaptive,
    };
  }
  // Ranges je Variante
  const ranges = {};
  for (const vr of variants) {
    ranges[vr] = {};
    for (const v of villains) ranges[vr][v.seat] = villainRange(view, v, paramsBy[v.seat][vr], vr === 'base' ? {} : (ctx.hypotheses && ctx.hypotheses.get(v.key)) || {});
  }
  // Stichproben je Variante (gemeinsame Zufallszahlen über den Seed)
  const N = ctx.samples ?? 1500;
  const evs = {};
  for (const vr of variants) {
    const S = sample(view, villains, ranges[vr], N, new Rng(ctx.seed ?? 1));
    evs[vr] = evaluateOptions(view, L, hero, villains, options, S, paramsBy, vr, R0, ctx);
  }
  // Entscheidung
  const bestOf = (vr) => evs[vr].reduce((b, o) => (o.ev > b.ev ? o : b), evs[vr][0]);
  const baseBest = bestOf('base');
  let chosen = baseBest, adaptation = { applied: false, reason: 'Basismodell', benefit: 0 };
  if (mode !== 'base') {
    const adBest = bestOf('mean');
    const idxB = options.indexOf(baseBest.opt), idxA = options.indexOf(adBest.opt);
    const gain = (vr) => evs[vr][idxA].ev - evs[vr][idxB].ev;
    const se = Math.hypot(evs.mean[idxA].se, evs.mean[idxB].se);
    const minGain = Math.max(0.05 * view.bb, 0.02 * L.pot);
    const benefit = gain('mean');
    adaptation = { applied: false, benefit, minGain, se, gains: { mean: benefit, lo: gain('lo'), hi: gain('hi') }, adaptiveBest: describe(adBest.opt, view) };
    if (idxA === idxB) adaptation.reason = 'Adaptive und Basisentscheidung stimmen überein';
    else if (mode === 'adaptive') { chosen = evs.base[idxA]; adaptation.applied = true; adaptation.reason = 'Adaptiv (ohne Robustheitsprüfung)'; }
    else if (['mean', 'lo', 'hi'].every((vr) => gain(vr) > minGain) && benefit > 2 * se) {
      chosen = evs.base[idxA]; adaptation.applied = true; adaptation.reason = 'Adaptiv: Vorteil trägt über den ganzen Unsicherheitsbereich';
    } else adaptation.reason = 'Basis beibehalten: Vorteil der Anpassung nicht robust (Unsicherheit oder zu klein)';
  }
  const table = options.map((opt, i) => ({
    ...describe(opt, view),
    evBase: evs.base[i].ev / view.bb, seBase: evs.base[i].se / view.bb, foldProb: evs.base[i].foldProb,
    evAdaptive: mode === 'base' ? null : evs.mean[i].ev / view.bb, foldProbAdaptive: mode === 'base' ? null : evs.mean[i].foldProb,
    evAdaptiveLo: mode === 'base' ? null : evs.lo[i].ev / view.bb, evAdaptiveHi: mode === 'base' ? null : evs.hi[i].ev / view.bb,
  }));
  const eqBase = evs.base.eqAll;
  // Pot Odds über den gewinnbaren Pot: Beiträge anderer nur bis zur eigenen Gesamtsumme nach dem Call (S-H1)
  let po = null, winnable = null;
  if (L.toCall > 0) {
    const c = Math.min(L.toCall, hero.stack), cap = hero.total + c;
    winnable = view.players.reduce((a, p) => a + Math.min(p.seat === view.hero ? cap : p.total, cap), 0);
    po = potOdds(winnable - c, c);
  }
  const res = {
    method: 'model', note: MODEL_NOTE, engine: ENGINE_VERSION, mode,
    action: { type: chosen.opt.type, to: chosen.opt.to },
    best: describe(chosen.opt, view), options: table, adaptation,
    equity: { value: eqBase.mean, se: eqBase.se, method: 'monte-carlo', samples: N, versus: villains.length },
    potOdds: po, mdf: L.toCall > 0 ? mdf(winnable - 2 * Math.min(L.toCall, hero.stack), Math.min(L.toCall, hero.stack)) : null, inPosition: ip, realization: R0,
    opponents: villains.map((v) => ({ seat: v.seat, key: v.key, pos: v.pos, params: summarizeParams(paramsBy[v.seat].info), rangeCombos: round2(ranges.base[v.seat].count([...view.hole, ...view.board])) })),
    ms: 0,
  };
  if (ctx.explain) Object.assign(res, explainExtras(view, ranges.base, villains), { text: explain(res, view) });
  res.ms = now() - t0;
  return res;
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const round2 = (x) => Math.round(x * 100) / 100;

function legalOptions(view, L) {
  const out = [];
  if (L.canCheck) out.push({ type: 'check' }); else out.push({ type: 'fold' }, { type: 'call' });
  if (L.canRaise) {
    const tos = new Set();
    if (L.type === 'bet') for (const f of BET_FRACS) tos.add(clampTo(Math.round(L.pot * f), L, view.bb));
    else if (view.street === 0) {
      const base = L.currentBet <= view.bb ? [2.5 * view.bb + countLimpers(view) * view.bb] : RAISE_X.map((x) => x * L.currentBet);
      for (const t of base) tos.add(clampTo(Math.round(t), L, view.bb));
    } else for (const x of RAISE_X) tos.add(clampTo(Math.round(L.currentBet * x), L, view.bb));
    if (allInIsStandard(view, L) || tos.size === 0 || [...tos].every((t) => t >= L.maxTo)) tos.add(L.maxTo);
    for (const to of [...tos].sort((a, b) => a - b)) out.push({ type: L.type, to, allIn: to === L.maxTo });
  }
  return out;
}

/** Aktionsabstraktion: Ist All-in hier eine übliche Größe? */
function allInIsStandard(view, L) {
  const potAfterCall = L.pot + L.toCall;
  if (view.street > 0) return (L.maxTo - L.currentBet) <= 1.5 * potAfterCall;
  const raises = view.actions.filter((a) => a.st === 0 && a.type === 'raise').length;
  const hero = view.players.find((p) => p.seat === view.hero);
  const villainsMax = Math.max(0, ...view.players.filter((p) => p.seat !== view.hero && !p.folded).map((p) => p.stack + p.commit));
  const eff = Math.min(hero.stack + hero.commit, villainsMax);
  if (eff <= 25 * view.bb) return true;
  // Ab 3-Bet-Pot: All-in nur, wenn es nicht größer als das Dreifache der größten Standard-Erhöhung ist
  return raises >= 2 && L.maxTo <= 3 * RAISE_X[RAISE_X.length - 1] * L.currentBet;
}

function clampTo(to, L, bb) {
  const unit = Math.max(1, Math.round(bb / 10));
  to = Math.round(to / unit) * unit;
  return Math.max(L.minTo, Math.min(L.maxTo, to));
}

function countLimpers(view) {
  let n = 0;
  for (const a of view.actions) { if (a.st !== 0) break; if (a.type === 'raise') return n; if (a.type === 'call') n++; }
  return n;
}

function isInPosition(view) {
  const order = postflopOrder(view);
  const live = order.filter((s) => !view.players.find((p) => p.seat === s).folded);
  return live[live.length - 1] === view.hero;
}

function postflopOrder(view) {
  const seats = view.players.map((p) => p.seat).sort((a, b) => a - b);
  const bi = seats.indexOf(view.button);
  return seats.map((_, k) => seats[(bi + 1 + k) % seats.length]);
}

/** Range eines Gegners: Preflop-Linie, dann Bayes-Aktualisierung je Postflop-Aktion. */
export function villainRange(view, v, p, hyp) {
  const line = preflopLine(view.actions, v.seat, view.positions);
  let r = preflopRange(line, p, hyp);
  if (view.street === 0) {
    // Spieler ohne freiwillige Preflop-Aktion (handeln noch): alle Hände außer bereits ausgeschlossenen
    if (line.kind === 'none') r = preflopRange({ kind: 'any' }, p);
    return r;
  }
  const preRaises = view.actions.filter((a) => a.st === 0 && a.type === 'raise');
  const pfa = preRaises.length ? preRaises[preRaises.length - 1].seat : null;
  let flopCbetBy = null;
  for (let st = 1; st <= view.street; st++) {
    const board = view.board.slice(0, [0, 3, 4, 5][st]);
    let bets = 0, checkedBefore = new Set();
    for (const a of view.actions) {
      if (a.st !== st) continue;
      if (a.seat === v.seat) {
        if (a.type === 'bet') {
          const f = st === 1 && v.seat === pfa ? p.cbetFlop : st === 2 && v.seat === pfa && flopCbetBy === pfa ? p.cbetTurn : p.betWhenCheckedTo;
          r = updateRange(r, board, view.hole, 'bet', f);
        } else if (a.type === 'check') {
          const f = st === 1 && v.seat === pfa ? p.cbetFlop : p.betWhenCheckedTo;
          r = updateRange(r, board, view.hole, 'check', f);
        } else if (a.type === 'call') {
          const f = st === 1 ? p.foldToCbetFlop : p.foldToCbetTurn;
          r = updateRange(r, board, view.hole, 'call', f);
        } else if (a.type === 'raise') {
          r = updateRange(r, board, view.hole, 'raise', checkedBefore.has(v.seat) ? Math.max(0.04, p.checkRaise) : 0.08);
        }
      }
      if (a.type === 'check') checkedBefore.add(a.seat);
      if (a.type === 'bet' || a.type === 'raise') { bets++; if (st === 1 && bets === 1 && a.type === 'bet') flopCbetBy = a.seat; }
    }
  }
  return r;
}

/** Monte-Carlo-Stichproben: Gegnerkarten aus den Ranges (Zurückweisung bei Konflikten) und Runout. */
function sample(view, villains, ranges, N, rng) {
  const known = [...view.hole, ...view.board];
  const lists = villains.map((v) => {
    const combos = ranges[v.seat].combos(known);
    const cum = []; let s = 0;
    for (const c of combos) { s += c.w; cum.push(s); }
    return { combos, cum, tot: s };
  });
  const deck = deckWithout(known);
  const k = 5 - view.board.length;
  const out = [];
  let guard = 0;
  while (out.length < N && guard < N * 50) {
    guard++;
    const used = new Set(known);
    const vh = [];
    let ok = true;
    for (const l of lists) {
      if (l.tot <= 0) { ok = false; break; }
      const x = rng.float() * l.tot;
      let lo = 0, hi = l.cum.length - 1;
      while (lo < hi) { const m = (lo + hi) >> 1; if (l.cum[m] > x) hi = m; else lo = m + 1; }
      const c = l.combos[lo];
      if (used.has(c.a) || used.has(c.b)) { ok = false; break; }
      used.add(c.a); used.add(c.b);
      vh.push(c);
    }
    if (!ok) continue;
    const run = [];
    while (run.length < k) { const c = deck[rng.int(deck.length)]; if (!used.has(c)) { used.add(c); run.push(c); } }
    const full = [...view.board, ...run];
    const heroScore = evaluate([...view.hole, ...full]);
    const vScores = vh.map((c) => evaluate([c.a, c.b, ...full]));
    out.push({ vh, heroScore, vScores });
  }
  if (!out.length) throw new Error('Keine gültigen Stichproben (Ranges schließen sich aus)');
  return out;
}

function share(heroScore, scores) {
  let best = heroScore, cnt = 1;
  for (const s of scores) { if (s > best) return 0; if (s === best) cnt++; }
  return 1 / cnt;
}

/**
 * Auszahlung an den Helden für Endbeiträge aller Spieler (Side-Pot-Abrechnung wie HandState.settle).
 * contrib: [{total, eligible, score}] – Index 0 ist der Held. Rückgabe: {won, returned} (won ohne Rückgabe).
 */
function heroPayout(contrib) {
  // nicht gecallter Überschuss des höchsten Beitrags zurück an diesen Spieler
  let i1 = -1, t1 = -1, t2 = -1;
  for (let i = 0; i < contrib.length; i++) { const t = contrib[i].total; if (t > t1) { t2 = t1; t1 = t; i1 = i; } else if (t > t2) t2 = t; }
  const excess = t2 >= 0 && t1 > t2 ? t1 - t2 : 0;
  const tot = (i) => contrib[i].total - (i === i1 ? excess : 0);
  const levels = [];
  for (let i = 0; i < contrib.length; i++) if (contrib[i].eligible) levels.push(tot(i));
  levels.sort((a, b) => a - b);
  let prev = 0, won = 0, lastWinShare = 0;
  const uniq = [...new Set(levels)];
  for (const lv of uniq) {
    let amount = 0;
    for (let i = 0; i < contrib.length; i++) amount += Math.max(0, Math.min(tot(i), lv) - prev);
    if (amount > 0) {
      let best = -Infinity, cnt = 0, heroIn = false;
      for (let i = 0; i < contrib.length; i++) {
        if (!contrib[i].eligible || tot(i) < lv) continue;
        const sc = contrib[i].score;
        if (sc > best) { best = sc; cnt = 1; heroIn = i === 0; } else if (sc === best) { cnt++; if (i === 0) heroIn = true; }
      }
      lastWinShare = heroIn ? 1 / cnt : 0;
      won += amount * lastWinShare;
    }
    prev = lv;
  }
  // tote Einsätze oberhalb der höchsten Stufe berechtigter Spieler gehen in den letzten Pot
  let rest = 0;
  for (let i = 0; i < contrib.length; i++) rest += Math.max(0, tot(i) - prev);
  won += rest * lastWinShare;
  return { won, returned: i1 === 0 ? excess : 0 };
}

/**
 * Erwartungswert jeder Option unter einer Modellvariante (Chips, relativ zum Folden).
 * Je Stichprobe: Reaktion jedes Gegners (verteidigen oder folden; all-in befindliche Gegner bleiben immer im Pot;
 * Gegner, die den offenen Einsatz noch nicht gebracht haben, entscheiden auch bei Check/Call des Helden), dann
 * Side-Pot-Abrechnung über die Endbeiträge (Prüfrunde 3, S-H1–S-H3, S-M1).
 */
function evaluateOptions(view, L, hero, villains, options, S, paramsBy, vr, R0, ctx) {
  const N = S.length;
  const strengthOf = new Map();
  const sOf = (c) => {
    let s = strengthOf.get(c.idx);
    if (s === undefined) { s = view.board.length ? strength(c.a, c.b, view.board) : preflopStrength(c.a, c.b); strengthOf.set(c.idx, s); }
    return s;
  };
  const pot = L.pot;
  const phase = view.street === 0 ? 'pre' : 'post';
  const dead = view.players.filter((p) => p.folded && p.seat !== view.hero).map((p) => p.total);
  const R = (spr) => 1 - (1 - R0) * Math.min(1, Math.max(0, spr));
  // Regeln für Gegner, die einem Einsatz bis "to" gegenüberstehen (eigener Bet/Raise oder bestehender Einsatz)
  const rulesFor = (to, own) => {
    const sz = Math.max(0, (to - L.currentBet) / Math.max(1, pot));
    const eqVs = own && view.street === 0 && to === L.maxTo ? classEquityVs(heroPerceivedPre(view)) : null;
    const heroStr = own && view.street > 0 ? heroRangeStrengths(view, L) : null;
    return villains.map((v, vi) => {
      const cost = Math.min(to - v.commit, v.stack);
      if (v.stack === 0 || cost <= 0) return { always: true, cost: Math.max(0, cost) };
      const p = paramsBy[v.seat][vr];
      let f0, d;
      if (own) {
        f0 = foldParam(view, v, p, L.toCall > 0);
        const mlF = ctx.ml && vr !== 'base' ? ctx.ml.predictFold(v, { view, to, size: sz }) : null;
        // ML ersetzt den Punktschätzer; die Grenzen behalten mindestens ±0,10 Unsicherheit (Prüfrunde 3, S-M2)
        if (mlF != null) { const off = f0 - foldParam(view, v, paramsBy[v.seat].mean, L.toCall > 0); f0 = mlF + (vr === 'lo' ? Math.min(off, -0.1) : vr === 'hi' ? Math.max(off, 0.1) : 0); }
        f0 = Math.min(0.98, Math.max(0.02, f0));
        d = defendShare(f0, sz, phase);
      } else {
        f0 = foldParamExisting(view, v, p);
        d = defendShare(f0, Math.max(0, (L.currentBet - v.commit) / Math.max(1, pot - (L.currentBet - v.commit))), phase);
      }
      const potIfCall = pot + cost + (own ? to - L.commit : 0);
      const sprV = Math.max(0, Math.min(v.stack - cost, hero.stack)) / potIfCall;
      const need = Math.min(0.95, (cost / potIfCall) / (1 - 0.15 * Math.min(1, sprV)));
      return { cost, theta: quantileThreshold(S.map((x) => sOf(x.vh[vi])), 1 - d), need, eqVs, thetaEq: heroStr ? weightedQuantileSorted(heroStr, need) : Infinity };
    });
  };
  const defends = (r, c) => {
    if (r.always) return true;
    const s0 = sOf(c);
    if (s0 >= r.theta) return true;
    if (r.eqVs) return r.eqVs[COMBO_CLASS[c.idx]] >= r.need;
    return s0 >= r.thetaEq;
  };
  // Check/Call: Gegner, die den offenen Einsatz noch bringen müssen, entscheiden; die anderen bleiben im Pot
  const pendingRules = rulesFor(L.currentBet, false).map((r, i) => (villains[i].commit >= L.currentBet ? { always: true, cost: 0 } : r));
  let eqSum = 0, eqSq = 0;
  const res = options.map((opt) => {
    if (opt.type === 'fold') return { opt, ev: 0, se: 0, foldProb: null };
    const own = opt.type === 'bet' || opt.type === 'raise';
    const add = own ? Math.min(opt.to - L.commit, hero.stack) : opt.type === 'call' ? Math.min(L.toCall, hero.stack) : 0;
    const heroTotal = hero.total + add;
    const rules = own ? rulesFor(opt.to, true) : pendingRules;
    let acc = 0, acc2 = 0, foldAll = 0;
    const isShowdownRef = !own && (opt.type === 'call' || (opt.type === 'check' && L.toCall === 0));
    for (const x of S) {
      const contrib = [{ total: heroTotal, eligible: true, score: x.heroScore }];
      let anyIn = false, behindV = 0, inScores = [];
      for (let i = 0; i < villains.length; i++) {
        const v = villains[i], r = rules[i];
        const d = defends(r, x.vh[i]);
        if (d) {
          const t = v.total + r.cost;
          contrib.push({ total: t, eligible: true, score: x.vScores[i] });
          anyIn = true; inScores.push(x.vScores[i]);
          behindV = Math.max(behindV, v.stack - r.cost);
        } else contrib.push({ total: v.total, eligible: false, score: 0 });
      }
      for (const t of dead) contrib.push({ total: t, eligible: false, score: 0 });
      const { won, returned } = heroPayout(contrib);
      let g;
      if (!anyIn) { g = won + returned - add; if (own) foldAll++; }
      else {
        let newPot = 0; for (const c of contrib) newPot += c.total;
        const behind = Math.min(hero.stack - add, behindV);
        g = R(behind / Math.max(1, newPot)) * won + returned - add;
      }
      acc += g; acc2 += g * g;
      if (isShowdownRef) { const sh = anyIn ? share(x.heroScore, inScores) : 1; eqSum += sh; eqSq += sh * sh; }
    }
    return { opt, ev: acc / N, se: Math.sqrt(Math.max(0, acc2 / N - (acc / N) ** 2) / N), foldProb: own ? foldAll / N : null };
  });
  // Angezeigte Equity: gegen die Gegner, die im Check-/Call-Zweig tatsächlich im Pot bleiben
  const ref = res.filter((r) => r.opt.type === 'check' || r.opt.type === 'call').length || 1;
  const n = N * ref;
  res.eqAll = { mean: eqSum / n, se: Math.sqrt(Math.max(0, eqSq / n - (eqSum / n) ** 2) / N) };
  return res;
}

/** Fold-Rate eines Gegners gegen den bereits bestehenden Einsatz (er muss noch handeln, Held checkt/callt). */
function foldParamExisting(view, v, p) {
  if (view.street === 0) {
    const raises = view.actions.filter((a) => a.st === 0 && a.type === 'raise').length;
    if (raises === 0) return 0.6; // gegen Big Blind/Limps: die meisten folden, der Rest limpt mit
    if (raises === 1) return Math.min(0.98, Math.max(0.5, 1 - (p.callOpen + p.threeBet)));
    return 0.9;
  }
  return view.street === 1 ? p.foldToCbetFlop : p.foldToCbetTurn;
}

/**
 * Wahrgenommene Hero-Range aus Sicht der Gegner (Basisparameter, eigene öffentliche Linie inklusive des jetzt
 * geplanten Bets/Raises), als nach Stärke sortierte gewichtete Liste. Gecacht je Entscheidung über das view-Objekt.
 */
const heroRangeCache = new WeakMap();
function heroRangeStrengths(view, L) {
  let out = heroRangeCache.get(view);
  if (out) return out;
  const me = view.players.find((p) => p.seat === view.hero);
  let r = villainRange(view, me, baseParams(), {});
  const kind = L.toCall > 0 ? 'raise' : 'bet';
  r = updateRange(r, view.board, [], kind, kind === 'raise' ? 0.12 : 0.5);
  const items = r.combos(view.board).map((c) => ({ s: strength(c.a, c.b, view.board), w: c.w }));
  items.sort((a, b) => a.s - b.s);
  let tot = 0; for (const x of items) tot += x.w;
  out = { items, tot };
  heroRangeCache.set(view, out);
  return out;
}
let _bp = null;
const baseParams = () => (_bp ||= pickBound(opponentParams(null, 'base'), 'mean'));
function weightedQuantileSorted({ items, tot }, q) {
  if (!items.length || tot <= 0) return Infinity;
  let acc = 0;
  for (const x of items) { acc += x.w; if (acc >= q * tot) return x.s; }
  return items[items.length - 1].s;
}

/** Schwelle so, dass der Anteil f der (gesampelten) Hände darunter liegt. */
function quantileThreshold(values, f) {
  const s = Float64Array.from(values).sort();
  const idx = Math.min(s.length - 1, Math.max(0, Math.floor(f * s.length)));
  return s[idx] + (f >= 0.999 ? 1 : 0);
}

/** Fold-Rate eines Gegners gegen einen eigenen Einsatz (Modellparameter je Situation). */
function foldParam(view, v, p, facing) {
  if (view.street === 0) {
    const raises = view.actions.filter((a) => a.st === 0 && a.type === 'raise').length;
    if (raises >= 1) return p.foldTo3Bet;
    if ((v.pos === 'SB' || v.pos === 'BB') && ['CO', 'BTN', 'SB'].includes(view.positions.get(view.hero))) return p.foldToSteal;
    return Math.max(0.5, 1 - (p.callOpen + p.threeBet));
  }
  if (facing) return p.foldToRaise;
  const pre = view.actions.filter((a) => a.st === 0 && a.type === 'raise');
  const heroPFA = pre.length && pre[pre.length - 1].seat === view.hero;
  if (heroPFA && view.street === 1) return p.foldToCbetFlop;
  if (heroPFA && view.street === 2) return p.foldToCbetTurn;
  return p.foldToCbetFlop;
}

function describe(opt, view) {
  const bb = view.bb;
  const fmt = (x) => `${(Math.round((x / bb) * 10) / 10).toString().replace('.', ',')} BB`;
  let label;
  if (opt.type === 'fold') label = 'Fold';
  else if (opt.type === 'check') label = 'Check';
  else if (opt.type === 'call') label = `Call ${fmt(view.legal.toCall)}`;
  else label = `${opt.type === 'bet' ? 'Bet' : 'Raise auf'} ${fmt(opt.to)}${opt.allIn ? ' (All-in)' : ''}`;
  return { type: opt.type, to: opt.to ?? null, label };
}

function summarizeParams(info) {
  const pick = (p) => ({ mean: round3(p.mean), lo: round3(p.lo), hi: round3(p.hi), n: Math.round(p.n || 0), source: p.source });
  return { foldToCbetFlop: pick(info.foldToCbetFlop), cbetFlop: pick(info.cbetFlop), foldTo3Bet: pick(info.foldTo3Bet), foldToSteal: pick(info.foldToSteal), threeBet: pick(info.threeBet), openLimp: pick(info.openLimp) };
}
const round3 = (x) => Math.round(x * 1000) / 1000;

/** Range- und Nut-Vorteil sowie Blocker (nur Erklärung, fließt nicht in den EV ein). */
function explainExtras(view, ranges, villains) {
  if (!view.board.length || !villains.length) return {};
  const v = villains[0];
  const vr = ranges[v.seat];
  const dead = [...view.board];
  const combos = vr.combos(dead);
  let tot = 0, nut = 0;
  for (const c of combos) { tot += c.w; if (strength(c.a, c.b, view.board) >= 0.9) nut += c.w; }
  const without = vr.combos([...dead, ...view.hole]);
  let nutAfter = 0, totAfter = 0;
  for (const c of without) { totAfter += c.w; if (strength(c.a, c.b, view.board) >= 0.9) nutAfter += c.w; }
  const heroS = strength(view.hole[0], view.hole[1], view.board);
  return {
    rangeInfo: {
      villain: v.seat, villainNutShare: tot ? nut / tot : 0, heroStrengthPercentile: heroS,
      blocker: { nutCombosBefore: round2(nut), nutCombosAfter: round2(nutAfter), removedShare: nut ? 1 - nutAfter / nut : 0 },
    },
  };
}

function explain(res, view) {
  const pct = (x) => `${Math.round(x * 100)} %`;
  const lines = [];
  lines.push(`Empfehlung: ${res.best.label}.`);
  lines.push(`Equity gegen die geschätzte Gegner-Range: ${pct(res.equity.value)} (Monte Carlo, ± ${pct(1.96 * res.equity.se)}).`);
  if (res.potOdds) lines.push(`Pot Odds verlangen mindestens ${pct(res.potOdds.breakEven)} Equity.`);
  const top = [...res.options].sort((a, b) => b.evBase - a.evBase).slice(0, 3);
  lines.push(`Erwartungswerte (Basismodell): ${top.map((o) => `${o.label} ${o.evBase >= 0 ? '+' : ''}${o.evBase.toFixed(2).replace('.', ',')} BB`).join(', ')}.`);
  if (res.mode !== 'base') lines.push(res.adaptation.applied ? `Anpassung an den Gegner angewandt: ${res.adaptation.reason}.` : `${res.adaptation.reason}.`);
  if (res.rangeInfo) lines.push(`Starke Hände (oberes Zehntel) in der Gegner-Range: ${pct(res.rangeInfo.villainNutShare)}; deine Karten blocken davon ${pct(res.rangeInfo.blocker.removedShare)}.`);
  lines.push(MODEL_NOTE);
  return { short: `${res.best.label}`, long: lines.join(' ') };
}

export { cardsStr };
