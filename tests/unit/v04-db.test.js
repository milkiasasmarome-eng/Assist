// Arbeitspaket 9 (0.4.0): Datenbank und Langzeitstabilität – schnelle Regressionstests.
// Langläufer (echte Prozessabbrüche per SIGKILL): tools/db-crash-test.js; Skalierung: tools/scale-test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { SqliteBackend, LAYOUT } from '../../src/memory/backends/sqlite.js';
import { MemoryBackend } from '../../src/memory/backends/memory.js';
import { OpponentMemory, contentHash } from '../../src/memory/memory.js';
import { generate } from '../../src/sim/generate.js';
import { publicView } from '../../src/data/hand.js';
import { canonical, sha256 } from '../../src/core/hash.js';
import { SCHEMA } from '../../src/core/version.js';
import { Rng } from '../../src/core/rng.js';

const mk = (seed, ids, n = 20, dt = 0) => generate({ seed, players: ids.map((id) => ({ id, type: 'tag' })), hands: n, fixedTable: ids }).hands.map(publicView).map((h) => ({ ...h, ts: h.ts + dt }));
const tmp = () => { const d = mkdtempSync(join(tmpdir(), 'pai-v4db-')); return { d, f: join(d, 'm.db') }; };
const pidsOf = (b) => b.db.prepare('SELECT pid, key FROM players ORDER BY pid').all().map((r) => [Number(r.pid), r.key]);

// ---------------------------------------------------------------------------------------------------------------
// C-1 erneut: veralteter Spieler-ID-Zwischenspeicher (ROLLBACK, zweite Instanz, Löschen und Neuanlage, AUTOINCREMENT)
// ---------------------------------------------------------------------------------------------------------------

test('V4-D1 Zweite Instanz: Löschen und Neuanlage desselben Spielers in A ⇒ B liefert die neuen Hände (kein veralteter Spieler-ID-Zwischenspeicher außerhalb der Sperre)', async () => {
  const { d, f } = tmp();
  const A = await OpponentMemory.open(new SqliteBackend(f));
  await A.ingest(mk('x', ['p1', 'p2', 'x'], 10));
  const B = await OpponentMemory.open(new SqliteBackend(f));
  assert.equal((await B.handsOf('sim/x')).length, 10); // füllt einen möglichen Zwischenspeicher in B
  for (const mode of ['pseudonymize', 'remove-hands']) {
    await A.deletePlayer('sim/x', { mode });
    assert.equal((await B.handsOf('sim/x')).length, 0, `${mode}: gelöscht`);
    const neu = mk(`x-${mode}`, ['p1', 'p2', 'x'], 7, mode === 'pseudonymize' ? 1e9 : 2e9);
    await A.ingest(neu);
    const got = (await B.handsOf('sim/x')).map((h) => h.id);
    assert.deepEqual(got, neu.map((h) => h.id), `${mode}: B sieht genau die neu angelegten Hände`);
  }
  assert.ok((await B.verify()).ok);
  await A.close(); await B.close(); rmSync(d, { recursive: true, force: true });
});

test('V4-D2 Zweite Instanz: Profil-Zwischenspeicher von B folgt Löschung und Neuanlage in A (kein gelöschtes Profil mit Klarnamen aus dem Speicher)', async () => {
  const { d, f } = tmp();
  const A = await OpponentMemory.open(new SqliteBackend(f));
  await A.ingest(mk('x', ['p1', 'p2', 'x'], 10));
  const B = await OpponentMemory.open(new SqliteBackend(f));
  assert.equal((await B.rawProfile('sim/x')).hands, 10);
  assert.equal((await B.profile('sim/p1')).hands, 10);
  await A.deletePlayer('sim/x');
  assert.equal(await B.rawProfile('sim/x'), null, 'gelöschtes Profil darf nicht aus dem Zwischenspeicher kommen');
  assert.equal(await B.profile('sim/x'), null);
  await A.ingest(mk('x2', ['p1', 'p2', 'x'], 7, 1e9));
  assert.equal((await B.rawProfile('sim/x')).hands, 7);
  assert.equal((await B.rawProfile('sim/p1')).hands, 17, 'auch andere Profile aktuell');
  // Populationswerte von B entsprechen dem gespeicherten Stand
  assert.equal(canonical(B.population), canonical(await A.b.getMeta('population')));
  await A.close(); await B.close(); rmSync(d, { recursive: true, force: true });
});

/** Erzeugt eine Datei im Zustand des veröffentlichten Entwicklungsstands cae3b43: Layout 2, players ohne AUTOINCREMENT. */
async function oldLayout2(f, hands) {
  const m = await OpponentMemory.open(new SqliteBackend(f));
  if (hands) await m.ingest(hands);
  await m.close();
  const raw = new DatabaseSync(f);
  raw.exec(`BEGIN; CREATE TABLE players_alt (pid INTEGER PRIMARY KEY, key TEXT NOT NULL UNIQUE); INSERT INTO players_alt SELECT pid, key FROM players;
    DROP TABLE players; ALTER TABLE players_alt RENAME TO players; DELETE FROM sqlite_sequence WHERE name = 'players'; COMMIT;`);
  raw.close();
}

test('V4-D3 Layout 2 ohne AUTOINCREMENT (Entwicklungsstand cae3b43): beim Öffnen mit geprüfter Sicherung repariert; danach keine Wiederverwendung freigegebener Spieler-IDs', async () => {
  const { d, f } = tmp();
  await oldLayout2(f, mk('a', ['p1', 'p2', 'p3'], 12));
  const before = new DatabaseSync(f, { readOnly: true });
  const pidsBefore = pidsOf({ db: before });
  assert.doesNotMatch(before.prepare("SELECT sql FROM sqlite_schema WHERE name = 'players'").get().sql, /AUTOINCREMENT/);
  before.close();
  const A = await OpponentMemory.open(new SqliteBackend(f));
  assert.match(A.b.db.prepare("SELECT sql FROM sqlite_schema WHERE name = 'players'").get().sql, /AUTOINCREMENT/, 'Schema repariert');
  assert.deepEqual(pidsOf(A.b), pidsBefore, 'Spieler-IDs unverändert übernommen');
  assert.ok(A.b.repairedPlayersAutoinc && A.b.repairedPlayersAutoinc.backup, 'Reparatur mit Sicherung gemeldet');
  assert.equal(A.b.integrity().ok, true);
  const baks = A.b.backupFiles();
  assert.equal(baks.length, 1, 'genau eine Sicherung vor der Reparatur');
  const bk = new DatabaseSync(baks[0], { readOnly: true });
  assert.equal(Number(bk.prepare('SELECT COUNT(*) AS n FROM hands').get().n), 12, 'Sicherung vollständig');
  assert.doesNotMatch(bk.prepare("SELECT sql FROM sqlite_schema WHERE name = 'players'").get().sql, /AUTOINCREMENT/, 'Sicherung = Zustand vor der Reparatur');
  bk.close();
  assert.ok((await A.verify()).ok);
  // Gegenbeispiel aus V3-C1b mit Spieler-ID-Wiederverwendung: x hat die höchste ID, wird gelöscht, y wird neu angelegt
  await A.ingest(mk('x', ['p1', 'p2', 'x'], 10, 1e9));
  const B = await OpponentMemory.open(new SqliteBackend(f));
  assert.equal((await B.handsOf('sim/x')).length, 10);
  const pidX = pidsOf(A.b).find((r) => r[1] === 'sim/x')[0];
  await A.deletePlayer('sim/x', { mode: 'remove-hands' });
  await A.ingest(mk('y', ['p1', 'p2', 'y'], 5, 2e9));
  const pidY = pidsOf(A.b).find((r) => r[1] === 'sim/y')[0];
  assert.ok(pidY > pidX, `keine Wiederverwendung (x ${pidX}, y ${pidY})`);
  assert.equal((await B.handsOf('sim/x')).length, 0, 'B sieht keine Hände von y unter x');
  await A.close(); await B.close();
  // erneutes Öffnen: keine weitere Sicherung, keine weitere Reparatur
  const C = await OpponentMemory.open(new SqliteBackend(f));
  assert.equal(C.b.backupFiles().length, 1);
  assert.ok(!C.b.repairedPlayersAutoinc);
  await C.close();
  rmSync(d, { recursive: true, force: true });
});

/** Referenz: dieselben Lieferungen in einen Arbeitsspeicher-Speicher; alle Profile kanonisch. */
async function referenceProfiles(deliveries) {
  const r = await OpponentMemory.open(new MemoryBackend());
  for (const d of deliveries) await r.ingest(d);
  return new Map((await r.b.allProfiles()).map((p) => [p.key, canonical(p)]));
}
async function assertSameAsReference(m, deliveries, label) {
  const ref = await referenceProfiles(deliveries);
  const got = new Map((await m.b.allProfiles()).map((p) => [p.key, canonical(p)]));
  assert.deepEqual([...got.keys()].sort(), [...ref.keys()].sort(), `${label}: Profilschlüssel`);
  for (const [k, v] of ref) assert.equal(got.get(k), v, `${label}: Profil ${k}`);
  for (const k of ref.keys()) assert.equal((await m.b.handIdsOf(k)).length, JSON.parse(ref.get(k)).hands, `${label}: Index ${k}`);
}

test('V4-D4 Fehlerinjektion an fünf Stellen eines Schreibabschnitts, dazwischen legt eine zweite Instanz neue Spieler an: eindeutige IDs, Ergebnis = Referenz ohne Fehler', async () => {
  const { d, f } = tmp();
  const bA = new SqliteBackend(f);
  const A = await OpponentMemory.open(bA);
  const B = await OpponentMemory.open(new SqliteBackend(f));
  const ok = [mk('base', ['p1', 'p2', 'p3', 'p4'], 15)];
  await A.ingest(ok[0]);
  // Stellen: mitten in putHands (nach neuen Spielern), putProfiles, Populationswert, Neuberechnung außer der Reihe, Protokoll
  const points = [
    ['putHands', (o) => async (recs) => { await o(recs.slice(0, 3)); throw new Error('Injektion putHands'); }],
    ['putProfiles', () => async () => { throw new Error('Injektion putProfiles'); }],
    ['setMeta', (o) => async (k, v) => { if (k === 'population') throw new Error('Injektion setMeta'); return o(k, v); }],
    ['deleteProfile', null], // Platzhalter: Neuberechnung außer der Reihe (siehe unten)
    ['appendLog', () => async () => { throw new Error('Injektion appendLog'); }],
  ];
  let t = 1e9;
  for (const [name, wrap] of points) {
    const neu = `neu-${name}`;
    let h = mk(`f-${name}`, ['p1', neu, 'p3', 'p4'], 8, t); t += 1e9;
    let restore;
    if (wrap) { const o = bA[name].bind(bA); bA[name] = wrap(o); restore = () => { bA[name] = o; }; }
    else {
      // verspätete Hand für p1 ⇒ _rebuildPlayer; Fehler beim Lesen der Hände während der Neuberechnung
      h = [...h, { ...mk('spaet', ['p1', 'p2', neu, 'p4'], 1)[0], ts: 5 }];
      const o = bA.handIdsOf.bind(bA); bA.handIdsOf = async () => { throw new Error('Injektion Neuberechnung'); }; restore = () => { bA.handIdsOf = o; };
    }
    await assert.rejects(A.ingest(h), /Injektion/, name);
    restore();
    // zweite Instanz legt einen weiteren neuen Spieler an (erhält die nächste freie ID)
    const hb = mk(`b-${name}`, ['p2', `b-${name}`, 'p3', 'p4'], 6, t); t += 1e9;
    await B.ingest(hb); ok.push(hb);
    await A.ingest(h); ok.push(h);
    const pids = pidsOf(bA);
    assert.equal(new Set(pids.map((r) => r[0])).size, pids.length, `${name}: eindeutige IDs`);
    assert.equal((await A.handsOf(`sim/${neu}`)).length, h.filter((x) => x.seats.some((s) => s.player === neu)).length, `${name}: Hände des neuen Spielers`);
    assert.equal((await A.handsOf(`sim/b-${name}`)).length, 6, `${name}: Hände des Spielers aus B`);
  }
  const v = await A.verify();
  assert.ok(v.ok, JSON.stringify({ ...v, hashErrors: v.hashErrors.length }));
  await assertSameAsReference(A, ok, 'nach Fehlerinjektion');
  await A.close(); await B.close(); rmSync(d, { recursive: true, force: true });
});

test('V4-D5 Speicher direkt (ohne Sperre) und zweite Instanz: handIdsOf liest nach Löschen und Neuanlage frisch; ROLLBACK im direkten Schreiben hinterlässt keine IDs', async () => {
  const { d, f } = tmp();
  const b = new SqliteBackend(f); await b.init();
  const A = await OpponentMemory.open(new SqliteBackend(f));
  const h1 = mk('d5', ['p1', 'p2', 'x'], 4);
  await A.ingest(h1);
  assert.equal((await b.handIdsOf('sim/x')).length, 4);
  await A.deletePlayer('sim/x', { mode: 'remove-hands' });
  await A.ingest(mk('d5b', ['p1', 'p2', 'x'], 3, 1e9));
  assert.equal((await b.handIdsOf('sim/x')).length, 3);
  // ROLLBACK in einem direkten Schreibvorgang (_tx): neuer Spieler wird mit zurückgerollt
  const before = pidsOf(b);
  await assert.rejects(b.putHands([{ id: 'sim:kaputt', ts: 1, hash: '00'.repeat(32), json: '{}', players: ['sim/zz'] }, { id: 'sim:kaputt', ts: 'x', hash: 'zz', json: null, players: [] }]));
  assert.deepEqual(pidsOf(b), before);
  assert.equal(b.integrity().ok, true);
  await b.close(); await A.close(); rmSync(d, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------------------------------------------
// Effizienz ohne Qualitätsverlust: gleiche Texte, gleiche Prüfsummen
// ---------------------------------------------------------------------------------------------------------------

function randomValue(rng, depth = 0) {
  const r = rng.int(depth > 3 ? 6 : 10);
  const keys = ['a', 'b', 'source', 'file', '__proto__', 'constructor', 'é', '\u0000', 'Z', '10', '2', ''];
  if (r === 0) return null;
  if (r === 1) return rng.int(2) === 0;
  if (r === 2) return [0, -0, 1.5, -3, 1e21, 2 ** 53, NaN, Infinity][rng.int(8)];
  if (r === 3) return ['', 'x', 'ä ', '\ud800', '"\\', '😀'][rng.int(6)];
  if (r === 4) return undefined;
  if (r === 5) return rng.int(1000);
  if (r < 8) return [...Array(rng.int(4))].map(() => randomValue(rng, depth + 1));
  const o = {};
  for (let i = rng.int(5); i > 0; i--) Object.defineProperty(o, keys[rng.int(keys.length)], { value: randomValue(rng, depth + 1), enumerable: true, writable: true, configurable: true });
  return o;
}

test('V4-E1 canonicalPair: zeichengleich zu canonical(h) und dem Prüfsummentext von contentHash – simulierte Hände, Hände mit Import-Metadaten, Sonderfälle, 3.000 Zufallsobjekte', async () => {
  const { canonicalPair } = await import('../../src/memory/memory.js');
  const strip = (h) => { const { file, importedAt, app, ...src } = (h && h.source) || {}; return canonical({ ...h, source: src }); };
  const hs = generate({ seed: 'e1', players: ['a', 'b', 'c', 'd'].map((id) => ({ id, type: 'lag' })), hands: 200, fixedTable: ['a', 'b', 'c', 'd'] }).hands;
  const cases = [...hs, ...hs.slice(0, 50).map(publicView).map((h, i) => ({ ...h, source: { ...h.source, file: `f${i}.json`, importedAt: i, app: '0.4.0', ...(i % 3 ? { file: undefined } : {}), ...(i % 5 === 0 ? { app: null } : {}) } }))];
  cases.push({ id: 'ohne-source' }, { id: 'n', source: null }, { id: 'arr', source: [1, 2] }, { source: { file: 'x' } }, { source: {}, zz: undefined, a: [undefined, () => 1] });
  const rng = new Rng(20261127);
  for (let i = 0; i < 3000; i++) { const v = randomValue(rng); cases.push(v && typeof v === 'object' && !Array.isArray(v) ? (rng.int(2) ? { ...v, source: randomValue(rng) } : v) : { x: v }); }
  for (const h of cases) {
    const [a, b] = canonicalPair(h);
    assert.equal(a, canonical(h));
    assert.equal(b, strip(h));
  }
  for (const h of hs.slice(0, 60)) assert.equal(await sha256(canonicalPair(publicView(h))[1]), await contentHash(publicView(h)));
});

test('V4-E2 sha256 (Node, synchron) = WebCrypto für Zufallstexte mit Unicode, einzelnen Ersatzzeichen und Länge 0', async () => {
  const { sha256WebCrypto } = await import('../../src/core/hash.js');
  const rng = new Rng(42);
  const alphabet = ['a', 'Z', 'ä', '€', '😀', '\ud800', '\udfff', '\u0000', '"', '\n'];
  const texts = ['', 'abc', 'x'.repeat(100000)];
  for (let i = 0; i < 500; i++) texts.push([...Array(rng.int(200))].map(() => alphabet[rng.int(alphabet.length)]).join(''));
  for (const t of texts) assert.equal(await sha256(t), await sha256WebCrypto(t));
  assert.equal(await sha256('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'); // FIPS 180-2, Anhang B.1
});

test('V4-E3 Gespeicherte Rohdaten nach dem beschleunigten Import: json = canonical(Hand), hash = contentHash(Hand) je Datensatz (unabhängig berechnet)', async () => {
  const { d, f } = tmp();
  const m = await OpponentMemory.open(new SqliteBackend(f));
  const hs = mk('e3', ['p1', 'p2', 'p3', 'p4', 'p5'], 120).map((h, i) => (i % 2 ? { ...h, source: { ...h.source, file: 'import.json', importedAt: 1700000000000 + i } } : h));
  await m.ingest(hs);
  for (const h of hs) {
    const r = await m.b.getHand(h.id);
    const parsed = JSON.parse(r.json);
    assert.equal(r.json, canonical(publicView(h)));
    assert.equal(r.hash, await contentHash(parsed));
    assert.equal(r.hash, await contentHash(publicView(h)));
  }
  await m.close(); rmSync(d, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------------------------------------------
// Migration 0.2.0 → aktuell (echte 0.2.0-Datei, tools/db-fixture-020.js), Sicherung und Wiederherstellung
// ---------------------------------------------------------------------------------------------------------------

const FIXTURE = JSON.parse(gunzipSync(readFileSync(new URL('../fixtures/store-0.2.0-layout1.json.gz', import.meta.url))).toString('utf8'));
function writeDump(f, dump) {
  const db = new DatabaseSync(f);
  for (const s of dump.schema) db.exec(s.sql);
  for (const [t, rows] of Object.entries(dump.tables)) {
    if (!rows.length) continue;
    const cols = Object.keys(rows[0]);
    const st = db.prepare(`INSERT INTO "${t}"(${cols.map((c) => `"${c}"`).join(',')}) VALUES(${cols.map(() => '?').join(',')})`);
    for (const r of rows) st.run(...cols.map((c) => r[c]));
  }
  db.exec(`PRAGMA user_version = ${dump.userVersion}`);
  db.close();
}
const tableRows = (db, t) => db.prepare(`SELECT * FROM "${t}" ORDER BY rowid`).all().map((r) => canonical({ ...r }));

test('V4-M1 Migration eines mit PAI 0.2.0 angelegten Speichers: geprüfte Sicherung davor (Datei und Rohsicherung), Rohdaten bytegleich, Lebenszeit-Kennzahlen gleich, Hypothese erhalten, Profile Format 2, verify ok', async () => {
  const { d, f } = tmp();
  writeDump(f, FIXTURE);
  const old = FIXTURE.tables;
  let cb = null;
  const m = await OpponentMemory.open(new SqliteBackend(f), { onBeforeMigration: (b) => { cb = b; } });
  // Sicherung 1: Datei vor dem Layout-Umbau, zeilengleich mit dem Zustand von 0.2.0
  const baks = m.b.backupFiles();
  assert.deepEqual(baks.map((x) => x.slice(f.length)), ['.layout1.bak']);
  const bk = new DatabaseSync(baks[0], { readOnly: true });
  for (const t of Object.keys(old)) assert.deepEqual(tableRows(bk, t), old[t].map((r) => canonical(r)), `Sicherung: Tabelle ${t}`);
  bk.close();
  // Sicherung 2: Rohsicherung an onBeforeMigration (Speicherformat 1), Prüfsumme gültig
  assert.ok(cb && cb.payload.raw && cb.payload.storeVersion === 1);
  assert.equal(cb.checksum, await sha256(canonical(cb.payload)));
  assert.deepEqual(cb.payload.hands.map((x) => [x.id, x.hash, x.json]), [...old.hands].sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : 1)).map((x) => [x.id, x.hash, x.json]));
  // Zustand danach
  assert.equal(Number(m.b.db.prepare('PRAGMA user_version').get().user_version), LAYOUT);
  assert.equal(await m.b.getMeta('storeVersion'), SCHEMA.store);
  for (const r of old.hands) { const g = await m.b.getHand(r.id); assert.equal(g.json, r.json); assert.equal(g.hash, r.hash); }
  assert.equal(await m.b.countHands(), old.hands.length);
  assert.deepEqual(await m.b.allHypotheses(), old.hypotheses.map((r) => JSON.parse(r.json)));
  const oldProfiles = new Map(old.profiles.map((r) => [r.key, JSON.parse(r.json)]));
  const keys = (await m.players()).map((p) => p.key).sort();
  assert.deepEqual(keys, [...oldProfiles.keys()].sort(), 'gleiche Spieler, gelöschter Spieler bleibt gelöscht');
  for (const [k, op] of oldProfiles) {
    const p = await m.rawProfile(k);
    assert.equal(p.v, 2); assert.ok(p.rel && p.rel.vpip, `${k}: Relevanz-Sicht`);
    assert.equal(p.hands, op.hands);
    for (const s of Object.keys(op.stats)) assert.deepEqual(p.stats[s], op.stats[s], `${k}: Kennzahl ${s}`);
    assert.equal((await m.handsOf(k)).length, op.hands);
  }
  const v = await m.verify();
  assert.ok(v.ok && v.storage.ok, JSON.stringify(v.storage));
  const after = new Map((await m.b.allProfiles()).map((p) => [p.key, canonical(p)]));
  await m.close();
  // erneutes Öffnen: keine weitere Sicherung, keine weitere Migration
  let again = false;
  const m2 = await OpponentMemory.open(new SqliteBackend(f), { onBeforeMigration: () => { again = true; } });
  assert.equal(again, false); assert.equal(m2.b.backupFiles().length, 1);
  await m2.close();
  // Rohsicherung in einen leeren Speicher wiederherstellen ⇒ nach erneutem Öffnen gleiche Profile
  const f2 = join(d, 'r.db');
  const r = await OpponentMemory.open(new SqliteBackend(f2));
  const res = await r.importBackup(JSON.parse(JSON.stringify(cb)));
  assert.equal(res.reopenRequired, true);
  await r.close();
  const r2 = await OpponentMemory.open(new SqliteBackend(f2), { onBeforeMigration: () => {} });
  const restored = new Map((await r2.b.allProfiles()).map((p) => [p.key, canonical(p)]));
  assert.deepEqual(restored, after);
  assert.ok((await r2.verify()).ok);
  await r2.close();
  rmSync(d, { recursive: true, force: true });
});

test('V4-M2 Abbruch während der Sicherung vor der Migration: keine unvollständige .bak, nur .<pid>.tmp; nächstes Öffnen migriert mit neuer geprüfter Sicherung und meldet die Reste', async () => {
  const { d, f } = tmp();
  writeDump(f, FIXTURE);
  // simulierter Abbruch: unvollständige temporäre Kopie (wie nach SIGKILL während VACUUM INTO)
  const { writeFileSync } = await import('node:fs');
  writeFileSync(`${f}.layout1.bak.99999.tmp`, Buffer.alloc(4096, 7));
  const m = await OpponentMemory.open(new SqliteBackend(f), { onBeforeMigration: () => {} });
  const baks = m.b.backupFiles().map((x) => x.slice(f.length));
  assert.deepEqual(baks, ['.layout1.bak'], 'die liegengebliebene .tmp wurde durch die neue Sicherung ersetzt');
  assert.ok(!existsSync(`${f}.layout1.bak.99999.tmp`));
  // Reste anderer Abbrüche werden bei der Löschung als Sicherungsdateien gemeldet
  writeFileSync(`${f}.players-autoinc.bak.12345.tmp`, Buffer.alloc(10));
  const r = await m.deletePlayer('sim/nit1');
  assert.match(r.warning, /players-autoinc\.bak\.12345\.tmp/);
  assert.match(r.warning, /layout1\.bak/);
  await m.close(); rmSync(d, { recursive: true, force: true });
});

test('V4-M3 Zwei Prozesse öffnen gleichzeitig einen 0.2.0-Speicher: genau eine Migration, beide öffnen fehlerfrei, eine Sicherung', async () => {
  const { d, f } = tmp();
  writeDump(f, FIXTURE);
  const root = new URL('../../', import.meta.url).pathname;
  const script = join(d, 'open.mjs');
  const { writeFileSync } = await import('node:fs');
  writeFileSync(script, `import { OpponentMemory } from '${root}src/memory/memory.js';
import { SqliteBackend } from '${root}src/memory/backends/sqlite.js';
const m = await OpponentMemory.open(new SqliteBackend(process.argv[2]), { onBeforeMigration: () => {} });
const v = await m.verify(); console.log(JSON.stringify({ ok: v.ok, hands: v.hands })); await m.close();`);
  const { spawn } = await import('node:child_process');
  const run = () => new Promise((res) => { const p = spawn(process.execPath, ['--no-warnings', script, f]); let o = '', e = ''; p.stdout.on('data', (x) => { o += x; }); p.stderr.on('data', (x) => { e += x; }); p.on('close', (code) => res({ code, o, e })); });
  const [a, b] = await Promise.all([run(), run()]);
  assert.equal(a.code, 0, a.e); assert.equal(b.code, 0, b.e);
  assert.ok(JSON.parse(a.o).ok && JSON.parse(b.o).ok);
  const m = await OpponentMemory.open(new SqliteBackend(f));
  assert.equal(m.b.backupFiles().length, 1, m.b.backupFiles().join());
  assert.equal((await m.b.getLog(1000)).filter((x) => x.kind === 'layout-migration').length, 1);
  await m.close(); rmSync(d, { recursive: true, force: true });
});

test('V4-B1 Sicherung und Wiederherstellung (SQLite → Datei → SQLite): Prüfsumme und Rohdaten gleich, Profile gleich, zweite Sicherung inhaltsgleich; Manipulationen abgelehnt', async () => {
  const { d, f } = tmp();
  const m = await OpponentMemory.open(new SqliteBackend(f));
  const hs = mk('b1', ['p1', 'p2', 'p3', 'p4', 'x'], 80);
  await m.ingest(hs);
  await m.deletePlayer('sim/x'); // Tombstones müssen die Rundreise überstehen
  await m.b.putHypotheses([{ id: 'h1', player: 'sim/p1', note: 'ä' }]);
  const bak = await m.exportBackup();
  const text = JSON.stringify(bak);
  const prof = new Map((await m.b.allProfiles()).map((p) => [p.key, canonical(p)]));
  const f2 = join(d, 'r.db');
  const r = await OpponentMemory.open(new SqliteBackend(f2));
  assert.equal((await r.importBackup(JSON.parse(text))).hands, 80);
  const bak2 = await r.exportBackup();
  assert.equal(bak2.checksum, bak.checksum, 'Prüfsumme der zweiten Sicherung gleich');
  assert.equal(canonical(bak2.payload), canonical(bak.payload));
  assert.deepEqual(new Map((await r.b.allProfiles()).map((p) => [p.key, canonical(p)])), prof);
  const v = await r.verify(); assert.ok(v.ok && v.storage.ok);
  // Manipulationen: Hand verändert (ohne/mit neu berechneter Gesamtprüfsumme), Hand doppelt, Prüfsumme fehlt
  const t1 = JSON.parse(text); t1.payload.hands[3].hand.pot = (t1.payload.hands[3].hand.pot || 0) + 1;
  const t2 = JSON.parse(JSON.stringify(t1)); t2.checksum = await sha256(canonical(t2.payload));
  const t3 = JSON.parse(text); t3.payload.hands.push(t3.payload.hands[0]); t3.checksum = await sha256(canonical(t3.payload));
  const t4 = JSON.parse(text); delete t4.checksum;
  for (const [t, re] of [[t1, /Prüfsumme der Sicherung/], [t2, /Prüfsumme der Hand/], [t3, /doppelt/], [t4, /Prüfsumme der Sicherung/]]) {
    const e = await OpponentMemory.open(new SqliteBackend(join(d, `e${Math.random()}.db`)));
    await assert.rejects(e.importBackup(t), re);
    assert.equal(await e.b.countHands(), 0);
    await e.close();
  }
  await m.close(); await r.close(); rmSync(d, { recursive: true, force: true });
});

const fileHas = (f, s) => [f, `${f}-wal`].some((x) => existsSync(x) && readFileSync(x).includes(Buffer.from(s)));

test('V4-L1 Gezielte Löschung (beide Modi): Klarname physisch entfernt, WAL leer, andere Spieler unverändert bzw. = Referenz, keine verwaisten Datensätze', async () => {
  const { d, f } = tmp();
  const m = await OpponentMemory.open(new SqliteBackend(f));
  const a = mk('l1a', ['p1', 'p2', 'KlarnameEins'], 30), b = mk('l1b', ['p1', 'KlarnameZwei', 'p3'], 30, 1e9), c = mk('l1c', ['p2', 'p3', 'p4'], 30, 2e9);
  await m.ingest(a); await m.ingest(b); await m.ingest(c);
  const before = new Map((await m.b.allProfiles()).map((p) => [p.key, canonical(p)]));
  // pseudonymisieren: Profile aller anderen Spieler bleiben zeichengleich (Kennzahlen hängen nicht von Namen anderer ab)
  const r1 = await m.deletePlayer('sim/KlarnameEins');
  assert.equal(r1.compacted, true, r1.warning);
  assert.ok(!fileHas(f, 'KlarnameEins'));
  assert.ok(!existsSync(`${f}-wal`) || statSync(`${f}-wal`).size === 0, 'WAL geleert');
  for (const [k, v] of before) if (k !== 'sim/KlarnameEins') assert.equal(canonical(await m.b.getProfile(k)), v, k);
  // remove-hands: Ergebnis = Referenz ohne die Hände dieses Spielers
  const r2 = await m.deletePlayer('sim/KlarnameZwei', { mode: 'remove-hands' });
  assert.equal(r2.compacted, true); assert.equal(r2.hands, 30);
  assert.ok(!fileHas(f, 'KlarnameZwei'));
  const v = await m.verify();
  assert.ok(v.ok && v.storage.ok, JSON.stringify(v.storage));
  assert.equal(v.storage.orphanPlayers, 0); assert.equal(v.storage.orphanIndex, 0);
  const ref = await OpponentMemory.open(new MemoryBackend());
  await ref.ingest(a); await ref.ingest(c); await ref.deletePlayer('sim/KlarnameEins');
  for (const k of ['sim/p2', 'sim/p3', 'sim/p4']) {
    // Profile anderer Spieler enthalten keine Pseudonyme; sie müssen zeichengleich zur Referenz sein
    assert.equal(canonical(await m.b.getProfile(k)), canonical(await ref.b.getProfile(k)), k);
  }
  await m.close(); rmSync(d, { recursive: true, force: true });
});

test('V4-S1 Öffnen/Schließen 60-mal mit kleinen Lieferungen: keine offenen Dateideskriptoren, keine liegengebliebenen Sperren, Datei wächst je Hand gleichmäßig, Ergebnis = Referenz', async () => {
  const { d, f } = tmp();
  const { pathLockCount } = await import('../../src/memory/backends/sqlite.js');
  const fds = () => readdirSync('/proc/self/fd').length;
  const fd0 = fds(), locks0 = pathLockCount();
  const deliveries = [];
  const sizes = [];
  for (let i = 0; i < 60; i++) {
    const m = await OpponentMemory.open(new SqliteBackend(f));
    const h = mk(`s1-${i}`, ['p1', 'p2', `g${i % 7}`, 'p4'], 10, i * 1e8);
    await m.ingest(h); deliveries.push(h);
    await m.profile('sim/p1'); await m.handsOf(`sim/g${i % 7}`);
    await m.close();
    sizes.push(statSync(f).size + (existsSync(`${f}-wal`) ? statSync(`${f}-wal`).size : 0));
  }
  assert.equal(fds(), fd0, 'Dateideskriptoren');
  assert.equal(pathLockCount(), locks0, 'Sperr-Einträge');
  const m = await OpponentMemory.open(new SqliteBackend(f));
  const v = await m.verify(); assert.ok(v.ok && v.storage.ok);
  await assertSameAsReference(m, deliveries, 'nach 60 Sitzungen');
  await m.close();
  // Wachstum: zweite Hälfte wächst nicht schneller als 1,5 × die erste (keine überproportional wachsenden Reste)
  const g1 = sizes[29] - sizes[0], g2 = sizes[59] - sizes[30];
  assert.ok(g2 <= 1.5 * g1 + 65536, `Wachstum ${g1} / ${g2}`);
  rmSync(d, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------------------------------------------
// Profile unabhängig von Neustarts (Fund aus dem Abbruchversuch mit Fortsetzung)
// ---------------------------------------------------------------------------------------------------------------

/** Lauf mit Pausen ≥ 12 h (neue Abschnitte) und aggressiven Spielern (af: Bets+Raises > Calls). */
function pauseHands(seed, n = 600) {
  const P = [...Array(12)].map((_, i) => ({ id: `R${i}`, type: ['maniac', 'lag', 'tag', 'fish', 'nit', 'calling'][i % 6] }));
  return generate({ seed, players: P, hands: n, sessionHands: 20, rotate: true, sessionGapMs: 13 * 3600 * 1000 }).hands.map(publicView);
}
const nonFinite = (v, path = '') => {
  if (typeof v === 'number') return Number.isFinite(v) ? [] : [path];
  if (v === null) return [];
  if (typeof v === 'object') return Object.entries(v).flatMap(([k, x]) => nonFinite(x, `${path}.${k}`));
  return [];
};

test('V4-P1 Profile hängen nicht von Neustarts ab: Fortschreiben nach JSON-Rundreise je Lieferung = Neuberechnung in einem Durchlauf; keine NaN/Infinity, keine Relevanz-Sicht für af', async () => {
  const { newProfile, applyObservation, DEFAULTS } = await import('../../src/memory/profile.js');
  const { extractHand } = await import('../../src/memory/extract.js');
  const hs = pauseHands('p1');
  const one = new Map(), re = new Map();
  for (let i = 0; i < hs.length; i++) {
    const h = hs[i];
    for (const o of extractHand(h).values()) {
      for (const [map, reload] of [[one, false], [re, true]]) {
        let p = map.get(o.key) || newProfile(o.key, 'sim', o.key.slice(4));
        if (reload && i % 50 === 0) p = JSON.parse(JSON.stringify(p)); // wie Speichern und Laden nach einem Neustart
        applyObservation(p, o, h, DEFAULTS);
        map.set(o.key, p);
      }
    }
  }
  let epochs = 0;
  for (const [k, p] of one) {
    epochs += p.epochs.length;
    assert.deepEqual(nonFinite(p), [], `${k}: nicht endliche Werte`);
    assert.ok(!Object.keys(p.rel).some((x) => x.split('@')[0] === 'af'), `${k}: keine Relevanz-Sicht für af`);
    assert.equal(canonical(re.get(k)), canonical(p), `${k}: Fortschreiben nach Laden = Neuberechnung`);
  }
  assert.ok(epochs >= 24, `Abschnitte nach Pausen vorhanden (${epochs})`);
  // Gezielter Fall (im Abbruchversuch 300 Spieler / 7.500 Hände bei 2 Spielern aufgetreten): af mit Bets+Raises > Calls vor einer
  // Pause ⇒ im alten Stand NaN in rel.af@HJ, nach dem Laden null ⇒ Fortschreiben ≠ Neuberechnung
  const h0 = hs[0], o0 = [...extractHand(h0).values()][0];
  const q = newProfile(o0.key, 'sim', o0.key.slice(4));
  applyObservation(q, o0, h0, DEFAULTS);
  q.rel['af@HJ'] = [0.9, 0.9, 2, 1, q.hands, 0.79]; // Werte aus dem Fund (Spieler C68)
  const h1 = { ...h0, id: `${h0.id}-spaeter`, ts: h0.ts + 2 * 86400000 };
  const q2 = JSON.parse(JSON.stringify(q));
  applyObservation(q, o0, h1, DEFAULTS); applyObservation(q2, o0, h1, DEFAULTS);
  assert.deepEqual(nonFinite(q), [], 'keine NaN nach der Pause');
  assert.equal(canonical(q), canonical(q2));
  // Ende zu Ende: SQLite, Schließen nach jeder Lieferung, danach verify (vorher: Profilabweichungen nach dem Neustart)
  const { d, f } = tmp();
  for (let i = 0; i < hs.length; i += 100) { const m = await OpponentMemory.open(new SqliteBackend(f)); await m.ingest(hs.slice(i, i + 100)); await m.close(); }
  const m = await OpponentMemory.open(new SqliteBackend(f));
  const v = await m.verify();
  assert.ok(v.ok, `Profilabweichungen: ${v.profileMismatches.join(', ')}`);
  await m.close(); rmSync(d, { recursive: true, force: true });
});

test('V4-P2 Migration Speicherformat 2 → 3: Sicherung davor, Rohdaten unverändert, Profile neu berechnet (ohne af-Relevanz)', async () => {
  const { d, f } = tmp();
  const hs = pauseHands('p2', 300);
  const m0 = await OpponentMemory.open(new SqliteBackend(f));
  await m0.ingest(hs);
  // Zustand von 0.3.0 nachstellen: Speicherformat 2, Profil mit af-Relevanz (wie vom alten Code geschrieben)
  const k = (await m0.players())[0].key;
  const p = await m0.b.getProfile(k);
  p.rel.af = [1, 0.5, 2, 1, p.hands, 0.7];
  await m0.b.putProfiles([p]);
  await m0.b.setMeta('storeVersion', 2);
  const raw = []; for (const id of await m0.b.allHandIds()) raw.push([id, (await m0.b.getHand(id)).hash]);
  await m0.close();
  let backup = null;
  const m = await OpponentMemory.open(new SqliteBackend(f), { onBeforeMigration: (b) => { backup = b; } });
  assert.ok(backup && backup.payload.storeVersion === 2 && backup.payload.hands.length === 300);
  assert.equal(await m.b.getMeta('storeVersion'), SCHEMA.store); // 0.6.0: Zielformat 4 (Migration 3→4 schließt an)
  const raw2 = []; for (const id of await m.b.allHandIds()) raw2.push([id, (await m.b.getHand(id)).hash]);
  assert.deepEqual(raw2, raw);
  assert.ok(!('af' in (await m.rawProfile(k)).rel));
  assert.ok((await m.verify()).ok);
  await m.close(); rmSync(d, { recursive: true, force: true });
});
