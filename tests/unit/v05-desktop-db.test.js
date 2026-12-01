// 0.5.0 – SQLite in der Desktop-Anwendung: Methodenliste und Prüfung (ipc-api), Preload, Proxy gegen echten SqliteBackend über
// eine simulierte Übertragung (ipc-server), Übernahme IndexedDB (fake-indexeddb) → SQLite einschließlich Fehlern und echter
// Prozessabbrüche (SIGKILL), Profil-Zwischenspeicher mit Obergrenze (Ressourcen bei 8 GB).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import vm from 'node:vm';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { OpponentMemory, ProfileCache } from '../../src/memory/memory.js';
import { SqliteBackend } from '../../src/memory/backends/sqlite.js';
import { MemoryBackend } from '../../src/memory/backends/memory.js';
import { IndexedDbBackend } from '../../src/memory/backends/indexeddb.js';
import { IpcProxyBackend, backupText } from '../../src/memory/backends/ipc-proxy.js';
import { createDbService, MIGRATION_BACKUP } from '../../src/memory/backends/ipc-server.js';
import { DB_METHOD_NAMES, checkCall, LIMITS } from '../../src/memory/backends/ipc-api.js';
import { migrateFromIndexedDb, compareValues, compareMemories } from '../../src/memory/idb-migration.js';
import { generate } from '../../src/sim/generate.js';
import { publicView } from '../../src/data/hand.js';
import { canonical, sha256 } from '../../src/core/hash.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const tmp = () => mkdtempSync(join(tmpdir(), 'pai-v05d-'));
const hands = (seed, n, np = 12) => generate({ seed, players: [...Array(np)].map((_, i) => ({ id: `q${i}`, type: ['tag', 'lag', 'fish'][i % 3] })), hands: n, sessionHands: 20, rotate: true, sessionGapMs: 13 * 3600 * 1000 }).hands.map(publicView);
/** Simulierte Übertragung: Werte werden wie über IPC kopiert (structuredClone in beide Richtungen). */
const ipc = (svc, owner = 1) => async (name, args) => structuredClone(await svc.handle(owner, name, structuredClone(args)));
const profilesOf = async (m) => (await m.b.allProfiles()).sort((a, b) => (a.key < b.key ? -1 : 1)).map((p) => canonical(p));

test('V5-D1 Methodenliste: nur zugelassene Namen, exakte Argumentzahl, geprüfte Arten; keine Pfade oder internen Methoden', () => {
  for (const bad of ['constructor', '__proto__', 'toString', 'exec', 'prepare', 'db', '_backupFile', 'close', 'init', 'sizes', 'path', '', null, 7]) {
    assert.throws(() => checkCall(bad, []), /nicht zugelassen/, String(bad));
  }
  assert.throws(() => checkCall('getMeta', []), /1 Argument/);
  assert.throws(() => checkCall('getMeta', ['a', 'b']), /1 Argument/);
  assert.throws(() => checkCall('getMeta', ['../../etc/passwd']), /ungültig/); // Meta-Schlüssel: nur Buchstaben/Ziffern/._-
  assert.throws(() => checkCall('setMeta', ['k', undefined]), /ungültig/);
  assert.throws(() => checkCall('setMeta', ['k', () => 1]), /ungültig/);
  assert.throws(() => checkCall('getLog', [1e9]), /ungültig/);
  assert.throws(() => checkCall('putHands', [[{ id: 'x', ts: 1, hash: 'nicht-hex', json: '{}', players: [] }]]), /ungültig/);
  assert.throws(() => checkCall('putHands', [Array(LIMITS.hands + 1).fill({ id: 'x', ts: 1, hash: 'a'.repeat(64), json: '{}', players: [] })]), /ungültig/);
  assert.throws(() => checkCall('lockEnd', ['kein-token', true]), /ungültig/);
  // Positivkontrollen
  checkCall('getMeta', ['storeVersion']);
  checkCall('putHands', [[{ id: 'x', ts: 1, hash: 'a'.repeat(64), json: '{}', players: ['ns/a'] }]]);
  checkCall('handsPage', [null, 10]); checkCall('handsPage', [[1, 'x'], 10]);
  for (const n of ['exec', 'prepare', 'close', 'init', '_backupFile', 'sizes', 'withWriteLock']) assert.equal(DB_METHOD_NAMES.includes(n), false, n);
});

test('V5-D2 Preload: gleiche Liste wie ipc-api, nur db.call, nur auf der Hauptseite, unbekannte Namen abgewiesen', async () => {
  const src = readFileSync(join(HERE, '../../desktop/preload.cjs'), 'utf8');
  const list = JSON.parse(`[${src.match(/const METHODS = Object\.freeze\(\[([\s\S]*?)\]\);/)[1].replace(/'/g, '"').replace(/,\s*$/, '')}]`);
  assert.deepEqual(list, [...DB_METHOD_NAMES]);
  const run = (href) => {
    const exposed = {}, sent = [];
    const electron = { contextBridge: { exposeInMainWorld: (k, v) => { exposed[k] = v; } }, ipcRenderer: { invoke: (...a) => { sent.push(a); return Promise.resolve({ ok: true, value: null }); }, on: () => {} } };
    vm.runInNewContext(src, { require: (m) => { assert.equal(m, 'electron'); return electron; }, location: { href }, globalThis: { location: { href } }, String, Set, Object, Array, Promise, Error });
    return { exposed, sent };
  };
  const main = run('app://pai/app/index.html');
  assert.deepEqual(Object.keys(main.exposed), ['paiDesktop']);
  // 0.5.1: PokerTH-Handprotokoll lesen; 0.6.0: Betriebsart über den Hauptprozess (modes) und geprüfte Trainer-Ereignisse (live)
  assert.deepEqual(Object.keys(main.exposed.paiDesktop), ['db', 'pokerth', 'modes', 'live']);
  assert.deepEqual(Object.keys(main.exposed.paiDesktop.modes), ['get', 'set', 'onStatus']);
  assert.deepEqual(Object.keys(main.exposed.paiDesktop.live), ['onEvent']);
  assert.deepEqual(Object.keys(main.exposed.paiDesktop.pokerth), ['read']);
  await assert.rejects(main.exposed.paiDesktop.pokerth.read('kein Uint8Array'), /Datei fehlt/);
  await assert.rejects(main.exposed.paiDesktop.pokerth.read(new Uint8Array(64 * 1024 * 1024 + 1)), /zu groß/);
  assert.deepEqual(Object.keys(main.exposed.paiDesktop.db), ['call']);
  await assert.rejects(main.exposed.paiDesktop.db.call('exec', ['DROP TABLE hands']), /nicht zugelassen/);
  await assert.rejects(main.exposed.paiDesktop.db.call('getMeta', 'kein Array'), /Liste/);
  await main.exposed.paiDesktop.db.call('getMeta', ['storeVersion']);
  assert.deepEqual(main.sent, [['pai:db', 'getMeta', ['storeVersion']]]);
  // Offline-Seite (Betriebsart A): keine Datenbank-, PokerTH- oder Live-Brücke, nur Betriebsart und Aufnahme-Meldung (0.6.0)
  const off = run('app://pai/app/offline.html').exposed;
  assert.deepEqual(Object.keys(off.paiDesktop), ['modes', 'recording', 'rec']);
  assert.deepEqual(Object.keys(off.paiDesktop.recording), ['start', 'beat', 'stop']);
  assert.deepEqual(run('app://pai/trainer/trainer.html').exposed, {}, 'andere Seiten ohne Brücke');
});

test('V5-D3 Proxy über simulierte Übertragung = SqliteBackend direkt (Profile zeichengleich), Prüfungen, Löschen, Sicherung', async () => {
  const d = tmp();
  const svc = createDbService({ dir: d });
  const viaProxy = await OpponentMemory.open(new IpcProxyBackend(ipc(svc)));
  const direct = await OpponentMemory.open(new SqliteBackend(join(d, 'direkt.sqlite')));
  const hs = hands('v05-d3', 2600);
  for (const m of [viaProxy, direct]) { await m.ingest(hs.slice(0, 1200)); await m.ingest(hs.slice(1200)); }
  assert.equal(await viaProxy.b.countHands(), 2600);
  assert.deepEqual(await profilesOf(viaProxy), await profilesOf(direct));
  assert.deepEqual(await viaProxy.b.getMeta('population'), await direct.b.getMeta('population'));
  assert.equal(await viaProxy.b.getMeta('gibt-es-nicht'), undefined); // undefined bleibt undefined (nicht null)
  const ids = []; for await (const r of viaProxy.b.iterHands()) ids.push(r.id); // 3 Seiten à 1000
  assert.deepEqual(ids, await direct.b.allHandIds());
  const v = await viaProxy.verify();
  assert.equal(v.ok, true); assert.equal(v.storage.ok, true);
  assert.equal((await viaProxy.verifySample({ every: 3 })).ok, true);
  const k = 'sim/q3';
  assert.deepEqual(await viaProxy.handsOf(k), await direct.handsOf(k));
  const del = await viaProxy.deletePlayer(k);
  assert.equal(del.compacted, true, del.warning || '');
  assert.equal(await viaProxy.rawProfile(k), null);
  assert.equal((await viaProxy.verify()).ok, true);
  // Sicherung und Wiederherstellung über den Proxy (große Liste in Teilen innerhalb eines Schreibabschnitts)
  const bak = await viaProxy.exportBackup();
  const svc2 = createDbService({ dir: tmp() });
  const restored = await OpponentMemory.open(new IpcProxyBackend(ipc(svc2)));
  assert.equal((await restored.importBackup(bak)).hands, 2600);
  assert.equal((await restored.verify()).ok, true);
  // gespeicherte Sicherung: stückweiser Text = JSON.stringify (gleiche Prüfsumme), Datei fest im Verzeichnis
  assert.deepEqual(JSON.parse([...backupText(bak, 7)].join('')), JSON.parse(JSON.stringify(bak)));
  const saved = await viaProxy.b.saveBackup(bak);
  assert.equal(saved.file, join(d, MIGRATION_BACKUP));
  assert.equal((await viaProxy.b.backupFiles()).includes(saved.file), true);
  const forged = structuredClone(bak); forged.payload.hands.pop();
  await assert.rejects(viaProxy.b.saveBackup(forged), /Prüfsumme/);
  // Fehlermeldungen kommen mit Text an, ohne Pfade des Hauptprozesses zu verlangen
  await assert.rejects(restored.importBackup(bak), /leeren Speicher/);
  for (const m of [viaProxy, direct, restored]) await m.close();
  await svc.close(); await svc2.close();
});

test('V5-D4 Schreibabschnitt über die Prozessgrenze: Fehler ⇒ ROLLBACK, Abbruch des Fensters ⇒ ROLLBACK, fremdes Fenster wartet', async () => {
  const svc = createDbService({ dir: tmp() });
  const m = await OpponentMemory.open(new IpcProxyBackend(ipc(svc, 1)));
  const hs = hands('v05-d4', 40);
  await assert.rejects(m._write(async () => { await m.b.putHands([{ id: 'x:1', ts: 1, hash: 'a'.repeat(64), json: '{}', players: ['x/a'] }]); throw new Error('absichtlich'); }), /absichtlich/);
  assert.equal(await m.b.countHands(), 0);
  // Renderer stirbt mitten im Abschnitt: abortOwner rollt zurück, die Datei bleibt im bestätigten Stand
  const raw = ipc(svc, 2);
  const tok = (await raw('lockBegin', [])).value;
  await raw('putHands', [[{ id: 'y:1', ts: 2, hash: 'b'.repeat(64), json: '{}', players: ['y/a'] }]]);
  let waited = false;
  const other = m.b.countHands().then((n) => { waited = true; return n; }); // Fenster 1 wartet auf den Abschnitt von Fenster 2
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(waited, false);
  assert.equal(svc.abortOwner(2), 1);
  assert.equal(await other, 0);
  assert.equal((await raw('lockEnd', [tok, true])).ok, false); // Abschnitt existiert nicht mehr
  await m.ingest(hs);
  assert.equal(await m.b.countHands(), 40);
  assert.equal(svc.openSessions(), 0);
  await m.close(); await svc.close();
});

// ---------------------------------------------------------------- Übernahme IndexedDB → SQLite
async function idbWith(n) {
  const idb = new IDBFactory();
  const m = await OpponentMemory.open(new IndexedDbBackend('pai-memory', idb, IDBKeyRange));
  const hs = hands('v05-mig', n);
  await m.ingest(hs.slice(0, n / 2)); await m.ingest(hs.slice(n / 2));
  await m.b.putHypotheses([{ id: 'h1', player: 'sim/q1', status: 'offen' }]);
  await m.close();
  return idb;
}
const openIdb = (idb) => () => OpponentMemory.open(new IndexedDbBackend('pai-memory', idb, IDBKeyRange));
const migrate = (sql, idb, hook) => migrateFromIndexedDb({ target: sql, state: { get: () => sql.b.migrationState(), set: (v) => sql.b.setMigrationState(v) },
  hasSource: async () => (await idb.databases()).some((x) => x.name === 'pai-memory'), openSource: openIdb(idb), saveBackup: (b) => sql.b.saveBackup(b), hook });
const idbFingerprint = async (idb) => { const m = await openIdb(idb)(); const b = await m.exportBackup(); const p = await profilesOf(m); await m.close(); return [b.checksum, await sha256(p.join('\n'))]; };

test('V5-D5 Übernahme: Sicherung, Import, Prüfung beider Seiten, Vergleich; IndexedDB unverändert; zweiter Start ohne Wiederholung', async () => {
  const idb = await idbWith(800);
  const before = await idbFingerprint(idb);
  const d = tmp();
  const svc = createDbService({ dir: d });
  const sql = await OpponentMemory.open(new IpcProxyBackend(ipc(svc)));
  const r = await migrate(sql, idb);
  assert.equal(r.state, 'done', r.error);
  assert.equal(r.report.hands, 800); assert.equal(r.report.hypotheses, 1);
  assert.equal(r.report.verifySource.ok && r.report.verifyTarget.ok, true);
  assert.ok(existsSync(join(d, MIGRATION_BACKUP)));
  const bak = JSON.parse(readFileSync(join(d, MIGRATION_BACKUP), 'utf8'));
  assert.equal(await sha256(canonical(bak.payload)), bak.checksum);
  assert.deepEqual(await idbFingerprint(idb), before); // Rückweg unverändert
  const src = await openIdb(idb)();
  assert.equal((await compareMemories(src, sql)).ok, true);
  await src.close();
  assert.equal((await migrate(sql, idb)).state, 'already');
  await sql.close(); await svc.close();
  // ohne IndexedDB: nichts zu übernehmen, Kennzeichen „none“
  const svc2 = createDbService({ dir: tmp() });
  const empty = await OpponentMemory.open(new IpcProxyBackend(ipc(svc2)));
  assert.equal((await migrate(empty, new IDBFactory())).state, 'none');
  assert.equal((await empty.b.migrationState()).state, 'none');
  await empty.close(); await svc2.close();
});

test('V5-D6 Übernahme: Fehler in jeder Stufe ⇒ IndexedDB bleibt in Gebrauch, kein Kennzeichen; nächster Versuch gelingt und ist gleich', async () => {
  const idb = await idbWith(400);
  const ref = await (async () => { const svc = createDbService({ dir: tmp() }); const s = await OpponentMemory.open(new IpcProxyBackend(ipc(svc))); assert.equal((await migrate(s, idb)).state, 'done'); const p = await profilesOf(s); await s.close(); await svc.close(); return p; })();
  for (const stage of ['opened', 'backup-saved', 'source-verified', 'cleared', 'imported', 'target-verified', 'compared']) {
    const svc = createDbService({ dir: tmp() });
    const sql = await OpponentMemory.open(new IpcProxyBackend(ipc(svc)));
    const r = await migrate(sql, idb, (s) => { if (s === stage) throw new Error(`Test: Fehler in ${s}`); });
    assert.equal(r.state, 'failed', stage);
    assert.match(r.error, /Test: Fehler/);
    assert.ok(r.source && (await r.source.b.countHands()) === 400, `${stage}: IndexedDB-Gedächtnis zum Weiterarbeiten`);
    await r.source.close();
    assert.equal(await sql.b.migrationState(), null, `${stage}: kein Kennzeichen`);
    const again = await migrate(sql, idb);
    assert.equal(again.state, 'done', `${stage}: ${again.error}`);
    assert.deepEqual(await profilesOf(sql), ref, stage);
    await sql.close(); await svc.close();
  }
  // Abweichung zwischen den Seiten (Negativkontrolle): Vergleich erkennt sie, SQLite wird nicht aktiv
  const svc = createDbService({ dir: tmp() });
  const sql = await OpponentMemory.open(new IpcProxyBackend(ipc(svc)));
  const r = await migrate(sql, idb, async (s) => { if (s === 'target-verified') { const p = await sql.b.getProfile('sim/q2'); p.stats.vpip[0] += 1; await sql.b.putProfiles([p]); } });
  assert.equal(r.state, 'failed'); assert.equal(r.stage, 'Vergleich'); assert.match(r.error, /sim\/q2/);
  await r.source.close(); await sql.close(); await svc.close();
});

test('V5-D7 Übernahme: echter Prozessabbruch (SIGKILL) in jeder Stufe und mitten im Import ⇒ nächster Start wiederholt sauber', async () => {
  const child = join(HERE, 'v05-migration-child.mjs');
  const runChild = (dir, env) => new Promise((res) => execFile(process.execPath, ['--no-warnings', child, dir], { env: { ...process.env, ...env }, timeout: 180000 }, (err, stdout) => res({ err, out: stdout })));
  // Stufen mit 400 Händen; mitten in der Schreibtransaktion des Imports (nach dem ersten von zwei Teilen à 1.000) mit 1.100 Händen
  const plan = [...['opened', 'backup-saved', 'source-verified', 'cleared', 'putHands:0', 'imported', 'target-verified', 'compared', 'activated'].map((kill) => ({ kill, n: '400' })), { kill: 'putHands:1', n: '1100' }];
  const refs = {};
  for (const n of ['400', '1100']) { refs[n] = JSON.parse((await runChild(tmp(), { HANDS: n })).out); assert.equal(refs[n].state, 'done', refs[n].error); }
  const rows = [];
  for (let i = 0; i < plan.length; i += 4) {
    rows.push(...await Promise.all(plan.slice(i, i + 4).map(async ({ kill, n }) => {
      const dir = tmp();
      const a = await runChild(dir, { KILL: kill, HANDS: n });
      const killed = !!(a.err && a.err.signal === 'SIGKILL');
      const sf = join(dir, 'pai-gedaechtnis.uebernahme.json');
      const stateAfterKill = existsSync(sf) ? JSON.parse(readFileSync(sf, 'utf8')).state : null;
      const b = JSON.parse((await runChild(dir, { HANDS: n })).out);
      rmSync(dir, { recursive: true, force: true });
      return { kill, n, killed, stateAfterKill, b };
    })));
  }
  for (const { kill, n, killed, stateAfterKill, b } of rows) {
    const ref = refs[n];
    assert.equal(killed, true, `${kill}: Prozess per SIGKILL beendet`);
    assert.equal(stateAfterKill, kill === 'activated' ? 'done' : null, `${kill}: Kennzeichen erst nach vollem Erfolg`);
    assert.equal(b.state, kill === 'activated' ? 'already' : 'done', `${kill}: ${b.error}`);
    assert.equal(b.verifyOk, true, kill);
    assert.equal(b.hands, Number(n), kill);
    assert.equal(b.handsDigest, ref.handsDigest, kill);
    assert.equal(b.profilesDigest, ref.profilesDigest, kill);
    assert.equal(b.hypotheses, 1, kill);
    assert.deepEqual(b.coachSnapshot, { decisions: 3 }, kill);
  }
});

test('V5-D8 Vergleich mit Toleranz (L-76): Ganzzahlen exakt, Gleitkomma relativ ≤ 1e-9, Struktur exakt', () => {
  assert.equal(compareValues({ a: 1, b: [0.1 + 0.2, 3] }, { a: 1, b: [0.3, 3] }).diffs, 0);
  assert.equal(compareValues({ x: 1.0000000001 }, { x: 1 }).diffs, 0);
  assert.equal(compareValues({ x: 1.00001 }, { x: 1 }).diffs, 1);
  assert.equal(compareValues({ n: 3 }, { n: 4 }).diffs, 1); // Zähler nie mit Toleranz
  assert.equal(compareValues({ a: 1 }, { a: 1, b: 2 }).diffs, 1);
  assert.equal(compareValues([1, 2], [1, 2, 3]).diffs, 1);
  assert.equal(compareValues({ s: 'x' }, { s: 'y' }).diffs, 1);
  assert.equal(compareValues({ v: null }, { v: 0 }).diffs, 1);
});

test('V5-R1 Profil-Zwischenspeicher mit Obergrenze: LRU-Verhalten; Ergebnisse gleich wie unbegrenzt (Profile, Population, Prüfung)', async () => {
  const c = new ProfileCache(2);
  c.set('a', 1); c.set('b', 2); c.get('a'); c.set('c', 3);
  assert.deepEqual([...c.keys()], ['a', 'c']);
  const hs = hands('v05-r1', 1500, 30);
  const run = async (cacheLimit) => {
    const m = await OpponentMemory.open(new SqliteBackend(join(tmp(), 'r1.sqlite')), { cacheLimit });
    for (let i = 0; i < hs.length; i += 300) await m.ingest(hs.slice(i, i + 300));
    await m.ingest(hands('v05-r1-spaet', 60, 30).map((h) => ({ ...h, ts: h.ts - 86400000 }))); // Hände außer der Reihe
    assert.ok(m.cache.size <= cacheLimit);
    const out = { profiles: await profilesOf(m), pop: canonical(await m.b.getMeta('population')), ok: (await m.verify()).ok };
    await m.close();
    return out;
  };
  const a = await run(Infinity), b = await run(3);
  assert.equal(a.ok && b.ok, true);
  assert.deepEqual(b, a);
  assert.throws(() => new OpponentMemory(new MemoryBackend(), { cacheLimit: 0 }), /cacheLimit/);
});
