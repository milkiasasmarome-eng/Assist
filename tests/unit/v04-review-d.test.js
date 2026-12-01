// Regressionstests zu Prüfbericht D (0.4.0: Gedächtnis, Datenbank, Privatsphäre).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { SqliteBackend } from '../../src/memory/backends/sqlite.js';
import { MemoryBackend } from '../../src/memory/backends/memory.js';
import { OpponentMemory, contentHash } from '../../src/memory/memory.js';
import { generate } from '../../src/sim/generate.js';
import { publicView, knownFieldsOnly } from '../../src/data/hand.js';
import { pseudonymizeHand } from '../../src/data/jsonl.js';
import { canonical, sha256 } from '../../src/core/hash.js';
import { SCHEMA } from '../../src/core/version.js';

const players = [{ id: 'jule', type: 'tag', name: 'Jule Klarname' }, { id: 'berta', type: 'lag' }, { id: 'c', type: 'nit' }];
const HANDS = generate({ seed: 'review-d', players, hands: 20 }).hands.map(publicView);

async function rawBackupWithOracle(storeVersion) {
  const m = await OpponentMemory.open(new MemoryBackend());
  await m.ingest(HANDS);
  const b = await m.exportBackup({ raw: true });
  const h = JSON.parse(b.payload.hands[0].json);
  h.oracle = { 'sim/berta': ['As', 'Kd'] };
  b.payload.hands[0].json = canonical(h);
  b.payload.hands[0].hash = await contentHash(h);
  b.payload.storeVersion = storeVersion;
  b.checksum = await sha256(canonical(b.payload));
  return b;
}

test('V4-D-H1 Rohform-Sicherung mit verdeckten Karten (oracle) wird abgelehnt – aktuelle und ältere Speicherversion; verify meldet oracle', async () => {
  for (const sv of [SCHEMA.store, SCHEMA.store - 1]) {
    const b = await rawBackupWithOracle(sv);
    const m = await OpponentMemory.open(new MemoryBackend());
    await assert.rejects(() => m.importBackup(b), /oracle/, `Speicherversion ${sv}`);
    assert.equal((await m.exportBackup()).payload.hands.length, 0);
  }
  // direkt eingeschleust ⇒ verify nicht ok
  const be = new MemoryBackend();
  const m = await OpponentMemory.open(be);
  await m.ingest(HANDS.slice(0, 3));
  const id = HANDS[0].id; const r = await be.getHand(id); const h = JSON.parse(r.json); h.oracle = { x: ['As', 'Kd'] };
  await be.replaceHand({ id, ts: h.ts, hash: await contentHash(h), json: canonical(h), players: r.players || [] });
  const v = await m.verify();
  assert.equal(v.ok, false);
  assert.ok(v.invalid.some((x) => /oracle/.test(x.error)));
});

test('V4-D-M1 Löschung und Pseudonymisierung entfernen Klarnamen aus Zusatzfeldern und Dateinamen', async () => {
  const withExtras = HANDS.map((h) => ({ ...structuredClone(h), notiz: 'gegen Jule Klarname gespielt', source: { ...h.source, file: 'sitzung-Jule-Klarname.jsonl' } }));
  assert.deepEqual(Object.keys(knownFieldsOnly(withExtras[0])).includes('notiz'), false);
  const p = await pseudonymizeHand(withExtras[0], 'x'.repeat(20));
  assert.doesNotMatch(JSON.stringify(p), /Klarname|jule/);
  const be = new MemoryBackend();
  const m = await OpponentMemory.open(be);
  const r = await m.ingest(withExtras);
  assert.equal(r.added, withExtras.length);
  await m.deletePlayer(`${HANDS[0].source.ns}/jule`);
  for (const id of await be.allHandIds()) assert.doesNotMatch((await be.getHand(id)).json, /Klarname|"jule"/, id);
  assert.equal((await m.verify()).ok, true);
});

test('V4-D-M3 Migration ohne Rückruf: SQLite legt vorher eine Dateisicherung an; nicht flüchtiger Speicher ohne Sicherung verweigert', async () => {
  const d = mkdtempSync(join(tmpdir(), 'pai-mig-'));
  try {
    const f = join(d, 'a.db');
    const m = await OpponentMemory.open(new SqliteBackend(f));
    await m.ingest(HANDS);
    await m.close();
    const db = new DatabaseSync(f); db.prepare("UPDATE meta SET v = ? WHERE k = 'storeVersion'").run(JSON.stringify(SCHEMA.store - 1)); db.close();
    const m2 = await OpponentMemory.open(new SqliteBackend(f));
    assert.ok(readdirSync(d).some((x) => x.includes(`store-v${SCHEMA.store - 1}`) && x.endsWith('.bak')), readdirSync(d).join(','));
    assert.equal((await m2.verify()).ok, true);
    await m2.close();
  } finally { rmSync(d, { recursive: true, force: true }); }
  const be = new MemoryBackend(); be.volatile = false;
  const m = await OpponentMemory.open(be); await m.ingest(HANDS.slice(0, 2));
  await be.setMeta('storeVersion', SCHEMA.store - 1);
  await assert.rejects(() => OpponentMemory.open(be), /ohne Sicherung/);
});
