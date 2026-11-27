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
