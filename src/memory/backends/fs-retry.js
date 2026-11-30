// Dateioperationen mit Wiederholung (0.6.0, Befund W-5; nur Node/Hauptprozess). Unter Windows scheitern Umbenennen und Löschen
// vorübergehend mit EBUSY/EPERM/EACCES, wenn ein Schutzprogramm oder der Indexdienst die eben geschriebene Datei noch offen hält –
// unter Linux kann das nicht vorkommen. Synchron, weil die Aufrufer (Sicherung, Zustand der Übernahme) synchron arbeiten.
import { renameSync } from 'node:fs';

const TRANSIENT = new Set(['EBUSY', 'EPERM', 'EACCES']);
function pause(ms) {
  try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); }
  catch { const end = Date.now() + ms; while (Date.now() < end) { /* Warten ohne Atomics (Umgebung erlaubt es nicht) */ } }
}
/** Wiederholungsoptionen für rmSync (wirken unter Windows bei vorübergehend gesperrten Dateien). */
export const RM_RETRY = Object.freeze({ force: true, maxRetries: 6, retryDelay: 100 });
/**
 * Umbenennen (ersetzt ein vorhandenes Ziel). Bei vorübergehender Sperre bis zu 8 Versuche mit wachsender Pause (zusammen ≈ 3 s);
 * jeder andere Fehler und der letzte Fehlversuch werden unverändert weitergegeben.
 */
export function renameRetry(from, to, { tries = 8, rename = renameSync, wait = pause } = {}) {
  for (let i = 1; ; i++) {
    try { return rename(from, to); }
    catch (e) { if (i >= tries || !TRANSIENT.has(e && e.code)) throw e; wait(Math.min(800, 25 * 2 ** i)); }
  }
}
