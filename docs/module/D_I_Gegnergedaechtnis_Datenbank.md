# Module D und I – Persistent Opponent Memory und Database Management

| Nr. | Punkt | Inhalt |
|---|---|---|
| 1 | Bezeichnung, ID | Persistent Opponent Memory `PAI-D` und Database Management `PAI-I`, Version 0.1.0, Speicherformat 1, Profilformat 1 |
| 2 | Aufgabenbereich | Dauerhaftes Profil je Spieler aus allen geprüften Beobachtungen; sichere, versionierte, prüfbare Speicherung. |
| 3 | Implementierte Funktionen | `OpponentMemory.open/ingest/profile/rawProfile/players/handsOf/rebuildPlayer/rebuild/verify/deletePlayer/exportBackup/importBackup`; 33 Kennzahlen (`STAT_DEFS`) je Gelegenheit, zusätzlich je Position; Einsatzgrößen-Verteilungen; Aktionslinien; alle aufgedeckten Hände; Sichten lifetime/recent/timed/session; Bayes-Glättung mit Populations-Prior; Belastbarkeitsstufen; Backends Memory, SQLite, IndexedDB; Migrationen mit Sicherung davor. |
| 4 | Eingabedaten | Geprüfte Hände `pai.hand/1` beliebiger Quellen. |
| 5 | Ausgabedaten | Profilsicht: je Kennzahl x, n, Rate, Wilson-95-%-Intervall, Belastbarkeit, geglätteter Wert und Prior, recent/timed/session-Rate; je Position; Größen, Linien, aufgedeckte Hände, Quellen mit Anzahl, erste/letzte Beobachtung, Sitzungen. |
| 6 | Algorithmen | Ereignisbasiert: Rohdaten unveränderlich, Profile inkrementell; verspätete ältere Hände ⇒ chronologische Neuberechnung des Spielers; zeitgewichtete Zähler „lazy" verzinst (Halbwertszeit 300 Hände bzw. 30 Tage); SHA-256 über kanonisches JSON; Dubletten = gleiche ID und Inhalts-Prüfsumme (ohne Import-Metadaten Datei/Zeit/App-Version), Konflikt = gleiche ID, anderer Inhalt; Reihenfolge überall (Zeitstempel, ID); nach einem Schreibfehler heilt der nächste Import durch Neuberechnung, nach einem Absturz das nächste Öffnen. |
| 7 | Mathematische Grundlagen | Wilson-Intervall; Beta-Binomial-Glättung (Prior = Populationsrate, Stärke 10 Gelegenheiten); exponentielle Gewichtung w = 0,5^(Abstand/Halbwertszeit); Belastbarkeit über halbe Intervallbreite (≤ 0,05 belastbar, ≤ 0,10 mittel, sonst schwache Tendenz, n = 0 keine Daten). |
| 8 | Abhängigkeiten | `src/data` (Prüfung, walk), `src/math` (Intervalle, Board), `src/core/hash.js`. |
| 9 | Technologien | node:sqlite (Node 22, experimentell gekennzeichnet), IndexedDB (Browser; Tests mit fake-indexeddb), WebCrypto SHA-256. |
| 10 | Leistungsfähigkeit | 5.000 Profile, 100.000 Hände (SQLite): Aufnahme 52,6 s (0,53 ms/Hand inkl. vollständiger Prüfung), Profilabruf kalt Median 0,29 ms (p95 0,55), warm 0,10 ms, Handhistorie eines Spielers 1,2 ms, vollständige Integritätsprüfung 20 s, Datei 370 MB. |
| 11 | Bekannte Schwachstellen | Rohdaten unkomprimiert (≈ 3,7 MB/1.000 Hände); aufgedeckte Hände liegen im Profil-JSON (große Profile bei Millionen Händen); recent/timed werden bei Lieferung in Zeitreihenfolge exakt, sonst über Neuberechnung des Spielers; Identitäten werden nicht automatisch zusammengeführt (bewusst). |
| 12 | Nutzungsgrenzen | Nur simulierte und zur Analyse berechtigte Profile. Kennzahlen sind Beschreibungen beobachteten Verhaltens, keine Vorhersage. |
| 13 | Fehlerbehandlung | Ungültige Hände ⇒ `rejected` mit Grund; Konflikte ⇒ `conflicts`; Wiederherstellung nur in leeren Speicher, erst vollständige Prüfung, dann Schreiben, bei Fehler Speicher leeren; auch die Rohsicherung vor einer Migration ist wiederherstellbar; neuere Speicherversion als die Software ⇒ Abbruch; `verify()` prüft Prüfsummen, Gültigkeit, jedes Profil vollständig, fehlende Profile, Spieler-Index und Populationswerte. |
| 14 | Datenschutz | Identitätsräume (`ns/spielerId`) verhindern Verwechslung gleicher Namen; IDs mit dem reservierten Präfix `deleted-` werden abgelehnt. Gezielte Löschung in zwei Modi: `pseudonymize` (Standard) ersetzt den Spieler je Hand durch ein zufälliges Kennzeichen – über Platz, Stack-Verlauf und Zeit sind diese Hände aber wieder verknüpfbar, es ist also eine Pseudonymisierung; `remove-hands` löscht alle Hände mit dem Spieler (Kennzahlen anderer Spieler ändern sich). Danach physische Verdichtung (SQLite `secure_delete`, Checkpoint, `VACUUM`); ältere Sicherungsdateien enthalten den Spieler weiterhin. Im Browser (IndexedDB) ist die physische Löschung nicht steuerbar. Oracle-Daten werden nie gespeichert; alles bleibt lokal. |
| 15 | Erweiterungen | Kompression, eigene Tabelle für aufgedeckte Hände, manuelles Zusammenführen von Identitäten mit Protokoll, Export als CSV. |
| 16 | Automatisierte Tests | `tests/unit/memory.test.js` (15 Tests), `tests/long.js D2 D11`. |
| 17 | Erreichte Ergebnisse | D1 fünf handkonstruierte Szenarien, alle Zähler und Nenner exakt; D2 Überdeckung 97,2 % (172 von 177 Spieler-Kennzahl-Paaren); D3–D13 bestanden, darunter Persistenz über Prozessneustart (SQLite) und erneutes Öffnen (IndexedDB), physische Löschung, Wiederherstellung der Sicherung vor Migration, Heilung nach Schreibfehler; Werte im [Testprotokoll](../TESTPROTOKOLL.md). |
| 18 | Version | 0.3.0 (Entwicklungsfassung), Speicherformat 2, Profilformat 2, SQLite-Layout 2 |
| 19 | Quellcode | `src/memory/extract.js`, `profile.js`, `memory.js`, `migrate.js`, `backends/memory.js`, `backends/sqlite.js`, `backends/indexeddb.js`, `src/core/hash.js` |
| 20 | Für Nichtprogrammierer | Das ist das Gedächtnis. Jede Hand wird unverändert abgelegt und mit einem Fingerabdruck versehen. Daraus entsteht für jeden Gegner eine Karteikarte: wie oft er mitspielt, erhöht, aufgibt – immer mit der Angabe, wie viele Gelegenheiten es gab und wie sicher die Zahl ist. Die Karteikarte überlebt Neustarts, kann gesichert und wiederhergestellt werden und lässt sich jederzeit aus den Originalhänden neu schreiben. |

## Datenbankschema

Siehe [DATENBANKSCHEMA.md](../DATENBANKSCHEMA.md).

## Änderungen in 0.2.0 (27.11.2026)

Neu: alle Schreibvorgänge exklusiv (`_write`: Warteschlange je Instanz, Sperre je Speicher – SQLite `BEGIN IMMEDIATE` mit `busy_timeout`, Browser Web Locks), Zähler `generation` gegen veraltete Caches anderer Tabs/Prozesse (P2-H1); `needsRebuild` erst nach vollständiger Neuberechnung (P2-M4); absturzsichere Löschung mit `pendingDelete` (P2-N4); lineare Rohsicherung (P2-M3); Rohsicherungen werden geprüft (P2-N5); Namen ohne Prototyp-Fallen (P2-N11). Verhalten über die Zeit: `tools/memory-scenarios.js` (S1–S9, 7/9 bestanden). Speicherformat unverändert (Version 1), keine Migration nötig.

## Änderungen in 0.3.0 (27.11.2026)

**Rückkehr nach Pausen (S7) – Langzeitgedächtnis getrennt von aktueller Relevanz.** Nichts wird gelöscht: lifetime-Zähler,
erste/letzte Beobachtung, alle Rohdaten bleiben. Die neue **Relevanz-Sicht** (`rel`) gewichtet wie `recent` nach Händen
(Halbwertszeit 300) und beginnt nach jeder Pause ≥ 12 h einen neuen Abschnitt: Ältere Beobachtungen behalten das Gewicht w mit
Vorwert d = 0,2 + 0,8 · 0,5^(Tage/30) (1 Tag 0,98, 30 Tage 0,60, ≥ 1 Jahr 0,20); w wird aus der Verträglichkeit neuer und alter
Beobachtungen bayesianisch aktualisiert (Beta-Binomial, exakte Prior-Zellen; Prüfbefund A-1 behoben). Ohne Pause ist die Sicht
bitgleich mit 0.2.0 (`recent`; V3-R2). Das Gegnermodell der Strategie nutzt sie; die Oberfläche zeigt Langzeitgedächtnis und aktuelle
Relevanz getrennt. Grenze (A-6): w wird bei jeder Abfrage aus den abgeklungenen Zählern neu berechnet; die Relevanz-Rate einer selten
beobachteten Kennzahl kann sich dadurch ohne neue Beobachtung leicht in Richtung des alten Verhaltens verschieben.

**Datenbank (Arbeitspaket 9).** SQLite-Layout 2 (normalisierte Spielertabelle mit nie wiederverwendeten IDs, Index ohne Zeilen-ID,
komprimierte Datensätze mit festem Wörterbuch, Hash als 32 Byte) mit automatischer Migration und geprüfter Sicherung
(`VACUUM INTO`); Profile speichern die letzten 30 aufgedeckten Hände und 20 Pausen (Gesamtzahlen getrennt); Stichprobenprüfung
`verifySample` (zufälliger Versatz, nur Schlüssel geladen); gestreamte Integritätsprüfung; Kopie je Profil und Lieferung beim Import.
Messungen und Vergleich mit 0.2.0: [Datenbankbericht](../DATENBANK_BERICHT_0.3.md).

**Import historischer Daten (Arbeitspaket 10):** `importHistory` mit Berechtigung, Grenzen, Herkunftsprotokoll, Pseudonymisierung,
Prüflauf (Modul A).

**Prüfrunde 0.3.0 (Prüfer C):** Spieler-ID-Zwischenspeicher nach ROLLBACK (C-1), ehrliche Meldung der physischen Verdichtung
(C-2), Sicherung vor Layout-Migration (C-3), Leser sehen keine halb fortgeschriebenen Profile (C-4), beschädigte Datensätze werden
übersprungen und gemeldet (C-9), Stichprobe mit Prüfung der Parameter (C-10), Schutz vor neueren Layouts (C-13), keine verwaisten
Schlüssel (C-14). Tests: `tests/unit/v03-review-c.test.js`, Szenarien S7a–S14 (`docs/GEDAECHTNIS_KRITERIEN_0.3.md`).

## Pflichtangaben (Stand 0.4.0, Arbeitspaket 14, 28.11.2026)

Zehn Pflichtpunkte nach Arbeitspaket 14 (geprüft mit `node tools/module-docs.js --check` und Test V4-U3). Testergebnisse nur aus tatsächlich ausgeführten Läufen: `npm test` vom 28.11.2026 (286 Tests, Zählung je Datei mit `tools/test-files-reporter.mjs`, `tests/results/unit-files.json`); ältere Läufe sind mit Datum und Ergebnisdatei genannt und in diesem Arbeitspaket nicht wiederholt. Prüftabelle aller Module: [README.md](README.md).

| Nr. | Punkt | Inhalt |
|---|---|---|
| P1 | Zweck | Dauerhaftes Gegnergedächtnis (D): Profil je Spieler aus allen geprüften Beobachtungen, Relevanz nach Pausen, Langzeitgedächtnis ohne Löschen. Datenhaltung (I): unveränderliche Rohdaten, versionierte Formate mit Migration und Sicherung, Prüfung, Import, Export, gezielte Löschung. |
| P2 | Eingaben | Geprüfte Hände `pai.hand/1` beliebiger Quellen (Schnittstelle, Sicherung, JSON Lines mit Berechtigung); Sicherungen `pai-backup` zur Wiederherstellung in einen leeren Speicher. |
| P3 | Ausgaben | Profilsicht je Spieler: je Kennzahl x, n, Rate, Wilson-95-%-Intervall, Belastbarkeit, geglätteter Wert, „aktuell relevant“ und jüngste Rate; Positionen, Größen, Linien, aufgedeckte Hände, Sitzungen, erste/letzte Beobachtung; Prüfberichte (`verify`, `verifySample`), Speicherprotokoll, Sicherungen. |
| P4 | Schnittstellen | `OpponentMemory.open/ingest/profile/rawProfile/players/handsOf/verify/verifySample/deletePlayer/exportBackup/importBackup` (`memory.js`); `importHistory` (`import-history.js`); `extractHand`, `STAT_DEFS` (`extract.js`); `newProfile`, `viewProfile`, `relevanceCounts` (`profile.js`); `MIGRATIONS` (`migrate.js`); Backends `MemoryBackend`, `SqliteBackend`, `IndexedDbBackend`. Oberfläche: „Gegnergedächtnis“, „Datenverwaltung“ → „Datenbankdiagnose“. |
| P5 | Abhängigkeiten | Laut `node tools/deps.js` (28.11.2026): Basis (5 Importe), A (3), C (3); verwendet von E, F, G und der Oberfläche. Laufzeit: `node:sqlite` (Node 22) bzw. IndexedDB im Browser; Tests mit `fake-indexeddb` (Dev-Abhängigkeit). |
| P6 | Verfahren (method) | Beobachtete Zählungen sind exakte Zählwerte (in der Oberfläche „beobachtet“); geglättete und relevanzgewichtete Werte sind Modellschätzungen (Kategorie „geschätzt“, Beta-Binomial mit Populations-Prior); das Gedächtnis selbst führt kein eigenes `method`-Feld (Ergebnisse mit `method` entstehen in C und G). |
| P7 | Grenzen | Rohdaten unkomprimiert in IndexedDB (SQLite-Layout 2 komprimiert); Identitäten werden nicht automatisch zusammengeführt; Pseudonymisierung beim Löschen ist über Platz/Stack/Zeit verknüpfbar (Nr. 14); Kennzahlen beschreiben beobachtetes Verhalten, keine Vorhersage. Nur simulierte bzw. zur Analyse berechtigte Profile. |
| P8 | Tests mit Ergebnis | `npm test` 28.11.2026: `memory.test.js` 25/25, `audit2.test.js` 13/13, `review3.test.js` 5/5, `v03-memory.test.js` 13/13 (Relevanz V3-R1…R6), `v03-review-c.test.js` 8/8, `import.test.js` 4/4, `v03-import.test.js` 6/6, `v04-db.test.js` 16/16, `v04-chunks.test.js` 1/1 – alle bestanden. Langläufer D2 und D11 zuletzt 27.11.2026 bestanden (`tests/results/long.json`); Gedächtnisszenarien (`npm run scenarios`, `tests/results/memory-scenarios.json`, 27.11.2026) und Skalierung bis 1.000.000 Hände (`tests/results/scale-1000000.json`) hier nicht erneut ausgeführt. Oberfläche: E2E „Datenbankdiagnose“, „Integritätsprüfung“, „Stichprobenprüfung“, „Nach Neustart erhalten“ (Ergebnis in Modul H). |
| P9 | Konfiguration | `DEFAULTS` in `src/memory/profile.js` (Halbwertszeit 300 Hände bzw. 30 Tage, Sitzungslücke 4 h, Prior-Stärke 10, …); `IMPORT_LIMITS` (512 MB, Zeilenlänge, Fehlerliste) und `ALLOWED_ORIGINS` in `import-history.js`; Speicherversion `SCHEMA.store` und Profilformat `PROFILE_VERSION` (`src/core/version.js`, `profile.js`). |
| P10 | Offene Punkte | Kompression der Rohdaten im Browser; manuelles Zusammenführen von Identitäten mit Protokoll; das Modul wird in 0.4.0 parallel bearbeitet (Zweig `agent/datenbank`) – nach dem Zusammenführen Pflichtpunkte und Zahlen erneut abgleichen. |
