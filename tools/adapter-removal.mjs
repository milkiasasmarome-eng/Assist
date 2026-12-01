// Zwingender Nachweis AP3 (0.6.0): Traineradapter in einer isolierten Kopie tatsächlich entfernen und die verbleibende Anwendung prüfen.
// Testgerüst, verändert das Repository nicht. Je Szenario (PokerTrainer entfernt, PokerTH entfernt, beide entfernt):
//  1. Kopie von src/, app/, desktop/, models/, tests/ (ohne Ergebnisse) und Werkzeugen; Adapterdateien löschen (nicht nur abschalten)
//  2. Auflösung aller statischen Importe in src/, app/, desktop/ (keine fehlende Datei), Architekturprüfung tools/deps.js
//  3. alle Unit-Tests, die keinen entfernten Adapter importieren (Liste der ausgeschlossenen Adaptertests im Bericht)
//  4. Start beider Oberflächen im Browser (Chromium) aus der Kopie: keine Laufzeitfehler, entfernte Funktionen „nicht verfügbar“,
//     Import einer Handhistorie (pai.hands.jsonl/1, unabhängige Quelle) ins Gegnergedächtnis, Profilansicht, Integritätsprüfung
//  5. Mathematik: Referenzbenchmark (tools/benchmark-reference.js --verify) in der Kopie
// Aufruf: node tools/adapter-removal.mjs  → tests/results/v06/adapter-entfernung.json
import { cpSync, rmSync, mkdtempSync, existsSync, readFileSync, writeFileSync, readdirSync, statSync, symlinkSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve, relative, extname, normalize } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';

const ROOT = resolve(new URL('../', import.meta.url).pathname);
const SCENARIOS = {
  pokertrainer: ['src/data/adapters/pokertrainer.js', 'src/data/adapters/pokertrainer-events.js'],
  pokerth: ['src/data/adapters/pokerth-log.js', 'src/data/adapters/pokerth-reader.js', 'src/data/adapters/pokerth-textlog.js'],
};
SCENARIOS.beide = [...SCENARIOS.pokertrainer, ...SCENARIOS.pokerth];
const IMPORT_RX = /(?:import|export)[^'"]*?from\s+['"](\.[^'"]+)['"]|import\(\s*['"](\.[^'"]+)['"]\s*\)|require\(\s*['"](\.[^'"]+)['"]\s*\)/g;
const walk = (d, out = []) => { if (!existsSync(d)) return out; for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p, out); else out.push(p); } return out; };

// Prüfbefund H4: genau der committete Stand (git archive HEAD), nicht der laufende Arbeitsbaum; Commit und Tree im Bericht
const COMMIT = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
const TREE = spawnSync('git', ['rev-parse', 'HEAD^{tree}'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
function copyTree(dst) {
  const a = spawnSync('bash', ['-c', `git archive HEAD src app desktop models tests docs tools package.json | tar -x -C ${JSON.stringify(dst)}`], { cwd: ROOT, encoding: 'utf8' });
  if (a.status !== 0) throw new Error(`git archive: ${a.stderr}`);
  symlinkSync(join(ROOT, 'node_modules'), join(dst, 'node_modules'));
}

/** Statische Importe aller Dateien auflösen; zusätzlich transitive Abhängigkeit jeder Testdatei von entfernten Dateien. */
function resolveImports(dst, removed) {
  const missing = [];
  const deps = new Map();
  const files = [...walk(join(dst, 'src')), ...walk(join(dst, 'app')), ...walk(join(dst, 'desktop')), ...walk(join(dst, 'tests/unit')), ...walk(join(dst, 'tests/review3')), join(dst, 'tests/helpers.js')].filter((f) => /\.(m?js|cjs)$/.test(f));
  for (const f of files) {
    const out = [];
    for (const m of readFileSync(f, 'utf8').matchAll(IMPORT_RX)) {
      const t = resolve(dirname(f), m[1] || m[2] || m[3]);
      out.push(t);
      if (!existsSync(t) && !f.includes('/tests/')) missing.push(`${relative(dst, f)} → ${relative(dst, t)}`);
    }
    deps.set(f, out);
  }
  const removedAbs = new Set(removed.map((r) => join(dst, r)));
  const touches = (f, seen = new Set()) => { if (removedAbs.has(f)) return true; if (seen.has(f)) return false; seen.add(f); return (deps.get(f) || []).some((t) => touches(t, seen)); };
  const tests = walk(join(dst, 'tests/unit')).filter((f) => f.endsWith('.test.js'));
  return { missing, runnable: tests.filter((t) => !touches(t)), excluded: tests.filter((t) => touches(t)).map((t) => relative(dst, t)) };
}

async function browserChecks(dst, scenario) {
  const { chromium } = await import('playwright-core');
  const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.gz': 'application/gzip' };
  const server = createServer((req, res) => {
    const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([.][.][/\\])+/, '');
    const f = join(dst, p);
    if (!f.startsWith(dst) || !existsSync(f) || statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); res.end(readFileSync(f));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const BASE = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const checks = [];
  const ok = (name, cond, info = '') => checks.push({ name, ok: !!cond, info: String(info).slice(0, 300) });
  try {
    const page = await (await browser.newContext()).newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${BASE}/app/index.html`);
    await page.waitForFunction(() => window.__pai && window.__pai.mem, null, { timeout: 30000 });
    await page.click('button[data-view="data"]');
    await page.waitForSelector('#impAuth', { timeout: 15000 });
    const dataTxt = await page.locator('#main').innerText();
    const ptGone = SCENARIOS[scenario].some((f) => f.includes('pokertrainer')), thGone = SCENARIOS[scenario].some((f) => f.includes('pokerth'));
    ok('Hauptseite startet ohne Laufzeitfehler', errors.length === 0, errors.join(' | '));
    ok('PokerTrainer-Import: ' + (ptGone ? 'nicht verfügbar' : 'verfügbar'), ptGone ? /PokerTrainer-Sicherung\s+nicht verfügbar/.test(dataTxt) : (await page.locator('input[data-action="import-pt"]').count()) === 1);
    ok('PokerTH-Import: ' + (thGone ? 'nicht verfügbar' : 'verfügbar'), thGone ? /PokerTH-Handprotokoll[^\n]*nicht verfügbar/.test(dataTxt) : (await page.locator('input[data-action="import-pokerth"]').count()) === 1);
    // unabhängige Quelle: Handhistorie pai.hands.jsonl/1 (synthetische Partie, im Node-Teil der Kopie erzeugt)
    const gen = spawnSync(process.execPath, ['-e', `import('./src/sim/generate.js').then(async ({generate})=>{const {publicView}=await import('./src/data/hand.js');const {handsToJsonl}=await import('./src/data/jsonl.js');const P=[...Array(6)].map((_,i)=>({id:'q'+i,type:['tag','fish','lag','calling','nit','maniac'][i]}));process.stdout.write(handsToJsonl(generate({seed:'entf',players:P,hands:80,fixedTable:P.map(p=>p.id),muckLoser:true}).hands.map(publicView)))})`], { cwd: dst, encoding: 'utf8', maxBuffer: 1 << 26 });
    const jf = join(dst, 'hist.jsonl'); writeFileSync(jf, gen.stdout);
    await page.check('#impAuth');
    await page.setInputFiles('input[data-action="import-jsonl"]', jf);
    await page.waitForFunction(() => /neu|Fehler|abgelehnt/.test(document.getElementById('importOut')?.textContent || ''), null, { timeout: 30000 }).catch(() => {});
    const imp = `${await page.locator('#importOut').innerText().catch(() => '')} ${(await page.evaluate(() => window.__pai.log.slice(-3).join(' | ')))} [${gen.stdout.length} Bytes erzeugt${gen.status ? `, Fehler: ${gen.stderr.slice(0, 200)}` : ''}]`;
    const stored = await page.evaluate(async () => (await window.__pai.mem.verify()).hands ?? null).catch(() => null);
    ok('Import Handhistorie (unabhängige Quelle) ins Gegnergedächtnis', /80 neu/.test(imp) || stored === 80, `${imp} · gespeichert: ${stored}`);
    const players = await page.evaluate(async () => (await window.__pai.mem.players()).length);
    ok('Gegnerprofile aus der Handhistorie', players >= 5, `${players} Profile`);
    await page.click('button[data-action="verify"]');
    await page.waitForFunction(() => (document.getElementById('verifyOut')?.textContent || '').length > 5, null, { timeout: 30000 });
    ok('Datenbank-Integritätsprüfung', (await page.locator('#verifyOut').innerText()).startsWith('In Ordnung'), await page.locator('#verifyOut').innerText());
    await page.click('button[data-view="memory"]');
    ok('Gedächtnisansicht', /Gegner|Profil/.test(await page.locator('#main').innerText()));
    ok('Hauptseite nach Nutzung ohne Laufzeitfehler', errors.length === 0, errors.join(' | '));
    // Offline-Seite (Betriebsart A)
    const p2 = await (await browser.newContext()).newPage();
    const e2 = []; p2.on('pageerror', (e) => e2.push(e.message));
    await p2.goto(`${BASE}/app/offline.html`);
    await p2.waitForTimeout(1500);
    const opts = await p2.evaluate(() => [...document.querySelectorAll('#calLogGrammar option')].map((o) => o.value).filter(Boolean));
    ok('Offline-Seite startet ohne Laufzeitfehler', e2.length === 0, e2.join(' | '));
    ok('Textprotokoll-Grammatik: ' + (thGone ? 'keine wählbar' : 'PokerTH wählbar'), thGone ? opts.length === 0 : opts.includes('pokerth-1.1'), opts.join(','));
  } finally { await browser.close(); server.close(); }
  return checks;
}

const report = { tool: 'tools/adapter-removal.mjs', date: new Date().toISOString(), commit: COMMIT, tree: TREE, source: 'git archive HEAD', scenarios: {} };
for (const [name, removed] of Object.entries(SCENARIOS).filter(([k]) => !process.env.NUR || process.env.NUR === k)) {
  const dst = mkdtempSync(join(tmpdir(), `pai-ohne-${name}-`));
  try {
    copyTree(dst);
    for (const f of removed) rmSync(join(dst, f));
    const gone = removed.filter((f) => !existsSync(join(dst, f)));
    const { missing, runnable, excluded } = resolveImports(dst, removed);
    const deps = spawnSync(process.execPath, ['tools/deps.js'], { cwd: dst, encoding: 'utf8' });
    const t = spawnSync(process.execPath, ['--no-warnings', '--test', '--test-reporter=tap', ...runnable.map((f) => relative(dst, f))], { cwd: dst, encoding: 'utf8', maxBuffer: 1 << 28, timeout: 900000 });
    const count = (k) => Number((t.stdout.match(new RegExp(`^# ${k} (\\d+)`, 'm')) || [])[1] || 0);
    const fails = [...t.stdout.matchAll(/^not ok \d+ - (.+)$/gm)].map((m) => m[1]).slice(0, 10);
    const bench = spawnSync(process.execPath, ['tools/benchmark-reference.js', '--verify'], { cwd: dst, encoding: 'utf8', maxBuffer: 1 << 26 });
    const browser = await browserChecks(dst, name);
    report.scenarios[name] = {
      removed, deleted: gone.length === removed.length, unresolvedImports: missing, depsCheck: deps.status === 0,
      unitTests: { files: runnable.length, tests: count('tests'), pass: count('pass'), fail: count('fail'), failures: fails, excludedAdapterTests: excluded },
      math: { benchmarkVerify: bench.status === 0, out: bench.stdout.trim().slice(-200) }, browser,
      passed: gone.length === removed.length && !missing.length && deps.status === 0 && count('fail') === 0 && count('pass') > 0 && bench.status === 0 && browser.every((c) => c.ok),
    };
    process.stderr.write(`${name}: ${report.scenarios[name].passed ? 'bestanden' : 'NICHT bestanden'} (${count('pass')}/${count('tests')} Tests, ${excluded.length} Adaptertests ausgeschlossen)\n`);
  } finally { rmSync(dst, { recursive: true, force: true }); }
}
report.passed = Object.values(report.scenarios).every((s) => s.passed);
mkdirSync(join(ROOT, 'tests/results/v06'), { recursive: true });
writeFileSync(join(ROOT, 'tests/results/v06/adapter-entfernung.json'), JSON.stringify(report, null, 1));
console.log(JSON.stringify({ passed: report.passed, scenarios: Object.fromEntries(Object.entries(report.scenarios).map(([k, v]) => [k, { passed: v.passed, tests: `${v.unitTests.pass}/${v.unitTests.tests}`, excluded: v.unitTests.excludedAdapterTests.length, missing: v.unresolvedImports.length, browser: v.browser.filter((c) => !c.ok).map((c) => c.name) }])) }));
process.exitCode = report.passed ? 0 : 1;
