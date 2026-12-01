// Arbeitspaket 8 – Massenimport: JSON Lines, Fehlerbehandlung je Zeile, Pseudonymisierung, Kompression, Herkunft.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generate } from '../../src/sim/generate.js';
import { publicView, validateHand } from '../../src/data/hand.js';
import { handsToJsonl, parseHandsJsonl, pseudonymizeHand, gzipText, gunzipText } from '../../src/data/jsonl.js';
import { OpponentMemory } from '../../src/memory/memory.js';
import { MemoryBackend } from '../../src/memory/backends/memory.js';

const P = [...Array(6)].map((_, i) => ({ id: `j${i}`, name: `Name${i}`, type: ['tag', 'fish', 'lag', 'calling', 'nit', 'maniac'][i] }));
const hands = generate({ seed: 'jsonl', players: P, hands: 500, fixedTable: P.map((p) => p.id), muckLoser: true }).hands.map(publicView);

test('I8-1 JSON Lines: Rundreise ohne Verlust, Herkunft ergänzt', () => {
  const text = handsToJsonl(hands, { quelle: 'Simulation' });
  const r = parseHandsJsonl(text, { file: 'sim.jsonl', importedAt: 123 });
  assert.equal(r.errors.length, 0);
  assert.equal(r.hands.length, 500);
  assert.equal(r.header.count, 500);
  for (let i = 0; i < 500; i++) {
    const { source: s1, ...a } = r.hands[i], { source: s0, ...b } = hands[i];
    assert.deepEqual(a, b);
    assert.equal(s1.origin, s0.origin);
    assert.equal(s1.file, 'sim.jsonl');
    assert.equal(s1.importedAt, 123);
  }
});

test('I8-2 Fehlerhafte, unvollständige und fremde Zeilen werden je Zeile gemeldet, gültige trotzdem übernommen', () => {
  const lines = handsToJsonl(hands.slice(0, 5)).trim().split('\n');
  const bad1 = structuredClone(hands[5]); bad1.result.collected[0] += 100;           // Chips nicht erhalten
  const bad2 = structuredClone(hands[6]); delete bad2.actions;                         // unvollständig
  const text = [...lines, '{nicht json', JSON.stringify({ format: 'fremd' }), JSON.stringify(bad1), JSON.stringify(bad2), JSON.stringify(hands[7])].join('\n');
  const r = parseHandsJsonl(text);
  assert.equal(r.hands.length, 6);
  assert.deepEqual(r.errors.map((e) => e.line), [7, 8, 9, 10]);
  assert.match(r.errors[0].error, /JSON/);
  assert.match(r.errors[1].error, /Format/);
  assert.match(r.errors[2].error, /Chips|Auszahlung/);
});

test('I8-3 Pseudonymisierung: stabile Pseudonyme je Salz, keine Namen, gültig und importierbar', async () => {
  const salt = 'ein-geheimes-salz-123';
  const ps = [];
  for (const h of hands.slice(0, 50)) ps.push(await pseudonymizeHand(h, salt, { dropHeroCards: true }));
  const ids = new Set(ps.flatMap((h) => h.seats.map((s) => s.player)));
  assert.equal(ids.size, 6);
  assert.ok(ps.every((h) => h.seats.every((s) => s.name === '' && !/^j\d$/.test(s.player))));
  assert.ok(ps.every((h) => !JSON.stringify(h).includes('Name')));
  for (const h of ps) assert.ok(validateHand(h).ok, validateHand(h).errors.join());
  const other = await pseudonymizeHand(hands[0], 'anderes-salz-456789');
  assert.notEqual(other.seats[0].player, ps[0].seats[0].player);
  await assert.rejects(() => pseudonymizeHand(hands[0], 'kurz'));
  const m = await OpponentMemory.open(new MemoryBackend());
  assert.equal((await m.ingest(ps)).added, 50);
});

test('I8-4 gzip: verlustfreie Rundreise, deutliche Verdichtung', async () => {
  const text = handsToJsonl(hands);
  const gz = await gzipText(text);
  assert.equal(await gunzipText(gz), text);
  assert.ok(text.length / gz.length > 4, `Faktor ${(text.length / gz.length).toFixed(1)}`);
});
