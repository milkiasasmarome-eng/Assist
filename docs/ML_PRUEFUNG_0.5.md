# ML-Prüfung 0.5.0 – Algorithmen, Gewichte, validierte Modelle

Stand 28.11.2026. Quelle: unabhängige Prüfung (lesender Prüfagent) gegen Code, Register und Berichte; Tests von mir erneut ausgeführt
(`npm run check`: alle ML-Tests bestanden, F8 gegen scikit-learn 1.9.1 erstmals in dieser Umgebung ausgeführt: Abweichung 7,2·10⁻⁸).

## Drei Ebenen getrennt

| Ebene | Inhalt | Nachweis |
|---|---|---|
| Implementierte Algorithmen | Bayes (Dirichlet), Markov-Sequenz, logistische Regression (L-BFGS), Entscheidungsbaum, Random Forest, Gradient Boosting, MLP, Ensemble, Temperatur-Kalibrierung, Verhaltensklassifikator (`src/ml/models/*`) | Unit-Tests F5–F14, V4-ML1–ML6 |
| Vorhandene Gewichte | Hauptregister `models/` (bayes-v1 … mlp-v7, gbm-v6 aktiv) und `models/ref-0.2.0/` (inkl. ensemble-v8); Register-Prüfsumme = SHA-256 des kanonischen JSON, **alle 15 Dateien stimmen** | Prüfagent, `ModelRegistry.verify()` |
| Validierte Modelle | vorab festgelegtes Kriterium (Log Loss, `tools/ml/criteria.js`): Hauptregister sequence-v2, logreg-v3, gbm-v6; Register 0.2.0 sequence, logreg, ensemble-v8. Strategischer Nutzen ML gegenüber ohne ML: test5 +31,2 [22,6; 39,9] BB/100 | MODELLREGISTER.md, STRATEGIE_BERICHT_0.4.md |

## Produktive Konfiguration (unverändert, Nachweis vorhanden)

- **Standard** `pai-040@pai-g-0.5.0`: `ensemble-v8@ref-0.2.0` (Prüfsumme 34a429dd…), über Register **und** Prüfsumme identifiziert (`mlMatches`).
- **Rückfall** `pai-040-noml@pai-g-0.5.0`: ohne ML; geprüft bei fehlender, beschädigter, falscher oder unpassender Modelldatei (V4-N2, V4-B3, V4-B5, V4-C3, E2E).
- Einschränkung (offen gelegt): Die Wahl Ensemble statt gbm-v6 beruhte auf einem **nachträglich** gewählten Prognosemaß; strategisch
  waren beide nicht unterscheidbar (−1,4 [−21,1; 18,2]). Neue Wahl nur mit vorab festgelegtem Maß über `promote` (SPAETER).

## Archiv / Forschung (nicht produktiv)

tree-v4, forest-v5, mlp-v7 (Kriterien nicht bestanden bzw. auf allen Gruppen schlechter); übrige Dateien in `ref-0.2.0` außer
`ensemble-v8.json`; beide `behavior-classifier.json` (ohne Registereintrag und Prüfsumme, im Produkt nicht geladen).
Die Dateien bleiben im Paket, weil die Rückkehrfunktion des Registers sie benötigt; geladen wird nur das konfigurierte Modell.

## Befunde für 0.5 (noch nicht behoben)

1. Kennungen bayes-v1 … mlp-v7 existieren in beiden Registern mit verschiedenem Inhalt; `ML_MODULE_VERSION` nie erhöht (`src/ml/registry.js:17`).
   Eindeutig sind Modelle nur über Register + Prüfsumme (so im Produkt umgesetzt).
2. `MODELLREGISTER.md` nennt teils Register-, teils Datei-Prüfsummen ohne Kennzeichnung.
3. `STRATEGIE_WIEDERAUFBAU_0.4.md` verweist auf `src/ml/criteria.js`; die Datei liegt unter `tools/ml/criteria.js`.
4. `tools/strategy-eval.js` (älteres Messwerkzeug, nicht Produktpfad) lädt das Hauptregister ohne Prüfsummenvergleich.
