// Gemeinsamer Ablauf des Datenbankvergleichs (Node: SQLite, Browser: IndexedDB) – identische Hände, identische Abfragen.
import { generate } from '../../src/sim/generate.js';
import { OpponentMemory } from '../../src/memory/memory.js';
import { Rng } from '../../src/core/rng.js';
import { canonical } from '../../src/core/hash.js';

const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const stats = (a) => ({ median: +q(a, 0.5).toFixed(3), p95: +q(a, 0.95).toFixed(3), max: +Math.max(...a).toFixed(3), n: a.length });

export async function runBench(backend, { N = 20000, NP = 2000, chunk = 5000, lookups = 500, sampleKeys = 200 } = {}) {
  const TYPES = ['tag', 'fish', 'lag', 'calling', 'nit', 'maniac']; // wie tools/scale-test.js
  const players = [...Array(NP)].map((_, i) => ({ id: `S${i}`, type: TYPES[i % 6] }));
  const m = await OpponentMemory.open(backend);
  const t0 = performance.now();
  let added = 0, ts = Date.UTC(2026, 0, 1);
  for (let start = 0; start < N; start += chunk) {
    const { hands } = generate({ seed: `dbcmp-${start}`, players, hands: Math.min(chunk, N - start), sessionHands: 25, rotate: true, startTs: ts });
    ts = hands[hands.length - 1].ts + 3600000;
    for (let i = 0; i < hands.length; i += 1000) added += (await m.ingest(hands.slice(i, i + 1000))).added;
  }
  const ingestS = (performance.now() - t0) / 1000;
  const keys = (await m.players()).map((p) => p.key).sort();
  const rng = new Rng('dbcmp-lookup');
  const lat = [];
  for (let i = 0; i < lookups; i++) { const k = keys[rng.int(keys.length)]; const t = performance.now(); await m.profile(k); lat.push(performance.now() - t); }
  const hist = [];
  for (let i = 0; i < 50; i++) { const k = keys[rng.int(keys.length)]; const t = performance.now(); await m.handsOf(k); hist.push(performance.now() - t); }
  const tv = performance.now(); const ver = await m.verify(); const verifyS = (performance.now() - tv) / 1000;
  const sample = {};
  for (let i = 0; i < Math.min(sampleKeys, keys.length); i++) { const k = keys[Math.floor(i * keys.length / sampleKeys)]; sample[k] = canonical(await m.rawProfile(k)); }
  await m.close();
  return { added, players: keys.length, ingestS: +ingestS.toFixed(1), handsPerS: Math.round(added / ingestS), profileMs: stats(lat), handHistoryMs: stats(hist), verifyOk: !!ver.ok, verifyS: +verifyS.toFixed(1), sample };
}
