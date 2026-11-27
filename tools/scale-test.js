// Arbeitspaket 8 – Skalierungstest: N synthetische Hände (Simulation, keine echten Spieler) erzeugen, in SQLite
// importieren, abfragen, prüfen, als JSON Lines (gzip) exportieren und wieder einlesen. Erzeugung blockweise, damit auch
// 1.000.000 Hände nicht gleichzeitig im Speicher liegen.
// 0.4.0 (Arbeitspaket 9): Lastbedingungen werden mitgeschrieben (L-45): Lastmittel des Systems alle 5 s und je Phase,
// CPU-Zeit des Prozesses je Phase und Block (Anteil CPU/Wandzeit zeigt, wie viel Rechenzeit der Lauf tatsächlich bekam),
// Zeit je Importblock (Verlauf mit wachsender Datei), physische Integrität (quick_check, verwaiste Datensätze) getrennt gemessen.
// Aufruf: node tools/scale-test.js <N> [spieler=5000] [ausgabe.json]
import { mkdtempSync, rmSync, statSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir, loadavg, cpus } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { generate } from '../src/sim/generate.js';
import { publicView } from '../src/data/hand.js';
import { OpponentMemory } from '../src/memory/memory.js';
import { SqliteBackend } from '../src/memory/backends/sqlite.js';
import { handsToJsonl, parseHandsJsonl, gzipText, gunzipText } from '../src/data/jsonl.js';
import { Rng } from '../src/core/rng.js';

const N = Number(process.argv[2] || 30000), NP = Number(process.argv[3] || 5000), outFile = process.argv[4] || `tests/results/scale-${N}.json`;
const TYPES = ['tag', 'fish', 'lag', 'calling', 'nit', 'maniac'];
const now = () => performance.now();
const q = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const dir = mkdtempSync(join(tmpdir(), 'pai-scale-'));
const file = join(dir, 'scale.sqlite');
const git = (a) => { try { return execFileSync('git', a, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return null; } };
const res = { n: N, players: NP, date: new Date().toISOString(), node: process.version,
  code: { version: JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version, commit: git(['rev-parse', '--short', 'HEAD']), uncommittedChanges: !!git(['status', '--porcelain', '--', 'src', 'tools']) },
  machine: { cpus: cpus().length, nice: (() => { try { return Number(readFileSync('/proc/self/stat', 'utf8').split(') ')[1].split(' ')[16]); } catch { return null; } })() } };
let peakRss = 0;
const phases = {};
// Last (L-45): Lastmittel (1 min) alle 5 s; CPU-Zeit des Prozesses je Phase
const loadSamples = [];
const sampler = setInterval(() => loadSamples.push(+loadavg()[0].toFixed(2)), 5000);
sampler.unref();
let phaseT = performance.now(), phaseC = process.cpuUsage(), phaseL = loadSamples.length;
// Zwischenstand nach jedem Block und jeder Phase schreiben (L-37: ein Abbruch des Laufs kostet nicht alle Messwerte)
const partial = (stage) => { try { writeFileSync(outFile, JSON.stringify({ ...res, partial: true, stage, memoryByPhase: phases, peakRssMB: Math.round(peakRss / 1048576), loadSamplesSoFar: loadSamples.length }, null, 1)); } catch { /* Zwischenstand optional */ } };
const mem = (phase) => {
  const u = process.memoryUsage(); peakRss = Math.max(peakRss, u.rss);
  if (phase) {
    const wall = (performance.now() - phaseT) / 1000, c = process.cpuUsage(phaseC), cpu = (c.user + c.system) / 1e6;
    const ls = loadSamples.slice(phaseL);
    phases[phase] = { rssMB: Math.round(u.rss / 1048576), heapMB: Math.round(u.heapUsed / 1048576), peakSoFarMB: Math.round(peakRss / 1048576),
      wallS: +wall.toFixed(1), cpuS: +cpu.toFixed(1), cpuShare: wall > 0 ? +(cpu / wall).toFixed(2) : null,
      loadavg1: ls.length ? { mean: +(ls.reduce((a, b) => a + b, 0) / ls.length).toFixed(2), max: Math.max(...ls) } : { mean: +loadavg()[0].toFixed(2), max: +loadavg()[0].toFixed(2) } };
    phaseT = performance.now(); phaseC = process.cpuUsage(); phaseL = loadSamples.length;
  }
};
try {
  const players = [...Array(NP)].map((_, i) => ({ id: `S${i}`, type: TYPES[i % 6] }));
  const m = await OpponentMemory.open(new SqliteBackend(file));
  const CHUNK = 20000;
  let tGen = 0, tIng = 0, cIng = 0, added = 0, sampleHands = [], nextTs = Date.UTC(2026, 0, 1), rebuilt = 0;
  const blocks = [];
  for (let start = 0; start < N; start += CHUNK) {
    const n = Math.min(CHUNK, N - start);
    let t = now();
    // Blöcke mit eigenem Seed; Zeitstempel fortlaufend über startTs, damit die Reihenfolge global stimmt
    const { hands } = generate({ seed: `scale-${start}`, players, hands: n, sessionHands: 25, rotate: true, startTs: nextTs });
    nextTs = hands[hands.length - 1].ts + 3600000;
    tGen += now() - t;
    if (start === 0) sampleHands = hands.slice(0, 2000).map(publicView);
    t = now();
    const c0 = process.cpuUsage();
    for (let i = 0; i < hands.length; i += 5000) { const r = await m.ingest(hands.slice(i, i + 5000)); added += r.added; rebuilt += r.rebuilt.length; if (r.rejected.length) throw new Error(`abgelehnt: ${r.rejected[0].error}`); }
    const dt = now() - t, dc = process.cpuUsage(c0), cpu = (dc.user + dc.system) / 1e6;
    tIng += dt; cIng += cpu;
    blocks.push({ upTo: start + n, wallS: +(dt / 1000).toFixed(2), cpuS: +cpu.toFixed(2), loadavg1: +loadavg()[0].toFixed(2) });
    peakRss = Math.max(peakRss, process.memoryUsage().rss);
    res.ingestBlocks = blocks;
    partial(`import ${start + n}`);
    process.stderr.write(`${start + n}/${N} Hände, Import ${(tIng / 1000).toFixed(0)} s\n`);
  }
  res.generateSeconds = +(tGen / 1000).toFixed(1);
  res.ingestSeconds = +(tIng / 1000).toFixed(1);
  res.ingestHandsPerSecond = Math.round(added / (tIng / 1000));
  res.ingestCpuSeconds = +cIng.toFixed(1);
  res.ingestHandsPerCpuSecond = Math.round(added / cIng);
  res.ingestBlocks = blocks;
  mem('import');
  res.added = added;
  res.outOfOrderRebuilds = rebuilt;
  res.layout = (await import('../src/memory/backends/sqlite.js')).LAYOUT;
  res.tableBytes = m.b.sizes ? m.b.sizes() : null;
  await m.close();
  mem('nach Import');
  const m2 = await OpponentMemory.open(new SqliteBackend(file));
  const keys = (await m2.players()).map((p) => p.key);
  const rng = new Rng(7);
  const cold = [], hist = [];
  for (let i = 0; i < 500; i++) { const k = keys[rng.int(keys.length)]; const t = now(); await m2.profile(k); cold.push(now() - t); }
  for (let i = 0; i < 50; i++) { const k = keys[rng.int(keys.length)]; const t = now(); await m2.handsOf(k); hist.push(now() - t); }
  res.profilesStored = keys.length;
  res.profileMs = { median: +q(cold, 0.5).toFixed(3), p95: +q(cold, 0.95).toFixed(3) };
  res.handHistoryMs = { median: +q(hist, 0.5).toFixed(2), p95: +q(hist, 0.95).toFixed(2) };
  mem('Abfragen');
  partial('Abfragen');
  // Integrität: vollständig (Profile, Index, Population) bis 100.000 Hände, darüber Prüfsummen und Gültigkeit
  let t = now();
  const full = N <= 100000;
  const ver = await m2.verify({ profiles: full, storage: false }); // physische Prüfung getrennt (Vergleichbarkeit mit 0.3.0)
  res.verify = { full, ok: ver.ok, seconds: +((now() - t) / 1000).toFixed(1), hashErrors: ver.hashErrors.length, invalid: ver.invalid.length, profileMismatches: ver.profileMismatches.length };
  mem('verify');
  partial('verify');
  // 0.4.0: physische Integrität (quick_check, verwaiste Zuordnungen/Spieler)
  t = now();
  const integ = m2.b.integrity();
  res.integrity = { ...integ, seconds: +((now() - t) / 1000).toFixed(1) };
  mem('Integrität');
  // 0.3.0: systematische Stichprobe – jedes 20. Profil vollständig aus Rohdaten neu berechnet (auch bei 1 Mio. Händen)
  t = now();
  const vs = await m2.verifySample({ every: 20 });
  res.verifySample = { ok: vs.ok, sampled: vs.sampled, of: vs.profiles, handsRecomputed: vs.hands, mismatches: vs.mismatches.length, indexErrors: vs.indexErrors.length, seconds: +((now() - t) / 1000).toFixed(1) };
  mem('Stichprobe');
  partial('Stichprobe');
  await m2.close();
  res.dbMB = +(statSync(file).size / 1048576).toFixed(1);
  // Export/Import-Rundreise (Stichprobe 2.000 Hände) mit Kompression
  t = now();
  const text = handsToJsonl(sampleHands);
  const gz = await gzipText(text);
  const back = parseHandsJsonl(await gunzipText(gz), { file: 'scale.jsonl.gz' });
  res.jsonl = { hands: sampleHands.length, rawMB: +(text.length / 1048576).toFixed(2), gzipMB: +(gz.length / 1048576).toFixed(2), ratio: +(text.length / gz.length).toFixed(1), roundTripOk: back.hands.length === sampleHands.length && back.errors.length === 0, seconds: +((now() - t) / 1000).toFixed(2) };
  res.extrapolatedGzipMBPerMillion = +(res.jsonl.gzipMB * (1e6 / sampleHands.length)).toFixed(0);
  res.peakRssMB = Math.round(peakRss / 1048576);
  res.memoryByPhase = phases;
  res.load = { note: 'Lastmittel (1 min) des ganzen Systems; cpuShare = CPU-Zeit des Prozesses / Wandzeit (1,0 = ein voller Kern)', samples: loadSamples.length,
    mean: loadSamples.length ? +(loadSamples.reduce((a, b) => a + b, 0) / loadSamples.length).toFixed(2) : null, max: loadSamples.length ? Math.max(...loadSamples) : null };
  res.passed = res.verify.ok && res.verifySample.ok && res.integrity.ok && res.jsonl.roundTripOk && res.added === N && res.profileMs.median <= 5;
} catch (e) {
  res.error = String(e && e.stack || e);
  res.passed = false;
} finally { clearInterval(sampler); rmSync(dir, { recursive: true, force: true }); }
writeFileSync(outFile, JSON.stringify(res, null, 1));
console.log(JSON.stringify(res, null, 1));
