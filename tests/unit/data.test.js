// Modul A – Regeln, Datenformat, Import, Simulator.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HandState, IllegalAction } from '../../src/data/state.js';
import { validateHand } from '../../src/data/hand.js';
import { fromPokerTrainerBackup } from '../../src/data/adapters/pokertrainer.js';
import { generate } from '../../src/sim/generate.js';

const hs = (stacks, button = 0, sb = 1, bb = 2, ante = 0) => {
  const st = new HandState({ seats: stacks.map((s, i) => ({ seat: i, stack: s })), button, sb, bb, ante });
  st.postForced();
  return st;
};

test('A2: Side Pots – drei All-ins mit unterschiedlichen Stacks (handgerechnet)', () => {
  const st = hs([100, 300, 500]); // Platz 0 BTN, 1 SB, 2 BB
  assert.equal(st.toAct, 0);
  st.apply({ type: 'raise', to: 100 });
  st.apply({ type: 'raise', to: 300 });
  st.apply({ type: 'call' });
  assert.equal(st.toAct, null);
  const r = st.settle(new Map([[0, 300], [1, 200], [2, 100]]));
  assert.deepEqual(r.pots.map((p) => [p.amount, p.eligible, p.winners]), [[300, [0, 1, 2], [0]], [400, [1, 2], [1]]]);
  assert.deepEqual(r.collected, { 0: 300, 1: 400, 2: 0 });
  assert.equal(r.returned, null);
});

test('A2: Nicht gecallter Einsatz wird zurückgegeben, Fold-Gewinn ohne Showdown', () => {
  const st = hs([100, 300, 500]);
  st.apply({ type: 'fold' });
  st.apply({ type: 'raise', to: 300 }); // SB all-in
  st.apply({ type: 'fold' });
  const r = st.settle();
  assert.equal(r.showdown, false);
  assert.deepEqual(r.returned, { seat: 1, amount: 298 });
  assert.deepEqual(r.collected, { 0: 0, 1: 302, 2: 0 });
});

test('A2: Split Pot – ungerader Chip an den ersten Gewinner links vom Button', () => {
  const st = hs([50, 50, 50], 2, 1, 2, 1); // Ante 1, Button Platz 2 ⇒ SB Platz 0, BB Platz 1
  st.apply({ type: 'call' }); // Platz 2 (BTN) callt 2
  st.apply({ type: 'call' }); // SB ergänzt
  st.apply({ type: 'check' }); // BB
  // Pot = 3 Antes + 6 = 9; Platz 1 und 2 teilen, Platz 0 verliert
  const r = st.settle(new Map([[0, 1], [1, 5], [2, 5]]));
  assert.equal(r.pots[0].amount, 9);
  assert.deepEqual(r.collected, { 0: 0, 1: 5, 2: 4 });
});

test('A1-Regeln: Mindest-Raise und Re-Raise-Höhe', () => {
  const st = hs([1000, 1000, 1000]);
  let L = st.legal();
  assert.equal(L.minTo, 4); // 2 BB + 2
  st.apply({ type: 'raise', to: 10 }); // Erhöhung 8
  L = st.legal();
  assert.equal(L.minTo, 18);
  assert.throws(() => st.apply({ type: 'raise', to: 17 }), IllegalAction);
  st.apply({ type: 'raise', to: 30 }); // Erhöhung 20
  assert.equal(st.legal().minTo, 50);
});

test('A1-Regeln: Unvollständiger All-in-Raise öffnet das Raisen nicht wieder', () => {
  // 4 Spieler: 0 BTN, 1 SB, 2 BB, 3 CO; CO zuerst
  const st = hs([1000, 1000, 9, 1000]);
  st.apply({ type: 'raise', to: 6 }); // CO, Erhöhung 4
  st.apply({ type: 'call' }); // BTN
  st.apply({ type: 'call' }); // SB
  st.apply({ type: 'raise', to: 9 }); // BB all-in, Erhöhung 3 < 4 ⇒ unvollständig
  const L = st.legal();
  assert.equal(L.seat, 3);
  assert.equal(L.canRaise, false);
  assert.equal(L.toCall, 3);
  assert.throws(() => st.apply({ type: 'raise', to: 20 }), IllegalAction);
});

test('A1-Regeln: Spieler, der noch nicht gehandelt hat, darf nach unvollständigem Raise erhöhen', () => {
  const st = hs([1000, 7, 1000, 1000]); // SB hat nur 7
  st.apply({ type: 'raise', to: 6 }); // CO
  st.apply({ type: 'fold' }); // BTN
  st.apply({ type: 'raise', to: 7 }); // SB all-in, unvollständig
  const L = st.legal();
  assert.equal(L.seat, 2); // BB hat noch nicht freiwillig gehandelt
  assert.equal(L.canRaise, true);
  assert.equal(L.minTo, 11); // 7 + letzte volle Erhöhung 4
});

test('A1-Regeln: Heads-up – Button ist Small Blind, handelt preflop zuerst, postflop zuletzt', () => {
  const st = hs([100, 100], 1);
  assert.equal(st.position.get(1), 'BTN');
  assert.equal(st.actions[0].seat, 1); // Button setzt Small Blind
  assert.equal(st.toAct, 1);
  st.apply({ type: 'call' });
  assert.equal(st.toAct, 0);
  st.apply({ type: 'check' });
  st.nextStreet();
  assert.equal(st.toAct, 0); // BB zuerst
});

test('A1-Regeln: Check bei offenem Einsatz und Call ohne Einsatz werden abgelehnt', () => {
  const st = hs([100, 100, 100]);
  assert.throws(() => st.apply({ type: 'check' }), /Check nicht erlaubt/);
  st.apply({ type: 'call' }); st.apply({ type: 'call' });
  assert.throws(() => st.apply({ type: 'call' }), /Nichts zu callen/);
});

test('A3: PokerTrainer-Sicherung wird vollständig importiert und geprüft', () => {
  const j = JSON.parse(readFileSync(new URL('../fixtures/pokertrainer-sicherung.json', import.meta.url), 'utf8'));
  const r = fromPokerTrainerBackup(j);
  assert.equal(r.errors.length, 0);
  assert.equal(r.hands.length, j.payload.hands.length);
  for (const h of r.hands) {
    assert.ok(h.id.startsWith('pokertrainer:'));
    assert.equal(h.oracle, undefined);
    assert.ok(validateHand(h).ok);
  }
});

test('A4: Beschädigte Daten werden mit Fehlermeldung abgelehnt, nichts wird teilweise übernommen', () => {
  const j = JSON.parse(readFileSync(new URL('../fixtures/pokertrainer-sicherung.json', import.meta.url), 'utf8'));
  const bad = structuredClone(j);
  const ra = bad.payload.hands[0].actions.find((a) => a.t === 'raise');
  ra.a = 99999; ra.add = 99999; // Raise-Betrag manipuliert (über dem Stack)
  bad.payload.hands[1].board = ['Xx'];
  bad.payload.hands[2].won[0] += 50; // Chips aus dem Nichts
  bad.payload.hands[3].seats[0].id = '<script>';
  const r = fromPokerTrainerBackup(bad);
  assert.equal(r.errors.length, 4);
  assert.equal(r.hands.length, j.payload.hands.length - 4);
  assert.throws(() => fromPokerTrainerBackup({ format: 'anders' }), /Keine PokerTrainer-Sicherung/);
  // Fold mit Betrag ist widersprüchlich
  const bad2 = structuredClone(j);
  bad2.payload.hands[0].actions.find((a) => a.t === 'fold').add = 5;
  assert.equal(fromPokerTrainerBackup(bad2).errors.length, 1);
  const v = validateHand({ schema: 'pai.hand/1' });
  assert.equal(v.ok, false);
  // Doppelte Karte
  const { hands } = generate({ seed: 3, players: [{ id: 'a' }, { id: 'b' }], hands: 30, tableSize: 2 });
  const h = structuredClone(hands.find((x) => x.result.showdown));
  h.board[0] = h.shown[0].cards.slice(0, 2);
  assert.match(validateHand(h).errors[0], /doppelte Karte/);
});

test('A1/A5: Simulator – 2.000 Hände ohne Regel- oder Chipfehler, reproduzierbar', () => {
  const types = ['tag', 'nit', 'lag', 'fish', 'maniac', 'calling'];
  const players = [...Array(9)].map((_, i) => ({ id: `p${i}`, type: types[i % 6] }));
  const a = generate({ seed: 77, players, hands: 2000, ante: 10 });
  assert.equal(a.stats.violations, 0);
  assert.equal(a.stats.chipErrors, 0);
  let invalid = 0;
  for (const h of a.hands) if (!validateHand(h).ok) invalid++;
  assert.equal(invalid, 0);
  const b = generate({ seed: 77, players, hands: 2000, ante: 10 });
  assert.equal(JSON.stringify(a.hands), JSON.stringify(b.hands));
  const c = generate({ seed: 78, players, hands: 50 });
  assert.notEqual(JSON.stringify(a.hands.slice(0, 50)), JSON.stringify(c.hands));
});
