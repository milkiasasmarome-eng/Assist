// Preload der Desktop-Anwendung: einzige Brücke zwischen Oberfläche und Hauptprozess. Sandbox und Kontextisolation; die Seite erhält
// nur window.handarchiv.call(bereich, auftrag, argumente) und einen Statusempfänger – kein ipcRenderer, kein Node, keine Pfade.
// Zugelassen sind nur die Aufträge der Liste unten; der Hauptprozess prüft jeden Aufruf erneut (Absenderseite, Auftrag, Aufnahmesperre).
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const OPS = Object.freeze({
  aufnahme: ['create', 'append', 'finish', 'list', 'info', 'verify', 'recover', 'remove', 'times', 'frame', 'importFile'],
  archiv: ['uebersicht', 'aufnahmen', 'auswertungen', 'umgebungen', 'umgebungVoll', 'umgebungSpeichern', 'umgebungFestlegung', 'umgebungLoeschen', 'sitzungen', 'haende', 'hand', 'teilhaende',
    'spieler', 'profil', 'profile', 'sitzungsstatistik', 'vorschlaege', 'zusammenfuehrungen', 'zusammenfuehren', 'zusammenfuehrungAufheben', 'berichte', 'bericht', 'protokoll',
    'aufnahmeDatenLoeschen', 'spielerLoeschen', 'pruefen', 'grammatiken', 'freigegebeneUmgebungen', 'nachweise', 'zulaessigFuer', 'eigenerSpieler'],
  system: ['status', 'exportXlsx', 'exportCsv', 'sicherung', 'wiederherstellen', 'datenordnerOeffnen', 'datenordnerWaehlen', 'datenordnerStandard', 'jsonLaden', 'jsonSpeichern', 'lizenzen', 'auswerten', 'auswertungAbbrechen',
    'quelleNachweisen', 'nachweisWiderrufen', 'quellenZuordnen', // K2 (H1): Nachweis, Widerruf, Zuordnung – Prüfung im Hauptprozess und Archiv
    'speicherUebersicht', 'aufbewahrungSetzen', 'aufbewahrungLoeschen'], // K2 (M7): Speicher und Aufbewahrung
});
const ALLOWED = new Map(Object.entries(OPS).map(([k, v]) => [k, new Set(v)]));

function call(area, op, args) {
  const ops = ALLOWED.get(area);
  if (!ops || !ops.has(op)) return Promise.reject(new Error(`Auftrag nicht zugelassen: ${String(area).slice(0, 20)}/${String(op).slice(0, 40)}`));
  if (args !== undefined && (args === null || typeof args !== 'object' || Array.isArray(args))) return Promise.reject(new Error('Argumente: Objekt erwartet'));
  return ipcRenderer.invoke('ha:call', area, op, args || {});
}
const page = String((globalThis.location && globalThis.location.href) || '').split('#')[0].split('?')[0];
if (page === 'app://pai/app/index.html') {
  contextBridge.exposeInMainWorld('handarchiv', Object.freeze({
    call,
    onStatus: (cb) => { if (typeof cb === 'function') ipcRenderer.on('ha:status', (_e, st) => cb(st)); },
  }));
}
