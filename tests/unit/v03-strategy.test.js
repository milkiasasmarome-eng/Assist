// PAI 0.3.0 – Re-Raise-Modell (Referenzsituationen), Kalibrierungsschnittstelle, Regel "ctx", Gegnerfamilien, Pool-Trennung
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run, view, F, R, C, K, B } from '../review3/strategy-lib.mjs';
import { decide, uncertainty, ENGINE_VERSION } from '../../src/strategy/engine.js';
import { generate } from '../../src/sim/generate.js';
import { familyPlayer, FAMILIES, TiltBot } from '../../src/sim/families.js';
import { POOLS03 } from '../../tools/pools-0.3.js';
import { POOLS } from '../../tools/strategy-pools.js';
import { newProfile } from '../../src/memory/profile.js';
import { makeCalibrator } from '../../src/strategy/calibration.js';

test('V3-G0 Engine-Version 0.3.0, Kennzeichnung bleibt "model" (keine GTO-Behauptung)', () => {
  const r = run({ hero: 3, cards: 'AhKd', actions: [] });
  assert.equal(ENGINE_VERSION, 'pai-g-0.5.1'); // 0.5.0: H0a-Korrektur (L-73); 0.5.1: Musterende e-CUSUM (targetedEnd)
  assert.equal(r.method, 'model');
  assert.match(r.note, /keine gelöste GTO-Strategie/);
});

test('V3-RR1 Preflop-Open: P(mindestens ein Re-Raise) = 1 − (1 − 0,06)^5 (Basis-3-Bet-Anteil, fünf Gegner ohne Aktion)', () => {
  // UTG eröffnet, alle fünf Gegner haben noch nicht gehandelt ⇒ Range "alle Hände", Raise-Anteil je Gegner 0,06
  const r = run({ hero: 3, cards: 'AhKd', actions: [] }, { samples: 4000 });
  const open = r.options.find((o) => o.type === 'raise' && !o.label.includes('All-in'));
  const expected = 1 - Math.pow(1 - 0.06, 5);
  assert.ok(Math.abs(open.raiseProb - expected) < 0.03, `${open.raiseProb} vs ${expected}`);
});

test('V3-RR2 Postflop Heads-up: Raise-Wahrscheinlichkeit = Basisanteil Raise gegen Bet (0,08), nach Check = Check-Raise (0,08)', () => {
  // BTN (0) eröffnet, BB (2) callt; Flop: BB checkt, Held setzt ⇒ Check-Raise-Anteil; ohne Check ⇒ Raise gegen Bet
  const acts = [F(3), F(4), F(5), R(0, 250), F(1), C(2), K(2, 1)];
  const r = run({ hero: 0, cards: 'AhKd', board: ['7c', '2d', '9s'], actions: acts }, { samples: 4000 });
  for (const o of r.options.filter((x) => x.type === 'bet' && !x.label.includes('All-in'))) assert.ok(Math.abs(o.raiseProb - 0.08) < 0.02, `${o.label}: ${o.raiseProb}`);
});

test('V3-RR3 Re-Raise-Modell aus ⇒ keine Re-Raises; mit den Nuts ist jede Bet mit Modell mindestens so viel wert und der Held callt den Re-Raise', () => {
  const acts = [F(3), F(4), F(5), R(0, 250), F(1), C(2), K(2, 1)];
  const o = { hero: 0, cards: 'Ac2c', board: ['Kc', 'Qc', 'Jc', 'Tc', '3d'], actions: [...acts, K(0, 1), K(2, 2), K(0, 2), K(2, 3)] };
  const off = run(o, { reraise: false }), on = run(o);
  for (const x of off.options) if (x.raiseProb != null) assert.equal(x.raiseProb, 0);
  for (const x of on.options.filter((y) => y.type === 'bet')) {
    const y = off.options.find((z) => z.label === x.label);
    assert.ok(x.evBase >= y.evBase - 1e-9, `${x.label}: ${x.evBase} < ${y.evBase}`);
    if (x.raiseProb > 0) assert.equal(x.vsRaise, 'call');
  }
});

test('V3-RR4 Gesplitteter Pot (Royal Flush auf dem Board): Re-Raises ändern den EV nicht (Prüfrunde 3, S-H2, mit Re-Raise-Modell)', () => {
  const stack = [4000, 10000, 1300, 10000, 10000, 10000];
  const acts = [R(3, 1000), F(4), F(5), C(0), F(1), C(2), K(2, 1), K(3, 1), K(0, 1), K(2, 2), K(3, 2), K(0, 2), K(2, 3), K(3, 3)];
  const r = run({ hero: 0, cards: '2c3d', stack, actions: acts, board: ['Ah', 'Kh', 'Qh', 'Jh', 'Th'] });
  const chk = r.options.find((x) => x.type === 'check').evBase;
  for (const x of r.options) assert.ok(Math.abs(x.evBase - chk) < 1e-9, x.label);
});

test('V3-RR5 Heads-up: Fold-Wahrscheinlichkeit des Gegners = P(alle folden); Fold + Raise ≤ 1', () => {
  const acts = [F(3), F(4), F(5), R(0, 250), F(1), C(2), K(2, 1)];
  const r = decide(view({ hero: 0, cards: 'AhKd', board: ['7c', '2d', '9s'], actions: acts }), { mode: 'base', samples: 1500, seed: 3 });
  const v = r.reaction.base[0];
  const chosen = r.options.find((o) => o.type === r.action.type && (o.to ?? null) === (r.action.to ?? null));
  if (chosen.foldProb != null) { assert.ok(Math.abs(v.fold - chosen.foldProb) < 1e-12); assert.ok(v.fold + v.raise <= 1 + 1e-12); }
});

test('V3-C1 Kalibrierungsschnittstelle: konstanter Kalibrator p = 0,3 ⇒ Fold-Wahrscheinlichkeit des Gegners ≈ 0,3', () => {
  const cal = { version: 'test', predict: () => 0.3 };
  const acts = [F(3), F(4), F(5), R(0, 250), F(1), C(2), K(2, 1)];
  const r = run({ hero: 0, cards: 'AhKd', board: ['7c', '2d', '9s'], actions: acts }, { samples: 2000, foldCalibration: cal });
  for (const o of r.options.filter((x) => x.type === 'bet')) assert.ok(Math.abs(o.foldProb - 0.3) < 0.01, `${o.label}: ${o.foldProb}`);
  // ohne übernommenen Kalibrator: null
  assert.equal(makeCalibrator({ adopted: false }), null);
  // Kalibrator nur für das validierte Modell
  const c2 = makeCalibrator({ adopted: true, version: 'x', models: { base: { method: 'logistic', features: ['bias', 'logit'], weights: [0, 1] } } });
  assert.ok(Math.abs(c2.predict(0.4, {}, 'base') - 0.4) < 1e-9);
  // Prüfbefund B2 (0.4.0): Datei nur mit Basis-Modell ⇒ Basis-Modell gilt für alle Varianten (keine Scheinanpassung).
  assert.ok(Math.abs(c2.predict(0.4, {}, 'adaptive') - 0.4) < 1e-9);
  // Datei mit Modell nur für eine andere Variante (0.3.0: adaptiveMl) ⇒ Basis bleibt unkalibriert.
  const c3 = makeCalibrator({ adopted: true, version: 'y', models: { adaptiveMl: { method: 'logistic', features: ['bias', 'logit'], weights: [0, 1] } } });
  assert.equal(c3.predict(0.4, {}, 'base'), null);
  assert.equal(c3.predict(0.4, {}, 'adaptive'), null);
});

test('V3-RB1 Regel "ctx": wenige Beobachtungen ⇒ unsicher; stabile, gut beobachtete Gegner ⇒ stabil', () => {
  assert.equal(uncertainty(null).uncertain, true);
  const p = newProfile('sim/a', 'sim', 'a'); p.hands = 100;
  assert.equal(uncertainty(p).reason, 'wenige Beobachtungen');
  p.hands = 1000; p.stats.vpip = [200, 1000]; p.recent.vpip = [86, 430, 1000];
  assert.equal(uncertainty(p).uncertain, false);
  p.recent.vpip = [215, 430, 1000]; // jüngst 50 % gegen 20 % gesamt
  assert.equal(uncertainty(p).reason, 'Verhalten driftet');
});

test('V3-RB2 Regel "ctx" liefert P(Vorteil > 0) und Sicherheitsforderung; Basismodus unverändert', () => {
  const acts = [F(3), F(4), F(5), R(0, 250), F(1), C(2), K(2, 1)];
  const r = decide(view({ hero: 0, cards: 'AhKd', board: ['7c', '2d', '9s'], actions: acts }), { mode: 'robust', robustRule: 'ctx', samples: 800, seed: 1 });
  if (r.adaptation.reason !== 'Adaptive und Basisentscheidung stimmen überein') { assert.ok(r.adaptation.pPositive >= 0 && r.adaptation.pPositive <= 1); assert.equal(r.adaptation.required, 0.85); }
  const b = decide(view({ hero: 0, cards: 'AhKd', board: ['7c', '2d', '9s'], actions: acts }), { mode: 'base', robustRule: 'ctx', samples: 800, seed: 1 });
  assert.equal(b.adaptation.applied, false);
});

test('V3-F1 Neue Gegnerfamilien: keine Regelverstöße, Zustand bleibt über Hände erhalten (TiltBot, MimicBot)', () => {
  for (const fam of FAMILIES) {
    const players = [{ id: 'a', type: 'tag' }, familyPlayer('f', fam, {}), { id: 'b', type: 'lag' }, { id: 'c', type: 'fish' }];
    const r = generate({ seed: `v3f1-${fam}`, players, hands: 400, fixedTable: players.map((p) => p.id) });
    assert.equal(r.stats.violations, 0, fam); assert.equal(r.stats.chipErrors, 0, fam);
  }
  const fp = familyPlayer('t', 'tilt', { tiltBB: 1, tiltHands: 5 });
  const a1 = fp.agent({ float: () => 0.5, int: () => 0 }), a2 = fp.agent({ float: () => 0.5, int: () => 0 });
  assert.equal(a1, a2);
  assert.ok(a1 instanceof TiltBot);
});

test('V3-P2 Bestätigungspool test4: neue Spieler-IDs, kein Typ-/Parametersatz aus einem anderen Pool (auch nicht test3)', () => {
  const ids = (pool, n) => [...Array(n)].flatMap((_, t) => pool(t).map((p) => p.id));
  const others = new Set([...ids(POOLS.dev, 1), ...ids(POOLS.devshift, 1), ...ids(POOLS.test, 2), ...ids(POOLS.test2, 2), ...ids(POOLS03.dev03, 3), ...ids(POOLS03.val03, 2), ...ids(POOLS03.test3, 8), ...ids(POOLS03.robstudy, 6)]);
  const t4 = ids(POOLS03.test4, 8);
  assert.equal(new Set(t4).size, 40);
  for (const id of t4) assert.ok(!others.has(id), `${id} kommt bereits vor`);
  const sig = (p) => JSON.stringify({ t: p.type || p.family, p: p.params || {}, s: p.shiftTo || null, a: p.shiftAt || null });
  const seen = new Set([...['dev03', 'val03', 'test3', 'robstudy'].flatMap((n) => [...Array(8)].flatMap((_, t) => POOLS03[n](t).map(sig))), ...[POOLS.dev, POOLS.devshift, POOLS.test, POOLS.test2].flatMap((P) => [0, 1].flatMap((t) => P(t).map(sig)))]);
  for (let t = 0; t < 8; t++) for (const p of POOLS03.test4(t)) assert.ok(!seen.has(sig(p)), `test4 ${p.id} kommt vor`);
});

test('V3-P1 Pools: keine Spieler-ID in zwei Pools; test3 teilt keinen Typ-/Parametersatz mit Entwicklung oder Validierung', () => {
  const ids = (pool, n) => [...Array(n)].flatMap((_, t) => pool(t).map((p) => p.id));
  const sets = { dev: ids(POOLS.dev, 1), devshift: ids(POOLS.devshift, 1), test: ids(POOLS.test, 2), test2: ids(POOLS.test2, 2), dev03: ids(POOLS03.dev03, 3), val03: ids(POOLS03.val03, 2), test3: ids(POOLS03.test3, 8), robstudy: ids(POOLS03.robstudy, 6) };
  const seen = new Map();
  for (const [name, list] of Object.entries(sets)) for (const id of new Set(list)) { assert.ok(!seen.has(id) || seen.get(id) === name, `${id} in ${seen.get(id)} und ${name}`); seen.set(id, name); }
  const sig = (p) => JSON.stringify({ t: p.type || p.family, p: p.params || {}, s: p.shiftTo || null, a: p.shiftAt || null });
  const other = new Set([...['dev03', 'val03', 'robstudy'].flatMap((n) => [...Array(8)].flatMap((_, t) => POOLS03[n](t).map(sig))), ...[POOLS.dev, POOLS.devshift, POOLS.test, POOLS.test2].flatMap((P) => [0, 1].flatMap((t) => P(t).map(sig)))]);
  for (let t = 0; t < 8; t++) for (const p of POOLS03.test3(t)) assert.ok(!other.has(sig(p)), `test3 ${p.id} kommt vor`);
  const fams = new Set([...Array(8)].flatMap((_, t) => POOLS03.test3(t).filter((p) => p.family).map((p) => p.family)));
  const devFams = new Set(['dev03', 'val03', 'robstudy'].flatMap((n) => [...Array(8)].flatMap((_, t) => POOLS03[n](t).filter((p) => p.family).map((p) => p.family))));
  assert.ok(fams.has('spr') && fams.has('mimic') && !devFams.has('spr') && !devFams.has('mimic'));
});
