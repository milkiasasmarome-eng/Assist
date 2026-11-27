// System C (Prototyp) – Prüfung einer Entscheidung gegen exakt berechnete Werte.
//
// Exakt bewertbar sind nur Entscheidungen, nach denen kein weiterer Entscheidungsknoten folgt, bei festgelegter, dokumentierter
// Gegnerstrategie (Spezifikation, Abschnitt 5.6): River (Fold, Check mit sofortigem Showdown, Call, Bet/Raise, auf den der Gegner
// je Kombination nur foldet oder callt) sowie All-in-Situationen auf früheren Straßen (verbleibende Karten werden vollständig
// aufgezählt). EV relativ zum Zustand vor der Entscheidung (bereits gesetzte Chips sind versunken; EV(Fold) = 0), in Chips,
// als gekürzter Bruch. Split zählt halb. Nicht gecallte Teile eines Einsatzes gehen zurück.
//
// Fälle: {hero:{cards}, board, pot, heroCommit, villainCommit, heroStack, villainStack, bb,
//         villain:{combos:[{cards, w, vsRaise:'call'|'fold'}]}, legal:{toCall, canCheck, canRaise, minTo, maxTo}}

import { HandAccumulator } from './evaluator.js';
import { toCards, remainingDeck, forEachSubset, binom } from './cards.js';
import { finding, strategicSeverity } from './classify.js';

const big = (x) => BigInt(x);
function reduce(num, den) {
  let a = num < 0n ? -num : num, b = den;
  while (b) [a, b] = [b, a % b];
  const g = a || 1n;
  return { num: num / g, den: den / g };
}
const toNumberFrac = (f) => {
  const num = Number(f.num), den = Number(f.den);
  if (!Number.isSafeInteger(num) || !Number.isSafeInteger(den)) throw new Error('System C: EV-Bruch außerhalb des exakten Bereichs');
  return { num, den, value: num / den };
};
const cmp = (a, b) => (a.num * b.den < b.num * a.den ? -1 : a.num * b.den > b.num * a.den ? 1 : 0);

/** Showdown-Anteile je Gegnerkombination: S_c = Σ über Ergänzungen (2 = Sieg, 1 = Split, 0 = Niederlage), R Ergänzungen. */
export function showdownShares(heroCards, board, combos) {
  const hero = toCards(heroCards), bd = toCards(board);
  const k = 5 - bd.length;
  const acc = new HandAccumulator();
  const out = [];
  for (const c of combos) {
    const vc = toCards(c.cards);
    const known = new Set([...hero, ...bd]);
    if (vc.some((x) => known.has(x))) continue; // Card Removal: blockierte Kombination entfällt
    const deck = remainingDeck([...hero, ...bd, ...vc]);
    let S = 0, R = 0;
    for (const x of bd) acc.add(x);
    forEachSubset(deck, k, (run) => {
      for (const x of run) acc.add(x);
      acc.add(hero[0]); acc.add(hero[1]); const h = acc.value(); acc.remove(hero[0]); acc.remove(hero[1]);
      acc.add(vc[0]); acc.add(vc[1]); const v = acc.value(); acc.remove(vc[0]); acc.remove(vc[1]);
      S += h > v ? 2 : h === v ? 1 : 0; R++;
      for (const x of run) acc.remove(x);
    });
    for (const x of bd) acc.remove(x);
    if (R !== binom(deck.length, k)) throw new Error('System C: Zählfehler bei den Ergänzungen');
    out.push({ cards: c.cards, w: c.w ?? 1, vsRaise: c.vsRaise || 'call', S, R });
  }
  if (!out.length) throw new Error('System C: keine zulässige Gegnerkombination');
  return out;
}

/** Exakter EV einer Aktion {type, to} im Fall c (Anteile aus showdownShares). @returns {{num:number, den:number, value:number}} */
export function exactActionEV(c, shares, a) {
  const pot = big(c.pot), hc = big(c.heroCommit || 0), vc = big(c.villainCommit || 0), hs = big(c.heroStack), vs = big(c.villainStack);
  let num = 0n, W = 0n;
  const R = big(shares[0].R);
  for (const s of shares) if (big(s.R) !== R) throw new Error('System C: ungleiche Anzahl Ergänzungen');
  for (const s of shares) {
    const w = big(s.w), S = big(s.S);
    W += w;
    let ev2R; // EV · 2R für diese Kombination
    if (a.type === 'fold') ev2R = 0n;
    else if (a.type === 'check') ev2R = pot * S;
    else if (a.type === 'call') {
      const owe = vc - hc;
      const x = owe < hs ? owe : hs;
      const back = owe - x; // nicht gecallter Teil des Gegnereinsatzes
      const F = pot - back + x;
      ev2R = F * S - 2n * R * x;
    } else if (a.type === 'bet' || a.type === 'raise') {
      const T = big(a.to);
      const x = T - hc;
      if (s.vsRaise === 'fold') ev2R = 2n * R * pot;
      else {
        const need = T - vc;
        const y = need < vs ? need : vs;
        const excess = need - y;
        const xe = x - excess;
        const F = pot + xe + y;
        ev2R = F * S - 2n * R * xe;
      }
    } else throw new Error(`System C: Aktion ${a.type} nicht exakt bewertbar`);
    num += w * ev2R;
  }
  return toNumberFrac(reduce(num, 2n * R * W));
}

/** Zulässigkeit einer Aktion gegen die zulässige Menge des Falls (Regelsatz systemc-nlhe-1, R-4/R-5). */
export function legalInCase(L, a) {
  if (a.type === 'fold') return { ok: true, dominated: !!L.canCheck };
  if (a.type === 'check') return L.canCheck ? { ok: true } : { ok: false, rule: 'R-4', message: 'Check mit offenem Betrag' };
  if (a.type === 'call') return L.toCall > 0 ? { ok: true } : { ok: false, rule: 'R-4', message: 'Call ohne offenen Betrag' };
  if (a.type === 'bet' || a.type === 'raise') {
    if (!L.canRaise) return { ok: false, rule: 'R-6', message: 'kein Raise-Recht' };
    if ((a.type === 'bet') !== !!L.canCheck) return { ok: false, rule: 'R-5', message: `Typ ${a.type} passt nicht zur Lage` };
    if (!(Number.isSafeInteger(a.to) && a.to >= L.minTo && a.to <= L.maxTo)) return { ok: false, rule: 'R-5', message: `Betrag ${a.to} außerhalb ${L.minTo}–${L.maxTo}` };
    return { ok: true };
  }
  return { ok: false, rule: 'R-4', message: `unbekannte Aktion ${a.type}` };
}

/** Folgt nach der Aktion kein weiterer Entscheidungsknoten? (Voraussetzung für einen exakten EV vor dem River) */
export function terminalAfter(c, a) {
  if (toCards(c.board).length === 5 || a.type === 'fold') return true;
  if (a.type === 'check') return false;
  if (c.villainStack === 0) return true;
  if (a.type === 'call') return c.villainCommit - c.heroCommit >= c.heroStack;
  if (a.type === 'bet' || a.type === 'raise') return a.to - c.heroCommit >= c.heroStack || a.to - c.villainCommit >= c.villainStack;
  return false;
}

/** Alle Alternativen eines Falls exakt bewerten. */
export function evaluateCase(c) {
  for (const a of c.alternatives) if (!terminalAfter(c, a)) throw new Error(`System C: Alternative ${a.type} ${a.to ?? ''} ist vor dem River nicht exakt bewertbar (weitere Entscheidungen folgen)`);
  const shares = showdownShares(c.hero.cards, c.board, c.villain.combos);
  const alts = c.alternatives.map((a) => ({ ...a, ev: exactActionEV(c, shares, a) }));
  let best = alts[0].ev;
  for (const x of alts) if (cmp(big0(x.ev), big0(best)) > 0) best = x.ev;
  return { alternatives: alts, best, bestActions: alts.filter((x) => cmp(big0(x.ev), big0(best)) === 0).map((x) => ({ type: x.type, to: x.to ?? null })), shares };
}
const big0 = (f) => ({ num: BigInt(f.num), den: BigInt(f.den) });

/**
 * Prüft eine Entscheidung eines Systems im Fall c.
 * @param {object} c  Fall (siehe oben), optional c.evaluated (Ergebnis von evaluateCase)
 * @param {{type:string, to?:number, claims?:{type:string,to?:number,ev:number,se?:number}[], method?:string}} d
 * @param {{tolerance?:number, zCrit?:number}} [o]
 */
export function checkDecision(c, d, o = {}) {
  const tol = o.tolerance ?? 1e-6; // Chips, für als "exact" gekennzeichnete Werte
  const zCrit = o.zCrit ?? 3.89; // zweiseitig ≈ 1e-4 je Wert, Familie über Holm im Aufrufer möglich
  const ev = c.evaluated || evaluateCase(c);
  const findings = [];
  const legal = legalInCase(c.legal, d);
  if (!legal.ok) {
    findings.push(finding('E-REGEL', { message: `Unzulässige Aktion: ${legal.message}`, rule: legal.rule, observed: { type: d.type, to: d.to ?? null }, expected: c.legal, proof: { ruleset: 'systemc-nlhe-1', rule: legal.rule, legal: c.legal } }));
    return { legal: false, findings, best: ev.best };
  }
  const shares = ev.shares;
  if (!terminalAfter(c, d)) return { legal: true, exact: false, findings, best: ev.best, note: 'Gewählte Aktion führt zu weiteren Entscheidungen; EV nicht exakt bestimmbar (kein Befund).' };
  const chosen = exactActionEV(c, shares, d);
  const lossNum = big(ev.best.num) * big(chosen.den) - big(chosen.num) * big(ev.best.den);
  const loss = toNumberFrac(reduce(lossNum, big(ev.best.den) * big(chosen.den)));
  const lossBB = loss.value / c.bb;
  if (loss.value > 0) {
    findings.push(finding('E-STRAT', {
      severity: strategicSeverity(lossBB), message: `EV-Verlust ${loss.value.toFixed(2)} Chips (${lossBB.toFixed(3)} BB) gegenüber ${ev.bestActions.map((x) => x.type + (x.to ? ' ' + x.to : '')).join('/')}`,
      observed: { type: d.type, to: d.to ?? null, ev: chosen }, expected: { best: ev.bestActions, ev: ev.best },
      proof: { method: 'exact-enumeration', opponentStrategy: 'fest, im Fall dokumentiert', evLoss: loss },
    }));
  }
  for (const cl of d.claims || []) {
    const truth = exactActionEV(c, shares, cl);
    const diff = cl.ev - truth.value;
    if ((d.method === 'exact' || cl.method === 'exact') && Math.abs(diff) > tol) {
      findings.push(finding('E-RECHEN', { message: `EV(${cl.type}${cl.to ? ' ' + cl.to : ''}) ${cl.ev} statt exakt ${truth.value}`, observed: cl.ev, expected: truth, tolerance: tol, proof: { method: 'exact-enumeration' } }));
    } else if ((d.method === 'monte-carlo' || cl.method === 'monte-carlo') && cl.se > 0 && Math.abs(diff) / cl.se > zCrit) {
      findings.push(finding('E-RECHEN', { message: `EV(${cl.type}) liegt ${(Math.abs(diff) / cl.se).toFixed(1)} Standardfehler neben dem exakten Wert`, observed: cl.ev, expected: truth, proof: { method: 'exact-enumeration + z-Test', zCrit } }));
    }
  }
  return { legal: true, dominated: !!legal.dominated, chosenEv: chosen, best: ev.best, bestActions: ev.bestActions, evLoss: loss, evLossBB: lossBB, findings };
}
