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
import { bridgeHandToPai } from '../../src/data/adapters/pokertrainer.js';
import { MemoryBackend } from '../../src/memory/backends/memory.js';

const fx = JSON.parse(readFileSync(new URL('../fixtures/pt-events.json', import.meta.url)));

test('H1 Alle Entscheidungsereignisse des Trainers werden unabhängig nachgespielt; Pot, Call-Betrag und Raise-Grenzen stimmen überein', () => {
  assert.ok(fx.decisions.length > 100);
  for (const { event, expect } of fx.decisions) {
    const v = fromTrainerDecision(event, 'pokertrainer');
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
    const v = fromTrainerDecision(event, 'pokertrainer');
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
    assert.throws(() => fromTrainerDecision({ ...e, [bad]: 1 }, 'pokertrainer'), /Unzulässiges Feld/);
  }
});

test('H4 Widersprüchliche Ereignisse werden abgelehnt (falscher Platz am Zug, falsche Boardlänge)', () => {
  const e = structuredClone(fx.decisions.find((d) => d.event.street >= 1).event);
  assert.throws(() => fromTrainerDecision({ ...e, heroSeat: (e.heroSeat + 1) % e.seats.length }, 'pokertrainer'), /nicht am Zug/);
  assert.throws(() => fromTrainerDecision({ ...e, board: e.board.slice(0, 2) }, 'pokertrainer'), /Boardlänge/);
});

test('H5 Abgeschlossene Hände: gültiges pai.hand/1, Übernahme ins Gedächtnis, Duplikate erkannt', async () => {
  const mem = await OpponentMemory.open(new MemoryBackend());
  const hands = fx.hands.map((ev) => bridgeHandToPai(ev.record));
  for (const h of hands) { const v = validateHand(h); assert.ok(v.ok, v.errors && v.errors.join('; ')); }
  const r = await mem.ingest(hands);
  assert.equal(r.added, fx.hands.length);
  assert.equal(r.rejected.length, 0);
  const again = await mem.ingest([bridgeHandToPai(fx.hands[0].record)]);
  assert.equal(again.added, 0);
  assert.equal(again.duplicates, 1);
});

test('H6 Eigener Spieler wird als „self“ erkannt und nicht als Gegner geführt; Trainer-Sicherung derselben Hand ist Dublette', async () => {
  const mem = await OpponentMemory.open(new MemoryBackend());
  await mem.ingest(fx.hands.slice(0, 20).map((ev) => bridgeHandToPai(ev.record)));
  const me = (await mem.players()).find((p) => p.key === 'pokertrainer/hero');
  assert.ok(me && me.self === true);
  // Datensatz wie in einer Trainer-Sicherung (zusätzliche Felder, die der Adapter nicht verwendet)
  const r0 = fx.hands[0].record;
  const backupLike = { ...r0, session: 1, seed: 7, training: null, decisions: [], tags: [], heroNet: 0, sawFlop: [], pots: [], seats: r0.seats.map((s) => ({ ...s, hero: s.seat === r0.heroSeat, typ: null })) };
  const r = await mem.ingest([convertHand(backupLike, { app: 'PokerTrainer', file: 'sicherung.json' })]);
  assert.equal(r.duplicates, 1);
  assert.equal(r.conflicts.length, 0);
});

test('H7 Widersprüchliche oder erweiterte Ereignisse werden abgelehnt (Prüfrunde 3, M-5/M-6/N-8)', () => {
  const e = structuredClone(fx.decisions.find((d) => d.event.street >= 1).event);
  const card = (c) => c;
  assert.throws(() => fromTrainerDecision({ ...e, heroCards: card(e.board[0]) + e.heroCards.slice(2) }, 'pokertrainer'), /doppelt/);
  assert.throws(() => fromTrainerDecision({ ...e, heroCards: e.heroCards.slice(0, 2) }, 'pokertrainer'), /zwei eigene Karten/);
  assert.throws(() => fromTrainerDecision({ ...e, seats: e.seats.map((s, i) => (i === 0 ? { ...s, start: 2 ** 53 + 1 } : s)) }, 'pokertrainer'), /Platzangaben/);
  assert.throws(() => fromTrainerDecision({ ...e, seats: e.seats.map((s, i) => (i === 1 ? { ...s, cards: 'AhAd' } : s)) }, 'pokertrainer'), /Unzulässiges Feld in seats/);
  assert.throws(() => fromTrainerDecision({ ...e, actions: e.actions.map((a, i) => (i === 0 ? { ...a, coach: 'Fold' } : a)) }, 'pokertrainer'), /Unzulässiges Feld in actions/);
  const rec = structuredClone(fx.hands[0].record);
  assert.throws(() => bridgeHandToPai({ ...rec, holes: {} }), /Unzulässiges Feld/);
  assert.throws(() => bridgeHandToPai({ ...rec, seats: rec.seats.map((s) => ({ ...s, typ: 'nit' })) }), /Unzulässiges Feld in seats/);
  // aufgedeckte Karten eines gefoldeten Spielers
  const ev = fx.hands.find((x) => x.record.actions.some((a) => a.t === 'fold'));
  const folded = ev.record.actions.find((a) => a.t === 'fold').s;
  const bad = convertHand({ ...ev.record, shown: [...ev.record.shown.filter((x) => x.seat !== folded), { seat: folded, cards: '2c2d' }] }, {});
  assert.equal(validateHand(bad).ok, false);
});
