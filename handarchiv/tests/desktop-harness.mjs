// Testgerüst (Linux, ohne Electron): lädt desktop/main.cjs des Handarchivs mit einer Electron-Attrappe. Der Archivdienst läuft als
// ECHTER Worker (desktop/archiv-dienst.mjs, echte SQLite-Datei in einem Temp-Ordner); der Auswertungsthread (desktop/auswertung.mjs)
// wird durch einen steuerbaren Schein-Worker ersetzt. Das Repository wird nicht verändert. (Übernommen aus der Gegenprüfung K2, Gruppe Windows.)
import { createRequire } from 'node:module';
import { EventEmitter } from 'node:events';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const require = createRequire(import.meta.url);
const Module = require('node:module');
const realWT = require('node:worker_threads');

export const log = [];
export const fake = { mode: 'hang', created: [], onCreate: null };

class FakeAnalysisWorker extends EventEmitter {
  constructor(file, opts) {
    super();
    this.opts = opts; this.alive = true;
    const rec = { id: opts.workerData.id, ts: Date.now(), recordingOpen: !!(globalThis.__haApp && globalThis.__haApp.haStatus().recording) };
    fake.created.push(rec);
    if (fake.onCreate) fake.onCreate(rec);
    setImmediate(() => this.emit('message', { type: 'progress', text: 'Schein-Auswertung läuft' }));
    if (fake.mode === 'error') setTimeout(() => { if (this.alive) this.emit('message', { type: 'error', error: 'simulierter Auswertungsfehler' }); }, 20);
    if (fake.mode === 'result') setTimeout(() => { if (this.alive) this.emit('message', { type: 'result', res: { status: 'ok', frames: 1, recording: opts.workerData.id, contexts: [] } }); }, fake.resultAfterMs || 200);
  }
  postMessage() {}
  terminate() { if (this.alive) { this.alive = false; setImmediate(() => this.emit('exit', 1)); } return Promise.resolve(1); }
}
class WorkerSwitch {
  constructor(file, opts) {
    if (String(file).endsWith('auswertung.mjs')) return new FakeAnalysisWorker(file, opts);
    return new realWT.Worker(file, opts);
  }
}

/** @param {{userData?:string}} [o] userData: vorbereiteter Datenordner (z. B. mit freigegebener synthetischer Quelle) */
export function loadMain(o = {}) {
  const userData = o.userData || mkdtempSync(join(tmpdir(), 'ha-main-'));
  const handlers = new Map();
  const appEvents = new EventEmitter();
  let readyResolve; const ready = new Promise((r) => { readyResolve = r; });
  const frame = { url: 'app://pai/app/index.html' };
  const wc = { id: 1, mainFrame: frame, isDestroyed: () => false, send: (ch, st) => log.push({ ch, st }), on() {}, setWebRTCIPHandlingPolicy() {}, setWindowOpenHandler() {} };
  const dialogs = { open: [], save: [], box: [] };
  class BrowserWindow { constructor() { this.webContents = wc; BrowserWindow.all.push(this); } loadURL() {} isDestroyed() { return false; } isMinimized() { return false; } getMediaSourceId() { return 'own'; } static getAllWindows() { return BrowserWindow.all; } }
  BrowserWindow.all = [];
  const paths = { userData, appData: userData, documents: userData };
  const electron = {
    app: {
      setName() {}, setAppUserModelId() {}, commandLine: { hasSwitch: (s) => s === 'user-data-dir', appendSwitch() {} },
      getPath: (k) => paths[k], setPath: (k, v) => { paths[k] = v; }, requestSingleInstanceLock: () => true,
      on: (ev, fn) => appEvents.on(ev, fn), whenReady: () => ready, exit() {}, quit() { appEvents.emit('quit'); },
    },
    BrowserWindow,
    protocol: { registerSchemesAsPrivileged() {}, handle() {} },
    session: { defaultSession: { webRequest: { onBeforeRequest() {} }, setPermissionRequestHandler() {}, setPermissionCheckHandler() {}, setDisplayMediaRequestHandler() {} } },
    Menu: { setApplicationMenu() {}, buildFromTemplate: (t) => t },
    shell: { openPath: async () => '' },
    desktopCapturer: { getSources: async () => [] },
    dialog: {
      showOpenDialog: async () => dialogs.open.shift() || { canceled: true, filePaths: [] },
      showSaveDialog: async () => dialogs.save.shift() || { canceled: true },
      showMessageBox: async () => dialogs.box.shift() || { response: 0 },
      showMessageBoxSync: () => 0,
    },
    ipcMain: { handle: (ch, fn) => handlers.set(ch, fn) },
    webContents: { fromFrame: () => wc },
  };
  const origLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (request === 'electron') return electron;
    if ((request === 'node:worker_threads' || request === 'worker_threads') && parent && String(parent.filename).endsWith('main.cjs')) return { ...realWT, Worker: WorkerSwitch };
    return origLoad.apply(this, arguments);
  };
  require(join(ROOT, 'desktop/main.cjs'));
  Module._load = origLoad;
  const app = electron.app;
  globalThis.__haApp = app;
  const e = { senderFrame: frame, sender: wc };
  const call = (area, op, args = {}) => handlers.get('ha:call')(e, area, op, args);
  return { userData, app, call, ready: () => readyResolve(), dialogs, appEvents };
}

export const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function until(fn, ms = 10000, what = 'Bedingung') {
  const t0 = Date.now();
  while (!(await fn())) { if (Date.now() - t0 > ms) throw new Error(`Zeitgrenze: ${what}`); await sleep(10); }
}
