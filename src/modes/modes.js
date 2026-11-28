// Modul 11 – Betriebsarten und Nutzungsgrenzen (docs/BETRIEBSARTEN.md). Zentrale Prüfstelle, zusätzlich an den Daten- und
// Ausgabeschnittstellen aufgerufen. Sicherer Standard: fehlt oder ist die Konfiguration beschädigt, ist KEINE Betriebsart aktiv.
export const MODES_FORMAT = 'pai.modes/1';
export const MODE_A = 'offline-analyse';            // A: abgeschlossene Aufzeichnungen und Handverläufe, trainerunabhängig
export const MODE_B = 'echtzeit-eigener-trainer';    // B: Echtzeit nur über die Ereignis-Schnittstelle des eigenen Trainers
export const MODES = Object.freeze([MODE_A, MODE_B]);
// Einzige Quelle, aus der Betriebsart B Spielzustände annehmen darf
export const LIVE_SOURCE = 'pai-events-v1';

export class ModeError extends Error { constructor(m, code) { super(m); this.name = 'ModeError'; this.code = code; } }

/** Konfiguration prüfen; alles Unerwartete ergibt den sicheren Zustand { active: null }. */
export function loadModeConfig(raw) {
  try {
    const x = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!x || x.format !== MODES_FORMAT || !MODES.includes(x.active)) return { format: MODES_FORMAT, active: null, reason: 'keine gültige Betriebsart' };
    return { format: MODES_FORMAT, active: x.active, reason: null };
  } catch { return { format: MODES_FORMAT, active: null, reason: 'Konfiguration beschädigt' }; }
}

/**
 * Echtzeitempfehlung erlaubt? Nur in B, nur aus der Trainer-Schnittstelle, nie während einer Bildschirmaufzeichnung und nie aus
 * Bilddaten. Wirft ModeError (eindeutiger Status statt stiller Empfehlung).
 */
export function assertLiveRecommendation({ config, source, recordingActive }) {
  if (!config || config.active !== MODE_B) throw new ModeError('Echtzeitempfehlungen nur in Betriebsart B', 'MODE_NOT_B');
  if (source !== LIVE_SOURCE) throw new ModeError(`Echtzeitquelle ${String(source)} nicht zulässig`, 'SOURCE_NOT_ALLOWED');
  if (recordingActive) throw new ModeError('Während einer Bildschirmaufzeichnung keine Echtzeitempfehlungen', 'RECORDING_ACTIVE');
  return true;
}

/** Offline-Auswertung erlaubt? Nur in A und nur für abgeschlossene, geprüfte Aufzeichnungen. */
export function assertOfflineAnalysis({ config, recording, verified }) {
  if (!config || config.active !== MODE_A) throw new ModeError('Auswertung von Aufzeichnungen nur in Betriebsart A', 'MODE_NOT_A');
  if (!recording || recording.status !== 'abgeschlossen') throw new ModeError('Aufzeichnung ist nicht abgeschlossen', 'RECORDING_OPEN');
  if (verified !== true) throw new ModeError('Prüfsumme der Aufzeichnung nicht bestätigt', 'RECORDING_UNVERIFIED');
  return true;
}
