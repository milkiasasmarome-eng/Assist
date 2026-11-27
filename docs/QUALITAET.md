# Qualitätsbewertung

Stand 27.11.2026, Version 0.2.0 (Entwicklungsfassung, Engine `pai-g-0.2.1`). Grundlage sind ausschließlich ausgeführte Tests
([Testprotokoll](TESTPROTOKOLL.md), [Strategie-Bericht](STRATEGIE_BERICHT.md)) und drei unabhängige Prüfungen
([2. Prüfung](AUDIT2.md), [Prüfrunde 3](PRUEFRUNDE3.md)). Nicht implementierte oder nicht ausreichend geprüfte Teile erhalten
keine Punkte.

## 1. Ergebnis in einem Satz

Nach der neuen Qualitätsmatrix erreicht 0.2.0 **≈ 7,5 von 10** (0.1.0 nach derselben Matrix ≈ 4,4; vor dem Lauf R2c ≈ 7,3). Das Ziel 9,5 ist nicht
erreicht. Kritische Fehler sind keine bekannt; alle hohen Befunde der Prüfungen sind mit Regressionstests behoben.
**Keine Freigabe** – sie setzt den Abnahmetest und die ausdrückliche Zustimmung des Nutzers voraus.

## 2. Änderung der Matrix (dokumentiert)

| | |
|---|---|
| Datum | 27.11.2026 |
| Grund | Vorgabe des Entwicklungsauftrags PAI 0.2.0 (neue Gewichte, Strategie höher gewichtet, Bildschirmfreigabe ersetzt durch visuelle Offline-Forschung, Coach und Oberfläche zusammen) |
| Alte Matrix | Master-Prompt: Bildschirmfreigabe/visuelle Erkennung 15, Situationsrekonstruktion 10, Mathematik 15, Gedächtnis 15, Muster 10, adaptive Strategie 10, ML 5, Performance 5, Datenbank 5, Oberfläche/Sprache 5, Qualitätssicherung 5 |
| Neue Matrix | Mathematik 15, Strategie 20, Gedächtnis 10, Muster 10, ML 10, visuelle Offline-Forschung 10, Coach und Oberfläche 10, Datenbank und Sicherheit 5, Performance 5, Qualitätssicherung und Doku 5 |

Alte und neue Werte werden getrennt berichtet (Abschnitt 4).

## 3. Neue Matrix – Bewertung 0.2.0

Jede Kategorie erhält 0–10 Punkte: Anteil der Anforderungen, die implementiert **und** durch ausgeführte Tests bzw. Prüfungen
belegt sind, abzüglich offener Befunde. Die Punkte sind begründete Einschätzungen, keine Messung; deshalb einzeln begründet.

| Kategorie | Gewicht | Punkte | Begründung (Belege) |
|---|---|---|---|
| Mathematik | 15 % | 9,0 | Bewertung, Equity, Statistik gegen eval7/phevaluator/treys/scipy; EQ169 gegen eval7 (≤ 1,97 Prozentpunkte, Prüfrunde 3); `fisherOneSided` gegen scipy (≤ 2,9e-12); Auszahlungsprüfung gegen Brute-Force-Orakel. Offen: `betaQuantile`-Ränder, Monte Carlo bei 4 × AK, MC mit Zeitgrenze nicht reproduzierbar. |
| Strategie | 20 % | 7,0 | Engine für alle Straßen, Mehrwege, Stacktiefen, Side Pots; maßgeblicher Lauf R2c (Pool `test2`, 100.000 Hände je Variante, rund 591.000 Entscheidungen der vier Varianten von 0.2.1): keine ungültige Entscheidung (K1), p95 ≤ 54 ms unter Last (K2), besser als der Referenzbot (K3: +56,7 BB/100 [43,2; 70,3]), Anpassungsschicht nützlich (K4: +28,5 [21,5; 35,5]), besser als 0.1.0 (K7: +60,4 [46,8; 74,0]). Dagegen: Die Robustheitsregel kostet gegenüber ungeprüfter Anpassung (K5: −11,4 [−22,2; −0,6]); Fold-Vorhersage nicht kalibriert (K8: 0,44 vorhergesagt, 0,36 beobachtet). Vereinfachtes Modell (keine Gegner-Re-Raises), Basiswerte nahe am Simulator, nur Simulator-Gegner. Drei hohe Rechenfehler erst durch Prüfrunde 3 gefunden und behoben. |
| Gegnergedächtnis | 10 % | 8,0 | Alle Pflichtfelder, Sichten, Wiedererkennung, Neustart, Nebenläufigkeit über Tabs/Prozesse (Tests); Szenarien 7/9 (S7, S8 nicht bestanden); Skalierung 30.000, 100.000 und 1.000.000 Hände (0.2.0; bei 1 Mio. nur Prüfsummen und Gültigkeit geprüft, nicht die Neuberechnung aller Profile). |
| Mustererkennung | 10 % | 7,5 | Hypothesen mit zeitlich ausgerichtetem Holdout, Drift-Nullsimulation ≤ 1 % bzw. 2,5–4,3 % (Prüfer); Wechselerkennung kalibriert; seltene Muster (Premium-Limp) in 3.000 Händen nicht gefunden; Selection Bias nur ausgewiesen, nicht korrigiert. |
| Machine Learning | 10 % | 7,5 | Acht Modellfamilien, vorab festgelegte Kriterien, Register mit Rücksetzung, reproduzierbar, keine Leckage (Prüfer); scikit-learn-Abgleich in CI; strategischer Nutzen in R2c belegt (K6: +20,1 BB/100 [12,8; 27,4]), deshalb im Coach Standard (abschaltbar). Schwächen: Toleranz für unbekannte Strategien schwach, Ensemble dort nicht besser als Bayes und schlechter kalibriert; in den kleineren Läufen R1b/R1c nicht signifikant; Training und Test auf denselben Simulator-Grundtypen; nur synthetische Daten. |
| Visuelle Offline-Forschung | 10 % | 5,5 | 12/14 Kriterien, 0 erfundene Karten, reproduzierbar; Pot-Lesen nicht bestanden (K8/K9), Sicherheitswerte ohne Aussagekraft (Temperatur am Gitterrand), einige Kriterien nur auf Punktschätzung, keine Windows/macOS-Aufnahmen. |
| Coach und Oberfläche | 10 % | 7,0 | Schnittstelle exakt (195/195 nachgespielt), echte Kopplung Trainer ↔ PAI im Browser (Prüfer: 99 Entscheidungen, p95 120 ms), Veraltung, Nachbewertung, Fehlerprofil, sieben Bereiche, E2E 31/31 (inkl. geladener ML-Schätzung) auch in GitHub Actions. Nicht veröffentlicht (Release, Pages, Trainer-Zweig), Sprachausgabe nur logisch geprüft (kein Hörtest), Screenreader nicht getestet. |
| Datenbank und Sicherheit | 5 % | 7,5 | Sperren, Integrität, Migration unter Sperre, physische Löschung (SQLite), CSP/XSS geprüft; offen: IndexedDB ohne Web Locks ungeschützt, Coach-Daten nicht in der Sicherung, Hypothesen aus Sicherungen ungeprüft, gemeinsame Herkunft auf GitHub Pages. |
| Performance | 5 % | 8,5 | Entscheidung p95 ≤ 27 ms ohne, ≤ 54 ms mit paralleler Last (Simulation), Coach ≤ 0,7 s im ungünstigsten 9-Spieler-Fall; Import 2.214 Hände/s (30.000) bis 849 Hände/s (1.000.000), Profilabfrage bei 1 Mio. Händen Median 0,8 ms, Handverlauf eines Spielers 125 ms, Spitzenspeicher 3.274 MB. Strategie-Lauf mit 1.000.000 Händen je Variante (R3, ≈ 28 CPU-Stunden) nicht ausgeführt. |
| Qualitätssicherung und Doku | 5 % | 8,5 | Präregistrierung mit Nachtrag, getrennte Pools, drei unabhängige Prüfungen mit Regressionstests, CI (Unit, E2E, Referenz, scikit-learn), erzeugte Protokolle; Langläufer und Modul B nicht in CI; einzelne Kriterien schlecht kalibriert (S7). |
| **Gewichtet** | 100 % | **≈ 7,5** | 0,15·9 + 0,20·7 + 0,10·8 + 0,10·7,5 + 0,10·7,5 + 0,10·5,5 + 0,10·7 + 0,05·7,5 + 0,05·8,5 + 0,05·8,5 = 7,525 |

## 4. Vergleich alt/neu

| Bewertung | 0.1.0 | 0.2.0 |
|---|---|---|
| Alte Matrix (Master-Prompt) | ≈ 5,4 (damals berichtet; von der 2. Prüfung nachgerechnet) | ≈ 7,3 (Bildschirmfreigabe 3 – nur Offline-Forschung, Situationsrekonstruktion 8,5, Mathematik 9, Gedächtnis 8, Muster 7,5, Strategie 7, ML 7,5, Performance 8,5, Datenbank 7,5, Oberfläche/Sprache 7, QS 8,5; vor R2c ≈ 7,1) |
| Neue Matrix | ≈ 4,4 (Strategie 1, ML/Vision/Coach 0; mit heutigem Wissen um P2-H1 und P2-M2 ≈ 3,9) | **≈ 7,5** |

## 5. Weg zu 9,5

Größte Hebel nach Gewicht: Strategie (20 %) – Gegner-Re-Raises modellieren, Fold-Raten auf Entwicklungsdaten kalibrieren,
Robustheitsregel so einstellen, dass sie gegen stationäre Gegner weniger kostet, dann ein neuer, unberührter Test-Pool mit 100.000+ Händen; visuelle Forschung (10 %) – Pot-Lesen und Kalibrierung; ML (10 %) –
strengere Kriterien für unbekannte Strategien, Nutzen in der Strategie belegen; Coach (10 %) – Veröffentlichung,
Hörtest der Sprachausgabe, Screenreader-Test. Eine 9,5 ist mit vereinfachten Modellen gegen synthetische Gegner nur
eingeschränkt aussagekräftig; der Nutzer sollte festlegen, welche Nachweise dafür gelten.
