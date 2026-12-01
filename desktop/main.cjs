// Modul 10 – Windows-Desktop-Hülle (Electron). Lädt die vorhandene Oberfläche app/ über das eigene Protokoll app://pai/
// (gleiche Herkunft für ES-Module, Worker und IndexedDB), ohne Browser, ohne Internet.
// Schutz: kein Node im Renderer, Sandbox, Kontextisolation; alle Anfragen außer app:// und devtools:// werden abgewiesen;
// Berechtigungen (Kamera, Mikrofon, Benachrichtigungen …) werden verweigert; Bildschirmfreigabe nur für die Offline-Seite nach
// sichtbarer Quellwahl im Dialog (Modul 06, Betriebsart A). Nutzerdaten (SQLite-Gedächtnis, IndexedDB, Einstellungen) liegen in
// app.getPath('userData'), getrennt von den Programmdateien.
// Gegnergedächtnis (0.5.0): SqliteBackend im Hauptprozess (node:sqlite), Datei fest in userData; die Oberfläche erreicht ihn nur über
// preload.cjs (window.paiDesktop.db.call) und den Kanal 'pai:db' – nur von app://pai/app/index.html im Hauptrahmen, jeder Aufruf
// geprüft (src/memory/backends/ipc-api.js). Offene Schreibabschnitte eines Fensters werden beim Neuladen, Absturz oder Schließen
// zurückgerollt.
// 0.6.0 (AP2, Prüfbefunde S1–S14): Der eigene Trainer läuft in einem getrennten Ursprung (trainer://local/) und einer eigenen,
// flüchtigen Sitzung (Partition pai-trainer) ohne Zugriff auf Speicher, Datenbank, Einstellungen oder Betriebsartenzustand von PAI.
// Seine Ereignisse erreichen den Coach nur über den Hauptprozess (trainer-preload.cjs → 'pai:trainer-event'), geprüft auf Absender,
// Größe, Rate, Grundform und Betriebsart (src/modes/authority.js). Die Betriebsart verwaltet ausschließlich der Hauptprozess;
// Aufnahme und Betriebsart B schließen sich aus; bei Absturz oder unklarem Zustand bleibt B gesperrt. Einzelinstanz-Sperre, CSP und
// frame-ancestors 'none' für alle Seiten, WebRTC ohne direkte UDP-Verbindungen.
'use strict';
const { app, BrowserWindow, protocol, session, Menu, shell, desktopCapturer, dialog, ipcMain, webContents: WC } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const { pathToFileURL } = require('node:url');
const os = require('node:os');
const { Worker } = require('node:worker_threads');

// Befund W-4: wählbarer Datenordner (z. B. auf einem anderen Laufwerk). Ein Verweis im Standardordner nennt den gewählten Ordner; er
// wird vor allem anderen ausgewertet (die Einzelinstanz-Sperre gilt je Datenordner). Vorhandene Daten werden nie still verschoben. Ist
// der gewählte Ordner beim Start nicht erreichbar, startet das Programm nicht mit einem leeren Bestand, sondern meldet es und endet.
// Ein ausdrücklich angegebener Ordner (--user-data-dir) hat Vorrang; der Verweis wird dann nicht gelesen.
const DEFAULT_DATA = app.getPath('userData');
const DATA_POINTER = path.join(DEFAULT_DATA, 'pai-datenordner.json');
const PAI_MARKERS = ['pai-gedaechtnis.sqlite', 'aufzeichnungen', 'IndexedDB', 'Local Storage', 'Local State', 'Preferences'];
/** Prüft einen Ordner als Datenordner: vorhanden, beschreibbar, leer oder schon ein PAI-Datenordner. */
function checkDataFolder(dir) {
  try {
    if (typeof dir !== 'string' || !path.isAbsolute(dir)) return 'kein vollständiger Pfad';
    if (!fsSync.statSync(dir).isDirectory()) return 'kein Ordner';
    fsSync.accessSync(dir, fsSync.constants.R_OK | fsSync.constants.W_OK);
    const entries = fsSync.readdirSync(dir);
    if (entries.length && !entries.some((e) => PAI_MARKERS.includes(e))) return 'Ordner ist nicht leer und kein PAI-Datenordner – bitte einen eigenen, leeren Ordner wählen';
    return null;
  } catch (e) { return `nicht erreichbar (${e && e.code || 'Fehler'})`; }
}
let dataFolderProblem = null;
if (!app.commandLine.hasSwitch('user-data-dir') && fsSync.existsSync(DATA_POINTER)) {
  let target = null;
  try { const j = JSON.parse(fsSync.readFileSync(DATA_POINTER, 'utf8')); if (j && j.format === 'pai.datenordner/1') target = j.ordner; } catch { /* unlesbar ⇒ Problem */ }
  const why = target ? checkDataFolder(target) : 'Verweis unlesbar';
  if (why) dataFolderProblem = { target, why }; else app.setPath('userData', target);
}
if (dataFolderProblem) {
  const text = `Der gewählte Datenordner ist nicht nutzbar: ${dataFolderProblem.target || '(unbekannt)'} – ${dataFolderProblem.why}.\n\nDas Programm startet nicht, damit kein leerer Bestand im Standardordner entsteht. Laufwerk anschließen und erneut starten – oder die Datei\n${DATA_POINTER}\nlöschen, um wieder den Standardordner zu verwenden.`;
  console.error(text);
  app.whenReady().then(() => { try { dialog.showMessageBoxSync({ type: 'error', title: 'Poker-Trainingsanalyse', message: 'Datenordner nicht erreichbar', detail: text, buttons: ['Beenden'] }); } catch { /* ohne Bildschirm */ } app.exit(3); });
}
/** Datenordner festlegen (null = Standardordner); wirkt nach dem Neustart. Verschiebt keine Daten. */
function setDataFolder(dir) {
  if (dir === null) { fsSync.rmSync(DATA_POINTER, { force: true }); return { ok: true, folder: DEFAULT_DATA }; }
  const why = checkDataFolder(dir);
  if (why) return { ok: false, reason: why };
  fsSync.mkdirSync(DEFAULT_DATA, { recursive: true });
  const tmp = `${DATA_POINTER}.${process.pid}.tmp`;
  fsSync.writeFileSync(tmp, JSON.stringify({ format: 'pai.datenordner/1', ordner: dir }, null, 2));
  fsSync.renameSync(tmp, DATA_POINTER);
  return { ok: true, folder: dir };
}
app.paiSetDataFolder = (dir) => setDataFolder(dir);
app.paiDataFolders = () => ({ current: app.getPath('userData'), standard: DEFAULT_DATA, pointer: DATA_POINTER });
async function chooseDataFolder() {
  const r = await dialog.showOpenDialog(mainWin, { title: 'Datenordner wählen (eigener, leerer Ordner oder vorhandener PAI-Datenordner)', properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled || !r.filePaths.length) return;
  const res = setDataFolder(r.filePaths[0]);
  if (!res.ok) { dialog.showMessageBox(mainWin, { type: 'error', message: 'Datenordner nicht übernommen', detail: res.reason }); return; }
  const a = await dialog.showMessageBox(mainWin, { type: 'info', message: 'Datenordner festgelegt', detail: `Ab dem nächsten Start: ${res.folder}\n\nVorhandene Daten werden nicht verschoben. Wer sie mitnehmen will: Programm beenden und den Inhalt von\n${app.getPath('userData')}\nin den neuen Ordner kopieren. Der bisherige Ordner bleibt unverändert erhalten.`, buttons: ['Jetzt neu starten', 'Später'], cancelId: 1 });
  if (a.response === 0) { app.relaunch(); app.quit(); }
}
async function resetDataFolder() {
  setDataFolder(null);
  const a = await dialog.showMessageBox(mainWin, { type: 'info', message: 'Standardordner wiederhergestellt', detail: `Ab dem nächsten Start: ${DEFAULT_DATA}\nDer bisherige Ordner bleibt unverändert erhalten.`, buttons: ['Jetzt neu starten', 'Später'], cancelId: 1 });
  if (a.response === 0) { app.relaunch(); app.quit(); }
}

// S12: nur eine Instanz je Nutzerdatenordner (eine Datenbank, ein Betriebsartenzustand)
const singleInstance = dataFolderProblem ? false : app.requestSingleInstanceLock();
if (!singleInstance && !dataFolderProblem) app.exit(0); // Prüfbefund M6: zweite Instanz endet sofort, bevor irgendetwas läuft
app.on('second-instance', () => { if (mainWin && !mainWin.isDestroyed()) { if (mainWin.isMinimized()) mainWin.restore(); mainWin.focus(); } });
// S11: keine direkten UDP-Verbindungen über WebRTC (Netzsperre gilt sonst nicht für UDP)
app.commandLine.appendSwitch('force-webrtc-ip-handling-policy', 'disable_non_proxied_udp');
let mainWin = null, trainerWin = null;

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8' };

const ROOT = path.join(__dirname, 'web'); // enthält app/, src/, models/, tests/fixtures/ (beim Build kopiert)
const ALLOWED_PREFIX = 'app://pai/';
// Nur die Offline-Seite (Betriebsart A) darf eine Bildschirmfreigabe anfordern; der Coach (Betriebsart B) nie.
const CAPTURE_PAGE = 'app://pai/app/offline.html';
const fromCapturePage = (url) => typeof url === 'string' && url.split('#')[0].split('?')[0] === CAPTURE_PAGE;
const DB_PAGE = 'app://pai/app/index.html';
const DB_CHANNEL = 'pai:db';
const pageOf = (f) => (f && typeof f.url === 'string' ? f.url.split('#')[0].split('?')[0] : '');
const mainFrameOf = (e) => !!e.senderFrame && e.senderFrame === e.sender.mainFrame;
// Inhaltssicherheit für alle PAI-Seiten (S5/S11): keine Einbettung, keine fremden Quellen, kein Plugin, keine Formularziele
const APP_CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob: mediastream:; connect-src 'self' blob: data:; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const TRAINER_CSP = "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; font-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

// Betriebsartenverwaltung (vertrauenswürdige Instanz); bis sie geladen ist, gilt alles als gesperrt
let authority = null;
const modeStatus = () => (authority ? authority.status() : { active: null, recording: 'keine', liveAllowed: false, trainer: false, drops: {} });
let statusTimer = null;
function pushStatus() {
  if (statusTimer) return;
  statusTimer = setTimeout(() => { statusTimer = null; for (const w of BrowserWindow.getAllWindows()) if (w !== trainerWin && !w.isDestroyed()) w.webContents.send('pai:modes-status', modeStatus()); }, 300);
}
function ownerGone(id) { closeRecordingsOf(id); if (authority) { authority.ownerGone(id); pushStatus(); } }

// Datenbankdienst: erst beim ersten Aufruf geladen (ES-Modul aus dem Paket); Fehler (z. B. node:sqlite fehlt) gehen als Meldung an
// die Oberfläche, die dann bei IndexedDB bleibt.
let dbService = null, dbReady = null;
async function db() {
  if (!dbService) {
    dbService = import(pathToFileURL(path.join(ROOT, 'src', 'memory', 'backends', 'ipc-server.js')).href)
      .then((m) => { dbReady = m.createDbService({ dir: app.getPath('userData') }); return dbReady; })
      .catch((e) => { dbService = null; throw e; });
  }
  return dbService;
}
function trustedDbSender(e) {
  const f = e.senderFrame;
  return !!f && f === e.sender.mainFrame && typeof f.url === 'string' && f.url.split('#')[0].split('?')[0] === DB_PAGE;
}
ipcMain.handle(DB_CHANNEL, async (e, name, args) => {
  if (!trustedDbSender(e)) return { ok: false, error: { name: 'Error', message: 'Absender für das Gegnergedächtnis nicht zugelassen' } };
  try { return await (await db()).handle(e.sender.id, name, args); }
  catch (err) { return { ok: false, error: { name: 'Error', message: `SQLite nicht verfügbar: ${String(err && err.message || err).slice(0, 500)}` } }; }
});
// PokerTH-Handprotokoll (0.5.1, Betriebsart A): nur die Hauptseite, nur Bytes einer vom Nutzer gewählten Datei; Rückgabe = Tabellenzeilen
const POKERTH_CHANNEL = 'pai:pokerth';
ipcMain.handle(POKERTH_CHANNEL, async (e, bytes) => {
  if (!trustedDbSender(e)) return { ok: false, error: 'Absender nicht zugelassen' };
  if (!(bytes instanceof Uint8Array)) return { ok: false, error: 'Dateiinhalt erwartet' };
  if (bytes.byteLength > 64 * 1024 * 1024) return { ok: false, error: 'Datei zu groß (höchstens 64 MB)' }; // R4: Grenze auch im Handler
  // S10: Lesen in einem eigenen Thread mit Speicher- und Zeitgrenze (der Hauptprozess bleibt bedienbar)
  return new Promise((resolve) => {
    let done = false;
    const finish = (r) => { if (!done) { done = true; clearTimeout(t); w.terminate().catch(() => {}); resolve(r); } };
    const w = new Worker(path.join(__dirname, 'pokerth-worker.cjs'), { workerData: { reader: pathToFileURL(path.join(ROOT, 'src', 'data', 'adapters', 'pokerth-reader.js')).href, bytes }, resourceLimits: { maxOldGenerationSizeMb: 768 } });
    const t = setTimeout(() => finish({ ok: false, error: 'Zeitgrenze (60 s) überschritten' }), 60000);
    w.once('message', (m) => finish(m && m.ok ? { ok: true, rows: m.rows } : { ok: false, error: String(m && m.error || 'Lesefehler').slice(0, 300) }));
    w.once('error', (err) => finish({ ok: false, error: String(err && err.message || err).slice(0, 300) }));
    w.once('exit', (code) => finish({ ok: false, error: `Lesevorgang beendet (${code})` }));
  });
});
/** R4: nach einem Absturz liegengebliebene temporäre Kopien von Protokolldateien (enthalten Spielernamen) entfernen. */
function cleanStaleTemp() {
  try { for (const d of fsSync.readdirSync(os.tmpdir())) if (d.startsWith('pai-pokerth-')) fsSync.rmSync(path.join(os.tmpdir(), d), { recursive: true, force: true }); } catch { /* nichts zu tun */ }
}
function abortDbOwner(id) { if (dbService) dbService.then((s) => s.abortOwner(id)).catch(() => {}); }

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: false, stream: true } },
]);

// Betriebsart B (Modul 11): Der Nutzer wählt seine eigene Trainer-Datei; sie wird nach userData/trainer/trainer.html kopiert und unter
// trainer://local/trainer.html in der Partition pai-trainer geöffnet (eigener Ursprung, eigener Speicher, keine PAI-Dateien,
// kein Netz, keine Berechtigungen). Nur diese eine Datei wird ausgeliefert. Der Trainer ist keine Laufzeitabhängigkeit.
const TRAINER_URL = 'trainer://local/trainer.html';
const TRAINER_PARTITION = 'persist:pai-trainer'; // eigener, dauerhafter Speicher nur für den Trainer (getrennt von PAI)
const trainerFile = () => path.join(app.getPath('userData'), 'trainer', 'trainer.html');
const MAX_TRAINER_BYTES = 30 * 1024 * 1024;

/** Prüft und übernimmt eine Trainer-Datei; Ergebnis { ok, bridge, reason }. */
function installTrainer(src) {
  const st = fsSync.statSync(src);
  if (!st.isFile() || st.size > MAX_TRAINER_BYTES || !/\.html?$/i.test(src)) return { ok: false, reason: 'Keine HTML-Datei bis 30 MB' };
  const text = fsSync.readFileSync(src, 'utf8');
  if (!/<html/i.test(text)) return { ok: false, reason: 'Kein HTML-Dokument' };
  fsSync.mkdirSync(path.dirname(trainerFile()), { recursive: true });
  fsSync.writeFileSync(trainerFile(), text);
  return { ok: true, bridge: text.includes('pai-events-v1') };
}

let trainerSessionReady = false;
function trainerSession() {
  const ses = session.fromPartition(TRAINER_PARTITION);
  if (trainerSessionReady) return ses;
  trainerSessionReady = true;
  ses.protocol.handle('trainer', async (req) => {
    const u = new URL(req.url);
    if (u.host !== 'local' || u.pathname !== '/trainer.html' || !fsSync.existsSync(trainerFile())) return new Response('Nicht gefunden', { status: 404 });
    return new Response(await fs.readFile(trainerFile()), { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': TRAINER_CSP, 'x-frame-options': 'DENY' } });
  });
  ses.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !(d.url.startsWith('trainer://local/') || d.url.startsWith('devtools://') || d.url.startsWith('blob:') || d.url.startsWith('data:')) }));
  ses.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  ses.setPermissionCheckHandler(() => false);
  ses.setDisplayMediaRequestHandler((_req, cb) => cb(null)); // Befund W-1: Ablehnung laut Electron mit null
  return ses;
}

function openTrainerWindow() {
  if (trainerWin && !trainerWin.isDestroyed()) trainerWin.close();
  const win = new BrowserWindow({ width: 1300, height: 900, title: 'Eigener Trainer (Betriebsart B, getrennter Kontext)',
    webPreferences: { session: trainerSession(), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, webviewTag: false,
      preload: path.join(__dirname, 'trainer-preload.cjs') } });
  trainerWin = win;
  const id = win.webContents.id;
  win.webContents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
  win.webContents.on('will-navigate', (e, url) => { if (url !== TRAINER_URL) e.preventDefault(); });
  win.webContents.on('will-frame-navigate', (e) => { if (!e.isMainFrame) e.preventDefault(); }); // keine eingebetteten Seiten
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  const gone = () => { ownerGone(id); if (trainerWin === win) trainerWin = null; };
  win.webContents.on('render-process-gone', gone);
  win.webContents.on('destroyed', gone);
  win.webContents.on('did-start-navigation', (ev) => { if (ev && ev.isMainFrame && !ev.isSameDocument && ev.url !== TRAINER_URL) gone(); });
  if (authority) authority.setTrainer(id);
  pushStatus();
  win.loadURL(TRAINER_URL);
  return win;
}

// Ereignisse des Trainers (S2–S4): nur vom autorisierten Trainerfenster (Hauptrahmen, genau diese Adresse), geprüft und begrenzt
ipcMain.on('pai:trainer-event', (e, msg) => {
  if (!authority || !trainerWin || trainerWin.isDestroyed() || e.sender.id !== trainerWin.webContents.id || !mainFrameOf(e) || pageOf(e.senderFrame) !== TRAINER_URL) {
    if (authority) authority.admitLive(-1, null); // als „Absender nicht autorisiert“ gezählt
    pushStatus();
    return;
  }
  const r = authority.admitLive(e.sender.id, msg);
  if (r.ok && mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('pai:live-event', r.event);
  if (!r.ok) pushStatus();
});

// Betriebsart abfragen/setzen: nur PAI-Seiten (Haupt- und Offline-Seite, Hauptrahmen); Aufnahme melden: nur die Offline-Seite
ipcMain.handle('pai:modes', (e, op, mode) => {
  const page = pageOf(e.senderFrame);
  if (!mainFrameOf(e) || (page !== DB_PAGE && page !== CAPTURE_PAGE) || !authority) return { ok: false, reason: 'nicht zugelassen', status: modeStatus() };
  if (op === 'get') return { ok: true, status: modeStatus() };
  if (op === 'set') { const r = authority.setMode(mode === 'A' || mode === 'B' ? mode : null); pushStatus(); return r; }
  return { ok: false, reason: 'unbekannter Auftrag', status: modeStatus() };
});
// Aufzeichnungsdateien (0.6.0, AP5): eigene SQLite-Datei je Aufnahme in userData/aufzeichnungen, nur für die Offline-Seite; Bilder werden
// fortlaufend geschrieben (kein Sammeln im Arbeitsspeicher); gelesen wird nur eine nicht mehr offene Aufzeichnung, Bild für Bild.
let recStore = null;
const recOwner = new Map();
async function recordings() {
  if (!recStore) { const m = await import(pathToFileURL(path.join(ROOT, 'src', 'capture', 'rec-store.js')).href); recStore = new m.RecordingStore(path.join(app.getPath('userData'), 'aufzeichnungen')); }
  return recStore;
}
function closeRecordingsOf(owner) { if (!recStore) return; for (const [id, o] of recOwner) if (o === owner) { const r = recStore.open.get(id); if (r) { try { r.db.close(); } catch { /* zu */ } recStore.open.delete(id); } recOwner.delete(id); } }
ipcMain.handle('pai:rec', async (e, op, a = {}) => {
  if (!mainFrameOf(e) || pageOf(e.senderFrame) !== CAPTURE_PAGE) return { ok: false, reason: 'nicht zugelassen' };
  try {
    const st = await recordings(), me = e.sender.id;
    const own = (id) => { if (recOwner.get(id) !== me) throw new Error('nicht die eigene Aufzeichnung'); };
    if (op === 'create') {
      if (!authority || authority.status().active !== 'A') return { ok: false, reason: 'Aufzeichnen nur in Betriebsart A' };
      const r = st.create({ trainer: String(a.trainer || ''), source: ['bildschirm', 'bilddateien', 'video'].includes(a.source) ? a.source : 'bildschirm', region: a.region || null, fps: Number(a.fps) || null });
      recOwner.set(r.id, me); return { ok: true, ...r };
    }
    if (op === 'append') { own(a.id); if (!(a.png instanceof Uint8Array)) return { ok: false, reason: 'Bilddaten fehlen' }; return st.append(a.id, { t: a.t, png: a.png, w: a.w, h: a.h }); }
    if (op === 'finish') { own(a.id); recOwner.delete(a.id); return { ok: true, info: st.finish(a.id) }; }
    if (op === 'list') return { ok: true, list: st.list() };
    if (op === 'times') return { ok: true, times: st.times(String(a.id)) };
    if (op === 'frame') return { ok: true, frame: st.frame(String(a.id), Number(a.seq)) };
    if (op === 'verify') return { ok: true, ...st.verify(String(a.id)) };
    if (op === 'info') return { ok: true, info: st.info(String(a.id)) };
    if (op === 'recover') return st.recover(String(a.id));
    if (op === 'remove') { st.remove(String(a.id)); return { ok: true }; }
    return { ok: false, reason: 'unbekannter Auftrag' };
  } catch (err) { return { ok: false, reason: String(err && err.message || err).slice(0, 300) }; }
});

ipcMain.handle('pai:recording', (e, op) => {
  if (!mainFrameOf(e) || pageOf(e.senderFrame) !== CAPTURE_PAGE || !authority) return { ok: false, reason: 'nicht zugelassen', status: modeStatus() };
  const id = e.sender.id;
  const r = op === 'start' ? authority.recordingStart(id) : op === 'beat' ? authority.recordingBeat(id) : op === 'stop' ? authority.recordingStop(id) : { ok: false, reason: 'unbekannter Auftrag' };
  pushStatus();
  return { ...r, status: modeStatus() };
});

/** Menü „Eigenen Trainer öffnen…“ (auch für den Rauchtest über app.paiOpenTrainer(pfad) erreichbar). */
async function chooseTrainer(givenPath) {
  let src = givenPath;
  if (!src) {
    const r = await dialog.showOpenDialog({ title: 'Eigenen Trainer wählen (HTML-Datei mit Schnittstelle pai-events-v1)', properties: ['openFile'], filters: [{ name: 'Trainer', extensions: ['html', 'htm'] }] });
    if (r.canceled || !r.filePaths.length) return { ok: false, reason: 'abgebrochen' };
    src = r.filePaths[0];
  }
  const res = installTrainer(src);
  if (!res.ok) { if (!givenPath) dialog.showMessageBox({ type: 'error', message: `Trainer nicht übernommen: ${res.reason}` }); return res; }
  if (!res.bridge && !givenPath) {
    await dialog.showMessageBox({ type: 'warning', message: 'Diese Trainer-Version enthält die PAI-Schnittstelle (pai-events-v1) nicht.',
      detail: 'Der Trainer läuft, aber der Coach erhält keine Ereignisse. Die Schnittstelle enthält z. B. der Build 2.1.0 mit PAI-Schnittstelle; Version 2.3.0 enthält sie nicht.' });
  }
  openTrainerWindow();
  return res;
}
app.paiOpenTrainer = (p) => chooseTrainer(p);

// Quellen für eine Aufnahme (Befund W-1, erster Lauf mit echter Bildschirmquelle): Bildschirme zuerst, danach fremde Fenster. Getrennte
// Abfragen mit Zeitgrenze – die gemeinsame Abfrage lieferte ohne Fensterliste zeitweise gar keine Quelle, und ihre Reihenfolge ist nicht
// festgelegt (bei vielen Fenstern fehlte der Bildschirm in der Auswahl). Eigene Fenster der Anwendung werden nicht angeboten.
const MAX_CAPTURE_SOURCES = 9;
// Windows liefert die Namen in der Systemsprache („Gesamter Bildschirm“, „Bildschirm 1“): nicht doppelt beschriften
const screenLabel = (name) => (/^(entire screen|gesamter bildschirm)$/i.test(name) ? 'Ganzer Bildschirm' : /^(screen|bildschirm) (\d+)$/i.test(name) ? `Bildschirm ${name.match(/\d+/)[0]}` : /bildschirm/i.test(name) ? name : `Bildschirm: ${name}`);
async function captureSources() {
  const get = (type) => Promise.race([
    desktopCapturer.getSources({ types: [type], thumbnailSize: { width: 0, height: 0 } }).catch(() => []),
    new Promise((resolve) => setTimeout(() => resolve([]), 5000)),
  ]);
  const screens = await get('screen');
  const windows = await get('window');
  const own = new Set(BrowserWindow.getAllWindows().map((w) => { try { return w.getMediaSourceId(); } catch { return ''; } }));
  const list = [...screens.map((s) => ({ source: s, label: screenLabel(String(s.name)) })),
    ...windows.filter((s) => !own.has(s.id)).map((s) => ({ source: s, label: `Fenster: ${s.name}` }))];
  return { list: list.slice(0, MAX_CAPTURE_SOURCES), omitted: Math.max(0, list.length - MAX_CAPTURE_SOURCES) };
}
/** Quellwahl im sichtbaren Dialog des Hauptprozesses; null = keine Freigabe (nicht zugelassen, keine Quelle, abgebrochen). */
async function chooseCaptureSource(req) {
  const url = req.frame && req.frame.url;
  const wc = req.frame && WC.fromFrame(req.frame);
  const allowed = () => !!wc && !wc.isDestroyed() && !!authority && authority.captureAllowed(wc.id);
  if (!fromCapturePage(url) || !wc || req.frame !== wc.mainFrame || !allowed()) return null;
  const { list, omitted } = await captureSources();
  const win = BrowserWindow.fromWebContents(wc) || BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
  const title = 'Bildschirmfreigabe für eine Trainingsaufzeichnung';
  if (!list.length) {
    await dialog.showMessageBox(win, { type: 'warning', title, message: 'Keine Quelle für die Aufnahme gefunden.', detail: 'Das System hat weder einen Bildschirm noch ein Fenster zur Aufnahme angeboten. Es wurde nichts aufgezeichnet.', buttons: ['Schließen'] });
    return null;
  }
  // Windows: Quellen als Liste untereinander (Befehlsverknüpfungen) statt als Reihe von bis zu zehn Schaltflächen; „&“ ist dort ein
  // Tastenkürzel-Zeichen und wird verdoppelt
  const WIN = process.platform === 'win32';
  const r = await dialog.showMessageBox(win, {
    type: 'question', title,
    message: 'Welche Quelle soll aufgezeichnet werden?',
    detail: `Nur für autorisierte Trainingssimulationen ohne Echtgeld. Die Aufnahme ist sichtbar gekennzeichnet, bleibt lokal und wird erst nach Abschluss ausgewertet. Während der Aufnahme gibt es keine Empfehlungen.${omitted ? ` Nicht aufgeführt: ${omitted} weitere Fenster – das gewünschte Fenster vorher in den Vordergrund holen oder den Bildschirm wählen.` : ''}`,
    buttons: [...list.map((x) => (WIN ? x.label.replace(/&/g, '&&') : x.label).slice(0, 70)), 'Abbrechen'], cancelId: list.length, defaultId: list.length, noLink: !WIN,
  });
  // der Zustand kann sich während des Dialogs geändert haben (Seite gewechselt, Aufnahme abgemeldet, Betriebsart geändert)
  if (!(r.response >= 0 && r.response < list.length) || !allowed()) return null;
  return { video: list[r.response].source };
}

function resolveInside(urlStr) {
  const u = new URL(urlStr);
  if (u.host !== 'pai') return null;
  const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
  const full = path.normalize(path.join(ROOT, rel));
  if (full !== ROOT && !full.startsWith(ROOT + path.sep)) return null; // kein Ausbruch aus dem Programmverzeichnis
  return full;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1400, height: 900, title: 'Poker-Trainingsanalyse',
    // Befund W-2: Zeitgeber der Seite nicht drosseln, wenn das Fenster verdeckt, verkleinert oder verborgen ist. Während einer Aufnahme
    // liegt der Trainer im Vordergrund; gedrosselt fiele die Bildrate auf etwa 1 Bild/s (nach Minuten noch weiter) und der Herzschlag
    // der Aufnahme käme zu selten – die Aufnahme liefe scheinbar weiter, wäre aber lückenhaft.
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, webviewTag: false, backgroundThrottling: false, preload: path.join(__dirname, 'preload.cjs') },
  });
  mainWin = win;
  win.webContents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
  // Offene Schreibabschnitte dieses Fensters zurückrollen, sobald seine Seite wechselt, neu lädt, abstürzt oder geschlossen wird
  const wcId = win.webContents.id;
  win.webContents.on('did-start-navigation', (ev, _url, isInPlace, isMainFrame) => {
    const main = ev && typeof ev.isMainFrame === 'boolean' ? ev.isMainFrame : isMainFrame;
    const same = ev && typeof ev.isSameDocument === 'boolean' ? ev.isSameDocument : isInPlace;
    if (main && !same) { abortDbOwner(wcId); ownerGone(wcId); } // mit der Seite enden Schreibabschnitt und Aufnahme
  });
  win.webContents.on('render-process-gone', () => { abortDbOwner(wcId); ownerGone(wcId); });
  win.webContents.on('destroyed', () => { abortDbOwner(wcId); ownerGone(wcId); if (mainWin === win) mainWin = null; });
  win.webContents.on('will-frame-navigate', (e) => { if (!e.isMainFrame) e.preventDefault(); });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(ALLOWED_PREFIX)) e.preventDefault(); });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.loadURL(`${ALLOWED_PREFIX}app/index.html`);
  return win;
}

app.whenReady().then(async () => {
  if (!singleInstance) return;
  // Betriebsartenverwaltung laden (ES-Modul aus dem Paket); ohne sie bleibt alles gesperrt
  try { const m = await import(pathToFileURL(path.join(ROOT, 'src', 'modes', 'authority.js')).href); authority = m.createModeAuthority(); }
  catch (e) { console.error('Betriebsartenverwaltung nicht verfügbar:', e && e.message); }
  cleanStaleTemp();
  protocol.handle('app', async (req) => {
    const file = resolveInside(req.url);
    if (!file) return new Response('Nicht gefunden', { status: 404 });
    // direkt lesen (kein net.fetch: das liefe durch die Netzsperre unten)
    try {
      const body = await fs.readFile(file);
      const ext = path.extname(file).toLowerCase();
      const headers = { 'content-type': MIME[ext] || 'application/octet-stream', 'x-content-type-options': 'nosniff' };
      if (ext === '.html') Object.assign(headers, { 'content-security-policy': APP_CSP, 'x-frame-options': 'DENY' });
      return new Response(body, { status: 200, headers });
    } catch { return new Response('Nicht gefunden', { status: 404 }); }
  });
  const ses = session.defaultSession;
  // Offline-Garantie: nur app:// (und Entwicklerwerkzeuge); alles andere wird abgewiesen
  // blob:/data: sind lokale Inhalte (Speichern/Laden von Aufzeichnungen und Profilen), keine Netzanfragen
  ses.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !(d.url.startsWith(ALLOWED_PREFIX) || d.url.startsWith('devtools://') || d.url.startsWith('blob:') || d.url.startsWith('data:')) }));
  // S5: Bildschirmfreigabe nur für den Hauptrahmen der Offline-Seite, nur in Betriebsart A und nur bei angemeldeter Aufnahme
  const captureOk = (wc, details) => !!wc && fromCapturePage(details && details.requestingUrl) && (details.isMainFrame !== false) && !!authority && authority.captureAllowed(wc.id);
  ses.setPermissionRequestHandler((wc, perm, cb, details) => cb(perm === 'display-capture' && captureOk(wc, details)));
  ses.setPermissionCheckHandler((wc, perm, _origin, details) => perm === 'display-capture' && captureOk(wc, details));
  // Bildschirmfreigabe (Modul 06): nur von der Offline-Seite, Quelle wählt der Nutzer in einem sichtbaren Dialog; sonst abgelehnt.
  // Befund W-1: Rückruf genau einmal; Ablehnung mit null (laut Electron – ein leeres Objekt löst dort einen Fehler aus).
  ses.setDisplayMediaRequestHandler((req, cb) => {
    let answered = false;
    const answer = (streams) => { if (answered) return; answered = true; try { cb(streams); } catch (e) { console.error('Bildschirmfreigabe nicht übergeben:', e && e.message); } };
    chooseCaptureSource(req).then(answer, () => answer(null));
  });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Datei', submenu: [{ label: 'Eigenen Trainer öffnen … (Betriebsart B)', click: () => chooseTrainer() }, { label: 'Zuletzt gewählten Trainer öffnen', click: () => { if (fsSync.existsSync(trainerFile())) openTrainerWindow(); } }, { type: 'separator' }, { role: 'reload', label: 'Neu laden' }, { type: 'separator' }, { role: 'quit', label: 'Beenden' }] },
    { label: 'Ansicht', submenu: [{ role: 'zoomIn', label: 'Vergrößern' }, { role: 'zoomOut', label: 'Verkleinern' }, { role: 'resetZoom', label: 'Originalgröße' }, { role: 'togglefullscreen', label: 'Vollbild' }, { role: 'toggleDevTools', label: 'Diagnose (Entwicklerwerkzeuge)' }] },
    { label: 'Hilfe', submenu: [{ label: `Datenordner: ${app.getPath('userData')}`, click: () => shell.openPath(app.getPath('userData')) }, { label: 'Datenordner wählen … (z. B. anderes Laufwerk)', click: () => chooseDataFolder() }, { label: 'Standard-Datenordner verwenden', enabled: app.getPath('userData') !== DEFAULT_DATA, click: () => resetDataFolder() }] },
  ]));
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
// Datenbank beim Beenden synchron schließen: offene Schreibabschnitte rollt SQLite beim Schließen der Verbindung zurück
app.on('will-quit', () => { if (dbReady) dbReady.closeSync(); if (recStore) recStore.closeAll(); });
