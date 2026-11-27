# Strategie-Bericht 0.3.0 – Abschlusstest `test3` und Robustheitsstudie

Stand 27.11.2026. Kriterien, Pool und Auswertung wurden vor den Läufen festgelegt: [STRATEGIE_VALIDIERUNG_0.3.md](STRATEGIE_VALIDIERUNG_0.3.md)
(mit Nachtrag 1 vor den Läufen der korrigierten Varianten). Alle Zahlen in den Tabellen stammen aus den Ergebnisdateien und werden
von `tools/strategy-report-03.js` erzeugt: [STRATEGIE_BERICHT_0.3.tabellen.md](STRATEGIE_BERICHT_0.3.tabellen.md). Rohdaten:
`tests/results/v03/test3/` und `tests/results/v03/robstudy/`.

Alle Gegner sind Programme des eigenen Simulators. BB/100 sind Spielgeld-Werte in der Simulation; die Ergebnisse sagen nichts über
Spiel gegen Menschen oder starke Programme aus. Die Engine ist ein vereinfachtes Modell (Monte Carlo über modellierte Ranges,
`method` = monte-carlo bzw. model), keine GTO-Lösung.

## 1. Ergebnis in Kürze

- **Standard 0.3.0 nach den vorab festgelegten Regeln: `pai-ctx-ml`** (kontextabhängige Robustheitsregel `ctx`, ML-Fold-Schätzung an,
  kalibriert). Beide Übernahmeregeln waren über Tische **und** über Besetzungen erfüllt (K6, K8).
- **Harte Kriterien bestanden:** keine ungültige Entscheidung, kein unzulässiger Aktionsversuch, kein Chip-Fehler in rund 1,2 Mio.
  Entscheidungen (K1); Entscheidungszeit p95 höchstens 88 ms unter Volllast (K2, Grenze 2.000 ms).
- **Gegen den Referenz-Bot und 0.1.0 deutlich besser:** +64,7 BB/100 [46,8; 82,6] gegen `tag` (K3), positiv in 8 von 8 Besetzungen (K12);
  +74,9 [54,9; 94,9] gegen 0.1.0 (K10).
- **Gegen 0.2.0 schlechter:** −21,4 BB/100 [−37,8; −4,9], auch über Besetzungen [−41,9; −0,9] (K4). Das strategische Ziel von 0.3.0
  ist damit **nicht erreicht**; 0.3.0 spielt in der Simulation schwächer als der Standard 0.2.0.
- **Ohne ML ist 0.3.0 schwach:** `pai-robust` −14,6, `pai-ctx` +14,5, `pai-base` −93,0 BB/100; alle schlechter als `tag`. Ursache
  ist vor allem die stark überschätzte Fold-Wahrscheinlichkeit des Basismodells (vorhergesagt 0,495, beobachtet 0,288), die ohne
  übernommenen Kalibrator in die Entscheidungen eingeht (Abschnitt 6).
- **Robustheitsregel (Arbeitspaket 6) erfolgreich:** `ctx` ist besser als die Regel 0.2.0 (+29,1 [15,4; 42,9] ohne ML, +21,1 [10,8; 31,6]
  mit ML) und kostet gegenüber ungeprüfter Anpassung nichts Messbares (−8,7 [−21,8; 4,5]); die Regel 0.2.0 kostet −37,8 [−56,1; −19,5] (K7).
- **ML (Arbeitspaket 7) mit großem Nutzen:** +96,4 BB/100 [80,3; 112,5] (`ctx`) bzw. +104,4 (`v2`) gegenüber derselben Regel ohne ML.
- **Re-Raise-Modell (Arbeitspaket 5) gut kalibriert:** Re-Raise-Anteil vorhergesagt 0,105, beobachtet 0,110 (Standard). Die Fold-
  Vorhersage „alle folden“ bleibt **nicht kalibriert** (0,476 gegen 0,400; K9).

## 2. Durchführung

| | |
|---|---|
| Pool | `test3`: 8 Besetzungen, darunter die Familien `spr` und `mimic`, die in keiner Entwicklung, Kalibrierung oder im Training vorkamen |
| Umfang | 40 Tische × 2.500 Hände = 100.000 Hände je Variante, 9 Varianten (900.000 Hände); Duplicate-Seeds |
| Code | Engine `pai-g-0.3.0`, eingefrorener Stand `87f7cae` (Engine danach unverändert, geprüft mit `git diff 87f7cae -- src/ tools/strategy-eval-03.js tools/ml/`); `pai-020` aus `referenz/v0.2.0` (`8f64825`) |
| Ablauf | Je Variante ein Prozess (L-37), Warteschlange `tools/run-queue.sh`, 2 Kerne, Last ≈ 2–4 |
| Verworfen | Erster Lauf von `pai-robust-ml` mit der Engine vor der Prüfrunde (21 Tische, nicht ausgewertet, Protokoll `abgebrochen-vor-korrektur.log`, L-54) |
| Auswertung | `tools/strategy-compare-03.js` → `ergebnis.json`; primär t-Intervall über 40 Tische, für die Übernahmeregeln zusätzlich über 8 Besetzungen |

Die Duplicate-Seeds prüfen sich selbst: `tag`, `pai-010` und `pai-020` wurden vor der Prüfrunde gemessen und nicht wiederholt (Nachtrag 1);
ihre Gegner und Karten sind dieselben wie bei den neu gemessenen Varianten.

## 3. Ergebnisse

Vollständige Tabellen (Varianten, alle gepaarten Vergleiche mit Intervallen über Tische und Besetzungen, Werte je Besetzung):
[STRATEGIE_BERICHT_0.3.tabellen.md](STRATEGIE_BERICHT_0.3.tabellen.md). Auszug:

| Variante | BB/100 | 95-%-KI | „alle folden“ vorhergesagt / beobachtet |
|---|---|---|---|
| `tag` (Referenz-Bot) | 46,3 | [34,3; 58,2] | – |
| `pai-010` | 36,1 | [23,0; 49,1] | – |
| `pai-020` (Standard 0.2.0) | **132,3** | [109,6; 155,0] | 0,417 / 0,322 |
| `pai-base` | −93,0 | [−118,3; −67,7] | 0,495 / 0,288 |
| `pai-adaptive` | 23,2 | [4,8; 41,5] | 0,495 / 0,336 |
| `pai-robust` | −14,6 | [−30,6; 1,3] | 0,498 / 0,329 |
| `pai-ctx` | 14,5 | [−4,4; 33,5] | 0,499 / 0,338 |
| `pai-robust-ml` | 89,8 | [71,0; 108,5] | 0,493 / 0,373 |
| **`pai-ctx-ml` (Standard 0.3.0)** | **111,0** | [91,5; 130,3] | 0,476 / 0,400 |

## 4. Kriterien

| Nr. | Ergebnis | Bewertung |
|---|---|---|
| K1 | 0 ungültig / 0 unzulässig / 0 Chip-Fehler | ✅ bestanden (hart) |
| K2 | p95 6,7–88,5 ms | ✅ bestanden (hart) |
| K3 | Standard − `tag` +64,7 [46,8; 82,6] | besser |
| K4 | Standard − `pai-020` −21,4 [−37,8; −4,9] | **schlechter** |
| K5 | `pai-robust` − `pai-base` +78,3 [53,9; 102,7] | Anpassungsschicht nützlich |
| K6 | `pai-ctx` − `pai-robust` +29,1 [15,4; 42,9], Besetzungen [4,6; 53,6] | lohnt ⇒ Regel `ctx` |
| K7 | `ctx` − adaptiv −8,7 [−21,8; 4,5]; `v2` − adaptiv −37,8 [−56,1; −19,5] | `ctx` ohne messbare Kosten, `v2` kostet |
| K8 | `pai-ctx-ml` − `pai-ctx` +96,4 [80,3; 112,5], Besetzungen [68,7; 124,2] | lohnt ⇒ ML an |
| K9 | „alle folden“ 0,476 gegen 0,400 (Lücke 0,076), Brier 0,228, ECE 0,085; Re-Raise 0,105 gegen 0,110 | ❌ nicht kalibriert |
| K10 | Standard − `pai-010` +74,9 [54,9; 94,9] | besser |
| K11 | River-Fehlerrate Call/Fold 22,0–24,8 % (0.2.0: 23,0 %) | beschreibend, unverändert |
| K12 | 8/8 Besetzungen positiv, Intervall über Besetzungen [30,6; 98,8] | generalisiert gegen `tag` |

Auswahleffekt: Die Standardvariante wurde mit zwei Ja/Nein-Entscheidungen auf demselben Pool bestimmt; ihr Ergebnis ist deshalb leicht
optimistisch. Beide Entscheidungen fielen mit großem Abstand (untere Grenzen über Besetzungen 4,6 bzw. 68,7 BB/100).

## 5. Robustheitsstudie (Arbeitspaket 6, Pool `robstudy`)

ROBSTUDY_PLATZHALTER

## 6. Ursachenanalyse der Schwäche ohne ML (nachträglich, nur Entwicklungs- und Validierungsdaten)

Die folgenden Läufe wurden **nach** dem Ergebnis von `test3` geplant. Sie verwenden ausschließlich `dev03` (6 Tische × 2.000 Hände)
und `val03` (4 × 2.000) mit denselben Seeds wie die Kalibrierungsläufe der korrigierten Engine, ohne Fold-Kalibrator (`PAI_CAL=0`),
und vergleichen gepaart mit `pai-robust` der eingefrorenen Engine (`tests/results/v03/calib/dev03-robust`, `val03-robust`).
Die Ablationen liefen in einem getrennten Arbeitsbaum (Schalter `PAI_ABL`, nicht im Lieferstand); ihre Rohdaten liegen unter
`tests/results/v03/diagnose/`. `test3` wurde dafür nicht verwendet und wird für keine weitere Entscheidung herangezogen.

DIAGNOSE_PLATZHALTER

## 7. Folgerungen

FOLGERUNG_PLATZHALTER

## 8. Grenzen

- Nur Simulator-Gegner; die neuen Familien (`spr`, `mimic`) stammen vom selben Entwickler.
- 40 Tische ergeben Intervalle von ±15–20 BB/100; kleinere Unterschiede (z. B. zwischen den ML-Varianten je Besetzung) bleiben unsicher.
- Die Besetzungsintervalle haben nur 7 Freiheitsgrade.
- Zeitmessungen unter Volllast (zwei Läufe und Diagnosen parallel auf 2 Kernen).
- Ein Lauf mit 1.000.000 Händen je Variante wurde nicht ausgeführt (≈ 60 CPU-Stunden für 9 Varianten; Begründung in der
  Präregistrierung); die erreichten Intervalle reichen für alle Übernahmeentscheidungen und für K4.
