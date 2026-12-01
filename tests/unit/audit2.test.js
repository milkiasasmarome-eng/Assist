// Regressionstests zu den Befunden der zweiten unabhängigen Prüfung (docs/AUDIT2.md, Prüfbefunde P2-…).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { OpponentMemory } from '../../src/memory/memory.js';
import { MemoryBackend } from '../../src/memory/backends/memory.js';
import { SqliteBackend } from '../../src/memory/backends/sqlite.js';
import { generate } from '../../src/sim/generate.js';
import { validateHand } from '../../src/data/hand.js';
import { fisherOneSided } from '../../src/math/statistics.js';
import { fisherExact } from '../../src/patterns/miner.js';
import { scriptHand } from '../helpers.js';

const table = (prefix, n = 6) => [...Array(n)].map((_, i) => ({ id: `${prefix}${i}`, type: ['tag', 'fish', 'lag', 'calling', 'nit', 'maniac'][i % 6] }));
const sim = (seed, prefix, hands) => { const p = table(prefix); return generate({ seed, players: p, hands, fixedTable: p.map((x) => x.id) }).hands; };

test('P2-H1a Zwei gleichzeitige Importe in eine Instanz: keine verlorenen Beobachtungen (Speicher und SQLite)', async () => {
  const hands = sim('conc', 'c', 400);
  const dir = mkdtempSync(join(tmpdir(), 'pai-h1-'));
  try {
    for (const b of [new MemoryBackend(), new SqliteBackend(join(dir, 'c.sqlite'))]) {
      const m = await OpponentMemory.open(b);
      const [r1, r2] = await Promise.all([m.ingest(hands.slice(0, 200)), m.ingest(hands.slice(200))]);
      assert.equal(r1.added + r2.added, 400);
      assert.equal((await m.rawProfile('sim/c0')).hands, 400, b.kind);
      assert.equal((await m.verify()).ok, true, b.kind);
      await m.close();
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('P2-H1b Zwei Instanzen auf derselben SQLite-Datei, abwechselnd: dritte Instanz meldet verify().ok', async () => {
  const hands = sim('two', 't', 300);
  const dir = mkdtempSync(join(tmpdir(), 'pai-h1b-'));
  const file = join(dir, 't.sqlite');
  try {
    const m1 = await OpponentMemory.open(new SqliteBackend(file));
    const m2 = await OpponentMemory.open(new SqliteBackend(file));
    await m1.ingest(hands.slice(0, 100));
    await m2.ingest(hands.slice(100, 200));
    await m1.profile('sim/t0');
    await m1.ingest(hands.slice(200));
    const m3 = await OpponentMemory.open(new SqliteBackend(file));
    assert.equal((await m3.rawProfile('sim/t0')).hands, 300);
    assert.equal((await m3.verify()).ok, true);
    for (const m of [m1, m2, m3]) await m.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('P2-H1c Zwei Prozesse importieren gleichzeitig in dieselbe SQLite-Datei', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pai-h1c-'));
  const file = join(dir, 'p.sqlite');
  const script = join(dir, 'w.mjs');
  const root = new URL('../../', import.meta.url).pathname;
  writeFileSync(script, `
    import { OpponentMemory } from '${root}src/memory/memory.js';
    import { SqliteBackend } from '${root}src/memory/backends/sqlite.js';
    import { generate } from '${root}src/sim/generate.js';
    const part = Number(process.argv[2]);
    const p = [...Array(6)].map((_, i) => ({ id: 'q' + i, type: 'tag' }));
    const { hands } = generate({ seed: 'proc', players: p, hands: 300, fixedTable: p.map((x) => x.id) });
    const m = await OpponentMemory.open(new SqliteBackend(${JSON.stringify(file)}));
    for (let i = part; i < 300; i += 40) await m.ingest(hands.slice(i, i + 20));
    await m.close();
  `);
  try {
    // Speicher anlegen, dann zwei Schreiber parallel starten
    const m0 = await OpponentMemory.open(new SqliteBackend(file)); await m0.close();
    const { spawn } = await import('node:child_process');
    const run = (part) => new Promise((res, rej) => { const c = spawn(process.execPath, ['--no-warnings', script, String(part)], { stdio: 'inherit' }); c.on('exit', (code) => (code === 0 ? res() : rej(new Error(`Prozess ${part}: ${code}`)))); });
    await Promise.all([run(0), run(20)]);
    const m = await OpponentMemory.open(new SqliteBackend(file));
    assert.equal(await m.b.countHands(), 300);
    assert.equal((await m.rawProfile('sim/q0')).hands, 300);
    assert.equal((await m.verify()).ok, true);
    await m.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('P2-M1 Auszahlung bei verdeckten Karten: unmögliche Aufteilungen abgelehnt, echter Split mit ungeradem Chip angenommen', () => {
  const board = ['Kc', '7d', '2h', '9s', '3c'];
  const a = scriptHand({ players: ['p0', 'p1'], stacks: [5000, 5000], script: [['raise', 500], ['call'], ['next'], ['check'], ['check'], ['next'], ['check'], ['check'], ['next'], ['check'], ['check']], board, cards: { 0: 'AhAd', 1: 'QhQd' }, show: [] });
  assert.equal(validateHand(a).ok, true);
  const a2 = structuredClone(a); a2.result.collected = { 0: 300, 1: 700 };
  assert.equal(validateHand(a2).ok, false);
  const b = scriptHand({ players: ['A', 'B', 'C', 'D'], stacks: [300, 300, 200, 100], button: 0, script: [['call'], ['raise', 300], ['call'], ['call']], board, cards: { 0: 'AhAd', 1: 'QhQd', 2: 'JhJd', 3: 'ThTd' }, show: [] });
  assert.equal(validateHand(b).ok, true);
  const b2 = structuredClone(b); b2.result.collected = { 0: 0, 1: 0, 2: 500, 3: 400 };
  assert.equal(validateHand(b2).ok, false);
  // Split mit ungeradem Chip, Karten verdeckt: 3 Spieler, Pot 3 × 333 + Blind-Rest
  const c = scriptHand({ players: ['x', 'y', 'z'], stacks: [10000, 10000, 10000], button: 0, sb: 50, bb: 100,
    script: [['raise', 333], ['call'], ['call'], ['next'], ['check'], ['check'], ['check'], ['next'], ['check'], ['check'], ['check'], ['next'], ['check'], ['check'], ['check']],
    board: ['Ah', 'Kh', 'Qh', 'Jh', 'Th'], cards: { 0: '2c2d', 1: '3c3d', 2: '4c4d' }, show: [] });
  assert.equal(validateHand(c).ok, true, 'Royal Flush auf dem Board: dreifacher Split');
  const c2 = structuredClone(c); const t = c2.result.collected; [t[0], t[1]] = [t[1] + 1, t[0] - 1];
  assert.equal(validateHand(c2).ok, false, 'ungerader Chip an den falschen Platz');
});

test('P2-M2 Einseitiger exakter Test: gültig bei ungleichen Gruppen; bei gleichen Gruppen = halber zweiseitiger Wert', () => {
  for (const [k, n, k2, n2] of [[12, 30, 5, 30], [20, 30, 9, 30]]) {
    const two = fisherExact(k, n - k, k2, n2 - k2);
    assert.ok(Math.abs(fisherOneSided(k, n, k2, n2, true) - two / 2) / (two / 2) < 0.6);
  }
  // Gesamtwahrscheinlichkeit: P(X ≥ k) + P(X ≤ k − 1) = 1
  const up = fisherOneSided(10, 30, 20, 90, true), low = fisherOneSided(9, 30, 21, 90, false);
  assert.ok(Math.abs(up + low - 1) < 1e-9);
});

test('P2-M3 Wiederherstellung der Rohsicherung wächst linear', async () => {
  const time = async (n) => {
    const m = await OpponentMemory.open(new MemoryBackend());
    await m.ingest(sim('raw' + n, 'r', n));
    const bk = await m.exportBackup({ raw: true });
    const m2 = await OpponentMemory.open(new MemoryBackend());
    const t0 = performance.now(); await m2.importBackup(bk); return performance.now() - t0;
  };
  const t1 = await time(1000), t2 = await time(2000);
  assert.ok(t2 / t1 < 3, `Verhältnis ${(t2 / t1).toFixed(2)}`);
});

test('P2-M4 Schreibfehler in rebuildPlayer: Zustand heilt beim nächsten Import und nach Neustart', async () => {
  const hands = sim('rbp', 'r', 60);
  const b = new MemoryBackend();
  const m = await OpponentMemory.open(b);
  await m.ingest(hands.slice(10, 50));
  const orig = b.putProfiles.bind(b);
  let calls = 0;
  b.putProfiles = async (l) => { calls++; if (calls === 2) throw new Error('Schreibfehler'); return orig(l); };
  await assert.rejects(() => m.ingest([...hands.slice(0, 1), ...hands.slice(50, 55)]));
  b.putProfiles = orig;
  await m.ingest(hands.slice(55));
  assert.equal((await m.verify()).ok, true);
  const m2 = await OpponentMemory.open(b);
  assert.equal((await m2.verify()).ok, true);
});

test('P2-N6 Fehlgeschlagene Wiederherstellung behält die Speicherversion (keine Scheinmigration)', async () => {
  const m = await OpponentMemory.open(new MemoryBackend());
  const sv = await m.b.getMeta('storeVersion');
  const bad = { format: 'PAI-Backup', version: 1, payload: { hands: [{ hash: 'x', hand: { id: 'kaputt' } }] } };
  const { sha256, canonical } = await import('../../src/core/hash.js');
  bad.checksum = await sha256(canonical(bad.payload));
  await assert.rejects(() => m.importBackup(bad));
  assert.equal(await m.b.getMeta('storeVersion'), sv);
});

test('P2-N4 Unterbrochene Löschung: nach Neustart kein Profil und kein Klarname mehr', async () => {
  const p = [...Array(3)].map((_, i) => ({ id: `q${i}`, name: `Klarname${i}`, type: 'tag' }));
  const { hands } = generate({ seed: 'del', players: p, hands: 50, fixedTable: p.map((x) => x.id) });
  const b = new MemoryBackend();
  const m = await OpponentMemory.open(b);
  await m.ingest(hands);
  const orig = b.replaceHand.bind(b);
  let calls = 0;
  b.replaceHand = async (r) => { if (++calls === 10) throw new Error('Schreibfehler'); return orig(r); };
  await assert.rejects(() => m.deletePlayer('sim/q1'));
  b.replaceHand = orig;
  const m2 = await OpponentMemory.open(b);
  assert.equal(await m2.rawProfile('sim/q1'), null);
  for (const id of await b.allHandIds()) assert.ok(!(await b.getHand(id)).json.includes('Klarname1'));
  assert.equal((await m2.verify()).ok, true);
});

test('P2-N5 Rohsicherung mit aktueller Speicherversion wird ebenfalls geprüft', async () => {
  const h = scriptHand({ players: ['p0', 'p1'], script: [['raise', 250], ['fold']] });
  h.result.collected = { 0: 0, 1: 350 }; // falsche Auszahlung
  const { sha256, canonical } = await import('../../src/core/hash.js');
  const { contentHash } = await import('../../src/memory/memory.js');
  const { SCHEMA } = await import('../../src/core/version.js');
  const payload = { storeVersion: SCHEMA.store, profileVersion: 1, raw: true, hands: [{ id: h.id, ts: h.ts, hash: await contentHash(h), json: canonical(h) }], hypotheses: [] };
  const bk = { format: 'PAI-Backup', version: 1, payload, checksum: await sha256(canonical(payload)) };
  const m = await OpponentMemory.open(new MemoryBackend());
  await assert.rejects(() => m.importBackup(bk), /ungültig/);
});

test('P2-N8 erfc ohne Auslöschung im rechten Rand', async () => {
  const { erfc } = await import('../../src/math/statistics.js');
  const ref = { 5: 1.5374597944280347e-12, 6: 2.1519736712498913e-17, 7: 4.183825607779414e-23 }; // scipy.special.erfc
  for (const [x, v] of Object.entries(ref)) assert.ok(Math.abs(erfc(Number(x)) - v) / v < 1e-7, `erfc(${x}) = ${erfc(Number(x))}`);
  assert.ok(Math.abs(erfc(-1) - (2 - erfc(1))) < 1e-15);
});

test('P2-N10 Reine Board-Straße ist kein Draw des Spielers (Simulator-Bots behalten das alte Verhalten)', async () => {
  const { handFeatures } = await import('../../src/math/board.js');
  assert.equal(handFeatures('AhKd', '5c6d7h8s').straightDraw, 'none');
  assert.equal(handFeatures('AhKd', '5c6d7h8s', { legacyBoardStraights: true }).straightDraw, 'open-ended');
  assert.equal(handFeatures('9h4d', '5c6d7h8s').category >= 4, true); // echte Straße mit Hole Card
});

test('P2-N11 Namen wie constructor und __proto__ werden korrekt gezählt', async () => {
  const m = await OpponentMemory.open(new MemoryBackend());
  const mk = (i) => scriptHand({ players: ['a', 'b', 'c'], names: ['constructor', '__proto__', 'toString'], script: [['fold'], ['fold']], ts: Date.UTC(2026, 10, 1) + i, id: `n${i}` });
  await m.ingest([mk(1), mk(2)]);
  assert.deepEqual({ ...(await m.rawProfile('test/a')).names }, { constructor: 2 });
  assert.equal(Object.getOwnPropertyDescriptor((await m.rawProfile('test/b')).names, '__proto__').value, 2);
  assert.deepEqual({ ...(await m.rawProfile('test/c')).names }, { toString: 2 });
  assert.equal((await m.verify()).ok, true);
});
