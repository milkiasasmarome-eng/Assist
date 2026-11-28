# Modul C – Mathematical Intelligence

| Nr. | Punkt | Inhalt |
|---|---|---|
| 1 | Bezeichnung, ID | Mathematical Intelligence, `PAI-C` (Version siehe Nr. 18) |
| 2 | Aufgabenbereich | Unabhängige Poker-Mathematik: Handbewertung, Kombinatorik, Ranges, Equity, Odds, EV-Bausteine, statistische Intervalle. Funktioniert ohne Gegnerdaten, ohne historische Hände und ohne ML. |
| 3 | Implementierte Funktionen | `evaluate`, `evaluateRef` (Referenz), `describe`; `Range.parse/all/combos/count/classWeights/map`, `topPercent`, `classPercentile`, `blockerEffect`, `classCombosLeft`; `equity` (exakt 2 Spieler über Board-Enumeration, exakt 3–9 Spieler über Zuordnung × Board, Monte Carlo mit Zurückweisung), `equityVsCombos`; `potOdds`, `impliedOddsNeeded`, `reverseImpliedTolerance`, `evCall`, `evBet`, `requiredFoldEquity`, `mdf`, `effectiveStack`, `spr`, `outsProbability`; `boardTexture`, `handFeatures` (Paartyp, Flush-/Straight-Draws mit exakt gezählten Outs); `wilson`, `betaPosterior`, `betaQuantile`, `betaInc`, `normalQuantile`, `normalCdf`, `binomialUpper/Lower`, `benjaminiHochberg`, `reliability`, `bernoulliChangePoint`; seit 0.2.0 Klassen-Equity-Tabelle 169×169 (`EQ169`), `fisherOneSided`, `erfc`; seit 0.3.0 `lnBeta`, `lnBetaBinomialKernel`, `lnEValueBernoulliGreater`/`eValueBernoulliGreater`, `studentTQuantile`, `tInterval` (Einzelheiten in den Änderungsabschnitten unten). |
| 4 | Eingabedaten | Karten als Text (`"AhKd"`) oder Zahlen 0–51; Range-Notation (`22+`, `A2s+`, `ATo+`, `55-99`, `AhKh`, Gewichte `:0.5`); Board 0/3/4/5 Karten; tote Karten. |
| 5 | Ausgabedaten | Handwert (Ganzzahl); Equity je Spieler mit Gewinn-/Split-Anteil, Methode (`exact`/`monte-carlo`), 95-%-Intervall bei Monte Carlo, Anzahl Bewertungen/Durchgänge, Laufzeit. |
| 6 | Algorithmen | Bitmasken nach Vielfachheit (m0–m3) und Farbmasken, Tabellen mit 8.192 Einträgen für Straßen und Top-5; inkrementelle Zustände beim Aufzählen; Monte Carlo mit Zurückweisung bei Kartenkonflikten (liefert exakt die bedingte Verteilung unter Card Removal) und Stoppregel über die Intervallbreite; xoshiro128** als seedbarer Zufall. |
| 7 | Mathematische Grundlagen | Kombinatorik C(n,k); Equity = Σ Gewicht × Pot-Anteil / Σ Gewicht über alle zulässigen Zuordnungen und Boards; Pot Odds toCall/(pot+toCall); Implied Odds aus e·(pot+X) − (1−e)·toCall = 0; MDF pot/(pot+bet); Wilson-Intervall; Beta-Posterior; unvollständige Beta-Funktion (Kettenbruch nach Lentz); lnΓ über Stirling-Reihe mit Verschiebung; Bernoulli-GLR für Bruchpunkte. |
| 8 | Abhängigkeiten | nur Basis `src/core` (4 Importe: Karten, Zufall) – laut `node tools/deps.js`. Verwendet von A, D/I, E, G (und indirekt H). |
| 9 | Technologien | JavaScript ES2022, keine Bibliotheken. |
| 10 | Leistungsfähigkeit | Langläufer C11 laut [Testprotokoll](../TESTPROTOKOLL.md) (27.11.2026): exakte HU-Preflop-Equity (2.118.760 Boards inkl. Hole-Card-Ausschluss) Median 235,5 ms, p95 288,8 ms (15 Läufe); Monte Carlo 10.000 Durchgänge Median 6 ms, p95 17 ms (3 Spieler: Median 8,6 ms); C2 7-Karten-Vollenumeration 133.784.560 Hände in 3,3 s. Frühere Messung (0.1.0, ohne parallele Last): 150 ms / 3,9 ms / 2,5 s. Zeitwerte hängen von der Rechnerlast ab (L-45). |
| 11 | Bekannte Schwachstellen | Range gegen Range preflop nur Monte Carlo; Rangfolge `topPercent` nach Equity gegen eine zufällige Hand (bevorzugt hohe Karten gegenüber spielbaren Suited Connectors); Draw-Erkennung zählt Straight-Outs auch, wenn nur das Board die Straße bildet; Randbereiche von `binomialLower`, `normalCdf`, `normalQuantile` nach Prüfbefund N-5 über Symmetrie bzw. obere unvollständige Gammafunktion berechnet (relativer Fehler ≤ 5e-11). |
| 12 | Nutzungsgrenzen | Ergebnisse sind Wahrscheinlichkeiten unter angegebenen Annahmen (Ranges). Kein GTO-Solver. |
| 13 | Fehlerbehandlung | Ungültige oder doppelte Karten, falsche Boardlänge, leere Ranges, sich gegenseitig ausschließende Ranges ⇒ Ausnahme mit deutscher Meldung. |
| 14 | Datenschutz | Verarbeitet keine personenbezogenen Daten. |
| 15 | Erweiterungen | Preflop-Range-gegen-Range-Tabellen, Turn/River-Equity-Verteilungen, Multiway-Fold-Equity-Modelle, WebAssembly-Bewertung. |
| 16 | Automatisierte Tests | `tests/unit/math.test.js` (11 Tests: C1, C6–C8, Bewertung, Monte Carlo, Board-Textur, Statistik), `tests/reference/cross_check.py` (`npm run test:reference`: C3a/C3b, C4, C5, C9, C9b, C10 gegen phevaluator, treys, eval7, scipy), Langläufer `tests/long.js` C2 und C11, `tests/unit/audit2.test.js` (P2-M2, P2-N8), `tests/unit/v03-memory.test.js` (V3-E1…E3 E-Werte und Beta-Binomial-Kern), `tests/unit/v03-audit.test.js` (V3-A1…A3 t-Quantil, Cluster-Intervall), `tests/unit/strategy.test.js` (G2-15 Plausibilität EQ169). |
| 17 | Erreichte Ergebnisse | C1 ✅ 5-Karten exakt; C2 ✅ 7-Karten exakt; C3 ✅ 0 Ordnungsverletzungen gegen phevaluator (1.000.000 Hände, 4.798 Rangklassen) und treys (200.000); C4 ✅ 20 Matchups, max. Abweichung 1,1e-16; C5 ✅ 6 Multiway-Fälle, Abweichung 0; C6 ✅ Überdeckung im Band 93–97 %; C7 ✅; C8 ✅; C9 ✅; C9b (relativer Fehler in den Randbereichen); C10 ✅ 5,6e-17; C11 ✅. Aktuelle Werte im Testprotokoll. Details: [Testprotokoll](../TESTPROTOKOLL.md). |
| 18 | Version | 0.4.0 (Entwicklungsfassung; Funktionsumfang seit 0.3.0 unverändert) |
| 19 | Quellcode | `src/math/evaluator.js`, `equity.js`, `ranges.js`, `odds.js`, `board.js`, `statistics.js`, `data/preflop.js` (erzeugt von `tools/precompute-preflop.js`), `data/eq169.js` (erzeugt von `tools/precompute-eq169.js`), `src/core/cards.js`, `rng.js`, `hash.js` |
| 20 | Für Nichtprogrammierer | Dieses Modul ist der Taschenrechner des Systems. Es weiß, welche Hand welche schlägt, und rechnet aus, wie oft eine Hand gegen andere Hände gewinnt – entweder durch Durchzählen aller möglichen Karten (exakt) oder durch sehr viele Zufallsversuche (Monte Carlo, dann mit Fehlerbalken). Damit wir uns auf die Zahlen verlassen können, wurden sie mit drei fremden Poker-Programmen und einer Statistik-Bibliothek verglichen – ohne Abweichung. |

## Änderungen in 0.2.0 (27.11.2026)

Neu: Klassen-Equity-Tabelle 169×169 (`src/math/data/eq169.js`, 3.000 MC-Durchgänge je Paar, SE ≈ 0,009, Plausibilitätstest G2-15); `fisherOneSided` (einseitiger exakter hypergeometrischer Test, auch bei ungleichen Gruppen); `erfc` über `gammaQ` ohne Auslöschung (P2-N8). Offen: `betaQuantile` an den Rändern (nur Anzeige), Monte Carlo bei 4 × AK (P2-N9).

## Änderungen in 0.3.0 (27.11.2026)

Neu in `src/math/statistics.js`: `lnBeta`, `lnBetaBinomialKernel` (gegen scipy ≤ 2·10⁻¹⁵ relativ), `lnEValueBernoulliGreater` und
`eValueBernoulliGreater` (Mischungs-E-Wert; numerisch stabil über den oberen Tail ohne Auslöschung, A-9; gegen scipy ≤ 4·10⁻¹² in ln E),
`studentTQuantile` (exakt über die unvollständige Betafunktion, gegen scipy ≤ 10⁻⁹ relativ) und `tInterval` (Intervall über Cluster,
z. B. Tische). Tests: V3-E1–E3, V3-A1–A3.

## Pflichtangaben (Stand 0.4.0, Arbeitspaket 14, 28.11.2026)

Zehn Pflichtpunkte nach Arbeitspaket 14 (geprüft mit `node tools/module-docs.js --check` und Test V4-U3). Testergebnisse nur aus tatsächlich ausgeführten Läufen: `npm test` vom 28.11.2026 (286 Tests, Zählung je Datei mit `tools/test-files-reporter.mjs`, `tests/results/unit-files.json`); ältere Läufe sind mit Datum und Ergebnisdatei genannt und in diesem Arbeitspaket nicht wiederholt. Prüftabelle aller Module: [README.md](README.md).

| Nr. | Punkt | Inhalt |
|---|---|---|
| P1 | Zweck | Unabhängige Poker-Mathematik: Handbewertung, Kombinatorik, Ranges, Equity, Odds, EV-Bausteine, statistische Verfahren (Intervalle, Tests, E-Werte). Funktioniert ohne Gegnerdaten, ohne historische Hände und ohne ML. |
| P2 | Eingaben | Karten als Text (`"AhKd"`) oder Zahlen 0–51; Range-Notation (`22+`, `A2s+`, `ATo+`, Gewichte); Board 0/3/4/5 Karten; tote Karten; Zählwerte und Stichproben für die Statistik. |
| P3 | Ausgaben | Handwert (Ganzzahl, Kategorie); Equity je Spieler mit Gewinn-/Split-Anteil, `method`, bei Monte Carlo 95-%-Intervall und Durchgängen; Odds/MDF/EV-Werte; Intervalle, p-Werte, E-Werte, Quantile. |
| P4 | Schnittstellen | `evaluate`, `evaluateRef`, `describe`, `categoryOf` (`evaluator.js`); `equity`, `equityVsCombos` (`equity.js`); `Range`, `topPercent`, `classPercentile`, `blockerEffect` (`ranges.js`); `potOdds`, `mdf`, `evCall`, `evBet`, `requiredFoldEquity`, `spr` (`odds.js`); `boardTexture`, `handFeatures` (`board.js`); `wilson`, `betaPosterior`, `fisherOneSided`, `benjaminiHochberg`, `lnEValueBernoulliGreater`, `studentTQuantile`, `oneSidedTTest`, `safeTInterval` (`statistics.js`); Tabellen `data/preflop.js`, `data/eq169.js`. |
| P5 | Abhängigkeiten | Laut `node tools/deps.js` (28.11.2026): nur Basis (4 Importe: Karten, Zufall). Verwendet von A, D/I, E, G (indirekt H). |
| P6 | Verfahren (method) | `equity` kennzeichnet jedes Ergebnis mit `method: "exact"` (Vollenumeration bis `exactBudget`) oder `"monte-carlo"` (mit 95-%-Intervall, seedbar); Odds und Statistik sind geschlossene Formeln bzw. numerisch exakte Verfahren (relativer Fehler ≤ 5e-11 in den Randbereichen). |
| P7 | Grenzen | Range gegen Range preflop nur Monte Carlo; `topPercent` ordnet nach Equity gegen eine zufällige Hand; Draw-Erkennung zählt auch reine Board-Straßen-Outs (Nr. 11); Ergebnisse gelten nur unter den angegebenen Annahmen (Ranges) – kein GTO-Solver. |
| P8 | Tests mit Ergebnis | `npm test` 28.11.2026: `math.test.js` 11/11, `v03-audit.test.js` 3/3, `v04-stats.test.js` 1/1, Statistikteile in `v03-memory.test.js` 13/13 (V3-E1…E3) und `v04-review-a.test.js` 8/8 (V4-A1, A7, A8) – alle bestanden. Referenzabgleich (`npm run test:reference`, eval7/treys/phevaluator/scipy) zuletzt 27.11.2026 7/7 bestanden (`tests/results/reference.json`); Langläufer C2 (133.784.560 Hände) und C11 zuletzt 27.11.2026 bestanden (`tests/results/long.json`); beide hier nicht erneut ausgeführt. |
| P9 | Konfiguration | `equity({method: 'auto' / 'exact' / 'monte-carlo', exactBudget = 4e7, precision = 0,002, minSims = 2.000, maxSims = 200.000, maxMs = 1.500, seed})`; vorberechnete Tabellen über `tools/precompute-preflop.js` und `tools/precompute-eq169.js 3000`. |
| P10 | Offene Punkte | Preflop-Range-gegen-Range-Tabellen; Turn/River-Equity-Verteilungen; schnellere Bewertung (z. B. WebAssembly) ohne Laufzeitabhängigkeit. |
