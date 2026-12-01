# Modul F 0.4.0 – Bericht Prognosequalität (Arbeitspaket 5)

Stand 28.11.2026, Entwicklungsfassung. Werkzeug `tools/ml/analysis-04.js`, Ergebnisse `tests/results/ml-v04/analysis.json`
(vollständig) und `tests/results/ml-v04/TABELLEN.md`. Alle Tabellen zwischen den Markierungen `<!-- T:… -->` erzeugt das Werkzeug
aus `analysis.json` (`--step render --doc`); im Fließtext genannte Zahlen stammen aus diesen Tabellen (Lernprotokoll L-55). Alle
Daten sind Simulationen des eigenen Simulators mit synthetischen Gegnern; die Ergebnisse gelten für diese Gegner, nicht für Menschen.

**Getrennt berichtet:** Abschnitte 1–9 bewerten ausschließlich die **Prognose** (wie gut wird die nächste Aktion eines Gegners
vorhergesagt). Ob eine bessere Prognose zu besseren Entscheidungen führt, ist eine eigene Frage (Lernprotokoll L-57) und wird in
Abschnitt 12 vom Hauptagenten aus der Strategie-Simulation ergänzt.

## 0. Fragestellung, Daten und Modelle

Das aktive Modell `gbm-v6` (Gradient Boosting, 0.3.0) bleibt unverändert (Datei, Registereintrag, `tools/ml/config.js`; Prüfsummen
im Ergebnis). Es wird auf denselben Entscheidungen verglichen mit einfacheren Verfahren (Rückfall ohne Modell = Bayes auf dem
Populations-Prior, `bayes-v1`, Sequenzmodell `sequence-v2`, logistische Regression `logreg-v3`, Entscheidungsbaum `tree-v4`), dem
neuronalen Netz `mlp-v7` und dem aktiven Modell von 0.2.0, `ensemble-v8@0.2` (Mittel aus logistischer Regression, Random Forest,
Boosting und Netz; `models/ref-0.2.0`, geladen über `ModelRegistry`/`createFileStore`). Bezeichnung `@0.2`, weil das gleichnamige
`ensemble-v8` im Register 0.3.0 ein anderes, ohne Gewichte registriertes Modell ist.

**Kein Modell wird trainiert, registriert oder aktiviert.** `models/registry.json` und `models/gbm-v6.json` werden nur gelesen (ihre
Prüfsummen stehen in jedem Teilergebnis; Test V4-ML6 prüft aktives Modell, Verlauf, Rückkehr auf `logreg-v3` und dass Kandidaten nicht
übernehmbar sind).

**Daten:** Gruppen des Modus `v03` aus `tools/ml/config.js` (Seed `ml-v03-1`, Datei unverändert) und die neue Gruppe `fresh04`:

<!-- T:daten -->
| Gruppe | Rolle | Spieler | Entscheidungen | Hände | Datensatz-Hash | gleich 0.3.0 |
|---|---|---|---|---|---|---|
| testKnown | bekannte Typen (Übernahmeprüfung 0.3.0) | 18 | 23684 | 9000 | `676bd1903dcf` | ja |
| testUnseen | unbekannte Strategien 0.2.0 (Übernahmeprüfung 0.3.0) | 24 | 33182 | 4200 | `d4ce6b4d2c21` | ja |
| testNew | neue Familien 0.3.0 – bereits einmal ausgewertet, mit korrigiertem TiltBot (B-10) neu erzeugt; nicht unberührt | 26 | 50523 | 5200 | `126bbd85ff5d` | nein |
| fresh04 | neue Gruppe 0.4.0 – Parameter vorab festgelegt, hier erstmals ausgewertet; nur berichtet | 30 | 52742 | 5200 | `140b5ffe448b` | neu |
<!-- /T:daten -->

- `testKnown` und `testUnseen` sind bitgleich zum 0.3.0-Lauf (Datensatz-Hash); die Kennzahlen der 0.3.0-Modelle auf diesen Gruppen
  stimmen mit `tests/results/ml-v03/compare.json` überein (Test V4-ML8). Beide wurden in 0.3.0 für die Übernahmeprüfung verwendet.
- `testNew` (neue Familien 0.3.0) wurde in 0.3.0 einmal ausgewertet und gilt hier als **bekannte Bewertungsgruppe, nicht mehr
  unberührt**. Seit 0.3.0 ist der TiltBot korrigiert (Prüfbefund B-10); die Gruppe wurde damit neu erzeugt, ihr Hash weicht ab, die
  Zahlen sind nicht 1:1 mit `tests/results/ml-v03/NEUE_GEGNER.md` vergleichbar.
- `fresh04` ist neu: Familien `spr`, `mimic`, `tilt`, `eq`, `polar` mit neuen Parametern und stark gestörte Grundtypen (σ = 0,6
  statt 0,25 im Training), Seed `ml-v04-fresh`. Die Parameter wurden vor der ersten Auswertung im Code festgelegt (`fresh04Players`);
  die Gruppe wird nur berichtet. Sie stammt vom selben Entwickler wie die übrigen Familien und ist daher nicht völlig unabhängig.
- Keine Gruppe dient hier einer Auswahl. Nicht neu ausgewertet: `val`, `calib`, `testShift` (siehe Abschnitt 10).

<!-- T:modelle -->
| Modell | Beschreibung | Quelle | Parameter | Temperatur |
|---|---|---|---|---|
| fallback | Rückfall ohne Modell (Bayes auf Populations-Prior, α = 10) | src/ml/models/bayes.js fallbackBayes | 111 | 1.000 |
| bayes-v1 | Bayes-Basismodell (Dirichlet je Situation und Spieler) | models/bayes-v1.json (Register 0.3.0, Status archived) | 111 | 1.011 |
| sequence-v2 | Sequenzmodell (Markov 1. Ordnung, Back-off, Vergessen) | models/sequence-v2.json (Register 0.3.0, Status archived) | 453 | 1.031 |
| logreg-v3 | Multinomiale logistische Regression (L2) | models/logreg-v3.json (Register 0.3.0, Status archived) | 395 | 1.010 |
| tree-v4 | Entscheidungsbaum | models/tree-v4.json (Register 0.3.0, Status candidate) | 418 | 1.050 |
| **gbm-v6 (aktiv)** | Gradient Boosting (Softmax, kleine Bäume) | models/gbm-v6.json (Register 0.3.0, Status active) | 7157 | 0.973 |
| mlp-v7 | Neuronales Netz (MLP, Adam) | models/mlp-v7.json (Register 0.3.0, Status candidate) | 2693 | 1.119 |
| ensemble-v8@0.2 | Ensemble 0.2.0 (aktives Modell 0.2.0: logreg, forest, gbm, mlp; trainiert auf Seed ml-final-1, Temperatur auf dessen val) | models/ref-0.2.0/ensemble-v8.json (Register 0.2.0, Status active) | 182427 | 0.968 |
<!-- /T:modelle -->

**Statistik:** Spieler sind die unabhängigen Einheiten; Intervalle sind 95-%-Perzentilintervalle eines gepaarten Bootstraps über
Spieler (2.000 Wiederholungen, Seeds fest). Kalibrierung von P(fold) mit Klassen der Breite 0,1, zusammengefasst bis zu einer
Mindestblockgröße von 200 Zeilen (je Kontext 100); Vergleichsmaßstab ist die ECE, die bei perfekter Kalibrierung mit denselben
Vorhersagen und derselben Zeilenzahl zu erwarten wäre (Lernprotokoll L-49). Die ECE erhält kein Bootstrap-Intervall (Betragsstatistik,
unter Wiederziehen nach oben verzerrt; im Entwicklungslauf lag der Punktwert außerhalb des Perzentilintervalls); stattdessen wird die
mittlere Abweichung Vorhersage − Beobachtung mit Intervall berichtet.

## 1. Prognosegenauigkeit

<!-- T:genauigkeit -->
**testKnown** (23684 Entscheidungen, 18 Spieler)

| Modell | Log Loss | Brier | Genauigkeit | ECE (Top-Label, 15 Klassen) | mittlere Entropie |
|---|---|---|---|---|---|
| fallback | 0.6616 | 0.4086 | 70.5 % | 0.0061 | 0.6611 |
| bayes-v1 | 0.6614 | 0.4085 | 70.5 % | 0.0079 | 0.6691 |
| sequence-v2 | 0.6417 | 0.3922 | 72.2 % | 0.0119 | 0.6596 |
| logreg-v3 | 0.6308 | 0.3859 | 72.6 % | 0.0119 | 0.6436 |
| tree-v4 | 0.6420 | 0.3918 | 72.1 % | 0.0108 | 0.6499 |
| **gbm-v6 (aktiv)** | 0.6260 | 0.3823 | 73.0 % | 0.0056 | 0.6301 |
| mlp-v7 | 0.6312 | 0.3863 | 72.5 % | 0.0266 | 0.6624 |
| ensemble-v8@0.2 | 0.6236 | 0.3806 | 73.2 % | 0.0088 | 0.6186 |

**testUnseen** (33182 Entscheidungen, 24 Spieler)

| Modell | Log Loss | Brier | Genauigkeit | ECE (Top-Label, 15 Klassen) | mittlere Entropie |
|---|---|---|---|---|---|
| fallback | 0.6905 | 0.4259 | 68.6 % | 0.0098 | 0.6799 |
| bayes-v1 | 0.6898 | 0.4255 | 68.6 % | 0.0119 | 0.6875 |
| sequence-v2 | 0.6836 | 0.4205 | 69.6 % | 0.0129 | 0.6818 |
| logreg-v3 | 0.6822 | 0.4195 | 69.3 % | 0.0209 | 0.6515 |
| tree-v4 | 0.7248 | 0.4400 | 68.7 % | 0.0405 | 0.6510 |
| **gbm-v6 (aktiv)** | 0.6828 | 0.4214 | 69.4 % | 0.0283 | 0.6455 |
| mlp-v7 | 0.7034 | 0.4337 | 68.9 % | 0.0226 | 0.6719 |
| ensemble-v8@0.2 | 0.6842 | 0.4213 | 69.7 % | 0.0259 | 0.6429 |

**testNew** (50523 Entscheidungen, 26 Spieler)

| Modell | Log Loss | Brier | Genauigkeit | ECE (Top-Label, 15 Klassen) | mittlere Entropie |
|---|---|---|---|---|---|
| fallback | 0.6742 | 0.4202 | 69.2 % | 0.0068 | 0.6690 |
| bayes-v1 | 0.6735 | 0.4197 | 69.3 % | 0.0058 | 0.6755 |
| sequence-v2 | 0.6612 | 0.4097 | 70.5 % | 0.0089 | 0.6616 |
| logreg-v3 | 0.6582 | 0.4091 | 70.2 % | 0.0067 | 0.6542 |
| tree-v4 | 0.6787 | 0.4188 | 69.9 % | 0.0229 | 0.6693 |
| **gbm-v6 (aktiv)** | 0.6577 | 0.4087 | 70.7 % | 0.0135 | 0.6487 |
| mlp-v7 | 0.6707 | 0.4175 | 69.4 % | 0.0106 | 0.6677 |
| ensemble-v8@0.2 | 0.6549 | 0.4067 | 70.6 % | 0.0184 | 0.6352 |

**fresh04** (52742 Entscheidungen, 30 Spieler)

| Modell | Log Loss | Brier | Genauigkeit | ECE (Top-Label, 15 Klassen) | mittlere Entropie |
|---|---|---|---|---|---|
| fallback | 0.6731 | 0.4208 | 68.8 % | 0.0035 | 0.6661 |
| bayes-v1 | 0.6724 | 0.4204 | 68.8 % | 0.0048 | 0.6730 |
| sequence-v2 | 0.6618 | 0.4115 | 69.9 % | 0.0094 | 0.6594 |
| logreg-v3 | 0.6586 | 0.4108 | 69.6 % | 0.0054 | 0.6542 |
| tree-v4 | 0.6797 | 0.4211 | 69.5 % | 0.0200 | 0.6706 |
| **gbm-v6 (aktiv)** | 0.6573 | 0.4103 | 70.0 % | 0.0103 | 0.6500 |
| mlp-v7 | 0.6729 | 0.4207 | 68.9 % | 0.0134 | 0.6681 |
| ensemble-v8@0.2 | 0.6534 | 0.4070 | 69.9 % | 0.0146 | 0.6403 |
<!-- /T:genauigkeit -->

<!-- T:differenzen -->
ΔLL gegen gbm-v6 (negativ = besser als gbm-v6), 95-%-Bootstrap-Intervall über Spieler, gepaart; in Klammern Spieler, bei denen das Modell besser ist.

| Modell | ΔLL testKnown | ΔLL testUnseen | ΔLL testNew | ΔLL fresh04 |
|---|---|---|---|---|
| fallback | 0.0356 [0.0324; 0.0390] (0/18) | 0.0077 [-0.0021; 0.0181] (5/24) | 0.0165 [0.0066; 0.0262] (4/26) | 0.0158 [0.0047; 0.0263] (6/30) |
| bayes-v1 | 0.0355 [0.0320; 0.0389] (0/18) | 0.0070 [-0.0032; 0.0178] (6/24) | 0.0158 [0.0058; 0.0256] (5/26) | 0.0151 [0.0041; 0.0256] (7/30) |
| sequence-v2 | 0.0158 [0.0122; 0.0197] (0/18) | 0.0008 [-0.0062; 0.0084] (7/24) | 0.0034 [-0.0043; 0.0108] (7/26) | 0.0046 [-0.0036; 0.0123] (8/30) |
| logreg-v3 | 0.0048 [0.0028; 0.0068] (3/18) | -0.0006 [-0.0029; 0.0018] (13/24) | 0.0005 [-0.0029; 0.0036] (10/26) | 0.0014 [-0.0020; 0.0047] (12/30) |
| tree-v4 | 0.0160 [0.0120; 0.0197] (1/18) | 0.0420 [0.0346; 0.0489] (0/24) | 0.0209 [0.0153; 0.0267] (2/26) | 0.0225 [0.0168; 0.0281] (1/30) |
| mlp-v7 | 0.0053 [0.0014; 0.0092] (6/18) | 0.0206 [0.0134; 0.0283] (0/24) | 0.0129 [0.0065; 0.0204] (5/26) | 0.0156 [0.0108; 0.0209] (3/30) |
| ensemble-v8@0.2 | -0.0024 [-0.0047; -0.0002] (12/18) | 0.0014 [-0.0025; 0.0059] (13/24) | -0.0029 [-0.0049; -0.0009] (15/26) | -0.0039 [-0.0072; -0.0008] (21/30) |
<!-- /T:differenzen -->

**Einordnung.** `ensemble-v8@0.2` hat auf `testKnown`, `testNew` und `fresh04` den kleinsten
Log Loss; der Abstand zu `gbm-v6` ist klein, aber im Intervall von 0 getrennt (ΔLL −0,0024 [−0,0047; −0,0002], −0,0029 [−0,0049;
−0,0009], −0,0039 [−0,0072; −0,0008]; 12/18, 15/26 und 21/30 Spieler besser). Auf `testUnseen` ist kein Unterschied nachweisbar
(+0,0014 [−0,0025; 0,0059]). Zum Vergleich: Die vorab festgelegte Mindestverbesserung der Übernahmeregel 0.3.0 auf bekannten Typen
beträgt −0,003 nats; der Abstand auf `testKnown` liegt darunter. Die logistische Regression `logreg-v3` ist auf bekannten Typen
schlechter als `gbm-v6` (+0,0048 [0,0028; 0,0068]), auf `testUnseen`, `testNew` und `fresh04` aber nicht unterscheidbar. Bayes-Modell
und Rückfall verlieren gegenüber `gbm-v6` 0,015–0,036 nats (auf `testUnseen` nicht signifikant). Brier Score und Genauigkeit ordnen
die Modelle ähnlich; die Genauigkeit unterscheidet `gbm-v6` und `ensemble-v8@0.2` kaum (70,7 % gegen 70,6 % auf `testNew`). Die
Top-Label-ECE ist für alle Modelle klein (≤ 0,041); die Modelle ohne gelernte Merkmale (Rückfall, `bayes-v1`) sind am besten kalibriert.

### Genauigkeit je Aktion

<!-- T:jeAktion -->
Je Aktion: beobachteter Anteil / mittlere Vorhersage (Zeilen, in denen die Aktion legal ist), Trefferquote (recall), ECE mit Mindestblockgröße 200.

| Modell | Gruppe | fold: beob./vorh., recall, ECE | check: beob./vorh., recall, ECE | call: beob./vorh., recall, ECE | bet: beob./vorh., recall, ECE | raise: beob./vorh., recall, ECE |
|---|---|---|---|---|---|---|
| **gbm-v6 (aktiv)** | testNew | 60.3 % / 61.7 %, 90 %, 0.014 | 60.7 % / 60.1 %, 79 %, 0.033 | 24.9 % / 23.9 %, 57 %, 0.015 | 40.5 % / 41.3 %, 59 %, 0.034 | 15.0 % / 14.6 %, 14 %, 0.008 |
| **gbm-v6 (aktiv)** | fresh04 | 58.8 % / 60.6 %, 88 %, 0.017 | 60.6 % / 59.0 %, 77 %, 0.037 | 26.5 % / 25.2 %, 60 %, 0.017 | 40.6 % / 42.3 %, 60 %, 0.038 | 14.9 % / 14.4 %, 15 %, 0.008 |
| ensemble-v8@0.2 | testNew | 60.3 % / 62.5 %, 90 %, 0.022 | 60.7 % / 59.4 %, 78 %, 0.031 | 24.9 % / 23.8 %, 57 %, 0.012 | 40.5 % / 42.0 %, 61 %, 0.031 | 15.0 % / 13.9 %, 12 %, 0.013 |
| ensemble-v8@0.2 | fresh04 | 58.8 % / 61.0 %, 89 %, 0.021 | 60.6 % / 58.6 %, 77 %, 0.040 | 26.5 % / 25.3 %, 59 %, 0.014 | 40.6 % / 42.8 %, 61 %, 0.040 | 14.9 % / 14.0 %, 14 %, 0.011 |
| logreg-v3 | testNew | 60.3 % / 61.9 %, 91 %, 0.017 | 60.7 % / 58.1 %, 79 %, 0.034 | 24.9 % / 23.2 %, 54 %, 0.018 | 40.5 % / 43.3 %, 58 %, 0.035 | 15.0 % / 15.1 %, 13 %, 0.007 |
| logreg-v3 | fresh04 | 58.8 % / 60.6 %, 89 %, 0.021 | 60.6 % / 57.6 %, 78 %, 0.034 | 26.5 % / 24.7 %, 56 %, 0.019 | 40.6 % / 43.7 %, 58 %, 0.035 | 14.9 % / 14.9 %, 14 %, 0.008 |
| mlp-v7 | testNew | 60.3 % / 60.0 %, 88 %, 0.011 | 60.7 % / 62.7 %, 80 %, 0.032 | 24.9 % / 24.3 %, 54 %, 0.009 | 40.5 % / 38.6 %, 58 %, 0.033 | 15.0 % / 16.0 %, 14 %, 0.010 |
| mlp-v7 | fresh04 | 58.8 % / 58.5 %, 87 %, 0.015 | 60.6 % / 62.4 %, 79 %, 0.037 | 26.5 % / 26.0 %, 57 %, 0.009 | 40.6 % / 38.7 %, 57 %, 0.037 | 14.9 % / 15.7 %, 15 %, 0.008 |
| bayes-v1 | testNew | 60.3 % / 59.9 %, 90 %, 0.006 | 60.7 % / 59.7 %, 85 %, 0.013 | 24.9 % / 25.4 %, 61 %, 0.006 | 40.5 % / 41.7 %, 40 %, 0.012 | 15.0 % / 14.9 %, 4 %, 0.005 |
| bayes-v1 | fresh04 | 58.8 % / 58.5 %, 88 %, 0.006 | 60.6 % / 59.9 %, 83 %, 0.015 | 26.5 % / 27.1 %, 64 %, 0.008 | 40.6 % / 41.3 %, 42 %, 0.015 | 14.9 % / 14.6 %, 4 %, 0.006 |
| fallback | testNew | 60.3 % / 60.2 %, 90 %, 0.006 | 60.7 % / 60.1 %, 86 %, 0.010 | 24.9 % / 25.3 %, 60 %, 0.007 | 40.5 % / 41.2 %, 39 %, 0.009 | 15.0 % / 14.7 %, 4 %, 0.006 |
| fallback | fresh04 | 58.8 % / 58.9 %, 88 %, 0.005 | 60.6 % / 60.5 %, 85 %, 0.012 | 26.5 % / 27.0 %, 64 %, 0.007 | 40.6 % / 40.8 %, 40 %, 0.011 | 14.9 % / 14.4 %, 4 %, 0.007 |
<!-- /T:jeAktion -->

## 2. P(fold) – für die Strategie entscheidend

<!-- T:fold -->
P(fold) auf Zeilen mit legalem Fold: binärer Log Loss, Brier, ECE mit Mindestblockgröße 200 und die bei perfekter Kalibrierung derselben Vorhersagen erwartete ECE (Mittel / 95-%-Quantil; eine ECE darüber deutet auf Fehlkalibrierung, Abhängigkeit innerhalb der Spieler nicht berücksichtigt), mittlere Vorhersage, beobachtete Fold-Rate, Abweichung in Prozentpunkten [95-%-Bootstrap über Spieler], ΔLL(fold) gegen gbm-v6 [95 %].

**testKnown** (17797 Zeilen mit legalem Fold)

| Modell | LL(fold) | Brier(fold) | ECE(fold) | ECE perfekt (Mittel / 95 %) | vorhergesagt | beobachtet | Abw. [95 %] | ΔLL(fold) gegen gbm-v6 [95 %] |
|---|---|---|---|---|---|---|---|---|
| fallback | 0.5507 | 0.1848 | 0.0072 | 0.0075 / 0.0113 | 0.617 | 0.620 | -0.2 [-1.1; 0.8] | 0.0193 [0.0166; 0.0221] |
| bayes-v1 | 0.5507 | 0.1848 | 0.0102 | 0.0069 / 0.0106 | 0.614 | 0.620 | -0.6 [-1.8; 0.3] | 0.0193 [0.0165; 0.0220] |
| sequence-v2 | 0.5424 | 0.1817 | 0.0125 | 0.0070 / 0.0102 | 0.611 | 0.620 | -0.9 [-2.3; 0.7] | 0.0110 [0.0075; 0.0145] |
| logreg-v3 | 0.5337 | 0.1782 | 0.0140 | 0.0074 / 0.0109 | 0.620 | 0.620 | 0.1 [-0.8; 0.9] | 0.0023 [0.0010; 0.0037] |
| tree-v4 | 0.5460 | 0.1826 | 0.0099 | 0.0070 / 0.0105 | 0.612 | 0.620 | -0.8 [-2.3; 0.4] | 0.0146 [0.0098; 0.0194] |
| **gbm-v6 (aktiv)** | 0.5314 | 0.1772 | 0.0087 | 0.0075 / 0.0106 | 0.622 | 0.620 | 0.2 [-0.6; 1.0] | – |
| mlp-v7 | 0.5373 | 0.1797 | 0.0352 | 0.0077 / 0.0113 | 0.588 | 0.620 | -3.1 [-4.0; -2.1] | 0.0059 [0.0018; 0.0102] |
| ensemble-v8@0.2 | 0.5303 | 0.1768 | 0.0147 | 0.0071 / 0.0118 | 0.628 | 0.620 | 0.9 [-0.2; 1.8] | -0.0011 [-0.0028; 0.0007] |

**testUnseen** (24647 Zeilen mit legalem Fold)

| Modell | LL(fold) | Brier(fold) | ECE(fold) | ECE perfekt (Mittel / 95 %) | vorhergesagt | beobachtet | Abw. [95 %] | ΔLL(fold) gegen gbm-v6 [95 %] |
|---|---|---|---|---|---|---|---|---|
| fallback | 0.5477 | 0.1833 | 0.0103 | 0.0065 / 0.0091 | 0.611 | 0.611 | 0.0 [-0.7; 0.8] | 0.0142 [0.0091; 0.0189] |
| bayes-v1 | 0.5474 | 0.1832 | 0.0098 | 0.0061 / 0.0091 | 0.608 | 0.611 | -0.3 [-1.0; 0.5] | 0.0138 [0.0089; 0.0184] |
| sequence-v2 | 0.5399 | 0.1804 | 0.0136 | 0.0061 / 0.0093 | 0.603 | 0.611 | -0.8 [-1.8; 0.1] | 0.0064 [0.0018; 0.0108] |
| logreg-v3 | 0.5365 | 0.1786 | 0.0116 | 0.0064 / 0.0090 | 0.611 | 0.611 | 0.0 [-1.0; 1.3] | 0.0030 [0.0001; 0.0061] |
| tree-v4 | 0.5557 | 0.1844 | 0.0261 | 0.0058 / 0.0086 | 0.610 | 0.611 | -0.1 [-0.9; 0.8] | 0.0222 [0.0161; 0.0286] |
| **gbm-v6 (aktiv)** | 0.5335 | 0.1776 | 0.0179 | 0.0063 / 0.0090 | 0.619 | 0.611 | 0.8 [0.0; 1.5] | – |
| mlp-v7 | 0.5439 | 0.1819 | 0.0218 | 0.0063 / 0.0092 | 0.604 | 0.611 | -0.7 [-2.6; 1.5] | 0.0104 [0.0041; 0.0173] |
| ensemble-v8@0.2 | 0.5303 | 0.1762 | 0.0054 | 0.0064 / 0.0091 | 0.615 | 0.611 | 0.4 [-0.1; 1.0] | -0.0032 [-0.0049; -0.0016] |

**testNew** (37949 Zeilen mit legalem Fold)

| Modell | LL(fold) | Brier(fold) | ECE(fold) | ECE perfekt (Mittel / 95 %) | vorhergesagt | beobachtet | Abw. [95 %] | ΔLL(fold) gegen gbm-v6 [95 %] |
|---|---|---|---|---|---|---|---|---|
| fallback | 0.5618 | 0.1897 | 0.0056 | 0.0052 / 0.0076 | 0.602 | 0.603 | -0.1 [-1.0; 0.7] | 0.0087 [0.0002; 0.0167] |
| bayes-v1 | 0.5611 | 0.1895 | 0.0058 | 0.0050 / 0.0073 | 0.599 | 0.603 | -0.5 [-1.4; 0.4] | 0.0081 [-0.0008; 0.0165] |
| sequence-v2 | 0.5548 | 0.1872 | 0.0098 | 0.0050 / 0.0073 | 0.599 | 0.603 | -0.4 [-2.0; 1.1] | 0.0018 [-0.0043; 0.0076] |
| logreg-v3 | 0.5534 | 0.1867 | 0.0170 | 0.0051 / 0.0076 | 0.619 | 0.603 | 1.6 [-0.1; 3.2] | 0.0003 [-0.0029; 0.0036] |
| tree-v4 | 0.5664 | 0.1906 | 0.0194 | 0.0045 / 0.0072 | 0.598 | 0.603 | -0.5 [-2.3; 1.5] | 0.0133 [0.0070; 0.0199] |
| **gbm-v6 (aktiv)** | 0.5530 | 0.1862 | 0.0144 | 0.0050 / 0.0071 | 0.617 | 0.603 | 1.4 [-0.6; 3.5] | – |
| mlp-v7 | 0.5638 | 0.1913 | 0.0109 | 0.0052 / 0.0074 | 0.600 | 0.603 | -0.3 [-2.5; 2.4] | 0.0107 [0.0043; 0.0189] |
| ensemble-v8@0.2 | 0.5507 | 0.1856 | 0.0224 | 0.0051 / 0.0077 | 0.625 | 0.603 | 2.1 [0.6; 3.9] | -0.0023 [-0.0051; 0.0005] |

**fresh04** (39033 Zeilen mit legalem Fold)

| Modell | LL(fold) | Brier(fold) | ECE(fold) | ECE perfekt (Mittel / 95 %) | vorhergesagt | beobachtet | Abw. [95 %] | ΔLL(fold) gegen gbm-v6 [95 %] |
|---|---|---|---|---|---|---|---|---|
| fallback | 0.5611 | 0.1894 | 0.0047 | 0.0047 / 0.0066 | 0.589 | 0.588 | 0.0 [-0.7; 0.8] | 0.0109 [0.0009; 0.0191] |
| bayes-v1 | 0.5606 | 0.1892 | 0.0062 | 0.0050 / 0.0075 | 0.585 | 0.588 | -0.3 [-1.1; 0.5] | 0.0104 [0.0002; 0.0188] |
| sequence-v2 | 0.5538 | 0.1865 | 0.0100 | 0.0050 / 0.0071 | 0.587 | 0.588 | -0.2 [-1.6; 1.1] | 0.0037 [-0.0032; 0.0099] |
| logreg-v3 | 0.5524 | 0.1861 | 0.0209 | 0.0047 / 0.0070 | 0.606 | 0.588 | 1.7 [0.0; 3.6] | 0.0023 [-0.0012; 0.0050] |
| tree-v4 | 0.5655 | 0.1906 | 0.0176 | 0.0045 / 0.0068 | 0.588 | 0.588 | -0.0 [-1.7; 1.7] | 0.0154 [0.0092; 0.0213] |
| **gbm-v6 (aktiv)** | 0.5501 | 0.1852 | 0.0173 | 0.0050 / 0.0078 | 0.606 | 0.588 | 1.7 [-0.1; 3.7] | – |
| mlp-v7 | 0.5629 | 0.1909 | 0.0146 | 0.0050 / 0.0074 | 0.585 | 0.588 | -0.3 [-2.4; 2.2] | 0.0127 [0.0076; 0.0186] |
| ensemble-v8@0.2 | 0.5472 | 0.1840 | 0.0213 | 0.0050 / 0.0073 | 0.610 | 0.588 | 2.1 [0.9; 3.5] | -0.0029 [-0.0066; 0.0005] |
<!-- /T:fold -->

**Einordnung.** Für P(fold) ordnen sich die Modelle wie beim Log Loss gesamt, die Unterschiede zwischen
`gbm-v6` und `ensemble-v8@0.2` sind aber nur auf `testUnseen` nachweisbar (ΔLL(fold) −0,0032 [−0,0049; −0,0016]); auf `testKnown`,
`testNew` und `fresh04` schließen die Intervalle 0 ein. Wichtiger für die Strategie ist die **Kalibrierung**: Auf bekannten Typen ist
P(fold) von `gbm-v6` im Rahmen der Zufallsschwankung kalibriert (ECE 0,0087, bei perfekter Kalibrierung erwartet 0,0075, 95-%-Quantil
0,0106; Abweichung +0,2 Prozentpunkte). Auf den neuen Gruppen überschätzen die gelernten Modelle die Fold-Rate: `gbm-v6` um +1,4 [−0,6;
3,5] (`testNew`) und +1,7 [−0,1; 3,7] Prozentpunkte (`fresh04`), `ensemble-v8@0.2` stärker und im Intervall von 0 getrennt (+2,1 [0,6;
3,9] und +2,1 [0,9; 3,5]); die ECE von `gbm-v6` (0,0144 bzw. 0,0173) und `ensemble-v8@0.2` (0,0224 bzw. 0,0213) liegt deutlich über dem
Wert perfekter Kalibrierung (95-%-Quantil ≤ 0,0078). Der Rückfall auf den Populations-Prior ist dort im Mittel unverzerrt (−0,1 und
0,0 Prozentpunkte; ECE 0,0056 bzw. 0,0047), trennt aber schlechter (LL(fold) +0,0087 bzw. +0,0109 gegen `gbm-v6`).

### Zuverlässigkeit je Kontext

<!-- T:foldKontext -->
Zuverlässigkeit von P(fold) je Kontext: Abweichung mittlere Vorhersage − beobachtete Fold-Rate in Prozentpunkten [95-%-Bootstrap über Spieler]; ECE je Kontext mit Mindestblockgröße 100. Kontexte mit < 300 Zeilen ausgelassen.

**testKnown**

| Kontext | Zeilen | beobachtet | gbm-v6: Abw. [95 %], ECE | ensemble-v8@0.2: Abw. [95 %], ECE | logreg-v3: Abw. [95 %], ECE | fallback: Abw. [95 %], ECE |
|---|---|---|---|---|---|---|
| facing post:bet | 3185 | 24.8 % | -1.2 [-3.6; 0.7], 0.017 | -0.3 [-2.8; 1.7], 0.012 | 0.1 [-2.5; 2.3], 0.013 | -0.7 [-3.8; 1.1], 0.008 |
| facing post:raise | 347 | 15.6 % | 0.6 [-2.9; 4.3], 0.006 | 1.4 [-1.3; 4.5], 0.021 | 2.0 [-0.6; 4.8], 0.020 | -0.8 [-4.1; 2.0], 0.008 |
| facing pre:3bet | 927 | 76.7 % | -0.8 [-4.2; 2.3], 0.053 | -0.3 [-3.9; 2.7], 0.050 | -0.3 [-3.9; 3.8], 0.034 | 0.0 [-2.7; 2.6], 0.013 |
| facing pre:limped | 1403 | 69.6 % | 0.4 [-2.1; 2.5], 0.027 | 1.7 [-0.9; 4.2], 0.033 | 0.7 [-2.5; 4.1], 0.044 | 0.3 [-2.1; 2.3], 0.034 |
| facing pre:raise | 5454 | 73.2 % | 1.0 [-0.7; 2.7], 0.020 | 1.7 [0.1; 3.2], 0.017 | 0.4 [-1.2; 2.2], 0.016 | -0.0 [-1.5; 1.5], 0.007 |
| facing pre:unopened | 6393 | 69.5 % | 0.5 [-0.3; 1.5], 0.012 | 0.7 [-0.8; 2.7], 0.020 | -0.4 [-1.6; 0.9], 0.011 | -0.2 [-1.3; 0.8], 0.012 |
| Gegner 1 | 3613 | 41.3 % | 0.2 [-1.9; 2.7], 0.018 | 0.5 [-1.4; 2.1], 0.022 | 0.1 [-1.7; 2.4], 0.021 | 4.1 [2.2; 6.0], 0.055 |
| Gegner 2 | 4048 | 55.5 % | 0.6 [-0.7; 2.1], 0.018 | -0.3 [-1.7; 0.9], 0.021 | 0.6 [-0.9; 1.8], 0.025 | 3.1 [1.7; 4.4], 0.031 |
| Gegner 3+ | 10136 | 71.9 % | 0.1 [-0.9; 1.1], 0.009 | 1.5 [0.3; 2.9], 0.019 | -0.2 [-1.2; 0.9], 0.018 | -3.1 [-3.9; -2.0], 0.031 |
| Hände ≥400 | 8733 | 62.5 % | 0.3 [-0.6; 1.3], 0.013 | 1.1 [-0.2; 2.7], 0.016 | 0.4 [-0.5; 1.4], 0.014 | 0.0 [-1.0; 1.4], 0.007 |
| Hände 10–24 | 332 | 65.7 % | -1.8 [-6.6; 3.2], 0.018 | -0.7 [-6.1; 4.3], 0.007 | -2.0 [-6.5; 2.2], 0.026 | -2.0 [-7.3; 3.1], 0.026 |
| Hände 100–199 | 2281 | 59.4 % | 1.6 [-0.0; 3.2], 0.019 | 1.9 [-0.2; 3.7], 0.029 | 0.8 [-1.3; 3.0], 0.021 | 1.1 [-1.4; 3.3], 0.024 |
| Hände 200–399 | 4534 | 61.8 % | -0.6 [-2.0; 0.5], 0.013 | -0.1 [-1.1; 0.8], 0.020 | -0.6 [-1.9; 0.6], 0.028 | -1.2 [-2.6; -0.1], 0.017 |
| Hände 25–49 | 560 | 64.6 % | -1.7 [-4.3; 1.1], 0.038 | -1.2 [-4.2; 1.6], 0.017 | -2.7 [-5.3; -0.1], 0.034 | -2.6 [-6.3; 1.1], 0.026 |
| Hände 50–99 | 1123 | 62.2 % | 0.7 [-2.1; 3.4], 0.037 | 1.4 [-1.1; 3.9], 0.038 | -0.5 [-3.1; 2.4], 0.041 | -0.1 [-2.8; 2.8], 0.034 |
| Straße flop | 1390 | 30.3 % | -1.2 [-4.1; 1.1], 0.018 | 0.3 [-2.6; 2.8], 0.024 | 0.1 [-3.0; 2.6], 0.030 | -1.8 [-5.0; 0.3], 0.018 |
| Straße preflop | 14265 | 71.4 % | 0.5 [-0.4; 1.5], 0.008 | 1.1 [0.1; 2.2], 0.016 | -0.0 [-0.8; 0.9], 0.015 | -0.1 [-0.9; 0.9], 0.007 |
| Straße river | 996 | 20.0 % | -1.4 [-4.0; 0.4], 0.024 | -1.2 [-4.2; 0.9], 0.016 | 0.3 [-2.4; 2.6], 0.028 | -0.4 [-3.6; 1.7], 0.007 |
| Straße turn | 1146 | 19.6 % | -0.3 [-3.1; 2.3], 0.005 | 0.3 [-2.1; 2.7], 0.012 | 0.7 [-1.7; 3.0], 0.009 | 0.2 [-2.7; 2.1], 0.010 |

**testNew**

| Kontext | Zeilen | beobachtet | gbm-v6: Abw. [95 %], ECE | ensemble-v8@0.2: Abw. [95 %], ECE | logreg-v3: Abw. [95 %], ECE | fallback: Abw. [95 %], ECE |
|---|---|---|---|---|---|---|
| facing post:bet | 6546 | 32.2 % | -2.3 [-8.4; 2.9], 0.026 | -4.0 [-9.5; 0.6], 0.056 | -2.9 [-8.8; 1.8], 0.034 | -2.3 [-5.3; -0.2], 0.026 |
| facing post:raise | 767 | 14.3 % | 2.3 [-1.5; 5.7], 0.023 | 3.1 [0.4; 5.6], 0.033 | 4.4 [1.5; 7.1], 0.044 | 0.4 [-2.8; 2.7], 0.021 |
| facing pre:3bet | 2364 | 66.4 % | 5.4 [-0.8; 11.6], 0.071 | 6.9 [0.9; 12.9], 0.076 | 7.4 [1.6; 12.9], 0.081 | 1.6 [-0.3; 3.2], 0.020 |
| facing pre:4bet+ | 305 | 56.7 % | -2.3 [-11.9; 6.5], 0.062 | 9.4 [-0.4; 18.0], 0.094 | 8.2 [-3.6; 18.9], 0.082 | 5.3 [-1.4; 11.6], 0.053 |
| facing pre:limped | 1602 | 73.2 % | 1.1 [-0.3; 2.7], 0.012 | 3.9 [1.4; 6.1], 0.043 | 1.8 [-1.4; 4.8], 0.028 | 0.6 [-1.5; 3.2], 0.011 |
| facing pre:raise | 12045 | 66.2 % | 3.8 [1.4; 6.3], 0.038 | 5.2 [3.0; 8.2], 0.052 | 4.6 [1.8; 7.2], 0.046 | 1.0 [0.1; 1.9], 0.015 |
| facing pre:unopened | 14320 | 68.4 % | 0.5 [-0.4; 1.3], 0.015 | 1.1 [-0.0; 2.3], 0.017 | -0.1 [-1.2; 0.8], 0.010 | -0.6 [-1.3; 0.1], 0.006 |
| Gegner 1 | 7810 | 42.9 % | -0.1 [-3.0; 3.2], 0.020 | -0.6 [-3.2; 2.0], 0.030 | -0.3 [-3.0; 2.5], 0.020 | 3.4 [2.1; 4.5], 0.043 |
| Gegner 2 | 8938 | 52.2 % | 2.8 [0.1; 5.8], 0.031 | 1.7 [-0.5; 4.1], 0.026 | 3.2 [0.6; 5.6], 0.035 | 4.5 [3.2; 5.9], 0.045 |
| Gegner 3+ | 21201 | 70.2 % | 1.4 [-0.2; 2.8], 0.014 | 3.4 [2.2; 5.0], 0.034 | 1.6 [0.3; 2.9], 0.016 | -3.4 [-4.2; -2.6], 0.034 |
| Hände ≥400 | 24734 | 60.6 % | 1.3 [-0.9; 3.7], 0.013 | 2.1 [0.6; 4.0], 0.024 | 1.7 [0.0; 3.4], 0.019 | -0.3 [-1.0; 0.4], 0.007 |
| Hände 10–24 | 512 | 55.9 % | 4.3 [-1.8; 10.1], 0.065 | 4.7 [-1.8; 10.9], 0.078 | 3.0 [-2.7; 8.3], 0.059 | 4.3 [-2.0; 10.9], 0.076 |
| Hände 100–199 | 3292 | 60.5 % | 1.7 [-0.5; 4.0], 0.026 | 2.0 [0.2; 4.0], 0.028 | 1.0 [-1.0; 2.9], 0.021 | -0.2 [-2.1; 1.5], 0.011 |
| Hände 200–399 | 6664 | 59.6 % | 1.5 [-0.2; 3.7], 0.022 | 2.2 [0.7; 3.8], 0.023 | 1.7 [0.1; 3.3], 0.019 | 0.2 [-1.1; 1.5], 0.014 |
| Hände 25–49 | 790 | 62.9 % | 0.4 [-1.8; 2.7], 0.039 | 0.8 [-1.6; 3.2], 0.035 | -0.9 [-3.5; 1.9], 0.033 | -0.9 [-2.9; 1.4], 0.058 |
| Hände 50–99 | 1643 | 59.8 % | 1.6 [-1.0; 4.2], 0.026 | 2.0 [-0.3; 4.8], 0.031 | 0.8 [-1.8; 3.6], 0.013 | 0.2 [-2.6; 2.8], 0.025 |
| Straße flop | 3197 | 38.7 % | -0.6 [-7.5; 6.0], 0.072 | -4.2 [-11.3; 2.4], 0.080 | -3.8 [-11.3; 3.0], 0.046 | -1.2 [-4.0; 1.1], 0.026 |
| Straße preflop | 30636 | 67.5 % | 2.2 [0.7; 3.8], 0.022 | 3.4 [2.1; 5.1], 0.034 | 2.5 [1.1; 3.8], 0.026 | 0.3 [-0.4; 1.0], 0.007 |
| Straße river | 1845 | 23.8 % | -4.0 [-8.2; -0.8], 0.043 | -3.7 [-6.4; -1.3], 0.037 | -1.3 [-4.4; 1.0], 0.014 | -3.6 [-6.8; -1.7], 0.036 |
| Straße turn | 2271 | 23.7 % | -1.8 [-7.8; 2.7], 0.027 | -1.7 [-6.0; 1.6], 0.043 | -0.5 [-5.0; 2.9], 0.037 | -2.1 [-5.2; 0.0], 0.021 |

**fresh04**

| Kontext | Zeilen | beobachtet | gbm-v6: Abw. [95 %], ECE | ensemble-v8@0.2: Abw. [95 %], ECE | logreg-v3: Abw. [95 %], ECE | fallback: Abw. [95 %], ECE |
|---|---|---|---|---|---|---|
| facing post:bet | 7178 | 29.6 % | -1.1 [-7.3; 3.5], 0.035 | -2.6 [-7.8; 1.3], 0.054 | -1.3 [-6.7; 2.6], 0.037 | -1.3 [-4.2; 0.8], 0.020 |
| facing post:raise | 972 | 15.6 % | 1.4 [-2.1; 4.6], 0.017 | 1.5 [-1.4; 3.9], 0.020 | 3.1 [-0.4; 6.1], 0.031 | -1.4 [-4.5; 1.2], 0.014 |
| facing pre:3bet | 2273 | 66.1 % | 6.2 [1.0; 12.0], 0.077 | 6.7 [1.7; 12.2], 0.073 | 8.0 [2.0; 14.2], 0.080 | 2.5 [0.1; 5.0], 0.025 |
| facing pre:4bet+ | 326 | 61.0 % | -4.1 [-13.7; 5.6], 0.077 | 6.4 [-2.5; 15.5], 0.082 | 5.6 [-6.5; 16.3], 0.056 | 3.9 [-4.3; 11.1], 0.039 |
| facing pre:limped | 1660 | 76.1 % | 1.2 [-0.7; 2.9], 0.024 | 2.4 [-0.0; 4.7], 0.024 | 1.1 [-1.4; 4.0], 0.018 | 0.6 [-1.4; 3.3], 0.015 |
| facing pre:raise | 12082 | 64.4 % | 3.9 [1.8; 6.3], 0.039 | 5.0 [2.8; 7.3], 0.050 | 4.5 [2.0; 7.1], 0.045 | 0.5 [-0.3; 1.3], 0.009 |
| facing pre:unopened | 14542 | 68.4 % | 0.8 [0.0; 1.9], 0.017 | 1.3 [-0.3; 2.8], 0.015 | -0.1 [-1.3; 1.3], 0.019 | -0.2 [-0.8; 0.4], 0.005 |
| Gegner 1 | 8005 | 40.1 % | 0.4 [-3.0; 3.4], 0.014 | -0.2 [-3.0; 2.3], 0.022 | 0.3 [-2.9; 3.1], 0.020 | 3.4 [1.8; 5.2], 0.046 |
| Gegner 2 | 9591 | 48.8 % | 4.3 [1.3; 7.1], 0.043 | 2.9 [0.9; 4.9], 0.029 | 4.5 [2.0; 7.1], 0.045 | 5.5 [3.9; 7.2], 0.057 |
| Gegner 3+ | 21437 | 70.3 % | 1.1 [-0.3; 2.6], 0.011 | 2.7 [1.3; 4.1], 0.027 | 1.1 [-0.4; 2.6], 0.018 | -3.7 [-4.7; -2.8], 0.038 |
| Hände ≥400 | 23671 | 58.5 % | 1.8 [-0.3; 3.9], 0.019 | 2.2 [0.8; 3.7], 0.022 | 1.8 [0.1; 3.7], 0.023 | -0.1 [-0.9; 0.5], 0.005 |
| Hände 1–9 | 335 | 61.8 % | -0.1 [-5.0; 4.8], 0.055 | 0.2 [-4.7; 4.6], 0.047 | -1.0 [-6.5; 3.6], 0.042 | -0.0 [-5.5; 5.5], 0.069 |
| Hände 10–24 | 560 | 62.3 % | 1.2 [-2.3; 4.8], 0.043 | 1.5 [-2.3; 5.6], 0.047 | 0.7 [-3.4; 4.7], 0.050 | 1.0 [-2.8; 4.6], 0.046 |
| Hände 100–199 | 3816 | 60.2 % | 1.2 [-0.7; 3.0], 0.021 | 1.8 [0.5; 3.0], 0.025 | 1.3 [-0.5; 3.0], 0.016 | -0.2 [-1.6; 1.3], 0.008 |
| Hände 200–399 | 7710 | 58.7 % | 1.8 [-0.4; 3.7], 0.018 | 2.3 [0.8; 3.9], 0.029 | 2.3 [0.3; 4.3], 0.025 | 0.3 [-0.9; 1.7], 0.015 |
| Hände 25–49 | 983 | 58.7 % | 2.9 [-0.1; 6.3], 0.037 | 2.9 [-0.2; 6.1], 0.047 | 1.8 [-1.5; 5.3], 0.037 | 1.5 [-1.9; 4.8], 0.038 |
| Hände 50–99 | 1919 | 60.0 % | 1.2 [-1.2; 3.6], 0.031 | 1.3 [-1.1; 3.5], 0.029 | 0.6 [-2.2; 3.2], 0.036 | -0.3 [-3.0; 2.5], 0.031 |
| Straße flop | 3538 | 34.0 % | 0.5 [-6.9; 6.4], 0.076 | -2.5 [-9.0; 3.2], 0.080 | -1.8 [-8.6; 4.0], 0.062 | -1.1 [-4.1; 1.4], 0.029 |
| Straße preflop | 30883 | 67.0 % | 2.4 [1.1; 4.0], 0.024 | 3.3 [1.9; 4.7], 0.033 | 2.4 [1.0; 4.1], 0.027 | 0.4 [-0.2; 0.9], 0.004 |
| Straße river | 2057 | 22.5 % | -2.3 [-6.1; 0.5], 0.039 | -2.3 [-5.7; 0.2], 0.035 | 0.1 [-2.9; 2.0], 0.023 | -1.9 [-4.5; 0.4], 0.019 |
| Straße turn | 2555 | 23.9 % | -1.2 [-7.4; 3.1], 0.046 | -1.5 [-5.9; 1.8], 0.046 | -0.1 [-4.8; 3.2], 0.042 | -1.3 [-4.3; 0.9], 0.016 |
<!-- /T:foldKontext -->

Die Überschätzung auf den neuen Gruppen sitzt **preflop gegen Raises**: gegen einen Raise +3,8 [1,4; 6,3]
(`testNew`) bzw. +3,9 [1,8; 6,3] Prozentpunkte (`fresh04`), gegen eine 3-Bet +5,4 [−0,8; 11,6] bzw. +6,2 [1,0; 12,0]; `ensemble-v8@0.2`
und `logreg-v3` überschätzen dort ebenso oder stärker, der Rückfall kaum (+1,0 bzw. +0,5 gegen einen Raise). Postflop gegen eine Bet
liegen die gelernten Modelle eher zu niedrig (Intervalle schließen 0 ein), am River unterschätzt `gbm-v6` auf `testNew` (−4,0 [−8,2;
−0,8]). Der Rückfall zeigt eine eigene, systematische Verzerrung nach Gegnerzahl (heads-up +3,4, ab drei Gegnern −3,4 Prozentpunkte auf
`testNew`), die die gelernten Modelle über das Merkmal Gegnerzahl ausgleichen. Auf bekannten Typen liegt die Abweichung von `gbm-v6`
in allen Kontexten zwischen −1,8 und +1,6 Prozentpunkten, und kein Intervall schließt 0 aus.

## 3. Stabilität der Rangfolge (Bootstrap über Spieler)

<!-- T:rang -->
Anteil der Bootstrap-Wiederholungen (Spieler mit Zurücklegen), in denen das Modell den kleinsten Log Loss hat; in Klammern mittlerer Rang (1 = bestes von 7).

| Modell | testKnown | testUnseen | testNew | fresh04 |
|---|---|---|---|---|
| bayes-v1 | 0 % (7.0) | 0 % (4.6) | 0 % (5.8) | 0 % (5.6) |
| sequence-v2 | 0 % (5.5) | 32 % (2.7) | 3 % (3.7) | 1 % (3.8) |
| logreg-v3 | 0 % (3.4) | 37 % (2.0) | 1 % (2.8) | 0 % (2.9) |
| tree-v4 | 0 % (5.5) | 0 % (7.0) | 0 % (6.7) | 0 % (6.9) |
| **gbm-v6 (aktiv)** | 2 % (2.0) | 16 % (2.5) | 0 % (2.5) | 1 % (2.3) |
| mlp-v7 | 0 % (3.6) | 0 % (6.0) | 0 % (5.4) | 0 % (5.5) |
| ensemble-v8@0.2 | 98 % (1.0) | 15 % (3.2) | 96 % (1.0) | 99 % (1.0) |
<!-- /T:rang -->

`ensemble-v8@0.2` ist in 98 % (`testKnown`), 96 % (`testNew`) und 99 % (`fresh04`) der
Bootstrap-Wiederholungen das beste Modell, `gbm-v6` meist das zweitbeste (mittlerer Rang 2,0–2,5). Auf `testUnseen` gibt es keinen
klaren Besten (`logreg-v3` 37 %, `sequence-v2` 32 %, `gbm-v6` 16 %, `ensemble-v8@0.2` 15 %). Die Rangfolge der Modelle ist damit über
die Spieler stabil; die Stabilität über **Trainings-Seeds** und über die **Auswahl der Trainingsspieler** wurde in 0.4.0 nicht gemessen
(offen, Abschnitt 10).

## 4. Generalisierung und unbekannte Strategien

<!-- T:luecke -->
Generalisierungslücke: Log Loss auf der Gruppe minus Log Loss auf testKnown (bekannte Typen).

| Modell | testUnseen | testNew | fresh04 |
|---|---|---|---|
| fallback | 0.0289 | 0.0126 | 0.0115 |
| bayes-v1 | 0.0283 | 0.0121 | 0.0110 |
| sequence-v2 | 0.0419 | 0.0194 | 0.0201 |
| logreg-v3 | 0.0514 | 0.0274 | 0.0278 |
| tree-v4 | 0.0828 | 0.0367 | 0.0377 |
| **gbm-v6 (aktiv)** | 0.0568 | 0.0318 | 0.0313 |
| mlp-v7 | 0.0721 | 0.0394 | 0.0417 |
| ensemble-v8@0.2 | 0.0606 | 0.0313 | 0.0298 |
<!-- /T:luecke -->

<!-- T:familien -->
Log Loss je Strategie bzw. Familie; ΔLL gegen gbm-v6 [95-%-Bootstrap über die Spieler der Familie]; „LL − Entropie“ von gbm-v6 > 0 bedeutet zu sichere Vorhersagen; P(fold) vorhergesagt/beobachtet von gbm-v6.

**testUnseen**

| Familie | Spieler | Zeilen | LL gbm-v6 | LL − Entropie (gbm-v6) | P(fold) vorh./beob. (gbm-v6) | ΔLL ensemble-v8@0.2 | ΔLL logreg-v3 | ΔLL mlp-v7 | ΔLL bayes-v1 |
|---|---|---|---|---|---|---|---|---|---|
| donkRaiser | 4 | 6451 | 0.7841 | 0.0840 | 49.7 % / 47.8 % | 0.0064 [-0.0010; 0.0104] | -0.0056 [-0.0125; -0.0002] | 0.0309 [0.0156; 0.0481] | -0.0007 [-0.0052; 0.0026] |
| limpTrapper | 4 | 5588 | 0.7609 | 0.0441 | 60.1 % / 61.3 % | -0.0041 [-0.0054; -0.0024] | -0.0029 [-0.0036; -0.0021] | 0.0075 [0.0023; 0.0130] | 0.0176 [0.0091; 0.0274] |
| nitStation | 4 | 4756 | 0.4343 | -0.0549 | 77.5 % / 75.0 % | -0.0090 [-0.0105; -0.0074] | -0.0037 [-0.0069; -0.0013] | 0.0102 [0.0066; 0.0138] | 0.0186 [0.0122; 0.0252] |
| passivAggro | 4 | 7010 | 0.8184 | 0.0864 | 47.0 % / 45.8 % | 0.0125 [0.0027; 0.0267] | -0.0009 [-0.0049; 0.0023] | 0.0405 [0.0248; 0.0545] | -0.0343 [-0.0370; -0.0313] |
| suitCbet | 4 | 4604 | 0.6308 | 0.0125 | 67.8 % / 67.8 % | 0.0006 [-0.0003; 0.0014] | 0.0089 [0.0067; 0.0111] | 0.0073 [0.0020; 0.0148] | 0.0353 [0.0304; 0.0401] |
| threeBetOrFold | 4 | 4773 | 0.5529 | 0.0093 | 76.9 % / 76.7 % | -0.0039 [-0.0073; -0.0008] | 0.0032 [0.0012; 0.0055] | 0.0159 [0.0127; 0.0189] | 0.0268 [0.0169; 0.0368] |

**testNew**

| Familie | Spieler | Zeilen | LL gbm-v6 | LL − Entropie (gbm-v6) | P(fold) vorh./beob. (gbm-v6) | ΔLL ensemble-v8@0.2 | ΔLL logreg-v3 | ΔLL mlp-v7 | ΔLL bayes-v1 |
|---|---|---|---|---|---|---|---|---|---|
| eq (neu) | 4 | 10901 | 0.6933 | 0.0025 | 45.8 % / 35.2 % | -0.0073 [-0.0106; -0.0016] | -0.0060 [-0.0126; 0.0018] | 0.0345 [0.0195; 0.0566] | -0.0185 [-0.0281; -0.0078] |
| mimic | 6 | 11457 | 0.6338 | -0.0011 | 62.1 % / 61.6 % | -0.0023 [-0.0045; 0.0004] | 0.0060 [0.0036; 0.0088] | 0.0030 [-0.0018; 0.0083] | 0.0328 [0.0301; 0.0364] |
| polar (neu) | 4 | 7170 | 0.6459 | 0.0212 | 69.4 % / 70.9 % | 0.0007 [-0.0017; 0.0034] | -0.0020 [-0.0084; 0.0050] | 0.0134 [0.0059; 0.0242] | 0.0137 [0.0057; 0.0278] |
| spr | 6 | 10196 | 0.6475 | 0.0139 | 69.3 % / 71.1 % | -0.0007 [-0.0042; 0.0029] | -0.0009 [-0.0056; 0.0032] | 0.0127 [0.0038; 0.0199] | 0.0131 [-0.0036; 0.0244] |
| tilt | 6 | 10799 | 0.6646 | 0.0137 | 62.7 % / 63.4 % | -0.0035 [-0.0083; 0.0009] | 0.0041 [-0.0035; 0.0104] | 0.0016 [-0.0026; 0.0057] | 0.0361 [0.0271; 0.0459] |

**fresh04**

| Familie | Spieler | Zeilen | LL gbm-v6 | LL − Entropie (gbm-v6) | P(fold) vorh./beob. (gbm-v6) | ΔLL ensemble-v8@0.2 | ΔLL logreg-v3 | ΔLL mlp-v7 | ΔLL bayes-v1 |
|---|---|---|---|---|---|---|---|---|---|
| eq | 5 | 12319 | 0.6879 | -0.0006 | 47.7 % / 38.0 % | -0.0085 [-0.0156; -0.0014] | -0.0065 [-0.0132; -0.0007] | 0.0304 [0.0219; 0.0416] | -0.0204 [-0.0353; -0.0087] |
| gestört σ0,6 | 5 | 8024 | 0.6066 | 0.0131 | 64.8 % / 63.6 % | -0.0002 [-0.0130; 0.0103] | 0.0077 [0.0015; 0.0140] | 0.0124 [-0.0034; 0.0251] | 0.0280 [0.0207; 0.0382] |
| mimic | 5 | 8490 | 0.6049 | -0.0170 | 63.9 % / 63.0 % | -0.0035 [-0.0062; 0.0005] | 0.0074 [0.0039; 0.0114] | 0.0094 [0.0032; 0.0146] | 0.0411 [0.0356; 0.0477] |
| polar | 5 | 7919 | 0.6928 | 0.0314 | 65.3 % / 67.4 % | -0.0034 [-0.0088; 0.0018] | -0.0027 [-0.0080; 0.0033] | 0.0115 [0.0043; 0.0213] | 0.0122 [0.0042; 0.0204] |
| spr | 5 | 7676 | 0.6625 | 0.0195 | 67.0 % / 68.6 % | -0.0027 [-0.0076; 0.0038] | 0.0012 [-0.0093; 0.0106] | 0.0129 [0.0024; 0.0213] | 0.0065 [-0.0211; 0.0224] |
| tilt | 5 | 8314 | 0.6755 | 0.0034 | 59.8 % / 60.5 % | -0.0027 [-0.0057; 0.0004] | 0.0047 [0.0019; 0.0084] | 0.0095 [0.0054; 0.0151] | 0.0397 [0.0361; 0.0438] |
<!-- /T:familien -->

Alle gelernten Modelle verlieren auf neuen Familien mehr als die Modelle ohne gelernte Merkmale
(Generalisierungslücke `gbm-v6` 0,0318/0,0313, `ensemble-v8@0.2` 0,0313/0,0298, `logreg-v3` 0,0274/0,0278, Rückfall 0,0126/0,0115 auf
`testNew`/`fresh04`), bleiben aber absolut besser; nur `tree-v4` fällt auf den neuen Gruppen hinter den Rückfall zurück, `mlp-v7` (Lücke 0,0394/0,0417) liegt etwa gleichauf mit dem Bayes-Modell. Die auffälligste Familie ist
`eq` (EquityBot: callt nach Pot Odds): `gbm-v6` sagt dort P(fold) 45,8 % voraus, beobachtet sind 35,2 % (`testNew`; `fresh04`: 47,7 %
gegen 38,0 %), und das einfache Bayes-Modell ist für diese Familie besser als `gbm-v6` (ΔLL −0,0185 bzw. −0,0204), ebenso für
`passivAggro` in `testUnseen` (−0,0343). Der Vorteil von `ensemble-v8@0.2` stammt vor allem aus `eq` (−0,0073 bzw. −0,0085); in den
übrigen Familien liegen beide Modelle meist innerhalb der Intervalle. Für `nitStation` sind die Vorhersagen von `gbm-v6` zu unsicher
(LL − Entropie −0,0549), für `passivAggro`, `donkRaiser` und `polar` zu sicher (+0,0864, +0,0840, +0,0314).

## 5. Abhängigkeit von einzelnen Merkmalen (Permutations-Wichtigkeit)

Permutation innerhalb gleicher Aktionsmaske (sonst entstünden unmögliche Kombinationen aus Maske und Situationsmerkmalen). Die
Permutation einzelner one-hot-Spalten erzeugt trotzdem teils widersprüchliche Vektoren, deshalb zusätzlich gruppenweise. Wichtigkeit
misst die Abhängigkeit des jeweiligen Modells, nicht die kausale Bedeutung des Merkmals.

<!-- T:wichtigkeitMerkmal -->
gbm-v6 verwendet 73 von 78 Merkmalen; nicht verwendete haben Wichtigkeit 0. Permutation einer Spalte innerhalb gleicher Aktionsmaske, 1 Wiederholung; Zunahme des Log Loss in nats [95-%-Bootstrap über Spieler]; „Spieler“ = Spieler mit Verschlechterung.

**testNew, Log Loss gesamt – die 10 wichtigsten Merkmale**

| Rang | Merkmal | ΔLL [95 %] | Spieler |
|---|---|---|---|
| 1 | `sitRecent:ln p(call)` | 0.0728 [0.0512; 0.0937] | 26/26 |
| 2 | `sit:ln p(call)` | 0.0379 [0.0254; 0.0497] | 26/26 |
| 3 | `sit:ln p(fold)` | 0.0154 [0.0081; 0.0234] | 25/26 |
| 4 | `sit:ln p(raise)` | 0.0153 [0.0122; 0.0188] | 26/26 |
| 5 | `prev=raise` | 0.0090 [0.0062; 0.0111] | 23/26 |
| 6 | `nOpp/8` | 0.0072 [0.0058; 0.0089] | 26/26 |
| 7 | `prev=bet` | 0.0055 [0.0035; 0.0074] | 22/26 |
| 8 | `facing=pre:3bet` | 0.0049 [0.0033; 0.0065] | 25/26 |
| 9 | `facing=pre:unopened` | 0.0047 [0.0033; 0.0062] | 25/26 |
| 10 | `paired` | 0.0037 [0.0021; 0.0054] | 21/26 |

**testNew, binärer Log Loss P(fold) – die 10 wichtigsten Merkmale**

| Rang | Merkmal | ΔLL [95 %] | Spieler |
|---|---|---|---|
| 1 | `sitRecent:ln p(call)` | 0.0429 [0.0233; 0.0626] | 24/26 |
| 2 | `sit:ln p(call)` | 0.0249 [0.0135; 0.0369] | 23/26 |
| 3 | `sit:ln p(fold)` | 0.0196 [0.0097; 0.0309] | 25/26 |
| 4 | `sit:ln p(raise)` | 0.0122 [0.0083; 0.0166] | 25/26 |
| 5 | `nOpp/8` | 0.0095 [0.0075; 0.0115] | 26/26 |
| 6 | `prev=raise` | 0.0093 [0.0074; 0.0112] | 26/26 |
| 7 | `facing=pre:3bet` | 0.0065 [0.0043; 0.0086] | 25/26 |
| 8 | `sitRecent:ln p(fold)` | 0.0039 [0.0011; 0.0069] | 19/26 |
| 9 | `sitRecent:ln p(raise)` | 0.0028 [0.0017; 0.0040] | 22/26 |
| 10 | `facing=pre:unopened` | 0.0019 [0.0011; 0.0028] | 20/26 |
<!-- /T:wichtigkeitMerkmal -->

<!-- T:wichtigkeitGruppe -->
Gruppenweise Permutation (alle Spalten einer Gruppe gemeinsam, innerhalb gleicher Aktionsmaske): Zunahme Log Loss gesamt; P(fold) in nats [95-%-Bootstrap über Spieler]; Wiederholungen je Modell in der Kopfzeile.

**testKnown**

| Gruppe | gbm-v6 (2×): gesamt; P(fold) |
|---|---|
| Situationshistorie gesamt | 0.0877 [0.0704; 0.1041]; 0.0654 [0.0505; 0.0795] |
| Situationshistorie vergessen | 0.0766 [0.0575; 0.0940]; 0.0459 [0.0296; 0.0624] |
| Voraktion | 0.0315 [0.0260; 0.0362]; 0.0138 [0.0107; 0.0167] |
| Profilkennzahlen | 0.0261 [0.0199; 0.0322]; 0.0127 [0.0088; 0.0167] |
| Gegnerzahl | 0.0107 [0.0078; 0.0136]; 0.0141 [0.0104; 0.0185] |
| facing | 0.0107 [0.0086; 0.0129]; 0.0106 [0.0082; 0.0129] |
| Board | 0.0044 [0.0035; 0.0053]; 0.0008 [0.0001; 0.0015] |
| Straße | 0.0028 [0.0016; 0.0042]; -0.0000 [-0.0003; 0.0002] |
| PFA/IP | 0.0022 [0.0015; 0.0028]; -0.0000 [-0.0001; 0.0001] |
| Position | 0.0014 [0.0009; 0.0020]; 0.0017 [0.0010; 0.0024] |
| Limper | 0.0004 [0.0001; 0.0008]; 0.0005 [0.0001; 0.0010] |
| canCheck/canRaise | 0.0000 [0.0000; 0.0000]; 0.0000 [0.0000; 0.0000] |
| Handzahl | -0.0000 [-0.0002; 0.0002]; -0.0001 [-0.0003; 0.0001] |
| Stack | -0.0002 [-0.0004; -0.0000]; -0.0001 [-0.0003; 0.0001] |

**testNew**

| Gruppe | gbm-v6 (2×): gesamt; P(fold) | logreg-v3 (2×): gesamt; P(fold) | mlp-v7 (2×): gesamt; P(fold) | ensemble-v8@0.2 (1×): gesamt; P(fold) |
|---|---|---|---|---|
| Situationshistorie vergessen | 0.0955 [0.0670; 0.1250]; 0.0518 [0.0306; 0.0755] | 0.0306 [0.0207; 0.0403]; 0.0202 [0.0114; 0.0299] | 0.0167 [0.0104; 0.0231]; 0.0056 [0.0019; 0.0095] | 0.0266 [0.0201; 0.0335]; 0.0145 [0.0084; 0.0209] |
| Situationshistorie gesamt | 0.0955 [0.0711; 0.1197]; 0.0657 [0.0474; 0.0859] | 0.1598 [0.1122; 0.2065]; 0.1134 [0.0770; 0.1542] | 0.0488 [0.0327; 0.0646]; 0.0335 [0.0215; 0.0474] | 0.0667 [0.0482; 0.0847]; 0.0463 [0.0308; 0.0636] |
| Voraktion | 0.0273 [0.0226; 0.0316]; 0.0152 [0.0123; 0.0179] | 0.0541 [0.0453; 0.0634]; 0.0298 [0.0250; 0.0341] | 0.0555 [0.0483; 0.0629]; 0.0270 [0.0219; 0.0318] | 0.0302 [0.0245; 0.0360]; 0.0177 [0.0135; 0.0215] |
| Profilkennzahlen | 0.0145 [0.0090; 0.0205]; 0.0052 [0.0026; 0.0080] | 0.0195 [0.0146; 0.0247]; 0.0095 [0.0066; 0.0126] | 0.0504 [0.0401; 0.0613]; 0.0324 [0.0247; 0.0406] | 0.0267 [0.0215; 0.0321]; 0.0167 [0.0116; 0.0222] |
| Gegnerzahl | 0.0129 [0.0104; 0.0158]; 0.0168 [0.0132; 0.0207] | 0.0226 [0.0204; 0.0253]; 0.0276 [0.0239; 0.0313] | 0.0125 [0.0098; 0.0156]; 0.0161 [0.0128; 0.0195] | 0.0166 [0.0143; 0.0195]; 0.0214 [0.0178; 0.0254] |
| facing | 0.0124 [0.0106; 0.0141]; 0.0111 [0.0090; 0.0131] | 0.0360 [0.0291; 0.0435]; 0.0327 [0.0236; 0.0421] | 0.0513 [0.0443; 0.0587]; 0.0292 [0.0233; 0.0349] | 0.0181 [0.0149; 0.0214]; 0.0125 [0.0087; 0.0163] |
| Board | 0.0037 [0.0019; 0.0056]; 0.0002 [-0.0002; 0.0006] | 0.0101 [0.0074; 0.0128]; 0.0059 [0.0051; 0.0067] | 0.0109 [0.0081; 0.0139]; 0.0092 [0.0068; 0.0116] | 0.0048 [0.0026; 0.0070]; 0.0005 [-0.0002; 0.0013] |
| Straße | 0.0019 [0.0008; 0.0031]; -0.0002 [-0.0004; -0.0000] | 0.0020 [0.0015; 0.0026]; 0.0002 [-0.0004; 0.0007] | 0.0046 [0.0021; 0.0070]; 0.0042 [0.0025; 0.0060] | 0.0028 [0.0018; 0.0038]; -0.0002 [-0.0008; 0.0004] |
| Position | 0.0009 [-0.0000; 0.0017]; 0.0008 [-0.0000; 0.0016] | 0.0053 [0.0039; 0.0067]; 0.0038 [0.0018; 0.0059] | 0.0043 [0.0017; 0.0071]; 0.0040 [0.0008; 0.0073] | 0.0024 [0.0014; 0.0033]; 0.0019 [0.0008; 0.0031] |
| Limper | 0.0001 [-0.0000; 0.0002]; 0.0001 [0.0001; 0.0002] | 0.0002 [-0.0001; 0.0004]; -0.0000 [-0.0003; 0.0002] | 0.0002 [-0.0005; 0.0009]; 0.0005 [-0.0001; 0.0012] | 0.0002 [-0.0000; 0.0004]; 0.0002 [-0.0000; 0.0005] |
| canCheck/canRaise | 0.0000 [0.0000; 0.0000]; 0.0000 [0.0000; 0.0000] | 0.0000 [0.0000; 0.0000]; 0.0000 [0.0000; 0.0000] | 0.0000 [0.0000; 0.0000]; 0.0000 [0.0000; 0.0000] | 0.0000 [0.0000; 0.0000]; 0.0000 [0.0000; 0.0000] |
| Stack | -0.0001 [-0.0002; 0.0000]; -0.0001 [-0.0003; 0.0000] | 0.0001 [-0.0000; 0.0003]; 0.0001 [-0.0001; 0.0003] | 0.0003 [-0.0003; 0.0008]; 0.0002 [-0.0005; 0.0009] | 0.0002 [-0.0001; 0.0005]; 0.0000 [-0.0002; 0.0002] |
| Handzahl | -0.0001 [-0.0004; 0.0002]; -0.0003 [-0.0006; 0.0000] | 0.0004 [-0.0000; 0.0007]; 0.0002 [-0.0001; 0.0004] | 0.0004 [-0.0002; 0.0010]; 0.0002 [-0.0004; 0.0007] | 0.0002 [-0.0000; 0.0004]; 0.0000 [-0.0002; 0.0002] |
| PFA/IP | -0.0004 [-0.0020; 0.0012]; -0.0002 [-0.0004; 0.0000] | 0.0024 [0.0013; 0.0036]; 0.0031 [0.0018; 0.0046] | 0.0017 [-0.0000; 0.0037]; 0.0011 [0.0004; 0.0019] | -0.0006 [-0.0021; 0.0008]; 0.0002 [0.0001; 0.0004] |

**fresh04**

| Gruppe | gbm-v6 (2×): gesamt; P(fold) |
|---|---|
| Situationshistorie gesamt | 0.1010 [0.0799; 0.1233]; 0.0714 [0.0549; 0.0914] |
| Situationshistorie vergessen | 0.0979 [0.0734; 0.1218]; 0.0542 [0.0333; 0.0739] |
| Voraktion | 0.0266 [0.0216; 0.0310]; 0.0152 [0.0127; 0.0178] |
| Profilkennzahlen | 0.0148 [0.0107; 0.0191]; 0.0061 [0.0040; 0.0085] |
| Gegnerzahl | 0.0137 [0.0108; 0.0171]; 0.0179 [0.0140; 0.0230] |
| facing | 0.0123 [0.0106; 0.0141]; 0.0118 [0.0095; 0.0144] |
| Board | 0.0039 [0.0019; 0.0060]; 0.0003 [-0.0003; 0.0009] |
| Straße | 0.0017 [0.0006; 0.0030]; -0.0001 [-0.0003; 0.0001] |
| Position | 0.0014 [0.0007; 0.0022]; 0.0014 [0.0005; 0.0021] |
| Limper | 0.0001 [0.0000; 0.0002]; 0.0001 [0.0000; 0.0003] |
| Stack | 0.0000 [-0.0001; 0.0002]; 0.0001 [-0.0000; 0.0002] |
| canCheck/canRaise | 0.0000 [0.0000; 0.0000]; 0.0000 [0.0000; 0.0000] |
| Handzahl | -0.0004 [-0.0010; 0.0002]; -0.0004 [-0.0009; -0.0000] |
| PFA/IP | -0.0005 [-0.0022; 0.0010]; -0.0002 [-0.0005; 0.0000] |
<!-- /T:wichtigkeitGruppe -->

**Ergebnis.** `gbm-v6` hängt vor allem von der **Situationshistorie** des Gegners ab (frühere
Aktionen in genau dieser Situation, gesamt und vergessen): gruppenweise je 0,077–0,101 nats auf allen drei Gruppen, für P(fold)
0,046–0,071. Danach folgen eigene Voraktion in der Hand (0,027–0,032), Profilkennzahlen (0,014–0,026), Gegnerzahl und `facing`
(je 0,011–0,014); Stack, Handzahl, Limper, Position, PFA/IP und `canCheck/canRaise` (innerhalb gleicher Maske konstant) tragen
praktisch nichts bei (≤ 0,0022). Für P(fold)
ist die Gegnerzahl wichtiger als die Profilkennzahlen (0,0168 gegen 0,0052 auf `testNew`). Die fünf wichtigsten Einzelmerkmale auf
`testNew` sind `sitRecent:ln p(call)` (0,0728 [0,0512; 0,0937]), `sit:ln p(call)` (0,0379), `sit:ln p(fold)` (0,0154),
`sit:ln p(raise)` (0,0153) und `prev=raise` (0,0090); für P(fold) an Stelle 5 die Gegnerzahl `nOpp/8` (0,0095). Weil gesamte und
vergessene Historie stark korrelieren, unterschätzt die Einzelpermutation ihre gemeinsame Bedeutung. Die logistische Regression stützt
sich noch stärker auf die gesamte Situationshistorie (0,1598), das Netz deutlich weniger (0,0488 bzw. 0,0167) und stärker auf `facing`,
Voraktion und Profilkennzahlen (je ≈ 0,05) – das erklärt, warum das Netz beim Fehlen der Situationszähler am wenigsten verliert
(Abschnitt 6), insgesamt aber schlechter ist. Die Wichtigkeit ist über die Gruppen stabil (dieselben fünf wichtigsten Gruppen in derselben
Reihenfolge bis auf Gleichstände auf `testKnown`, `testNew`, `fresh04`).

## 6. Verhalten bei unvollständigen Daten

### Wenige Hände je Gegner (natürliche Erfahrung)

<!-- T:erfahrung -->
Log Loss nach Zahl früherer Hände des Gegners zum Entscheidungszeitpunkt (natürliche Daten); P(fold) vorhergesagt/beobachtet von gbm-v6.

**testKnown**

| frühere Hände | Zeilen | LL fallback | LL bayes-v1 | LL logreg-v3 | LL gbm-v6 | LL mlp-v7 | LL ensemble-v8@0.2 | P(fold) gbm-v6 vorh./beob. |
|---|---|---|---|---|---|---|---|---|
| 0 | 32 | 0.7426 | 0.7473 | 0.6755 | 0.6499 | 0.6678 | 0.6543 | 67.4 % / 59.1 % |
| 1–9 | 279 | 0.8190 | 0.8143 | 0.7865 | 0.7970 | 0.7958 | 0.7901 | 61.8 % / 57.1 % |
| 10–24 | 422 | 0.7039 | 0.7052 | 0.6620 | 0.6573 | 0.6599 | 0.6457 | 63.9 % / 65.7 % |
| 25–49 | 714 | 0.6691 | 0.6711 | 0.6346 | 0.6292 | 0.6296 | 0.6182 | 62.9 % / 64.6 % |
| 50–99 | 1481 | 0.6979 | 0.6968 | 0.6562 | 0.6502 | 0.6487 | 0.6489 | 63.0 % / 62.2 % |
| 100–199 | 3095 | 0.6843 | 0.6847 | 0.6466 | 0.6405 | 0.6436 | 0.6385 | 61.0 % / 59.4 % |
| 200–399 | 6064 | 0.6551 | 0.6554 | 0.6270 | 0.6207 | 0.6277 | 0.6202 | 61.2 % / 61.8 % |
| ≥400 | 11597 | 0.6483 | 0.6478 | 0.6201 | 0.6163 | 0.6226 | 0.6135 | 62.8 % / 62.5 % |

**testNew**

| frühere Hände | Zeilen | LL fallback | LL bayes-v1 | LL logreg-v3 | LL gbm-v6 | LL mlp-v7 | LL ensemble-v8@0.2 | P(fold) gbm-v6 vorh./beob. |
|---|---|---|---|---|---|---|---|---|
| 0 | 45 | 0.7472 | 0.7450 | 0.7955 | 0.7900 | 0.7839 | 0.7876 | 62.9 % / 60.6 % |
| 1–9 | 415 | 0.7100 | 0.7124 | 0.6491 | 0.6476 | 0.6367 | 0.6491 | 63.0 % / 61.2 % |
| 10–24 | 697 | 0.7490 | 0.7426 | 0.7003 | 0.7110 | 0.7076 | 0.7035 | 60.2 % / 55.9 % |
| 25–49 | 1075 | 0.7135 | 0.7141 | 0.6818 | 0.6787 | 0.6819 | 0.6757 | 63.3 % / 62.9 % |
| 50–99 | 2185 | 0.6907 | 0.6902 | 0.6728 | 0.6632 | 0.6862 | 0.6667 | 61.4 % / 59.8 % |
| 100–199 | 4417 | 0.6949 | 0.6913 | 0.6719 | 0.6671 | 0.6797 | 0.6689 | 62.2 % / 60.5 % |
| 200–399 | 8821 | 0.6938 | 0.6933 | 0.6745 | 0.6717 | 0.6844 | 0.6693 | 61.1 % / 59.6 % |
| ≥400 | 32868 | 0.6617 | 0.6613 | 0.6493 | 0.6505 | 0.6638 | 0.6465 | 61.8 % / 60.6 % |

**fresh04**

| frühere Hände | Zeilen | LL fallback | LL bayes-v1 | LL logreg-v3 | LL gbm-v6 | LL mlp-v7 | LL ensemble-v8@0.2 | P(fold) gbm-v6 vorh./beob. |
|---|---|---|---|---|---|---|---|---|
| 0 | 63 | 0.7991 | 0.8041 | 0.8254 | 0.8082 | 0.8091 | 0.7846 | 66.3 % / 53.8 % |
| 1–9 | 484 | 0.7330 | 0.7352 | 0.6968 | 0.7079 | 0.6847 | 0.7029 | 61.7 % / 61.8 % |
| 10–24 | 746 | 0.7380 | 0.7339 | 0.7150 | 0.7047 | 0.7114 | 0.7090 | 63.5 % / 62.3 % |
| 25–49 | 1329 | 0.7158 | 0.7135 | 0.6896 | 0.6836 | 0.6967 | 0.6799 | 61.6 % / 58.7 % |
| 50–99 | 2586 | 0.6791 | 0.6799 | 0.6559 | 0.6520 | 0.6741 | 0.6483 | 61.2 % / 60.0 % |
| 100–199 | 5115 | 0.6729 | 0.6730 | 0.6546 | 0.6509 | 0.6714 | 0.6505 | 61.4 % / 60.2 % |
| 200–399 | 10509 | 0.6760 | 0.6750 | 0.6610 | 0.6576 | 0.6751 | 0.6552 | 60.5 % / 58.7 % |
| ≥400 | 31910 | 0.6673 | 0.6665 | 0.6552 | 0.6554 | 0.6700 | 0.6502 | 60.3 % / 58.5 % |
<!-- /T:erfahrung -->

### Profil nach k Händen eingefroren (gleiche Entscheidungen)

`FrozenRowBuilder` schreibt das Profil eines Gegners nach k eigenen Händen nicht mehr fort; die Zeilen stimmen 1:1 mit den gewöhnlichen
überein (im Lauf geprüft; Test V4-ML2 prüft zusätzlich: eingefrorenes Profil = Profil aus genau den ersten k Händen, keine Leckage).

<!-- T:eingefroren -->
Gleiche Entscheidungen (Gegner mit ≥ 200 früheren Händen), Profil nach k eigenen Händen eingefroren („wenige Hände je Gegner“); k = 0 entspricht einem unbekannten Gegner. LL gesamt; für gbm-v6 zu P(fold): ECE, mittlere Vorhersage gegen Beobachtung, mittlere absolute Abweichung zur Vorhersage mit vollständigem Profil, Anteil extremer Vorhersagen (< 0,02 oder > 0,98).

**testKnown** (17661 Entscheidungen)

| k | LL fallback | LL bayes-v1 | LL logreg-v3 | LL gbm-v6 | LL mlp-v7 | LL ensemble-v8@0.2 | gbm-v6: ECE(fold), vorh./beob., |Δ| zu voll, extrem |
|---|---|---|---|---|---|---|---|
| 0 | 0.7289 | 0.7289 | 0.6958 | 0.6989 | 0.7058 | 0.6934 | 0.024, 63.0 % / 62.2 %, 0.107, 0.00 % |
| 10 | 0.7190 | 0.7194 | 0.6727 | 0.6756 | 0.6720 | 0.6702 | 0.021, 61.8 % / 62.2 %, 0.088, 0.00 % |
| 50 | 0.6873 | 0.6871 | 0.6455 | 0.6382 | 0.6412 | 0.6392 | 0.020, 63.8 % / 62.2 %, 0.061, 0.00 % |
| 200 | 0.6575 | 0.6574 | 0.6247 | 0.6212 | 0.6252 | 0.6174 | 0.011, 62.3 % / 62.2 %, 0.031, 0.00 % |
| voll | 0.6506 | 0.6504 | 0.6225 | 0.6178 | 0.6243 | 0.6158 | 0.009, 62.3 % / 62.2 %, 0.000, 0.00 % |

gbm-v6 gegen Rückfall bei k = 0: ΔLL -0.0300 [-0.0360; -0.0235] (18/18 Spieler besser).

**testNew** (41689 Entscheidungen)

| k | LL fallback | LL bayes-v1 | LL logreg-v3 | LL gbm-v6 | LL mlp-v7 | LL ensemble-v8@0.2 | gbm-v6: ECE(fold), vorh./beob., |Δ| zu voll, extrem |
|---|---|---|---|---|---|---|---|
| 0 | 0.7714 | 0.7696 | 0.7450 | 0.7539 | 0.7518 | 0.7479 | 0.057, 62.7 % / 60.3 %, 0.113, 0.00 % |
| 10 | 0.7381 | 0.7376 | 0.7039 | 0.7188 | 0.7121 | 0.7102 | 0.061, 62.9 % / 60.3 %, 0.095, 0.00 % |
| 50 | 0.7062 | 0.7057 | 0.6826 | 0.6776 | 0.6939 | 0.6795 | 0.024, 62.4 % / 60.3 %, 0.055, 0.00 % |
| 200 | 0.6801 | 0.6796 | 0.6608 | 0.6598 | 0.6725 | 0.6581 | 0.021, 62.3 % / 60.3 %, 0.034, 0.00 % |
| voll | 0.6685 | 0.6681 | 0.6546 | 0.6550 | 0.6682 | 0.6513 | 0.014, 61.7 % / 60.3 %, 0.000, 0.00 % |

gbm-v6 gegen Rückfall bei k = 0: ΔLL -0.0175 [-0.0271; -0.0085] (24/26 Spieler besser).
<!-- /T:eingefroren -->

### Gezielt fehlende Profilteile

`maskFeatures` ist bitgleich zu `featurize` mit dem entsprechenden Profil (Test V4-ML1).

<!-- T:maskiert -->
Gezielt fehlende Profilteile: noStats = Kennzahlen fehlen (Situationszähler vorhanden), noSit = Situationszähler fehlen (wie ein Profil aus src/memory/profile.js), empty = kein Profil. LL auf allen Zeilen / auf Zeilen mit ≥ 200 früheren Händen; P(fold) vorhergesagt/beobachtet auf diesen Zeilen.

**testKnown**

| Profil | fallback: LL alle / ≥200 | bayes-v1: LL alle / ≥200 | logreg-v3: LL alle / ≥200 | gbm-v6: LL alle / ≥200 | mlp-v7: LL alle / ≥200 | ensemble-v8@0.2: LL alle / ≥200 | P(fold) gbm-v6 vorh./beob. (≥200) |
|---|---|---|---|---|---|---|---|
| vollständig | 0.6616 / 0.6506 | 0.6614 / 0.6504 | 0.6308 / 0.6225 | 0.6260 / 0.6178 | 0.6312 / 0.6243 | 0.6236 / 0.6158 | 62.3 % / 62.2 % |
| noStats | 0.6616 / 0.6506 | 0.6614 / 0.6504 | 0.6465 / 0.6383 | 0.6404 / 0.6314 | 0.6612 / 0.6540 | 0.6424 / 0.6348 | 65.0 % / 62.2 % |
| noSit | 0.7327 / 0.7289 | 0.7327 / 0.7289 | 0.6767 / 0.6733 | 0.6649 / 0.6598 | 0.6466 / 0.6411 | 0.6572 / 0.6516 | 62.6 % / 62.2 % |
| empty | 0.7327 / 0.7289 | 0.7327 / 0.7289 | 0.7000 / 0.6958 | 0.7022 / 0.6989 | 0.7099 / 0.7058 | 0.6972 / 0.6934 | 63.0 % / 62.2 % |

**testNew**

| Profil | fallback: LL alle / ≥200 | bayes-v1: LL alle / ≥200 | logreg-v3: LL alle / ≥200 | gbm-v6: LL alle / ≥200 | mlp-v7: LL alle / ≥200 | ensemble-v8@0.2: LL alle / ≥200 | P(fold) gbm-v6 vorh./beob. (≥200) |
|---|---|---|---|---|---|---|---|
| vollständig | 0.6742 / 0.6685 | 0.6735 / 0.6681 | 0.6582 / 0.6546 | 0.6577 / 0.6550 | 0.6707 / 0.6682 | 0.6549 / 0.6513 | 61.7 % / 60.3 % |
| noStats | 0.6742 / 0.6685 | 0.6735 / 0.6681 | 0.6681 / 0.6644 | 0.6622 / 0.6583 | 0.6913 / 0.6887 | 0.6677 / 0.6643 | 63.1 % / 60.3 % |
| noSit | 0.7728 / 0.7714 | 0.7706 / 0.7696 | 0.7369 / 0.7387 | 0.7316 / 0.7306 | 0.7103 / 0.7108 | 0.7160 / 0.7146 | 62.5 % / 60.3 % |
| empty | 0.7728 / 0.7714 | 0.7706 / 0.7696 | 0.7459 / 0.7450 | 0.7547 / 0.7539 | 0.7523 / 0.7518 | 0.7487 / 0.7479 | 62.7 % / 60.3 % |

**fresh04**

| Profil | fallback: LL alle / ≥200 | bayes-v1: LL alle / ≥200 | logreg-v3: LL alle / ≥200 | gbm-v6: LL alle / ≥200 | mlp-v7: LL alle / ≥200 | ensemble-v8@0.2: LL alle / ≥200 | P(fold) gbm-v6 vorh./beob. (≥200) |
|---|---|---|---|---|---|---|---|
| vollständig | 0.6731 / 0.6694 | 0.6724 / 0.6686 | 0.6586 / 0.6567 | 0.6573 / 0.6559 | 0.6729 / 0.6712 | 0.6534 / 0.6515 | 60.3 % / 58.5 % |
| noStats | 0.6731 / 0.6694 | 0.6724 / 0.6686 | 0.6695 / 0.6674 | 0.6612 / 0.6585 | 0.6912 / 0.6895 | 0.6675 / 0.6654 | 61.8 % / 58.5 % |
| noSit | 0.7730 / 0.7728 | 0.7704 / 0.7701 | 0.7356 / 0.7369 | 0.7309 / 0.7300 | 0.7127 / 0.7123 | 0.7141 / 0.7131 | 61.7 % / 58.5 % |
| empty | 0.7730 / 0.7728 | 0.7704 / 0.7701 | 0.7455 / 0.7455 | 0.7533 / 0.7526 | 0.7518 / 0.7518 | 0.7474 / 0.7472 | 61.8 % / 58.5 % |
<!-- /T:maskiert -->

### Beschädigte Profile über die Vorhersage-API (Rückfallverhalten)

<!-- T:proben -->
Vorhersage-API (createPredictor mit dem jeweiligen Modell) auf 2000 Entscheidungen aus testKnown mit absichtlich unvollständigen oder beschädigten Profilen. „gültig“ = endlich, ≥ 0, Summe 1; „Rückfall“ = Aufrufe, in denen der Predictor die Modellausgabe verwarf (Bayes-Rückfall oder, wenn auch dieser scheitert, Gleichverteilung); „gleichverteilt“ = Ausgabe gleichverteilt über die legalen Aktionen; |Δ| = mittlere/maximale absolute Abweichung von P(fold) gegenüber einem Referenzprofil, in dem der beschädigte Wert fehlt.

| Probe | gbm-v6: gültig, Rückfall, |Δ| mittel/max | logreg-v3: gültig, Rückfall, |Δ| mittel/max | mlp-v7: gültig, Rückfall, |Δ| mittel/max | ensemble-v8@0.2: gültig, Rückfall, |Δ| mittel/max | fallback: gültig, Rückfall, |Δ| mittel/max |
|---|---|---|---|---|---|
| kein Profil (null) | 2000/2000, 0, 0.000/0.000 | 2000/2000, 0, 0.000/0.000 | 2000/2000, 0, 0.000/0.000 | 2000/2000, 0, 0.000/0.000 | 2000/2000, 0, 0.000/0.000 |
| Gedächtnisprofil (ohne Situationszähler) | 2000/2000, 0, 0.000/0.000 | 2000/2000, 0, 0.000/0.000 | 2000/2000, 0, 0.000/0.000 | 2000/2000, 0, 0.000/0.000 | 2000/2000, 0, 0.000/0.000 |
| leeres Objekt {} | 2000/2000, 0, 0.000/0.000 | 2000/2000, 0, 0.000/0.000 | 2000/2000, 0, 0.000/0.000 | 2000/2000, 0, 0.000/0.000 | 2000/2000, 0, 0.000/0.000 |
| Kennzahlen vpip/pfr NaN | 2000/2000, 0, 0.014/0.106 | 2000/2000, 0 (gleichverteilt 2000), 0.332/0.636 | 2000/2000, 0, 0.291/0.625 | 2000/2000, 0, 0.165/0.318 | 2000/2000, 0, 0.000/0.000 |
| Kennzahl negativ (vpip = [−5, 10]) | 2000/2000, 0, 0.026/0.131 | 2000/2000, 0, 0.058/0.136 | 2000/2000, 0, 0.175/0.430 | 2000/2000, 0, 0.050/0.133 | 2000/2000, 0, 0.000/0.000 |
| Kennzahl x > n (vpip = [30, 10]) | 2000/2000, 0, 0.012/0.095 | 2000/2000, 0, 0.247/0.456 | 2000/2000, 0, 0.227/0.525 | 2000/2000, 0, 0.138/0.246 | 2000/2000, 0, 0.000/0.000 |
| Handzahl NaN | 2000/2000, 0, 0.011/0.051 | 2000/2000, 0 (gleichverteilt 2000), 0.348/0.637 | 2000/2000, 0, 0.273/0.633 | 2000/2000, 0, 0.152/0.311 | 2000/2000, 0, 0.000/0.000 |
| Handzahl unendlich | 2000/2000, 0, 0.011/0.040 | 2000/2000, 0 (gleichverteilt 2000), 0.331/0.637 | 2000/2000, 0 (gleichverteilt 2000), 0.303/0.648 | 2000/2000, 0, 0.163/0.318 | 2000/2000, 0, 0.000/0.000 |
| Situationszähler NaN | 2000/2000, 0, 0.083/0.323 | 2000/2000, 0 (gleichverteilt 1963), 0.296/0.624 | 2000/2000, 0, 0.301/0.635 | 2000/2000, 0, 0.225/0.415 | 2000/2000, 0 (gleichverteilt 1963), 0.331/0.443 |
| ML-Profil ohne sit/rec-Felder | 2000/2000, 2000 (gleichverteilt 2000), 0.343/0.609 | 2000/2000, 2000 (gleichverteilt 2000), 0.300/0.624 | 2000/2000, 2000 (gleichverteilt 2000), 0.320/0.655 | 2000/2000, 2000 (gleichverteilt 2000), 0.357/0.631 | 2000/2000, 2000 (gleichverteilt 2000), 0.335/0.443 |
<!-- /T:proben -->

**Wenige Hände:** Ohne Profil (k = 0) ist `gbm-v6` noch besser als der Rückfall (ΔLL −0,0300
[−0,0360; −0,0235] auf `testKnown`, −0,0175 [−0,0271; −0,0085] auf `testNew`), weil die Situationsmerkmale allein Information tragen.
Bei sehr kurzen Profilen ist `gbm-v6` aber auf `testNew` das schwächste gelernte Modell (k = 0: 0,7539 gegen `logreg-v3` 0,7450 und
`ensemble-v8@0.2` 0,7479; k = 10: 0,7188 gegen 0,7039 bzw. 0,7102); ab k = 50 ist es wieder unter den besten. Die Kalibrierung von
P(fold) leidet bei kurzen Profilen auf `testNew` deutlich (ECE 0,057 bei k = 0 und 0,061 bei k = 10 gegen 0,014 mit vollständigem
Profil), die mittlere Abweichung zur Vorhersage mit vollständigem Profil beträgt 0,113 (k = 0). Extreme Vorhersagen (< 0,02 oder > 0,98)
kommen auf keiner Stufe vor; die Vorhersagen bleiben plausibel, die mittlere Fold-Rate wird auf `testNew` auf allen Stufen um 1,4–2,6 Prozentpunkte überschätzt.

**Fehlende Profilteile:** Die Situationszähler tragen den größten Teil der Information. Fehlen sie (Profil im Format von
`src/memory/profile.js`), steigt der Log Loss von `gbm-v6` auf `testNew` von 0,6577 auf 0,7316 – das Netz (0,7103) und
`ensemble-v8@0.2` (0,7160) verlieren weniger. Fehlende Kennzahlen kosten `gbm-v6` wenig (0,6622), das Netz viel (0,6913). Für die
Strategie heißt das: Die Brücke muss ML-Profile mit Situationszählern übergeben (`createMlFold` tut das über `updateMLProfile`); ein
Gedächtnisprofil ist ein schlechter Ersatz.

**Beschädigte Profile:** Fehlende Profile, Gedächtnisprofile und leere Objekte behandelt die Vorhersage-API wie vorgesehen. Nicht
endliche oder unmögliche Werte (NaN, ±∞, negative Zähler, x > n) werden dagegen **nicht erkannt**: Die Ausgaben bleiben formal gültig
(Summe 1), der Predictor meldet keinen Rückfall, aber die Werte sind verfälscht – `logreg-v3` liefert bei NaN die Gleichverteilung,
`mlp-v7` weicht bei P(fold) im Mittel um 0,18–0,30 ab, `ensemble-v8@0.2` um 0,05–0,23, `gbm-v6` (Baumvergleiche) nur um 0,011–0,026,
bei NaN-Situationszählern aber um 0,083. Fehlen im ML-Profil die Felder `sit`/`rec`, scheitert `featurize` mit einer Ausnahme, auch der
Bayes-Rückfall scheitert, und der Predictor gibt in allen 2.000 Aufrufen die Gleichverteilung zurück (gezählt in `stats.errors`).

## 7. Neuronales Netz

<!-- T:mlp -->
Neuronales Netz mlp-v7 gegen die übrigen Modelle: ΔLL = mlp − Modell [95 %] (positiv = Netz schlechter); in Klammern Spieler, bei denen das Netz besser ist.

| Modell | testKnown | testUnseen | testNew | fresh04 |
|---|---|---|---|---|
| bayes-v1 | -0.0302 [-0.0354; -0.0249] (17/18) | 0.0136 [-0.0029; 0.0303] (14/24) | -0.0029 [-0.0181; 0.0144] (17/26) | 0.0005 [-0.0134; 0.0139] (18/30) |
| sequence-v2 | -0.0105 [-0.0137; -0.0076] (18/18) | 0.0197 [0.0063; 0.0338] (6/24) | 0.0095 [-0.0034; 0.0238] (16/26) | 0.0110 [-0.0004; 0.0219] (16/30) |
| logreg-v3 | 0.0004 [-0.0037; 0.0044] (7/18) | 0.0212 [0.0139; 0.0285] (3/24) | 0.0124 [0.0042; 0.0216] (8/26) | 0.0143 [0.0073; 0.0207] (6/30) |
| tree-v4 | -0.0108 [-0.0158; -0.0055] (14/18) | -0.0215 [-0.0276; -0.0154] (23/24) | -0.0080 [-0.0176; 0.0045] (20/26) | -0.0069 [-0.0151; 0.0010] (21/30) |
| gbm-v6 | 0.0053 [0.0015; 0.0090] (6/18) | 0.0206 [0.0135; 0.0283] (0/24) | 0.0129 [0.0064; 0.0213] (5/26) | 0.0156 [0.0104; 0.0208] (3/30) |
| ensemble-v8@0.2 | 0.0077 [0.0047; 0.0104] (2/18) | 0.0192 [0.0140; 0.0248] (1/24) | 0.0158 [0.0084; 0.0251] (4/26) | 0.0195 [0.0135; 0.0256] (1/30) |
<!-- /T:mlp -->

Das neuronale Netz `mlp-v7` ist auf allen vier Gruppen schlechter als `gbm-v6` (+0,0053 bis +0,0206, alle Intervalle
über 0) und als `ensemble-v8@0.2`, auf den neuen Gruppen auch schlechter als `logreg-v3` (+0,0124 bzw. +0,0143) und nicht besser als das
Bayes-Modell; bei P(fold) unterschätzt es auf bekannten Typen die Fold-Rate (−3,1 [−4,0; −2,1] Prozentpunkte, ECE 0,0352). Es ist nur
robuster, wenn die Situationszähler fehlen (Abschnitt 6). Das bestätigt 0.3.0: Ein Netz bringt für diese Aufgabe keinen Vorteil; weitere
Netzvarianten sind ohne neue Merkmale oder andere Daten nicht begründet (kein Selbstzweck).

## 8. Leckage

Merkmale entstehen ausschließlich über `featurize` aus öffentlichen Informationen vor der Entscheidung und dem Profil aus früheren
Händen (Profil erst nach jeder Hand fortgeschrieben). Die bestehenden Leckagetests F2 (spätere Hände, Oracle) und F2b (laufende Hand,
Mutationsprobe) laufen in `npm test`; neu: V4-ML2 für eingefrorene Profile, V4-ML1 für maskierte Profile.

## 9. Fazit Prognosequalität

1. **gbm-v6 gegen ensemble-v8@0.2 (nur Prognose):** Im primären Maß, dem Log Loss der ganzen Aktionsverteilung, ist das Ensemble
   aus 0.2.0 auf `testKnown`, `testNew` und `fresh04` nachweisbar, aber klein besser (0,0024–0,0039 nats, etwa 0,4–0,6 % des Log
   Loss; Bootstrap-Bester in 96–99 % der Wiederholungen), auf `testUnseen` nicht unterscheidbar. Für **P(fold)** sind beide auf den
   unabhängigsten Gruppen `testNew` und `fresh04` in der Trennschärfe nicht unterscheidbar. Das Ensemble überschätzt dort die
   Fold-Rate (+2,1 Prozentpunkte, Intervall über 0), `gbm-v6` um +1,4/+1,7 (Intervall enthält 0); **im gepaarten Vergleich ist der
   Unterschied der Kalibrierung aber nicht nachweisbar** (ensemble − gbm +0,73 [−0,08; 1,53] bzw. +0,40 [−0,32; 1,13] Prozentpunkte,
   Prüfbericht C, M-3). Auf `testUnseen` überschätzt dagegen `gbm-v6` signifikant (+0,8 [0,0; 1,5], ECE 0,0179), das Ensemble ist dort
   besser kalibriert (ECE 0,0054). Die ECE-Referenz „bei perfekter Kalibrierung“ zieht Zeilen unabhängig und ist daher zu eng
   (Zeilen eines Spielers hängen zusammen); ECE-Aussagen sind nur beschreibend. Kontext- und Familienanalysen sind explorativ
   (nicht für Mehrfachvergleiche korrigiert). Das Ensemble hat rund 25-mal so viele Parameter (182.427 gegen 7.157; Datei 2,3 MB
   gegen 87 KB). Die Entscheidung nach Übernahmeregel 3 steht in `docs/STRATEGIE_WIEDERAUFBAU_0.4.md` und Abschnitt 12.
2. **gbm-v6 gegen einfache Modelle:** Auf bekannten Typen klar besser als alle einfacheren Modelle. Auf neuen Familien verschwindet
   der Vorsprung gegenüber der logistischen Regression und dem Sequenzmodell (Intervalle enthalten 0); gegenüber Bayes-Modell und
   Rückfall bleiben 0,015–0,017 nats. Ausnahme ist die Familie `eq`, für die das Bayes-Modell besser ist.
3. **Kalibrierung von P(fold):** auf bekannten Typen innerhalb der Zufallsschwankung; auf neuen Familien Überschätzung preflop gegen
   Raises und 3-Bets (+3,8 bis +6,2 Prozentpunkte) und bei der Familie `eq` (≈ +10 Prozentpunkte). Der Populations-Prior ist im Mittel unverzerrt, aber
   weniger trennscharf. Eine Kalibrierung der ML-Fold-Schätzung je Kontext (wie `adaptiveMl` je Straße) sollte die Lage preflop gegen
   Raises berücksichtigen.
4. **Neuronales Netz:** kein Vorteil, auf allen Gruppen schlechter als `gbm-v6`; nicht weiterverfolgen ohne neue Merkmale oder Daten.
5. **Unvollständige Daten:** Ohne Profil weiterhin besser als der Rückfall; bei sehr kurzen Profilen (≤ 10 Hände) schwächer als
   logistische Regression und Ensemble und auf neuen Familien schlechter kalibriert. Situationszähler sind unverzichtbar. Beschädigte
   Profilwerte werden nicht erkannt (Abschnitt 10).

## 10. Grenzen und offene Punkte

- **Nicht ausgeführt (Rechenzeit; offen, nicht bestanden):** Stabilität über Trainings-Seeds und über die Auswahl der
  Trainingsspieler; Nachtraining von `gbm-v6` mit Prüfsummenvergleich; `forest-v5` und das Ensemble 0.3.0 (ohne Gewichte registriert);
  Gruppen `val`, `calib`, `testShift`. Die Seed-Option in `gbm.js`/`forest.js` ist vorbereitet; ohne Seed ist das Training bitgleich
  zum bisherigen Code (gegen den Stand vor der Änderung geprüft, Test V4-ML5), `models/gbm-v6.json` ist unverändert. Ersatzweise
  belegt die Übereinstimmung der Kennzahlen auf `testKnown`/`testUnseen` mit 0.3.0 (Test V4-ML8), dass Daten und Modelle unverändert
  sind.
- **Eingabeprüfung der Profile:** NaN, ±∞, negative Zähler und x > n werden von `featurize`/`createPredictor` nicht erkannt und
  verfälschen die Vorhersage still; fehlende Felder `sit`/`rec` führen zur Gleichverteilung. Vorschlag: nicht endliche oder unmögliche
  Werte in `asMLProfile` als fehlend behandeln und im Predictor zählen; fehlende Felder als leer behandeln (betrifft `src/ml`, nicht
  `gbm-v6`; vor einer Änderung mit dem Hauptagenten abstimmen, weil die Strategie den Predictor nutzt).
- **Abhängigkeit:** Bootstrap über Spieler; Abhängigkeiten zwischen Spielern desselben Tisches sind nicht modelliert. 18–30 Spieler je
  Gruppe, Familien mit 4–6 Spielern ⇒ breite Intervalle je Familie.
- **Datenbasis:** Entscheidungen synthetischer Gegner gegeneinander, nicht die Reaktionen auf Einsätze von PAI; die Einsatzgröße ist
  kein Merkmal (die Strategie skaliert P(fold) selbst). `fresh04` wurde jetzt einmal ausgewertet und ist für künftige Vergleiche nicht
  mehr unberührt; `testNew` war es schon vorher nicht.
- Alle Gegnerfamilien stammen aus dem eigenen Simulator und vom selben Entwickler; Ergebnisse gelten nicht für Menschen.

## 11. Reproduktion

```bash
# jeder Schritt einzeln im Vordergrund (Datensätze und Teilergebnisse im Zwischenspeicher, Standard <tmp>/pai-ml04-cache)
for s in sim-main sim-new sim-fresh sim-unseen eval frozen masked perm-feature perm-group-gbm perm-group-other; do
  echo 15 > /proc/self/autogroup; nice -n 15 node tools/ml/analysis-04.js --step $s
done
node tools/ml/analysis-04.js --step render --doc        # ⇒ tests/results/ml-v04/, Tabellen in diesem Bericht
node --test tests/unit/v04-ml.test.js                   # Tests V4-ML1 … V4-ML8
```

<!-- T:lauf -->
Zusammengeführt 2026-11-28T00:54:48.488Z, Node v22.23.5, 2 Kerne (Rechner mit parallelen Strategie-Simulationen; jeder Schritt mit nice 15 im Vordergrund; Laufzeiten unter Last). CPU gesamt 234 s, Wandzeit gesamt 5265 s; alle Schritte mit derselben Werkzeugfassung: ja; Prüfsummen gleich 0.3.0: config ja, criteria ja, features ja; `tools/ml/config.js` `85fee711725827da…`, `models/gbm-v6.json` `b872908a36fe2408…`; Register in allen Schritten unverändert: ja; aktiv: gbm-v6. Fehlende Schritte: keine.

| Schritt | Datum | CPU s | Wand s |
|---|---|---|---|
| sim-main | 2026-11-27T23:31:26.115Z | 10.2 | 412 |
| sim-new | 2026-11-27T23:39:39.367Z | 12.8 | 486 |
| sim-fresh | 2026-11-27T23:42:36.138Z | 3.7 | 166 |
| sim-unseen | 2026-11-27T23:44:53.421Z | 3.0 | 131 |
| eval | 2026-11-27T23:50:31.964Z | 28.3 | 327 |
| frozen | 2026-11-27T23:52:29.553Z | 18.3 | 111 |
| masked | 2026-11-28T00:15:12.637Z | 29.0 | 1359 |
| perm-feature | 2026-11-28T00:38:40.562Z | 45.3 | 1384 |
| perm-group-gbm | 2026-11-28T00:48:10.038Z | 46.5 | 505 |
| perm-group-other | 2026-11-28T00:54:39.172Z | 36.6 | 384 |

**Nicht ausgeführt (offen):**

- Trainings-Seeds (gbm, forest, mlp) und Bootstrap über Trainingsspieler: nicht ausgeführt (Rechenzeit unter Last); die Seed-Option in gbm.js/forest.js ist vorbereitet (Standard bitgleich, Test V4-ML5)
- forest-v5 und Ensemble 0.3.0 (in 0.3.0 ohne Gewichte registriert; Nachtraining braucht train/val/calib): nicht ausgewertet
- Nachtraining von gbm-v6 mit Prüfsummenvergleich: nicht ausgeführt
- Gruppen val, calib, testShift: nicht neu ausgewertet (Werte 0.3.0 in tests/results/ml-v03/compare.json)
<!-- /T:lauf -->

## 12. Strategischer Nutzen

Prognosegüte und Entscheidungsnutzen werden getrennt gemessen (L-57). Strategische Messungen (BB/100, gepaarte Differenz über 12
Tische × 2.000 Hände):

| Vergleich | dev03 | val04 |
|---|---|---|
| 0.2.0 mit `ensemble-v8@0.2` gegen ohne ML (Regel `v2`) | +39,8 [21,0; 58,5] | +19,1 [0,8; 37,4] |
| `gbm-v6` gegen `ensemble-v8@0.2` (sonst Strategie 0.2.0) | −4,0 [−17,9; 10,0] | −1,4 [−21,1; 18,2] |

ML bringt strategisch nachweisbar Nutzen gegenüber dem Rückfall ohne ML; zwischen den beiden Modellen ist strategisch kein Unterschied
messbar (kein Nachweis der Gleichwertigkeit). Nach Übernahmeregel 3 entscheidet dann die Prognosegüte: Im primären Maß ist
`ensemble-v8@0.2` auf den unabhängigen Gruppen nachweisbar besser, bei P(fold) nicht unterscheidbar; gewählt ist `ensemble-v8@0.2`
(Auslegung und Abweichungen siehe `STRATEGIE_WIEDERAUFBAU_0.4.md`).

**Prognose und strategische Nutzung messen verschiedene Größen (Prüfbericht C):** In der Strategie-Simulation ist die vorhergesagte
Wahrscheinlichkeit, dass alle Gegner folden, bei beiden Modellen rund 10 Prozentpunkte zu hoch (val04: `gbm-v6` 0,405 gegen beobachtet
0,296, `ensemble-v8@0.2` 0,403 gegen 0,300), während die Fold-Schätzung je Gegner im ML-Bericht nur um 1–2 Prozentpunkte abweicht.
Ursachen (offen): Abhängigkeit der Gegnerentscheidungen innerhalb einer Hand, Auswahl der Situationen, in denen die Engine setzt
(Selektionseffekt), und die Skalierung auf andere Einsatzgrößen in der Engine.
