<!-- erzeugt von tools/strategy-report-03.js – nicht von Hand ändern -->

### Varianten auf `test3` (40 Tische × 2500 Hände, 8 Besetzungen; Auswertung 2026-11-27T17:03:55.807Z)

| Variante | BB/100 | 95-%-KI über Tische | schlechtester Tisch | Entscheidungen | ungültig/unzulässig/Chip-Fehler | angepasst | Zeit Median / p95 ms | „alle folden“ vorhergesagt / beobachtet | Re-Raise vorhergesagt / beobachtet | River Call/Fold-Fehler |
|---|---|---|---|---|---|---|---|---|---|---|
| tag | 46,3 | [34,3; 58,2] | -16,7 | 0 | 0/0/0 | 0 | – | – | – | – |
| pai-010 | 36,1 | [23,0; 49,1] | -38,1 | 5222 | 0/0/0 | 0 | 4.19 / 6.67 | – | – | – |
| pai-020 | 132,3 | [109,6; 155,0] | 7,3 | 151897 | 0/0/0 | 11283 | 24.09 / 88.45 | 0.417 / 0.3221 | – | 23,0 % (2300) |
| pai-base | -93,0 | [-118,3; -67,7] | -283,3 | 156381 | 0/0/0 | 0 | 5.75 / 13.08 | 0.4951 / 0.2878 | 0.0976 / 0.1089 | 22,4 % (2112) |
| pai-adaptive | 23,2 | [4,8; 41,5] | -76,4 | 152455 | 0/0/0 | 39182 | 20.17 / 48.08 | 0.4952 / 0.3364 | 0.1026 / 0.1164 | 23,3 % (2124) |
| pai-robust | -14,6 | [-30,6; 1,3] | -128,2 | 148547 | 0/0/0 | 8611 | 28.12 / 69.21 | 0.4979 / 0.3293 | 0.1004 / 0.1143 | 22,1 % (1966) |
| pai-ctx | 14,5 | [-4,4; 33,5] | -85,1 | 150089 | 0/0/0 | 24290 | 28.13 / 69.29 | 0.4989 / 0.3379 | 0.1012 / 0.1157 | 22,0 % (2027) |
| pai-robust-ml | 89,8 | [71,0; 108,5] | -9,9 | 142466 | 0/0/0 | 18833 | 28.05 / 72.82 | 0.4932 / 0.3727 | 0.1058 / 0.1135 | 22,3 % (1885) |
| pai-ctx-ml | 111,0 | [91,5; 130,3] | -3,0 | 138325 | 0/0/0 | 33356 | 28.78 / 73.65 | 0.476 / 0.3999 | 0.105 / 0.1098 | 24,8 % (1822) |

### Gepaarte Vergleiche (Duplicate-Seeds)

| Vergleich | Differenz BB/100 | 95-%-KI über Tische | Urteil | 95-%-KI über Besetzungen | Urteil | je Besetzung |
|---|---|---|---|---|---|---|
| pai-010 − tag | -10,2 | [-18,5; -1,9] | schlechter | [-29,6; 9,3] | nicht unterscheidbar | -4,9 / -67,5 / 0,0 / -5,0 / 0,0 / 0,0 / -4,1 / -0,1 |
| pai-020 − tag | 86,0 | [66,1; 106,0] | besser | [47,4; 124,7] | besser | 68,5 / 42,2 / 31,2 / 136,5 / 97,8 / 54,7 / 163,2 / 94,2 |
| pai-base − tag | -139,2 | [-165,4; -113,1] | schlechter | [-197,9; -80,5] | schlechter | -119,7 / -150,6 / -41,8 / -175,8 / -234,0 / -182,0 / -175,8 / -34,2 |
| pai-adaptive − tag | -23,1 | [-39,9; -6,3] | schlechter | [-45,1; -1,1] | schlechter | -27,9 / -28,8 / -21,2 / -60,1 / -30,4 / -23,5 / 34,9 / -27,7 |
| pai-robust − tag | -60,9 | [-75,7; -46,1] | schlechter | [-81,3; -40,5] | schlechter | -76,3 / -111,4 / -39,9 / -70,1 / -51,1 / -52,8 / -47,6 / -38,0 |
| pai-ctx − tag | -31,8 | [-49,4; -14,2] | schlechter | [-62,9; -0,6] | schlechter | -48,6 / -64,1 / -0,2 / -78,0 / -18,6 / -54,1 / 35,9 / -26,2 |
| pai-robust-ml − tag | 43,5 | [26,2; 60,9] | besser | [11,4; 75,6] | besser | 32,7 / 7,4 / 34,3 / 39,2 / 52,6 / 9,0 / 130,2 / 42,9 |
| pai-ctx-ml − tag | 64,7 | [46,8; 82,6] | besser | [30,6; 98,8] | besser | 57,8 / 42,3 / 45,8 / 76,3 / 60,7 / 13,3 / 154,0 / 67,4 |
| pai-robust − pai-base | 78,3 | [53,9; 102,7] | besser | [21,7; 134,9] | besser | 43,4 / 39,2 / 1,9 / 105,7 / 182,9 / 129,1 / 128,1 / -3,8 |
| pai-adaptive − pai-base | 116,1 | [87,8; 144,5] | besser | [52,8; 179,4] | besser | 91,8 / 121,8 / 20,6 / 115,7 / 203,5 / 158,4 / 210,7 / 6,5 |
| pai-ctx − pai-base | 107,5 | [81,7; 133,3] | besser | [45,1; 169,9] | besser | 71,1 / 86,5 / 41,6 / 97,8 / 215,4 / 127,8 / 211,6 / 8,0 |
| pai-ctx − pai-robust | 29,1 | [15,4; 42,9] | besser | [4,6; 53,6] | besser | 27,6 / 47,3 / 39,7 / -7,9 / 32,5 / -1,3 / 83,5 / 11,8 |
| pai-ctx − pai-adaptive | -8,7 | [-21,8; 4,5] | nicht unterscheidbar | [-25,7; 8,4] | nicht unterscheidbar | -20,7 / -35,3 / 21,0 / -17,9 / 11,8 / -30,6 / 1,0 / 1,5 |
| pai-robust − pai-adaptive | -37,8 | [-56,1; -19,5] | schlechter | [-63,0; -12,6] | schlechter | -48,4 / -82,6 / -18,8 / -10,0 / -20,7 / -29,3 / -82,5 / -10,3 |
| pai-robust-ml − pai-robust | 104,4 | [86,3; 122,6] | besser | [74,6; 134,3] | besser | 109,0 / 118,8 / 74,2 / 109,2 / 103,7 / 61,9 / 177,8 / 80,8 |
| pai-ctx-ml − pai-ctx | 96,4 | [80,3; 112,5] | besser | [68,7; 124,2] | besser | 106,4 / 106,4 / 46,0 / 154,3 / 79,2 / 67,5 / 118,1 / 93,6 |
| pai-ctx-ml − pai-robust-ml | 21,1 | [10,8; 31,6] | besser | [11,0; 31,3] | besser | 25,1 / 34,9 / 11,5 / 37,1 / 8,1 / 4,3 / 23,8 / 24,6 |
| pai-robust − pai-020 | -146,9 | [-168,0; -125,9] | schlechter | [-185,9; -108,0] | schlechter | -144,7 / -153,6 / -71,1 / -206,6 / -148,9 / -107,6 / -210,9 / -132,2 |
| pai-robust − pai-010 | -50,7 | [-65,9; -35,5] | schlechter | [-60,8; -40,6] | schlechter | -71,3 / -43,9 / -39,9 / -65,1 / -51,1 / -52,8 / -43,5 / -37,9 |
| pai-ctx − pai-020 | -117,8 | [-139,0; -96,6] | schlechter | [-159,2; -76,4] | schlechter | -117,1 / -106,3 / -31,4 / -214,5 / -116,4 / -108,9 / -127,4 / -120,4 |
| pai-ctx − pai-010 | -21,6 | [-40,7; -2,5] | schlechter | [-51,7; 8,6] | nicht unterscheidbar | -43,7 / 3,4 / -0,2 / -73,0 / -18,6 / -54,1 / 39,9 / -26,1 |
| pai-robust-ml − pai-020 | -42,5 | [-58,4; -26,7] | schlechter | [-65,7; -19,3] | schlechter | -35,7 / -34,8 / 3,1 / -97,4 / -45,2 / -45,7 / -33,0 / -51,4 |
| pai-robust-ml − pai-010 | 53,7 | [35,0; 72,4] | besser | [22,5; 85,0] | besser | 37,7 / 74,9 / 34,3 / 44,1 / 52,6 / 9,0 / 134,3 / 42,9 |
| pai-ctx-ml − pai-020 | -21,4 | [-37,8; -4,9] | schlechter | [-41,9; -0,9] | schlechter | -10,7 / 0,1 / 14,5 / -60,3 / -37,2 / -41,4 / -9,3 / -26,8 |
| pai-ctx-ml − pai-010 | 74,9 | [54,9; 94,9] | besser | [38,6; 111,2] | besser | 62,7 / 109,8 / 45,8 / 81,2 / 60,7 / 13,3 / 158,1 / 67,5 |
| pai-020 − pai-010 | 96,3 | [75,5; 117,0] | besser | [59,2; 133,3] | besser | 73,4 / 109,7 / 31,2 / 141,5 / 97,8 / 54,7 / 167,3 / 94,3 |
| pai-base − pai-020 | -225,3 | [-259,7; -190,8] | schlechter | [-307,1; -143,5] | schlechter | -188,1 / -192,8 / -73,0 / -312,3 / -331,8 / -236,7 / -339,0 / -128,4 |

### Kriterien (vorab festgelegt) und Standard 0.3.0

| Nr. | Kriterium | Ergebnis |
|---|---|---|
| K1 | keine ungültigen Entscheidungen, Aktionsversuche, Chip-Fehler | ✅ bestanden |
| K2 | Entscheidungszeit p95 ≤ 2.000 ms | ✅ bestanden (pai-010 6.67 ms, pai-020 88.45 ms, pai-base 13.08 ms, pai-adaptive 48.08 ms, pai-robust 69.21 ms, pai-ctx 69.29 ms, pai-robust-ml 72.82 ms, pai-ctx-ml 73.65 ms) |
| K3 | Standard − tag (pai-ctx-ml − tag) | 64,7 [46,8; 82,6] – besser; Besetzungen [30,6; 98,8] besser |
| K4 | Standard − pai-020 (pai-ctx-ml − pai-020) | -21,4 [-37,8; -4,9] – schlechter; Besetzungen [-41,9; -0,9] schlechter |
| K5 | pai-robust − pai-base (Anpassungsschicht) | 78,3 [53,9; 102,7] – besser; Besetzungen [21,7; 134,9] besser |
| K6 | pai-ctx − pai-robust (Übernahmeregel, Nachtrag 1) | 29,1 [15,4; 42,9]; Besetzungen [4,6; 53,6] ⇒ lohnt – Regel ctx wird Standard |
| K7 | Robustheit gegen ungeprüfte Anpassung | pai-ctx − pai-adaptive: -8,7 [-21,8; 4,5] – nicht unterscheidbar; Besetzungen [-25,7; 8,4] nicht unterscheidbar<br>pai-robust − pai-adaptive: -37,8 [-56,1; -19,5] – schlechter; Besetzungen [-63,0; -12,6] schlechter |
| K8 | ML (pai-ctx-ml − pai-ctx, Übernahmeregel) | 96,4 [80,3; 112,5]; Besetzungen [68,7; 124,2] ⇒ lohnt – ML bleibt Standard |
| K9 | Fold-Kalibrierung des Standards (pai-ctx-ml): \|vorhergesagt − beobachtet\| ≤ 0,05 | 0.476 gegen 0.3999 (Lücke 0.0761) ⇒ ❌ nicht kalibriert; Brier 0.228, ECE 0.0848; Re-Raise 0.105 gegen 0.1098 |
| K10 | Standard − pai-010 | 74,9 [54,9; 94,9] – besser; Besetzungen [38,6; 111,2] besser |
| K11 | River Call/Fold-Fehlerrate (beschreibend) | pai-010 – %, pai-020 23,0 %, pai-base 22,4 %, pai-adaptive 23,3 %, pai-robust 22,1 %, pai-ctx 22,0 %, pai-robust-ml 22,3 %, pai-ctx-ml 24,8 % |
| K12 | Generalisierung über Besetzungen (Standard − tag) | 8/8 Besetzungen positiv (57,8 / 42,3 / 45,8 / 76,3 / 60,7 / 13,3 / 154,0 / 67,4); Intervall über Besetzungen [30,6; 98,8] |

**Standard 0.3.0 nach den Regeln:** `pai-ctx-ml` (Robustheitsregel `ctx`, ML an).

### Robustheitsstudie (`robstudy`, 18 Tische × 1500 Hände, 6 Kategorien à 3 Tische)

| Variante | BB/100 | 95-%-KI über Tische | „alle folden“ vorhergesagt / beobachtet |
|---|---|---|---|
| pai-base | -122,4 | [-158,0; -86,9] | 0.4948 / 0.2975 |
| pai-adaptive | -33,3 | [-76,3; 9,8] | 0.4923 / 0.3339 |
| pai-robust | -70,2 | [-112,3; -28,0] | 0.4964 / 0.3225 |
| pai-ctx | -16,0 | [-57,3; 25,2] | 0.4969 / 0.3351 |
| pai-robust-ml | 54,4 | [21,1; 87,7] | 0.4951 / 0.3652 |
| pai-ctx-ml | 83,8 | [47,7; 120,0] | 0.4695 / 0.393 |

| Vergleich | gesamt BB/100 | 95-%-KI Tische | gleichbleibend | abrupter Wechsel | langsame Veränderung | seltene Muster | widersprüchliche Historie | neue Familien (Entwicklung) |
|---|---|---|---|---|---|---|---|---|
| pai-ctx − pai-robust | 54,2 | [28,5; 79,8] | 102,1 | 87,1 | 10,4 | 10,8 | 57,9 | 56,6 |
| pai-robust − pai-adaptive | -36,9 | [-60,6; -13,2] | -69,2 | -47,6 | 15,6 | -20,4 | -47,3 | -52,7 |
| pai-ctx − pai-adaptive | 17,2 | [-1,4; 35,9] | 32,9 | 39,5 | 26,0 | -9,6 | 10,6 | 4,0 |
| pai-robust − pai-base | 52,3 | [23,0; 81,5] | 19,9 | 53,5 | 0,4 | 29,6 | 62,7 | 147,3 |
| pai-adaptive − pai-base | 89,2 | [48,9; 129,5] | 89,1 | 101,2 | -15,2 | 50,0 | 110,0 | 200,0 |
| pai-ctx − pai-base | 106,4 | [65,4; 147,4] | 122,0 | 140,6 | 10,8 | 40,5 | 120,6 | 204,0 |
| pai-ctx-ml − pai-robust-ml | 29,4 | [3,4; 55,5] | 5,5 | 58,7 | -5,8 | 21,7 | 46,1 | 50,4 |
| pai-robust-ml − pai-robust | 124,6 | [96,3; 152,8] | 157,7 | 159,6 | 116,5 | 73,2 | 134,4 | 106,0 |
| pai-ctx-ml − pai-ctx | 99,9 | [74,1; 125,6] | 61,1 | 131,2 | 100,3 | 84,1 | 122,5 | 99,8 |

**Wenige Beobachtungen:** gepaarte Differenz in den ersten 300 Händen je Tisch gegen die übrigen 1200 (Intervall über 18 Tische):

| Vergleich | Hände 1–300 | 95-%-KI | Hände 301–1.500 | 95-%-KI |
|---|---|---|---|---|
| pai-ctx − pai-robust | -2,2 | [-34,9; 30,4] | 68,3 | [36,3; 100,3] |
| pai-robust − pai-adaptive | -52,4 | [-99,0; -5,9] | -33,1 | [-64,2; -1,9] |
| pai-ctx − pai-adaptive | -54,7 | [-90,1; -19,2] | 35,2 | [12,6; 57,8] |
| pai-robust − pai-base | 12,8 | [-6,2; 31,9] | 62,1 | [27,4; 96,8] |
| pai-adaptive − pai-base | 65,3 | [7,7; 122,9] | 95,2 | [50,9; 139,4] |
| pai-ctx − pai-base | 10,6 | [-27,6; 48,9] | 130,4 | [82,7; 178,1] |
| pai-ctx-ml − pai-robust-ml | -5,0 | [-44,5; 34,6] | 38,0 | [8,4; 67,7] |
| pai-robust-ml − pai-robust | 171,8 | [109,2; 234,4] | 112,8 | [81,2; 144,4] |
| pai-ctx-ml − pai-ctx | 169,1 | [101,5; 236,7] | 82,6 | [56,4; 108,7] |

### Bestätigung 0.3.1 auf `test4` (40 Tische × 2500 Hände, 8 Besetzungen; Auswertung 2026-11-27T19:44:42.054Z)

| Variante | BB/100 | 95-%-KI über Tische | schlechtester Tisch | ungültig/unzulässig/Chip-Fehler | Zeit Median / p95 ms | „alle folden“ vorhergesagt / beobachtet | Re-Raise vorhergesagt / beobachtet |
|---|---|---|---|---|---|---|---|
| tag | 46,0 | [31,8; 60,2] | -47,4 | 0/0/0 | – | – | – |
| pai-020 | 150,4 | [128,0; 172,8] | -16,4 | 0/0/0 | 24.73 / 59.49 | 0.4138 / 0.3108 | – |
| pai-ctx | 53,2 | [32,4; 74,0] | -119,9 | 0/0/0 | 18.15 / 34.27 | 0.4896 / 0.3275 | 0.1004 / 0.1141 |
| pai-030 | 124,3 | [106,8; 141,9] | -10,0 | 0/0/0 | 24.59 / 63.9 | 0.4607 / 0.3715 | 0.1011 / 0.1054 |
| pai-031 | 118,3 | [102,5; 134,1] | 29,9 | 0/0/0 | 24.47 / 63.99 | 0.3454 / 0.3707 | 0.0998 / 0.0993 |
| pai-031-noml | 111,8 | [95,4; 128,1] | 11,1 | 0/0/0 | 30.76 / 72.12 | 0.3307 / 0.343 | 0.097 / 0.0908 |

| Vergleich | Differenz BB/100 | 95-%-KI über Tische | Urteil | 95-%-KI über Besetzungen | Urteil | je Besetzung |
|---|---|---|---|---|---|---|
| pai-020 − tag | 104,4 | [85,7; 123,2] | besser | [74,9; 133,9] | besser | 146,7 / 82,0 / 104,2 / 128,9 / 110,3 / 43,4 / 141,7 / 78,4 |
| pai-ctx − tag | 7,2 | [-9,5; 23,8] | nicht unterscheidbar | [-17,0; 31,4] | nicht unterscheidbar | -19,1 / 34,0 / 18,9 / 32,6 / 24,3 / -50,3 / 2,2 / 14,7 |
| pai-030 − tag | 78,3 | [64,5; 92,1] | besser | [59,8; 96,9] | besser | 90,3 / 77,5 / 82,3 / 92,8 / 89,5 / 34,7 / 102,6 / 56,9 |
| pai-031 − tag | 72,3 | [58,4; 86,2] | besser | [56,5; 88,1] | besser | 78,5 / 72,1 / 71,9 / 84,7 / 79,7 / 45,3 / 100,7 / 45,3 |
| pai-031-noml − tag | 65,7 | [51,4; 80,1] | besser | [44,8; 86,6] | besser | 86,3 / 29,9 / 62,8 / 52,5 / 106,4 / 45,4 / 84,6 / 58,2 |
| pai-ctx − pai-020 | -97,3 | [-114,2; -80,4] | schlechter | [-129,4; -65,2] | schlechter | -165,8 / -47,9 / -85,2 / -96,2 / -86,0 / -93,7 / -139,6 / -63,7 |
| pai-031 − pai-030 | -6,0 | [-13,5; 1,4] | nicht unterscheidbar | [-12,3; 0,2] | nicht unterscheidbar | -11,8 / -5,4 / -10,4 / -8,1 / -9,8 / 10,6 / -2,0 / -11,6 |
| pai-031 − pai-020 | -32,2 | [-47,2; -17,1] | schlechter | [-50,0; -14,3] | schlechter | -68,3 / -9,8 / -32,2 / -44,1 / -30,6 / 1,9 / -41,1 / -33,0 |
| pai-030 − pai-020 | -26,1 | [-40,0; -12,3] | schlechter | [-40,3; -11,9] | schlechter | -56,5 / -4,5 / -21,8 / -36,0 / -20,8 / -8,8 / -39,1 / -21,5 |
| pai-031-noml − pai-030 | -12,6 | [-23,2; -2,0] | schlechter | [-31,9; 6,8] | nicht unterscheidbar | -4,0 / -47,6 / -19,5 / -40,3 / 16,9 / 10,7 / -18,1 / 1,3 |
| pai-031-noml − pai-020 | -38,7 | [-55,4; -22,0] | schlechter | [-62,4; -15,0] | schlechter | -60,5 / -52,1 / -41,4 / -76,4 / -3,9 / 1,9 / -57,2 / -20,2 |
| pai-031-noml − pai-ctx | 58,6 | [40,4; 76,8] | besser | [26,1; 91,0] | besser | 105,3 / -4,2 / 43,9 / 19,9 / 82,2 / 95,6 / 82,4 / 43,5 |

| Nr. | Kriterium | Ergebnis |
|---|---|---|
| T1 | keine ungültigen Entscheidungen, Aktionsversuche, Chip-Fehler | ✅ bestanden |
| T2 | Entscheidungszeit p95 ≤ 2.000 ms | ✅ bestanden (pai-020 59.49 ms, pai-ctx 34.27 ms, pai-030 63.9 ms, pai-031 63.99 ms, pai-031-noml 72.12 ms) |
| T3 | pai-031 − pai-030 (Übernahmeregel) | -6,0 [-13,5; 1,4] – nicht unterscheidbar; Besetzungen [-12,3; 0,2] nicht unterscheidbar ⇒ nicht belegt – Standard bleibt 0.3.0 |
| T4 | pai-031 − pai-020 | -32,2 [-47,2; -17,1] – schlechter; Besetzungen [-50,0; -14,3] schlechter |
| T5 | pai-030 − pai-020 (Wiederholung K4) | -26,1 [-40,0; -12,3] – schlechter; Besetzungen [-40,3; -11,9] schlechter |
| T6 | pai-031-noml − tag | 65,7 [51,4; 80,1] – besser; Besetzungen [44,8; 86,6] besser |
| T7 | pai-030 − tag (Wiederholung K3); pai-031 − tag | 78,3 [64,5; 92,1] – besser; Besetzungen [59,8; 96,9] besser; 72,3 [58,4; 86,2] – besser; Besetzungen [56,5; 88,1] besser |
| T8 | Fold-Kalibrierung pai-031: \|vorhergesagt − beobachtet\| ≤ 0,05 | 0.3454 gegen 0.3707 (Lücke -0.0253) ⇒ ✅ kalibriert; Brier 0.2064, ECE 0.0337 |

**Standard nach Regel T3:** `pai-030`.

