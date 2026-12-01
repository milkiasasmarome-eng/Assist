// Regressionstests zu den Prüfberichten A, B und C (Prüfrunde 0.3.0, 27.11.2026). Jeder Test bildet das Gegenbeispiel des
// Prüfers nach und prüft das korrigierte Verhalten.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run, view, F, R, C, K, B } from '../review3/strategy-lib.mjs';
import { decide, uncertainty, preflopRole, RERAISE } from '../../src/strategy/engine.js';
import { BASE } from '../../src/strategy/opponent-model.js';
import { activeCalibrator, makeCalibrator } from '../../src/strategy/calibration.js';
import { generate } from '../../src/sim/generate.js';
import { familyPlayer, TiltBot, MimicBot } from '../../src/sim/families.js';
import { extractHand } from '../../src/memory/extract.js';
import { newProfile, applyObservation, relevanceCounts } from '../../src/memory/profile.js';
import { opportunities } from '../../src/patterns/targeted.js';

const HU_FLOP = [F(3), F(4), F(5), R(0, 250), F(1), C(2), K(2, 1)];

test('V3-B1 Ohne Gegnerdaten keine Anpassung: adaptive EVs = Basis-EVs auch mit Kalibrator (v2 und ctx)', () => {
  const cal = activeCalibrator() || { version: 'test', predict: (p, c, w) => (w === 'base' ? p * 0.8 : p * 0.5) };
  const spots = [
    { hero: 0, cards: '7d6d', board: ['Qh', 'Jh', '5c'], actions: HU_FLOP },
    { hero: 0, cards: 'AhKd', board: ['7c', '2d', '9s'], actions: HU_FLOP },
    { hero: 3, cards: 'QsJs', actions: [] },
    { hero: 5, cards: 'AhKd', actions: [R(3, 250), F(4)] },
  ];
  for (const sp of spots) for (const rule of ['v2', 'ctx']) {
    const r = decide(view(sp), { mode: 'robust', robustRule: rule, samples: 1200, seed: 11, foldCalibration: cal });
    assert.equal(r.adaptation.applied, false, `${sp.cards} ${rule}: ${r.adaptation.reason}`);
    for (const o of r.options) if (o.evAdaptive != null) assert.ok(Math.abs(o.evAdaptive - o.evBase) < 1e-9, `${sp.cards} ${o.label}: ${o.evAdaptive} ≠ ${o.evBase}`);
  }
});

test('V3-B1b Kalibrator je Gegner: ohne Profil Basis-Kalibrator, mit Profilparametern adaptiver Kalibrator', () => {
  const seen = [];
  const cal = { version: 't', predict: (p, c, w) => { seen.push(w); return p; } };
  decide(view({ hero: 0, cards: 'AhKd', board: ['7c', '2d', '9s'], actions: HU_FLOP }), { mode: 'robust', samples: 400, seed: 1, foldCalibration: cal });
  assert.ok(seen.length && seen.every((w) => w === 'base'), [...new Set(seen)].join());
  seen.length = 0;
  const raw = newProfile('pokertrainer/p2', 'pokertrainer', 'p2'); raw.hands = 400;
  raw.stats.vpip = [100, 400]; raw.rel.foldToCbetFlop = [0, 0, 30, 40, 400, 1];
  decide(view({ hero: 0, cards: 'AhKd', board: ['7c', '2d', '9s'], actions: HU_FLOP }), { mode: 'robust', samples: 400, seed: 1, foldCalibration: cal, profiles: new Map([['pokertrainer/p2', raw]]) });
  assert.ok(seen.includes('base') && seen.includes('adaptive'), [...new Set(seen)].join());
});

test('V3-B3 Regel ctx passt nicht an, wenn der Vorteil unter beiden Grenzvarianten negativ ist', () => {
  const acts = [F(3), F(4), F(5), R(0, 250), F(1), C(2), K(2, 1), B(0, 330, 1), C(2, 1), K(2, 2)];
  const raw = { hands: 2000, stats: { vpip: [500, 2000], pfr: [300, 2000], foldToCbetTurn: [16, 20] }, recent: { foldToCbetTurn: [16, 20, 2000], vpip: [108, 433, 2000] }, rel: { foldToCbetTurn: [0, 0, 16, 20, 2000, 1] }, lastSeen: null };
  const cal = makeCalibrator({ adopted: true, version: 'id', models: { base: { method: 'logistic', features: ['bias', 'logit'], weights: [0, 1] }, adaptive: { method: 'logistic', features: ['bias', 'logit'], weights: [0, 1] } } });
  for (let seed = 1; seed <= 6; seed++) {
    const r = decide(view({ hero: 0, cards: '9h8h', board: ['Kc', '7d', '2s', '3c'], actions: acts }), { mode: 'robust', robustRule: 'ctx', samples: 1500, seed, foldCalibration: cal, profiles: new Map([['pokertrainer/p2', raw]]) });
    const g = r.adaptation.gains;
    if (g && Math.max(g.lo, g.hi) <= 0) assert.equal(r.adaptation.applied, false, `Seed ${seed}: ${r.adaptation.reason}`);
    if (r.adaptation.applied) assert.ok(r.adaptation.boundsPositive && r.adaptation.pPositive >= r.adaptation.required);
  }
});

test('V3-B4 Preflop-Rollen: kalte Spieler 4-betten selten; P(4-Bet) gegen eine 3-Bet = 1 − (1 − 0,12)(1 − 0,015)³', () => {
  // UTG (3) eröffnet, HJ (4) foldet, Held CO (5) 3-bettet; BTN, SB, BB haben noch nicht gehandelt
  const v = view({ hero: 5, cards: 'AhKd', actions: [R(3, 250), F(4)] });
  assert.equal(preflopRole(v, v.players.find((p) => p.seat === 3)), 'last');
  assert.equal(preflopRole(v, v.players.find((p) => p.seat === 0)), 'cold');
  const r = decide(v, { mode: 'base', samples: 6000, seed: 4 });
  const exp = 1 - (1 - BASE.fourBet) * Math.pow(1 - RERAISE.cold4Bet, 3);
  for (const o of r.options.filter((x) => x.type === 'raise' && !x.label.includes('All-in'))) assert.ok(Math.abs(o.raiseProb - exp) < 0.02, `${o.label}: ${o.raiseProb} statt ≈ ${exp}`);
  // Verteidigung kalter Spieler: wenige Hände (in 0.2.0 ≈ 35 % aller Hände)
  const cold = r.reaction.base.filter((x) => [0, 1, 2].includes(x.seat));
  for (const c of cold) assert.ok(c.fold > 0.93, `Sitz ${c.seat}: Fold ${c.fold}`);
});

test('V3-B5 Mehrweg nach Re-Raise: tiefer Stack hinter dem Raiser gibt einen sicheren Split nicht auf (Royal Flush auf dem Board)', () => {
  const stack = [4000, 10000, 10000, 10000, 10000, 10000];
  const acts = [R(3, 1000), F(4), F(5), C(0), F(1), C(2), K(2, 1), K(3, 1), K(0, 1), K(2, 2), K(3, 2), K(0, 2), K(2, 3), K(3, 3)];
  const r = run({ hero: 0, cards: '2c3d', stack, actions: acts, board: ['Ah', 'Kh', 'Qh', 'Jh', 'Th'] });
  const chk = r.options.find((x) => x.type === 'check').evBase;
  for (const x of r.options) assert.ok(Math.abs(x.evBase - chk) < 1e-9, `${x.label}: ${x.evBase} ≠ ${chk}`);
});

test('V3-B6 Re-Raise nur mit vollständigem Mindest-Raise; V3-B8 kein Re-Raise gegen ein All-in des Helden', () => {
  // BB hat nach dem Call der Bet (5 BB) nur noch 1 Chip ⇒ kann nicht erhöhen
  const stack = [10000, 10000, 250 + 500 + 1, 10000, 10000, 10000];
  const r = run({ hero: 0, cards: 'AhKd', stack, board: ['7c', '2d', '9s'], actions: HU_FLOP }, { extraTo: [500], samples: 2000 });
  const bet = r.options.find((o) => o.to === 500);
  assert.equal(bet.raiseProb, 0, 'kein Re-Raise mit 1 Chip Rest');
  // Held all-in heads-up ⇒ keine Re-Raise-Wahrscheinlichkeit
  const r2 = run({ hero: 0, cards: 'AhKd', stack: [3000, 10000, 10000, 10000, 10000, 10000], board: ['7c', '2d', '9s'], actions: HU_FLOP }, { samples: 2000 });
  for (const o of r2.options.filter((x) => x.label.includes('All-in'))) assert.equal(o.raiseProb, 0, o.label);
});

test('V3-B7 Re-Raiser in Handlungsreihenfolge: nach UTG-Open re-raist zuerst HJ, dann CO, BTN, SB, BB', () => {
  const r = decide(view({ hero: 3, cards: 'AhKd', actions: [] }), { mode: 'base', samples: 8000, seed: 9 });
  const by = Object.fromEntries(r.reaction.base.map((x) => [x.seat, x.raise]));
  const order = [4, 5, 0, 1, 2];
  for (let i = 1; i < order.length; i++) assert.ok(by[order[i - 1]] >= by[order[i]] - 0.004, `${order[i - 1]}: ${by[order[i - 1]]} < ${order[i]}: ${by[order[i]]}`);
  assert.ok(by[4] > by[2] + 0.005);
});

test('V3-B9 Postflop gegen einen eigenen Raise: feste Re-Raise-Anteile (Setzer 0,06), nicht Raise gegen Bet', () => {
  // Flop: BB (2) setzt, Held (0) erhöht ⇒ BB steht einem Raise gegenüber
  const acts = [F(3), F(4), F(5), R(0, 250), F(1), C(2), B(2, 300, 1)];
  const r = run({ hero: 0, cards: 'AhKd', board: ['7c', '2d', '9s'], actions: acts }, { samples: 5000 });
  for (const o of r.options.filter((x) => x.type === 'raise' && !x.label.includes('All-in'))) assert.ok(Math.abs(o.raiseProb - RERAISE.post3Bet) < 0.015, `${o.label}: ${o.raiseProb}`);
});

test('V3-B10 TiltBot: Auslösung genau nach Händen mit Verlust ≥ tiltBB (auch mit Nachkauf), nie nach Gewinnen', () => {
  const tb = new TiltBot({ type: 'tag', tiltType: 'maniac', tiltBB: 25, tiltHands: 3 }, { float: () => 0.5, int: () => 0 });
  tb.handEnd({ net: -80 * 100, bb: 100 }); assert.equal(tb.tilted, true);
  tb.handEnd({ net: 0, bb: 100 }); tb.handEnd({ net: 0, bb: 100 }); tb.handEnd({ net: 0, bb: 100 }); assert.equal(tb.tilted, false);
  tb.handEnd({ net: 210 * 100, bb: 100 }); assert.equal(tb.tilted, false);
  // im Simulator: Anzahl Auslösungen = Hände mit Verlust ≥ 25 BB (aus den Handdaten)
  const fp = familyPlayer('tb', 'tilt', { type: 'tag', tiltType: 'maniac', tiltBB: 25, tiltHands: 10 });
  const players = [fp, { id: 'm1', type: 'maniac' }, { id: 'm2', type: 'lag' }, { id: 'm3', type: 'calling' }];
  const res = generate({ seed: 'v3b10', players, hands: 1500, fixedTable: players.map((p) => p.id) });
  let losses = 0;
  for (const h of res.hands) { const o = [...extractHand(h).values()].find((x) => x.key === 'sim/tb'); if (o && o.net <= -25 * 100) losses++; }
  const inst = fp.agent({ float: () => 0.5, int: () => 0 });
  assert.ok(losses > 5, `zu wenige große Verluste (${losses})`);
  assert.equal(inst.triggers, losses);
});

test('V3-B11 MimicBot passt sich an: aggressiver Tisch ⇒ foldet schwache Hände öfter, blufft seltener', () => {
  const mb = new MimicBot({ type: 'fish', k: 1.5 }, { float: () => 0.99, int: () => 0 });
  const B0 = { ...mb.base.post };
  const v = { ts: 1, seat: 0, street: 0, actions: [], players: [], legal: { canCheck: true, canCall: false, canRaise: false, toCall: 0, pot: 150 } };
  for (let i = 0; i < 12; i++) v.actions.push({ st: 0, seat: 1 + (i % 3), type: 'raise', amount: 300, to: 300 });
  try { mb.act(v); } catch { /* Sicht unvollständig, Anpassung erfolgt vor der Aktion */ }
  assert.ok(mb.agent.p.post.foldWeak > B0.foldWeak && mb.agent.p.post.bluff <= B0.bluff);
});

test('V3-A2 Unsicherheit nach Pause: lange Pause ohne Verhaltensänderung gilt nicht als „verändert“', () => {
  const run1 = (startTs, hands) => generate({ seed: `a2-${startTs}`, players: [{ id: 'x', type: 'nit' }, { id: 'a', type: 'tag' }, { id: 'b', type: 'lag' }], hands, startTs, fixedTable: ['x', 'a', 'b'] }).hands;
  const p = newProfile('sim/x', 'sim', 'x');
  const add = (hs) => { for (const h of hs) for (const o of extractHand(h).values()) if (o.key === 'sim/x') applyObservation(p, o, h); };
  add(run1(Date.UTC(2026, 0, 1), 600));
  add(run1(Date.UTC(2026, 3, 15), 100)); // ≈ 100 Tage Pause, gleiches Verhalten
  const r = relevanceCounts(p.rel.vpip, p.hands);
  assert.ok(r.wPrior < 0.5, 'langer Vorwert-Abschlag');
  assert.notEqual(uncertainty(p).reason, 'nach Pause verändert');
});

test('V3-A4 Gezielte Muster: erzwungener All-in-Call ohne Raise-Möglichkeit ist keine Gelegenheit', () => {
  const hand = {
    id: 't:1', ts: 1767225600000, source: { ns: 't', origin: 'test', handId: '1' }, game: { sb: 50, bb: 100, ante: 0 }, button: 0,
    seats: [{ seat: 0, player: 'v', name: 'v', stack: 10000 }, { seat: 1, player: 'w', name: 'w', stack: 10000 }, { seat: 2, player: 'x', name: 'x', stack: 3000 }],
    actions: [
      { st: 0, seat: 1, type: 'sb', amount: 50, to: 50, allIn: false }, { st: 0, seat: 2, type: 'bb', amount: 100, to: 100, allIn: false },
      { st: 0, seat: 0, type: 'raise', amount: 10000, to: 10000, allIn: true }, { st: 0, seat: 1, type: 'fold', amount: 0, to: 50, allIn: false },
      { st: 0, seat: 2, type: 'call', amount: 2900, to: 3000, allIn: true },
    ], board: ['2c', '7d', '9h', 'Js', '3s'], shown: [{ seat: 0, cards: '8h8d' }, { seat: 2, cards: 'AhAd' }], result: { showdown: true, collected: {}, rake: 0 },
  };
  assert.deepEqual(opportunities(hand, 2), []);
});

test('V3-K1 Kalibratoren (Nachtrag 2): isotone Blöcke mit mindestens 50 Reaktionen; nicht übernommene Modelle werden nicht verwendet', async () => {
  const { default: D } = await import('../../src/strategy/data/fold-calibration.js');
  const cal = activeCalibrator();
  if (!D.adopted) { assert.equal(cal, null); return; }
  for (const [which, m] of Object.entries(D.models)) {
    const parts = m.method === 'isotonic-street' ? [m.all, ...Object.values(m.byStreet)] : m.method === 'isotonic' ? [m] : [];
    for (const p of parts) assert.ok(Math.min(...p.n) >= 50, `${which}: Block mit ${Math.min(...p.n)} Reaktionen`);
  }
  for (const which of ['base', 'adaptive', 'adaptiveMl']) if (!D.models[which]) assert.equal(cal.predict(0.5, { street: 'flop' }, which), null, which);
});
