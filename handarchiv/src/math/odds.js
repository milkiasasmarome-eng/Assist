// Pot Odds, Break-even, Implied Odds, Fold Equity, SPR, MDF und einfache EV-Modelle.
// Konvention: pot = Pot VOR der eigenen Aktion, einschließlich aller Einsätze der Gegner auf dieser Straße.
// Alle Beträge in Chips (ganze Zahlen oder Big Blinds, solange einheitlich).

/** Pot Odds als Verhältnis "pot : toCall" und Break-even-Equity toCall / (pot + toCall). */
export function potOdds(pot, toCall) {
  if (toCall <= 0) return { ratio: Infinity, breakEven: 0 };
  return { ratio: pot / toCall, breakEven: toCall / (pot + toCall) };
}

/**
 * Implied Odds: zusätzlicher Gewinn X auf späteren Straßen, der einen Call mit Equity e
 * gerade profitabel macht. EV(Call) = e·(pot + X) − (1 − e)·toCall = 0.
 */
export function impliedOddsNeeded(pot, toCall, e) {
  if (e <= 0) return Infinity;
  return Math.max(0, ((1 - e) * toCall - e * pot) / e);
}

/**
 * Reverse Implied Odds: erwarteter späterer Verlust L, der einen sonst profitablen Call kippt.
 * EV(Call) = e·pot − (1 − e)·toCall − L = 0  ⇒  L = e·pot − (1 − e)·toCall.
 */
export function reverseImpliedTolerance(pot, toCall, e) {
  return e * pot - (1 - e) * toCall;
}

/**
 * EV eines Calls mit getrennten Szenarien (alle Werte relativ zum Zustand vor dem Call).
 * winProb: Gewinn am Showdown, laterWin: erwarteter Zusatzgewinn wenn vorne,
 * laterLoss: erwarteter Zusatzverlust wenn hinten.
 */
export function evCall({ pot, toCall, e, laterWin = 0, laterLoss = 0 }) {
  return e * (pot + laterWin) - (1 - e) * (toCall + laterLoss);
}

/** Benötigte Fold Equity eines reinen Bluffs: B / (pot + B). */
export function requiredFoldEquity(pot, bet) {
  return bet / (pot + bet);
}

/** Minimum Defense Frequency gegen einen Einsatz B in einen Pot P: P / (P + B). */
export function mdf(pot, bet) {
  return pot / (pot + bet);
}

/**
 * EV eines Bets/Raises mit Fold Equity, vereinfachtes Modell ohne Folgeaktionen:
 * EV = FE·pot + (1 − FE)·(e·(pot + bet + callAmount) − bet).
 * callAmount = Betrag, den der Gegner nachlegt (bei Bet = bet).
 */
export function evBet({ pot, bet, foldEquity, eWhenCalled, callAmount = bet }) {
  return foldEquity * pot + (1 - foldEquity) * (eWhenCalled * (pot + bet + callAmount) - bet);
}

/** Effektiver Stack eines Spielers gegen die übrigen aktiven Spieler. */
export function effectiveStack(heroStack, villainStacks) {
  if (!villainStacks.length) return 0;
  return Math.min(heroStack, Math.max(...villainStacks));
}

/** Stack-to-Pot Ratio. */
export function spr(effStack, pot) {
  return pot > 0 ? effStack / pot : Infinity;
}

/**
 * Exakte Trefferwahrscheinlichkeit für Outs (unabhängig davon, ob die Outs reichen):
 * eine Karte: outs / unseen; zwei Karten: 1 − C(unseen − outs, 2) / C(unseen, 2).
 */
export function outsProbability(outs, unseen, cards) {
  if (cards === 1) return outs / unseen;
  if (cards === 2) return 1 - ((unseen - outs) * (unseen - outs - 1)) / (unseen * (unseen - 1));
  throw new Error('cards muss 1 oder 2 sein');
}

/** Faustregel 2/4 zum Vergleich mit dem exakten Wert (nur Erklärzweck). */
export function ruleOf2and4(outs, cards) {
  return Math.min(1, (cards === 2 ? 4 : 2) * outs / 100);
}

/**
 * Gewinnbare Töpfe eines Calls (K2, H2): Nur Chips bis zum eigenen Gesamteinsatz sind gewinnbar; Seitentöpfe haben eigene Berechtigte.
 * contrib: Map Platz → bisheriger Gesamteinsatz in der Hand (alle Straßen, auch gefoldeter Spieler); hero: eigener Platz;
 * call: zusätzlicher Betrag des Calls (bereits auf den Reststack begrenzt); live: lebende (nicht gefoldete) Gegner.
 * Schicht ℓ zwischen den Stufen L(ℓ−1) und L(ℓ) enthält von jedem Spieler max(0, min(Beitrag, L(ℓ)) − L(ℓ−1)); berechtigt sind die
 * lebenden Gegner mit Beitrag ≥ L(ℓ). EV(Call) − EV(Fold) = Σ e(k_ℓ)·A_ℓ − call (e(0) = 1).
 * callEff = wirksamer Call (ohne den ungecallt zurückkommenden Teil `zurueck`); EV(Call) − EV(Fold) = Σ e(k_ℓ)·A_ℓ − callEff.
 * @returns {{schichten:{bis:number, betrag:number, gegner:number}[], gewinnbar:number, nichtGewinnbar:number, gesamt:number, call:number, callEff:number, zurueck:number}}
 */
export function winnablePots(contrib, hero, call, live) {
  const cH = contrib.get(hero) || 0;
  // Gegenprüfung K2: Über dem höchsten Beitrag eines anderen Spielers kommt der eigene Einsatz ungecallt zurück (z. B. kurzer Big
  // Blind all-in unter der Blindstufe). Dieser Teil ist weder Risiko noch gewinnbarer Pot: wirksamer Call = T − eigener Beitrag.
  const maxOther = Math.max(0, ...[...contrib].filter(([s]) => s !== hero).map(([, v]) => v));
  const T = Math.min(cH + call, Math.max(cH, maxOther));
  const callEff = T - cH, zurueck = call - callEff;
  const c = new Map(contrib); c.set(hero, T);
  const levels = [...new Set([...live].map((s) => Math.min(c.get(s) || 0, T)).filter((v) => v > 0).concat([T]))].sort((a, b) => a - b);
  const schichten = []; let prev = 0;
  for (const L of levels) {
    let betrag = 0;
    for (const v of c.values()) betrag += Math.max(0, Math.min(v, L) - prev);
    if (betrag > 0) schichten.push({ bis: L, betrag, gegner: [...live].filter((s) => (c.get(s) || 0) >= L).length });
    prev = L;
  }
  const gesamt = [...c.values()].reduce((q, v) => q + v, 0);
  const gewinnbar = schichten.reduce((q, s) => q + s.betrag, 0);
  return { schichten, gewinnbar, nichtGewinnbar: gesamt - gewinnbar, gesamt, call, callEff, zurueck };
}
