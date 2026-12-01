// Regressionstests zu Prüfbericht A (0.4.0: Mathematik, Statistik, Kalibrierung). Je bestätigtem Befund mindestens ein Test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { oneSidedTTest, safeTInterval, studentTQuantile, betaQuantile } from '../../src/math/statistics.js';
import { featureVector, makeCalibrator } from '../../src/strategy/calibration.js';
import { TargetedTracker } from '../../src/patterns/targeted.js';

const PLAN = { 'pai-040': 100, 'pai-020': 100, tag: 50, 'pai-040-noml': 50 };
const H = 10;
/** Synthetisches Ergebnisverzeichnis im Format von tools/strategy-eval-03.js (ein Wert je Hand, BB). */
function synth(spec) {
  const dir = mkdtempSync(join(tmpdir(), 'pai-cmp-'));
  for (const [v, { tables, value, pool = 'test5', lineup = (t) => `L${t % 10}` }] of Object.entries(spec)) {
    const raw = [];
    for (let t = 0; t < tables; t++) for (let i = 0; i < H; i++) raw.push(value(t, i));
    const perTable = [...Array(tables)].map((_, t) => ({ table: t, lineup: lineup(t), hands: H, bb100: 0 }));
    writeFileSync(join(dir, `${v}.raw.json`), JSON.stringify(raw));
    writeFileSync(join(dir, `${v}.json`), JSON.stringify({ pool, variant: v, handsPerTable: H, tables, bb100: 0, perTable,
      technical: { invalidDecisions: 0, illegalActionAttempts: 0, chipErrors: 0, decisionMs: { p95: 100 } } }));
  }
  return dir;
}
const noise = (t, i) => (((t * 7919 + i * 104729) % 1000) / 1000 - 0.5) * 4;
const run = (dir, ...extra) => spawnSync(process.execPath, ['tools/strategy-compare-04.js', dir, String(H), ...extra], { encoding: 'utf8' });
const base = () => ({
  'pai-020': { tables: PLAN['pai-020'], value: noise },
  'pai-040': { tables: PLAN['pai-040'], value: noise },
  tag: { tables: PLAN.tag, value: (t, i) => noise(t, i) - 1 },
  'pai-040-noml': { tables: PLAN['pai-040-noml'], value: (t, i) => noise(t, i) + noise(t + 3, i) * 0.1 },
});

test('V4-A1 entartete Reihen (SD 0): kein Abbruch, H1 belegt bei identischer Strategie, H2 nicht belegt bei identischem Rückfall', () => {
  const t1 = oneSidedTTest([0, 0, 0, 0], -10);
  assert.equal(t1.degenerate, true); assert.equal(t1.p, 0); assert.equal(t1.t, Infinity);
  const t2 = oneSidedTTest([0, 0, 0], 0);
  assert.equal(t2.p, 1);
  assert.deepEqual(safeTInterval([3, 3, 3]).ci95, [3, 3]);
  const spec = base(); spec['pai-040-noml'] = { tables: 50, value: (t, i) => noise(t, i) - 1 }; // ≡ tag
  const dir = synth(spec);
  try {
    const r = run(dir);
    assert.equal(r.status, 0, r.stderr);
    const out = JSON.parse(readFileSync(join(dir, 'ergebnis.json'), 'utf8'));
    assert.equal(out.hypotheses.H1.belegt, true); assert.equal(out.hypotheses.H1.degenerate, true); assert.equal(out.hypotheses.H1.identicalHands, true);
    assert.equal(out.hypotheses.H2.belegt, false); assert.equal(out.hypotheses.H2.p, 1);
    assert.equal(out.releaseCondition, false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('V4-A2 vorab festgelegte Tischzahlen, Pools und Besetzungen werden erzwungen', () => {
  const short = base(); short['pai-040'].tables = 20; short['pai-020'].tables = 20;
  let dir = synth(short);
  try { const r = run(dir); assert.equal(r.status, 2); assert.match(r.stderr, /vorab festgelegter 100/); } finally { rmSync(dir, { recursive: true, force: true }); }
  const missing = base(); delete missing.tag;
  dir = synth(missing);
  try { const r = run(dir); assert.equal(r.status, 2); assert.match(r.stderr, /Hauptvariante tag fehlt/); } finally { rmSync(dir, { recursive: true, force: true }); }
  const pool = base(); pool.tag.pool = 'val04';
  dir = synth(pool);
  try { const r = run(dir); assert.equal(r.status, 2); assert.match(r.stderr, /Pool/); } finally { rmSync(dir, { recursive: true, force: true }); }
  const lu = base(); lu.tag.lineup = (t) => `X${t % 10}`;
  dir = synth(lu);
  try { const r = run(dir); assert.equal(r.status, 2); assert.match(r.stderr, /Besetzungen/); } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('V4-A3 nicht endliche Werte in Rohreihen führen zum Abbruch (Vergleichs- und Ablationswerkzeug)', () => {
  const spec = base(); spec['pai-040'].value = (t, i) => (t === 3 && i === 2 ? NaN : noise(t, i));
  const dir = synth(spec);
  try { const r = run(dir); assert.equal(r.status, 2); assert.match(r.stderr, /nicht endliche/); } finally { rmSync(dir, { recursive: true, force: true }); }
  const src = readFileSync('tools/strategy-ablation-04.js', 'utf8');
  assert.match(src, /r\.length !== T \* H \|\| !r\.every/);
  assert.match(src, /identisch \(Hand für Hand\)/);
});

test('V4-A4 Kalibrierungsmerkmale mit „=“ im Wert werden am ersten „=“ getrennt (Laufzeit und Anpassung gleich)', async () => {
  assert.deepEqual(featureVector(0.5, { size: 's>=1.2' }, ['size=s>=1.2']), [1]);
  assert.deepEqual(featureVector(0.5, { size: 's<0.5' }, ['size=s>=1.2']), [0]);
  const fit = readFileSync('tools/calibration/fit.js', 'utf8');
  assert.match(fit, /const splitFeature = \(f\) => \{ const i = f\.indexOf\('='\)/);
  assert.match(fit, /ständig 0/);
  // bestehende Kalibratoren: Gewicht des Merkmals 0 ⇒ Vorhersage unabhängig von der Korrektur
  for (const f of ['fold-calibration-0.3.1-kandidat', 'fold-calibration-0.4.0-noml']) {
    const data = (await import(`../../src/strategy/data/${f}.js`)).default;
    const m = data.models.base; const i = m.features.indexOf('size=s>=1.2');
    assert.equal(m.weights[i], 0, f);
    const c = makeCalibrator(data);
    const ctx = { street: 'flop', multi: 'multi', heroRaise: 'raise', heroIP: 'ip', pre3: 'none' };
    assert.equal(c.predict(0.37, { ...ctx, size: 's>=1.2' }, 'base'), c.predict(0.37, { ...ctx, size: 's0.5-0.8' }, 'base'));
  }
});

test('V4-A5 fit.js überschreibt keine Berichte früherer Versionen und führt mit der Zieldatei zusammen', () => {
  const r = spawnSync(process.execPath, ['tools/calibration/fit.js', 'tests/results/v04/abl-dev/c-v021-noml.calib.jsonl', 'tests/results/v04/val/v021-noml.calib.jsonl'], { encoding: 'utf8' });
  assert.equal(r.status, 2); assert.match(r.stderr, /--report/);
  const fit = readFileSync('tools/calibration/fit.js', 'utf8');
  assert.match(fit, /pathToFileURL\(resolve\(OUT_FILE\)\)/);
  assert.match(fit, /filter\(\(\[k\]\) => adopted\[k\]\)/);
});

test('V4-A7 Holm-angepasstes Intervall wird zum Niveau 1 − 2·Stufe ausgegeben; H1L über Besetzungen ist Freigabebedingung', () => {
  const dir = synth(base());
  try {
    const r = run(dir); assert.equal(r.status, 0, r.stderr);
    const out = JSON.parse(readFileSync(join(dir, 'ergebnis.json'), 'utf8'));
    for (const h of ['H1', 'H2']) {
      const x = out.hypotheses[h]; assert.ok(Array.isArray(x.holmCi));
      if (x.holmLevel < 0.025) assert.ok(x.holmCi[0] <= x.ci95[0] + 1e-9 && x.holmCi[1] >= x.ci95[1] - 1e-9);
    }
    assert.equal(out.hypotheses.H1.H1L.lineups, 10);
    assert.equal(typeof out.hypotheses.H1.H1L.belegt, 'boolean');
    assert.equal(out.releaseCondition, out.hypotheses.H0a.passed && out.hypotheses.H0b.passed && out.hypotheses.H1.belegt && out.hypotheses.H1.H1L.belegt && out.hypotheses.H2.belegt);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('V4-A8 t-Quantil auch für extreme p genau (relative Abbruchschranke)', () => {
  // df = 1 (Cauchy): t_p = tan(π (p − 0,5))
  for (const p of [1 - 1e-6, 1 - 1e-8, 1 - 1e-10]) {
    const exact = Math.tan(Math.PI * (p - 0.5));
    assert.ok(Math.abs(studentTQuantile(p, 1) / exact - 1) < 1e-5, `p=${p}: ${studentTQuantile(p, 1)} vs ${exact}`);
  }
  assert.ok(Math.abs(studentTQuantile(0.975, 49) - 2.009575234) < 1e-8);
  assert.ok(betaQuantile(1e-30, 0.5, 0.5) > 0);
});

test('V4-A9 gezielte Muster: belastbar und zugleich ausgeschlossen wird als „widersprüchlich“ berichtet', () => {
  const tr = new TargetedTracker('sim/x');
  const id = Object.keys(tr.states)[0];
  tr.states[id].status = 'belastbar'; tr.states[id].exclusion.excluded = true;
  assert.equal(tr.evidenceState(id), 'widersprüchlich');
  tr.states[id].exclusion.excluded = false;
  assert.equal(tr.evidenceState(id), 'vorhanden');
});
