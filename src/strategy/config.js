// Strategie-Konfiguration (Coach und Varianten "pai-030"/"pai-040"). Änderungen nur nach Validierung.
// Schema 0.4.0: Jede Konfiguration beschreibt vollständig, womit entschieden wird – Kennung, Bezeichnung, Engine-Merkmale
// (src/strategy/engine.js FEATURES_*), Robustheitsregel, Re-Raise-Modell, Kalibrator, gezielte Muster und ML-Modell.
// STANDARD gilt mit geladener ML-Schätzung; FALLBACK gilt, wenn das ML-Modell fehlt, beschädigt oder nicht kompatibel ist
// (Arbeitspaket 4: Rückfall auf eine validierte Basisstrategie statt nur einer Warnung).
//
// Stand: Werte 0.3.0 (Festlegung nach docs/STRATEGIE_VALIDIERUNG_0.3.md, Lauf test3: K6 ⇒ Regel 'ctx', K8 ⇒ ML an).
// Der Rückfall ohne ML ist in 0.3.0 die Variante pai-ctx (in test3 schwächer als der Referenz-Bot) – wird in 0.4.0 ersetzt.
import { FEATURES_030 } from './engine.js';

/** Standard 0.3.0 (eingefroren, Referenz für Vergleiche; Variante "pai-030" in tools/strategy-eval-03.js). */
export const STANDARD_030 = Object.freeze({
  id: 'pai-ctx-ml', label: 'Standard 0.3.0 (Engine 0.3.0, Regel ctx, ML gbm-v6, kalibriert)', validated: 'test3 (K6, K8)',
  mode: 'robust', robustRule: 'ctx', ml: true, mlModel: 'gbm-v6', reraise: true, foldCalibration: true, targeted: true,
  features: FEATURES_030, calibrationFile: null,
});
export const STANDARD = Object.freeze({
  id: 'pai-ctx-ml', label: 'Standard 0.3.0 (Engine 0.3.0, Regel ctx, ML gbm-v6, kalibriert)', validated: 'test3 (K6, K8)',
  mode: 'robust', robustRule: 'ctx', ml: true, mlModel: 'gbm-v6', reraise: true, foldCalibration: true, targeted: true,
  features: FEATURES_030,
});
export const FALLBACK = Object.freeze({
  id: 'pai-ctx', label: 'Rückfall 0.3.0 ohne ML (Regel ctx, unkalibriert)', validated: 'test3: schwächer als Referenz-Bot',
  mode: 'robust', robustRule: 'ctx', ml: false, mlModel: null, reraise: true, foldCalibration: true, targeted: true,
  features: FEATURES_030,
});
/** Konfiguration für die aktuelle Lage: mit funktionsfähigem ML-Modell STANDARD, sonst FALLBACK. */
export const configFor = (mlAvailable) => (mlAvailable && STANDARD.ml ? STANDARD : FALLBACK);
