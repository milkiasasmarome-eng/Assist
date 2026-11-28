// Preload der Desktop-Anwendung (0.5.0): einzige Brücke zwischen Oberfläche und Hauptprozess. Läuft in der Sandbox mit
// Kontextisolation; die Seite erhält nur window.paiDesktop.db.call(name, args) – kein ipcRenderer, kein Node, keine Pfade.
// Zugelassen sind ausschließlich die Methoden der Liste unten (Abschrift von DB_METHOD_NAMES aus src/memory/backends/ipc-api.js;
// ein Preload in der Sandbox kann keine eigenen Module laden, Test V5-D2 prüft die Gleichheit). Der Hauptprozess prüft jeden
// Aufruf erneut (Name, Anzahl und Art der Argumente, Absenderseite).
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const CHANNEL = 'pai:db';
const METHODS = Object.freeze([
  'info',
  'getMeta', 'setMeta',
  'putHands', 'replaceHand',
  'hasHand', 'getHand', 'handIdsOf', 'allHandIds', 'countHands', 'deleteHand',
  'handsPage',
  'putProfiles', 'getProfile', 'profileKeys', 'profilesPage', 'deleteProfile',
  'putHypotheses', 'hypothesesOf', 'allHypotheses', 'deleteHypothesis',
  'appendLog', 'getLog',
  'clear', 'forgetPlayer', 'integrity', 'compact', 'backupFiles',
  'lockBegin', 'lockEnd',
  'backupBegin', 'backupWrite', 'backupCommit', 'backupRemove',
  'stateGet', 'stateSet',
]);
const ALLOWED = new Set(METHODS);
const MAX_ARGS = 2;

function call(name, args) {
  if (typeof name !== 'string' || !ALLOWED.has(name)) return Promise.reject(new Error(`Datenbankmethode nicht zugelassen: ${String(name).slice(0, 40)}`));
  if (!Array.isArray(args) || args.length > MAX_ARGS) return Promise.reject(new Error(`Argumente: Liste mit höchstens ${MAX_ARGS} Einträgen`));
  return ipcRenderer.invoke(CHANNEL, name, args);
}

// nur die Hauptseite der Oberfläche (das Gegnergedächtnis); die Offline-Seite und andere Seiten erhalten keine Brücke
const page = String(globalThis.location && globalThis.location.href || '').split('#')[0].split('?')[0];
if (page === 'app://pai/app/index.html') contextBridge.exposeInMainWorld('paiDesktop', Object.freeze({ db: Object.freeze({ call }) }));
