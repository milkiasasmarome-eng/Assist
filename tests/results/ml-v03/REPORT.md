# Modul F – Modellvergleich (automatisch erzeugt)

Erzeugt von `tools/ml/report.js` aus `compare.json` (Lauf 2026-11-27T11:18:16.711Z, Modus **v03**, Node v22.23.5, linux/x64, 2 Kerne). Laufzeit 113.3 s, CPU 116.8 s. Alle Zahlen stammen aus diesem Lauf.

Prüfsummen: Kriterien `d4b5593bd1418696`, Konfiguration `85fee711725827da`, unbekannte Strategien `381dd991a99aa671`, Merkmale `a05e5ac7f3c35e76`, Populations-Prior `cb03a3c63be1f867`, Datensatz gesamt `4694f2365142f6a7`.

## 1. Ergebnis

Aktives Modell nach den vorab festgelegten Kriterien: **Gradient Boosting (Softmax, kleine Bäume)** (`gbm-v6`). Die Vorhersage-API meldet Version `gbm-v6` (Quelle: active).

## 2. Daten

Seed `ml-v03-1`; Strategiewechsel nach 400 eigenen Händen. Merkmale: 78.

| Simulation | Hände | Spieler im Pool | Regelverstöße | Chipfehler |
|---|---|---|---|---|
| main | 9000 | 67 | 0 | 0 |
| unseen | 4200 | 31 | 0 | 0 |
| shift | 3200 | 19 | 0 | 0 |

| Datensatz | Zeilen | Spieler | Preflop / Flop / Turn / River | verworfen (Fold statt Check / nur eine Aktion) | SHA-256 |
|---|---|---|---|---|---|
| train | 48925 | 36 | 30116 / 7728 / 5991 / 5090 | 0 / 0 | `ab34a310c9db2be1` |
| val | 15675 | 12 | 9686 / 2485 / 1899 / 1605 | 0 / 0 | `2e7c998e678d7014` |
| testKnown | 23684 | 18 | 14672 / 3777 / 2860 / 2375 | 0 / 0 | `676bd1903dcff319` |
| testUnseen | 33182 | 24 | 20180 / 5538 / 4165 / 3299 | 0 / 0 | `d4ce6b4d2c21b005` |
| testShift | 26599 | 16 | 16697 / 4230 / 3104 / 2568 | 0 / 0 | `f6fc1b395f03d795` |
| calib | 54158 | 25 | 31965 / 9279 / 7120 / 5794 | 0 / 0 | `71167c971122f23c` |
| testNew | 50583 | 26 | 31142 / 8743 / 6057 / 4641 | 0 / 0 | `33fd62e14a5b67cf` |

Teilmengen Strategiewechsel: vor dem Wechsel 10954 Zeilen, danach 15645, davon in den ersten 150 Händen nach dem Wechsel 3901.

## 3. Vorab festgelegte Kriterien

Festgelegt: 2026-11-27, vor dem Abschlusslauf. Reihenfolge: bayes → sequence → logreg → tree → forest → gbm → mlp → ensemble. Ein Modell ersetzt das bisher gewählte nur, wenn gegen dieses gilt: obere 95-%-Grenze ΔLL (bekannte Typen) < 0 und ΔLL ≤ -0.003; obere Grenze ΔLL unbekannte Strategien < 0.03; obere Grenze ΔLL Strategiewechsel < 0.03; ECE (bekannt) ≤ 0.03; Median der Vorhersagezeit ≤ 1 ms; Gewichte ≤ 5 MB JSON. Bootstrap: 2000 Wiederholungen, Einheit Spieler (gepaart, Zeilen gewichtet).

## 4. Kennzahlen je Modell

Log Loss (LL) in nats je Entscheidung; Brier über alle Aktionen; ECE = Top-Label-ECE mit 15 Klassen; Latenz über `createPredictor().predict(ctx, profil)` (featurize + Modell).

| Modell | LL Val | LL bekannt | LL unbekannt | LL Wechsel | Brier bekannt | Genauigkeit bekannt | ECE bekannt | ECE unbekannt | T | Training | Latenz Median / p95 | Parameter | JSON |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| bayes | 0.6599 | 0.6614 | 0.6898 | 0.7146 | 0.4085 | 70.5 % | 0.0079 | 0.0119 | 1.011 | 0.6 s | 4.8 / 7.8 µs | 111 | 3 KB |
| sequence | 0.6415 | 0.6417 | 0.6836 | 0.6852 | 0.3922 | 72.2 % | 0.0119 | 0.0129 | 1.031 | 0.8 s | 4.8 / 7.2 µs | 453 | 5 KB |
| logreg | 0.6276 | 0.6308 | 0.6822 | 0.6669 | 0.3859 | 72.6 % | 0.0119 | 0.0209 | 1.010 | 50.8 s | 4.9 / 6.8 µs | 395 | 9 KB |
| tree | 0.6419 | 0.6420 | 0.7248 | 0.6986 | 0.3918 | 72.1 % | 0.0108 | 0.0405 | 1.050 | 1.7 s | 4.2 / 6.0 µs | 418 | 7 KB |
| forest | 0.6288 | 0.6320 | 0.6879 | 0.6725 | 0.3856 | 72.6 % | 0.0067 | 0.0251 | 0.940 | 3.0 s | 11.6 / 14.4 µs | 168318 | 2061 KB |
| gbm **(aktiv)** | 0.6229 | 0.6260 | 0.6828 | 0.6639 | 0.3823 | 73.0 % | 0.0056 | 0.0283 | 0.973 | 13.1 s | 16.3 / 20.4 µs | 7157 | 84 KB |
| mlp | 0.6231 | 0.6312 | 0.7034 | 0.6748 | 0.3863 | 72.5 % | 0.0266 | 0.0226 | 1.119 | 14.7 s | 8.7 / 11.7 µs | 2693 | 35 KB |
| ensemble | 0.6183 | 0.6233 | 0.6810 | 0.6630 | 0.3806 | 73.2 % | 0.0081 | 0.0262 | 0.958 | 2.1 s | 36.2 / 52.1 µs | 178567 | 2191 KB |

Strategiewechsel im Detail (LL):

| Modell | vor dem Wechsel | nach dem Wechsel | erste 150 Hände danach |
|---|---|---|---|
| bayes | 0.6706 | 0.7453 | 0.8053 |
| sequence | 0.6517 | 0.7087 | 0.7599 |
| logreg | 0.6348 | 0.6893 | 0.7466 |
| tree | 0.6536 | 0.7302 | 0.8024 |
| forest | 0.6354 | 0.6986 | 0.7591 |
| gbm | 0.6293 | 0.6880 | 0.7583 |
| mlp | 0.6311 | 0.7053 | 0.7786 |
| ensemble | 0.6259 | 0.6890 | 0.7558 |

LL nach Straße (bekannte Typen):

| Modell | Preflop | Flop | Turn | River |
|---|---|---|---|---|
| bayes | 0.6584 | 0.6565 | 0.6661 | 0.6826 |
| sequence | 0.6497 | 0.5998 | 0.6490 | 0.6506 |
| logreg | 0.6371 | 0.5934 | 0.6412 | 0.6387 |
| tree | 0.6544 | 0.5833 | 0.6483 | 0.6514 |
| forest | 0.6410 | 0.5850 | 0.6409 | 0.6408 |
| gbm | 0.6349 | 0.5793 | 0.6369 | 0.6319 |
| mlp | 0.6399 | 0.5814 | 0.6439 | 0.6418 |
| ensemble | 0.6324 | 0.5767 | 0.6330 | 0.6290 |

Gleichheit Vorhersage-API gegen Zeilenvorhersage (größte absolute Abweichung über 2000 Entscheidungen): bayes 0.0e+0, sequence 0.0e+0, logreg 0.0e+0, tree 0.0e+0, forest 0.0e+0, gbm 0.0e+0, mlp 0.0e+0, ensemble 0.0e+0.

## 5. Auswahl (schrittweise)

ΔLL = LL(Kandidat) − LL(Referenz), negativ = besser; Klammern: 95-%-Bootstrap-Intervall über Spieler.

| Kandidat | Referenz | ΔLL bekannt | Spieler besser | ΔLL unbekannt | ΔLL Wechsel | nicht erfüllt | Ergebnis |
|---|---|---|---|---|---|---|---|
| sequence | bayes | -0.0197 [-0.0236; -0.0149] | 17/18 | -0.0062 [-0.0106; -0.0019] | -0.0294 [-0.0357; -0.0231] | – | ✅ angenommen |
| logreg | sequence | -0.0109 [-0.0141; -0.0079] | 18/18 | -0.0014 [-0.0084; 0.0057] | -0.0183 [-0.0250; -0.0126] | – | ✅ angenommen |
| tree | logreg | 0.0112 [0.0062; 0.0161] | 3/18 | 0.0426 [0.0344; 0.0501] | 0.0318 [0.0217; 0.0413] | bekannte Typen: obere 95-%-Grenze ΔLL < 0; bekannte Typen: ΔLL ≤ −0,003; unbekannte Strategien: obere Grenze ΔLL < 0.03; Strategiewechsel: obere Grenze ΔLL < 0.03 | ❌ abgelehnt |
| forest | logreg | 0.0012 [-0.0012; 0.0036] | 8/18 | 0.0057 [0.0015; 0.0097] | 0.0057 [-0.0003; 0.0113] | bekannte Typen: obere 95-%-Grenze ΔLL < 0; bekannte Typen: ΔLL ≤ −0,003 | ❌ abgelehnt |
| gbm | logreg | -0.0048 [-0.0067; -0.0029] | 15/18 | 0.0006 [-0.0018; 0.0030] | -0.0030 [-0.0065; 0.0005] | – | ✅ angenommen |
| mlp | gbm | 0.0053 [0.0014; 0.0090] | 6/18 | 0.0206 [0.0137; 0.0280] | 0.0109 [0.0073; 0.0150] | bekannte Typen: obere 95-%-Grenze ΔLL < 0; bekannte Typen: ΔLL ≤ −0,003 | ❌ abgelehnt |
| ensemble | gbm | -0.0027 [-0.0038; -0.0016] | 15/18 | -0.0018 [-0.0033; -0.0003] | -0.0008 [-0.0030; 0.0012] | bekannte Typen: ΔLL ≤ −0,003 | ❌ abgelehnt |

## 6. Zusätzliche Vergleiche (nicht entscheidungsrelevant)

Jedes Modell gegen das Bayes-Basismodell:

| Modell | ΔLL bekannt | ΔLL unbekannt | ΔLL Wechsel |
|---|---|---|---|
| sequence | -0.0197 [-0.0236; -0.0149] | -0.0062 [-0.0106; -0.0019] | -0.0294 [-0.0357; -0.0231] |
| logreg | -0.0306 [-0.0340; -0.0271] | -0.0076 [-0.0175; 0.0024] | -0.0477 [-0.0553; -0.0405] |
| tree | -0.0194 [-0.0242; -0.0149] | 0.0350 [0.0187; 0.0502] | -0.0159 [-0.0235; -0.0081] |
| forest | -0.0294 [-0.0321; -0.0266] | -0.0019 [-0.0120; 0.0079] | -0.0420 [-0.0463; -0.0381] |
| gbm | -0.0355 [-0.0388; -0.0320] | -0.0070 [-0.0178; 0.0032] | -0.0507 [-0.0574; -0.0446] |
| mlp | -0.0302 [-0.0353; -0.0248] | 0.0136 [-0.0029; 0.0296] | -0.0398 [-0.0467; -0.0334] |
| ensemble | -0.0382 [-0.0415; -0.0344] | -0.0088 [-0.0200; 0.0019] | -0.0515 [-0.0574; -0.0461] |

Neuronales Netz gegen jedes einfachere Verfahren (ΔLL = LL(MLP) − LL(Vergleich)):

| Vergleich | ΔLL bekannt | ΔLL unbekannt | ΔLL Wechsel |
|---|---|---|---|
| MLP − bayes | -0.0302 [-0.0353; -0.0248] | 0.0136 [-0.0029; 0.0296] | -0.0398 [-0.0467; -0.0334] |
| MLP − sequence | -0.0105 [-0.0135; -0.0077] | 0.0197 [0.0070; 0.0326] | -0.0105 [-0.0147; -0.0061] |
| MLP − logreg | 0.0004 [-0.0036; 0.0045] | 0.0212 [0.0138; 0.0285] | 0.0079 [0.0024; 0.0137] |
| MLP − tree | -0.0108 [-0.0162; -0.0055] | -0.0215 [-0.0274; -0.0154] | -0.0239 [-0.0336; -0.0146] |
| MLP − forest | -0.0008 [-0.0044; 0.0031] | 0.0155 [0.0077; 0.0240] | 0.0022 [-0.0037; 0.0082] |
| MLP − gbm | 0.0053 [0.0014; 0.0090] | 0.0206 [0.0137; 0.0280] | 0.0109 [0.0073; 0.0150] |

## 7. Kalibrierung (klassenweise Reliability-Bins, bekannte Typen)

**bayes** (klassenweise ECE 0.0051):

| Bereich p | Paare | mittlere Vorhersage | beobachtet |
|---|---|---|---|
| 0.0–0.1 | 14952 | 0.038 | 0.038 |
| 0.1–0.2 | 11252 | 0.146 | 0.142 |
| 0.2–0.3 | 6626 | 0.245 | 0.241 |
| 0.3–0.4 | 5235 | 0.353 | 0.344 |
| 0.4–0.5 | 3552 | 0.447 | 0.439 |
| 0.5–0.6 | 4909 | 0.555 | 0.567 |
| 0.6–0.7 | 7415 | 0.646 | 0.648 |
| 0.7–0.8 | 5563 | 0.752 | 0.759 |
| 0.8–0.9 | 4748 | 0.850 | 0.860 |
| 0.9–1.0 | 739 | 0.924 | 0.904 |

**gbm** (klassenweise ECE 0.0054):

| Bereich p | Paare | mittlere Vorhersage | beobachtet |
|---|---|---|---|
| 0.0–0.1 | 17406 | 0.040 | 0.038 |
| 0.1–0.2 | 10362 | 0.149 | 0.156 |
| 0.2–0.3 | 6587 | 0.246 | 0.241 |
| 0.3–0.4 | 4834 | 0.344 | 0.326 |
| 0.4–0.5 | 2644 | 0.449 | 0.455 |
| 0.5–0.6 | 3573 | 0.556 | 0.553 |
| 0.6–0.7 | 6438 | 0.650 | 0.657 |
| 0.7–0.8 | 5083 | 0.750 | 0.752 |
| 0.8–0.9 | 6319 | 0.852 | 0.856 |
| 0.9–1.0 | 1745 | 0.921 | 0.917 |

## 8. Modellregister

Verzeichnis `/home/claude/milkiasasmarome-eng/assist/models`, aktiv `gbm-v6`, Verlauf bayes-v1 → sequence-v2 → logreg-v3 → gbm-v6.

| Version | Art | Status | validiert | Annahme bestanden | Gewichte gespeichert | Parameter | Bytes | Prüfsumme | Prüfung |
|---|---|---|---|---|---|---|---|---|---|
| bayes-v1 | bayes | archived | ja | (Basis) | ja | 111 | 2696 | `04a2a5d591f0` | ok |
| sequence-v2 | sequence | archived | ja | ja | ja | 453 | 4914 | `89dabbffee23` | ok |
| logreg-v3 | logreg | archived | ja | ja | ja | 395 | 8944 | `73efbb3f12c7` | ok |
| tree-v4 | tree | candidate | nein | nein | ja | 418 | 6789 | `59040ab89228` | ok |
| forest-v5 | forest | candidate | nein | nein | nein | 168318 | 2110730 | `0382d032ab95` | Gewichte von forest-v5 wurden nicht gespeichert |
| gbm-v6 | gbm | active | ja | ja | ja | 7157 | 86524 | `ff37568c6623` | ok |
| mlp-v7 | mlp | candidate | nein | nein | ja | 2693 | 36249 | `a6068fb80201` | ok |
| ensemble-v8 | ensemble | candidate | nein | nein | nein | 178567 | 2244086 | `2103f40dd32e` | Gewichte von ensemble-v8 wurden nicht gespeichert |

## 9. Verhaltensklassifizierung (Spielertyp aus Profilkennzahlen)

Eigener Datensatz: 9200 Hände, Spieler Training/Validierung/Test 72/24/24. Logistische Regression (λ = 0.001, T = 1.220) über 6 Grundtypen; Momentaufnahmen: Training 360, Validierung 120, Test 120. Gleichverteilung als Vergleich: LL 1.7918. Gewichte: `/home/claude/milkiasasmarome-eng/assist/models/behavior-classifier.json` (SHA-256 `35f28ad257ae4f61`). ECE bei kleinen Gruppen (n ≤ 100) ist nach oben verzerrt und nur grob aussagekräftig.

Testspieler des Verhaltensdatensatzes:

| Hände im Profil | n | LL | Genauigkeit | Brier | ECE |
|---|---|---|---|---|---|
| 25 | 24 | 0.8394 | 58.3 % | 0.5497 | 0.1739 |
| 50 | 24 | 0.8206 | 54.2 % | 0.5459 | 0.2806 |
| 100 | 24 | 1.1001 | 66.7 % | 0.6031 | 0.3022 |
| 200 | 24 | 1.0289 | 75.0 % | 0.4753 | 0.2457 |
| 400 | 24 | 0.7786 | 79.2 % | 0.3840 | 0.2259 |
| gesamt | 120 | 0.9135 | 66.7 % | 0.5116 | 0.2051 |

ECE gesamt 0.2051; bei perfekter Kalibrierung wäre mit n = 120 im Mittel 0.0549 zu erwarten (95-%-Quantil 0.0835, 500 Simulationen). Die beobachtete ECE liegt darüber: Hinweis auf echte Fehlkalibrierung.

Zusätzlich: Testspieler bekannter Typen aus dem Hauptdatensatz (andere Simulation):

| Hände im Profil | n | LL | Genauigkeit | Brier | ECE |
|---|---|---|---|---|---|
| 25 | 18 | 1.3266 | 55.6 % | 0.6354 | 0.1715 |
| 50 | 18 | 0.9260 | 55.6 % | 0.5932 | 0.2580 |
| 100 | 18 | 0.4922 | 77.8 % | 0.2981 | 0.1530 |
| 200 | 18 | 0.5259 | 83.3 % | 0.3030 | 0.1486 |
| 400 | 18 | 0.4726 | 77.8 % | 0.3087 | 0.1938 |
| 800 | 5 | 1.2657 | 60.0 % | 0.6011 | 0.3402 |
| gesamt | 95 | 0.7759 | 69.5 % | 0.4368 | 0.1287 |

ECE gesamt 0.1287; bei perfekter Kalibrierung wäre mit n = 95 im Mittel 0.0761 zu erwarten (95-%-Quantil 0.1150, 500 Simulationen). Die beobachtete ECE liegt darüber: Hinweis auf echte Fehlkalibrierung.

Strategiewechsler (Ziel = jeweils aktiver Grundtyp; das Profil enthält alle früheren Hände, reagiert also verzögert):

| Hände | n | LL | Genauigkeit |
|---|---|---|---|
| 25 | 16 | 0.7495 | 68.8 % |
| 50 | 16 | 0.5911 | 68.8 % |
| 100 | 16 | 0.4209 | 87.5 % |
| 200 | 16 | 0.4200 | 87.5 % |
| 400 | 16 | 0.2547 | 93.8 % |
| 800 | 16 | 4.2429 | 25.0 % |

Unbekannte Strategien (kein wahrer Grundtyp): mittlere Höchstwahrscheinlichkeit und Entropie der Zuordnung:

| Hände | n | mittleres max p | mittlere Entropie | häufigste Zuordnung |
|---|---|---|---|---|
| 25 | 24 | 0.673 | 0.828 | calling 6, tag 3, fish 6, nit 4, maniac 2, lag 3 |
| 50 | 24 | 0.725 | 0.684 | tag 5, fish 6, calling 5, lag 3, nit 5 |
| 100 | 24 | 0.819 | 0.516 | tag 4, fish 7, lag 6, calling 4, nit 3 |
| 200 | 24 | 0.803 | 0.514 | tag 8, fish 6, lag 4, calling 4, nit 2 |
| 400 | 24 | 0.792 | 0.494 | tag 8, fish 6, calling 2, lag 5, nit 3 |
| 800 | 11 | 0.814 | 0.366 | tag 4, fish 2, calling 2, lag 1, nit 2 |

## 10. Hyperparameter-Auswahl (Validierungsspieler)

**bayes**: alpha=1, valLogLoss=0.674 · alpha=2, valLogLoss=0.66738 · alpha=5, valLogLoss=0.66158 · alpha=10, valLogLoss=0.65991 · alpha=20, valLogLoss=0.66113 · alpha=50, valLogLoss=0.66802

**sequence**: beta=2, alpha=5, H=100, valLogLoss=0.64648 · beta=2, alpha=5, H=400, valLogLoss=0.64309 · beta=2, alpha=5, H=null, valLogLoss=0.6437 · beta=2, alpha=20, H=100, valLogLoss=0.65197 · beta=2, alpha=20, H=400, valLogLoss=0.64292 · beta=2, alpha=20, H=null, valLogLoss=0.64143 · beta=2, alpha=50, H=100, valLogLoss=0.66497 · beta=2, alpha=50, H=400, valLogLoss=0.65059 · beta=2, alpha=50, H=null, valLogLoss=0.646 · beta=10, alpha=5, H=100, valLogLoss=0.6464 · beta=10, alpha=5, H=400, valLogLoss=0.64301 · beta=10, alpha=5, H=null, valLogLoss=0.64363 · beta=10, alpha=20, H=100, valLogLoss=0.65191 · beta=10, alpha=20, H=400, valLogLoss=0.64284 · beta=10, alpha=20, H=null, valLogLoss=0.64135 · beta=10, alpha=50, H=100, valLogLoss=0.66493 · beta=10, alpha=50, H=400, valLogLoss=0.65053 · beta=10, alpha=50, H=null, valLogLoss=0.64592 · beta=50, alpha=5, H=100, valLogLoss=0.6464 · beta=50, alpha=5, H=400, valLogLoss=0.64299 · beta=50, alpha=5, H=null, valLogLoss=0.64363 · beta=50, alpha=20, H=100, valLogLoss=0.65199 · beta=50, alpha=20, H=400, valLogLoss=0.64284 · beta=50, alpha=20, H=null, valLogLoss=0.64135 · beta=50, alpha=50, H=100, valLogLoss=0.6651 · beta=50, alpha=50, H=400, valLogLoss=0.6506 · beta=50, alpha=50, H=null, valLogLoss=0.64597

**logreg**: lambda=0.001, valLogLoss=0.62754, iters=300, converged=false, objective=0.629993, gradNorm=0.000092, ms=16409 · lambda=0.0001, valLogLoss=0.62769, iters=252, converged=true, objective=0.628598, gradNorm=0.000131, ms=14909 · lambda=0.00001, valLogLoss=0.62775, iters=300, converged=false, objective=0.62835, gradNorm=0.000237, ms=18893

**tree**: maxDepth=6, minLeaf=100, valLogLoss=0.64229, nodes=119 · maxDepth=10, minLeaf=50, valLogLoss=0.66675, nodes=725 · maxDepth=14, minLeaf=25, valLogLoss=0.74261, nodes=2117

**forest**: maxDepth=12, minLeaf=40, valLogLoss=0.63088, nodes=21134 · maxDepth=16, minLeaf=20, valLogLoss=0.62929, nodes=48078

**gbm**: Lernkurve mit 11 Prüfpunkten, bestes Ergebnis nach 50 Runden (val LL 0.62308); Training bis Runde 100.

**mlp**: hidden=[64,32], valLogLoss=0.62314, bestEpoch=3 · hidden=[32], valLogLoss=0.6214, bestEpoch=10
