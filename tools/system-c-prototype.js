// System C – Offline-Validierungsprototyp (Modul J 0.4.0, Arbeitspaket 12).
//
// 1. Erzeugt reproduzierbare Referenzsituationen mit festen Seeds (pai.benchmark/3, kind "reference-case") und versiegelt sie.
// 2. Selbstprüfung: von Hand bzw. geschlossen bewiesene Fälle (P1) gegen die eigene Implementierung.
// 3. Gegenprüfung gegen eine dritte Quelle (Python: eval7, treys, phevaluator, scipy, jsonschema; tests/reference/system_c_cross.py).
// 4. Vergleich mit PAI (System B: src/math, src/data, src/strategy). Abweichungen werden BERICHTET, nicht korrigiert.
// 5. Prüfung des PAI-Referenzdatensatzes pai-referenz-v1 (948 Entscheidungen) mit dem unabhängigen Validator.
// 6. Mutationsproben: absichtlich eingebaute Fehler je Fehlerklasse müssen erkannt und richtig klassifiziert werden.
//
// Der Validator (src/benchmark/validator/*) importiert nichts aus PAI; nur dieses Werkzeug lädt PAI zum Vergleich.
// Aufruf: node tools/system-c-prototype.js [--verify] [--no-python] [--quick]
//   --verify    erzeugt die Referenzfälle neu und vergleicht die Siegelliste mit dem Manifest (Reproduzierbarkeit)
//   --no-python ohne Drittquelle (gilt dann als „nicht geprüft“)
//   --quick     kleine Fallzahlen (Entwicklung; schreibt nach tests/results/tmp/)
import { writeFileSync, readFileSync, mkdirSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { gunzipSync } from 'node:zlib';
import { loadavg, cpus } from 'node:os';
import * as SC from '../src/benchmark/validator/index.js';
import { generateReferenceCases, DEFAULT_COUNTS, GENERATOR, runScript } from '../src/benchmark/validator/generate.js';
// ---- System B (PAI), nur zum Vergleich
import { evaluate as paiEvaluate } from '../src/math/evaluator.js';
import { equity as paiEquity } from '../src/math/equity.js';
import { Range } from '../src/math/ranges.js';
import { potOdds as paiPotOdds, mdf as paiMdf, evCall as paiEvCall, evBet as paiEvBet } from '../src/math/odds.js';
import { studentTQuantile as paiTQuantile } from '../src/math/statistics.js';
import { comboIndex } from '../src/core/cards.js';
import { HandState, IllegalAction } from '../src/data/state.js';
import { fromTrainerDecision } from '../src/strategy/view.js';
import { decide, ENGINE_VERSION } from '../src/strategy/engine.js';
import { VERSION } from '../src/core/version.js';

const ARGS = new Set(process.argv.slice(2));
const VERIFY = ARGS.has('--verify'), QUICK = ARGS.has('--quick'), PY = !ARGS.has('--no-python');
const SEED = 'systemc-c1';
const COUNTS = QUICK ? { showdown: 40, sidepotHands: 40, equityRiver: 4, equityTurn: 4, equityFlop: 2, equityRange: 2, equityPreflop: 0, potOdds: 6, decision: 8 } : DEFAULT_COUNTS;
const OUTDIR = QUICK ? 'tests/results/tmp/system-c' : 'tests/results/system-c';
const CASES = `${OUTDIR}/referenz-c1.jsonl`, MANIFEST = `${OUTDIR}/referenz-c1.manifest.json`;
const ORDER_N = QUICK ? 20000 : 200000;
mkdirSync(OUTDIR, { recursive: true });
mkdirSync('tests/results/tmp', { recursive: true });

const cpu0 = process.cpuUsage();
const phases = {};
let phaseStart = process.cpuUsage(), wallStart = performance.now();
const phase = (name) => { const c = process.cpuUsage(phaseStart); phases[name] = { cpuS: +((c.user + c.system) / 1e6).toFixed(2), wallS: +((performance.now() - wallStart) / 1000).toFixed(1) }; phaseStart = process.cpuUsage(); wallStart = performance.now(); };
const load = { loadavgStart: loadavg().map((x) => +x.toFixed(2)), cores: cpus().length };
const seal = (r) => r.seal;

// ---------------------------------------------------------------- 1. Referenzfälle
const cases = await generateReferenceCases(SEED, COUNTS);
const listHash = await SC.sha256Hex(cases.map(seal).join('\n'));
const byCategory = {};
for (const c of cases) byCategory[c.category] = (byCategory[c.category] || 0) + 1;
phase('erzeugen');
if (VERIFY) {
  if (!existsSync(MANIFEST)) throw new Error('Manifest fehlt – erst ohne --verify erzeugen');
  const man = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  const stored = SC.fromJsonLines(readFileSync(CASES, 'utf8'));
  const sameSeals = stored.records.length === cases.length && stored.records.every((r, i) => r.seal === cases[i].seal);
  let sealsValid = 0;
  for (const r of stored.records) if (!(await SC.checkSeal(r)).length) sealsValid++;
  const res = { verify: true, reproduced: man.sealListHash === listHash && sameSeals, cases: cases.length, sealListHash: listHash, manifestSealListHash: man.sealListHash, storedSealsValid: sealsValid, storedFindings: stored.findings.length };
  writeFileSync(`${OUTDIR}/referenz-c1.verify.json`, JSON.stringify({ date: new Date().toISOString(), ...res }, null, 1));
  console.log(JSON.stringify(res));
  process.exit(res.reproduced && sealsValid === cases.length ? 0 : 1);
}
writeFileSync(CASES, SC.toJsonLines(cases, { producer: { system: 'C', name: SC.VALIDATOR.name, version: SC.VALIDATOR.version }, created: new Date().toISOString(), dataset: 'systemc-referenz-c1', generator: GENERATOR, seed: SEED, counts: COUNTS, cardEncoding: 'rank*4+suit (Rang 0 = 2 … 12 = A; Farbe 0 = c, 1 = d, 2 = h, 3 = s); Textform "Ah"', ruleset: SC.RULESET }));
const manifest = {
  dataset: 'systemc-referenz-c1', format: 'pai.benchmark/3 (JSON Lines, kind "reference-case")', created: new Date().toISOString(),
  generator: GENERATOR, validator: SC.VALIDATOR, seed: SEED, counts: COUNTS, cases: cases.length, byCategory,
  byLevel: cases.reduce((m, c) => ((m[c.proof.level] = (m[c.proof.level] || 0) + 1), m), {}),
  sealListHash: listHash, file: CASES,
  usage: 'Jeder Fall: input (Eingabe), expected (Referenzwert), proof (Nachweisverfahren und -stufe P1/P2), seal (SHA-256 über das kanonische JSON von caseId, category, generator, input, expected, proof). Reproduzierbar mit node tools/system-c-prototype.js --verify.',
};
writeFileSync(MANIFEST, JSON.stringify(manifest, null, 1));

// ---------------------------------------------------------------- Hilfen
const cardsOf = (s) => SC.toCards(s);
const fracEq = (f, x, tol = 1e-12) => Math.abs(f.num / f.den - x) <= tol;
const deviations = []; // Abweichungen PAI ↔ System C (berichtet, nicht korrigiert)
const devi = (category, caseId, what, systemC, pai) => deviations.push({ category, caseId, what, systemC, pai });
const tally = () => ({ cases: 0, selfOk: 0, paiCompared: 0, paiAgree: 0 });
const T = {};
const t = (cat) => (T[cat] ||= tally());

// ---------------------------------------------------------------- 2./4. Selbstprüfung und PAI-Vergleich je Kategorie
function paiReplay(input, upto = Infinity) {
  const st = new HandState({ seats: input.seats.map((s) => ({ seat: s.seat, stack: s.stack })), button: input.button, sb: input.sb, bb: input.bb, ante: input.ante || 0 });
  st.postForced();
  let k = 0;
  for (const a of input.actions) {
    if (k >= upto) break;
    while (a.st > st.street) { if (!st.roundComplete) throw new Error('PAI: Setzrunde nicht beendet vor Straßenwechsel'); st.nextStreet(); }
    st.apply({ seat: a.seat, type: a.type, to: a.type === 'bet' || a.type === 'raise' ? a.to : undefined });
    k++;
  }
  return st;
}
const legalOfPai = (st) => { const L = st.legal(); return L ? { seat: L.seat, toCall: L.toCall, canCheck: L.canCheck, canRaise: L.canRaise, minTo: L.canRaise ? L.minTo : null, maxTo: L.canRaise ? L.maxTo : null, kind: L.type } : null; };
const legalOfC = (st) => { const L = st.legal(); return L ? { seat: L.seat, toCall: L.toCall, canCheck: L.canCheck, canRaise: L.canRaise, minTo: L.minTo, maxTo: L.maxTo, kind: L.kind } : null; };
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

for (const c of cases) {
  const T0 = t(c.category);
  T0.cases++;
  const inp = c.input, ex = c.expected;
  if (c.category === 'hand-ranking') {
    if (inp.a) {
      const va = SC.handValue(cardsOf(inp.a)), vb = SC.handValue(cardsOf(inp.b));
      const rel = Math.sign(va - vb);
      if (rel === ex.relation && SC.categoryNameOfValue(va) === ex.categoryA) T0.selfOk++;
      const pa = paiEvaluate(cardsOf(inp.a)), pb = paiEvaluate(cardsOf(inp.b));
      T0.paiCompared++;
      if (Math.sign(pa - pb) === ex.relation) T0.paiAgree++; else devi(c.category, c.caseId, 'Relation', ex.relation, Math.sign(pa - pb));
    } else {
      const cnt = {}, seen = new Set();
      const acc = new SC.HandAccumulator();
      for (let a = 0; a < 52; a++) { acc.add(a); for (let b = a + 1; b < 52; b++) { acc.add(b); for (let d = b + 1; d < 52; d++) { acc.add(d); for (let e = d + 1; e < 52; e++) { acc.add(e); for (let f = e + 1; f < 52; f++) { acc.add(f); const v = acc.value(); seen.add(v); const n = SC.CATEGORY_NAMES[SC.categoryOfValue(v)]; cnt[n] = (cnt[n] || 0) + 1; acc.remove(f); } acc.remove(e); } acc.remove(d); } acc.remove(b); } acc.remove(a); }
      T0.full5 = { counts: cnt, distinct: seen.size };
      if (Object.entries(ex.categoryCounts).every(([k, v]) => cnt[k] === v) && seen.size === ex.distinctValues) T0.selfOk++;
    }
  } else if (c.category === 'showdown') {
    const board = cardsOf(inp.board);
    const v = inp.holes.map((h) => SC.handValue([...cardsOf(h), ...board]));
    const best = Math.max(...v);
    if (sameJson(v.map((x, i) => (x === best ? i : -1)).filter((i) => i >= 0), ex.winners)) T0.selfOk++;
    const pv = inp.holes.map((h) => paiEvaluate([...cardsOf(h), ...board]));
    const pb = Math.max(...pv);
    const pw = pv.map((x, i) => (x === pb ? i : -1)).filter((i) => i >= 0);
    T0.paiCompared++;
    if (sameJson(pw, ex.winners)) T0.paiAgree++; else devi(c.category, c.caseId, 'Gewinner', ex.winners, pw);
  } else if (c.category === 'side-pot') {
    let values = inp.values || null;
    if (inp.holes) { values = {}; for (const [s, h] of Object.entries(inp.holes)) values[s] = SC.handValue([...cardsOf(h), ...cardsOf(inp.board)]); }
    const r = SC.settlePots({ contributions: inp.contributions, values, button: inp.button });
    if (sameJson(r.collected, ex.collected) && (!ex.pots || sameJson(r.pots, ex.pots))) T0.selfOk++;
    // PAI: settle() auf einem HandState mit denselben Gesamteinsätzen (Felder total/folded gesetzt; Werte aus PAI-Bewertung)
    const st = new HandState({ seats: inp.contributions.map((x) => ({ seat: x.seat, stack: Math.max(1, x.amount) })), button: inp.button, sb: 1, bb: 1 });
    for (const p of st.players) { const x = inp.contributions.find((y) => y.seat === p.seat); p.total = x.amount; p.folded = x.folded; }
    const scores = new Map();
    if (inp.holes) for (const [s, h] of Object.entries(inp.holes)) scores.set(Number(s), paiEvaluate([...cardsOf(h), ...cardsOf(inp.board)]));
    else if (inp.values && inp.contributions.filter((x) => !x.folded).length > 1) for (const [s, v] of Object.entries(inp.values)) scores.set(Number(s), v);
    T0.paiCompared++;
    try {
      const pr = st.settle(scores);
      const pc = Object.fromEntries(Object.entries(pr.collected).map(([k, v]) => [k, v]));
      if (sameJson(pc, ex.collected)) T0.paiAgree++; else devi(c.category, c.caseId, 'Auszahlung', ex.collected, pc);
    } catch (e) { devi(c.category, c.caseId, 'PAI-Fehler', ex.collected, e.message); }
    if (inp.fromHand) {
      // zusätzlich: dieselbe Hand mit der PAI-Regel-Engine nachgespielt und abgerechnet
      const leg = cases.find((x) => x.caseId === inp.fromHand);
      T0.paiReplayCompared = (T0.paiReplayCompared || 0) + 1;
      try {
        const ps = paiReplay(leg.input);
        const sc2 = new Map();
        if (inp.holes) for (const [s, h] of Object.entries(inp.holes)) sc2.set(Number(s), paiEvaluate([...cardsOf(h), ...cardsOf(inp.board)]));
        const pr = ps.settle(sc2);
        if (sameJson(Object.fromEntries(Object.entries(pr.collected)), ex.collected)) T0.paiReplayAgree = (T0.paiReplayAgree || 0) + 1; else devi(c.category, c.caseId, 'Auszahlung nach PAI-Nachspielen', ex.collected, pr.collected);
      } catch (e) { devi(c.category, c.caseId, 'PAI-Nachspielen', 'gültig', e.message); }
    }
  } else if (c.category === 'legality') {
    if (inp.script) {
      const got = runScript({ seats: inp.seats, button: inp.button, sb: inp.sb, bb: inp.bb }, inp.script);
      if (Object.keys(ex).every((k) => got[k] === ex[k])) T0.selfOk++;
      // PAI mit demselben Skript
      T0.paiCompared++;
      let pg;
      try {
        const st = new HandState({ seats: inp.seats, button: inp.button, sb: inp.sb, bb: inp.bb });
        st.postForced();
        pg = null;
        for (const a of inp.script) {
          if (a.street !== undefined) { while (st.street < a.street) st.nextStreet(); continue; }
          try { st.apply(a); } catch (e) { if (e instanceof IllegalAction) { pg = { reject: true, message: e.message }; break; } throw e; }
        }
        if (!pg) { const L = st.legal(); pg = L ? { toAct: L.seat, toCall: L.toCall, canCheck: L.canCheck, canRaise: L.canRaise, minTo: L.minTo, maxTo: L.maxTo } : { toAct: null }; }
      } catch (e) { pg = { error: e.message }; }
      const agree = ex.reject ? !!pg.reject : Object.keys(ex).every((k) => pg[k] === ex[k]);
      if (agree) T0.paiAgree++; else devi(c.category, c.caseId, 'Regelfall', ex, pg);
    } else {
      // Zufallshand: Schritt für Schritt zulässige Mengen vergleichen, Proben unzulässiger Aktionen
      const mine = new SC.BettingState(inp).post();
      let ok = sameJson(mine.log.filter((x) => ['ante', 'sb', 'bb'].includes(x.type)).map((f) => ({ seat: f.seat, type: f.type, amount: f.amount })), ex.forced);
      let pst, paiOk = true, steps = 0, stepAgree = 0;
      try { pst = new HandState({ seats: inp.seats, button: inp.button, sb: inp.sb, bb: inp.bb, ante: inp.ante || 0 }); pst.postForced(); } catch (e) { paiOk = false; devi(c.category, c.caseId, 'PAI-Aufbau', 'gültig', e.message); }
      for (const a of inp.actions) {
        while (a.st > mine.street) mine.nextStreet();
        if (pst && paiOk) {
          while (a.st > pst.street) { if (!pst.roundComplete) { paiOk = false; devi(c.category, c.caseId, 'Straßenwechsel', 'Runde beendet', 'PAI: Runde nicht beendet'); break; } pst.nextStreet(); }
        }
        const lc = legalOfC(mine);
        if (pst && paiOk) {
          steps++;
          const lp = legalOfPai(pst);
          if (sameJson(lc, lp)) stepAgree++; else { paiOk = false; devi(c.category, c.caseId, `zulässige Menge vor Aktion ${steps}`, lc, lp); }
        }
        try { mine.act({ seat: a.seat, type: a.type, to: a.to }); } catch (e) { ok = false; }
        if (pst && paiOk) { try { const r = pst.apply({ seat: a.seat, type: a.type, to: a.type === 'bet' || a.type === 'raise' ? a.to : undefined }); if (r.amount !== a.amount) { paiOk = false; devi(c.category, c.caseId, 'Betrag', a.amount, r.amount); } } catch (e) { paiOk = false; devi(c.category, c.caseId, 'PAI lehnt zulässige Aktion ab', a, e.message); } }
      }
      if (sameJson(Object.fromEntries(mine.p.map((x) => [x.seat, x.total])), ex.totals)) { if (ok) T0.selfOk++; }
      // Proben
      let pr = 0, prPai = 0;
      inp.probes.forEach((p, k) => {
        const st = new SC.BettingState(inp).post();
        for (const a of inp.actions.slice(0, p.after)) { while (a.st > st.street) st.nextStreet(); st.act({ seat: a.seat, type: a.type, to: a.to }); }
        while (st.street < p.street) st.nextStreet();
        const chk = st.check(p.action);
        if (!chk.ok && chk.code === ex.probeCodes[k]) pr++;
        try {
          const ps = paiReplay(inp, p.after);
          while (ps.street < p.street) { if (!ps.roundComplete) throw new Error('PAI: Runde nicht beendet'); ps.nextStreet(); }
          const lp = legalOfPai(ps), lc = legalOfC(st);
          if (!sameJson(lp, lc)) devi(c.category, c.caseId, `zulässige Menge vor Probe ${k}`, lc, lp);
          try { ps.apply(p.action); devi(c.category, c.caseId, `Probe ${k} (${ex.probeCodes[k]}) von PAI angenommen`, 'unzulässig', p.action); }
          catch (e) { if (e instanceof IllegalAction) prPai++; else devi(c.category, c.caseId, `Probe ${k}`, 'IllegalAction', e.message); }
        } catch (e) { devi(c.category, c.caseId, `Probe ${k}: PAI-Nachspielen`, 'gültig', e.message); }
      });
      T0.probes = (T0.probes || 0) + inp.probes.length; T0.probesSelf = (T0.probesSelf || 0) + pr; T0.probesPaiRejected = (T0.probesPaiRejected || 0) + prPai;
      T0.steps = (T0.steps || 0) + steps; T0.stepsAgree = (T0.stepsAgree || 0) + stepAgree;
      T0.paiCompared++;
      if (paiOk && steps === inp.actions.length) T0.paiAgree++;
    }
  } else if (c.category === 'equity') {
    const players = inp.players.map((p) => (typeof p === 'string' ? { cards: p } : p));
    const r = SC.exactEquity({ players, board: inp.board || [] });
    if (ex.fractions.every((f, i) => r.fractions[i].num === f.num && r.fractions[i].den === f.den)) T0.selfOk++;
    const pp = inp.players.map((p) => {
      if (typeof p === 'string') return p;
      const R = new Range();
      for (const cmb of p.combos) { const [a, b] = cardsOf(cmb.cards); R.w[comboIndex(a, b)] = cmb.w / 3; }
      return R;
    });
    T0.paiCompared++;
    try {
      const pr = paiEquity({ players: pp, board: inp.board || '', method: 'exact' });
      const d = Math.max(...ex.fractions.map((f, i) => Math.abs(f.num / f.den - pr.equity[i])));
      T0.paiMaxDiff = Math.max(T0.paiMaxDiff || 0, d);
      if (d <= 1e-12 && pr.method === 'exact') T0.paiAgree++; else devi(c.category, c.caseId, 'Equity', ex.fractions.map((f) => f.num / f.den), pr.equity);
    } catch (e) { devi(c.category, c.caseId, 'PAI-Fehler', ex.fractions, e.message); }
  } else if (c.category === 'pot-odds' || c.category === 'mdf') {
    if (inp.potBeforeBet !== undefined) {
      const P = inp.potBeforeBet, B = inp.bet;
      const mine = { mdf: SC.fraction(P, P + B), callBreakEven: SC.fraction(B, P + 2 * B), potOddsRatio: SC.fraction(P + B, B) };
      if (sameJson(mine, ex)) T0.selfOk++;
      const po = paiPotOdds(P + B, B), m = paiMdf(P, B);
      T0.paiCompared++;
      if (fracEq(ex.mdf, m) && fracEq(ex.callBreakEven, po.breakEven) && fracEq(ex.potOddsRatio, po.ratio, 1e-12 * po.ratio)) T0.paiAgree++; else devi(c.category, c.caseId, 'MDF/Pot Odds', ex, { mdf: m, ...po });
    } else {
      const r = SC.callOdds(inp.contributions, inp.seat, inp.call);
      if (sameJson(SC.fraction(r.call, r.winnable), ex.callBreakEven) && r.winnable === ex.winnable) T0.selfOk++;
      T0.allInForLessNoPaiFunction = (T0.allInForLessNoPaiFunction || 0) + 1; // PAI rechnet das nur in der Engine (Prüfung über pai-referenz-v1)
    }
  } else if (c.category === 'decision') {
    const ev = SC.evaluateCase(inp);
    if (ev.alternatives.every((a, i) => a.ev.num === ex.alternatives[i].ev.num && a.ev.den === ex.alternatives[i].ev.den)) T0.selfOk++;
    // PAI-Mathematik: exakte Equity gegen die Range bzw. die Call-Range, EV-Bausteine aus odds.js
    const hero = inp.hero.cards, board = inp.board;
    const rangeOf = (list) => { const R = new Range(); for (const cmb of list) { const [a, b] = cardsOf(cmb.cards); R.w[comboIndex(a, b)] = 1; } return R; };
    const callers = inp.villain.combos.filter((x) => x.vsRaise === 'call');
    T0.paiCompared++;
    try {
      const eAll = paiEquity({ players: [hero, rangeOf(inp.villain.combos)], board, method: 'exact' }).equity[0];
      const eCall = callers.length ? paiEquity({ players: [hero, rangeOf(callers)], board, method: 'exact' }).equity[0] : 0;
      const FE = 1 - callers.length / inp.villain.combos.length;
      let agree = true;
      for (const a of ex.alternatives) {
        let p;
        if (a.type === 'fold') p = 0;
        else if (a.type === 'check') p = eAll * inp.pot;
        else if (a.type === 'call') { const owe = inp.villainCommit - inp.heroCommit, x = Math.min(owe, inp.heroStack); p = paiEvCall({ pot: inp.pot - (owe - x), toCall: x, e: eAll }); }
        else { const x = a.to - inp.heroCommit, need = a.to - inp.villainCommit, y = Math.min(need, inp.villainStack), xe = x - (need - y); p = paiEvBet({ pot: inp.pot, bet: xe, foldEquity: FE, eWhenCalled: eCall, callAmount: y }); }
        const d = Math.abs(p - a.ev.value);
        T0.paiMaxDiff = Math.max(T0.paiMaxDiff || 0, d);
        if (d > 1e-9 * Math.max(1, Math.abs(a.ev.value))) { agree = false; devi(c.category, c.caseId, `EV ${a.type} ${a.to ?? ''}`, a.ev.value, p); }
      }
      if (agree) T0.paiAgree++;
    } catch (e) { devi(c.category, c.caseId, 'PAI-Fehler', 'EV', e.message); }
  }
}
phase('selbstpruefung+pai');

// ---------------------------------------------------------------- 4b. Entscheidungen der PAI-Strategie-Engine (beschreibend)
const engine = { cases: 0, legal: 0, evLossZero: 0, evLossesBB: [], bySeverity: {}, byScenario: {}, findings: [] };
for (const c of cases.filter((x) => x.category === 'decision')) {
  const inp = c.input, h = inp.history;
  const ev = {
    v: 1, type: 'decision', decisionId: c.caseId, handId: c.caseId, ts: 1767225600000, heroSeat: 0, heroCards: inp.hero.cards,
    board: inp.board.match(/../g), street: inp.board.length / 2 === 5 ? 3 : 2, button: h.button, sb: h.sb, bb: h.bb,
    seats: h.seats.map((s) => ({ seat: s.seat, id: s.seat === 0 ? 'hero' : 'villain', name: s.seat === 0 ? 'Held' : 'Gegner', start: s.stack })),
    actions: h.actions.map((a) => ({ st: a.st, s: a.seat, t: a.type, a: a.type === 'bet' || a.type === 'raise' ? a.to : a.amount })),
  };
  engine.cases++;
  try {
    const view = fromTrainerDecision(ev, 'systemc');
    const res = decide(view, { mode: 'base', samples: 600, seed: c.caseId });
    const choice = { type: res.action.type, to: res.action.to ?? undefined };
    const r = SC.checkDecision({ ...inp, evaluated: undefined }, choice);
    if (r.legal) engine.legal++;
    const sc = c.generator.scenario;
    engine.byScenario[sc] ||= { n: 0, lossZero: 0, sumLossBB: 0 };
    engine.byScenario[sc].n++;
    if (r.exact === false) { engine.notExact = (engine.notExact || 0) + 1; continue; }
    if (r.evLoss && r.evLoss.value === 0) { engine.evLossZero++; engine.byScenario[sc].lossZero++; }
    if (r.evLoss) { engine.evLossesBB.push(+r.evLossBB.toFixed(4)); engine.byScenario[sc].sumLossBB += r.evLossBB; }
    for (const f of r.findings) { engine.bySeverity[f.severity] = (engine.bySeverity[f.severity] || 0) + 1; engine.findings.push({ caseId: c.caseId, class: f.class, severity: f.severity, message: f.message, pai: choice, best: r.bestActions }); }
  } catch (e) { engine.findings.push({ caseId: c.caseId, class: 'Werkzeug', message: e.message }); }
}
const lossSorted = [...engine.evLossesBB].sort((a, b) => a - b);
engine.meanLossBB = lossSorted.length ? +(lossSorted.reduce((a, b) => a + b, 0) / lossSorted.length).toFixed(4) : null;
engine.medianLossBB = lossSorted.length ? lossSorted[Math.floor(lossSorted.length / 2)] : null;
engine.maxLossBB = lossSorted.length ? lossSorted[lossSorted.length - 1] : null;
for (const s of Object.values(engine.byScenario)) s.meanLossBB = s.n ? +(s.sumLossBB / s.n).toFixed(4) : null;
engine.engineVersion = ENGINE_VERSION;
engine.hinweis = 'Die Engine kennt die festgelegte Gegnerstrategie des Falls nicht (sie nutzt ihr eigenes Gegnermodell ohne Profile, Modus "base"). Der EV-Verlust misst die Leistung gegen genau diese Gegner und ist kein Rechenfehler.';
phase('pai-engine');

// ---------------------------------------------------------------- 4c. Ordnung der Handbewertung (zufällige 7-Karten-Hände)
const orderRng = new SC.SeedRng(`${SEED}:order`);
const flat = new Array(ORDER_N * 7);
const mineVals = new Array(ORDER_N), paiVals = new Array(ORDER_N);
for (let i = 0; i < ORDER_N; i++) {
  const h = orderRng.sample([...Array(52).keys()], 7);
  for (let k = 0; k < 7; k++) flat[i * 7 + k] = h[k];
  mineVals[i] = SC.handValue(h); paiVals[i] = paiEvaluate(h);
}
function isomorphic(a, b) {
  const m = new Map(), r = new Map();
  for (let i = 0; i < a.length; i++) {
    if (m.has(a[i]) && m.get(a[i]) !== b[i]) return { ok: false, reason: 'gleicher System-C-Wert, verschiedene Vergleichswerte' };
    if (r.has(b[i]) && r.get(b[i]) !== a[i]) return { ok: false, reason: 'gleicher Vergleichswert, verschiedene System-C-Werte' };
    m.set(a[i], b[i]); r.set(b[i], a[i]);
  }
  const keys = [...m.keys()].sort((x, y) => x - y);
  let bad = 0;
  for (let i = 1; i < keys.length; i++) if (!(m.get(keys[i]) > m.get(keys[i - 1]))) bad++;
  return { ok: bad === 0, classes: keys.length, orderViolations: bad };
}
const orderPai = isomorphic(mineVals, paiVals);
const catAgree = mineVals.reduce((s, v, i) => s + (SC.categoryOfValue(v) === paiVals[i] >> 20 ? 1 : 0), 0);
phase('ordnung');

// ---------------------------------------------------------------- 5. Prüfung des PAI-Referenzdatensatzes pai-referenz-v1
const refText = gunzipSync(readFileSync('tests/results/benchmark/referenz-v1.jsonl.gz')).toString('utf8');
const ref = SC.fromJsonLines(refText);
const refRecords = QUICK ? ref.records.slice(0, 120) : ref.records;
const mcCache = new Map();
const refRes = { records: refRecords.length, readFindings: ref.findings.length, findingsBySeverity: {}, findingsByClass: {}, checks: {}, equity: { exactAgree: 0, exactCompared: 0, maxExactDiff: 0, flopCompared: 0, flopInCi: 0, preflopCompared: 0, preflopClasses: 0 }, potOdds: { compared: 0, agree: 0, allInForLess: 0, simpleFormulaDiffers: 0 }, statFamilies: {} };
const refFindings = [];
const stats = { 'mc-vs-exact': [], 'mc-vs-mc': [] };
const vresults = new Map(); // Ergebnisdatensätze pai.benchmark/3, kind "validation-result"
for (const r of refRecords) {
  const res = await SC.checkDecisionRecord(r, { mcSamples: 50000, mcCache, seed: `${SEED}:ref` });
  vresults.set(r.ids.decision, { format: SC.FORMAT_V3, kind: 'validation-result', target: { system: 'B', dataset: 'pai-referenz-v1', ref: r.ids.decision, seal: r.seal }, validator: { ...SC.VALIDATOR }, checks: res.checks.map((c) => ({ id: c.id, passed: c.passed })), findings: res.findings.slice() });
  for (const ch of res.checks) { const e = (refRes.checks[ch.id] ||= { run: 0, passed: 0 }); e.run++; if (ch.passed) e.passed++; if (ch.id === 'C-ODDS') { refRes.potOdds.compared++; if (ch.passed) refRes.potOdds.agree++; if (ch.allInForLess) refRes.potOdds.allInForLess++; if (ch.simpleFormulaDiffers) refRes.potOdds.simpleFormulaDiffers++; } }
  for (const f of res.findings) refFindings.push({ decision: r.ids && r.ids.decision, ...f });
  if (res.equity) {
    if (res.equity.method === 'exact') { refRes.equity.exactCompared++; const d = Math.abs(res.equity.diff); refRes.equity.maxExactDiff = Math.max(refRes.equity.maxExactDiff, d); if (d <= 1e-6) refRes.equity.exactAgree++; }
    else if (res.equity.street >= 1) { refRes.equity.flopCompared++; if (res.equity.inCi) refRes.equity.flopInCi++; }
    else refRes.equity.preflopCompared++;
  }
  if (res.stat) stats[res.stat.kind].push({ decision: r.ids.decision, ...res.stat });
}
refRes.equity.preflopClasses = mcCache.size;
for (const [kind, list] of Object.entries(stats)) {
  if (!list.length) continue;
  const h = SC.holm(list.map((x) => x.p), 0.01);
  const rejected = list.filter((_, i) => h.reject[i]);
  refRes.statFamilies[kind] = { tests: list.length, alphaHolm: 0.01, rejected: rejected.length, minP: Math.min(...list.map((x) => x.p)), maxAbsZ: Math.max(...list.map((x) => Math.abs(x.z))) };
  for (const x of rejected) {
    const f = SC.finding('E-RECHEN', { path: x.path, message: `Monte-Carlo-Equity nach Holm-Korrektur signifikant neben dem ${kind === 'mc-vs-exact' ? 'exakten' : 'System-C-'}Wert`, expected: x.expected, observed: x.observed, proof: { method: kind, z: x.z, p: x.p, holmAlpha: 0.01 } });
    refFindings.push({ decision: x.decision, ...f });
    const v = vresults.get(x.decision); v.findings.push(f); v.checks.push({ id: 'C-EQ-HOLM', passed: false });
  }
}
refRes.equity.flopCoverage = refRes.equity.flopCompared ? +(refRes.equity.flopInCi / refRes.equity.flopCompared).toFixed(4) : null;
for (const f of refFindings) { refRes.findingsBySeverity[f.severity] = (refRes.findingsBySeverity[f.severity] || 0) + 1; refRes.findingsByClass[f.class] = (refRes.findingsByClass[f.class] || 0) + 1; }
refRes.findingsTotal = refFindings.length;
const VRES = `${OUTDIR}/validierung-referenz-v1.jsonl`;
writeFileSync(VRES, SC.toJsonLines([...vresults.values()], { producer: { system: 'C', name: SC.VALIDATOR.name, version: SC.VALIDATOR.version }, created: new Date().toISOString(), dataset: 'systemc-validierung-referenz-v1', target: 'pai-referenz-v1 (tests/results/benchmark/referenz-v1.jsonl.gz)' }));
phase('pai-referenz-v1');

// ---------------------------------------------------------------- 6. Mutationsproben
const mutations = [];
const reseal = async (r) => { r.seal = await SC.sha256Hex(SC.canonicalJson({ ids: r.ids, ts: r.ts, decisionTime: r.decisionTime })); return r; };
const pickRec = (pred) => structuredClone(ref.records.find(pred));
const riverBet = (r) => r.decisionTime.state.street === 3 && r.decisionTime.state.toCall > 0 && r.decisionTime.state.minTo !== null && r.laterKnown && r.laterKnown.oracle;
const turnRec = (r) => r.decisionTime.state.street === 2 && r.laterKnown && r.laterKnown.finalBoard && r.laterKnown.finalBoard.length === 5;
async function probe(id, expectClass, mutate, base = riverBet) {
  const r = pickRec(base);
  await mutate(r);
  const res = await SC.checkDecisionRecord(r, { equity: true, mcSamples: 2000 });
  const classes = [...new Set(res.findings.map((f) => f.class))];
  mutations.push({ id, expect: expectClass, detected: classes, passed: classes.includes(expectClass) });
}
const opp = (r) => { const hs = r.laterKnown.oracle.holes; const seat = Object.keys(hs).find((s) => Number(s) !== r.decisionTime.hero.seat && !r.decisionTime.state.players.find((p) => p.seat === Number(s)).folded); return SC.toCards(hs[seat]); };
// Kontrolle: unveränderter Datensatz
{ const r = pickRec(riverBet); const res = await SC.checkDecisionRecord(r, {}); mutations.push({ id: 'M0-kontrolle', expect: 'keiner', detected: [...new Set(res.findings.map((f) => f.class))], passed: res.findings.length === 0 }); }
await probe('M1-siegel', 'E-FORMAT', (r) => { r.decisionTime.state.pot += 100; });
await probe('M2-pflichtfeld', 'E-FORMAT', async (r) => { delete r.decisionTime.hero; await reseal(r); });
await probe('M4-zustand', 'E-REGEL', async (r) => { r.decisionTime.state.pot += 100; await reseal(r); });
await probe('M5-raise-zu-klein', 'E-REGEL', async (r) => { r.decisionTime.result.alternatives.push({ label: 'Raise zu klein', type: 'raise', to: r.decisionTime.state.minTo - 1, ev: 0, method: 'model' }); await reseal(r); });
await probe('M6-equity', 'E-RECHEN', async (r) => { r.decisionTime.math.equityVsRandom.value = +(r.decisionTime.math.equityVsRandom.value + 0.01).toFixed(6); await reseal(r); });
await probe('M7-potodds', 'E-RECHEN', async (r) => { r.decisionTime.result.potOdds.breakEven += 0.01; await reseal(r); });
await probe('M8-leck-text', 'E-LECK', async (r) => { const [a, b] = opp(r); r.decisionTime.profiles[0].hinweis = `Gegner hält ${SC.cardText(a)} ${SC.cardText(b)}`; await reseal(r); });
await probe('M9-leck-zahlen', 'E-LECK', async (r) => { r.decisionTime.result.debug = { x: opp(r).slice() }; await reseal(r); });
await probe('M10-leck-board', 'E-LECK', async (r) => { r.decisionTime.state.board = [...r.decisionTime.state.board, SC.toCard(r.laterKnown.finalBoard[4])]; await reseal(r); }, turnRec);
await probe('M11-leck-schluessel', 'E-LECK', async (r) => { r.decisionTime.oracle = { holes: {} }; await reseal(r); });
await probe('M12-leck-aktion', 'E-LECK', async (r) => { r.decisionTime.state.actions.push({ st: 3, seat: r.decisionTime.hero.seat, type: 'check', to: 0, amount: 0 }); await reseal(r); }, turnRec);
await probe('M13-zeit', 'E-ZEIT', async (r) => { r.decisionTime.result.computeMs = 5000; await reseal(r); });
{
  const bad = SC.fromJsonLines(SC.toJsonLines([], {}) + '{kaputt\n');
  mutations.push({ id: 'M3-zeile', expect: 'E-FORMAT', detected: [...new Set(bad.findings.map((f) => f.class))], passed: bad.findings.some((f) => f.class === 'E-FORMAT') });
}
{
  const dc = cases.find((c) => c.category === 'decision' && c.expected.alternatives.length >= 3);
  const worst = [...dc.expected.alternatives].sort((a, b) => a.ev.value - b.ev.value)[0];
  const r1 = SC.checkDecision(dc.input, { type: worst.type, to: worst.to ?? undefined });
  mutations.push({ id: 'M14-strategie', expect: 'E-STRAT', detected: [...new Set(r1.findings.map((f) => f.class))], passed: r1.findings.some((f) => f.class === 'E-STRAT'), severity: r1.findings.map((f) => f.severity), evLossBB: r1.evLossBB });
  const r2 = SC.checkDecision(dc.input, { type: dc.input.legal.canCheck ? 'call' : 'check' });
  mutations.push({ id: 'M15-unzulaessig', expect: 'E-REGEL', detected: [...new Set(r2.findings.map((f) => f.class))], passed: r2.findings.some((f) => f.class === 'E-REGEL') });
  const best = dc.expected.best[0];
  const r3 = SC.checkDecision(dc.input, { type: best.type, to: best.to ?? undefined, method: 'exact', claims: dc.expected.alternatives.map((a) => ({ type: a.type, to: a.to ?? undefined, ev: a.ev.value + 5 })) });
  mutations.push({ id: 'M16-ev-rechnung', expect: 'E-RECHEN', detected: [...new Set(r3.findings.map((f) => f.class))], passed: r3.findings.some((f) => f.class === 'E-RECHEN') });
  const r4 = SC.checkDecision(dc.input, { type: best.type, to: best.to ?? undefined, method: 'model', claims: dc.expected.alternatives.map((a) => ({ type: a.type, to: a.to ?? undefined, ev: a.ev.value + 5 })) });
  mutations.push({ id: 'M17-modell-keine-rechenpflicht', expect: 'keiner', detected: [...new Set(r4.findings.map((f) => f.class))], passed: r4.findings.length === 0 });
}
// Kalibrierung: synthetische Vorhersagen mit bekannter Wahrheit (eigener Zufall)
const calib = (() => {
  const rng = new SC.SeedRng(`${SEED}:calibration`);
  const ps = [], ys = [], ctx = [], bad = [];
  for (let i = 0; i < 6000; i++) {
    const p = 0.05 + 0.9 * rng.float();
    const y = rng.float() < p ? 1 : 0;
    const c = i % 3 === 0 ? 'turn' : i % 3 === 1 ? 'flop' : 'river';
    ps.push(p); ys.push(y); ctx.push(c);
    bad.push(c === 'turn' ? Math.min(0.99, p + 0.12) : p); // nur am Turn verzerrt
  }
  const good = SC.calibrationReport(ps, ys, ctx), wrong = SC.calibrationReport(bad, ys, ctx);
  const verdicts = (rep) => ({ gesamt: rep.overall.verdict, ...Object.fromEntries(Object.entries(rep.contexts).map(([k, v]) => [k, v.verdict])) });
  return { n: ps.length, calibrated: { verdicts: verdicts(good), ece: +good.overall.ece.toFixed(4), brier: +good.overall.brier.toFixed(4), logLoss: +good.overall.logLoss.toFixed(4) }, miscalibrated: { verdicts: verdicts(wrong), eceTurn: +wrong.contexts.turn.ece.toFixed(4), eceFlop: +wrong.contexts.flop.ece.toFixed(4) }, reliabilityTurnMiscalibrated: wrong.contexts.turn.blocks.map((b) => ({ n: b.n, vorhergesagt: +b.meanPredicted.toFixed(3), beobachtet: +b.observed.toFixed(3), pHolm: +b.pHolm.toFixed(4) })), data: { ps, ys, bad, ctx } };
})();
// Fehlalarmrate des Kalibrierungsurteils unter H0 (korrekt kalibrierte Vorhersagen, 200 Seeds, je 6.000 Beobachtungen)
const calibNull = (() => {
  let fa = 0; const R = QUICK ? 20 : 200;
  for (let k = 0; k < R; k++) {
    const rng = new SC.SeedRng(`${SEED}:calibration-null:${k}`);
    const ps = [], ys = [];
    for (let i = 0; i < 6000; i++) { const p = 0.05 + 0.9 * rng.float(); ps.push(p); ys.push(rng.float() < p ? 1 : 0); }
    if (SC.calibrationReport(ps, ys).overall.verdict !== 'kalibriert') fa++;
  }
  return { seeds: R, falseAlarms: fa, rate: fa / R, alphaHolm: SC.CALIBRATION_DEFAULTS.alpha };
})();
calib.nullSimulation = calibNull;
mutations.push({ id: 'M18-kalibrierung', expect: 'E-KALIB', detected: calib.miscalibrated.verdicts.turn === 'nicht kalibriert' ? ['E-KALIB'] : [], passed: calib.miscalibrated.verdicts.turn === 'nicht kalibriert' && calib.calibrated.verdicts.turn === 'kalibriert' && calib.miscalibrated.verdicts.flop === 'kalibriert' });
{
  const f = SC.checkCompleteness(['s1', 's2', 's3', 's4'], ['s1', 's2', 's4']);
  mutations.push({ id: 'M19-abbruch', expect: 'E-ABBRUCH', detected: f.map((x) => x.class), passed: f.some((x) => x.class === 'E-ABBRUCH') });
}
phase('mutationen');

// ---------------------------------------------------------------- Statistik-Probe (Methodik) und PAI-Gegenprobe t-Quantile
const tPoints = [];
for (const nu of [1, 2, 3, 4, 5, 7, 10, 19, 30, 59, 120, 999]) for (const p of [0.9, 0.95, 0.975, 0.995, 0.9995]) tPoints.push({ nu, p, q: SC.tQuantile(p, nu) });
const tPai = tPoints.map((x) => Math.abs(x.q - paiTQuantile(x.p, x.nu)) / x.q);
const tPaiMaxRel = Math.max(...tPai);
const normPoints = [-8, -5, -3, -1.96, -1, 0, 0.5, 1.5, 2.5, 3.5, 6].map((z) => ({ z, cdf: SC.normCdf(z) }));
const holmExample = SC.holm([0.01, 0.04, 0.03, 0.005], 0.05);
const methodDemo = (() => {
  const rng = new SC.SeedRng(`${SEED}:method`);
  const diffs = [], clusters = [];
  for (let tbl = 0; tbl < 12; tbl++) { const eff = (rng.float() - 0.5) * 4; for (let k = 0; k < 50; k++) { diffs.push(eff + 1 + (rng.float() - 0.5) * 40); clusters.push(`tisch-${tbl}`); } }
  const ni = SC.nonInferiority(diffs, 3, 0.025, clusters);
  return { beobachtungen: diffs.length, cluster: ni.clusters, mittel: +ni.mean.toFixed(3), untereGrenze: +ni.lower.toFixed(3), grenze: -3, nichtUnterlegen: ni.nonInferior, p: +ni.p.toFixed(5) };
})();
const calibMetrics = { brier: SC.brier(calib.data.ps, calib.data.ys), logLoss: SC.logLoss(calib.data.ps, calib.data.ys), ece: SC.ece(SC.reliabilityBlocks(calib.data.ps, calib.data.ys)) };
phase('statistik');

// ---------------------------------------------------------------- 3. Drittquelle (Python)
let third = { run: false, reason: PY ? null : '--no-python' };
if (PY) {
  const tasks = {
    order: { n: ORDER_N, flat, values: mineVals },
    cases: CASES,
    equityPreflopLimit: 2,
    stats: { t: tPoints, norm: normPoints, holm: { p: [0.01, 0.04, 0.03, 0.005], alpha: 0.05, adjusted: holmExample.adjusted } },
    calibration: { ps: calib.data.ps, ys: calib.data.ys, mine: calibMetrics, minBlock: 50, maxBlocks: 10 },
    schema: { file: 'docs/schemas/pai.benchmark-3.schema.json', jsonl: [CASES, VRES], v2: 'tests/results/benchmark/referenz-v1.jsonl.gz', v2Sample: 60 },
  };
  const tf = 'tests/results/tmp/systemc-tasks.json', of = `${OUTDIR}/drittquelle.json`;
  writeFileSync(tf, JSON.stringify(tasks));
  const pr = spawnSync('python3', ['-I', 'tests/reference/system_c_cross.py', tf, of], { encoding: 'utf8', maxBuffer: 1 << 26 });
  if (pr.status === null || !existsSync(of)) third = { run: false, reason: `Python-Lauf fehlgeschlagen: ${(pr.stderr || '').slice(-800)}` };
  else third = { run: true, exitCode: pr.status, ...JSON.parse(readFileSync(of, 'utf8')) };
  if (pr.stdout) process.stdout.write(pr.stdout);
}
phase('drittquelle');

// ---------------------------------------------------------------- Ergebnis
const cpuAll = process.cpuUsage(cpu0);
const result = {
  date: new Date().toISOString(), tool: 'tools/system-c-prototype.js', validator: SC.VALIDATOR, generator: GENERATOR, quick: QUICK,
  pai: { software: VERSION, engine: ENGINE_VERSION },
  referenceCases: { file: CASES, cases: cases.length, byCategory, sealListHash: listHash, levels: manifest.byLevel },
  perCategory: T,
  handRankingOrder: { hands: ORDER_N, seed: `${SEED}:order`, vsPai: orderPai, categoryAgreePai: catAgree },
  paiDeviations: { count: deviations.length, list: deviations.slice(0, 200) },
  paiEngineOnDecisionCases: { ...engine, evLossesBB: undefined, findings: engine.findings.slice(0, 60) },
  paiReferenzV1: refRes,
  paiReferenzV1Findings: refFindings.slice(0, 120),
  mutations: { probes: mutations.length, passed: mutations.filter((m) => m.passed).length, list: mutations },
  calibrationDemo: { ...calib, data: undefined },
  statistics: { tQuantileVsPaiMaxRel: tPaiMaxRel, holmExample, nonInferiorityDemo: methodDemo },
  thirdSource: third,
  timing: { phases, cpuTotalS: +((cpuAll.user + cpuAll.system) / 1e6).toFixed(1), ...load, loadavgEnd: loadavg().map((x) => +x.toFixed(2)), hinweis: 'Wanduhrzeiten unter paralleler Last (Strategie-Simulationen anderer Prozesse); maßgeblich ist die CPU-Zeit.' },
};
writeFileSync(`${OUTDIR}/prototyp-ergebnis.json`, JSON.stringify(result, null, 1));
writeFileSync(`${OUTDIR}/referenz-v1-pruefung.json`, JSON.stringify({ date: result.date, validator: SC.VALIDATOR, ...refRes, findings: refFindings }, null, 1));
const short = {
  cases: cases.length, selfOk: Object.values(T).reduce((s, x) => s + x.selfOk, 0), paiCompared: Object.values(T).reduce((s, x) => s + x.paiCompared, 0), paiAgree: Object.values(T).reduce((s, x) => s + x.paiAgree, 0),
  deviations: deviations.length, orderVsPai: orderPai, mutations: `${result.mutations.passed}/${result.mutations.probes}`, referenzV1Findings: refRes.findingsByClass, thirdSource: third.run ? third.summary : third.reason, cpuS: result.timing.cpuTotalS,
};
console.log(JSON.stringify(short, null, 1));
const ok = short.selfOk === cases.length && result.mutations.passed === result.mutations.probes && (!third.run || third.summary.passed);
process.exit(ok ? 0 : 1);
