// Modul H – Nachanalyse gespeicherter Trainingshände: Entscheidungspunkte des Helden aus einem Handdatensatz
// (pai.hand/1 mit hero und heroCards) als Ereignisse "pai-events-v1" rekonstruieren. Verwendet werden nur die eigenen
// Karten und die öffentlichen Aktionen bis zur jeweiligen Entscheidung; spätere Karten und Aktionen sind abgeschnitten.
// 0.6.0: die Auswertung des PokerTrainer-Ereignisstroms liegt im Adapter (src/data/adapters/pokertrainer-events.js).

const BOARD_LEN = [0, 3, 4, 5];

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
