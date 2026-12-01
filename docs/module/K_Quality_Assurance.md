# Modul K – Quality Assurance

| Nr. | Punkt | Inhalt |
|---|---|---|
| 1 | Bezeichnung, ID | Quality Assurance, `PAI-K` (Version siehe Nr. 18) |
| 2 | Aufgabenbereich | Abnahmekriterien vor der Implementierung bzw. vor Messläufen (Präregistrierung), automatisierte Tests, Referenzabgleich, Langläufer, Oberflächen-, Integrations- und Barrierefreiheitstests, Protokolle, Abhängigkeitsprüfung, unabhängige Prüfrunden. |
| 3 | Implementierte Funktionen | Unit- und Integrationstests (node:test), Python-Referenzabgleich, Langläufer mit Ergebnisdatei, Testprotokoll-Generator (`tools/report.js`), Querprüfung gegen die PokerTrainer-Engine, Oberflächentest (`tests/e2e.mjs`), gemeinsamer E2E-Test mit dem PokerTrainer (`tests/e2e-integration.mjs`), Barrierefreiheitsprüfung mit axe-core einschließlich Logik der Sprachausgabe (`tests/a11y.mjs`, seit 0.4.0), Abhängigkeitsmatrix ohne Zyklen (`tools/deps.js`), CI (`.github/workflows/tests.yml`). |
| 4 | Eingabedaten | Quellcode, Referenzbibliotheken (eval7, phevaluator, treys, scipy, scikit-learn), Seeds, Fixtures (`tests/fixtures/`), vorab festgelegte Kriterien (`docs/STRATEGIE_VALIDIERUNG*.md`, `docs/GEDAECHTNIS_KRITERIEN_0.3.md`, `docs/KALIBRIERUNG_0.3.md`, `docs/ABNAHMEKRITERIEN.md`). |
| 5 | Ausgabedaten | `tests/results/unit.txt`, `reference.json`, `long.json`, `e2e.json`, `e2e-integration.json`, `a11y.json` (seit 0.4.0, Vergleichsstand `a11y-vorher.json`), Ergebnisdateien der Messläufe, `docs/TESTPROTOKOLL.md`. |
| 6 | Algorithmen | Vollenumeration, Ordnungsisomorphie-Prüfung (Rangklassen), Kalibrierungsprüfung, Simulation gegen bekannte Wahrheit, Nullmodelle für Fehlfundraten. |
| 7 | Mathematische Grundlagen | Überdeckungswahrscheinlichkeit von Intervallen; FDR; Ordnungsisomorphie ⇒ alle Paarvergleiche gleich. |
| 8 | Abhängigkeiten | Alle Module; Python-Pakete nur für den Referenzabgleich; devDependencies nur für Tests: fake-indexeddb, playwright-core (Chrome headless), axe-core (seit 0.4.0). |
| 9 | Technologien | Node 22 (node:test), Python 3.13, Chrome headless über playwright-core, axe-core 4.14, GitHub Actions. |
| 10 | Leistungsfähigkeit | Unit-Tests ≈ 9 s, Referenzabgleich ≈ 26 s, Langläufer ≈ 4 min. |
| 11 | Bekannte Schwachstellen | Zeitmessungen hängen von paralleler Last ab (L-45); axe-core erkennt nur automatisch prüfbare Barrieren, ein Test mit echtem Screenreader und ein Hörtest der Sprachausgabe sind nicht automatisierbar und offen; Strategie- und ML-Messungen nutzen ausschließlich Simulator-Gegner; die Qualitätsbewertung (`docs/QUALITAET.md`) ist eine begründete Einschätzung, keine Messung. |
| 12 | Nutzungsgrenzen | Nicht ausgeführte Tests gelten als nicht geprüft. |
| 13 | Fehlerbehandlung | Langläufer schreiben je Abschnitt; Referenzabgleich bricht bei Engine-Fehler mit Meldung ab. |
| 14 | Datenschutz | Testdaten sind synthetisch; die PokerTrainer-Referenzsicherung enthält nur Spielgeld-Hände gegen Computergegner. |
| 15 | Erweiterungen | Property-based Tests, Mutationstests, Tests mit echten Screenreadern (manuell, protokolliert), visuelle Regressionstests der Oberfläche. |
| 16 | Automatisierte Tests | `npm test` (alle `tests/unit/*.test.js`), `npm run test:reference`, `npm run test:long`, `npm run test:e2e`, `npm run test:a11y`, `npm run test:integration`, `npm run scenarios`, `node tools/deps.js`, `node tools/benchmark-reference.js --verify`, `node tools/ui-vergleich.js --check`; `npm run check` fasst die schnellen CI-Schritte zusammen. |
| 17 | Erreichte Ergebnisse | Laut [Testprotokoll](../TESTPROTOKOLL.md) (27.11.2026): Unit- und Integrationstests 201/201, Referenzabgleich bestanden (C3a/C3b, C4, C5, C9, C9b, C10), alle Langläufer in Abschnitt 3 bestanden, E2E 37/37, gemeinsamer E2E 15/15, Referenzdatensatz reproduziert. [Qualitätsbewertung](../QUALITAET.md) 0.3.0: ≈ 8,0 von 10 (Ziel nicht erreicht, keine Freigabe). Barrierefreiheit (0.4.0, Arbeitspaket 14): siehe [Modul H](H_Coach.md#änderungen-in-040--arbeitspaket-14-bedienbarkeit-und-technische-transparenz-27112026). |
| 18 | Version | 0.4.0 (Entwicklungsfassung) |
| 19 | Quellcode | `tests/unit/*.test.js`, `tests/reference/*`, `tests/long.js`, `tests/long-data.js`, `tests/helpers.js`, `tests/e2e.mjs`, `tests/e2e-integration.mjs`, `tests/a11y.mjs`, `tests/review3/strategy-lib.mjs`, `tests/fixtures/*`, `tools/report.js`, `tools/deps.js`, `tools/pokertrainer-cross.cjs`, `tools/audit/r2c_stats.py`, `.github/workflows/tests.yml` |
| 20 | Für Nichtprogrammierer | Die Qualitätskontrolle legt vorher fest, was als bestanden gilt, und prüft es dann automatisch – gegen fremde Programme, gegen von Hand nachgerechnete Fälle und mit Hunderttausenden simulierten Händen. Was nicht geprüft wurde, wird auch nicht als geprüft gemeldet. |

## Änderungen in 0.2.0 (27.11.2026)

Neu: Präregistrierte strategische Validierung (`docs/STRATEGIE_VALIDIERUNG.md`, Kriterien K1–K9 vor den Testläufen festgelegt), getrennter Entwicklungs-/Test-Pool, Duplicate-Seeds; Oberflächentest `tests/e2e.mjs` (Chrome headless); zweite unabhängige Prüfung (`docs/AUDIT2.md`) mit Regressionstests; dritte Prüfrunde mit drei Prüfagenten (Strategie/Statistik, System/Sicherheit, ML/Vision); Abhängigkeitsmatrix aus dem Code (`tools/deps.js`).

## Änderungen in 0.3.0 (27.11.2026)

- Drei vorab festgelegte Präregistrierungen mit Nachträgen **vor** den jeweiligen Läufen (Gedächtnis, Kalibrierung, Strategie).
- Prüfrunde 0.3.0 mit drei unabhängigen Prüfagenten (Mathematik/Statistik/Gedächtnis; Strategie/ML/Messwerkzeuge;
  Datenbank/Vision/Oberfläche/Integration): bestätigte Befunde behoben, je Befund ein Regressionstest (`tests/unit/v03-review*.test.js`),
  betroffene Messungen neu ausgeführt ([PRUEFRUNDE_0.3.md](../PRUEFRUNDE_0.3.md)).
- `npm run check` führt die schnellen CI-Schritte lokal aus (Abhängigkeitsprüfung, Unit-Tests, Referenzdatensatz; L-46).
- CI: zusätzliche Jobs „integration“ (PAI + PokerTrainer im Browser) und „scenarios“ (Gedächtnisszenarien gegen den Referenzstand 0.2.0).

## Änderungen in 0.4.0 (Arbeitspaket 14, 27.11.2026)

- Barrierefreiheitsprüfung `tests/a11y.mjs` (`npm run test:a11y`, CI-Schritt im Job „e2e“): axe-core mit WCAG 2.0/2.1/2.2 A/AA und
  „best-practice“ über alle Ansichten der Navigationsleiste in Kompakt- und Expertenansicht, hell und dunkel, Smartphone-Breite und
  Zustand „ML-Modell fehlt“; jeder Verstoß zählt. Dazu die Logik der Sprachausgabe mit einem Ersatzobjekt für `speechSynthesis`
  (ohne Audio). Was axe nicht entscheiden kann („incomplete“), wird als „manuell zu prüfen“ ausgewiesen, nie als bestanden.
- Oberflächentest um Prüfungen der neuen Anzeigen erweitert (u. a. Prüfbefund B4: „ML aktiv“ nur nach `result.config`, anderes
  geladenes Modell ⇒ Rückfall; Beleglage; Versionsüberblick; Diagnose von `result.config`; Rückfall bei fehlendem und beschädigtem
  Modell); Ergebnis 28.11.2026: 60/60. Zählung der Unit-Tests je Datei: `tools/test-files-reporter.mjs` → `tests/results/unit-files.json`.
- `node tools/ui-vergleich.js --check` und Test V4-U1: Vergleichsdaten der Oberfläche entsprechen genau den Ergebnisdateien.
- Prüfung der Moduldokumentation: `node tools/module-docs.js --check` und Test V4-U3 (jede Pflichtangabe in jedem Modul vorhanden,
  Prüftabelle in [README.md](README.md)).
- Ergebnisse: [Modul H](H_Coach.md), Abschnitt „Änderungen in 0.4.0“.
- Offen und ausdrücklich nicht geprüft: echter Screenreader-Test, Hörtest der Sprachausgabe.

## Pflichtangaben (Stand 0.4.0, Arbeitspaket 14, 28.11.2026)

Zehn Pflichtpunkte nach Arbeitspaket 14 (geprüft mit `node tools/module-docs.js --check` und Test V4-U3). Testergebnisse nur aus tatsächlich ausgeführten Läufen: `npm test` vom 28.11.2026 (286 Tests, Zählung je Datei mit `tools/test-files-reporter.mjs`, `tests/results/unit-files.json`); ältere Läufe sind mit Datum und Ergebnisdatei genannt und in diesem Arbeitspaket nicht wiederholt. Prüftabelle aller Module: [README.md](README.md).

| Nr. | Punkt | Inhalt |
|---|---|---|
| P1 | Zweck | Qualitätssicherung: Kriterien vor Implementierung bzw. Messlauf festlegen, automatisiert und reproduzierbar prüfen (Unit, Referenz, Langläufer, Oberfläche, Barrierefreiheit, Integration), Ergebnisse nur aus ausgeführten Läufen protokollieren, Abhängigkeiten und Dokumentation prüfen. |
| P2 | Eingaben | Quellcode, Fixtures (`tests/fixtures/`), Seeds, Referenzbibliotheken (Python), vorab festgelegte Kriterien (`docs/STRATEGIE_VALIDIERUNG*.md`, `docs/ABNAHMEKRITERIEN.md` u. a.), Ergebnisdateien der Messläufe. |
| P3 | Ausgaben | `tests/results/unit.txt` und je Datei `unit-files.json` (seit 0.4.0), `e2e.json`, `a11y.json` (Vergleichsstand `a11y-vorher.json`), `reference.json`, `long.json`, `e2e-integration.json`; `docs/TESTPROTOKOLL.md` (erzeugt von `tools/report.js`); Prüftabelle der Moduldokumentation in `docs/module/README.md`. |
| P4 | Schnittstellen | `npm test`, `npm run test:reference`, `npm run test:long`, `npm run test:e2e`, `npm run test:a11y`, `npm run test:integration`, `npm run scenarios`, `npm run check`; `node tools/deps.js`, `node tools/ui-vergleich.js --check`, `node tools/module-docs.js --check`, `tools/test-files-reporter.mjs`, `tools/report.js`; CI `.github/workflows/tests.yml`. |
| P5 | Abhängigkeiten | Alle Module; Dev-Abhängigkeiten nur für Tests: `fake-indexeddb`, `playwright-core` (Chrome headless), `axe-core`; Python 3 mit eval7, treys, phevaluator, scipy, scikit-learn nur für den Referenzabgleich. Keine Laufzeitabhängigkeiten. |
| P6 | Verfahren (method) | Prüft die Kennzeichnung: `method` je Ergebnis (`exact`, `monte-carlo`, `model`; z. B. G2-13, V3-G0, C6 Überdeckung der Monte-Carlo-Intervalle), nie „GTO“; Testergebnisse selbst sind gezählte Prüfungen (bestanden/nicht bestanden), keine Schätzung. |
| P7 | Grenzen | Zeitmessungen hängen von paralleler Last ab (L-45); axe-core findet nur automatisch prüfbare Barrieren; echter Screenreader- und Hörtest nicht automatisierbar; Strategie- und ML-Messungen nur gegen Simulator-Gegner; die Qualitätsbewertung ist eine begründete Einschätzung. |
| P8 | Tests mit Ergebnis | 28.11.2026 (Arbeitspaket 14, unter Parallellast): `npm test` 286/286 bestanden; `node tests/e2e.mjs` 60/60 bestanden; `node tests/a11y.mjs` 54 Prüfungen (8 Ansichten × Kompakt/Experte × hell/dunkel, Smartphone, „ML-Modell fehlt“), 0 Verstöße; manuell zu prüfen: Kontrast von 827 Elementen in 16 Prüfungen (von axe nicht bestimmbar), Sprachausgabe 8/8 bestanden; `node tools/ui-vergleich.js --check` aktuell; `node tools/module-docs.js --check` 10/10 Module vollständig; `node tools/deps.js` keine Zyklen. Nicht erneut ausgeführt: Referenzabgleich (zuletzt 27.11.2026 7/7), Langläufer (27.11.2026, alle bestanden), gemeinsamer Test mit dem PokerTrainer (28.11.2026 00:18 UTC 15/15). |
| P9 | Konfiguration | `package.json` (Skripte), `.github/workflows/tests.yml` (Jobs und Schritte), Kriterien-Dokumente, axe-Regelsätze in `tests/a11y.mjs` (WCAG 2.0/2.1/2.2 A/AA, best-practice), Chrome über `CHROME=…`. |
| P10 | Offene Punkte | **Nutzerhandlung nötig:** Screenreader- und Hörtest (offen); CI-Lauf auf GitHub erst nach dem Hochladen (in diesem Arbeitspaket nicht gepusht); Referenzabgleich und Langläufer vor der Freigabe erneut ausführen; manuelle Kontrastprüfung der von axe als „nicht bestimmbar“ gemeldeten Elemente. |
