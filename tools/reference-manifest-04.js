// Arbeitspaket 1 (0.4.0): Referenzsicherung. Erzeugt ein Prüfsummen-Manifest aller Referenzbestände (Modelle, Kalibratoren,
// Gegnergruppen, Seeds-Regel, Testpläne, strategische Rohdaten, Datenbankschemata, Prüfberichte) und den Bericht
// docs/REFERENZEN_0.4.md. Prüfung: node tools/reference-manifest-04.js --verify (alle Prüfsummen unverändert).
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { execSync } from 'node:child_process';

const VERIFY = process.argv.includes('--verify');
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
const walk = (d) => (existsSync(d) ? readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; }) : []);
const GROUPS = [
  ['Modelle 0.3.0 (Modul F, aktiv gbm-v6)', walk('models').filter((f) => !f.includes('ref-0.2.0'))],
  ['Modelle 0.2.0 (Referenz, aktiv ensemble-v8)', walk('models/ref-0.2.0')],
  ['Kalibratoren (0.3.0 aktiv, Kandidat 0.3.1)', walk('src/strategy/data')],
  ['Gegnergruppen und Seeds', ['tools/strategy-pools.js', 'tools/pools-0.3.js', 'tools/pools-0.4.js', 'tools/ml/config.js']],
  ['Testpläne (Präregistrierungen) und Kriterien', ['docs/STRATEGIE_VALIDIERUNG.md', 'docs/STRATEGIE_VALIDIERUNG_0.3.md', 'docs/STRATEGIE_VALIDIERUNG_0.3.1.md', 'docs/KALIBRIERUNG_0.3.md', 'docs/GEDAECHTNIS_KRITERIEN_0.3.md', 'docs/ABNAHMEKRITERIEN.md']],
  ['Strategische Rohdaten 0.2.0 (R1, R1b, R1c, R2c)', walk('tests/results/strategy')],
  ['Strategische Rohdaten 0.3.0 (test3, test4, robstudy, Kalibrierung, Diagnose)', ['test3', 'test4', 'robstudy', 'calib', 'diagnose'].flatMap((d) => walk(`tests/results/v03/${d}`)).concat(['tests/results/v03/calibration-report.json', 'tests/results/v03/calibration-report-adaptiveMl.json'])],
  ['ML-Vergleiche', walk('tests/results/ml-v03')],
  ['Datenbankschemata und Migration', ['docs/DATENBANKSCHEMA.md', 'src/memory/migrate.js', 'src/memory/backends/sqlite.js']],
  ['Prüfberichte', ['docs/AUDIT2.md', 'docs/AUDIT_0.2.0.md', 'docs/PRUEFRUNDE3.md', 'docs/PRUEFRUNDE_0.3.md']],
].map(([name, files]) => [name, files.filter((f) => existsSync(f)).sort()]);
const MANIFEST = 'tests/results/v04/referenzen.json';
if (VERIFY) {
  const m = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  let bad = 0, n = 0;
  for (const g of m.groups) for (const [f, h] of Object.entries(g.files)) { n++; if (!existsSync(f) || sha(f) !== h) { bad++; console.log('ABWEICHUNG', f); } }
  console.log(JSON.stringify({ verify: bad === 0, files: n, changed: bad }));
  process.exit(bad ? 1 : 0);
}
const git = (c) => execSync(`git ${c}`, { encoding: 'utf8' }).trim();
const branches = ['referenz/v0.1.0', 'referenz/v0.2.0', 'referenz/v0.3.0', 'referenz/v0.3.1-kandidat'].map((b) => { let c = null; try { c = git(`rev-parse ${b}`); } catch { try { c = git(`rev-parse origin/${b}`); } catch { /* fehlt */ } } return { branch: b, commit: c }; });
const out = { tool: 'tools/reference-manifest-04.js', date: new Date().toISOString(), head: git('rev-parse HEAD'), branches,
  seedRule: 'Tisch t eines Pools hat den Seed "<pool>-<t>" für alle Varianten (Duplicate-Seeds); Besetzung = t mod Anzahl Besetzungen; Hero-Entscheidungen mit Seed "<tisch-seed>:<ts>:<aktionsindex>"',
  groups: GROUPS.map(([name, files]) => ({ name, files: Object.fromEntries(files.map((f) => [f, sha(f)])) })) };
writeFileSync(MANIFEST, JSON.stringify(out, null, 1));
const repro = existsSync('tests/results/v04/repro.json') ? JSON.parse(readFileSync('tests/results/v04/repro.json', 'utf8')) : null;
const L = ['# Referenzsicherung 0.4.0 (Arbeitspaket 1)', '', `Erzeugt von \`tools/reference-manifest-04.js\` am ${out.date.slice(0, 10)}; Prüfung: \`node tools/reference-manifest-04.js --verify\`. Manifest mit allen Prüfsummen: \`${MANIFEST}\`.`, '',
  '## Referenzstände (unverändert, auf GitHub)', '', '| Stand | Zweig | Commit |', '|---|---|---|',
  ...branches.map((b) => `| ${b.branch.replace('referenz/', '')} | \`${b.branch}\` | \`${b.commit ? b.commit.slice(0, 12) : 'fehlt'}\` |`), '',
  'Der verworfene Kandidat 0.3.1 ist Teil des Stands 0.3.0 (Datei `src/strategy/data/fold-calibration-0.3.1-kandidat.js`, Varianten `pai-031`/`pai-031-noml` in `tools/strategy-eval-03.js`, Ergebnisse `tests/results/v03/test4/`) und zusätzlich als eigener Zweig gesichert.', '',
  `**Seeds:** ${out.seedRule}.`, '',
  '## Gesicherte Bestände', '', '| Gruppe | Dateien | Beispiel (Prüfsumme gekürzt) |', '|---|---|---|',
  ...out.groups.map((g) => { const e = Object.entries(g.files); return `| ${g.name} | ${e.length} | ${e.length ? `\`${e[0][0]}\` ${e[0][1].slice(0, 12)}…` : '–'} |`; }), '',
  '## Reproduzierbarkeit der strategischen Ergebnisse', ''];
if (repro) {
  L.push(`\`tools/repro-04.js\` (${repro.date.slice(0, 10)}): Die ersten ${repro.hands} Hände von Tisch 0 jeder gespeicherten Variante wurden mit dem heutigen Code neu gerechnet und Hand für Hand mit der gespeicherten Rohreihe verglichen. Zusätzlich bilden Variantenbeschreibungen der schaltbaren Engine 0.4.0 alte Varianten nach.`, '', '| Pool | gespeicherte Variante | neu gerechnet mit | Ergebnis |', '|---|---|---|---|');
  for (const c of repro.cases) L.push(`| ${c.pool} | ${c.stored} | \`${c.variant}\` | ${c.identical ? '✅ identisch' : `❌ ${c.differingHands} abweichende Hände (erste ${c.firstDifference})`} |`);
  L.push('', repro.allIdentical ? '**Alle Fälle identisch.** Insbesondere reproduziert die schaltbare Engine mit `FEATURES_021`, ohne Re-Raise-Modell, Regel `v2`, ohne gezielte Muster und mit `ensemble-v8` die Version 0.2.0 Hand für Hand – Grundlage der kontrollierten Ablationen (Arbeitspaket 2).' : '**Abweichungen vorhanden** – siehe Tabelle.');
} else L.push('Nicht ausgeführt.');
L.push('', 'Vollständige Neuberechnung aller Läufe: Warteschlangen `tests/results/v03/*/queue*.txt` bzw. `tests/results/strategy/` (Befehle in den Berichten), Auswertung `tools/strategy-compare-03.js`.');
writeFileSync('docs/REFERENZEN_0.4.md', L.join('\n') + '\n');
console.log('Manifest', MANIFEST, out.groups.map((g) => `${g.name}: ${Object.keys(g.files).length}`).join('; '));
