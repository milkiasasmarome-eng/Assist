# Moduldokumentation A–K – Übersicht und Prüftabelle

Jedes Modul ist in einer eigenen Datei beschrieben. Die Module D (Gegnergedächtnis) und I (Datenbank) teilen sich eine Datei.
Architektur und Abhängigkeitsmatrix aus dem Code: [ARCHITEKTUR.md](../ARCHITEKTUR.md) bzw. `node tools/deps.js`.

| Modul | Aufgabe (kurz) | Datei | Stand im Coach (App) |
|---|---|---|---|
| A | Handformat, Regel-Engine, Import, Simulation und Gegnerfamilien | [A_Trainingsdaten.md](A_Trainingsdaten.md) | Import und Prüfung jeder Hand |
| B | Computer Vision Research, nur offline auf eigenen Aufnahmen | [B_Computer_Vision_Research.md](B_Computer_Vision_Research.md) | bewusst nicht gekoppelt |
| C | Handbewertung, Equity, Odds, Statistik | [C_Mathematical_Intelligence.md](C_Mathematical_Intelligence.md) | Grundlage aller Berechnungen |
| D/I | Gegnergedächtnis und Datenbank (IndexedDB, SQLite) | [D_I_Gegnergedaechtnis_Datenbank.md](D_I_Gegnergedaechtnis_Datenbank.md) | Ansicht „Gegnergedächtnis“, „Datenverwaltung“ |
| E | Mustersuche, Hypothesen, gezielte Muster, Strategiewechsel | [E_Pattern_Recognition.md](E_Pattern_Recognition.md) | Hypothesenstatus im Gegnergedächtnis |
| F | Machine Learning (Fold-Schätzung, Modellregister) | [F_Machine_Learning.md](F_Machine_Learning.md) | Ansicht „Modelle“ |
| G | Strategie-Engine und Konfiguration (Standard, Rückfall ohne ML) | [G_Strategic_Intelligence.md](G_Strategic_Intelligence.md) | Empfehlungen; Ansichten „Modelle“, „Versionen“ |
| H | Coach, Ereignis-Schnittstelle, Oberfläche | [H_Coach.md](H_Coach.md) | diese App |
| J | Benchmark-Austauschformat und Referenzdatensatz | [J_Benchmark.md](J_Benchmark.md) | Werkzeuge im Repository |
| K | Qualitätssicherung | [K_Quality_Assurance.md](K_Quality_Assurance.md) | Tests im Repository |

## Pflichtangaben

Jede Moduldatei enthält am Ende den Abschnitt **„Pflichtangaben (Stand 0.4.0, Arbeitspaket 14, 28.11.2026)“** mit genau zehn
Punkten in fester Reihenfolge:

| Nr. | Punkt | Inhalt |
|---|---|---|
| P1 | Zweck | Aufgabe des Moduls in der Gesamtarchitektur |
| P2 | Eingaben | Daten und Formate, die das Modul annimmt |
| P3 | Ausgaben | Ergebnisse und Formate |
| P4 | Schnittstellen | exportierte Funktionen/Klassen, Dateien, Befehle, Anzeige in der Oberfläche |
| P5 | Abhängigkeiten | Importe laut `node tools/deps.js`, Laufzeit- und Testabhängigkeiten |
| P6 | Verfahren (method) | Kennzeichnung der Ergebnisse `exact` · `monte-carlo` · `model` (bzw. ausdrücklich „kein `method`“) |
| P7 | Grenzen | technische Grenzen und zulässiger Nutzungsumfang |
| P8 | Tests mit Ergebnis | Testdateien mit tatsächlich erreichtem Ergebnis (Zählung, Datum, Ergebnisdatei); nicht ausgeführte Tests als „nicht ausgeführt“ |
| P9 | Konfiguration | Einstellungen, Standardwerte, Konfigurationsdateien |
| P10 | Offene Punkte | bekannte Lücken und nötige Nutzerhandlungen |

Testergebnisse stammen nur aus tatsächlich ausgeführten Läufen: `npm test` vom 28.11.2026 mit Zählung je Testdatei
(`tools/test-files-reporter.mjs` → `tests/results/unit-files.json`), Oberflächen- und Barrierefreiheitstest vom 28.11.2026
(`tests/results/e2e.json`, `tests/results/a11y.json`); ältere Läufe (Referenzabgleich, Langläufer, Messläufe) sind mit Datum und
Ergebnisdatei genannt und in Arbeitspaket 14 nicht wiederholt. Die älteren Tabellen „Nr. 1–20“ und Änderungsabschnitte bleiben als
Verlauf erhalten; maßgeblich für den Stand 0.4.0 ist der Abschnitt „Pflichtangaben“.

## Prüftabelle Modul × Pflichtpunkt

Automatisch erzeugt mit `node tools/module-docs.js --write`; `node tools/module-docs.js --check` und der Unit-Test V4-U3 schlagen
fehl, sobald ein Pflichtpunkt fehlt, leer ist, falsch nummeriert ist, „Verfahren (method)“ keine Kennzeichnung nennt oder „Tests mit
Ergebnis“ weder ein Ergebnis „x/y“ noch „nicht ausgeführt“ enthält. Geprüft wird nur der Abschnitt „Pflichtangaben“, nicht der
Fließtext. Das Werkzeug prüft Vorhandensein und Form, nicht die fachliche Richtigkeit – diese ist unten als manuelle Durchsicht
festgehalten.

<!-- PRUEFTABELLE:START -->
| Modul | Datei | Zweck | Eingaben | Ausgaben | Schnittstellen | Abhängigkeiten | Verfahren (method) | Grenzen | Tests mit Ergebnis | Konfiguration | Offene Punkte |
|---|---|---|---|---|---|---|---|---|---|---|---|
| A | [A_Trainingsdaten.md](A_Trainingsdaten.md) | ✅ P1 | ✅ P2 | ✅ P3 | ✅ P4 | ✅ P5 | ✅ P6 | ✅ P7 | ✅ P8 | ✅ P9 | ✅ P10 |
| B | [B_Computer_Vision_Research.md](B_Computer_Vision_Research.md) | ✅ P1 | ✅ P2 | ✅ P3 | ✅ P4 | ✅ P5 | ✅ P6 | ✅ P7 | ✅ P8 | ✅ P9 | ✅ P10 |
| C | [C_Mathematical_Intelligence.md](C_Mathematical_Intelligence.md) | ✅ P1 | ✅ P2 | ✅ P3 | ✅ P4 | ✅ P5 | ✅ P6 | ✅ P7 | ✅ P8 | ✅ P9 | ✅ P10 |
| D/I | [D_I_Gegnergedaechtnis_Datenbank.md](D_I_Gegnergedaechtnis_Datenbank.md) | ✅ P1 | ✅ P2 | ✅ P3 | ✅ P4 | ✅ P5 | ✅ P6 | ✅ P7 | ✅ P8 | ✅ P9 | ✅ P10 |
| E | [E_Pattern_Recognition.md](E_Pattern_Recognition.md) | ✅ P1 | ✅ P2 | ✅ P3 | ✅ P4 | ✅ P5 | ✅ P6 | ✅ P7 | ✅ P8 | ✅ P9 | ✅ P10 |
| F | [F_Machine_Learning.md](F_Machine_Learning.md) | ✅ P1 | ✅ P2 | ✅ P3 | ✅ P4 | ✅ P5 | ✅ P6 | ✅ P7 | ✅ P8 | ✅ P9 | ✅ P10 |
| G | [G_Strategic_Intelligence.md](G_Strategic_Intelligence.md) | ✅ P1 | ✅ P2 | ✅ P3 | ✅ P4 | ✅ P5 | ✅ P6 | ✅ P7 | ✅ P8 | ✅ P9 | ✅ P10 |
| H | [H_Coach.md](H_Coach.md) | ✅ P1 | ✅ P2 | ✅ P3 | ✅ P4 | ✅ P5 | ✅ P6 | ✅ P7 | ✅ P8 | ✅ P9 | ✅ P10 |
| J | [J_Benchmark.md](J_Benchmark.md) | ✅ P1 | ✅ P2 | ✅ P3 | ✅ P4 | ✅ P5 | ✅ P6 | ✅ P7 | ✅ P8 | ✅ P9 | ✅ P10 |
| K | [K_Quality_Assurance.md](K_Quality_Assurance.md) | ✅ P1 | ✅ P2 | ✅ P3 | ✅ P4 | ✅ P5 | ✅ P6 | ✅ P7 | ✅ P8 | ✅ P9 | ✅ P10 |
<!-- PRUEFTABELLE:END -->

## Manuelle Durchsicht auf Aktualität (28.11.2026, Arbeitspaket 14)

Abgeglichen mit dem Stand von `entwicklung/0.4.0` (Commit 44a39e0) plus Arbeitspaket 14: Exporte der Quelldateien (`src/*`),
Abhängigkeitsmatrix (`node tools/deps.js`: 88 Quelldateien, keine Zyklen), Testdateien und Zählungen je Datei aus dem Lauf
`npm test` vom 28.11.2026 (286 Tests), Konfigurationen (`src/strategy/config.js`, `models/registry.json`, Standardwerte der Module).

| Modul | Ergebnis der Durchsicht |
|---|---|
| A | Pflichtpunkte neu; Adapter für Sicherung Version 3 und Ereignisstrom (AP 13) ergänzt |
| B | Pflichtpunkte neu aus den Abschnitten 1–21 (Stand Hauptzweig); Modul wird parallel bearbeitet |
| C | Pflichtpunkte neu; Statistikfunktionen 0.4.0 (`oneSidedTTest`, `safeTInterval`) ergänzt |
| D/I | Abschnitt „Ergänzung der Pflichtangaben“ (27.11.) durch die Pflichtpunkte ersetzt; Modul wird parallel bearbeitet |
| E | wie D/I; Beleglage `evidence` mit `sinceConclusion` und `lastConfirmingAt` (AP 14, rein berichtend) |
| F | Abschnitt 17 (27.11.) durch die Pflichtpunkte ersetzt; Prüfbefunde B3/B5 und Anzeige der ML-Nutzung ergänzt |
| G | wie D/I; Konfigurationsschema 0.4.0, Kalibratorverzeichnis und Abschlusstest `test5` (ausstehend) ergänzt |
| H | Pflichtpunkte neu; Prüfbefund B4, Beleglage, Versionsüberblick, Diagnose von `result.config` |
| J | Abschnitt „Ergänzung der Pflichtangaben“ ersetzt; System C (AP 12) ergänzt |
| K | Pflichtpunkte neu; neue Prüfwerkzeuge (`module-docs.js`, `ui-vergleich.js --check`, `test-files-reporter.mjs`) |

Offen: Die Module B, D/I, E, F und G werden in 0.4.0 parallel aktualisiert; nach dem Zusammenführen ist die Durchsicht zu
wiederholen (`node tools/module-docs.js --write`, Zählungen gegen einen neuen Lauf mit `tools/test-files-reporter.mjs` prüfen).
