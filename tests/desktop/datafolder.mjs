// Wählbarer Datenordner in der gebauten Desktop-Anwendung (0.6.0, Befund W-4): Verweis im Standardordner, Wirkung nach Neustart, keine
// stille Verschiebung, ungeeignete Ordner abgewiesen, fehlender Ordner ⇒ kein Start mit leerem Bestand, Rückweg zum Standardordner.
// Nur Linux: der Standardordner wird dort über XDG_CONFIG_HOME in einen Testordner gelegt; unter Windows ließe er sich nicht
// umlenken, der Test würde den echten Standardordner des Nutzers verändern und läuft deshalb dort nicht.
// Aufruf: node tests/desktop/datafolder.mjs <programm>
import { _electron as electron } from 'playwright-core';
import { mkdtempSync, mkdirSync, existsSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { T } from './platform.mjs';

const exe = process.argv[2];
const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: !!ok, detail: String(detail).slice(0, 500) });
if (process.platform !== 'linux') { console.log(JSON.stringify({ pass: 0, total: 0, skipped: 'nur unter Linux (Standardordner dort umlenkbar)', results }, null, 2)); process.exit(0); }
const base = mkdtempSync(join(tmpdir(), 'pai-df-'));
const cfg = join(base, 'cfg'), target = join(base, 'ziel'), busy = join(base, 'belegt');
for (const d of [cfg, target, busy]) mkdirSync(d);
writeFileSync(join(busy, 'fremd.txt'), 'x');
const env = { ...process.env, XDG_CONFIG_HOME: cfg };
const args = ['--no-sandbox', '--ozone-platform=headless'];
async function open() {
  const app = await electron.launch({ executablePath: exe, args, env, timeout: T(60000) });
  const win = await app.firstWindow({ timeout: T(60000) });
  await win.waitForFunction(() => window.__pai && window.__pai.mem && window.__pai.backend !== '–', null, { timeout: T(120000) });
  return { app, win };
}
const hands = (win) => win.evaluate(async () => window.__pai.mem.b.countHands());
const put = (win, n) => win.evaluate(async (k) => { const m = window.__pai.mem; await m.b.setMeta('datenordner-test', k); return m.b.getMeta('datenordner-test'); }, n);
const get = (win) => win.evaluate(async () => window.__pai.mem.b.getMeta('datenordner-test'));

let { app, win } = await open();
const f0 = await app.evaluate(({ app: a }) => a.paiDataFolders());
await put(win, 'standard');
check('DF1 ohne Verweis: Standardordner', f0.current === f0.standard && f0.current.startsWith(cfg), JSON.stringify(f0));
const bad = await app.evaluate(({ app: a }, d) => [a.paiSetDataFolder(d.busy), a.paiSetDataFolder('relativ'), a.paiSetDataFolder(d.none)], { busy, none: join(base, 'gibt-es-nicht') });
check('DF2 ungeeignete Ordner abgewiesen (nicht leer, kein voller Pfad, nicht vorhanden); kein Verweis geschrieben', bad.every((r) => !r.ok) && !existsSync(f0.pointer), JSON.stringify(bad.map((r) => r.reason)));
const set = await app.evaluate(({ app: a }, d) => a.paiSetDataFolder(d), target);
check('DF3 leerer Ordner angenommen, Verweis geschrieben, laufende Sitzung unverändert', set.ok && existsSync(f0.pointer) && (await app.evaluate(({ app: a }) => a.getPath('userData'))) === f0.standard, JSON.stringify(set));
await app.close();
({ app, win } = await open());
const f1 = await app.evaluate(({ app: a }) => a.paiDataFolders());
const v1 = await get(win);
await put(win, 'ziel');
check('DF4 nach Neustart: gewählter Ordner aktiv, Gedächtnis dort, alte Daten nicht still übernommen', f1.current === target && existsSync(join(target, 'pai-gedaechtnis.sqlite')) && (v1 === null || v1 === undefined), JSON.stringify({ aktuell: f1.current, alterWert: v1 }));
await app.close();
// gewählter Ordner fehlt (Laufwerk weg): kein Start, kein leerer Bestand im Standardordner
const moved = join(base, 'ziel-weg'); const { renameSync } = await import('node:fs'); renameSync(target, moved);
const stdBefore = readdirSync(f0.standard).sort().join();
// mit Bildschirm (xvfb-run) erscheint die Meldung als Dialog und wird hier mit der Eingabetaste bestätigt; ohne Bildschirm kann das
// Fenstersystem den Dialog nicht zeigen – dann zählt, dass das Programm endet und nichts anlegt
const shown = !!process.env.DISPLAY;
if (shown) setTimeout(() => { for (let i = 0; i < 6; i++) setTimeout(() => spawn('xdotool', ['key', 'Return'], { env }), i * 1500); }, 2500);
const gone = await new Promise((res) => { const p = spawn(exe, shown ? ['--no-sandbox'] : args, { env, stdio: ['ignore', 'ignore', 'pipe'] }); let err = ''; p.stderr.on('data', (d) => { err += d; }); const t = setTimeout(() => { p.kill('SIGKILL'); res({ code: 'hängt', err }); }, T(30000)); p.on('exit', (code) => { clearTimeout(t); res({ code, err }); }); });
check('DF5 gewählter Ordner fehlt: Programm meldet es und endet (Code 3), Standardordner unberührt', (shown ? gone.code === 3 : gone.code !== 'hängt' && gone.code !== 0) && /Datenordner ist nicht nutzbar/.test(gone.err) && readdirSync(f0.standard).sort().join() === stdBefore, JSON.stringify({ code: gone.code, dialogGezeigt: shown, meldung: (gone.err.match(/Der gewählte[^\n]*/) || [''])[0].slice(0, 160) }));
renameSync(moved, target);
({ app, win } = await open());
check('DF6 Ordner wieder da: Daten des gewählten Ordners vorhanden', (await get(win)) === 'ziel' && (await app.evaluate(({ app: a }) => a.getPath('userData'))) === target, String(await get(win)));
const back = await app.evaluate(({ app: a }) => a.paiSetDataFolder(null));
await app.close();
({ app, win } = await open());
check('DF7 Rückweg: Standardordner mit seinen ursprünglichen Daten; gewählter Ordner bleibt erhalten', back.ok && (await get(win)) === 'standard' && existsSync(join(target, 'pai-gedaechtnis.sqlite')), String(await get(win)));
await app.close();
rmSync(base, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
const pass = results.filter((r) => r.ok).length;
console.log(JSON.stringify({ pass, total: results.length, results }, null, 2));
process.exit(pass === results.length ? 0 : 1);
