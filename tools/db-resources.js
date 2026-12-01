// Ressourcenmessung SQLite für Rechner mit 8 GB (0.5.0): Wodurch entsteht der Spitzen-RSS beim Import?
// Gleiche Erzeugung wie tools/scale-test.js (5.000 Spieler, Sitzungen à 25 Hände, Blöcke à 20.000 Hände, Lieferungen à 5.000),
// aber getrennt gemessen: Datenbankgröße, RSS und Spitzen-RSS je Phase (Import, Abfrage, Prüfung; Linux: VmHWM, je Phase über
// /proc/self/clear_refs zurückgesetzt), Heap nach erzwungener Speicherbereinigung (zurückgehaltener Speicher) mit Aufteilung in
// Profil-Zwischenspeicher und erzeugte Hände des Werkzeugs, Abfragelatenz (Median/P95/Max), Lastmittel.
// Prüfsummen über alle Profile, Rohdaten (ID + Inhalts-Prüfsumme) und Populationswerte belegen, dass eine Änderung die
// Ergebnisse nicht verändert.
// Aufruf: node --expose-gc [--max-old-space-size=MB] tools/db-resources.js <N> [ausgabe.json] [--cache-limit=<n>|unbegrenzt] [--no-verify]
import { mkdtempSync, rmSync, statSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir, loadavg, cpus, totalmem } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { getHeapStatistics } from 'node:v8';
import { execFileSync } from 'node:child_process';
import { generate } from '../src/sim/generate.js';
import { OpponentMemory } from '../src/memory/memory.js';
import { SqliteBackend } from '../src/memory/backends/sqlite.js';
import { canonical } from '../src/core/hash.js';
import { Rng } from '../src/core/rng.js';

const pos = process.argv.slice(2).filter((x) => !x.startsWith('--'));
const opt = (k) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : null; };
const N = Number(pos[0] || 100000), NP = 5000, outFile = pos[1] || null;
const cacheArg = opt('cache-limit');
const cacheLimit = cacheArg === null ? undefined : cacheArg === 'unbegrenzt' ? Infinity : Number(cacheArg);
const doVerify = !process.argv.includes('--no-verify');
const TYPES = ['tag', 'fish', 'lag', 'calling', 'nit', 'maniac'];
const MB = (b) => Math.round(b / 1048576);
const now = () => performance.now();
const gc = () => { if (globalThis.gc) { globalThis.gc(); globalThis.gc(); } };
const q = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const lat = (xs) => ({ n: xs.length, median: +q(xs, 0.5).toFixed(3), p95: +q(xs, 0.95).toFixed(3), max: +Math.max(...xs).toFixed(3) });
const procStatus = () => { try { return readFileSync('/proc/self/status', 'utf8'); } catch { return ''; } };
const vm = (k) => { const m = procStatus().match(new RegExp(`${k}:\\s+(\\d+) kB`)); return m ? Number(m[1]) * 1024 : null; };
const resetPeak = () => { try { writeFileSync('/proc/self/clear_refs', '5'); return true; } catch { return false; } };
const git = (a) => { try { return execFileSync('git', a, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return null; } };

const loadSamples = [];
const sampler = setInterval(() => loadSamples.push(+loadavg()[0].toFixed(2)), 5000);
sampler.unref();
let peakSampled = 0;
const rssTick = setInterval(() => { peakSampled = Math.max(peakSampled, process.memoryUsage().rss); }, 200);
rssTick.unref();

const dir = mkdtempSync(join(tmpdir(), 'pai-res-'));
const file = join(dir, 'res.sqlite');
const res = {
  tool: 'tools/db-resources.js', date: new Date().toISOString(), hands: N, players: NP,
  code: { commit: git(['rev-parse', '--short', 'HEAD']), uncommittedChanges: !!git(['status', '--porcelain', '--', 'src', 'tools']) },
  conditions: { cpus: cpus().length, cpuModel: cpus()[0].model, memGB: +(totalmem() / 2 ** 30).toFixed(1), node: process.version,
    heapLimitMB: MB(getHeapStatistics().heap_size_limit), execArgv: process.execArgv, loadavgAtStart: loadavg().map((x) => +x.toFixed(2)), gcExposed: !!globalThis.gc },
  cacheLimit: cacheLimit === undefined ? 'Standard' : cacheLimit === Infinity ? 'unbegrenzt' : cacheLimit,
  phases: {}, blocks: [],
};
let phaseT = 0, phaseL = 0, phaseC = null, vmhwm = false;
const begin = () => { vmhwm = resetPeak(); peakSampled = process.memoryUsage().rss; phaseT = now(); phaseL = loadSamples.length; phaseC = process.cpuUsage(); };
const end = (name, extra = {}) => {
  const u = process.memoryUsage(), c = process.cpuUsage(phaseC), ls = [...loadSamples.slice(phaseL), +loadavg()[0].toFixed(2)];
  const hwm = vmhwm ? vm('VmHWM') : null;
  res.phases[name] = { wallS: +((now() - phaseT) / 1000).toFixed(1), cpuS: +((c.user + c.system) / 1e6).toFixed(1),
    peakRssMB: MB(Math.max(hwm || 0, peakSampled)), peakSource: hwm ? 'VmHWM' : 'Abtastung 200 ms', rssEndMB: MB(u.rss), heapUsedEndMB: MB(u.heapUsed),
    heapTotalEndMB: MB(u.heapTotal), externalMB: MB(u.external), loadavg1: { mean: +(ls.reduce((a, b) => a + b, 0) / ls.length).toFixed(2), max: Math.max(...ls) }, ...extra };
};
const retained = () => { gc(); const u = process.memoryUsage(); return { heapMB: MB(u.heapUsed), rssMB: MB(u.rss), externalMB: MB(u.external), arrayBuffersMB: MB(u.arrayBuffers) }; };
const cacheBytes = (m) => { let b = 0; for (const p of m.cache.values()) b += JSON.stringify(p).length; return b; };
const memOpts = cacheLimit === undefined ? {} : { cacheLimit };

let ok = false;
try {
  const players = [...Array(NP)].map((_, i) => ({ id: `S${i}`, type: TYPES[i % 6] }));
  // ---- Import
  begin();
  let m = await OpponentMemory.open(new SqliteBackend(file), memOpts);
  let nextTs = Date.UTC(2026, 0, 1), added = 0, genMs = 0, ingMs = 0;
  for (let start = 0; start < N; start += 20000) {
    const n = Math.min(20000, N - start);
    let t = now();
    let { hands } = generate({ seed: `scale-${start}`, players, hands: n, sessionHands: 25, rotate: true, startTs: nextTs });
    nextTs = hands[hands.length - 1].ts + 3600000;
    genMs += now() - t;
    const rssGen = process.memoryUsage().rss;
    t = now();
    for (let i = 0; i < hands.length; i += 5000) { const r = await m.ingest(hands.slice(i, i + 5000)); added += r.added; if (r.rejected.length) throw new Error(`abgelehnt: ${r.rejected[0].error}`); }
    ingMs += now() - t;
    loadSamples.push(+loadavg()[0].toFixed(2)); // Zeitgeber läuft während des Imports kaum (Ereignisschleife belegt)
    const b = { upTo: start + n, rssMB: MB(process.memoryUsage().rss), heapUsedMB: MB(process.memoryUsage().heapUsed), rssAfterGenerateMB: MB(rssGen), ingestS: +((now() - t) / 1000).toFixed(1), loadavg1: +loadavg()[0].toFixed(2) };
    if (globalThis.gc) {
      const withHands = retained();
      hands = null;
      const without = retained();
      b.retainedHeapMB = without.heapMB; b.generatedBlockHeapMB = withHands.heapMB - without.heapMB; b.rssAfterGcMB = without.rssMB;
    }
    b.cacheEntries = m.cache.size;
    if ((start / 20000) % 5 === 4 || start + n >= N) b.cacheJsonMB = +(cacheBytes(m) / 1048576).toFixed(1);
    res.blocks.push(b);
    process.stderr.write(`${start + n}/${N} rss ${b.rssMB} heap ${b.heapUsedMB} retained ${b.retainedHeapMB ?? '–'} cache ${b.cacheEntries}\n`);
  }
  const before = retained();
  const cacheMB = +(cacheBytes(m) / 1048576).toFixed(1), cacheN = m.cache.size;
  m.cache = new Map();
  const afterDrop = retained();
  end('import', { added, generateS: +(genMs / 1000).toFixed(1), ingestS: +(ingMs / 1000).toFixed(1), handsPerSecond: Math.round(added / (ingMs / 1000)),
    retainedAtEnd: { heapMB: before.heapMB, cacheEntries: cacheN, cacheJsonMB: cacheMB, heapWithoutProfileCacheMB: afterDrop.heapMB, profileCacheHeapMB: before.heapMB - afterDrop.heapMB },
    sqliteCacheSize: Number(Object.values(m.b.db.prepare('PRAGMA cache_size').get())[0]) });
  res.tableBytes = m.b.sizes ? m.b.sizes() : null;
  await m.close();
  const size = (f) => (existsSync(f) ? statSync(f).size : 0);
  res.db = { fileMB: +(size(file) / 1048576).toFixed(1), walMB: +(size(`${file}-wal`) / 1048576).toFixed(1) };
  m = null;
  // ---- Abfragen (neue Instanz, kalter Zwischenspeicher)
  begin();
  const m2 = await OpponentMemory.open(new SqliteBackend(file), memOpts);
  const keys = (await m2.players()).map((p) => p.key);
  const rng = new Rng(7);
  const prof = [], hist = [];
  for (let i = 0; i < 500; i++) { const k = keys[rng.int(keys.length)]; const t = now(); await m2.profile(k); prof.push(now() - t); }
  for (let i = 0; i < 50; i++) { const k = keys[rng.int(keys.length)]; const t = now(); await m2.handsOf(k); hist.push(now() - t); }
  end('Abfragen', { profiles: keys.length, profileMs: lat(prof), handHistoryMs: lat(hist) });
  // ---- Prüfung
  if (doVerify) {
    begin();
    const full = N <= 200000;
    const t = now();
    const v = await m2.verify({ profiles: full, storage: true });
    end('Prüfung', { full, ok: v.ok, seconds: +((now() - t) / 1000).toFixed(1), hashErrors: v.hashErrors.length, profileMismatches: v.profileMismatches.length, storageOk: v.storage ? v.storage.ok : null });
  }
  // ---- Prüfsummen der Ergebnisse (für den Vergleich vor/nach einer Änderung)
  const hp = createHash('sha256');
  for await (const r of m2.b.iterHands()) hp.update(`${r.id}\t${r.hash}\n`);
  const pp = createHash('sha256');
  for (const p of await m2.b.allProfiles()) pp.update(`${canonical(p)}\n`);
  res.checksums = { hands: hp.digest('hex'), profiles: pp.digest('hex'), population: createHash('sha256').update(canonical(await m2.b.getMeta('population'))).digest('hex') };
  await m2.close();
  ok = true;
} catch (e) {
  res.error = String(e && e.stack || e);
} finally {
  clearInterval(sampler); clearInterval(rssTick);
  rmSync(dir, { recursive: true, force: true });
}
res.load = { samples: loadSamples.length, mean: loadSamples.length ? +(loadSamples.reduce((a, b) => a + b, 0) / loadSamples.length).toFixed(2) : null, max: loadSamples.length ? Math.max(...loadSamples) : null, atEnd: loadavg().map((x) => +x.toFixed(2)) };
res.ok = ok;
const text = JSON.stringify(res, null, 1);
if (outFile) writeFileSync(outFile, text);
console.log(text);
process.exit(ok ? 0 : 1);
