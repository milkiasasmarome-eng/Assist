# Qualitätsbewertung

Stand 28.11.2026, Version 0.4.0 (Entwicklungsfassung `0.4.0-dev`, Strategie `pai-040`). Grundlage sind ausschließlich ausgeführte
Tests und Prüfungen: [Testprotokoll](TESTPROTOKOLL.md), [Strategie-Bericht 0.4.0](STRATEGIE_BERICHT_0.4.md),
[Ursachenanalyse](STRATEGIE_ANALYSE_0.4.md), [Wiederaufbau](STRATEGIE_WIEDERAUFBAU_0.4.md), [ML-Bericht](ML_BERICHT_0.4.md),
[Gedächtnisbericht](GEDAECHTNIS_BERICHT_0.4.md), [Datenbankbericht](DATENBANK_BERICHT_0.4.md),
[Integrationsbericht](INTEGRATION_BERICHT_0.4.md), [Modul B](../tests/results/vision/REPORT.md) sowie fünf unabhängige Prüfberichte
(A Mathematik/Statistik, B Strategie-Engine, C ML/Leckage, D Gedächtnis/Datenbank, E Oberfläche/Vision/Integration). Nicht geprüfte
Teile erhalten keine Punkte. Die Matrix ist **gegenüber 0.2.0 und 0.3.0 unverändert** (Vorgabe §18).

## 1. Ergebnis in einem Satz

Nach der unveränderten Matrix erreicht 0.4.0 **≈ 8,3 von 10** (0.3.0: ≈ 8,0; 0.2.0: ≈ 7,5). Das Zwischenziel 9,0 ist **nicht
erreicht**. Der strategische Rückschritt von 0.3.0 ist behoben – 0.4.0 spielt auf einer neuen, unberührten Gruppe **Hand für Hand wie
0.2.0** –, eine Verbesserung gegenüber 0.2.0 ist aber nicht gezeigt, und der Abschlusstest ist am harten Kriterium H0a gescheitert
(2 ungültige Entscheidungen in 295.659, Fehler schon in 0.2.0). Kritische Fehler sind keine offen; **keine Freigabeempfehlung**.

## 2. Matrix (unverändert seit 0.2.0)

Mathematik 15 %, Strategie 20 %, Gegnergedächtnis 10 %, Mustererkennung 10 %, Machine Learning 10 %, visuelle Offline-Forschung 10 %,
Coach und Oberfläche 10 %, Datenbank und Sicherheit 5 %, Performance 5 %, Qualitätssicherung und Dokumentation 5 %. Jede Kategorie
0–10 Punkte: Anteil der Anforderungen, die implementiert **und** durch ausgeführte Tests belegt sind, abzüglich offener Befunde.
Begründete Einschätzungen, keine Messung.

## 3. Bewertung 0.4.0

| Kategorie | Gewicht | 0.3.0 | 0.4.0 | Begründung (Belege) |
|---|---|---|---|---|
| Mathematik | 15 % | 9,0 | 9,0 | Referenzabgleich 7/7; neue Statistik (einseitiger t-Test mit entartetem Fall, Holm-Intervalle, Trennschärfe mit nichtzentraler t-Verteilung) gegen scipy geprüft; Prüfbefunde A1–A9 behoben (u. a. Abbruch bei SD 0, Merkmalszerlegung, t-Quantil an den Rändern). |
| Strategie | 20 % | 6,5 | 7,0 | Ursache des Rückschritts nachgewiesen (Re-Raise-Modell −53,2, auch innerhalb 0.3.0 +31,8 beim Entfernen; exakte Gleichstände −25,9). Wiederaufbau nach vorab festgelegten Regeln; test5: H1 entartet belegt (identisch mit 0.2.0), H2 belegt (Rückfall +49,4 gegen Referenz-Bot), H3 +22,8 gegen 0.3.0. Dagegen: keine Verbesserung gegenüber 0.2.0, **H0a nicht bestanden**, Fold-Überschätzung 0,43 gegen 0,35, Regel 3 nicht vollständig präregistriert (L-64). Nur Simulator-Gegner, keine GTO-Lösung. |
| Gegnergedächtnis | 10 % | 9,0 | 9,0 | 13/13 Szenarien mit Speicherformat 3; 9 Datenbankfehler behoben (u. a. Profile nach Neustart, Mehrinstanz-Zwischenspeicher), Prüfbefunde D (oracle über Rohform-Sicherung, Klarnamen in Zusatzfeldern, Pflichtsicherung vor Migration) behoben. Offen: 1 Mio. Hände mit Format 3, Profilabruf 11,7 ms > 5 ms (unter Last). |
| Mustererkennung | 10 % | 8,5 | 8,5 | Teststärkestudie 350/350 Läufe, P1–P7 bestanden, exakte Rechnung bestätigt; Beleglage mit „unzureichende Daten“ und „widersprüchlich“. Dagegen: veraltete Schlussfolgerung nach Musterende (0/16 „verändert“ in 12.000 Händen), seltene Muster unter p ≈ 0,4 kaum erkennbar. |
| Machine Learning | 10 % | 8,5 | 8,5 | Neue unberührte Gruppe `fresh04`, Kalibrierung, Merkmalswichtigkeit, fehlende Daten; Kompatibilitätsprüfung beim Laden; Coach baut ML-Profile aus gespeicherten Händen (vorher nach jedem Neuladen leer). Dagegen: Modellwahl nur knapp und mit nachträglich ausgelegter Regel; Prognose und Nutzung in der Engine messen verschiedene Größen. |
| Visuelle Offline-Forschung | 10 % | 7,0 | 8,0 | 37/37 Kriterien auf neuen, vorab festgelegten Splits (Pot richtig 0,977; 0 falsch akzeptierte Pots), K8/K19 behoben ohne Grenzen zu senken. Dagegen: fremde Schriften überwiegend Enthaltung (54 %), K24 nur mit 0/198 (obere Grenze über 0,5 %), keine echten Windows-/macOS-Aufnahmen. |
| Coach und Oberfläche | 10 % | 7,5 | 8,0 | Anzeige der tatsächlich verwendeten Konfiguration (B4, C M-4), validierter Rückfall sichtbar, Nachbewertung ändert Empfehlung nicht mehr (E H-1), Worker ohne Wettlauf (E M-1); E2E 60/60, axe 54 Prüfungen ohne Verstoß, Integration 15/15 und 14 + 4 n. a. Offen: Hör- und Screenreader-Test, 915 Elemente Kontrast manuell. |
| Datenbank und Sicherheit | 5 % | 8,5 | 8,5 | Abbruchversuche 33/33 (SIGKILL), atomare Sicherungen, Migration nur mit Sicherung, `.gitignore` für Nebendateien. Dagegen: 1-Mio.-Lauf offen, Teil der Abbruchversuche mit Code vor DB-Fix 9. |
| Performance | 5 % | 8,5 | 8,0 | Entscheidung p95 ≤ 44 ms (test5, zwei Prozesse auf zwei Kernen); Import 16 % weniger CPU. Dagegen: Profilabruf bei 100.000 Händen 11,7 ms (Kriterium 5 ms verfehlt, unter Last), Speicher beim Import ≈ 2,7 GB. |
| Qualitätssicherung und Doku | 5 % | 9,0 | 9,5 | Fünf unabhängige Prüfungen vor bzw. getrennt von der Abschlussmessung (L-54 beachtet), Regressionstests für jeden bestätigten Befund, Präregistrierung mit nachgerechneter Trennschärfe, eingefrorener Arbeitsbaum, Tischblöcke, Reproduktion 20/20 Hand für Hand; CI grün. Dagegen: Regel 3 unvollständig präregistriert. |
| **Gewichtet** | 100 % | **≈ 8,0** | **≈ 8,3** | 0,15·9 + 0,20·7 + 0,10·9 + 0,10·8,5 + 0,10·8,5 + 0,10·8 + 0,10·8 + 0,05·8,5 + 0,05·8 + 0,05·9,5 = 8,25 |

## 4. Zielerreichung

| Ziel | Stand |
|---|---|
| Zwischenziel ≥ 9,0 | **nicht erreicht** (≈ 8,3); größter Abstand in Strategie (7,0) |
| Nichtunterlegenheit gegenüber 0.2.0 auf neuer Gruppe | **erreicht** (H1, entartet: identisch) |
| validierter Rückfall ohne ML | **erreicht** (H2; tatsächlich verwendet, V4-N1/N2) |
| keine kritischen Fehler, harte Kriterien | **nicht erreicht**: H0a (2 ungültige Entscheidungen) |
| Matrix unverändert | eingehalten |
| Langfristig ≥ 9,5 | nicht erreicht |

Eine hohe Gesamtpunktzahl verdeckt hier nichts: Die Strategie ist nur wieder auf dem Stand von 0.2.0, nicht besser.

## 5. Weg zu 9,5

Strategie (20 %): Fehler der Stichprobenziehung beheben (H0a), Fold-Überschätzung in der Engine aufklären, Verbesserungen gegenüber
0.2.0 einzeln Ende-zu-Ende nachweisen (z. B. die beschreibend starke Variante ohne Robustheitsprüfung unter falschen Annahmen prüfen),
neue unberührte Gruppe. Coach (10 %): Hör- und Screenreader-Test durch den Nutzer. Vision (10 %): echte Aufnahmen der eigenen
Oberfläche unter Windows/macOS. Gedächtnis/Muster: Erkennen des Musterendes. Eine 9,5 bleibt mit vereinfachten Modellen gegen
synthetische Gegner nur eingeschränkt aussagekräftig.
