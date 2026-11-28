// Modul H – Nachanalyse gespeicherter Trainingshände: Entscheidungspunkte des Helden aus einem Handdatensatz
// (pai.hand/1 mit hero und heroCards) als Ereignisse "pai-events-v1" rekonstruieren. Verwendet werden nur die eigenen
// Karten und die öffentlichen Aktionen bis zur jeweiligen Entscheidung; spätere Karten und Aktionen sind abgeschnitten.
// Außerdem (0.4.0): Entscheidungen aus dem Ereignisstrom des PokerTrainers 2.2+ ("PokerTrainer-Ereignisse"), geprüft gegen die
// eigene Regel-Engine.
import { fromPokerTrainerEvents } from '../data/adapters/pokertrainer-events.js';
import { fromTrainerDecision } from '../strategy/view.js';

const BOARD_LEN = [0, 3, 4, 5];

/**
 * Entscheidungen aus einem Ereignisstrom des PokerTrainers (Schema 1). Jede Entscheidung wird mit der eigenen Regel-Engine
 * nachgespielt; Pot, Call-Betrag und Raise-Grenzen müssen mit den Angaben des Trainers übereinstimmen, sonst wird sie mit Grund
 * abgelehnt (nicht geraten). Die Empfehlungen des Trainer-Coaches werden weder gelesen noch zurückgegeben.
 * @returns {{decisions:{event:object, actual:object|null}[], errors:object[], meta:object}}
 */
export function decisionEventsFromTrainerEvents(json, o = {}) {
  const r = fromPokerTrainerEvents(json, o);
  const decisions = [], errors = r.errors.slice();
  for (const d of r.decisions) {
    try {
      const v = fromTrainerDecision(d.event);
      const L = v.legal, T = d.trainerState;
      const diff = [];
      if (L.pot !== T.pot) diff.push(`Pot ${L.pot} ≠ ${T.pot}`);
      if (L.toCall !== T.callAmount) diff.push(`Call-Betrag ${L.toCall} ≠ ${T.callAmount}`);
      if (L.canRaise !== T.canRaise) diff.push('Raise-Recht');
      else if (L.canRaise && (L.minTo !== T.minTo || L.maxTo !== T.maxTo)) diff.push(`Raise-Grenzen ${L.minTo}–${L.maxTo} ≠ ${T.minTo}–${T.maxTo}`);
      if (diff.length) throw new Error(`Zustand widerspricht der eigenen Regel-Engine: ${diff.join(', ')}`);
      decisions.push({ event: d.event, actual: d.actual });
    } catch (e) {
      errors.push({ hand: d.event.handId, decisionId: d.event.decisionId, error: e.message });
    }
  }
  return { decisions, errors, meta: { ...r.meta, checked: r.decisions.length } };
}

/**
 * @param {object} h  Hand im Format pai.hand/1 (mit hero, heroCards)
 * @returns {{event:object, actual:{t:string,a:number}}[]}
 */
export function decisionEventsFromHand(h) {
  if (h.hero == null || !h.heroCards) return [];
  const seats = h.seats.map((s) => ({ seat: s.seat, id: s.player, name: s.name || s.player, start: s.stack }));
  const acts = h.actions.filter((a) => !['ante'].includes(a.type));
  const out = [];
  const prior = [];
  let k = 0;
  for (const a of acts) {
    if (a.seat === h.hero && !['sb', 'bb'].includes(a.type)) {
      out.push({
        event: {
          v: 1, type: 'decision', decisionId: `${h.id}#${k++}`, handId: h.id, ts: h.ts,
          heroSeat: h.hero, heroCards: h.heroCards, board: h.board.slice(0, BOARD_LEN[a.st]), street: a.st,
          button: h.button, sb: h.game.sb, bb: h.game.bb, seats, actions: prior.slice(),
        },
        actual: { t: a.type, a: a.type === 'bet' || a.type === 'raise' ? a.to : a.amount },
      });
    }
    prior.push({ st: a.st, s: a.seat, t: a.type, a: a.type === 'bet' || a.type === 'raise' ? a.to : a.amount });
  }
  return out;
}
