# Prüfung von PAI 0.2.0 (Arbeitspaket 2 des Auftrags 0.3.0)

Stand 27.11.2026. Gegenstand: Commit `8f64825` (Zweig `entwicklung/0.2.0`), gesichert als Zweig `referenz/v0.2.0` und unverändert
als Arbeitskopie für die Vergleichsvariante `pai-020` verwendet. Grundlage sind ausschließlich die gespeicherten Rohwerte und Ergebnisdateien
von 0.2.0; neu gerechnet mit `tools/audit/r2c_stats.py` (numpy/scipy) → `tests/results/audit/r2c-stats.json`.
Regressionstests: `tests/unit/v03-audit.test.js` (V3-A1–A3).

## Zusammenfassung

| Nr. | Befund | Schwere | Folge in 0.3.0 |
|---|---|---|---|
| A0-1 | R2c wurde mit Batch Means (400 Blöcke à 250 Hände, Normalquantil) ausgewertet. Die eigentliche Einheit mit unabhängigen Zufallsströmen ist der Tisch (10 Tische, 2 Besetzungen). Über Tische gerechnet ist die „Kosten der Robustheitsregel“-Aussage (K5: −11,4 BB/100 [−22,2; −0,6]) **nicht signifikant**: [−23,1; +0,3], Vorzeichentest p = 0,11. | mittel | Primärauswertung 0.3.0 über Tische (t-Intervall), Batch Means nur sekundär; neue Robustheitsstudie (AP 6) |
| A0-2 | Nur zwei verschiedene Gegnerbesetzungen (w, x). Effektgrößen hängen stark von der Besetzung ab (z. B. Anpassungsschicht 16,0 gegen 40,9 BB/100). Eine Aussage über „neue Gegnergruppen“ ist mit zwei Gruppen nicht schätzbar (1 Freiheitsgrad). | mittel | `test3` mit 8 Besetzungen, Intervall über Besetzungen (K12) |
| A0-3 | `test2` ist nicht mehr unberührt: Die Übernahme der ML-Fold-Schätzung als Standard (K6) wurde auf `test2` entschieden. | mittel | `test2` wird nicht wieder als abschließender Test verwendet; neuer Pool `test3` |
| A0-4 | Verteilungsüberschneidung statt Datenleckage: Training von Modul F (Grundtypen mit gestörten Parametern, σ = 0,25) und alle Gegner von `test2` stammen aus denselben sechs Bot-Typen des Simulators. Der ML-Nutzen in R2c belegt Generalisierung auf **neue Parameter bekannter Familien**, nicht auf neue Strategiefamilien. Eine Leckage einzelner Hände oder Spieler wurde nicht gefunden (Spieler-IDs und Seeds getrennt). | mittel | fünf neue Gegnerfamilien; `spr` und `mimic` nur in `test3`; ML-Validierung gegen neue Gruppen (AP 7) |
| A0-5 | Fold-Vorhersage überschätzt (K8: 0,44 vorhergesagt, 0,36 beobachtet); Ursache in 0.2.0 nicht untersucht. | mittel | AP 4: Ursachen je Kontext, Kalibrierung auf getrennten Daten ([Bericht](KALIBRIERUNG_BERICHT_0.3.md)) |
| A0-6 | Abhängigkeit zwischen Händen innerhalb eines Tisches ist gering: mittlere Autokorrelation der 250er-Blockmittel −0,02 bis −0,13; Batch Means mit 250, 1.000 und 2.500 Händen liefern fast gleiche Intervalle. Die Unterschätzung der Unsicherheit stammt aus der Streuung **zwischen** Tischen/Besetzungen, nicht aus der Autokorrelation. | Hinweis | – |
| A0-7 | Lernphase sichtbar: Der Vorteil der Anpassungsschicht beträgt in den ersten 1.000 Händen je Tisch 8,9 BB/100, danach 30,7 BB/100. | Hinweis | Rückkehrszenarien (S7) und Relevanz-Sicht |
| A0-8 | Kriterien S7 und S8 (Gedächtnis) waren in 0.2.0 schlecht festgelegt bzw. methodisch nicht erreichbar (L-24, L-25). | mittel | AP 3: neue Verfahren und neue, vorab nachgerechnete Kriterien ([GEDAECHTNIS_KRITERIEN_0.3.md](GEDAECHTNIS_KRITERIEN_0.3.md)) |

Die übrigen Hauptaussagen von R2c bleiben auch bei Auswertung über Tische bestehen (Tabelle unten, Test V3-A3).

## 1. R2c: Batch Means gegen Intervall über Tische

Gepaarte Differenzen (Duplicate-Seeds), BB/100. „Tische“: Mittel je Tisch (10 Werte), t-Intervall mit 9 Freiheitsgraden.

| Vergleich | Mittel | Batch 250 (0.2.0) | Batch 2.500 | über Tische | Vorzeichentest p | Besetzung w / x | 1.–1.000. Hand / Rest |
|---|---|---|---|---|---|---|---|
| pai-robust − tag | 56,7 | [43,2; 70,3] | [44,0; 69,5] | [42,2; 71,3] | 0,002 | 44,4 / 69,1 | 48,3 / 57,7 |
| pai-robust − pai-base | 28,5 | [21,5; 35,5] | [21,4; 35,6] | [17,9; 39,1] | 0,002 | 16,0 / 40,9 | 8,9 / 30,7 |
| pai-robust − pai-adaptive | −11,4 | [−22,2; −0,6] | [−21,7; −1,2] | **[−23,1; +0,3]** | 0,11 | −11,4 / −11,4 | −20,1 / −10,4 |
| pai-robust-ml − pai-robust | 20,1 | [12,8; 27,4] | – | [12,6; 27,5] | 0,002 | 16,9 / 23,3 | 18,7 / 20,2 |
| pai-robust − pai-010 | 60,4 | [46,8; 74,0] | – | [46,3; 74,5] | 0,002 | 48,5 / 72,4 | 51,2 / 61,4 |
| pai-adaptive − pai-base | 39,9 | [28,3; 51,5] | – | [24,1; 55,7] | 0,002 | 27,4 / 52,4 | 29,0 / 41,1 |

Werte aus `tests/results/audit/r2c-stats.json` (vollständig inkl. Tischmittel und Autokorrelation je Tisch). Der Vorzeichentest mit
10 Tischen kann nicht kleiner als 0,002 werden.

**Bewertung:** Mit nur 10 Tischen sind Intervalle über Tische die vorsichtigere und angemessene Wahl; sie berücksichtigen Stack-Verläufe,
Lernen und Strategiewechsel innerhalb eines Tisches. Für Aussagen über *Gegnergruppen* reicht auch das nicht: Dafür braucht es
viele verschiedene Besetzungen. Die in 0.2.0 berichtete Aussage „die Robustheitsregel kostet 11 BB/100“ ist deshalb auf „kostet
vermutlich, nicht belegt“ herabzustufen.

## 2. Leckage und Generalisierung

| Prüfung | Ergebnis |
|---|---|
| Spieler-IDs/Seeds zwischen `dev`, `devshift`, `test`, `test2` und dem ML-Training | Strategie-Pools untereinander getrennt (Präfixe d/s/t/u/w/x). Die ML-Gruppe „unbekannte Strategien“ verwendet ebenfalls IDs `u0…`; sie liegt aber in einem eigenen Datensatz und wird nicht trainiert, die Modelle speichern keine IDs – keine Leckage, aber verwechselbare Namen (in 0.3.0 eindeutige Präfixe je Pool, Test V3-P1). Seeds verschieden. |
| Bot-Typen | `test2` nutzt dieselben sechs Grundtypen wie Entwicklung und ML-Training, mit anderen Parametern und Wechseln (A0-4) |
| Entscheidungen auf `test2` | ML-Standard (K6) auf `test2` entschieden (A0-3) |
| Oracle-Feld | in 0.2.0 nur in Referenztests und Simulator-Auswertung verwendet, nicht in Entscheidungen (Prüfrunde 3, erneut stichprobenartig geprüft) |

## 3. Regressionen 0.2.0 → 0.3.0

Alle Unit-Tests von 0.2.0 laufen in 0.3.0 weiter. Fünf Tests wurden wegen dokumentierter Formatwechsel angepasst, ohne ihre
Aussage abzuschwächen:

| Test | Anpassung | Grund |
|---|---|---|
| D6 (SQLite-Manipulation) | Manipulation über den Kodierer der komprimierten Spalte; zusätzlich beschädigte Bytes | physisches SQLite-Layout 2 |
| D8, Migrationstests | erwartete Speicherversion aus `SCHEMA.store` statt fester 1 | Speicherformat 2 (Relevanz-Sicht) |
| R3-M2 | erwartete Speicherversion aus `SCHEMA.store` | wie oben |
| G2-17 | Profil mit Relevanz-Sicht; zusätzlich Profil im Format 0.2.0 (ohne `rel`) ⇒ weiterhin `recent` | Format 2, Rückwärtsverträglichkeit |

Die Gedächtnisszenarien werden mit den Definitionen von 0.2.0 weiter ausgeführt (7/9 wie in 0.2.0; S7 und S8 in der alten Form
bleiben nicht bestanden, siehe `tests/results/memory-scenarios.json`, Abschnitt `definition020`). Die Strategie-Variante `pai-020` läuft
im Abschlusstest `test3` mit dem unveränderten Code von 0.2.0.

## 4. Lernprotokoll L-01 bis L-37: Anwendung in 0.3.0

| Regel | Anwendung |
|---|---|
| L-01, L-02 (Erwartungswerte und Numerik unabhängig prüfen) | E-Werte gegen scipy-Integration (V3-E1), t-Quantil gegen scipy (V3-A1); Verstoß bei V3-R3 → L-38 |
| L-07, L-13, L-21 (Auswahl und Bestätigung trennen) | gezielte Muster: Hypothese aus Formationsdaten, belastbar nur aus späteren Daten (S8) |
| L-10, L-18 (Kriterien vorab, ungünstige Ergebnisse berichten) | drei Präregistrierungen 0.3.0 (Gedächtnis, Kalibrierung, Strategie), Modul B K15–K21 vor dem Lauf |
| L-24 (Kriterien aus Parametern nachrechnen) | Abschnitt „Nachgerechnete Erwartungswerte“ in GEDAECHTNIS_KRITERIEN_0.3 |
| L-25 (Auswertecode = Wortlaut) | S14 erneut betroffen → L-42 |
| L-36 (Kalibrierung vor Fold-Equity) | AP 4 |
| L-37 (Hintergrundprozesse) | eine Variante je Prozess, Warteschlange `tools/run-queue.sh`, Ergebnisse je Variante sofort gespeichert |
| L-16 (physische Löschung) | SQLite-Layout 2: `forgetPlayer` löscht auch die Spieler-Tabelle; Dateitest |
| L-20 (Nebenläufigkeit) | unverändert; Import ohne Kopie (0.3.0) behält Rollback über Verwerfen des Zwischenspeichers |
