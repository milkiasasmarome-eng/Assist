// Echte Bildschirmaufnahme in der gebauten Desktop-Anwendung (0.6.0, FAT A3–A5): über die Oberfläche der Offline-Seite, mit einer
// echten Bildschirmquelle. Läuft nur mit Bildschirm (Windows; Linux mit Xvfb: PAI_TEST_BILDSCHIRM=1 xvfb-run -a node …), sonst
// „nicht geprüft“. Die Quellwahl des Hauptprozesses ist ein Systemdialog, den ein Test nicht bedienen kann – der Test beantwortet ihn
// in der Testinstanz selbst (erste Bildschirmquelle bzw. „Abbrechen“) und hält fest, was angeboten wurde. Alle Prüfungen des Produkts
// (nur Offline-Seite, nur Betriebsart A, nur angemeldete Aufnahme, Sperre von Betriebsart B) bleiben wirksam und werden mitgeprüft.
// Aufruf: node tests/desktop/capture.mjs <programm>
import { mkdtempSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { launchApp, killHard, DISPLAY, T } from './platform.mjs';

const exe = process.argv[2];
const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: !!ok, detail: String(detail).slice(0, 700) });
let dir = null;
function finish() {
  // Die Testaufnahmen zeigen den echten Bildschirm: den Testordner in jedem Fall wieder löschen (auch bei Fehlschlag)
  let cleaned = true;
  if (dir) { try { rmSync(dir, { recursive: true, force: true, maxRetries: 40, retryDelay: 250 }); } catch { cleaned = false; } }
  if (dir) results.push({ name: 'C11 Testaufnahmen des Bildschirms wieder gelöscht', ok: cleaned && !existsSync(dir), detail: cleaned ? '' : `Ordner bitte von Hand löschen: ${dir}` });
  const pass = results.filter((r) => r.ok).length;
  console.log(JSON.stringify({ pass, total: results.length, results }, null, 2));
  process.exit(pass === results.length ? 0 : 1);
}
if (!DISPLAY) {
  console.log(JSON.stringify({ pass: 0, total: 0, skipped: 'kein Bildschirm (unter Linux nur mit DISPLAY und PAI_TEST_BILDSCHIRM=1)', results }, null, 2));
  process.exit(0);
}
dir = mkdtempSync(join(tmpdir(), 'pai-cap-'));
const recDir = join(dir, 'aufzeichnungen');
const recFiles = () => (existsSync(recDir) ? readdirSync(recDir) : []);
const errors = [];

/** Quellwahl in der Testinstanz beantworten: erste Bildschirmquelle (oder „Abbrechen“, wenn verlangt); andere Dialoge schließen und festhalten. */
const answerSourceDialog = (app) => app.evaluate(({ dialog }) => {
  globalThis.__paiTestDialoge = [];
  globalThis.__paiTestAbbrechen = false;
  dialog.showMessageBox = async (...a) => {
    const o = (a.length > 1 ? a[1] : a[0]) || {};
    const entry = { title: o.title || '', message: o.message || '', buttons: o.buttons || [], noLink: o.noLink, choice: null };
    globalThis.__paiTestDialoge.push(entry);
    const cancel = { response: Number.isInteger(o.cancelId) ? o.cancelId : 0, checkboxChecked: false };
    if (!/Welche Quelle/.test(entry.message)) { entry.choice = '(kein Quelldialog, geschlossen)'; return cancel; }
    if (globalThis.__paiTestAbbrechen) { entry.choice = '(Abbrechen)'; return cancel; }
    let i = entry.buttons.findIndex((b) => /^(Ganzer Bildschirm|Bildschirm)/.test(b));
    if (i < 0) i = 0;
    entry.choice = entry.buttons[i];
    return { response: i, checkboxChecked: false };
  };
});
const dialogs = (app) => app.evaluate(() => globalThis.__paiTestDialoge || []);
const sourceDialogs = async (app) => (await dialogs(app)).filter((d) => /Welche Quelle/.test(d.message));

async function open() {
  const app = await launchApp(exe, dir);
  const win = await app.firstWindow({ timeout: T(60000) });
  win.on('pageerror', (e) => errors.push(String(e)));
  await win.waitForLoadState('domcontentloaded');
  await win.goto('app://pai/app/offline.html');
  await win.waitForLoadState('domcontentloaded');
  await win.waitForFunction(() => window.paiDesktop && typeof document.getElementById('bRecStart').onclick === 'function', null, { timeout: T(30000) });
  await answerSourceDialog(app);
  return { app, win };
}
const text = (win, id) => win.evaluate((x) => document.getElementById(x).textContent, id);
const click = (win, id) => win.evaluate((x) => document.getElementById(x).click(), id);
const frames = (win) => win.evaluate(() => { const el = document.getElementById('recIndicator'); const m = el.hidden ? null : el.textContent.match(/(\d+) Bilder/); return m ? Number(m[1]) : -1; });
const waitFrames = (win, n, ms = 60000) => win.waitForFunction((k) => { const el = document.getElementById('recIndicator'); const m = el.hidden ? null : el.textContent.match(/(\d+) Bilder/); return !!m && Number(m[1]) >= k; }, n, { timeout: T(ms) });
const list = (win) => win.evaluate(async () => (await window.paiDesktop.rec.call('list')).list.map((x) => ({ id: x.id, status: x.status, frames: x.frames, open: x.open, trainer: x.trainer })));
const recState = (win) => win.evaluate(async () => (await window.paiDesktop.modes.get()).status);
const ui = async (win) => { try { return JSON.stringify({ info: await text(win, 'recInfo'), anzeige: await text(win, 'recIndicator'), modus: await text(win, 'modeStatus') }); } catch (e) { return `Oberfläche nicht lesbar: ${e.message}`; } };
/** Ein Prüfschritt; ein Fehler (z. B. Zeitüberschreitung) wird als nicht bestanden mit dem Zustand der Oberfläche festgehalten. */
async function step(name, fn, win) {
  try { const r = await fn(); check(name, r.ok, r.detail); return r; }
  catch (e) { check(name, false, `${String(e && e.message || e).split('\n')[0]} · ${win ? await ui(win) : ''}`); return { ok: false, failed: true }; }
}

let { app, win } = await open();
await win.evaluate(() => { document.getElementById('recTrainer').value = 'Selbsttest Bildschirmaufnahme'; });

await step('C1 ohne Betriebsart A keine Aufnahme, keine Quellwahl, keine Datei (Gegenprobe)', async () => {
  await click(win, 'bRecStart');
  await win.waitForFunction(() => /nicht gestartet/.test(document.getElementById('recInfo').textContent), null, { timeout: T(15000) });
  const d = { info: await text(win, 'recInfo'), dialogs: (await dialogs(app)).length, list: (await list(win)).length, files: recFiles().length };
  return { ok: /Betriebsart A/.test(d.info) && d.dialogs === 0 && d.list === 0 && d.files === 0, detail: JSON.stringify(d) };
}, win);

await click(win, 'bModeA');
await win.waitForFunction(() => /Betriebsart A aktiv/.test(document.getElementById('modeStatus').textContent), null, { timeout: T(15000) }).catch(() => {});

await step('C2 Quellwahl abgebrochen: verständliche Meldung, keine Datei zurückgelassen, Aufnahme abgemeldet', async () => {
  await app.evaluate(() => { globalThis.__paiTestAbbrechen = true; });
  await win.evaluate(() => { document.getElementById('recInfo').textContent = ''; });
  await click(win, 'bRecStart');
  await win.waitForFunction(() => /nicht gestartet/.test(document.getElementById('recInfo').textContent), null, { timeout: T(30000) });
  const d = { info: await text(win, 'recInfo'), list: (await list(win)).length, files: recFiles().length, st: (await recState(win)).recording, dialogs: (await sourceDialogs(app)).length, startGesperrt: await win.evaluate(() => document.getElementById('bRecStart').disabled) };
  return { ok: /Bildschirmfreigabe nicht erteilt/.test(d.info) && d.list === 0 && d.files === 0 && d.st === 'keine' && d.dialogs === 1 && !d.startGesperrt, detail: JSON.stringify(d) };
}, win);
await app.evaluate(() => { globalThis.__paiTestAbbrechen = false; });

const run = await step('C3 Aufnahme läuft: Quellwahl mit Bildschirm zuerst und „Abbrechen“ zuletzt, eigene Fenster nicht angeboten, sichtbare Anzeige, Bilder zählen hoch', async () => {
  await click(win, 'bRecStart');
  await waitFrames(win, 3);
  const src = (await sourceDialogs(app)).at(-1);
  const ok = !!src && src.buttons.length >= 2 && src.buttons.at(-1) === 'Abbrechen' && /^(Ganzer Bildschirm|Bildschirm)/.test(src.buttons[0]) && src.choice === src.buttons[0]
    && !src.buttons.some((b) => /^Fenster: .*(Offline-Analyse|Adaptive Poker Intelligence|Poker-Trainingsanalyse)/.test(b));
  return { ok, detail: JSON.stringify({ anzeige: await text(win, 'recIndicator'), angeboten: src && src.buttons, gewaehlt: src && src.choice, noLink: src && src.noLink }) };
}, win);
if (!run.ok && run.failed) { await app.close().catch(() => {}); finish(); }

await step('C4 während der Aufnahme: Betriebsart B und Auswertung gesperrt', async () => {
  const d = await win.evaluate(async () => ({ toB: await window.paiDesktop.modes.set('B'), st: (await window.paiDesktop.modes.get()).status, analyze: document.getElementById('bAnalyze').disabled }));
  return { ok: !d.toB.ok && d.st.active === 'A' && d.st.recording !== 'keine' && d.analyze, detail: JSON.stringify({ toB: d.toB.ok, grund: d.toB.reason, aufnahme: d.st.recording, auswertungGesperrt: d.analyze }) };
}, win);

await step('C5 Pausieren hält die Bildzahl an, Fortsetzen zählt weiter', async () => {
  await click(win, 'bRecPause');
  await win.waitForFunction(() => /pausiert/.test(document.getElementById('recIndicator').textContent), null, { timeout: T(10000) });
  await win.waitForTimeout(T(700)); // Bilder, die beim Pausieren schon unterwegs waren, sind danach geschrieben
  const p1 = await frames(win); await win.waitForTimeout(2000); const p2 = await frames(win);
  await click(win, 'bRecResume');
  await waitFrames(win, p2 + 2, 30000);
  return { ok: p1 === p2 && p1 > 0, detail: `pausiert ${p1} → ${p2}, danach ${await frames(win)}` };
}, win);

await step('C12 Fenster verborgen (wie hinter dem Trainer): Bildrate bleibt erhalten (Befund W-2)', async () => {
  const hide = (h) => app.evaluate(({ BrowserWindow }, x) => { const w = BrowserWindow.getAllWindows()[0]; if (x) w.hide(); else w.show(); }, h);
  const fps = Number(await win.evaluate(() => document.getElementById('recFps').value));
  await hide(true);
  await win.waitForTimeout(1500);
  const a = await frames(win), t0 = Date.now();
  await win.waitForTimeout(10000);
  const b = await frames(win), secs = (Date.now() - t0) / 1000;
  await hide(false);
  await win.waitForTimeout(500);
  // gedrosselt wäre höchstens 1 Bild je Sekunde möglich; verlangt werden mindestens 65 % der eingestellten Rate
  return { ok: fps >= 2 && b - a >= Math.ceil(0.65 * fps * secs), detail: `${b - a} Bilder in ${secs.toFixed(1)} s bei verborgenem Fenster (eingestellt ${fps} je Sekunde, Soll etwa ${Math.round(fps * secs)})` };
}, win);

let firstId = null;
await step('C6 Beenden: Aufzeichnung abgeschlossen, Prüfkette bestätigt, in der Liste, Aufnahme abgemeldet', async () => {
  await click(win, 'bRecStop');
  await win.waitForFunction(() => /Prüfkette bestätigt|nicht auswertbar|fehlgeschlagen/.test(document.getElementById('recInfo').textContent), null, { timeout: T(60000) });
  const d = { info: await text(win, 'recInfo'), list: await list(win), st: (await recState(win)).recording };
  const first = d.list[0] || {}; firstId = first.id || null;
  return { ok: /abgeschlossen, Prüfkette bestätigt/.test(d.info) && d.list.length === 1 && first.status === 'abgeschlossen' && first.frames >= 5 && !first.open && d.st === 'keine', detail: JSON.stringify(d) };
}, win);

if (firstId) await step('C7 gespeichertes Bild: PNG in Quellgröße, nicht einfarbig, Zeitstempel aufsteigend', async () => {
  const d = await win.evaluate(async (id) => {
    const times = (await window.paiDesktop.rec.call('times', { id })).times;
    const f = (await window.paiDesktop.rec.call('frame', { id, seq: times.length - 1 })).frame;
    const bmp = await createImageBitmap(new Blob([f.png], { type: 'image/png' }));
    const c = new OffscreenCanvas(bmp.width, bmp.height); const g = c.getContext('2d'); g.drawImage(bmp, 0, 0);
    const px = g.getImageData(0, 0, bmp.width, bmp.height).data; const colors = new Set();
    for (let i = 0; i < px.length && colors.size < 50; i += 4 * 97) colors.add((px[i] << 16) | (px[i + 1] << 8) | px[i + 2]);
    return { bilder: times.length, aufsteigend: times.every((t, i) => i === 0 || t >= times[i - 1]), w: bmp.width, h: bmp.height, fw: f.w, fh: f.h, bytes: f.png.length, farben: colors.size, bildschirm: [screen.width, screen.height, devicePixelRatio] };
  }, firstId);
  return { ok: d.w >= 320 && d.h >= 200 && d.w === d.fw && d.h === d.fh && d.farben >= 2 && d.aufsteigend, detail: JSON.stringify(d) };
}, win);

// Abbruch während einer Aufnahme (Hauptprozess hart beendet), Neustart: unvollständig gelistet, wiederherstellbar, danach bestätigt
let before = -1, broken = null;
await step('C8 nach hartem Abbruch während der Aufnahme: keine Betriebsart aktiv, Aufzeichnung als unvollständig gelistet', async () => {
  await click(win, 'bRecStart');
  await waitFrames(win, 4);
  before = await frames(win);
  await killHard(app);
  ({ app, win } = await open());
  const d = { st: await recState(win), list: await list(win), rows: await win.evaluate(() => [...document.querySelectorAll('#recList div')].map((r) => r.textContent)) };
  broken = d.list.find((x) => x.status === 'läuft') || null;
  return { ok: d.st.active === null && d.st.recording === 'keine' && !!broken && !broken.open && d.rows.some((r) => /unvollständig – nach Abbruch/.test(r)),
    detail: JSON.stringify({ vorAbbruch: before, betriebsart: d.st.active, liste: d.list.map((x) => `${x.status}/${x.frames}`), zeilen: d.rows.length }) };
}, win);
if (broken) await step('C9 Wiederherstellung liefert die vollständig geschriebenen Bilder, Prüfkette bestätigt', async () => {
  await win.evaluate(() => [...document.querySelectorAll('#recList button')].find((b) => b.textContent === 'wiederherstellen').click());
  await win.waitForFunction(() => /Wiederhergestellt|fehlgeschlagen/.test(document.getElementById('recInfo').textContent), null, { timeout: T(60000) });
  const info = await text(win, 'recInfo'), l = await list(win);
  const n = Number((info.match(/Wiederhergestellt: (\d+)/) || [])[1] || 0);
  const v = await win.evaluate(async (id) => window.paiDesktop.rec.call('verify', { id }), broken.id);
  return { ok: n >= 1 && n <= before + 4 && (l.find((x) => x.id === broken.id) || {}).status === 'wiederhergestellt' && v.ok && v.frames === n, detail: JSON.stringify({ info, vorAbbruch: before, pruefung: { ok: v.ok, bilder: v.frames, grund: v.reason } }) };
}, win);

await step('C10 im Aufzeichnungsordner nur Aufzeichnungsdateien; keine Skriptfehler, keine unerwarteten Dialoge', async () => {
  const other = recFiles().filter((f) => !/\.pai-rec\.sqlite(-wal|-shm)?$/.test(f));
  const unexpected = (await dialogs(app)).filter((d) => !/Welche Quelle/.test(d.message));
  return { ok: other.length === 0 && errors.length === 0 && unexpected.length === 0, detail: [...other, ...errors.slice(0, 3), ...unexpected.map((d) => `Dialog: ${d.message}`)].join(' | ') };
}, win);
await app.close().catch(() => {});
finish();
