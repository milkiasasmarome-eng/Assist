# Modul F – Modellvergleich (automatisch erzeugt)

Erzeugt von `tools/ml/report.js` aus `compare.json` (Lauf 2026-11-26T23:44:45.954Z, Modus **final**, Node v22.23.5, linux/x64, 2 Kerne). Laufzeit 64.8 s, CPU 63.3 s. Alle Zahlen stammen aus diesem Lauf.

Prüfsummen: Kriterien `d4b5593bd1418696`, Konfiguration `fbe775b78e3944aa`, unbekannte Strategien `381dd991a99aa671`, Merkmale `a05e5ac7f3c35e76`, Populations-Prior `cb03a3c63be1f867`, Datensatz gesamt `ef40ef2e297ebae0`.

## 1. Ergebnis

Aktives Modell nach den vorab festgelegten Kriterien: **Ensemble (Mittel kalibrierter Modelle)** (`ensemble-v8`). Die Vorhersage-API meldet Version `ensemble-v8` (Quelle: active).

## 2. Daten

Seed `ml-final-1`; Strategiewechsel nach 400 eigenen Händen. Merkmale: 78.

| Simulation | Hände | Spieler im Pool | Regelverstöße | Chipfehler |
|---|---|---|---|---|
| main | 9000 | 67 | 0 | 0 |
| unseen | 4200 | 31 | 0 | 0 |
| shift | 3200 | 19 | 0 | 0 |

| Datensatz | Zeilen | Spieler | Preflop / Flop / Turn / River | verworfen (Fold statt Check / nur eine Aktion) | SHA-256 |
|---|---|---|---|---|---|
| train | 48628 | 36 | 29843 / 7829 / 5999 / 4957 | 0 / 0 | `d4aade1e21b0ed33` |
| val | 17174 | 12 | 9876 / 2936 / 2352 / 2010 | 0 / 0 | `7eba777a2de5e5a4` |
| testKnown | 24650 | 18 | 15137 / 3972 / 3033 / 2508 | 0 / 0 | `6537bbaecca66aa5` |
| testUnseen | 33204 | 24 | 20052 / 5585 / 4220 / 3347 | 0 / 0 | `d7ee6c1de4bef095` |
| testShift | 27206 | 16 | 16820 / 4421 / 3278 / 2687 | 0 / 0 | `fcfc1f0782001bae` |

Teilmengen Strategiewechsel: vor dem Wechsel 11089 Zeilen, danach 16117, davon in den ersten 150 Händen nach dem Wechsel 4062.

## 3. Vorab festgelegte Kriterien

Festgelegt: 2026-11-27, vor dem Abschlusslauf. Reihenfolge: bayes → sequence → logreg → tree → forest → gbm → mlp → ensemble. Ein Modell ersetzt das bisher gewählte nur, wenn gegen dieses gilt: obere 95-%-Grenze ΔLL (bekannte Typen) < 0 und ΔLL ≤ -0.003; obere Grenze ΔLL unbekannte Strategien < 0.03; obere Grenze ΔLL Strategiewechsel < 0.03; ECE (bekannt) ≤ 0.03; Median der Vorhersagezeit ≤ 1 ms; Gewichte ≤ 5 MB JSON. Bootstrap: 2000 Wiederholungen, Einheit Spieler (gepaart, Zeilen gewichtet).

## 4. Kennzahlen je Modell

Log Loss (LL) in nats je Entscheidung; Brier über alle Aktionen; ECE = Top-Label-ECE mit 15 Klassen; Latenz über `createPredictor().predict(ctx, profil)` (featurize + Modell).

| Modell | LL Val | LL bekannt | LL unbekannt | LL Wechsel | Brier bekannt | Genauigkeit bekannt | ECE bekannt | ECE unbekannt | T | Training | Latenz Median / p95 | Parameter | JSON |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| bayes | 0.6609 | 0.6721 | 0.6931 | 0.7132 | 0.4175 | 69.4 % | 0.0069 | 0.0095 | 1.012 | 0.2 s | 2.9 / 5.6 µs | 111 | 3 KB |
| sequence | 0.6400 | 0.6521 | 0.6879 | 0.6651 | 0.4017 | 71.0 % | 0.0100 | 0.0148 | 1.066 | 0.3 s | 2.7 / 4.1 µs | 448 | 5 KB |
| logreg | 0.6290 | 0.6405 | 0.6939 | 0.6629 | 0.3940 | 71.9 % | 0.0089 | 0.0385 | 1.013 | 33.6 s | 2.8 / 4.0 µs | 395 | 9 KB |
| tree | 0.6391 | 0.6507 | 0.7233 | 0.6867 | 0.3993 | 71.5 % | 0.0122 | 0.0472 | 1.038 | 0.9 s | 2.6 / 3.7 µs | 390 | 6 KB |
| forest | 0.6266 | 0.6399 | 0.6943 | 0.6691 | 0.3925 | 72.2 % | 0.0081 | 0.0323 | 0.945 | 1.3 s | 7.4 / 9.9 µs | 167450 | 2051 KB |
| gbm | 0.6226 | 0.6379 | 0.6939 | 0.6609 | 0.3921 | 71.9 % | 0.0099 | 0.0396 | 0.961 | 7.1 s | 11.9 / 14.5 µs | 7277 | 86 KB |
| mlp | 0.6254 | 0.6397 | 0.6998 | 0.6711 | 0.3935 | 71.7 % | 0.0095 | 0.0240 | 1.020 | 7.8 s | 10.4 / 12.2 µs | 7301 | 89 KB |
| ensemble **(aktiv)** | 0.6199 | 0.6337 | 0.6890 | 0.6595 | 0.3893 | 72.1 % | 0.0051 | 0.0333 | 0.968 | 0.6 s | 25.5 / 31.1 µs | 182427 | 2236 KB |

Strategiewechsel im Detail (LL):

| Modell | vor dem Wechsel | nach dem Wechsel | erste 150 Hände danach |
|---|---|---|---|
| bayes | 0.6758 | 0.7390 | 0.8179 |
| sequence | 0.6517 | 0.6743 | 0.7443 |
| logreg | 0.6389 | 0.6795 | 0.7474 |
| tree | 0.6539 | 0.7092 | 0.7931 |
| forest | 0.6382 | 0.6903 | 0.7597 |
| gbm | 0.6358 | 0.6783 | 0.7558 |
| mlp | 0.6407 | 0.6921 | 0.7771 |
| ensemble | 0.6328 | 0.6779 | 0.7532 |

LL nach Straße (bekannte Typen):

| Modell | Preflop | Flop | Turn | River |
|---|---|---|---|---|
| bayes | 0.6771 | 0.6527 | 0.6675 | 0.6782 |
| sequence | 0.6668 | 0.5807 | 0.6653 | 0.6599 |
| logreg | 0.6534 | 0.5799 | 0.6513 | 0.6452 |
| tree | 0.6689 | 0.5724 | 0.6566 | 0.6579 |
| forest | 0.6561 | 0.5760 | 0.6415 | 0.6418 |
| gbm | 0.6529 | 0.5732 | 0.6458 | 0.6406 |
| mlp | 0.6559 | 0.5726 | 0.6460 | 0.6405 |
| ensemble | 0.6496 | 0.5683 | 0.6390 | 0.6343 |

Gleichheit Vorhersage-API gegen Zeilenvorhersage (größte absolute Abweichung über 2000 Entscheidungen): bayes 0.0e+0, sequence 0.0e+0, logreg 0.0e+0, tree 0.0e+0, forest 0.0e+0, gbm 0.0e+0, mlp 0.0e+0, ensemble 0.0e+0.

## 5. Auswahl (schrittweise)

ΔLL = LL(Kandidat) − LL(Referenz), negativ = besser; Klammern: 95-%-Bootstrap-Intervall über Spieler.

| Kandidat | Referenz | ΔLL bekannt | Spieler besser | ΔLL unbekannt | ΔLL Wechsel | nicht erfüllt | Ergebnis |
|---|---|---|---|---|---|---|---|
| sequence | bayes | -0.0200 [-0.0251; -0.0151] | 18/18 | -0.0052 [-0.0102; -0.0006] | -0.0481 [-0.0594; -0.0373] | – | ✅ angenommen |
| logreg | sequence | -0.0116 [-0.0157; -0.0075] | 17/18 | 0.0060 [-0.0043; 0.0169] | -0.0021 [-0.0080; 0.0031] | – | ✅ angenommen |
| tree | logreg | 0.0103 [0.0064; 0.0139] | 3/18 | 0.0294 [0.0220; 0.0384] | 0.0237 [0.0146; 0.0339] | bekannte Typen: obere 95-%-Grenze ΔLL < 0; bekannte Typen: ΔLL ≤ −0,003; unbekannte Strategien: obere Grenze ΔLL < 0.03; Strategiewechsel: obere Grenze ΔLL < 0.03 | ❌ abgelehnt |
| forest | logreg | -0.0005 [-0.0030; 0.0019] | 11/18 | 0.0004 [-0.0042; 0.0050] | 0.0062 [0.0009; 0.0120] | bekannte Typen: obere 95-%-Grenze ΔLL < 0; bekannte Typen: ΔLL ≤ −0,003 | ❌ abgelehnt |
| gbm | logreg | -0.0026 [-0.0049; -0.0005] | 12/18 | 0.0000 [-0.0044; 0.0057] | -0.0020 [-0.0046; 0.0003] | bekannte Typen: ΔLL ≤ −0,003 | ❌ abgelehnt |
| mlp | logreg | -0.0008 [-0.0036; 0.0019] | 11/18 | 0.0059 [0.0025; 0.0090] | 0.0082 [0.0020; 0.0150] | bekannte Typen: obere 95-%-Grenze ΔLL < 0; bekannte Typen: ΔLL ≤ −0,003 | ❌ abgelehnt |
| ensemble | logreg | -0.0068 [-0.0086; -0.0052] | 18/18 | -0.0049 [-0.0072; -0.0026] | -0.0034 [-0.0057; -0.0011] | – | ✅ angenommen |

## 6. Zusätzliche Vergleiche (nicht entscheidungsrelevant)

Jedes Modell gegen das Bayes-Basismodell:

| Modell | ΔLL bekannt | ΔLL unbekannt | ΔLL Wechsel |
|---|---|---|---|
| sequence | -0.0200 [-0.0251; -0.0151] | -0.0052 [-0.0102; -0.0006] | -0.0481 [-0.0594; -0.0373] |
| logreg | -0.0316 [-0.0378; -0.0253] | 0.0008 [-0.0126; 0.0137] | -0.0503 [-0.0590; -0.0424] |
| tree | -0.0214 [-0.0286; -0.0151] | 0.0302 [0.0163; 0.0447] | -0.0265 [-0.0321; -0.0202] |
| forest | -0.0322 [-0.0382; -0.0263] | 0.0012 [-0.0098; 0.0118] | -0.0441 [-0.0494; -0.0390] |
| gbm | -0.0342 [-0.0408; -0.0280] | 0.0008 [-0.0126; 0.0144] | -0.0523 [-0.0603; -0.0450] |
| mlp | -0.0324 [-0.0389; -0.0264] | 0.0066 [-0.0077; 0.0200] | -0.0421 [-0.0522; -0.0344] |
| ensemble | -0.0384 [-0.0449; -0.0324] | -0.0041 [-0.0166; 0.0081] | -0.0537 [-0.0610; -0.0472] |

Neuronales Netz gegen jedes einfachere Verfahren (ΔLL = LL(MLP) − LL(Vergleich)):

| Vergleich | ΔLL bekannt | ΔLL unbekannt | ΔLL Wechsel |
|---|---|---|---|
| MLP − bayes | -0.0324 [-0.0389; -0.0264] | 0.0066 [-0.0077; 0.0200] | -0.0421 [-0.0522; -0.0344] |
| MLP − sequence | -0.0124 [-0.0172; -0.0080] | 0.0119 [0.0007; 0.0236] | 0.0061 [-0.0030; 0.0144] |
| MLP − logreg | -0.0008 [-0.0036; 0.0019] | 0.0059 [0.0025; 0.0090] | 0.0082 [0.0020; 0.0150] |
| MLP − tree | -0.0110 [-0.0144; -0.0077] | -0.0236 [-0.0334; -0.0159] | -0.0155 [-0.0262; -0.0053] |
| MLP − forest | -0.0002 [-0.0027; 0.0021] | 0.0055 [0.0001; 0.0108] | 0.0021 [-0.0058; 0.0089] |
| MLP − gbm | 0.0018 [-0.0006; 0.0044] | 0.0059 [-0.0009; 0.0113] | 0.0102 [0.0039; 0.0172] |

## 7. Kalibrierung (klassenweise Reliability-Bins, bekannte Typen)

**bayes** (klassenweise ECE 0.0038):

| Bereich p | Paare | mittlere Vorhersage | beobachtet |
|---|---|---|---|
| 0.0–0.1 | 16242 | 0.040 | 0.041 |
| 0.1–0.2 | 9732 | 0.146 | 0.139 |
| 0.2–0.3 | 7679 | 0.248 | 0.247 |
| 0.3–0.4 | 5257 | 0.347 | 0.340 |
| 0.4–0.5 | 4507 | 0.448 | 0.447 |
| 0.5–0.6 | 6485 | 0.549 | 0.553 |
| 0.6–0.7 | 6869 | 0.653 | 0.656 |
| 0.7–0.8 | 5848 | 0.749 | 0.753 |
| 0.8–0.9 | 4647 | 0.851 | 0.864 |
| 0.9–1.0 | 483 | 0.924 | 0.905 |

**ensemble** (klassenweise ECE 0.0046):

| Bereich p | Paare | mittlere Vorhersage | beobachtet |
|---|---|---|---|
| 0.0–0.1 | 18051 | 0.038 | 0.037 |
| 0.1–0.2 | 10470 | 0.150 | 0.154 |
| 0.2–0.3 | 7258 | 0.248 | 0.256 |
| 0.3–0.4 | 5080 | 0.346 | 0.339 |
| 0.4–0.5 | 2798 | 0.447 | 0.451 |
| 0.5–0.6 | 4406 | 0.557 | 0.546 |
| 0.6–0.7 | 5827 | 0.649 | 0.653 |
| 0.7–0.8 | 5720 | 0.750 | 0.742 |
| 0.8–0.9 | 6140 | 0.849 | 0.851 |
| 0.9–1.0 | 1999 | 0.925 | 0.920 |

## 8. Modellregister

Verzeichnis `models/`, aktiv `ensemble-v8`, Verlauf bayes-v1 → sequence-v2 → logreg-v3 → ensemble-v8.

| Version | Art | Status | validiert | Annahme bestanden | Gewichte gespeichert | Parameter | Bytes | Prüfsumme | Prüfung |
|---|---|---|---|---|---|---|---|---|---|
| bayes-v1 | bayes | archived | ja | (Basis) | ja | 111 | 2691 | `0fe9184a7aeb` | ok |
| sequence-v2 | sequence | archived | ja | ja | ja | 448 | 4879 | `1305f490178a` | ok |
| logreg-v3 | logreg | archived | ja | ja | ja | 395 | 8956 | `64e7543c5f3d` | ok |
| tree-v4 | tree | candidate | nein | nein | ja | 390 | 6426 | `300e4b6c02e7` | ok |
| forest-v5 | forest | candidate | nein | nein | nein | 167450 | 2099923 | `465db4391c6f` | Gewichte von forest-v5 wurden nicht gespeichert |
| gbm-v6 | gbm | candidate | nein | nein | ja | 7277 | 87787 | `1486c3fa147f` | ok |
| mlp-v7 | mlp | candidate | nein | nein | ja | 7301 | 90898 | `a830609e992d` | ok |
| ensemble-v8 | ensemble | active | ja | ja | ja | 182427 | 2289204 | `34a429ddef5b` | ok |

## 9. Verhaltensklassifizierung (Spielertyp aus Profilkennzahlen)

Eigener Datensatz: 9200 Hände, Spieler Training/Validierung/Test 72/24/24. Logistische Regression (λ = 0.001, T = 1.383) über 6 Grundtypen; Momentaufnahmen: Training 360, Validierung 120, Test 120. Gleichverteilung als Vergleich: LL 1.7918. Gewichte: `models/behavior-classifier.json` (SHA-256 `19320dce814a194d`). ECE bei kleinen Gruppen (n ≤ 100) ist nach oben verzerrt und nur grob aussagekräftig.

Testspieler des Verhaltensdatensatzes:

| Hände im Profil | n | LL | Genauigkeit | Brier | ECE |
|---|---|---|---|---|---|
| 25 | 24 | 0.7881 | 54.2 % | 0.4665 | 0.2346 |
| 50 | 24 | 0.6714 | 58.3 % | 0.4619 | 0.1861 |
| 100 | 24 | 0.4373 | 75.0 % | 0.2983 | 0.1207 |
| 200 | 24 | 0.3861 | 79.2 % | 0.2487 | 0.0624 |
| 400 | 24 | 0.2743 | 83.3 % | 0.1825 | 0.1146 |
| gesamt | 120 | 0.5114 | 70.0 % | 0.3316 | 0.0920 |

ECE gesamt 0.0920; bei perfekter Kalibrierung wäre mit n = 120 im Mittel 0.0675 zu erwarten (95-%-Quantil 0.1051, 500 Simulationen). Die beobachtete ECE ist mit perfekter Kalibrierung vereinbar.

Zusätzlich: Testspieler bekannter Typen aus dem Hauptdatensatz (andere Simulation):

| Hände im Profil | n | LL | Genauigkeit | Brier | ECE |
|---|---|---|---|---|---|
| 25 | 18 | 0.8979 | 61.1 % | 0.5343 | 0.2343 |
| 50 | 18 | 0.6212 | 77.8 % | 0.3940 | 0.2444 |
| 100 | 18 | 0.4580 | 77.8 % | 0.3023 | 0.1794 |
| 200 | 18 | 0.4341 | 66.7 % | 0.3041 | 0.1841 |
| 400 | 18 | 0.3885 | 72.2 % | 0.2734 | 0.1356 |
| 800 | 7 | 0.2949 | 85.7 % | 0.1921 | 0.0771 |
| gesamt | 97 | 0.5408 | 72.2 % | 0.3494 | 0.0920 |

ECE gesamt 0.0920; bei perfekter Kalibrierung wäre mit n = 97 im Mittel 0.0748 zu erwarten (95-%-Quantil 0.1117, 500 Simulationen). Die beobachtete ECE ist mit perfekter Kalibrierung vereinbar.

Strategiewechsler (Ziel = jeweils aktiver Grundtyp; das Profil enthält alle früheren Hände, reagiert also verzögert):

| Hände | n | LL | Genauigkeit |
|---|---|---|---|
| 25 | 16 | 1.4184 | 43.8 % |
| 50 | 16 | 0.6723 | 68.8 % |
| 100 | 16 | 0.6376 | 81.3 % |
| 200 | 16 | 0.4265 | 81.3 % |
| 400 | 16 | 0.4276 | 81.3 % |
| 800 | 16 | 2.0964 | 37.5 % |

Unbekannte Strategien (kein wahrer Grundtyp): mittlere Höchstwahrscheinlichkeit und Entropie der Zuordnung:

| Hände | n | mittleres max p | mittlere Entropie | häufigste Zuordnung |
|---|---|---|---|---|
| 25 | 24 | 0.614 | 0.965 | lag 4, calling 7, tag 6, fish 5, maniac 1, nit 1 |
| 50 | 24 | 0.696 | 0.757 | calling 7, lag 6, tag 5, maniac 1, fish 3, nit 2 |
| 100 | 24 | 0.704 | 0.694 | calling 5, lag 5, tag 7, maniac 1, fish 4, nit 2 |
| 200 | 24 | 0.753 | 0.602 | calling 6, lag 6, tag 6, fish 4, nit 2 |
| 400 | 24 | 0.771 | 0.545 | calling 6, lag 6, tag 7, fish 4, nit 1 |
| 800 | 10 | 0.810 | 0.439 | calling 5, lag 1, fish 2, tag 1, nit 1 |

## 10. Hyperparameter-Auswahl (Validierungsspieler)

**bayes**: alpha=1, valLogLoss=0.67217 · alpha=2, valLogLoss=0.66638 · alpha=5, valLogLoss=0.66165 · alpha=10, valLogLoss=0.6609 · alpha=20, valLogLoss=0.66326 · alpha=50, valLogLoss=0.67222

**sequence**: beta=2, alpha=5, H=100, valLogLoss=0.64578 · beta=2, alpha=5, H=400, valLogLoss=0.64113 · beta=2, alpha=5, H=null, valLogLoss=0.64237 · beta=2, alpha=20, H=100, valLogLoss=0.65493 · beta=2, alpha=20, H=400, valLogLoss=0.64291 · beta=2, alpha=20, H=null, valLogLoss=0.64122 · beta=2, alpha=50, H=100, valLogLoss=0.67117 · beta=2, alpha=50, H=400, valLogLoss=0.65296 · beta=2, alpha=50, H=null, valLogLoss=0.64715 · beta=10, alpha=5, H=100, valLogLoss=0.64564 · beta=10, alpha=5, H=400, valLogLoss=0.64093 · beta=10, alpha=5, H=null, valLogLoss=0.64215 · beta=10, alpha=20, H=100, valLogLoss=0.65487 · beta=10, alpha=20, H=400, valLogLoss=0.64278 · beta=10, alpha=20, H=null, valLogLoss=0.64106 · beta=10, alpha=50, H=100, valLogLoss=0.67116 · beta=10, alpha=50, H=400, valLogLoss=0.65289 · beta=10, alpha=50, H=null, valLogLoss=0.64704 · beta=50, alpha=5, H=100, valLogLoss=0.64562 · beta=50, alpha=5, H=400, valLogLoss=0.64073 · beta=50, alpha=5, H=null, valLogLoss=0.64187 · beta=50, alpha=20, H=100, valLogLoss=0.65512 · beta=50, alpha=20, H=400, valLogLoss=0.64279 · beta=50, alpha=20, H=null, valLogLoss=0.64095 · beta=50, alpha=50, H=100, valLogLoss=0.67159 · beta=50, alpha=50, H=400, valLogLoss=0.6531 · beta=50, alpha=50, H=null, valLogLoss=0.6471

**logreg**: lambda=0.001, valLogLoss=0.62904, iters=300, converged=false, objective=0.626311, gradNorm=0.000087, ms=10411 · lambda=0.0001, valLogLoss=0.62925, iters=279, converged=true, objective=0.624864, gradNorm=0.000119, ms=11117 · lambda=0.00001, valLogLoss=0.62957, iters=300, converged=false, objective=0.624611, gradNorm=0.000082, ms=11924

**tree**: maxDepth=6, minLeaf=100, valLogLoss=0.63936, nodes=111 · maxDepth=10, minLeaf=50, valLogLoss=0.66272, nodes=705 · maxDepth=14, minLeaf=25, valLogLoss=0.76882, nodes=2141

**forest**: maxDepth=12, minLeaf=40, valLogLoss=0.63082, nodes=20262 · maxDepth=16, minLeaf=20, valLogLoss=0.62722, nodes=47830

**gbm**: Lernkurve mit 11 Prüfpunkten, bestes Ergebnis nach 50 Runden (val LL 0.62292); Training bis Runde 100.

**mlp**: hidden=[64,32], valLogLoss=0.62543, bestEpoch=2 · hidden=[32], valLogLoss=0.62587, bestEpoch=8
