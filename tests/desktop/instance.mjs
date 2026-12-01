// Einzelinstanz in der gebauten Desktop-Anwendung (0.6.0, FAT W3, Befund S12): Ein zweiter Start mit demselben Nutzerdatenordner endet
// von selbst, öffnet kein Fenster und lässt die laufende Instanz samt Gegnergedächtnis unberührt; ihr Fenster kommt nach vorn.
// Aufruf: node tests/desktop/instance.mjs <programm>
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { launchApp, launchArgs, DISPLAY, WINDOWS, T } from './platform.mjs';

const exe = process.argv[2];
const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: !!ok, detail: String(detail).slice(0, 500) });
const dir = mkdtempSync(join(tmpdir(), 'pai-inst-'));
const app = await launchApp(exe, dir);
const win = await app.firstWindow({ timeout: T(60000) });
await win.waitForFunction(() => window.__pai && window.__pai.mem && window.__pai.backend !== '–', null, { timeout: T(120000) });
const windows = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => ({ title: w.getTitle(), minimized: w.isMinimized(), visible: w.isVisible() })));
const before = { windows: await windows(), hands: await win.evaluate(async () => window.__pai.mem.b.countHands()) };
// Fenster verkleinern, damit sichtbar wird, dass der zweite Start es zurückholt (nur mit echtem Bildschirm aussagekräftig)
if (DISPLAY) await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].minimize());
await win.waitForTimeout(T(500));
const minimized = DISPLAY ? (await windows())[0].minimized : null;

// zweiter Start: gleiches Programm, gleicher Nutzerdatenordner, ohne Testwerkzeug
const t0 = Date.now();
const second = await new Promise((resolve) => {
  const p = spawn(exe, launchArgs(dir), { stdio: 'ignore', windowsHide: false });
  const timer = setTimeout(() => { try { p.kill('SIGKILL'); } catch { /* schon beendet */ } resolve({ exited: false, code: null }); }, T(30000));
  p.on('exit', (code) => { clearTimeout(timer); resolve({ exited: true, code }); });
  p.on('error', (e) => { clearTimeout(timer); resolve({ exited: false, code: null, error: e.message }); });
});
const seconds = Math.round((Date.now() - t0) / 100) / 10;
check('I1 zweiter Start endet von selbst (Exit 0)', second.exited && second.code === 0, JSON.stringify({ ...second, sekunden: seconds }));
await win.waitForTimeout(T(1000));
const after = { windows: await windows(), hands: await win.evaluate(async () => window.__pai.mem.b.countHands()), verify: await win.evaluate(async () => (await window.__pai.mem.verify()).ok), mode: await win.evaluate(async () => (await window.paiDesktop.modes.get()).status.active) };
check('I2 kein zweites Fenster; laufende Instanz unverändert nutzbar (Gedächtnis geprüft, keine Betriebsart)', after.windows.length === before.windows.length && after.hands === before.hands && after.verify === true && after.mode === null, JSON.stringify({ fenster: after.windows.length, haende: after.hands, pruefung: after.verify, betriebsart: after.mode }));
if (DISPLAY && minimized) check('I3 verkleinertes Fenster kommt beim zweiten Start nach vorn', after.windows[0].minimized === false, JSON.stringify(after.windows[0]));
else results.push({ name: 'I3 verkleinertes Fenster kommt beim zweiten Start nach vorn', ok: true, skipped: true, detail: `nicht geprüft (${DISPLAY ? 'Fenster ließ sich nicht verkleinern – kein Fenstermanager' : 'kein Bildschirm'})${WINDOWS ? ' – unter Windows unerwartet' : ''}` });
await app.close();
const pass = results.filter((r) => r.ok && !r.skipped).length, skipped = results.filter((r) => r.skipped).length;
console.log(JSON.stringify({ pass, total: results.length - skipped, skipped, results }, null, 2));
process.exit(results.every((r) => r.ok) ? 0 : 1);
