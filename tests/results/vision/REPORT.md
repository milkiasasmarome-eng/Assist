# Modul B – Computer Vision Research: Auswertungsbericht

Automatisch erzeugt von `vision/evaluate.py` (2026-11-28T12:00:08+01:00), Modulversion 0.4.0, Modus **abschluss**.

Datensatz: `vision/dataset/manifest-v1.json` (SHA-256 `0945a4db885c1a4c…`), Bilder: train 400, val 150, test 250, robust 300, test2 240, test2b 270, dev4 330, test4s 300, test4v 500. Prüfsummen: 2728 in Ordnung, 0 abweichend, 0 fehlend.

Nur synthetische Bilder der eigenen PokerTrainer-Oberfläche und reale Bildschirmfotos des eigenen Trainers; keine Live-Erfassung.

Manifeste: `vision/dataset/manifest-v1.json` (`0945a4db885c…`), `vision/dataset/manifest-test2.json` (`2b4f7cbbe4aa…`), `vision/dataset/manifest-test2b.json` (`78d3faf892eb…`), `vision/dataset/manifest-dev4.json` (`dfc283163638…`), `vision/dataset/manifest-test4.json` (`53937454f03c…`).

## Abnahmekriterien 0.4.0 (unabhängige Splits test4s/test4v, vorab festgelegt in `vision/KRITERIEN_0.4.md`)

Die Splits test4s und test4v wurden nach der Festlegung erzeugt und in diesem Lauf zum ersten und einzigen Mal ausgewertet.

| ID | Kriterium | Grenze | Ergebnis | Status |
|---|---|---|---|---|
| K22 | test4s: Pot richtig gelesen (unverdeckt) – Nachfolger von K8 | ≥ 0,95 | 0,9767 | bestanden |
| K23 | test4s: Fehlerrate akzeptierter Pot-Werte – Nachfolger von K9 | ≤ 0,005 | 0,0000 | bestanden |
| K24 | test4v (alle Bedingungen): Fehlerrate akzeptierter Pot-Werte – Nachfolger von K19 | ≤ 0,005 | 0,0000 | bestanden |
| K25 | test4v, Prüfschriften (sys_*, os_kombiniert): falsch akzeptierte Pot-Werte – Nachfolger von K16 | ≤ 0 | 0 | bestanden |
| K26 | test4s: saubere Bilder, vollständig richtig erkannte unverdeckte offene Karten – Nachfolger von K1 | ≥ 0,99 | 1,0000 | bestanden |
| K27 | test4s: vollständig richtig erkannte unverdeckte offene Karten – Nachfolger von K2 | ≥ 0,97 | 0,9906 | bestanden |
| K28 | test4s: Fehlerrate akzeptierter Kartenmerkmale (Maximum aus Rang und Farbe) – Nachfolger von K3 | ≤ 0,005 | 0,0000 | bestanden |
| K29 | test4s + test4v: erfundene Karten und akzeptierte Angaben auf Rückseiten – Nachfolger von K4/K17 | ≤ 0 | 0 | bestanden |
| K30 | test4s + test4v: akzeptierte Angaben zu vollständig verdeckten Karten – Nachfolger von K5 | ≤ 0 | 0 | bestanden |
| K31 | test4s: ECE der Sicherheit (Maximum aus Rang und Farbe) – Nachfolger von K6 | ≤ 0,03 | 0,0025 | bestanden |
| K32 | test4v: Fehlerrate akzeptierter Kartenmerkmale (Maximum aus Rang und Farbe) – Nachfolger von K18 | ≤ 0,005 | 0,0004 | bestanden |
| K33 | test4s: CPU-Zeit je Bild (Analyse + Entscheidung), Median in ms – Nachfolger von K10 | ≤ 300 | 107,4000 | bestanden |
| K34 | test4s: CPU-Zeit je Bild, 95-%-Quantil in ms – Nachfolger von K11 | ≤ 1000 | 264,2000 | bestanden |
| K35 | Speicher eines Erkennungsaufrufs (größtes Bild aus test4s, tracemalloc) in MB – Nachfolger von K12 | ≤ 250 | 89,1000 | bestanden |
| K36 | test4s + test4v: Prüfsummen abweichend oder fehlend – Nachfolger von K14 | ≤ 0 | 0 | bestanden |
| K37 | test4v, Bedingungen mit der Trainerschrift (standard_v, render_*, dpr_pruef, gamma_pruef): Pot richtig gelesen (unverdeckt) – Mindestabdeckung, damit K24 nicht allein durch Enthaltung erfüllt wird | ≥ 0,75 | 0,8895 | bestanden |

## Regression: Kriterien K1–K21 (Splits bis 0.3.0)

Nicht mehr unabhängig: test, robust, test2 und test2b wurden in 0.2.0/0.3.0 ausgewertet und Fehler darauf analysiert; sie dienen in 0.4.0 weder der Entwicklung noch der Auswahl, sondern nur dem Vergleich. Zeitkriterien K10/K11 messen Wandzeit (lastabhängig).

| ID | Kriterium | Grenze | Ergebnis | Status |
|---|---|---|---|---|
| K1 | Saubere Testbilder: vollständig richtig erkannte unverdeckte offene Karten | ≥ 0,99 | 1,0000 | bestanden |
| K2 | Standard-Testsplit: vollständig richtig erkannte unverdeckte offene Karten | ≥ 0,97 | 0,9869 | bestanden |
| K3 | Standard-Testsplit: Fehlerrate akzeptierter Merkmale (Maximum aus Rang und Farbe) | ≤ 0,005 | 0,0008 | bestanden |
| K4 | Test + Robustheit: erfundene Karten (akzeptierte Angaben ohne Sollkarte oder auf Rückseiten) | ≤ 0 | 0 | bestanden |
| K5 | Test + Robustheit: akzeptierte Angaben zu vollständig verdeckten Karten | ≤ 0 | 0 | bestanden |
| K6 | Standard-Testsplit: ECE der Sicherheit (Maximum aus Rang und Farbe) | ≤ 0,03 | 0,0023 | bestanden |
| K7 | Robustheitssplit: Fehlerrate akzeptierter Merkmale je Bedingung (Maximum) | ≤ 0,02 | 0,0000 | bestanden |
| K8 | Pot (Standard-Testsplit, unverdeckt): richtig gelesen | ≥ 0,95 | 0,9677 | bestanden |
| K9 | Pot (Test + Robustheit): Fehlerrate akzeptierter Pot-Werte | ≤ 0,005 | 0,0000 | bestanden |
| K10 | Laufzeit je Bild (gewähltes Verfahren, Standard-Testsplit): Median in ms | ≤ 300 | 184,9000 | bestanden |
| K11 | Laufzeit je Bild: 95-%-Quantil in ms | ≤ 1000 | 545,0000 | bestanden |
| K12 | Speicher eines Erkennungsaufrufs (größtes Testbild, tracemalloc) in MB | ≤ 250 | 85,9000 | bestanden |
| K13 | Reale Bildschirmfotos des eigenen Trainers: falsch akzeptierte Werte | ≤ 0 | 0 | bestanden |
| K14 | Prüfsummen: abweichende oder fehlende Bilder | ≤ 0 | 0 | bestanden |
| K15 | test2 (alle Bedingungen): Fehlerrate akzeptierter Pot-Werte | ≤ 0,005 | 0,0000 | bestanden |
| K16 | test2, fremde Schriftarten (DejaVu, Carlito, DM Sans): falsch akzeptierte Pot-Werte | ≤ 0 | 0 | bestanden |
| K17 | test2: erfundene Karten und akzeptierte Angaben auf Rückseiten | ≤ 0 | 0 | bestanden |
| K18 | test2: Fehlerrate akzeptierter Kartenmerkmale (Maximum aus Rang und Farbe) | ≤ 0,005 | 0,0000 | bestanden |
| K19 | test2b (alle Bedingungen): Fehlerrate akzeptierter Pot-Werte | ≤ 0,005 | 0,0000 | bestanden |
| K20 | test2b, starke Skalierung: falsch akzeptierte Pot-Werte | ≤ 0 | 0 | bestanden |
| K21 | test2b, Standardbedingungen: Pot richtig gelesen (unverdeckt) | ≥ 0,9 | 1,0000 | bestanden |

## Verfahrensvergleich

Auswahl auf den Validierungsdaten: **logreg** (höchste Summe aus Quote vollständig richtig erkannter unverdeckter Karten und Quote richtig gelesener unverdeckter Pots, unter Einhaltung des Zielrisikos; bei Gleichstand kleinere ECE).

| Verfahren | val: richtig (unverdeckt) | val: max. Fehlerrate | val: max. ECE | Schwellen Rang/Farbe/Pot |
|---|---|---|---|---|
| template | 98,99 % | 0,000 % | 0,0001 | 0,8000 / 0,8000 / 0,8000 |
| logreg | 98,99 % | 0,000 % | 0,0025 | 0,8000 / 0,8000 / 0,8000 |
| knn | 98,99 % | 0,000 % | 0,0031 | 0,8000 / 0,8000 / 0,8000 |

## test4s – Standardbedingungen, neuer Seed (Abschlussprüfung 0.4.0)

| Verfahren | offene Karten unverdeckt | vollständig richtig | nicht gefunden | Fehlerrate Rang | Fehlerrate Farbe | falsche Karten | erfunden | Rückseiten gefunden | Pot richtig | Pot falsch | Zeit Median/95 % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| template | 1590 | 99,06 % | 0,19 % | 0,000 % | 0,062 % | 1 | 0 | 99,85 % | 86,82 % | 0 | 113 / 274 ms |
| logreg (gewählt) | 1590 | 99,06 % | 0,19 % | 0,000 % | 0,000 % | 0 | 0 | 99,85 % | 97,67 % | 0 | 113 / 274 ms |
| knn | 1590 | 98,99 % | 0,19 % | 0,000 % | 0,000 % | 0 | 0 | 99,85 % | 97,67 % | 0 | 116 / 278 ms |

Gewähltes Verfahren: teilweise verdeckte offene Karten 190 (vollständig richtig 5,79 %, davon falsch gelesen 0), vollständig verdeckte 3 (akzeptierte Angaben: 0).

Saubere Bilder (ohne Skalierung, Unschärfe, Rauschen, JPEG, Verdeckungselement): 114 unverdeckte offene Karten, vollständig richtig 100,00 %.

Kalibrierung (gewähltes Verfahren, alle gefundenen offenen Karten, vor der Schwelle):

| Merkmal | n | ECE | Brier (mehrklassig) | Brier (Top-Label) |
|---|---|---|---|---|
| Rang | 1606 | 0,0025 | 0,0050 | 0,0025 |
| Farbe | 1606 | 0,0025 | 0,0050 | 0,0025 |

Reliability-Bins Rang: 0.9–1.0: n=1606, Sicherheit 1,000, Trefferquote 0,998

Reliability-Bins Farbe: 0.9–1.0: n=1606, Sicherheit 1,000, Trefferquote 0,998

Pot (gewähltes Verfahren): 300 Bilder, 258 unverdeckt; richtig 97,67 %; Enthaltung (unsicher oder nicht erkannt) 2,33 %; akzeptiert 255, davon falsch 0 (Fehlerrate 0,000 %).

Gründe der Enthaltung (unverdeckte Pots): unsicher: Formprüfung je Glyphe nicht bestanden 4; unsicher: Schriftbild weicht von der Trainingsschrift ab 2

Zeit je Bild (Analyse + Entscheidung): Wandzeit Median 113 / 95 % 274 ms; CPU-Zeit Median 107 / 95 % 264 ms.

### Robustheit je Bildbedingung in test4s (gewähltes Verfahren)

| Merkmal | Ausprägung | offene Karten unverdeckt | vollständig richtig | nicht gefunden | Fehlerrate Rang | Fehlerrate Farbe |
|---|---|---|---|---|---|---|
| Auflösung (DPR) | DPR 1.00 | 496 | 97,38 % | 0,20 % | 0,000 % | 0,000 % |
| Auflösung (DPR) | DPR 1.25 | 329 | 99,70 % | 0,30 % | 0,000 % | 0,000 % |
| Auflösung (DPR) | DPR 1.50 | 281 | 100,00 % | 0,00 % | 0,000 % | 0,000 % |
| Auflösung (DPR) | DPR 2.00 | 484 | 99,79 % | 0,21 % | 0,000 % | 0,000 % |
| Skalierung | unskaliert | 1154 | 99,05 % | 0,26 % | 0,000 % | 0,000 % |
| Skalierung | vergrößert | 218 | 99,08 % | 0,00 % | 0,000 % | 0,000 % |
| Skalierung | verkleinert | 218 | 99,08 % | 0,00 % | 0,000 % | 0,000 % |
| JPEG | JPEG 70–82 | 420 | 98,81 % | 0,00 % | 0,000 % | 0,000 % |
| JPEG | JPEG 83–95 | 418 | 99,04 % | 0,00 % | 0,000 % | 0,000 % |
| JPEG | PNG | 752 | 99,20 % | 0,40 % | 0,000 % | 0,000 % |
| Unschärfe | keine | 917 | 98,58 % | 0,33 % | 0,000 % | 0,000 % |
| Unschärfe | σ 0,2–0,45 | 430 | 99,53 % | 0,00 % | 0,000 % | 0,000 % |
| Unschärfe | σ 0,45–0,7 | 243 | 100,00 % | 0,00 % | 0,000 % | 0,000 % |
| Rauschen | kein | 726 | 99,04 % | 0,14 % | 0,000 % | 0,000 % |
| Rauschen | σ 1–3 | 374 | 99,20 % | 0,00 % | 0,000 % | 0,000 % |
| Rauschen | σ 3–5 | 490 | 98,98 % | 0,41 % | 0,000 % | 0,000 % |
| Kontrast | höher (1,05–1,15) | 564 | 98,76 % | 0,18 % | 0,000 % | 0,000 % |
| Kontrast | niedriger (0,85–0,95) | 436 | 98,62 % | 0,23 % | 0,000 % | 0,000 % |
| Kontrast | normal | 590 | 99,66 % | 0,17 % | 0,000 % | 0,000 % |
| Verdeckung (Szene) | mit Verdeckungselement | 204 | 98,53 % | 0,98 % | 0,000 % | 0,000 % |
| Verdeckung (Szene) | ohne | 1386 | 99,13 % | 0,07 % | 0,000 % | 0,000 % |
| Layout | desktop | 1104 | 99,73 % | 0,18 % | 0,000 % | 0,000 % |
| Layout | mobile | 486 | 97,53 % | 0,21 % | 0,000 % | 0,000 % |
| Darstellung | dark | 908 | 99,01 % | 0,33 % | 0,000 % | 0,000 % |
| Darstellung | light | 682 | 99,12 % | 0,00 % | 0,000 % | 0,000 % |
| Deck | vierfarbig | 501 | 98,80 % | 0,00 % | 0,000 % | 0,000 % |
| Deck | zweifarbig | 1089 | 99,17 % | 0,27 % | 0,000 % | 0,000 % |

### Konfusionsmatrix Rang (test4s, gewähltes Verfahren)

| Soll \ Ausgabe | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | T | J | Q | K | A | n.e. | n.g. |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **2** | 115 | · | · | · | · | · | · | · | · | · | · | · | · | 1 | 7 |
| **3** | · | 115 | · | · | · | · | · | · | · | · | · | · | · | 1 | 9 |
| **4** | · | · | 137 | · | · | · | · | · | · | · | · | · | · | 2 | 12 |
| **5** | · | · | · | 120 | · | · | · | · | · | · | · | · | · | 5 | 19 |
| **6** | · | · | · | · | 118 | · | · | · | · | · | · | · | · | 6 | 16 |
| **7** | · | · | · | · | · | 111 | · | · | · | · | · | · | · | 1 | 11 |
| **8** | · | · | · | · | · | · | 134 | · | · | · | · | · | · | 4 | 10 |
| **9** | · | · | · | · | · | · | · | 131 | · | · | · | · | · | 4 | 15 |
| **T** | · | · | · | · | · | · | · | · | 122 | · | · | · | · | 1 | 16 |
| **J** | · | · | · | · | · | · | · | · | · | 119 | · | · | · | 5 | 5 |
| **Q** | · | · | · | · | · | · | · | · | · | · | 114 | · | · | 2 | 6 |
| **K** | · | · | · | · | · | · | · | · | · | · | · | 127 | · | 3 | 9 |
| **A** | · | · | · | · | · | · | · | · | · | · | · | · | 128 | 2 | 20 |

Zeilen Sollwert, Spalten Ausgabe nach Schwelle; n.e. = nicht erkannt (Sicherheit zu gering/keine Glyphen), n.g. = Karte nicht gefunden

### Konfusionsmatrix Farbe (test4s, gewähltes Verfahren)

| Soll \ Ausgabe | c | d | h | s | n.e. | n.g. |
|---|---|---|---|---|---|---|
| **c** | 384 | · | · | · | 10 | 44 |
| **d** | · | 395 | · | · | 8 | 39 |
| **h** | · | · | 391 | · | 5 | 38 |
| **s** | · | · | · | 430 | 5 | 34 |

Zeilen Sollwert, Spalten Ausgabe nach Schwelle; n.e. = nicht erkannt (Sicherheit zu gering/keine Glyphen), n.g. = Karte nicht gefunden

## test4v – Prüfschriften und Darstellungsvarianten (Abschlussprüfung 0.4.0)

| Verfahren | offene Karten unverdeckt | vollständig richtig | nicht gefunden | Fehlerrate Rang | Fehlerrate Farbe | falsche Karten | erfunden | Rückseiten gefunden | Pot richtig | Pot falsch | Zeit Median/95 % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| template | 2639 | 85,52 % | 0,30 % | 0,000 % | 0,038 % | 1 | 0 | 99,42 % | 43,33 % | 0 | 97 / 268 ms |
| logreg (gewählt) | 2639 | 85,45 % | 0,30 % | 0,044 % | 0,000 % | 1 | 0 | 99,42 % | 45,67 % | 0 | 97 / 268 ms |
| knn | 2639 | 84,80 % | 0,30 % | 0,440 % | 0,038 % | 11 | 0 | 99,42 % | 45,67 % | 0 | 100 / 272 ms |

Gewähltes Verfahren: teilweise verdeckte offene Karten 343 (vollständig richtig 6,41 %, davon falsch gelesen 0), vollständig verdeckte 2 (akzeptierte Angaben: 0).

Kalibrierung (gewähltes Verfahren, alle gefundenen offenen Karten, vor der Schwelle):

| Merkmal | n | ECE | Brier (mehrklassig) | Brier (Top-Label) |
|---|---|---|---|---|
| Rang | 2661 | 0,0209 | 0,0420 | 0,0209 |
| Farbe | 2661 | 0,0019 | 0,0038 | 0,0019 |

Reliability-Bins Rang: 0.8–0.9: n=2, Sicherheit 0,829, Trefferquote 0,500; 0.9–1.0: n=2659, Sicherheit 1,000, Trefferquote 0,979

Reliability-Bins Farbe: 0.9–1.0: n=2661, Sicherheit 1,000, Trefferquote 0,998

Pot (gewähltes Verfahren): 500 Bilder, 427 unverdeckt; richtig 45,67 %; Enthaltung (unsicher oder nicht erkannt) 54,33 %; akzeptiert 198, davon falsch 0 (Fehlerrate 0,000 %).

Gründe der Enthaltung (unverdeckte Pots): unsicher: Formprüfung je Glyphe nicht bestanden 175; nicht erkannt: Sicherheit unter der Schwelle 28; nicht erkannt: Format ungültig 14; nicht erkannt: keine Zeile beginnt mit „Pot“ 10; unsicher: Schriftbild weicht von der Trainingsschrift ab 4; nicht erkannt: kein Tisch 1

Zeit je Bild (Analyse + Entscheidung): Wandzeit Median 97 / 95 % 268 ms; CPU-Zeit Median 92 / 95 % 255 ms.

| Bedingung | Pots unverdeckt | Pot richtig | Enthaltung | akzeptiert | Pot falsch |
|---|---|---|---|---|---|
| dpr_pruef | 24 | 100,00 % | 0,00 % | 26 | 0 |
| gamma_pruef | 30 | 90,00 % | 10,00 % | 27 | 0 |
| os_kombiniert | 33 | 6,06 % | 93,94 % | 2 | 0 |
| render_kraeftig | 23 | 91,30 % | 8,70 % | 21 | 0 |
| render_monochrom | 23 | 39,13 % | 60,87 % | 9 | 0 |
| render_ohne_hinting | 22 | 90,91 % | 9,09 % | 21 | 0 |
| render_subpixel | 19 | 100,00 % | 0,00 % | 19 | 0 |
| standard_v | 49 | 100,00 % | 0,00 % | 49 | 0 |
| sys_firasans | 35 | 11,43 % | 88,57 % | 4 | 0 |
| sys_freesans | 30 | 16,67 % | 83,33 % | 5 | 0 |
| sys_liberation | 36 | 16,67 % | 83,33 % | 6 | 0 |
| sys_opensans | 36 | 0,00 % | 100,00 % | 0 | 0 |
| sys_roboto | 34 | 23,53 % | 76,47 % | 8 | 0 |
| sys_sourcesans | 33 | 3,03 % | 96,97 % | 1 | 0 |

| Bedingung | offene Karten unverdeckt | vollständig richtig | nicht gefunden | Fehlerrate Rang | Fehlerrate Farbe | Rückseiten gefunden | Pot richtig | Pot falsch |
|---|---|---|---|---|---|---|---|---|
| dpr_pruef | 155 | 98,71 % | 0,00 % | 0,000 % | 0,000 % | 100,00 % | 100,00 % | 0 |
| gamma_pruef | 166 | 96,39 % | 3,01 % | 0,000 % | 0,000 % | 93,98 % | 90,00 % | 0 |
| os_kombiniert | 225 | 72,89 % | 0,00 % | 0,595 % | 0,000 % | 100,00 % | 6,06 % | 0 |
| render_kraeftig | 154 | 98,05 % | 0,65 % | 0,000 % | 0,000 % | 100,00 % | 91,30 % | 0 |
| render_monochrom | 120 | 100,00 % | 0,00 % | 0,000 % | 0,000 % | 100,00 % | 39,13 % | 0 |
| render_ohne_hinting | 139 | 99,28 % | 0,00 % | 0,000 % | 0,000 % | 100,00 % | 90,91 % | 0 |
| render_subpixel | 125 | 99,20 % | 0,00 % | 0,000 % | 0,000 % | 100,00 % | 100,00 % | 0 |
| standard_v | 281 | 99,29 % | 0,36 % | 0,000 % | 0,000 % | 99,66 % | 100,00 % | 0 |
| sys_firasans | 203 | 68,97 % | 0,00 % | 0,000 % | 0,000 % | 100,00 % | 11,43 % | 0 |
| sys_freesans | 229 | 86,03 % | 0,00 % | 0,000 % | 0,000 % | 100,00 % | 16,67 % | 0 |
| sys_liberation | 202 | 85,64 % | 0,00 % | 0,000 % | 0,000 % | 100,00 % | 16,67 % | 0 |
| sys_opensans | 210 | 69,05 % | 0,48 % | 0,000 % | 0,000 % | 100,00 % | 0,00 % | 0 |
| sys_roboto | 213 | 77,00 % | 0,00 % | 0,000 % | 0,000 % | 100,00 % | 23,53 % | 0 |
| sys_sourcesans | 217 | 67,74 % | 0,00 % | 0,000 % | 0,000 % | 98,88 % | 3,03 % | 0 |

Falsch akzeptierte Karten (max. 50): test4v-00498 board 6h→5h (verdeckt 0,00)

## Standard-Testsplit `test` (Regression)

| Verfahren | offene Karten unverdeckt | vollständig richtig | nicht gefunden | Fehlerrate Rang | Fehlerrate Farbe | falsche Karten | erfunden | Rückseiten gefunden | Pot richtig | Pot falsch | Zeit Median/95 % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| template | 1293 | 98,69 % | 0,31 % | 0,000 % | 0,077 % | 1 | 0 | 100,00 % | 83,87 % | 0 | 185 / 545 ms |
| logreg (gewählt) | 1293 | 98,69 % | 0,31 % | 0,000 % | 0,077 % | 1 | 0 | 100,00 % | 96,77 % | 0 | 185 / 545 ms |
| knn | 1293 | 98,53 % | 0,31 % | 0,000 % | 0,077 % | 1 | 0 | 100,00 % | 96,77 % | 0 | 188 / 548 ms |

Gewähltes Verfahren: teilweise verdeckte offene Karten 174 (vollständig richtig 6,90 %, davon falsch gelesen 1), vollständig verdeckte 2 (akzeptierte Angaben: 0).

Saubere Bilder (ohne Skalierung, Unschärfe, Rauschen, JPEG, Verdeckungselement): 80 unverdeckte offene Karten, vollständig richtig 100,00 %.

Kalibrierung (gewähltes Verfahren, alle gefundenen offenen Karten, vor der Schwelle):

| Merkmal | n | ECE | Brier (mehrklassig) | Brier (Top-Label) |
|---|---|---|---|---|
| Rang | 1303 | 0,0008 | 0,0015 | 0,0008 |
| Farbe | 1303 | 0,0023 | 0,0046 | 0,0023 |

Reliability-Bins Rang: 0.9–1.0: n=1303, Sicherheit 1,000, Trefferquote 0,999

Reliability-Bins Farbe: 0.9–1.0: n=1303, Sicherheit 1,000, Trefferquote 0,998

Pot (gewähltes Verfahren): 250 Bilder, 217 unverdeckt; richtig 96,77 %; Enthaltung (unsicher oder nicht erkannt) 3,23 %; akzeptiert 218, davon falsch 0 (Fehlerrate 0,000 %).

Gründe der Enthaltung (unverdeckte Pots): unsicher: Formprüfung je Glyphe nicht bestanden 4; unsicher: Schriftbild weicht von der Trainingsschrift ab 2; nicht erkannt: Format ungültig 1

Zeit je Bild (Analyse + Entscheidung): Wandzeit Median 185 / 95 % 545 ms; CPU-Zeit Median 92 / 95 % 248 ms.

### Robustheit je Bildbedingung in test (gewähltes Verfahren)

| Merkmal | Ausprägung | offene Karten unverdeckt | vollständig richtig | nicht gefunden | Fehlerrate Rang | Fehlerrate Farbe |
|---|---|---|---|---|---|---|
| Auflösung (DPR) | DPR 1.00 | 452 | 97,79 % | 0,22 % | 0,000 % | 0,000 % |
| Auflösung (DPR) | DPR 1.25 | 246 | 100,00 % | 0,00 % | 0,000 % | 0,403 % |
| Auflösung (DPR) | DPR 1.50 | 260 | 98,85 % | 0,39 % | 0,000 % | 0,000 % |
| Auflösung (DPR) | DPR 2.00 | 335 | 98,81 % | 0,60 % | 0,000 % | 0,000 % |
| Skalierung | unskaliert | 941 | 98,94 % | 0,43 % | 0,000 % | 0,106 % |
| Skalierung | vergrößert | 162 | 98,15 % | 0,00 % | 0,000 % | 0,000 % |
| Skalierung | verkleinert | 190 | 97,89 % | 0,00 % | 0,000 % | 0,000 % |
| JPEG | JPEG 70–82 | 329 | 98,18 % | 0,30 % | 0,000 % | 0,000 % |
| JPEG | JPEG 83–95 | 331 | 99,40 % | 0,30 % | 0,000 % | 0,300 % |
| JPEG | PNG | 633 | 98,58 % | 0,32 % | 0,000 % | 0,000 % |
| Unschärfe | keine | 744 | 98,25 % | 0,27 % | 0,000 % | 0,000 % |
| Unschärfe | σ 0,2–0,45 | 251 | 99,60 % | 0,40 % | 0,000 % | 0,000 % |
| Unschärfe | σ 0,45–0,7 | 298 | 98,99 % | 0,34 % | 0,000 % | 0,331 % |
| Rauschen | kein | 628 | 99,05 % | 0,00 % | 0,000 % | 0,158 % |
| Rauschen | σ 1–3 | 326 | 98,77 % | 0,61 % | 0,000 % | 0,000 % |
| Rauschen | σ 3–5 | 339 | 97,94 % | 0,59 % | 0,000 % | 0,000 % |
| Kontrast | höher (1,05–1,15) | 349 | 98,85 % | 0,57 % | 0,000 % | 0,000 % |
| Kontrast | niedriger (0,85–0,95) | 436 | 99,08 % | 0,23 % | 0,000 % | 0,000 % |
| Kontrast | normal | 508 | 98,23 % | 0,20 % | 0,000 % | 0,196 % |
| Verdeckung (Szene) | mit Verdeckungselement | 164 | 97,56 % | 0,61 % | 0,000 % | 0,595 % |
| Verdeckung (Szene) | ohne | 1129 | 98,85 % | 0,27 % | 0,000 % | 0,000 % |
| Layout | desktop | 829 | 99,03 % | 0,12 % | 0,000 % | 0,000 % |
| Layout | mobile | 464 | 98,06 % | 0,65 % | 0,000 % | 0,215 % |
| Darstellung | dark | 673 | 98,66 % | 0,45 % | 0,000 % | 0,000 % |
| Darstellung | light | 620 | 98,71 % | 0,16 % | 0,000 % | 0,161 % |
| Deck | vierfarbig | 384 | 98,70 % | 0,00 % | 0,000 % | 0,000 % |
| Deck | zweifarbig | 909 | 98,68 % | 0,44 % | 0,000 % | 0,110 % |

### Konfusionsmatrix Rang (test, gewähltes Verfahren)

| Soll \ Ausgabe | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | T | J | Q | K | A | n.e. | n.g. |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **2** | 113 | · | · | · | · | · | · | · | · | · | · | · | · | 3 | 10 |
| **3** | · | 108 | · | · | · | · | · | · | · | · | · | · | · | 3 | 12 |
| **4** | · | · | 104 | · | · | · | · | · | · | · | · | · | · | 1 | 7 |
| **5** | · | · | · | 97 | · | · | · | · | · | · | · | · | · | · | 5 |
| **6** | · | · | · | · | 97 | · | · | · | · | · | · | · | · | 5 | 10 |
| **7** | · | · | · | · | · | 98 | · | · | · | · | · | · | · | · | 19 |
| **8** | · | · | · | · | · | · | 100 | · | · | · | · | · | · | 1 | 11 |
| **9** | · | · | · | · | · | · | · | 87 | · | · | · | · | · | 2 | 10 |
| **T** | · | · | · | · | · | · | · | · | 103 | · | · | · | · | 6 | 8 |
| **J** | · | · | · | · | · | · | · | · | · | 96 | · | · | · | 5 | 13 |
| **Q** | · | · | · | · | · | · | · | · | · | · | 100 | · | · | 4 | 7 |
| **K** | · | · | · | · | · | · | · | · | · | · | · | 96 | · | 3 | 12 |
| **A** | · | · | · | · | · | · | · | · | · | · | · | · | 96 | 4 | 13 |

Zeilen Sollwert, Spalten Ausgabe nach Schwelle; n.e. = nicht erkannt (Sicherheit zu gering/keine Glyphen), n.g. = Karte nicht gefunden

### Konfusionsmatrix Farbe (test, gewähltes Verfahren)

| Soll \ Ausgabe | c | d | h | s | n.e. | n.g. |
|---|---|---|---|---|---|---|
| **c** | 329 | · | · | · | 11 | 34 |
| **d** | · | 312 | · | · | 8 | 31 |
| **h** | · | · | 318 | · | 11 | 43 |
| **s** | · | 1 | · | 336 | 6 | 29 |

Zeilen Sollwert, Spalten Ausgabe nach Schwelle; n.e. = nicht erkannt (Sicherheit zu gering/keine Glyphen), n.g. = Karte nicht gefunden

Falsch akzeptierte Karten (max. 50): test-00032 board 2s→2d (verdeckt 0,08)

## Robustheitssplit (Regression; im Training nicht vorkommende Bedingungen)

| Verfahren | offene Karten unverdeckt | vollständig richtig | nicht gefunden | Fehlerrate Rang | Fehlerrate Farbe | falsche Karten | erfunden | Rückseiten gefunden | Pot richtig | Pot falsch | Zeit Median/95 % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| template | 1488 | 86,09 % | 8,87 % | 0,000 % | 0,221 % | 3 | 0 | 86,57 % | 72,73 % | 0 | 180 / 992 ms |
| logreg (gewählt) | 1488 | 86,09 % | 8,87 % | 0,000 % | 0,000 % | 0 | 0 | 86,57 % | 77,08 % | 0 | 181 / 992 ms |
| knn | 1488 | 85,95 % | 8,87 % | 0,000 % | 0,295 % | 4 | 0 | 86,57 % | 77,47 % | 0 | 184 / 996 ms |

Gewähltes Verfahren: teilweise verdeckte offene Karten 190 (vollständig richtig 5,26 %, davon falsch gelesen 0), vollständig verdeckte 13 (akzeptierte Angaben: 0).

Kalibrierung (gewähltes Verfahren, alle gefundenen offenen Karten, vor der Schwelle):

| Merkmal | n | ECE | Brier (mehrklassig) | Brier (Top-Label) |
|---|---|---|---|---|
| Rang | 1365 | 0,0029 | 0,0059 | 0,0029 |
| Farbe | 1365 | 0,0037 | 0,0073 | 0,0037 |

Reliability-Bins Rang: 0.9–1.0: n=1365, Sicherheit 1,000, Trefferquote 0,997

Reliability-Bins Farbe: 0.9–1.0: n=1365, Sicherheit 1,000, Trefferquote 0,996

Pot (gewähltes Verfahren): 288 Bilder, 253 unverdeckt; richtig 77,08 %; Enthaltung (unsicher oder nicht erkannt) 22,93 %; akzeptiert 201, davon falsch 0 (Fehlerrate 0,000 %).

Gründe der Enthaltung (unverdeckte Pots): unsicher: Formprüfung je Glyphe nicht bestanden 29; nicht erkannt: Format ungültig 7; unsicher: Schriftbild weicht von der Trainingsschrift ab 6; nicht erkannt: keine Pot-Zeile gefunden 6; nicht erkannt: kein Tisch 5; nicht erkannt: Sicherheit unter der Schwelle 3; nicht erkannt: keine Zeile beginnt mit „Pot“ 2

Zeit je Bild (Analyse + Entscheidung): Wandzeit Median 181 / 95 % 992 ms; CPU-Zeit Median 102 / 95 % 343 ms.

| Bedingung | Pots unverdeckt | Pot richtig | Enthaltung | akzeptiert | Pot falsch |
|---|---|---|---|---|---|
| aufloesung_hoch | 27 | 92,59 % | 7,41 % | 25 | 0 |
| aufloesung_niedrig | 27 | 62,96 % | 37,04 % | 18 | 0 |
| einblenden | 25 | 100,00 % | 0,00 % | 28 | 0 |
| jpeg_stark | 25 | 100,00 % | 0,00 % | 26 | 0 |
| kombiniert | 27 | 40,74 % | 59,26 % | 11 | 0 |
| kontrast_helligkeit | 27 | 96,30 % | 3,70 % | 26 | 0 |
| rauschen_stark | 28 | 82,14 % | 17,86 % | 23 | 0 |
| skalierung | 25 | 88,00 % | 12,00 % | 22 | 0 |
| unschaerfe_stark | 26 | 19,23 % | 80,77 % | 5 | 0 |
| verdeckung_stark | 16 | 100,00 % | 0,00 % | 17 | 0 |

| Bedingung | offene Karten unverdeckt | vollständig richtig | nicht gefunden | Fehlerrate Rang | Fehlerrate Farbe | Rückseiten gefunden | Pot richtig | Pot falsch |
|---|---|---|---|---|---|---|---|---|
| aufloesung_hoch | 140 | 100,00 % | 0,00 % | 0,000 % | 0,000 % | 100,00 % | 92,59 % | 0 |
| aufloesung_niedrig | 140 | 87,14 % | 0,00 % | 0,000 % | 0,000 % | 100,00 % | 62,96 % | 0 |
| einblenden | 136 | 24,27 % | 75,73 % | 0,000 % | 0,000 % | 11,49 % | 100,00 % | 0 |
| jpeg_stark | 166 | 98,80 % | 0,60 % | 0,000 % | 0,000 % | 100,00 % | 100,00 % | 0 |
| kombiniert | 144 | 97,22 % | 0,00 % | 0,000 % | 0,000 % | 98,68 % | 40,74 % | 0 |
| kontrast_helligkeit | 146 | 99,31 % | 0,00 % | 0,000 % | 0,000 % | 98,57 % | 96,30 % | 0 |
| rauschen_stark | 175 | 84,57 % | 15,43 % | 0,000 % | 0,000 % | 76,79 % | 82,14 % | 0 |
| skalierung | 166 | 92,77 % | 0,60 % | 0,000 % | 0,000 % | 100,00 % | 88,00 % | 0 |
| unschaerfe_stark | 169 | 76,33 % | 0,00 % | 0,000 % | 0,000 % | 99,02 % | 19,23 % | 0 |
| verdeckung_stark | 106 | 100,00 % | 0,00 % | 0,000 % | 0,000 % | 100,00 % | 100,00 % | 0 |

## test2 (Regression, in 0.3.0 ausgewertet)

| Verfahren | offene Karten unverdeckt | vollständig richtig | nicht gefunden | Fehlerrate Rang | Fehlerrate Farbe | falsche Karten | erfunden | Rückseiten gefunden | Pot richtig | Pot falsch | Zeit Median/95 % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| template | 1204 | 96,93 % | 0,25 % | 0,000 % | 0,000 % | 0 | 0 | 99,27 % | 43,87 % | 0 | 178 / 858 ms |
| logreg (gewählt) | 1204 | 96,93 % | 0,25 % | 0,000 % | 0,000 % | 0 | 0 | 99,27 % | 51,89 % | 0 | 178 / 858 ms |
| knn | 1204 | 96,68 % | 0,25 % | 0,000 % | 0,333 % | 4 | 0 | 99,27 % | 51,41 % | 0 | 181 / 862 ms |

Gewähltes Verfahren: teilweise verdeckte offene Karten 177 (vollständig richtig 3,96 %, davon falsch gelesen 0), vollständig verdeckte 0 (akzeptierte Angaben: 0).

Kalibrierung (gewähltes Verfahren, alle gefundenen offenen Karten, vor der Schwelle):

| Merkmal | n | ECE | Brier (mehrklassig) | Brier (Top-Label) |
|---|---|---|---|---|
| Rang | 1210 | 0,0025 | 0,0050 | 0,0025 |
| Farbe | 1210 | 0,0016 | 0,0033 | 0,0016 |

Reliability-Bins Rang: 0.9–1.0: n=1210, Sicherheit 1,000, Trefferquote 0,998

Reliability-Bins Farbe: 0.9–1.0: n=1210, Sicherheit 1,000, Trefferquote 0,998

Pot (gewähltes Verfahren): 240 Bilder, 212 unverdeckt; richtig 51,89 %; Enthaltung (unsicher oder nicht erkannt) 48,11 %; akzeptiert 112, davon falsch 0 (Fehlerrate 0,000 %).

Gründe der Enthaltung (unverdeckte Pots): unsicher: Formprüfung je Glyphe nicht bestanden 73; nicht erkannt: Sicherheit unter der Schwelle 11; nicht erkannt: keine Zeile beginnt mit „Pot“ 9; nicht erkannt: Format ungültig 5; unsicher: Schriftbild weicht von der Trainingsschrift ab 3; nicht erkannt: keine Pot-Zeile gefunden 1

Zeit je Bild (Analyse + Entscheidung): Wandzeit Median 178 / 95 % 858 ms; CPU-Zeit Median 98 / 95 % 384 ms.

| Bedingung | Pots unverdeckt | Pot richtig | Enthaltung | akzeptiert | Pot falsch |
|---|---|---|---|---|---|
| aufloesung_075 | 26 | 30,77 % | 69,23 % | 8 | 0 |
| aufloesung_3 | 26 | 100,00 % | 0,00 % | 26 | 0 |
| kombiniert_neu | 28 | 89,29 % | 10,71 % | 25 | 0 |
| kontrast_sehr_niedrig | 26 | 100,00 % | 0,00 % | 28 | 0 |
| schrift_carlito | 27 | 0,00 % | 100,00 % | 0 | 0 |
| schrift_dejavu | 28 | 0,00 % | 100,00 % | 0 | 0 |
| schrift_dmsans | 26 | 0,00 % | 100,00 % | 0 | 0 |
| standard_neu | 25 | 100,00 % | 0,00 % | 25 | 0 |

| Bedingung | offene Karten unverdeckt | vollständig richtig | nicht gefunden | Fehlerrate Rang | Fehlerrate Farbe | Rückseiten gefunden | Pot richtig | Pot falsch |
|---|---|---|---|---|---|---|---|---|
| aufloesung_075 | 134 | 80,60 % | 0,00 % | 0,000 % | 0,000 % | 97,83 % | 30,77 % | 0 |
| aufloesung_3 | 159 | 99,37 % | 0,00 % | 0,000 % | 0,000 % | 100,00 % | 100,00 % | 0 |
| kombiniert_neu | 118 | 100,00 % | 0,00 % | 0,000 % | 0,000 % | 100,00 % | 89,29 % | 0 |
| kontrast_sehr_niedrig | 158 | 98,10 % | 1,27 % | 0,000 % | 0,000 % | 95,28 % | 100,00 % | 0 |
| schrift_carlito | 165 | 98,18 % | 0,61 % | 0,000 % | 0,000 % | 100,00 % | 0,00 % | 0 |
| schrift_dejavu | 152 | 99,34 % | 0,00 % | 0,000 % | 0,000 % | 100,00 % | 0,00 % | 0 |
| schrift_dmsans | 180 | 98,89 % | 0,00 % | 0,000 % | 0,000 % | 100,00 % | 0,00 % | 0 |
| standard_neu | 138 | 99,28 % | 0,00 % | 0,000 % | 0,000 % | 100,00 % | 100,00 % | 0 |

## test2b (Regression, in 0.3.0 ausgewertet)

| Verfahren | offene Karten unverdeckt | vollständig richtig | nicht gefunden | Fehlerrate Rang | Fehlerrate Farbe | falsche Karten | erfunden | Rückseiten gefunden | Pot richtig | Pot falsch | Zeit Median/95 % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| template | 1441 | 94,59 % | 0,83 % | 0,000 % | 0,071 % | 1 | 0 | 98,32 % | 48,75 % | 0 | 119 / 575 ms |
| logreg (gewählt) | 1441 | 94,59 % | 0,83 % | 0,000 % | 0,071 % | 1 | 0 | 98,32 % | 53,33 % | 0 | 119 / 575 ms |
| knn | 1441 | 94,10 % | 0,83 % | 0,000 % | 0,283 % | 4 | 0 | 98,32 % | 53,33 % | 0 | 122 / 578 ms |

Gewähltes Verfahren: teilweise verdeckte offene Karten 198 (vollständig richtig 5,56 %, davon falsch gelesen 1), vollständig verdeckte 3 (akzeptierte Angaben: 0).

Kalibrierung (gewähltes Verfahren, alle gefundenen offenen Karten, vor der Schwelle):

| Merkmal | n | ECE | Brier (mehrklassig) | Brier (Top-Label) |
|---|---|---|---|---|
| Rang | 1422 | 0,0049 | 0,0098 | 0,0049 |
| Farbe | 1422 | 0,0021 | 0,0042 | 0,0021 |

Reliability-Bins Rang: 0.9–1.0: n=1422, Sicherheit 1,000, Trefferquote 0,995

Reliability-Bins Farbe: 0.9–1.0: n=1422, Sicherheit 1,000, Trefferquote 0,998

Pot (gewähltes Verfahren): 270 Bilder, 240 unverdeckt; richtig 53,33 %; Enthaltung (unsicher oder nicht erkannt) 46,67 %; akzeptiert 131, davon falsch 0 (Fehlerrate 0,000 %).

Gründe der Enthaltung (unverdeckte Pots): unsicher: Formprüfung je Glyphe nicht bestanden 75; nicht erkannt: Sicherheit unter der Schwelle 12; nicht erkannt: Format ungültig 11; nicht erkannt: keine Zeile beginnt mit „Pot“ 11; unsicher: Schriftbild weicht von der Trainingsschrift ab 2; nicht erkannt: kein Tisch 1

Zeit je Bild (Analyse + Entscheidung): Wandzeit Median 119 / 95 % 575 ms; CPU-Zeit Median 91 / 95 % 427 ms.

| Bedingung | Pots unverdeckt | Pot richtig | Enthaltung | akzeptiert | Pot falsch |
|---|---|---|---|---|---|
| aufloesung_075 | 29 | 20,69 % | 79,31 % | 6 | 0 |
| aufloesung_3 | 29 | 100,00 % | 0,00 % | 29 | 0 |
| kombiniert_neu | 25 | 84,00 % | 16,00 % | 22 | 0 |
| kontrast_sehr_niedrig | 25 | 96,00 % | 4,00 % | 24 | 0 |
| schrift_carlito | 23 | 4,35 % | 95,65 % | 1 | 0 |
| schrift_dejavu | 28 | 0,00 % | 100,00 % | 0 | 0 |
| schrift_dmsans | 26 | 0,00 % | 100,00 % | 0 | 0 |
| skalierung_neu | 28 | 71,43 % | 28,57 % | 21 | 0 |
| standard_neu | 27 | 100,00 % | 0,00 % | 28 | 0 |

| Bedingung | offene Karten unverdeckt | vollständig richtig | nicht gefunden | Fehlerrate Rang | Fehlerrate Farbe | Rückseiten gefunden | Pot richtig | Pot falsch |
|---|---|---|---|---|---|---|---|---|
| aufloesung_075 | 146 | 69,18 % | 0,69 % | 0,000 % | 0,000 % | 98,18 % | 20,69 % | 0 |
| aufloesung_3 | 196 | 99,49 % | 0,51 % | 0,000 % | 0,000 % | 100,00 % | 100,00 % | 0 |
| kombiniert_neu | 128 | 100,00 % | 0,00 % | 0,000 % | 0,000 % | 100,00 % | 84,00 % | 0 |
| kontrast_sehr_niedrig | 162 | 96,30 % | 3,70 % | 0,000 % | 0,000 % | 88,81 % | 96,00 % | 0 |
| schrift_carlito | 151 | 96,03 % | 1,99 % | 0,000 % | 0,000 % | 99,21 % | 4,35 % | 0 |
| schrift_dejavu | 165 | 98,79 % | 0,00 % | 0,000 % | 0,606 % | 99,19 % | 0,00 % | 0 |
| schrift_dmsans | 182 | 98,90 % | 0,00 % | 0,000 % | 0,000 % | 100,00 % | 0,00 % | 0 |
| skalierung_neu | 144 | 90,97 % | 0,69 % | 0,000 % | 0,000 % | 100,00 % | 71,43 % | 0 |
| standard_neu | 167 | 98,20 % | 0,00 % | 0,000 % | 0,000 % | 100,00 % | 100,00 % | 0 |

Falsch akzeptierte Karten (max. 50): test2b-00037 hero 4h→4d (verdeckt 0,04)

## Validierung (Entwicklung)

| Verfahren | offene Karten unverdeckt | vollständig richtig | nicht gefunden | Fehlerrate Rang | Fehlerrate Farbe | falsche Karten | erfunden | Rückseiten gefunden | Pot richtig | Pot falsch | Zeit Median/95 % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| template | 790 | 98,99 % | 0,25 % | 0,000 % | 0,000 % | 0 | 0 | 99,69 % | 90,15 % | 0 | 157 / 404 ms |
| logreg (gewählt) | 790 | 98,99 % | 0,25 % | 0,000 % | 0,000 % | 0 | 0 | 99,69 % | 98,48 % | 0 | 157 / 404 ms |
| knn | 790 | 98,99 % | 0,25 % | 0,000 % | 0,000 % | 0 | 0 | 99,69 % | 98,48 % | 0 | 160 / 408 ms |

Gewähltes Verfahren: teilweise verdeckte offene Karten 88 (vollständig richtig 9,09 %, davon falsch gelesen 0), vollständig verdeckte 0 (akzeptierte Angaben: 0).

Saubere Bilder (ohne Skalierung, Unschärfe, Rauschen, JPEG, Verdeckungselement): 55 unverdeckte offene Karten, vollständig richtig 98,18 %.

Kalibrierung (gewähltes Verfahren, alle gefundenen offenen Karten, vor der Schwelle):

| Merkmal | n | ECE | Brier (mehrklassig) | Brier (Top-Label) |
|---|---|---|---|---|
| Rang | 797 | 0,0013 | 0,0025 | 0,0013 |
| Farbe | 797 | 0,0025 | 0,0050 | 0,0025 |

Reliability-Bins Rang: 0.9–1.0: n=797, Sicherheit 1,000, Trefferquote 0,999

Reliability-Bins Farbe: 0.9–1.0: n=797, Sicherheit 1,000, Trefferquote 0,998

Pot (gewähltes Verfahren): 150 Bilder, 132 unverdeckt; richtig 98,48 %; Enthaltung (unsicher oder nicht erkannt) 1,52 %; akzeptiert 134, davon falsch 0 (Fehlerrate 0,000 %).

Gründe der Enthaltung (unverdeckte Pots): unsicher: Formprüfung je Glyphe nicht bestanden 2

Zeit je Bild (Analyse + Entscheidung): Wandzeit Median 157 / 95 % 404 ms; CPU-Zeit Median 94 / 95 % 251 ms.

### Robustheit je Bildbedingung in val (gewähltes Verfahren)

| Merkmal | Ausprägung | offene Karten unverdeckt | vollständig richtig | nicht gefunden | Fehlerrate Rang | Fehlerrate Farbe |
|---|---|---|---|---|---|---|
| Auflösung (DPR) | DPR 1.00 | 233 | 99,57 % | 0,00 % | 0,000 % | 0,000 % |
| Auflösung (DPR) | DPR 1.25 | 137 | 98,54 % | 0,00 % | 0,000 % | 0,000 % |
| Auflösung (DPR) | DPR 1.50 | 210 | 97,62 % | 0,95 % | 0,000 % | 0,000 % |
| Auflösung (DPR) | DPR 2.00 | 210 | 100,00 % | 0,00 % | 0,000 % | 0,000 % |
| Skalierung | unskaliert | 553 | 99,28 % | 0,18 % | 0,000 % | 0,000 % |
| Skalierung | vergrößert | 91 | 100,00 % | 0,00 % | 0,000 % | 0,000 % |
| Skalierung | verkleinert | 146 | 97,26 % | 0,69 % | 0,000 % | 0,000 % |
| JPEG | JPEG 70–82 | 215 | 99,07 % | 0,00 % | 0,000 % | 0,000 % |
| JPEG | JPEG 83–95 | 225 | 99,56 % | 0,00 % | 0,000 % | 0,000 % |
| JPEG | PNG | 350 | 98,57 % | 0,57 % | 0,000 % | 0,000 % |
| Unschärfe | keine | 509 | 99,02 % | 0,20 % | 0,000 % | 0,000 % |
| Unschärfe | σ 0,2–0,45 | 119 | 99,16 % | 0,00 % | 0,000 % | 0,000 % |
| Unschärfe | σ 0,45–0,7 | 162 | 98,77 % | 0,62 % | 0,000 % | 0,000 % |
| Rauschen | kein | 351 | 98,58 % | 0,29 % | 0,000 % | 0,000 % |
| Rauschen | σ 1–3 | 232 | 99,57 % | 0,00 % | 0,000 % | 0,000 % |
| Rauschen | σ 3–5 | 207 | 99,03 % | 0,48 % | 0,000 % | 0,000 % |
| Kontrast | höher (1,05–1,15) | 275 | 99,64 % | 0,00 % | 0,000 % | 0,000 % |
| Kontrast | niedriger (0,85–0,95) | 239 | 97,91 % | 0,42 % | 0,000 % | 0,000 % |
| Kontrast | normal | 276 | 99,28 % | 0,36 % | 0,000 % | 0,000 % |
| Verdeckung (Szene) | mit Verdeckungselement | 57 | 100,00 % | 0,00 % | 0,000 % | 0,000 % |
| Verdeckung (Szene) | ohne | 733 | 98,91 % | 0,27 % | 0,000 % | 0,000 % |
| Layout | desktop | 508 | 99,41 % | 0,00 % | 0,000 % | 0,000 % |
| Layout | mobile | 282 | 98,23 % | 0,71 % | 0,000 % | 0,000 % |
| Darstellung | dark | 364 | 98,90 % | 0,27 % | 0,000 % | 0,000 % |
| Darstellung | light | 426 | 99,06 % | 0,24 % | 0,000 % | 0,000 % |
| Deck | vierfarbig | 245 | 100,00 % | 0,00 % | 0,000 % | 0,000 % |
| Deck | zweifarbig | 545 | 98,53 % | 0,37 % | 0,000 % | 0,000 % |

### Konfusionsmatrix Rang (val, gewähltes Verfahren)

| Soll \ Ausgabe | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | T | J | Q | K | A | n.e. | n.g. |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **2** | 55 | · | · | · | · | · | · | · | · | · | · | · | · | 2 | · |
| **3** | · | 59 | · | · | · | · | · | · | · | · | · | · | · | · | 3 |
| **4** | · | · | 59 | · | · | · | · | · | · | · | · | · | · | 1 | 3 |
| **5** | · | · | · | 55 | · | · | · | · | · | · | · | · | · | 1 | 5 |
| **6** | · | · | · | · | 60 | · | · | · | · | · | · | · | · | · | 6 |
| **7** | · | · | · | · | · | 56 | · | · | · | · | · | · | · | · | 5 |
| **8** | · | · | · | · | · | · | 71 | · | · | · | · | · | · | · | 10 |
| **9** | · | · | · | · | · | · | · | 55 | · | · | · | · | · | 2 | 5 |
| **T** | · | · | · | · | · | · | · | · | 77 | · | · | · | · | 2 | 7 |
| **J** | · | · | · | · | · | · | · | · | · | 69 | · | · | · | 1 | 6 |
| **Q** | · | · | · | · | · | · | · | · | · | · | 67 | · | · | 2 | 6 |
| **K** | · | · | · | · | · | · | · | · | · | · | · | 54 | · | 3 | 4 |
| **A** | · | · | · | · | · | · | · | · | · | · | · | · | 56 | 3 | 8 |

Zeilen Sollwert, Spalten Ausgabe nach Schwelle; n.e. = nicht erkannt (Sicherheit zu gering/keine Glyphen), n.g. = Karte nicht gefunden

### Konfusionsmatrix Farbe (val, gewähltes Verfahren)

| Soll \ Ausgabe | c | d | h | s | n.e. | n.g. |
|---|---|---|---|---|---|---|
| **c** | 203 | · | · | · | 7 | 15 |
| **d** | · | 174 | · | · | 4 | 19 |
| **h** | · | · | 206 | · | 3 | 9 |
| **s** | · | · | · | 210 | 3 | 25 |

Zeilen Sollwert, Spalten Ausgabe nach Schwelle; n.e. = nicht erkannt (Sicherheit zu gering/keine Glyphen), n.g. = Karte nicht gefunden

## dev4 (Entwicklung 0.4.0)

| Verfahren | offene Karten unverdeckt | vollständig richtig | nicht gefunden | Fehlerrate Rang | Fehlerrate Farbe | falsche Karten | erfunden | Rückseiten gefunden | Pot richtig | Pot falsch | Zeit Median/95 % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| template | 1705 | 90,50 % | 0,29 % | 0,000 % | 0,000 % | 0 | 0 | 99,81 % | 65,26 % | 0 | 205 / 902 ms |
| logreg (gewählt) | 1705 | 90,50 % | 0,29 % | 0,000 % | 0,000 % | 0 | 0 | 99,81 % | 68,42 % | 0 | 204 / 901 ms |
| knn | 1705 | 90,20 % | 0,29 % | 0,000 % | 0,059 % | 1 | 0 | 99,81 % | 68,42 % | 0 | 208 / 904 ms |

Gewähltes Verfahren: teilweise verdeckte offene Karten 238 (vollständig richtig 5,88 %, davon falsch gelesen 0), vollständig verdeckte 2 (akzeptierte Angaben: 0).

Kalibrierung (gewähltes Verfahren, alle gefundenen offenen Karten, vor der Schwelle):

| Merkmal | n | ECE | Brier (mehrklassig) | Brier (Top-Label) |
|---|---|---|---|---|
| Rang | 1718 | 0,0296 | 0,0592 | 0,0295 |
| Farbe | 1718 | 0,0018 | 0,0035 | 0,0018 |

Reliability-Bins Rang: 0.9–1.0: n=1718, Sicherheit 1,000, Trefferquote 0,970

Reliability-Bins Farbe: 0.9–1.0: n=1718, Sicherheit 1,000, Trefferquote 0,998

Pot (gewähltes Verfahren): 330 Bilder, 285 unverdeckt; richtig 68,42 %; Enthaltung (unsicher oder nicht erkannt) 31,58 %; akzeptiert 203, davon falsch 0 (Fehlerrate 0,000 %).

Gründe der Enthaltung (unverdeckte Pots): unsicher: Formprüfung je Glyphe nicht bestanden 59; nicht erkannt: Sicherheit unter der Schwelle 21; nicht erkannt: Format ungültig 5; nicht erkannt: keine Zeile beginnt mit „Pot“ 4; unsicher: Schriftbild weicht von der Trainingsschrift ab 1

Zeit je Bild (Analyse + Entscheidung): Wandzeit Median 204 / 95 % 901 ms; CPU-Zeit Median 95 / 95 % 249 ms.

| Bedingung | Pots unverdeckt | Pot richtig | Enthaltung | akzeptiert | Pot falsch |
|---|---|---|---|---|---|
| dpr_fraktional | 18 | 88,89 % | 11,11 % | 17 | 0 |
| kontrast_gamma | 17 | 100,00 % | 0,00 % | 18 | 0 |
| render_kraeftig | 18 | 94,44 % | 5,56 % | 17 | 0 |
| render_monochrom | 18 | 44,44 % | 55,56 % | 8 | 0 |
| render_ohne_hinting | 19 | 94,74 % | 5,26 % | 18 | 0 |
| render_subpixel | 18 | 100,00 % | 0,00 % | 19 | 0 |
| standard | 102 | 97,06 % | 2,94 % | 104 | 0 |
| sys_carlito | 25 | 8,00 % | 92,00 % | 2 | 0 |
| sys_dejavu | 23 | 0,00 % | 100,00 % | 0 | 0 |
| sys_dmsans | 27 | 0,00 % | 100,00 % | 0 | 0 |

| Bedingung | offene Karten unverdeckt | vollständig richtig | nicht gefunden | Fehlerrate Rang | Fehlerrate Farbe | Rückseiten gefunden | Pot richtig | Pot falsch |
|---|---|---|---|---|---|---|---|---|
| dpr_fraktional | 100 | 100,00 % | 0,00 % | 0,000 % | 0,000 % | 100,00 % | 88,89 % | 0 |
| kontrast_gamma | 126 | 99,21 % | 0,00 % | 0,000 % | 0,000 % | 97,14 % | 100,00 % | 0 |
| render_kraeftig | 96 | 94,79 % | 1,04 % | 0,000 % | 0,000 % | 98,91 % | 94,44 % | 0 |
| render_monochrom | 79 | 100,00 % | 0,00 % | 0,000 % | 0,000 % | 100,00 % | 44,44 % | 0 |
| render_ohne_hinting | 114 | 97,37 % | 0,00 % | 0,000 % | 0,000 % | 100,00 % | 94,74 % | 0 |
| render_subpixel | 106 | 97,17 % | 0,94 % | 0,000 % | 0,000 % | 100,00 % | 100,00 % | 0 |
| standard | 604 | 98,67 % | 0,17 % | 0,000 % | 0,000 % | 100,00 % | 97,06 % | 0 |
| sys_carlito | 170 | 47,06 % | 0,59 % | 0,000 % | 0,000 % | 100,00 % | 8,00 % | 0 |
| sys_dejavu | 128 | 67,97 % | 0,78 % | 0,000 % | 0,000 % | 100,00 % | 0,00 % | 0 |
| sys_dmsans | 182 | 93,96 % | 0,00 % | 0,000 % | 0,000 % | 100,00 % | 0,00 % | 0 |

## Reale Bildschirmfotos des eigenen Trainers

Status: geprüft. 
Erwartete offene Karten 19: richtig 6, nicht erkannt 13, **falsch 0**. Rückseiten 30 von 30 gefunden. Pot: richtig 4, nicht erkannt 1, falsch 0.

- `desktop-tisch.png` (Desktop 1440×900, Darstellung hell, Preflop): hero[0] 8d: richtig, hero[1] Kd: richtig; Pot 1,50
- `tablet-tisch.png` (Tablet 820×1180 (einspaltiges Desktop-Layout), Preflop): hero[0] 4d: nicht erkannt, hero[1] 9d: nicht erkannt; Pot nicht erkannt (Formprüfung je Glyphe nicht bestanden (3:6 Vorlage 0.94<0.95))
- `smartphone-tisch.png` (Smartphone 390×844, Preflop): hero[0] 3c: richtig, hero[1] 2d: richtig; Pot 1,50
- `smartphone-klein-tisch.png` (kleines Smartphone 360×740, Preflop): hero[0] Jd: richtig, hero[1] 2c: richtig; Pot 1,50
- `einzeldatei.png` (Einzeldatei-Version 1280×720, Showdown; alle Karten mitten in der Einblende-Animation (halbtransparent) aufgenommen): hero[0] 3d: nicht erkannt, hero[1] 6c: nicht erkannt, board[0] 7h: nicht erkannt, board[1] 8h: nicht erkannt, board[2] Ks: nicht erkannt, board[3] 7s: nicht erkannt, board[4] Tc: nicht erkannt, s3[0] 9c: nicht erkannt, s3[1] 7d: nicht erkannt, s5[0] 4h: nicht erkannt, s5[1] 7c: nicht erkannt; Pot 11,00

## Ressourcen

Größtes Bild aus test: test-00141 (2243×1338), 367 ms, Spitzenspeicher (tracemalloc) 85,9 MB.

Größtes Bild aus test4s: test4s-00290 (2274×1362), 404 ms, Spitzenspeicher (tracemalloc) 89,1 MB.

Gesamter Auswertungsprozess: max. RSS 477 MB, CPU 373 s, Wandzeit 670 s; Last am Ende 3,52 / 4,81 / 3,90 bei 2 Kernen, nice 15. Zeiten je Bild = Analyse + Entscheidung, ohne Laden des Bildes von der Festplatte; Wandzeit (time_ms) lastabhängig, CPU-Zeit (cpu_ms, time.process_time) weniger lastabhängig; Last am Ende des Laufs: loadavg_end

Modell: `tests/results/vision/tmp/model-v2.npz` (8085525 Bytes, SHA-256 `422f8cc3d8c84b91…`), Trainingsbeispiele: Rang 2021, Farbe 2021, Pot-Glyphen 2814.

