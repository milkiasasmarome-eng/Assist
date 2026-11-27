// Standardkonfiguration der Strategie 0.3.0 (Coach und Variante "pai-030"). Änderungen nur nach Validierung.
// mode: Entscheidungsregel; robustRule: 'v2' (Regel 0.2.0) oder 'ctx' (kontextabhängig, 0.3.0); ml: Fold-Schätzung aus Modul F.
// Festlegung nach den präregistrierten Übernahmeregeln (docs/STRATEGIE_VALIDIERUNG_0.3.md, Lauf test3 vom 27.11.2026):
// K6 „lohnt“ (pai-ctx − pai-robust +29,1 BB/100 [15,4; 42,9], Besetzungen [4,6; 53,7]) ⇒ robustRule 'ctx';
// K8 „lohnt“ (pai-ctx-ml − pai-ctx +96,4 [80,4; 112,5], Besetzungen [68,7; 124,2]) ⇒ ml an. Standard = Variante pai-ctx-ml.
export const STANDARD = Object.freeze({ mode: 'robust', robustRule: 'ctx', ml: true, reraise: true, foldCalibration: true });
