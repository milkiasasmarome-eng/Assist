import { SCHEMA } from '../../src/core/version.js';
// Module D und I – Kennzahlen, Gegnergedächtnis, Speicher.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { scriptHand } from '../helpers.js';
import { extractHand } from '../../src/memory/extract.js';
import { OpponentMemory } from '../../src/memory/memory.js';
import { MemoryBackend } from '../../src/memory/backends/memory.js';
import { SqliteBackend, encodeBody } from '../../src/memory/backends/sqlite.js';
import { IndexedDbBackend } from '../../src/memory/backends/indexeddb.js';
import { generate } from '../../src/sim/generate.js';
import { canonical } from '../../src/core/hash.js';

const P6 = ['p0', 'p1', 'p2', 'p3', 'p4', 'p5']; // Button 0: SB 1, BB 2, UTG 3, HJ 4, CO 5
const statsOf = (h) => Object.fromEntries([...extractHand(h).values()].map((o) => [o.key.split('/')[1], o.stats]));
const expectStats = (actual, player, exp) => {
  for (const [k, v] of Object.entries(exp)) assert.deepEqual(actual[player][k], v, `${player} ${k}`);
};
const absent = (actual, player, keys) => { for (const k of keys) assert.equal(actual[player][k], undefined, `${player} ${k} sollte fehlen`); };

const S1 = () => scriptHand({ players: P6, script: [
  ['fold'], ['raise', 250], ['call'], ['raise', 900], ['fold'], ['fold'], ['fold'], ['call'],
  ['next'], ['check'], ['bet', 600], ['raise', 1800], ['call'],
  ['next'], ['bet', 2500], ['fold'],
], board: ['Kc', '7d', '2h', '9s'] });

test('D1: Szenario 1 – Open, Squeeze/3-Bet, Fold to 3-Bet, C-Bet, Check-Raise, Double Barrel', () => {
  const a = statsOf(S1());
  expectStats(a, 'p3', { vpip: [0, 1], pfr: [0, 1], rfi: [0, 1], openLimp: [0, 1] });
  absent(a, 'p3', ['ats', 'threeBet']);
  expectStats(a, 'p4', { vpip: [1, 1], pfr: [1, 1], rfi: [1, 1], 'rfi@HJ': [1, 1], fourBet: [0, 1], foldTo3Bet: [1, 1] });
  absent(a, 'p4', ['ats']);
  expectStats(a, 'p5', { vpip: [1, 1], pfr: [0, 1], threeBet: [0, 1], fourBet: [0, 1], donkFlop: [0, 1], foldToCbetFlop: [0, 1], checkRaise: [1, 1], checkRaiseFlop: [1, 1], doubleBarrel: [1, 1], af: [2, 0], afq: [2, 2], wtsd: [0, 1] });
  absent(a, 'p5', ['squeeze', 'foldTo3Bet', 'wsd']);
  expectStats(a, 'p0', { vpip: [1, 1], pfr: [1, 1], threeBet: [1, 1], squeeze: [1, 1], cbetFlop: [1, 1], af: [1, 1], afq: [1, 3], wtsd: [0, 1] });
  absent(a, 'p0', ['cbetTurn', 'rfi', 'ats']);
  expectStats(a, 'p1', { vpip: [0, 1], fourBet: [0, 1] });
  expectStats(a, 'p2', { vpip: [0, 1], fourBet: [0, 1] });
  const sz = [...extractHand(S1()).values()].find((o) => o.key === 'test/p0').sizing;
  assert.deepEqual(sz, [{ k: 'pre:3bet', b: '3.5x' }, { k: 'flop:bet', b: '26–40%' }]);
});

test('D1: Szenario 2 – Limp, Overlimp, Iso, Limp-Call/-Fold, C-Bet, Fold to C-Bet, WTSD/W$SD', () => {
  const h = scriptHand({ players: P6, script: [
    ['call'], ['call'], ['raise', 500], ['fold'], ['fold'], ['call'], ['call'], ['fold'],
    ['next'], ['check'], ['check'], ['bet', 700], ['fold'], ['call'],
    ['next'], ['check'], ['check'],
    ['next'], ['bet', 1000], ['call'],
  ], board: ['Kc', '7d', '2h', '9s', '3c'], cards: { 3: 'KhKd', 5: 'AhQh' } });
  const a = statsOf(h);
  expectStats(a, 'p3', { vpip: [1, 1], pfr: [0, 1], rfi: [0, 1], openLimp: [1, 1], limpCall: [1, 1], limpFold: [0, 1], limpRaise: [0, 1], threeBet: [0, 1], donkFlop: [0, 1], foldToCbetFlop: [0, 1], checkRaise: [0, 1], checkRaiseFlop: [0, 1], af: [1, 1], afq: [1, 2], wtsd: [1, 1], wsd: [1, 1] });
  expectStats(a, 'p4', { vpip: [1, 1], overlimp: [1, 1], limpFold: [1, 1], limpCall: [0, 1], limpRaise: [0, 1], threeBet: [0, 1] });
  absent(a, 'p4', ['openLimp', 'rfi']);
  expectStats(a, 'p5', { vpip: [1, 1], pfr: [1, 1], overlimp: [0, 1], cbetFlop: [1, 1], cbetTurn: [0, 1], doubleBarrel: [0, 1], af: [1, 1], afq: [1, 2], wtsd: [1, 1], wsd: [0, 1] });
  absent(a, 'p5', ['rfi', 'ats', 'tripleBarrel']);
  expectStats(a, 'p0', { vpip: [0, 1], threeBet: [0, 1] });
  absent(a, 'p0', ['foldToSteal']);
  expectStats(a, 'p2', { vpip: [1, 1], threeBet: [0, 1], donkFlop: [0, 1], foldToCbetFlop: [1, 1], checkRaise: [0, 1], afq: [0, 1], wtsd: [0, 1] });
});

test('D1: Szenario 3 – Steal, Blind Defense, 4-Bet, Fold to 4-Bet, 5-Bet', () => {
  const h = scriptHand({ players: P6, script: [['fold'], ['fold'], ['fold'], ['raise', 250], ['raise', 900], ['fold'], ['raise', 2200], ['fold']] });
  const a = statsOf(h);
  expectStats(a, 'p0', { rfi: [1, 1], ats: [1, 1], openLimp: [0, 1], fourBet: [1, 1], foldTo3Bet: [0, 1], vpip: [1, 1], pfr: [1, 1] });
  expectStats(a, 'p1', { threeBet: [1, 1], foldToSteal: [0, 1], blindDefense: [1, 1], fiveBet: [0, 1], foldTo4Bet: [1, 1], vpip: [1, 1], pfr: [1, 1] });
  expectStats(a, 'p2', { fourBet: [0, 1], vpip: [0, 1] });
  absent(a, 'p2', ['foldToSteal', 'threeBet']);
  expectStats(a, 'p5', { rfi: [0, 1], ats: [0, 1] });
  expectStats(a, 'p3', { rfi: [0, 1] });
  absent(a, 'p3', ['ats']);
  assert.equal(h.result.collected[0], 2200 - 1300 + 900 + 100 + 1300);
});

test('D1: Szenario 4 – Walk: Big Blind ohne Entscheidung hat keine VPIP-Gelegenheit', () => {
  const h = scriptHand({ players: P6, script: [['fold'], ['fold'], ['fold'], ['fold'], ['fold']] });
  const a = statsOf(h);
  absent(a, 'p2', ['vpip', 'pfr']);
  expectStats(a, 'p1', { vpip: [0, 1], rfi: [0, 1], ats: [0, 1] });
});

test('D1: Szenario 5 – Heads-up, Delayed C-Bet, Check-Raise am Turn, Blind Defense', () => {
  const h = scriptHand({ players: ['a', 'b'], script: [
    ['raise', 250], ['call'],
    ['next'], ['check'], ['check'],
    ['next'], ['check'], ['bet', 300], ['raise', 900], ['call'],
    ['next'], ['bet', 1000], ['fold'],
  ], board: ['Kc', '7d', '2h', '9s', '3c'] });
  const a = statsOf(h);
  expectStats(a, 'a', { rfi: [1, 1], ats: [1, 1], cbetFlop: [0, 1], delayedCbet: [1, 1], af: [1, 1], afq: [1, 3], wtsd: [0, 1] });
  absent(a, 'a', ['doubleBarrel']);
  expectStats(a, 'b', { threeBet: [0, 1], foldToSteal: [0, 1], blindDefense: [1, 1], donkFlop: [0, 1], checkRaise: [1, 1], af: [2, 0], afq: [2, 2], wtsd: [0, 1] });
  absent(a, 'b', ['checkRaiseFlop']);
});

const simHands = (n, seed = 11, extra = {}) => generate({ seed, players: [...Array(8)].map((_, i) => ({ id: `s${i}`, type: ['tag', 'fish', 'lag', 'nit'][i % 4] })), hands: n, ...extra }).hands;

test('D10: Kennzahlen sind mit und ohne Oracle-Feld identisch', async () => {
  const hands = simHands(400);
  const m1 = await OpponentMemory.open(new MemoryBackend());
  const m2 = await OpponentMemory.open(new MemoryBackend());
  await m1.ingest(hands);
  await m2.ingest(hands.map(({ oracle, ...rest }) => rest));
  for (const p of await m1.players()) assert.equal(canonical((await m1.rawProfile(p.key)).stats), canonical((await m2.rawProfile(p.key)).stats));
  // Oracle wird nicht gespeichert
  const raw = await m1.b.getHand(hands[0].id);
  assert.ok(!raw.json.includes('oracle'));
});

test('D5: Dubletten verändern keine Kennzahl; Konflikte (gleiche ID, anderer Inhalt) werden gemeldet', async () => {
  const hands = simHands(200);
  const m = await OpponentMemory.open(new MemoryBackend());
  const r1 = await m.ingest(hands);
  assert.equal(r1.added, 200);
  const before = canonical(await m.b.allProfiles());
  const r2 = await m.ingest(hands.slice(0, 50));
  assert.equal(r2.added, 0);
  assert.equal(r2.duplicates, 50);
  const changed = structuredClone(hands[10]);
  changed.ts += 1;
  const r3 = await m.ingest([changed]);
  assert.equal(r3.conflicts.length, 1);
  assert.equal(canonical(await m.b.allProfiles()), before);
});

test('D3: Gleicher Name aus zwei Quellen ergibt zwei getrennte Profile', async () => {
  const m = await OpponentMemory.open(new MemoryBackend());
  const h1 = scriptHand({ ns: 'pokertrainer', players: ['g1', 'g2'], names: ['Anna', 'Ben'], script: [['raise', 250], ['fold']] });
  const h2 = scriptHand({ ns: 'sim', players: ['g1', 'x2'], names: ['Anna', 'Carl'], script: [['call'], ['check'], ['next'], ['check'], ['check'], ['next'], ['check'], ['check'], ['next'], ['check'], ['check']], board: ['2c', '3d', '4h', '9s', 'Kd'], cards: { 0: 'AhAd', 1: 'QcQd' } });
  await m.ingest([h1, h2]);
  const keys = (await m.players()).map((p) => p.key).sort();
  assert.deepEqual(keys, ['pokertrainer/g1', 'pokertrainer/g2', 'sim/g1', 'sim/x2']);
  assert.equal((await m.profile('pokertrainer/g1')).hands, 1);
  assert.equal((await m.profile('sim/g1')).hands, 1);
});

test('Inkrementelle Profile = Neuberechnung aus Rohdaten, auch bei Lieferung außer der Reihe', async () => {
  const hands = simHands(900, 21);
  const m = await OpponentMemory.open(new MemoryBackend());
  await m.ingest(hands.slice(0, 300));
  await m.ingest(hands.slice(600));
  const r = await m.ingest(hands.slice(300, 600)); // ältere Hände nach neueren
  assert.ok(r.rebuilt.length > 0);
  const v = await m.verify();
  assert.equal(v.ok, true, JSON.stringify(v).slice(0, 300));
  const m2 = await OpponentMemory.open(new MemoryBackend());
  await m2.ingest(hands);
  for (const p of await m2.players()) assert.equal(canonical((await m.rawProfile(p.key)).stats), canonical((await m2.rawProfile(p.key)).stats));
});

test('D4: SQLite – Profil nach Prozessneustart identisch', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pai-'));
  const file = join(dir, 'db.sqlite');
  try {
    const m = await OpponentMemory.open(new SqliteBackend(file));
    await m.ingest(simHands(300, 5));
    const view = await m.profile('sim/s1');
    await m.close();
    const script = `import { OpponentMemory } from './src/memory/memory.js'; import { SqliteBackend } from './src/memory/backends/sqlite.js';
      const m = await OpponentMemory.open(new SqliteBackend(${JSON.stringify(file)})); process.stdout.write(JSON.stringify(await m.profile('sim/s1'))); await m.close();`;
    const out = execFileSync(process.execPath, ['--no-warnings', '--input-type=module', '-e', script], { cwd: new URL('../..', import.meta.url).pathname, encoding: 'utf8' });
    assert.equal(canonical(JSON.parse(out)), canonical(JSON.parse(JSON.stringify(view))));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('D4: IndexedDB – Profil nach Schließen und erneutem Öffnen identisch', async () => {
  const factory = new IDBFactory();
  const m = await OpponentMemory.open(new IndexedDbBackend('pai-test', factory, IDBKeyRange));
  await m.ingest(simHands(150, 6));
  const before = canonical(await m.profile('sim/s2'));
  await m.close();
  const m2 = await OpponentMemory.open(new IndexedDbBackend('pai-test', factory, IDBKeyRange));
  assert.equal(canonical(await m2.profile('sim/s2')), before);
  assert.equal((await m2.verify()).ok, true);
  await m2.close();
});

test('D6: Manipulierte Rohdaten werden erkannt', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pai-'));
  try {
    const b = new SqliteBackend(join(dir, 'db.sqlite'));
    const m = await OpponentMemory.open(b);
    const hands = simHands(100, 8);
    await m.ingest(hands);
    assert.equal((await m.verify()).ok, true);
    const victim = hands.find((h) => h.result.showdown).id;
    const row = await b.getHand(victim);
    // 0.3.0: physisches Layout 2 (komprimierte Spalte body); Manipulation über den Kodierer des Speichers
    b.db.prepare('UPDATE hands SET body = ? WHERE id = ?').run(encodeBody(row.json.replace('"showdown":true', '"showdown":false')), victim);
    const v = await m.verify();
    assert.deepEqual(v.hashErrors, [victim]);
    assert.equal(v.ok, false);
    // beschädigte komprimierte Bytes werden ebenfalls als Prüfsummenfehler gemeldet (kein Absturz)
    const other = hands.find((h) => h.id !== victim).id;
    b.db.prepare('UPDATE hands SET body = ? WHERE id = ?').run(Buffer.from([1, 7, 7, 7, 7]), other);
    const v2 = await m.verify();
    assert.ok(v2.hashErrors.includes(other) && v2.hashErrors.includes(victim));
    await m.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('D7: Sicherung und Wiederherstellung – Rundlauf gleich, Manipulation der Sicherung wird abgelehnt', async () => {
  const m = await OpponentMemory.open(new MemoryBackend());
  await m.ingest(simHands(250, 9));
  await m.b.putHypotheses([{ id: 'h1', player: 'sim/s1', text: 'Test' }]);
  const b1 = await m.exportBackup();
  const m2 = await OpponentMemory.open(new MemoryBackend());
  await m2.importBackup(JSON.parse(JSON.stringify(b1)));
  const b2 = await m2.exportBackup();
  assert.equal(b2.checksum, b1.checksum);
  assert.equal(canonical(b2.payload), canonical(b1.payload));
  for (const p of await m.players()) assert.equal(canonical(await m2.profile(p.key)), canonical(await m.profile(p.key)));
  const tampered = JSON.parse(JSON.stringify(b1));
  tampered.payload.hands[3].hand.result.collected[0] += 1;
  await assert.rejects((await OpponentMemory.open(new MemoryBackend())).importBackup(tampered), /Prüfsumme/);
  await assert.rejects(m2.importBackup(b1), /leeren Speicher/);
});

test('D8: Migration – unversionierter Speicher und neue Formatversion mit Sicherung davor', async () => {
  const b = new MemoryBackend();
  const m = await OpponentMemory.open(b);
  await m.ingest(simHands(120, 12));
  const expected = canonical(await m.profile('sim/s3'));
  // Version entfernen und Profile beschädigen ⇒ Version 0
  b.meta.delete('storeVersion');
  b.profiles.clear();
  let backup = null;
  const m2 = await OpponentMemory.open(b, { onBeforeMigration: (x) => { backup = x; } });
  assert.ok(backup && backup.payload.hands.length === 120);
  // 0.3.0: Speicherformat 2 (Migrationen 0 → 1 → 2); Erwartung aus SCHEMA statt fester Zahl (Formatwechsel dokumentiert)
  assert.equal(await b.getMeta('storeVersion'), SCHEMA.store);
  assert.equal(canonical(await m2.profile('sim/s3')), expected);
  // Zusätzliche (Test-)Migration store → store+1 läuft genau einmal
  let ran = 0;
  const mig = [{ from: SCHEMA.store, to: SCHEMA.store + 1, up: async () => { ran++; } }];
  await OpponentMemory.open(b, { migrations: mig, onBeforeMigration: () => {} });
  await OpponentMemory.open(b, { migrations: mig });
  assert.equal(ran, 1);
  assert.equal(await b.getMeta('storeVersion'), SCHEMA.store + 1);
});

test('D9: Gezielte Löschung – keine Spur des Spielers in Profilen, Rohdaten und Hypothesen', async () => {
  const hands = generate({ seed: 13, players: [...Array(6)].map((_, i) => ({ id: `q${i}`, name: `Name${i}x`, type: 'tag' })), hands: 300, fixedTable: ['q0', 'q1', 'q2', 'q3', 'q4', 'q5'] }).hands;
  const m = await OpponentMemory.open(new MemoryBackend());
  await m.ingest(hands);
  await m.b.putHypotheses([{ id: 'x', player: 'sim/q2', text: 'Name2x limpt stark' }]);
  const other = canonical((await m.rawProfile('sim/q4')).stats);
  await m.deletePlayer('sim/q2');
  assert.equal(await m.profile('sim/q2'), null);
  assert.equal((await m.b.hypothesesOf('sim/q2')).length, 0);
  for (const id of await m.b.allHandIds()) {
    const j = (await m.b.getHand(id)).json;
    assert.ok(!j.includes('"q2"') && !j.includes('Name2x'), 'Spur in Rohdaten');
  }
  assert.equal(canonical((await m.rawProfile('sim/q4')).stats), other);
  assert.equal((await m.verify()).ok, true);
  assert.ok(!(await m.players()).some((p) => p.key.includes('deleted-')));
});

test('Absturz mitten im Schreiben: Cache bleibt konsistent, beim nächsten Öffnen wird aus Rohdaten neu berechnet', async () => {
  const b = new MemoryBackend();
  const m = await OpponentMemory.open(b);
  const hands = simHands(200, 31);
  await m.ingest(hands.slice(0, 100));
  const before = canonical(await m.rawProfile('sim/s1'));
  const orig = b.putProfiles.bind(b);
  b.putProfiles = async () => { throw new Error('Stromausfall'); };
  await assert.rejects(m.ingest(hands.slice(100)), /Stromausfall/);
  assert.equal(canonical(await m.rawProfile('sim/s1')), before); // Cache unverändert
  b.putProfiles = orig;
  const m2 = await OpponentMemory.open(b); // Kennzeichen needsRebuild ⇒ Neuberechnung
  assert.equal(await b.getMeta('needsRebuild'), false);
  assert.equal((await m2.verify()).ok, true);
  const ref = await OpponentMemory.open(new MemoryBackend());
  await ref.ingest(hands);
  assert.equal(canonical((await m2.rawProfile('sim/s1')).stats), canonical((await ref.rawProfile('sim/s1')).stats));
});

// ---------------------------------------------------------------------------
// Regressionstests zu den Befunden der unabhängigen Prüfung (docs/QUALITAET.md)
import { readFileSync, existsSync } from 'node:fs';
import { fromPokerTrainerBackup } from '../../src/data/adapters/pokertrainer.js';
import { viewProfile, newProfile } from '../../src/memory/profile.js';

test('Prüfbefund H-2: Bayes-Glättung – n = 0 ergibt den Prior, Wert liegt im Glaubwürdigkeitsintervall', async () => {
  const p = newProfile('x/y', 'x', 'y');
  p.stats.vpip = [0, 1]; p.stats.threeBet = [3, 30];
  const v = viewProfile(p, { vpip: [25, 100], threeBet: [6, 100], rfi: [20, 100] }, { detail: true });
  assert.ok(Math.abs(v.stats.vpip.smoothed - (0 + 0.25 * 10) / (1 + 10)) < 1e-12);
  assert.ok(Math.abs(v.stats.threeBet.smoothed - (3 + 0.06 * 10) / 40) < 1e-12);
  assert.ok(Math.abs(v.stats.rfi.smoothed - 0.2) < 1e-12);
  for (const k of ['vpip', 'threeBet', 'rfi']) assert.ok(v.stats[k].smoothed >= v.stats[k].credible95.lo && v.stats[k].smoothed <= v.stats[k].credible95.hi);
});

test('Prüfbefund M-2: Raise-Gelegenheiten nur, wenn ein Raise erlaubt ist; Turn-C-Bet nur nach gecallter Flop-C-Bet', () => {
  // Heads-up: BTN schiebt alles, BB kann nicht raisen ⇒ keine 3-Bet-Gelegenheit, aber Fold to Steal zählt
  const h = scriptHand({ players: ['a', 'b'], stacks: [1000, 5000], script: [['raise', 1000], ['fold']] });
  const st = Object.fromEntries([...extractHand(h).values()].map((o) => [o.key.split('/')[1], o.stats]));
  assert.equal(st.b.threeBet, undefined);
  assert.deepEqual(st.b.foldToSteal, [1, 1]);
  // C-Bet, Check-Raise, Call, dann Bet am Turn: keine Turn-C-Bet (Aggressor des Flops war der Check-Raiser)
  const h2 = scriptHand({ players: ['a', 'b'], script: [['raise', 250], ['call'], ['next'], ['check'], ['bet', 200], ['raise', 800], ['call'], ['next'], ['check'], ['bet', 1000], ['fold']], board: ['Kc', '7d', '2h', '9s'] });
  const s2 = Object.fromEntries([...extractHand(h2).values()].map((o) => [o.key.split('/')[1], o.stats]));
  assert.deepEqual(s2.a.cbetFlop, [1, 1]);
  assert.equal(s2.a.cbetTurn, undefined);
  assert.equal(s2.b.foldToCbetTurn, undefined);
});

test('Prüfbefund M-3: erneuter Import derselben PokerTrainer-Sicherung ergibt Dubletten, keine Konflikte', async () => {
  const j = JSON.parse(readFileSync(new URL('../fixtures/pokertrainer-sicherung.json', import.meta.url), 'utf8'));
  const m = await OpponentMemory.open(new MemoryBackend());
  assert.equal((await m.ingest(fromPokerTrainerBackup(j, { file: 'a.json', importedAt: 1 }).hands)).added, 15);
  const r = await m.ingest(fromPokerTrainerBackup(j, { file: 'b.json', importedAt: 2 }).hands);
  assert.deepEqual([r.added, r.duplicates, r.conflicts.length], [0, 15, 0]);
});

test('Prüfbefund M-4: nach Schreibfehler heilt der nächste Import im selben Prozess', async () => {
  const b = new MemoryBackend();
  const m = await OpponentMemory.open(b);
  const hands = simHands(120, 41);
  await m.ingest(hands.slice(0, 40));
  const orig = b.putProfiles.bind(b);
  b.putProfiles = async () => { throw new Error('Schreibfehler'); };
  await assert.rejects(m.ingest(hands.slice(40, 80)), /Schreibfehler/);
  b.putProfiles = orig;
  await m.ingest(hands.slice(80));
  const v = await m.verify();
  assert.equal(v.ok, true, JSON.stringify(v).slice(0, 300));
});

test('Prüfbefund M-5: verify erkennt fehlende und in Nebenfeldern manipulierte Profile', async () => {
  const b = new MemoryBackend();
  const m = await OpponentMemory.open(b);
  await m.ingest(simHands(150, 42));
  b.profiles.delete('sim/s1');
  const p = b.profiles.get('sim/s2'); p.net += 12345;
  const v = await m.verify();
  assert.deepEqual(v.missingProfiles, ['sim/s1']);
  assert.deepEqual(v.profileMismatches, ['sim/s2']);
  assert.equal(v.ok, false);
});

test('Prüfbefund M-6/H-3: Löschmodus "remove-hands" und physische Löschung in der SQLite-Datei', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pai-del-'));
  const file = join(dir, 'del.sqlite');
  try {
    const hands = generate({ seed: 43, players: [...Array(4)].map((_, i) => ({ id: `z${i}`, name: `Zielperson${i}x`, type: 'tag' })), hands: 60, tableSize: 4, fixedTable: ['z0', 'z1', 'z2', 'z3'] }).hands;
    const m = await OpponentMemory.open(new SqliteBackend(file));
    await m.ingest(hands);
    await m.deletePlayer('sim/z1');
    await m.close();
    const bytes = readFileSync(file).toString('latin1') + (existsSync(file + '-wal') ? readFileSync(file + '-wal').toString('latin1') : '');
    assert.equal(bytes.includes('Zielperson1x'), false, 'Name im Klartext in der Datei');
    assert.equal(bytes.includes('sim/z1'), false, 'Schlüssel im Klartext in der Datei');
    const m2 = await OpponentMemory.open(new MemoryBackend());
    await m2.ingest(hands);
    const r = await m2.deletePlayer('sim/z2', { mode: 'remove-hands' });
    assert.equal(r.hands, 60);
    assert.equal(await m2.b.countHands(), 0); // z2 saß in jeder Hand
    assert.equal((await m2.verify()).ok, true);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('Prüfbefund M-7/N-4: Sicherung vor Migration ist wiederherstellbar; fehlerhafte Wiederherstellung hinterlässt leeren Speicher', async () => {
  const m = await OpponentMemory.open(new MemoryBackend());
  await m.ingest(simHands(80, 44));
  const raw = await m.exportBackup({ raw: true });
  const m2 = await OpponentMemory.open(new MemoryBackend());
  const r = await m2.importBackup(JSON.parse(JSON.stringify(raw)));
  assert.equal(r.hands, 80);
  assert.equal((await m2.verify()).ok, true);
  for (const p of await m.players()) assert.equal(canonical(await m2.profile(p.key)), canonical(await m.profile(p.key)));
  // Doppelte ID in der Sicherung (Prüfsumme neu berechnet) ⇒ Abbruch vor dem Schreiben, Speicher leer
  const bad = await m.exportBackup();
  bad.payload.hands.push(bad.payload.hands[0]);
  const { sha256 } = await import('../../src/core/hash.js');
  bad.checksum = await sha256(canonical(bad.payload));
  const m3 = await OpponentMemory.open(new MemoryBackend());
  await assert.rejects(m3.importBackup(bad), /doppelt/);
  assert.equal(await m3.b.countHands(), 0);
});

test('Prüfbefund N-3: Spieler-IDs mit reserviertem Präfix werden beim Import abgelehnt', async () => {
  const m = await OpponentMemory.open(new MemoryBackend());
  const h = scriptHand({ players: ['deleted-x', 'bob', 'carl'], script: [['fold'], ['fold']] });
  const r = await m.ingest([h]);
  assert.equal(r.rejected.length, 1);
  assert.match(r.rejected[0].error, /reserviertem Präfix/);
});

test('Prüfbefund N-7: gleiche Zeitstempel – Ingest und Neuberechnung ergeben identische Profile', async () => {
  const hands = simHands(200, 45).map((h) => ({ ...h, ts: Date.UTC(2026, 0, 1) })); // alle gleich
  const m = await OpponentMemory.open(new MemoryBackend());
  await m.ingest([...hands].reverse().slice(0, 100));
  await m.ingest([...hands].reverse().slice(100));
  const v = await m.verify();
  assert.equal(v.ok, true, JSON.stringify(v).slice(0, 300));
});
