# Modul E – Pattern Recognition

| Nr. | Punkt | Inhalt |
|---|---|---|
| 1 | Bezeichnung, ID | Pattern Recognition, `PAI-E`, Version 0.1.0 |
| 2 | Aufgabenbereich | Muster finden, die nicht vorher als Regel programmiert wurden; Hypothesen mit Beleglage führen und auf neuen Daten prüfen; Strategiewechsel erkennen; Selection Bias kennzeichnen. |
| 3 | Implementierte Funktionen | `mine` (Aktion im Kontext, aufgedeckte Stärke je Preflop-Linie), `fisherExact`, `strengthBucket`, `situationOf`; `createHypothesis`, `evaluateHypothesis`, `hypothesisFromFinding`; `outcomeSequences`, `detectChanges`, `changeThreshold`. |
| 4 | Eingabedaten | Rohdaten-Hände eines Spielers (chronologisch) aus dem Gedächtnis. |
| 5 | Ausgabedaten | Funde mit Beschreibung, k/m, Rate, Vergleichsrate, p, q (BH); Hypothesen mit Formation (bis Entstehung), Holdout (danach), unbekannten Fällen, Anteil bekannter Fälle, Selection-Bias-Hinweis, Status (offen, gestützt, unklar, widerlegt, verändert) und Historie; Bruchpunkte mit Raten vorher/nachher und Zeitpunkt. |
| 6 | Algorithmen | Situation = Straße × offener Einsatz × erlaubte Aktionen; Kontexte = jedes Merkmal (Position, Stack, Gegnerzahl, PFA, Position zum Gegner, Board-Nässe, Farbstruktur, Limper) und jedes Merkmalspaar; Vergleich innerhalb gegen außerhalb des Kontexts mit exaktem Fisher-Test; Benjamini-Hochberg über ALLE durchgeführten Tests, Mindest-Effekt 0,10 erst danach; Bernoulli-GLR mit Mindestabschnitt 30. |
| 7 | Mathematische Grundlagen | Hypergeometrische Verteilung; FDR-Kontrolle; Wilson-Intervalle für Formation/Holdout; Status „verändert" bei nicht überlappenden Intervallen; Schwelle 2·LLR > 12 + 2·ln(n/100) (begrenzt 12–19), aus Simulation unter der Nullhypothese (99,5-%-Quantil ≈ 10–19 je n und p). |
| 8 | Abhängigkeiten | `src/memory/extract.js`, `src/math/statistics.js`, `src/math/ranges.js`. |
| 9 | Technologien | JavaScript. |
| 10 | Leistungsfähigkeit | Mustersuche ≈ 1 s je Spieler mit 20.000 Händen und ≈ 5.800 Tests (gemessen: 48 Spieler in 66 s einschließlich Simulation von 160.000 Händen). |
| 11 | Bekannte Schwachstellen | Funde sind Korrelationen; Stärkeklassen nur über aufgedeckte Hände (Selection Bias wird angezeigt, nicht korrigiert); Wechselerkennung findet den stärksten einzelnen Bruch, nicht mehrere; Fehlalarmrate bei stationären Spielern im Test 1 von 20. |
| 12 | Nutzungsgrenzen | Ergebnisse sind statistische Aussagen über simulierte oder berechtigte Profile; keine automatische Entscheidung allein aus einer Häufigkeit. |
| 13 | Fehlerbehandlung | Zu kleine Stichproben werden nicht getestet (Mindestunterstützung 20 je Seite); unbekannte Hypothesenarten ⇒ Ausnahme. |
| 14 | Datenschutz | Arbeitet nur auf vorhandenen Profilen; Löschung eines Spielers entfernt seine Hypothesen. |
| 15 | Erweiterungen | Mehrfach-Bruchpunkte (PELT), sequenzbasierte Modelle (Modul F), Korrektur des Selection Bias über Showdown-Wahrscheinlichkeiten. |
| 16 | Automatisierte Tests | `tests/unit/patterns.test.js` (4 Tests), `tests/long.js E3 E4`. |
| 17 | Erreichte Ergebnisse | E1 ✅ alle acht Schritte; E2 ✅ 80 Fälle als unbekannt gekennzeichnet; E3 ✅ 20/20 Wechsler erkannt, 1/20 Fehlalarm; E4 ✅ 24/24 eingebaute Muster gefunden, 0/24 Zufallsspieler mit Fehlfund (nach Korrektur der BH-Familie, siehe Lernprotokoll L-07; erster Lauf 9/12 bzw. 6/12); E5 ✅. |
| 18 | Version | 0.1.0 |
| 19 | Quellcode | `src/patterns/miner.js`, `hypotheses.js`, `change.js` |
| 20 | Für Nichtprogrammierer | Dieses Modul sucht selbstständig nach Auffälligkeiten, etwa „dieser Gegner setzt auf Flops mit drei Karten einer Farbe nie". Weil man bei sehr vielen Vergleichen immer zufällige Treffer findet, wird streng korrigiert. Eine gefundene Vermutung gilt erst als gestützt, wenn sie sich mit NEUEN Händen bestätigt. Ändert ein Gegner seine Spielweise, wird das erkannt, ohne alte Beobachtungen zu löschen. |
