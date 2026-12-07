# Übernahme aus dem Ausgangsprojekt

Stand: 07.12.2026 · Ausgangscommit `6b85b8cba6c0acae34f9d738f0547935cf2db5f4` (Zweig `entwicklung/0.4.0`, PAI 0.6.0-dev).
Maschinenlesbarer Nachweis je Datei: `HERKUNFT.json` (Quelle, Git-Blob der Quelle, Zustand). Prüfung: `node tools/herkunft.mjs --pruefen`
(Teil von `npm run check`) – jede verzeichnete Quelle muss im Ausgangscommit mit genau dieser Blob-Kennung existieren.

Zählung (aus `HERKUNFT.json`, Stand Messcommit E1′): 88 übernommene Dateien – 50 unverändert, 34 angepasst, 4 am gleichen Pfad neu
geschrieben (angepasst zählt auch Dokumente und Bestandstests mit geänderten Importpfaden).
Von 1.683 Dateien des Ausgangscommits wurden damit rund 5 % übernommen; alles Übrige blieb im Ausgangsprojekt und wurde dort nicht verändert.

## Grundsatz

Übernommen wurde nur, was eine der Aufgaben des Handarchivs (Aufzeichnung, Offline-Auswertung, Archiv, Profile, Rückblick, Export)
unmittelbar braucht, und nur in der jeweils geprüften Fassung (Bestandstests laufen mit: `tests/unit/bestand-*.test.js`).
Ob eine Datei im Programm erreicht wird, prüft `tools/deps.mjs` (Regel R7); nicht erreichte Programmdateien werden entfernt.

## Unverändert übernommen (Auswahl)

| Bereich | Dateien | Zweck im Handarchiv |
|---|---|---|
| Karten, Zufall, Hash | `src/core/cards.js`, `rng.js`, `hash.js` | Grundlagen (Zufall nur über `rng.js`) |
| Mathematik | `src/math/evaluator.js`, `equity.js`, `odds.js`, `ranges.js`, `board.js`, `statistics.js` | Equity und Wilson-Intervalle für Rückblick und Profile (`method`-Kennzeichnung bleibt) |
| Gegnergedächtnis | `src/memory/extract.js`, `profile.js`, `migrate.js`, Backends `dict-v1.js`, `fs-retry.js`, `memory.js` | Kennzahlen mit Gelegenheiten, Migration mit Sicherung |
| Muster/Wechsel | `src/patterns/change.js`, `targeted.js` | Wechselerkennung (GLR); `targeted.js` (e-CUSUM) nur in Bestandstests |
| Bilderkennung | `src/vision/reconstruct.js`, `regions.js`, `image.js`, `to-memory.js`, `recording.js` | Bildbereiche, Rekonstruktion, Aufzeichnungsformat im Speicher |
| Lizenztexte | `desktop/licenses/*` | Drittanbieter-Lizenzen der Texterkennung |
| Referenzen/Testdaten | `tests/reference/*` (nur Teile, teils angepasst), `tests/fixtures/*`, `tests/vision/*` | Bestandstests. **Berichtigt in K2 (Gegenprüfung):** Die Python-Gegenproben des Ausgangscommits (`cross_check.py`, `sir_check.py`, `system_c_cross.py`) wurden **nicht** übernommen; `pokerth-log.js` und `pokerth-reader.js` sind angepasste Adapter. Programm und Messreferenz nutzen dieselbe Handbildung (`src/data/build-hand.js`) – siehe Abnahmekriterien 0.2.0 (Unabhängigkeit der Referenz) |

## Angepasst (mit Grund)

| Datei | Änderung | Grund |
|---|---|---|
| `src/core/version.js` | Produktname, Version `0.1.0-rc.5` (Freigabekandidat), Kennung `de.pai.handarchiv`, Formatversionen | eigene Anwendungskennung (Auftrag: eindeutige Kennung, eigener Datenbereich) |
| `src/data/build-hand.js` | optionales Feld `heroCards` (nur bei Muster `AhKd`) | eigene Karten aus dem Bild in die Hand übernehmen, wenn sicher erkannt |
| `src/vision/textlog-run.js` | eigene Karten nur bei ≥ 2 übereinstimmenden Bildern und ≥ 80 % Übereinstimmung; Rückgabe `segments` | keine erfundenen Karten; Teilbeobachtungen und Datenqualität brauchen jedes Protokollsegment mit Ergebnis |
| `src/vision/textlog.js` | Lücken und unlesbare Zeilen je Straße; Aktionsart `to` („Raise auf“) → gesetzte Chips; Button aus Handkopf muss zur Dealer-Marke passen; Kommentar ohne Adapterpfad | Teilbeobachtungen nur aus lückenlosen Straßen; Grammatiken anderer Trainer (Gesamteinsatz statt Zuwachs); zusätzliche Widerspruchsprüfung |
| `src/memory/memory.js` | `deleteHands(ids)` mit vollständiger Neuberechnung | kontrollierte Löschung einer Aufzeichnung (Auftrag: kontrollierte Löschung) |
| `src/memory/backends/sqlite.js` | `pruneOrphans()` | Spieler ohne Hände nach einer Löschung entfernen (Integrität) |
| `src/memory/dedup.js` | Hände mit absolutem Aufnahmebeginn und > 10 min Abstand sind verschieden | Trainer zählen Handnummern bei jedem Start neu; ohne diese Regel würden gleich verlaufende Hände zweier Sitzungen fälschlich als Dublette verworfen |
| `src/vision/png.js` (aus `tests/vision/png.js`) | wird Laufzeitbaustein; nimmt `Uint8Array` an; Längen- und Größenprüfung, begrenztes Entpacken | Bilder der Aufzeichnungsdatei kommen als `Uint8Array` aus `node:sqlite` (L-H01); Eingaben aus Importen sind nicht vertrauenswürdig |
| `app/calibrate-ui.js` | Bereiche auch im Schritt „Aktionen“ aufziehen | Protokollbereich wird dort eingerahmt |
| `src/vision/recognize.js`, `layout.js` | Zahlen mit Lücken und Zeilensuche (L-H09, L-H10), Board als Kartenreihe in einem Band (L-H16), fremde Randtinte im Kartenfeld entfernen (L-H18); zugehörige, optionale Profilfelder mit Prüfung | Karten und Beträge der Trainer PokerTH und PokerTrainer sicher lesen; ohne die Felder verhält sich die Erkennung wie im Ausgangsprojekt |
| `src/vision/ocr-log.js` | Ausschnitt-Vergleich `logCrop`/`sameCrop` (L-H14) | unveränderter Protokollbereich wird nicht erneut gelesen (Auswertungsdauer) |
| `src/capture/rec-store.js` | Kopfwert `start` = Wanduhrzeit des ersten Bildes (L-H12) | Zeitbezug der Bilder unabhängig von der Dauer des Freigabedialogs |
| `src/capture/recorder.js` | PNG synchron mit `toDataURL` statt `toBlob` (L-H20) | `toBlob` wartet auf Leerlaufphasen der Seite; ohne sie wurden zwei Drittel der Bilder übersprungen |
| `docs/ARCHITEKTUR.md`, `LERNPROTOKOLL.md`, `ABNAHMEKRITERIEN.md`, `LIZENZEN.md`, `README.md` | neu für das Handarchiv geschrieben; `HERKUNFT.json` führt sie, weil das Ausgangsprojekt Dateien gleichen Namens hat | eigene Dokumentation |
| `package.json`, `package-lock.json`, `.gitignore` | eigener Name, nur zwei Laufzeitabhängigkeiten (`tesseract.js`, `@tesseract.js-data/eng`), keine Entwicklungsabhängigkeiten | Auftrag: keine ausgeschlossenen Funktionen als Laufzeitabhängigkeit |
| `desktop/licenses/README.md` | Node-Pfad statt Browser-Bündel; buffer/ieee754/base64-js entfallen | Lizenzübersicht muss dem ausgelieferten Inhalt entsprechen |
| `tests/sim/*` (aus `src/sim/*`), `tests/reference/pokerth-*.js` (aus `src/data/adapters/*`), `tests/unit/bestand-*` | nur Importpfade | Simulation und Trainer-Adapter sind im Handarchiv **Testwerkzeuge**, kein Programmcode |

## Am gleichen Pfad neu geschrieben

| Datei | Was aus dem Ausgangsprojekt stammt |
|---|---|
| `desktop/main.cjs` | Grundmuster: `app://`-Protokoll, CSP, Netzsperre, Einzelinstanz, Datenordner. Neu: ein IPC-Kanal mit Auftragslisten, Aufnahmesperre, Auswertungswarteschlange in Threads, Archivdienst. Entfallen: Trainerfenster, Betriebsarten, PokerTH-Kanal, Coach |
| `desktop/preload.cjs` | Grundmuster Kontextisolation; neue, kleinere Auftragsliste |
| `app/index.html`, `app/app.css` | Markup des Kalibrierungsassistenten aus `app/offline.html`; sonst neue Oberfläche mit 10 Bereichen |

## Nicht übernommen (Gruppen)

| Ausgangsprojekt | Grund |
|---|---|
| `src/strategy/*`, `src/coach/*`, `src/modes/*`, `app/coach-worker.js`, `app/main.js` | Strategie, Coach, Betriebsarten, Live-Empfehlungen – ausdrücklich ausgeschlossen |
| `src/ml/*`, `models/*`, `tools/ml/*` | ML-Modelle/Gewichte – nicht nötig, ausgeschlossen |
| `src/benchmark/*`, `tools/strategy-*`, `tools/pools-*`, `src/sim/families.js` | große Simulations- und Vergleichsumgebungen – ausgeschlossen |
| `src/data/adapters/pokertrainer*.js`, `registry.js`, `desktop/trainer-preload.cjs` | Ereignisschnittstelle zum PokerTrainer – darf keine Voraussetzung sein |
| `desktop/pokerth-worker.cjs`, `src/data/adapters/pokerth-*.js` (als Programmcode) | Trainerbezug im Programmcode; PokerTH ist im Handarchiv ein reines Datenprofil (`src/layouts/pokerth-1.1/`), die Adapter dienen nur noch als unabhängige Referenz in Tests |
| `src/memory/backends/indexeddb.js`, `idb-migration.js`, `ipc-*.js`, `src/data/jsonl.js` | Browser-Speicher und IPC-Speicherpfad des Ausgangsprojekts; das Handarchiv hat einen eigenen Archivdienst (R7: unerreicht, entfernt) |
| `src/memory/import-history.js`, `src/patterns/hypotheses.js`, `miner.js`, `src/tables/manager.js`, `src/math/data/eq169.js` | nicht erreicht (Importe fremder Handhistorien, Hypothesen-Miner, Mehrtischverwaltung, vorberechnete Tabelle) |
| `vision/*` (Python), `tools/ocr/*`, `tools/calibration/*`, `tools/test6/*` | Forschungs- und Messwerkzeuge; der strategische Abschlusstest test6 wurde weder übernommen noch ausgeführt |
| `docs/*` (79 Dateien), `tests/results/*` (1.230 Dateien) | Berichte und Ergebnisse des Ausgangsprojekts; das Handarchiv hat eigene Dokumentation |

Mehrtisch: nicht freigegeben (eine Aufzeichnung = ein Tisch; eine zweite gleichzeitige Aufnahme lehnt der Hauptprozess ab). Vorbereitet ist,
dass jede Sitzung an genau eine Aufzeichnung und einen Kontext gebunden ist (`ha_sitzungen.aufnahme`, `kontext`) und Hände wie
Teilbeobachtungen die Sitzungskennung tragen; mehrere Tische ließen sich als getrennte Aufzeichnungen je Bildschirmbereich abbilden,
ohne das Archivformat zu ändern. Ein eigenes Tischfeld gibt es nicht.
