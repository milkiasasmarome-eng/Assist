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
