# Modul C – Mathematical Intelligence

| Nr. | Punkt | Inhalt |
|---|---|---|
| 1 | Bezeichnung, ID | Mathematical Intelligence, `PAI-C`, Version 0.1.0 |
| 2 | Aufgabenbereich | Unabhängige Poker-Mathematik: Handbewertung, Kombinatorik, Ranges, Equity, Odds, EV-Bausteine, statistische Intervalle. Funktioniert ohne Gegnerdaten, ohne historische Hände und ohne ML. |
| 3 | Implementierte Funktionen | `evaluate`, `evaluateRef` (Referenz), `describe`; `Range.parse/all/combos/count/classWeights/map`, `topPercent`, `classPercentile`, `blockerEffect`, `classCombosLeft`; `equity` (exakt 2 Spieler über Board-Enumeration, exakt 3–9 Spieler über Zuordnung × Board, Monte Carlo mit Zurückweisung), `equityVsCombos`; `potOdds`, `impliedOddsNeeded`, `reverseImpliedTolerance`, `evCall`, `evBet`, `requiredFoldEquity`, `mdf`, `effectiveStack`, `spr`, `outsProbability`; `boardTexture`, `handFeatures` (Paartyp, Flush-/Straight-Draws mit exakt gezählten Outs); `wilson`, `betaPosterior`, `betaQuantile`, `betaInc`, `normalQuantile`, `normalCdf`, `binomialUpper/Lower`, `benjaminiHochberg`, `reliability`, `bernoulliChangePoint`. |
| 4 | Eingabedaten | Karten als Text (`"AhKd"`) oder Zahlen 0–51; Range-Notation (`22+`, `A2s+`, `ATo+`, `55-99`, `AhKh`, Gewichte `:0.5`); Board 0/3/4/5 Karten; tote Karten. |
| 5 | Ausgabedaten | Handwert (Ganzzahl); Equity je Spieler mit Gewinn-/Split-Anteil, Methode (`exact`/`monte-carlo`), 95-%-Intervall bei Monte Carlo, Anzahl Bewertungen/Durchgänge, Laufzeit. |
| 6 | Algorithmen | Bitmasken nach Vielfachheit (m0–m3) und Farbmasken, Tabellen mit 8.192 Einträgen für Straßen und Top-5; inkrementelle Zustände beim Aufzählen; Monte Carlo mit Zurückweisung bei Kartenkonflikten (liefert exakt die bedingte Verteilung unter Card Removal) und Stoppregel über die Intervallbreite; xoshiro128** als seedbarer Zufall. |
| 7 | Mathematische Grundlagen | Kombinatorik C(n,k); Equity = Σ Gewicht × Pot-Anteil / Σ Gewicht über alle zulässigen Zuordnungen und Boards; Pot Odds toCall/(pot+toCall); Implied Odds aus e·(pot+X) − (1−e)·toCall = 0; MDF pot/(pot+bet); Wilson-Intervall; Beta-Posterior; unvollständige Beta-Funktion (Kettenbruch nach Lentz); lnΓ über Stirling-Reihe mit Verschiebung; Bernoulli-GLR für Bruchpunkte. |
| 8 | Abhängigkeiten | nur `src/core` (Karten, Zufall). |
| 9 | Technologien | JavaScript ES2022, keine Bibliotheken. |
| 10 | Leistungsfähigkeit | Exakte HU-Preflop-Equity (2.118.760 Boards inkl. Hole-Card-Ausschluss) Median 150 ms, p95 165 ms; Monte Carlo 10.000 Durchgänge Median 3,9 ms (3 Spieler 5,8 ms); 7-Karten-Vollenumeration 133.784.560 Hände in 2,5 s. |
| 11 | Bekannte Schwachstellen | Range gegen Range preflop nur Monte Carlo; Rangfolge `topPercent` nach Equity gegen eine zufällige Hand (bevorzugt hohe Karten gegenüber spielbaren Suited Connectors); Draw-Erkennung zählt Straight-Outs auch, wenn nur das Board die Straße bildet; Randbereiche von `binomialLower`, `normalCdf`, `normalQuantile` nach Prüfbefund N-5 über Symmetrie bzw. obere unvollständige Gammafunktion berechnet (relativer Fehler ≤ 5e-11). |
| 12 | Nutzungsgrenzen | Ergebnisse sind Wahrscheinlichkeiten unter angegebenen Annahmen (Ranges). Kein GTO-Solver. |
| 13 | Fehlerbehandlung | Ungültige oder doppelte Karten, falsche Boardlänge, leere Ranges, sich gegenseitig ausschließende Ranges ⇒ Ausnahme mit deutscher Meldung. |
| 14 | Datenschutz | Verarbeitet keine personenbezogenen Daten. |
| 15 | Erweiterungen | Preflop-Range-gegen-Range-Tabellen, Turn/River-Equity-Verteilungen, Multiway-Fold-Equity-Modelle, WebAssembly-Bewertung. |
| 16 | Automatisierte Tests | `tests/unit/math.test.js` (11 Tests), `tests/reference/cross_check.py` (C3, C4, C5, C9, C10), `tests/long.js C2 C11`. |
| 17 | Erreichte Ergebnisse | C1 ✅ 5-Karten exakt; C2 ✅ 7-Karten exakt; C3 ✅ 0 Ordnungsverletzungen gegen phevaluator (1.000.000 Hände, 4.798 Rangklassen) und treys (200.000); C4 ✅ 20 Matchups, max. Abweichung 1,1e-16; C5 ✅ 6 Multiway-Fälle, Abweichung 0; C6 ✅ Überdeckung im Band 93–97 %; C7 ✅; C8 ✅; C9 ✅; C9b (relativer Fehler in den Randbereichen); C10 ✅ 5,6e-17; C11 ✅. Aktuelle Werte im Testprotokoll. Details: [Testprotokoll](../TESTPROTOKOLL.md). |
| 18 | Version | 0.3.0 (Entwicklungsfassung) |
| 19 | Quellcode | `src/math/evaluator.js`, `equity.js`, `ranges.js`, `odds.js`, `board.js`, `statistics.js`, `data/preflop.js` (erzeugt von `tools/precompute-preflop.js`), `src/core/cards.js`, `rng.js` |
| 20 | Für Nichtprogrammierer | Dieses Modul ist der Taschenrechner des Systems. Es weiß, welche Hand welche schlägt, und rechnet aus, wie oft eine Hand gegen andere Hände gewinnt – entweder durch Durchzählen aller möglichen Karten (exakt) oder durch sehr viele Zufallsversuche (Monte Carlo, dann mit Fehlerbalken). Damit wir uns auf die Zahlen verlassen können, wurden sie mit drei fremden Poker-Programmen und einer Statistik-Bibliothek verglichen – ohne Abweichung. |

## Änderungen in 0.2.0 (27.11.2026)

Neu: Klassen-Equity-Tabelle 169×169 (`src/math/data/eq169.js`, 3.000 MC-Durchgänge je Paar, SE ≈ 0,009, Plausibilitätstest G2-15); `fisherOneSided` (einseitiger exakter hypergeometrischer Test, auch bei ungleichen Gruppen); `erfc` über `gammaQ` ohne Auslöschung (P2-N8). Offen: `betaQuantile` an den Rändern (nur Anzeige), Monte Carlo bei 4 × AK (P2-N9).

## Änderungen in 0.3.0 (27.11.2026)

Neu in `src/math/statistics.js`: `lnBeta`, `lnBetaBinomialKernel` (gegen scipy ≤ 2·10⁻¹⁵ relativ), `lnEValueBernoulliGreater` und
`eValueBernoulliGreater` (Mischungs-E-Wert; numerisch stabil über den oberen Tail ohne Auslöschung, A-9; gegen scipy ≤ 4·10⁻¹² in ln E),
`studentTQuantile` (exakt über die unvollständige Betafunktion, gegen scipy ≤ 10⁻⁹ relativ) und `tInterval` (Intervall über Cluster,
z. B. Tische). Tests: V3-E1–E3, V3-A1–A3.
