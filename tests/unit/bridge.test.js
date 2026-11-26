// Modul H – Ereignis-Schnittstelle PokerTrainer → PAI ("pai-events-v1"): Nachspielen mit der eigenen Regel-Engine,
// Übereinstimmung mit dem Trainer, Ablehnung unzulässiger Felder, Übernahme abgeschlossener Hände ins Gedächtnis.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fromTrainerDecision } from '../../src/strategy/view.js';
import { decide } from '../../src/strategy/engine.js';
import { convertHand } from '../../src/data/adapters/pokertrainer.js';
import { validateHand } from '../../src/data/hand.js';
import { OpponentMemory } from '../../src/memory/memory.js';
import { MemoryBackend } from '../../src/memory/backends/memory.js';

const fx = JSON.parse(readFileSync(new URL('../fixtures/pt-events.json', import.meta.url)));

test('H1 Alle Entscheidungsereignisse des Trainers werden unabhängig nachgespielt; Pot, Call-Betrag und Raise-Grenzen stimmen überein', () => {
  assert.ok(fx.decisions.length > 100);
  for (const { event, expect } of fx.decisions) {
    const v = fromTrainerDecision(event);
    assert.equal(v.hero, event.heroSeat);
    assert.equal(v.legal.pot, expect.pot, event.decisionId);
    assert.equal(v.legal.toCall, expect.toCall, event.decisionId);
    assert.equal(v.legal.canRaise, expect.canRaise, event.decisionId);
    if (expect.canRaise) { assert.equal(v.legal.minTo, expect.minTo, event.decisionId); assert.equal(v.legal.maxTo, expect.maxTo, event.decisionId); }
  }
});

test('H2 Empfehlungen für alle Ereignisse: legal und innerhalb von 2 s', () => {
  let worst = 0;
  for (const { event } of fx.decisions) {
    const v = fromTrainerDecision(event);
    const r = decide(v, { mode: 'robust', samples: 1500, seed: event.decisionId });
    worst = Math.max(worst, r.ms);
    if (r.action.to != null) assert.ok(r.action.to >= v.legal.minTo && r.action.to <= v.legal.maxTo);
    if (r.action.type === 'check') assert.ok(v.legal.canCheck);
    if (r.action.type === 'fold') assert.ok(!v.legal.canCheck);
  }
  assert.ok(worst < 2000, `${worst} ms`);
});

test('H3 Unzulässige Felder (z. B. Gegnerkarten, Coach-Empfehlung) werden abgelehnt', () => {
  const e = structuredClone(fx.decisions[0].event);
  for (const bad of ['oracle', 'holes', 'coach', 'recommendation', 'opps', 'seed']) {
    assert.throws(() => fromTrainerDecision({ ...e, [bad]: 1 }), /Unzulässiges Feld/);
  }
});

test('H4 Widersprüchliche Ereignisse werden abgelehnt (falscher Platz am Zug, falsche Boardlänge)', () => {
  const e = structuredClone(fx.decisions.find((d) => d.event.street >= 1).event);
  assert.throws(() => fromTrainerDecision({ ...e, heroSeat: (e.heroSeat + 1) % e.seats.length }), /nicht am Zug/);
  assert.throws(() => fromTrainerDecision({ ...e, board: e.board.slice(0, 2) }), /Boardlänge/);
});

test('H5 Abgeschlossene Hände: gültiges pai.hand/1, Übernahme ins Gedächtnis, Duplikate erkannt', async () => {
  const mem = await OpponentMemory.open(new MemoryBackend());
  const hands = fx.hands.map((ev) => convertHand(ev.record, { app: 'pokertrainer-bridge' }));
  for (const h of hands) { const v = validateHand(h); assert.ok(v.ok, v.errors && v.errors.join('; ')); }
  const r = await mem.ingest(hands);
  assert.equal(r.added, fx.hands.length);
  assert.equal(r.rejected.length, 0);
  const again = await mem.ingest([convertHand(fx.hands[0].record, { app: 'pokertrainer-bridge' })]);
  assert.equal(again.added, 0);
  assert.equal(again.duplicates, 1);
});
