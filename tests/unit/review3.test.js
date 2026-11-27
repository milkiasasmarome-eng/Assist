import { SCHEMA } from '../../src/core/version.js';
// Regressionstests zur dritten Prüfrunde (System/Sicherheit, ML-Schnittstelle) – siehe docs/PRUEFRUNDE3.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { OpponentMemory } from '../../src/memory/memory.js';
import { MemoryBackend } from '../../src/memory/backends/memory.js';
import { SqliteBackend } from '../../src/memory/backends/sqlite.js';
import { generate } from '../../src/sim/generate.js';
import { canonical, sha256 } from '../../src/core/hash.js';

const P = [...Array(6)].map((_, i) => ({ id: `r${i}`, type: ['tag', 'fish', 'lag', 'calling', 'nit', 'maniac'][i] }));
const hands = generate({ seed: 'review3', players: P, hands: 300, fixedTable: P.map((p) => p.id) }).hands;

test('R3-H1 Rohsicherung einer neueren Speicherversion wird abgelehnt; der Speicher bleibt nutzbar', async () => {
  const src = await OpponentMemory.open(new MemoryBackend());
  await src.ingest(hands.slice(0, 20));
  const bk = await src.exportBackup({ raw: true });
  bk.payload.storeVersion = 99;
  bk.checksum = await sha256(canonical(bk.payload));
  const b = new MemoryBackend();
  const m = await OpponentMemory.open(b);
  await assert.rejects(() => m.importBackup(bk), /neueren Version/);
  const again = await OpponentMemory.open(b); // lässt sich weiter öffnen
  assert.equal((await again.ingest(hands.slice(20, 30))).added, 10);
});

test('R3-M1 SQLite: Fehler am Ende eines Schreibabschnitts ⇒ Rollback und verworfener Cache; Folgeimport bleibt korrekt', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pai-r3m1-'));
  try {
    const b = new SqliteBackend(join(dir, 'x.sqlite'));
    const m = await OpponentMemory.open(b);
    await m.ingest(hands.slice(0, 100));
    const orig = b.setMeta.bind(b);
    let fail = true;
    b.setMeta = async (k, v) => { if (fail && k === 'generation') { fail = false; throw new Error('Schreibfehler am Ende'); } return orig(k, v); };
    await assert.rejects(() => m.ingest(hands.slice(100, 150)));
    b.setMeta = orig;
    assert.equal(await b.countHands(), 100, 'Rollback');
    await m.ingest(hands.slice(100, 200));
    assert.equal((await m.verify()).ok, true);
    await m.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('R3-M2 clearAll unter der Sperre: eine zweite Instanz übernimmt keine gelöschten Hände in Profile', async () => {
  const b = new MemoryBackend();
  const m1 = await OpponentMemory.open(b), m2 = await OpponentMemory.open(b);
  await m1.ingest(hands.slice(0, 50));
  await m2.profile('sim/r0');
  await m1.clearAll();
  await m2.ingest(hands.slice(50, 60));
  assert.equal((await m2.rawProfile('sim/r0')).hands, 10);
  assert.equal((await m2.verify()).ok, true);
  assert.equal(await b.getMeta('storeVersion'), SCHEMA.store); // 0.3.0: Format 2
});

test('R3-N1 Zwei SQLite-Verbindungen im selben Prozess: kein Stillstand, keine verlorenen Aktualisierungen', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pai-r3n1-'));
  try {
    const file = join(dir, 'y.sqlite');
    const m1 = await OpponentMemory.open(new SqliteBackend(file)), m2 = await OpponentMemory.open(new SqliteBackend(file));
    const t0 = Date.now();
    await Promise.all([m1.ingest(hands.slice(0, 150)), m2.ingest(hands.slice(150))]);
    assert.ok(Date.now() - t0 < 10000, `${Date.now() - t0} ms`);
    const m3 = await OpponentMemory.open(new SqliteBackend(file));
    assert.equal((await m3.rawProfile('sim/r0')).hands, 300);
    assert.equal((await m3.verify()).ok, true);
    for (const m of [m1, m2, m3]) await m.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('R3-N4 Große Lieferungen werden in Teilen geschrieben; verify während eines Imports meldet keine Scheinabweichungen', async () => {
  const m = await OpponentMemory.open(new MemoryBackend());
  const [r, v] = await Promise.all([m.ingest(hands), m.verify()]);
  assert.equal(r.added, 300);
  assert.equal(v.ok, true);
});
