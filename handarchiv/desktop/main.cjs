// Poker-Handarchiv – Windows-Desktop-Hülle (Electron), Modul 01 (Aufnahme) und 10 (Oberfläche/Betrieb).
// Abgeleitet aus der Desktop-Hülle der PAI-Baseline (desktop/main.cjs, Stand 6b85b8c): übernommen sind eigenes Protokoll app://pai/,
// Inhaltssicherheit, Netzsperre, Einzelinstanz, wählbarer Datenordner, Quellwahl der Bildschirmfreigabe im sichtbaren Dialog und die
// Aufzeichnungsdateien (RecordingStore). Entfernt sind Trainerfenster, Betriebsart B, Coach-Ereignisse, PokerTH-Datenbankleser und der
// Gegnergedächtnis-Kanal der alten Oberfläche.
//
// Trennung von Aufnahme und Auswertung (technisch, nicht nur organisatorisch):
//  - Solange eine Aufnahme offen ist, startet keine Auswertung; eine laufende Auswertung wird beendet (Thread terminiert) und setzt nach
//    der Aufnahme aus ihrem Zwischenstand fort. Berichtsrechnungen im Archivdienst brechen über ein gemeinsames Flag ab.
//  - Archivabfragen mit Spieler-, Profil-, Hand- oder Berichtsinhalt werden während einer Aufnahme vom Hauptprozess abgewiesen.
//  - Ausgewertet wird nur eine abgeschlossene Aufzeichnung mit bestätigter Prüfkette (Auswertungsthread, storeSource).
//  - Bilddaten verlassen den Rechner nicht: Netzanfragen außer app:// werden abgewiesen.
'use strict';
const { app, BrowserWindow, protocol, session, Menu, shell, desktopCapturer, dialog, ipcMain, webContents: WC } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const { pathToFileURL } = require('node:url');
const { Worker } = require('node:worker_threads');
const nodeCrypto = require('node:crypto');
/** SHA-256 einer Datei (gestreamt; für den Programmdatei-Nachweis, H1). */
function sha256File(file) {
  return new Promise((resolve, reject) => {
    const h = nodeCrypto.createHash('sha256');
    fsSync.createReadStream(file).on('error', reject).on('data', (d) => h.update(d)).on('end', () => resolve(h.digest('hex')));
  });
}

const APP_NAME = 'Poker-Handarchiv';
const APP_ID = 'de.pai.handarchiv';
app.setName(APP_NAME);
if (process.platform === 'win32') app.setAppUserModelId(APP_ID);

// ---------------------------------------------------------------- Nutzerdatenbereich (eigener Ordner, getrennt von PAI)
// Reihenfolge: --user-data-dir > portabler Betrieb (Datei „portabel.txt“ neben der Programmdatei ⇒ Ordner „Daten“ daneben) >
// Verweis auf einen gewählten Datenordner > Standard %APPDATA%\Poker-Handarchiv.
const EXE_DIR = path.dirname(process.execPath);
const PORTABLE = !app.commandLine.hasSwitch('user-data-dir') && fsSync.existsSync(path.join(EXE_DIR, 'portabel.txt'));
if (!app.commandLine.hasSwitch('user-data-dir')) app.setPath('userData', PORTABLE ? path.join(EXE_DIR, 'Daten') : path.join(app.getPath('appData'), APP_NAME));
const DEFAULT_DATA = app.getPath('userData');
const DATA_POINTER = path.join(DEFAULT_DATA, 'handarchiv-datenordner.json');
const MARKERS = ['handarchiv.sqlite', 'aufzeichnungen', 'Sicherungen', 'Local State', 'Preferences'];
/** Umbenennen mit Wiederholung bei vorübergehender Windows-Sperre (wie src/memory/backends/fs-retry.js renameRetry). */
function renameWithRetry(from, to) {
  for (let i = 1; ; i++) {
    try { return fsSync.renameSync(from, to); }
    catch (e) { if (i >= 8 || !['EBUSY', 'EPERM', 'EACCES'].includes(e && e.code)) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Math.min(800, 25 * 2 ** i)); }
  }
}
function checkDataFolder(dir) {
  try {
    if (typeof dir !== 'string' || !path.isAbsolute(dir)) return 'kein vollständiger Pfad';
    if (!fsSync.statSync(dir).isDirectory()) return 'kein Ordner';
    fsSync.accessSync(dir, fsSync.constants.R_OK | fsSync.constants.W_OK);
    // Windows: accessSync prüft keine Zugriffsrechte (ACL) – deshalb eine echte Schreibprobe (K2, Windows NEU-4)
    const probe = path.join(dir, `.handarchiv-schreibprobe-${process.pid}.tmp`);
    fsSync.writeFileSync(probe, 'probe'); fsSync.rmSync(probe, { force: true, maxRetries: 6, retryDelay: 100 });
    const entries = fsSync.readdirSync(dir);
    if (entries.length && !entries.some((e) => MARKERS.includes(e))) return 'Ordner ist nicht leer und kein Datenordner des Handarchivs – bitte einen eigenen, leeren Ordner wählen';
    return null;
  } catch (e) { return `nicht erreichbar (${(e && e.code) || 'Fehler'})`; }
}
let dataFolderProblem = null;
if (!app.commandLine.hasSwitch('user-data-dir') && !PORTABLE && fsSync.existsSync(DATA_POINTER)) {
  let target = null;
  try { const j = JSON.parse(fsSync.readFileSync(DATA_POINTER, 'utf8')); if (j && j.format === 'handarchiv.datenordner/1') target = j.ordner; } catch { /* unlesbar */ }
  const why = target ? checkDataFolder(target) : 'Verweis unlesbar';
  if (why) dataFolderProblem = { target, why }; else app.setPath('userData', target);
}
if (dataFolderProblem) {
  const text = `Der gewählte Datenordner ist nicht nutzbar: ${dataFolderProblem.target || '(unbekannt)'} – ${dataFolderProblem.why}.\n\nDas Programm startet nicht, damit kein leerer Bestand im Standardordner entsteht. Laufwerk anschließen und erneut starten – oder die Datei\n${DATA_POINTER}\nlöschen, um wieder den Standardordner zu verwenden.`;
  console.error(text);
  app.whenReady().then(() => { try { dialog.showMessageBoxSync({ type: 'error', title: APP_NAME, message: 'Datenordner nicht erreichbar', detail: text, buttons: ['Beenden'] }); } catch { /* ohne Bildschirm */ } app.exit(3); });
}
function setDataFolder(dir) {
  if (dir === null) { fsSync.rmSync(DATA_POINTER, { force: true }); return { ok: true, folder: DEFAULT_DATA }; }
  const why = checkDataFolder(dir);
  if (why) return { ok: false, reason: why };
  fsSync.mkdirSync(DEFAULT_DATA, { recursive: true });
  const tmp = `${DATA_POINTER}.${process.pid}.tmp`;
  fsSync.writeFileSync(tmp, JSON.stringify({ format: 'handarchiv.datenordner/1', ordner: dir }, null, 2));
  renameWithRetry(tmp, DATA_POINTER);
  return { ok: true, folder: dir };
}

const singleInstance = dataFolderProblem ? false : app.requestSingleInstanceLock();
if (!singleInstance && !dataFolderProblem) app.exit(0);
app.on('second-instance', () => { if (mainWin && !mainWin.isDestroyed()) { if (mainWin.isMinimized()) mainWin.restore(); mainWin.focus(); } });
app.commandLine.appendSwitch('force-webrtc-ip-handling-policy', 'disable_non_proxied_udp');
// L-H21: Chromium lädt beim Anlegen einer Sitzung Wörterbücher der Rechtschreibprüfung aus dem Netz (redirector.gvt1.com) – am
// Netzfilter der Sitzung vorbei, auch mit `spellcheck: false` im Fenster. Deshalb gleich beim Anlegen jeder Sitzung: Prüfung aus,
// keine Sprachen, Download-Adresse auf die eigene Maschine (Port 9 „discard“, wird nie beantwortet).
app.on('session-created', (s) => {
  try { s.setSpellCheckerEnabled(false); } catch (e) { console.error('Rechtschreibprüfung nicht abschaltbar:', e && e.message); }
  try { s.setSpellCheckerLanguages([]); } catch { /* macOS: Sprachen vom System, kein Download */ }
  try { s.setSpellCheckerDictionaryDownloadURL('http://127.0.0.1:9/'); } catch { /* ältere Fassungen ohne diese Funktion */ }
});
let mainWin = null;

// ---------------------------------------------------------------- Programmdateien
// Paket: <resources>/app/web enthält app/, src/, node_modules/ (nur Texterkennung); Entwicklung: Projektordner handarchiv/
const ROOT = fsSync.existsSync(path.join(__dirname, 'web')) ? path.join(__dirname, 'web') : path.join(__dirname, '..');
const PAGE = 'app://pai/app/index.html';
const SERVED = ['app', 'src']; // nur diese Ordner werden an die Oberfläche ausgeliefert
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8' };
const APP_CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob: mediastream:; connect-src 'self' blob: data:; font-src 'self'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const pageOf = (f) => (f && typeof f.url === 'string' ? f.url.split('#')[0].split('?')[0] : '');
const trusted = (e) => !!e.senderFrame && e.senderFrame === e.sender.mainFrame && pageOf(e.senderFrame) === PAGE;
const modUrl = (rel) => pathToFileURL(path.join(ROOT, rel)).href;
const dataPath = (...p) => path.join(app.getPath('userData'), ...p);
const short = (e) => String((e && e.message) || e).slice(0, 400);
let VERSION = '?';
let BUILD = null;
try { BUILD = JSON.parse(fsSync.readFileSync(path.join(__dirname, 'BUILD.json'), 'utf8')); } catch { /* Entwicklung */ }

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: false, stream: true } }]);
function resolveInside(urlStr) {
  const u = new URL(urlStr);
  if (u.host !== 'pai') return null;
  const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
  if (!SERVED.some((d) => rel.startsWith(`${d}/`))) return null;
  const full = path.normalize(path.join(ROOT, rel));
  if (!full.startsWith(ROOT + path.sep)) return null;
  return full;
}

// ---------------------------------------------------------------- Zustand: Aufnahme und Auswertung
// SharedArrayBuffer: [0] = 1, solange eine Aufnahme offen ist (vom Archivdienst vor jeder Berichtsrechnung gelesen)
const recordingFlag = new Int32Array(new SharedArrayBuffer(4));
const capture = { id: null, owner: null, started: null, trainer: null };
const analysis = { queue: [], job: null, last: null, history: [] };
let restoring = false;
let statusTimer = null;
function status() {
  return {
    version: VERSION, build: BUILD ? { commit: BUILD.commit, built: BUILD.built } : null, data: app.getPath('userData'), portable: PORTABLE,
    recording: capture.id ? { id: capture.id, trainer: capture.trainer, started: capture.started } : null,
    analysis: { queue: [...analysis.queue], job: analysis.job ? { id: analysis.job.id, progress: analysis.job.progress, started: analysis.job.started, phase: analysis.job.phase } : null, last: analysis.last, history: analysis.history.slice(-20) },
    restoring,
  };
}
function pushStatus() {
  if (statusTimer) return;
  statusTimer = setTimeout(() => { statusTimer = null; if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('ha:status', status()); }, 250);
}

// ---------------------------------------------------------------- Aufzeichnungsdateien
let recStore = null;
async function recordings() {
  if (!recStore) { const m = await import(modUrl('src/capture/rec-store.js')); recStore = new m.RecordingStore(dataPath('aufzeichnungen')); }
  return recStore;
}
/** Aufnahme beginnt: Auswertung anhalten, Flag setzen. */
function captureBegins(id, owner, trainer) {
  capture.id = id; capture.owner = owner; capture.started = new Date().toISOString(); capture.trainer = trainer;
  Atomics.store(recordingFlag, 0, 1);
  if (analysis.job) stopJob('Aufnahme gestartet – Auswertung angehalten, sie wird danach fortgesetzt', true);
  pushStatus();
}
function captureEnds() {
  capture.id = null; capture.owner = null; capture.started = null; capture.trainer = null;
  Atomics.store(recordingFlag, 0, 0);
  pushStatus();
  setTimeout(pump, 500);
  // Gegenprüfung K2 (Windows): Berichte, die der Aufnahmebeginn abgebrochen hat, sofort nachholen (nicht erst bei der nächsten Übernahme)
  setTimeout(async () => {
    if (capture.id) return;
    const rep = await archive('berichteErstellen', {});
    if (rep.ok && rep.result && (rep.result.erstellt || rep.result.erneuert)) note(null, `nach der Aufnahme nachgeholt: ${rep.result.erstellt} Trainingsbericht(e) erstellt, ${rep.result.erneuert} erneuert`);
  }, 1000);
}
/** Seite weg (Neuladen, Absturz, Schließen): offene Aufnahme schließen, ohne sie abzuschließen (bleibt wiederherstellbar). */
function ownerGone(wcId) {
  if (!capture.id || capture.owner !== wcId || !recStore) return;
  const r = recStore.open.get(capture.id);
  if (r) { try { r.db.close(); } catch { /* zu */ } recStore.open.delete(capture.id); }
  captureEnds();
}
const REC_OPS = new Set(['create', 'append', 'finish', 'list', 'info', 'verify', 'recover', 'remove', 'times', 'frame', 'importFile']);
async function recCall(e, op, a) {
  const st = await recordings(), me = e.sender.id;
  const own = (id) => { if (capture.id !== id || capture.owner !== me) throw new Error('nicht die eigene, offene Aufzeichnung'); };
  const id = a.id == null ? null : String(a.id);
  switch (op) {
    case 'create': {
      if (capture.id) return { ok: false, reason: 'Es läuft bereits eine Aufnahme' };
      if (restoring) return { ok: false, reason: 'Wiederherstellung läuft' };
      const src = ['bildschirm', 'bilddateien', 'video'].includes(a.source) ? a.source : 'bildschirm';
      const r = st.create({ trainer: String(a.trainer || ''), source: src, region: a.region || null, fps: Number(a.fps) || null });
      captureBegins(r.id, me, String(a.trainer || ''));
      // H1: Die Aufzeichnung wird beim Start den derzeit freigegebenen Umgebungen zugeordnet; nur für diese wird später ausgewertet
      let quellen = [];
      const fr = await archive('freigegebeneUmgebungen', {});
      if (fr.ok && fr.result.length) { const z = await archive('quellenZuordnen', { id: r.id, umgebungen: fr.result.map((e) => e.id), art: 'aufnahmestart' }); if (z.ok) quellen = fr.result.filter((e) => z.result.includes(e.id)).map((e) => e.name); }
      return { ok: true, ...r, quellen };
    }
    case 'append': own(id); if (!(a.png instanceof Uint8Array)) return { ok: false, reason: 'Bilddaten fehlen' }; return st.append(id, { t: a.t, png: a.png, w: a.w, h: a.h });
    case 'finish': {
      own(id);
      const info = st.finish(id);
      captureEnds();
      if (a.auswerten !== false) enqueue(id, 'nach Aufnahmeende');
      return { ok: true, info };
    }
    case 'list': return { ok: true, list: st.list() };
    case 'info': return { ok: true, info: st.info(id) };
    case 'verify': if (capture.id === id) throw new Error('Aufzeichnung läuft noch'); return { ok: true, ...st.verify(id) };
    case 'recover': if (capture.id === id) throw new Error('Aufzeichnung läuft noch'); return st.recover(id);
    case 'remove': {
      if (capture.id === id) throw new Error('Aufzeichnung läuft noch');
      if (analysis.job && analysis.job.id === id) throw new Error('Aufzeichnung wird gerade ausgewertet');
      analysis.queue = analysis.queue.filter((q) => q !== id);
      let chain = null; try { chain = st.info(id).chain; } catch { /* beschädigt */ }
      st.closeReaders(); st.remove(id);
      if (chain) await archive('zwischenstandLoeschen', { chain });
      pushStatus(); return { ok: true };
    }
    // Kalibrierung: Bilder nur aus abgeschlossenen Aufzeichnungen und nur ohne laufende Aufnahme
    case 'times': if (capture.id) throw new Error('Während einer Aufnahme gesperrt'); return { ok: true, times: st.times(id) };
    case 'frame': if (capture.id) throw new Error('Während einer Aufnahme gesperrt'); return { ok: true, frame: st.frame(id, Number(a.seq)) };
    case 'importFile': {
      if (capture.id) throw new Error('Während einer Aufnahme gesperrt');
      const r = await dialog.showOpenDialog(mainWin, { title: 'Aufzeichnungsdatei importieren (*.pai-rec.sqlite)', properties: ['openFile'], filters: [{ name: 'Aufzeichnung', extensions: ['sqlite'] }] });
      if (r.canceled || !r.filePaths.length) return { ok: false, reason: 'abgebrochen' };
      const src = r.filePaths[0], base = path.basename(src);
      const m = /^([0-9a-f-]{36})\.pai-rec\.sqlite$/.exec(base);
      if (!m) return { ok: false, reason: 'Dateiname muss <Kennung>.pai-rec.sqlite lauten' };
      const target = st.path(m[1]);
      if (fsSync.existsSync(target)) return { ok: false, reason: 'Diese Aufzeichnung ist bereits vorhanden (gleiche Kennung) – kein Doppelimport' };
      await fs.copyFile(src, target, fsSync.constants.COPYFILE_EXCL);
      let info;
      try { info = st.info(m[1]); } catch (err) { st.remove(m[1]); return { ok: false, reason: `keine Aufzeichnungsdatei: ${short(err)}` }; }
      const dup = (await archive('aufnahmeNachKette', { chain: info.chain })).result;
      if (dup) { st.remove(m[1]); return { ok: false, reason: `Gleiche Aufzeichnung (Prüfkette) bereits im Archiv (${dup.id}) – kein Doppelimport` }; }
      enqueue(m[1], 'Import');
      return { ok: true, id: m[1], info };
    }
    default: return { ok: false, reason: 'unbekannter Auftrag' };
  }
}

// ---------------------------------------------------------------- Archivdienst (eigener Thread, besitzt die Archivdatei)
let archiveWorker = null, archiveSeq = 0;
const archivePending = new Map();
function startArchive() {
  archiveWorker = new Worker(path.join(__dirname, 'archiv-dienst.mjs'), {
    workerData: { root: pathToFileURL(ROOT + path.sep).href, file: dataPath('handarchiv.sqlite'), backups: dataPath('Sicherungen'), cacheFile: dataPath('auswertung-zwischenstand.sqlite'), flag: recordingFlag },
    resourceLimits: { maxOldGenerationSizeMb: 2048 },
  });
  archiveWorker.on('message', (m) => { const p = archivePending.get(m.seq); if (p) { archivePending.delete(m.seq); p(m); } });
  const fail = (why) => { for (const p of archivePending.values()) p({ ok: false, reason: why }); archivePending.clear(); archiveWorker = null; };
  archiveWorker.on('error', (e) => { console.error('Archivdienst:', e); fail(`Archivdienst abgestürzt: ${short(e)}`); });
  archiveWorker.on('exit', (code) => { if (archiveWorker) fail(`Archivdienst beendet (${code})`); });
}
function archive(op, args = {}, timeoutMs = 10 * 60000) {
  if (!archiveWorker) startArchive();
  const seq = ++archiveSeq;
  return new Promise((resolve) => {
    const t = setTimeout(() => { archivePending.delete(seq); resolve({ ok: false, reason: `Zeitgrenze ${Math.round(timeoutMs / 1000)} s überschritten (${op})` }); }, timeoutMs);
    archivePending.set(seq, (m) => { clearTimeout(t); resolve(m); });
    archiveWorker.postMessage({ seq, op, args });
  });
}
// Abfragen, die die Oberfläche stellen darf; mit * markierte bleiben während einer Aufnahme erlaubt (keine Spiel- oder Spielerinhalte)
const ARCHIVE_OPS = new Map(Object.entries({
  uebersicht: false, aufnahmen: true, auswertungen: true, umgebungen: true, umgebungVoll: false, umgebungSpeichern: true, umgebungFestlegung: true, umgebungLoeschen: true,
  sitzungen: false, haende: false, hand: false, teilhaende: false, spieler: false, profil: false, profile: false, sitzungsstatistik: false,
  vorschlaege: false, zusammenfuehrungen: false, zusammenfuehren: false, zusammenfuehrungAufheben: false, berichte: false, bericht: false,
  protokoll: true, aufnahmeDatenLoeschen: false, spielerLoeschen: false, pruefen: true, grammatiken: true,
  freigegebeneUmgebungen: true, nachweise: true, zulaessigFuer: true, eigenerSpieler: true,
}));

// ---------------------------------------------------------------- Offline-Auswertung (eigener Thread mit Speicher- und Zeitgrenze)
const ANALYSIS_LIMITS = Object.freeze({ maxRuntimeMs: 6 * 3600000, maxOldGenerationSizeMb: 3072, maxAttempts: 5 });
const attempts = new Map();
function enqueue(id, why) {
  if (!id || analysis.queue.includes(id) || (analysis.job && analysis.job.id === id)) return;
  analysis.queue.push(id);
  analysis.history.push({ ts: new Date().toISOString(), id, text: `eingereiht (${why})` });
  pushStatus();
  setTimeout(pump, 100);
}
function fehlversuch(id) { attempts.set(id, (attempts.get(id) || 0) + 1); }
function note(id, text) { analysis.history.push({ ts: new Date().toISOString(), id, text }); if (analysis.history.length > 200) analysis.history.shift(); pushStatus(); }
function stopJob(reason, requeue) {
  const j = analysis.job;
  if (!j) return;
  // Übernahme und Berichte sind keine Auswertung mehr: zu Ende führen, nicht erneut einreihen (Berichte brechen über das Flag ab)
  if (requeue && !['vorbereitung', 'auswertung'].includes(j.phase)) return;
  j.stopped = reason; j.paused = !!requeue;
  if (j.worker) j.worker.terminate().catch(() => {});
  if (requeue && !analysis.queue.includes(j.id)) analysis.queue.unshift(j.id);
}
/**
 * Angehaltene (Aufnahme) bzw. vom Nutzer abgebrochene Auswertung vermerken (K2, M5/M6/M8): „unterbrochen“ ohne Fehlertext und kein
 * Fehlversuch; Nutzerabbruch „abgebrochen“. Die Auswertung setzt danach aus dem Zwischenstand fort.
 */
async function interrupted(job, nr) {
  const paused = job.paused || !!capture.id;
  await archive('failAnalysis', { id: job.id, nr, error: paused ? null : job.stopped, status: paused ? 'unterbrochen' : 'abgebrochen' });
  if (paused && !analysis.queue.includes(job.id)) analysis.queue.unshift(job.id);
  note(job.id, paused ? 'angehalten (Aufnahme) – wird nach der Aufnahme aus dem Zwischenstand fortgesetzt' : job.stopped);
}
async function pump() {
  if (analysis.job || capture.id || restoring || !analysis.queue.length) return;
  const id = analysis.queue.shift();
  // Fehlversuche zählen nur echte Fehler; Anhalten durch Aufnahme, Pause oder Nutzer zählt nicht (K2, M5/M6/M8)
  if ((attempts.get(id) || 0) >= ANALYSIS_LIMITS.maxAttempts) { note(id, `nicht ausgewertet: ${ANALYSIS_LIMITS.maxAttempts} fehlgeschlagene Versuche je Programmstart`); return pump(); }
  const job = analysis.job = { id, started: new Date().toISOString(), progress: 'Vorbereitung', phase: 'vorbereitung' };
  pushStatus();
  try { await runJob(job); }
  catch (e) { note(id, `Fehler: ${short(e)}`); }
  finally {
    if (analysis.job === job) analysis.job = null;
    pushStatus();
    setTimeout(pump, 200);
  }
}
async function runJob(job) {
  const st = await recordings();
  let info;
  try { info = st.info(job.id); } catch (e) { note(job.id, `Aufzeichnung nicht lesbar: ${short(e)}`); return; }
  if (!['abgeschlossen', 'wiederhergestellt'].includes(info.status)) { note(job.id, `nicht auswertbar: Status „${info.status}“ (erst abschließen oder wiederherstellen)`); return; }
  const b = await archive('beginAnalysis', { info: { id: info.id, chain: info.chain, trainer: info.trainer, source: info.source, created: info.created, finished: info.finished, frames: info.frames, bytes: info.fileBytes } });
  if (!b.ok) { note(job.id, `Archiv: ${b.reason}`); return; }
  if (b.result.duplicate) { note(job.id, b.result.reason || `bereits übernommen (${b.result.id}) – kein Doppelimport`); return; }
  const nr = b.result.nr;
  // H1: nur Umgebungen, die dieser Aufzeichnung zugeordnet UND nachweislich freigegeben sind
  const z = await archive('zulaessigFuer', { id: job.id });
  if (!z.ok) { await archive('failAnalysis', { id: job.id, nr, error: z.reason }); fehlversuch(job.id); note(job.id, z.reason); return; }
  if (!z.result.umgebungen.length) {
    await archive('failAnalysis', { id: job.id, nr, error: 'keine freigegebene Trainingsumgebung zugeordnet', status: 'gesperrt' });
    note(job.id, 'nicht ausgewertet: keine freigegebene Trainingsumgebung zugeordnet (Nachweis in Bereich 4, Zuordnung in Bereich 2) – keine Daten übernommen');
    return;
  }
  const envs = await archive('aktiveUmgebungen');
  if (!envs.ok) { await archive('failAnalysis', { id: job.id, nr, error: envs.reason }); fehlversuch(job.id); note(job.id, envs.reason); return; }
  if (job.stopped || capture.id) { await interrupted(job, nr); return; } // Aufnahme begann während der Vorbereitung: kein Thread (Windows NEU-1)
  job.phase = 'auswertung'; pushStatus();
  const res = await new Promise((resolve) => {
    const w = job.worker = new Worker(path.join(__dirname, 'auswertung.mjs'), {
      workerData: { root: pathToFileURL(ROOT + path.sep).href, recDir: dataPath('aufzeichnungen'), id: job.id, environments: envs.result, freigabe: z.result.umgebungen, cacheFile: dataPath('auswertung-zwischenstand.sqlite') },
      resourceLimits: { maxOldGenerationSizeMb: ANALYSIS_LIMITS.maxOldGenerationSizeMb },
    });
    let done = false;
    const finish = (r) => { if (done) return; done = true; clearTimeout(t); job.worker = null; w.terminate().catch(() => {}); resolve(r); };
    const t = setTimeout(() => finish({ ok: false, reason: `Zeitgrenze ${ANALYSIS_LIMITS.maxRuntimeMs / 3600000} h überschritten` }), ANALYSIS_LIMITS.maxRuntimeMs);
    w.on('message', (m) => {
      if (m.type === 'progress') { job.progress = m.text; pushStatus(); }
      else if (m.type === 'result') finish({ ok: true, res: m.res });
      else if (m.type === 'error') finish({ ok: false, reason: m.error });
    });
    w.once('error', (e) => finish({ ok: false, reason: short(e) }));
    w.once('exit', (code) => finish({ ok: false, reason: job.stopped || `Auswertungsthread beendet (${code})` }));
  });
  if (!res.ok) {
    if (job.stopped) { await interrupted(job, nr); return; }
    fehlversuch(job.id);
    await archive('failAnalysis', { id: job.id, nr, error: res.reason, status: 'fehlgeschlagen' });
    note(job.id, `Auswertung fehlgeschlagen: ${res.reason}`);
    return;
  }
  if (capture.id) { await interrupted(job, nr); return; } // Aufnahme hat inzwischen begonnen: Übernahme später (Zwischenstand bleibt)
  job.phase = 'übernahme'; job.progress = 'Übernahme ins Archiv'; pushStatus();
  const ing = await archive('ingest', { res: res.res, nr });
  if (!ing.ok) { fehlversuch(job.id); await archive('failAnalysis', { id: job.id, nr, error: ing.reason }); note(job.id, `Übernahme fehlgeschlagen: ${ing.reason}`); return; }
  const s = ing.result;
  // Zwischenstand ist nach der Übernahme überflüssig (abgeleitet); Erkennungsergebnisse nicht länger als nötig aufbewahren (H1-c, M7)
  await archive('zwischenstandLoeschen', { chain: res.res.chain });
  if (s.gesperrt) { note(job.id, `keine freigegebene Quelle in der Aufzeichnung erkannt (${s.gesperrt} Kontext(e) gesperrt) – keine Daten übernommen`); return; }
  analysis.last = { id: job.id, status: res.res.status, frames: res.res.frames, unmatched: res.res.unmatchedFrames, runtimeMs: res.res.runtimeMs, summary: s };
  note(job.id, res.res.status === 'kalibrierung-erforderlich' ? 'kein bekanntes Layout erkannt – Kalibrierung erforderlich; keine Daten übernommen'
    : res.res.status === 'ohne-handuebernahme' ? 'Darstellung erkannt, aber ohne sichtbares Textprotokoll bzw. Texterkennung – keine Hände übernommen (nicht unterstützt)'
    : `übernommen: ${s.complete} vollständige Hände, ${s.partial} Teilbeobachtungen, ${s.rejected} verworfen, ${s.duplicates} Dubletten`);
  job.phase = 'berichte'; job.progress = 'Trainingsberichte'; pushStatus();
  const rep = await archive('berichteErstellen', {});
  if (rep.ok && (rep.result.erstellt || rep.result.erneuert)) note(job.id, `${rep.result.erstellt} Trainingsbericht(e) erstellt${rep.result.erneuert ? `, ${rep.result.erneuert} veraltete erneuert` : ''}`);
  else if (!rep.ok) note(job.id, `Berichte: ${rep.reason}`);
}
/** Beim Start: abgeschlossene, noch nicht übernommene Aufzeichnungen (auch unterbrochene Auswertungen) einreihen. */
async function resumePending() {
  try {
    // Beim Start läuft keine Auswertung: Einträge „läuft“ stammen aus einem Programmende während der Auswertung (L-H25)
    const closed = await archive('unterbrocheneSchliessen', {});
    if (closed.ok && closed.result) note(null, `${closed.result} unterbrochene Auswertung(en) als abgebrochen vermerkt`);
    const st = await recordings();
    const verwaist = st.removeOrphanSidecars(); // M7-g: Nebendateien ohne Aufzeichnung (z. B. abgewiesene Importe älterer Stände)
    if (verwaist) note(null, `${verwaist} verwaiste Nebendatei(en) von Aufzeichnungen entfernt`);
    const known = await archive('aufnahmen');
    const byChain = new Map((known.ok ? known.result : []).map((r) => [r.chain, r]));
    const behalten = [];
    for (const r of st.list()) {
      if (!['abgeschlossen', 'wiederhergestellt'].includes(r.status)) continue;
      const k = byChain.get(r.chain);
      if (!k || ['in Auswertung', 'abgebrochen', 'unterbrochen'].includes(k.status)) { enqueue(r.id, k ? 'unterbrochene Auswertung fortsetzen' : 'noch nicht ausgewertet'); behalten.push(r.chain); }
    }
    // Zwischenstand nur für noch auszuwertende Aufzeichnungen behalten (H1-c; entfernt auch Reste älterer Programmstände)
    const cl = await archive('zwischenstandBereinigen', { behalten });
    if (cl.ok && cl.result) note(null, `Zwischenstand bereinigt: ${cl.result} Einträge abgeschlossener, gesperrter oder gelöschter Aufzeichnungen entfernt`);
    const rep = await archive('berichteErstellen', {});
    if (rep.ok && (rep.result.erstellt || rep.result.erneuert)) note(null, `${rep.result.erstellt} fehlende Trainingsbericht(e) erstellt, ${rep.result.erneuert} veraltete erneuert`);
  } catch (e) { note(null, `Start: ${short(e)}`); }
}

// ---------------------------------------------------------------- Kanäle der Oberfläche
const SYSTEM_OPS = new Set(['status', 'exportXlsx', 'exportCsv', 'sicherung', 'wiederherstellen', 'datenordnerOeffnen', 'datenordnerWaehlen', 'datenordnerStandard', 'jsonLaden', 'jsonSpeichern', 'lizenzen', 'auswerten', 'auswertungAbbrechen',
  'quelleNachweisen', 'nachweisWiderrufen', 'quellenZuordnen', 'speicherUebersicht', 'aufbewahrungSetzen', 'aufbewahrungLoeschen']);
const stamp = () => new Date().toISOString().slice(0, 19).replace('T', '_').replace(/:/g, '-');
/** K2 (M7-h): Speicherübersicht und Löschvorschläge nach Aufbewahrungsfrist (Vorgabe: nie löschen). */
async function speicherStand() {
  const st = await recordings();
  const files = st.list();
  const tage = (await archive('aufbewahrung', {})).result ?? null;
  // Auswahl im Archivdienst (R3: der Hauptprozess lädt keine Archivmodule)
  const belegt = [...analysis.queue, ...(analysis.job ? [analysis.job.id] : []), ...(capture.id ? [capture.id] : [])];
  const kr = await archive('loeschKandidaten', { dateien: files.map((f) => ({ id: f.id, chain: f.chain, status: f.status, open: f.open, fileBytes: f.fileBytes, trainer: f.trainer, created: f.created })), belegt });
  if (!kr.ok) throw new Error(kr.reason);
  const kandidaten = kr.result;
  let frei = null; try { const f = fsSync.statfsSync(dataPath('aufzeichnungen')); frei = Number(f.bavail) * Number(f.bsize); } catch { /* unbekannt */ }
  let zwischenstand = 0; try { zwischenstand = fsSync.statSync(dataPath('auswertung-zwischenstand.sqlite')).size; } catch { /* keiner */ }
  return { tage, aufzeichnungen: files.length, bytes: files.reduce((n, f) => n + (f.fileBytes || 0), 0), frei, zwischenstand, kandidaten };
}
async function systemCall(op, a) {
  switch (op) {
    case 'status': return { ok: true, result: status() };
    case 'speicherUebersicht': return { ok: true, result: await speicherStand() };
    case 'aufbewahrungSetzen': {
      const r = await archive('aufbewahrungSetzen', { tage: a.tage });
      return r.ok ? { ok: true, result: r.result } : r;
    }
    case 'aufbewahrungLoeschen': {
      if (capture.id) return { ok: false, reason: 'Während einer Aufnahme gesperrt' };
      const sp = await speicherStand();
      if (sp.tage === null) return { ok: false, reason: 'Keine Aufbewahrungsfrist eingestellt (Vorgabe: nie löschen)' };
      if (!sp.kandidaten.length) return { ok: true, result: { geloescht: 0, bytes: 0 } };
      const summe = sp.kandidaten.reduce((n, k) => n + k.bytes, 0);
      const ok = await dialog.showMessageBox(mainWin, { type: 'warning', title: APP_NAME, message: `${sp.kandidaten.length} ausgewertete Aufzeichnung(en) löschen (${(summe / 1073741824).toFixed(2)} GiB)?`,
        detail: `Gelöscht werden nur Aufzeichnungsdateien, deren Auswertung vollständig ins Archiv übernommen wurde und mindestens ${sp.tage} Tage zurückliegt. Hände, Spieler und Berichte bleiben im Archiv.\n\nDanach ist keine Neuauswertung dieser Aufzeichnungen mehr möglich (z. B. nach einer neuen Kalibrierung). Aufzeichnungen sind nicht Teil der Archivsicherung: Wer sie behalten will, kopiert vorher den Ordner „aufzeichnungen“.`,
        buttons: ['Löschen', 'Abbrechen'], cancelId: 1, defaultId: 1 });
      if (ok.response !== 0) return { ok: false, reason: 'abgebrochen' };
      const st = await recordings();
      let n = 0, bytes = 0; const fehler = [];
      for (const k of sp.kandidaten) {
        if (capture.id || analysis.queue.includes(k.id) || (analysis.job && analysis.job.id === k.id)) continue; // inzwischen belegt
        try { st.closeReaders(); st.remove(k.id); } catch (e) { fehler.push(`${k.id.slice(0, 8)}: ${short(e)}`); continue; }
        await archive('zwischenstandLoeschen', { chain: k.chain });
        await archive('dateiGeloescht', { id: k.id, chain: k.chain, bytes: k.bytes, grund: `Aufbewahrungsfrist ${sp.tage} Tage` });
        n++; bytes += k.bytes;
      }
      pushStatus();
      return { ok: true, result: { geloescht: n, bytes, fehler } };
    }
    case 'auswerten': {
      if (capture.id) return { ok: false, reason: 'Während einer Aufnahme wird nicht ausgewertet' };
      const id = String(a.id || '');
      attempts.delete(id);
      enqueue(id, 'manuell');
      return { ok: true };
    }
    case 'quelleNachweisen': { // H1: Nachweis = passende Programmdatei (Prüfsumme hier im Hauptprozess) + ausdrückliche Bestätigung
      if (capture.id) return { ok: false, reason: 'Während einer Aufnahme gesperrt' };
      const er = await archive('umgebungVoll', { id: String(a.id || '') });
      if (!er.ok) return er;
      const e = er.result, q = e.quelle || {};
      if (!['eigenes-programm'].includes(q.quellklasse)) return { ok: false, reason: `Für diese Umgebung ist kein Nachweis möglich: ${e.freigabeGrund}` };
      const r = await dialog.showOpenDialog(mainWin, { title: `Programmdatei von ${q.programm || e.name} ${q.version || ''} wählen (Nachweis)`, properties: ['openFile'] });
      if (r.canceled || !r.filePaths.length) return { ok: false, reason: 'abgebrochen' };
      const sha = await sha256File(r.filePaths[0]);
      const ok = await dialog.showMessageBox(mainWin, { type: 'question', title: APP_NAME, message: `Nachweis für „${e.name}“ anlegen?`,
        detail: `Programmdatei: ${path.basename(r.filePaths[0])}\nSHA-256: ${sha}\n\nBitte bestätigen Sie:\n• Sie spielen in diesem Programm ausschließlich gegen dessen Computergegner.\n• Es geht um kein Echtgeld.\n• Aufzeichnungen dienen nur Ihrem eigenen Training.\n\nPasst die Datei nicht zum mitgelieferten Profil, wird kein Nachweis angelegt.`,
        buttons: ['Bestätigen und Nachweis anlegen', 'Abbrechen'], cancelId: 1, defaultId: 1 });
      if (ok.response !== 0) return { ok: false, reason: 'abgebrochen' };
      return archive('nachweisAnlegen', { id: e.id, sha256: sha, bestaetigt: true, text: `Programmdatei ${path.basename(r.filePaths[0])}` });
    }
    case 'nachweisWiderrufen': {
      if (capture.id) return { ok: false, reason: 'Während einer Aufnahme gesperrt' };
      return archive('nachweisWiderrufen', { id: String(a.id || ''), grund: String(a.grund || 'vom Nutzer widerrufen').slice(0, 500) });
    }
    case 'quellenZuordnen': { // nachträgliche Zuordnung einer Aufzeichnung (Import, Altbestand) zu freigegebenen Umgebungen; danach neu einreihen
      if (capture.id) return { ok: false, reason: 'Während einer Aufnahme gesperrt' };
      const id = String(a.id || '');
      const z = await archive('quellenZuordnen', { id, umgebungen: Array.isArray(a.umgebungen) ? a.umgebungen.map(String) : [], art: 'nachtraeglich' });
      if (!z.ok) return z;
      attempts.delete(id); enqueue(id, 'Quellen zugeordnet');
      return z;
    }
    case 'auswertungAbbrechen': if (analysis.job) stopJob('vom Nutzer abgebrochen (Zwischenstand bleibt erhalten)', false); analysis.queue = []; pushStatus(); return { ok: true };
    case 'exportXlsx': {
      if (capture.id) return { ok: false, reason: 'Während einer Aufnahme gesperrt' };
      const r = await dialog.showSaveDialog(mainWin, { title: 'Excel-Export speichern', defaultPath: path.join(app.getPath('documents'), `Handarchiv_${stamp()}.xlsx`), filters: [{ name: 'Excel-Arbeitsmappe', extensions: ['xlsx'] }] });
      if (r.canceled || !r.filePath) return { ok: false, reason: 'abgebrochen' };
      return archive('exportXlsx', { file: r.filePath });
    }
    case 'exportCsv': {
      if (capture.id) return { ok: false, reason: 'Während einer Aufnahme gesperrt' };
      const r = await dialog.showOpenDialog(mainWin, { title: 'Ordner für den CSV-Export wählen', properties: ['openDirectory', 'createDirectory'], defaultPath: app.getPath('documents') });
      if (r.canceled || !r.filePaths.length) return { ok: false, reason: 'abgebrochen' };
      return archive('exportCsv', { dir: path.join(r.filePaths[0], `Handarchiv_CSV_${stamp()}`) });
    }
    case 'sicherung': return archive('sicherung', { inhalt: String(a.inhalt || 'Vollsicherung').replace(/[^\wÄÖÜäöüß-]+/g, '-').slice(0, 40) });
    case 'wiederherstellen': {
      if (capture.id || analysis.job) return { ok: false, reason: 'Nur ohne laufende Aufnahme und Auswertung möglich' };
      const r = await dialog.showOpenDialog(mainWin, { title: 'Sicherung wählen', defaultPath: dataPath('Sicherungen'), properties: ['openFile'], filters: [{ name: 'Sicherung', extensions: ['sqlite'] }] });
      if (r.canceled || !r.filePaths.length) return { ok: false, reason: 'abgebrochen' };
      const ok = await dialog.showMessageBox(mainWin, { type: 'warning', title: APP_NAME, message: 'Archiv aus der Sicherung wiederherstellen?', detail: `${r.filePaths[0]}\n\nDer aktuelle Stand wird vorher als Sicherung abgelegt (Sicherung_Handarchiv_…_vor-Wiederherstellung).`, buttons: ['Wiederherstellen', 'Abbrechen'], cancelId: 1, defaultId: 1 });
      if (ok.response !== 0) return { ok: false, reason: 'abgebrochen' };
      restoring = true; pushStatus();
      try { return await archive('wiederherstellen', { file: r.filePaths[0] }); } finally { restoring = false; pushStatus(); }
    }
    case 'datenordnerOeffnen': await shell.openPath(app.getPath('userData')); return { ok: true };
    case 'datenordnerWaehlen': {
      if (PORTABLE) return { ok: false, reason: 'Im portablen Betrieb liegt der Datenordner fest neben dem Programm (Ordner „Daten“).' };
      const r = await dialog.showOpenDialog(mainWin, { title: 'Datenordner wählen (eigener, leerer Ordner oder vorhandener Datenordner des Handarchivs)', properties: ['openDirectory', 'createDirectory'] });
      if (r.canceled || !r.filePaths.length) return { ok: false, reason: 'abgebrochen' };
      const res = setDataFolder(r.filePaths[0]);
      return res.ok ? { ok: true, result: { folder: res.folder, hinweis: 'Wirkt nach dem nächsten Start; vorhandene Daten werden nicht verschoben.' } } : res;
    }
    case 'datenordnerStandard': setDataFolder(null); return { ok: true, result: { folder: DEFAULT_DATA, hinweis: 'Wirkt nach dem nächsten Start.' } };
    case 'jsonLaden': {
      const r = await dialog.showOpenDialog(mainWin, { title: String(a.titel || 'JSON-Datei laden').slice(0, 80), properties: ['openFile'], filters: [{ name: 'JSON', extensions: ['json'] }] });
      if (r.canceled || !r.filePaths.length) return { ok: false, reason: 'abgebrochen' };
      const st = await fs.stat(r.filePaths[0]);
      if (st.size > 2 * 1048576) return { ok: false, reason: 'Datei größer als 2 MB' };
      return { ok: true, result: { name: path.basename(r.filePaths[0]), text: await fs.readFile(r.filePaths[0], 'utf8') } };
    }
    case 'jsonSpeichern': {
      const text = String(a.text || '');
      if (text.length > 2 * 1048576) return { ok: false, reason: 'Inhalt größer als 2 MB' };
      const r = await dialog.showSaveDialog(mainWin, { title: 'Speichern', defaultPath: path.join(app.getPath('documents'), String(a.name || 'profil.json').replace(/[^\w.-]+/g, '-').slice(0, 80)), filters: [{ name: 'JSON', extensions: ['json'] }] });
      if (r.canceled || !r.filePath) return { ok: false, reason: 'abgebrochen' };
      await fs.writeFile(r.filePath, text);
      return { ok: true, result: { file: r.filePath } };
    }
    case 'lizenzen': {
      const dir = path.join(__dirname, 'LIZENZEN');
      if (!fsSync.existsSync(dir)) return { ok: true, result: { ordner: null, hinweis: 'Lizenztexte liegen im Paket im Ordner LIZENZEN (Entwicklungsbetrieb: desktop/licenses).' } };
      await shell.openPath(dir);
      return { ok: true, result: { ordner: dir } };
    }
    default: return { ok: false, reason: 'unbekannter Auftrag' };
  }
}
ipcMain.handle('ha:call', async (e, area, op, args) => {
  if (!trusted(e)) return { ok: false, reason: 'Absender nicht zugelassen' };
  const a = args && typeof args === 'object' && !Array.isArray(args) ? args : {};
  try {
    if (area === 'aufnahme' && REC_OPS.has(op)) return await recCall(e, op, a);
    if (area === 'system' && SYSTEM_OPS.has(op)) return await systemCall(op, a);
    if (area === 'archiv' && ARCHIVE_OPS.has(op)) {
      if (capture.id && !ARCHIVE_OPS.get(op)) return { ok: false, gesperrt: true, reason: 'Während einer laufenden Aufnahme gesperrt: keine Spieler-, Profil-, Hand- oder Berichtsanzeige' };
      if (restoring) return { ok: false, reason: 'Wiederherstellung läuft' };
      return await archive(op, a);
    }
    return { ok: false, reason: 'Auftrag nicht zugelassen' };
  } catch (err) { return { ok: false, reason: short(err) }; }
});

// ---------------------------------------------------------------- Bildschirmfreigabe
const MAX_CAPTURE_SOURCES = 9;
const screenLabel = (name) => (/^(entire screen|gesamter bildschirm)$/i.test(name) ? 'Ganzer Bildschirm' : /^(screen|bildschirm) (\d+)$/i.test(name) ? `Bildschirm ${name.match(/\d+/)[0]}` : /bildschirm/i.test(name) ? name : `Bildschirm: ${name}`);
async function captureSources() {
  const get = (type) => Promise.race([
    desktopCapturer.getSources({ types: [type], thumbnailSize: { width: 0, height: 0 } }).catch(() => []),
    new Promise((resolve) => setTimeout(() => resolve([]), 5000)),
  ]);
  const screens = await get('screen');
  const windows = await get('window');
  const own = new Set(BrowserWindow.getAllWindows().map((w) => { try { return w.getMediaSourceId(); } catch { return ''; } }));
  const list = [...screens.map((s) => ({ source: s, label: screenLabel(String(s.name)) })), ...windows.filter((s) => !own.has(s.id)).map((s) => ({ source: s, label: `Fenster: ${s.name}` }))];
  return { list: list.slice(0, MAX_CAPTURE_SOURCES), omitted: Math.max(0, list.length - MAX_CAPTURE_SOURCES) };
}
const captureAllowed = (wc) => !!wc && !wc.isDestroyed() && !!capture.id && capture.owner === wc.id;
async function chooseCaptureSource(req) {
  const wc = req.frame && WC.fromFrame(req.frame);
  if (!req.frame || pageOf(req.frame) !== PAGE || !wc || req.frame !== wc.mainFrame || !captureAllowed(wc)) return null;
  if (process.env.HA_TEST_QUELLE) { // nur automatisierte Rauchtests: erste Bildschirmquelle ohne Dialog
    const { list } = await captureSources();
    return list.length ? { video: list[0].source } : null;
  }
  const { list, omitted } = await captureSources();
  const title = 'Bildschirmfreigabe für eine Trainingsaufzeichnung';
  if (!list.length) { await dialog.showMessageBox(mainWin, { type: 'warning', title, message: 'Keine Quelle für die Aufnahme gefunden.', detail: 'Es wurde nichts aufgezeichnet.', buttons: ['Schließen'] }); return null; }
  const WIN = process.platform === 'win32';
  const r = await dialog.showMessageBox(mainWin, {
    type: 'question', title, message: 'Welche Quelle soll aufgezeichnet werden?',
    detail: `Nur für eigene Trainingsprogramme ohne Echtgeld. Ausgewertet werden nur nachweislich freigegebene Trainingsumgebungen (Bereich 10). Die Aufnahme bleibt lokal und wird erst nach ihrem Ende ausgewertet. Während der Aufnahme gibt es keine Auswertung, keine Profile und keine Empfehlungen.${omitted ? ` Nicht aufgeführt: ${omitted} weitere Fenster – das gewünschte Fenster vorher in den Vordergrund holen oder den Bildschirm wählen.` : ''}`,
    buttons: [...list.map((x) => (WIN ? x.label.replace(/&/g, '&&') : x.label).slice(0, 70)), 'Abbrechen'], cancelId: list.length, defaultId: list.length, noLink: !WIN,
  });
  if (!(r.response >= 0 && r.response < list.length) || !captureAllowed(wc)) return null;
  return { video: list[r.response].source };
}

// ---------------------------------------------------------------- Fenster und Start
function createWindow() {
  const win = new BrowserWindow({
    width: 1400, height: 900, title: APP_NAME,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, webviewTag: false, backgroundThrottling: false, preload: path.join(__dirname, 'preload.cjs') },
  });
  mainWin = win;
  win.webContents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
  const wcId = win.webContents.id;
  win.webContents.on('did-start-navigation', (ev) => { if (ev && ev.isMainFrame && !ev.isSameDocument) ownerGone(wcId); });
  win.webContents.on('render-process-gone', () => ownerGone(wcId));
  win.webContents.on('destroyed', () => { ownerGone(wcId); if (mainWin === win) mainWin = null; });
  win.webContents.on('will-frame-navigate', (e) => { if (!e.isMainFrame) e.preventDefault(); });
  win.webContents.on('will-navigate', (e, url) => { if (url.split('#')[0] !== PAGE) e.preventDefault(); });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.loadURL(PAGE);
  return win;
}

app.whenReady().then(async () => {
  if (!singleInstance) return;
  try { VERSION = (await import(modUrl('src/core/version.js'))).VERSION; } catch { /* bleibt „?“ */ }
  protocol.handle('app', async (req) => {
    const file = resolveInside(req.url);
    if (!file) return new Response('Nicht gefunden', { status: 404 });
    try {
      const body = await fs.readFile(file);
      const ext = path.extname(file).toLowerCase();
      const headers = { 'content-type': MIME[ext] || 'application/octet-stream', 'x-content-type-options': 'nosniff' };
      if (ext === '.html') Object.assign(headers, { 'content-security-policy': APP_CSP, 'x-frame-options': 'DENY' });
      return new Response(body, { status: 200, headers });
    } catch { return new Response('Nicht gefunden', { status: 404 }); }
  });
  const ses = session.defaultSession;
  // Offline: nur app://, devtools://, blob: und data: (lokale Inhalte); alles andere wird abgewiesen
  ses.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !(d.url.startsWith('app://pai/') || d.url.startsWith('devtools://') || d.url.startsWith('blob:') || d.url.startsWith('data:')) }));
  const captureOk = (wc, details) => !!wc && typeof (details && details.requestingUrl) === 'string' && details.requestingUrl.split('#')[0] === PAGE && details.isMainFrame !== false && captureAllowed(wc);
  ses.setPermissionRequestHandler((wc, perm, cb, details) => cb(perm === 'display-capture' && captureOk(wc, details)));
  ses.setPermissionCheckHandler((wc, perm, _o, details) => perm === 'display-capture' && captureOk(wc, details));
  ses.setDisplayMediaRequestHandler((req, cb) => {
    let answered = false;
    const answer = (streams) => { if (answered) return; answered = true; try { cb(streams); } catch (e) { console.error('Bildschirmfreigabe nicht übergeben:', e && e.message); } };
    chooseCaptureSource(req).then(answer, () => answer(null));
  });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Datei', submenu: [{ role: 'reload', label: 'Neu laden' }, { type: 'separator' }, { role: 'quit', label: 'Beenden' }] },
    { label: 'Ansicht', submenu: [{ role: 'zoomIn', label: 'Vergrößern' }, { role: 'zoomOut', label: 'Verkleinern' }, { role: 'resetZoom', label: 'Originalgröße' }, { role: 'togglefullscreen', label: 'Vollbild' }, { role: 'toggleDevTools', label: 'Diagnose (Entwicklerwerkzeuge)' }] },
    { label: 'Hilfe', submenu: [{ label: `Datenordner: ${app.getPath('userData')}`, click: () => shell.openPath(app.getPath('userData')) }] },
  ]));
  startArchive();
  createWindow();
  resumePending();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
let quitting = false;
app.on('will-quit', (e) => {
  if (recStore) recStore.closeAll();
  if (analysis.job) stopJob('Programm beendet', false);
  if (archiveWorker && !quitting) {
    quitting = true; e.preventDefault();
    const w = archiveWorker;
    Promise.race([archive('schliessen', {}, 10000), new Promise((r) => setTimeout(r, 10000))]).finally(() => { archiveWorker = null; w.terminate().finally(() => app.quit()); });
  }
});
// Für Rauchtests (Playwright): Zustand lesbar, ohne die Oberfläche zu umgehen
app.haStatus = () => status();
