<!-- Erzeugt mit node tools/memory-power-04.js --tabellen aus tests/results/v04/memory/power-04.json (2026-11-28T00:47:47.937Z); nicht von Hand ändern -->

### T1 Kriterien P1–P7

| Nr. | Ergebnis | bewertet |
|---|---|---|
| P1 | 1050 Vergleichsströme, 0 abweichende Hände, 0 abweichende Prüfpunkte | bestanden |
| P2 | belastbar an der Grenze 0,00135 (≤ 0,0025), Bestätigung allein 0,01679 (≤ 0,025), Ausschluss 0,02124 (≤ 0,025) | bestanden |
| P3 | falsche belastbare Schlüsse 0/82, Wilson 0,000–0,045 | bestanden |
| P4 | gewinner 0/60, alle 0/60, keine 0/60 | bestanden |
| P5 | jemals ausgeschlossen: gewinner 0/242 (Wilson bis 0,016), alle 0/242 (bis 0,016) | bestanden |
| P6 | 1814/1814 Prüfpunkte „beobachtet“ + „unzureichende Daten“ | bestanden |
| P7 | 25/25 Zellen: Vorhersage im Wilson-Intervall | bestanden |

### T2-gewinner Teststärke „belastbar“ (Regel „gewinner“): Anteil der Läufe [Wilson-95-%-Intervall] (erkannt/Läufe); in Klammern exakte Vorhersage

| Effekt (gemessen) | ρ gemessen [95 %] | s beobachtet | 1.000 Hände | 3.000 Hände | 6.000 Hände | 12.000 Hände | 20.000 Hände |
|---|---|---|---|---|---|---|---|
| 0,15 (0,153) | 1,92 [1,80; 2,03] | 0,257 | 0,00 [0,00; 0,09] (0/40) · 0,00 | 0,00 [0,00; 0,09] (0/40) · 0,00 | 0,00 [0,00; 0,09] (0/40) · 0,00 | 0,00 [0,00; 0,09] (0/40) · 0,00 | 0,00 [0,00; 0,09] (0/40) · 0,00 |
| 0,30 (0,296) | 1,91 [1,82; 2,01] | 0,445 | 0,00 [0,00; 0,09] (0/40) · 0,00 | 0,00 [0,00; 0,09] (0/40) · 0,01 | 0,03 [0,00; 0,13] (1/40) · 0,02 | 0,05 [0,01; 0,17] (2/40) · 0,08 | 0,13 [0,05; 0,26] (5/40) · 0,18 |
| 0,50 (0,501) | 1,82 [1,73; 1,92] | 0,647 | 0,00 [0,00; 0,09] (0/40) · 0,01 | 0,20 [0,10; 0,35] (8/40) · 0,20 | 0,65 [0,50; 0,78] (26/40) · 0,63 | 1,00 [0,91; 1,00] (40/40) · 0,96 | 1,00 [0,91; 1,00] (40/40) · 1,00 |
| 0,70 (0,704) | 1,92 [1,80; 2,04] | 0,820 | 0,07 [0,03; 0,20] (3/40) · 0,08 | 0,80 [0,65; 0,90] (32/40) · 0,83 | 1,00 [0,91; 1,00] (40/40) · 1,00 | 1,00 [0,91; 1,00] (40/40) · 1,00 | 1,00 [0,91; 1,00] (40/40) · 1,00 |
| 0,85 (0,846) | 1,88 [1,73; 2,04] | 0,911 | 0,17 [0,09; 0,32] (7/40) · 0,17 | 0,95 [0,83; 0,99] (38/40) · 0,97 | 1,00 [0,91; 1,00] (40/40) · 1,00 | 1,00 [0,91; 1,00] (40/40) · 1,00 | 1,00 [0,91; 1,00] (40/40) · 1,00 |

Mittlere Zahl bekannter Premium-Fälle: p = 0,15: 4,5 / 13,4 / 27,0 / 53,8 / 88,0; p = 0,30: 5,0 / 14,4 / 29,5 / 59,2 / 100,3; p = 0,50: 5,5 / 16,9 / 34,0 / 67,8 / 114,7; p = 0,70: 6,8 / 19,9 / 39,5 / 77,3 / 129,8; p = 0,85: 6,8 / 20,1 / 43,0 / 83,9 / 137,5 (je Prüfpunkt).

### T3-gewinner Zeit bis „belastbar“ (Regel „gewinner“): Median (Quartile; 95-%-KI des Medians), nicht erkannt = zensiert

| Effekt | Hände | bekannte Fälle | Hypothese nach Händen |
|---|---|---|---|
| 0,15 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 40) | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 40) | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 40) |
| 0,30 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 40) | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 40) | 14.425 (Q1 3.918, Q3 n. e.; KI 9.013 bis n. e.; n = 40) |
| 0,50 | 4.799 (Q1 3.500, Q3 6.828; KI 4.427 bis 6.473; n = 40) | 26 (Q1 22, Q3 38; KI 23 bis 34; n = 40) | 1.324 (Q1 650, Q3 2.685; KI 864 bis 2.149; n = 40) |
| 0,70 | 2.006 (Q1 1.491, Q3 2.557; KI 1.609 bis 2.273; n = 40) | 13 (Q1 11, Q3 16; KI 11 bis 15; n = 40) | 569 (Q1 405, Q3 936; KI 497 bis 756; n = 40) |
| 0,85 | 1.377 (Q1 1.109, Q3 1.741; KI 1.170 bis 1.599; n = 40) | 11 (Q1 8, Q3 11; KI 8 bis 11; n = 40) | 451 (Q1 298, Q3 625; KI 335 bis 581; n = 40) |

### T2-alle Teststärke „belastbar“ (Regel „alle“): Anteil der Läufe [Wilson-95-%-Intervall] (erkannt/Läufe); in Klammern exakte Vorhersage

| Effekt (gemessen) | ρ gemessen [95 %] | s beobachtet | 1.000 Hände | 3.000 Hände | 6.000 Hände | 12.000 Hände | 20.000 Hände |
|---|---|---|---|---|---|---|---|
| 0,15 (0,153) | 1,94 [1,85; 2,03] | 0,259 | 0,00 [0,00; 0,09] (0/40) · 0,00 | 0,00 [0,00; 0,09] (0/40) · 0,00 | 0,00 [0,00; 0,09] (0/40) · 0,00 | 0,00 [0,00; 0,09] (0/40) · 0,00 | 0,00 [0,00; 0,09] (0/40) · 0,00 |
| 0,30 (0,296) | 1,92 [1,84; 2,00] | 0,446 | 0,00 [0,00; 0,09] (0/40) · 0,00 | 0,00 [0,00; 0,09] (0/40) · 0,01 | 0,05 [0,01; 0,17] (2/40) · 0,04 | 0,15 [0,07; 0,29] (6/40) · 0,13 | 0,25 [0,14; 0,40] (10/40) · 0,30 |
| 0,50 (0,501) | 1,81 [1,74; 1,89] | 0,645 | 0,03 [0,00; 0,13] (1/40) · 0,02 | 0,28 [0,16; 0,43] (11/40) · 0,34 | 0,80 [0,65; 0,90] (32/40) · 0,80 | 1,00 [0,91; 1,00] (40/40) · 0,99 | 1,00 [0,91; 1,00] (40/40) · 1,00 |
| 0,70 (0,704) | 1,87 [1,78; 1,97] | 0,817 | 0,38 [0,24; 0,53] (15/40) · 0,25 | 0,97 [0,87; 1,00] (39/40) · 0,95 | 1,00 [0,91; 1,00] (40/40) · 1,00 | 1,00 [0,91; 1,00] (40/40) · 1,00 | 1,00 [0,91; 1,00] (40/40) · 1,00 |
| 0,85 (0,846) | 1,85 [1,74; 1,98] | 0,910 | 0,30 [0,18; 0,45] (12/40) · 0,37 | 1,00 [0,91; 1,00] (40/40) · 1,00 | 1,00 [0,91; 1,00] (40/40) · 1,00 | 1,00 [0,91; 1,00] (40/40) · 1,00 | 1,00 [0,91; 1,00] (40/40) · 1,00 |

Mittlere Zahl bekannter Premium-Fälle: p = 0,15: 5,8 / 17,5 / 35,5 / 72,0 / 117,3; p = 0,30: 6,4 / 19,4 / 39,9 / 79,4 / 134,8; p = 0,50: 7,5 / 22,1 / 44,4 / 89,1 / 151,9; p = 0,70: 9,3 / 27,3 / 53,8 / 104,5 / 175,3; p = 0,85: 8,6 / 25,6 / 55,2 / 109,9 / 181,7 (je Prüfpunkt).

### T3-alle Zeit bis „belastbar“ (Regel „alle“): Median (Quartile; 95-%-KI des Medians), nicht erkannt = zensiert

| Effekt | Hände | bekannte Fälle | Hypothese nach Händen |
|---|---|---|---|
| 0,15 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 40) | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 40) | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 40) |
| 0,30 | n. e. (Q1 19.728, Q3 n. e.; KI n. e. bis n. e.; n = 40) | n. e. (Q1 132, Q3 n. e.; KI n. e. bis n. e.; n = 40) | 8.947 (Q1 2.959, Q3 18.198; KI 5.236 bis 15.594; n = 40) |
| 0,50 | 4.158 (Q1 2.624, Q3 5.514; KI 3.551 bis 4.971; n = 40) | 32 (Q1 19, Q3 42; KI 24 bis 40; n = 40) | 1.064 (Q1 475, Q3 2.600; KI 796 bis 2.108; n = 40) |
| 0,70 | 1.552 (Q1 804, Q3 1.911; KI 920 bis 1.835; n = 40) | 13 (Q1 11, Q3 17; KI 11 bis 16; n = 40) | 439 (Q1 215, Q3 799; KI 282 bis 684; n = 40) |
| 0,85 | 1.121 (Q1 929, Q3 1.352; KI 1.050 bis 1.289; n = 40) | 11 (Q1 8, Q3 13; KI 8 bis 11; n = 40) | 408 (Q1 250, Q3 492; KI 316 bis 457; n = 40) |

### T4 Bekannte Premium-Fälle je 1.000 Hände (λ, Raster) und Gelegenheiten

| Regel | λ |
|---|---|
| gewinner | 5,70 |
| alle | 7,61 |
| keine | 0,00 |

Gelegenheiten „limpPremium“ (alle Klassen) je 1.000 Hände: 157,4.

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
| gewinner | tag | 0,143 | 1,83 | 0,234 | 0/14 | 0/14 | 0/14 | 0/14 / 0/14 / 0/14 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 14) | 72,4 |
| gewinner | nit | 0,151 | 1,72 | 0,234 | 0/14 | 0/14 | 0/14 | 0/14 / 0/14 / 0/14 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 14) | 73,7 |
| gewinner | lag | 0,150 | 1,86 | 0,248 | 0/14 | 0/14 | 0/14 | 0/14 / 0/14 / 0/14 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 14) | 75,8 |
| alle | tag | 0,143 | 1,90 | 0,241 | 0/14 | 0/14 | 0/14 | 0/14 / 0/14 / 0/14 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 14) | 94,7 |
| alle | nit | 0,151 | 1,72 | 0,234 | 0/14 | 0/14 | 0/14 | 0/14 / 0/14 / 0/14 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 14) | 93,3 |
| alle | lag | 0,150 | 1,80 | 0,241 | 0/14 | 0/14 | 0/14 | 0/14 / 0/14 / 0/14 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 14) | 97,6 |
| keine | tag | 0,143 | – | – | 0/14 | 0/14 | 0/14 | 0/14 / 0/14 / 0/14 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 14) | 0,0 |
| keine | nit | 0,151 | – | – | 0/14 | 0/14 | 0/14 | 0/14 / 0/14 / 0/14 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 14) | 0,0 |
| keine | lag | 0,150 | – | – | 0/14 | 0/14 | 0/14 | 0/14 / 0/14 / 0/14 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 14) | 0,0 |

### T7 Nulltypen ohne Muster

| Regel | Typ | wahre Rate | ρ gemessen | s beob. | falsch belastbar | Hypothese | jemals ausgeschlossen | ausgeschlossen bei 6.000 / 12.000 / 20.000 | Zeit bis Ausschluss (Hände) | bek. Fälle bei 20.000 |
|---|---|---|---|---|---|---|---|---|---|---|
| gewinner | tag | 0,000 | – | 0,000 | 0/10 | 0/10 | 10/10 | 0/10 / 9/10 / 10/10 | 9.556 (Q1 9.257, Q3 10.346; KI 7.728 bis 10.532; n = 10) | 70,4 |
| gewinner | nit | 0,000 | – | 0,000 | 0/10 | 0/10 | 10/10 | 0/10 / 10/10 / 10/10 | 9.287 (Q1 8.590, Q3 10.342; KI 7.590 bis 11.581; n = 10) | 65,0 |
| gewinner | lag | 0,000 | – | 0,000 | 0/10 | 0/10 | 10/10 | 1/10 / 8/10 / 10/10 | 9.322 (Q1 8.668, Q3 10.742; KI 6.841 bis 12.107; n = 10) | 69,0 |
| gewinner | fish | 0,018 | 1,77 | 0,032 | 0/10 | 0/10 | 8/10 | 0/10 / 2/10 / 8/10 | 10.455 (Q1 9.468, Q3 14.311; KI 8.448 bis n. e.; n = 10) | 76,1 |
| gewinner | calling | 0,000 | – | 0,000 | 0/10 | 0/10 | 10/10 | 1/10 / 9/10 / 10/10 | 8.230 (Q1 6.971, Q3 9.630; KI 6.794 bis 10.879; n = 10) | 79,4 |
| gewinner | maniac | 0,000 | – | 0,000 | 0/10 | 0/10 | 10/10 | 0/10 / 7/10 / 10/10 | 10.784 (Q1 8.450, Q3 12.654; KI 7.657 bis 12.764; n = 10) | 61,5 |
| alle | tag | 0,000 | – | 0,000 | 0/10 | 0/10 | 10/10 | 3/10 / 10/10 / 10/10 | 6.579 (Q1 5.834, Q3 7.750; KI 5.712 bis 8.790; n = 10) | 91,8 |
| alle | nit | 0,000 | – | 0,000 | 0/10 | 0/10 | 10/10 | 2/10 / 10/10 / 10/10 | 6.887 (Q1 6.154, Q3 8.052; KI 5.944 bis 8.304; n = 10) | 84,4 |
| alle | lag | 0,000 | – | 0,000 | 0/10 | 0/10 | 10/10 | 2/10 / 10/10 / 10/10 | 7.469 (Q1 6.581, Q3 8.768; KI 5.832 bis 9.172; n = 10) | 88,7 |
| alle | fish | 0,018 | 2,01 | 0,036 | 0/10 | 0/10 | 8/10 | 0/10 / 4/10 / 7/10 | 9.608 (Q1 9.141, Q3 16.502; KI 8.122 bis n. e.; n = 10) | 103,6 |
| alle | calling | 0,000 | – | 0,000 | 0/10 | 0/10 | 10/10 | 7/10 / 10/10 / 10/10 | 5.419 (Q1 5.183, Q3 7.871; KI 4.460 bis 7.916; n = 10) | 111,9 |
| alle | maniac | 0,000 | – | 0,000 | 0/10 | 0/10 | 10/10 | 1/10 / 10/10 / 10/10 | 7.663 (Q1 6.835, Q3 9.061; KI 6.128 bis 9.759; n = 10) | 83,1 |
| keine | tag | 0,000 | – | – | 0/10 | 0/10 | 0/10 | 0/10 / 0/10 / 0/10 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 10) | 0,0 |
| keine | nit | 0,000 | – | – | 0/10 | 0/10 | 0/10 | 0/10 / 0/10 / 0/10 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 10) | 0,0 |
| keine | lag | 0,000 | – | – | 0/10 | 0/10 | 0/10 | 0/10 / 0/10 / 0/10 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 10) | 0,0 |
| keine | fish | 0,018 | – | – | 0/10 | 0/10 | 0/10 | 0/10 / 0/10 / 0/10 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 10) | 0,0 |
| keine | calling | 0,000 | – | – | 0/10 | 0/10 | 0/10 | 0/10 / 0/10 / 0/10 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 10) | 0,0 |
| keine | maniac | 0,000 | – | – | 0/10 | 0/10 | 0/10 | 0/10 / 0/10 / 0/10 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 10) | 0,0 |

### T8 Muster beginnt bei Hand 10.000

| Effekt | Regel | wahre Rate vor / nach | Angabe bei Beginn | veraltete Ausschlüsse: Dauer (Hände) | erkannt nach 2.000 / 10.000 Händen | Verzögerung bis „belastbar“ (Hände nach Beginn) | Vergleich: von Beginn an, erkannt bis 10.000 |
|---|---|---|---|---|---|---|---|
| 0.85 | gewinner | 0,000 / 0,843 | ausgeschlossen 14, unzureichende Daten 2 | 104 (Q1 56, Q3 215; KI 33 bis 318; n = 14) | 0,00 [0,00; 0,19] (0/16) · 1,00 [0,81; 1,00] (16/16) | 6.511 (Q1 6.147, Q3 7.741; KI 6.147 bis 8.439; n = 16) | 1,00 [0,91; 1,00] (40/40) |
| 0.85 | alle | 0,000 / 0,843 | ausgeschlossen 16 | 212 (Q1 85, Q3 255; KI 85 bis 256; n = 16) | 0,00 [0,00; 0,19] (0/16) · 1,00 [0,81; 1,00] (16/16) | 6.197 (Q1 5.641, Q3 6.575; KI 5.641 bis 6.814; n = 16) | 1,00 [0,91; 1,00] (40/40) |
| 0.5 | gewinner | 0,000 / 0,505 | ausgeschlossen 11, unzureichende Daten 5 | 176 (Q1 29, Q3 223; KI 26 bis 231; n = 11) | 0,00 [0,00; 0,19] (0/16) · 0,00 [0,00; 0,19] (0/16) | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 16) | 1,00 [0,91; 1,00] (40/40) |
| 0.5 | alle | 0,000 / 0,505 | ausgeschlossen 16 | 130 (Q1 93, Q3 252; KI 93 bis 262; n = 16) | 0,00 [0,00; 0,19] (0/16) · 0,06 [0,01; 0,28] (1/16) | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 16) | 1,00 [0,91; 1,00] (40/40) |

### T9 Muster endet bei Hand 8.000

| Regel | wahre Rate vor / nach | belastbar vor dem Ende | „verändert“ bis 20.000 | Hände bis „verändert“ nach dem Ende | Überwachungsfälle vor dem Ende | Angabe bei 20.000 |
|---|---|---|---|---|---|---|
| gewinner | 0,835 / 0,000 | 1,00 [0,81; 1,00] (16/16) | 0,00 [0,00; 0,19] (0/16) | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 16) | 42 (Q1 38, Q3 47; KI 38 bis 47; n = 16) | vorhanden 16 |
| alle | 0,835 / 0,000 | 1,00 [0,81; 1,00] (16/16) | 0,00 [0,00; 0,19] (0/16) | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 16) | 64 (Q1 58, Q3 66; KI 58 bis 68; n = 16) | vorhanden 16 |

### T10 Pause von 365 Tagen nach Hand 8.000 (Muster endet dort)

Gezielte Muster mit und ohne Pause identisch (Status, Angabe, Prüfpunkte): 16/16 Läufe.

| Kennzahl | Hände nach der Pause | ohne Pause: lifetime / Relevanz | mit Pause: Relevanz | Gewicht älterer Beobachtungen (Vorwert → Posterior) |
|---|---|---|---|---|
| openLimp | 200 | 0,0215 / 0,0137 | 0,0073 | 0,200 → 0,314 |
| pfr | 200 | 0,1327 / 0,1354 | 0,1394 | 0,200 → 0,300 |
| vpip | 200 | 0,1810 / 0,1795 | 0,1810 | 0,200 → 0,305 |
| openLimp | 2000 | 0,0177 / 0,0002 | 0,0001 | 0,200 → 0,265 |
| pfr | 2000 | 0,1354 / 0,1484 | 0,1485 | 0,200 → 0,266 |
| vpip | 2000 | 0,1816 / 0,1857 | 0,1858 | 0,200 → 0,259 |

openLimp nach dem Ende des Musters (neue Phase, 2.000 Hände): 0,0000.

### T11 Umfang und Rechenzeit

Ausgeführt 350 von 350 geplanten Läufen; nicht ausgeführt: –.

| Teil | Läufe | CPU-s | vollständig |
|---|---|---|---|
| beginn-0.5 | 16 | 23 | ja |
| beginn-0.85 | 16 | 23 | ja |
| ende | 16 | 42 | ja |
| grenze | 42 | 60 | ja |
| null | 60 | 96 | ja |
| raster-0.15 | 40 | 63 | ja |
| raster-0.3 | 40 | 55 | ja |
| raster-0.5 | 40 | 69 | ja |
| raster-0.7 | 40 | 77 | ja |
| raster-0.85 | 40 | 73 | ja |
| gesamt | 350 | 581 (9,7 min) | |

