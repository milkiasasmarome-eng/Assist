// Arbeitspaket 1 (0.4.0): Reproduzierbarkeit der gespeicherten Strategie-Ergebnisse. Rechnet für jede gespeicherte Variante die
// ersten N Hände von Tisch 0 (Duplicate-Seed "<pool>-0") mit dem heutigen Code neu und vergleicht sie Hand für Hand mit der
// Rohreihe (gerundet auf 4 Stellen wie gespeichert). Zusätzlich: Variantenbeschreibungen 0.4.0, die eine alte Variante exakt
// nachbilden sollen (x:v021-ens8 ≡ pai-020, x:v030-full ≡ pai-ctx-ml usw.).
// Aufruf: node tools/repro-04.js [N=300]  → tests/results/v04/repro.json
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const N = Number(process.argv[2] || 300);
const CASES = [
  ['test3', 'tag', 'tag'], ['test3', 'pai-010', 'pai-010'], ['test3', 'pai-020', 'pai-020'], ['test3', 'pai-base', 'pai-base'],
  ['test3', 'pai-adaptive', 'pai-adaptive'], ['test3', 'pai-robust', 'pai-robust'], ['test3', 'pai-ctx', 'pai-ctx'],
  ['test3', 'pai-robust-ml', 'pai-robust-ml'], ['test3', 'pai-ctx-ml', 'pai-ctx-ml'],
  ['test4', 'pai-030', 'pai-030'], ['test4', 'pai-031', 'pai-031'], ['test4', 'pai-031-noml', 'pai-031-noml'],
  // Nachbildung alter Varianten durch die schaltbare Engine 0.4.0
  ['test3', 'pai-020', 'x:v021-ens8'], ['test3', 'pai-ctx-ml', 'x:v030-full'], ['test3', 'pai-ctx', 'x:f=030,rr=1,rule=ctx,tgt=1,ml=none,cal=act'],
  ['test3', 'pai-robust', 'x:f=030,rr=1,rule=v2,tgt=1,ml=none,cal=act'], ['test3', 'pai-base', 'x:f=030,rr=1,rule=v2,tgt=1,ml=none,cal=act,mode=base'],
  // Eingefrorene Konfigurationen 0.4.0 (src/strategy/config.js) gegen die gespeicherten Läufe auf dev03, in denen Relevanz-Sicht und
  // gezielte Muster nie auslösen (Hand für Hand identisch erwartet)
  ['dev03', 'a-v021-ens8', 'pai-040', 'v04/abl-dev'], ['dev03', 'c-v021-noml', 'pai-040-noml', 'v04/abl-dev'], ['dev03', 'l-noml-base', 'pai-040-base', 'v04/abl-dev'],
];
mkdirSync('tests/results/v04', { recursive: true });
const out = { tool: 'tools/repro-04.js', date: new Date().toISOString(), hands: N, table: 0, cases: [] };
for (const [pool, stored, variant, dir = `v03/${pool}`] of CASES) {
  const ref = JSON.parse(readFileSync(`tests/results/${dir}/${stored}.raw.json`, 'utf8')).slice(0, N);
  const f = `/tmp/repro-${pool}-${variant.replace(/[^a-z0-9-]/gi, '_')}.json`;
  const t0 = Date.now();
  execFileSync('node', ['tools/strategy-eval-03.js', pool, String(N), '1', variant, f], { stdio: 'pipe', maxBuffer: 1 << 26 });
  const now = JSON.parse(readFileSync(f.replace(/\.json$/, '.raw.json'), 'utf8'));
  let diff = 0, first = -1;
  for (let i = 0; i < N; i++) if (now[i] !== ref[i]) { diff++; if (first < 0) first = i; }
  const c = { pool, stored, variant, identical: diff === 0, differingHands: diff, firstDifference: first, seconds: (Date.now() - t0) / 1000 };
  out.cases.push(c);
  console.log(`${pool} ${stored.padEnd(13)} ← ${variant.padEnd(45)} ${c.identical ? 'identisch' : `ABWEICHUNG (${diff}, erste ${first})`} ${c.seconds.toFixed(0)} s`);
}
out.allIdentical = out.cases.every((c) => c.identical);
writeFileSync('tests/results/v04/repro.json', JSON.stringify(out, null, 1));
console.log(out.allIdentical ? 'Alle Fälle identisch.' : 'Abweichungen vorhanden.');
