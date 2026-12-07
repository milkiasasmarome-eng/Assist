// Reproduzierbarer Build des portablen Desktop-Pakets „Poker-Handarchiv“. Kostenlos: Electron (MIT) und @electron/packager
// (BSD-2-Clause) über „npm exec“, keine Codesignierung, keine Installation. Aufruf: node tools/build.mjs [win32|linux] [x64] [--allow-dirty]
// Läuft unter Windows (PowerShell, docs/BUILD-ANLEITUNG.md) und Linux; ZIP unter Windows mit tar.exe, sonst mit zip.
// Ergebnis in dist/: Poker-Handarchiv-<plattform>-<arch>/ (Programmordner), Poker-Handarchiv-<version>-<plattform>-<arch>.zip,
// SHA256SUMS.txt und BUILD.json (auch im Programmordner).
// Ins Paket kommen nur: desktop/ (Hauptprozess, Preload, Threads), app/ (Oberfläche), die von einem Einstiegspunkt erreichten Module
// unter src/ (tools/deps.mjs, Regel R7) samt mitgelieferter Profile, die zur Texterkennung nötigen npm-Pakete (ohne Netzbibliotheken),
// Lizenztexte und Dokumentation. Tests, Werkzeuge, Aufzeichnungen und Nutzerdaten werden nie verpackt.
import { cpSync, mkdirSync, rmSync, existsSync, writeFileSync, readFileSync, readdirSync, statSync, createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERSION, PRODUCT, APP_ID, SCHEMA } from '../src/core/version.js';

const ELECTRON = '45.2.3';   // fest (Release 04.11.2026)
const PACKAGER = '20.3.0';   // fest (Release 11.08.2026)
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const platform = process.argv[2] || 'win32';
const arch = process.argv[3] || 'x64';
const out = join(root, 'dist');
const stage = join(out, 'stage');
const run = (cmd, args, o = {}) => execFileSync(cmd, args, { encoding: 'utf8', ...o });
const isWin = process.platform === 'win32';
// npm ohne Shell aufrufen (unter Windows ist npx eine .cmd-Datei, die execFile nicht direkt starten kann): npm-cli.js über node
function npmCli() {
  const cands = [process.env.npm_execpath, join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js'), join(dirname(process.execPath), '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js')];
  const f = cands.find((c) => c && /npm-cli\.js$/.test(c) && existsSync(c));
  if (!f) throw new Error('npm-cli.js nicht gefunden (Node.js mit npm installieren oder über „npm run build:windows“ starten)');
  return f;
}

// 1. Ausgangslage: Architekturprüfung bestanden, Arbeitsbaum sauber (eindeutiger Build-Commit)
const deps = JSON.parse(run(process.execPath, [join(root, 'tools', 'deps.mjs'), '--json']));
if (!deps.ok) throw new Error(`Architekturprüfung nicht bestanden: ${JSON.stringify(deps.violations)}`);
const commit = run('git', ['-C', root, 'rev-parse', 'HEAD']).trim();
const dirty = run('git', ['-C', root, 'status', '--porcelain', '--', 'app', 'src', 'desktop', 'docs', 'package.json']).trim() !== '';
if (dirty && !process.argv.includes('--allow-dirty')) throw new Error('Nicht eingecheckte Änderungen in app/src/desktop/docs – Build-Commit wäre nicht eindeutig (--allow-dirty erzwingt)');

// 2. Bühne
rmSync(stage, { recursive: true, force: true });
mkdirSync(join(stage, 'web'), { recursive: true });
for (const f of ['main.cjs', 'preload.cjs', 'archiv-dienst.mjs', 'auswertung.mjs']) cpSync(join(root, 'desktop', f), join(stage, f));
writeFileSync(join(stage, 'package.json'), JSON.stringify({ name: 'pai-handarchiv', productName: PRODUCT, version: VERSION, description: 'Programmunabhängiges Poker-Handarchiv (offline)', main: 'main.cjs', private: true, license: 'UNLICENSED' }, null, 2));
cpSync(join(root, 'app'), join(stage, 'web', 'app'), { recursive: true });
// nur erreichte Module (Programm, nicht Tests) und die Profildaten
const srcFiles = listProgramSources();
for (const f of srcFiles) { mkdirSync(dirname(join(stage, 'web', f)), { recursive: true }); cpSync(join(root, f), join(stage, 'web', f)); }
for (const d of readdirSync(join(root, 'src', 'layouts'), { withFileTypes: true })) if (d.isDirectory()) cpSync(join(root, 'src', 'layouts', d.name), join(stage, 'web', 'src', 'layouts', d.name), { recursive: true });
writeFileSync(join(stage, 'web', 'package.json'), '{ "type": "module", "private": true }\n');
// Texterkennung: nur die im Node-Pfad benötigten Pakete; node-fetch & Co. (Netz) und Browser-Bündel bleiben draußen
const NM = [['tesseract.js', ['src', 'package.json', 'LICENSE.md']], ['tesseract.js-core', null], ['@tesseract.js-data/eng', null], ['bmp-js', null], ['is-url', null],
  ['regenerator-runtime', null], ['wasm-feature-detect', null], ['zlibjs', null]];
const licenses = [];
for (const [pkg, only] of NM) {
  const from = join(root, 'node_modules', pkg), to = join(stage, 'web', 'node_modules', pkg);
  if (!existsSync(from)) throw new Error(`${pkg} fehlt (npm ci)`);
  if (only) for (const x of only) cpSync(join(from, x), join(to, x), { recursive: true });
  else cpSync(from, to, { recursive: true });
  const pj = JSON.parse(readFileSync(join(from, 'package.json'), 'utf8'));
  const lf = readdirSync(from).find((x) => /^licen[cs]e/i.test(x));
  licenses.push({ paket: pkg, version: pj.version, lizenz: pj.license, datei: lf || null });
}
// Lizenztexte
const LZ = join(stage, 'LIZENZEN');
mkdirSync(LZ, { recursive: true });
cpSync(join(root, 'desktop', 'licenses'), LZ, { recursive: true });
for (const l of licenses) if (l.datei) cpSync(join(root, 'node_modules', l.paket, l.datei), join(LZ, `${l.paket.replace('/', '_')}-${l.version}-${l.datei}${l.datei.endsWith('.txt') ? '' : '.txt'}`));
// Dokumentation
// Nur Anwenderdokumente: Prüfberichte (Testergebnisse, FAT, Abschlussbericht, Lernprotokoll) beschreiben das fertige Paket und
// liegen deshalb im Quellstand, nicht im Paket (sonst änderte jeder Bericht die Prüfsummen des geprüften Pakets).
const PACKAGED_DOCS = ['BEDIENUNGSANLEITUNG.md', 'KOMPATIBILITAET.md', 'LIZENZEN.md', 'ARCHITEKTUR.md', 'BUILD-ANLEITUNG.md'];
mkdirSync(join(stage, 'Dokumentation'), { recursive: true });
for (const f of PACKAGED_DOCS) {
  if (!existsSync(join(root, 'docs', f))) throw new Error(`Dokument fehlt: docs/${f}`);
  cpSync(join(root, 'docs', f), join(stage, 'Dokumentation', f));
}
const build = {
  product: PRODUCT, appId: APP_ID, version: VERSION, formats: SCHEMA, commit, dirty, baseline: '6b85b8cba6c0acae34f9d738f0547935cf2db5f4',
  electron: ELECTRON, packager: PACKAGER, platform, arch, node: process.version, built: new Date().toISOString(), signed: false,
  modules: srcFiles.length, dependencies: licenses, excluded: ['node-fetch', 'whatwg-url', 'tr46', 'webidl-conversions', 'idb-keyval', 'opencollective-postinstall', 'tesseract.js/dist (Browser-Bündel)'],
};
writeFileSync(join(stage, 'BUILD.json'), JSON.stringify(build, null, 2));

// 3. Verpacken (ohne asar: Threads und Texterkennung laden Dateien direkt)
const name = PRODUCT;
run(process.execPath, [npmCli(), 'exec', '--yes', `--package=@electron/packager@${PACKAGER}`, '--', 'electron-packager', stage, name, `--platform=${platform}`, `--arch=${arch}`, `--electron-version=${ELECTRON}`, `--out=${out}`, '--overwrite', '--no-asar',
  `--app-version=${VERSION.replace(/-.*$/, '')}`, `--build-version=${VERSION.replace(/-.*$/, '')}`, `--app-bundle-id=${APP_ID}`, `--executable-name=${name}`,
  `--win32metadata.ProductName=${name}`, `--win32metadata.FileDescription=${name} (offline, portabel)`, `--win32metadata.CompanyName=PAI`, `--win32metadata.InternalName=${APP_ID}`, '--app-copyright=PAI'], { stdio: 'inherit' });
const dir = join(out, `${name}-${platform}-${arch}`);
// L-H17: @electron/packager ab 18 verpackt standardmäßig als app.asar; Threads (Archivdienst, Auswertung) und die Texterkennung
// laden ihre Dateien direkt. Ohne diesen Abbruch entstünde ein Paket, dessen Auswertung erst beim Nutzer scheitert.
const res = join(dir, platform === 'darwin' ? `${name}.app/Contents/Resources` : 'resources');
if (existsSync(join(res, 'app.asar')) || !existsSync(join(res, 'app', 'main.cjs'))) throw new Error(`Paket ungültig: ${relative(root, res)} muss app/main.cjs enthalten und darf kein app.asar enthalten`);
cpSync(join(stage, 'BUILD.json'), join(out, 'BUILD.json'));

// 4. ZIP und Prüfsummen
const zip = join(out, `${name}-${VERSION}-${platform}-${arch}.zip`);
rmSync(zip, { force: true });
// Windows: tar.exe (bsdtar, ab Windows 10 1803 enthalten) erzeugt ZIP über die Endung; sonst Info-ZIP
if (isWin) run('tar.exe', ['-a', '-c', '-f', zip, `${name}-${platform}-${arch}`], { cwd: out });
else run('zip', ['-qrX9', zip, `${name}-${platform}-${arch}`], { cwd: out });
const sha = (f) => new Promise((res, rej) => { const h = createHash('sha256'); createReadStream(f).on('data', (d) => h.update(d)).on('end', () => res(h.digest('hex'))).on('error', rej); });
const exe = join(dir, platform === 'win32' ? `${name}.exe` : name);
const sums = [[await sha(zip), relative(out, zip)], [await sha(exe), relative(out, exe).split(sep).join('/')], [await sha(join(out, 'BUILD.json')), 'BUILD.json']];
writeFileSync(join(out, 'SHA256SUMS.txt'), `${sums.map(([h, f]) => `${h}  ${f}`).join('\n')}\n`);
const size = (p) => (statSync(p).isDirectory() ? readdirSync(p).reduce((s, f) => s + size(join(p, f)), 0) : statSync(p).size);
console.log(JSON.stringify({ dir: relative(root, dir), zip: relative(root, zip), zipBytes: statSync(zip).size, dirBytes: size(dir), sha256: Object.fromEntries(sums.map(([h, f]) => [f, h])), modules: srcFiles.length }, null, 1));

function listProgramSources() {
  // gleiche Erreichbarkeitsregel wie tools/deps.mjs: Einstiegspunkte desktop/ und app/ (Werkzeuge gehören nicht ins Paket)
  const code = run(process.execPath, ['--input-type=module', '-e', `
    import { readFileSync, readdirSync, statSync } from 'node:fs';
    import { join, dirname, resolve, relative, sep } from 'node:path';
    const ROOT = ${JSON.stringify(root)};
    const rel = (p) => relative(ROOT, p).split(sep).join('/');
    const strip = (s) => s.replace(/\\/\\*[\\s\\S]*?\\*\\//g, '').replace(/(^|[^:'"\`\\\\])\\/\\/.*$/gm, '$1');
    const seen = new Set(); const stack = ['desktop/main.cjs', 'desktop/archiv-dienst.mjs', 'desktop/auswertung.mjs', 'app/app.js', 'app/kalibrierung.js', 'app/calibrate-ui.js'];
    while (stack.length) {
      const f = stack.pop(); if (seen.has(f)) continue; seen.add(f);
      let s; try { s = strip(readFileSync(join(ROOT, f), 'utf8')); } catch { continue; }
      const add = (spec) => { if (!spec || spec.startsWith('node:') || (/^[a-z@]/.test(spec) && !spec.startsWith('src/'))) return; stack.push(rel(resolve(spec.startsWith('src/') ? ROOT : dirname(join(ROOT, f)), spec))); };
      for (const m of s.matchAll(/^\\s*(?:import|export)\\s[^'"\`]*?from\\s*['"]([^'"]+)['"]/gm)) add(m[1]);
      for (const m of s.matchAll(/\\bimport\\(\\s*['"]([^'"]+)['"]\\s*\\)/g)) add(m[1]);
      for (const m of s.matchAll(/\\b(?:R|modUrl)\\(\\s*['"](src\\/[^'"]+)['"]\\s*\\)/g)) add(m[1]);
    }
    const isFile = (f) => { try { return statSync(join(ROOT, f)).isFile(); } catch { return false; } }; // Ordnerverweise (R('src/layouts/')) sind keine Module
    console.log(JSON.stringify([...seen].filter((f) => f.startsWith('src/') && isFile(f)).sort()));
  `]);
  return JSON.parse(code);
}
