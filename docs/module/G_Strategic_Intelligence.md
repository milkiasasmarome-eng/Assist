# Modul G – Strategic Intelligence (0.3.0, Entwicklungsfassung)

| Nr. | Punkt | Inhalt |
|---|---|---|
| 1 | Bezeichnung, ID | Strategic Intelligence, `PAI-G`, Engine `pai-g-0.3.0` |
| 2 | Aufgabenbereich | Für jede Entscheidung (Preflop, Flop, Turn, River; Heads-up und Mehrwege; beliebige Stacktiefen und Positionen) alle legalen Alternativen über modellabhängige Erwartungswerte vergleichen, getrennt nach Basismodell (Populationswerte) und adaptivem Modell (Gegnerprofil), und daraus eine robuste Empfehlung mit Begründung ableiten. **Kein GTO-Solver.** |
| 3 | Implementierte Funktionen | `decide(view, ctx)` (`src/strategy/engine.js`): Optionen Fold/Check/Call, Bets 33/66/100 % Pot, Preflop-Open 2,5 BB + Limper, Raises 2,5×/3,5×, All-in nur als übliche Größe (Aktionsabstraktion: Postflop ≤ 1,5 Pot, Preflop ab 3-Bet-Pot bis 3 × größte Standarderhöhung oder ≤ 25 BB effektiv). Gegner-Ranges aus der öffentlichen Linie (`range-model.js`: Preflop-Bänder, Bayes-Aktualisierung je Postflop-Aktion), Gegnerparameter (`opponent-model.js`: Basis = Populationswerte, adaptiv = Beta-Posterior aus dem Profil mit 95-%-Grenzen, erst ab 15 effektiven Beobachtungen), Monte Carlo mit gemeinsamen Zufallszahlen, Robustheitsregel, deutsche Erklärung, Range-/Nut-Vorteil und Blocker (nur Erklärung). `PaiAgent` (Spieler in der Simulation), `fromSimView`, `fromTrainerDecision` (Ereignis → Sicht über die eigene Regel-Engine), ML-Anbindung `ml-bridge.js`. Limp-Modell 0.1.0 (`vslimp.js`) bleibt erhalten. |
| 4 | Eingabedaten | Entscheidungssicht: eigene Karten, Board, öffentliche Aktionen, Stacks, Positionen, legale Aktionen; rohe PAI-Profile der Gegner; optional gestützte Hypothesen (`limpPremium`) und ML-Fold-Schätzung. **Nie** verdeckte Karten, Gegnerstrategien oder Empfehlungen des Trainer-Coaches. |
| 5 | Ausgabedaten | `{method:"model", action, best, options[{label, evBase, seBase, foldProb, evAdaptive, evAdaptiveLo, evAdaptiveHi}], adaptation{applied, reason, benefit, gains}, equity{value, se}, potOdds, mdf, inPosition, realization, opponents[{key, pos, params, rangeCombos}], text{short,long}, ms}` |
| 6 | Algorithmen | EV je Option relativ zum Folden: Check = R·Anteil·Pot; Call = R·Anteil·(Pot+Call) − Call; Bet/Raise: Gegner verteidigen nach zwei Regeln (eine genügt): (q) Anteil der Range d = (1 − f0)·(1+s_std)/(1+s) (MDF-Verhältnis, f0 = Fold-Rate bei Standardgröße) oder (e) die Hand schlägt mindestens den nach Pot Odds nötigen Anteil der wahrgenommenen Hero-Range (Preflop-All-in: Klassen-Equity aus der 169×169-Tabelle EQ169); folden alle: +Pot, sonst R·Anteil·neuer Pot − Einsatz. Equity Realization stetig: R = 1 − (1 − R0)·min(1, SPR danach), R0 nach Straße/Position (Annahme). Robustheitsregel: adaptive Wahl nur, wenn ihr Vorteil unter Mittel **und** beiden Unsicherheitsgrenzen > max(0,05 BB; 2 % Pot) und > 2 MC-Standardfehler ist. |
| 7 | Mathematische Grundlagen | Monte-Carlo-Erwartungswerte mit Standardfehler; Beta-Posterior (Prior = Populationswert, Stärke 10) mit Quantilen; Bayes-Aktualisierung der Range über Sigmoid-Likelihoods auf dem Stärke-Perzentil; Pot Odds und MDF; exakter Klassen-Equity-Vergleich über EQ169 (3.000 MC-Durchgänge je Paar, SE ≈ 0,009). |
| 8 | Abhängigkeiten | Basis (Karten, Zufall), C (Bewertung, Equity, Odds, Tabellen), A (Regel-Engine für Ereignisse), D (Profile), F (optional). Siehe `docs/ARCHITEKTUR.md` (erzeugte Abhängigkeitsmatrix). |
| 9 | Technologien | JavaScript (ES-Module), Node 22 und Browser (Web Worker). |
| 10 | Leistungsfähigkeit | Simulation (600 Stichproben): Median 2–8 ms, 95-%-Quantil ≤ 17 ms je Entscheidung; Coach (1.500 Stichproben, Browser, Worker): Median 32 ms, Maximum 69 ms über die Schnittstelle (E2E). Ziel ≤ 2 s. |
| 11 | Bekannte Schwachstellen | Vereinfachtes Spielmodell: keine Re-Raises der Gegner nach eigenem Bet, spätere Straßen nur über R; Fold-Vorhersage überschätzt die Fold-Rate synthetischer Gegner (R1: 0,40 vorhergesagt, 0,27 beobachtet ⇒ K8 nicht kalibriert); bei EV-Gleichstand innerhalb der MC-Unsicherheit wird die höhere Schätzung gewählt (z. B. marginale Opens nahe 0 BB); Range-/Nut-Vorteil und Blocker fließen nicht in den EV ein; Populationswerte sind Annahmen, nicht aus Daten geschätzt. |
| 12 | Nutzungsgrenzen | Nur eigene Trainings- und Forschungsumgebungen (PokerTrainer, Simulation). Nie als GTO- oder Solver-Ergebnis bezeichnen. Ergebnisse sind Modellschätzungen. |
| 13 | Fehlerbehandlung | Widersprüchliche Ereignisse (falscher Platz am Zug, Board-Länge, unzulässige Felder) ⇒ Ausnahme, keine Empfehlung; leere Ranges ⇒ Ausnahme; `PaiAgent` zählt ungültige Entscheidungen und wählt dann Check/Fold. |
| 14 | Datenschutz | Verarbeitet nur Wissen des Spielers und PAI-eigene Profile; keine personenbezogenen Live-Profile realer Spieler. |
| 15 | Erweiterungen | Gegner-Re-Raises im Bet-Zweig; Kalibrierung der Fold-Raten auf Entwicklungsdaten; Entscheidungsregel mit Unsicherheitsschwelle gegenüber Fold; Spielbaum für Turn/River; Nutzung von Range-/Nut-Vorteil im EV. |
| 16 | Automatisierte Tests | `tests/unit/strategy.test.js` (G2-1…17: AA/72o, Check statt Fold, Nuts, Legalität, Mehrwege, Short Stack, keine Anpassung ohne Daten bzw. aus einer Beobachtung, Determinismus, Laufzeit, Kennzeichnung, MDF-Monotonie, EQ169, Shove-Abwehr, Parameterquellen); `tests/unit/bridge.test.js` (H1–H5); `tools/strategy-eval.js` (präregistrierte Validierung). |
| 17 | Erreichte Ergebnisse | 0.3.0 (`test3`, 9 Varianten × 100.000 Hände): Standard `pai-ctx-ml` +64,7 BB/100 gegen `tag`, −21,4 [−37,8; −4,9] gegen 0.2.0; ohne ML unter `tag`; Regel `ctx` besser als `v2`; ML +96,4. Einzelheiten: `docs/STRATEGIE_BERICHT_0.3.md`. 0.2.0 (R2c, Pool `test2`): `pai-robust` − `tag` +56,7 [43,2; 70,3]; Einzelheiten `docs/STRATEGIE_BERICHT.md`. Nur Simulator-Gegner. |
| 18 | Version | 0.3.0 (Entwicklungsfassung, nicht freigegeben) |
| 19 | Quellcode | `src/strategy/engine.js`, `range-model.js`, `opponent-model.js`, `view.js`, `agent.js`, `ml-bridge.js`, `vslimp.js`; `src/math/data/eq169.js` (`tools/precompute-eq169.js`) |
| 20 | Für Nichtprogrammierer | Für jede mögliche Aktion rechnet PAI aus, was sie im Schnitt bringt: einmal mit allgemeinen Annahmen über Gegner, einmal mit dem, was über genau diesen Gegner bekannt ist. Die Anpassung an den Gegner wird nur übernommen, wenn sie auch bei vorsichtiger Auslegung der Daten besser ist – eine einzelne auffällige Beobachtung genügt nie. Das Ergebnis ist eine begründete Schätzung, keine perfekte Strategie. |

## Änderungen in 0.3.0 (27.11.2026)

**Re-Raise-Modell (Arbeitspaket 5).** Gegen eigene Bets/Raises re-raist jeder Gegner mit dem stärksten Anteil r seiner aktuellen
Range (Quantilschwelle mit exakter Gleichstandsaufteilung je Stichprobe), sofern er einen vollständigen Mindest-Raise machen kann
und der Held nicht all-in ist; der erste Raiser in **Handlungsreihenfolge** erhöht auf das 3,2-Fache (Preflop gegen Open) bzw. 3-Fache.
Der Held antwortet einmal je Option über alle Re-Raise-Stichproben mit Fold oder Call (rangebasiert). Übrige Gegner: wer vor dem Raiser
gecallt hat, lässt den Call im Pot; gegen den Re-Raise geht weiter, wer all-in ist oder mindestens so stark ist wie die schwächste Hand
der Raise-Range des Raisers. Anteile r:

| Situation | Anteil r |
|---|---|
| Preflop gegen Open | 3-Bet-Anteil aller Hände (`threeBet`, Profil); nach eigenem Limp `limpRaise` |
| Preflop gegen 3-Bet | Eröffner: `fourBet` (Profilkennzahl `fourBetOpener`) seiner Range; Caller 0,03; kalte Spieler 0,015 aller Hände |
| Preflop gegen 4-Bet+ | letzter Raiser 0,15; frühere Raiser/Caller 0,03; kalt 0,005 |
| Postflop gegen eigene Bet | nach eigenem Check `checkRaise`, sonst `raiseVsBet` (Profil) |
| Postflop gegen eigenen Raise | wer auf der Straße schon gesetzt hat 0,06, sonst 0,02 |

Verteidigung gegen eigene 3-Bets/4-Bets ebenfalls nach Rolle (Eröffner `foldTo3Bet`, 3-Bettor `foldTo4Bet`, kalte Spieler 96 % bzw.
98,5 % Fold); in 0.2.0 verteidigten kalte Spieler mit ≈ 35 % aller Hände (Prüfbefund B-4). Alle festen Anteile sind Annahmen für die
Simulationsgegner, keine aus Daten geschätzten Werte.

**Fold-Kalibrierung (Arbeitspaket 4).** Schnittstelle `foldCalibration`; ein Kalibrator wird je Gegner nur angewandt, wenn er
validiert wurde, und nur für Gegner, deren Vorhersage tatsächlich angepasst ist (Profilparameter bzw. ML-Wert; sonst Basis-Kalibrator –
Prüfbefund B-1). Stand 0.3.0: nur „adaptiv mit ML“ übernommen ([Bericht](../KALIBRIERUNG_BERICHT_0.3.md)); Kandidat 0.3.1 mit
`base`/`adaptive`: `src/strategy/data/fold-calibration-0.3.1-kandidat.js` (nur Varianten `pai-031*`, Übernahme nach Regel T3).

**Robustheitsregeln (Arbeitspaket 6).** `v2` (0.2.0: Vorteil unter Mittel und beiden Grenzvarianten > Mindestschwelle und > 2 SE) und
`ctx` (Vorteil ~ Normal(g, σ) mit σ aus der größeren Abweichung zu den Grenzvarianten und der Monte-Carlo-Unsicherheit; Anpassung, wenn
P(Vorteil > 0) ≥ 0,6 bei stabilen, gut beobachteten Gegnern bzw. ≥ 0,85 bei wenigen Beobachtungen, Drift oder Verhaltensänderung nach
einer Pause, und mindestens eine Grenzvariante positiv ist – B-3). Standard nach den präregistrierten Regeln K6/K8:
`src/strategy/config.js`.

**Validierung:** präregistrierter Abschlusstest auf dem neuen Pool `test3` (8 Besetzungen, zwei nie verwendete Gegnerfamilien,
40 × 2.500 Hände je Variante) und Robustheitsstudie mit sechs Gegnerkategorien: [Strategie-Bericht 0.3.0](../STRATEGIE_BERICHT_0.3.md).

**Ergebnisse 0.3.0 (`test3`, 27.11.2026):** Standard nach den Regeln `pai-ctx-ml` (K6 und K8 „lohnt“): 111,0 BB/100 [91,5; 130,3];
gegen `tag` +64,7 [46,8; 82,6] (8/8 Besetzungen positiv), gegen 0.1.0 +74,9, **gegen 0.2.0 −21,4 [−37,8; −4,9] (schlechter)**.
Ohne ML schwach (`pai-robust` −14,6, `pai-base` −93,0 BB/100), weil die Fold-Wahrscheinlichkeit des Basismodells um ≈ 0,2 überschätzt
wird und der Basis-Kalibrator nicht übernommen war. Regel `ctx` besser als `v2` (+29,1 ohne, +21,1 mit ML) und ohne messbare Kosten
gegenüber ungeprüfter Anpassung. Re-Raise-Vorhersage kalibriert (0,105 / 0,110), „alle folden“ nicht (0,476 / 0,400). K1, K2 bestanden.
Nachträgliche Ursachenanalyse (nur `dev03`/`val03`) und Bestätigungslauf des Kandidaten 0.3.1 (Kalibratoren `base`/`adaptive`) auf dem
neuen Pool `test4`: [Strategie-Bericht 0.3.0](../STRATEGIE_BERICHT_0.3.md), Abschnitte 6 und 7; Präregistrierung
[STRATEGIE_VALIDIERUNG_0.3.1.md](../STRATEGIE_VALIDIERUNG_0.3.1.md).

**Bekannte Schwachstellen (Stand 0.3.0):** weiterhin keine Spielbaumsuche für spätere Straßen (nur Equity Realization), Re-Raise-Größen
fest, Antwort des Helden auf Re-Raises auf denselben Stichproben bestimmt wie der EV (leicht optimistisch), Klassengewichte gezielter
Muster gehen nicht in die Robustheitsprüfung ein, Kalibrierungsdaten nur aus gewählten Optionen; keine GTO-Lösung.

## Pflichtangaben (Stand 0.4.0, Arbeitspaket 14, 28.11.2026)

Zehn Pflichtpunkte nach Arbeitspaket 14 (geprüft mit `node tools/module-docs.js --check` und Test V4-U3). Testergebnisse nur aus tatsächlich ausgeführten Läufen: `npm test` vom 28.11.2026 (286 Tests, Zählung je Datei mit `tools/test-files-reporter.mjs`, `tests/results/unit-files.json`); ältere Läufe sind mit Datum und Ergebnisdatei genannt und in diesem Arbeitspaket nicht wiederholt. Prüftabelle aller Module: [README.md](README.md).

| Nr. | Punkt | Inhalt |
|---|---|---|
| P1 | Zweck | Für jede Entscheidung (alle Straßen, Heads-up und Mehrwege) alle legalen Alternativen über modellabhängige Erwartungswerte vergleichen – Basismodell und an den Gegner angepasstes Modell – und daraus eine robuste, begründete Empfehlung ableiten. Strategie-Konfiguration mit Standard und Rückfall ohne ML. **Kein GTO-Solver.** |
| P2 | Eingaben | Entscheidungssicht (eigene Karten, Board, öffentliche Aktionen, Stacks, Positionen, legale Aktionen; `fromTrainerDecision`/`fromSimView`), rohe PAI-Profile der Gegner (D/I), belastbare Schlussfolgerungen gezielter Muster (E), optional ML-Fold-Schätzung (F) und Fold-Kalibrator. Nie verdeckte Karten oder Empfehlungen des Trainer-Coaches. |
| P3 | Ausgaben | `{method:"model", action, best, options[…], adaptation, equity{value, se, method:"monte-carlo", samples}, potOdds, mdf, opponents, reaction, text, ms}`; über Modul H zusätzlich `result.config` {strategy, label, validated, fallback, mlModel, robustRule, reraise, features, calibration, targeted}. |
| P4 | Schnittstellen | `decide(view, ctx)` (`engine.js`, `ENGINE_VERSION`, `FEATURES_030`, `FEATURES_021`); `fromTrainerDecision`, `fromSimView` (`view.js`); `STANDARD`, `STANDARD_030`, `FALLBACK`, `FEATURES_040`, `configFor`, `mlMatches` (`config.js`); `calibratorFor`, `CALIBRATION_FILES` (`calibrators.js`), `makeCalibrator` (`calibration.js`); `createMlFold` (`ml-bridge.js`); `PaiAgent` (`agent.js`, Simulation). |
| P5 | Abhängigkeiten | Laut `node tools/deps.js` (28.11.2026): Basis (7), A (3), C (12), D/I (5), E (1: `TargetedTracker` im Simulationsspieler), F (3: `ml-bridge.js`); verwendet von H (`src/coach/compute.js`, `replay.js`). |
| P6 | Verfahren (method) | Empfehlungen tragen `method: "model"` (vereinfachtes Spielmodell, Text „keine gelöste GTO-Strategie“); die angezeigte Equity `method: "monte-carlo"` mit Standardfehler und Stichprobenzahl. |
| P7 | Grenzen | Vereinfachtes Spielmodell (spätere Straßen über Realisierungsfaktor, Aktionsabstraktion), Fold-Vorhersage gegen Simulator-Gegner nur teilweise kalibriert; 0.3.0 lag in `test3`/`test4` unter 0.2.0 (−21,4 bzw. −26,1 BB/100); Standard 0.4.0 ist bisher nur auf Entwicklungs- und Validierungsgruppen ausgewählt (Auswahlwerte, nach oben verzerrt). Ergebnisse nur gegen Simulator-Gegner; nur eigene Trainingsumgebungen. |
| P8 | Tests mit Ergebnis | `npm test` 28.11.2026: `strategy.test.js` 17/17, `review3-strategy.test.js` 10/10, `v03-strategy.test.js` 12/12, `v03-review.test.js` 13/13, `v04-review-b.test.js` 4/4, `v04-noml.test.js` 2/2 (Rückfall ohne ML), `bridge.test.js` 7/7 – alle bestanden. Präregistrierte Messläufe (nicht in diesem Arbeitspaket ausgeführt): `test3` und `test4` (`tests/results/v03/*/ergebnis.json`), Abschlusstest 0.4.0 `test5` noch nicht ausgewertet (Ansicht „Versionen“: 0.4.0 „ausstehend“). |
| P9 | Konfiguration | `src/strategy/config.js` (eingefroren vor `test5`): `STANDARD` = `pai-040` (Strategie 0.2.0 mit Relevanz-Sicht und gezielten Mustern, Regel `v2`, kein Re-Raise-Modell, kein Kalibrator, ML `ensemble-v8` aus `models/ref-0.2.0` mit Prüfsumme), `FALLBACK` = `pai-040-noml` (dieselbe Strategie ohne ML), `STANDARD_030` als Referenz, `configFor`, `mlMatches`; Kalibratoren in `src/strategy/data/`; Engine-Merkmale `FEATURES_*`; im Coach zusätzlich Modus und Stichprobenzahl (Modul H). |
| P10 | Offene Punkte | Ergebnis des präregistrierten Abschlusstests `test5` (H1 Nichtunterlegenheit gegenüber 0.2.0, H2 Rückfall besser als der Referenz-Bot; `docs/STRATEGIE_VALIDIERUNG_0.4.md`) steht aus – Freigabe erst danach. |
