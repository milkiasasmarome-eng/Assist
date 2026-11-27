// Arbeitspaket 2/3/4 (0.4.0): Tabellen der kontrollierten Ablationen und Validierungsläufe aus den Ergebnisdateien
// (tests/results/v04/abl-dev, tests/results/v04/val). Gepaart je Tisch gegen die jeweilige Basis, t-Intervall über Tische.
// Schreibt docs/STRATEGIE_ABLATION_0.4.tabellen.md. Aufruf: node tools/strategy-ablation-04.js
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { tInterval } from '../src/math/statistics.js';

const f1 = (x) => (x == null || !Number.isFinite(x) ? '–' : x.toFixed(1).replace('.', ','));
const L = ['<!-- erzeugt von tools/strategy-ablation-04.js – nicht von Hand ändern -->', ''];
function section(title, dir, base, rows, H, T) {
  const R = (n) => `tests/results/v04/${dir}/${n}`;
  if (!existsSync(R(`${base}.raw.json`))) return;
  const tm = (a) => [...Array(T)].map((_, t) => { let s = 0; for (let i = 0; i < H; i++) s += a[t * H + i]; return (s / H) * 100; });
  const b = tm(JSON.parse(readFileSync(R(`${base}.raw.json`), 'utf8')));
  const mean = (x) => x.reduce((s, y) => s + y, 0) / x.length;
  L.push(`### ${title}`, '', `Basis \`${base}\`: ${f1(mean(b))} BB/100 (${T} Tische × ${H} Hände, gepaart je Tisch).`, '',
    '| Variante | Änderung gegenüber der Basis | BB/100 | Differenz | 95-%-KI über Tische | Urteil | eigene Bets/Raises je Entscheidung | „alle folden“ vorhergesagt / beobachtet | Re-Raise vorhergesagt / beobachtet |', '|---|---|---|---|---|---|---|---|---|');
  for (const [name, label] of rows) {
    if (!existsSync(R(`${name}.raw.json`))) { L.push(`| \`${name}\` | ${label} | nicht ausgeführt | | | | | | |`); continue; }
    const j = JSON.parse(readFileSync(R(`${name}.json`), 'utf8'));
    const a = tm(JSON.parse(readFileSync(R(`${name}.raw.json`), 'utf8')));
    const d = tInterval(a.map((x, i) => x - b[i]));
    const v = d.ci95[0] > 0 ? 'besser' : d.ci95[1] < 0 ? 'schlechter' : d.sd === 0 ? 'identisch' : 'nicht unterscheidbar';
    const fa = j.foldAll || {};
    L.push(`| \`${name}\` (\`${j.variant}\`) | ${label} | ${f1(j.bb100)} | ${name === base ? '–' : f1(d.mean)} | ${name === base ? '–' : `[${f1(d.ci95[0])}; ${f1(d.ci95[1])}]`} | ${name === base ? '–' : v} | ${fa.n != null ? (fa.n / j.technical.decisions).toFixed(3).replace('.', ',') : '–'} | ${fa.meanPredicted ?? '–'} / ${fa.observed ?? '–'} | ${fa.raisePredicted ?? '–'} / ${fa.raiseObserved ?? '–'} |`);
  }
  L.push('');
}
section('Ablationen auf `dev03` ausgehend von 0.2.0 (je eine Komponente von 0.3.0 hinzugefügt)', 'abl-dev', 'a-v021-ens8', [
  ['a-v021-ens8', 'Basis: schaltbare Engine mit Verhalten 0.2.1 und ensemble-v8 (≡ 0.2.0, Hand für Hand geprüft)'],
  ['j-v030-full', 'alle Komponenten 0.3.0 (≡ Standard 0.3.0 `pai-ctx-ml`)'],
  ['b-v021-gbm', 'ML-Modell gbm-v6 statt ensemble-v8'],
  ['c-v021-noml', 'ohne ML'],
  ['d-rr', '+ Re-Raise-Modell'],
  ['e-roles', '+ Preflop-Rollen-Fold-Anteile (B-4)'],
  ['f-ties', '+ exakte Gleichstandsaufteilung'],
  ['g-rel', '+ Relevanz-Sicht (S7)'],
  ['h-tgt', '+ gezielte Muster im Range-Modell (S8)'],
  ['i-ctx', '+ Robustheitsregel ctx'],
], 2000, 12);
section('Ohne ML auf `dev03` (Rückfall, Arbeitspaket 4)', 'abl-dev', 'c-v021-noml', [
  ['c-v021-noml', 'Basis: 0.2.0 ohne ML (Regel v2)'],
  ['k-noml-ctx', 'Regel ctx'],
  ['l-noml-base', 'mathematisches Basismodell (keine Anpassung)'],
  ['m-noml-adaptive', 'adaptiv ohne Robustheitsprüfung'],
  ['n-noml-cal', 'mit Kalibrator 0.4.0 (angepasst auf dev03)'],
], 2000, 12);
const V = existsSync('tests/results/v04/val') ? readdirSync('tests/results/v04/val').filter((f) => f.endsWith('.raw.json')).map((f) => f.replace('.raw.json', '')) : [];
if (V.length) section('Validierung auf `val04` (6 Besetzungen, nie zur Entwicklung verwendet)', 'val', 'v021-ens8', V.map((n) => [n, n]), 2000, 12);
writeFileSync('docs/STRATEGIE_ABLATION_0.4.tabellen.md', L.join('\n') + '\n');
console.log(L.join('\n'));
