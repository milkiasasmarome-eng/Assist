// Korrekturrahmen K2 – Mathematik der Rückblickberichte und Einsatzgrößen (H2, H2-b, H2-c, MN-a bis MN-e, NEU-1).
// Sollwerte unabhängig gerechnet (Gegenprüfung der Befundgruppe Mathematik; exakte Equities mit eigenem, über alle 7-Karten-Hände
// validierten Evaluator): AhQd auf Qs 7c 3d 9h 2c gewinnt gegen 1 zufällige Hand 0,89596, gegen 2 zufällige Hände 0,801092.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reviewHand } from '../../src/review/retro.js';
import { winnablePots } from '../../src/math/odds.js';
import { walk, SIZE_BUCKETS } from '../../src/stats/profiles.js';
import { scriptHand } from '../helpers.js';

const B = ['Qs', '7c', '3d', '9h', '2c'];
const hand = (o, hero, heroCards) => { const h = scriptHand(o); h.hero = hero; h.heroCards = heroCards; return h; };
const last = (h, o) => reviewHand(h, o).decisions.at(-1);

test('HA-RM1 H2: All-in für weniger – nur der gewinnbare Pot zählt (Break-even, EV), Rest als nicht gewinnbar ausgewiesen', () => {
  // Gegner raist preflop auf 5000, Held (BB 100, Stack 1000) callt 900 all-in
  const d = last(hand({ id: 'a', players: ['V', 'H'], stacks: [10000, 1000], button: 0, script: [['raise', 5000], ['call']], board: B, cards: { 0: 'AsAd', 1: '7d2c' } }, 1, '7d2c'));
  assert.equal(d.mathematisch.zuZahlen, 900);
  assert.equal(d.mathematisch.gewinnbarerPot, 2000);
  assert.equal(d.mathematisch.nichtGewinnbar, 4000);
  assert.equal(d.mathematisch.potOdds.breakEven, 0.45);
  const e = d.hypothetisch.schichten[0].equity;
  assert.ok(e > 0.3 && e < 0.4, `Equity 72o preflop ≈ 0,35 (${e})`);
  assert.equal(d.hypothetisch.evCall, Math.round(e * 2000 - 900));
  assert.ok(d.hypothetisch.evCall < 0, 'früher ≈ +1205');
  assert.match(d.hypothetisch.hinweis, /unter Break-even/);
  // River, Held callt 1700 gegen Bet 5000 (exakte Equity)
  const r = last(hand({ id: 'r1', players: ['V', 'H'], stacks: [10000, 2000], button: 0, script: [['raise', 300], ['call'], ['next'], ['check'], ['check'], ['next'], ['check'], ['check'], ['next'], ['check'], ['bet', 5000], ['call']], board: B, cards: { 0: 'AsAd', 1: 'AhQd' } }, 1, 'AhQd'));
  assert.equal(r.mathematisch.equityZufall.method, 'exact');
  assert.equal(r.mathematisch.equityZufall.wert, 0.896);
  assert.deepEqual([r.mathematisch.gewinnbarerPot, r.mathematisch.potOdds.breakEven], [4000, 0.425]);
  assert.ok(Math.abs(r.hypothetisch.evCall - (0.89596 * 4000 - 1700)) <= 1);
});

test('HA-RM2 H2-b: Seitentöpfe – je Topf eigene Berechtigte und Equity, kein einzelner Break-even', () => {
  const h = hand({ id: 'r2', players: ['H', 'S', 'B'], stacks: [10000, 600, 10000], button: 0, script: [['raise', 300], ['raise', 600], ['call'], ['call'], ['next'], ['check'], ['check'], ['next'], ['check'], ['check'], ['next'], ['bet', 2000], ['call']], board: B, cards: { 0: 'AhQd', 1: 'KcKd', 2: '8s8d' } }, 0, 'AhQd');
  const d = last(h);
  assert.deepEqual(d.mathematisch.toepfe.map((t) => [t.betrag, t.gegner]), [[1800, 2], [4000, 1]]);
  assert.equal(d.mathematisch.potOdds, null);
  assert.deepEqual(d.hypothetisch.schichten.map((t) => t.equity), [0.8011, 0.896]);
  assert.ok(Math.abs(d.hypothetisch.evCall - (0.801092 * 1800 + 0.89596 * 4000 - 2000)) <= 1, `${d.hypothetisch.evCall} ≈ 3026 (früher 2646)`);
  assert.equal(d.hypothetisch.breakEven, null);
  // Grundfunktion unabhängig vom Bericht
  assert.deepEqual(winnablePots(new Map([[0, 5000], [1, 100]]), 1, 900, new Set([0])), { schichten: [{ bis: 1000, betrag: 2000, gegner: 1 }], gewinnbar: 2000, nichtGewinnbar: 4000, gesamt: 6000, call: 900, callEff: 900, zurueck: 0 });
});

test('HA-RM3 H2-c, NEU-1: effektiver Stack bei Gegner-All-in, kurzer Big Blind', () => {
  const d = last(hand({ id: 'eff', players: ['V', 'H'], stacks: [3000, 1000], button: 0, script: [['raise', 3000], ['call']], board: ['Kc', '9s', '4d', '3h', '2s'], cards: { 0: 'AsKs', 1: 'QdQc' } }, 1, 'QdQc'));
  assert.equal(d.mathematisch.effektiverStack, 900);
  assert.equal(d.mathematisch.potOdds.breakEven, 0.45);
  assert.equal(d.mathematisch.spr, null, 'SPR nur ab dem Flop, zu Beginn der Straße');
  // BB geht mit 60 all-in (Blindstufe 100): Call kostet 100, nicht 60
  const k = reviewHand(hand({ id: 'bbkurz', players: ['H', 'S', 'B'], stacks: [5000, 5000, 60], button: 0, script: [['call'], ['fold']], board: ['Kc', '9s', '4d', '3h', '2s'], cards: { 0: 'AsKs', 2: '7d2c' } }, 0, 'AsKs')).decisions[0];
  assert.equal(k.mathematisch.zuZahlen, 100);
  assert.equal(k.beobachtet.betrag, 100);
  // Gegenprüfung: 40 der 100 kommen ungecallt zurück ⇒ wirksamer Call 60, gewinnbar 50 + 60 + 60 = 170 (nicht 210)
  assert.deepEqual([k.mathematisch.wirksamerCall, k.mathematisch.zurueck, k.mathematisch.gewinnbarerPot], [60, 40, 170]);
  assert.deepEqual(k.mathematisch.toepfe.map((t) => [t.betrag, t.gegner]), [[150, 2], [20, 1]]);
  // SB foldet vorher (totes Geld), BB kurz all-in ⇒ ein Topf, Break-even = 60/170 = 35,29 % (wie Regelwerk: Gewinn 210, Rückgabe 40)
  const w = winnablePots(new Map([[1, 50], [2, 60]]), 0, 100, new Set([2]));
  assert.deepEqual([w.callEff, w.zurueck, w.gewinnbar, w.schichten.length], [60, 40, 170, 1]);
  assert.ok(Math.abs(w.callEff / w.gewinnbar - 0.352941) < 1e-6);
});

test('HA-RM7 Gegenprüfung: Antes sind totes Geld (Raise auf 3 BB bleibt 3 BB); Berichtsequity hängt nicht von der Rechnergeschwindigkeit ab', () => {
  const s = walk([{ street: 0, who: 'A', type: 'ante', amount: 10 }, { street: 0, who: 'B', type: 'ante', amount: 10 }, { street: 0, who: 'C', type: 'ante', amount: 10 },
    { street: 0, who: 'A', type: 'sb', amount: 50 }, { street: 0, who: 'B', type: 'bb', amount: 100 }, { street: 0, who: 'C', type: 'raise', amount: 300 }, { street: 0, who: 'A', type: 'call', amount: 250 }]);
  const r = s.find((x) => x.type === 'raise'), c = s.find((x) => x.type === 'call');
  assert.equal(r.to / 100, 3);
  assert.equal(r.toCall, 100); assert.equal(c.toCall, 250);
  assert.ok(Math.abs(r.size - 200 / (180 + 100)) < 1e-9, 'Pot vor dem Raise enthält die Antes (30 + 150)');
  // gleiche Hand, „langsamer Rechner“ (jede Zeitabfrage +50 ms): identischer Bericht
  const mk = () => hand({ id: 'repro', players: ['V', 'H', 'X'], stacks: [10000, 10000, 10000], button: 0, script: [['raise', 300], ['fold'], ['call'], ['next'], ['bet', 400], ['call'], ['next'], ['check'], ['check'], ['next'], ['check'], ['check']], board: ['Kh', '8d', '3c', '2s', '6h'], cards: { 0: 'AsAd', 2: 'QdJd' } }, 2, 'QdJd');
  const schnell = reviewHand(mk());
  const orig = Object.getOwnPropertyDescriptor(globalThis, 'performance');
  let t = 0;
  Object.defineProperty(globalThis, 'performance', { value: { now: () => (t += 50) }, configurable: true, writable: true });
  try { assert.deepEqual(reviewHand(mk()), schnell); } finally { Object.defineProperty(globalThis, 'performance', orig); }
  const eq = schnell.decisions.map((d) => d.mathematisch.equityZufall).find((e) => e && e.method === 'monte-carlo');
  assert.ok(eq && eq.durchgaenge >= 2000 && ['precision', 'maxSims'].includes(eq.abbruch), JSON.stringify(eq));
});

test('HA-RM4 MN-a, MN-b, MN-e: kein Vergleich bei noch handelnden Gegnern oder nur gegen Blinds, keine Handlungsrichtung aus Zufallsequity, Vorwissen nur bei freiwilligem Einsatz', () => {
  // UTG foldet als Erster am 6er-Tisch: 5 Gegner können noch handeln ⇒ kein Call/Fold-Vergleich
  const P6 = ['A', 'B', 'C', 'D', 'E', 'F'];
  const u = reviewHand(hand({ id: 'pos', players: P6, button: 0, script: [['fold'], ['fold'], ['fold'], ['fold'], ['fold']], board: [], cards: {} }, 3, 'AhKd')).decisions[0];
  assert.equal(u.hypothetisch, null);
  assert.ok(u.annahmen.some((x) => /nur Blinds|noch handeln/.test(x)));
  // Fold gegen einen Bet mit hoher Zufallsequity: kein „mehr für Call“
  const f = last(hand({ id: 'f', players: ['V', 'H'], stacks: [10000, 10000], button: 0, script: [['raise', 300], ['call'], ['next'], ['check'], ['check'], ['next'], ['check'], ['check'], ['next'], ['check'], ['bet', 500], ['fold']], board: B, cards: { 0: 'AsAd', 1: 'AhQd' } }, 1, 'AhQd'));
  assert.ok(f.hypothetisch && !/mehr für Call/.test(f.hypothetisch.hinweis));
  assert.match(f.hypothetisch.hinweis, /keine Aussage über die richtige Entscheidung/);
  // BB checkt nur (kein freiwilliger Einsatz) ⇒ keine Vorwissen-Range aus VPIP
  const bbc = hand({ id: 'bbcheck', players: ['Du', 'V'], button: 0, script: [['call'], ['check'], ['next'], ['bet', 100], ['call'], ['next'], ['check'], ['check'], ['next'], ['check'], ['check']], board: ['Kh', '8d', '3c', '2s', '6h'], cards: { 0: 'Kc7d', 1: 'QdJd' } }, 0, 'Kc7d');
  const r = reviewHand(bbc, { prior: new Map([[1, { vpip: [6, 30] }]]) });
  assert.ok(r.decisions.every((x) => !x.mathematisch.equityVorwissen));
});

test('HA-RM5 MN-g bleibt erfüllt: spätere Information ändert frühere Entscheidungen nicht', () => {
  const mk = (turnRiver, opp, script) => hand({ id: 'leck', players: ['V', 'H'], stacks: [10000, 10000], button: 0, script, board: ['Ah', 'Kd', '7c', ...turnRiver], cards: { 0: opp, 1: 'QsJs' } }, 1, 'QsJs');
  const s1 = [['raise', 300], ['call'], ['next'], ['bet', 200], ['call'], ['next'], ['check'], ['check'], ['next'], ['check'], ['check']];
  const s2 = [['raise', 300], ['call'], ['next'], ['bet', 200], ['call'], ['next'], ['bet', 800], ['fold']];
  const a = reviewHand(mk(['2s', '3h'], '9c9d', s1)).decisions.slice(0, 2), b = reviewHand(mk(['Ts', 'Qh'], '8c8d', s2)).decisions.slice(0, 2);
  assert.deepEqual(a, b);
});

test('HA-RM6 MN-c, MN-d: Raise-Höhe in BB als Gesamteinsatz, Raise-Größe als Zuwachs über den Pot nach Call', () => {
  // Preflop: SB (50) raist auf 300 bei BB 100 ⇒ „Raise auf 3 BB“; Flop: Pot 600, Kalle setzt 200, Vera raist auf 600, Kalle callt 400
  const s = walk([{ street: 0, who: 'V', type: 'sb', amount: 50 }, { street: 0, who: 'K', type: 'bb', amount: 100 }, { street: 0, who: 'V', type: 'raise', amount: 250 }, { street: 0, who: 'K', type: 'call', amount: 200 },
    { street: 1, who: 'K', type: 'bet', amount: 200 }, { street: 1, who: 'V', type: 'raise', amount: 600 }, { street: 1, who: 'K', type: 'call', amount: 400 }]);
  assert.equal(s[0].to / 100, 3);
  const bet = s.find((x) => x.street === 1 && x.type === 'bet'), raise = s.find((x) => x.street === 1 && x.type === 'raise'), call = s.find((x) => x.street === 1 && x.type === 'call');
  assert.ok(Math.abs(bet.size - 1 / 3) < 1e-9);
  assert.ok(Math.abs(raise.size - 0.4) < 1e-9, `Raise-Größe ${raise.size} (früher 0,75)`);
  assert.ok(Math.abs(call.facing - 0.4) < 1e-9);
  assert.equal(SIZE_BUCKETS.find((b) => call.facing <= b.max).id, 'mittel');
});
