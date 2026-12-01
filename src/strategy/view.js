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
 * Aus einem Entscheidungsereignis der Schnittstelle "pai-events-v1" (eigene, autorisierte Trainingsumgebung).
 * Die Aktionen werden mit der eigenen Regel-Engine nachgespielt; daraus entstehen Stacks, Pot und legale
 * Aktionen unabhängig vom PokerTrainer. Wirft, wenn das Ereignis unvollständig oder widersprüchlich ist.
 * @param {object} e  {heroSeat, heroCards:"AhKd", board:["Qs",...], button, sb, bb, seats:[{seat,id,name,start}], actions:[{st,s,t,a,add?}]}
 */
export function fromTrainerDecision(e, ns) {
  // 0.6.0 (S8/A2): Namensraum kommt von der Ereignisquelle (Adapter), kein trainerspezifischer Standard im Kern
  if (typeof ns !== 'string' || !/^[A-Za-z0-9_.-]{1,64}$/.test(ns)) throw new Error('Namensraum der Ereignisquelle fehlt');
  const allowed = new Set(['v', 'type', 'decisionId', 'handId', 'ts', 'heroSeat', 'heroCards', 'board', 'button', 'sb', 'bb', 'seats', 'actions', 'street']);
  for (const k of Object.keys(e)) if (!allowed.has(k)) throw new Error(`Unzulässiges Feld im Ereignis: ${k}`);
  // Prüfung auch der verschachtelten Felder und der Werte (Prüfrunde 3, M-6/N-8): nichts wird geraten oder ergänzt
  const SEAT_KEYS = new Set(['seat', 'id', 'name', 'start']), ACT_KEYS = new Set(['st', 's', 't', 'a']);
  const safe = (x, lo, hi) => Number.isSafeInteger(x) && x >= lo && x <= hi;
  if (!Array.isArray(e.seats) || e.seats.length < 2 || e.seats.length > 9) throw new Error('Ungültige Plätze im Ereignis');
  for (const s of e.seats) {
    if (!s || typeof s !== 'object') throw new Error('Ungültiger Platz im Ereignis');
    for (const k of Object.keys(s)) if (!SEAT_KEYS.has(k)) throw new Error(`Unzulässiges Feld in seats: ${k}`);
    if (!safe(s.seat, 0, 8) || !safe(s.start, 0, 1e12) || typeof s.id !== 'string' || !/^[A-Za-z0-9_\-]{1,40}$/.test(s.id)) throw new Error('Ungültige Platzangaben im Ereignis');
  }
  if (!Array.isArray(e.actions) || e.actions.length > 400) throw new Error('Ungültige Aktionen im Ereignis');
  for (const a of e.actions) {
    if (!a || typeof a !== 'object') throw new Error('Ungültige Aktion im Ereignis');
    for (const k of Object.keys(a)) if (!ACT_KEYS.has(k)) throw new Error(`Unzulässiges Feld in actions: ${k}`);
    if (!safe(a.st, 0, 3) || !safe(a.s, 0, 8) || !safe(a.a ?? 0, 0, 1e12)) throw new Error('Ungültige Aktionswerte im Ereignis');
  }
  if (!safe(e.sb, 1, 1e12) || !safe(e.bb, e.sb, 1e12) || !safe(e.button, 0, 8) || !safe(e.heroSeat, 0, 8)) throw new Error('Ungültige Blinds, Button oder Platz im Ereignis');
  const holeChk = parseCards(e.heroCards || ''), boardChk = parseCards((e.board || []).join(''));
  if (holeChk.length !== 2) throw new Error('Genau zwei eigene Karten erforderlich');
  if (new Set([...holeChk, ...boardChk]).size !== holeChk.length + boardChk.length) throw new Error('Karten doppelt (eigene Karten und Board)');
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
