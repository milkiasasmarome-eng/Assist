// Testgerüst (nicht Teil der Anwendung): FAT 2 – Aufnahme eines einzelnen FENSTERS. Statt HA_TEST_QUELLE (erster Bildschirm) wird nur der
// Auswahldialog des Hauptprozesses ersetzt: Er wählt die Schaltfläche „Fenster: <Titel>“, die das Programm selbst anbietet. Alles andere –
// Quellenliste, Freigabe, Aufnahme, Speicherung – läuft wie im Programm. Geprüft: angebotene Quellen enthalten Bildschirm und Fenster, das
// eigene Fenster ist nicht darunter, die Bilder haben die Größe des Fensters (nicht des Bildschirms), Prüfkette in Ordnung.
// Aufruf: DISPLAY=:98 node tests/praxis/fensterquelle.mjs --paket <exe> --arbeit <neuer ordner> --fenstertitel <teil des titels>
//         --fenstergroesse <b>x<h> [--sekunden 10] [--ergebnis <json>]
import { mkdirSync, existsSync, writeFileSync, readdirSync, copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : d; };
const require = createRequire(import.meta.url);
const pw = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const work = resolve(arg('arbeit')), data = join(work, 'daten');
if (existsSync(work)) throw new Error('Arbeitsordner existiert bereits (wird nie überschrieben)');
mkdirSync(data, { recursive: true });
const titel = arg('fenstertitel'), [fw, fh] = arg('fenstergroesse').split('x').map(Number);
const out = { programm: `Paket ${resolve(arg('paket'))}`, fenstertitel: titel, fenstergroesse: [fw, fh] };

const env = { ...process.env, NODE_OPTIONS: '' }; delete env.HA_TEST_QUELLE;
const app = await pw._electron.launch({ executablePath: resolve(arg('paket')), args: ['--no-sandbox', `--user-data-dir=${data}`], env });
const win = await app.firstWindow();
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 1215, width: 1280, height: 85 }));
// Auswahldialog ersetzen: Schaltflächen mitschreiben, die erste „Fenster: …<titel>…“ wählen
await app.evaluate(({ dialog }, t) => {
  globalThis.__haDialoge = [];
  dialog.showMessageBox = async (_w, o) => {
    const opts = o || _w; globalThis.__haDialoge.push({ title: opts.title, message: opts.message, buttons: opts.buttons });
    const i = (opts.buttons || []).findIndex((b) => b.startsWith('Fenster: ') && b.includes(t));
    return { response: i >= 0 ? i : opts.cancelId ?? (opts.buttons || []).length - 1 };
  };
}, titel);
const status = () => app.evaluate(({ app: a }) => a.haStatus());
await win.click('nav button[data-area="aufnahme"]');
await win.fill('#recTrainer', 'Fensterprobe');
await win.fill('#recRegion', '');
if (await win.isChecked('#recAuto')) await win.uncheck('#recAuto');
await win.click('#bRecStart');
for (let t = Date.now(); !(await status()).recording; await sleep(250)) if (Date.now() - t > 30e3) break;
const s1 = await status();
await sleep(Number(arg('sekunden', 10)) * 1000);
await win.click('#bRecStop');
for (let t = Date.now(); (await status()).recording; await sleep(250)) if (Date.now() - t > 60e3) break;
await sleep(1500);
const dialoge = await app.evaluate(() => globalThis.__haDialoge);
const id = s1.recording && s1.recording.id;
const ver = id ? await win.evaluate((i) => window.handarchiv.call('aufnahme', 'verify', { id: i }), id) : null;
await app.close();

out.dialog = dialoge[0] || null;
const buttons = (out.dialog && out.dialog.buttons) || [];
out.angeboten = { bildschirme: buttons.filter((b) => !b.startsWith('Fenster: ') && b !== 'Abbrechen').length, fenster: buttons.filter((b) => b.startsWith('Fenster: ')),
  eigenesFensterAngeboten: buttons.some((b) => /Poker-Handarchiv/.test(b)) };
const recs = readdirSync(join(data, 'aufzeichnungen')).filter((f) => f.endsWith('.pai-rec.sqlite'));
const tmp = mkdtempSync(join(tmpdir(), 'fq-')), c = join(tmp, 'r.sqlite'); copyFileSync(join(data, 'aufzeichnungen', recs[0]), c);
const db = new DatabaseSync(c, { readOnly: true });
out.bilder = { anzahl: Number(db.prepare('SELECT COUNT(*) AS n FROM frames').get().n), groessen: db.prepare('SELECT w, h, COUNT(*) AS n FROM frames GROUP BY w, h').all().map((r) => ({ w: r.w, h: r.h, n: Number(r.n) })),
  quelle: JSON.parse(db.prepare("SELECT v FROM meta WHERE k = 'source'").get()?.v ?? 'null') };
db.close(); rmSync(tmp, { recursive: true, force: true });
out.pruefung = ver;
out.bestanden = out.angeboten.fenster.some((b) => b.includes(titel)) && out.angeboten.bildschirme >= 1 && !out.angeboten.eigenesFensterAngeboten && out.bilder.anzahl > 0
  && out.bilder.groessen.every((g) => Math.abs(g.w - fw) <= 16 && Math.abs(g.h - fh) <= 40) && !!ver && ver.ok !== false;
if (arg('ergebnis')) writeFileSync(arg('ergebnis'), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
