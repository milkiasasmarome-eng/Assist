// Regressionstests der dritten Prüfrunde (Strategie/Statistik), übernommen aus dem Prüfbericht; S-…, C-…, V-…
// Vorgeschlagene Regressionstests zu den Befunden (laufen gegen den eingefrorenen Stand 760960d und SCHLAGEN dort
// erwartungsgemäß fehl, wo ein Befund vorliegt). Aufruf: node --test regression_vorschlaege.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOT, run, view, F, R, C, K, B } from '../review3/strategy-lib.mjs';
const { gradeDecision } = await import(`${ROOT}/src/coach/session.js`);
const { computeDecision } = await import(`${ROOT}/src/coach/compute.js`);
const { POOLS } = await import(`${ROOT}/tools/strategy-pools.js`);
const evOf = (o, id) => ({ v: 1, type: 'decision', decisionId: id, handId: 'h', heroSeat: o.hero, heroCards: o.cards, board: o.board || [], button: 0, sb: 50, bb: 100,
  seats: [0, 1, 2, 3, 4, 5].map((s) => ({ seat: s, id: `p${s}`, name: `P${s}`, start: Array.isArray(o.stack) ? o.stack[s] : 10000 })), actions: o.actions || [] });

test('S-H1 Call mit kurzem Stack: Pot Odds und Call-EV nur über den gewinnbaren Pot', () => {
  const o = { hero: 0, cards: '7c2d', stack: [600, 10000, 10000, 10000, 10000, 10000], board: ['Kh', '9s', '4d'], actions: [F(3), F(4), F(5), R(0, 250), F(1), C(2), B(2, 5000, 1)] };
  const r = run(o);
  assert.ok(Math.abs(r.potOdds.breakEven - 350 / 1250) < 1e-9, `breakEven ${r.potOdds.breakEven}`);
  assert.equal(r.action.type, 'fold');
});

test('S-H2 Side Pot: Royal Flush auf dem Board ⇒ jeder Bet hat denselben EV wie Check', () => {
  const stack = [4000, 10000, 1300, 10000, 10000, 10000];
  const acts = [R(3, 1000), F(4), F(5), C(0), F(1), C(2), K(2, 1), K(3, 1), K(0, 1), K(2, 2), K(3, 2), K(0, 2), K(2, 3), K(3, 3)];
  const r = run({ hero: 0, cards: '2c3d', stack, actions: acts, board: ['Ah', 'Kh', 'Qh', 'Jh', 'Th'] });
  const check = r.options.find((x) => x.type === 'check').evBase;
  for (const x of r.options) assert.ok(Math.abs(x.evBase - check) < 1e-9, `${x.label}: ${x.evBase} ≠ ${check}`);
});

test('S-H2b Side-Pot-Call (R18): TT gegen River-Bet in den Side Pot mit kurzem All-in-Gegner wird nicht gefoldet', () => {
  const stack = [10000, 10000, 10000, 1000, 10000, 10000];
  const acts = [R(3, 250), F(4), C(5), R(0, 900), F(1), F(2), R(3, 1000), C(5), C(0), K(5, 1), K(0, 1), K(5, 2), K(0, 2), B(5, 6000, 3)];
  const r = run({ hero: 0, cards: 'TsTd', stack, board: ['8c', '5d', '2s', '9h', '3c'], actions: acts }, { samples: 4000 });
  assert.notEqual(r.action.type, 'fold');
});

test('S-M1 All-in-Gegner kann nicht folden: P(alle folden) = 0 für jeden Raise', () => {
  const r = run({ hero: 0, cards: 'AhKd', stack: [10000, 10000, 10000, 500, 10000, 10000], actions: [R(3, 500), F(4), F(5)] });
  for (const x of r.options) if (x.foldProb != null) assert.equal(x.foldProb, 0, x.label);
});

test('S-H3 Spieler hinter dem Helden: Call mit QQ am BTN gegen UTG-Open ist nicht ≈ 0 BB', () => {
  const r = run({ hero: 0, cards: 'QsQd', actions: [R(3, 250), F(4), F(5)] });
  assert.ok(r.options.find((x) => x.type === 'call').evBase > 0.5);
});

test('C-M1 Fold, obwohl Check möglich war, wird bewertet (nicht null)', () => {
  const out = computeDecision(evOf({ hero: 2, cards: 'AsAd', actions: [F(3), F(4), F(5), F(0), C(1)] }, 'x1'), { ns: 'pokertrainer', samples: 600 });
  const g = gradeDecision(out.result, { t: 'fold', a: 0 });
  assert.ok(g && g.level >= 2, JSON.stringify(g));
});

test('C-M2 Nicht angebotene Größe weit weg von jeder Option wird nicht als "Gut" bewertet', () => {
  const out = computeDecision(evOf({ hero: 0, cards: 'AhJd', actions: [R(3, 250), F(4), F(5)] }, 'x2'), { ns: 'pokertrainer', samples: 600 });
  const g = gradeDecision(out.result, { t: 'raise', a: 10000 });
  assert.ok(!g || g.grade !== 'Gut', JSON.stringify(g));
});

test('S-M2 ML ohne Profildaten: keine Anpassung mit der Begründung "über den ganzen Unsicherheitsbereich"', () => {
  const o = { hero: 0, cards: '6c5d', board: ['Kh', '9s', '2d'], actions: [F(3), F(4), F(5), R(0, 250), F(1), C(2), K(2, 1)] };
  const r = run(o, { mode: 'robust', ml: { predictFold: () => 0.7 }, profiles: new Map() });
  assert.ok(!(r.adaptation.applied && r.adaptation.gains.lo === r.adaptation.gains.hi), JSON.stringify(r.adaptation.gains));
});

test('V-M2 Kalibrierung: Ergebnis enthält die Fold-Vorhersage des tatsächlich verwendeten Modells', () => {
  const o = { hero: 0, cards: '6c5d', board: ['Kh', '9s', '2d'], actions: [F(3), F(4), F(5), R(0, 250), F(1), C(2), K(2, 1)] };
  const r = run(o, { mode: 'robust', ml: { predictFold: () => 0.7 }, profiles: new Map() });
  assert.ok(r.options.some((x) => 'foldProbUsed' in x || 'foldProbAdaptive' in x));
});

test('V-M1 Test-Pool disjunkt zu dev/devshift; Strategiewechsel liegen innerhalb von R1 (1.000 Hände)', () => {
  const key = (p) => JSON.stringify({ type: p.type, params: p.params || {}, shiftTo: p.shiftTo || null });
  const devKeys = new Set([...POOLS.dev(0), ...POOLS.devshift(0)].map(key));
  const devTypesDefault = new Set([...POOLS.dev(0), ...POOLS.devshift(0)].flatMap((p) => [p.params ? null : p.type, p.shiftTo && !p.shiftTo.params ? p.shiftTo.type : null]).filter(Boolean));
  for (const p of [...POOLS.test2(0), ...POOLS.test2(1)]) {
    assert.ok(!devKeys.has(key(p)), `${p.id} identisch mit Entwicklungs-Spieler`);
    assert.ok(!(p.params === undefined && devTypesDefault.has(p.type) && (!p.shiftAt || p.shiftAt >= 1000)), `${p.id}: in R1 identisch mit Standardtyp ${p.type} aus der Entwicklung`);
  }
});
