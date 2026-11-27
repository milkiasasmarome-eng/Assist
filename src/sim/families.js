// Neue synthetische Gegnerfamilien (0.3.0). Andere Entscheidungsarchitekturen als ParamAgent – für Prüfungen der
// Generalisierung (Kalibrierung, ML, Strategie) gegen Verhalten, das weder in der Entwicklung noch im Training von
// 0.2.0 vorkam. Entscheidungen nutzen nur die eigene Hand und öffentliche Informationen der Simulator-Sicht.
//
//  eq     EquityBot: Postflop Equity gegen eine zufällige Hand (Monte Carlo, 48 Läufe), Call nach Pot Odds + Marge,
//         Raise ab hoher Equity, Bluff-Bets mit geringer Equity; Preflop nach Klassen-Equity und Preis.
//  polar  PolarBot: polarisierte Bets (stark groß, Bluffs groß), mittlere Hände checken; gegen Bets callt er mittlere
//         Hände abhängig von der Einsatzgröße (Potenzgesetz), Draws nach Pot Odds.
//  tilt   TiltBot: ParamAgent-Grundtyp, nach einem Verlust ≥ tiltBB in einer Hand für tiltHands Hände aggressiver
//         (Wechsel auf zweite Parametermenge) – zustandsabhängig, nicht stationär. Das Handergebnis meldet der Simulator
//         über handEnd() (0.3.0, B-10).
//  spr    SprBot: Postflop abhängig vom Stack-zu-Pot-Verhältnis: niedriges SPR ⇒ Top Pair+ wird gestackt, hohes SPR ⇒
//         Pot-Kontrolle; Preflop wie ein ParamAgent-Grundtyp.
//  mimic  MimicBot: passt sich an – zählt Bets/Raises der Gegner über die Sitzung; je aggressiver der Tisch, desto
//         mehr foldet er schwache Hände und desto seltener blufft er (adaptiver Gegner).

import { ParamAgent, makeParams } from './players.js';
import { classOf, deckWithout } from '../core/cards.js';
import { classPercentile } from '../math/ranges.js';
import { handFeatures } from '../math/board.js';
import { evaluate, CATEGORY } from '../math/evaluator.js';

function raiseTo(L, to) {
  if (!L.canRaise) return L.canCall ? { type: 'call' } : { type: 'check' };
  return { type: L.type, to: Math.max(L.minTo, Math.min(L.maxTo, Math.round(to))) };
}
const passive = (L) => (L.canCheck ? { type: 'check' } : { type: 'fold' });
const callOrCheck = (L) => (L.canCall ? { type: 'call' } : { type: 'check' });

/** Equity der eigenen Hand gegen eine zufällige Hand (Monte Carlo mit eigener Zufallsquelle). */
function equityVsRandom(hole, board, rng, n = 48) {
  const deck = deckWithout([...hole, ...board]);
  let s = 0;
  for (let i = 0; i < n; i++) {
    const used = new Set();
    const pick = () => { let c; do { c = deck[rng.int(deck.length)]; } while (used.has(c)); used.add(c); return c; };
    const o1 = pick(), o2 = pick();
    const run = [...board];
    while (run.length < 5) run.push(pick());
    const a = evaluate([...hole, ...run]), b = evaluate([o1, o2, ...run]);
    s += a > b ? 1 : a === b ? 0.5 : 0;
  }
  return s / n;
}

/** Klassen-Equity gegen eine zufällige Hand aus der Perzentil-Rangfolge (monoton, 0,32…0,85). */
const preEq = (cls) => 0.85 - 0.53 * classPercentile(cls);

function strengthClass(hole, board) {
  const f = handFeatures(hole, board);
  if (f.category >= CATEGORY.STRAIGHT || f.pairType === 'set' || f.category >= CATEGORY.TWO_PAIR) return { s: 'strong', f };
  if (f.pairType === 'overpair' || f.pairType === 'top-pair') return { s: 'medium', f };
  if (f.flushDraw || f.straightDraw === 'open-ended') return { s: 'draw', f };
  if (f.pairType !== 'none') return { s: 'weakpair', f };
  return { s: 'air', f };
}

export class EquityBot {
  /** @param {{open?:number, threeBet?:number, callMargin?:number, raiseEq?:number, valueEq?:number, bluff?:number, size?:number}} p */
  constructor(p, rng) { this.p = { open: 0.22, threeBet: 0.05, callMargin: 0.05, raiseEq: 0.82, valueEq: 0.66, bluff: 0.18, size: 0.6, ...p }; this.rng = rng; }
  setRng(rs) { this.rng = rs; }
  act(v) {
    const L = v.legal, P = this.p, cls = classOf(v.hole[0], v.hole[1]);
    if (v.street === 0) {
      const q = classPercentile(cls);
      const raises = v.actions.filter((a) => a.st === 0 && a.type === 'raise').length;
      if (raises === 0) return q <= P.open * (v.position === 'BTN' ? 1.6 : v.position === 'CO' ? 1.25 : 1) ? raiseTo(L, 2.5 * v.bb) : passive(L);
      if (q <= P.threeBet / raises) return raiseTo(L, L.currentBet * 3);
      const odds = L.toCall / (L.pot + L.toCall);
      return preEq(cls) >= odds + P.callMargin + 0.12 * raises ? callOrCheck(L) : passive(L);
    }
    const eq = equityVsRandom(v.hole, v.board, this.rng);
    if (L.canCheck) {
      if (eq >= P.valueEq || (eq < 0.35 && this.rng.float() < P.bluff)) return raiseTo(L, L.pot * (eq >= P.raiseEq ? P.size * 1.4 : P.size));
      return { type: 'check' };
    }
    const odds = L.toCall / (L.pot + L.toCall);
    if (eq >= P.raiseEq && this.rng.float() < 0.6) return raiseTo(L, L.currentBet * 2.8);
    return eq >= odds + P.callMargin ? callOrCheck(L) : passive(L);
  }
}

export class PolarBot {
  /** @param {{type?:string, bluff?:number, callMed?:number, gamma?:number, big?:number, raiseStrong?:number}} p */
  constructor(p, rng) { this.p = { type: 'tag', bluff: 0.3, callMed: 0.75, gamma: 1.2, big: 1.0, raiseStrong: 0.5, ...p }; this.rng = rng; this.pre = new ParamAgent(makeParams(this.p.type), rng); }
  setRng(rs) { this.rng = rs; this.pre.rng = rs; }
  act(v) {
    if (v.street === 0) return this.pre.act(v);
    const L = v.legal, P = this.p, { s } = strengthClass(v.hole, v.board);
    if (L.canCheck) {
      if (s === 'strong' || (s === 'air' && this.rng.float() < P.bluff)) return raiseTo(L, L.pot * P.big);
      return { type: 'check' };
    }
    const frac = L.toCall / Math.max(1, L.pot - L.toCall);
    const odds = L.toCall / (L.pot + L.toCall);
    if (s === 'strong') return this.rng.float() < P.raiseStrong ? raiseTo(L, L.currentBet * 3) : callOrCheck(L);
    if (s === 'medium') return this.rng.float() < Math.min(1, P.callMed * Math.pow(0.6 / Math.max(0.1, frac), P.gamma)) ? callOrCheck(L) : passive(L);
    if (s === 'draw') return odds <= 0.3 ? callOrCheck(L) : passive(L);
    if (s === 'weakpair') return frac <= 0.4 && this.rng.float() < 0.5 ? callOrCheck(L) : passive(L);
    return passive(L);
  }
}

export class TiltBot {
  /** @param {{type?:string, tiltType?:string, tiltBB?:number, tiltHands?:number}} p */
  constructor(p, rng) {
    this.p = { type: 'tag', tiltType: 'maniac', tiltBB: 25, tiltHands: 40, ...p };
    this.calm = new ParamAgent(makeParams(this.p.type), rng); this.tilt = new ParamAgent(makeParams(this.p.tiltType), rng);
    this.left = 0; this.triggers = 0;
  }
  setRng(rs) { this.calm.rng = rs; this.tilt.rng = rs; }
  /**
   * Ergebnis der eigenen Hand (vom Simulator nach jeder Hand gemeldet, vor Nachkauf/Reset). Prüfbefund B-10: Die frühere
   * Erkennung über den Stack zu Handbeginn übersah Verluste mit Nachkauf und hielt Resets nach Gewinnen für Verluste.
   */
  handEnd({ net, bb }) {
    if (-net >= this.p.tiltBB * bb) { this.left = this.p.tiltHands; this.triggers++; }
    else if (this.left > 0) this.left--;
  }
  get tilted() { return this.left > 0; }
  act(v) { return (this.left > 0 ? this.tilt : this.calm).act(v); }
}

export class SprBot {
  /** @param {{type?:string, lowSpr?:number, highSpr?:number, bluff?:number}} p */
  constructor(p, rng) { this.p = { type: 'lag', lowSpr: 3, highSpr: 8, bluff: 0.15, ...p }; this.rng = rng; this.pre = new ParamAgent(makeParams(this.p.type), rng); }
  setRng(rs) { this.rng = rs; this.pre.rng = rs; }
  act(v) {
    if (v.street === 0) return this.pre.act(v);
    const L = v.legal, P = this.p, { s } = strengthClass(v.hole, v.board);
    const me = v.players.find((x) => x.seat === v.seat);
    const spr = me.stack / Math.max(1, L.pot);
    const commit = spr <= P.lowSpr, control = spr >= P.highSpr;
    if (L.canCheck) {
      if (s === 'strong' || (s === 'medium' && commit)) return raiseTo(L, commit ? L.maxTo : L.pot * 0.66);
      if (s === 'medium' && !control) return this.rng.float() < 0.5 ? raiseTo(L, L.pot * 0.4) : { type: 'check' };
      if ((s === 'air' || s === 'draw') && this.rng.float() < P.bluff * (control ? 0.5 : 1)) return raiseTo(L, L.pot * 0.5);
      return { type: 'check' };
    }
    const odds = L.toCall / (L.pot + L.toCall);
    if (s === 'strong') return commit ? raiseTo(L, L.maxTo) : this.rng.float() < 0.35 ? raiseTo(L, L.currentBet * 3) : callOrCheck(L);
    if (s === 'medium') return commit ? (this.rng.float() < 0.5 ? raiseTo(L, L.maxTo) : callOrCheck(L)) : control && odds > 0.3 ? passive(L) : callOrCheck(L);
    if (s === 'draw') return odds <= (commit ? 0.4 : 0.28) ? callOrCheck(L) : passive(L);
    return passive(L);
  }
}

export class MimicBot {
  /** @param {{type?:string, k?:number}} p  k = Stärke der Anpassung */
  constructor(p, rng) {
    this.p = { type: 'fish', k: 1.5, ...p };
    this.base = makeParams(this.p.type);
    this.agent = new ParamAgent(structuredClone(this.base), rng);
    this.seen = new Set(); this.agg = 1; this.tot = 4; // Startwert: Aggressionsanteil 0,25
  }
  setRng(rs) { this.agent.rng = rs; }
  act(v) {
    // Aggression der anderen Spieler in abgeschlossenen Teilen der aktuellen Hand (jede Aktion nur einmal gezählt)
    for (let i = 0; i < v.actions.length; i++) {
      const a = v.actions[i];
      const id = `${v.ts}:${i}`;
      if (a.seat === v.seat || ['ante', 'sb', 'bb'].includes(a.type) || this.seen.has(id)) continue;
      this.seen.add(id);
      if (a.type === 'bet' || a.type === 'raise') this.agg++;
      if (a.type !== 'check') this.tot++;
    }
    if (this.seen.size > 5000) this.seen.clear();
    const x = this.agg / this.tot - 0.25; // > 0: aggressiver Tisch
    const P = this.agent.p.post, B = this.base.post, k = this.p.k;
    P.foldWeak = Math.min(0.95, Math.max(0.05, B.foldWeak + k * x));
    P.bluff = Math.min(0.6, Math.max(0, B.bluff - k * 0.5 * x));
    P.foldMedBig = Math.min(0.9, Math.max(0, B.foldMedBig + k * 0.5 * x));
    return this.agent.act(v);
  }
}

const CTOR = { eq: EquityBot, polar: PolarBot, tilt: TiltBot, spr: SprBot, mimic: MimicBot };
/**
 * Spielerbeschreibung für generate(): {id, agent: (rng) => Agent}. generate() ruft die Fabrik je Hand auf; die Instanz bleibt
 * über die Hände eines Laufs erhalten (Zustand von TiltBot/MimicBot), nur die Zufallsquelle der Hand wird gesetzt.
 * Jeder Aufruf von familyPlayer erzeugt einen neuen Spieler (z. B. je Tisch).
 */
export function familyPlayer(id, family, params = {}) {
  const C = CTOR[family];
  if (!C) throw new Error(`Unbekannte Familie ${family}`);
  let inst = null;
  return { id, family, params, agent: (rs) => { if (!inst) inst = new C(params, rs); else inst.setRng(rs); return inst; } };
}
export const FAMILIES = Object.keys(CTOR);
