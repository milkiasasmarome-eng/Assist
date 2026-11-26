# Module D und I – Persistent Opponent Memory und Database Management

| Nr. | Punkt | Inhalt |
|---|---|---|
| 1 | Bezeichnung, ID | Persistent Opponent Memory `PAI-D` und Database Management `PAI-I`, Version 0.1.0, Speicherformat 1, Profilformat 1 |
| 2 | Aufgabenbereich | Dauerhaftes Profil je Spieler aus allen geprüften Beobachtungen; sichere, versionierte, prüfbare Speicherung. |
| 3 | Implementierte Funktionen | `OpponentMemory.open/ingest/profile/rawProfile/players/handsOf/rebuildPlayer/rebuild/verify/deletePlayer/exportBackup/importBackup`; 33 Kennzahlen (`STAT_DEFS`) je Gelegenheit, zusätzlich je Position; Einsatzgrößen-Verteilungen; Aktionslinien; alle aufgedeckten Hände; Sichten lifetime/recent/timed/session; Bayes-Glättung mit Populations-Prior; Belastbarkeitsstufen; Backends Memory, SQLite, IndexedDB; Migrationen mit Sicherung davor. |
| 4 | Eingabedaten | Geprüfte Hände `pai.hand/1` beliebiger Quellen. |
| 5 | Ausgabedaten | Profilsicht: je Kennzahl x, n, Rate, Wilson-95-%-Intervall, Belastbarkeit, geglätteter Wert und Prior, recent/timed/session-Rate; je Position; Größen, Linien, aufgedeckte Hände, Quellen mit Anzahl, erste/letzte Beobachtung, Sitzungen. |
| 6 | Algorithmen | Ereignisbasiert: Rohdaten unveränderlich, Profile inkrementell; verspätete ältere Hände ⇒ chronologische Neuberechnung des Spielers; zeitgewichtete Zähler „lazy" verzinst (Halbwertszeit 300 Hände bzw. 30 Tage); SHA-256 über kanonisches JSON; Dubletten = gleiche ID und Prüfsumme, Konflikt = gleiche ID, anderer Inhalt. |
| 7 | Mathematische Grundlagen | Wilson-Intervall; Beta-Binomial-Glättung (Prior = Populationsrate, Stärke 10 Gelegenheiten); exponentielle Gewichtung w = 0,5^(Abstand/Halbwertszeit); Belastbarkeit über halbe Intervallbreite (≤ 0,05 belastbar, ≤ 0,10 mittel, sonst schwache Tendenz, n = 0 keine Daten). |
| 8 | Abhängigkeiten | `src/data` (Prüfung, walk), `src/math` (Intervalle, Board), `src/core/hash.js`. |
| 9 | Technologien | node:sqlite (Node 22, experimentell gekennzeichnet), IndexedDB (Browser; Tests mit fake-indexeddb), WebCrypto SHA-256. |
| 10 | Leistungsfähigkeit | 5.000 Profile, 100.000 Hände: Aufnahme 32 s (0,32 ms/Hand), Profilabruf kalt Median 0,28 ms (p95 0,39), warm 0,09 ms, Handhistorie eines Spielers 1,2 ms, Integritätsprüfung 100.000 Hände 8 s, Datei 370 MB. |
| 11 | Bekannte Schwachstellen | Rohdaten unkomprimiert (≈ 3,7 MB/1.000 Hände); aufgedeckte Hände liegen im Profil-JSON (große Profile bei Millionen Händen); recent/timed werden bei Lieferung in Zeitreihenfolge exakt, sonst über Neuberechnung des Spielers; Identitäten werden nicht automatisch zusammengeführt (bewusst). |
| 12 | Nutzungsgrenzen | Nur simulierte und zur Analyse berechtigte Profile. Kennzahlen sind Beschreibungen beobachteten Verhaltens, keine Vorhersage. |
| 13 | Fehlerbehandlung | Ungültige Hände ⇒ `rejected` mit Grund; Konflikte ⇒ `conflicts`; Wiederherstellung nur in leeren Speicher und nur bei korrekten Prüfsummen; neuere Speicherversion als die Software ⇒ Abbruch; Transaktionen in SQLite und IndexedDB. |
| 14 | Datenschutz | Identitätsräume (`ns/spielerId`) verhindern Verwechslung gleicher Namen; gezielte Löschung ersetzt den Spieler in jeder Rohhand durch ein zufälliges, nicht verknüpfbares Kennzeichen, löscht Profil und Hypothesen und berechnet Populationswerte neu; Oracle-Daten werden nie gespeichert; alles bleibt lokal. |
| 15 | Erweiterungen | Kompression, eigene Tabelle für aufgedeckte Hände, manuelles Zusammenführen von Identitäten mit Protokoll, Export als CSV. |
| 16 | Automatisierte Tests | `tests/unit/memory.test.js` (15 Tests), `tests/long.js D2 D11`. |
| 17 | Erreichte Ergebnisse | D1 ✅ fünf handkonstruierte Szenarien, alle Zähler und Nenner exakt; D2 ✅ Überdeckung 97,8 % (174 von 178 Spieler-Kennzahl-Paaren); D3 ✅; D4 ✅ SQLite über Prozessneustart, IndexedDB über erneutes Öffnen; D5 ✅; D6 ✅; D7 ✅ Rundlauf mit gleicher Prüfsumme; D8 ✅; D9 ✅; D10 ✅; D11 ✅; zusätzlich inkrementell = Neuberechnung auch bei Lieferung außer der Reihe. |
| 18 | Version | 0.1.0 |
| 19 | Quellcode | `src/memory/extract.js`, `profile.js`, `memory.js`, `migrate.js`, `backends/memory.js`, `backends/sqlite.js`, `backends/indexeddb.js`, `src/core/hash.js` |
| 20 | Für Nichtprogrammierer | Das ist das Gedächtnis. Jede Hand wird unverändert abgelegt und mit einem Fingerabdruck versehen. Daraus entsteht für jeden Gegner eine Karteikarte: wie oft er mitspielt, erhöht, aufgibt – immer mit der Angabe, wie viele Gelegenheiten es gab und wie sicher die Zahl ist. Die Karteikarte überlebt Neustarts, kann gesichert und wiederhergestellt werden und lässt sich jederzeit aus den Originalhänden neu schreiben. |

## Datenbankschema

Siehe [DATENBANKSCHEMA.md](../DATENBANKSCHEMA.md).
