// Strategie-Konfiguration (Coach und Varianten "pai-030"/"pai-040"). Änderungen nur nach Validierung.
// Schema 0.4.0: Jede Konfiguration beschreibt vollständig, womit entschieden wird – Kennung, Bezeichnung, Engine-Merkmale
// (src/strategy/engine.js FEATURES_*), Robustheitsregel, Re-Raise-Modell, Kalibrator, gezielte Muster und ML-Modell
// (Version, Register-Unterverzeichnis von models/ und Prüfsumme des Modells).
// STANDARD gilt mit geladener ML-Schätzung; FALLBACK gilt, wenn das ML-Modell fehlt, beschädigt oder nicht kompatibel ist
// (Arbeitspaket 4: Rückfall auf eine validierte Basisstrategie statt nur einer Warnung).
//
// Stand 0.4.0 (eingefroren vor dem Abschlusstest test5, docs/STRATEGIE_WIEDERAUFBAU_0.4.md, Regeln 1–4):
//  - Strategie von 0.2.0 (Verhalten 0.2.1: Gleichstände v021, keine Rollen-Fold-Anteile, kein Re-Raise-Modell, Regel v2) mit
//    Relevanz-Sicht (S7) und gezielten Mustern (S8) – Regel 1; Re-Raise-Modell, exakte Gleichstände, Rollen, ctx nicht übernommen – Regel 2.
//  - ML: ensemble-v8 aus 0.2.0 (models/ref-0.2.0, unverändert) – Regel 3 (strategisch nicht unterscheidbar, Prognose besser).
//  - Rückfall: dieselbe Strategie ohne ML – Regel 4. Kein Kalibrator (Prüfbefund B2, nicht übernommen).
import { FEATURES_030, FEATURES_021, ENGINE_VERSION } from './engine.js';
// 0.5.1: targetedEnd = Musterende der gezielten Muster ('ecusum' seit pai-g-0.5.1; test5/test6 prüften 'kumulativ').

export const FEATURES_040 = Object.freeze({ ...FEATURES_021, relevance: true });
const ENS8_020 = '34a429ddef5b872333d18cad0ae99ee92d303e5cbbfecbafe347f65d9a80224c';
const GBM_V6 = 'ff37568c6623686cac48f47dfdd6ac22170ae7221a8d7e244735804d2e85671d';

/** Standard 0.3.0 (eingefroren, Referenz für Vergleiche; Variante "pai-030" in tools/strategy-eval-03.js). */
export const STANDARD_030 = Object.freeze({
  id: 'pai-ctx-ml', label: 'Standard 0.3.0 (Engine 0.3.0, Regel ctx, ML gbm-v6, kalibriert)', validated: 'test3 (K6, K8)',
  mode: 'robust', robustRule: 'ctx', ml: true, mlModel: 'gbm-v6', mlRegistry: null, mlChecksum: GBM_V6, reraise: true, foldCalibration: true, targeted: true,
  features: FEATURES_030, calibrationFile: 'fold-calibration',
});
export const STANDARD = Object.freeze({
  id: 'pai-040', label: 'Standard 0.4.0 (Strategie 0.2.0 mit Relevanz-Sicht und gezielten Mustern, Regel v2, ML ensemble-v8 aus 0.2.0)',
  validated: 'dev03/val04 nach Übernahmeregeln 1–3 (STRATEGIE_WIEDERAUFBAU_0.4.md); Abschlusstest test5 siehe STRATEGIE_BERICHT_0.4.md',
  engine: ENGINE_VERSION, mode: 'robust', robustRule: 'v2', ml: true, mlModel: 'ensemble-v8', mlRegistry: 'ref-0.2.0', mlChecksum: ENS8_020, reraise: false, foldCalibration: false, targeted: true, targetedEnd: 'ecusum',
  features: FEATURES_040, calibrationFile: null,
});
export const FALLBACK = Object.freeze({
  id: 'pai-040-noml', label: 'Rückfall 0.4.0 ohne ML (Strategie 0.2.0 mit Relevanz-Sicht und gezielten Mustern, Regel v2)',
  validated: 'val04: +92,3 [45,0; 139,5] BB/100 gegen den Referenz-Bot (Regel 4; Auswahlwert, durch die Auswahl nach oben verzerrt); Abschlusstest test5 siehe STRATEGIE_BERICHT_0.4.md',
  engine: ENGINE_VERSION, mode: 'robust', robustRule: 'v2', ml: false, mlModel: null, mlRegistry: null, mlChecksum: null, reraise: false, foldCalibration: false, targeted: true, targetedEnd: 'ecusum',
  features: FEATURES_040, calibrationFile: null,
});
/** Kandidat 0.5.0 (docs/KALIBRIERUNG_0.5.md, Stufen 1–2 bestanden): Standard 0.4.0 + Fold-Kalibrator 0.4.0-noml für das
 * Basismodell. Wird erst nach dem Abschlusstest test6 Standard. */
export const CANDIDATE_050 = Object.freeze({
  id: 'pai-050', label: 'Kandidat 0.5.0 (Standard 0.4.0 + Fold-Kalibrierung des Basismodells)',
  validated: 'dev03/val04 nach KALIBRIERUNG_0.5.md (Stufen 1–2); Abschlusstest test6 ausstehend',
  engine: ENGINE_VERSION, mode: 'robust', robustRule: 'v2', ml: true, mlModel: 'ensemble-v8', mlRegistry: 'ref-0.2.0', mlChecksum: ENS8_020, reraise: false, foldCalibration: true, targeted: true, targetedEnd: 'ecusum',
  features: FEATURES_040, calibrationFile: 'fold-calibration-0.4.0-noml',
});
/** Konfiguration für die aktuelle Lage: mit funktionsfähigem ML-Modell STANDARD, sonst FALLBACK. */
export const configFor = (mlAvailable) => (mlAvailable && STANDARD.ml ? STANDARD : FALLBACK);
/** Ist die geladene ML-Brücke das Modell der Konfiguration C (aktive Quelle, Version und – falls angegeben – Prüfsumme)? */
export const mlMatches = (ml, C = STANDARD) => !!(ml && C.ml && typeof ml.predictFold === 'function' && ml.source === 'active'
  && ml.version === C.mlModel && (!C.mlChecksum || ml.checksum === C.mlChecksum));
