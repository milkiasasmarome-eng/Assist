// Architekturprüfung (Teil von „npm run check“). Prüft statisch über die Importe aller Programmdateien:
//  R1 Kern ohne Trainer-Bezug: kein Programmcode unter src/ nennt ein Trainingsprogramm; Trainer sind reine Daten (src/layouts/<ordner>/).
//  R2 Aufnahme ohne Analyse: src/capture/* und die Oberfläche (app/app.js, statisch) erreichen keine Erkennungs-, Auswertungs-,
//     Statistik- oder Rückblickmodule.
//  R3 Hauptprozess lädt keine Auswertungsmodule direkt (nur in getrennten Threads: desktop/auswertung.mjs, desktop/archiv-dienst.mjs).
//  R4 Keine ausgeschlossenen Funktionen: keine Module für Strategie, Coach, Betriebsarten, Live-Empfehlung, Solver, Spielsteuerung, ML.
//  R5 Keine Netzzugriffe im Programmcode (fetch, XMLHttpRequest, WebSocket, node:http/https/net/tls/dgram).
//  R6 Laufzeitabhängigkeiten nur aus der freigegebenen Liste.
//  R7 Erreichbarkeit: jede Datei unter src/ wird von einem Einstiegspunkt (Desktop, Oberfläche, Werkzeuge) oder einem Test erreicht.
// Aufruf: node tools/deps.mjs [--json]   Ergebnis 0 = bestanden, 1 = Verstoß.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const rel = (p) => relative(ROOT, p).split(sep).join('/');
const walk = (d) => (existsSync(d) ? readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; }) : []);
const CODE = /\.(m?js|cjs)$/;
const files = ['src', 'app', 'desktop', 'tools', 'tests'].flatMap((d) => walk(join(ROOT, d))).filter((f) => CODE.test(f) && !f.includes(`${sep}node_modules${sep}`));
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');

/** Importe einer Datei (statisch, dynamisch mit festem Pfad, require, Worker-Hilfen R('src/…') und modUrl('src/…')). */
function importsOf(file) {
  const src = stripComments(readFileSync(file, 'utf8'));
  const out = { static: [], dynamic: [] };
  const add = (kind, spec) => {
    if (!spec || spec.startsWith('node:') || /^[a-z@]/.test(spec) && !spec.startsWith('src/')) { out[kind].push({ spec, ext: true }); return; }
    const base = spec.startsWith('src/') ? ROOT : dirname(file);
    out[kind].push({ spec, path: rel(resolve(base, spec)) });
  };
  for (const m of src.matchAll(/^\s*(?:import|export)\s[^'"`]*?from\s*['"]([^'"]+)['"]/gm)) add('static', m[1]);
  for (const m of src.matchAll(/^\s*import\s*['"]([^'"]+)['"]/gm)) add('static', m[1]);
  for (const m of src.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)) add('dynamic', m[1]);
  for (const m of src.matchAll(/\brequire\(\s*['"]([^'"]+)['"]\s*\)/g)) add('static', m[1]);
  for (const m of src.matchAll(/\b(?:R|modUrl)\(\s*['"](src\/[^'"]+)['"]\s*\)/g)) add('dynamic', m[1]);
  for (const m of src.matchAll(/new Worker\(\s*path\.join\(__dirname,\s*['"]([^'"]+)['"]\)/g)) add('dynamic', m[1]);
  return { ...out, code: src };
}
const graph = new Map(files.map((f) => [rel(f), importsOf(f)]));
function closure(start, { dynamic = false } = {}) {
  const seen = new Set(), stack = [...start];
  while (stack.length) {
    const f = stack.pop();
    if (seen.has(f) || !graph.has(f)) continue;
    seen.add(f);
    const g = graph.get(f);
    for (const i of [...g.static, ...(dynamic ? g.dynamic : [])]) if (i.path) stack.push(i.path);
  }
  return seen;
}

const violations = [], warnings = [];
const v = (rule, text) => violations.push({ rule, text });

// R1 – Kern ohne Trainer-Bezug (nur Programmcode; Profile unter src/layouts/<ordner>/ sind Daten)
for (const [f, g] of graph) if (f.startsWith('src/') && /pokerth|pokertrainer|pypoker|pokerstars|ggpoker|partypoker|winamax/i.test(g.code)) v('R1', `${f} nennt ein Trainingsprogramm im Programmcode`);

// R2 – Aufnahme ohne Analyse
const ANALYSIS = /^src\/(pipeline|stats|review|archive|memory|observations|identity|patterns|math|export|layouts)\/|^src\/vision\/(recognize|textlog|textlog-run|reconstruct|ocr-log|to-memory|regions|layout|image|png)\.js$/;
for (const start of ['src/capture/recorder.js', 'src/capture/rec-store.js', 'app/app.js']) {
  for (const f of closure([start])) if (ANALYSIS.test(f)) v('R2', `${start} erreicht statisch ${f}`);
}
const appDyn = graph.get('app/app.js').dynamic.map((i) => i.path);
if (appDyn.some((p) => p !== 'app/kalibrierung.js')) v('R2', `app/app.js lädt dynamisch: ${appDyn.join(', ')}`);

// R3 – Hauptprozess
const mainImp = graph.get('desktop/main.cjs');
const allowedMain = new Set(['src/capture/rec-store.js', 'src/core/version.js', 'desktop/archiv-dienst.mjs', 'desktop/auswertung.mjs', 'desktop/preload.cjs']);
for (const i of [...mainImp.static, ...mainImp.dynamic]) if (i.path && !allowedMain.has(i.path)) v('R3', `desktop/main.cjs lädt ${i.path}`);
for (const i of mainImp.static) if (i.ext && !['electron'].includes(i.spec) && !i.spec.startsWith('node:')) v('R3', `desktop/main.cjs: externe Abhängigkeit ${i.spec}`);

// R4 – ausgeschlossene Funktionen
const EXCLUDED = /(^|\/)(strategy|coach|modes|live|solver|autoplay|bot-control|steuerung|ml|models|overlay|realtime|echtzeit)(\/|\.js$)/i;
for (const f of graph.keys()) if (!f.startsWith('tests/') && !f.startsWith('tools/') && EXCLUDED.test(f)) v('R4', `ausgeschlossenes Modul vorhanden: ${f}`);
for (const [f, g] of graph) if (!f.startsWith('tests/')) for (const i of [...g.static, ...g.dynamic]) if (i.path && EXCLUDED.test(i.path)) v('R4', `${f} importiert ${i.path}`);
for (const d of ['models', 'src/strategy', 'src/coach', 'src/modes']) if (existsSync(join(ROOT, d))) v('R4', `Ordner ${d} vorhanden`);

// R5 – Netzzugriffe
const NET = /\bfetch\s*\(|XMLHttpRequest|new\s+WebSocket|['"]node:(https?|net|tls|dgram|http2)['"]|require\(['"](https?|net|tls|dgram)['"]\)/;
for (const [f, g] of graph) if (/^(src|app|desktop)\//.test(f) && NET.test(g.code)) v('R5', `${f} enthält einen Netzzugriff`);

// R6 – Laufzeitabhängigkeiten
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const ALLOWED_DEPS = { 'tesseract.js': 'Texterkennung des Protokollbereichs (Apache-2.0)', '@tesseract.js-data/eng': 'englische Sprachdaten für tesseract.js (Apache-2.0)' };
for (const d of Object.keys(pkg.dependencies || {})) if (!ALLOWED_DEPS[d]) v('R6', `nicht freigegebene Laufzeitabhängigkeit ${d}`);
if (pkg.devDependencies && Object.keys(pkg.devDependencies).length) warnings.push(`devDependencies: ${Object.keys(pkg.devDependencies).join(', ')} (nicht im Paket)`);

// R7 – Erreichbarkeit
const entries = [...graph.keys()].filter((f) => f.startsWith('desktop/') || f.startsWith('app/') || f.startsWith('tools/'));
const reachProg = closure(entries, { dynamic: true });
const reachTests = closure([...graph.keys()].filter((f) => f.startsWith('tests/unit/')), { dynamic: true });
const srcFiles = [...graph.keys()].filter((f) => f.startsWith('src/'));
const onlyTests = srcFiles.filter((f) => !reachProg.has(f) && reachTests.has(f));
const unused = srcFiles.filter((f) => !reachProg.has(f) && !reachTests.has(f));
for (const f of unused) v('R7', `${f} wird von keinem Einstiegspunkt und keinem Test erreicht (entfernen)`);
for (const f of onlyTests) warnings.push(`${f}: nur von Tests verwendet (Bestandstests der Baseline)`);

const report = { ok: violations.length === 0, files: graph.size, src: srcFiles.length, program: [...reachProg].filter((f) => f.startsWith('src/')).length, onlyTests: onlyTests.length, violations, warnings, dependencies: ALLOWED_DEPS };
if (process.argv.includes('--json')) console.log(JSON.stringify(report, null, 1));
else {
  console.log(`Architekturprüfung: ${report.ok ? 'bestanden' : 'VERSTOSS'} – ${graph.size} Dateien, ${srcFiles.length} unter src/ (${report.program} im Programm, ${onlyTests.length} nur in Tests)`);
  for (const x of violations) console.log(`  [${x.rule}] ${x.text}`);
  for (const w of warnings) console.log(`  Hinweis: ${w}`);
}
process.exit(report.ok ? 0 : 1);
