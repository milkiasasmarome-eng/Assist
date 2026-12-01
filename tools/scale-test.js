// Arbeitspaket 8 – Skalierungstest: N synthetische Hände (Simulation, keine echten Spieler) erzeugen, in SQLite
// importieren, abfragen, prüfen, als JSON Lines (gzip) exportieren und wieder einlesen. Erzeugung blockweise, damit auch
// 1.000.000 Hände nicht gleichzeitig im Speicher liegen.
// 0.4.0 (Arbeitspaket 9): Lastbedingungen werden mitgeschrieben (L-45): Lastmittel des Systems alle 5 s und je Phase,
// CPU-Zeit des Prozesses je Phase und Block (Anteil CPU/Wandzeit zeigt, wie viel Rechenzeit der Lauf tatsächlich bekam),
// Zeit je Importblock (Verlauf mit wachsender Datei), physische Integrität (quick_check, verwaiste Datensätze) getrennt gemessen.
// Fortsetzbar (L-37): Mit --work=<verzeichnis> liegen Datenbank und Zwischenstand dort; ein abgebrochener Lauf wird beim
// nächsten Aufruf mit denselben Argumenten fortgesetzt (die Blöcke sind deterministisch; ein unterbrochener Block wird neu
// geliefert, bereits gespeicherte Lieferungen sind Dubletten). Jede Sitzung wird im Ergebnis vermerkt.
// Aufruf: node tools/scale-test.js <N> [spieler=5000] [ausgabe.json] [--work=<verzeichnis>]
import { mkdtempSync, mkdirSync, rmSync, statSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir, loadavg, cpus } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { generate } from '../src/sim/generate.js';
import { publicView } from '../src/data/hand.js';
import { OpponentMemory } from '../src/memory/memory.js';
import { SqliteBackend, LAYOUT } from '../src/memory/backends/sqlite.js';
import { handsToJsonl, parseHandsJsonl, gzipText, gunzipText } from '../src/data/jsonl.js';
import { Rng } from '../src/core/rng.js';

const pos = process.argv.slice(2).filter((x) => !x.startsWith('--'));
const work = (process.argv.find((x) => x.startsWith('--work=')) || '').slice(7) || null;
const N = Number(pos[0] || 30000), NP = Number(pos[1] || 5000), outFile = pos[2] || `tests/results/scale-${N}.json`;
const TYPES = ['tag', 'fish', 'lag', 'calling', 'nit', 'maniac'];
const now = () => performance.now();
const q = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const dir = work || mkdtempSync(join(tmpdir(), 'pai-scale-'));
if (work) mkdirSync(work, { recursive: true });
const file = join(dir, 'scale.sqlite'), stateFile = join(dir, 'state.json'), sampleFile = join(dir, 'sample.jsonl');
const git = (a) => { try { return execFileSync('git', a, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return null; } };
const code = { version: JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version, commit: git(['rev-parse', '--short', 'HEAD']), uncommittedChanges: !!git(['status', '--porcelain', '--', 'src', 'tools']) };
// Zustand (bei --work dauerhaft): Ergebnis, Zähler, erledigte Phasen, Sitzungen
let st = work && existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : null;
if (st && (st.res.n !== N || st.res.players !== NP)) throw new Error(`Arbeitsverzeichnis gehört zu einem anderen Lauf (${st.res.n}/${st.res.players})`);
if (!st) {
  st = { res: { n: N, players: NP, date: new Date().toISOString(), node: process.version, code,
    machine: { cpus: cpus().length, nice: (() => { try { return Number(readFileSync('/proc/self/stat', 'utf8').split(') ')[1].split(' ')[16]); } catch { return null; } })() } },
  c: { tGen: 0, tIng: 0, cIng: 0, added: 0, rebuilt: 0, nextTs: Date.UTC(2026, 0, 1), nextStart: 0 }, blocks: [], phases: {}, done: {}, peakRss: 0, loadSamples: [], sessions: [] };
  if (work) rmSync(file, { force: true });
}
const res = st.res;
delete res.error; delete res.passed;
const session = { started: new Date().toISOString(), code, fromHand: st.c.nextStart, stage: null };
st.sessions.push(session);
const save = () => { if (work) writeFileSync(stateFile, JSON.stringify(st)); };
let peakRss = st.peakRss;
const phases = st.phases;
// Last (L-45): Lastmittel (1 min) alle 5 s; CPU-Zeit des Prozesses je Phase
const loadSamples = st.loadSamples;
const sampler = setInterval(() => loadSamples.push(+loadavg()[0].toFixed(2)), 5000);
sampler.unref();
let phaseT = performance.now(), phaseC = process.cpuUsage(), phaseL = loadSamples.length;
// Zwischenstand nach jedem Block und jeder Phase schreiben (L-37: ein Abbruch des Laufs kostet nicht alle Messwerte)
// Der Zeitgeber läuft nur, wenn die Ereignisschleife frei ist (Import und Erzeugung rechnen lange am Stück); deshalb zusätzlich
// je Block und Phase eine Messung.
const partial = (stage) => {
  loadSamples.push(+loadavg()[0].toFixed(2));
  session.stage = stage; st.peakRss = peakRss; save();
  try { writeFileSync(outFile, JSON.stringify({ ...res, partial: true, stage, ingestBlocks: st.blocks, memoryByPhase: phases, peakRssMB: Math.round(peakRss / 1048576), loadSamplesSoFar: loadSamples.length, sessions: st.sessions }, null, 1)); } catch { /* Zwischenstand optional */ }
};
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
let finished = false;
try {
  const players = [...Array(NP)].map((_, i) => ({ id: `S${i}`, type: TYPES[i % 6] }));
  const CHUNK = Number(process.env.PAI_SCALE_CHUNK || 20000); // Blockgröße (Standard 20.000; kleiner nur für den Fortsetzungstest)
  const c = st.c;
  if (!st.done.import) {
    const m = await OpponentMemory.open(new SqliteBackend(file));
    let resumed = st.sessions.length > 1 && c.nextStart < N;
    for (let start = c.nextStart; start < N; start += CHUNK) {
      const n = Math.min(CHUNK, N - start);
      let t = now();
      // Blöcke mit eigenem Seed; Zeitstempel fortlaufend über startTs, damit die Reihenfolge global stimmt
      const { hands } = generate({ seed: `scale-${start}`, players, hands: n, sessionHands: 25, rotate: true, startTs: c.nextTs });
      const nextTs = hands[hands.length - 1].ts + 3600000;
      c.tGen += now() - t;
      if (start === 0) writeFileSync(sampleFile, hands.slice(0, 2000).map((h) => JSON.stringify(publicView(h))).join('\n'));
      t = now();
      const c0 = process.cpuUsage();
      let dup = 0;
      for (let i = 0; i < hands.length; i += 5000) { const r = await m.ingest(hands.slice(i, i + 5000)); c.added += r.added; dup += r.duplicates; c.rebuilt += r.rebuilt.length; if (r.rejected.length) throw new Error(`abgelehnt: ${r.rejected[0].error}`); }
      const dt = now() - t, dc = process.cpuUsage(c0), cpu = (dc.user + dc.system) / 1e6;
      c.tIng += dt; c.cIng += cpu;
      st.blocks.push({ upTo: start + n, wallS: +(dt / 1000).toFixed(2), cpuS: +cpu.toFixed(2), loadavg1: +loadavg()[0].toFixed(2), ...(resumed ? { resumedAfterAbort: true, duplicates: dup } : {}) });
      resumed = false;
      c.nextStart = start + n; c.nextTs = nextTs;
      peakRss = Math.max(peakRss, process.memoryUsage().rss);
      partial(`import ${start + n}`);
      process.stderr.write(`${start + n}/${N} Hände, Import ${(c.tIng / 1000).toFixed(0)} s (CPU ${c.cIng.toFixed(0)} s)\n`);
    }
    res.generateSeconds = +(c.tGen / 1000).toFixed(1);
    res.ingestSeconds = +(c.tIng / 1000).toFixed(1);
    res.ingestHandsPerSecond = Math.round(c.added / (c.tIng / 1000));
    res.ingestCpuSeconds = +c.cIng.toFixed(1);
    res.ingestHandsPerCpuSecond = Math.round(c.added / c.cIng);
    mem('import');
    res.added = c.added;
    res.outOfOrderRebuilds = c.rebuilt;
    res.layout = LAYOUT;
    res.tableBytes = m.b.sizes ? m.b.sizes() : null;
    await m.close();
    mem('nach Import');
    st.done.import = true; partial('nach Import');
  }
  res.ingestBlocks = st.blocks;
  const m2 = await OpponentMemory.open(new SqliteBackend(file));
  const full = N <= 100000;
  if (!st.done.queries) {
    const keys = (await m2.players()).map((p) => p.key);
    const rng = new Rng(7);
    const cold = [], hist = [];
    for (let i = 0; i < 500; i++) { const k = keys[rng.int(keys.length)]; const t = now(); await m2.profile(k); cold.push(now() - t); }
    for (let i = 0; i < 50; i++) { const k = keys[rng.int(keys.length)]; const t = now(); await m2.handsOf(k); hist.push(now() - t); }
    res.profilesStored = keys.length;
    res.profileMs = { median: +q(cold, 0.5).toFixed(3), p95: +q(cold, 0.95).toFixed(3) };
    res.handHistoryMs = { median: +q(hist, 0.5).toFixed(2), p95: +q(hist, 0.95).toFixed(2) };
    mem('Abfragen');
    st.done.queries = true; partial('Abfragen');
  }
  if (!st.done.verify) {
    // Integrität: vollständig (Profile, Index, Population) bis 100.000 Hände, darüber Prüfsummen und Gültigkeit
    const t = now();
    const ver = await m2.verify({ profiles: full, storage: false }); // physische Prüfung getrennt (Vergleichbarkeit mit 0.3.0)
    res.verify = { full, ok: ver.ok, seconds: +((now() - t) / 1000).toFixed(1), hashErrors: ver.hashErrors.length, invalid: ver.invalid.length, profileMismatches: ver.profileMismatches.length };
    mem('verify');
    st.done.verify = true; partial('verify');
  }
  if (!st.done.integrity) {
    // 0.4.0: physische Integrität (quick_check, verwaiste Zuordnungen/Spieler)
    const t = now();
    const integ = m2.b.integrity();
    res.integrity = { ...integ, seconds: +((now() - t) / 1000).toFixed(1) };
    mem('Integrität');
    st.done.integrity = true; partial('Integrität');
  }
  if (!st.done.sample) {
    // 0.3.0: systematische Stichprobe – jedes 20. Profil vollständig aus Rohdaten neu berechnet (auch bei 1 Mio. Händen)
    const t = now();
    const vs = await m2.verifySample({ every: 20 });
    res.verifySample = { ok: vs.ok, sampled: vs.sampled, of: vs.profiles, offset: vs.offset, handsRecomputed: vs.hands, mismatches: vs.mismatches.length, indexErrors: vs.indexErrors.length, seconds: +((now() - t) / 1000).toFixed(1) };
    mem('Stichprobe');
    st.done.sample = true; partial('Stichprobe');
  }
  await m2.close();
  res.dbMB = +(statSync(file).size / 1048576).toFixed(1);
  // Export/Import-Rundreise (Stichprobe 2.000 Hände) mit Kompression
  const t = now();
  const sampleHands = readFileSync(sampleFile, 'utf8').split('\n').map((l) => JSON.parse(l));
  const text = handsToJsonl(sampleHands);
  const gz = await gzipText(text);
  const back = parseHandsJsonl(await gunzipText(gz), { file: 'scale.jsonl.gz' });
  res.jsonl = { hands: sampleHands.length, rawMB: +(text.length / 1048576).toFixed(2), gzipMB: +(gz.length / 1048576).toFixed(2), ratio: +(text.length / gz.length).toFixed(1), roundTripOk: back.hands.length === sampleHands.length && back.errors.length === 0, seconds: +((now() - t) / 1000).toFixed(2) };
  res.extrapolatedGzipMBPerMillion = +(res.jsonl.gzipMB * (1e6 / sampleHands.length)).toFixed(0);
  mem();
  res.peakRssMB = Math.round(peakRss / 1048576);
  res.memoryByPhase = phases;
  res.load = { note: 'Lastmittel (1 min) des ganzen Systems; cpuShare = CPU-Zeit des Prozesses / Wandzeit (1,0 = ein voller Kern)', samples: loadSamples.length,
    mean: loadSamples.length ? +(loadSamples.reduce((a, b) => a + b, 0) / loadSamples.length).toFixed(2) : null, max: loadSamples.length ? Math.max(...loadSamples) : null };
  session.ended = new Date().toISOString();
  res.sessions = st.sessions;
  res.passed = res.verify.ok && res.verifySample.ok && res.integrity.ok && res.jsonl.roundTripOk && res.added === N && res.profileMs.median <= 5;
  finished = true;
} catch (e) {
  res.error = String(e && e.stack || e);
  res.passed = false;
  session.error = res.error.slice(0, 500);
} finally {
  clearInterval(sampler);
  st.peakRss = peakRss; save();
  // Arbeitsverzeichnis nur nach vollständigem Lauf entfernen; ohne --work immer (temporär)
  if (!work || finished) rmSync(dir, { recursive: true, force: true });
}
writeFileSync(outFile, JSON.stringify(res, null, 1));
console.log(JSON.stringify(res, null, 1));
