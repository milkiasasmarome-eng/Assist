// Modul H – eigene Berechnung einer Coach-Empfehlung aus einem Trainer-Ereignis (Web Worker oder Node).
// Eingabe: nur das Ereignis (Wissen des Spielers) und PAIs eigene Gegnerprofile. Keine Daten des Trainer-Coaches.
import { fromTrainerDecision } from '../strategy/view.js';
import { decide } from '../strategy/engine.js';

/**
 * @param {object} ev  Entscheidungsereignis "pai-events-v1"
 * @param {{profiles?:Object<string,object>, mode?:string, samples?:number, ml?:object}} o  profiles: rohe PAI-Profile je Schlüssel
 */
export function computeDecision(ev, o = {}) {
  const view = fromTrainerDecision(ev);
  const profiles = new Map(Object.entries(o.profiles || {}));
  const result = decide(view, { mode: o.mode || 'robust', profiles, samples: o.samples ?? 1500, seed: String(ev.decisionId), explain: true, ml: o.ml || null });
  return {
    result,
    view: {
      street: view.street, bb: view.bb, hole: view.hole, board: view.board, legal: view.legal, hero: view.hero,
      players: view.players.map((p) => ({ seat: p.seat, key: p.key, pos: p.pos, stack: p.stack, commit: p.commit, folded: p.folded })),
    },
  };
}

/** Schlüssel der Gegner eines Ereignisses (für das Laden ihrer Profile). */
export const opponentKeys = (ev, ns = 'pokertrainer') => ev.seats.filter((s) => s.seat !== ev.heroSeat).map((s) => `${ns}/${s.id}`);
