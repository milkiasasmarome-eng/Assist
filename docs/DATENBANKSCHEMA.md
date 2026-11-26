# Datenbankschema

Speicherformat 1 (Meta-Schlüssel `storeVersion`). Alle Backends bieten dieselbe Schnittstelle (`src/memory/backends/*`).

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

```sql
CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE hands (id TEXT PRIMARY KEY, ts REAL NOT NULL, hash TEXT NOT NULL, json TEXT NOT NULL);
CREATE TABLE hand_players (player TEXT NOT NULL, hand_id TEXT NOT NULL, ts REAL NOT NULL, PRIMARY KEY (player, hand_id));
CREATE INDEX hp_player_ts ON hand_players(player, ts);
CREATE INDEX hp_hand ON hand_players(hand_id);
CREATE INDEX hands_ts ON hands(ts);
CREATE TABLE profiles (key TEXT PRIMARY KEY, json TEXT NOT NULL);
CREATE TABLE hypotheses (id TEXT PRIMARY KEY, player TEXT NOT NULL, json TEXT NOT NULL);
CREATE INDEX hyp_player ON hypotheses(player);
CREATE TABLE log (id INTEGER PRIMARY KEY AUTOINCREMENT, json TEXT NOT NULL);
```

WAL-Modus, Schreibvorgänge in Transaktionen.

## IndexedDB (`src/memory/backends/indexeddb.js`)

Datenbank `poker-adaptive-intelligence`, Version 1. Object Stores: `meta` (keyPath `k`), `hands` (keyPath `id`, Index `ts`), `handPlayers` (keyPath `[player, handId]`, Indizes `player_ts`, `handId`), `profiles` (keyPath `key`), `hypotheses` (keyPath `id`, Index `player`), `log` (autoIncrement).

## Schlüssel

- Hand: `<ns>:<handId>`, z. B. `pokertrainer:h1795719698266-1-1795719699271`.
- Spieler: `<ns>/<spielerId>`, z. B. `pokertrainer/g070`. Gleicher Name in verschiedenen Quellen ⇒ verschiedene Schlüssel.
- Gelöschter Spieler: in den Rohdaten je Hand `deleted-<zufällig>`, wird nie zu einem Profil.

## Profil (JSON, Profilformat 1)

```
{ v, key, ns, playerId, names:{Name:Anzahl}, self, firstSeen, lastSeen, lastHand, hands, decisions, sessions, sessionStart,
  sources:{"ns:origin":Anzahl}, stats:{kennzahl:[x,n], "kennzahl@POS":[x,n]},
  recent:{k:[x,n,handIndex]}, timed:{k:[x,n,ts]}, session:{k:[x,n]},
  sizing:{"flop:bet":{"41–60%":Anzahl}}, lines:{"r/b/x":Anzahl}, linesOverflow, shown:[{handId,ts,cards,cls,pos,line,board,category,net}], net }
```

## Sicherung `PAI-Backup` Version 1

```
{ format:"PAI-Backup", version:1, app, exported, checksum: SHA-256(kanonisch(payload)),
  payload:{ storeVersion, profileVersion, hands:[{hash, hand}], hypotheses:[...] } }
```

Profile sind nicht enthalten; sie werden beim Wiederherstellen aus den Händen neu berechnet. Wiederherstellung nur in einen leeren Speicher. `payload.raw = true` (Sicherung vor Migration): Hände als `{id, ts, hash, json}`, werden ohne erneute Schemaprüfung zurückgeschrieben; bei abweichender Speicherversion ist danach ein erneutes Öffnen nötig.

## Migration

`src/memory/migrate.js`: Liste `{from, to, up(backend)}`. Vor jeder Migration ruft `OpponentMemory.open` den Rückruf `onBeforeMigration` mit einer vollständigen Rohdatensicherung auf. Version 0 (Hände ohne Versionskennung) ⇒ 1: Profile verwerfen und neu berechnen.
