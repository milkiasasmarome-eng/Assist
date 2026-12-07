// Modul C – Mathematical Intelligence: Unit-Tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, evaluateRef, categoryOf, stateOf, addCard, evalState, describe } from '../../src/math/evaluator.js';
import { parseCards, cardStr, ALL_COMBOS, comboIndex, CLASSES, combosOfClass, choose } from '../../src/core/cards.js';
import { Rng } from '../../src/core/rng.js';
import { Range, blockerEffect, classCombosLeft, topPercent } from '../../src/math/ranges.js';
import { equity } from '../../src/math/equity.js';
import * as odds from '../../src/math/odds.js';
import { boardTexture, handFeatures } from '../../src/math/board.js';
import { wilson, betaPosterior, benjaminiHochberg, reliability, bernoulliChangePoint } from '../../src/math/statistics.js';

const FIVE_CARD_COUNTS = [1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 40];

test('C1: 5-Karten-Vollenumeration ergibt die kombinatorischen Kategorienzahlen', () => {
  const counts = new Array(9).fill(0);
  const s = [new Int32Array(8), new Int32Array(8), new Int32Array(8), new Int32Array(8), new Int32Array(8), new Int32Array(8)];
  for (let a = 0; a < 52; a++) { addCard(s[1], s[0], a);
    for (let b = a + 1; b < 52; b++) { addCard(s[2], s[1], b);
      for (let c = b + 1; c < 52; c++) { addCard(s[3], s[2], c);
        for (let d = c + 1; d < 52; d++) { addCard(s[4], s[3], d);
          for (let e = d + 1; e < 52; e++) { addCard(s[5], s[4], e); counts[categoryOf(evalState(s[5]))]++; } } } } }
  assert.deepEqual(counts, FIVE_CARD_COUNTS);
  assert.equal(counts.reduce((x, y) => x + y), 2598960);
});

test('Bewertung stimmt mit der unabhängigen Referenzbewertung überein (200.000 zufällige 5–7-Karten-Hände)', () => {
  const rng = new Rng('eval-ref');
  for (let i = 0; i < 200000; i++) {
    const n = 5 + (i % 3);
    const d = rng.shuffle([...Array(52).keys()]).slice(0, n);
    assert.equal(evaluate(d), evaluateRef(d), `Abweichung bei ${d.map(cardStr).join('')}`);
  }
});

test('Bewertung: Sonderfälle (Wheel, Steel Wheel, Kicker, Gleichstand)', () => {
  const v = (s) => evaluate(parseCards(s));
  assert.equal(describe(v('Ah2c3d4s5h9c9d')), 'Straight bis 5');
  assert.equal(describe(v('Ah2h3h4h5h9c9d')), 'Straight Flush bis 5');
  assert.ok(v('6c2c3d4s5h9c9d') > v('Ah2c3d4s5hKcKd'));
  assert.ok(v('AhAdKcQs9h3c2d') > v('AhAdKcQs8h3c2d'));
  assert.equal(v('AhAdKcQsJh3c2d'), v('AcAsKdQhJs3h2s'));
  assert.ok(v('KhKdKc2s2h') > v('QhQdQcAsAh'));
  assert.ok(v('2h3h4h5h7h') > v('AsKdQcJhTs'));
  // Drei Paare: bester Kicker zählt
  assert.equal(v('AhAdKcKs5h5c4d'), v('AhAdKcKs5h5c2d'));
  assert.ok(v('AhAdKcKs5h5cQd') > v('AhAdKcKs5h5c4d'));
});

test('C7: Range-Parser und Kombinatorik', () => {
  const n = (t) => Range.parse(t).count();
  assert.equal(n('AA'), 6);
  assert.equal(n('AKs'), 4);
  assert.equal(n('AKo'), 12);
  assert.equal(n('AK'), 16);
  assert.equal(n('22+'), 78);
  assert.equal(n('A2s+'), 48);
  assert.equal(n('K9s+'), 16);
  assert.equal(n('ATo+'), 48);
  assert.equal(n('55-99'), 30);
  assert.equal(n('A2s-A5s'), 16);
  assert.equal(n('random'), 1326);
  assert.equal(n('AhKh'), 1);
  assert.equal(n('AKs:0.5'), 2);
  assert.equal(n('AA,KK,AA'), 12);
  assert.throws(() => Range.parse('AKx'), /Unbekannte Range-Notation/);
  assert.throws(() => Range.parse('A2s-K5s'), /gleiche hohe Karte/);
  assert.equal(ALL_COMBOS.length, 1326);
  assert.equal(CLASSES.length, 169);
  assert.equal(CLASSES.reduce((s, c) => s + combosOfClass(c).length, 0), 1326);
  // comboIndex ist eine Bijektion
  const seen = new Set(ALL_COMBOS.map(([a, b]) => comboIndex(b, a)));
  assert.equal(seen.size, 1326);
  ALL_COMBOS.forEach(([a, b], i) => assert.equal(comboIndex(a, b), i));
  // Card Removal: AK mit Ass auf dem Board
  assert.equal(classCombosLeft('AKo', parseCards('Ah')), 9);
  assert.equal(classCombosLeft('AKs', parseCards('Ah')), 3);
  assert.equal(classCombosLeft('AA', parseCards('Ah')), 3);
  assert.equal(Range.parse('AA,KK').count(parseCards('AhKd7c')), 6);
  const be = blockerEffect(Range.parse('AA,AK'), parseCards('As'));
  assert.equal(be.before, 22);
  assert.equal(be.after, 3 + 12);
  assert.equal(topPercent(1).count(), 1326);
  assert.equal(choose(52, 5), 2598960);
  assert.equal(choose(48, 5), 1712304);
});

test('C8: Odds-Formeln auf Referenzfällen', () => {
  // Pot 100, Gegner setzt 50 ⇒ Pot vor Call 150, Call 50 ⇒ 3:1, Break-even 25 %
  assert.deepEqual(odds.potOdds(150, 50), { ratio: 3, breakEven: 0.25 });
  assert.equal(odds.mdf(100, 50), 100 / 150);
  assert.equal(odds.requiredFoldEquity(100, 50), 50 / 150);
  assert.equal(odds.requiredFoldEquity(100, 100), 0.5);
  // Implied Odds: Pot 150, Call 50, Equity 20 % ⇒ X = (0,8·50 − 0,2·150)/0,2 = 50
  assert.ok(Math.abs(odds.impliedOddsNeeded(150, 50, 0.2) - 50) < 1e-12);
  assert.equal(odds.impliedOddsNeeded(150, 50, 0.5), 0);
  assert.ok(Math.abs(odds.reverseImpliedTolerance(150, 50, 0.4) - 30) < 1e-12);
  assert.ok(Math.abs(odds.evCall({ pot: 150, toCall: 50, e: 0.25 })) < 1e-12);
  // Bet mit Fold Equity: Pot 100, Bet 50, FE 40 %, Equity 30 % wenn gecallt
  // 0,4·100 + 0,6·(0,3·200 − 50) = 40 + 6 = 46
  assert.ok(Math.abs(odds.evBet({ pot: 100, bet: 50, foldEquity: 0.4, eWhenCalled: 0.3 }) - 46) < 1e-12);
  assert.equal(odds.effectiveStack(100, [40, 250]), 100);
  assert.equal(odds.effectiveStack(100, [40, 60]), 60);
  assert.equal(odds.spr(90, 30), 3);
  // 9 Outs, 47 ungesehen, zwei Karten: 1 − 38·37/(47·46)
  assert.ok(Math.abs(odds.outsProbability(9, 47, 2) - (1 - (38 * 37) / (47 * 46))) < 1e-15);
  assert.equal(odds.outsProbability(9, 46, 1), 9 / 46);
});

test('Exakte Equity: Symmetrie, Summe 1, bekannte Werte', () => {
  const r = equity({ players: ['AhAs', 'KdKc'] });
  assert.equal(r.method, 'exact');
  assert.ok(Math.abs(r.equity[0] + r.equity[1] - 1) < 1e-12);
  assert.ok(Math.abs(r.equity[0] - 0.8125548967940273) < 1e-12); // Referenz eval7 (siehe tests/reference)
  const t = equity({ players: ['AhKd', 'AcKs'] });
  assert.ok(Math.abs(t.equity[0] - 0.5) < 1e-12);
  // Gleiches Board: identische Hände ⇒ Split
  const s = equity({ players: ['2c3d', '2h3s'], board: 'AhKhQhJhTh' });
  assert.equal(s.tie[0], 1);
  // Range-Pfad ist mit Hand-Pfad konsistent
  const a = equity({ players: ['AhKh', 'QsQd'], board: '7c8d2s' });
  const b = equity({ players: ['AhKh', Range.parse('QsQd')], board: '7c8d2s' });
  assert.ok(Math.abs(a.equity[0] - b.equity[0]) < 1e-12);
  // Mehrspieler-Summe 1
  const m = equity({ players: ['AhAs', 'KdKc', 'QhQc'], board: '2c7d9h' });
  assert.ok(Math.abs(m.equity.reduce((x, y) => x + y) - 1) < 1e-12);
});

test('Monte Carlo: Methode gekennzeichnet, reproduzierbar mit Seed, Intervall angegeben', () => {
  const o = { players: ['AhKh', 'random'], seed: 42, maxSims: 20000, minSims: 20000, precision: 0 };
  const r1 = equity(o), r2 = equity(o);
  assert.equal(r1.method, 'monte-carlo');
  assert.deepEqual(r1.equity, r2.equity);
  assert.ok(r1.ci95[0] > 0 && r1.ci95[0] < 0.01);
});

test('C6: Monte-Carlo-Kalibrierung – 95-%-Intervall überdeckt den exakten Wert in 93–97 % von 400 Läufen', () => {
  const players = ['Td9d', '7h7c'];
  const exact = equity({ players, method: 'exact' }).equity[0];
  let covered = 0;
  for (let i = 0; i < 400; i++) {
    const r = equity({ players, method: 'monte-carlo', maxSims: 4000, minSims: 4000, precision: 0, seed: 9000 + i });
    if (Math.abs(r.equity[0] - exact) <= r.ci95[0]) covered++;
  }
  const rate = covered / 400;
  assert.ok(rate >= 0.93 && rate <= 0.97, `Überdeckung ${rate}`);
});

test('Monte Carlo mit Ranges berücksichtigt Card Removal (gegen exakten Wert)', () => {
  const players = ['AhKh', Range.parse('QQ+,AKs')];
  const board = 'Kc7d2h';
  const ex = equity({ players, board, method: 'exact' }).equity[0];
  const mc = equity({ players, board, method: 'monte-carlo', maxSims: 200000, minSims: 200000, precision: 0, seed: 5 });
  assert.ok(Math.abs(mc.equity[0] - ex) <= 3 * mc.ci95[0] / 1.96 + 1e-9, `MC ${mc.equity[0]} exakt ${ex}`);
});

test('Board-Textur und Handmerkmale', () => {
  const t = boardTexture('Ah7h2h');
  assert.equal(t.suitClass, 'monotone');
  assert.equal(t.paired, false);
  assert.equal(boardTexture('Kc7d2s').suitClass, 'rainbow');
  assert.equal(boardTexture('Kc7d2s').bucket, 'dry');
  assert.equal(boardTexture('9h8h7c').bucket, 'wet');
  assert.equal(boardTexture('KcKd2s').paired, true);
  const f = handFeatures('AhKh', 'Qh7h2c');
  assert.equal(f.flushDraw, true);
  assert.equal(f.outs.flush, 9);
  assert.equal(f.overcards, 2);
  const s = handFeatures('9c8d', '7h6s2c');
  assert.equal(s.straightDraw, 'open-ended');
  assert.equal(s.outs.straight, 8);
  const g = handFeatures('9c8d', '7h5s2c');
  assert.equal(g.straightDraw, 'gutshot');
  assert.equal(g.outs.straight, 4);
  assert.equal(handFeatures('KcQd', 'Kh7s2c').pairType, 'top-pair');
  assert.equal(handFeatures('AcAd', 'Kh7s2c').pairType, 'overpair');
  assert.equal(handFeatures('7c7d', 'Kh7s2c').pairType, 'set');
});

test('Statistik: Wilson, Beta-Posterior, BH, Belastbarkeit, Bruchpunkt', () => {
  const w = wilson(85, 100);
  assert.ok(w.lo < 0.85 && w.hi > 0.85);
  assert.equal(wilson(0, 0).lo, 0);
  const b = betaPosterior(85, 100, 0.5, 2);
  assert.ok(Math.abs(b.mean - 86 / 102) < 1e-12);
  assert.deepEqual(benjaminiHochberg([0.01, 0.04, 0.03, 0.2]).map((x) => Math.round(x * 1e6) / 1e6), [0.04, 0.053333, 0.053333, 0.2]);
  assert.equal(reliability(0, 0).level, 'keine Daten');
  assert.equal(reliability(3, 10).level, 'schwache Tendenz');
  assert.equal(reliability(300, 1000).level, 'belastbar');
  const seq = [...Array(200)].map((_, i) => (i < 100 ? i % 5 === 0 : i % 5 !== 0));
  const cp = bernoulliChangePoint(seq);
  assert.ok(Math.abs(cp.k - 100) <= 3);
});
