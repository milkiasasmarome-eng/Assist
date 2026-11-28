# Modul J – Benchmark Intelligence Interface

| Nr. | Punkt | Inhalt |
|---|---|---|
| 1 | Bezeichnung, ID | Benchmark Interface, `PAI-J`, Formate `pai.benchmark/1`, `/2`, `/3` (0.4.0: Prototyp System C) |
| 2 | Aufgabenbereich | Versioniertes Austauschformat, damit eine spätere unabhängige Benchmark-Engine Entscheidungen von PokerTrainer und PAI nachvollziehbar vergleichen kann. |
| 3 | Implementierte Funktionen | `makeDecisionRecord`, `validateDecisionRecord`; `pai.benchmark/2` (`session.js`); 0.4.0: unabhängiger Validator `src/benchmark/validator/` (siehe Abschnitt 0.4.0). |
| 4 | Eingabedaten | Hand-ID, Entscheidungs-ID, Zeitstempel, beobachteter Zustand, verfügbare Informationen, Beobachtungsqualität, verwendete Profile, Rechenergebnisse, Alternativen mit EV und Methode, Empfehlung, Unsicherheit, Rechenzeit, Modellversion, optional Referenz (nur Test). |
| 5 | Ausgabedaten | JSON-Datensatz mit Software- und Modellversion und SHA-256-Prüfsumme. |
| 6 | Algorithmen | Kanonisches JSON, Prüfsumme. |
| 7 | Mathematische Grundlagen | – |
| 8 | Abhängigkeiten | `src/core` (Format /1, /2); der Validator (0.4.0) hat keine Abhängigkeiten außerhalb seines Ordners. |
| 9 | Technologien | JavaScript, WebCrypto. |
| 10 | Leistungsfähigkeit | < 1 ms je Datensatz. |
| 11 | Bekannte Schwachstellen | Noch kein Export ganzer Sitzungen; PokerTrainer schreibt das Format noch nicht. |
| 12 | Nutzungsgrenzen | Übereinstimmung zweier Systeme ist kein Richtigkeitsbeweis. |
| 13 | Fehlerbehandlung | Prüfung meldet fehlende Felder, ungültige Alternativen, Empfehlung außerhalb der Alternativen, Oracle-Daten im Feld `available`, falsche Prüfsumme. |
| 14 | Datenschutz | Verdeckte Informationen nur im markierten Feld `reference`. |
| 15 | Erweiterungen | Sitzungsdateien (JSON Lines), Adapter für PokerTrainer-Entscheidungen. |
| 16 | Automatisierte Tests | `tests/unit/benchmark.test.js`, `tests/unit/v04-systemc.test.js` (V4-SC1…12), `tools/system-c-prototype.js`, `tests/reference/system_c_cross.py` |
| 17 | Erreichte Ergebnisse | J1 ✅, J2-1…3 ✅; 0.4.0 siehe unten |
| 18 | Version | 0.4.0 (Entwicklungsfassung) |
| 19 | Quellcode | `src/benchmark/format.js`, `session.js`, `validator/*` |
| 20 | Für Nichtprogrammierer | Ein einheitlicher „Fahrtenschreiber" für Entscheidungen: Was war bekannt, was wurde gerechnet, was wurde empfohlen. Ein späteres Prüfsystem kann diese Aufzeichnungen lesen und vergleichen. |

## Änderungen in 0.2.0 (27.11.2026)

Neu: Format `pai.benchmark/2` (`src/benchmark/session.js`): versiegelter Entscheidungsteil `decisionTime` (nur Wissen zur Entscheidungszeit, SHA-256-Siegel) und getrennt angehängtes `laterKnown` (tatsächliche Aktion, Board, Showdown, Ergebnis, in der Simulation `oracle`); Prüfung erkennt Manipulation, spätere Felder, zukünftige Board-Karten und Aktionen; Sitzungen als JSON Lines; Export `tools/benchmark-export.js`. Tests J2-1…3. Format /1 bleibt lesbar.

## Änderungen in 0.3.0 (27.11.2026)

Reproduzierbarer Offline-Referenzdatensatz `pai-referenz-v1` für System C (`tools/benchmark-reference.js`): Entscheidungen aus
festgelegten Seeds mit modellfreier Equity, Engine- und Modellversionen, Unsicherheiten; `--verify` erzeugt den Datensatz neu und
vergleicht die Listen-Prüfsumme. Der Datensatz enthält Empfehlungen der Engine; nach den Korrekturen der Prüfrunde 0.3.0 wurde er neu
erzeugt (Manifest mit neuer Prüfsumme). Die Datei wird jetzt versioniert (`.gitignore`-Ausnahme, C-5) und mit Pages veröffentlicht.

## Änderungen in 0.4.0 (28.11.2026) – Vorbereitung System C (Arbeitspaket 12)

Spezifikation: [SYSTEM_C_SPEZIFIKATION.md](../SYSTEM_C_SPEZIFIKATION.md); Format `pai.benchmark/3` mit JSON-Schema
[`docs/schemas/pai.benchmark-3.schema.json`](../schemas/pai.benchmark-3.schema.json) (abwärtskompatibel: /2-Datensätze sind gültige
/3-Entscheidungen, Siegel unverändert). Prototyp eines unabhängigen Offline-Validators:

| Punkt | Inhalt |
|---|---|
| Aufgaben | Unabhängige Referenzwerte und Prüfungen für System A/B: 7-Karten-Handbewertung, Showdown-Sieger/Split, exakte Equity per Enumeration (Bruch), Side Pots, Pot Odds/MDF, Regelgültigkeit (Regelsatz `systemc-nlhe-1`), exakter EV von Entscheidungen bei fester Gegnerstrategie, Prüfung fremder Entscheidungsdatensätze, Fehlerklassifikation (8 Klassen), Kalibrierungskennzahlen, Statistik der Vergleichsmethodik. Bewertungen von A/B werden nie als Referenz übernommen. |
| Eingaben | Datensätze `pai.benchmark/1`–`/3` (JSON Lines), Referenzfälle `reference-case`, feste Seeds. |
| Ausgaben | Versiegelte Referenzfälle (`tests/results/system-c/referenz-c1.jsonl`, Manifest mit Siegelliste), Prüfergebnisse `validation-result` (`validierung-referenz-v1.jsonl`), Befunde mit Klasse, Schweregrad und Nachweis, Ergebnisdatei `prototyp-ergebnis.json`, Drittquellenbericht `drittquelle.json`. |
| Abhängigkeiten | Validator (`src/benchmark/validator/*`): keine – importiert nur Dateien des eigenen Ordners (Test V4-SC1), keine Laufzeitbibliotheken, läuft in Node und im Browser (WebCrypto). Werkzeug: lädt PAI nur zum Vergleich. Drittquelle: Python mit eval7, treys, phevaluator, scipy, jsonschema (nur Prüfung). |
| Algorithmen | Histogramm-Bewertung (Rang-/Farbzählung, Kategorien absteigend, Basis 13); Enumeration „Ergänzung außen, Zuordnung innen“ in Einheiten 1/kgV(1..n); Pot-Schälverfahren; Regel-Zustandsmaschine mit TDA-Wiedereröffnung (kumuliert); EV als Bruch mit BigInt; sfc32/cyrb128; t-Verteilung über A&S 26.7.3/26.7.4 + Bisektion; Holm; erf-Reihe/erfc-Kettenbruch; ECE mit Blöcken gleicher Besetzung (Mindestgröße 50), Blocktest mit Poisson-Binomial-Varianz. |
| Grenzen | Exakter EV nur ohne Folgeentscheidung; Preflop gegen eine zufällige Hand nur statistisch; keine Drittquelle für Regeln; Regelvarianten V-1/V-2 ungeprüft; Leckprüfung nur für Zahlenpaare und Kartennotation; 7-Karten-Vollenumeration nicht ausgeführt (Spezifikation 10.7). |
| Zulässiger Nutzungsumfang | Offline-Prüfung eigener Trainings- und Simulationsdaten (PokerTrainer, Simulator). Kein Einsatz an fremden Plattformen, keine Echtzeitberatung; Referenz-Ranges der Entscheidungsfälle sind vereinfachte Modelle (kein „GTO“). |
| Quellcodedateien | `src/benchmark/validator/{index,cards,rng,evaluator,equity,pots,rules,decision,classify,records,check-record,stats,calibration,generate}.js`, `tools/system-c-prototype.js`, `tests/reference/system_c_cross.py`, `tests/unit/v04-systemc.test.js` |
| Testverfahren | Unit-Tests V4-SC1…12 (Unabhängigkeit der Importe mit Gegenprobe, von Hand gerechnete Fälle, Vollenumeration 5 Karten, Reproduzierbarkeit, Mutationen); Werkzeug: Selbstprüfung aller Fälle, Vergleich mit PAI, Prüfung von `pai-referenz-v1`, 20 Mutationsproben, Nullsimulation der Kalibrierung; Drittquelle X0–X10; `--verify` erzeugt die Fälle neu und vergleicht die Siegel. |
| Tatsächlich erreichte Ergebnisse | 1.470 Referenzfälle (104 P1, 1.366 P2), Selbstprüfung 1.470/1.470; PAI 1.467/1.467 übereinstimmend, **0 Abweichungen**; 7-Karten-Ordnung auf 200.000 Händen ohne Verletzung gegen PAI, phevaluator, eval7 (treys 50.000); Regeln: 3.261 zulässige Mengen gleich, 796/796 unzulässige Proben erkannt (System C und PAI); Drittquelle 16/16 entschiedene Prüfungen bestanden (u. a. Equity 125/125 und EV 150/150 als exakter Bruch, Side Pots 309/309), X7 (Regeln) nicht geprüft, X0 Hinweis (eval7-Funktion bei unvollständigem Board abweichend); `pai-referenz-v1`: 948/948 ohne Befund, Flop-Monte-Carlo-Intervalle überdecken 96,0 % der exakten Werte; Mutationsproben 20/20; Kalibrierungs-Nullsimulation 1/200 Fehlalarme. Einzelheiten: Spezifikation Abschnitt 10. |

## Pflichtangaben (Stand 0.4.0, Arbeitspaket 14, 28.11.2026)

Zehn Pflichtpunkte nach Arbeitspaket 14 (geprüft mit `node tools/module-docs.js --check` und Test V4-U3). Testergebnisse nur aus tatsächlich ausgeführten Läufen: `npm test` vom 28.11.2026 (286 Tests, Zählung je Datei mit `tools/test-files-reporter.mjs`, `tests/results/unit-files.json`); ältere Läufe sind mit Datum und Ergebnisdatei genannt und in diesem Arbeitspaket nicht wiederholt. Prüftabelle aller Module: [README.md](README.md).

| Nr. | Punkt | Inhalt |
|---|---|---|
| P1 | Zweck | Versionierte Austauschformate für Entscheidungen, Sitzungen und Referenzfälle (`pai.benchmark/1`–`/3`), damit eine unabhängige Benchmark-Engine (System C) Ergebnisse von PokerTrainer (A) und PAI (B) prüfen kann; Prototyp eines unabhängigen Offline-Validators. |
| P2 | Eingaben | Entscheidungs- und Sitzungsdaten (Hand-ID, Entscheidungs-ID, beobachteter Zustand, Alternativen mit EV und `method`, Modellversion), Referenzfälle `reference-case`, feste Seeds; für den Validator Datensätze als JSON Lines. |
| P3 | Ausgaben | Datensätze mit Software- und Modellversion und SHA-256-Siegel (`/2`: versiegelter Entscheidungsteil, später Bekanntes außerhalb), Referenzdatensatz `pai-referenz-v1`, Referenzfälle `tests/results/system-c/referenz-c1.jsonl`, Prüfergebnisse `validation-result` mit Befundklasse, Schweregrad und Nachweis. |
| P4 | Schnittstellen | `makeDecisionRecord`, `validateDecisionRecord`, `BENCHMARK_FORMAT` (`format.js`); `sealDecision`, `attachLaterKnown`, `validateRecord`, `toJsonl`, `fromJsonl` (`session.js`); Validator `src/benchmark/validator/index.js` (u. a. `checkDecisionRecord`, `generateReferenceCases`, `exactEquity`, `settlePots`, `BettingState`, `calibrationReport`); Werkzeuge `tools/benchmark-export.js`, `tools/benchmark-reference.js`, `tools/system-c-prototype.js`; Schema `docs/schemas/pai.benchmark-3.schema.json`. |
| P5 | Abhängigkeiten | Laut `node tools/deps.js` (28.11.2026): `format.js`/`session.js` nur Basis (4 Importe); der Validator importiert nur Dateien des eigenen Ordners (Test V4-SC1); die Werkzeuge laden PAI nur zum Vergleich. Drittquelle in Python (eval7, treys, phevaluator, scipy, jsonschema) nur zur Prüfung. |
| P6 | Verfahren (method) | Jede Alternative eines Datensatzes trägt `method` aus {`exact`, `monte-carlo`, `model`} (Formatprüfung); der Validator rechnet Equity und EV `exact` als Bruch, Vergleichswerte `monte-carlo` mit Intervall; Nachweise je Referenzfall (`hand-computed`, `closed-form`, `exact-enumeration`, `rule-replay`). |
| P7 | Grenzen | Exakter EV nur ohne Folgeentscheidung; Preflop gegen eine zufällige Hand nur statistisch; keine Drittquelle für Regeln; Regelvarianten ungeprüft; der PokerTrainer schreibt das Format noch nicht selbst; Übereinstimmung zweier Systeme ist kein Richtigkeitsbeweis. |
| P8 | Tests mit Ergebnis | `npm test` 28.11.2026: `benchmark.test.js` 4/4, `v04-systemc.test.js` 12/12 – bestanden. Zuletzt ausgeführt, hier nicht wiederholt: Referenzdatensatz `node tools/benchmark-reference.js --verify` 27.11.2026 reproduziert (948 Datensätze, `tests/results/benchmark/referenz-v1.verify.json`); Prototyp System C 27.11.2026 (1.470 Referenzfälle, 0 Abweichungen zu PAI, `tests/results/system-c/prototyp-ergebnis.json`); Drittquelle 16/16 entschiedene Prüfungen. |
| P9 | Konfiguration | Formatversionen `pai.benchmark/1`, `/2`, `/3`; Regelsatz `systemc-nlhe-1`; Umfang der Referenzfälle `DEFAULT_COUNTS`, Kalibrierungsblöcke `CALIBRATION_DEFAULTS` (Mindestgröße 50); Seeds der Generatoren. |
| P10 | Offene Punkte | Export ganzer Trainer-Sitzungen durch den PokerTrainer; EV mit Folgeentscheidungen; unabhängige Regelquelle; eigenständiges System C außerhalb dieses Repositorys. |
