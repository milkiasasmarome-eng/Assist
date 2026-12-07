// Testgerüst (nicht Teil der Anwendung, wird nicht verpackt): spielt im eigenen PokerTrainer 2.1 (Offline-Einzeldatei) in einem
// sichtbaren Chromium-Fenster auf $DISPLAY nur über die Oberfläche (Tastenkürzel F = Fold, C = Check/Call, 1 = erste Einsatzvorgabe,
// N = nächste Hand). Chromium-Übersetzungsleiste ist abgeschaltet (sie würde das Bild überdecken). Die Wahl je Tastendruck kommt aus einem seedbaren Zufallsstrom (src/core/rng.js). Der Coach ist aus.
// Es wird kein Spielzustand per Skript ausgelesen. Nach dem Spielen wird über die Schaltfläche „Vollständige Sicherung exportieren“
// die Sicherung des Trainers heruntergeladen – sie dient ausschließlich als Referenz für die Messung, nie als Eingabe der Auswertung.
// Aufruf: DISPLAY=:98 node tests/praxis/pokertrainer-spielen.mjs --profil <ordner> --sekunden <n> --seed <text> --referenz <datei.json>
//         [--fenster 1280x1000] [--tempo normal] [--fold 0.3] [--raise 0.1] [--datei <PokerTrainer_2.1.html>]
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { Rng } from '../../src/core/rng.js';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : d; };
const [W, H] = arg('fenster', '1280x1000').split('x').map(Number);
const seconds = Number(arg('sekunden', 420));
const rng = new Rng(`pokertrainer-spielen|${arg('seed', '1')}`);
const pFold = Number(arg('fold', 0.3)), pRaise = Number(arg('raise', 0.1));
const file = arg('datei', '/home/user/milkiasasmarome-eng/pokertrainer/dist/PokerTrainer_2.1.html');
if (!process.env.DISPLAY) throw new Error('DISPLAY fehlt');

const ctx = await chromium.launchPersistentContext(resolve(arg('profil', 'pt-profil')), {
  headless: false, args: ['--window-position=0,0', `--window-size=${W},${H + 90}`, '--disable-features=Translate,TranslateUI', '--lang=de-DE'], viewport: { width: W, height: H },
  colorScheme: 'light', locale: 'de-DE', acceptDownloads: true,
  handleSIGTERM: false, handleSIGINT: false, handleSIGHUP: false, // Signal beendet nur die Schleife; Hand abschließen und Referenz sichern
});
const page = ctx.pages()[0] || await ctx.newPage();
page.on('pageerror', (e) => console.error('Seitenfehler:', e.message));
let stopping = false;
process.on('SIGTERM', () => { stopping = true; });
await page.goto(`file://${resolve(file)}`);
const nav = (name) => page.getByRole('link', { name }).or(page.getByRole('tab', { name })).first().click();
await nav('Einstellungen');
await page.getByRole('combobox', { name: 'Tipp-Modus' }).selectOption('aus');
await page.getByRole('combobox', { name: 'Spielgeschwindigkeit' }).selectOption(arg('tempo', 'normal'));
const sp = page.getByRole('checkbox', { name: 'Sprachausgabe', exact: true }).first();
if (await sp.isChecked()) await sp.uncheck();
await nav('Tisch');
await page.waitForTimeout(500);
await page.getByText('Gegnerwechsel in').first().click(); // Fokus von Navigationselementen lösen (sonst keine Tastenkürzel)

const keys = { f: 0, c: 0, 1: 0, n: 0 };
const t0 = Date.now();
let lastN = 0;
await page.keyboard.press('n');
while (!stopping && Date.now() - t0 < seconds * 1000) {
  const u = rng.float();
  const k = u < pFold ? 'f' : u < pFold + pRaise ? '1' : 'c';
  await page.keyboard.press(k); keys[k]++;
  if (Date.now() - lastN >= 3000) { await page.keyboard.press('n'); keys.n++; lastN = Date.now(); } // nächste Hand, falls beendet
  await page.waitForTimeout(400);
}
// laufende Hand zu Ende spielen (sonst zeigt der nächste Start einen zusätzlichen Hinweis „Hand wiederhergestellt“, der das Layout
// verschiebt); erkennbar wie für einen Menschen an der freigegebenen Schaltfläche „Nächste Hand“
for (let i = 0; i < 150 && !(await page.locator('#bNext').isEnabled()); i++) { await page.keyboard.press('c'); await page.waitForTimeout(400); }
// Referenz: Sicherung des Trainers über seine eigene Schaltfläche
await page.waitForTimeout(3000);
await nav('Einstellungen');
const dl = page.waitForEvent('download', { timeout: 60000 });
await page.locator('#dBk').click();
const d = await dl;
await d.saveAs(resolve(arg('referenz', 'pokertrainer-sicherung.json')));
console.log(JSON.stringify({ keys, referenz: arg('referenz'), dauerSek: Math.round((Date.now() - t0) / 1000) }));
await ctx.close();
