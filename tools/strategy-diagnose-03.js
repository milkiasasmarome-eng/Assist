// Nachträgliche Ursachenanalyse 0.3.0 (Strategie-Bericht 0.3.0, Abschnitt 6): gepaarte Vergleiche der Ablationsläufe
// (tests/results/v03/diagnose/, erzeugt im Arbeitsbaum mit tests/results/v03/diagnose/ablation.patch) gegen die eingefrorene
// Engine auf dev03 bzw. val03 (tests/results/v03/calib/*-robust). Nur Entwicklungs-/Validierungsdaten, kein test3/test4.
// Schreibt docs/STRATEGIE_DIAGNOSE_0.3.tabellen.md. Aufruf: node tools/strategy-diagnose-03.js
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tInterval } from '../src/math/statistics.js';

const R = (f) => new URL(`../tests/results/v03/${f}`, import.meta.url);
const raw = (f) => JSON.parse(readFileSync(R(f), 'utf8'));
const f1 = (x) => (x == null || !Number.isFinite(x) ? '–' : x.toFixed(1).replace('.', ','));
const tm = (a, H, T) => [...Array(T)].map((_, t) => { let s = 0; for (let i = 0; i < H; i++) s += a[t * H + i]; return (s / H) * 100; });
const RUNS = [
  ['dev03', 'calib/dev03-robust', 'diagnose/old', 'Engine vor der Prüfrunde (Stand acab72b, alle Korrekturen B-1–B-13 fehlen)'],
  ['dev03', 'calib/dev03-robust', 'diagnose/roles', 'Preflop-Rollen zurückgesetzt (B-4: Re-Raise- und Fold-Anteile wie 0.2.0, Kennzahl fourBet)'],
  ['dev03', 'calib/dev03-robust', 'diagnose/ties', 'Gleichstandsaufteilung je Stichprobe zurückgesetzt (q = need/equal)'],
  ['dev03', 'calib/dev03-robust', 'diagnose/ties-roles', 'Rollen und Gleichstände zurückgesetzt'],
  ['dev03', 'calib/dev03-robust', 'diagnose/multi', 'Mehrwege-Re-Raise (B-5) und Mindest-Raise (B-6/B-8) zurückgesetzt'],
  ['dev03', 'calib/dev03-robust', 'diagnose/noreraise', 'Re-Raise-Modell aus (PAI_RERAISE=0), sonst eingefrorene Engine'],
  ['dev03', 'calib/dev03-robust', 'calib/dev03-ml-robust', 'ML-Fold-Schätzung an (gbm-v6), eingefrorene Engine ohne Kalibrator'],
  ['dev03', 'calib/dev03-robust', 'diagnose/dev-020', 'PAI 0.2.0 Standard (Referenz, mit ML und ohne Kalibrator)'],
  ['val03', 'calib/val03-robust', 'diagnose/val-ties', 'Gleichstandsaufteilung zurückgesetzt'],
  ['val03', 'calib/val03-robust', 'diagnose/val-roles', 'Preflop-Rollen zurückgesetzt'],
  ['val03', 'calib/val03-robust', 'diagnose/val-forcecal', 'nicht übernommene Kalibratoren base/adaptive erzwungen (PAI_FORCECAL)'],
];
const L = ['<!-- erzeugt von tools/strategy-diagnose-03.js – nicht von Hand ändern -->', '',
  'Vergleichsbasis: `pai-robust` der eingefrorenen Engine `pai-g-0.3.0` ohne Fold-Kalibrator (dev03: 6 × 2.000 Hände, val03: 4 × 2.000), gleiche Seeds. Alle Ablationen ebenfalls ohne Kalibrator (`PAI_CAL=0`), außer der Zeile „erzwungen“ und der 0.2.0-Referenz.', '',
  '| Pool | Änderung gegenüber der eingefrorenen Engine | BB/100 Basis | BB/100 Ablation | gepaarte Differenz | 95-%-KI über Tische | „alle folden“ vorhergesagt / beobachtet |', '|---|---|---|---|---|---|---|'];
for (const [pool, base, abl, label] of RUNS) {
  if (!existsSync(R(`${abl}.raw.json`))) { L.push(`| ${pool} | ${label} | – | nicht ausgeführt | – | – | – |`); continue; }
  const H = 2000, T = pool === 'dev03' ? 6 : 4;
  const b = tm(raw(`${base}.raw.json`), H, T), a = tm(raw(`${abl}.raw.json`), H, T);
  const d = tInterval(a.map((x, i) => x - b[i]));
  const s = existsSync(R(`${abl}.json`)) ? raw(`${abl}.json`).foldAll : null;
  const mean = (xs) => xs.reduce((x, y) => x + y, 0) / xs.length;
  L.push(`| ${pool} | ${label} | ${f1(mean(b))} | ${f1(mean(a))} | ${f1(d.mean)} | [${f1(d.ci95[0])}; ${f1(d.ci95[1])}] | ${s ? `${s.meanPredicted} / ${s.observed}` : '–'} |`);
}
const bs = (f) => raw(`${f}.json`).foldAll;
L.push('', `Basis „alle folden“: dev03 ${bs('calib/dev03-robust').meanPredicted} / ${bs('calib/dev03-robust').observed}, val03 ${bs('calib/val03-robust').meanPredicted} / ${bs('calib/val03-robust').observed}.`);
writeFileSync(new URL('../docs/STRATEGIE_DIAGNOSE_0.3.tabellen.md', import.meta.url), L.join('\n') + '\n');
console.log(L.join('\n'));
