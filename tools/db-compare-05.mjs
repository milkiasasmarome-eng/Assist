// 0.5.0 Datenbankvergleich SQLite (Node, src/memory/backends/sqlite.js) gegen IndexedDB (Chromium, Desktop-Oberfläche) mit
// identischen Händen und Abfragen. Ergebnis: tests/results/v05/db/vergleich.json. Aufruf: node tools/db-compare-05.mjs [N=20000]
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { writeFileSync, mkdtempSync, statSync, mkdirSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
import { tmpdir, cpus, loadavg, totalmem } from 'node:os';
import { chromium } from 'playwright-core';
import { SqliteBackend } from '../src/memory/backends/sqlite.js';
import { runBench } from '../tests/bench/common.js';

const N = Number(process.argv[2] || 20000);
const ROOT = resolve(new URL('..', import.meta.url).pathname);
const dir = mkdtempSync(join(tmpdir(), 'pai-dbcmp-'));
const file = join(dir, 'bench.sqlite');
const load0 = loadavg()[0];
const sqlite = await runBench(new SqliteBackend(file), { N });
const sqliteBytes = ['', '-wal', '-shm'].reduce((a, s) => { try { return a + statSync(file + s).size; } catch { return a; } }, 0);

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  try { const p = join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (!p.startsWith(ROOT)) throw 0; await stat(p); res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); res.end(await readFile(p)); }
  catch { res.writeHead(404); res.end(); }
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium' });
const page = await browser.newPage();
await page.goto(`http://127.0.0.1:${server.address().port}/tests/bench/idb-bench.html?n=${N}`);
await page.waitForFunction(() => window.__result, null, { timeout: 3600000 });
const idb = await page.evaluate(() => window.__result);
await browser.close(); server.close();
if (idb.error) throw new Error(idb.error);
const keys = Object.keys(sqlite.sample);
const same = keys.filter((k) => sqlite.sample[k] === idb.sample[k]).length;
const firstDiff = keys.find((k) => sqlite.sample[k] !== idb.sample[k]);
if (firstDiff) writeFileSync(join(dir, 'diff.json'), JSON.stringify({ key: firstDiff, sqlite: JSON.parse(sqlite.sample[firstDiff]), idb: JSON.parse(idb.sample[firstDiff]) }, null, 1));
console.error('diff:', join(dir, 'diff.json'));
// Vergleich mit Toleranz: Ganzzahlen exakt, Gleitkommawerte relativ ≤ 1e-9; Felder außerhalb der Relevanz-Sicht getrennt
let maxRel = 0, nonRelDiff = 0, tolDiff = 0;
const cmp = (x, y, path) => {
  if (typeof x === 'number' && typeof y === 'number') {
    if (x === y) return;
    const rel = Math.abs(x - y) / Math.max(Math.abs(x), Math.abs(y), 1e-300);
    maxRel = Math.max(maxRel, rel);
    if (!Number.isInteger(x) || !Number.isInteger(y)) { if (rel > 1e-9) tolDiff++; } else tolDiff++;
    if (!path.includes('.rel')) nonRelDiff++;
    return;
  }
  if (x && y && typeof x === 'object' && typeof y === 'object') { for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) cmp(x[k], y[k], `${path}.${k}`); return; }
  if (x !== y) { tolDiff++; if (!path.includes('.rel')) nonRelDiff++; }
};
for (const k of keys) cmp(JSON.parse(sqlite.sample[k]), JSON.parse(idb.sample[k]), '');
const strip = ({ sample, ...r }) => r;
const out = {
  tool: 'tools/db-compare-05.js', date: new Date().toISOString(), hands: N,
  conditions: { cpus: cpus().length, cpuModel: cpus()[0].model, memGB: Math.round(totalmem() / 2 ** 30), loadavg1AtStart: +load0.toFixed(2), loadavg1AtEnd: +loadavg()[0].toFixed(2), node: process.version, chromium: browser.version?.() ?? 'n/a' },
  sqlite: { ...strip(sqlite), bytes: sqliteBytes }, indexeddb: strip(idb),
  profilesIdentical: `${same}/${keys.length}`, profileComparison: { keys: keys.length, bitIdentical: same, differencesBeyondTolerance: tolDiff, differencesOutsideRelevanceView: nonRelDiff, maxRelativeDifference: maxRel, tolerance: 1e-9 },
};
mkdirSync(join(ROOT, 'tests/results/v05/db'), { recursive: true });
writeFileSync(join(ROOT, 'tests/results/v05/db/vergleich.json'), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
