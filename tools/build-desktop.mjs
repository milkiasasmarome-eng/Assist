// Reproduzierbarer Build der Desktop-Anwendung (Modul 10). Kostenlos: Electron (MIT) + @electron/packager (BSD-2-Clause),
// keine Codesignierung. Aufruf: node tools/build-desktop.mjs [win32|linux] [x64]
// Ergebnis: dist/desktop/Poker-Trainingsanalyse-<plattform>-<arch>/ und daneben eine ZIP-Datei (portabel, ohne Installation).
import { cpSync, mkdirSync, rmSync, existsSync, writeFileSync, readFileSync } from 'node:fs';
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
cpSync(join(root, 'desktop', 'package.json'), join(stage, 'package.json'));
for (const d of ['app', 'src', 'models']) cpSync(join(root, d), join(stage, 'web', d), { recursive: true });
cpSync(join(root, 'tests', 'fixtures', 'pt-events.json'), join(stage, 'web', 'tests', 'fixtures', 'pt-events.json'));
const commit = execFileSync('git', ['-C', root, 'rev-parse', '--short', 'HEAD']).toString().trim();
writeFileSync(join(stage, 'BUILD.json'), JSON.stringify({ commit, electron: ELECTRON, packager: PACKAGER, platform, arch, built: new Date().toISOString() }, null, 2));

execFileSync('npx', ['-y', `@electron/packager@${PACKAGER}`, stage, 'Poker-Trainingsanalyse',
  `--platform=${platform}`, `--arch=${arch}`, `--electron-version=${ELECTRON}`, `--out=${out}`, '--overwrite', '--asar'], { stdio: 'inherit' });

const dir = join(out, `Poker-Trainingsanalyse-${platform}-${arch}`);
if (!existsSync(dir)) throw new Error(`Build fehlt: ${dir}`);
cpSync(join(stage, 'BUILD.json'), join(dir, 'BUILD.json'));
execFileSync('python3', ['-c', `import shutil,sys; shutil.make_archive(sys.argv[1], 'zip', sys.argv[2])`, `${dir}`, dir], { stdio: 'inherit' });
console.log(JSON.stringify({ ok: true, dir, zip: `${dir}.zip`, commit }));
