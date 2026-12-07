// Testgerüst (nicht Teil der Anwendung, wird nicht verpackt): spielt eine lokale PokerTH-Partie (6 Spieler, Bots) auf dem
// X-Bildschirm $DISPLAY nur über Maus/Tastatur (xdotool). Der Testspieler wählt je Tastendruck gemischt Fold (F1), Check/Call (F2)
// oder Bet/Raise (F3) aus einem seedbaren Zufallsstrom (src/core/rng.js), damit er länger in Händen bleibt und eigene Entscheidungen
// messbar sind. PokerTHs eigenes Protokoll (<home>/.pokerth/log-files/*.pdb) dient nur der Messung, nie der Auswertung.
// Aufruf: DISPLAY=:99 node tests/praxis/pokerth-spielen.mjs --home <ordner> --sekunden <n> --seed <text> [--fold 0.45] [--raise 0.1]
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Rng } from '../../src/core/rng.js';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : d; };
const home = resolve(arg('home', 'pokerth-home'));
const seconds = Number(arg('sekunden', 420));
const rng = new Rng(`pokerth-spielen|${arg('seed', '1')}`);
const pFold = Number(arg('fold', 0.45)), pRaise = Number(arg('raise', 0.1));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const xdo = (...a) => { try { return execFileSync('xdotool', a, { encoding: 'utf8' }).trim(); } catch { return ''; } };

if (!process.env.DISPLAY) throw new Error('DISPLAY fehlt');
mkdirSync(home, { recursive: true });
try { execFileSync('pkill', ['-9', '-x', 'pokerth']); } catch { /* keiner lief */ }
await sleep(1500);
const pth = spawn('/usr/games/pokerth', [], { env: { ...process.env, HOME: home }, stdio: 'ignore', detached: true });
const stop = () => { try { process.kill(-pth.pid, 'SIGKILL'); } catch { /* beendet */ } };
process.on('SIGTERM', () => { stop(); process.exit(0); });
await sleep(12000);
xdo('mousemove', '225', '91', 'click', '1'); await sleep(3000);                       // Start Local Game
xdo('mousemove', '260', '50', 'click', '--repeat', '3', '1', 'type', '6'); await sleep(500); // 6 Spieler
xdo('mousemove', '197', '247', 'click', '1'); await sleep(4000);                      // OK
const win = xdo('search', '--onlyvisible', '--name', 'PokerTH').split('\n').filter(Boolean).pop();
if (!win) { stop(); throw new Error('PokerTH-Fenster nicht gefunden'); }
const geo = xdo('getwindowgeometry', win);
const keys = { F1: 0, F2: 0, F3: 0 };
const t0 = Date.now();
while (Date.now() - t0 < seconds * 1000) {
  const u = rng.float();
  const key = u < pFold ? 'F1' : u < pFold + pRaise ? 'F3' : 'F2';
  xdo('key', '--window', win, key); keys[key]++;
  await sleep(1000);
}
stop();
writeFileSync(resolve(home, 'spielen.json'), JSON.stringify({ seed: arg('seed', '1'), seconds, pFold, pRaise, keys, window: geo }, null, 1));
console.log(JSON.stringify({ keys, window: geo.replace(/\s+/g, ' ') }));
