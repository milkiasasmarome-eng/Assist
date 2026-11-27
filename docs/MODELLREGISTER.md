# Modellregister (Modul F)

Erzeugt aus `models/registry.json` am 2026-11-27. Aktiv: **ensemble-v8**. Verlauf aktiver Modelle: bayes-v1 → sequence-v2 → logreg-v3 → ensemble-v8.

| Version | Modell | Status | Log Loss bekannt | Log Loss unbekannte Strategien | Log Loss Strategiewechsel | Brier (bekannt) | ECE (bekannt) | Datensatz-Hash |
|---|---|---|---|---|---|---|---|---|
| bayes-v1 | Bayes-Basismodell (Dirichlet je Situation und Spieler) | archived | 0.6721 | 0.6931 | 0.7132 | 0.4175 | 0.0069 | ef40ef2e297e |
| sequence-v2 | Sequenzmodell (Markov 1. Ordnung, Back-off, Vergessen) | archived | 0.6521 | 0.6879 | 0.6651 | 0.4017 | 0.0100 | ef40ef2e297e |
| logreg-v3 | Multinomiale logistische Regression (L2) | archived | 0.6405 | 0.6939 | 0.6629 | 0.3940 | 0.0089 | ef40ef2e297e |
| tree-v4 | Entscheidungsbaum | candidate | 0.6507 | 0.7233 | 0.6867 | 0.3993 | 0.0122 | ef40ef2e297e |
| forest-v5 | Random Forest | candidate | 0.6399 | 0.6943 | 0.6691 | 0.3925 | 0.0081 | ef40ef2e297e |
| gbm-v6 | Gradient Boosting (Softmax, kleine Bäume) | candidate | 0.6379 | 0.6939 | 0.6609 | 0.3921 | 0.0099 | ef40ef2e297e |
| mlp-v7 | Neuronales Netz (MLP, Adam) | candidate | 0.6397 | 0.6998 | 0.6711 | 0.3935 | 0.0095 | ef40ef2e297e |
| ensemble-v8 | Ensemble (Mittel kalibrierter Modelle) | active | 0.6337 | 0.6890 | 0.6595 | 0.3893 | 0.0051 | ef40ef2e297e |

Regeln: Ein Modell ersetzt das aktive nur bei nachgewiesenem Gewinn auf unabhängigen Testdaten nach den vorab festgelegten Kriterien (`tools/ml/criteria.js`); Rücksetzung auf frühere Versionen über das Register (`ModelRegistry`, Verlauf `activeHistory`). Das System arbeitet ohne neuronales Netz und ohne trainiertes Modell (Bayes-Rückfall). Einzelheiten: `docs/module/F_Machine_Learning.md`, `tests/results/ml/REPORT.md`. Alle Daten synthetisch (Simulation), keine echten Spieler.

## Verwendung in Strategie und Coach

Die Strategie-Engine nutzt das aktive Modell nur als Fold-Schätzung mit einem Unsicherheitsband von mindestens ±0,10 innerhalb der Robustheitsregel. Im präregistrierten Lauf R2c (Pool `test2`, 100.000 Hände je Variante) war `pai-robust-ml` um +20,1 BB/100 [12,8; 27,4] besser als `pai-robust` (K6 erfüllt, [Strategie-Bericht](STRATEGIE_BERICHT.md)); seit 27.11.2026 ist die ML-Fold-Schätzung deshalb im Coach standardmäßig eingeschaltet und in „Machine Learning“ abschaltbar. Einschränkungen: in R1b/R1c nicht signifikant, Training und Test auf denselben Simulator-Grundtypen, Fold-Vorhersage nicht kalibriert (K8).
