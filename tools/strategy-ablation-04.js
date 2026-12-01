// Arbeitspaket 2/3/4 (0.4.0): Tabellen der kontrollierten Ablationen und Validierungsläufe aus den Ergebnisdateien
// (tests/results/v04/abl-dev, tests/results/v04/val). Gepaart je Tisch gegen die jeweilige Basis, t-Intervall über Tische.
// Schreibt docs/STRATEGIE_ABLATION_0.4.tabellen.md. Aufruf: node tools/strategy-ablation-04.js
// Prüfbefunde A3/B7 (0.4.0): Rohreihen werden auf Länge und endliche Werte geprüft; „identisch“ nur bei Gleichheit Hand für Hand;
// zusätzlich Intervall über die Besetzungen (Mittel je Besetzung, Besetzung aus perTable[].lineup) und Zahl der Vergleiche je Abschnitt.
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { safeTInterval as tInterval } from '../src/math/statistics.js';

const loadRaw = (file, T, H) => { const r = JSON.parse(readFileSync(file, 'utf8')); if (r.length !== T * H || !r.every((x) => typeof x === 'number' && Number.isFinite(x))) throw new Error(`${file}: ${r.length} Werte statt ${T * H} oder nicht endliche Werte`); return r; };

const f1 = (x) => (x == null || !Number.isFinite(x) ? '–' : x.toFixed(1).replace('.', ','));
const L = ['<!-- erzeugt von tools/strategy-ablation-04.js – nicht von Hand ändern -->', ''];
function section(title, dir, base, rows, H, T) {
  const R = (n) => `tests/results/v04/${dir}/${n}`;
  if (!existsSync(R(`${base}.raw.json`))) return;
  const tm = (a) => [...Array(T)].map((_, t) => { let s = 0; for (let i = 0; i < H; i++) s += a[t * H + i]; return (s / H) * 100; });
  const bRaw = loadRaw(R(`${base}.raw.json`), T, H), b = tm(bRaw);
  const lineups = JSON.parse(readFileSync(R(`${base}.json`), 'utf8')).perTable.map((p) => p.lineup);
  const byLineup = (d) => { const g = new Map(); d.forEach((x, t) => { if (!g.has(lineups[t])) g.set(lineups[t], []); g.get(lineups[t]).push(x); }); return [...g.values()].map((v) => v.reduce((a, c) => a + c, 0) / v.length); };
  const nCmp = rows.filter(([n]) => n !== base && existsSync(R(`${n}.raw.json`))).length;
  const mean = (x) => x.reduce((s, y) => s + y, 0) / x.length;
  L.push(`### ${title}`, '', `Basis \`${base}\`: ${f1(mean(b))} BB/100 (${T} Tische × ${H} Hände, gepaart je Tisch).`, '',
    '| Variante | Änderung gegenüber der Basis | BB/100 | Differenz | 95-%-KI über Tische | 95-%-KI über Besetzungen | Urteil | eigene Bets/Raises je Entscheidung | „alle folden“ vorhergesagt / beobachtet | Re-Raise vorhergesagt / beobachtet |', '|---|---|---|---|---|---|---|---|---|---|');
  for (const [name, label] of rows) {
    if (!existsSync(R(`${name}.raw.json`))) { L.push(`| \`${name}\` | ${label} | nicht ausgeführt | | | | | | | |`); continue; }
    const j = JSON.parse(readFileSync(R(`${name}.json`), 'utf8'));
    const aRaw = loadRaw(R(`${name}.raw.json`), T, H), a = tm(aRaw);
    if (j.perTable && j.perTable.some((p, t) => p.lineup !== lineups[t])) throw new Error(`${name}: andere Besetzungen als die Basis`);
    const diffs = a.map((x, i) => x - b[i]);
    const d = tInterval(diffs), dl = tInterval(byLineup(diffs));
    const same = aRaw.every((x, i) => x === bRaw[i]);
    const v = same ? 'identisch (Hand für Hand)' : d.ci95[0] > 0 ? 'besser' : d.ci95[1] < 0 ? 'schlechter' : 'nicht unterscheidbar';
    const vl = same ? '–' : `[${f1(dl.ci95[0])}; ${f1(dl.ci95[1])}]`;
    const fa = j.foldAll || {};
    L.push(`| \`${name}\` (\`${j.variant}\`) | ${label} | ${f1(j.bb100)} | ${name === base ? '–' : f1(d.mean)} | ${name === base ? '–' : `[${f1(d.ci95[0])}; ${f1(d.ci95[1])}]`} | ${name === base ? '–' : vl} | ${name === base ? '–' : v} | ${fa.n != null ? (fa.n / j.technical.decisions).toFixed(3).replace('.', ',') : '–'} | ${fa.meanPredicted ?? '–'} / ${fa.observed ?? '–'} | ${fa.raisePredicted ?? '–'} / ${fa.raiseObserved ?? '–'} |`);
  }
  L.push('', `${nCmp} Vergleiche gegen die Basis, unkorrigierte 95-%-Intervalle (beschreibend; bei ${nCmp} Vergleichen ist im Mittel etwa ${f1(nCmp * 0.05)} „besser“/„schlechter“ allein durch Zufall zu erwarten). Intervall über Besetzungen: Mittel je Besetzung, ${new Set(lineups).size} Besetzungen.`, '');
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
  ['q-rr-ties', '+ Re-Raise-Modell und exakte Gleichstände zusammen (Prüfbefund B6)'],
  ['p-v030-ohne-rr', 'alle Komponenten 0.3.0 außer dem Re-Raise-Modell (Prüfbefund B6)'],
], 2000, 12);
section('Ohne ML auf `dev03` (Rückfall, Arbeitspaket 4)', 'abl-dev', 'c-v021-noml', [
  ['c-v021-noml', 'Basis: 0.2.0 ohne ML (Regel v2)'],
  ['k-noml-ctx', 'Regel ctx'],
  ['l-noml-base', 'mathematisches Basismodell (keine Anpassung)'],
  ['m-noml-adaptive', 'adaptiv ohne Robustheitsprüfung'],
  ['n-noml-cal', 'mit Kalibrator 0.4.0 (angepasst auf dev03); verfälscht durch Prüfbefund B2 (Scheinanpassung), nicht verwertbar'],
], 2000, 12);
const V = existsSync('tests/results/v04/val') ? readdirSync('tests/results/v04/val').filter((f) => f.endsWith('.raw.json')).map((f) => f.replace('.raw.json', '')) : [];
if (V.length) section('Validierung auf `val04` (6 Besetzungen, nie zur Entwicklung verwendet)', 'val', 'v021-ens8', V.map((n) => [n, n]), 2000, 12);
writeFileSync('docs/STRATEGIE_ABLATION_0.4.tabellen.md', L.join('\n') + '\n');
console.log(L.join('\n'));
