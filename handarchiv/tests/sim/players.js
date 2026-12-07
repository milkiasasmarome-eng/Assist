// Parametrische synthetische Gegner. Zweck: kontrollierte Trainingsdaten mit bekannter Wahrheit
// (Parameter, Strategiewechsel, eingebaute Muster), NICHT starkes Spiel.
// Entscheidungen nutzen nur die eigene Hand und öffentliche Informationen (view).

import { classOf } from '../../src/core/cards.js';
import { classPercentile } from '../../src/math/ranges.js';
import { handFeatures } from '../../src/math/board.js';
import { CATEGORY } from '../../src/math/evaluator.js';

const BASE = {
  open: { UTG: 0.13, UTG1: 0.14, UTG2: 0.15, LJ: 0.16, HJ: 0.19, CO: 0.26, BTN: 0.42, SB: 0.34, BB: 0 },
  limp: 0, // zusätzliche Breite für Open-Limps
  overlimp: 0.04, iso: 0.08, threeBet: 0.05, callOpen: 0.1, defend: 0.12,
  fourBet: 0.02, callVs3: 0.06, limpCall: 0.12, limpRaise: 0.02,
  openSize: 2.5, threeBetX: 3.2, fourBetX: 2.3,
  limpStrong: null, // { prob, classes: [...] } – eingebautes Muster
  post: { cbet: 0.6, barrel: 0.45, stab: 0.3, bluff: 0.12, foldWeak: 0.7, foldMedBig: 0.3, raiseStrong: 0.3, checkRaise: 0.12, donk: 0.04, small: 0.33, big: 0.75, sizeTell: 0 },
};

export const PLAYER_TYPES = {
  tag: {},
  nit: { open: { UTG: 0.08, UTG1: 0.08, UTG2: 0.09, LJ: 0.1, HJ: 0.11, CO: 0.15, BTN: 0.22, SB: 0.18, BB: 0 }, threeBet: 0.03, callOpen: 0.06, defend: 0.07, post: { cbet: 0.5, barrel: 0.3, stab: 0.15, bluff: 0.04, foldWeak: 0.85 } },
  lag: { open: { UTG: 0.2, UTG1: 0.21, UTG2: 0.22, LJ: 0.24, HJ: 0.28, CO: 0.38, BTN: 0.58, SB: 0.48, BB: 0 }, threeBet: 0.1, callOpen: 0.12, defend: 0.2, fourBet: 0.04, post: { cbet: 0.75, barrel: 0.6, stab: 0.5, bluff: 0.3, foldWeak: 0.55, raiseStrong: 0.45, checkRaise: 0.2 } },
  fish: { open: { UTG: 0.06, UTG1: 0.06, UTG2: 0.07, LJ: 0.07, HJ: 0.08, CO: 0.1, BTN: 0.12, SB: 0.08, BB: 0 }, limp: 0.35, overlimp: 0.4, iso: 0.04, threeBet: 0.02, callOpen: 0.3, defend: 0.35, limpCall: 0.4, callVs3: 0.12, post: { cbet: 0.4, barrel: 0.25, stab: 0.2, bluff: 0.05, foldWeak: 0.35, foldMedBig: 0.1, raiseStrong: 0.15, checkRaise: 0.05, donk: 0.2 } },
  maniac: { open: { UTG: 0.35, UTG1: 0.36, UTG2: 0.37, LJ: 0.38, HJ: 0.42, CO: 0.5, BTN: 0.7, SB: 0.6, BB: 0 }, threeBet: 0.18, callOpen: 0.15, defend: 0.3, fourBet: 0.08, callVs3: 0.15, openSize: 3.5, post: { cbet: 0.9, barrel: 0.75, stab: 0.7, bluff: 0.55, foldWeak: 0.35, raiseStrong: 0.6, checkRaise: 0.3, big: 1.0 } },
  calling: { limp: 0.15, overlimp: 0.3, callOpen: 0.35, defend: 0.45, callVs3: 0.2, threeBet: 0.02, post: { cbet: 0.45, barrel: 0.3, bluff: 0.05, foldWeak: 0.2, foldMedBig: 0.05, raiseStrong: 0.1, checkRaise: 0.04 } },
};

/** Parameter eines Typs mit optionalen Überschreibungen (tief für open/post). */
export function makeParams(type = 'tag', over = {}) {
  const t = PLAYER_TYPES[type];
  if (!t) throw new Error(`Unbekannter Spielertyp ${type}`);
  const merge = (a, b) => ({ ...a, ...b, open: { ...a.open, ...(b.open || {}) }, post: { ...a.post, ...(b.post || {}) } });
  return merge(merge(BASE, t), over);
}

function suitClassOf(board) {
  const c = [0, 0, 0, 0];
  for (const x of board) c[x & 3]++;
  const m = Math.max(...c);
  return m === 3 ? 'monotone' : m === 2 ? 'two-tone' : 'rainbow';
}

const STRONG = new Set(['AA', 'KK', 'QQ', 'AKs', 'AKo']);

export class ParamAgent {
  /** @param {object} params  aus makeParams  @param {import('../../src/core/rng.js').Rng} rng */
  constructor(params, rng) {
    this.p = params;
    this.rng = rng;
  }

  act(v) {
    return v.street === 0 ? this.preflop(v) : this.postflop(v);
  }

  _raise(L, to) {
    if (!L.canRaise) return L.canCall ? { type: 'call' } : { type: 'check' };
    to = Math.round(to);
    return { type: L.type, to: Math.max(L.minTo, Math.min(L.maxTo, to)) };
  }
  _passive(L) { return L.canCheck ? { type: 'check' } : { type: 'fold' }; }
  _call(L) { return L.canCall ? { type: 'call' } : { type: 'check' }; }

  preflop(v) {
    const P = this.p, L = v.legal, r = this.rng;
    const cls = classOf(v.hole[0], v.hole[1]);
    const q = classPercentile(cls);
    const vol = v.actions.filter((a) => a.st === 0 && !['ante', 'sb', 'bb'].includes(a.type));
    const raises = vol.filter((a) => a.type === 'raise');
    const limpers = vol.filter((a) => a.type === 'call').length;
    const mine = vol.filter((a) => a.seat === v.seat);
    const pos = v.position;
    const bb = v.bb;
    if (raises.length === 0) {
      if (P.limpStrong && P.limpStrong.classes.includes(cls) && r.float() < P.limpStrong.prob) return this._call(L);
      if (limpers === 0) {
        if (q <= (P.open[pos] ?? 0.15)) return this._raise(L, P.openSize * bb + (pos === 'SB' ? 0.5 * bb : 0));
        if (q <= (P.open[pos] ?? 0.15) + P.limp && pos !== 'BB') return this._call(L);
        return this._passive(L);
      }
      if (q <= P.iso) return this._raise(L, (P.openSize + 1 + limpers) * bb);
      if (q <= P.iso + P.overlimp || (pos === 'SB' && q <= P.iso + P.overlimp * 2)) return this._call(L);
      return this._passive(L);
    }
    const last = raises[raises.length - 1];
    if (raises.length === 1) {
      if (mine.some((a) => a.type === 'call')) { // Limp, danach Raise
        if (q <= P.limpRaise || (STRONG.has(cls) && P.limpStrong)) return this._raise(L, last.to * P.threeBetX);
        if (q <= P.limpCall) return this._call(L);
        return this._passive(L);
      }
      const opener = v.positions.get(last.seat);
      const isSteal = ['CO', 'BTN', 'SB'].includes(opener) && vol.indexOf(last) === vol.findIndex((a) => a.type !== 'fold');
      const callers = vol.slice(vol.indexOf(last) + 1).filter((a) => a.type === 'call').length;
      const defending = isSteal && (pos === 'BB' || pos === 'SB');
      const callW = defending ? P.defend : P.callOpen;
      if (q <= P.threeBet) return this._raise(L, last.to * P.threeBetX + callers * last.to);
      if (q <= P.threeBet + callW) return this._call(L);
      return this._passive(L);
    }
    if (raises.length === 2) {
      const iOpened = raises[0].seat === v.seat;
      if (iOpened) {
        if (q <= P.fourBet) return this._raise(L, last.to * P.fourBetX);
        if (q <= P.fourBet + P.callVs3) return this._call(L);
        return this._passive(L);
      }
      if (q <= 0.02) return this._raise(L, last.to * P.fourBetX);
      if (q <= 0.04) return this._call(L);
      return this._passive(L);
    }
    if (q <= 0.012) return this._raise(L, L.maxTo);
    if (q <= 0.03) return this._call(L);
    return this._passive(L);
  }

  postflop(v) {
    const P = this.p.post, L = v.legal, r = this.rng;
    const f = handFeatures(v.hole, v.board, { legacyBoardStraights: true }); // bewusst unverändert (Reproduzierbarkeit der Simulation)
    let s;
    if (f.category >= CATEGORY.STRAIGHT || f.pairType === 'set' || (f.category >= CATEGORY.TWO_PAIR && f.pairType === 'two-pair-both')) s = 'strong';
    else if (f.category >= CATEGORY.TWO_PAIR && f.pairType !== 'none') s = 'strong';
    else if (f.pairType === 'overpair' || f.pairType === 'top-pair') s = 'medium';
    else if (f.flushDraw || f.straightDraw === 'open-ended') s = 'draw';
    else s = 'weak';
    const pre = v.actions.filter((a) => a.st === 0 && a.type === 'raise');
    const pfa = pre.length ? pre[pre.length - 1].seat : null;
    const street = v.street;
    const thisSt = v.actions.filter((a) => a.st === street);
    const prevSt = v.actions.filter((a) => a.st === street - 1);
    const iBetPrev = prevSt.some((a) => a.seat === v.seat && (a.type === 'bet' || a.type === 'raise'));
    const pot = L.pot;
    const size = (strong) => {
      const frac = P.sizeTell ? (strong ? P.big : P.small) : (r.float() < 0.5 ? P.small : P.big);
      return frac;
    };
    if (L.canCheck) {
      let prob;
      if (street === 1 && pfa === v.seat) {
        prob = { strong: 0.9, medium: 0.8, draw: 0.7, weak: P.cbet }[s];
        if (P.cbetBySuit) { const sc = suitClassOf(v.board); if (P.cbetBySuit[sc] !== undefined) prob = P.cbetBySuit[sc]; }
      }
      else if (street === 1 && pfa !== null && pfa !== v.seat && thisSt.length === 0 && !v.players.find((p) => p.seat === pfa)?.folded) prob = P.donk * (s === 'strong' ? 2 : 1);
      else if (iBetPrev) prob = { strong: 0.85, medium: 0.55, draw: 0.5, weak: P.barrel }[s];
      else prob = { strong: 0.7, medium: 0.4, draw: 0.35, weak: P.stab }[s] * (s === 'weak' ? P.bluff / 0.12 * 0.5 : 1);
      if (r.float() < Math.min(1, prob)) return this._raise(L, pot * size(s === 'strong'));
      return { type: 'check' };
    }
    const odds = L.toCall / (pot + L.toCall);
    const iChecked = thisSt.some((a) => a.seat === v.seat && a.type === 'check');
    if (s === 'strong') {
      if (r.float() < (iChecked ? P.checkRaise * 3 : P.raiseStrong)) return this._raise(L, L.currentBet * 3);
      return this._call(L);
    }
    if (s === 'medium') {
      if (odds > 0.33 && r.float() < P.foldMedBig) return { type: 'fold' };
      return this._call(L);
    }
    if (s === 'draw') {
      if (r.float() < P.bluff * 0.5) return this._raise(L, L.currentBet * 3);
      return odds <= 0.35 ? this._call(L) : { type: 'fold' };
    }
    if (r.float() < P.foldWeak) return { type: 'fold' };
    if (r.float() < P.bluff * 0.2) return this._raise(L, L.currentBet * 3);
    return this._call(L);
  }
}

/**
 * Zufallsagent ohne jede Kontextabhängigkeit: Aktionswahrscheinlichkeiten hängen nur davon ab,
 * ob ein Einsatz offen ist. Dient als Nullmodell für die Fehlfundrate der Mustersuche.
 */
export class RandomAgent {
  constructor(rng, probs = { open: { check: 0.6, bet: 0.4 }, facing: { fold: 0.4, call: 0.45, raise: 0.15 } }) { this.rng = rng; this.pr = probs; }
  act(v) {
    const L = v.legal, x = this.rng.float();
    if (L.canCheck) {
      if (x < this.pr.open.bet && L.canRaise) return { type: L.type, to: Math.min(L.maxTo, Math.max(L.minTo, Math.round(L.currentBet + L.pot * 0.6))) };
      return { type: 'check' };
    }
    if (x < this.pr.facing.fold) return { type: 'fold' };
    if (x < this.pr.facing.fold + this.pr.facing.call || !L.canRaise) return { type: 'call' };
    return { type: L.type, to: Math.min(L.maxTo, Math.max(L.minTo, L.currentBet * 3)) };
  }
}
