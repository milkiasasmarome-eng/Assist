// Standardkonfiguration der Strategie 0.3.0 (Coach und Variante "pai-030"). Änderungen nur nach Validierung.
// mode: Entscheidungsregel; robustRule: 'v2' (Regel 0.2.0) oder 'ctx' (kontextabhängig, 0.3.0); ml: Fold-Schätzung aus Modul F.
export const STANDARD = Object.freeze({ mode: 'robust', robustRule: 'v2', ml: true, reraise: true, foldCalibration: true });
