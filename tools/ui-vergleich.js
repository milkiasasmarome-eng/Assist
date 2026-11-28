// Erzeugt app/data/vergleich.json: lesbarer Vergleich früherer Strategie- und Modellversionen für die Oberfläche (Ansicht „Versionen“).
// Quelle sind ausschließlich vorhandene Ergebnisdateien der präregistrierten Messläufe; es wird nichts ergänzt oder geschätzt:
//  - jede Datei tests/results/**/ergebnis.json im Format der Messwerkzeuge 0.3 (pool, variants, paired, criteria),
//  - der zusammengeführte Abschlusslauf 0.2.0 tests/results/strategy/R2c.json (variants, paired; ohne Kriterien).
// Je Quelle wird die SHA-256-Prüfsumme festgehalten; der Unit-Test V4-U1 prüft, dass die Datei dem aktuellen Stand entspricht.
// Format /2 (0.4.0): zusätzlich `versions` – Übersicht 0.1.0 bis 0.4.0 (Zuordnung in VERSIONS; 0.4.0 „ausstehend“ bis test5 vorliegt).
// Aufruf: node tools/ui-vergleich.js [--check]   (--check: nur prüfen, Exit-Code 1 bei Abweichung)
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STANDARD_030 } from '../src/strategy/config.js';

export const FORMAT = 'pai.ui-vergleich/2';
const ROOT_DEFAULT = resolve(fileURLToPath(new URL('../', import.meta.url)));
export const OUT_REL = 'app/data/vergleich.json';
const LEGACY = ['tests/results/strategy/R2c.json'];

const r2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : null);
const r4 = (x) => (Number.isFinite(x) ? Math.round(x * 10000) / 10000 : null);
const ci = (c) => (Array.isArray(c) && c.length === 2 ? [r2(c[0]), r2(c[1])] : null);

function findResults(root) {
  const out = [];
  const walk = (d) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) { if (f !== 'tmp') walk(p); } else if (f === 'ergebnis.json') out.push(relative(root, p));
    }
  };
  if (existsSync(join(root, 'tests/results'))) walk(join(root, 'tests/results'));
  return out.sort();
}

function variantRow(id, v) {
  const info = v.info || {};
  const ml = info.ml !== undefined ? info.ml : v.ml && typeof v.ml === 'object' ? v.ml.version : v.ml ?? null;
  const fold = v.foldAll || v.foldCalibration || null;
  return {
    id, bb100: r2(v.bb100), ci95: ci(v.ci95),
    engine: info.engine ?? v.engine ?? null, ml: ml ?? null, mode: info.mode ?? v.mode ?? null, robustRule: info.robustRule ?? null,
    calibration: info.calibration ?? null,
    foldPredicted: fold ? r4(fold.meanPredicted) : null, foldObserved: fold ? r4(fold.observed) : null,
    ece: v.foldCalibrationBins ? r4(v.foldCalibrationBins.ece) : null,
    decisionMsP95: v.technical && v.technical.decisionMs ? r2(v.technical.decisionMs.p95) : null,
  };
}

/**
 * Zuordnung Version → Variante eines Laufs, nur über Kennung bzw. die in der Ergebnisdatei gespeicherten Angaben (Engine, ML-Modell,
 * Regel, Kalibrator). 0.4.0 zählt nur im Abschlusstest `test5` (Endergebnis); solange dessen Ergebnisdatei fehlt: „ausstehend“.
 */
export const VERSIONS = [
  { version: '0.1.0', label: '0.1.0 – Entscheidungen nur in Limp-Situationen, sonst wie der Referenz-Bot', match: (v) => v.id === 'pai-010' },
  { version: '0.2.0', label: '0.2.0 – Engine pai-g-0.2.1, ML-Modell ensemble-v8 (Referenzzweig referenz/v0.2.0)', match: (v) => v.engine === 'pai-g-0.2.1' && v.ml === 'ensemble-v8' },
  { version: '0.3.0', label: `${STANDARD_030.label} – Kennung ${STANDARD_030.id}`, match: (v) => v.engine === 'pai-g-0.3.0' && v.ml === STANDARD_030.mlModel && v.robustRule === STANDARD_030.robustRule && /^foldcal-0\.3\.0-/.test(v.calibration || '') },
  { version: '0.4.0', label: '0.4.0 – Endergebnis aus dem Abschlusstest test5 (Variante pai-040)', final: 'test5', match: (v) => v.id === 'pai-040' },
];
const PENDING_NOTE = 'Abschlusstest test5 noch nicht ausgewertet (keine Ergebnisdatei) – keine Endergebnisse. Validierungsläufe val04 sind Entwicklungsdaten und kein Endergebnis (docs/STRATEGIE_VALIDIERUNG_0.4.md).';

/** Übersicht je Version: Messungen (Lauf, Variante, BB/100, Intervall, Referenz-Bot im selben Lauf) oder Status ohne Zahlen. */
export function versionRows(runs) {
  return VERSIONS.map((V) => {
    const measured = [];
    for (const r of runs) {
      if (V.final && r.pool !== V.final) continue;
      const tag = r.variants.find((x) => x.id === 'tag');
      for (const v of r.variants.filter((x) => V.match(x))) measured.push({ run: r.id, variant: v.id, bb100: v.bb100, ci95: v.ci95, tag: tag ? tag.bb100 : null });
    }
    const status = measured.length ? 'gemessen' : V.final ? 'ausstehend' : 'nicht gemessen';
    return { version: V.version, label: V.label, status, measured, note: status === 'ausstehend' ? PENDING_NOTE : null };
  });
}

/** Kriterien flach: {id, comparison, diff, ci95, verdict, decision, passed}; verschachtelte (z. B. K7) je Vergleich. Auch Hypothesen (test5). */
function criteriaRows(criteria) {
  const out = [];
  for (const [id, c] of Object.entries(criteria || {})) {
    if (!c || typeof c !== 'object') continue;
    const p95 = x => (x.p95 && typeof x.p95 === 'object' ? Math.max(...Object.values(x.p95).filter(Number.isFinite)) : null);
    const label = (x) => x.comparison ?? x.text ?? (x.variant ? `Fold-Kalibrierung ${x.variant}` : p95(x) != null ? 'Entscheidungszeit (größtes 95-%-Quantil der Varianten)' : null);
    const flat = (cid, x) => out.push({
      id: cid, comparison: label(x), diff: x.variant ? null : r2(x.diff),
      foldPredicted: x.variant ? r4(x.meanPredicted) : null, foldObserved: x.variant ? r4(x.observed) : null, p95Ms: p95(x) != null ? r2(p95(x)) : null,
      ci95: ci(x.ci95), verdict: x.verdict ?? (x.calibrated === true ? 'kalibriert' : x.calibrated === false ? 'nicht kalibriert' : null),
      lineupCluster: x.lineupCluster ? x.lineupCluster.verdict ?? null : null, decision: x.decision ?? null,
      passed: typeof x.passed === 'boolean' ? x.passed : typeof x.belegt === 'boolean' ? x.belegt : null,
    });
    if ('passed' in c || 'comparison' in c || 'variant' in c || 'belegt' in c || 'text' in c) flat(id, c);
    else for (const [k, x] of Object.entries(c)) if (x && typeof x === 'object' && ('diff' in x || 'comparison' in x)) flat(`${id} (${k})`, { comparison: k, ...x });
  }
  return out;
}

function pairedRows(paired) {
  return Object.entries(paired || {}).map(([k, p]) => ({ comparison: k, diff: r2(p.diffBb100 ?? p.diff), ci95: ci(p.ci95), verdict: p.verdict ?? null, lineupCluster: p.lineupCluster ? p.lineupCluster.verdict ?? null : null }));
}

/** Baut den Vergleich aus den vorhandenen Ergebnisdateien (deterministisch, ohne Erzeugungszeit). */
export function buildVergleich(root = ROOT_DEFAULT) {
  const files = [...findResults(root), ...LEGACY.filter((f) => existsSync(join(root, f)))];
  const runs = [];
  for (const file of files) {
    const text = readFileSync(join(root, file));
    const j = JSON.parse(text);
    if (!j || typeof j.variants !== 'object') continue;
    runs.push({
      id: j.pool ?? file, file, sha256: createHash('sha256').update(text).digest('hex'), date: j.date ?? null,
      pool: j.pool ?? null, handsPerTable: j.handsPerTable ?? null, tables: j.tables ?? null, lineups: j.lineups ?? null,
      standard: j.standard ? j.standard.variant ?? null : null,
      variants: Object.entries(j.variants).map(([id, v]) => variantRow(id, v)),
      criteria: criteriaRows(j.criteria || j.hypotheses),
      // Paarvergleiche nur, wenn der Lauf keine Kriterien führt (Abschlusslauf 0.2.0, Robustheitsstudie); sonst stehen sie in den Kriterien
      paired: (j.criteria && Object.keys(j.criteria).length) || (j.hypotheses && Object.keys(j.hypotheses).length) ? [] : pairedRows(j.paired),
    });
  }
  runs.sort((a, b) => String(b.date).localeCompare(String(a.date)) || a.id.localeCompare(b.id));
  return {
    format: FORMAT, generatedBy: 'tools/ui-vergleich.js',
    note: 'Nur Werte aus vorhandenen Ergebnisdateien präregistrierter Messläufe (Simulator-Gegner, BB/100 mit 95-%-Intervall). Nicht ausgeführte Läufe erscheinen nicht.',
    versions: versionRows(runs),
    runs,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const data = JSON.stringify(buildVergleich(), null, 1) + '\n';
  const out = join(ROOT_DEFAULT, OUT_REL);
  if (process.argv.includes('--check')) {
    const cur = existsSync(out) ? readFileSync(out, 'utf8') : '';
    if (cur !== data) { console.error(`${OUT_REL} ist nicht aktuell – node tools/ui-vergleich.js ausführen`); process.exit(1); }
    console.log(`${OUT_REL} aktuell`);
  } else {
    mkdirSync(join(ROOT_DEFAULT, 'app/data'), { recursive: true });
    writeFileSync(out, data);
    const d = JSON.parse(data);
    console.log(`${OUT_REL}: ${d.runs.length} Läufe (${d.runs.map((r) => r.id).join(', ')})`);
  }
}
