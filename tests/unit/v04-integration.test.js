// Integration 0.4.0 (Arbeitspaket 13): Kompatibilität mit PokerTrainer 2.2/2.3 – Regressionstests ohne Trainer-Code.
// Fixtures erzeugt mit den Werkzeugen des Trainers (Zweig entwicklung-2.3, Commit 3cb136d, PokerTrainer 2.3.0):
// tests/app-sim.js (6 Hände, Seed 22022) → PT.stats.backupExport (Sicherung Version 3) und PT.events.build (Ereignisstrom Schema 1),
// siehe tests/compat/pt-generate.cjs und docs/INTEGRATION_BERICHT_0.4.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fromPokerTrainerBackup } from '../../src/data/adapters/pokertrainer.js';
import { fromPokerTrainerEvents, fnv1aHex, isPokerTrainerEvents } from '../../src/data/adapters/pokertrainer-events.js';
import { decisionEventsFromHand } from '../../src/coach/replay.js';
import { decisionEventsFromTrainerEvents } from '../../src/data/adapters/pokertrainer-events.js';
import { computeDecision } from '../../src/coach/compute.js';

const fx = (n) => JSON.parse(readFileSync(new URL(`../fixtures/${n}`, import.meta.url), 'utf8'));
const BACKUP = fx('pokertrainer-2.3.0-sicherung-v3.json');
const EVENTS = fx('pokertrainer-2.3.0-ereignisse.json');
const rehash = (m) => { m.contentHash = fnv1aHex(JSON.stringify(m.payload)); return m; };
const CORE = ['heroSeat', 'heroCards', 'board', 'street', 'button', 'sb', 'bb', 'seats', 'actions'];
const core = (e) => Object.fromEntries(CORE.map((k) => [k, e[k]]));

test('I1 Sicherung Version 3 aus PokerTrainer 2.3.0: alle Hände, Prüfsumme ok, keine Coach-/Lern-/Seed-Daten übernommen', () => {
  const r = fromPokerTrainerBackup(BACKUP, { file: 'x.json', importedAt: 1 });
  assert.equal(r.meta.version, 3);
  assert.equal(r.meta.app, '2.3.0');
  assert.equal(r.meta.checksum, 'ok');
  assert.equal(r.errors.length, 0);
  assert.equal(r.hands.length, BACKUP.payload.hands.length);
  assert.ok(Array.isArray(BACKUP.payload.learning.pp), 'Fixture enthält das neue Feld learning.pp (2.2+)');
  const s = JSON.stringify(r.hands);
  for (const k of ['"decisions"', '"snap"', '"opps"', '"grade"', '"learning"', '"seed"', '"oracle"', '"pp"']) assert.ok(!s.includes(k), k);
  // fremde Karten nur aus aufgedeckten Blättern
  for (const [i, h] of r.hands.entries()) assert.deepEqual(h.shown.map((x) => x.seat), (BACKUP.payload.hands[i].shown || []).map((x) => x.seat));
});

test('I2 Prüfsumme: Veränderung wird gemeldet (Hände weiter einzeln geprüft); fehlende Prüfsumme; Version 4 abgelehnt; Version 2 lesbar', () => {
  const m = structuredClone(BACKUP); m.payload.settings = { x: 1 };
  assert.equal(fromPokerTrainerBackup(m).meta.checksum, 'abweichend');
  const n = structuredClone(BACKUP); delete n.checksum;
  assert.equal(fromPokerTrainerBackup(n).meta.checksum, 'fehlt');
  assert.throws(() => fromPokerTrainerBackup({ ...BACKUP, version: 4 }), /Nicht unterstützte Version 4/);
  const v2 = fx('pokertrainer-sicherung.json');
  const r2 = fromPokerTrainerBackup(v2);
  assert.equal(r2.meta.version, 2);
  assert.equal(r2.errors.length, 0);
  assert.equal(r2.meta.checksum, 'ok');
});

test('I3 Ereignisstrom 2.3.0: alle vollständigen Entscheidungen, Regel-Engine-Abgleich ohne Abweichung, Ereignis nur aus Positivliste', () => {
  assert.ok(isPokerTrainerEvents(EVENTS));
  const r = decisionEventsFromTrainerEvents(EVENTS);
  const complete = EVENTS.payload.reduce((a, h) => a + h.events.filter((e) => e.complete).length, 0);
  assert.equal(r.errors.length, 0, JSON.stringify(r.errors[0]));
  assert.equal(r.decisions.length, complete);
  assert.equal(r.meta.hashOk, true);
  assert.equal(r.meta.software.version, '2.3.0');
  const KEYS = ['actions', 'bb', 'board', 'button', 'decisionId', 'handId', 'heroCards', 'heroSeat', 'sb', 'seats', 'street', 'type', 'v'].join();
  for (const d of r.decisions) {
    assert.equal(Object.keys(d.event).sort().join(), KEYS);
    for (const s of d.event.seats) assert.deepEqual(Object.keys(s).sort(), ['id', 'name', 'seat', 'start']);
    for (const a of d.event.actions) assert.deepEqual(Object.keys(a).sort(), ['a', 's', 'st', 't']);
  }
});

test('I4 Kanaltrennung: Inhalt des Trainer-Kanals und Trainer-Gegnerwerte haben keinen Einfluss; nichts davon in der Ausgabe', () => {
  const a = decisionEventsFromTrainerEvents(EVENTS);
  const m = structuredClone(EVENTS);
  for (const h of m.payload) for (const e of h.events) {
    if (e.recommendations['pokertrainer-coach']) e.recommendations['pokertrainer-coach'] = { engine: 'pokertrainer-coach', action: { type: 'fold' }, equity: 0 };
    if (e.observed) e.observed.opponents = [{ id: 'g999', stats: {} }];
  }
  const b = decisionEventsFromTrainerEvents(rehash(m));
  assert.deepEqual(b.decisions, a.decisions);
  assert.ok(!/pokertrainer-coach|recommendations|opponents|alternatives|"equity"/.test(JSON.stringify(a.decisions)));
  // PAI-Empfehlung damit ebenfalls unverändert (gleiches Ereignis, gleicher Seed)
  const x = computeDecision(a.decisions[0].event, { ns: 'pokertrainer', samples: 300, now: 1 }), y = computeDecision(b.decisions[0].event, { ns: 'pokertrainer', samples: 300, now: 1 });
  assert.deepEqual(y.result.options.map((o) => o.evBase), x.result.options.map((o) => o.evBase));
  assert.equal(x.result.method, 'model');
});

test('I5 Lecks und Widersprüche werden je Entscheidung mit Grund abgelehnt; Datei-Fehler verwerfen die Datei', () => {
  const base = decisionEventsFromTrainerEvents(EVENTS).decisions.length;
  const one = (f) => {
    const m = structuredClone(EVENTS);
    const h = m.payload.find((x) => x.events.some((e) => e.complete && e.observed.board.length < 5));
    f(h.events.find((e) => e.complete && e.observed.board.length < 5));
    const r = decisionEventsFromTrainerEvents(rehash(m));
    assert.equal(r.decisions.length, base - 1);
    assert.equal(r.errors.length, 1);
    return r.errors[0].error;
  };
  const opp = (e) => e.observed.publicView.players.find((p) => p.seat !== e.observed.heroSeat);
  assert.match(one((e) => { opp(e).cards = [12, 13]; }), /Verdeckte Karten/);
  assert.match(one((e) => { opp(e).hole = 'AsAd'; }), /Unbekanntes Feld bei Platz/);
  assert.match(one((e) => { e.observed.board.push(['2c', '3d', '4h', '5s'].find((c) => !e.observed.board.includes(c) && !e.observed.holeCards.includes(c))); }), /Board/);
  assert.match(one((e) => { e.observed.publicView.actions.push({ st: 0, s: 1, t: 'fold', a: 0 }); }), /Aktionen als bis zur Entscheidung/);
  assert.match(one((e) => { e.recommendations.pai = { engine: 'x' }; }), /Kanal „pai“/);
  assert.match(one((e) => { e.recommendations.fremd = null; }), /Unbekannter Empfehlungskanal/);
  assert.match(one((e) => { e.observed.potTotal += 50; }), /widerspricht der eigenen Regel-Engine/);
  assert.match(one((e) => { e.observed.holeCards = [e.observed.holeCards[0], e.observed.holeCards[0]]; }), /Karten doppelt|widersprüchlich/);
  const o = structuredClone(EVENTS); o.payload[0].events[0].observed.oracle = { holes: {} };
  assert.throws(() => fromPokerTrainerEvents(rehash(o)), /oracle/);
  const c = structuredClone(EVENTS); c.payload[0].events.pop();
  assert.throws(() => fromPokerTrainerEvents(c), /Prüfsumme/);
  assert.throws(() => fromPokerTrainerEvents({ ...EVENTS, schemaVersion: 2 }), /Schema-Version 2/);
  assert.throws(() => fromPokerTrainerEvents({ ...EVENTS, extra: 1 }), /Unbekanntes Feld im Ereignisstrom/);
  assert.throws(() => fromPokerTrainerEvents(BACKUP), /Kein Ereignisstrom/);
  // Spielername „oracle“ ist kein Feld oracle (kein Fehlalarm)
  const p = structuredClone(EVENTS); p.payload[0].events[0].observed.publicView.players[1].name = 'oracle';
  assert.doesNotThrow(() => fromPokerTrainerEvents(rehash(p)));
});

test('I6 Ereignisstrom und Sicherung derselben Hände ergeben dieselben Entscheidungsereignisse (zwei Exportwege)', () => {
  const ev = decisionEventsFromTrainerEvents(EVENTS).decisions;
  const rp = fromPokerTrainerBackup(BACKUP).hands.flatMap((h) => decisionEventsFromHand(h));
  assert.equal(ev.length, rp.length);
  for (const d of ev) {
    const m = rp.filter((x) => isDeepEqualJSON(core(x.event), core(d.event)));
    assert.equal(m.length, 1, d.event.decisionId);
    assert.equal(m[0].actual.t, d.actual.t);
    if (['bet', 'raise'].includes(d.actual.t)) assert.equal(m[0].actual.a, d.actual.a);
  }
});
const isDeepEqualJSON = (a, b) => JSON.stringify(a) === JSON.stringify(b);

test('I7 Unabhängigkeit: PAI-Quellen importieren nur eigene Module und greifen nicht auf die Trainer-Laufzeit zu', () => {
  const root = resolve(new URL('../../src/', import.meta.url).pathname);
  const files = [];
  const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith('.js')) files.push(p); } };
  walk(root);
  for (const f of files) {
    const s = readFileSync(f, 'utf8');
    for (const m of s.matchAll(/(?:import|export)[^'"]*?from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)) {
      const spec = m[1] || m[2];
      if (spec.startsWith('node:')) continue;
      assert.ok(spec.startsWith('.') && resolve(dirname(f), spec).startsWith(root), `${f}: ${spec}`);
    }
    assert.ok(!/globalThis\.PT\b|window\.PT\b|self\.PT\b|assets\/js\/engine|importScripts/.test(s), f);
  }
  assert.equal(typeof globalThis.PT, 'undefined');
});
