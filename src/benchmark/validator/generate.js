// System C (Prototyp) – reproduzierbare Offline-Referenzsituationen (feste Seeds, eigener Zufall sfc32).
// Jede Situation wird als versiegelter Referenzfall pai.benchmark/3 (kind "reference-case") geschrieben. Nachweisstufen
// (Spezifikation, Abschnitt 5.1): P1 = beweisbar (von Hand bzw. geschlossene Formel), P2 = exakt aufgezählt mit der eigenen
// Implementierung und gegen mindestens eine Drittquelle gegengeprüft (Prüfung im Werkzeug), P3 = statistisch.

import { SeedRng } from './rng.js';
import { toCards, cardsText, remainingDeck, binom, fraction, forEachSubset } from './cards.js';
import { handValue, categoryOfValue, CATEGORY_NAMES } from './evaluator.js';
import { exactEquity } from './equity.js';
import { settlePots, callOdds } from './pots.js';
import { BettingState, RuleViolation } from './rules.js';
import { evaluateCase } from './decision.js';
import { makeReferenceCase } from './records.js';

export const GENERATOR = Object.freeze({ name: 'systemc-gen', version: '1' });
export const DEFAULT_COUNTS = Object.freeze({ showdown: 600, sidepotHands: 300, equityRiver: 40, equityTurn: 40, equityFlop: 30, equityRange: 12, equityPreflop: 4, potOdds: 60, decision: 40 });

const gen = (seed, i, extra = {}) => ({ ...GENERATOR, seed, index: i, ...extra });

// ---------------------------------------------------------------- hand-ranking (P1)
/** Von Hand begründete Paare: [Hand A, Hand B, erwartete Relation A ? B (1 = A besser, 0 = Split, −1 = B besser), Begründung] */
export const RANKING_EDGE_CASES = [
  ['Ah2c3d4s5h9c8d', '6h2c3d4s5hKdQd', -1, 'Wheel (Straight bis 5) verliert gegen Straight bis 6'],
  ['Ah2h3h4h5hKcQd', '9c8c7c6c5cAdAs', -1, 'Steel Wheel (Straight Flush bis 5) verliert gegen Straight Flush bis 9'],
  ['AhKhQhJhTh2c3d', 'AsKsQsJsTs2d3c', 0, 'zwei Royal Flushes: Split'],
  ['AhJh8h4h2h3c3d', 'KhQhJh9h7h3s3c', 1, 'Flush A-high schlägt Flush K-high (Paar 33 zählt nicht)'],
  ['AhJh8h4h3hKcKd', 'AsJs8s4s2sKhKc', 1, 'Flush AJ843 schlägt Flush AJ842 (fünfte Karte entscheidet)'],
  ['2c2d5h7s9hJcQd', '2h2s5c7d9cJhQs', 0, 'One Pair 2 mit Kickern QJ9 beidseitig: Split'],
  ['AcAdKhKs7c7d2h', 'AhAsKcKd7h7s3c', 0, 'Drei Paare: AAKK, das dritte Paar 77 ist Kicker (7 > 2 bzw. 3) ⇒ Split'],
  ['AcAdKhKs7c7dQh', 'AhAsKcKd7h7sJc', 1, 'Two Pair AAKK: Kicker Q schlägt Kicker J (drittes Paar 77 zählt nicht)'],
  ['QcQdQh5s5c5d2h', 'JsJhJc4s4c4d2c', 1, 'Zwei Drillinge: Full House QQQ55 schlägt JJJ44'],
  ['9c9d9h9s2c3dKh', '8c8d8h8s2c3dQh', 1, 'Four of a Kind 9 schlägt Four of a Kind 8'],
  ['9c9d9h9sAc3d2h', '9c9d9h9sKc3d2h', 1, 'Four of a Kind 9: Kicker A schlägt Kicker K'],
  ['TcJdQhKsAc2d3h', 'TdJcQsKhAd4c5h', 0, 'Straight bis A beidseitig: Split'],
  ['AcKdQh9s8c3d2h', 'AdKcQs9h7c3c2d', 1, 'High Card AKQ98 schlägt AKQ97'],
  ['5c5d9h8s7c2d3h', '5h5s9c8d6c2c3d', 1, 'One Pair 5: Kicker 987 schlägt 986'],
  ['7c7d7hAsKc2d3h', '7s7c7dAcQc2c3d', 1, 'Three of a Kind 7: Kicker AK schlägt AQ (vier Kreuz sind kein Flush)'],
  ['KcKdKh2s2c9d8h', 'KcKsKh3c3d9c8d', -1, 'Full House KKK22 verliert gegen KKK33'],
  ['AhKhQhJh9h8h7h', 'AsKsQsJsTs2c3d', -1, 'Sieben Herz ohne Straße (Flush AKQJ9) verliert gegen Royal Flush'],
  ['6h7h8h9hTh2c2d', '7c8c9cTcJc2h2s', -1, 'Straight Flush bis T verliert gegen Straight Flush bis J'],
  ['Ac2d3h4s5c6d7h', 'Ah9dTc2s3c4d5h', 1, 'Straight bis 7 schlägt Wheel'],
  ['AcAd2h2s3c3d4h', 'AhAs2c2d3h3s5c', -1, 'Two Pair AA33: Kicker 4 verliert gegen Kicker 5'],
];

async function rankingCases(seed) {
  const out = [];
  let i = 0;
  for (const [a, b, rel, why] of RANKING_EDGE_CASES) {
    const A = toCards(a), B = toCards(b);
    const va = handValue(A), vb = handValue(B);
    out.push(await makeReferenceCase({
      caseId: `C1-rank-${String(i).padStart(3, '0')}`, category: 'hand-ranking', generator: gen(seed, i, { kind: 'edge' }),
      input: { a: cardsText(A), b: cardsText(B) },
      expected: { relation: rel, categoryA: CATEGORY_NAMES[categoryOfValue(va)], categoryB: CATEGORY_NAMES[categoryOfValue(vb)] },
      proof: { method: 'hand-computed', level: 'P1', reason: why },
    }));
    i++;
  }
  // geschlossene Kombinatorik der 2.598.960 5-Karten-Hände (P1)
  const C = binom;
  const counts5 = {
    'Straight Flush': 10 * 4, 'Four of a Kind': 13 * 48, 'Full House': 13 * C(4, 3) * 12 * C(4, 2), Flush: (C(13, 5) - 10) * 4,
    Straight: 10 * (4 ** 5 - 4), 'Three of a Kind': 13 * C(4, 3) * C(12, 2) * 16, 'Two Pair': C(13, 2) * C(4, 2) ** 2 * 11 * 4,
    'One Pair': 13 * C(4, 2) * C(12, 3) * 64, 'High Card': (C(13, 5) - 10) * (4 ** 5 - 4),
  };
  const classes5 = 10 + 13 * 12 + 13 * 12 + (C(13, 5) - 10) + 10 + 13 * C(12, 2) + C(13, 2) * 11 + 13 * C(12, 3) + (C(13, 5) - 10);
  out.push(await makeReferenceCase({
    caseId: 'C1-rank-full5', category: 'hand-ranking', generator: gen(seed, i, { kind: 'full-enumeration-5' }),
    input: { enumerate: 'alle 5-Karten-Hände', hands: C(52, 5) },
    expected: { categoryCounts: counts5, distinctValues: classes5 },
    proof: { method: 'closed-form', level: 'P1', formulas: 'z. B. Full House 13·C(4,3)·12·C(4,2); Klassen: 10 SF + 156 Quads + 156 FH + 1277 Flush + 10 Straight + 858 Trips + 858 Two Pair + 2860 Pair + 1277 High Card' },
  }));
  return out;
}

// ---------------------------------------------------------------- showdown (P2)
async function showdownCases(seed, n) {
  const out = [];
  const rng = new SeedRng(`${seed}:showdown`);
  for (let i = 0; i < n; i++) {
    const players = 2 + rng.below(8);
    const deck = rng.sample([...Array(52).keys()], 5 + 2 * players);
    const board = deck.slice(0, 5);
    const holes = [...Array(players)].map((_, p) => deck.slice(5 + 2 * p, 7 + 2 * p));
    const vals = holes.map((h) => handValue([...h, ...board]));
    const best = Math.max(...vals);
    out.push(await makeReferenceCase({
      caseId: `C1-sd-${String(i).padStart(4, '0')}`, category: 'showdown', generator: gen(seed, i),
      input: { board: cardsText(board), holes: holes.map(cardsText) },
      expected: { winners: vals.map((v, p) => (v === best ? p : -1)).filter((p) => p >= 0), categories: vals.map((v) => CATEGORY_NAMES[categoryOfValue(v)]) },
      proof: { method: 'exact-evaluation', level: 'P2', note: 'eigene Bewertung; Drittquellen eval7/treys/phevaluator im Werkzeug' },
    }));
  }
  return out;
}

// ---------------------------------------------------------------- Zufallshände (Regeln + Side Pots, P2)
/** Spielt eine Hand mit zufälligen zulässigen Aktionen; sammelt Proben unzulässiger Aktionen. */
export function randomHand(rng, i) {
  const nSeats = 2 + rng.below(8);
  const seatIds = rng.sample([...Array(9).keys()], nSeats).sort((a, b) => a - b);
  const sb = [1, 5, 25, 50][rng.below(4)], bb = rng.below(5) === 0 ? sb : 2 * sb;
  const ante = rng.below(5) === 0 ? Math.max(1, Math.floor(bb / 4)) : 0;
  const seats = seatIds.map((s) => ({ seat: s, stack: rng.below(3) === 0 ? rng.range(1, 6 * bb) : rng.range(10 * bb, 120 * bb) }));
  const button = seatIds[rng.below(nSeats)];
  const st = new BettingState({ seats, button, sb, bb, ante }).post();
  const actions = [], probes = [];
  for (let guard = 0; guard < 400; guard++) {
    const L = st.legal();
    if (!L) { if (st.liveCount <= 1 || st.street >= 3) break; st.nextStreet(); continue; }
    if (rng.below(4) === 0) {
      const cand = [];
      if (L.toCall > 0) cand.push({ type: 'check', code: 'CHECK_UNZULAESSIG' });
      else cand.push({ type: 'call', code: 'NICHTS_ZU_CALLEN' });
      if (L.canRaise && L.minTo > L.high + 1 && L.minTo < L.maxTo) cand.push({ type: L.kind, to: L.minTo - 1, code: 'RAISE_ZU_KLEIN' });
      if (L.canRaise) cand.push({ type: L.kind, to: L.maxTo + 1, code: 'BETRAG_UEBER_STACK' });
      if (!L.canRaise && L.stack > L.toCall && st.high > 0) cand.push({ type: 'raise', to: Math.min(L.commit + L.stack, st.high + Math.max(bb, 1)), code: 'KEIN_RAISE_RECHT' });
      if (L.canRaise) cand.push({ type: L.kind === 'bet' ? 'raise' : 'bet', to: L.minTo, code: 'TYP_FALSCH' });
      const other = st.p.find((x) => x.seat !== L.seat && !x.folded && !x.allIn);
      if (other) cand.push({ type: 'fold', seat: other.seat, code: 'NICHT_AM_ZUG' });
      const pr = cand[rng.below(cand.length)];
      const chk = st.check({ seat: pr.seat ?? L.seat, type: pr.type, to: pr.to });
      if (chk.ok) throw new Error(`System C: Probe ${JSON.stringify(pr)} wäre zulässig (Generatorfehler)`);
      probes.push({ after: actions.length, street: st.street, action: { seat: pr.seat ?? L.seat, type: pr.type, ...(pr.to !== undefined ? { to: pr.to } : {}) }, code: chk.code });
    }
    let a;
    const u = rng.below(100);
    if (L.toCall > 0) {
      if (u < 22) a = { type: 'fold' };
      else if (u < 70 || !L.canRaise) a = { type: 'call' };
      else a = { type: L.kind, to: rng.below(3) === 0 ? L.maxTo : rng.range(L.minTo, Math.min(L.maxTo, L.minTo + 3 * Math.max(L.high, bb))) };
    } else {
      if (u < 50 || !L.canRaise) a = { type: 'check' };
      else a = { type: L.kind, to: rng.below(4) === 0 ? L.maxTo : rng.range(L.minTo, Math.min(L.maxTo, L.minTo + 2 * Math.max(st.pot, bb))) };
    }
    const rec = st.act({ seat: L.seat, ...a });
    actions.push({ st: rec.st, seat: rec.seat, type: rec.type, amount: rec.amount, to: rec.to });
  }
  const deck = rng.sample([...Array(52).keys()], 5 + 2 * nSeats);
  const holes = {};
  seatIds.forEach((s, k) => { holes[s] = deck.slice(5 + 2 * k, 7 + 2 * k); });
  return { id: i, seats, button, sb, bb, ante, forced: st.log.filter((x) => ['ante', 'sb', 'bb'].includes(x.type)), actions, probes, state: st, board: deck.slice(0, 5), holes };
}

async function handCases(seed, n) {
  const legality = [], sidepots = [];
  const rng = new SeedRng(`${seed}:hands`);
  for (let i = 0; i < n; i++) {
    const h = randomHand(rng, i);
    const st = h.state;
    const contributions = st.p.map((x) => ({ seat: x.seat, amount: x.total, folded: x.folded }));
    const live = st.p.filter((x) => !x.folded).map((x) => x.seat);
    const values = {};
    if (live.length > 1) for (const s of live) values[s] = handValue([...h.holes[s], ...h.board]);
    const settle = settlePots({ contributions, values, button: h.button });
    if (!settle.conserved) throw new Error('System C: Chips nicht erhalten (Generatorfehler)');
    const setup = { seats: h.seats, button: h.button, sb: h.sb, bb: h.bb, ante: h.ante };
    legality.push(await makeReferenceCase({
      caseId: `C1-leg-${String(i).padStart(4, '0')}`, category: 'legality', generator: gen(seed, i),
      input: { ...setup, actions: h.actions, probes: h.probes.map((p) => ({ after: p.after, street: p.street, action: p.action })) },
      expected: { valid: true, forced: h.forced.map((f) => ({ seat: f.seat, type: f.type, amount: f.amount })), finalStreet: st.street, totals: Object.fromEntries(contributions.map((c) => [c.seat, c.amount])), folded: st.p.filter((x) => x.folded).map((x) => x.seat), probeCodes: h.probes.map((p) => p.code) },
      proof: { method: 'rule-replay', level: 'P2', ruleset: 'systemc-nlhe-1', note: 'jede Aktion nach dem Regelsatz zulässig; jede Probe unzulässig mit Regelcode' },
    }));
    sidepots.push(await makeReferenceCase({
      caseId: `C1-pot-${String(i).padStart(4, '0')}`, category: 'side-pot', generator: gen(seed, i),
      input: { button: h.button, contributions, board: live.length > 1 ? cardsText(h.board) : null, holes: live.length > 1 ? Object.fromEntries(live.map((s) => [s, cardsText(h.holes[s])])) : null, fromHand: `C1-leg-${String(i).padStart(4, '0')}` },
      expected: { returned: settle.returned, pots: settle.pots, collected: settle.collected, showdown: settle.showdown },
      proof: { method: 'rule-computation', level: 'P2', rules: 'R-P1 bis R-P4' },
    }));
  }
  return { legality, sidepots };
}

/** Von Hand gerechnete Side-Pot-Fälle (P1). Werte: höher = besser (abstrakt, keine Karten). */
export const SIDEPOT_HAND_CASES = [
  { id: 'drei-allin', button: 3, c: [[1, 100, 0], [2, 300, 0], [3, 500, 0]], v: { 1: 3, 2: 2, 3: 1 }, collected: { 1: 300, 2: 400, 3: 200 }, why: 'Main 3·100 = 300 an Platz 1; Side 2·200 = 400 an Platz 2; 200 von Platz 3 nicht gecallt' },
  { id: 'drei-allin-groesster-gewinnt', button: 3, c: [[1, 100, 0], [2, 300, 0], [3, 500, 0]], v: { 1: 1, 2: 2, 3: 3 }, collected: { 1: 0, 2: 0, 3: 900 }, why: 'Platz 3 gewinnt Main 300 und Side 400, erhält 200 zurück' },
  { id: 'split-ungerader-chip', button: 3, c: [[1, 49, 1], [2, 51, 0], [3, 51, 0]], v: { 2: 5, 3: 5 }, collected: { 1: 0, 2: 76, 3: 75 }, why: 'Pot 151 geteilt: je 75, ungerader Chip an den ersten Gewinner links vom Button (Platz 1 gefoldet ⇒ Platz 2)' },
  { id: 'tote-einsaetze', button: 4, c: [[1, 300, 1], [2, 200, 0], [3, 1000, 0], [4, 0, 1]], v: { 2: 9, 3: 1 }, collected: { 1: 0, 2: 600, 3: 900, 4: 0 }, why: '700 an Platz 3 zurück; Stufe 200: 200+200+200 = 600 an Platz 2; Rest 100 (Platz 1) + 100 (Platz 3) = 200 an Platz 3' },
  { id: 'kein-showdown', button: 1, c: [[1, 300, 0], [2, 50, 1], [3, 100, 1]], v: {}, collected: { 1: 450, 2: 0, 3: 0 }, why: '200 an Platz 1 zurück, Pot 250 an Platz 1' },
  { id: 'allin-groesser-als-call', button: 1, c: [[1, 1000, 0], [2, 400, 0]], v: { 1: 1, 2: 2 }, collected: { 1: 600, 2: 800 }, why: '600 nicht gecallt zurück; Pot 800 an Platz 2' },
  { id: 'dreifach-split-zwei-chips', button: 2, c: [[0, 34, 0], [1, 34, 0], [2, 34, 0], [3, 0, 1]], v: { 0: 7, 1: 7, 2: 7 }, collected: { 0: 34, 1: 34, 2: 34, 3: 0 }, why: 'Pot 102 ⇒ je 34, kein Rest' },
  { id: 'dreifach-split-rest', button: 2, c: [[0, 34, 0], [1, 33, 0], [2, 33, 0], [3, 1, 1]], v: { 0: 7, 1: 7, 2: 7 }, collected: { 0: 35, 1: 33, 2: 33, 3: 0 }, why: 'R-P1: 1 Chip an Platz 0 zurück; Stufe 33: 33+33+33+1 = 100, dreifach geteilt (33, Rest 1); Reihenfolge links vom Button 2: Platz 3 (gefoldet), 0, 1, 2 ⇒ ungerader Chip an Platz 0 ⇒ 35/33/33' },
  { id: 'vier-spieler-zwei-sidepots-split', button: 0, c: [[0, 500, 0], [1, 200, 0], [2, 500, 0], [3, 800, 0]], v: { 0: 4, 1: 9, 2: 4, 3: 1 }, collected: { 0: 450, 1: 800, 2: 450, 3: 300 }, why: '300 an Platz 3 zurück; Main 4·200 = 800 an Platz 1; Side 3·300 = 900 zwischen 0, 2 (und 3) ⇒ Platz 0 und 2 je 450' },
];
async function sidepotHandCases(seed) {
  const out = [];
  let i = 0;
  for (const c of SIDEPOT_HAND_CASES) {
    out.push(await makeReferenceCase({
      caseId: `C1-pot-hand-${c.id}`, category: 'side-pot', generator: gen(seed, i++, { kind: 'hand-computed' }),
      input: { button: c.button, contributions: c.c.map(([seat, amount, f]) => ({ seat, amount, folded: !!f })), values: c.v },
      expected: { collected: c.collected },
      proof: { method: 'hand-computed', level: 'P1', reason: c.why },
    }));
  }
  return out;
}

// ---------------------------------------------------------------- Regeln von Hand (P1)
/** Von Hand begründete Regelfälle: Aufbau, Aktionen, erwartete zulässige Menge am Ende bzw. erwartete Ablehnung. */
export const LEGALITY_HAND_CASES = [
  { id: 'headsup-reihenfolge', setup: { seats: [{ seat: 0, stack: 10000 }, { seat: 1, stack: 10000 }], button: 0, sb: 50, bb: 100 }, actions: [{ seat: 0, type: 'call' }, { seat: 1, type: 'check' }, { street: 1 }], expect: { toAct: 1, toCall: 0, canRaise: true, minTo: 100, maxTo: 9900 }, why: 'Heads-up: Button = Small Blind handelt preflop zuerst; postflop handelt der Big Blind zuerst; Mindest-Bet = BB' },
  { id: 'bb-option', setup: { seats: [{ seat: 0, stack: 10000 }, { seat: 1, stack: 10000 }, { seat: 2, stack: 10000 }], button: 0, sb: 50, bb: 100 }, actions: [{ seat: 0, type: 'call' }, { seat: 1, type: 'call' }], expect: { toAct: 2, toCall: 0, canCheck: true, canRaise: true, minTo: 200, maxTo: 10000 }, why: 'Big Blind hat nach Limps die Option (Check oder Raise auf mindestens 100 + 100 = 200)' },
  { id: 'kurzes-allin-oeffnet-nicht', setup: { seats: [{ seat: 0, stack: 10000 }, { seat: 1, stack: 10000 }, { seat: 2, stack: 10000 }, { seat: 3, stack: 10000 }, { seat: 4, stack: 420 }], button: 4, sb: 50, bb: 100 }, actions: [{ seat: 2, type: 'raise', to: 300 }, { seat: 3, type: 'fold' }, { seat: 4, type: 'raise', to: 420 }, { seat: 0, type: 'fold' }, { seat: 1, type: 'fold' }], expect: { toAct: 2, toCall: 120, canRaise: false }, why: 'Raise auf 300 (voller Raise 200); All-in auf 420 erhöht nur um 120 < 200 ⇒ Platz 2 darf nur callen oder folden (R-6)' },
  { id: 'kurzes-allin-mindestbetrag-fuer-neue', setup: { seats: [{ seat: 0, stack: 10000 }, { seat: 1, stack: 10000 }, { seat: 2, stack: 10000 }, { seat: 3, stack: 10000 }, { seat: 4, stack: 420 }], button: 4, sb: 50, bb: 100 }, actions: [{ seat: 2, type: 'raise', to: 300 }, { seat: 3, type: 'fold' }, { seat: 4, type: 'raise', to: 420 }], expect: { toAct: 0, toCall: 370, canRaise: true, minTo: 620, maxTo: 10000 }, why: 'Small Blind (50 gesetzt) hat noch nicht gehandelt: offen 370, Raise erlaubt; Mindestbetrag = 420 + letzter voller Raise 200 = 620' },
  { id: 'kumulierte-kurze-allins-oeffnen', setup: { seats: [{ seat: 0, stack: 10000 }, { seat: 1, stack: 10000 }, { seat: 2, stack: 10000 }, { seat: 3, stack: 420 }, { seat: 4, stack: 520 }, { seat: 5, stack: 10000 }], button: 5, sb: 50, bb: 100 }, actions: [{ seat: 2, type: 'raise', to: 300 }, { seat: 3, type: 'raise', to: 420 }, { seat: 4, type: 'raise', to: 520 }, { seat: 5, type: 'call' }, { seat: 0, type: 'fold' }, { seat: 1, type: 'fold' }], expect: { toAct: 2, toCall: 220, canRaise: true, minTo: 720, maxTo: 10000 }, why: 'Zwei kurze All-ins (+120, +100) erhöhen zusammen um 220 ≥ 200 ⇒ Platz 2 darf wieder erhöhen (R-6, kumuliert); Mindestbetrag 520 + 200 = 720; Platz 5 hat noch Chips' },
  { id: 'voller-reraise', setup: { seats: [{ seat: 0, stack: 10000 }, { seat: 1, stack: 10000 }, { seat: 2, stack: 10000 }, { seat: 3, stack: 10000 }], button: 3, sb: 50, bb: 100 }, actions: [{ seat: 2, type: 'raise', to: 300 }, { seat: 3, type: 'raise', to: 500 }, { seat: 0, type: 'fold' }, { seat: 1, type: 'fold' }], expect: { toAct: 2, toCall: 200, canRaise: true, minTo: 700, maxTo: 10000 }, why: 'Re-Raise auf 500 ist voll (+200) ⇒ Platz 2 darf erneut erhöhen, mindestens auf 700' },
  { id: 'raise-zu-klein', setup: { seats: [{ seat: 0, stack: 10000 }, { seat: 1, stack: 10000 }, { seat: 2, stack: 10000 }], button: 0, sb: 50, bb: 100 }, actions: [{ seat: 0, type: 'raise', to: 150 }], expect: { reject: 'RAISE_ZU_KLEIN' }, why: 'Raise preflop mindestens auf 200 (BB 100 + voller Raise 100); 150 ist kein All-in' },
  { id: 'check-gegen-einsatz', setup: { seats: [{ seat: 0, stack: 10000 }, { seat: 1, stack: 10000 }, { seat: 2, stack: 10000 }], button: 0, sb: 50, bb: 100 }, actions: [{ seat: 0, type: 'check' }], expect: { reject: 'CHECK_UNZULAESSIG' }, why: 'Preflop ist der Big Blind offen; Check unzulässig' },
  { id: 'nicht-am-zug', setup: { seats: [{ seat: 0, stack: 10000 }, { seat: 1, stack: 10000 }, { seat: 2, stack: 10000 }], button: 0, sb: 50, bb: 100 }, actions: [{ seat: 2, type: 'call' }], expect: { reject: 'NICHT_AM_ZUG' }, why: 'Preflop handelt der Button (Platz 0, links vom Big Blind) zuerst, nicht der Big Blind' },
  { id: 'kurzer-bb-voller-call', setup: { seats: [{ seat: 0, stack: 10000 }, { seat: 1, stack: 10000 }, { seat: 2, stack: 60 }], button: 0, sb: 50, bb: 100 }, actions: [{ seat: 0, type: 'call' }], expect: { toAct: 1, toCall: 50, canRaise: true, minTo: 200, maxTo: 10000 }, why: 'BB all-in mit 60; zu callen ist der volle BB 100 (R-1, Konvention V-2): Button zahlt 100, SB legt 50 nach; Mindest-Raise 200' },
  { id: 'allein-gegen-allin', setup: { seats: [{ seat: 0, stack: 10000 }, { seat: 1, stack: 300 }], button: 0, sb: 50, bb: 100 }, actions: [{ seat: 0, type: 'raise', to: 1000 }, { seat: 1, type: 'call' }], expect: { toAct: null }, why: 'BB callt all-in (300); nur noch ein handlungsfähiger Spieler mit dem höchsten Einsatz ⇒ keine weitere Aktion (R-3); 700 sind nicht gecallt' },
];

async function legalityHandCases(seed) {
  const out = [];
  let i = 0;
  for (const c of LEGALITY_HAND_CASES) {
    out.push(await makeReferenceCase({
      caseId: `C1-leg-hand-${c.id}`, category: 'legality', generator: gen(seed, i++, { kind: 'hand-computed' }),
      input: { ...c.setup, script: c.actions }, expected: c.expect, proof: { method: 'hand-computed', level: 'P1', reason: c.why },
    }));
  }
  return out;
}

/** Führt ein Regelskript aus ({seat,type,to} oder {street:n}); liefert die zulässige Menge am Ende oder den Ablehnungscode. */
export function runScript(setup, script) {
  const st = new BettingState(setup).post();
  for (const a of script) {
    if (a.street !== undefined) { while (st.street < a.street) st.nextStreet(); continue; }
    try { st.act(a); } catch (e) { if (e instanceof RuleViolation) return { reject: e.code }; throw e; }
  }
  const L = st.legal();
  return L ? { toAct: L.seat, toCall: L.toCall, canCheck: L.canCheck, canRaise: L.canRaise, minTo: L.minTo, maxTo: L.maxTo } : { toAct: null };
}

// ---------------------------------------------------------------- Equity (P1/P2)
async function equityCases(seed, counts) {
  const out = [];
  const rng = new SeedRng(`${seed}:equity`);
  let i = 0;
  const add = async (input, ex, level, note) => out.push(await makeReferenceCase({
    caseId: `C1-eq-${String(i).padStart(3, '0')}`, category: 'equity', generator: gen(seed, i++),
    input, expected: { fractions: ex.fractions, equity: ex.equity, runouts: ex.runouts }, proof: { method: 'exact-enumeration', level, note },
  }));
  // P1: Outs von Hand gezählt (Turn): Held AsAd (Set) gegen KhQh auf Ah 7h 2c 3d. Herz-Outs: 13 − 4 = 9, davon paaren 2h und 3h
  // das Board (Full House für den Helden) ⇒ 7 Outs von 44 ⇒ Held 37/44.
  {
    const ex = exactEquity({ players: [{ cards: 'AsAd' }, { cards: 'KhQh' }], board: 'Ah7h2c3d' });
    out.push(await makeReferenceCase({ caseId: 'C1-eq-hand-outs', category: 'equity', generator: gen(seed, i++, { kind: 'hand-computed' }), input: { players: ['AsAd', 'KhQh'], board: 'Ah7h2c3d' }, expected: { fractions: [{ num: 37, den: 44 }, { num: 7, den: 44 }] }, proof: { method: 'hand-computed', level: 'P1', reason: '7 Herz-Outs (9 Herz ohne 2h, 3h) von 44 Karten; System-C-Enumeration: ' + JSON.stringify(ex.fractions) } }));
  }
  const deal = (players, boardLen) => {
    const d = rng.sample([...Array(52).keys()], 2 * players + boardLen);
    return { holes: [...Array(players)].map((_, p) => d.slice(2 * p, 2 * p + 2)), board: d.slice(2 * players) };
  };
  const spec = [['equityRiver', 5, 2, 6], ['equityTurn', 4, 2, 4], ['equityFlop', 3, 2, 3], ['equityPreflop', 0, 2, 2]];
  for (const [key, bl, lo, hi] of spec) {
    for (let k = 0; k < counts[key]; k++) {
      const players = rng.range(lo, hi);
      const { holes, board } = deal(players, bl);
      const ex = exactEquity({ players: holes.map((h) => ({ cards: h })), board });
      await add({ players: holes.map(cardsText), board: cardsText(board) }, ex, 'P2', `${bl} Boardkarten, ${players} Spieler`);
    }
  }
  // Hand gegen explizite Range mit ganzzahligen Gewichten (Turn/River)
  for (let k = 0; k < counts.equityRange; k++) {
    const bl = k % 2 ? 4 : 5;
    const d = rng.sample([...Array(52).keys()], 2 + bl);
    const hero = d.slice(0, 2), board = d.slice(2);
    const rest = remainingDeck(d);
    const all = [];
    forEachSubset(rest, 2, (s) => all.push([s[0], s[1]]));
    const combos = rng.sample(all, rng.range(6, 30)).map((c) => ({ cards: cardsText(c), w: 1 + rng.below(3) }));
    const ex = exactEquity({ players: [{ cards: hero }, { combos }], board });
    await add({ players: [cardsText(hero), { combos }], board: cardsText(board) }, ex, 'P2', `Hand gegen Range (${combos.length} Kombinationen, Gewichte 1–3)`);
  }
  return out;
}

// ---------------------------------------------------------------- Pot Odds / MDF (P1)
async function oddsCases(seed, n) {
  const out = [];
  const rng = new SeedRng(`${seed}:odds`);
  for (let i = 0; i < n; i++) {
    const P = rng.range(100, 20000), B = rng.range(1, 2 * P);
    const mdfF = fraction(P, P + B), be = fraction(B, P + 2 * B), ratio = fraction(P + B, B);
    out.push(await makeReferenceCase({
      caseId: `C1-odds-${String(i).padStart(3, '0')}`, category: i % 2 ? 'mdf' : 'pot-odds', generator: gen(seed, i),
      input: { potBeforeBet: P, bet: B },
      expected: { mdf: mdfF, callBreakEven: be, potOddsRatio: ratio },
      proof: { method: 'closed-form', level: 'P1', formulas: 'MDF = P/(P+B); Break-even des Calls = B/(P+2B); Pot Odds = (P+B):B' },
    }));
  }
  // Call all-in für weniger (gewinnbarer Pot nach den Pot-Regeln)
  const allin = [
    { contributions: [{ seat: 0, amount: 7080, folded: false }, { seat: 1, amount: 100, folded: true }, { seat: 4, amount: 10830, folded: false }], seat: 0, call: 3436, why: 'nach dem Call 10516; gewinnbar 10516 + 100 + 10516 = 21132 ⇒ 3436/21132' },
    { contributions: [{ seat: 0, amount: 500, folded: false }, { seat: 1, amount: 2000, folded: false }, { seat: 2, amount: 2000, folded: false }], seat: 0, call: 300, why: 'nach dem Call 800; gewinnbar 3·800 = 2400 ⇒ 300/2400 = 1/8' },
  ];
  let j = 0;
  for (const a of allin) {
    const r = callOdds(a.contributions, a.seat, a.call);
    out.push(await makeReferenceCase({
      caseId: `C1-odds-allin-${j}`, category: 'pot-odds', generator: gen(seed, n + j++, { kind: 'hand-computed' }),
      input: a, expected: { callBreakEven: fraction(r.call, r.winnable), winnable: r.winnable },
      proof: { method: 'hand-computed', level: 'P1', reason: a.why },
    }));
  }
  return out;
}

// ---------------------------------------------------------------- Entscheidungen (P2)
/** Erzeugt eine Heads-up-Hand bis zur Entscheidung des Helden (River nach Bet oder Check, oder Turn gegen All-in). */
export function decisionScenario(rng, i) {
  const bb = 100, sb = 50;
  const kind = i % 4 === 3 ? 'turn-allin' : i % 4 === 2 ? 'river-check' : 'river-bet';
  const start = kind === 'turn-allin' ? rng.range(1500, 4000) : rng.range(3000, 12000);
  const heroStart = kind === 'turn-allin' ? rng.range(4000, 10000) : start;
  const seats = [{ seat: 0, stack: heroStart }, { seat: 1, stack: start }]; // Held = Button (Platz 0), Gegner = Big Blind
  const st = new BettingState({ seats, button: 0, sb, bb }).post();
  const script = [];
  const act = (a) => { const r = st.act(a); script.push({ st: r.st, seat: r.seat, type: r.type, amount: r.amount, to: r.to }); };
  const open = rng.range(2, 4) * bb;
  act({ seat: 0, type: 'raise', to: open }); act({ seat: 1, type: 'call' });
  st.nextStreet();
  const fb = Math.min(rng.range(1, 8) * 50, st.player(1).stack - 1);
  act({ seat: 1, type: 'bet', to: Math.max(bb, fb) }); act({ seat: 0, type: 'call' });
  st.nextStreet();
  if (kind === 'turn-allin') {
    act({ seat: 1, type: 'bet', to: st.player(1).stack });
  } else {
    act({ seat: 1, type: 'check' }); act({ seat: 0, type: 'check' });
    st.nextStreet();
    if (kind === 'river-bet') act({ seat: 1, type: 'bet', to: Math.max(bb, Math.round((st.pot * rng.range(30, 120)) / 100)) });
    else act({ seat: 1, type: 'check' });
  }
  return { kind, st, script, seats, bb, sb };
}

async function decisionCases(seed, n) {
  const out = [];
  const rng = new SeedRng(`${seed}:decision`);
  for (let i = 0; i < n; i++) {
    const sc = decisionScenario(rng, i);
    const st = sc.st, L = st.legal();
    const boardLen = sc.kind === 'turn-allin' ? 4 : 5;
    const d = rng.sample([...Array(52).keys()], 2 + boardLen);
    const hero = d.slice(0, 2), board = d.slice(2);
    const all = [];
    forEachSubset(remainingDeck(d), 2, (s) => all.push(s.slice()));
    // Gegner-Range (vereinfachtes, dokumentiertes Modell, keine Gleichgewichtsstrategie): nach eigener Handstärke sortiert;
    // River-Bet und Turn-All-in: 70 % aus dem stärksten Drittel (Value), 30 % aus der schwächeren Hälfte (Bluffs/Draws);
    // River-Check: aus dem mittleren Bereich (20.–80. Perzentil).
    const byStrength = all.map((c) => ({ c, v: handValue([...c, ...board]) })).sort((a, b) => b.v - a.v).map((x) => x.c);
    const nPick = rng.range(12, 40);
    const N = byStrength.length;
    let picked;
    if (sc.kind === 'river-check') picked = rng.sample(byStrength.slice(Math.floor(0.2 * N), Math.floor(0.8 * N)), nPick);
    else {
      const nValue = Math.round(0.7 * nPick);
      const value = rng.sample(byStrength.slice(0, Math.floor(N / 3)), nValue);
      const weak = rng.sample(byStrength.slice(Math.floor(N / 2)), nPick - nValue);
      picked = [...value, ...weak];
    }
    // Feste Gegnerstrategie nach einem Raise/Bet des Helden: callt mit der oberen Hälfte der eigenen Range (nach eigener
    // River-Handstärke bzw. Turn-Handstärke mit 6 Karten), Gleichstand an der Grenze callt ebenfalls.
    const strength = picked.map((c) => handValue([...c, ...board]));
    const sorted = [...strength].sort((a, b) => b - a);
    const cut = sorted[Math.floor((sorted.length - 1) / 2)];
    const combos = picked.map((c, k) => ({ cards: cardsText(c), w: 1, vsRaise: strength[k] >= cut ? 'call' : 'fold' }));
    const h = st.player(0), v = st.player(1);
    const legal = { toCall: L.toCall, canCheck: L.canCheck, canRaise: L.canRaise, minTo: L.minTo, maxTo: L.maxTo };
    const alternatives = [{ type: 'fold' }];
    if (L.canCheck) alternatives.push({ type: 'check' }); else alternatives.push({ type: 'call' });
    if (L.canRaise && sc.kind !== 'turn-allin') {
      alternatives.push({ type: L.kind, to: L.minTo });
      const half = L.kind === 'bet' ? Math.max(L.minTo, Math.round(st.pot / 2)) : null;
      if (half && half < L.maxTo && half !== L.minTo) alternatives.push({ type: 'bet', to: half });
      alternatives.push({ type: L.kind, to: L.maxTo });
    }
    const c = { hero: { cards: cardsText(hero) }, board: cardsText(board), pot: st.pot, heroCommit: h.street, villainCommit: v.street, heroStack: h.stack, villainStack: v.stack, bb: sc.bb, villain: { combos }, legal, alternatives };
    const ev = evaluateCase(c);
    const strip = (x) => ({ num: x.num, den: x.den, value: x.value });
    out.push(await makeReferenceCase({
      caseId: `C1-dec-${String(i).padStart(3, '0')}`, category: 'decision', generator: gen(seed, i, { scenario: sc.kind }),
      input: { ...c, history: { seats: sc.seats, button: 0, sb: sc.sb, bb: sc.bb, actions: [...st.log.filter((x) => x.type === 'sb' || x.type === 'bb').map((x) => ({ st: 0, seat: x.seat, type: x.type, amount: x.amount, to: x.to })), ...sc.script] } },
      expected: { alternatives: ev.alternatives.map((a) => ({ type: a.type, to: a.to ?? null, ev: strip(a.ev) })), best: ev.bestActions, bestEv: strip(ev.best) },
      proof: { method: 'exact-enumeration', level: 'P2', opponentStrategy: 'Range explizit (Gewicht 1); nach Bet/Raise des Helden callt die obere Hälfte nach eigener Handstärke, Rest foldet; keine Re-Raises', terminal: 'nach jeder Alternative folgt kein weiterer Entscheidungsknoten' },
    }));
  }
  return out;
}

/** Alle Referenzfälle des Datensatzes in fester Reihenfolge. */
export async function generateReferenceCases(seed = 'systemc-c1', counts = DEFAULT_COUNTS) {
  const c = { ...DEFAULT_COUNTS, ...counts };
  const hands = await handCases(seed, c.sidepotHands);
  return [
    ...(await rankingCases(seed)),
    ...(await showdownCases(seed, c.showdown)),
    ...(await sidepotHandCases(seed)), ...hands.sidepots,
    ...(await legalityHandCases(seed)), ...hands.legality,
    ...(await equityCases(seed, c)),
    ...(await oddsCases(seed, c.potOdds)),
    ...(await decisionCases(seed, c.decision)),
  ];
}
