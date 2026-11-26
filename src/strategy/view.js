// Modul G/H – Entscheidungssicht für die Strategie-Engine aus verschiedenen Quellen.
// Grundsatz: Die Sicht enthält nur, was der Spieler zum Entscheidungszeitpunkt weiß
// (eigene Karten, Board, öffentliche Aktionen, Stacks). Gegnerkarten und Gegnerstrategien sind nie enthalten.

import { HandState } from '../data/state.js';
import { parseCards } from '../core/cards.js';

/** Aus der Sicht eines Simulator-Agenten (src/sim/table.js). */
export function fromSimView(v, ns = 'sim') {
  let button = null;
  for (const [seat, pos] of v.positions) if (pos === 'BTN') button = seat;
  return {
    hero: v.seat, hole: v.hole.slice(), board: v.board.slice(), street: v.street, bb: v.bb, sb: v.sb, button,
    positions: v.positions, legal: v.legal,
    actions: v.actions.map((a) => ({ st: a.st, seat: a.seat, type: a.type, amount: a.amount, to: a.to })),
    players: v.players.map((p) => ({ seat: p.seat, key: `${ns}/${p.player}`, pos: v.positions.get(p.seat), stack: p.stack, commit: p.commit, total: p.total, folded: p.folded, allIn: p.allIn })),
  };
}

const PT_TYPES = new Set(['sb', 'bb', 'fold', 'check', 'call', 'bet', 'raise']);

/**
 * Aus einem Entscheidungsereignis des PokerTrainers (Brücke "pai-events-v1").
 * Die Aktionen werden mit der eigenen Regel-Engine nachgespielt; daraus entstehen Stacks, Pot und legale
 * Aktionen unabhängig vom PokerTrainer. Wirft, wenn das Ereignis unvollständig oder widersprüchlich ist.
 * @param {object} e  {heroSeat, heroCards:"AhKd", board:["Qs",...], button, sb, bb, seats:[{seat,id,name,start}], actions:[{st,s,t,a,add?}]}
 */
export function fromTrainerDecision(e, ns = 'pokertrainer') {
  const allowed = new Set(['v', 'type', 'decisionId', 'handId', 'ts', 'heroSeat', 'heroCards', 'board', 'button', 'sb', 'bb', 'seats', 'actions', 'street']);
  for (const k of Object.keys(e)) if (!allowed.has(k)) throw new Error(`Unzulässiges Feld im Ereignis: ${k}`);
  const st = new HandState({ seats: e.seats.map((s) => ({ seat: s.seat, stack: s.start })), button: e.button, sb: e.sb, bb: e.bb });
  st.postForced();
  const commit = new Map();
  let street = -1;
  const actions = st.actions.map((a) => ({ st: a.st, seat: a.seat, type: a.type, amount: a.amount, to: a.to }));
  for (const a of e.actions) {
    if (!PT_TYPES.has(a.t)) throw new Error(`Unbekannte Aktion ${a.t}`);
    if (a.t === 'sb' || a.t === 'bb') continue;
    while (a.st > st.street) { if (!st.roundComplete) throw new Error('Straßenwechsel vor Ende der Setzrunde'); st.nextStreet(); }
    if (a.st !== street) { street = a.st; commit.clear(); }
    const to = a.t === 'bet' || a.t === 'raise' ? a.a : undefined;
    const rec = st.apply({ seat: a.s, type: a.t, to });
    actions.push({ st: rec.st, seat: rec.seat, type: rec.type, amount: rec.amount, to: rec.to });
  }
  while (st.roundComplete && !st.handOver && st.street < 3 && st.toAct === null) st.nextStreet();
  const L = st.legal();
  if (!L || L.seat !== e.heroSeat) throw new Error('Laut eigener Regel-Engine ist der Held nicht am Zug');
  const board = parseCards((e.board || []).join(''));
  if (board.length !== [0, 3, 4, 5][st.street]) throw new Error('Boardlänge passt nicht zur Straße');
  const hole = parseCards(e.heroCards);
  const pos = st.position;
  const byId = new Map(e.seats.map((s) => [s.seat, s.id]));
  return {
    hero: e.heroSeat, hole, board, street: st.street, bb: e.bb, sb: e.sb, button: e.button, positions: pos, legal: L, actions,
    players: st.players.map((p) => ({ seat: p.seat, key: `${ns}/${byId.get(p.seat)}`, pos: pos.get(p.seat), stack: p.stack, commit: p.commit, total: p.total, folded: p.folded, allIn: p.allIn })),
  };
}
