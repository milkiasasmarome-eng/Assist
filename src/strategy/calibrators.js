// Verzeichnis der Fold-Kalibratoren (0.4.0): Konfigurationen in config.js nennen ihren Kalibrator über `calibrationFile`
// (Dateiname unter src/strategy/data/ ohne Endung). Statische Importe, damit der Browser-Worker ohne Dateizugriff auskommt.
import { makeCalibrator, activeCalibrator } from './calibration.js';
import CAL_030 from './data/fold-calibration.js';
import CAL_031_KANDIDAT from './data/fold-calibration-0.3.1-kandidat.js';
import CAL_040_NOML from './data/fold-calibration-0.4.0-noml.js';

export const CALIBRATION_FILES = Object.freeze({
  'fold-calibration': CAL_030,
  'fold-calibration-0.3.1-kandidat': CAL_031_KANDIDAT,
  'fold-calibration-0.4.0-noml': CAL_040_NOML,
});

/** Kalibrator einer Konfiguration: calibrationFile > aktiver Kalibrator 0.3.0 (foldCalibration ohne Datei) > keiner. */
export function calibratorFor(config) {
  if (!config || !config.foldCalibration) return null;
  if (config.calibrationFile) {
    const d = CALIBRATION_FILES[config.calibrationFile];
    if (!d) throw new Error(`Unbekannter Kalibrator ${config.calibrationFile}`);
    return makeCalibrator(d);
  }
  return activeCalibrator();
}
