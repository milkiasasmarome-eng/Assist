# Fold-Kalibrierung 0.3.0 – Bericht

Erzeugt von `tools/calibration/report.py` aus `tests/results/v03/calibration-report.json` (2026-11-27T11:16:01.453Z) und `calibration-report-adaptiveMl.json` (2026-11-27T11:27:25.782Z). Vorgehen und Übernahmeregel wurden vorab festgelegt: [KALIBRIERUNG_0.3.md](KALIBRIERUNG_0.3.md). Alle Angaben beziehen sich auf die Simulation mit synthetischen Gegnern.

## Daten

| Datensatz | Zweck | Reaktionen |
|---|---|---|
| `dev03` | Ursachenanalyse, Methodenwahl (5-fache Kreuzvalidierung nach Tischen), Anpassung | 7283 (mit ML-Läufen: 6973) |
| `val03` | einmalige Validierung und Übernahmeentscheidung | 5607 (mit ML-Läufen: 5147) |

Eine Reaktion ist die erste Antwort eines Gegners auf einen eigenen Bet/Raise auf einer Straße (Fold ja/nein). Die Vorhersage ist der Anteil der Monte-Carlo-Stichproben, in denen der Gegner foldet (Engine `pai-g-0.3.0`, ohne Kalibrierung).

## 1. Ursachen der Überschätzung (dev03, unkalibriert)

Basismodell: vorhergesagt im Mittel 0.613, beobachtet 0.484. Die Überschätzung ist kein einzelner Ausreißer, sondern tritt in fast allen Kontexten auf (Lücke = vorhergesagt − beobachtet):

**Straße**

| Klasse | n | vorhergesagt | beobachtet | Lücke |
|---|---|---|---|---|
| pre | 4759 | 0.703 | 0.610 | +0.092 |
| flop | 1330 | 0.456 | 0.280 | +0.176 |
| turn | 790 | 0.446 | 0.185 | +0.261 |
| river | 404 | 0.404 | 0.253 | +0.152 |

**Einsatzgröße (Anteil am Pot)**

| Klasse | n | vorhergesagt | beobachtet | Lücke |
|---|---|---|---|---|
| s0.8-1.2 | 4932 | 0.670 | 0.545 | +0.125 |
| s>=1.2 | 906 | 0.666 | 0.555 | +0.111 |
| s<0.5 | 641 | 0.312 | 0.225 | +0.087 |
| s0.5-0.8 | 535 | 0.442 | 0.237 | +0.205 |
| allin | 269 | 0.452 | 0.231 | +0.222 |

**Gegnerzahl**

| Klasse | n | vorhergesagt | beobachtet | Lücke |
|---|---|---|---|---|
| multi | 4071 | 0.685 | 0.596 | +0.089 |
| hu | 3212 | 0.521 | 0.341 | +0.180 |

**Aktion des Helden**

| Klasse | n | vorhergesagt | beobachtet | Lücke |
|---|---|---|---|---|
| raise | 4804 | 0.677 | 0.582 | +0.095 |
| bet | 2479 | 0.489 | 0.293 | +0.195 |

**Position des Helden**

| Klasse | n | vorhergesagt | beobachtet | Lücke |
|---|---|---|---|---|
| oop | 5314 | 0.633 | 0.509 | +0.124 |
| ip | 1969 | 0.560 | 0.415 | +0.145 |

**Preflop-Stufe**

| Klasse | n | vorhergesagt | beobachtet | Lücke |
|---|---|---|---|---|
| open | 3399 | 0.735 | 0.634 | +0.101 |
| post | 2524 | 0.445 | 0.246 | +0.199 |
| 3bet | 1114 | 0.617 | 0.562 | +0.055 |
| 4bet+ | 246 | 0.635 | 0.496 | +0.139 |

**Je Gegner (dev03, Basismodell):** e3 +0.34 (n=1044), e2 +0.32 (n=677), e12 +0.31 (n=681), e6 +0.29 (n=671), e15 +0.17 (n=380), e5 +0.14 (n=460), e9 +0.09 (n=405), e10 -0.01 (n=135), e11 -0.01 (n=755), e13 -0.01 (n=290), e4 -0.02 (n=268), e8 -0.05 (n=274), e14 -0.12 (n=269), e7 -0.12 (n=272), e1 -0.15 (n=702).

Deutung: Die Populationswerte des Basismodells (Fold gegen C-Bet, 3-Bet usw.) liegen über dem Verhalten der synthetischen Gegner, besonders postflop (Turn) und gegen mittlere Einsätze. Die Lücke ist je Gegner sehr unterschiedlich: Gegen passive Calling-Stations wird stark überschätzt, gegen enge Gegner unterschätzt. Eine globale Kalibrierung korrigiert nur den Populationsfehler; den Fehler je Gegner muss das adaptive Modell über das Gegnerprofil verringern (siehe adaptives Modell).

## 2. Methodenwahl (nur dev03, 5-fache Kreuzvalidierung)

| Modell | Methode | Brier | Log Loss | ECE |
|---|---|---|---|---|
| base | roh | 0.2427 | 0.6842 | 0.1297 |
| base | platt | 0.2267 | 0.6450 | 0.0456 |
| base | logistisch-kontext **(gewählt)** | 0.2175 | 0.6247 | 0.0231 |
| base | isoton | 0.2223 | 0.6355 | 0.0222 |
| base | isoton-strasse | 0.2174 | 0.6249 | 0.0217 |
| adaptive | roh | 0.2142 | 0.6234 | 0.0928 |
| adaptive | platt | 0.2065 | 0.6057 | 0.0564 |
| adaptive | logistisch-kontext | 0.2035 | 0.5965 | 0.0351 |
| adaptive | isoton | 0.2030 | 0.5937 | 0.0114 |
| adaptive | isoton-strasse **(gewählt)** | 0.2016 | 0.5927 | 0.0311 |
| adaptiveMl | roh | 0.1903 | 0.5763 | 0.0759 |
| adaptiveMl | platt | 0.1886 | 0.5718 | 0.0771 |
| adaptiveMl | logistisch-kontext | 0.1883 | 0.5669 | 0.0562 |
| adaptiveMl | isoton | 0.1817 | 0.5491 | 0.0202 |
| adaptiveMl | isoton-strasse **(gewählt)** | 0.1809 | 0.5473 | 0.0166 |

Gewählt wird nach der Übernahmeregel der kleinste Log Loss. Platt und logistische Regression (parametrisch) wurden gegen isotone Regression (nichtparametrisch, global und je Straße) verglichen.

## 3. Validierung (val03, einmalig) und Übernahme

| Modell | Methode | n | Log Loss roh → kal. | ΔLog Loss [95 %] | Brier roh → kal. | ΔBrier [95 %] | ECE roh → kal. | Mittel vorhergesagt roh → kal. | beobachtet | übernommen |
|---|---|---|---|---|---|---|---|---|---|---|
| base | logistisch-kontext | 5607 | 0.7418 → 0.6589 | -0.0829 [-0.0932; -0.0726] | 0.2671 → 0.2331 | -0.0341 [-0.0386; -0.0296] | 0.152 → 0.060 | 0.610 → 0.477 | 0.459 | ja |
| adaptive | isoton-strasse | 5607 | 0.6585 → 0.6233 | -0.0352 [-0.0434; -0.0272] | 0.2329 → 0.2154 | -0.0176 [-0.0207; -0.0144] | 0.113 → 0.033 | 0.561 → 0.474 | 0.459 | ja |
| adaptiveMl | isoton-strasse | 5147 | 0.6148 → 0.5808 | -0.0340 [-0.0417; -0.0266] | 0.2078 → 0.1964 | -0.0114 [-0.0139; -0.0091] | 0.091 → 0.035 | 0.529 → 0.491 | 0.468 | ja |

Unsicherheit: Cluster-Bootstrap mit 1.000 Wiederholungen über 80 Cluster (Tisch × Block von 100 Händen). Alle drei Kalibratoren erfüllen die drei Bedingungen der Übernahmeregel und sind aktiv (`src/strategy/data/fold-calibration.js`).

### Alle Methoden auf val03 (nur beschreibend, beeinflussen die Wahl nicht)

| Modell | Methode | Brier | Log Loss | ECE | Mittel vorhergesagt |
|---|---|---|---|---|---|
| base | roh | 0.2671 | 0.7418 | 0.1521 | 0.610 |
| base | platt | 0.2442 | 0.6819 | 0.0856 | 0.481 |
| base | logistisch-kontext | 0.2331 | 0.6589 | 0.0599 | 0.477 |
| base | isoton | 0.2420 | 0.6821 | 0.1037 | 0.462 |
| base | isoton-strasse | 0.2404 | 0.6799 | 0.0794 | 0.478 |
| adaptive | roh | 0.2329 | 0.6585 | 0.1131 | 0.561 |
| adaptive | platt | 0.2209 | 0.6323 | 0.0486 | 0.476 |
| adaptive | logistisch-kontext | 0.2192 | 0.6270 | 0.0472 | 0.475 |
| adaptive | isoton | 0.2188 | 0.6268 | 0.0189 | 0.461 |
| adaptive | isoton-strasse | 0.2154 | 0.6233 | 0.0333 | 0.474 |
| adaptiveMl | roh | 0.2078 | 0.6148 | 0.0910 | 0.529 |
| adaptiveMl | platt | 0.2034 | 0.6050 | 0.0778 | 0.485 |
| adaptiveMl | logistisch-kontext | 0.2026 | 0.5984 | 0.0561 | 0.484 |
| adaptiveMl | isoton | 0.1970 | 0.5824 | 0.0428 | 0.491 |
| adaptiveMl | isoton-strasse | 0.1964 | 0.5808 | 0.0353 | 0.491 |

- base: kleinster Log Loss auf val03 hätte `logistisch-kontext`, kleinster ECE `logistisch-kontext`; gewählt (dev03) wurde `logistisch-kontext` – übereinstimmend.
- adaptive: kleinster Log Loss auf val03 hätte `isoton-strasse`, kleinster ECE `isoton`; gewählt (dev03) wurde `isoton-strasse` – übereinstimmend.
- adaptiveMl: kleinster Log Loss auf val03 hätte `isoton-strasse`, kleinster ECE `isoton-strasse`; gewählt (dev03) wurde `isoton-strasse` – übereinstimmend.

Diese Übersicht ändert die vorab auf dev03 getroffene Wahl nicht (sonst würde val03 zur Anpassung benutzt).

## 4. Kalibrierungsdiagramme (val03)

![Kalibrierungsdiagramm base](img/kalibrierung-base.svg)

*Basismodell (Populationswerte); Zahlen an den Punkten = Anzahl Reaktionen je Klasse.*

![Kalibrierungsdiagramm adaptive](img/kalibrierung-adaptive.svg)

*adaptives Modell (Gegnerprofil); Zahlen an den Punkten = Anzahl Reaktionen je Klasse.*

![Kalibrierungsdiagramm adaptiveMl](img/kalibrierung-adaptiveMl.svg)

*adaptives Modell mit ML-Schätzung (gbm-v6); Zahlen an den Punkten = Anzahl Reaktionen je Klasse.*

| Modell | Klasse | n | roh: vorhergesagt / beobachtet | kalibriert: n | vorhergesagt / beobachtet |
|---|---|---|---|---|---|
| base | 0–0.1 | 19 | 0.048 / 0.053 | 12 | 0.083 / 0.000 |
| base | 0.1–0.2 | 33 | 0.153 / 0.303 | 461 | 0.166 / 0.208 |
| base | 0.2–0.3 | 132 | 0.268 / 0.250 | 1214 | 0.250 / 0.317 |
| base | 0.3–0.4 | 516 | 0.329 / 0.267 | 355 | 0.358 / 0.304 |
| base | 0.4–0.5 | 451 | 0.456 / 0.295 | 271 | 0.466 / 0.524 |
| base | 0.5–0.6 | 1323 | 0.555 / 0.379 | 1231 | 0.549 / 0.512 |
| base | 0.6–0.7 | 1506 | 0.619 / 0.586 | 2056 | 0.661 / 0.588 |
| base | 0.7–0.8 | 140 | 0.776 / 0.357 | 7 | 0.702 / 0.857 |
| base | 0.8–0.9 | 1487 | 0.825 / 0.555 | 0 | – / – |
| base | 0.9–1 | 0 | – / – | 0 | – / – |
| adaptive | 0–0.1 | 171 | 0.045 / 0.111 | 147 | 0.063 / 0.102 |
| adaptive | 0.1–0.2 | 189 | 0.149 / 0.259 | 271 | 0.162 / 0.203 |
| adaptive | 0.2–0.3 | 204 | 0.257 / 0.196 | 1163 | 0.248 / 0.247 |
| adaptive | 0.3–0.4 | 551 | 0.344 / 0.249 | 186 | 0.353 / 0.312 |
| adaptive | 0.4–0.5 | 469 | 0.449 / 0.271 | 1772 | 0.482 / 0.502 |
| adaptive | 0.5–0.6 | 1245 | 0.555 / 0.482 | 937 | 0.533 / 0.463 |
| adaptive | 0.6–0.7 | 1618 | 0.647 / 0.475 | 214 | 0.631 / 0.598 |
| adaptive | 0.7–0.8 | 650 | 0.736 / 0.640 | 202 | 0.747 / 0.673 |
| adaptive | 0.8–0.9 | 382 | 0.841 / 0.806 | 594 | 0.833 / 0.790 |
| adaptive | 0.9–1 | 128 | 0.932 / 0.859 | 121 | 0.951 / 0.851 |
| adaptiveMl | 0–0.1 | 323 | 0.040 / 0.198 | 201 | 0.071 / 0.159 |
| adaptiveMl | 0.1–0.2 | 210 | 0.147 / 0.200 | 510 | 0.159 / 0.176 |
| adaptiveMl | 0.2–0.3 | 276 | 0.259 / 0.192 | 1129 | 0.249 / 0.253 |
| adaptiveMl | 0.3–0.4 | 537 | 0.353 / 0.253 | 403 | 0.345 / 0.275 |
| adaptiveMl | 0.4–0.5 | 739 | 0.457 / 0.273 | 295 | 0.454 / 0.346 |
| adaptiveMl | 0.5–0.6 | 772 | 0.545 / 0.360 | 142 | 0.523 / 0.451 |
| adaptiveMl | 0.6–0.7 | 1039 | 0.653 / 0.634 | 745 | 0.683 / 0.585 |
| adaptiveMl | 0.7–0.8 | 822 | 0.740 / 0.758 | 1407 | 0.725 / 0.726 |
| adaptiveMl | 0.8–0.9 | 309 | 0.843 / 0.780 | 212 | 0.833 / 0.811 |
| adaptiveMl | 0.9–1 | 120 | 0.924 / 0.933 | 103 | 0.953 / 0.932 |

## 5. Kalibrierung je Kontext (val03, Basismodell)

| Kontext | Klasse | n | Lücke roh | Lücke kalibriert |
|---|---|---|---|---|
| Straße | pre | 3554 | +0.144 | +0.050 |
| Straße | flop | 1109 | +0.111 | -0.069 |
| Straße | turn | 630 | +0.244 | -0.013 |
| Straße | river | 314 | +0.175 | +0.027 |
| Einsatzgröße (Anteil am Pot) | s0.8-1.2 | 3901 | +0.146 | +0.023 |
| Einsatzgröße (Anteil am Pot) | s<0.5 | 562 | +0.052 | -0.037 |
| Einsatzgröße (Anteil am Pot) | s>=1.2 | 508 | +0.273 | +0.105 |
| Einsatzgröße (Anteil am Pot) | s0.5-0.8 | 450 | +0.164 | -0.018 |
| Einsatzgröße (Anteil am Pot) | allin | 186 | +0.172 | -0.066 |
| Gegnerzahl | multi | 3199 | +0.125 | +0.038 |
| Gegnerzahl | hu | 2408 | +0.184 | -0.009 |
| Preflop-Stufe | open | 2807 | +0.137 | +0.038 |
| Preflop-Stufe | post | 2053 | +0.162 | -0.037 |
| Preflop-Stufe | 3bet | 506 | +0.242 | +0.204 |
| Preflop-Stufe | 4bet+ | 241 | +0.018 | -0.141 |

adaptive, Lücke je Straße roh → kalibriert: pre +0.106 → +0.018, flop +0.057 → +0.017, turn +0.171 → -0.022, river +0.075 → +0.043.

adaptiveMl, Lücke je Straße roh → kalibriert: pre +0.088 → +0.041, flop +0.021 → -0.004, turn +0.025 → -0.014, river -0.081 → -0.047.

**Verteilung der Kontexte dev03 → val03** (Anteile): Straße: pre 0.65→0.63, flop 0.18→0.20, turn 0.11→0.11, river 0.06→0.06; Einsatzgröße (Anteil am Pot): s0.8-1.2 0.68→0.70, s<0.5 0.09→0.10, allin 0.04→0.03, s0.5-0.8 0.07→0.08, s>=1.2 0.12→0.09; Gegnerzahl: hu 0.44→0.43, multi 0.56→0.57; Preflop-Stufe: open 0.47→0.50, 3bet 0.15→0.09, post 0.35→0.37, 4bet+ 0.03→0.04.

Größte verbleibende Lücken nach der Kalibrierung (Basismodell, Klassen mit n ≥ 100): Preflop-Stufe 3bet +0.204 (n=506); Preflop-Stufe 4bet+ -0.141 (n=241); Einsatzgröße (Anteil am Pot) s>=1.2 +0.105 (n=508); Straße flop -0.069 (n=1109). Die Kalibrierung ist eine Populationskorrektur; je Gegner bleiben Fehler (siehe Abschnitt 1).

## 6. Grenzen

- Kalibriert wird die Fold-Wahrscheinlichkeit je Gegner auf den ersten eigenen Einsatz einer Straße; die Re-Raise-Wahrscheinlichkeit wird nicht kalibriert, nur berichtet.
- Die Kalibratoren sind auf die Gegnerfamilien der Simulation angepasst. Gegen andere Gegner (Menschen, andere Programme) ist die Kalibrierung nicht belegt; die Wirkung auf neuen Gegnern (`test3`) wird im strategischen Abschlusstest (K9) berichtet.
- Isotone Regression ist stückweise konstant; an Klassengrenzen springt die Fold-Wahrscheinlichkeit, was einzelne Entscheidungen sprunghaft ändern kann.
- Die Re-Raise-Modellierung ist vereinfacht (fester Raise-Anteil der stärksten Range-Teile, feste Raise-Größe); keine GTO-Lösung.

