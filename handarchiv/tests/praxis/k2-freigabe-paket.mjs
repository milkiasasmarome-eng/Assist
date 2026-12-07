// Testgerüst (nicht Teil der Anwendung): Korrekturrahmen K2, Kriterium A1 – Freigabe der Trainingsquellen im gebauten Paket.
// Arbeitet auf einer KOPIE eines Archivs im alten Format pai.handarchiv/1 (z. B. FAT-Archiv rc.5 mit PokerTrainer- und PokerTH-Daten):
//   1. Start ⇒ Migration auf /2 mit geprüfter Sicherung „…_vor-Migration-2.sqlite“; Rohdaten unverändert
//   2. ohne Nachweis: keine Spieler, Profile, Berichte, Sitzungen sichtbar (alles gesperrt); Export ohne Spielerdaten
//   3. Nachweis mit falscher Datei ⇒ abgelehnt; mit der Programmdatei des eigenen PokerTrainers + Bestätigung ⇒ freigegeben
//   4. danach nur PokerTrainer-Daten sichtbar, PokerTH (fremdes Programm) bleibt gesperrt; Export ohne PokerTH-Inhalte
//   5. Widerruf ⇒ wieder alles gesperrt
// Die Dialoge des Hauptprozesses werden ersetzt (Dateiwahl, Bestätigung), alles andere läuft wie im Programm.
// Aufruf: DISPLAY=:98 node tests/praxis/k2-freigabe-paket.mjs --paket <exe> --archiv <handarchiv.sqlite /1> --programmdatei <PokerTrainer_2.1.html>
//         --arbeit <neuer ordner> [--ergebnis <json>]
import { mkdirSync, existsSync, writeFileSync, copyFileSync, readdirSync, mkdtempSync, rmSync } from 'node:fs';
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
const src = resolve(arg('archiv'));
copyFileSync(src, join(data, 'handarchiv.sqlite')); if (existsSync(`${src}-wal`)) copyFileSync(`${src}-wal`, join(data, 'handarchiv.sqlite-wal'));
const out = { programm: `Paket ${resolve(arg('paket'))}`, archiv: src, schritte: {} };

function count(file) {
  const t = mkdtempSync(join(tmpdir(), 'k2f-')); const c = join(t, 'a.sqlite'); copyFileSync(file, c); if (existsSync(`${file}-wal`)) copyFileSync(`${file}-wal`, `${c}-wal`);
  const db = new DatabaseSync(c, { readOnly: true });
  try { return { format: JSON.parse(db.prepare("SELECT v FROM ha_meta WHERE k = 'format'").get().v), hands: Number(db.prepare('SELECT COUNT(*) AS n FROM hands').get().n), haende: Number(db.prepare('SELECT COUNT(*) AS n FROM ha_haende').get().n), teil: Number(db.prepare('SELECT COUNT(*) AS n FROM ha_teilhaende').get().n) }; }
  finally { db.close(); rmSync(t, { recursive: true, force: true }); }
}
out.vorher = count(join(data, 'handarchiv.sqlite'));

const app = await pw._electron.launch({ executablePath: resolve(arg('paket')), args: ['--no-sandbox', `--user-data-dir=${data}`], env: { ...process.env, NODE_OPTIONS: '' } });
const win = await app.firstWindow();
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 1215, width: 1280, height: 85 }));
const call = (area, op, a = {}) => win.evaluate(([x, y, z]) => window.handarchiv.call(x, y, z), [area, op, a]);
const dialogs = (open, box = 0, save = null) => app.evaluate(({ dialog }, [o, b, s]) => {
  dialog.showOpenDialog = async () => (o ? { canceled: false, filePaths: [o] } : { canceled: true, filePaths: [] });
  dialog.showMessageBox = async () => ({ response: b });
  dialog.showSaveDialog = async () => (s ? { canceled: false, filePath: s } : { canceled: true });
}, [open, box, save]);
for (let t = Date.now(); !(await call('archiv', 'uebersicht')).ok; await sleep(250)) if (Date.now() - t > 60e3) throw new Error('Archivdienst startet nicht');

// 1. Migration
const ub = (await call('archiv', 'uebersicht')).result;
const sich = readdirSync(join(data, 'Sicherungen')).filter((f) => /vor-Migration-2/.test(f));
out.schritte.migration = { migration: ub.migration, sicherungen: sich, gesperrt: ub.gesperrt };
// 2. ohne Nachweis
const sp0 = await call('archiv', 'spieler'), si0 = await call('archiv', 'sitzungen'), be0 = await call('archiv', 'berichte', {});
const prof0 = await call('archiv', 'profil', { key: 'env-pokertrainer-2-1/Hanna' });
const x0 = join(work, 'export-ohne-nachweis.xlsx'); await dialogs(null, 0, x0); const ex0 = await call('system', 'exportXlsx');
out.schritte.ohneNachweis = { spieler: sp0.ok ? sp0.result.length : sp0.reason, sitzungen: si0.ok ? si0.result.length : si0.reason, berichte: be0.ok ? be0.result.length : be0.reason,
  profilHanna: prof0.ok ? 'sichtbar (Fehler)' : prof0.reason, export: ex0.ok ? ex0.result.sheets : ex0.reason };
// 3. Nachweis: falsche Datei, dann die echte Programmdatei
await dialogs(resolve(arg('paket')), 0); const n1 = await call('system', 'quelleNachweisen', { id: 'pokertrainer-2-1' });
await dialogs(resolve(arg('programmdatei')), 1); const n2 = await call('system', 'quelleNachweisen', { id: 'pokertrainer-2-1' });
await dialogs(resolve(arg('programmdatei')), 0); const n3 = await call('system', 'quelleNachweisen', { id: 'pokertrainer-2-1' });
const nPth = await call('system', 'quelleNachweisen', { id: 'pokerth-1-1-2' });
out.schritte.nachweis = { falscheDatei: n1.ok ? 'angenommen (Fehler)' : n1.reason, ohneBestaetigung: n2.ok ? 'angenommen (Fehler)' : n2.reason, echteDatei: n3.ok ? n3.result : n3.reason, pokerth: nPth.ok ? 'angenommen (Fehler)' : nPth.reason };
// 4. nach Nachweis
const sp1 = await call('archiv', 'spieler'), si1 = await call('archiv', 'sitzungen');
const prof1 = await call('archiv', 'profil', { key: 'env-pokertrainer-2-1/Hanna' }), profPth = await call('archiv', 'profil', { key: 'env-pokerth-1-1-2/Hanna.sca9780' });
const x1 = join(work, 'export-mit-nachweis.xlsx'); await dialogs(null, 0, x1); const ex1 = await call('system', 'exportXlsx');
out.schritte.mitNachweis = { spieler: sp1.ok ? sp1.result.length : sp1.reason, umgebungen: sp1.ok ? [...new Set(sp1.result.map((p) => p.umgebung))] : null, sitzungen: si1.ok ? si1.result.map((s) => s.umgebung) : si1.reason,
  profilHanna: prof1.ok ? { haende: prof1.result.hands, abdeckung: prof1.result.coverage.bekannt ? prof1.result.coverage.anteil : 'unbekannt', vpip: prof1.result.basic.vpip.reliability, stil: prof1.result.style.text } : prof1.reason,
  profilPokerTH: profPth.ok ? 'sichtbar (Fehler)' : profPth.reason, export: ex1.ok ? ex1.result.sheets : ex1.reason };
// 5. Widerruf
const w = await call('system', 'nachweisWiderrufen', { id: 'pokertrainer-2-1' });
const sp2 = await call('archiv', 'spieler');
out.schritte.widerruf = { widerruf: w.ok, spieler: sp2.ok ? sp2.result.length : sp2.reason };
await app.close();

out.nachher = count(join(data, 'handarchiv.sqlite'));
// Export-Inhalte unabhängig prüfen: nach Nachweis keine PokerTH-Zeichenfolge im Export
const unzipText = (f) => { try { return require('node:child_process').execFileSync('unzip', ['-p', f], { maxBuffer: 512 * 1048576 }).toString('utf8'); } catch { return ''; } };
out.exportPruefung = { ohneNachweisEnthaeltSpieler: /Hanna|Hedda|Mila/.test(unzipText(x0)), mitNachweisEnthaeltPokerTH: /pokerth|PokerTH/.test(unzipText(x1)), mitNachweisEnthaeltPokerTrainer: /Hanna/.test(unzipText(x1)) };
const S = out.schritte;
out.bestanden = !!S.migration.migration && S.migration.sicherungen.length === 1 && out.nachher.format === 'pai.handarchiv/2'
  && out.vorher.hands === out.nachher.hands && out.vorher.haende === out.nachher.haende && out.vorher.teil === out.nachher.teil
  && S.ohneNachweis.spieler === 0 && S.ohneNachweis.sitzungen === 0 && S.ohneNachweis.berichte === 0 && typeof S.ohneNachweis.profilHanna === 'string' && !/sichtbar/.test(S.ohneNachweis.profilHanna)
  && !/angenommen/.test(S.nachweis.falscheDatei) && !/angenommen/.test(S.nachweis.ohneBestaetigung) && S.nachweis.echteDatei && S.nachweis.echteDatei.freigegeben === true && !/angenommen/.test(S.nachweis.pokerth)
  && S.mitNachweis.spieler > 0 && JSON.stringify(S.mitNachweis.umgebungen) === JSON.stringify(['pokertrainer-2-1']) && !/sichtbar/.test(S.mitNachweis.profilPokerTH)
  && S.widerruf.spieler === 0 && !out.exportPruefung.ohneNachweisEnthaeltSpieler && !out.exportPruefung.mitNachweisEnthaeltPokerTH && out.exportPruefung.mitNachweisEnthaeltPokerTrainer;
if (arg('ergebnis')) writeFileSync(arg('ergebnis'), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
