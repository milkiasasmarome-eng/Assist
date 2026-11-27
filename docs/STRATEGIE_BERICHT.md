# Strategische Validierung – Ergebnisbericht

Erzeugt von `tools/strategy-report.js` am 2026-11-27 07:11 UTC aus `tests/results/strategy/`. Kriterien und Laufplan: [STRATEGIE_VALIDIERUNG.md](STRATEGIE_VALIDIERUNG.md) (vorab festgelegt, Nachtrag 1 nach Prüfrunde 3). Alle Gegner sind Simulator-Bots; die Ergebnisse sagen nichts über Spiel gegen Menschen aus. Der Bericht „Prüfrunde 3“ beschreibt die Korrekturen zwischen Engine 0.2.0 und 0.2.1.

Nicht ausgeführt: R3 (1.000.000 Hände je Variante; geschätzt ≈ 28 CPU-Stunden, zehnmal R2c mit 2,8 CPU-Stunden). Abgebrochen: R2 mit Engine 0.2.0 nach den Befunden der Prüfrunde 3 (Teilausgaben in `R2*-abgebrochen.log`). R2c ist aus den Teilläufen `R2c-a.json`, `R2c-b.json`, `R2c-c.json` zusammengeführt (gleiche Einstellungen, Duplicate-Seeds, gemeinsame Referenz `tag` identisch geprüft); Teil b wurde einmal von der Arbeitsumgebung beendet und unverändert neu gerechnet (`R2c-b-abgebrochen.log`, Lernprotokoll L-37).

**Maßgeblich** ist nach der Präregistrierung der größte Lauf auf dem unabhängigen Pool: K3 „R2, sonst R1“, mit Nachtrag 1 also R2c (Pool `test2`, 100.000 Hände je Variante). K4–K9 werden aus demselben Lauf bewertet; die kleineren Läufe stehen zum Vergleich daneben.

## Kriterien je Lauf

| Kriterium | R1 (test, Engine 0.2.0, 10×1000) | R1b (test, Engine 0.2.1, 10×1000) | R1c (test2, Engine 0.2.1, 10×1000) | R2c (test2, Engine 0.2.1, 10×10000) |
|---|---|---|---|---|
| K1 ungültig / unzulässig / Chip-Fehler = 0 | ✅ bestanden | ✅ bestanden | ✅ bestanden | ✅ bestanden |
| K2 Entscheidungszeit p95 ≤ 2.000 ms | ✅ max. p95 16,3 ms | ✅ max. p95 26,1 ms | ✅ max. p95 26,4 ms | ✅ max. p95 53,5 ms |
| K3 pai-robust − tag | **besser** 111,9 [62,1; 161,7] | **besser** 122,2 [76,5; 167,9] | **besser** 48,3 [8,5; 88,0] | **besser** 56,7 [43,2; 70,3] |
| K4 pai-robust − pai-base | nützlich 44,7 [12,3; 77,1] | nützlich 39,2 [5,2; 73,3] | nicht belegt 8,9 [-9,3; 27,1] | nützlich 28,5 [21,5; 35,5] |
| K5 pai-robust − pai-adaptive | nicht belegt 23,6 [-17,8; 65,0] | nicht belegt 25,5 [-16,6; 67,5] | nicht belegt -20,1 [-54,9; 14,6] | kostet -11,4 [-22,2; -0,6] |
| K6 pai-robust-ml − pai-robust | ML wird Standard 40,5 [1,4; 79,7] | ML bleibt optional 28,6 [-6,3; 63,5] | ML bleibt optional 18,7 [-6,6; 44,0] | ML wird Standard 20,1 [12,8; 27,4] |
| K7 pai-robust − pai-010 | Verbesserung 123,2 [62,1; 184,2] | Verbesserung 133,5 [76,3; 190,7] | Verbesserung 51,2 [9,5; 92,9] | Verbesserung 60,4 [46,8; 74,0] |
| K8 Fold-Vorhersage (vorhergesagt/beobachtet) | pai-base: 0.397/0.2637 nicht kalibriert; pai-robust: 0.4004/0.2712 nicht kalibriert | pai-base: 0.3975/0.2637 nicht kalibriert; pai-robust: 0.4005/0.2714 nicht kalibriert | pai-base: 0.4348/0.3616 nicht kalibriert; pai-robust: 0.4368/0.367 nicht kalibriert | pai-base: 0.4351/0.3552 nicht kalibriert; pai-robust: 0.4363/0.3642 nicht kalibriert |
| K9 River-Fehlerrate Call/Fold | pai-base 22,2 % (293); pai-adaptive 17,5 % (245); pai-robust 17,0 % (294); pai-robust-ml 17,1 % (299) | pai-base 25,7 % (265); pai-adaptive 19,9 % (216); pai-robust 20,8 % (264); pai-robust-ml 22,1 % (240) | pai-base 25,7 % (214); pai-adaptive 28,2 % (255); pai-robust 27,8 % (234); pai-robust-ml 24,3 % (239) | pai-base 27,2 % (2294); pai-adaptive 25,0 % (2505); pai-robust 25,6 % (2492); pai-robust-ml 25,6 % (2390) |

Bewertungsregeln (vorab): K3 „besser“, wenn die untere Grenze des 95-%-KI der gepaarten Differenz > 0 ist, „schlechter“, wenn die obere < 0 ist, sonst „nicht unterscheidbar“; K4–K7 entsprechend; K6: ML wird nur bei unterer Grenze > 0 Standard; K8 „kalibriert“ bei |vorhergesagt − beobachtet| ≤ 0,05. Freigabebedingungen sind nur K1 und K2.

## R1 – Pool `test`, Engine 0.2.0 (vor dem Nachtrag; Test-Pool nicht vollständig unabhängig (V-M1))

10 Tische × 1000 Hände, 600 Stichproben je Entscheidung, Blöcke à 250 Hände, 2026-11-26T23:52:28.109Z.

| Variante | BB/100 | 95-%-KI | SD/Hand | Entscheidungen | angepasst | ms p95 | ML-Modell |
|---|---|---|---|---|---|---|---|
| tag | 57,0 | [26,6; 87,4] | 16,4 | 0 | 0 | – | – |
| pai-010 | 45,7 | [8,7; 82,7] | 22,7 | 2041 | 0 | 4,0 | – |
| pai-base | 124,2 | [75,6; 172,7] | 26,3 | 15683 | 0 | 5,3 | – |
| pai-adaptive | 145,3 | [95,1; 195,4] | 24,8 | 14723 | 2990 | 16,2 | – |
| pai-robust | 168,8 | [119,5; 218,2] | 25,6 | 15415 | 667 | 16,2 | – |
| pai-robust-ml | 209,4 | [160,9; 257,9] | 25,6 | 15694 | 1879 | 16,3 | – |

| Gepaarter Vergleich | Differenz BB/100 | 95-%-KI |
|---|---|---|
| pai-010 − tag | -11,3 | [-44,7; 22,1] |
| pai-base − tag | 67,2 | [21,6; 112,8] |
| pai-adaptive − tag | 88,3 | [34,0; 142,6] |
| pai-robust − tag | 111,9 | [62,1; 161,7] |
| pai-robust-ml − tag | 152,4 | [102,6; 202,2] |
| pai-robust − pai-base | 44,7 | [12,3; 77,1] |
| pai-adaptive − pai-base | 21,1 | [-29,6; 71,8] |
| pai-robust-ml − pai-robust | 40,5 | [1,4; 79,7] |
| pai-robust − pai-adaptive (aus Rohwerten nachgerechnet) | 23,6 | [-17,8; 65,0] |
| pai-robust − pai-010 (aus Rohwerten nachgerechnet) | 123,2 | [62,1; 184,2] |

Je Tisch (BB/100; Tisch-Intervalle mit wenigen Blöcken sind zu schmal, siehe Prüfrunde 3 V-N2):

| Tisch | Gegner | tag | pai-010 | pai-base | pai-adaptive | pai-robust | pai-robust-ml |
|---|---|---|---|---|---|---|---|
| 0 | t1,t2,t3,t4,t5 | 13,8 | -16,3 | 208,6 | 211,3 | 208,1 | 325,8 |
| 1 | u1,u2,u3,u4,u5 | 81,2 | 88,1 | 153,4 | 158,6 | 234,4 | 264,6 |
| 2 | t1,t2,t3,t4,t5 | 68,2 | 190,7 | -72,3 | 86,5 | 35,1 | 49,9 |
| 3 | u1,u2,u3,u4,u5 | 49,6 | -9,4 | 196,7 | 166,2 | 170,7 | 287,8 |
| 4 | t1,t2,t3,t4,t5 | 81,3 | 18,5 | 183,0 | 197,4 | 262,8 | 280,9 |
| 5 | u1,u2,u3,u4,u5 | -38,3 | -81,8 | 69,0 | 103,0 | 84,7 | 133,0 |
| 6 | t1,t2,t3,t4,t5 | 104,3 | 126,9 | 154,0 | 159,9 | 152,4 | 130,1 |
| 7 | u1,u2,u3,u4,u5 | 119,6 | 38,4 | 162,0 | 201,6 | 207,8 | 301,4 |
| 8 | t1,t2,t3,t4,t5 | 65,5 | 66,4 | 21,3 | 34,4 | 113,1 | 74,6 |
| 9 | u1,u2,u3,u4,u5 | 24,5 | 35,1 | 165,9 | 133,6 | 219,3 | 245,7 |

## R1b – Pool `test`, Engine 0.2.1 (Vergleich mit R1; Test-Pool nicht vollständig unabhängig)

10 Tische × 1000 Hände, 600 Stichproben je Entscheidung, Blöcke à 250 Hände, 2026-11-27T00:48:50.051Z.

| Variante | BB/100 | 95-%-KI | SD/Hand | Entscheidungen | angepasst | ms p95 | ML-Modell |
|---|---|---|---|---|---|---|---|
| tag | 57,0 | [26,6; 87,4] | 16,4 | 0 | 0 | – | – |
| pai-010 | 45,7 | [8,7; 82,7] | 22,7 | 2041 | 0 | 6,0 | – |
| pai-base | 139,9 | [97,0; 182,8] | 25,7 | 15722 | 0 | 8,0 | – |
| pai-adaptive | 153,7 | [101,1; 206,3] | 24,7 | 14802 | 3009 | 25,3 | – |
| pai-robust | 179,2 | [133,9; 224,5] | 25,7 | 15475 | 666 | 24,6 | – |
| pai-robust-ml | 207,8 | [160,9; 254,7] | 25,4 | 15679 | 1177 | 26,1 | ensemble-v8 (active) |

| Gepaarter Vergleich | Differenz BB/100 | 95-%-KI |
|---|---|---|
| pai-010 − tag | -11,3 | [-44,7; 22,1] |
| pai-base − tag | 83,0 | [39,0; 126,9] |
| pai-adaptive − tag | 96,7 | [42,7; 150,8] |
| pai-robust − tag | 122,2 | [76,5; 167,9] |
| pai-robust-ml − tag | 150,8 | [103,4; 198,2] |
| pai-robust − pai-base | 39,2 | [5,2; 73,3] |
| pai-adaptive − pai-base | 13,8 | [-30,2; 57,8] |
| pai-robust-ml − pai-robust | 28,6 | [-6,3; 63,5] |
| pai-robust − pai-adaptive | 25,5 | [-16,6; 67,5] |
| pai-robust − pai-010 | 133,5 | [76,3; 190,7] |

Je Tisch (BB/100; Tisch-Intervalle mit wenigen Blöcken sind zu schmal, siehe Prüfrunde 3 V-N2):

| Tisch | Gegner | tag | pai-010 | pai-base | pai-adaptive | pai-robust | pai-robust-ml |
|---|---|---|---|---|---|---|---|
| 0 | t1,t2,t3,t4,t5 | 13,8 | -16,3 | 250,1 | 259,8 | 208,7 | 276,2 |
| 1 | u1,u2,u3,u4,u5 | 81,2 | 88,1 | 160,3 | 155,4 | 244,1 | 270,5 |
| 2 | t1,t2,t3,t4,t5 | 68,2 | 190,7 | -46,5 | 107,6 | 60,4 | 159,4 |
| 3 | u1,u2,u3,u4,u5 | 49,6 | -9,4 | 188,0 | 119,7 | 188,7 | 201,9 |
| 4 | t1,t2,t3,t4,t5 | 81,3 | 18,5 | 148,9 | 215,0 | 248,1 | 261,9 |
| 5 | u1,u2,u3,u4,u5 | -38,3 | -81,8 | 104,7 | 89,6 | 94,4 | 138,3 |
| 6 | t1,t2,t3,t4,t5 | 104,3 | 126,9 | 205,1 | 186,3 | 178,1 | 145,0 |
| 7 | u1,u2,u3,u4,u5 | 119,6 | 38,4 | 162,0 | 197,0 | 207,8 | 291,5 |
| 8 | t1,t2,t3,t4,t5 | 65,5 | 66,4 | 38,0 | 44,2 | 139,5 | 85,7 |
| 9 | u1,u2,u3,u4,u5 | 24,5 | 35,1 | 188,8 | 162,5 | 222,2 | 247,6 |

## R1c – Pool `test2`, Engine 0.2.1 (primärer Nachweis (Nachtrag 1))

10 Tische × 1000 Hände, 600 Stichproben je Entscheidung, Blöcke à 250 Hände, 2026-11-27T00:48:50.057Z.

| Variante | BB/100 | 95-%-KI | SD/Hand | Entscheidungen | angepasst | ms p95 | ML-Modell |
|---|---|---|---|---|---|---|---|
| tag | 16,6 | [-7,2; 40,3] | 12,8 | 0 | 0 | – | – |
| pai-010 | 13,6 | [-12,4; 39,7] | 14,2 | 551 | 0 | 10,4 | – |
| pai-base | 56,0 | [12,1; 99,8] | 22,5 | 14591 | 0 | 7,5 | – |
| pai-adaptive | 85,0 | [38,7; 131,3] | 22,2 | 15233 | 3169 | 23,8 | – |
| pai-robust | 64,8 | [20,6; 109,1] | 21,7 | 14609 | 264 | 23,5 | – |
| pai-robust-ml | 83,5 | [51,4; 115,6] | 20,4 | 14803 | 878 | 26,4 | ensemble-v8 (active) |

| Gepaarter Vergleich | Differenz BB/100 | 95-%-KI |
|---|---|---|
| pai-010 − tag | -2,9 | [-15,4; 9,5] |
| pai-base − tag | 39,4 | [-2,0; 80,7] |
| pai-adaptive − tag | 68,4 | [24,6; 112,2] |
| pai-robust − tag | 48,3 | [8,5; 88,0] |
| pai-robust-ml − tag | 67,0 | [32,5; 101,4] |
| pai-robust − pai-base | 8,9 | [-9,3; 27,1] |
| pai-adaptive − pai-base | 29,0 | [-10,7; 68,7] |
| pai-robust-ml − pai-robust | 18,7 | [-6,6; 44,0] |
| pai-robust − pai-adaptive | -20,1 | [-54,9; 14,6] |
| pai-robust − pai-010 | 51,2 | [9,5; 92,9] |

Je Tisch (BB/100; Tisch-Intervalle mit wenigen Blöcken sind zu schmal, siehe Prüfrunde 3 V-N2):

| Tisch | Gegner | tag | pai-010 | pai-base | pai-adaptive | pai-robust | pai-robust-ml |
|---|---|---|---|---|---|---|---|
| 0 | w1,w2,w3,w4,w5 | 26,3 | 24,8 | 117,9 | 140,4 | 121,4 | 106,8 |
| 1 | x1,x2,x3,x4,x5 | 77,3 | 92,8 | 160,0 | 189,3 | 172,8 | 157,1 |
| 2 | w1,w2,w3,w4,w5 | 20,1 | 23,3 | 7,6 | 48,9 | 10,3 | 26,9 |
| 3 | x1,x2,x3,x4,x5 | 37,5 | 9,1 | 197,4 | 127,6 | 192,9 | 189,7 |
| 4 | w1,w2,w3,w4,w5 | 98,7 | 65,9 | 108,9 | 44,3 | 100,5 | 112,4 |
| 5 | x1,x2,x3,x4,x5 | -28,5 | -30,4 | 65,4 | 73,8 | 25,9 | 79,5 |
| 6 | w1,w2,w3,w4,w5 | -35,2 | -35,0 | -19,6 | 101,7 | 19,0 | 39,0 |
| 7 | x1,x2,x3,x4,x5 | 8,4 | 20,1 | -23,0 | 75,8 | 29,7 | 40,1 |
| 8 | w1,w2,w3,w4,w5 | -13,8 | 0,5 | -40,9 | 10,8 | -40,9 | -7,3 |
| 9 | x1,x2,x3,x4,x5 | -25,1 | -34,8 | -14,3 | 37,4 | 16,9 | 91,1 |

## R2c – Pool `test2`, Engine 0.2.1 (primärer Nachweis mit 100.000 Händen je Variante)

10 Tische × 10000 Hände, 600 Stichproben je Entscheidung, Blöcke à 250 Hände, 2026-11-27T01:04:55.252Z.

| Variante | BB/100 | 95-%-KI | SD/Hand | Entscheidungen | angepasst | ms p95 | ML-Modell |
|---|---|---|---|---|---|---|---|
| tag | 11,0 | [2,9; 19,2] | 13,0 | 0 | 0 | – | – |
| pai-010 | 7,4 | [-1,2; 15,9] | 13,4 | 4302 | 0 | 4,7 | – |
| pai-base | 39,3 | [25,2; 53,4] | 22,4 | 146423 | 0 | 7,8 | – |
| pai-adaptive | 79,2 | [65,3; 93,1] | 21,6 | 150385 | 33605 | 25,9 | – |
| pai-robust | 67,8 | [54,0; 81,5] | 21,6 | 146874 | 4599 | 51,1 | – |
| pai-robust-ml | 87,9 | [74,8; 100,9] | 20,5 | 147498 | 8460 | 53,5 | ensemble-v8 (active) |

| Gepaarter Vergleich | Differenz BB/100 | 95-%-KI |
|---|---|---|
| pai-robust − tag | 56,7 | [43,2; 70,3] |
| pai-base − tag | 28,2 | [14,6; 41,9] |
| pai-adaptive − tag | 68,2 | [54,2; 82,2] |
| pai-010 − tag | -3,7 | [-6,7; -0,6] |
| pai-robust-ml − tag | 76,8 | [64,0; 89,7] |
| pai-robust − pai-base | 28,5 | [21,5; 35,5] |
| pai-adaptive − pai-base | 39,9 | [28,3; 51,5] |
| pai-robust − pai-adaptive | -11,4 | [-22,2; -0,6] |
| pai-robust-ml − pai-robust | 20,1 | [12,8; 27,4] |
| pai-robust − pai-010 | 60,4 | [46,8; 74,0] |

Je Tisch (BB/100; Tisch-Intervalle mit wenigen Blöcken sind zu schmal, siehe Prüfrunde 3 V-N2):

| Tisch | Gegner | tag | pai-010 | pai-base | pai-adaptive | pai-robust | pai-robust-ml |
|---|---|---|---|---|---|---|---|
| 0 | w1,w2,w3,w4,w5 | 38,4 | 38,4 | 63,2 | 74,9 | 80,2 | 89,3 |
| 1 | x1,x2,x3,x4,x5 | 19,1 | 17,5 | 42,3 | 120,3 | 91,1 | 101,1 |
| 2 | w1,w2,w3,w4,w5 | 11,6 | 0,3 | 51,4 | 89,0 | 61,9 | 90,0 |
| 3 | x1,x2,x3,x4,x5 | 20,6 | 19,4 | 65,3 | 85,1 | 108,3 | 119,5 |
| 4 | w1,w2,w3,w4,w5 | 12,1 | -0,8 | 39,5 | 57,7 | 44,4 | 60,7 |
| 5 | x1,x2,x3,x4,x5 | 16,5 | 11,6 | 67,8 | 120,7 | 105,7 | 147,0 |
| 6 | w1,w2,w3,w4,w5 | -7,6 | -3,3 | 27,1 | 74,7 | 54,0 | 67,2 |
| 7 | x1,x2,x3,x4,x5 | -4,4 | -7,3 | -2,4 | 63,4 | 39,4 | 67,5 |
| 8 | w1,w2,w3,w4,w5 | 4,6 | 4,5 | 19,9 | 41,8 | 40,8 | 58,5 |
| 9 | x1,x2,x3,x4,x5 | -0,6 | -6,4 | 18,8 | 64,2 | 52,1 | 77,9 |

## Fälle, in denen die Anpassung schlechter abschneidet

Ausdrücklich untersucht (Arbeitspaket 2). Je Tisch und Lauf werden die Tische gezählt, an denen `pai-adaptive` (Anpassung ohne Robustheitsprüfung) bzw. `pai-robust` schlechter abschneidet als das Basismodell. Einzelne Tischwerte sind unsicher (R1: 1.000 Hände je Tisch, Standardfehler ≈ 83 BB/100; R1b: 1.000 Hände je Tisch, Standardfehler ≈ 81 BB/100; R1c: 1.000 Hände je Tisch, Standardfehler ≈ 71 BB/100; R2c: 10.000 Hände je Tisch, Standardfehler ≈ 22 BB/100, Näherung ohne Paarung); sie zeigen Muster, keine Nachweise.

| Lauf | Tische mit adaptiv < Basis | Tische mit robust < Basis | Tische mit robust < adaptiv | Gegner an Tischen mit adaptiv < Basis |
|---|---|---|---|---|
| R1 | 2/10 | 3/10 | 4/10 | u1,u2,u3,u4,u5 |
| R1b | 5/10 | 3/10 | 3/10 | u1,u2,u3,u4,u5; t1,t2,t3,t4,t5 |
| R1c | 2/10 | 4/10 | 8/10 | x1,x2,x3,x4,x5; w1,w2,w3,w4,w5 |
| R2c | 0/10 | 0/10 | 8/10 | – |

Entwicklungsstudie mit häufigen Strategiewechseln und einem Zufallsspieler (Pool `devshift`, Engine 0.2.0, 4 × 3000 Hände): adaptiv − Basis -11,0 [-39,9; 18,0], robust − Basis 3,8 [-21,9; 29,6]. Gegen Gegner, die ihre Spielweise wechseln, verliert die ungeprüfte Anpassung tendenziell gegenüber dem Basismodell, die robuste Regel nicht – beides ohne statistische Sicherheit.

Im maßgeblichen Lauf R2c liegt die ungeprüfte Anpassung an keinem Tisch unter dem Basismodell (adaptiv − Basis 39,9 [28,3; 51,5]), und die Robustheitsregel kostet gegenüber der ungeprüften Anpassung (robust − adaptiv -11,4 [-22,2; -0,6] BB/100; K5 „kostet“). Auf diesem Pool (zwei von fünf Gegnern je Tisch wechseln einmal nach 300–600 Händen die Spielweise, danach bleibt alles stationär) sind die meisten Anpassungen richtig, die Regel verwirft auch nützliche. Der Schutz, den die Regel bieten soll, zeigt sich nur in der Entwicklungsstudie mit häufigen Wechseln, dort ohne statistische Sicherheit. Die Regel bleibt Standard, weil der Auftrag robuste Entscheidungen verlangt; ihr Preis ist damit beziffert.

Mechanismen (aus Code und Szenarien, siehe auch `tools/memory-scenarios.js`): (1) Nach einem Strategiewechsel folgt das Profil über die Halbwertszeit von 300 Händen verzögert, die Anpassung nutzt in dieser Zeit veraltete Raten; (2) bei wenigen Beobachtungen sind die Posterior-Intervalle breit, eine Anpassung nach dem Mittelwert kann zufällig in die falsche Richtung gehen – genau das verhindert die Robustheitsregel; (3) die Anpassung verändert nur Fold-Raten und Ranges, nicht die fehlende Modellierung von Re-Raises, sodass ein „exploitativer“ Bluff gegen einen Gegner mit hoher Fold-Rate in Wahrheit öfter auf Raises trifft.

## Einordnung

- Die Engine ist ein vereinfachtes Modell (keine Re-Raises der Gegner nach eigenem Bet, spätere Straßen nur über die Equity Realization) und keine gelöste GTO-Strategie.
- Die Basiswerte der Engine liegen nahe an den Standardparametern des Simulators, das ML-Modell wurde auf denselben Grundtypen trainiert; das begünstigt PAI gegenüber dem Referenzbot (Nachtrag 1).
- Ein Vorsprung gegen synthetische Bots ist kein Nachweis für Spielstärke gegen Menschen.
- K6 ist in R2c erfüllt (untere Grenze > 0). Daraus folgt nach der vorab festgelegten Regel: Die ML-Fold-Schätzung ist im Coach Standard (abschaltbar, `app/main.js`). Die kleineren Läufe R1b/R1c zeigen dieselbe Richtung ohne statistische Sicherheit; die Fold-Vorhersage bleibt unkalibriert (K8), das ML-Modell wurde auf denselben Simulator-Grundtypen trainiert.
