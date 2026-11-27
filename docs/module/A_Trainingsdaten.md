# Modul A – Trainingsdaten und Datenimport

| Nr. | Punkt | Inhalt |
|---|---|---|
| 1 | Bezeichnung, ID | Trainingsdaten und Datenimport, `PAI-A`, Version 0.1.0 |
| 2 | Aufgabenbereich | Einheitliches Handformat, regelgetreue Prüfung jeder Hand, Import abgeschlossener Hände aus dem PokerTrainer, synthetische Trainingsdaten mit bekannter Wahrheit. |
| 3 | Implementierte Funktionen | Regel-Engine `HandState` (Antes, Blinds, Heads-up-Regel, Mindest-Raise, unvollständige All-in-Raises inkl. TDA-Regel 49-A für kumulierte kurze All-ins, kurzer Big Blind, Side Pots, Rückgabe nicht gecallter Einsätze, ungerade Chips); `validateHand` (Struktur, Karten, Regeln inkl. aller Felder jeder Aktion, Chip-Erhaltung, Auszahlung: ohne Showdown exakt, mit Showdown Pot-Zerlegung und Berechtigung, bei bekannten Karten exakte Gewinner); `walk`; `fromPokerTrainerBackup`; Simulator `playHand`, `generate` mit Spielertypen (tag, nit, lag, fish, maniac, calling, random), Strategiewechseln (`shiftAt`), eingebauten Mustern (`limpStrong`, `cbetBySuit`), Mucken von Verlierern (`muckLoser`, erzeugt Selection Bias), Tischrotation. |
| 4 | Eingabedaten | PokerTrainer-Sicherung (`format: "PokerTrainer-Backup"`, Version 2); Simulator-Konfiguration (Seed, Spieler, Anzahl Hände, Blinds, Ante, Stacks). |
| 5 | Ausgabedaten | Hände im Format `pai.hand/1` (siehe `src/data/hand.js`), Fehlerprotokoll je abgelehnter Hand; synthetische Hände zusätzlich mit Feld `oracle` (alle Hole Cards) nur für Referenztests. |
| 6 | Algorithmen | Zustandsmaschine je Setzrunde mit Zähler voller Raises (Raise-Recht nur nach neuem vollen Raise); Side Pots über Beitragsstufen lebender Spieler; Agenten mit Perzentil-Schwellen und Handmerkmalen. |
| 7 | Mathematische Grundlagen | Chip-Erhaltung Σ Auszahlung + Rake = Σ Einsätze; Showdown über `evaluate`. |
| 8 | Abhängigkeiten | `src/core`, `src/math` (Bewertung, Ranges, Board). |
| 9 | Technologien | JavaScript; PokerTrainer-Engine nur als Testorakel (`tools/pokertrainer-cross.cjs`), nicht zur Laufzeit. |
| 10 | Leistungsfähigkeit | Simulator ≈ 10.000 Hände/s; Prüfung einer Hand < 0,1 ms. |
| 11 | Bekannte Schwachstellen | Antes werden geprüft, aber PokerTrainer liefert keine; Dead Button und Straddle nicht unterstützt; kurzer Big Blind: Mitspieler müssen den vollen BB callen (übliche Regel); der Simulator nutzt dieselbe Regel-Engine wie die Prüfung (selbstbezüglich) – unabhängig geprüft nur über handgerechnete Fälle und die PokerTrainer-Querprüfung; bei Rake werden Gewinner nur grob geprüft; TXT/CSV/XML-Hand-Histories noch ohne Adapter. |
| 12 | Nutzungsgrenzen | Nur eigene Trainings- und Simulationsdaten oder Dateien, deren Analyse erlaubt ist. |
| 13 | Fehlerbehandlung | Jede Hand wird einzeln geprüft; fehlerhafte Hände werden mit Grund protokolliert und nie teilweise übernommen; Fold/Check mit Betrag, unbekannte Felder, unsichere IDs ⇒ Ablehnung. |
| 14 | Datenschutz | Namen werden auf zulässige Zeichen begrenzt; Spieler-IDs bleiben in ihrem Identitätsraum (`ns`). |
| 15 | Erweiterungen | Adapter für weitere Formate (gleiche Zielstruktur), Turniere/ICM, Straddles. |
| 16 | Automatisierte Tests | `tests/unit/data.test.js` (11 Tests), `tests/long.js A1`, Querprüfung `tools/pokertrainer-cross.cjs`. |
| 17 | Erreichte Ergebnisse | A1 ✅ 120.000 Hände (6er und 9er mit Ante): 0 Regelverstöße, 0 Chipfehler, 0 ungültige; A2 ✅ handgerechnete Side-Pot-, Rückgabe- und Split-Fälle; A3 ✅ Referenzsicherung vollständig; zusätzlich 3.000 mit der PokerTrainer-Engine erzeugte Hände (710 All-ins, 53 Side Pots, 26 Split Pots, zufällige Raise-Höhen) von der eigenen Regel-Engine ohne Abweichung geprüft; A4 ✅; A5 ✅. |
| 18 | Version | 0.3.0 (Entwicklungsfassung) |
| 19 | Quellcode | `src/data/state.js`, `hand.js`, `adapters/pokertrainer.js`, `src/sim/table.js`, `players.js`, `generate.js` |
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
