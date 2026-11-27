# Strategische Bestätigung 0.3.1 – vorab festgelegte Kriterien (Präregistrierung)

Festgelegt am 27.11.2026 **nach** dem Abschlusstest `test3` von 0.3.0 und **vor** jedem Lauf auf dem neuen Pool `test4`.
Werkzeuge: `tools/strategy-eval-03.js` (eine Variante je Prozess), `tools/strategy-compare-03.js` (Auswertung, Abschnitt `test4`).
Die Kriterien werden nach den Läufen nicht geändert (L-18). Wird ein Fehler im Messwerkzeug gefunden, wird er behoben,
dokumentiert und alle Varianten werden neu gemessen.

## Anlass

Im Abschlusstest `test3` war der Standard 0.3.0 (`pai-ctx-ml`) schwächer als 0.2.0 (K4: −21,4 BB/100 [−37,8; −4,9]); die Varianten
ohne ML lagen unter dem Referenz-Bot. Die nachträgliche Ursachenanalyse ([Strategie-Bericht 0.3.0](STRATEGIE_BERICHT_0.3.md),
Abschnitt 6; nur `dev03`/`val03`) fand als stärksten Hebel die **nicht übernommenen Fold-Kalibratoren** `base` und `adaptive`:
Mit ihnen erreichte `pai-robust` auf `val03` +150,9 statt +15,0 BB/100 (gepaart +136,0 [102,0; 170,0], 4 Tische). Diese
Kalibratoren waren auf `dev03` angepasst und auf `val03` nach Log Loss besser, verfehlten aber die Übernahmeregel 0.3.0
(oberes Ende des Gegner-Cluster-Bootstrap mit nur 10 Gegnern +0,0012 bzw. +0,011).

Weil `val03` damit für diese Frage verbraucht ist und `test3` nicht erneut als unberührter Test dienen darf, wird der Kandidat auf
einem **neuen, bisher nie verwendeten Pool** geprüft.

## Gegenstand

| Variante | Beschreibung |
|---|---|
| `tag` | Referenz-Bot des Simulators |
| `pai-020` | PAI 0.2.0 Standard (Code `referenz/v0.2.0`, `8f64825`) |
| `pai-030` | Standard 0.3.0 nach den Regeln von `test3` (`src/strategy/config.js`: robust, Regel `ctx`, ML `gbm-v6`, Kalibrator `foldcal-0.3.0-2026-11-27`) |
| `pai-031` | **Kandidat 0.3.1** = `pai-030` mit zusätzlichen Kalibratoren `base` und `adaptive` (Datei `src/strategy/data/fold-calibration-0.3.1-kandidat.js`, erzeugt von `tools/calibration/candidate-031.js` aus dem Kalibrierungsbericht 0.3.0 ohne Neuanpassung) |
| `pai-031-noml` | Kandidat ohne ML (Regel `ctx`, Kalibratoren `base`/`adaptive`) – Verhalten des Coachs, wenn die ML-Schätzung nicht verfügbar ist |

Engine unverändert `pai-g-0.3.0`; einziger Unterschied zwischen `pai-030` und `pai-031` ist der Kalibrator für Gegner ohne Anpassung
(`base`) bzw. für angepasste Gegner ohne ML-Wert (`adaptive`). Keine weitere Änderung an Engine, Modellen oder Parametern.

## Testumgebung

- Pool `test4` (`tools/pools-0.3.js`): 8 Besetzungen à 5 Gegner, neue Spieler-IDs `q1`–`q40`, neue Parametersätze aller Familien
  (`eq`, `polar`, `tilt`, `spr`, `mimic`) und neue ParamAgent-Kombinationen; kein Typ-/Parametersatz aus einem anderen Pool (Test V3-P2).
  Die Familien selbst sind bekannt – `test4` prüft neue Gegner, keine neuen Gegnerarten.
- 40 Tische × 2.500 Hände = 100.000 Hände je Variante; Tisch t: Seed `test4-t`, Besetzung t mod 8 (je Besetzung 5 Tische);
  Duplicate-Seeds. 6 Plätze, 100 BB, `PAI_SAMPLES=600`. Vor diesem Dokument wurde `test4` nie ausgeführt (auch kein Rauchtest).

## Statistische Testplanung

Aus `test3` (Streuung gepaarter Tischdifferenzen): SD 33–56 BB/100. Bei 40 Tischen (39 Freiheitsgrade) halbe Intervallbreite
≈ 10–18 BB/100, kleinste mit 80 % Trennschärfe erkennbare Differenz ≈ 15–26 BB/100. Der Unterschied ohne ML auf `val03` (+136) wäre
sicher erkennbar; ein Effekt mit ML unter ≈ 20 BB/100 bleibt voraussichtlich „nicht unterscheidbar“.

## Auswertung

Wie in [STRATEGIE_VALIDIERUNG_0.3.md](STRATEGIE_VALIDIERUNG_0.3.md): gepaarte Differenz je Tisch, t-Intervall (95 %) über 40 Tische;
zusätzlich Intervall über die 8 Besetzungen (t, 7 Freiheitsgrade). „besser“: untere Grenze > 0; „schlechter“: obere Grenze < 0;
sonst „nicht unterscheidbar“.

## Kriterien (verbindlich)

| Nr. | Kriterium | Art |
|---|---|---|
| T1 | ungültige Entscheidungen = 0, unzulässige Aktionsversuche = 0, Chip-Fehler = 0 (alle Varianten) | hart |
| T2 | Entscheidungszeit 95-%-Quantil ≤ 2.000 ms (für jede PAI-Variante gemessen) | hart |
| T3 | `pai-031` − `pai-030`: der Kandidat wird Standard 0.3.1 **nur**, wenn die untere Grenze über Tische **und** über Besetzungen > 0 ist | Übernahmeregel |
| T4 | `pai-031` − `pai-020` (erreicht der Kandidat 0.2.0?) | primär berichtet |
| T5 | `pai-030` − `pai-020` (Wiederholung von K4 auf neuen Gegnern) | berichtet |
| T6 | `pai-031-noml` − `tag` (Coach ohne ML gegen den Referenz-Bot) | berichtet |
| T7 | `pai-030` − `tag` und `pai-031` − `tag` (Wiederholung von K3) | berichtet |
| T8 | Fold-Kalibrierung von `pai-031`: \|Mittel vorhergesagt − beobachtet\| ≤ 0,05 für „alle folden“; Brier, ECE berichtet | sekundär |

Nur T1 und T2 sind Freigabebedingungen. Wird T3 erfüllt, wird der Kandidat in `src/strategy/data/fold-calibration.js` übernommen
(neue Version, Engine unverändert) und als Standard 0.3.1 dokumentiert; sonst bleibt der Standard 0.3.0 und der Kandidat wird nur
berichtet. Eine endgültige Freigabe erfordert weiterhin den Abnahmetest und die Zustimmung des Nutzers.

## Grenzen der Aussage

Alle Gegner sind Programme des eigenen Simulators, entworfen vom selben Entwickler. Die Kalibratoren wurden auf `dev03` angepasst;
`test4` prüft, ob ihr Nutzen auf neuen Gegnern bestehen bleibt. Ergebnisse sagen nichts über Spiel gegen Menschen aus. Keine GTO-Lösung.

## Ergebnis (nachgetragen nach dem Lauf, Kriterien unverändert)

T1, T2 bestanden; T3 nicht belegt (−6,0 [−13,5; 1,4] BB/100) ⇒ Standard bleibt 0.3.0, Kandidat nicht übernommen; T4 und T5 „schlechter“
(−32,2 bzw. −26,1); T6, T7 „besser“; T8 kalibriert. Einzelheiten: [Strategie-Bericht 0.3.0](STRATEGIE_BERICHT_0.3.md), Abschnitt 7.
Zusätzlich (beschreibend, nach T3 beschlossen): `pai-ctx` auf `test4`.
