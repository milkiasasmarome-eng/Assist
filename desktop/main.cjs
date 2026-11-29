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
'use strict';
const { app, BrowserWindow, protocol, session, Menu, shell, desktopCapturer, dialog, ipcMain } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const { pathToFileURL } = require('node:url');

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8' };

const ROOT = path.join(__dirname, 'web'); // enthält app/, src/, models/, tests/fixtures/ (beim Build kopiert)
const ALLOWED_PREFIX = 'app://pai/';
// Nur die Offline-Seite (Betriebsart A) darf eine Bildschirmfreigabe anfordern; der Coach (Betriebsart B) nie.
const CAPTURE_PAGE = 'app://pai/app/offline.html';
const fromCapturePage = (url) => typeof url === 'string' && url.split('#')[0].split('?')[0] === CAPTURE_PAGE;
const DB_PAGE = 'app://pai/app/index.html';
const DB_CHANNEL = 'pai:db';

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
  try {
    const m = await import(pathToFileURL(path.join(ROOT, 'src', 'data', 'adapters', 'pokerth-reader.js')).href);
    return { ok: true, rows: m.readPokerThLog(bytes) };
  } catch (err) { return { ok: false, error: String(err && err.message || err).slice(0, 300) }; }
});
function abortDbOwner(id) { if (dbService) dbService.then((s) => s.abortOwner(id)).catch(() => {}); }

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: false, stream: true } },
]);

// Betriebsart B (Modul 11): Der Nutzer wählt seine eigene PokerTrainer-Datei; sie wird nach userData/trainer/trainer.html kopiert
// und unter app://pai/trainer/trainer.html geöffnet (gleiche Herkunft ⇒ BroadcastChannel pai-events-v1 zum Coach). Nur diese
// eine Datei wird ausgeliefert. Der Trainer ist keine Laufzeitabhängigkeit; ohne ihn funktioniert alles andere.
const TRAINER_URL = 'app://pai/trainer/trainer.html';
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

function openTrainerWindow() {
  const win = new BrowserWindow({ width: 1300, height: 900, title: 'Eigener PokerTrainer (Betriebsart B)',
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false } });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(ALLOWED_PREFIX)) e.preventDefault(); });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.loadURL(TRAINER_URL);
  return win;
}

/** Menü „Eigenen PokerTrainer öffnen…“ (auch für den Rauchtest über app.paiOpenTrainer(pfad) erreichbar). */
async function chooseTrainer(givenPath) {
  let src = givenPath;
  if (!src) {
    const r = await dialog.showOpenDialog({ title: 'Eigenen PokerTrainer wählen (HTML-Datei)', properties: ['openFile'], filters: [{ name: 'PokerTrainer', extensions: ['html', 'htm'] }] });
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

function resolveInside(urlStr) {
  const u = new URL(urlStr);
  if (u.host !== 'pai') return null;
  if (u.pathname === '/trainer/trainer.html') return fsSync.existsSync(trainerFile()) ? trainerFile() : null;
  const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
  const full = path.normalize(path.join(ROOT, rel));
  if (full !== ROOT && !full.startsWith(ROOT + path.sep)) return null; // kein Ausbruch aus dem Programmverzeichnis
  return full;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1400, height: 900, title: 'Poker-Trainingsanalyse',
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, preload: path.join(__dirname, 'preload.cjs') },
  });
  // Offene Schreibabschnitte dieses Fensters zurückrollen, sobald seine Seite wechselt, neu lädt, abstürzt oder geschlossen wird
  const wcId = win.webContents.id;
  win.webContents.on('did-start-navigation', (ev, _url, isInPlace, isMainFrame) => {
    const main = ev && typeof ev.isMainFrame === 'boolean' ? ev.isMainFrame : isMainFrame;
    const same = ev && typeof ev.isSameDocument === 'boolean' ? ev.isSameDocument : isInPlace;
    if (main && !same) abortDbOwner(wcId);
  });
  win.webContents.on('render-process-gone', () => abortDbOwner(wcId));
  win.webContents.on('destroyed', () => abortDbOwner(wcId));
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(ALLOWED_PREFIX)) e.preventDefault(); });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.loadURL(`${ALLOWED_PREFIX}app/index.html`);
  return win;
}

app.whenReady().then(() => {
  protocol.handle('app', async (req) => {
    const file = resolveInside(req.url);
    if (!file) return new Response('Nicht gefunden', { status: 404 });
    // direkt lesen (kein net.fetch: das liefe durch die Netzsperre unten)
    try {
      const body = await fs.readFile(file);
      return new Response(body, { status: 200, headers: { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' } });
    } catch { return new Response('Nicht gefunden', { status: 404 }); }
  });
  const ses = session.defaultSession;
  // Offline-Garantie: nur app:// (und Entwicklerwerkzeuge); alles andere wird abgewiesen
  // blob:/data: sind lokale Inhalte (Speichern/Laden von Aufzeichnungen und Profilen), keine Netzanfragen
  ses.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !(d.url.startsWith(ALLOWED_PREFIX) || d.url.startsWith('devtools://') || d.url.startsWith('blob:') || d.url.startsWith('data:')) }));
  ses.setPermissionRequestHandler((_wc, perm, cb, details) => cb(perm === 'display-capture' && fromCapturePage(details && details.requestingUrl)));
  ses.setPermissionCheckHandler((_wc, perm, _origin, details) => perm === 'display-capture' && fromCapturePage(details && details.requestingUrl));
  // Bildschirmfreigabe (Modul 06): nur von der Offline-Seite, Quelle wählt der Nutzer in einem sichtbaren Dialog; sonst abgelehnt
  ses.setDisplayMediaRequestHandler(async (req, cb) => {
    try {
      const url = req.frame && req.frame.url;
      if (!fromCapturePage(url)) return cb({});
      const sources = (await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 0, height: 0 } })).slice(0, 8);
      if (!sources.length) return cb({});
      const win = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
      const r = await dialog.showMessageBox(win, {
        type: 'question', title: 'Bildschirmfreigabe für eine Trainingsaufzeichnung',
        message: 'Welche Quelle soll aufgezeichnet werden?',
        detail: 'Nur für autorisierte Trainingssimulationen ohne Echtgeld. Die Aufnahme ist sichtbar gekennzeichnet, bleibt lokal und wird erst nach Abschluss ausgewertet. Während der Aufnahme gibt es keine Empfehlungen.',
        buttons: [...sources.map((x) => x.name.slice(0, 60)), 'Abbrechen'], cancelId: sources.length, defaultId: sources.length, noLink: true,
      });
      if (r.response >= sources.length) return cb({});
      cb({ video: sources[r.response] });
    } catch { cb({}); }
  });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Datei', submenu: [{ label: 'Eigenen PokerTrainer öffnen … (Betriebsart B)', click: () => chooseTrainer() }, { label: 'Zuletzt gewählten PokerTrainer öffnen', click: () => { if (fsSync.existsSync(trainerFile())) openTrainerWindow(); } }, { type: 'separator' }, { role: 'reload', label: 'Neu laden' }, { type: 'separator' }, { role: 'quit', label: 'Beenden' }] },
    { label: 'Ansicht', submenu: [{ role: 'zoomIn', label: 'Vergrößern' }, { role: 'zoomOut', label: 'Verkleinern' }, { role: 'resetZoom', label: 'Originalgröße' }, { role: 'togglefullscreen', label: 'Vollbild' }, { role: 'toggleDevTools', label: 'Diagnose (Entwicklerwerkzeuge)' }] },
    { label: 'Hilfe', submenu: [{ label: `Datenordner: ${app.getPath('userData')}`, click: () => shell.openPath(app.getPath('userData')) }] },
  ]));
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
// Datenbank beim Beenden synchron schließen: offene Schreibabschnitte rollt SQLite beim Schließen der Verbindung zurück
app.on('will-quit', () => { if (dbReady) dbReady.closeSync(); });
