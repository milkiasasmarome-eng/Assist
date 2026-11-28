// Bildfolgen aus simulierten Heads-up-Händen (src/sim) mit exakter Referenz (publicView der Hand): Namen, Button, eigene Karten,
// Board, Pot, Stacks, sichtbare Aktionsbeschriftungen je Straße, Auszahlung. Für den End-to-End-Nachweis der Offline-Kette.
import { generate } from '../../src/sim/generate.js';
import { publicView } from '../../src/data/hand.js';

export const WORDS = { fold: 'Fold', check: 'Check', call: 'Call', bet: 'Bet', raise: 'Raise', sb: 'SB', bb: 'BB' };

/** Hände simulieren (Held = Sitz 0 im Bild) und in Zustände übersetzen. */
export function handFrames(seed, nHands, { hold = 2, names = ['Anna', 'Bert'] } = {}) {
  const players = [{ id: names[0], type: 'tag' }, { id: names[1], type: 'fish' }];
  const { hands } = generate({ seed, players, hands: nHands, fixedTable: names });
  const states = [], truth = [];
  let t = 0;
  const push = (st, n = hold) => { for (let k = 0; k < n; k++) { states.push({ t, ...st, jitter: true }); t += 400; } };
  for (const h of hands) {
    const p = publicView(h);
    const seatOf = (pseat) => p.seats.findIndex((s) => s.seat === pseat); // Bildsitz 0/1
    const heroP = p.seats.find((s) => s.player === names[0]).seat;
    const hc = h.oracle.holes[heroP]; const heroCards = [hc.slice(0, 2), hc.slice(2, 4)]; // Referenz nur für die Darstellung der eigenen Karten
    const stacks = [0, 1].map((i) => p.seats[i].stack);
    const nm = p.seats.map((s) => s.name);
    let pot = 0, street = 0, acts = [null, null];
    const base = () => ({ hero: heroCards, names: nm, button: seatOf(p.button), stacks: stacks.slice(), pot: pot || null, acts: acts.slice() });
    push({ ...base(), board: [], acts: [null, null] }, 2); // vor den Blinds
    for (const a of p.actions) {
      if (a.st !== street) { street = a.st; acts = [null, null]; push({ ...base(), board: p.board.slice(0, [0, 3, 4, 5][street]), acts: [null, null] }, 2); }
      const i = seatOf(a.seat);
      stacks[i] -= a.amount; pot += a.amount; acts[i] = WORDS[a.type];
      push({ ...base(), board: p.board.slice(0, [0, 3, 4, 5][street]) });
    }
    const finalBoard = p.board.slice(0, [0, 3, 4, 5][street]);
    for (const [s, c] of Object.entries(p.result.collected)) stacks[seatOf(Number(s))] += c;
    pot = 0;
    push({ ...base(), board: finalBoard, acts: [null, null], pot: null }, 2); // Auszahlung
    push({ hero: [], board: [], names: nm, button: null, stacks: stacks.slice(), pot: null, acts: [null, null] }, 2); // Hand beendet
    truth.push({ hand: { ...p, hero: heroP, heroCards: heroCards.join('') }, heroCards: heroCards.join(''), board: finalBoard, seatOf: p.seats.map((s) => s.seat) });
  }
  return { states, truth };
}
