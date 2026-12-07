// Testgerüst (nicht Teil der Anwendung, wird nicht verpackt): vollständige Kette mit der echten Desktop-Anwendung. Startet das
// Handarchiv (Electron) auf dem X-Bildschirm $DISPLAY, startet ein Spielskript für den Trainer, lässt das Handarchiv selbst über die
// Bildschirmfreigabe aufnehmen (Bedienung wie ein Nutzer: Felder ausfüllen, „Aufnahme starten“/„Beenden“), wartet auf die automatische
// Offline-Auswertung und schreibt Verlauf und Archivübersicht als JSON. Die Quelle wählt die Testvariable HA_TEST_QUELLE (erster
// Bildschirm) statt des Auswahldialogs; sonst läuft alles wie im Programm.
// Aufruf: DISPLAY=:99 node tests/praxis/kette-aufnahme.mjs --electron <electron> --daten <ordner> --trainer <name> --bereich "x,y,b,h"
//         --fenster x,y,b,h --sekunden <n> --vorlauf <ms> --spieler "<befehl>" --ergebnis <datei.json> [--fps 2] [--nachlauf <ms>] [--ohne-warten]
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : d; };
const has = (k) => process.argv.includes(`--${k}`);
const require = createRequire(import.meta.url);
const pw = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const data = resolve(arg('daten'));
mkdirSync(data, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

const app = await pw._electron.launch({ executablePath: arg('electron'), args: [join(ROOT, 'desktop', 'main.cjs'), '--no-sandbox', `--user-data-dir=${data}`],
  env: { ...process.env, NODE_OPTIONS: '', HA_TEST_QUELLE: '1' } });
const win = await app.firstWindow();
const errors = []; win.on('pageerror', (e) => errors.push(e.message));
const [x, y, w, h] = arg('fenster', '0,600,1280,200').split(',').map(Number);
await app.evaluate(({ BrowserWindow }, b) => BrowserWindow.getAllWindows()[0].setBounds(b), { x, y, width: w, height: h });
const status = () => app.evaluate(({ app }) => app.haStatus());

// vorhandene Auswertungen (mitgelieferte Umgebungen, Altbestand) abwarten, damit die Aufnahme nichts unterbricht
for (let s = await status(); s.analysis.job || s.analysis.queue.length; s = await status()) await sleep(2000);
log('Spielskript starten:', arg('spieler'));
const player = spawn('bash', ['-c', `exec ${arg('spieler')}`], { stdio: ['ignore', 'pipe', 'inherit'], detached: true }); // exec: Signal erreicht das Skript selbst
let playerOut = ''; player.stdout.on('data', (d) => { playerOut += d; });
const playerDone = new Promise((r) => player.on('exit', r));
await sleep(Number(arg('vorlauf', 22000)));

await win.click('nav button[data-area="aufnahme"]').catch(() => {});
await win.fill('#recTrainer', arg('trainer'));
await win.selectOption('#recFps', arg('fps', '2'));
await win.fill('#recRegion', arg('bereich', ''));
if (!(await win.isChecked('#recAuto'))) await win.check('#recAuto');
await win.click('#bRecStart');
await sleep(3000);
let s = await status();
if (!s.recording) throw new Error(`Aufnahme nicht gestartet: ${await win.textContent('#recInfo')}`);
log('Aufnahme läuft', JSON.stringify(s.recording));
const t0 = Date.now(), secs = Number(arg('sekunden', 420));
while (Date.now() - t0 < secs * 1000) { await sleep(30000); log((await win.textContent('#recIndicator')).slice(0, 90)); }
await win.click('#bRecStop');
await sleep(3000);
const recInfo = await win.textContent('#recInfo');
log('Aufnahme beendet:', recInfo);
// Nachlauf: Trainer weiterspielen lassen, damit die zuletzt aufgezeichnete Hand auch in der Referenz des Trainers abgeschlossen ist
await Promise.race([playerDone, sleep(Number(arg('nachlauf', 0)))]);
// zuerst nur das Spielskript beenden (es schließt die laufende Hand ab und sichert die Referenz des Trainers; ein Signal an die ganze
// Prozessgruppe hätte auch dessen Browser beendet), erst danach – falls nötig – die Prozessgruppe
try { process.kill(player.pid, 'SIGTERM'); } catch { /* beendet */ }
const ended = await Promise.race([playerDone.then(() => true), sleep(180000).then(() => false)]);
if (!ended) { log('Spielskript reagiert nicht – Prozessgruppe wird beendet'); try { process.kill(-player.pid, 'SIGTERM'); } catch { /* beendet */ } await Promise.race([playerDone, sleep(30000)]); }

let history = [];
if (!has('ohne-warten')) {
  const t1 = Date.now();
  for (;;) {
    s = await status();
    if (!s.analysis.job && !s.analysis.queue.length) break;
    if (Date.now() - t1 > 4 * 3600 * 1000) { log('Zeitgrenze 4 h erreicht'); break; }
    if (s.analysis.job) log('Auswertung:', String(s.analysis.job.progress || '').slice(0, 100));
    await sleep(60000);
  }
  history = s.analysis.history;
}
const call = (area, op, a = {}) => win.evaluate(([ar, o, aa]) => window.handarchiv.call(ar, o, aa), [area, op, a]);
const out = { data, trainer: arg('trainer'), bereich: arg('bereich'), recording: (await call('aufnahme', 'list')).result, recInfo, history,
  uebersicht: (await call('archiv', 'uebersicht')).result, auswertungen: (await call('archiv', 'auswertungen')).result, spieler: playerOut.trim(), seitenfehler: errors };
writeFileSync(arg('ergebnis', join(data, 'kette-ergebnis.json')), JSON.stringify(out, null, 1));
log('Ergebnis:', JSON.stringify(out.uebersicht));
await app.close();
