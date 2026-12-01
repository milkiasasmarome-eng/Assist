# Fold-Kalibrierung 0.3.0 – Bericht

Erzeugt von `tools/calibration/report.py` aus `tests/results/v03/calibration-report.json` (2026-11-27T13:05:12.305Z) und `calibration-report-adaptiveMl.json` (2026-11-27T13:16:08.231Z). Vorgehen und Übernahmeregel wurden vorab festgelegt: [KALIBRIERUNG_0.3.md](KALIBRIERUNG_0.3.md). Alle Angaben beziehen sich auf die Simulation mit synthetischen Gegnern.

## Daten

| Datensatz | Zweck | Reaktionen |
|---|---|---|
| `dev03` | Ursachenanalyse, Methodenwahl (5-fache Kreuzvalidierung nach Tischen), Anpassung | 14017 (mit ML-Läufen: 13126) |
| `val03` | einmalige Validierung und Übernahmeentscheidung | 8195 (mit ML-Läufen: 7558) |

Eine Reaktion ist die erste Antwort eines Gegners auf einen eigenen Bet/Raise auf einer Straße (Fold ja/nein). Die Vorhersage ist der Anteil der Monte-Carlo-Stichproben, in denen der Gegner foldet (Engine `pai-g-0.3.0`, ohne Kalibrierung).

## 1. Ursachen der Überschätzung (dev03, unkalibriert)

Basismodell: vorhergesagt im Mittel 0.678, beobachtet 0.539. Die Überschätzung ist kein einzelner Ausreißer, sondern tritt in fast allen Kontexten auf (Lücke = vorhergesagt − beobachtet):

**Straße**

| Klasse | n | vorhergesagt | beobachtet | Lücke |
|---|---|---|---|---|
| pre | 10355 | 0.759 | 0.647 | +0.112 |
| flop | 1963 | 0.463 | 0.270 | +0.193 |
| turn | 1146 | 0.455 | 0.183 | +0.272 |
| river | 553 | 0.398 | 0.203 | +0.196 |

**Einsatzgröße (Anteil am Pot)**

| Klasse | n | vorhergesagt | beobachtet | Lücke |
|---|---|---|---|---|
| s0.8-1.2 | 7011 | 0.695 | 0.558 | +0.137 |
| s>=1.2 | 4204 | 0.806 | 0.646 | +0.160 |
| s0.5-0.8 | 1357 | 0.532 | 0.447 | +0.085 |
| s<0.5 | 961 | 0.323 | 0.227 | +0.096 |
| allin | 484 | 0.443 | 0.198 | +0.244 |

**Gegnerzahl**

| Klasse | n | vorhergesagt | beobachtet | Lücke |
|---|---|---|---|---|
| multi | 9513 | 0.757 | 0.648 | +0.109 |
| hu | 4504 | 0.511 | 0.307 | +0.204 |

**Aktion des Helden**

| Klasse | n | vorhergesagt | beobachtet | Lücke |
|---|---|---|---|---|
| raise | 10558 | 0.743 | 0.627 | +0.116 |
| bet | 3459 | 0.480 | 0.268 | +0.212 |

**Position des Helden**

| Klasse | n | vorhergesagt | beobachtet | Lücke |
|---|---|---|---|---|
| oop | 9505 | 0.676 | 0.554 | +0.122 |
| ip | 4512 | 0.683 | 0.507 | +0.176 |

**Preflop-Stufe**

| Klasse | n | vorhergesagt | beobachtet | Lücke |
|---|---|---|---|---|
| 3bet | 6317 | 0.779 | 0.677 | +0.102 |
| post | 3662 | 0.451 | 0.232 | +0.218 |
| open | 3451 | 0.737 | 0.633 | +0.104 |
| 4bet+ | 587 | 0.666 | 0.404 | +0.263 |

**Je Gegner (dev03, Basismodell):** e2 +0.36 (n=972), e12 +0.35 (n=1131), e3 +0.34 (n=1236), e6 +0.33 (n=1764), e5 +0.16 (n=821), e15 +0.15 (n=878), e9 +0.10 (n=974), e11 +0.02 (n=1418), e13 +0.01 (n=597), e7 -0.01 (n=752), e4 -0.02 (n=501), e8 -0.03 (n=661), e10 -0.06 (n=612), e1 -0.06 (n=1113), e14 -0.09 (n=587).

Deutung: Die Populationswerte des Basismodells (Fold gegen C-Bet, 3-Bet usw.) liegen über dem Verhalten der synthetischen Gegner, besonders postflop (Turn) und gegen mittlere Einsätze. Die Lücke ist je Gegner sehr unterschiedlich: Gegen passive Calling-Stations wird stark überschätzt, gegen enge Gegner unterschätzt. Eine globale Kalibrierung korrigiert nur den Populationsfehler; den Fehler je Gegner muss das adaptive Modell über das Gegnerprofil verringern (siehe adaptives Modell).

## 2. Methodenwahl (nur dev03, 5-fache Kreuzvalidierung)

| Modell | Methode | Brier | Log Loss | ECE |
|---|---|---|---|---|
| base | roh | 0.2288 | 0.6777 | 0.1457 |
| base | platt | 0.2110 | 0.6124 | 0.0324 |
| base | logistisch-kontext **(gewählt)** | 0.2029 | 0.5941 | 0.0132 |
| base | isoton | 0.2092 | 0.6068 | 0.0401 |
| base | isoton-strasse | 0.2035 | 0.5943 | 0.0231 |
| adaptive | roh | 0.2075 | 0.6323 | 0.1177 |
| adaptive | platt | 0.1966 | 0.5836 | 0.0615 |
| adaptive | logistisch-kontext | 0.1930 | 0.5747 | 0.0324 |
| adaptive | isoton | 0.1903 | 0.5661 | 0.0135 |
| adaptive | isoton-strasse **(gewählt)** | 0.1889 | 0.5628 | 0.0165 |
| adaptiveMl | roh | 0.1875 | 0.5632 | 0.0750 |
| adaptiveMl | platt | 0.1828 | 0.5504 | 0.0517 |
| adaptiveMl | logistisch-kontext | 0.1816 | 0.5460 | 0.0440 |
| adaptiveMl | isoton | 0.1793 | 0.5341 | 0.0149 |
| adaptiveMl | isoton-strasse **(gewählt)** | 0.1792 | 0.5341 | 0.0160 |

Gewählt wird nach der Übernahmeregel der kleinste Log Loss. Platt und logistische Regression (parametrisch) wurden gegen isotone Regression (nichtparametrisch, global und je Straße) verglichen.

## 3. Validierung (val03, einmalig) und Übernahme

| Modell | Methode | Zeilen dev/val | Log Loss roh → kal. | ΔLog Loss [95 %] Tisch×Block | ΔLog Loss [95 %] Gegner | ΔBrier [95 %] Tisch×Block | ΔBrier [95 %] Gegner | ECE roh → kal. | Mittel roh → kal. (beob.) | übernommen |
|---|---|---|---|---|---|---|---|---|---|---|
| base | logistisch-kontext | 14017/8195 | 0.6834 → 0.6248 | -0.0586 [-0.0671; -0.0502] | -0.0586 [-0.1263; +0.0012] | -0.0257 [-0.0291; -0.0224] | -0.0257 [-0.0525; -0.0032] | 0.163 → 0.078 | 0.646 → 0.504 (0.484) | **nein** |
| adaptive | isoton-strasse | 13776/8061 | 0.6131 → 0.5820 | -0.0310 [-0.0390; -0.0233] | -0.0310 [-0.0774; +0.0111] | -0.0159 [-0.0189; -0.0127] | -0.0159 [-0.0356; +0.0020] | 0.127 → 0.046 | 0.605 → 0.477 (0.485) | **nein** |
| adaptiveMl | isoton-strasse | 13126/7558 | 0.5644 → 0.5306 | -0.0337 [-0.0392; -0.0284] | -0.0337 [-0.0584; -0.0119] | -0.0133 [-0.0152; -0.0113] | -0.0133 [-0.0244; -0.0036] | 0.091 → 0.041 | 0.576 → 0.511 (0.507) | **ja** |

Unsicherheit: Cluster-Bootstrap mit 1.000 Wiederholungen über 80 Cluster (Tisch × Block von 100 Händen) und über 10 Gegner. Übernahmeregel (Nachtrag 2): obere Grenzen von ΔLog Loss und ΔBrier < 0 in **beiden** Bootstraps und ECE sinkt. Übernommene Kalibratoren stehen in `src/strategy/data/fold-calibration.js`; nicht übernommene werden nicht verwendet (die Engine rechnet dann mit den Rohvorhersagen).

- **base: nicht übernommen.** Über Tisch×Block ist die Verbesserung eindeutig, über Gegner nicht: obere Grenze ΔLog Loss +0.0012, ΔBrier -0.0032. Die Populationskorrektur hilft im Mittel, aber nicht verlässlich für jeden Gegner (Abschnitt 5, je Gegner).
- **adaptive: nicht übernommen.** Über Tisch×Block ist die Verbesserung eindeutig, über Gegner nicht: obere Grenze ΔLog Loss +0.0111, ΔBrier +0.0020. Die Populationskorrektur hilft im Mittel, aber nicht verlässlich für jeden Gegner (Abschnitt 5, je Gegner).


### Alle Methoden auf val03 (nur beschreibend, beeinflussen die Wahl nicht)

| Modell | Methode | Brier | Log Loss | ECE | Mittel vorhergesagt |
|---|---|---|---|---|---|
| base | roh | 0.2444 | 0.6834 | 0.1634 | 0.646 |
| base | platt | 0.2149 | 0.6150 | 0.0468 | 0.505 |
| base | logistisch-kontext | 0.2187 | 0.6248 | 0.0780 | 0.504 |
| base | isoton | 0.2190 | 0.6252 | 0.1104 | 0.503 |
| base | isoton-strasse | 0.2186 | 0.6244 | 0.0854 | 0.504 |
| adaptive | roh | 0.2154 | 0.6131 | 0.1272 | 0.605 |
| adaptive | platt | 0.1987 | 0.5799 | 0.0535 | 0.492 |
| adaptive | logistisch-kontext | 0.2011 | 0.5847 | 0.0692 | 0.499 |
| adaptive | isoton | 0.1986 | 0.5804 | 0.0372 | 0.484 |
| adaptive | isoton-strasse | 0.1995 | 0.5820 | 0.0462 | 0.477 |
| adaptiveMl | roh | 0.1898 | 0.5644 | 0.0912 | 0.576 |
| adaptiveMl | platt | 0.1837 | 0.5537 | 0.0848 | 0.509 |
| adaptiveMl | logistisch-kontext | 0.1829 | 0.5486 | 0.0610 | 0.513 |
| adaptiveMl | isoton | 0.1774 | 0.5328 | 0.0413 | 0.511 |
| adaptiveMl | isoton-strasse | 0.1765 | 0.5306 | 0.0405 | 0.511 |

- base: kleinster Log Loss auf val03 hätte `platt`, kleinster ECE `platt`; gewählt (dev03) wurde `logistisch-kontext` – abweichend.
- adaptive: kleinster Log Loss auf val03 hätte `platt`, kleinster ECE `isoton`; gewählt (dev03) wurde `isoton-strasse` – abweichend.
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
| base | 0–0.1 | 30 | 0.059 / 0.100 | 36 | 0.070 / 0.056 |
| base | 0.1–0.2 | 32 | 0.158 / 0.281 | 667 | 0.167 / 0.205 |
| base | 0.2–0.3 | 80 | 0.253 / 0.113 | 1424 | 0.245 / 0.312 |
| base | 0.3–0.4 | 760 | 0.326 / 0.254 | 760 | 0.333 / 0.403 |
| base | 0.4–0.5 | 687 | 0.456 / 0.252 | 229 | 0.482 / 0.231 |
| base | 0.5–0.6 | 1492 | 0.548 / 0.331 | 2197 | 0.550 / 0.482 |
| base | 0.6–0.7 | 2278 | 0.624 / 0.503 | 1655 | 0.679 / 0.569 |
| base | 0.7–0.8 | 129 | 0.743 / 0.550 | 676 | 0.757 / 0.746 |
| base | 0.8–0.9 | 1739 | 0.828 / 0.551 | 551 | 0.827 / 0.949 |
| base | 0.9–1 | 968 | 0.963 / 0.941 | 0 | – / – |
| adaptive | 0–0.1 | 247 | 0.043 / 0.101 | 112 | 0.073 / 0.062 |
| adaptive | 0.1–0.2 | 243 | 0.150 / 0.214 | 596 | 0.161 / 0.188 |
| adaptive | 0.2–0.3 | 206 | 0.254 / 0.194 | 1397 | 0.230 / 0.253 |
| adaptive | 0.3–0.4 | 725 | 0.342 / 0.245 | 381 | 0.351 / 0.323 |
| adaptive | 0.4–0.5 | 707 | 0.449 / 0.263 | 2971 | 0.433 / 0.449 |
| adaptive | 0.5–0.6 | 1357 | 0.554 / 0.419 | 105 | 0.543 / 0.533 |
| adaptive | 0.6–0.7 | 2182 | 0.642 / 0.430 | 448 | 0.681 / 0.460 |
| adaptive | 0.7–0.8 | 829 | 0.738 / 0.621 | 792 | 0.755 / 0.702 |
| adaptive | 0.8–0.9 | 476 | 0.848 / 0.832 | 1259 | 0.828 / 0.924 |
| adaptive | 0.9–1 | 1089 | 0.959 / 0.930 | 0 | – / – |
| adaptiveMl | 0–0.1 | 338 | 0.044 / 0.207 | 81 | 0.092 / 0.222 |
| adaptiveMl | 0.1–0.2 | 273 | 0.149 / 0.158 | 1045 | 0.156 / 0.180 |
| adaptiveMl | 0.2–0.3 | 358 | 0.255 / 0.226 | 1173 | 0.259 / 0.228 |
| adaptiveMl | 0.3–0.4 | 721 | 0.352 / 0.203 | 740 | 0.348 / 0.269 |
| adaptiveMl | 0.4–0.5 | 974 | 0.456 / 0.265 | 594 | 0.460 / 0.367 |
| adaptiveMl | 0.5–0.6 | 1186 | 0.543 / 0.327 | 468 | 0.542 / 0.515 |
| adaptiveMl | 0.6–0.7 | 1289 | 0.653 / 0.625 | 1752 | 0.674 / 0.671 |
| adaptiveMl | 0.7–0.8 | 1019 | 0.742 / 0.748 | 716 | 0.721 / 0.810 |
| adaptiveMl | 0.8–0.9 | 494 | 0.850 / 0.828 | 359 | 0.856 / 0.947 |
| adaptiveMl | 0.9–1 | 906 | 0.937 / 0.957 | 630 | 0.947 / 0.956 |

## 5. Kalibrierung je Kontext (val03, Basismodell)

| Kontext | Klasse | n | Lücke roh | Lücke kalibriert |
|---|---|---|---|---|
| Straße | pre | 5617 | +0.162 | +0.052 |
| Straße | flop | 1445 | +0.116 | -0.076 |
| Straße | turn | 772 | +0.239 | -0.025 |
| Straße | river | 361 | +0.184 | -0.014 |
| Einsatzgröße (Anteil am Pot) | s0.8-1.2 | 4748 | +0.154 | +0.015 |
| Einsatzgröße (Anteil am Pot) | s>=1.2 | 1540 | +0.220 | +0.059 |
| Einsatzgröße (Anteil am Pot) | s0.5-0.8 | 870 | +0.178 | +0.021 |
| Einsatzgröße (Anteil am Pot) | s<0.5 | 761 | +0.063 | -0.021 |
| Einsatzgröße (Anteil am Pot) | allin | 276 | +0.207 | -0.030 |
| Gegnerzahl | multi | 5188 | +0.150 | +0.046 |
| Gegnerzahl | hu | 3007 | +0.183 | -0.026 |
| Preflop-Stufe | open | 2912 | +0.143 | +0.040 |
| Preflop-Stufe | post | 2578 | +0.162 | -0.052 |
| Preflop-Stufe | 3bet | 2334 | +0.185 | +0.090 |
| Preflop-Stufe | 4bet+ | 371 | +0.167 | -0.097 |

adaptive, Lücke je Straße roh → kalibriert: pre +0.132 → +0.010, flop +0.064 → -0.062, turn +0.161 → -0.031, river +0.073 → -0.023.

adaptiveMl, Lücke je Straße roh → kalibriert: pre +0.089 → +0.018, flop +0.039 → -0.031, turn +0.014 → -0.031, river -0.060 → -0.035.

**Verteilung der Kontexte dev03 → val03** (Anteile): Straße: pre 0.74→0.69, flop 0.14→0.18, turn 0.08→0.09, river 0.04→0.04; Einsatzgröße (Anteil am Pot): s0.5-0.8 0.10→0.11, s0.8-1.2 0.50→0.58, allin 0.03→0.03, s<0.5 0.07→0.09, s>=1.2 0.30→0.19; Gegnerzahl: multi 0.68→0.63, hu 0.32→0.37; Preflop-Stufe: 3bet 0.45→0.28, post 0.26→0.31, open 0.25→0.36, 4bet+ 0.04→0.05.

Größte verbleibende Lücken nach der Kalibrierung (Basismodell, Klassen mit n ≥ 100): Preflop-Stufe 4bet+ -0.097 (n=371); Preflop-Stufe 3bet +0.090 (n=2334); Straße flop -0.076 (n=1445); Einsatzgröße (Anteil am Pot) s>=1.2 +0.059 (n=1540). Die Kalibrierung ist eine Populationskorrektur; je Gegner bleiben Fehler (siehe Abschnitt 1).

## 5b. Je Gegner und je Bereich der Rohvorhersage (val03, beschreibend)

**base** – Lücke je Gegner roh → kalibriert: v1 +0.04 → -0.08, v8 +0.31 → +0.14, v6 -0.01 → -0.13, v2 +0.15 → +0.01, v5 +0.22 → +0.04, v3 +0.42 → +0.26, v10 +0.10 → -0.05, v7 -0.02 → -0.14, v9 +0.41 → +0.26, v4 +0.13 → -0.01.

| Rohvorhersage | n | roh: vorhergesagt / beobachtet | kalibriert: vorhergesagt |
|---|---|---|---|
| 0.1–0.2 | 32 | 0.158 / 0.281 | 0.128 |
| 0.2–0.3 | 80 | 0.253 / 0.113 | 0.153 |
| 0.3–0.4 | 760 | 0.326 / 0.254 | 0.229 |
| 0.4–0.5 | 687 | 0.456 / 0.252 | 0.282 |
| 0.5–0.6 | 1492 | 0.548 / 0.331 | 0.329 |
| 0.6–0.7 | 2278 | 0.624 / 0.503 | 0.524 |
| 0.7–0.8 | 129 | 0.743 / 0.550 | 0.608 |
| 0.8–0.9 | 1739 | 0.828 / 0.551 | 0.686 |
| 0.9–1 | 968 | 0.963 / 0.941 | 0.809 |
| 0–0.1 | 30 | 0.059 / 0.100 | 0.074 |

**adaptive** – Lücke je Gegner roh → kalibriert: v1 +0.02 → -0.11, v8 +0.18 → +0.04, v6 -0.00 → -0.14, v2 +0.08 → -0.03, v5 +0.23 → +0.05, v3 +0.31 → +0.22, v10 +0.07 → -0.04, v7 +0.01 → -0.11, v9 +0.31 → +0.22, v4 +0.15 → -0.01.

| Rohvorhersage | n | roh: vorhergesagt / beobachtet | kalibriert: vorhergesagt |
|---|---|---|---|
| 0.1–0.2 | 243 | 0.150 / 0.214 | 0.178 |
| 0.2–0.3 | 206 | 0.254 / 0.194 | 0.187 |
| 0.3–0.4 | 725 | 0.342 / 0.245 | 0.217 |
| 0.4–0.5 | 707 | 0.449 / 0.263 | 0.277 |
| 0.5–0.6 | 1357 | 0.554 / 0.419 | 0.384 |
| 0.6–0.7 | 2182 | 0.642 / 0.430 | 0.466 |
| 0.7–0.8 | 829 | 0.738 / 0.621 | 0.678 |
| 0.8–0.9 | 476 | 0.848 / 0.832 | 0.795 |
| 0.9–1 | 1089 | 0.959 / 0.930 | 0.831 |
| 0–0.1 | 247 | 0.043 / 0.101 | 0.111 |

**adaptiveMl** – Lücke je Gegner roh → kalibriert: v6 +0.01 → -0.03, v1 +0.01 → -0.04, v8 +0.07 → -0.02, v2 +0.04 → -0.01, v5 +0.10 → +0.02, v10 +0.04 → -0.02, v7 +0.02 → -0.05, v3 +0.24 → +0.15, v9 +0.23 → +0.15, v4 +0.09 → +0.01.

| Rohvorhersage | n | roh: vorhergesagt / beobachtet | kalibriert: vorhergesagt |
|---|---|---|---|
| 0.1–0.2 | 273 | 0.149 / 0.158 | 0.150 |
| 0.2–0.3 | 358 | 0.255 / 0.226 | 0.168 |
| 0.3–0.4 | 721 | 0.352 / 0.203 | 0.235 |
| 0.4–0.5 | 974 | 0.456 / 0.265 | 0.297 |
| 0.5–0.6 | 1186 | 0.543 / 0.327 | 0.434 |
| 0.6–0.7 | 1289 | 0.653 / 0.625 | 0.643 |
| 0.7–0.8 | 1019 | 0.742 / 0.748 | 0.694 |
| 0.8–0.9 | 494 | 0.850 / 0.828 | 0.749 |
| 0.9–1 | 906 | 0.937 / 0.957 | 0.921 |
| 0–0.1 | 338 | 0.044 / 0.207 | 0.130 |

## 6. Grenzen

- Kalibriert wird die Fold-Wahrscheinlichkeit je Gegner auf den ersten eigenen Einsatz einer Straße; die Re-Raise-Wahrscheinlichkeit wird nicht kalibriert, nur berichtet.
- Die Daten stammen nur aus den Optionen, die die Engine gewählt hat; angewendet würde ein Kalibrator auf alle Optionen (Auswahlverzerrung, Prüfer A/B).
- val03 hat nur 10 Gegner; die Übernahmeentscheidung über Gegner-Cluster ist deshalb unscharf (breite Intervalle).
- Die Kalibratoren sind auf die Gegnerfamilien der Simulation angepasst. Gegen andere Gegner (Menschen, andere Programme) ist die Kalibrierung nicht belegt; die Wirkung auf neuen Gegnern (`test3`) wird im strategischen Abschlusstest (K9) berichtet.
- Isotone Regression ist stückweise konstant; an Klassengrenzen springt die Fold-Wahrscheinlichkeit, was einzelne Entscheidungen sprunghaft ändern kann.
- Die Re-Raise-Modellierung ist vereinfacht (fester Raise-Anteil der stärksten Range-Teile, feste Raise-Größe); keine GTO-Lösung.

