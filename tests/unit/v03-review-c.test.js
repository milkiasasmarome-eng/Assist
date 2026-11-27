// Regressionstests zu Prüfbericht C (Datenbank, Datensicherheit, Oberfläche, Integration) der Prüfrunde 0.3.0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { SqliteBackend } from '../../src/memory/backends/sqlite.js';
import { MemoryBackend } from '../../src/memory/backends/memory.js';
import { OpponentMemory } from '../../src/memory/memory.js';
import { generate } from '../../src/sim/generate.js';
import { publicView } from '../../src/data/hand.js';
import { fromPokerTrainerBackup } from '../../src/data/adapters/pokertrainer.js';
import { targetedFor, targetedIncremental } from '../../src/patterns/targeted.js';
import { canonical } from '../../src/core/hash.js';
import { readFileSync } from 'node:fs';

const mk = (seed, ids, n = 20, dt = 0) => generate({ seed, players: ids.map((id) => ({ id, type: 'tag' })), hands: n, fixedTable: ids }).hands.map(publicView).map((h) => ({ ...h, ts: h.ts + dt }));
const tmp = () => { const d = mkdtempSync(join(tmpdir(), 'pai-v3c-')); return { d, f: join(d, 'm.db') }; };

test('V3-C1 Spieler-ID-Zwischenspeicher: nach ROLLBACK und neuem Spieler keine geteilten IDs, Löschung trifft nur den Spieler', async () => {
  const { d, f } = tmp();
  const b = new SqliteBackend(f);
  const m = await OpponentMemory.open(b);
  await m.ingest(mk('a', ['p1', 'p2', 'p3', 'p4']));
  const orig = b.putProfiles.bind(b); let once = true;
  b.putProfiles = async (l) => { if (once) { once = false; throw new Error('simulierter Schreibfehler'); } return orig(l); };
  const hA = mk('b', ['p1', 'alice', 'p3', 'p4'], 20, 1e9);
  await assert.rejects(m.ingest(hA), /simulierter/);
  await m.ingest(hA);
  const hB = mk('c', ['p1', 'bob', 'p3', 'p4'], 20, 2e9);
  await m.ingest(hB);
  const pids = b.db.prepare('SELECT pid, key FROM players').all();
  assert.equal(new Set(pids.map((r) => r.pid)).size, pids.length);
  assert.equal((await b.handIdsOf('sim/alice')).length, 20);
  assert.equal((await b.handIdsOf('sim/bob')).length, 20);
  assert.ok((await m.verify()).ok);
  const before = await b.countHands();
  await m.deletePlayer('sim/alice', { mode: 'remove-hands' });
  assert.equal(await b.countHands(), before - 20);
  assert.equal((await m.rawProfile('sim/bob')).hands, 20);
  await m.close(); rmSync(d, { recursive: true, force: true });
});

test('V3-C1b Zwei Instanzen: nach Löschung in A liefert B keine fremden Hände für den gelöschten Spieler', async () => {
  const { d, f } = tmp();
  const A = await OpponentMemory.open(new SqliteBackend(f));
  await A.ingest(mk('x', ['p1', 'p2', 'x'], 10));
  const B = await OpponentMemory.open(new SqliteBackend(f));
  assert.equal((await B.handsOf('sim/x')).length, 10);
  await A.deletePlayer('sim/x', { mode: 'remove-hands' });
  await A.ingest(mk('y', ['p1', 'p2', 'y'], 10, 1e9));
  assert.equal((await B.handsOf('sim/x')).length, 0);
  await A.close(); await B.close(); rmSync(d, { recursive: true, force: true });
});

test('V3-C2 Löschung meldet die Verdichtung ehrlich: offener Leser ⇒ compacted false mit Warnung; ohne Leser true', async () => {
  const { d, f } = tmp();
  const m = await OpponentMemory.open(new SqliteBackend(f));
  await m.ingest(mk('k', ['p1', 'p2', 'klarname'], 30));
  const r0 = await m.deletePlayer('sim/p1');
  assert.equal(r0.compacted, true, r0.warning);
  const reader = new DatabaseSync(f);
  reader.exec('BEGIN'); reader.prepare('SELECT COUNT(*) FROM hands').get(); // offener Lesevorgang
  const r = await m.deletePlayer('sim/klarname');
  reader.exec('COMMIT'); reader.close();
  assert.equal(r.compacted, false);
  assert.match(r.warning, /Verdichtung/);
  const mm = await OpponentMemory.open(new MemoryBackend());
  await mm.ingest(mk('k2', ['p1', 'p2', 'p3'], 5));
  const r2 = await mm.deletePlayer('sim/p3');
  assert.equal(r2.compacted, null);
  await m.close(); rmSync(d, { recursive: true, force: true });
});

test('V3-C7 PokerTrainer-Sicherung: Trainingshände werden nicht übernommen und gezählt', () => {
  const j = JSON.parse(readFileSync(new URL('../fixtures/pokertrainer-sicherung.json', import.meta.url), 'utf8'));
  const n = j.payload.hands.length;
  j.payload.hands[0] = { ...j.payload.hands[0], training: 'preflop-open' };
  const r = fromPokerTrainerBackup(j, { file: 'x.json', importedAt: 1 });
  assert.equal(r.meta.trainingSkipped, 1);
  assert.equal(r.hands.length + r.errors.length, n - 1);
});

test('V3-C9/C10 Beschädigte Hand: handsOf/Sicherung überspringen und melden; verifySample prüft every und meldet Versatz', async () => {
  const { d, f } = tmp();
  const b = new SqliteBackend(f);
  const m = await OpponentMemory.open(b);
  const hs = mk('z', ['p1', 'p2', 'p3'], 30);
  await m.ingest(hs);
  b.db.prepare('UPDATE hands SET body = ? WHERE id = ?').run(Buffer.from([1, 9, 9, 9]), hs[3].id);
  assert.equal((await m.handsOf('sim/p1')).length, 29);
  const bak = await m.exportBackup();
  assert.deepEqual(bak.skippedCorrupt, [hs[3].id]);
  const v = await m.verify();
  assert.ok(!v.ok && v.hashErrors.includes(hs[3].id));
  await assert.rejects(m.verifySample({ every: 0 }), RangeError);
  await assert.rejects(m.verifySample({ every: 'x' }), RangeError);
  const s = await m.verifySample({ every: 1, offset: 0 });
  assert.ok(s.sampled >= 3 && Number.isInteger(s.offset));
  assert.equal(s.ok, false, 'beschädigte Hand ⇒ Stichprobe nicht in Ordnung');
  await m.close(); rmSync(d, { recursive: true, force: true });
});

test('V3-C13 Neueres SQLite-Layout wird nicht geöffnet und nicht herabgestuft', async () => {
  const { d, f } = tmp();
  const m = await OpponentMemory.open(new SqliteBackend(f)); await m.close();
  const db = new DatabaseSync(f); db.exec('PRAGMA user_version = 3'); db.close();
  await assert.rejects(OpponentMemory.open(new SqliteBackend(f)), /neuer als diese Software/);
  const db2 = new DatabaseSync(f); assert.equal(Number(db2.prepare('PRAGMA user_version').get().user_version), 3); db2.close();
  rmSync(d, { recursive: true, force: true });
});

test('V3-C14 remove-hands: keine verwaisten Spieler-Schlüssel', async () => {
  const { d, f } = tmp();
  const m = await OpponentMemory.open(new SqliteBackend(f));
  await m.ingest(mk('a', ['p1', 'p2', 'x'], 10));
  await m.ingest(mk('b', ['x', 'NurMitX', 'p2'], 10, 1e9));
  await m.deletePlayer('sim/x', { mode: 'remove-hands' });
  const keys = m.b.db.prepare('SELECT key FROM players').all().map((r) => r.key);
  assert.ok(!keys.includes('sim/NurMitX') && !keys.includes('sim/x'), keys.join());
  await m.close(); rmSync(d, { recursive: true, force: true });
});

test('V3-C6 Gezielte Muster inkrementell = vollständige Neuberechnung (auch nach verspäteter Hand und Löschung)', async () => {
  const m = await OpponentMemory.open(new MemoryBackend());
  const P = [{ id: 'x', type: 'fish', params: { limpStrong: { prob: 0.85, classes: ['AA', 'KK', 'QQ', 'AKs', 'AKo'] } } }, { id: 'a', type: 'tag' }, { id: 'b', type: 'lag' }, { id: 'c', type: 'calling' }];
  const hs = generate({ seed: 'v3c6', players: P, hands: 3000, fixedTable: P.map((p) => p.id), muckLoser: true }).hands.map(publicView);
  const cache = new Map();
  for (let i = 0; i < 3000; i += 500) { await m.ingest(hs.slice(i, i + 500)); await targetedIncremental(m, 'sim/x', cache); }
  assert.equal(canonical(await targetedIncremental(m, 'sim/x', cache)), canonical(await targetedFor(m, 'sim/x')));
  await m.ingest([{ ...mk('late', ['x', 'a', 'b'], 1)[0], ts: hs[100].ts + 1 }]); // ältere Hand außer der Reihe
  assert.equal(canonical(await targetedIncremental(m, 'sim/x', cache)), canonical(await targetedFor(m, 'sim/x')));
});
