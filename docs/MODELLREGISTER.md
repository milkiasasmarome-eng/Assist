# Modellregister (Modul F)

Erzeugt von `tools/ml/registry-doc.js` aus `models/registry.json` (Stand 2026-11-27T11:18:14.287Z). Aktiv: **gbm-v6**. Verlauf aktiver Modelle: bayes-v1 → sequence-v2 → logreg-v3 → gbm-v6.

Log Loss je Datensatz (Abschlusslauf Modul F 0.3.0, Seed `ml-v03-1`): `bekannt` = neue Spieler der Trainingstypen, `unbekannt` = Strategien außerhalb des Trainings (0.2.0-Gruppe), `Wechsel` = Strategiewechsel, `calib` = Gruppe für die Temperatur-Kalibrierung, `neu` = **neue Gegnerfamilien** (nur berichtet, nie für Auswahl oder Kalibrierung genutzt).

| Version | Modell | Status | bekannt | unbekannt | Wechsel | calib | neu | Übernahmeprüfung (gegen) | Prüfsumme Gewichte |
|---|---|---|---|---|---|---|---|---|---|
| bayes-v1 | Bayes-Basismodell (Dirichlet je Situation und Spieler) | archived | 0.6614 | 0.6898 | 0.7146 | 0.6568 | 0.6720 | – (Basis) | 04a2a5d591f0 |
| sequence-v2 | Sequenzmodell (Markov 1. Ordnung, Back-off, Vergessen) | archived | 0.6417 | 0.6836 | 0.6852 | 0.6454 | 0.6596 | bestanden (bayes-v1) | 89dabbffee23 |
| logreg-v3 | Multinomiale logistische Regression (L2) | archived | 0.6308 | 0.6822 | 0.6669 | 0.6420 | 0.6567 | bestanden (sequence-v2) | 73efbb3f12c7 |
| tree-v4 | Entscheidungsbaum | candidate | 0.6420 | 0.7248 | 0.6986 | 0.6588 | 0.6758 | nicht bestanden (logreg-v3) | 59040ab89228 |
| forest-v5 | Random Forest | candidate | 0.6320 | 0.6879 | 0.6725 | 0.6458 | 0.6610 | nicht bestanden (logreg-v3) | keine Gewichte |
| gbm-v6 | Gradient Boosting (Softmax, kleine Bäume) | active | 0.6260 | 0.6828 | 0.6639 | 0.6423 | 0.6560 | bestanden (logreg-v3) | ff37568c6623 |
| mlp-v7 | Neuronales Netz (MLP, Adam) | candidate | 0.6312 | 0.7034 | 0.6748 | 0.6548 | 0.6695 | nicht bestanden (gbm-v6) | a6068fb80201 |
| ensemble-v8 | Ensemble (Mittel kalibrierter Modelle) | candidate | 0.6233 | 0.6810 | 0.6630 | 0.6387 | 0.6530 | nicht bestanden (gbm-v6) | keine Gewichte |

Nicht bestandene Prüfungen je Kandidat (vorab festgelegte Kriterien `tools/ml/criteria.js`, Kriterienversion 1):

- tree-v4 gegen logreg-v3: bekannte Typen: obere 95-%-Grenze ΔLL < 0: 0.0161 (Grenze 0); bekannte Typen: ΔLL ≤ −0,003: 0.0112 (Grenze -0.003); unbekannte Strategien: obere Grenze ΔLL < 0.03: 0.0501 (Grenze 0.03); Strategiewechsel: obere Grenze ΔLL < 0.03: 0.0413 (Grenze 0.03)
- forest-v5 gegen logreg-v3: bekannte Typen: obere 95-%-Grenze ΔLL < 0: 0.0036 (Grenze 0); bekannte Typen: ΔLL ≤ −0,003: 0.0012 (Grenze -0.003)
- mlp-v7 gegen gbm-v6: bekannte Typen: obere 95-%-Grenze ΔLL < 0: 0.0090 (Grenze 0); bekannte Typen: ΔLL ≤ −0,003: 0.0053 (Grenze -0.003)
- ensemble-v8 gegen gbm-v6: bekannte Typen: ΔLL ≤ −0,003: -0.0027 (Grenze -0.003)

Regeln: Ein Modell ersetzt das aktive nur, wenn es die vorab festgelegten Kriterien gegen das jeweils aktive Modell erfüllt; Rücksetzung über das Register (`ModelRegistry`, Verlauf `activeHistory`). Das System arbeitet ohne neuronales Netz und ohne trainiertes Modell (Bayes-Rückfall). Einzelheiten: `docs/module/F_Machine_Learning.md`, `tests/results/ml-v03/NEUE_GEGNER.md`.

## Verwendung in Strategie und Coach

Die Strategie-Engine nutzt das aktive Modell nur als Fold-Schätzung mit Unsicherheitsband innerhalb der Robustheitsregel; die Vorhersagen werden mit dem validierten Kalibrator `adaptiveMl` korrigiert (`docs/KALIBRIERUNG_BERICHT_0.3.md`). Ob die ML-Schätzung im Standard 0.3.0 bleibt, entscheidet das präregistrierte Kriterium K8 auf `test3` (`docs/STRATEGIE_VALIDIERUNG_0.3.md`, Ergebnis in `docs/STRATEGIE_BERICHT_0.3.md`).

## Stand 0.4.0: Produktmodell und doppelte Kennungen (Prüfbericht C, M-4)

- **Im Coach verwendet:** `ensemble-v8@0.2` – das Ensemble aus 0.2.0, unverändert im eigenen Register `models/ref-0.2.0/`
  (Prüfsumme `34a429ddef5b8723…`), ausgewählt über die Konfiguration `STANDARD.mlRegistry`/`mlChecksum` in `src/strategy/config.js`
  nach Übernahmeregel 3 (`docs/STRATEGIE_WIEDERAUFBAU_0.4.md`), nicht über `promote`.
- **Aktiv im Hauptregister `models/`:** weiterhin `gbm-v6` (unverändert; Rückkehroption). Der Coach verwendet es nur, wenn die
  Konfiguration darauf zeigt; sonst gilt es als „kompatibel, aber nicht konfiguriert“ und der Coach entscheidet mit dem Rückfall.
- **Doppelte Kennungen:** `ensemble-v8` bezeichnet im Register 0.3.0 ein anderes, ohne Gewichte registriertes Modell (nicht bestanden)
  als in 0.2.0; ebenso unterscheiden sich `gbm-v6` in 0.2.0 (`d9333603…`) und 0.3.0 (`b872908a…`). Eindeutig ist ein Modell nur über
  Register und Prüfsumme; deshalb prüfen Coach und Messwerkzeug beides (`mlMatches`). In Texten: `ensemble-v8@0.2`, `gbm-v6@0.3`.
- **Merkmalscode:** Beim Laden prüft das Register Spec-Format, Merkmalszahl, Eingangsgrößen und Baumindizes (`compatibilityIssues`);
  die Merkmalsreihenfolge sichert der Fingerabdruck in Test V4-C3.
