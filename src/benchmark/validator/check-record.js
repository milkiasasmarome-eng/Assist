// System C (Prototyp) – unabhängige Prüfung eines Entscheidungsdatensatzes (pai.benchmark/2 oder /3, z. B. aus pai-referenz-v1).
// Geprüft wird nur, was aus dem Entscheidungsteil exakt oder statistisch nachweisbar ist; Bewertungen von System A/B werden
// nie als Referenz übernommen, sondern nachgerechnet:
//   C-FMT  Struktur und Siegel                         → E-FORMAT
//   C-LECK Informationsstand                           → E-LECK
//   C-REG  Nachspielen der öffentlichen Aktionen mit dem eigenen Regelsatz; Zustand (Pot, offener Betrag, Mindest-/Höchstbetrag,
//          Stacks, Einsätze, Platz am Zug) und Zulässigkeit jeder Alternative und der Empfehlung → E-REGEL
//   C-ODDS Pot Odds (geschlossene Formel)              → E-RECHEN
//   C-EQ   Equity gegen eine zufällige Hand: exakt (Flop/Turn/River, eigene Enumeration) bzw. preflop statistisch (eigene
//          Monte-Carlo-Schätzung; p-Wert wird zurückgegeben, Holm-Korrektur über die Familie im Aufrufer) → E-RECHEN
//   C-ZEIT Rechenzeit gegen das Zeitbudget             → E-ZEIT (Hinweis, da die Last bei der Messung nicht dokumentiert ist)

import { checkStructure, checkSeal, checkLeaks, formatVersion } from './records.js';
import { replayActions } from './rules.js';
import { exactEquity, monteCarloVsRandom } from './equity.js';
import { finding } from './classify.js';
import { callOdds } from './pots.js';
import { normCdf } from './stats.js';
import { rankOfCard, suitOfCard, RANK_CHARS } from './cards.js';

const classKey = (cs) => {
  const [a, b] = cs.map(rankOfCard).sort((x, y) => y - x);
  return RANK_CHARS[a] + RANK_CHARS[b] + (a === b ? '' : suitOfCard(cs[0]) === suitOfCard(cs[1]) ? 's' : 'o');
};

/**
 * @param {object} r Datensatz
 * @param {{equity?:boolean, mcSamples?:number, mcCache?:Map, timeBudgetMs?:number, seed?:string}} [o]
 * @returns {Promise<{findings:object[], checks:object[], stat:object|null, equity:object|null}>}
 */
export async function checkDecisionRecord(r, o = {}) {
  const findings = [], checks = [];
  const push = (id, passed, detail = {}) => checks.push({ id, passed, ...detail });
  // C-FMT
  const struct = checkStructure(r);
  const fmt = [...struct, ...(formatVersion(r) ? await checkSeal(r) : [])];
  findings.push(...fmt); push('C-FMT', fmt.length === 0);
  // Bei Strukturfehlern sind die übrigen Prüfungen nicht belastbar: abbrechen (nur der Formatbefund zählt)
  if (struct.length || formatVersion(r) !== 2 && formatVersion(r) !== 3) return { findings, checks, stat: null, equity: null };
  // C-LECK
  const lk = checkLeaks(r);
  findings.push(...lk); push('C-LECK', lk.length === 0);
  const d = r.decisionTime, s = d.state;
  // C-REG
  const paid = new Map();
  for (const a of s.actions) paid.set(a.seat, (paid.get(a.seat) || 0) + (a.amount || 0));
  const seats = s.players.map((p) => ({ seat: p.seat, stack: p.stack + (paid.get(p.seat) || 0) }));
  const reg = [];
  const regErr = (message, extra = {}) => reg.push(finding('E-REGEL', { message, proof: { ruleset: 'systemc-nlhe-1', check: 'Nachspielen der öffentlichen Aktionen', ...extra }, ...extra }));
  let L = null;
  try {
    const ante = Math.max(0, ...s.actions.filter((a) => a.type === 'ante').map((a) => a.amount));
    const { state, errors } = replayActions({ seats, button: s.button, sb: s.sb, bb: s.bb, ante }, s.actions);
    for (const e of errors) regErr(`Aktion ${e.index}: ${e.message}`, { rule: e.code, path: `decisionTime.state.actions[${e.index}]` });
    if (!errors.length) {
      while (state.street < s.street) {
        if (!state.roundComplete()) { regErr('Straße im Datensatz weiter als die abgeschlossenen Setzrunden', { rule: 'R-3' }); break; }
        state.nextStreet();
      }
      L = state.legal();
      if (!L) regErr('Laut Regelsatz ist niemand am Zug', { rule: 'R-2/R-3' });
      else {
        if (L.seat !== d.hero.seat) regErr(`Am Zug ist Platz ${L.seat}, nicht der Held (Platz ${d.hero.seat})`, { rule: 'R-2' });
        const cmp = [['pot', L.pot, s.pot], ['toCall', L.toCall, s.toCall], ['minTo', L.minTo, s.minTo ?? null], ['maxTo', L.maxTo, s.maxTo ?? null]];
        for (const [k, mine, theirs] of cmp) if (mine !== theirs) regErr(`${k} im Datensatz ${theirs}, nach Regelsatz ${mine}`, { rule: k === 'minTo' || k === 'maxTo' ? 'R-5' : 'R-4', path: `decisionTime.state.${k}`, expected: mine, observed: theirs });
        for (const p of s.players) {
          const q = state.player(p.seat);
          if (q.stack !== p.stack || q.street !== p.commit || q.folded !== !!p.folded) regErr(`Platz ${p.seat}: Stack/Einsatz/Fold weicht ab`, { rule: 'R-4', path: `decisionTime.state.players[seat=${p.seat}]`, expected: { stack: q.stack, commit: q.street, folded: q.folded }, observed: { stack: p.stack, commit: p.commit, folded: !!p.folded } });
        }
        const altOk = (a) => state.check({ type: a.type, to: a.type === 'bet' || a.type === 'raise' ? a.to : undefined });
        d.result.alternatives.forEach((a, i) => { const c = altOk(a); if (!c.ok) regErr(`Alternative ${a.label}: ${c.message}`, { rule: c.code, path: `decisionTime.result.alternatives[${i}]` }); });
        const rec = d.result.recommendation;
        const rc = altOk(rec);
        if (!rc.ok) regErr(`Empfehlung ${rec.label || rec.type}: ${rc.message}`, { rule: rc.code, path: 'decisionTime.result.recommendation' });
        else if (rc.dominated) findings.push(finding('E-STRAT', { severity: 'hinweis', path: 'decisionTime.result.recommendation', message: 'Fold empfohlen, obwohl Check zulässig ist (dominiert)', proof: { argument: 'Check ist zulässig; Fold kann nie mehr EV haben als Check' } }));
      }
    }
  } catch (e) {
    regErr(`Nachspielen nicht möglich: ${e.message}`, { rule: e.code || 'AUFBAU' });
  }
  findings.push(...reg); push('C-REG', reg.length === 0, { replayed: !!L });
  // C-ODDS (Pot Odds aus den Pot-Regeln R-P1/R-P2: nur der für den Spieler gewinnbare Betrag zählt, Spezifikation 5.4)
  const po = d.result.potOdds;
  if (po && s.toCall > 0) {
    const contrib = s.players.map((p) => ({ seat: p.seat, amount: paid.get(p.seat) || 0, folded: !!p.folded }));
    const ref = callOdds(contrib, d.hero.seat, s.toCall);
    const ok = Math.abs(po.breakEven - ref.breakEven) <= 1e-12 && Math.abs(po.ratio - ref.ratio) <= 1e-12 * ref.ratio;
    if (!ok) findings.push(finding('E-RECHEN', { path: 'decisionTime.result.potOdds', message: 'Pot Odds weichen vom gewinnbaren Pot nach den Pot-Regeln ab', expected: ref, observed: po, tolerance: 1e-12, proof: { formula: 'breakEven = c / W, W = Summe der Pots, für die der Spieler nach dem Call berechtigt ist (R-P1/R-P2)' } }));
    push('C-ODDS', ok, { allInForLess: s.toCall >= (s.players.find((p) => p.seat === d.hero.seat) || {}).stack, simpleFormulaDiffers: Math.abs(po.breakEven - s.toCall / (s.pot + s.toCall)) > 1e-12 });
  } else if (po && s.toCall === 0) {
    const ok = po.breakEven === 0;
    if (!ok) findings.push(finding('E-RECHEN', { path: 'decisionTime.result.potOdds.breakEven', message: 'Break-even ohne offenen Betrag muss 0 sein', expected: 0, observed: po.breakEven, proof: { formula: 'toCall = 0 ⇒ breakEven = 0' } }));
    push('C-ODDS', ok);
  }
  // C-EQ
  let stat = null, eqInfo = null;
  const ev = d.math && d.math.equityVsRandom;
  if (ev && o.equity !== false) {
    const hero = d.hero.cards, board = s.board;
    if (board.length >= 3) {
      const ex = exactEquity({ players: [{ cards: hero }, 'random'], board });
      const truth = ex.equity[0];
      eqInfo = { street: s.street, method: ev.method, pai: ev.value, exact: truth, fraction: ex.fractions[0], diff: ev.value - truth };
      if (ev.method === 'exact') {
        const tol = 1e-6; // PAI speichert 6 Nachkommastellen
        const ok = Math.abs(ev.value - truth) <= tol;
        if (!ok) findings.push(finding('E-RECHEN', { path: 'decisionTime.math.equityVsRandom', message: `exakt gekennzeichnete Equity ${ev.value} statt ${truth}`, expected: ex.fractions[0], observed: ev.value, tolerance: tol, proof: { method: 'exact-enumeration (System C)', runouts: ex.runouts, combos: ex.weightTotal } }));
        push('C-EQ', ok, { kind: 'exact' });
      } else if (ev.method === 'monte-carlo') {
        const se = ev.ci95HalfWidth / 1.959963984540054;
        const z = se > 0 ? (ev.value - truth) / se : 0;
        eqInfo.inCi = Math.abs(ev.value - truth) <= ev.ci95HalfWidth + 1e-6;
        stat = { kind: 'mc-vs-exact', z, p: 2 * (1 - normCdf(Math.abs(z))), path: 'decisionTime.math.equityVsRandom', expected: truth, observed: ev.value };
        push('C-EQ', true, { kind: 'statistisch (Holm im Aufrufer)' });
      }
    } else if (ev.method === 'monte-carlo') {
      const key = classKey(hero);
      const cache = o.mcCache || new Map();
      let mc = cache.get(key);
      if (!mc) { mc = monteCarloVsRandom({ hero, samples: o.mcSamples ?? 100000, seed: `${o.seed || 'systemc-eq'}:${key}` }); cache.set(key, mc); }
      const sePai = ev.ci95HalfWidth / 1.959963984540054;
      const se = Math.sqrt(sePai ** 2 + mc.se ** 2);
      const z = (ev.value - mc.equity) / se;
      eqInfo = { street: 0, method: ev.method, pai: ev.value, systemC: mc.equity, systemCse: mc.se, cls: key, diff: ev.value - mc.equity };
      stat = { kind: 'mc-vs-mc', z, p: 2 * (1 - normCdf(Math.abs(z))), path: 'decisionTime.math.equityVsRandom', expected: mc.equity, observed: ev.value };
      push('C-EQ', true, { kind: 'statistisch (Holm im Aufrufer)' });
    }
  }
  // C-ZEIT
  const budget = o.timeBudgetMs ?? 2000;
  if (typeof d.result.computeMs === 'number' && d.result.computeMs > budget) {
    findings.push(finding('E-ZEIT', { severity: 'hinweis', path: 'decisionTime.result.computeMs', message: `${d.result.computeMs.toFixed(0)} ms über dem Budget ${budget} ms (Last bei der Messung nicht dokumentiert)`, observed: d.result.computeMs, expected: `≤ ${budget}`, proof: { rule: 'Zeitbudget', load: 'unbekannt' } }));
    push('C-ZEIT', false);
  } else push('C-ZEIT', true);
  return { findings, checks, stat, equity: eqInfo };
}
