import { canonical } from '../../src/core/hash.js';
// Modul G 0.2.0 – Szenario- und Gegenbeispieltests der Strategie-Engine.
// Die Sichten entstehen über fromTrainerDecision (eigene Regel-Engine), also über denselben Weg wie die Coach-Brücke.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decide, defendShare, classEquityVs, MODEL_NOTE } from '../../src/strategy/engine.js';
import { fromTrainerDecision } from '../../src/strategy/view.js';
import { opponentParams } from '../../src/strategy/opponent-model.js';
import { newProfile } from '../../src/memory/profile.js';
import { Range } from '../../src/math/ranges.js';
import { CLASSES } from '../../src/core/cards.js';

// 6 Plätze, Button 0 ⇒ SB 1, BB 2, UTG 3, HJ 4, CO 5
const seats = (stack = 10000) => [0, 1, 2, 3, 4, 5].map((s) => ({ seat: s, id: `p${s}`, name: `P${s}`, start: Array.isArray(stack) ? stack[s] : stack }));
const ev = (o) => ({ v: 1, type: 'decision', heroSeat: o.hero, heroCards: o.cards, board: o.board || [], button: 0, sb: 50, bb: 100, seats: seats(o.stack), actions: o.actions || [] });
const run = (o, ctx = {}) => decide(fromTrainerDecision(ev(o), 'pokertrainer'), { mode: 'base', samples: 1500, seed: 7, ...ctx });
const F = (s, st = 0) => ({ st, s, t: 'fold', a: 0 });
const C = (s, st = 0) => ({ st, s, t: 'call', a: 0 });
const K = (s, st = 0) => ({ st, s, t: 'check', a: 0 });
const R = (s, to, st = 0) => ({ st, s, t: 'raise', a: to });
const B = (s, to, st) => ({ st, s, t: 'bet', a: to });

test('G2-1 AA UTG ungeöffnet: Raise, kein Limp/Fold, kein All-in bei 100 BB', () => {
  const r = run({ hero: 3, cards: 'AhAs' });
  assert.equal(r.action.type, 'raise');
  assert.ok(r.action.to < 10000, 'kein Open-Shove mit 100 BB');
  assert.ok(!r.options.some((o) => o.label.includes('All-in')), 'All-in ist bei 100 BB ungeöffnet keine Standardgröße');
});

test('G2-2 72o UTG ungeöffnet: Fold', () => {
  assert.equal(run({ hero: 3, cards: '7c2d' }).action.type, 'fold');
});

test('G2-3 Check möglich ⇒ Fold wird nicht angeboten', () => {
  const r = run({ hero: 2, cards: '7c2d', actions: [F(3), F(4), F(5), F(0), C(1)] });
  assert.ok(!r.options.some((o) => o.type === 'fold'));
  assert.ok(['check', 'raise'].includes(r.action.type));
});

test('G2-4 River mit den Nuts (Royal Flush) wird nicht gecheckt', () => {
  const actions = [F(3), F(4), F(5), R(0, 250), F(1), C(2), K(2, 1), B(0, 300, 1), C(2, 1), K(2, 2), K(0, 2), K(2, 3)];
  const r = run({ hero: 0, cards: 'AhKh', board: ['Qh', 'Jh', 'Th', '2c', '3d'], actions });
  assert.equal(r.action.type, 'bet');
});

test('G2-5 Nut Flush gegen River-Bet: nie Fold', () => {
  const actions = [F(3), F(4), F(5), R(0, 250), F(1), C(2), K(2, 1), B(0, 300, 1), C(2, 1), K(2, 2), K(0, 2), B(2, 1200, 3)];
  const r = run({ hero: 0, cards: 'AhKh', board: ['9h', '5h', '2h', '7c', '3d'], actions });
  assert.notEqual(r.action.type, 'fold');
});

test('G2-6 Alle angebotenen Beträge sind legal', () => {
  const v = fromTrainerDecision(ev({ hero: 5, cards: 'KdQd', actions: [F(3), R(4, 250)] }), 'pokertrainer');
  const r = decide(v, { mode: 'base', samples: 500, seed: 3 });
  for (const o of r.options) if (o.to != null) { assert.ok(o.to >= v.legal.minTo && o.to <= v.legal.maxTo, o.label); }
});

test('G2-7 Mehrwege: Equity gegen alle aktiven Gegner (5 Spieler am Flop ⇒ 4 Gegner)', () => {
  const r = run({ hero: 1, cards: '9s8s', board: ['7s', '6d', '2c'], actions: [F(3), C(4), C(5), C(0), C(1), K(2)] });
  assert.equal(r.equity.versus, 4);
  assert.equal(r.opponents.length, 4);
});

test('G2-8 Kurzer Stack (15 BB): All-in wird angeboten, mit AKo am Button gespielt', () => {
  const r = run({ hero: 0, cards: 'AsKd', stack: [1500, 10000, 10000, 10000, 10000, 10000], actions: [F(3), F(4), F(5)] });
  assert.ok(r.options.some((o) => o.label.includes('All-in')));
  assert.equal(r.action.type, 'raise');
});

test('G2-9 Ohne Gegnerdaten keine Anpassung (robust)', () => {
  const r = run({ hero: 3, cards: 'AhKd' }, { mode: 'robust' });
  assert.equal(r.adaptation.applied, false);
});

test('G2-10 Eine einzelne Beobachtung genügt nicht für eine Anpassung', () => {
  const p = newProfile('pokertrainer/p4', 'pokertrainer', 'p4');
  // eine einzige Beobachtung: hat einmal auf eine C-Bet gefoldet
  p.hands = 1; p.stats.foldToCbetFlop = [1, 1]; p.recent.foldToCbetFlop = [1, 1, 1];
  const prof = new Map([['pokertrainer/p4', p]]);
  const actions = [F(3), R(4, 250), F(5), F(0), F(1), C(2)];
  for (const mode of ['robust', 'adaptive']) {
    const r = run({ hero: 2, cards: 'Ac7d', board: ['Kh', '8s', '3d'], actions }, { mode, profiles: prof });
    assert.equal(r.adaptation.applied, false, mode);
    assert.equal(r.opponents[0].params.foldToCbetFlop.source, 'basis (zu wenige Beobachtungen)');
  }
});

test('G2-11 Determinismus: gleicher Seed ⇒ gleiche Empfehlung und gleiche EVs', () => {
  const a = run({ hero: 5, cards: 'JcTc', actions: [F(3), F(4)] });
  const b = run({ hero: 5, cards: 'JcTc', actions: [F(3), F(4)] });
  assert.deepEqual(a.options.map((o) => o.evBase), b.options.map((o) => o.evBase));
});

test('G2-12 Laufzeit: Mehrwege-Flop mit 1.500 Stichproben unter 2 s', () => {
  const r = run({ hero: 1, cards: 'QsJs', board: ['Ts', '9d', '2c'], actions: [F(3), C(4), C(5), C(0), C(1), K(2)] });
  assert.ok(r.ms < 2000, `${r.ms} ms`);
});

test('G2-13 Kennzeichnung: Methode "model", Hinweis "keine gelöste GTO-Strategie"', () => {
  const r = run({ hero: 3, cards: 'AhKd' }, { explain: true });
  assert.equal(r.method, 'model');
  assert.ok(MODEL_NOTE.includes('keine gelöste GTO-Strategie'));
  assert.ok(r.text.long.includes(MODEL_NOTE));
});

test('G2-14 Verteidigungsanteil: monoton fallend in der Einsatzgröße, Standardgröße ⇒ 1 − f0', () => {
  assert.ok(Math.abs(defendShare(0.45, 0.66, 'post') - 0.55) < 1e-12);
  let prev = 1;
  for (const s of [0.1, 0.33, 0.66, 1, 1.5, 3, 10]) { const d = defendShare(0.45, s, 'post'); assert.ok(d <= prev + 1e-12); prev = d; }
});

test('G2-15 Klassen-Equity-Tabelle: Plausibilität (AA vs. KK ≈ 82 %, Symmetrie)', () => {
  const eKK = classEquityVs(Range.parse('KK'));
  assert.ok(Math.abs(eKK[CLASSES.indexOf('AA')] - 0.82) < 0.02);
  const eAA = classEquityVs(Range.parse('AA'));
  assert.ok(Math.abs(eAA[CLASSES.indexOf('KK')] + eKK[CLASSES.indexOf('AA')] - 1) < 1e-9);
});

test('G2-16 Gegen einen All-in-Shove (4-Bet-Pot) callt 72o nicht', () => {
  const actions = [F(3), F(4), F(5), R(0, 250), F(1), R(2, 900), R(0, 2200), R(2, 10000)];
  assert.equal(run({ hero: 0, cards: '7c2d', actions }).action.type, 'fold');
});

test('G2-17 Unter MIN_N Beobachtungen bleibt das adaptive Modell beim Basiswert; mit Daten Beta-Posterior mit Intervall', () => {
  const base = opponentParams(null, 'base');
  const empty = opponentParams(newProfile('x/y', 'x', 'y'), 'adaptive');
  assert.equal(empty.foldToCbetFlop.mean, base.foldToCbetFlop.mean);
  assert.equal(empty.foldToCbetFlop.lo, empty.foldToCbetFlop.hi);
  // 0.3.0: Relevanz-Sicht (Format 2); ohne Pause identisch mit der recent-Sicht aus 0.2.0
  const p = newProfile('x/y', 'x', 'y'); p.hands = 40; p.rel.foldToCbetFlop = [0, 0, 36, 40, 40, 1];
  const fit = opponentParams(p, 'adaptive').foldToCbetFlop;
  assert.equal(fit.source, 'profil');
  assert.ok(fit.mean > 0.7 && fit.lo < fit.mean && fit.hi > fit.mean && fit.hi - fit.lo < 0.35);
  // Profil im Format 0.2.0 (ohne rel) nutzt weiter recent
  const old = newProfile('x/y', 'x', 'y'); delete old.rel; old.hands = 40; old.recent.foldToCbetFlop = [36, 40, 40];
  assert.equal(canonical(opponentParams(old, 'adaptive').foldToCbetFlop), canonical(fit));
});
