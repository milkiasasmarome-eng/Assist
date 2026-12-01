# Datenbankschema

Speicherformat 3 (Meta-Schlüssel `storeVersion`, seit 0.4.0; Format 2 = 0.3.0, Format 1 = 0.1.0/0.2.0), Profilformat 2, physisches SQLite-Layout 2
(`PRAGMA user_version`). Alle Backends bieten dieselbe Schnittstelle (`src/memory/backends/*`).

## Logische Bereiche

| Bereich | Inhalt | Quelle der Wahrheit? |
|---|---|---|
| hands | geprüfte Hände `pai.hand/1` ohne Oracle, als kanonisches JSON, mit Inhalts-SHA-256 (ohne Import-Metadaten `source.file/importedAt/app`) und Zeitstempel | **ja** (unveränderlich, außer bei gezielter Löschung eines Spielers) |
| hand_players | Index Spieler ↔ Hand mit Zeitstempel | abgeleitet |
| profiles | Profil je Spieler (Zähler, gewichtete Zähler, Größen, Linien, aufgedeckte Hände) | abgeleitet (`rebuild`) |
| hypotheses | Hypothesen mit Formation, Holdout, Status, Historie | eigenständig (in Sicherung enthalten) |
| meta | `storeVersion`, `population` (Summen je Kennzahl), `needsRebuild` | teils abgeleitet |
| log | Protokoll: ingest, rebuild, migration, delete-player (ohne Spieler-ID) | eigenständig |

Noch nicht belegt (vorgesehen): Modellparameter und Modellversionen (Modul F), Analyseprotokolle des Coaches (Modul H), Benchmark-Datensätze (Modul J, derzeit Dateien), Benutzereinstellungen (Oberfläche).

## SQLite (`src/memory/backends/sqlite.js`)

Layout 2 (seit 0.3.0, Arbeitspaket 9):

```sql
CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE players (pid INTEGER PRIMARY KEY AUTOINCREMENT, key TEXT NOT NULL UNIQUE);
CREATE TABLE hands (rid INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, ts REAL NOT NULL, hash BLOB NOT NULL, body BLOB NOT NULL);
CREATE INDEX hands_ts ON hands(ts, id);
CREATE TABLE hand_players (pid INTEGER NOT NULL, ts REAL NOT NULL, rid INTEGER NOT NULL, PRIMARY KEY (pid, ts, rid)) WITHOUT ROWID;
CREATE INDEX hp_rid ON hand_players(rid);
CREATE TABLE profiles (key TEXT PRIMARY KEY, body BLOB NOT NULL);
CREATE TABLE hypotheses (id TEXT PRIMARY KEY, player TEXT NOT NULL, json TEXT NOT NULL);
CREATE INDEX hyp_player ON hypotheses(player);
CREATE TABLE log (id INTEGER PRIMARY KEY AUTOINCREMENT, json TEXT NOT NULL);
```

- `hash`: SHA-256 als 32 Byte (Schnittstelle liefert weiter Hex).
- `body` (Hände und Profile): erstes Byte = Kodierung; `1` = raw DEFLATE (Stufe 6) mit dem festen Wörterbuch `dict-v1`
  (`src/memory/backends/dict-v1.js`, 22.696 Zeichen, erzeugt aus synthetischen Händen mit Seed `dict-v1`; **darf nie geändert
  werden**, ein neues Wörterbuch bekommt ein neues Kodierungsbyte), `0` = unkomprimiertes UTF-8. Beschädigte Bytes ⇒ Prüfsummenfehler
  in `verify()`, kein Absturz.
- `hand_players` ohne eigene Zeilen-ID, Primärschlüssel (Spieler, Zeit, Hand) = Reihenfolge von `handIdsOf`.
- `forgetPlayer(key)` löscht bei gezielter Löschung auch den Eintrag in `players`; `secure_delete`, Checkpoint und `VACUUM` wie bisher.
- WAL-Modus, Schreibvorgänge in Transaktionen (`BEGIN IMMEDIATE`).
- `players` mit `AUTOINCREMENT` (Spieler-IDs werden nie wiederverwendet, Prüfbefund C-1). Dateien aus dem Entwicklungsstand `cae3b43`
  (Tabelle ohne AUTOINCREMENT) werden beim Öffnen nach einer geprüften Sicherung `<datei>.players-autoinc.bak` umgebaut; IDs bleiben
  erhalten, das Layout bleibt 2 (0.4.0). Spieler-IDs werden nur innerhalb eines Schreibabschnitts zwischengespeichert.
- Sicherungsdateien vor Layoutänderungen entstehen atomar unter der Schreibsperre: `VACUUM INTO <name>.bak.<pid>.tmp` über eine zweite
  Verbindung, `quick_check` und Zeilenzahl jeder Tabelle, fsync, Umbenennen in `<name>.bak`. `backupFiles()` meldet auch liegengebliebene `.tmp`.
- `integrity()` (0.4.0): `quick_check`, Zuordnungen ohne Hand oder mit abweichendem Zeitstempel, Zuordnungen ohne Spieler, Spieler ohne
  Zuordnung, AUTOINCREMENT; `verify()` meldet das Ergebnis unter `storage`.

Layout 1 (0.1.0/0.2.0) wird beim Öffnen automatisch umgebaut: zuerst Dateikopie `<datei>.layout1.bak`, dann Umbau in einer
Transaktion mit Zählprüfung (Hände, Zuordnungen, Profile), danach `VACUUM`. Die Kopie wird nicht automatisch gelöscht.

Layout 1 (nur noch zur Migration):

```sql
CREATE TABLE hands (id TEXT PRIMARY KEY, ts REAL NOT NULL, hash TEXT NOT NULL, json TEXT NOT NULL);
CREATE TABLE hand_players (player TEXT NOT NULL, hand_id TEXT NOT NULL, ts REAL NOT NULL, PRIMARY KEY (player, hand_id));
CREATE TABLE profiles (key TEXT PRIMARY KEY, json TEXT NOT NULL);
```

## Desktop-Anwendung (0.5.0): SQLite im Hauptprozess

- Datei fest `app.getPath('userData')/pai-gedaechtnis.sqlite` (Layout 2 wie oben, dieselbe Klasse `SqliteBackend`); der Renderer nennt nie
  einen Pfad. Daneben `pai-gedaechtnis.uebernahme.json` (Zustand der Übernahme aus IndexedDB: `done` | `none` | `wiped`, mit Zählwerten
  und Prüfergebnissen; atomar geschrieben, liegt bewusst außerhalb der Datenbank, damit `clear()` es nicht löscht) und
  `pai-sicherung-indexeddb-vor-sqlite.json` (PAI-Backup Version 1 der IndexedDB vor der Übernahme, vom Hauptprozess auf Format, Prüfsumme
  und Handzahl geprüft).
- Oberfläche → `IpcProxyBackend` (`src/memory/backends/ipc-proxy.js`, Schnittstelle wie `IndexedDbBackend`) → `paiDesktop.db.call(name, args)`
  (`desktop/preload.cjs`) → Kanal `pai:db` → `createDbService` (`src/memory/backends/ipc-server.js`) → `SqliteBackend`. Zugelassene Methoden
  und Argumentprüfung: `src/memory/backends/ipc-api.js` (nur Hauptseite `app://pai/app/index.html`, Hauptrahmen).
- Neu am Backend: `handsPage(cursor, n)` und `profilesPage(afterKey, n)` (seitenweise, gleiche Reihenfolge wie `iterHands`/`allProfiles`).
- Schreibabschnitt über die Prozessgrenze: `lockBegin` = `withWriteLock` (BEGIN IMMEDIATE), `lockEnd(token, ok)` = COMMIT/ROLLBACK; Neuladen,
  Absturz oder Schließen des Fensters rollt offene Abschnitte zurück. Große Listen gehen in Teilen (1.000 Hände, 500 Profile) innerhalb
  eines Abschnitts.
- Übernahme IndexedDB → SQLite: `src/memory/idb-migration.js` (Ablauf und Abbruchverhalten dort und in DATENBANK_BERICHT_0.5.md).
- Browser (ohne Electron): unverändert IndexedDB; die Auswahl trifft `openMemory()` in `app/main.js`.

## IndexedDB (`src/memory/backends/indexeddb.js`)

Datenbank `poker-adaptive-intelligence`, Version 1. Object Stores: `meta` (keyPath `k`), `hands` (keyPath `id`, Index `ts`), `handPlayers` (keyPath `[player, handId]`, Indizes `player_ts`, `handId`), `profiles` (keyPath `key`), `hypotheses` (keyPath `id`, Index `player`), `log` (autoIncrement).

## Schlüssel

- Hand: `<ns>:<handId>`, z. B. `pokertrainer:h1795719698266-1-1795719699271`.
- Spieler: `<ns>/<spielerId>`, z. B. `pokertrainer/g070`. Gleicher Name in verschiedenen Quellen ⇒ verschiedene Schlüssel.
- Gelöschter Spieler: in den Rohdaten je Hand `deleted-<zufällig>`, wird nie zu einem Profil.

## Profil (JSON, Profilformat 2)

```
{ v, key, ns, playerId, names:{Name:Anzahl}, self, firstSeen, lastSeen, lastHand, hands, decisions, sessions, sessionStart,
  sources:{"ns:origin":Anzahl}, stats:{kennzahl:[x,n], "kennzahl@POS":[x,n]},
  recent:{k:[x,n,handIndex]}, timed:{k:[x,n,ts]}, session:{k:[x,n]},
  rel:{k:[xAlt,nAlt,xNeu,nNeu,handIndex,vorwert]}, epochs:[{ts,gapDays,prior,mergedWeight}],
  sizing:{"flop:bet":{"41–60%":Anzahl}}, lines:{"r/b/x":Anzahl}, linesOverflow,
  shown:[{handId,ts,cards,cls,pos,line,board,category,net}], shownTotal, net }
```

Neu in Format 2 (0.3.0): `rel` (Relevanz-Sicht nach Pausen ≥ 12 h: Zähler vor und nach der letzten Pause, handgewichtet, mit Vorwert
des Altgewichts), `epochs` (letzte 20 Pausen), `shownTotal`; `shown` enthält nur noch die letzten 30 aufgedeckten Hände – alle
aufgedeckten Hände bleiben in den Rohdaten und sind über `handsOf` abrufbar (gezielte Muster lesen dort). Neue Kennzahl `raiseVsBet`.
Profile im Format 1 werden von der Strategie weiter gelesen (Sicht `recent`), bis die Migration sie neu berechnet hat.

## Sicherung `PAI-Backup` Version 1

```
{ format:"PAI-Backup", version:1, app, exported, checksum: SHA-256(kanonisch(payload)),
  payload:{ storeVersion, profileVersion, hands:[{hash, hand}], hypotheses:[...] } }
```

Profile sind nicht enthalten; sie werden beim Wiederherstellen aus den Händen neu berechnet. Wiederherstellung nur in einen leeren Speicher. `payload.raw = true` (Sicherung vor Migration): Hände als `{id, ts, hash, json}`, werden ohne erneute Schemaprüfung zurückgeschrieben; bei abweichender Speicherversion ist danach ein erneutes Öffnen nötig.

## Migration

`src/memory/migrate.js`: Liste `{from, to, up(backend)}`. Vor jeder Migration ruft `OpponentMemory.open` den Rückruf `onBeforeMigration` mit einer vollständigen Rohdatensicherung auf. Version 0 (Hände ohne Versionskennung) ⇒ 1: Profile verwerfen und neu berechnen. 1 ⇒ 2 (0.3.0): `needsRebuild` setzen; die Profile werden
beim nächsten Öffnen aus den unveränderten Rohdaten im Format 2 neu berechnet (Gedächtnisszenario S14: kein Verlust).
2 ⇒ 3 (0.4.0): `needsRebuild` setzen – Verhältnis-Kennzahlen (`af`, `af@POS`) haben keine Relevanz-Sicht mehr (`rel`), weil das
Beta-Binomial-Modell bei Bets+Raises > Calls NaN ergab und Profile nach dem Laden (NaN → null) von der Neuberechnung abwichen (Test V4-P1).
Das physische SQLite-Layout wird unabhängig davon migriert (siehe oben).
