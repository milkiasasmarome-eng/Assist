// Testgerüst (nicht Teil der Anwendung): FAT 3 – nachträgliche Auswertung unterbrechbar und fortsetzbar, mit der echten Anwendung auf
// einer KOPIE eines Datenordners, in dem eine Auswertung durch Programmende unterbrochen wurde (Archiv: Auswertung „läuft“).
//   Nach dem Abschluss darf kein Eintrag mehr „läuft“ (L-H25).
//   a) Programmstart ⇒ unterbrochene Auswertung wird von selbst eingereiht und aus dem Zwischenstand fortgesetzt
//   b) während sie läuft, startet eine Aufnahme (über die Oberfläche) ⇒ Auswertung angehalten und wieder eingereiht
//   c) Aufnahme endet ⇒ Auswertung setzt aus dem Zwischenstand fort und wird abgeschlossen
//   d) Ergebnis gleich einer ununterbrochenen Auswertung derselben Aufzeichnung (--vergleich <handarchiv.sqlite>, z. B. aus FAT 7)
// Aufruf: DISPLAY=:98 node tests/praxis/fortsetzung.mjs --paket <exe> --quelle <datenordner> --arbeit <neuer ordner> [--vergleich <archiv>] [--ergebnis <json>]
import { cpSync, existsSync, writeFileSync, mkdtempSync, copyFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : d; };
const require = createRequire(import.meta.url);
const pw = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const work = resolve(arg('arbeit')), data = join(work, 'daten');
if (existsSync(work)) throw new Error('Arbeitsordner existiert bereits (wird nie überschrieben)');
cpSync(resolve(arg('quelle')), data, { recursive: true });
const out = { programm: `Paket ${resolve(arg('paket'))}`, quelle: resolve(arg('quelle')), arbeit: work, schritte: {} };

/** Archiv lesen, ohne Nebendateien im Ordner anzulegen: Kopie im Temp-Ordner. */
function query(file, fn) {
  const tmp = mkdtempSync(join(tmpdir(), 'fs-')); const c = join(tmp, 'a.sqlite');
  copyFileSync(file, c); if (existsSync(`${file}-wal`)) copyFileSync(`${file}-wal`, `${c}-wal`);
  const db = new DatabaseSync(c, { readOnly: true });
  try { return fn(db); } finally { db.close(); rmSync(tmp, { recursive: true, force: true }); }
}
const cacheCount = () => query(join(data, 'auswertung-zwischenstand.sqlite'), (db) => Object.fromEntries(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()
  .map((t) => [t.name, Number(db.prepare(`SELECT COUNT(*) AS n FROM "${t.name}"`).get().n)])));
const runs = () => query(join(data, 'handarchiv.sqlite'), (db) => db.prepare('SELECT nr, aufnahme, status, gestartet, beendet, fehler FROM ha_auswertungen ORDER BY nr').all());
const hands = (file, rec) => query(file, (db) => db.prepare('SELECT spiel, hand, status, gruende FROM ha_haende WHERE aufnahme = ? ORDER BY spiel, hand, status').all(rec));

out.vorher = { auswertungen: runs(), zwischenstand: cacheCount() };
const pending = out.vorher.auswertungen.filter((r) => r.status === 'läuft' || r.status === 'abgebrochen');
if (!pending.length) throw new Error('Quelle enthält keine unterbrochene Auswertung');
const recId = pending.at(-1).aufnahme;
log('unterbrochen:', recId, JSON.stringify(out.vorher.zwischenstand));

const app = await pw._electron.launch({ executablePath: resolve(arg('paket')), args: ['--no-sandbox', `--user-data-dir=${data}`], env: { ...process.env, NODE_OPTIONS: '', HA_TEST_QUELLE: '1' } });
const win = await app.firstWindow();
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 1215, width: 1280, height: 85 }));
// Beobachtung (verändert nichts): Fortschrittsmeldungen des Auswertungs-Threads im Hauptprozess mitschreiben – der Status zeigt nur
// die jeweils letzte Meldung, „Fortsetzung aus Zwischenstand“ wäre beim Abfragen sonst meist schon überschrieben.
await app.evaluate(() => {
  const { Worker } = process.getBuiltinModule('node:worker_threads');
  const orig = Worker.prototype.emit; globalThis.__haMeldungen = [];
  Worker.prototype.emit = function (ev, m, ...r) { if (ev === 'message' && m && m.type === 'progress') globalThis.__haMeldungen.push(String(m.text)); return orig.call(this, ev, m, ...r); };
});
const status = () => app.evaluate(({ app: a }) => a.haStatus());
const seen = new Set();
const watch = async (until, limitMs) => {
  const t = Date.now();
  for (;;) {
    const s = await status();
    for (const m of await app.evaluate(() => globalThis.__haMeldungen.splice(0))) seen.add(m.replace(/\d+ ?\/ ?\d+/g, '#'));
    if (s.analysis.job && s.analysis.job.progress) seen.add(s.analysis.job.progress.replace(/\d+ \/ \d+/g, '#'));
    for (const h of s.analysis.history || []) seen.add(`[Verlauf] ${h.text}`);
    if (until(s)) return s;
    if (Date.now() - t > limitMs) throw new Error('Zeitüberschreitung');
    await sleep(250);
  }
};

// a) Start ⇒ Fortsetzung aus dem Zwischenstand
const sA = await watch((s) => s.analysis.job && s.analysis.job.id === recId && /Bild|Fortsetzung/.test(s.analysis.job.progress || ''), 120e3);
await sleep(8000); // etwas weiterlaufen lassen, damit der Zwischenstand wächst
const progA = (await status()).analysis.job;
out.schritte.a = { jobNachStart: sA.analysis.job && sA.analysis.job.id, fortsetzungGemeldet: [...seen].some((x) => /Fortsetzung aus Zwischenstand/.test(x)), fortschritt: progA && progA.progress };
log('a)', JSON.stringify(out.schritte.a));

// b) Aufnahme starten (Oberfläche) ⇒ Auswertung angehalten, wieder eingereiht
await win.click('nav button[data-area="aufnahme"]');
await win.fill('#recTrainer', 'Unterbrechungsprobe');
await win.fill('#recRegion', '');
if (await win.isChecked('#recAuto')) await win.uncheck('#recAuto');
await win.click('#bRecStart');
const sB = await watch((s) => !!s.recording && !s.analysis.job, 30e3);
await sleep(1500);
const cacheB = cacheCount();
out.schritte.b = { aufnahmeLaeuft: !!sB.recording, auswertungAngehalten: !sB.analysis.job, wiederEingereiht: sB.analysis.queue.includes(recId),
  zwischenstandBeimAnhalten: cacheB, auswertungenImArchiv: runs().filter((r) => r.aufnahme === recId) };
log('b)', JSON.stringify(out.schritte.b).slice(0, 400));
await sleep(10000);
const sB2 = await status();
out.schritte.b.waehrendAufnahmeKeineAuswertung = !sB2.analysis.job;

// c) Aufnahme beenden ⇒ Fortsetzung und Abschluss
seen.clear();
await win.click('#bRecStop');
await watch((s) => !s.recording, 60e3);
const sC = await watch((s) => !s.recording && !s.analysis.job && !s.analysis.queue.includes(recId) && (s.analysis.history || []).length > 0, 3 * 3600e3);
const done = runs().filter((r) => r.aufnahme === recId);
out.schritte.c = { fortsetzungGemeldet: [...seen].some((x) => /Fortsetzung aus Zwischenstand/.test(x)), meldungen: [...seen].filter((x) => /Fortsetzung|angehalten|fortsetzen|abgeschlossen|übernommen/i.test(x)).slice(0, 12),
  auswertungen: done, abgeschlossen: done.some((r) => r.status === 'abgeschlossen'), letzte: sC.analysis.last,
  // L-H25: nach dem Abschluss steht kein Eintrag mehr auf „läuft“ (der durch Programmende unterbrochene ist als abgebrochen geschlossen)
  nochLaufend: runs().filter((r) => r.status === 'läuft') };
log('c)', JSON.stringify(out.schritte.c).slice(0, 600));
await app.close();

// d) Vergleich mit einer ununterbrochenen Auswertung derselben Aufzeichnung
const mine = hands(join(data, 'handarchiv.sqlite'), recId);
out.haende = { anzahl: mine.length, nachStatus: mine.reduce((m, h) => ({ ...m, [h.status]: (m[h.status] || 0) + 1 }), {}) };
if (arg('vergleich')) {
  const ref = hands(resolve(arg('vergleich')), recId);
  out.vergleich = { archiv: resolve(arg('vergleich')), anzahl: ref.length, gleich: JSON.stringify(ref) === JSON.stringify(mine) };
}
out.bestanden = out.schritte.a.fortsetzungGemeldet && out.schritte.b.auswertungAngehalten && out.schritte.b.wiederEingereiht && out.schritte.b.waehrendAufnahmeKeineAuswertung
  && out.schritte.c.fortsetzungGemeldet && out.schritte.c.abgeschlossen && out.schritte.c.nochLaufend.length === 0 && mine.length > 0 && (!out.vergleich || out.vergleich.gleich);
if (arg('ergebnis')) writeFileSync(arg('ergebnis'), JSON.stringify(out, null, 1));
log('Ergebnis:', out.bestanden, JSON.stringify(out.haende), JSON.stringify(out.vergleich || {}));
