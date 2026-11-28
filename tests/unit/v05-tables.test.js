// Modul 09 – Mehrtischkern: Grenzen, Stufenfreigabe, Isolation, begrenzte Warteschlangen, Veraltung.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TableManager, HARD_MAX_TABLES } from '../../src/tables/manager.js';

test('V5-T1 Standard: nur Stufe 1 (ein Tisch); zweiter Tisch abgelehnt', () => {
  const m = new TableManager();
  m.open('t1', { layoutId: 'a', source: 'x' });
  assert.throws(() => m.open('t2', { layoutId: 'b', source: 'y' }), { code: 'TABLE_LIMIT' });
});

test('V5-T2 Stufen nur mit lückenloser Freigabe; technische Grenze 4 auch bei höherer Konfiguration', () => {
  assert.equal(new TableManager({ stage: 3, approvedStages: [1, 3] }).limit, 1, 'Stufe 2 fehlt ⇒ bleibt 1');
  assert.equal(new TableManager({ stage: 2, approvedStages: [1, 2] }).limit, 2);
  const m = new TableManager({ stage: 99, approvedStages: [1, 2, 3, 4, 5, 6] });
  assert.equal(m.limit, HARD_MAX_TABLES);
  for (let i = 1; i <= 4; i++) m.open(`t${i}`, { layoutId: `l${i}`, source: i % 2 ? 'Trainer A' : 'Trainer B' });
  assert.throws(() => m.open('t5', { layoutId: 'l5', source: 'x' }), { code: 'TABLE_LIMIT' });
});

test('V5-T3 Fehler und Warteschlangen bleiben je Tisch; keine Vermischung der Zustände', () => {
  let clock = 0;
  const m = new TableManager({ stage: 2, approvedStages: [1, 2], queueMax: 3, staleMs: 1000, now: () => clock });
  m.open('a', { layoutId: 'la', source: 'A' }); m.open('b', { layoutId: 'lb', source: 'B' });
  for (let i = 0; i < 5; i++) m.enqueue('a', i);
  m.enqueue('b', 'boom'); m.enqueue('b', 7);
  m.process((s, x, t) => { if (x === 'boom') throw new Error('Erkennung fehlgeschlagen'); return [...(s || []), `${t.id}:${x}`]; }, 10);
  const [a, b] = m.snapshot();
  assert.deepEqual(a.state, ['a:2', 'a:3', 'a:4']); assert.equal(a.dropped, 2); assert.equal(a.errors, 0);
  assert.deepEqual(b.state, ['b:7']); assert.equal(b.errors, 1);
  clock = 5000;
  assert.ok(m.snapshot().every((t) => t.status === 'veraltet' && t.valid === false), 'veraltete Zustände ungültig');
  m.enqueue('a', 9); clock = 7000; m.process((s, x) => [...s, x]);
  assert.deepEqual(m.snapshot()[0].state, ['a:2', 'a:3', 'a:4'], 'veraltetes Element nicht verarbeitet');
});
