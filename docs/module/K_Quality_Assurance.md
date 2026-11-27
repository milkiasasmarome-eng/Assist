# Modul K – Quality Assurance

| Nr. | Punkt | Inhalt |
|---|---|---|
| 1 | Bezeichnung, ID | Quality Assurance, `PAI-K`, Version 0.1.0 |
| 2 | Aufgabenbereich | Abnahmekriterien vor der Implementierung, automatisierte Tests, Referenzabgleich, Langläufer, Protokolle, unabhängige Prüfung. |
| 3 | Implementierte Funktionen | Unit- und Integrationstests (node:test), Python-Referenzabgleich, Langläufer mit Ergebnisdatei, Testprotokoll-Generator, Querprüfung gegen die PokerTrainer-Engine. |
| 4 | Eingabedaten | Quellcode, Referenzbibliotheken (eval7, phevaluator, treys, scipy), Seeds. |
| 5 | Ausgabedaten | `tests/results/unit.txt`, `reference.json`, `long.json`, `docs/TESTPROTOKOLL.md`. |
| 6 | Algorithmen | Vollenumeration, Ordnungsisomorphie-Prüfung (Rangklassen), Kalibrierungsprüfung, Simulation gegen bekannte Wahrheit, Nullmodelle für Fehlfundraten. |
| 7 | Mathematische Grundlagen | Überdeckungswahrscheinlichkeit von Intervallen; FDR; Ordnungsisomorphie ⇒ alle Paarvergleiche gleich. |
| 8 | Abhängigkeiten | Alle Module; Python-Pakete nur für den Referenzabgleich; fake-indexeddb nur für Tests. |
| 9 | Technologien | Node 22 (node:test), Python 3.13. |
| 10 | Leistungsfähigkeit | Unit-Tests ≈ 9 s, Referenzabgleich ≈ 26 s, Langläufer ≈ 4 min. |
| 11 | Bekannte Schwachstellen | Noch keine Browser-End-to-End-Tests (es gibt noch keine Oberfläche); GitHub Actions eingerichtet, aber erst nach dem ersten Push wirksam. |
| 12 | Nutzungsgrenzen | Nicht ausgeführte Tests gelten als nicht geprüft. |
| 13 | Fehlerbehandlung | Langläufer schreiben je Abschnitt; Referenzabgleich bricht bei Engine-Fehler mit Meldung ab. |
| 14 | Datenschutz | Testdaten sind synthetisch; die PokerTrainer-Referenzsicherung enthält nur Spielgeld-Hände gegen Computergegner. |
| 15 | Erweiterungen | Property-based Tests, Mutationstests, Browser-Tests der Oberfläche. |
| 16 | Automatisierte Tests | `npm test`, `npm run test:reference`, `npm run test:long`. |
| 17 | Erreichte Ergebnisse | Siehe [Testprotokoll](../TESTPROTOKOLL.md) und [Qualitätsbewertung](../QUALITAET.md). |
| 18 | Version | 0.3.0 (Entwicklungsfassung) |
| 19 | Quellcode | `tests/unit/*.test.js`, `tests/reference/*`, `tests/long.js`, `tests/long-data.js`, `tests/helpers.js`, `tools/report.js`, `tools/pokertrainer-cross.cjs` |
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
