// Arbeitspaket 9 (0.4.0): Effizienz ohne Qualitätsverlust belegen.
// Derselbe Satz synthetischer Hände wird abwechselnd (A B A B …) mit dem Code eines Vergleichsstands (Standard: Beginn 0.4.0,
// Commit 0ceda36) und dem aktuellen Code in je eine neue SQLite-Datei importiert und vollständig geprüft. Gemessen wird die
// CPU-Zeit des Prozesses (unter Parallellast aussagekräftiger als die Wandzeit, L-45) und die Wandzeit. Danach werden die
// Dateien zeilenweise verglichen: Hände (ID, Zeit, Prüfsumme, gespeicherte Bytes), Spieler, Zuordnungen, Profile, Metadaten
// – sie müssen identisch sein (gleiche Profile, gleiche Prüfsummen, Rohdaten unverändert).
// Aufruf: node tools/db-bench.js [ausgabe=tests/results/v04/db/effizienz.json] [--base=<rev>] [--hands=6000] [--players=600] [--reps=2]
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir, loadavg, cpus } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';

const SELF = new URL(import.meta.url).pathname;
const arg = (k, d) => { const x = process.argv.find((a) => a.startsWith(`--${k}=`)); return x ? x.slice(k.length + 3) : d; };

if (process.argv[2] === '--child') {
  // Kind: Import in Lieferungen à 2.500 Hände und vollständige Prüfung mit dem Code unter <root>
  const [root, handsFile, dbFile] = process.argv.slice(3);
  const { OpponentMemory } = await import(join(root, 'src/memory/memory.js'));
  const { SqliteBackend } = await import(join(root, 'src/memory/backends/sqlite.js'));
  const hands = readFileSync(handsFile, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const m = await OpponentMemory.open(new SqliteBackend(dbFile));
  const cpu = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1e6; };
  let t = performance.now(), c = cpu();
  for (let i = 0; i < hands.length; i += 2500) await m.ingest(hands.slice(i, i + 2500));
  const ingest = { wallS: +((performance.now() - t) / 1000).toFixed(2), cpuS: +(cpu() - c).toFixed(2) };
  t = performance.now(); c = cpu();
  const v = await m.verify({ storage: false });
  const verify = { wallS: +((performance.now() - t) / 1000).toFixed(2), cpuS: +(cpu() - c).toFixed(2), ok: v.ok };
  await m.close();
  console.log(JSON.stringify({ ingest, verify, peakRssMB: Math.round(process.resourceUsage().maxRSS / 1024) }));
  process.exit(0);
}

const outFile = process.argv.slice(2).find((x) => !x.startsWith('--')) || 'tests/results/v04/db/effizienz.json';
const rev = arg('base', '0ceda36'), NH = Number(arg('hands', 6000)), NP = Number(arg('players', 600)), REPS = Number(arg('reps', 2));
const git = (a, o = {}) => execFileSync('git', a, { stdio: ['ignore', 'pipe', 'ignore'], ...o });
const dir = mkdtempSync(join(tmpdir(), 'pai-bench-'));
const res = { tool: 'tools/db-bench.js', date: new Date().toISOString(), node: process.version, machine: { cpus: cpus().length },
  base: { rev, commit: git(['rev-parse', '--short', rev]).toString().trim() },
  current: { commit: git(['rev-parse', '--short', 'HEAD']).toString().trim(), uncommittedChanges: !!git(['status', '--porcelain', '--', 'src']).toString().trim() },
  hands: NH, players: NP, deliveries: 2500, order: [], runs: [], load: { start: loadavg().map((x) => +x.toFixed(2)) } };
try {
  // Vergleichsstand aus Git (nur src), Hände einmal erzeugen (Simulation, Generator des aktuellen Stands)
  const baseRoot = join(dir, 'base');
  execFileSync('mkdir', ['-p', baseRoot]);
  execFileSync('tar', ['-x', '-C', baseRoot], { input: git(['archive', '--format=tar', rev, 'src'], { maxBuffer: 1 << 28 }) });
  const curRoot = new URL('../', import.meta.url).pathname;
  const { generate } = await import('../src/sim/generate.js');
  const { publicView } = await import('../src/data/hand.js');
  const TYPES = ['tag', 'fish', 'lag', 'calling', 'nit', 'maniac'];
  const hands = generate({ seed: 'bench-0.4.0', players: [...Array(NP)].map((_, i) => ({ id: `B${i}`, type: TYPES[i % 6] })), hands: NH, sessionHands: 25, rotate: true }).hands.map(publicView);
  const handsFile = join(dir, 'hands.jsonl');
  writeFileSync(handsFile, hands.map((h) => JSON.stringify(h)).join('\n'));
  const files = {};
  for (let r = 0; r < REPS; r++) for (const [label, root] of (r % 2 ? [['aktuell', curRoot], ['Vergleich', baseRoot]] : [['Vergleich', baseRoot], ['aktuell', curRoot]])) {
    const f = join(dir, `${label}-${r}.db`);
    const p = spawnSync(process.execPath, ['--no-warnings', SELF, '--child', root, handsFile, f], { encoding: 'utf8', maxBuffer: 1 << 24 });
    if (p.status !== 0) throw new Error(`${label}: ${p.stderr.slice(-1000)}`);
    res.runs.push({ code: label, rep: r, loadavg1: +loadavg()[0].toFixed(2), ...JSON.parse(p.stdout.trim().split('\n').pop()) });
    res.order.push(label);
    files[label] = f;
    writeFileSync(outFile, JSON.stringify(res, null, 1));
  }
  // Zeilenweiser Vergleich der letzten Dateien beider Stände (ohne Protokolltabelle mit Zeitstempeln)
  const dump = (f) => {
    const db = new DatabaseSync(f, { readOnly: true });
    const out = {};
    for (const [t, order] of [['hands', 'rid'], ['players', 'pid'], ['hand_players', 'pid, ts, rid'], ['profiles', 'key'], ['meta', 'k'], ['hypotheses', 'id']]) {
      const h = createHash('sha256'); let n = 0;
      for (const row of db.prepare(`SELECT * FROM ${t} ORDER BY ${order}`).iterate()) { h.update(JSON.stringify(Object.values(row).map((v) => (v instanceof Uint8Array ? Buffer.from(v).toString('hex') : v)))); n++; }
      out[t] = { rows: n, sha256: h.digest('hex') };
    }
    db.close();
    return out;
  };
  const a = dump(files.Vergleich), b = dump(files.aktuell);
  res.comparison = { tables: Object.fromEntries(Object.keys(a).map((t) => [t, { rows: a[t].rows, identical: a[t].sha256 === b[t].sha256 && a[t].rows === b[t].rows }])) };
  res.comparison.allIdentical = Object.values(res.comparison.tables).every((x) => x.identical);
  const med = (xs) => { const s = [...xs].sort((x, y) => x - y); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
  const sum = {};
  for (const label of ['Vergleich', 'aktuell']) {
    const rs = res.runs.filter((x) => x.code === label);
    sum[label] = { ingestCpuS: +med(rs.map((x) => x.ingest.cpuS)).toFixed(2), ingestWallS: +med(rs.map((x) => x.ingest.wallS)).toFixed(2), verifyCpuS: +med(rs.map((x) => x.verify.cpuS)).toFixed(2), verifyWallS: +med(rs.map((x) => x.verify.wallS)).toFixed(2), verifyOk: rs.every((x) => x.verify.ok), peakRssMB: Math.max(...rs.map((x) => x.peakRssMB)) };
  }
  res.median = sum;
  res.ratio = { ingestCpu: +(sum.aktuell.ingestCpuS / sum.Vergleich.ingestCpuS).toFixed(3), verifyCpu: +(sum.aktuell.verifyCpuS / sum.Vergleich.verifyCpuS).toFixed(3) };
  res.passed = res.comparison.allIdentical && sum.aktuell.verifyOk && sum.Vergleich.verifyOk;
} catch (e) { res.error = String(e && e.stack || e); res.passed = false; }
finally { rmSync(dir, { recursive: true, force: true }); }
res.load.end = loadavg().map((x) => +x.toFixed(2));
writeFileSync(outFile, JSON.stringify(res, null, 1));
console.log(JSON.stringify({ median: res.median, ratio: res.ratio, comparison: res.comparison, error: res.error }, null, 1));
