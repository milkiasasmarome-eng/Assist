// Arbeitspaket 9 (0.4.0): Testdatei „Speicher im Format von PAI 0.2.0“ für den Migrationstest V4-M1.
// Legt mit dem unveränderten Code von 0.2.0 (Arbeitsbaum des Zweigs referenz/v0.2.0) einen SQLite-Speicher an (Layout 1,
// Speicherformat 1, Profilformat 1; mit pseudonymisiert gelöschtem Spieler und einer Hypothese) und schreibt alle Tabellen
// zeilengenau als gzip-JSON. Der Test baut daraus die Datei wieder auf und öffnet sie mit dem aktuellen Code – so prüft die CI
// die echte Migration 0.2.0 → aktuell, ohne den Referenz-Arbeitsbaum zu benötigen (L-53).
// Aufruf: node tools/db-fixture-020.js [wurzel-0.2.0=/home/claude/pai-0.2.0] [ausgabe=tests/fixtures/store-0.2.0-layout1.json.gz]
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';

const root = process.argv[2] || '/home/claude/pai-0.2.0';
const out = process.argv[3] || 'tests/fixtures/store-0.2.0-layout1.json.gz';
const old = await import(join(root, 'src/memory/memory.js'));
const oldSql = await import(join(root, 'src/memory/backends/sqlite.js'));
const { generate } = await import(join(root, 'src/sim/generate.js'));
const { VERSION } = await import(join(root, 'src/core/version.js'));
const commit = (() => { try { return execFileSync('git', ['-C', root, 'rev-parse', '--short', 'HEAD']).toString().trim(); } catch { return null; } })();

const dir = mkdtempSync(join(tmpdir(), 'pai-fx020-'));
const file = join(dir, 'm.db');
try {
  const ids = ['nit1', 'fish1', 'lag1', 'calling1', 'tag1', 'weg'];
  const types = ['nit', 'fish', 'lag', 'calling', 'tag', 'maniac'];
  const players = ids.map((id, i) => ({ id, type: types[i] }));
  const hands = generate({ seed: 'fixture-0.2.0', players, hands: 60, fixedTable: ids, muckLoser: false }).hands;
  const m = await old.OpponentMemory.open(new oldSql.SqliteBackend(file));
  await m.ingest(hands.slice(0, 40));
  await m.ingest(hands.slice(40));
  await m.b.putHypotheses([{ id: 'hyp-fixture-1', player: 'sim/lag1', kind: 'fixture', note: 'Hypothese aus 0.2.0 (muss die Migration unverändert überstehen)' }]);
  await m.deletePlayer('sim/weg'); // pseudonymisiert (Standard in 0.2.0)
  const ver = await m.verify();
  if (!ver.ok) throw new Error('0.2.0-Speicher nicht in Ordnung');
  await m.close();
  const db = new DatabaseSync(file, { readOnly: true });
  const schema = db.prepare("SELECT type, name, sql FROM sqlite_schema WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY CASE type WHEN 'table' THEN 0 ELSE 1 END, name").all().map((r) => ({ ...r }));
  const tables = {};
  for (const t of schema.filter((x) => x.type === 'table')) tables[t.name] = db.prepare(`SELECT * FROM "${t.name}" ORDER BY rowid`).all().map((r) => ({ ...r }));
  const dump = {
    format: 'pai.sqlite-dump/1', created: new Date().toISOString(), generator: `PAI ${VERSION} (${commit ? `Commit ${commit}, ` : ''}tools/db-fixture-020.js)`,
    userVersion: Number(db.prepare('PRAGMA user_version').get().user_version), schema, tables,
  };
  db.close();
  writeFileSync(out, gzipSync(JSON.stringify(dump), { level: 9 }));
  console.log(JSON.stringify({ out, hands: tables.hands.length, handPlayers: tables.hand_players.length, profiles: tables.profiles.length, hypotheses: tables.hypotheses.length, userVersion: dump.userVersion }));
} finally { rmSync(dir, { recursive: true, force: true }); }
