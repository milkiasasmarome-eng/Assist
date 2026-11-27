<!-- Erzeugt mit node tools/memory-power-04.js --tabellen aus tests/results/v04/memory/power-04.json (2026-11-27T23:01:22.467Z); nicht von Hand ändern -->

### T1 Kriterien P1–P7

| Nr. | Ergebnis | bewertet |
|---|---|---|
| P1 | 414 Vergleichsströme, 0 abweichende Hände, 0 abweichende Prüfpunkte | bestanden |
| P2 | belastbar an der Grenze 0,00135 (≤ 0,0025), Bestätigung allein 0,01679 (≤ 0,025), Ausschluss 0,02124 (≤ 0,025) | bestanden |
| P3 | falsche belastbare Schlüsse 0/23, Wilson 0,000–0,143 | offen |
| P4 | gewinner 0/4, alle 0/4, keine 0/4 | offen |
| P5 | jemals ausgeschlossen: gewinner 0/118 (Wilson bis 0,032), alle 0/118 (bis 0,032) | offen |
| P6 | 706/706 Prüfpunkte „beobachtet“ + „unzureichende Daten“ | bestanden |
| P7 | 20/20 Zellen: Vorhersage im Wilson-Intervall | offen |

### T2-gewinner Teststärke „belastbar“ (Regel „gewinner“): Anteil der Läufe [Wilson-95-%-Intervall] (erkannt/Läufe); in Klammern exakte Vorhersage

| Effekt (gemessen) | ρ gemessen [95 %] | s beobachtet | 1.000 Hände | 3.000 Hände | 6.000 Hände | 12.000 Hände | 20.000 Hände |
|---|---|---|---|---|---|---|---|
| 0,15 (0,151) | 1,91 [1,74; 2,10] | 0,254 | 0,00 [0,00; 0,18] (0/17) · 0,00 | 0,00 [0,00; 0,18] (0/17) · 0,00 | 0,00 [0,00; 0,18] (0/17) · 0,00 | 0,00 [0,00; 0,18] (0/17) · 0,00 | 0,00 [0,00; 0,18] (0/17) · 0,00 |
| 0,30 (0,296) | 1,91 [1,82; 2,01] | 0,445 | 0,00 [0,00; 0,09] (0/40) · 0,00 | 0,00 [0,00; 0,09] (0/40) · 0,01 | 0,03 [0,00; 0,13] (1/40) · 0,02 | 0,05 [0,01; 0,17] (2/40) · 0,08 | 0,13 [0,05; 0,26] (5/40) · 0,18 |
| 0,50 (0,501) | 1,82 [1,73; 1,92] | 0,647 | 0,00 [0,00; 0,09] (0/40) · 0,01 | 0,20 [0,10; 0,35] (8/40) · 0,20 | 0,65 [0,50; 0,78] (26/40) · 0,63 | 1,00 [0,91; 1,00] (40/40) · 0,96 | 1,00 [0,91; 1,00] (40/40) · 1,00 |
| 0,70 (0,702) | 1,86 [1,68; 2,05] | 0,814 | 0,07 [0,01; 0,30] (1/15) · 0,08 | 0,80 [0,55; 0,93] (12/15) · 0,80 | 1,00 [0,80; 1,00] (15/15) · 1,00 | 1,00 [0,80; 1,00] (15/15) · 1,00 | 1,00 [0,80; 1,00] (15/15) · 1,00 |

Mittlere Zahl bekannter Premium-Fälle: p = 0,15: 4,5 / 13,2 / 26,7 / 53,8 / 88,0; p = 0,30: 5,0 / 14,4 / 29,5 / 59,2 / 100,3; p = 0,50: 5,5 / 16,9 / 34,0 / 67,8 / 114,7; p = 0,70: 6,5 / 19,5 / 39,1 / 75,8 / 128,0 (je Prüfpunkt).

### T3-gewinner Zeit bis „belastbar“ (Regel „gewinner“): Median (Quartile; 95-%-KI des Medians), nicht erkannt = zensiert

| Effekt | Hände | bekannte Fälle | Hypothese nach Händen |
|---|---|---|---|
| 0,15 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 17) | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 17) | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 17) |
| 0,30 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 40) | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 40) | 14.425 (Q1 3.918, Q3 n. e.; KI 9.013 bis n. e.; n = 40) |
| 0,50 | 4.799 (Q1 3.500, Q3 6.828; KI 4.427 bis 6.473; n = 40) | 26 (Q1 22, Q3 38; KI 23 bis 34; n = 40) | 1.324 (Q1 650, Q3 2.685; KI 864 bis 2.149; n = 40) |
| 0,70 | 2.020 (Q1 1.153, Q3 2.557; KI 1.153 bis 2.557; n = 15) | 13 (Q1 11, Q3 15; KI 11 bis 15; n = 15) | 515 (Q1 281, Q3 883; KI 281 bis 883; n = 15) |

### T2-alle Teststärke „belastbar“ (Regel „alle“): Anteil der Läufe [Wilson-95-%-Intervall] (erkannt/Läufe); in Klammern exakte Vorhersage

| Effekt (gemessen) | ρ gemessen [95 %] | s beobachtet | 1.000 Hände | 3.000 Hände | 6.000 Hände | 12.000 Hände | 20.000 Hände |
|---|---|---|---|---|---|---|---|
| 0,15 (0,151) | 1,97 [1,83; 2,11] | 0,259 | 0,00 [0,00; 0,18] (0/17) · 0,00 | 0,00 [0,00; 0,18] (0/17) · 0,00 | 0,00 [0,00; 0,18] (0/17) · 0,00 | 0,00 [0,00; 0,18] (0/17) · 0,00 | 0,00 [0,00; 0,18] (0/17) · 0,00 |
| 0,30 (0,296) | 1,92 [1,84; 2,00] | 0,446 | 0,00 [0,00; 0,09] (0/40) · 0,00 | 0,00 [0,00; 0,09] (0/40) · 0,01 | 0,05 [0,01; 0,17] (2/40) · 0,04 | 0,15 [0,07; 0,29] (6/40) · 0,13 | 0,25 [0,14; 0,40] (10/40) · 0,30 |
| 0,50 (0,501) | 1,81 [1,74; 1,89] | 0,645 | 0,03 [0,00; 0,13] (1/40) · 0,02 | 0,28 [0,16; 0,43] (11/40) · 0,34 | 0,80 [0,65; 0,90] (32/40) · 0,80 | 1,00 [0,91; 1,00] (40/40) · 0,99 | 1,00 [0,91; 1,00] (40/40) · 1,00 |
| 0,70 (0,702) | 1,87 [1,73; 2,02] | 0,815 | 0,40 [0,20; 0,64] (6/15) · 0,22 | 1,00 [0,80; 1,00] (15/15) · 0,93 | 1,00 [0,80; 1,00] (15/15) · 1,00 | 1,00 [0,80; 1,00] (15/15) · 1,00 | 1,00 [0,80; 1,00] (15/15) · 1,00 ⚠ |

Mittlere Zahl bekannter Premium-Fälle: p = 0,15: 5,7 / 17,4 / 35,8 / 72,6 / 118,0; p = 0,30: 6,4 / 19,4 / 39,9 / 79,4 / 134,8; p = 0,50: 7,5 / 22,1 / 44,4 / 89,1 / 151,9; p = 0,70: 8,9 / 26,6 / 54,0 / 103,1 / 174,4 (je Prüfpunkt).

### T3-alle Zeit bis „belastbar“ (Regel „alle“): Median (Quartile; 95-%-KI des Medians), nicht erkannt = zensiert

| Effekt | Hände | bekannte Fälle | Hypothese nach Händen |
|---|---|---|---|
| 0,15 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 17) | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 17) | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 17) |
| 0,30 | n. e. (Q1 19.728, Q3 n. e.; KI n. e. bis n. e.; n = 40) | n. e. (Q1 132, Q3 n. e.; KI n. e. bis n. e.; n = 40) | 8.947 (Q1 2.959, Q3 18.198; KI 5.236 bis 15.594; n = 40) |
| 0,50 | 4.158 (Q1 2.624, Q3 5.514; KI 3.551 bis 4.971; n = 40) | 32 (Q1 19, Q3 42; KI 24 bis 40; n = 40) | 1.064 (Q1 475, Q3 2.600; KI 796 bis 2.108; n = 40) |
| 0,70 | 1.592 (Q1 736, Q3 1.835; KI 736 bis 1.835; n = 15) | 13 (Q1 11, Q3 15; KI 11 bis 15; n = 15) | 431 (Q1 200, Q3 883; KI 200 bis 883; n = 15) |

### T4 Bekannte Premium-Fälle je 1.000 Hände (λ, Raster) und Gelegenheiten

| Regel | λ |
|---|---|
| gewinner | 5,36 |
| alle | 7,18 |
| keine | 0,00 |

Gelegenheiten „limpPremium“ (alle Klassen) je 1.000 Hände: 157,7.

### T5 Exakt benötigte bekannte Fälle für 50/80/90/95 % Teststärke „belastbar“ (exakt.json)

| wahre Rate p | ρ = 1 | ρ̂ = 1,6052 | ρmax = 2,5923 |
|---|---|---|---|
| 0,15 | s = 0,150: > 800 / > 800 / > 800 / > 800 | s = 0,221: > 800 / > 800 / > 800 / > 800 | s = 0,314: > 800 / > 800 / > 800 / > 800 |
| 0,20 | s = 0,200: > 800 / > 800 / > 800 / > 800 | s = 0,286: > 800 / > 800 / > 800 / > 800 | s = 0,393: 590 / > 800 / > 800 / > 800 |
| 0,30 | s = 0,300: > 800 / > 800 / > 800 / > 800 | s = 0,408: 411 / 646 / 786 / > 800 | s = 0,526: 71 / 114 / 139 / 163 |
| 0,40 | s = 0,400: 493 / 773 / > 800 / > 800 | s = 0,517: 79 / 125 / 153 / 179 | s = 0,633: 30 / 48 / 59 / 68 |
| 0,50 | s = 0,500: 94 / 150 / 184 / 215 | s = 0,616: 34 / 54 / 66 / 77 | s = 0,722: 19 / 28 / 34 / 40 |
| 0,60 | s = 0,600: 38 / 61 / 74 / 87 | s = 0,707: 20 / 30 / 38 / 44 | s = 0,795: 15 / 20 / 24 / 27 |
| 0,70 | s = 0,700: 21 / 32 / 38 / 45 | s = 0,789: 15 / 20 / 24 / 28 | s = 0,858: 11 / 16 / 18 / 20 |
| 0,85 | s = 0,850: 11 / 16 / 18 / 21 | s = 0,901: 11 / 13 / 15 / 17 | s = 0,936: 8 / 11 / 13 / 14 |

### T6 Grenztypen (nominelle Rate 0,15)

| Regel | Typ | wahre Rate | ρ gemessen | s beob. | falsch belastbar | Hypothese | jemals ausgeschlossen | ausgeschlossen bei 6.000 / 12.000 / 20.000 | Zeit bis Ausschluss (Hände) | bek. Fälle bei 20.000 |
|---|---|---|---|---|---|---|---|---|---|---|
| gewinner | tag | 0,141 | 1,85 | 0,232 | 0/6 | 0/6 | 0/6 | 0/6 / 0/6 / 0/6 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 6) | 72,5 |
| alle | tag | 0,141 | 1,90 | 0,236 | 0/6 | 0/6 | 0/6 | 0/6 / 0/6 / 0/6 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 6) | 92,3 |
| keine | tag | 0,141 | – | – | 0/6 | 0/6 | 0/6 | 0/6 / 0/6 / 0/6 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 6) | 0,0 |

### T7 Nulltypen ohne Muster

| Regel | Typ | wahre Rate | ρ gemessen | s beob. | falsch belastbar | Hypothese | jemals ausgeschlossen | ausgeschlossen bei 6.000 / 12.000 / 20.000 | Zeit bis Ausschluss (Hände) | bek. Fälle bei 20.000 |
|---|---|---|---|---|---|---|---|---|---|---|
| gewinner | tag | 0,000 | – | 0,000 | 0/2 | 0/2 | 2/2 | 0/2 / 2/2 / 2/2 | 7.417 (Q1 7.417, Q3 7.728; KI –; n = 2) | 76,5 |
| gewinner | fish | 0,020 | 1,33 | 0,027 | 0/2 | 0/2 | 2/2 | 0/2 / 1/2 / 2/2 | 8.448 (Q1 8.448, Q3 9.468; KI –; n = 2) | 75,0 |
| alle | tag | 0,000 | – | 0,000 | 0/2 | 0/2 | 2/2 | 2/2 / 2/2 / 2/2 | 5.189 (Q1 5.189, Q3 5.834; KI –; n = 2) | 97,0 |
| alle | fish | 0,020 | 2,22 | 0,044 | 0/2 | 0/2 | 2/2 | 0/2 / 1/2 / 1/2 | 9.357 (Q1 9.357, Q3 9.779; KI –; n = 2) | 103,0 |
| keine | tag | 0,000 | – | – | 0/2 | 0/2 | 0/2 | 0/2 / 0/2 / 0/2 | n. e. (Q1 n. e., Q3 n. e.; KI –; n = 2) | 0,0 |
| keine | fish | 0,020 | – | – | 0/2 | 0/2 | 0/2 | 0/2 / 0/2 / 0/2 | n. e. (Q1 n. e., Q3 n. e.; KI –; n = 2) | 0,0 |

### T8 Muster beginnt bei Hand 10.000

| Effekt | Regel | wahre Rate vor / nach | Angabe bei Beginn | veraltete Ausschlüsse: Dauer (Hände) | erkannt nach 2.000 / 10.000 Händen | Verzögerung bis „belastbar“ (Hände nach Beginn) | Vergleich: von Beginn an, erkannt bis 10.000 |
|---|---|---|---|---|---|---|---|
| 0.5 | gewinner | 0,000 / 0,505 | ausgeschlossen 11, unzureichende Daten 5 | 176 (Q1 29, Q3 223; KI 26 bis 231; n = 11) | 0,00 [0,00; 0,19] (0/16) · 0,00 [0,00; 0,19] (0/16) | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 16) | 1,00 [0,91; 1,00] (40/40) |
| 0.5 | alle | 0,000 / 0,505 | ausgeschlossen 16 | 130 (Q1 93, Q3 252; KI 93 bis 262; n = 16) | 0,00 [0,00; 0,19] (0/16) · 0,06 [0,01; 0,28] (1/16) | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 16) | 1,00 [0,91; 1,00] (40/40) |

### T11 Umfang und Rechenzeit

Ausgeführt 138 von 350 geplanten Läufen; nicht ausgeführt: raster-0.85, beginn-0.85, ende.

| Teil | Läufe | CPU-s | vollständig |
|---|---|---|---|
| beginn-0.5 | 16 | 23 | ja |
| grenze | 6 | 10 | nein (fehlend 36, doppelt 0) |
| null | 4 | 9 | nein (fehlend 56, doppelt 0) |
| raster-0.15 | 17 | 26 | nein (fehlend 23, doppelt 0) |
| raster-0.3 | 40 | 55 | ja |
| raster-0.5 | 40 | 69 | ja |
| raster-0.7 | 15 | 29 | nein (fehlend 25, doppelt 0) |
| gesamt | 138 | 221 (3,7 min) | |

