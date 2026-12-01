// Gemeinsame Hilfen für die Reproduktionsskripte (nur lesend auf den eingefrorenen Stand 760960d).
// Sichten entstehen wie in tests/unit/strategy.test.js über fromTrainerDecision (eigene Regel-Engine).
import { fileURLToPath } from 'node:url';
export const ROOT = fileURLToPath(new URL('../../', import.meta.url)).replace(/\/$/, '');
const imp = (p) => import(`${ROOT}/${p}`);
export const { decide, defendShare, classEquityVs } = await imp('src/strategy/engine.js');
export const { fromTrainerDecision } = await imp('src/strategy/view.js');
export const { evaluate } = await imp('src/math/evaluator.js');
export const { parseCards, cardsStr } = await imp('src/core/cards.js');

// 6 Plätze, Button 0 ⇒ SB 1, BB 2, UTG 3, HJ 4, CO 5
export const seats = (stack = 10000) => [0, 1, 2, 3, 4, 5].map((s) => ({ seat: s, id: `p${s}`, name: `P${s}`, start: Array.isArray(stack) ? stack[s] : stack }));
export const ev = (o) => ({ v: 1, type: 'decision', heroSeat: o.hero, heroCards: o.cards, board: o.board || [], button: o.button ?? 0, sb: 50, bb: 100, seats: o.seats || seats(o.stack), actions: o.actions || [] });
export const view = (o) => fromTrainerDecision(ev(o), 'pokertrainer');
export const run = (o, ctx = {}) => decide(view(o), { mode: 'base', samples: 1500, seed: 7, ...ctx });
export const F = (s, st = 0) => ({ st, s, t: 'fold', a: 0 });
export const C = (s, st = 0) => ({ st, s, t: 'call', a: 0 });
export const K = (s, st) => ({ st, s, t: 'check', a: 0 });
export const R = (s, to, st = 0) => ({ st, s, t: 'raise', a: to });
export const B = (s, to, st) => ({ st, s, t: 'bet', a: to });

export function table(r) {
  return r.options.map((o) => `${o.label.padEnd(28)} evBase ${o.evBase.toFixed(3).padStart(8)} BB  se ${o.seBase.toFixed(3)}  foldAll ${o.foldProb == null ? '-' : o.foldProb.toFixed(3)}`).join('\n');
}
export function header(title) { console.log(`\n=== ${title} ===`); }
