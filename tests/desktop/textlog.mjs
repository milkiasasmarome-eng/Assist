// Betriebsart A in der gebauten Desktop-Anwendung, ganze Kette mit Textprotokoll (0.5.1):
// abgeschlossene Aufzeichnung → Bilderkennung + OCR des Protokolls (tesseract.js aus dem Paket, ohne Netz) → Hände → Regelprüfung →
// Export (pai.hands.jsonl) → Import ins Gegnergedächtnis (SQLite) → Gegnerprofil. Referenz: PokerTH-Protokoll (.pdb).
// Aufruf: node tests/desktop/textlog.mjs <programm> <aufzeichnung.json | bilderordner> <profil.json> <pokerth.pdb> [ausgabe.json]
// 0.6.0: Ein Bilderordner wird vorab als Aufzeichnungsdatei pai.aufzeichnung/2 (SQLite) in den Nutzerdatenordner geschrieben und in der
// Anwendung über die Liste gespeicherter Aufzeichnungen geladen (volle Länge, Bild für Bild). X7/X8: Import des Protokolls derselben
// Partie ins selbe Gedächtnis ⇒ quellenübergreifende Dubletten, Profile unverändert.
import { _electron as electron } from 'playwright-core';
import { mkdtempSync, readFileSync, writeFileSync, statSync, readdirSync } from 'node:fs';
import { RecordingStore } from '../../src/capture/rec-store.js';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { gunzipSync } from 'node:zlib';
import { readPokerThLog } from '../../src/data/adapters/pokerth-reader.js';
import { fromPokerThLog } from '../../src/data/adapters/pokerth-log.js';

const [exe, recFile, layFile, pdbFile, outFile] = process.argv.slice(2);
const userData = mkdtempSync(join(tmpdir(), 'pai-textlog-'));
let recId = null;
if (statSync(recFile).isDirectory()) {
  const st = new RecordingStore(join(userData, 'aufzeichnungen'));
  const { id } = st.create({ trainer: 'PokerTH 1.1.2', source: 'bilddateien', fps: 1 });
  const fr = readdirSync(join(recFile, 'frames')).filter((f) => f.endsWith('.png')).sort((a, b) => Number(a.slice(0, -4)) - Number(b.slice(0, -4)));
  for (const f of fr) { const r = st.append(id, { t: Number(f.slice(0, -4)), png: readFileSync(join(recFile, 'frames', f)), w: 0, h: 0 }); if (!r.ok) throw new Error(r.reason); }
  st.finish(id); recId = id;
  console.error(`# Aufzeichnungsdatei: ${fr.length} Bilder, ${Math.round(st.info(id).fileBytes / 1048576)} MB`);
}
const results = [], check = (name, ok, detail = '') => results.push({ name, ok: !!ok, detail });
const app = await electron.launch({ executablePath: exe, args: ['--no-sandbox', '--ozone-platform=headless', `--user-data-dir=${userData}`] });
const win = await app.firstWindow();
const errors = [], requests = [];
win.on('pageerror', (e) => errors.push(String(e)));
win.on('request', (r) => requests.push(r.url()));
const dialogs = []; win.on('dialog', (d) => { dialogs.push(d.message()); d.dismiss().catch(() => {}); });
await win.waitForLoadState('domcontentloaded');
await win.goto('app://pai/app/offline.html');
await win.waitForLoadState('domcontentloaded');
await win.evaluate(() => document.getElementById('bModeA').click());
if (recId) {
  await win.waitForFunction(() => [...document.querySelectorAll('#recList button')].some((b) => b.textContent === 'laden'), null, { timeout: 60000 });
  await win.evaluate(() => [...document.querySelectorAll('#recList button')].find((b) => b.textContent === 'laden').click());
  await win.waitForFunction(() => /Prüfkette bestätigt/.test(document.getElementById('recInfo').textContent), null, { timeout: 600000 });
} else {
  await win.setInputFiles('#fRec', recFile);
  await win.waitForFunction(() => /Prüfsumme bestätigt/.test(document.getElementById('recInfo').textContent), null, { timeout: 120000 });
}
await win.setInputFiles('#fLayout', layFile);
await win.waitForFunction(() => /vollständig kalibriert/.test(document.getElementById('layoutInfo').textContent), null, { timeout: 30000 });
const t0 = Date.now();
await win.evaluate(() => document.getElementById('bAnalyze').click());
await win.waitForFunction(() => /Gegnergedächtnis|nicht möglich/.test(document.getElementById('memInfo').textContent + document.getElementById('anaInfo').textContent), null, { timeout: 4 * 3600000 }); // 0.6.0: volle Länge (R8), vor jeder Auswertung angehoben
const info = await win.evaluate(() => ({ ana: document.getElementById('anaInfo').textContent, mem: document.getElementById('memInfo').textContent }));
check('X1 Auswertung mit Textprotokoll abgeschlossen (OCR im Paket, offline)', /Textprotokoll:/.test(info.mem), `${info.mem} · ${Math.round((Date.now() - t0) / 1000)} s`);
check('X2 keine Anfragen außerhalb app:// (Netzsperre, OCR lokal)', requests.every((u) => /^(app:|blob:|data:|devtools:)/.test(u)), requests.filter((u) => !/^(app:|blob:|data:|devtools:)/.test(u)).slice(0, 3).join(' '));
console.error('# Auswertung:', JSON.stringify(info));
// Export der übernehmbaren Hände (Download) und Abgleich mit der Referenz
if (await win.evaluate(() => document.getElementById('bExportMemory').disabled)) { check('X3 übernommene Hände gleich dem Protokoll', false, 'keine Hand übernehmbar'); await app.close(); console.log(JSON.stringify({ results }, null, 2)); process.exit(1); }
// Download im Test abfangen: Link-Klick des Exports liefert einen blob:-Link; Inhalt im Fenster lesen (kein Speicherdialog)
const jsonl = await win.evaluate(() => new Promise((resolve) => {
  const orig = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { HTMLAnchorElement.prototype.click = orig; fetch(this.href).then((r) => r.text()).then(resolve); };
  document.getElementById('bExportMemory').click();
}));
const lines = jsonl.trim().split('\n').map((l) => JSON.parse(l)).filter((x) => x.schema === 'pai.hand/1');
const ref = (() => { const rows = readPokerThLog(new Uint8Array(readFileSync(pdbFile))); if (new Set(rows.hands.map((h) => h.UniqueGameID)).size !== 1) throw new Error('Referenz mit mehreren Partien – Zuordnung nicht eindeutig'); return new Map(fromPokerThLog(rows, { fileSha256: rows.fileSha256 }).accepted.map((h) => [h.source.hand, h])); })();
const sig = (h) => JSON.stringify({ seats: h.seats.map((s) => [s.seat, s.name, s.stack]), button: h.button, actions: h.actions, board: h.board, collected: h.result.collected });
const correct = lines.filter((h) => ref.has(h.source.hand) && sig(ref.get(h.source.hand)) === sig(h)).length;
check('X3 übernommene Hände gleich dem Protokoll (keine falsche Übernahme)', lines.length > 0 && correct === lines.length, `${correct}/${lines.length} richtig`);
// Import in das Gegnergedächtnis der Anwendung (SQLite) über Datenverwaltung → Handhistorie
const file = join(userData, 'gedaechtnis.jsonl'); writeFileSync(file, jsonl);
await win.goto('app://pai/app/index.html');
await win.waitForLoadState('domcontentloaded'); await win.waitForTimeout(2500);
await win.evaluate(() => { const b = [...document.querySelectorAll('nav button, nav a, [role=tab]')].find((x) => /Daten/.test(x.textContent)); if (b) b.click(); });
await win.waitForSelector('#impAuth', { timeout: 30000 });
await win.evaluate(() => { document.getElementById('impAuth').checked = true; document.getElementById('impPseud').checked = false; });
await win.setInputFiles('input[data-action="import-jsonl"]', file);
try { await win.waitForFunction(() => /Import/.test(document.getElementById('importOut')?.textContent || ''), null, { timeout: 60000 }); }
catch { console.error('# Import ohne Meldung:', JSON.stringify({ dialogs, out: await win.evaluate(() => document.getElementById('importOut')?.textContent), log: await win.evaluate(() => document.querySelector('pre.log')?.textContent?.slice(-500)) })); }
const imp = await win.evaluate(() => document.getElementById('importOut').textContent);
check('X4 Import ins Gegnergedächtnis (SQLite): alle neu', new RegExp(`${lines.length} gültig`).test(imp) && new RegExp(`${lines.length} neu`).test(imp), imp);
const file2 = join(userData, 'gedaechtnis-erneut.jsonl'); writeFileSync(file2, jsonl); // andere Datei, sonst feuert „change“ nicht
await win.evaluate(() => { document.getElementById('importOut').textContent = ''; });
await win.setInputFiles('input[data-action="import-jsonl"]', file2);
await win.waitForFunction((n) => /Dubletten/.test(document.getElementById('importOut')?.textContent || '') && new RegExp(`0 neu`).test(document.getElementById('importOut').textContent), lines.length, { timeout: 60000 });
check('X5 erneuter Import: 0 neu (keine Dubletten im Gedächtnis)', true, await win.evaluate(() => document.getElementById('importOut').textContent));
// X7/X8 (0.6.0): reguläres Protokoll derselben Partie zusätzlich importieren ⇒ dieselben Hände werden nicht doppelt gezählt
const before = await win.evaluate(async () => JSON.stringify(await window.__pai.mem.players()));
await win.evaluate(() => { const c = document.querySelector('input[data-setting="selfPokerThNone"]'); if (c && !c.checked) c.click(); });
await win.waitForTimeout(300);
await win.setInputFiles('input[data-action="import-pokerth"]', pdbFile);
await win.waitForFunction(() => window.__pai.log.some((l) => /PokerTH-Protokoll/.test(l)), null, { timeout: 120000 });
const pth = await win.evaluate(() => window.__pai.log.find((l) => /PokerTH-Protokoll/.test(l)));
const dupN = Number((pth.match(/(\d+) bereits aus anderer Quelle/) || [])[1] || 0);
check('X7 Protokoll derselben Partie: übernommene Bildhände als Dubletten aus anderer Quelle erkannt', dupN === lines.length, pth);
const after = await win.evaluate(async () => (await window.__pai.mem.players()).filter((p) => p.key.startsWith('visuell-')));
check('X8 Profile der Bildhände unverändert (keine doppelte Zählung)', JSON.stringify(JSON.parse(before).filter((p) => p.key.startsWith('visuell-'))) === JSON.stringify(after), `${after.length} Profile`);
check('X6 keine Skriptfehler', errors.length === 0, errors.slice(0, 3).join(' | '));
await app.close();
const ok = results.every((r) => r.ok);
const out = { total: results.length, passed: results.filter((r) => r.ok).length, results, hands: lines.length, correct };
console.log(JSON.stringify(out, null, 2));
if (outFile) writeFileSync(outFile, JSON.stringify(out, null, 2));
process.exit(ok ? 0 : 1);
