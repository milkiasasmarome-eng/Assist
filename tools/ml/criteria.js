// Vorab festgelegte Bewertungskriterien und Hyperparameter-Raster des Modellvergleichs (Modul F).
// Festgelegt am 27.11.2026 VOR dem Abschlusslauf (tools/ml/compare.js --mode final). Die Prüfsumme dieser Datei
// wird in tests/results/ml/compare.json protokolliert. Änderungen nach dem Abschlusslauf nur mit Datum, Grund und
// erneutem Lauf (Lernprotokoll L-18); beide Bewertungen werden dann berichtet.

export const CRITERIA = {
  version: 1,
  fixed: '2026-11-27, vor dem Abschlusslauf',
  primaryMetric: 'Log Loss je Entscheidung (nats), maskierte Wahrscheinlichkeiten',
  // Reihenfolge nach Komplexität; ein Modell wird nur dem bisher gewählten (einfacheren) vorgezogen, wenn es die
  // Annahmebedingungen GEGEN dieses Modell erfüllt (schrittweise, jedes Modell genau einmal geprüft).
  order: ['bayes', 'sequence', 'logreg', 'tree', 'forest', 'gbm', 'mlp', 'ensemble'],
  baseline: 'bayes',
  bootstrap: { B: 2000, seed: 'ml-boot', level: 0.95, unit: 'Spieler (gepaart, Zeilen gewichtet)' },
  accept: {
    // 1. bekannte Strategietypen: Verbesserung nachweisbar und praktisch relevant
    knownSet: 'testKnown', knownMaxUpper: 0, knownMaxDelta: -0.003,
    // 2. unbekannte Strategien und Strategiewechsel: nicht wesentlich schlechter
    // (Nicht-Unterlegenheitsgrenze 0,03 nats ≈ 4 % des Log Loss; festgelegt nach dem Mini-Lauf mit eigenen Seeds,
    //  der zeigte, dass mit 12 Spielern schon ein gleich gutes Modell an 0,02 scheitern würde)
    unseenSet: 'testUnseen', unseenMaxUpper: 0.03,
    shiftSet: 'testShift', shiftMaxUpper: 0.03,
    // 3. Kalibrierung auf bekannten Typen (Top-Label-ECE, 15 Klassen)
    maxEce: 0.03,
    // 4. Vorhersagezeit je Aufruf über die Vorhersage-API (featurize + Modell), Median
    maxPredictMs: 1.0,
    // 5. Größe der Gewichte (JSON) für den Einsatz im Browser
    maxJsonBytes: 5_000_000,
  },
  // Hyperparameter-Raster (Auswahl ausschließlich auf den Validierungsspielern; danach Temperatur auf denselben)
  hyper: {
    bayes: { alphas: [1, 2, 5, 10, 20, 50] },
    sequence: { betas: [2, 10, 50], alphas: [5, 20, 50], halfLives: [100, 400, null] },
    logreg: { lambdas: [1e-3, 1e-4, 1e-5], maxIter: 300, gtol: 1e-5, ftol: 1e-9 },
    tree: { grid: [{ maxDepth: 6, minLeaf: 100 }, { maxDepth: 10, minLeaf: 50 }, { maxDepth: 14, minLeaf: 25 }], smooth: 2, maxBins: 32 },
    forest: { trees: 30, sample: 0.5, grid: [{ maxDepth: 12, minLeaf: 40 }, { maxDepth: 16, minLeaf: 20 }], smooth: 2, maxBins: 32 },
    gbm: { maxDepth: 3, eta: 0.1, lambda: 1, minChildH: 2, subsample: 0.5, colsample: 0.5, maxRounds: 400, checkEvery: 10, patience: 50, maxBins: 32 },
    mlp: { grid: [{ hidden: [64, 32] }, { hidden: [32] }], lr: 2e-3, batch: 128, epochs: 15, patience: 3, weightDecay: 1e-4, seed: 1 },
    ensemble: { members: ['logreg', 'forest', 'gbm', 'mlp'] },
  },
  calibration: 'Temperatur-Skalierung je Modell auf den Validierungsspielern (ln T ∈ [ln 0,25; ln 4])',
  // Verhaltensklassifizierung: eigener Datensatz (120 Spieler, je Typ 12 Training / 4 Validierung / 4 Test)
  behavior: { lambdas: [1e-1, 1e-2, 1e-3], snapshotHands: [25, 50, 100, 200, 400] },
  storage: { maxWeightBytes: 2_000_000 }, // größere Kandidaten OHNE bestandene Annahme nur als Eintrag ohne Gewichte (nicht übernehmbar)
};
