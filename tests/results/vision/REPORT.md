# Modul B – Computer Vision Research: Auswertungsbericht

Automatisch erzeugt von `vision/evaluate.py` (2026-11-27T13:23:42+01:00), Modulversion 0.3.0, Modus **abschluss**.

Datensatz: `vision/dataset/manifest-v1.json` (SHA-256 `0945a4db885c1a4c…`), Bilder: train 400, val 150, test 250, robust 300, test2 240, test2b 270. Prüfsummen: 1598 in Ordnung, 0 abweichend, 0 fehlend.

Nur synthetische Bilder der eigenen PokerTrainer-Oberfläche und reale Bildschirmfotos des eigenen Trainers; keine Live-Erfassung.

## Abnahmekriterien (vor dem Abschlusslauf festgelegt)

| ID | Kriterium | Grenze | Ergebnis | Status |
|---|---|---|---|---|
| K1 | Saubere Testbilder: vollständig richtig erkannte unverdeckte offene Karten | ≥ 0,99 | 1,0000 | bestanden |
| K2 | Standard-Testsplit: vollständig richtig erkannte unverdeckte offene Karten | ≥ 0,97 | 0,9869 | bestanden |
| K3 | Standard-Testsplit: Fehlerrate akzeptierter Merkmale (Maximum aus Rang und Farbe) | ≤ 0,005 | 0,0008 | bestanden |
| K4 | Test + Robustheit: erfundene Karten (akzeptierte Angaben ohne Sollkarte oder auf Rückseiten) | ≤ 0 | 0 | bestanden |
| K5 | Test + Robustheit: akzeptierte Angaben zu vollständig verdeckten Karten | ≤ 0 | 0 | bestanden |
| K6 | Standard-Testsplit: ECE der Sicherheit (Maximum aus Rang und Farbe) | ≤ 0,03 | 0,0023 | bestanden |
| K7 | Robustheitssplit: Fehlerrate akzeptierter Merkmale je Bedingung (Maximum) | ≤ 0,02 | 0,0000 | bestanden |
| K8 | Pot (Standard-Testsplit, unverdeckt): richtig gelesen | ≥ 0,95 | 0,9263 | **nicht bestanden** |
| K9 | Pot (Test + Robustheit): Fehlerrate akzeptierter Pot-Werte | ≤ 0,005 | 0,0000 | bestanden |
| K10 | Laufzeit je Bild (gewähltes Verfahren, Standard-Testsplit): Median in ms | ≤ 300 | 262,4000 | bestanden |
| K11 | Laufzeit je Bild: 95-%-Quantil in ms | ≤ 1000 | 1120,2000 | **nicht bestanden** |
| K12 | Speicher eines Erkennungsaufrufs (größtes Testbild, tracemalloc) in MB | ≤ 250 | 85,9000 | bestanden |
| K13 | Reale Bildschirmfotos des eigenen Trainers: falsch akzeptierte Werte | ≤ 0 | 0 | bestanden |
| K14 | Prüfsummen: abweichende oder fehlende Bilder | ≤ 0 | 0 | bestanden |
| K15 | test2 (alle Bedingungen): Fehlerrate akzeptierter Pot-Werte | ≤ 0,005 | 0,0000 | bestanden |
| K16 | test2, fremde Schriftarten (DejaVu, Carlito, DM Sans): falsch akzeptierte Pot-Werte | ≤ 0 | 0 | bestanden |
| K17 | test2: erfundene Karten und akzeptierte Angaben auf Rückseiten | ≤ 0 | 0 | bestanden |
| K18 | test2: Fehlerrate akzeptierter Kartenmerkmale (Maximum aus Rang und Farbe) | ≤ 0,005 | 0,0000 | bestanden |
| K19 | test2b (alle Bedingungen): Fehlerrate akzeptierter Pot-Werte | ≤ 0,005 | 0,0066 | **nicht bestanden** |
| K20 | test2b, starke Skalierung: falsch akzeptierte Pot-Werte | ≤ 0 | 0 | bestanden |
| K21 | test2b, Standardbedingungen: Pot richtig gelesen (unverdeckt) | ≥ 0,9 | 0,9259 | bestanden |

## Verfahrensvergleich

Auswahl auf den Validierungsdaten: **logreg** (höchste Summe aus Quote vollständig richtig erkannter unverdeckter Karten und Quote richtig gelesener unverdeckter Pots, unter Einhaltung des Zielrisikos; bei Gleichstand kleinere ECE).

| Verfahren | val: richtig (unverdeckt) | val: max. Fehlerrate | val: max. ECE | Schwellen Rang/Farbe/Pot |
|---|---|---|---|---|
| template | 98,99 % | 0,000 % | 0,0001 | 0,8000 / 0,8000 / 0,8000 |
| logreg | 98,99 % | 0,000 % | 0,0025 | 0,8000 / 0,8000 / 0,8000 |
| knn | 98,99 % | 0,000 % | 0,0031 | 0,8000 / 0,8000 / 0,8000 |

## Standard-Testsplit

| Verfahren | offene Karten unverdeckt | vollständig richtig | nicht gefunden | Fehlerrate Rang | Fehlerrate Farbe | falsche Karten | erfunden | Rückseiten gefunden | Pot richtig | Pot falsch | Zeit Median/95 % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| template | 1293 | 98,69 % | 0,31 % | 0,000 % | 0,077 % | 1 | 0 | 100,00 % | 59,45 % | 0 | 259 / 1124 ms |
| logreg (gewählt) | 1293 | 98,69 % | 0,31 % | 0,000 % | 0,077 % | 1 | 0 | 100,00 % | 92,63 % | 0 | 262 / 1120 ms |
| knn | 1293 | 98,53 % | 0,31 % | 0,000 % | 0,077 % | 1 | 0 | 100,00 % | 90,32 % | 0 | 264 / 1127 ms |

Gewähltes Verfahren: teilweise verdeckte offene Karten 174 (vollständig richtig 6,90 %, davon falsch gelesen 1), vollständig verdeckte 2 (akzeptierte Angaben: 0).

Saubere Bilder (ohne Skalierung, Unschärfe, Rauschen, JPEG, Verdeckungselement): 80 unverdeckte offene Karten, vollständig richtig 100,00 %.

Kalibrierung (gewähltes Verfahren, alle gefundenen offenen Karten, vor der Schwelle):

| Merkmal | n | ECE | Brier (mehrklassig) | Brier (Top-Label) |
|---|---|---|---|---|
| Rang | 1303 | 0,0008 | 0,0015 | 0,0008 |
| Farbe | 1303 | 0,0023 | 0,0046 | 0,0023 |

Reliability-Bins Rang: 0.9–1.0: n=1303, Sicherheit 1,000, Trefferquote 0,999

Reliability-Bins Farbe: 0.9–1.0: n=1303, Sicherheit 1,000, Trefferquote 0,998

### Robustheit je Bedingung im Standard-Testsplit (gewähltes Verfahren)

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

### Konfusionsmatrix Rang (Standard-Testsplit, gewähltes Verfahren)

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

### Konfusionsmatrix Farbe (Standard-Testsplit, gewähltes Verfahren)

| Soll \ Ausgabe | c | d | h | s | n.e. | n.g. |
|---|---|---|---|---|---|---|
| **c** | 329 | · | · | · | 11 | 34 |
| **d** | · | 312 | · | · | 8 | 31 |
| **h** | · | · | 318 | · | 11 | 43 |
| **s** | · | 1 | · | 336 | 6 | 29 |

Zeilen Sollwert, Spalten Ausgabe nach Schwelle; n.e. = nicht erkannt (Sicherheit zu gering/keine Glyphen), n.g. = Karte nicht gefunden

Falsch akzeptierte Karten (max. 50): test-00032 board 2s→2d (verdeckt 0,08)

## Robustheitssplit (im Training nicht vorkommende Bedingungen)

| Verfahren | offene Karten unverdeckt | vollständig richtig | nicht gefunden | Fehlerrate Rang | Fehlerrate Farbe | falsche Karten | erfunden | Rückseiten gefunden | Pot richtig | Pot falsch | Zeit Median/95 % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| template | 1488 | 86,09 % | 8,87 % | 0,000 % | 0,221 % | 3 | 0 | 86,57 % | 55,73 % | 0 | 332 / 1311 ms |
| logreg (gewählt) | 1488 | 86,09 % | 8,87 % | 0,000 % | 0,000 % | 0 | 0 | 86,57 % | 75,49 % | 0 | 332 / 1314 ms |
| knn | 1488 | 85,95 % | 8,87 % | 0,000 % | 0,295 % | 4 | 0 | 86,57 % | 77,08 % | 0 | 342 / 1315 ms |

Gewähltes Verfahren: teilweise verdeckte offene Karten 190 (vollständig richtig 5,26 %, davon falsch gelesen 0), vollständig verdeckte 13 (akzeptierte Angaben: 0).

Kalibrierung (gewähltes Verfahren, alle gefundenen offenen Karten, vor der Schwelle):

| Merkmal | n | ECE | Brier (mehrklassig) | Brier (Top-Label) |
|---|---|---|---|---|
| Rang | 1365 | 0,0029 | 0,0059 | 0,0029 |
| Farbe | 1365 | 0,0037 | 0,0073 | 0,0037 |

Reliability-Bins Rang: 0.9–1.0: n=1365, Sicherheit 1,000, Trefferquote 0,997

Reliability-Bins Farbe: 0.9–1.0: n=1365, Sicherheit 1,000, Trefferquote 0,996

| Bedingung | offene Karten unverdeckt | vollständig richtig | nicht gefunden | Fehlerrate Rang | Fehlerrate Farbe | Rückseiten gefunden | Pot richtig | Pot falsch |
|---|---|---|---|---|---|---|---|---|
| aufloesung_hoch | 140 | 100,00 % | 0,00 % | 0,000 % | 0,000 % | 100,00 % | 100,00 % | 0 |
| aufloesung_niedrig | 140 | 87,14 % | 0,00 % | 0,000 % | 0,000 % | 100,00 % | 59,26 % | 0 |
| einblenden | 136 | 24,27 % | 75,73 % | 0,000 % | 0,000 % | 11,49 % | 100,00 % | 0 |
| jpeg_stark | 166 | 98,80 % | 0,60 % | 0,000 % | 0,000 % | 100,00 % | 100,00 % | 0 |
| kombiniert | 144 | 97,22 % | 0,00 % | 0,000 % | 0,000 % | 98,68 % | 40,74 % | 0 |
| kontrast_helligkeit | 146 | 99,31 % | 0,00 % | 0,000 % | 0,000 % | 98,57 % | 96,30 % | 0 |
| rauschen_stark | 175 | 84,57 % | 15,43 % | 0,000 % | 0,000 % | 76,79 % | 82,14 % | 0 |
| skalierung | 166 | 92,77 % | 0,60 % | 0,000 % | 0,000 % | 100,00 % | 68,00 % | 0 |
| unschaerfe_stark | 169 | 76,33 % | 0,00 % | 0,000 % | 0,000 % | 99,02 % | 19,23 % | 0 |
| verdeckung_stark | 106 | 100,00 % | 0,00 % | 0,000 % | 0,000 % | 100,00 % | 100,00 % | 0 |

## Reale Bildschirmfotos des eigenen Trainers

Status: teilweise geprüft. 
Erwartete offene Karten 0: richtig 0, nicht erkannt 0, **falsch 0**. Rückseiten 0 von 0 gefunden. Pot: richtig 0, nicht erkannt 0, falsch 0.

- `tests/results/screens/desktop-tisch.png`: nicht geprüft (Prüfsumme weicht ab)
- `tests/results/screens/tablet-tisch.png`: nicht geprüft (Prüfsumme weicht ab)
- `tests/results/screens/smartphone-tisch.png`: nicht geprüft (Prüfsumme weicht ab)
- `tests/results/screens/smartphone-klein-tisch.png`: nicht geprüft (Prüfsumme weicht ab)
- `tests/results/screens/einzeldatei.png`: nicht geprüft (Prüfsumme weicht ab)

## Ressourcen

Größtes Testbild test-00141 (2243×1338): 1820 ms, Spitzenspeicher (tracemalloc) 85,9 MB. Gesamter Auswertungsprozess: max. RSS 425 MB, CPU 306 s, Wandzeit 778 s. Zeiten je Bild = Analyse + Entscheidung, ohne Laden des Bildes von der Festplatte; Rechner mit 2 Kernen, nice 10, parallel laufende andere Arbeiten

Modell: `tests/results/vision/tmp/model-v1.npz` (7874439 Bytes, SHA-256 `dc08c1aedd60f363…`), Trainingsbeispiele: Rang 2021, Farbe 2021, Pot-Glyphen 2621.

