// Baut das Selbsttest-Paket für Windows (0.6.0): das unveränderte Programmpaket und ein Testwerkzeug (Node.js für Windows, unverändert
// von nodejs.org und gegen dessen Prüfsummenliste geprüft; playwright-core; die Desktop-Tests) – als Ordner, ZIP und ISO-Abbild. Das
// Abbild lässt sich ohne Gasterweiterungen und ohne Netz als CD in eine virtuelle Maschine einlegen; Start per Doppelklick.
// Kostenlos; nichts wird veröffentlicht. Das Programmpaket wird nicht verändert (Prüfsumme bleibt, der Selbsttest prüft sie).
// Aufruf: node tools/windows-testkit.mjs [--paket <zip>] [--trainer <trainer.html>] [--ohne-iso] [--allow-dirty]
// Ergebnis: dist/desktop/testkit/ (Ordner „abbild“ = Inhalt des ISO-Abbilds; „PAI-Selbsttest“ = entpacktes Testwerkzeug)
import { cpSync, mkdirSync, rmSync, existsSync, writeFileSync, readFileSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join, dirname, basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, def = null) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : def; };
const flag = (name) => process.argv.includes(`--${name}`);
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
const git = (...a) => execFileSync('git', ['-C', root, ...a]).toString().trim();
const crlf = (s) => s.replace(/\r?\n/g, '\r\n');

const zip = resolve(arg('paket') || join(root, 'dist', 'desktop', 'Poker-Trainingsanalyse-win32-x64.zip'));
if (!existsSync(zip)) throw new Error(`Programmpaket fehlt: ${zip} (npm run build:windows)`);
const zipSha256 = sha(zip);
const side = `${zip}.sha256`;
if (!existsSync(side) || !readFileSync(side, 'utf8').includes(zipSha256)) throw new Error('Prüfsummendatei des Programmpakets fehlt oder passt nicht zur ZIP-Datei');
const inZip = (name) => execFileSync('unzip', ['-p', zip, name], { maxBuffer: 16 * 1024 * 1024 });
const build = JSON.parse(inZip('BUILD.json').toString('utf8'));
const sumsSha256 = createHash('sha256').update(inZip('SHA256SUMS.txt')).digest('hex');
if (build.dirty) throw new Error('Programmpaket stammt nicht aus einem eindeutigen Stand (dirty)');

const TOOL_PATHS = ['src', 'tests/desktop', 'tests/vision', 'tests/fixtures/trainer-feindlich.html', 'tests/fixtures/pokerth/r6-lokale-botpartie.pdb', 'tools/windows-testkit.mjs'];
const dirty = git('status', '--porcelain', '--', ...TOOL_PATHS) !== '';
if (dirty && !flag('allow-dirty')) throw new Error('Nicht committete Änderungen an Tests oder src – Stand des Testwerkzeugs wäre nicht eindeutig (--allow-dirty erzwingt)');
const commit = git('rev-parse', 'HEAD');

const out = join(root, 'dist', 'desktop', 'testkit');
const kitDir = join(out, 'PAI-Selbsttest'), image = join(out, 'abbild'), cache = join(root, 'dist', 'desktop', 'testkit-cache');
rmSync(out, { recursive: true, force: true });
for (const d of [kitDir, image, cache]) mkdirSync(d, { recursive: true });

// 1) Tests und die von ihnen benutzten Module (ganzes src/: klein, und nichts fehlt bei dynamisch geladenen Modulen)
const tracked = git('ls-files', '--', 'src', 'tests/vision').split('\n').filter(Boolean);
const files = [...tracked, ...['platform', 'smoke', 'instance', 'security', 'mode-b', 'capture', 'selbsttest', 'langlauf'].map((f) => `tests/desktop/${f}.mjs`), 'tests/fixtures/trainer-feindlich.html', 'tests/fixtures/pokerth/r6-lokale-botpartie.pdb'];
for (const f of files) { const to = join(kitDir, ...f.split('/')); mkdirSync(dirname(to), { recursive: true }); copyFileSync(join(root, f), to); }
writeFileSync(join(kitDir, 'package.json'), '{ "name": "pai-selbsttest", "private": true, "type": "module" }\n');

// 2) playwright-core (Apache-2.0) aus node_modules, unverändert
const pw = join(root, 'node_modules', 'playwright-core');
if (!existsSync(pw)) throw new Error('playwright-core fehlt (npm ci)');
const pwVersion = JSON.parse(readFileSync(join(pw, 'package.json'), 'utf8')).version;
cpSync(pw, join(kitDir, 'node_modules', 'playwright-core'), { recursive: true });

// 3) Node.js für die Zielplattform: Windows von nodejs.org (Prüfsumme gegen SHASUMS256.txt), sonst das laufende Node (Gegenprobe unter Linux)
const nodeVersion = process.version;
mkdirSync(join(kitDir, 'node'), { recursive: true });
let nodeSha256;
if (build.platform === 'win32') {
  const base = `https://nodejs.org/dist/${nodeVersion}`;
  const exe = join(cache, `node-${nodeVersion}-win-${build.arch}.exe`);
  const sums = execFileSync('curl', ['-fsSL', '--max-time', '120', `${base}/SHASUMS256.txt`]).toString();
  const want = (sums.split('\n').map((l) => l.match(/^([0-9a-f]{64})\s+(.+)$/)).find((m) => m && m[2] === `win-${build.arch}/node.exe`) || [])[1];
  if (!want) throw new Error(`Prüfsumme für win-${build.arch}/node.exe nicht in SHASUMS256.txt`);
  if (!existsSync(exe) || sha(exe) !== want) execFileSync('curl', ['-fsSL', '--max-time', '600', '-o', exe, `${base}/win-${build.arch}/node.exe`], { stdio: 'inherit' });
  nodeSha256 = sha(exe);
  if (nodeSha256 !== want) throw new Error('node.exe: Prüfsumme stimmt nicht mit SHASUMS256.txt überein');
  copyFileSync(exe, join(kitDir, 'node', 'node.exe'));
} else {
  copyFileSync(process.execPath, join(kitDir, 'node', 'node'));
  execFileSync('chmod', ['+x', join(kitDir, 'node', 'node')]);
  nodeSha256 = sha(process.execPath);
}
const nodeLicense = join(dirname(process.execPath), '..', 'LICENSE');
if (!existsSync(nodeLicense)) throw new Error(`Lizenztext von Node.js fehlt: ${nodeLicense}`);
copyFileSync(nodeLicense, join(kitDir, 'LICENSE-Node.txt'));

// 4) eigener Trainer für den Test der Betriebsart B (nicht Teil dieses Repositorys; nur wenn angegeben)
const trainer = arg('trainer') ? resolve(arg('trainer')) : null;
if (trainer) { if (!existsSync(trainer)) throw new Error(`Trainer fehlt: ${trainer}`); mkdirSync(join(kitDir, 'trainer'), { recursive: true }); copyFileSync(trainer, join(kitDir, 'trainer', basename(trainer))); }

const built = new Date().toISOString();
const kit = { format: 'pai.selbsttest-kit/1', version: build.version, commit, dirty, built, platform: build.platform, arch: build.arch,
  package: basename(zip), packageCommit: build.commit, zipSha256, sumsSha256, node: nodeVersion, nodeSha256, playwright: pwVersion, trainer: trainer ? { file: basename(trainer), sha256: sha(trainer) } : null };
writeFileSync(join(kitDir, 'kit.json'), JSON.stringify(kit, null, 2));

// 5) Inhalt des Abbilds: Startdatei, Hinweise, Testwerkzeug als ZIP, Programmpaket unverändert
const readme = `PAI ${build.version} – Selbsttest unter Windows
=============================================

Inhalt
  Selbsttest-starten.cmd                         Start per Doppelklick
  PAI-Selbsttest.zip                             Testwerkzeug (Node.js für Windows, playwright-core, Tests)
  ${basename(zip).padEnd(46)} das unveränderte Programmpaket (nicht signiert)
  ${`${basename(zip)}.sha256`.padEnd(46)} seine Prüfsumme

Ablauf
  1. Doppelklick auf „Selbsttest-starten.cmd“ (z. B. in der virtuellen Maschine).
  2. Das Testwerkzeug wird nach %LOCALAPPDATA%\\Temp\\PAI-Selbsttest entpackt. Das Programmpaket wird gegen seine
     Prüfsummen geprüft und ebenfalls dorthin entpackt. Es wird nichts installiert.
  3. Fünf Testläufe starten das Programm mehrfach; Fenster öffnen und schließen sich von selbst (etwa 10 bis 30
     Minuten, auf langsamen Rechnern länger). Währenddessen Maus und Tastatur bitte nicht benutzen.
  4. Am Ende steht die Zusammenfassung im Fenster und als Datei unter Desktop\\PAI-Selbsttest-Ergebnis.

Was der Selbsttest nicht ist
  - Keine Abnahme: Die Handprüfungen aus Dokumentation\\FAT_0.6.md bleiben nötig (am Ende der Ausgabe aufgeführt).
  - Kein Urteil über die Windows-Warnung zu nicht signierten Programmen. Das Programm ist nicht signiert; der
    Selbsttest startet es direkt. Ob es per Doppelklick gestartet wird, entscheidet der Nutzer anhand der Warnung.
  - Kein Internetzugriff: Weder das Programm noch der Selbsttest laden etwas nach.

Daten
  Jeder Test nutzt einen eigenen leeren Datenordner im Arbeitsordner. Der Standard-Datenordner des Programms
  (%APPDATA%\\Poker-Trainingsanalyse) wird nicht berührt.

Bestandteile Dritter im Testwerkzeug
  Node.js ${nodeVersion} für Windows, unverändert von nodejs.org (SHA-256 ${nodeSha256}),
  Lizenz: LICENSE-Node.txt im Testwerkzeug. playwright-core ${pwVersion} (Apache-2.0), Lizenz und Hinweise:
  node_modules\\playwright-core\\LICENSE und NOTICE im Testwerkzeug.${trainer ? `\n  Eigener Trainer des Nutzers für den Test der Betriebsart B: ${basename(trainer)}.` : ''}

Stand
  Programmpaket: Version ${build.version}, Stand ${build.commit.slice(0, 12)}, SHA-256 ${zipSha256}
  Testwerkzeug:  Stand ${commit.slice(0, 12)}${dirty ? ' (mit nicht committeten Änderungen)' : ''}, gebaut ${built}
`;
writeFileSync(join(kitDir, 'LIESMICH.txt'), `﻿${crlf(readme)}`);
writeFileSync(join(image, 'LIESMICH.txt'), `﻿${crlf(readme)}`);
// Startdatei: nur ASCII, Zeilenenden CRLF; entpackt das Testwerkzeug in einen festen eigenen Ordner unter dem Temp-Ordner des Nutzers
const cmd = `@echo off
setlocal EnableExtensions
title PAI ${build.version} - Selbsttest
set "HIER=%~dp0"
set "ARBEIT=%LOCALAPPDATA%\\Temp\\PAI-Selbsttest"
echo.
echo   PAI ${build.version} - Selbsttest unter Windows
echo   Das Testwerkzeug wird nach "%ARBEIT%\\kit" entpackt (einen Moment) ...
if not exist "%ARBEIT%" mkdir "%ARBEIT%"
if exist "%ARBEIT%\\kit" rmdir /s /q "%ARBEIT%\\kit"
mkdir "%ARBEIT%\\kit"
tar -xf "%HIER%PAI-Selbsttest.zip" -C "%ARBEIT%\\kit" 2>nul
if errorlevel 1 powershell -NoProfile -NonInteractive -Command "Expand-Archive -LiteralPath ($env:HIER + 'PAI-Selbsttest.zip') -DestinationPath ($env:ARBEIT + '\\kit') -Force"
if not exist "%ARBEIT%\\kit\\node\\node.exe" (
  echo   FEHLER: Das Testwerkzeug liess sich nicht entpacken.
  pause
  exit /b 2
)
"%ARBEIT%\\kit\\node\\node.exe" "%ARBEIT%\\kit\\tests\\desktop\\selbsttest.mjs" --paket "%HIER%${basename(zip)}" --arbeit "%ARBEIT%" %*
set "RC=%ERRORLEVEL%"
echo.
echo   Fenster mit einer beliebigen Taste schliessen.
pause >nul
exit /b %RC%
`;
if (/[^\x00-\x7f]/.test(cmd)) throw new Error('Startdatei enthält Nicht-ASCII-Zeichen');
writeFileSync(join(image, 'Selbsttest-starten.cmd'), crlf(cmd));
execFileSync('python3', ['-c', 'import shutil,sys; shutil.make_archive(sys.argv[1], "zip", sys.argv[2])', join(image, 'PAI-Selbsttest'), kitDir], { stdio: 'inherit' });
copyFileSync(zip, join(image, basename(zip)));
copyFileSync(side, join(image, `${basename(zip)}.sha256`));
if (sha(join(image, basename(zip))) !== zipSha256) throw new Error('Programmpaket beim Kopieren verändert');

// 6) ISO-Abbild (Joliet + Rock Ridge), falls xorriso vorhanden
let iso = null;
if (!flag('ohne-iso')) {
  const name = `PAI-${build.version}-Selbsttest-${build.platform === 'win32' ? 'Windows' : build.platform}.iso`;
  try {
    execFileSync('xorriso', ['-as', 'mkisofs', '-quiet', '-iso-level', '3', '-J', '-joliet-long', '-r', '-V', 'PAI_SELBSTTEST', '-o', join(out, name), image], { stdio: ['ignore', 'ignore', 'pipe'] });
    const isoSha = sha(join(out, name));
    writeFileSync(join(out, `${name}.sha256`), `${isoSha}  ${name}\n`);
    iso = { file: join(out, name), sha256: isoSha };
  } catch (e) { console.error(`ISO-Abbild nicht erzeugt (xorriso): ${String(e.stderr || e.message).slice(0, 300)}`); }
}
console.log(JSON.stringify({ ok: true, out, image, iso, kit }, null, 2));
