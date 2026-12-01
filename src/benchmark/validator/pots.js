// System C (Prototyp) – Abrechnung einer Hand: nicht gecallter Einsatz, Main Pot und Side Pots, Gewinner, Split mit
// ungeraden Chips. Eigenständig nach den Regeln geschrieben (docs/SYSTEM_C_SPEZIFIKATION.md, Abschnitt 4.2), ohne PAI-Code.
//
// Regeln (Regelsatz "systemc-nlhe-1"):
//  R-P1 Der Teil des höchsten Gesamteinsatzes, der über den zweithöchsten hinausgeht, wurde nicht gecallt und geht zurück.
//  R-P2 „Schälverfahren“: Solange ein nicht gefoldeter Spieler Resteinsatz hat, bildet der kleinste positive Resteinsatz m
//       eines nicht gefoldeten Spielers die nächste Stufe; jeder Spieler (auch gefoldete) gibt min(Rest, m) in diesen Pot;
//       berechtigt sind die nicht gefoldeten Spieler mit Rest ≥ m. Bleiben danach nur Reste gefoldeter Spieler, gehen sie in
//       den zuletzt gebildeten Pot (tote Einsätze).
//  R-P3 Je Pot gewinnt die höchste Hand unter den Berechtigten; bei Gleichstand wird gleich geteilt, ungerade Chips gehen
//       einzeln reihum an die Gewinner, beginnend beim ersten Platz links vom Button (im Uhrzeigersinn).
//  R-P4 Ohne Showdown (ein Spieler übrig) gewinnt dieser alle Pots.

/**
 * @param {object} o
 * @param {{seat:number, amount:number, folded:boolean}[]} o.contributions  Gesamteinsatz je Platz in der Hand (ganze Chips)
 * @param {Object<number,number>|Map<number,number>} [o.values]  Handwert je nicht gefoldetem Platz (höher = besser), nur bei Showdown
 * @param {number} o.button
 * @returns {{returned:{seat:number,amount:number}|null, pots:{amount:number,eligible:number[],winners:number[]}[], collected:Object<number,number>, showdown:boolean, conserved:boolean}}
 */
export function settlePots(o) {
  const { players, returned, pots, live } = buildPots(o.contributions);
  const seats = players.map((p) => p.seat).sort((a, b) => a - b);
  const bIdx = seats.indexOf(o.button);
  if (bIdx < 0) throw new Error('System C: Button-Platz nicht in der Hand');
  const leftOfButton = (seat) => (seats.indexOf(seat) - bIdx - 1 + 2 * seats.length) % seats.length;
  const val = (s) => (o.values instanceof Map ? o.values.get(s) : o.values ? o.values[s] : undefined);
  const showdown = live.length > 1;

  // R-P3 / R-P4
  const collected = {};
  for (const p of players) collected[p.seat] = 0;
  if (returned) collected[returned.seat] += returned.amount;
  for (const pot of pots) {
    let winners;
    if (!showdown) winners = [live[0]];
    else {
      let best = -Infinity;
      for (const s of pot.eligible) {
        const v = val(s);
        if (typeof v !== 'number') throw new Error(`System C: Handwert für Platz ${s} fehlt`);
        if (v > best) best = v;
      }
      winners = pot.eligible.filter((s) => val(s) === best);
    }
    winners.sort((a, b) => leftOfButton(a) - leftOfButton(b));
    pot.winners = winners;
    const base = Math.floor(pot.amount / winners.length);
    let odd = pot.amount - base * winners.length;
    for (const w of winners) { collected[w] += base; if (odd > 0) { collected[w] += 1; odd--; } }
  }
  const totalIn = players.reduce((x, p) => x + p.amount, 0);
  const totalOut = Object.values(collected).reduce((x, y) => x + y, 0);
  return { returned, pots, collected, showdown, conserved: totalIn === totalOut };
}

/** R-P1 und R-P2: nicht gecallter Einsatz und Pot-Stufen (ohne Gewinner). */
export function buildPots(contributions) {
  const players = contributions.map((c) => ({ seat: c.seat, amount: c.amount, folded: !!c.folded }));
  for (const p of players) if (!Number.isSafeInteger(p.amount) || p.amount < 0) throw new Error(`System C: ungültiger Einsatz auf Platz ${p.seat}`);
  if (new Set(players.map((p) => p.seat)).size !== players.length) throw new Error('System C: Platz doppelt');
  const sorted = [...players].sort((a, b) => b.amount - a.amount);
  let returned = null;
  if (sorted.length > 1 && sorted[0].amount > sorted[1].amount) returned = { seat: sorted[0].seat, amount: sorted[0].amount - sorted[1].amount };
  const rest = new Map(players.map((p) => [p.seat, p.amount - (returned && returned.seat === p.seat ? returned.amount : 0)]));
  const live = players.filter((p) => !p.folded).map((p) => p.seat);
  if (!live.length) throw new Error('System C: kein Spieler mehr in der Hand');
  const pots = [];
  for (;;) {
    const pos = live.filter((s) => rest.get(s) > 0);
    if (!pos.length) break;
    const m = Math.min(...pos.map((s) => rest.get(s)));
    let amount = 0;
    for (const p of players) { const take = Math.min(rest.get(p.seat), m); amount += take; rest.set(p.seat, rest.get(p.seat) - take); }
    pots.push({ amount, eligible: pos.slice().sort((a, b) => a - b), winners: [] });
  }
  let dead = 0;
  for (const p of players) dead += rest.get(p.seat);
  if (dead > 0) {
    if (!pots.length) pots.push({ amount: 0, eligible: live.slice().sort((a, b) => a - b), winners: [] });
    pots[pots.length - 1].amount += dead;
  }
  return { players, returned, pots, live };
}

/**
 * Pot Odds eines Calls aus den Pot-Regeln: Nach dem Call (Betrag c, höchstens der Stack) kann der Spieler nur die Pots gewinnen,
 * für die er berechtigt ist (R-P1/R-P2). Break-even = c / gewinnbarer Betrag (einschließlich des eigenen Calls).
 * @param {{seat:number, amount:number, folded:boolean}[]} contributions  Gesamteinsätze VOR dem Call
 */
export function callOdds(contributions, seat, c) {
  const after = contributions.map((p) => ({ ...p, amount: p.amount + (p.seat === seat ? c : 0) }));
  const { pots } = buildPots(after);
  const winnable = pots.filter((p) => p.eligible.includes(seat)).reduce((x, p) => x + p.amount, 0);
  return { call: c, winnable, breakEven: c / winnable, ratio: (winnable - c) / c };
}
