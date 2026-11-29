// Auswertung von test6 ausschließlich nach dem vorab festgelegten Plan (docs/KALIBRIERUNG_0.5.md, „Vollständiger Plan test6“).
// Geschrieben vor dem Abschluss von test6, ohne Einsicht in Ergebnisse; geprüft nur mit künstlichen Daten (--selbsttest).
// Ablauf: Vollständigkeit (120 Blöcke, Prüfsummen laut MANIFEST, Tischzahlen 376/376/100/100, 2.000 Hände, endliche Werte) →
// H0a (keine ungültige Entscheidung, kein Regel-/Chipfehler) → H1 (pai-050 − pai-040, gepaart je Tisch, zweiseitig) und H2
// (pai-040-noml − tag) mit Holm (α = 0,05, Familie H1, H2) → H1L (Mittel je Besetzung, 10 Besetzungen, t-Test) → N1 (untere 95-%-Grenze
// > −10 BB/100). Freigabe pai-050 nur bei H0a ∧ N1 ∧ H1 ∧ H1L (H1 in Richtung pai-050 besser); sonst bleibt pai-040 Standard.
// Aufruf: node tools/test6/evaluate.mjs [--selbsttest]
import { readFileSync, readdirSync, writeFileSync, mkdtempSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { oneSidedTTest, safeTInterval } from '../../src/math/statistics.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PLAN = { 'pai-050': 376, 'pai-040': 376, 'pai-040-noml': 100, tag: 100 };
const HANDS = 2000, ALPHA = 0.05, MARGIN = 10, LINEUPS = 10;
const twoSided = (xs) => { const t = oneSidedTTest(xs, 0); return { ...t, p: Math.min(1, 2 * Math.min(t.p, 1 - t.p)) }; };

export function evaluate(dir, { manifest = null } = {}) {
  const issues = [];
  const files = readdirSync(dir).filter((f) => /^(pai-050|pai-040|pai-040-noml|tag)-\d+\.json$/.test(f));
  if (manifest) for (const f of files) for (const x of ['', '.raw', '.folds', '.ms']) {
    const g = f.replace('.json', `${x}.json`);
    if (!existsSync(join(dir, g))) continue;
    const sha = createHash('sha256').update(readFileSync(join(dir, g))).digest('hex');
    if (manifest.blocksSecured[g] && manifest.blocksSecured[g] !== sha) issues.push(`Prüfsumme weicht ab: ${g}`);
  }
  const perTable = {};
  const tech = { decisions: 0, invalidDecisions: 0, illegalActionAttempts: 0, chipErrors: 0 };
  for (const v of Object.keys(PLAN)) {
    perTable[v] = new Map();
    for (const f of files.filter((x) => x.startsWith(`${v}-`) && new RegExp(`^${v}-\\d+\\.json$`).test(x))) {
      const r = JSON.parse(readFileSync(join(dir, f), 'utf8'));
      if (r.handsPerTable !== HANDS) issues.push(`${f}: ${r.handsPerTable} Hände je Tisch`);
      for (const t of r.perTable || []) {
        if (!Number.isFinite(t.bb100)) issues.push(`${f}: Tisch ${t.table} nicht endlich`);
        if (perTable[v].has(t.table)) issues.push(`${v}: Tisch ${t.table} doppelt`);
        perTable[v].set(t.table, t);
      }
      if (r.technical) for (const k of Object.keys(tech)) tech[k] += r.technical[k] || 0;
    }
    if (perTable[v].size !== PLAN[v]) issues.push(`${v}: ${perTable[v].size} Tische statt ${PLAN[v]}`);
    for (let t = 0; t < PLAN[v]; t++) if (!perTable[v].has(t)) { issues.push(`${v}: Tisch ${t} fehlt`); break; }
  }
  if (issues.length) return { complete: false, issues };
  const pair = (a, b, n) => Array.from({ length: n }, (_, t) => { const x = perTable[a].get(t), y = perTable[b].get(t); if (x.lineup !== y.lineup) throw new Error(`Besetzung Tisch ${t} verschieden`); return { t, lineup: x.lineup, d: x.bb100 - y.bb100 }; });
  const d1 = pair('pai-050', 'pai-040', PLAN['pai-050']), d2 = pair('pai-040-noml', 'tag', PLAN.tag);
  const H1 = { diff: 'pai-050 − pai-040', ...twoSided(d1.map((x) => x.d)), ci95: safeTInterval(d1.map((x) => x.d)).ci95 };
  const H2 = { diff: 'pai-040-noml − tag', ...twoSided(d2.map((x) => x.d)), ci95: safeTInterval(d2.map((x) => x.d)).ci95 };
  // Holm (zweiseitig, α = 0,05): kleineres p gegen α/2, größeres gegen α
  const fam = [['H1', H1], ['H2', H2]].sort((a, b) => a[1].p - b[1].p);
  let stop = false;
  fam.forEach(([, h], i) => { h.holmLevel = ALPHA / (fam.length - i); h.rejected = !stop && h.p <= h.holmLevel; if (!h.rejected) stop = true; });
  // H1L: Mittel je Besetzung (Tisch t ⇒ Besetzung t mod 10), t-Test über die 10 Besetzungen, gleiche Richtung wie H1
  const byL = new Map(); for (const x of d1) { const k = x.t % LINEUPS; (byL.get(k) || byL.set(k, []).get(k)).push(x.d); }
  const lm = [...byL.values()].map((a) => a.reduce((s, y) => s + y, 0) / a.length);
  const H1L = { lineups: lm.length, means: lm.map((x) => +x.toFixed(2)), ...twoSided(lm) };
  H1L.passed = H1L.p <= ALPHA && H1L.mean > 0;
  const N1 = { lower95: H1.ci95[0], margin: -MARGIN, passed: H1.ci95[0] > -MARGIN };
  const H0a = { ...tech, passed: tech.invalidDecisions === 0 && tech.illegalActionAttempts === 0 && tech.chipErrors === 0 };
  const H1better = H1.rejected && H1.mean > 0;
  const adopt = H0a.passed && N1.passed && H1better && H1L.passed;
  return { complete: true, plan: 'docs/KALIBRIERUNG_0.5.md', H0a, H1, H2, H1L, N1, decision: adopt ? 'pai-050 wird Standard (H0a ∧ N1 ∧ H1 ∧ H1L)' : 'pai-040 bleibt Standard', limitation: 'keine val05 (KALIBRIERUNG_0.5.md, methodische Einschränkung); gilt für pai-g-0.5.0, Übertragung auf 0.5.1 nach STRATEGIE_VERGLEICH_0.5.1.md' };
}

// Selbsttest mit künstlichen Blöcken (bekannter Effekt), ohne echte test6-Daten
function selftest() {
  const dir = mkdtempSync(join(tmpdir(), 't6-selbst-'));
  const lineup = (t) => `L${t % 10}`;
  const write = (v, from, n, f) => writeFileSync(join(dir, `${v}-${from}.json`), JSON.stringify({ handsPerTable: HANDS, technical: { decisions: 10, invalidDecisions: 0, illegalActionAttempts: 0, chipErrors: 0 }, perTable: Array.from({ length: n }, (_, i) => ({ table: from + i, lineup: lineup(from + i), hands: HANDS, bb100: f(from + i) })) }));
  const noise = (t, s) => Math.sin(t * 12.9898 + s) * 43758.5453 % 1 * 60;
  for (let s = 0; s < 376; s += 8) { write('pai-050', s, 8, (t) => 20 + noise(t, 1)); write('pai-040', s, 8, (t) => 5 + noise(t, 1) + noise(t, 2) * 0.3); }
  for (let s = 0; s < 100; s += 8) { const n = Math.min(8, 100 - s); write('pai-040-noml', s, n, (t) => 30 + noise(t, 3)); write('tag', s, n, (t) => noise(t, 3)); }
  const r = evaluate(dir);
  const ok = r.complete && r.H1.rejected && r.H1.mean > 0 && r.H1L.passed && r.N1.passed && r.H0a.passed && /pai-050 wird Standard/.test(r.decision);
  // Gegenprobe: kein Effekt ⇒ pai-040 bleibt; fehlender Block ⇒ unvollständig
  const dir2 = mkdtempSync(join(tmpdir(), 't6-selbst-'));
  for (let s = 0; s < 376; s += 8) { const w = (v, f) => writeFileSync(join(dir2, `${v}-${s}.json`), JSON.stringify({ handsPerTable: HANDS, technical: {}, perTable: Array.from({ length: 8 }, (_, i) => ({ table: s + i, lineup: lineup(s + i), bb100: f(s + i) })) })); w('pai-050', (t) => noise(t, 5)); w('pai-040', (t) => noise(t, 5) + (t % 2 ? 1 : -1)); }
  for (let s = 0; s < 100; s += 8) { const n = Math.min(8, 100 - s); for (const v of ['pai-040-noml', 'tag']) writeFileSync(join(dir2, `${v}-${s}.json`), JSON.stringify({ handsPerTable: HANDS, technical: {}, perTable: Array.from({ length: n }, (_, i) => ({ table: s + i, lineup: lineup(s + i), bb100: noise(s + i, 6) })) })); }
  const r2 = evaluate(dir2);
  const ok2 = r2.complete && /pai-040 bleibt/.test(r2.decision);
  writeFileSync(join(dir2, 'pai-050-0.json'), '{"handsPerTable":2000,"perTable":[]}');
  const r3 = evaluate(dir2);
  console.log(JSON.stringify({ selbsttest: ok && ok2 && !r3.complete, mitEffekt: r.decision, ohneEffekt: r2.decision, unvollstaendig: r3.issues?.slice(0, 2) }));
  process.exit(ok && ok2 && !r3.complete ? 0 : 1);
}

if (process.argv.includes('--selbsttest')) selftest();
else {
  const manifest = JSON.parse(readFileSync(join(ROOT, 'tools/test6/MANIFEST.json'), 'utf8'));
  const r = evaluate(join(ROOT, 'tests/results/v05/test6/blocks'), { manifest });
  if (!r.complete) { console.log(JSON.stringify({ complete: false, fehlend: r.issues.length, beispiel: r.issues.filter((x) => !/Tisch \d+ fehlt|Tische statt/.test(x)).slice(0, 3) })); process.exit(3); }
  writeFileSync(join(ROOT, 'tests/results/v05/test6/auswertung.json'), JSON.stringify(r, null, 2));
  console.log(JSON.stringify(r, null, 2));
}
