// Modul 10 – Windows-Desktop-Hülle (Electron). Lädt die vorhandene Oberfläche app/ über das eigene Protokoll app://pai/
// (gleiche Herkunft für ES-Module, Worker und IndexedDB), ohne Browser, ohne Internet.
// Schutz: kein Node im Renderer, Sandbox, Kontextisolation; alle Anfragen außer app:// und devtools:// werden abgewiesen;
// Berechtigungen (Kamera, Mikrofon, Bildschirm, Benachrichtigungen …) werden pauschal verweigert, bis Modul 06 eine
// eigene, sichtbare Freigabe implementiert. Nutzerdaten (IndexedDB, Einstellungen) liegen in app.getPath('userData'),
// getrennt von den Programmdateien.
'use strict';
const { app, BrowserWindow, protocol, session, Menu, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8' };

const ROOT = path.join(__dirname, 'web'); // enthält app/, src/, models/, tests/fixtures/ (beim Build kopiert)
const ALLOWED_PREFIX = 'app://pai/';

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: false, stream: true } },
]);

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
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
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
  ses.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !(d.url.startsWith(ALLOWED_PREFIX) || d.url.startsWith('devtools://')) }));
  ses.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  ses.setPermissionCheckHandler((_wc, perm) => { if (process.env.PAI_PERM_LOG) console.log('permission-check', perm); return false; });
  ses.setDisplayMediaRequestHandler((_req, cb) => cb({})); // keine Bildschirmaufnahme ohne eigene Freigabe (Modul 06)
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Datei', submenu: [{ role: 'reload', label: 'Neu laden' }, { type: 'separator' }, { role: 'quit', label: 'Beenden' }] },
    { label: 'Ansicht', submenu: [{ role: 'zoomIn', label: 'Vergrößern' }, { role: 'zoomOut', label: 'Verkleinern' }, { role: 'resetZoom', label: 'Originalgröße' }, { role: 'togglefullscreen', label: 'Vollbild' }, { role: 'toggleDevTools', label: 'Diagnose (Entwicklerwerkzeuge)' }] },
    { label: 'Hilfe', submenu: [{ label: `Datenordner: ${app.getPath('userData')}`, click: () => shell.openPath(app.getPath('userData')) }] },
  ]));
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
