// Reproduzierbarer Build der Desktop-Anwendung (Modul 10). Kostenlos: Electron (MIT) + @electron/packager (BSD-2-Clause),
// keine Codesignierung. Aufruf: node tools/build-desktop.mjs [win32|linux] [x64]
// Ergebnis: dist/desktop/Poker-Trainingsanalyse-<plattform>-<arch>/ und daneben eine ZIP-Datei (portabel, ohne Installation).
import { cpSync, mkdirSync, rmSync, existsSync, writeFileSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { checkPackage } from './package-check.mjs';
import { VERSION, SCHEMA } from '../src/core/version.js';
import { ENGINE_VERSION } from '../src/strategy/engine.js';
import { STANDARD, FALLBACK } from '../src/strategy/config.js';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ELECTRON = '45.2.3';        // fest: Release vom 04.11.2026
const PACKAGER = '20.3.0';        // fest: Release vom 11.08.2026
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const platform = process.argv[2] || 'win32';
const arch = process.argv[3] || 'x64';
const out = join(root, 'dist', 'desktop');
const stage = join(out, 'stage');

rmSync(stage, { recursive: true, force: true });
mkdirSync(join(stage, 'web', 'tests', 'fixtures'), { recursive: true });
cpSync(join(root, 'desktop', 'main.cjs'), join(stage, 'main.cjs'));
cpSync(join(root, 'desktop', 'preload.cjs'), join(stage, 'preload.cjs')); // Brücke zum SQLite-Gedächtnis (0.5.0)
// 0.6.0: Brücke des getrennten Trainerfensters und Lesethread für PokerTH-Protokolle
for (const f of ['trainer-preload.cjs', 'pokerth-worker.cjs']) cpSync(join(root, 'desktop', f), join(stage, f));
{ // Paketversion = Programmversion (eine Quelle)
  const pkg = JSON.parse(readFileSync(join(root, 'desktop', 'package.json'), 'utf8'));
  if (pkg.version !== VERSION) throw new Error(`desktop/package.json ${pkg.version} ≠ VERSION ${VERSION}`);
  writeFileSync(join(stage, 'package.json'), JSON.stringify(pkg, null, 2));
}
for (const d of ['app', 'src', 'models']) cpSync(join(root, d), join(stage, 'web', d), { recursive: true });
writeFileSync(join(stage, 'web', 'package.json'), '{ "type": "module", "private": true }\n'); // ES-Module für den Hauptprozess (SQLite-Dienst)
// 0.5.1: Texterkennung für das Textprotokoll (tesseract.js 7.0.0, Apache-2.0; Sprachdaten eng 4.0.0) – nur die benötigten Dateien, offline
{
  const V = join(stage, 'web', 'vendor', 'tesseract'), nm = join(root, 'node_modules');
  for (const [from, to] of [['tesseract.js/dist/tesseract.min.js', 'tesseract.min.js'], ['tesseract.js/dist/worker.min.js', 'worker.min.js'], ['tesseract.js/LICENSE.md', 'LICENSE-tesseract.js.md'],
    ['tesseract.js-core/LICENSE', 'LICENSE-tesseract.js-core'], ['@tesseract.js-data/eng/4.0.0/eng.traineddata.gz', 'lang/eng.traineddata.gz'],
    ...['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js'].map((f) => [`tesseract.js-core/${f}`, `core/${f}`])]) {
    const src = join(nm, from);
    if (!existsSync(src)) throw new Error(`Texterkennung: ${from} fehlt (npm ci)`);
    mkdirSync(dirname(join(V, to)), { recursive: true });
    cpSync(src, join(V, to));
  }
  // 0.6.0 (B2): Lizenzbanner der Bündel und vollständige Lizenztexte aller gebündelten bzw. einkompilierten Drittkomponenten
  // (desktop/licenses/README.md); fehlt ein Text, bricht der Build ab
  const LZ = join(stage, 'LIZENZEN');
  mkdirSync(LZ, { recursive: true });
  for (const f of ['tesseract.min.js.LICENSE.txt', 'worker.min.js.LICENSE.txt']) {
    cpSync(join(nm, 'tesseract.js/dist', f), join(V, f));
    cpSync(join(nm, 'tesseract.js/dist', f), join(LZ, f));
  }
  for (const [pkg, file] of [['tesseract.js', 'LICENSE.md'], ['tesseract.js-core', 'LICENSE'], ['regenerator-runtime', 'LICENSE'],
    ['zlibjs', 'LICENSE'], ['wasm-feature-detect', 'LICENSE'], ['bmp-js', 'LICENSE'], ['is-url', 'LICENSE-MIT'], ['idb-keyval', 'LICENCE']]) {
    const src = join(nm, pkg, file);
    if (!existsSync(src)) throw new Error(`Lizenztext fehlt: ${pkg}/${file}`);
    const v = JSON.parse(readFileSync(join(nm, pkg, 'package.json'), 'utf8')).version;
    cpSync(src, join(LZ, `${pkg.replace('/', '_')}-${v}-${file}.txt`));
  }
  cpSync(join(root, 'desktop', 'licenses'), LZ, { recursive: true });
}
cpSync(join(root, 'tests', 'fixtures', 'pt-events.json'), join(stage, 'web', 'tests', 'fixtures', 'pt-events.json'));
const commit = execFileSync('git', ['-C', root, 'rev-parse', 'HEAD']).toString().trim();
const dirty = execFileSync('git', ['-C', root, 'status', '--porcelain', '--', 'app', 'src', 'models', 'desktop']).toString().trim() !== '';
if (dirty && !process.argv.includes('--allow-dirty')) throw new Error('Nicht committete Änderungen in app/src/models/desktop – Build-Commit wäre nicht eindeutig (--allow-dirty erzwingt)');
const check = checkPackage(join(stage, 'web'));
if (!check.ok) throw new Error(`Paket unvollständig: ${check.missing.join(', ')}`);
const build = { product: 'Poker-Trainingsanalyse', version: VERSION, engine: ENGINE_VERSION, strategy: `${STANDARD.id}@${STANDARD.engine}`, fallback: `${FALLBACK.id}@${FALLBACK.engine}`,
  mlModel: `${STANDARD.mlModel}@${STANDARD.mlRegistry}`, mlChecksum: STANDARD.mlChecksum, storeFormat: SCHEMA.store, commit, dirty,
  electron: ELECTRON, packager: PACKAGER, platform, arch, node: process.version, built: new Date().toISOString(),
  packageCheck: { modules: check.modules, models: check.models.length, missing: 0 } };
writeFileSync(join(stage, 'BUILD.json'), JSON.stringify(build, null, 2));
mkdirSync(join(stage, 'Dokumentation'), { recursive: true });
for (const d of ['ANLEITUNG_DESKTOP.md', 'BETRIEBSARTEN.md', 'LIZENZEN.md', 'VERSIONEN.md', 'ANFORDERUNGSABWEICHUNGEN.md', 'FAT_0.6.md', 'BEFUNDE_0.6.md']) cpSync(join(root, 'docs', d), join(stage, 'Dokumentation', d));

execFileSync('npx', ['-y', `@electron/packager@${PACKAGER}`, stage, 'Poker-Trainingsanalyse',
  `--platform=${platform}`, `--arch=${arch}`, `--electron-version=${ELECTRON}`, `--out=${out}`, '--overwrite', '--asar'], { stdio: 'inherit' });

const dir = join(out, `Poker-Trainingsanalyse-${platform}-${arch}`);
if (!existsSync(dir)) throw new Error(`Build fehlt: ${dir}`);
cpSync(join(stage, 'BUILD.json'), join(dir, 'BUILD.json'));
cpSync(join(stage, 'Dokumentation'), join(dir, 'Dokumentation'), { recursive: true });
// 0.6.0 (B2): Lizenztexte sichtbar im Paketverzeichnis (zusätzlich im Archiv); Vollständigkeit geprüft
cpSync(join(stage, 'LIZENZEN'), join(dir, 'LIZENZEN'), { recursive: true });
{
  const need = readFileSync(join(root, 'desktop', 'licenses', 'README.md'), 'utf8').match(/[A-Za-z0-9_.-]+\.(?:txt|md)/g).filter((f) => f !== 'README.md' && !f.startsWith('.'));
  const have = new Set(readdirSync(join(dir, 'LIZENZEN')));
  const miss = need.filter((f) => !have.has(f));
  if (miss.length || have.size < 20) throw new Error(`Lizenztexte unvollständig: ${miss.join(', ') || have.size}`);
}
// Prüfsummen aller ausgelieferten Dateien (sha256sum-Format) und der ZIP-Datei
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
const files = [];
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else files.push(p); } };
walk(dir);
writeFileSync(join(dir, 'SHA256SUMS.txt'), files.filter((f) => !f.endsWith('SHA256SUMS.txt')).sort().map((f) => `${sha(f)}  ${f.slice(dir.length + 1).split('\\').join('/')}`).join('\n') + '\n');
execFileSync('python3', ['-c', `import shutil,sys; shutil.make_archive(sys.argv[1], 'zip', sys.argv[2])`, `${dir}`, dir], { stdio: 'inherit' });
const zipSha = sha(`${dir}.zip`);
writeFileSync(`${dir}.zip.sha256`, `${zipSha}  ${dir.split('/').pop()}.zip\n`);
console.log(JSON.stringify({ ok: true, dir, zip: `${dir}.zip`, zipSha256: zipSha, ...build }));
