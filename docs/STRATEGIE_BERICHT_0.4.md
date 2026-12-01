# Strategie-Bericht 0.4.0 – Abschlusstest auf `test5`

Stand 28.11.2026. Präregistrierung: [STRATEGIE_VALIDIERUNG_0.4.md](STRATEGIE_VALIDIERUNG_0.4.md) (eingefroren vor dem ersten Lauf,
Code-Stand `1cb9464`, Dokument `808a728`). Auswertung ausschließlich mit `tools/strategy-compare-04.js` (Ergebnis:
`tests/results/v04/test5/ergebnis.json`). Alle Zahlen BB/100, gepaarte Differenz je Tisch mit 95-%-Intervall über Tische, in eckigen
Klammern dahinter über die 10 Besetzungen. Vereinfachtes Entscheidungsmodell (`method: "monte-carlo"`/`"model"`), keine GTO-Lösung;
nur Simulator-Gegner.

## 1. Ergebnis in Kürze

- **H1 (Nichtunterlegenheit gegenüber 0.2.0): belegt – entartet.** `pai-040` ist auf allen 100 Tischen (200.000 Hände) **Hand für Hand
  identisch** mit dem Original-Code 0.2.0 (`identicalHands: true`, Differenz 0, SD 0). H1L über Besetzungen ebenso. Das war vor dem
  Lauf ausdrücklich erwartet: Relevanz-Sicht und gezielte Muster lösten in `test5` keine abweichende Entscheidung aus.
- **H2 (validierter Rückfall ohne ML): belegt.** `pai-040-noml` − `tag` +49,4 [30,8; 68,0] (über Besetzungen [11,6; 87,2]),
  p = 1,3·10⁻⁶ (Holm-Stufe 0,025).
- **H3 (sekundär, Verbesserung gegenüber 0.3.0):** `pai-040` − `pai-030` +22,8 [5,7; 39,8], über Besetzungen nicht gesichert
  ([−3,2; 48,7]). Damit ist der Rückschritt von 0.3.0 auf einer dritten unberührten Gruppe bestätigt (`pai-030` − `pai-020` −22,8).
- **H0b (Zeit):** bestanden (p95 je Entscheidung ≤ 44 ms).
- **H0a (keine ungültige Entscheidung): NICHT bestanden.** `pai-040` und `pai-020` haben je **2 ungültige Entscheidungen** in
  295.659 (beide in derselben Hand, Tischblock 70–79): Die Stichprobenziehung fand keine mit den bekannten Karten verträgliche
  Kombination („Keine gültigen Stichproben (Ranges schließen sich aus)“, `src/strategy/engine.js`, `sample`); die Engine fiel dann auf
  Check/Fold zurück. Der Fehler besteht unverändert seit 0.2.0 (gleiche Hände, gleiche Stelle).
- **Freigabebedingung (H0a, H0b, H1, H1L, H2): nicht erfüllt** – allein wegen H0a. Nach der Präregistrierung gibt es daher **keine
  Freigabeempfehlung**.

## 2. Varianten

| Variante | Tische | BB/100 [95 %] | gegen `tag` | gegen `pai-020` |
|---|---|---|---|---|
| `tag` (Referenz-Bot) | 50 | 38,6 [25,1; 52,1] | – | −80,6 |
| `pai-010` | 20 | 42,5 [20,1; 64,8] | −0,8 [−7,4; 5,8] | −84,6 [−114,2; −54,9] |
| `pai-020` (0.2.0, Original-Code) | 100 | 119,0 [102,8; 135,2] | +80,6 [60,8; 100,4] [41,9; 119,3] | – |
| `pai-030` (Standard 0.3.0) | 50 | 96,5 [74,7; 118,2] | +57,9 [40,6; 75,2] [28,6; 87,1] | −22,8 [−39,8; −5,7] [−48,7; 3,2] |
| **`pai-040` (Standard 0.4.0)** | 100 | **119,0 [102,8; 135,2]** | +80,6 [60,8; 100,4] [41,9; 119,3] | **0 (Hand für Hand identisch)** |
| **`pai-040-noml` (Rückfall)** | 50 | 88,0 [63,1; 112,9] | **+49,4 [30,8; 68,0] [11,6; 87,2]** | −31,2 [−39,9; −22,6] |
| `pai-040-base` (beschreibend) | 20 | 81,1 [39,1; 123,2] | +37,8 [11,3; 64,4] | −45,9 [−60,0; −31,8] |
| `pai-040-adaptive` (beschreibend) | 20 | 148,2 [103,5; 192,9] | +104,9 [74,1; 135,7] | +21,1 [−13,4; 55,7] |

Weitere gepaarte Vergleiche: `pai-040` − `pai-040-noml` +31,2 [22,6; 39,9] (Nutzen der ML-Schätzung), `pai-040-noml` − `pai-040-base`
+14,4 [3,0; 25,8], `pai-040-noml` − `pai-030` −8,5 [−23,6; 6,7] (nicht unterscheidbar). Beschreibend, nicht entscheidungsrelevant:
`pai-040-adaptive` (ohne Robustheitsprüfung) liegt auf 20 Tischen nicht unterscheidbar über 0.2.0 – ein Hinweis für 0.5, kein Beleg
(20 Tische, nicht präregistriert als Hypothese, Robustheit gegen falsche Modellannahmen hier nicht geprüft).

## 3. Kalibrierung der Fold-Schätzung (beschreibend)

| Variante | vorhergesagt „alle folden“ | beobachtet | Brier |
|---|---|---|---|
| `pai-040` = `pai-020` | 0,427 | 0,346 | 0,223 |
| `pai-030` | 0,483 | 0,414 | 0,233 |
| `pai-040-noml` | 0,426 | 0,333 | 0,223 |

Die Fold-Wahrscheinlichkeit bleibt in allen Varianten um 7–9 Prozentpunkte zu hoch (ML-Bericht 0.4.0, Abschnitt 12: Prognose je Gegner
und Nutzung in der Engine messen verschiedene Größen). Offen für 0.5.

## 4. Bewertung

- 0.4.0 erreicht das strategische Ziel des Auftrags im Sinne der Nichtunterlegenheit: Es ist strategisch mit 0.2.0 identisch und
  übernimmt alle technischen Verbesserungen von 0.3.0 und 0.4.0 (Gedächtnis, Datenbank, Import, Statistik, Oberfläche, Modul B,
  Prüfungen). Eine **Verbesserung** gegenüber 0.2.0 ist damit **nicht** gezeigt und war nach den Übernahmeregeln nicht zu erwarten.
- Der Rückfall ohne ML ist validiert besser als der Referenz-Bot, aber deutlich schwächer als mit ML (−31,2).
- Die beiden ungültigen Entscheidungen sind ein seltener, aber harter Fehler (Rate 6,8·10⁻⁶ je Entscheidung). Eine Korrektur
  (Stichprobe bei unverträglichen Ranges mit gelockerter Range des betroffenen Gegners wiederholen statt abzubrechen, Regressionstest
  mit der protokollierten Lage) verändert die Engine und muss nach den Regeln **vor** einem neuen Abschlusstest auf Entwicklungsdaten
  geprüft werden; sie ist nicht Teil der eingefrorenen Version 0.4.0 und steht in [SPAETER.md](SPAETER.md).
- Diagnose (Analyse, keine Auswahl): Die Lage wurde in einer Kopie des eingefrorenen Codes mit Fehlerprotokoll nachgerechnet
  (Flop und Turn derselben Hand, `ts = 1767226770000`); `test5` wurde dafür nur gelesen.

## 5. Ablauf und Abweichungen

- 41 Tischblöcke zu 10 Tischen in einem eingefrorenen Arbeitsbaum, zwei Prozesse, 11:40–14:09 Uhr, keine Unterbrechung, kein Block
  wiederholt (`tests/results/v04/test5/queue.log`, `queue.sh`).
- Zusammenführung: `tools/merge-chunks-04.js` verlangte zunächst je Entscheidung eine Zeitmessung; ungültige Entscheidungen haben
  keine. Die Prüfung wurde auf „Zeiten = gültige Entscheidungen“ korrigiert (Werkzeugfehler, keine Datenänderung).
- Keine Zwischenauswertung; alle Hypothesen, Grenzen und Tischzahlen wie präregistriert.
