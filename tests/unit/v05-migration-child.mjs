// Kindprozess für die Abbruchtests der Übernahme IndexedDB → SQLite (V5-D6): baut dieselbe IndexedDB (fake-indexeddb, im
// Arbeitsspeicher dieses Prozesses, deterministisch aus Seed) auf, öffnet SQLite über den echten Dienst (ipc-server.js) und eine
// simulierte Übertragung (Kopie der Werte wie über IPC) und führt die Übernahme aus. Mit KILL=<stufe> beendet sich der Prozess an
// dieser Stelle per SIGKILL (Stufen der Übernahme oder „putHands:<n>“ = während des Imports nach dem n-ten Teil, also mitten in der
// Schreibtransaktion). Ausgabe (ohne Abbruch): JSON mit Ergebnis, Zählwerten und Prüfsummen auf stdout.
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { createHash } from 'node:crypto';
import { OpponentMemory } from '../../src/memory/memory.js';
import { IndexedDbBackend } from '../../src/memory/backends/indexeddb.js';
import { IpcProxyBackend } from '../../src/memory/backends/ipc-proxy.js';
import { createDbService } from '../../src/memory/backends/ipc-server.js';
import { migrateFromIndexedDb } from '../../src/memory/idb-migration.js';
import { generate } from '../../src/sim/generate.js';
import { publicView } from '../../src/data/hand.js';
import { canonical } from '../../src/core/hash.js';

const dir = process.argv[2];
const KILL = process.env.KILL || '';
const N = Number(process.env.HANDS || 2400);
const die = () => process.kill(process.pid, 'SIGKILL');

const idb = new IDBFactory();
const players = [...Array(24)].map((_, i) => ({ id: `m${i}`, type: ['tag', 'lag', 'fish', 'nit'][i % 4] }));
const hands = generate({ seed: 'v05-mig', players, hands: N, sessionHands: 20, rotate: true, sessionGapMs: 13 * 3600 * 1000 }).hands.map(publicView);
const src0 = await OpponentMemory.open(new IndexedDbBackend('pai-memory', idb, IDBKeyRange));
await src0.ingest(hands.slice(0, N / 2));
await src0.ingest(hands.slice(N / 2)); // zwei Lieferungen: andere Summationsreihenfolge als ein Import (L-76)
await src0.b.putHypotheses([{ id: 'hyp-1', player: 'sim/m1', status: 'offen', note: 'Test' }]);
await src0.b.setMeta('coachSnapshot', { decisions: 3 });
await src0.close();

const svc = createDbService({ dir });
let puts = 0;
const call = async (name, args) => {
  if (KILL.startsWith('putHands:') && name === 'putHands' && ++puts > Number(KILL.split(':')[1])) die();
  return structuredClone(await svc.handle(1, name, structuredClone(args)));
};
const sql = await OpponentMemory.open(new IpcProxyBackend(call));
const r = await migrateFromIndexedDb({
  target: sql,
  state: { get: () => sql.b.migrationState(), set: (v) => sql.b.setMigrationState(v) },
  hasSource: async () => (await idb.databases()).some((d) => d.name === 'pai-memory'),
  openSource: () => OpponentMemory.open(new IndexedDbBackend('pai-memory', idb, IDBKeyRange)),
  saveBackup: (b) => sql.b.saveBackup(b),
  hook: (stage) => { if (stage === KILL) die(); },
});
const digest = (x) => createHash('sha256').update(x).digest('hex');
const out = { state: r.state, stage: r.stage || null, error: r.error || null, report: r.report || null };
if (r.state !== 'failed') {
  const v = await sql.verify();
  const ids = [];
  for await (const h of sql.b.iterHands()) ids.push(`${h.id}\t${h.hash}`);
  out.verifyOk = v.ok;
  out.hands = ids.length;
  out.handsDigest = digest(ids.join('\n'));
  out.profilesDigest = digest((await sql.b.allProfiles()).map((p) => canonical(p)).join('\n'));
  out.hypotheses = (await sql.b.allHypotheses()).length;
  out.coachSnapshot = await sql.b.getMeta('coachSnapshot');
}
await sql.close();
await svc.close();
console.log(JSON.stringify(out));
