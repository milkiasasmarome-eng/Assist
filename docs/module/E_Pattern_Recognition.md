# Modul E – Pattern Recognition

| Nr. | Punkt | Inhalt |
|---|---|---|
| 1 | Bezeichnung, ID | Pattern Recognition, `PAI-E`, Version 0.1.0 |
| 2 | Aufgabenbereich | Muster finden, die nicht vorher als Regel programmiert wurden; Hypothesen mit Beleglage führen und auf neuen Daten prüfen; Strategiewechsel erkennen; Selection Bias kennzeichnen. |
| 3 | Implementierte Funktionen | `mine` (Aktion im Kontext, aufgedeckte Stärke je Preflop-Linie), `fisherExact`, `strengthBucket`, `situationOf`; `createHypothesis`, `evaluateHypothesis`, `hypothesisFromFinding`; `outcomeSequences`, `detectChanges`, `changeThreshold`. |
| 4 | Eingabedaten | Rohdaten-Hände eines Spielers (chronologisch) aus dem Gedächtnis. |
| 5 | Ausgabedaten | Funde mit Beschreibung, k/m, Rate, Vergleichsrate, p, q (BH); Hypothesen mit Formation (bis Entstehung), Holdout (danach), unbekannten Fällen, Anteil bekannter Fälle, Selection-Bias-Hinweis, Status (offen, gestützt, unklar, widerlegt, verändert) und Historie; Bruchpunkte mit Raten vorher/nachher und Zeitpunkt. |
| 6 | Algorithmen | Situation = Straße × offener Einsatz × erlaubte Aktionen; Kontexte = jedes Merkmal (Position, Stack, Gegnerzahl, PFA, Position zum Gegner, Board-Nässe, Farbstruktur, Limper) und jedes Merkmalspaar; Vergleich innerhalb gegen außerhalb des Kontexts mit exaktem Fisher-Test; Benjamini-Hochberg über ALLE durchgeführten Tests, Mindest-Effekt 0,10 erst danach; Bernoulli-GLR mit Mindestabschnitt 30. |
| 7 | Mathematische Grundlagen | Hypergeometrische Verteilung; FDR-Kontrolle; Hypothesen: Entscheidung genau einmal nach vorab festgelegtem Holdout-Umfang (Standard 30 je Gruppe), einseitiger exakter Fisher-Test Kontext gegen Rest im Holdout bzw. exakter Binomialtest gegen einen vorab festgelegten Wert, α = 0,025; Status „verändert" über Bruchpunkt der bekannten Fälle. Wechselerkennung: eine Beobachtung je Hand, Schwelle 2·LLR > 18 + 1,5·ln(n/100) (begrenzt 16–21,5) = 99,9-%-Quantil unter der Nullhypothese (`tools/calibrate-change.js`), damit ≈ 1 % Fehlalarme über 9 Kennzahlen. |
| 8 | Abhängigkeiten | `src/memory/extract.js`, `src/math/statistics.js`, `src/math/ranges.js`. |
| 9 | Technologien | JavaScript. |
| 10 | Leistungsfähigkeit | Mustersuche ≈ 1 s je Spieler mit 20.000 Händen und ≈ 5.800 Tests (gemessen: 48 Spieler in 66 s einschließlich Simulation von 160.000 Händen). |
| 11 | Bekannte Schwachstellen | Funde sind Korrelationen; Stärkeklassen nur über aufgedeckte Hände (Selection Bias wird angezeigt, nicht korrigiert); Wechselerkennung findet den stärksten einzelnen Bruch, nicht mehrere; „verändert" bei Hypothesen ist ein Überwachungssignal (≈ 0,1 % Fehlalarm je Prüfung, bei vielen Prüfungen kumulierend); Fehlfundrate der Mustersuche auf Zufallsspielern 2/84 (2,4 %, Intervall 0,7–8,3 %) – mit α = 5 % vereinbar, aber nicht mit 95 % Sicherheit unter 5 % belegt. |
| 12 | Nutzungsgrenzen | Ergebnisse sind statistische Aussagen über simulierte oder berechtigte Profile; keine automatische Entscheidung allein aus einer Häufigkeit. |
| 13 | Fehlerbehandlung | Zu kleine Stichproben werden nicht getestet (Mindestunterstützung 20 je Seite); unbekannte Hypothesenarten ⇒ Ausnahme. |
| 14 | Datenschutz | Arbeitet nur auf vorhandenen Profilen; Löschung eines Spielers entfernt seine Hypothesen. |
| 15 | Erweiterungen | Mehrfach-Bruchpunkte (PELT), sequenzbasierte Modelle (Modul F), Korrektur des Selection Bias über Showdown-Wahrscheinlichkeiten. |
| 16 | Automatisierte Tests | `tests/unit/patterns.test.js` (4 Tests), `tests/long.js E3 E4`. |
| 17 | Erreichte Ergebnisse | Siehe [Testprotokoll](../TESTPROTOKOLL.md): E1 alle acht Schritte; E2 80 Fälle als unbekannt gekennzeichnet; E3 (verschärft, 200 stationäre Spieler); E4 (84 Muster-, 84 Zufallsspieler); E5; E6 Nullsimulation der Hypothesenprüfung. Verlauf: erster E4-Lauf 9/12 bzw. 6/12 (L-07), erster E3-Lauf 13 % Fehlalarme bei 60 Spielern (L-12), Hypothesenprüfung vor Korrektur 13–85 % Fehlbestätigungen (L-13). |
| 18 | Version | 0.3.0 (Entwicklungsfassung) |
| 19 | Quellcode | `src/patterns/miner.js`, `hypotheses.js`, `change.js` |
| 20 | Für Nichtprogrammierer | Dieses Modul sucht selbstständig nach Auffälligkeiten, etwa „dieser Gegner setzt auf Flops mit drei Karten einer Farbe nie". Weil man bei sehr vielen Vergleichen immer zufällige Treffer findet, wird streng korrigiert. Eine gefundene Vermutung gilt erst als gestützt, wenn sie sich mit NEUEN Händen bestätigt. Ändert ein Gegner seine Spielweise, wird das erkannt, ohne alte Beobachtungen zu löschen. |

## Änderungen in 0.2.0 (27.11.2026)

Neu: Hypothesen-Entscheidung über zeitlich ausgerichtete Fenster (beide Gruppen im selben Zeitraum) mit einseitigem exaktem Test (P2-M2); unter Drift ≤ 1,0 % „gestützt“ (Prüfskript der 2. Prüfung, 400 Läufe je Szenario). Erweitertes Limp-Szenario S8: Muster „Limp ⇒ Premium“ in 3.000 Formationshänden **nicht** gefunden (Kriterium nicht bestanden), Selektionsverzerrung wird ausgewiesen (S9).

## Änderungen in 0.3.0 (27.11.2026)

**Gezielte Muster (Szenario S8, `src/patterns/targeted.js`)** – für seltene, vorab benannte Muster, die die allgemeine Mustersuche
wegen Mehrfachtests und Auswahlverzerrung nicht findet (L-25):

| Schritt | Umsetzung |
|---|---|
| Familie | vorab festgelegt, K = 2: `limpPremium` (Premium-Hand im ungeöffneten Pot gelimpt/gecheckt statt erhöht, π0 = 0,15), `flatPremium` (gegen genau einen Raise gecallt statt 3-Bet, π0 = 0,35); Premium = AA, KK, QQ, AKs, AKo |
| Gelegenheit | erste freiwillige Preflop-Aktion mit Raise-Recht (Regel-Engine; erzwungene All-in-Calls zählen nicht, A-4); Folds zählen nicht |
| Trennung der Belege | Beobachtungen (Gelegenheiten), bestätigte Showdowns (Premium, aufgedeckt), unbekannte Karten (zählen nie als Beleg), Hypothesen, belastbare Schlussfolgerungen |
| Auswahlverzerrung | passive Linien kommen häufiger zum Showdown; Nullgrenze verschoben mit ρmax aus Entwicklungsdaten (π0' = π0ρmax/(π0ρmax + 1 − π0)); Schätzung je Klasse mit ρ̂ korrigiert |
| Mehrfachtests und fortlaufende Prüfung | E-Werte (Mischung über (p0, 1]), gültig nach jeder Hand (Ville); Hypothese ab E ≥ 10 in den Formationsdaten, belastbar nur aus **späteren** Fällen ab E ≥ K/α = 40; danach Überwachung („verändert“) |
| Wirkung | nur belastbare Schlussfolgerungen gehen als Klassen­gewichte in das Range-Modell (Test V3-T4) |
| Oberfläche | Beleglage je Muster, inkrementell aus den Rohdaten fortgeschrieben (`targetedIncremental`, C-6; Test V3-C6) |

Ergebnisse (Gedächtnisszenarien, [Kriterien](../GEDAECHTNIS_KRITERIEN_0.3.md), `tests/results/memory-scenarios.json`): siehe
[Testprotokoll](../TESTPROTOKOLL.md). Fehlerkontrolle unabhängig geprüft (Prüfer A: Simulation an der Grenze, belastbar 0,07 % bzw. 0,14 %,
Schranke 2,5 %).

**Bekannte Grenzen (Prüfrunde 0.3.0):** `flatPremium` hat praktisch keine Trennschärfe (erkennbar erst ab p ≈ 0,53 bei ρ̂; M-3).
„verändert“ bedeutet, dass der beobachtete Anteil unter die verschobene Grenze fällt – nicht, dass p < π0 (M-2). Die Annahme ρ ≤ ρmax
stützt sich auf die Postflop-Logik des Simulators; Fallensteller, die nach dem Limp bis zum Showdown durchchecken, hätten ein höheres ρ.
Die Range-Linie „check“ (BB) übernimmt `limpPremium` nicht, obwohl BB-Checks als Beleg zählen.

## Änderungen in 0.4.0 (28.11.2026, Arbeitspaket 7)

**„Nicht vorhanden“ vs. „zu wenig Daten“ (rein berichtend):** `targeted.js` ergänzt je Muster `evidence`/`evidenceState` mit den
Angaben vorhanden · ausgeschlossen · verändert · unzureichende Daten. „Ausgeschlossen“ = gespiegelter E-Wert auf allen bekannten
Premium-Fällen ≥ K/α = 40 gegen die Relevanzgrenze π0 (Auswahl am Showdown über ρmin = min(1, kleinste untere Kalibriergrenze));
zeitgleichmäßig gültige obere Grenze der Rate; falsche Ausschlüsse ≤ 2,5 % je Muster. Status, E-Werte, Schwellen und
`conclusions()` sind unverändert (eingefrorene Kopie 0.3.0, Fingerabdrücke, Vergleich nach jeder Hand in 414 Strömen).
Teststärke, Fehlerraten, Erkennungszeit, Aufdeckregeln, Wechsel und Pausen: [Gedächtnisbericht 0.4](../GEDAECHTNIS_BERICHT_0.4.md)
(exakte Rechnung per dynamischer Programmierung, Simulation mit reduziertem Umfang). Wichtigste neue Schwachstelle: Formation und
Überwachung werten alle Fälle seit Beginn bzw. seit der Schlussfolgerung und reagieren auf Wechsel träge.

## Pflichtangaben (Stand 0.4.0, Arbeitspaket 14, 28.11.2026)

Zehn Pflichtpunkte nach Arbeitspaket 14 (geprüft mit `node tools/module-docs.js --check` und Test V4-U3). Testergebnisse nur aus tatsächlich ausgeführten Läufen: `npm test` vom 28.11.2026 (286 Tests, Zählung je Datei mit `tools/test-files-reporter.mjs`, `tests/results/unit-files.json`); ältere Läufe sind mit Datum und Ergebnisdatei genannt und in diesem Arbeitspaket nicht wiederholt. Prüftabelle aller Module: [README.md](README.md).

| Nr. | Punkt | Inhalt |
|---|---|---|
| P1 | Zweck | Muster finden, die nicht vorher als Regel programmiert wurden; Hypothesen mit Beleglage führen und nur auf späteren Daten prüfen; gezielte Muster (Premium-Limp, Premium-Flat) mit E-Werten bis zur belastbaren Schlussfolgerung; Strategiewechsel (Bruchpunkte) erkennen; Auswahlverzerrung am Showdown kennzeichnen bzw. korrigieren. |
| P2 | Eingaben | Rohdaten-Hände eines Spielers in zeitlicher Reihenfolge (öffentliche Sicht ohne `oracle`) aus dem Gedächtnis (D/I); Auswahlkalibrierung `src/patterns/data/selection.js`. |
| P3 | Ausgaben | Funde (k/m, Raten, p, q nach BH); Hypothesen mit Formation, Prüfdaten, Status (offen, gestützt, unklar, widerlegt, verändert); gezielte Muster mit Status (beobachtet → Hypothese → belastbar → verändert), Schlussfolgerungen für G (`conclusions`) und – rein berichtend seit 0.4.0 – Beleglage `evidence` (vorhanden · ausgeschlossen · verändert · unzureichende Daten · widersprüchlich) mit oberer Grenze, Fällen seit der Schlussfolgerung (`sinceConclusion`) und letztem bestätigenden Fall (`lastConfirmingAt`); Bruchpunkte mit Raten vorher/nachher. |
| P4 | Schnittstellen | `mine`, `fisherExact`, `situationOf` (`miner.js`); `createHypothesis`, `evaluateHypothesis` (`hypotheses.js`); `outcomeSequences`, `detectChanges`, `changeThreshold` (`change.js`); `TargetedTracker` (`observe`, `report`, `evidence`, `evidenceState`, `conclusions`), `targetedFor`, `targetedIncremental`, `EVIDENCE_LABEL` (`targeted.js`). Oberfläche: „Gegnergedächtnis“ → „Hypothesenstatus“ und „Gezielte Muster (Beleglage)“. |
| P5 | Abhängigkeiten | Laut `node tools/deps.js` (28.11.2026): Basis (1), A (1: `walk`), C (5), D/I (3); verwendet von F (`situationOf`), G (`TargetedTracker` im Simulationsspieler) und der Oberfläche. |
| P6 | Verfahren (method) | Statistische Tests mit exakten Verteilungen (Fisher, Binomial, Bernoulli-E-Werte; Benjamini-Hochberg); die Schätzungen der gezielten Muster sind selektionskorrigierte Modellschätzungen (`model`-Charakter, in der Oberfläche „geschätzt“); kein eigenes `method`-Feld in den Berichten – sie enthalten Zählwerte, E-Werte und Schwellen. |
| P7 | Grenzen | Funde sind Korrelationen, kein Kausalnachweis; Stärke nur über aufgedeckte Hände; Formation und Überwachung werten alle Fälle seit Beginn bzw. seit der Schlussfolgerung und reagieren träge auf Wechsel; Wechselerkennung findet den stärksten einzelnen Bruch; „widersprüchlich“ (belastbar und zugleich ausgeschlossen) wird nur berichtet, die Strategie nutzt weiter den Status. |
| P8 | Tests mit Ergebnis | `npm test` 28.11.2026: `patterns.test.js` 5/5, `v03-memory.test.js` 13/13 (V3-T1…T4 gezielte Muster), `v03-review-c.test.js` 8/8 (V3-C6 inkrementell = vollständig), `v04-memory.test.js` 9/9 (Fingerabdrücke 0.3.0, Ausschluss, exakte Fehlergrenzen), `v04-review-a.test.js` 8/8 (V4-A9), `v04-oberflaeche.test.js` V4-U5 (Fälle seit der Schlussfolgerung, letzter bestätigender Fall) – alle bestanden. Langläufer E3, E4, E6 zuletzt 27.11.2026 bestanden (`tests/results/long.json`), hier nicht erneut ausgeführt. |
| P9 | Konfiguration | `MINER_DEFAULTS` (Mindestunterstützung 20, Mindestunterschied 0,10, FDR 0,05), `HYP_DEFAULTS` (Prüfumfang 30, α = 0,025), `CHANGE_DEFAULTS` (Mindestabschnitt 30, Mindesteffekt 0,08), `TARGETED_CFG` (α = 0,05, Vorprüfung 0,1, Schrumpfung 4), `FAMILY` (Relevanzgrenzen π0 0,15 / 0,35), `EXCLUSION` (ρmin). |
| P10 | Offene Punkte | Schnellere Reaktion der gezielten Muster auf Wechsel; Mehrfach-Bruchpunkte; das Modul wird in 0.4.0 parallel bearbeitet (Zweig `agent/gedaechtnis`) – nach dem Zusammenführen Pflichtpunkte und Zahlen erneut abgleichen. |
