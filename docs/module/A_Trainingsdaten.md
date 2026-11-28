# Modul A – Trainingsdaten und Datenimport

| Nr. | Punkt | Inhalt |
|---|---|---|
| 1 | Bezeichnung, ID | Trainingsdaten und Datenimport, `PAI-A` (Version siehe Nr. 18) |
| 2 | Aufgabenbereich | Einheitliches Handformat, regelgetreue Prüfung jeder Hand, Import abgeschlossener Hände aus dem PokerTrainer, synthetische Trainingsdaten mit bekannter Wahrheit. |
| 3 | Implementierte Funktionen | Regel-Engine `HandState` (Antes, Blinds, Heads-up-Regel, Mindest-Raise, unvollständige All-in-Raises inkl. TDA-Regel 49-A für kumulierte kurze All-ins, kurzer Big Blind, Side Pots, Rückgabe nicht gecallter Einsätze, ungerade Chips); `validateHand` (Struktur, Karten, Regeln inkl. aller Felder jeder Aktion, Chip-Erhaltung, Auszahlung: ohne Showdown exakt, mit Showdown Pot-Zerlegung und Berechtigung, bei bekannten Karten exakte Gewinner); `walk`; `fromPokerTrainerBackup`; Simulator `playHand`, `generate` mit Spielertypen (tag, nit, lag, fish, maniac, calling, random), Strategiewechseln (`shiftAt`), eingebauten Mustern (`limpStrong`, `cbetBySuit`), Mucken von Verlierern (`muckLoser`, erzeugt Selection Bias), Tischrotation; seit 0.2.0 JSON Lines mit Pseudonymisierung und gzip (`src/data/jsonl.js`); seit 0.3.0 Gegnerfamilien mit eigenem Zustand (`src/sim/families.js`: eq, polar, tilt, spr, mimic) und getrennte Gegner-Pools (`tools/pools-0.3.js`, 0.4.0: `tools/pools-0.4.js` mit `val04`). |
| 4 | Eingabedaten | PokerTrainer-Sicherung (`format: "PokerTrainer-Backup"`, Version 2); Handhistorie als JSON Lines `pai.hands.jsonl/1` (auch gzip, nur mit Berechtigung, Import über Modul D `importHistory`); Simulator-Konfiguration (Seed, Spieler bzw. Gegnerfamilien, Anzahl Hände, Blinds, Ante, Stacks). |
| 5 | Ausgabedaten | Hände im Format `pai.hand/1` (siehe `src/data/hand.js`), Fehlerprotokoll je abgelehnter Hand bzw. Zeile; JSON Lines (optional pseudonymisiert, gzip); synthetische Hände zusätzlich mit Feld `oracle` (alle Hole Cards) nur für Referenztests. |
| 6 | Algorithmen | Zustandsmaschine je Setzrunde mit Zähler voller Raises (Raise-Recht nur nach neuem vollen Raise); Side Pots über Beitragsstufen lebender Spieler; Agenten mit Perzentil-Schwellen und Handmerkmalen. |
| 7 | Mathematische Grundlagen | Chip-Erhaltung Σ Auszahlung + Rake = Σ Einsätze; Showdown über `evaluate`. |
| 8 | Abhängigkeiten | Basis `src/core` (12 Importe), C `src/math` (8 Importe: Bewertung, Ranges, Board) – laut `node tools/deps.js`, keine Zyklen. Verwendet von D/I, E, F, G, H. |
| 9 | Technologien | JavaScript; PokerTrainer-Engine nur als Testorakel (`tools/pokertrainer-cross.cjs`), nicht zur Laufzeit. |
| 10 | Leistungsfähigkeit | Simulator ≈ 10.000 Hände/s; Prüfung einer Hand < 0,1 ms. |
| 11 | Bekannte Schwachstellen | Antes werden geprüft, aber PokerTrainer liefert keine; Dead Button und Straddle nicht unterstützt; kurzer Big Blind: Mitspieler müssen den vollen BB callen (übliche Regel); der Simulator nutzt dieselbe Regel-Engine wie die Prüfung (selbstbezüglich) – unabhängig geprüft nur über handgerechnete Fälle und die PokerTrainer-Querprüfung; bei Rake werden Gewinner nur grob geprüft; TXT/CSV/XML-Hand-Histories noch ohne Adapter. |
| 12 | Nutzungsgrenzen | Nur eigene Trainings- und Simulationsdaten oder Dateien, deren Analyse erlaubt ist. |
| 13 | Fehlerbehandlung | Jede Hand wird einzeln geprüft; fehlerhafte Hände werden mit Grund protokolliert und nie teilweise übernommen; Fold/Check mit Betrag, unbekannte Felder, unsichere IDs ⇒ Ablehnung. |
| 14 | Datenschutz | Namen werden auf zulässige Zeichen begrenzt; Spieler-IDs bleiben in ihrem Identitätsraum (`ns`). |
| 15 | Erweiterungen | Adapter für weitere Formate (gleiche Zielstruktur), Turniere/ICM, Straddles. |
| 16 | Automatisierte Tests | `tests/unit/data.test.js` (15 Tests: A1-Regeln, A2 handgerechnete Fälle, A3, A4, A1/A5, Prüfbefunde H-1, N-1, N-2, M-1), `tests/unit/import.test.js` (I8-1…4), `tests/unit/audit2.test.js` (P2-M1, P2-N10), `tests/unit/v03-import.test.js` (V3-I1…I6), `tests/unit/v03-strategy.test.js` (V3-F1 Gegnerfamilien, V3-P1 Pools), `tests/unit/v04-pools.test.js` (V4-P0), Langläufer `tests/long.js` A1 und AX (Querprüfung `tools/pokertrainer-cross.cjs`). |
| 17 | Erreichte Ergebnisse | Laut [Testprotokoll](../TESTPROTOKOLL.md) (27.11.2026): A1 ✅ 120.000 Hände (6er und 9er mit Ante): 0 Regelverstöße, 0 Chipfehler, 0 ungültige (37.429 Showdowns, 6.150 All-ins); AX ✅ 3.000 mit der PokerTrainer-Engine erzeugte Hände (701 All-ins, 49 Side Pots, 22 Split Pots) von der eigenen Regel-Engine ohne Abweichung geprüft und importiert; A2 ✅ handgerechnete Side-Pot-, Rückgabe- und Split-Fälle; A3 ✅ Referenzsicherung vollständig; A4 ✅; A5 ✅; Import I8-1…4, V3-I1…I6 ✅; Gegnerfamilien V3-F1 ✅; Pools V3-P1, V4-P0 ✅. |
| 18 | Version | 0.4.0 (Entwicklungsfassung; Funktionsumfang seit 0.3.0 unverändert, neu nur der Pool `val04`) |
| 19 | Quellcode | `src/data/state.js`, `hand.js`, `jsonl.js`, `adapters/pokertrainer.js`, `src/sim/table.js`, `players.js`, `generate.js`, `families.js`; Werkzeuge `tools/pokertrainer-cross.cjs`, `tools/pt-fixture.cjs`, `tools/scale-test.js`, `tools/pools-0.3.js`, `tools/pools-0.4.js` |
| 20 | Für Nichtprogrammierer | Hier kommen die Hände ins System. Jede Hand wird wie von einem strengen Dealer nachgespielt: Wer war dran, durfte er so viel setzen, stimmt der Pot, hat der Richtige gewonnen? Was nicht stimmt, wird abgelehnt und protokolliert. Außerdem kann das Modul beliebig viele Übungshände mit Computergegnern erzeugen, deren Spielweise wir genau kennen – so lässt sich prüfen, ob das System diese Spielweise richtig erkennt. |

## Änderungen in 0.2.0 (27.11.2026)

Neu: JSON-Lines-Import/-Export mit Fehlermeldung je Zeile, Herkunftsangaben (file, importedAt), Pseudonymisierung mit geheimem Salz (`src/data/jsonl.js`), gzip-Kompression; Skalierungswerkzeug `tools/scale-test.js` (blockweise Erzeugung bis 1 Mio. Hände); `validateHand` prüft Auszahlungen bei verdeckten Karten exakt (P2-M1); Simulator-Bots behalten das Draw-Verhalten 0.1.0 (Option `legacyBoardStraights`). Tests: `tests/unit/import.test.js` (I8-1…4), `tests/unit/audit2.test.js`.

## Änderungen in 0.3.0 (27.11.2026)

**Importarchitektur für historische Handdaten (Arbeitspaket 10)** – `src/memory/import-history.js` (`importHistory`), Oberfläche
„Daten → Handhistorie“, Tests `tests/unit/v03-import.test.js` (V3-I1…I6) und E2E „Import Handhistorie …“.

| Stufe | Umsetzung |
|---|---|
| Berechtigung | Import nur mit ausdrücklicher Bestätigung (`authorized: true`, in der Oberfläche Pflicht-Häkchen); Zweck wird protokolliert. Daten fremder Plattformen sind nicht vorgesehen: nur Herkunft `import`, `training`, `simulation`. |
| Größe und Lesbarkeit | Grenze 512 MB je Datei, 200.000 Zeichen je Zeile; gzip wird an den ersten Bytes erkannt; ungültiges UTF-8 ⇒ Abbruch mit Meldung |
| Validierung | je Zeile: JSON, Format `pai.hand/1`, Regel-Engine, Auszahlung (`validateHand`); Fehler mit Zeilennummer, nie repariert; Kopfzeile und Zeilenzahl werden abgeglichen |
| verdeckte Information | Hände mit `oracle` (verdeckte Karten der Simulation) werden abgelehnt |
| Anonymisierung | optional, in der Oberfläche voreingestellt: Pseudonymisierung (gesalzener SHA-256 je Spieler, Namen und Dateiname entfernt; Salz einmal je Browser zufällig, im Bericht nur ein Fingerabdruck). Ausdrücklich **keine** Anonymisierung: Hände bleiben über Zeit, Stacks und Ablauf verknüpfbar. |
| Dubletten | über ID und Inhalts-Prüfsumme (ohne Importmetadaten): gleiche Hand ⇒ Dublette; gleiche ID mit anderem Inhalt ⇒ Konflikt, das Original bleibt |
| Herkunft | SHA-256 der Datei, Dateiname ohne Pfad (bei Pseudonymisierung keiner), Importzeit in `source.importedAt`, Protokolleintrag `import` im Speicher-Log |
| Prüflauf | `dryRun`: alle Prüfungen ohne Schreiben, meldet zusätzlich, wie viele Hände bereits gespeichert sind |
| Ergebnis | Bericht `pai.import-report/1` (Zählwerte, Hinweise, erste 1.000 Fehler) |

Neue Gegnerfamilien für Simulation und Tests (`src/sim/families.js`, Arbeitspakete 5–7): `eq` (Equity-Schwellen), `polar`
(polarisiertes Setzen), `tilt` (Verhaltenswechsel nach Verlusten), `spr` (vom Stack-zu-Pot-Verhältnis abhängig), `mimic` (ahmt die
Aggression des Gegners nach). Alle mit eigenem, über Hände erhaltenem Zustand (L-43) und ohne Zugriff auf verdeckte Karten anderer
Spieler; Regelkonformität geprüft (V3-F1). Pools mit getrennten IDs: `tools/pools-0.3.js` (V3-P1).

Grenzen: Der Import liest die Datei vollständig in den Arbeitsspeicher (bis 512 MB); für größere Bestände in Teile aufteilen.
Andere Handhistorien-Formate (Textformate von Pokerseiten) werden bewusst nicht unterstützt.

## Pflichtangaben (Stand 0.4.0, Arbeitspaket 14, 28.11.2026)

Zehn Pflichtpunkte nach Arbeitspaket 14 (geprüft mit `node tools/module-docs.js --check` und Test V4-U3). Testergebnisse nur aus tatsächlich ausgeführten Läufen: `npm test` vom 28.11.2026 (286 Tests, Zählung je Datei mit `tools/test-files-reporter.mjs`, `tests/results/unit-files.json`); ältere Läufe sind mit Datum und Ergebnisdatei genannt und in diesem Arbeitspaket nicht wiederholt. Prüftabelle aller Module: [README.md](README.md).

| Nr. | Punkt | Inhalt |
|---|---|---|
| P1 | Zweck | Einheitliches Handformat `pai.hand/1`, regelgetreue Prüfung jeder Hand, Import abgeschlossener Hände aus dem eigenen PokerTrainer und synthetische Trainings- und Testdaten mit bekannter Wahrheit (Simulator, Gegnerfamilien, getrennte Spielergruppen `dev`/`val`/`test`). |
| P2 | Eingaben | PokerTrainer-Sicherung (`PokerTrainer-Backup`, Version 2 und 3), Ereignisstrom „PokerTrainer-Ereignisse“ Schema 1 (ab PokerTrainer 2.2, nur `observed.publicView`), Handhistorie JSON Lines `pai.hands.jsonl/1` (auch gzip; Import nur mit Berechtigung über `importHistory`, Modul D/I), Simulator-Konfiguration (Seed, Spieler bzw. Gegnerfamilien, Handzahl, Blinds, Ante, Stacks). |
| P3 | Ausgaben | Geprüfte Hände `pai.hand/1` (öffentliche Sicht über `publicView`; synthetische Hände zusätzlich mit `oracle` nur für Referenztests – `memory/ingest` entfernt es), Fehlerprotokoll je abgelehnter Hand bzw. Zeile mit Grund, Entscheidungen des Ereignisstroms, JSON Lines (optional pseudonymisiert, gzip). |
| P4 | Schnittstellen | `HandState`, `validateHand`, `walk`, `positions`, `publicView` (`src/data/state.js`, `hand.js`); `handsToJsonl`, `parseHandsJsonl`, `pseudonymizeHand`, `gzipText`/`gunzipText` (`jsonl.js`); `fromPokerTrainerBackup`, `convertHand` (`adapters/pokertrainer.js`); `fromPokerTrainerEvents`, `convertDecision` (`adapters/pokertrainer-events.js`); `generate`, `playHand`, `PLAYER_TYPES`, `FAMILIES`, `familyPlayer` (`src/sim/*`). |
| P5 | Abhängigkeiten | Laut `node tools/deps.js` (28.11.2026): Basis (13 Importe), C (8: Bewertung, Ranges, Board); keine Laufzeitbibliotheken, keine Zyklen. Verwendet von D/I, E, F, G, H. Die PokerTrainer-Engine dient nur als Testorakel (`tools/pokertrainer-cross.cjs`). |
| P6 | Verfahren (method) | Kein `method`-Feld: Prüfung und Import sind deterministische Regelprüfungen (keine Schätzung); Showdown-Gewinner über `evaluate` (Modul C, exakt); der Simulator erzeugt Daten mit seedbarem Zufall (`src/core/rng.js`). |
| P7 | Grenzen | Dead Button, Straddle, Turniere/ICM nicht unterstützt; Antes geprüft, vom PokerTrainer aber nicht geliefert; Simulator und Prüfung nutzen dieselbe Regel-Engine (unabhängig nur über handgerechnete Fälle und die PokerTrainer-Querprüfung); TXT/CSV/XML-Handhistorien ohne Adapter. Zulässig nur eigene Trainings- und Simulationsdaten oder Dateien mit Analyseberechtigung. |
| P8 | Tests mit Ergebnis | `npm test` 28.11.2026: `data.test.js` 15/15, `import.test.js` 4/4, `v03-import.test.js` 6/6, `v04-integration.test.js` 7/7 (Sicherung 3 und Ereignisstrom PokerTrainer 2.3.0), `v04-pools.test.js` 1/1, `v04-final-pool.test.js` 4/4 – alle bestanden. Langläufer A1 (120.000 Hände, 0 Regel- und Chipfehler) und AX (3.000 PokerTrainer-Hände ohne Abweichung) zuletzt am 27.11.2026 bestanden (`tests/results/long.json`), hier nicht erneut ausgeführt. |
| P9 | Konfiguration | Simulator: `generate({seed, players, hands, fixedTable, muckLoser, …})`, Spielertypen und Parameter (`makeParams`), Gegnerfamilien (`src/sim/families.js`), Spielergruppen in `tools/pools-0.3.js`, `tools/pools-0.4.js`; Import: `authorized`, Pseudonymisierung mit Salz, `dryRun`, Grenzen `IMPORT_LIMITS` (Modul D/I). |
| P10 | Offene Punkte | Adapter für weitere Formate; Straddle und Dead Button; Querprüfung des Simulators mit einer zweiten unabhängigen Regel-Engine (derzeit nur PokerTrainer-Engine und handgerechnete Fälle). |
