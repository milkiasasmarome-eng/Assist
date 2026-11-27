# Ursachenanalyse der strategischen Rückschritte 0.3.0 (Arbeitspaket 2)

Stand 28.11.2026. Alle Läufe in der eigenen Spielgeld-Simulation gegen Programme des Simulators. Entwicklung auf `dev03` (12 Tische ×
2.000 Hände, 3 Besetzungen), Validierung auf `val04` (12 × 2.000, 6 neue Besetzungen); `test3`/`test4` nur für Regression.
Tabellen mit allen Zahlen: [STRATEGIE_ABLATION_0.4.tabellen.md](STRATEGIE_ABLATION_0.4.tabellen.md) (erzeugt von
`tools/strategy-ablation-04.js`); Rohdaten `tests/results/v04/abl-dev/`, `tests/results/v04/val/`.

## 1. Methode: kontrollierte Ablation mit nachgewiesen exakter Ausgangslage

Die Engine 0.4.0 enthält alle Unterschiede zwischen 0.2.1 und 0.3.0 als einzeln schaltbare Merkmale (`src/strategy/engine.js`:
`ties`, `preRoles`, `relevance`; dazu Re-Raise-Modell, Robustheitsregel, gezielte Muster, Kalibrator und ML-Modell als Eingaben;
Beschreibung `x:…` in `tools/variant-spec.js`). Vor jeder Ablation wurde geprüft, dass die Ausgangslagen exakt stimmen
(`tools/repro-04.js`, [Referenzsicherung](REFERENZEN_0.4.md)): `x:v021-ens8` reproduziert 0.2.0 und `x:v030-full` den Standard 0.3.0
**Hand für Hand**; alle zwölf gespeicherten Varianten von `test3`/`test4` werden mit dem heutigen Code identisch nachgerechnet.
Damit ist jede gemessene Differenz einer Ablation allein der geschalteten Komponente zuzuordnen (Duplicate-Seeds, gepaart je Tisch).

Vorgehen „vorwärts“: Ausgehend von 0.2.0 wird jeweils **eine** Komponente von 0.3.0 hinzugefügt. Das beantwortet zugleich die Frage
von Arbeitspaket 3, welche Komponente eine Übernahme in die 0.2.0-Basis rechtfertigt.

## 2. Ergebnisse (dev03, gepaart gegen 0.2.0 = 164,0 BB/100)

ERGEBNIS_TABELLE

## 3. Nachgewiesene Ursachen

NACHGEWIESEN

## 4. Plausible, nicht vollständig nachgewiesene Erklärungen

PLAUSIBEL

## 5. Warum eine genauere Prognose nicht zu besseren Entscheidungen führt

WARUM

## 6. Grenzen

- 12 Tische je Ablation: Intervalle von ±14–40 BB/100; nur große Effekte sind einzeln belastbar.
- Komponenten wurden einzeln zur 0.2.0-Basis hinzugefügt; Wechselwirkungen zwischen mehreren 0.3.0-Komponenten sind nur über den
  Gesamtvergleich (0.3.0 vollständig) und die Diagnose 0.3.0 (`tests/results/v03/diagnose/`) erfasst.
- Nur Simulator-Gegner; die Mechanismen gelten für dieses vereinfachte Modell, nicht allgemein.
