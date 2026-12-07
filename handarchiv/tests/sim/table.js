// Synthetischer Tisch: spielt eine Hand mit Agenten nach den Regeln aus src/data/state.js
// und erzeugt einen Datensatz im Format pai.hand/1 (mit Oracle-Feld für Referenztests).

import { HandState } from '../../src/data/state.js';
import { cardStr, cardsStr } from '../../src/core/cards.js';
import { evaluate } from '../../src/math/evaluator.js';
import { SCHEMA } from '../../src/core/version.js';

/**
 * @param {object} o
 * @param {{seat:number, player:string, name:string, stack:number, agent:{act:Function}}[]} o.seats
 * @param {number} o.button
 * @param {number} o.sb
 * @param {number} o.bb
 * @param {number} [o.ante]
 * @param {import('../../src/core/rng.js').Rng} o.rng   Kartenstrom
 * @param {number} o.ts
 * @param {string} o.handId
 * @param {string} [o.ns]
 * @param {(seat:number, won:boolean, allIn:boolean)=>boolean} [o.reveal] entscheidet, ob eine Showdown-Hand aufgedeckt wird (Standard: alle)
 * @param {number} [o.hero]  Platz des Nutzers (bekommt heroCards)
 */
export function playHand(o) {
  const st = new HandState({ seats: o.seats.map((s) => ({ seat: s.seat, stack: s.stack })), button: o.button, sb: o.sb, bb: o.bb, ante: o.ante || 0 });
  st.postForced();
  const deck = o.rng.shuffle([...Array(52).keys()]);
  // Austeilen: zwei Runden ab links vom Button
  const holes = new Map();
  let d = 0;
  const order = [];
  for (let k = 1; k <= st.n; k++) order.push(st.players[(st.bi + k) % st.n].seat);
  for (const s of order) holes.set(s, [deck[d++]]);
  for (const s of order) holes.get(s).push(deck[d++]);
  const fullBoard = deck.slice(d, d + 5);
  const boardLen = [0, 3, 4, 5];
  const bySeat = new Map(o.seats.map((s) => [s.seat, s]));
  const violations = [];

  const publicActions = () => st.actions.map((a) => ({ ...a }));
  while (!st.handOver) {
    const L = st.legal();
    if (!L) {
      if (st.street === 3) break;
      st.nextStreet();
      continue;
    }
    const s = bySeat.get(L.seat);
    const view = {
      seat: L.seat, position: st.position.get(L.seat), hole: holes.get(L.seat).slice(),
      board: fullBoard.slice(0, boardLen[st.street]), street: st.street, legal: L,
      bb: o.bb, sb: o.sb, actions: publicActions(), positions: st.position,
      players: st.players.map((p) => ({ seat: p.seat, stack: p.stack, commit: p.commit, total: p.total, folded: p.folded, allIn: p.allIn, player: bySeat.get(p.seat).player })),
      ts: o.ts,
    };
    let a = s.agent.act(view);
    try {
      st.apply({ type: a.type, to: a.to });
    } catch (e) {
      violations.push({ seat: L.seat, action: a, error: e.message });
      st.apply(L.canCheck ? { type: 'check' } : { type: 'fold' });
    }
  }
  const live = st.players.filter((p) => !p.folded);
  const showdown = live.length > 1;
  const board = showdown ? fullBoard.slice() : fullBoard.slice(0, boardLen[st.street]);
  const scores = new Map();
  if (showdown) for (const p of live) scores.set(p.seat, evaluate([...holes.get(p.seat), ...fullBoard]));
  const res = st.settle(scores);
  const shown = [];
  if (showdown) {
    for (const p of live) {
      const won = res.collected[p.seat] > (res.returned && res.returned.seat === p.seat ? res.returned.amount : 0);
      const show = o.reveal ? o.reveal(p.seat, won, p.allIn) : true;
      if (show) shown.push({ seat: p.seat, cards: cardsStr(holes.get(p.seat)) });
    }
  }
  const ns = o.ns || 'sim';
  const hand = {
    schema: SCHEMA.hand,
    id: `${ns}:${o.handId}`,
    source: { ns, handId: o.handId, origin: 'simulation' },
    ts: o.ts,
    game: { sb: o.sb, bb: o.bb, ante: o.ante || 0 },
    button: o.button,
    seats: o.seats.map((s) => ({ seat: s.seat, player: s.player, name: s.name, stack: s.stack })),
    hero: o.hero ?? null,
    heroCards: o.hero != null ? cardsStr(holes.get(o.hero)) : null,
    actions: st.actions.map((a) => ({ st: a.st, seat: a.seat, type: a.type, amount: a.amount, to: a.to, allIn: a.allIn })),
    board: board.map(cardStr),
    shown,
    result: { collected: res.collected, rake: 0, showdown },
    oracle: { holes: Object.fromEntries([...holes].map(([s, c]) => [s, cardsStr(c)])) },
  };
  const finalStacks = new Map(st.players.map((p) => [p.seat, p.stack + res.collected[p.seat]]));
  return { hand, finalStacks, violations };
}
