// Führt Tischblöcke einer Variante (tools/strategy-eval-03.js … --von N) zu einer Ergebnisdatei zusammen (0.4.0).
// Prüft: gleiche Variante, gleicher Pool, gleiche Hände je Tisch, gleiche Stichprobenzahl und gleiche Engine-Angaben in allen
// Blöcken; Tische lückenlos 0 … n−1 ohne Überschneidung; Rohreihen passend zur Tischzahl und endlich. Bricht sonst mit Exit-Code 2 ab.
// Aufruf: node tools/merge-chunks-04.js <ziel.json> <block1.json> <block2.json> …
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const [target, ...parts] = process.argv.slice(2);
const fail = (m) => { console.error(`Abbruch: ${m}`); process.exit(2); };
if (!target || !parts.length) fail('Aufruf: node tools/merge-chunks-04.js <ziel.json> <block.json> …');
const stem = (f) => f.replace(/\.json$/, '');
const load = (f) => JSON.parse(readFileSync(f, 'utf8'));
const chunks = parts.map((f) => {
  const j = load(f);
  const raw = load(`${stem(f)}.raw.json`);
  const folds = existsSync(`${stem(f)}.folds.json`) ? load(`${stem(f)}.folds.json`) : [];
  const ms = existsSync(`${stem(f)}.ms.json`) ? load(`${stem(f)}.ms.json`) : null;
  if (raw.length !== j.tables * j.handsPerTable) fail(`${f}: ${raw.length} Werte statt ${j.tables * j.handsPerTable}`);
  if (!raw.every((x) => typeof x === 'number' && Number.isFinite(x))) fail(`${f}: nicht endliche Werte`);
  if (j.technical.decisions && !ms) fail(`${f}: Entscheidungszeiten (.ms.json) fehlen`);
  // Zeiten gibt es nur für gültige Entscheidungen (ungültige werden gezählt und als H0a gemeldet, nicht zeitlich gemessen)
  const timed = j.technical.decisions - (j.technical.invalidDecisions || 0);
  if (ms && ms.length !== timed) fail(`${f}: ${ms.length} Zeiten statt ${timed} gültiger Entscheidungen`);
  return { f, j, raw, folds, ms, from: j.firstTable ?? 0 };
}).sort((a, b) => a.from - b.from);
const k0 = chunks[0].j;
const same = (k) => JSON.stringify(k);
for (const c of chunks) {
  for (const key of ['variant', 'pool', 'handsPerTable', 'samples', 'tool']) if (c.j[key] !== k0[key]) fail(`${c.f}: ${key} ${c.j[key]} statt ${k0[key]}`);
  if (same(c.j.info) !== same(k0.info)) fail(`${c.f}: abweichende Engine-/Modellangaben (info)`);
}
let next = 0;
for (const c of chunks) {
  if (c.from !== next) fail(`Tische nicht lückenlos: Block ${c.f} beginnt bei ${c.from}, erwartet ${next}`);
  c.j.perTable.forEach((p, i) => { if (p.table !== c.from + i) fail(`${c.f}: Tischnummer ${p.table} statt ${c.from + i}`); });
  next = c.from + c.j.tables;
}
const H = k0.handsPerTable, T = next;
const raw = chunks.flatMap((c) => c.raw), folds = chunks.flatMap((c) => c.folds), ms = chunks.flatMap((c) => c.ms || []).sort((a, b) => a - b);
const sum = (k) => chunks.reduce((a, c) => a + (c.j.technical[k] || 0), 0);
const riv = chunks.reduce((a, c) => ({ d: a.d + (c.j.riverCallFold?.decisions || 0), e: a.e + (c.j.riverCallFold?.errors || 0) }), { d: 0, e: 0 });
const meanP = folds.length ? folds.reduce((a, x) => a + x[0], 0) / folds.length : null;
const out = {
  tool: k0.tool, pool: k0.pool, variant: k0.variant, handsPerTable: H, tables: T, firstTable: 0, samples: k0.samples, date: new Date().toISOString(), info: k0.info,
  hands: raw.length, bb100: (raw.reduce((a, b) => a + b, 0) / raw.length) * 100,
  technical: { decisions: sum('decisions'), invalidDecisions: sum('invalidDecisions'), illegalActionAttempts: sum('illegalActionAttempts'), chipErrors: sum('chipErrors'), adaptedDecisions: sum('adaptedDecisions'),
    decisionMs: ms.length ? { median: +ms[Math.floor(ms.length / 2)].toFixed(2), p95: +ms[Math.floor(ms.length * 0.95)].toFixed(2), max: +ms[ms.length - 1].toFixed(1) } : null },
  riverCallFold: riv.d ? { decisions: riv.d, errors: riv.e, errorRate: +(riv.e / riv.d).toFixed(4) } : null,
  foldAll: folds.length ? { n: folds.length, meanPredicted: +meanP.toFixed(4), observed: +(folds.reduce((a, x) => a + x[1], 0) / folds.length).toFixed(4),
    brier: +(folds.reduce((a, x) => a + (x[0] - x[1]) ** 2, 0) / folds.length).toFixed(4),
    raisePredicted: folds[0][2] != null ? +(folds.reduce((a, x) => a + (x[2] ?? 0), 0) / folds.length).toFixed(4) : null, raiseObserved: +(folds.reduce((a, x) => a + x[3], 0) / folds.length).toFixed(4) } : null,
  perTable: chunks.flatMap((c) => c.j.perTable), seconds: +chunks.reduce((a, c) => a + c.j.seconds, 0).toFixed(1),
  chunks: chunks.map((c) => ({ file: c.f, firstTable: c.from, tables: c.j.tables, date: c.j.date })),
};
writeFileSync(target, JSON.stringify(out, null, 1));
writeFileSync(`${stem(target)}.raw.json`, JSON.stringify(raw));
if (folds.length) writeFileSync(`${stem(target)}.folds.json`, JSON.stringify(folds));
if (ms.length) writeFileSync(`${stem(target)}.ms.json`, JSON.stringify(chunks.flatMap((c) => c.ms || [])));
console.log(`${k0.variant}: ${T} Tische aus ${chunks.length} Blöcken, ${out.bb100.toFixed(1)} BB/100`);
