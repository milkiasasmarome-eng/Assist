# Datenbank 0.5.0 – SQLite in der Desktop-Anwendung, Übernahme aus IndexedDB, Ressourcen bei 8 GB

Stand 28.11.2026, Zweig `worktree-agent-a721967188d6ec8ae` (auf `entwicklung/0.4.0`, 528abf1). Nicht ausgeführte Prüfungen sind als
**nicht geprüft** gekennzeichnet.

## 1. SQLite in der Desktop-Anwendung

```
Renderer (app://pai/app/index.html, Sandbox, contextIsolation, kein Node)
  OpponentMemory ── IpcProxyBackend (src/memory/backends/ipc-proxy.js, Schnittstelle wie IndexedDbBackend)
        │ window.paiDesktop.db.call(name, args)       ← desktop/preload.cjs (contextBridge, nur diese eine Methode)
        ▼ ipcRenderer.invoke('pai:db', name, args)
Hauptprozess (desktop/main.cjs, Electron 45.2.3 / Node 24.22)
  Absenderprüfung (nur Hauptrahmen von app://pai/app/index.html) → createDbService (ipc-server.js)
  → checkCall (ipc-api.js: Methodenliste, Argumentzahl und -art) → feste Zuordnung → SqliteBackend (unverändertes Layout 2)
  Datei: app.getPath('userData')/pai-gedaechtnis.sqlite
```

- **Keine Neuentwicklung des Speichers:** derselbe `SqliteBackend` wie in Node (Layout 2, Speicherformat 3, Abbruchtests aus 0.4.0).
  Neu am Backend nur zwei lesende Seitenabrufe (`handsPage`, `profilesPage`), damit über die Prozessgrenze keine Einzelantwort alle Hände
  oder Profile enthält.
- **Welche Methoden ruft `OpponentMemory` am Backend auf?** Geprüft im Code (`memory.js`, `migrate.js`, `import-history.js`,
  `patterns/targeted.js`, `app/main.js`): `init, withWriteLock, getMeta, setMeta, putHands, replaceHand, hasHand, getHand, handIdsOf,
  allHandIds, iterHands*, countHands, deleteHand, putProfiles, getProfile, profileKeys*, allProfiles, deleteProfile, putHypotheses,
  hypothesesOf, allHypotheses, deleteHypothesis, appendLog, getLog, clear, close, forgetPlayer*, integrity*, compact*, backupFiles*,
  lastCompact*` (* = optional, mit Prüfung auf Vorhandensein). Der Proxy bietet alle an; nicht angeboten werden `_backupFile` (wird in
  `_migrate` synchron erwartet – über die Prozessgrenze nicht möglich; die Oberfläche übergibt wie bisher `onBeforeMigration`),
  `volatile` und `sizes`. Einzige Änderung in `memory.js` dafür: `await this.b.backupFiles()` (bei SQLite in Node weiterhin synchron).
- **Methodenliste** (`DB_METHODS` in `ipc-api.js`, 36 Namen): Speicher-Methoden wie oben, `handsPage`, `profilesPage`, `info`,
  `lockBegin/lockEnd`, `backupBegin/backupWrite/backupCommit/backupRemove`, `stateGet/stateSet`. Kein SQL, keine Pfade, keine
  Funktionen; Meta-Schlüssel nur `[A-Za-z0-9_.-]{1,64}`, Prüfsummen 64 Hex-Zeichen, Listen mit Obergrenze. Der Preload enthält eine
  Abschrift der Namen (ein Preload in der Sandbox kann keine eigenen Module laden); Test V5-D2 prüft die Gleichheit.
- **Schreibabschnitt über die Prozessgrenze:** `withWriteLock` des Proxys = `lockBegin` (SqliteBackend.withWriteLock, BEGIN IMMEDIATE)
  … `lockEnd(token, ok)` (COMMIT bzw. ROLLBACK). Wechselt die Seite, lädt sie neu, stürzt der Renderer ab oder wird das Fenster
  geschlossen, rollt der Hauptprozess offene Abschnitte des Fensters zurück; Aufrufe eines anderen Fensters warten, bis ein fremder
  Abschnitt beendet ist. Große Listen (Import einer Sicherung) gehen in Teilen (1.000 Hände, 500 Profile) innerhalb eines Abschnitts.
  Beim Beenden schließt der Hauptprozess die Verbindung synchron (SQLite verwirft eine offene Transaktion).
- **Auswahl an einer Stelle:** `openMemory()` in `app/main.js`: `paiDesktop.db` vorhanden ⇒ SQLite (mit Übernahme), sonst IndexedDB.
  Die Browser-Fassung ist unverändert (E2E 61/61).
- Die Offline-Seite (Betriebsart A) erhält keine Brücke (Preload und Hauptprozess prüfen die Seite).

## 2. Übernahme aus IndexedDB (`src/memory/idb-migration.js`)

Beim Start mit SQLite und ohne Kennzeichen:

1. Keine IndexedDB `pai-memory` (ermittelt mit `indexedDB.databases()`, ohne sie anzulegen) oder 0 Hände ⇒ Kennzeichen `none`, SQLite aktiv.
2. IndexedDB öffnen (wie bisher mit `OpponentMemory.open`; ein älteres Format würde dabei mit Sicherung auf Format 3 migriert).
3. Sicherung: `exportBackup()`; der Text wird stückweise übertragen und vom Hauptprozess in `userData/pai-sicherung-indexeddb-vor-sqlite.json`
   geschrieben (temporäre Datei, fsync, Prüfung von Format, SHA-256 über das kanonische `payload` und Handzahl, dann atomares Umbenennen).
4. `verify()` der IndexedDB (vollständig: Prüfsummen, Gültigkeit, Profile, Index, Population).
5. SQLite leeren (ohne Kennzeichen kann dort nur ein abgebrochener Übernahmeversuch geschrieben haben) und `importBackup()` (ein Schreibabschnitt).
6. `verify()` der SQLite-Seite (zusätzlich physische Integrität).
7. Vergleich: Hände (ID, Inhalts-Prüfsumme, Reihenfolge) und Hypothesen exakt; Profile und Population mit Ganzzahlen exakt und
   Gleitkommawerten relativ ≤ 1·10⁻⁹ (L-76); Coach-Verlauf (`coachSnapshot`) wird mit übernommen.
8. Erst dann Kennzeichen `done` mit Zählwerten, Prüfergebnissen, größter relativer Abweichung und Sicherungsdatei. Das Kennzeichen liegt in
   `userData/pai-gedaechtnis.uebernahme.json` (atomar geschrieben), **nicht** in der Datenbank: Sonst löschten `clear()` oder eine
   gescheiterte Wiederherstellung das Kennzeichen, und der nächste Start legte den alten IndexedDB-Stand über neuere SQLite-Daten.

Bei einem Fehler in irgendeinem Schritt bleibt die (unveränderte) IndexedDB in Gebrauch, die Startseite zeigt eine Meldung mit Schritt und
Grund, die Datenbankdiagnose eine Zeile „Übernahme“; der nächste Start versucht es erneut. Ein Prozessende vor Schritt 8 hinterlässt kein
Kennzeichen; der nächste Start wiederholt alles. Die IndexedDB bleibt nach erfolgreicher Übernahme als Rückweg erhalten. „Datenbank
löschen“ leert in der Desktop-Anwendung SQLite (mit Verdichtung), entfernt die Sicherungsdatei der Übernahme, setzt das Kennzeichen
`wiped` und löscht die IndexedDB.

## 3. Tests

| Prüfung | Ergebnis |
|---|---|
| `npm run check` (Abhängigkeiten, alle Unit-Tests, Benchmark-Referenz) | **326/326** bestanden (vorher 317; neu 9), Benchmark 948 Datensätze reproduziert |
| `node tests/e2e.mjs` (Browser-Fassung, Chrome `/usr/bin/google-chrome`) | **61/61** bestanden |
| V5-D1 Methodenliste/Argumentprüfung (Negativ- und Positivkontrollen) | bestanden |
| V5-D2 Preload in VM: gleiche Liste, nur `db.call`, unbekannte Namen abgewiesen, Offline-Seite ohne Brücke | bestanden |
| V5-D3 Proxy über simulierte Übertragung (structuredClone beider Richtungen) gegen echten `SqliteBackend`: 2.600 Hände in 2 Lieferungen, Profile zeichengleich mit direktem SqliteBackend, `iterHands` über 3 Seiten, `verify`/`verifySample`, `deletePlayer` mit Verdichtung, Sicherung/Wiederherstellung, gespeicherte Sicherung, gefälschte Sicherung abgewiesen | bestanden |
| V5-D4 Schreibabschnitt: Fehler ⇒ ROLLBACK; Fenster stirbt mitten im Abschnitt ⇒ ROLLBACK; anderes Fenster wartet | bestanden |
| V5-D5 Übernahme aus fake-indexeddb (800 Hände, 2 Lieferungen, 1 Hypothese): Sicherung geprüft, beide Seiten geprüft, Vergleich ok, IndexedDB unverändert (Prüfsumme der Sicherung und Profile vor/nach gleich), zweiter Start `already`, ohne IndexedDB `none` | bestanden |
| V5-D6 Fehler in jeder der 7 Stufen ⇒ `failed`, IndexedDB-Gedächtnis zum Weiterarbeiten, kein Kennzeichen; Wiederholung gelingt, Profile gleich der Referenz; Negativkontrolle (verändertes Profil in SQLite) vom Vergleich erkannt | bestanden |
| V5-D7 **echter SIGKILL** des Kindprozesses in 10 Stufen (nach Öffnen, nach Sicherung, nach Quellprüfung, nach Leeren, vor dem ersten Import-Teil, **mitten in der Import-Transaktion nach Teil 1 von 2** (1.100 Hände), nach Import, nach Zielprüfung, nach Vergleich, nach Aktivierung); danach neuer Prozess | 10/10: Kennzeichen nur nach Aktivierung vorhanden; jeder Neustart `done` (bzw. `already`), `verify` ok, Prüfsummen über Hände und Profile gleich der Referenz ohne Abbruch, Hypothese und Coach-Verlauf übernommen |
| V5-D8 Vergleich mit Toleranz (Ganzzahlen exakt, 1e-9, Struktur) | bestanden |
| V5-R1 Zwischenspeicher mit Obergrenze 3 vs. unbegrenzt (1.500 Hände in 5 Lieferungen + 60 Hände außer der Reihe): Profile, Population, `verify` gleich | bestanden |
| Desktop-Rauchtest (Linux-Build desselben Codes, `tests/desktop/smoke.mjs`) | **23/23** (bisher 15 + 8 neu), siehe unten |

Rauchtest, neue Punkte: T15 SQLite aktiv, Datei in userData; T16 Brücke nur `db.call`, `exec`, `_backupFile`, Pfad als Meta-Schlüssel und
Nicht-Liste abgewiesen; T17 300 Hände über Neustart erhalten, Profil zeichengleich, `verify` mit physischer Integrität ok; T18 Offline-Seite
ohne Brücke; T9/T9b SQLite-Datei in userData, nichts im Programmordner; T19 Übernahme einer mit dem Code der Oberfläche angelegten
IndexedDB (600 Hände, 2 Lieferungen, Format 3; danach SQLite-Datei und Kennzeichen entfernt = Zustand nach Aktualisierung von einer
IndexedDB-Fassung): `done`, 600/600, Profil zeichengleich, Sicherung mit 600 Händen in userData, IndexedDB danach unverändert 600;
T20 zweiter Start `already`; T21 SIGKILL des Hauptprozesses 1,5 s nach dem Start mit 2.000 Händen in IndexedDB, danach Neustart: `done`,
2.000/2.000, `verify` ok. Beim Abbruch lagen die Sicherungsdatei und die SQLite-Datei schon vor, das Kennzeichen nicht – der Abbruch traf
also die Übernahme zwischen Schritt 3 und 8; die genaue Stelle ist nicht bestimmt, die Stellen im Einzelnen deckt V5-D7 ab.
Ergebnis des Rauchtests (Build 07b8d2a, nicht verändert): [`tests/results/v05/db/desktop-rauchtest.json`](../tests/results/v05/db/desktop-rauchtest.json).

Ein Fehler fiel erst im gebauten Paket auf (L-79): Die neue Funktion `closeSync` des Dienstes überdeckte `fs.closeSync` – das Schließen der
Sicherungsdatei löschte sie. Die Unit-Tests hatten bestanden, weil sie die Funktion nur über einen anderen Pfad nutzten.

**Nicht geprüft:** Windows (W1–W6), Übernahme aus einer echten älteren Desktop-Installation (simuliert wie in T19), sehr große
IndexedDB-Bestände in der Desktop-Anwendung (die Übernahme läuft im Renderer: Sicherung als Objekt im Speicher, je Hand ein IPC-Aufruf
`hasHand` – bei 100.000 Händen nicht gemessen).

## 4. Ressourcen bei 8 GB RAM

Werkzeug `tools/db-resources.js` (gleiche Erzeugung wie `tools/scale-test.js`: 5.000 Spieler, Sitzungen à 25 Hände, Blöcke à 20.000,
Lieferungen à 5.000) misst je Phase den Spitzen-RSS (VmHWM, je Phase zurückgesetzt), den nach erzwungener Speicherbereinigung
zurückgehaltenen Heap je Block, die Größe des Profil-Zwischenspeichers und Prüfsummen über alle Hände (ID + Inhalts-Prüfsumme), alle
Profile (kanonisch) und die Population. Rechner: 4 Kerne Xeon 2,1 GHz, 15,6 GB, Node 22.23; **unter fremder Parallellast**
(Lastmittel 2–13, je Phase in der JSON-Datei) – Zeiten nur grob vergleichbar, Speicherwerte belastbar. Rohdaten:
[`tests/results/v05/db/ressourcen-8gb.json`](../tests/results/v05/db/ressourcen-8gb.json).

### 4.1 Ursache

| Beobachtung | Messung |
|---|---|
| Zurückgehaltener Heap wächst mit der Zahl der Hände (vorher) | 256 / 354 / 582 / 632 / 670 MB nach 20k … 100k; 792 MB nach 200k |
| Profil-Zwischenspeicher enthält **alle** Profile (unbegrenzt) | 4.800 Einträge ab 20k; JSON 63 MB (20k) → 143 MB (100k); Heap ≈ 4,7 × JSON |
| Profile wachsen mit den Händen je Spieler bis zur Sättigung (Linien, Größen, Sichten) | 13,5 KB bei 25 Händen, 27,8 KB (100), 44,9 KB (600), 49,8 KB (1.200 ≙ 1 Mio. Hände), 53,7 KB (2.400) – für 4.800 Profile 63 → 233 MB JSON ≈ 1,1 GB Heap |
| Je Lieferung (5.000 Hände) zusätzlich Arbeitskopien aller berührten Profile (structuredClone, Prüfbefund C-4) – bei dieser Erzeugung berührt jede Lieferung fast alle 4.800 Spieler | zweiter voller Satz während der Lieferung |
| V8 hält Müll bis nahe an die Heap-Grenze; Standardgrenze dieses Rechners | `heap_size_limit` 8.240 MB (Node), 4.192 MB im Electron-Hauptprozess |
| Gleicher Code, gleiche Daten (100k), nur Heap-Grenze 1.024 MB | Spitzen-RSS Import 1.752 → 1.160 MB, Ergebnisse gleich |
| Testwerkzeug: erzeugter Block (20.000 Hände) | 52 MB Heap – Nebensache |
| SQLite | Seitencache 2 MB je Verbindung (`cache_size` −2000), externer Speicher 2 MB – keine Ursache |

Ursache im Produktcode: **unbegrenzter Profil-Zwischenspeicher** in `OpponentMemory` (alle Profile, wachsend bis ≈ 1,1 GB Heap bei 1 Mio.
Händen) plus die Arbeitskopien einer Lieferung; die hohe Standard-Heap-Grenze auf dem 16-GB-Rechner ließ V8 zusätzlich Müll bis 4,4 GB Heap
ansammeln (scale-1m.json: Heap 4.481 MB, RSS 5.084 MB nach dem Import).

### 4.2 Behebung und Wirkung

`OpponentMemory` hält höchstens `CACHE_LIMIT = 1000` Profile (zuletzt benutzte, `ProfileCache`; Option `cacheLimit`). Der
Zwischenspeicher beschleunigt nur: Fehlt ein Profil, wird es aus dem Speicher gelesen. Ergebnisse unverändert: Prüfsummen über Hände,
Profile und Population bei 100k (4 Läufe) und 200k (2 Läufe) vorher/nachher identisch, Test V5-R1.

| Lauf | Spitzen-RSS Import MB | zurückgeh. Heap MB | Spitzen-RSS Abfragen MB | Spitzen-RSS Prüfung MB | Profilabruf ms Median / P95 / Max | Handverlauf ms Median / P95 / Max | Import s (Last) | DB MB |
|---|---|---|---|---|---|---|---|---|
| 100k vorher | 1.752 | 670 | 1.791 | 1.795 | 1,60 / 6,31 / 82,2 | 3,31 / 13,98 / 21,4 | 178 (7,0) | 107,2 |
| 100k vorher, Heap 1.024 | 1.160 | 671 | 1.104 | 1.167 | 1,97 / 6,50 / 20,4 | 4,24 / 14,72 / 44,2 | 229 (9,3) | 107,2 |
| 100k nachher | 849 | 91 | 871 | 1.094 | 1,97 / 6,59 / 98,5 | 3,98 / 11,62 / 34,2 | 203 (9,2) | 107,2 |
| 100k nachher, Heap 1.024 | 595 | 91 | 621 | 1.100 | 1,56 / 5,73 / 18,6 | 4,22 / 18,48 / 27,8 | 205 (13,4) | 107,2 |
| 200k vorher | 2.094 | 792 | 2.096 | 2.103 | 1,63 / 2,98 / 20,7 | 6,45 / 23,00 / 25,5 | 377 (4,5) | 174,0 |
| 200k nachher | 850 | 101 | 884 | 1.276 | 1,68 / 7,51 / 180,9 | 12,88 / 28,17 / 51,8 | 389 (9,6) | 174,0 |

500 Profilabrufe und 50 Handverläufe je Lauf (neue Instanz, kalter Zwischenspeicher); die Latenzen schwanken mit der Last (Spalte Import) stärker als mit der Änderung. Die vollständige Prüfung (`verify` mit
Neuberechnung aller Profile, bis 200k) braucht unabhängig vom Zwischenspeicher alle neu berechneten Profile gleichzeitig (1,1–1,3 GB);
über 200k prüft das Werkzeug wie `scale-test.js` Prüfsummen und Gültigkeit als Strom.

### 4.3 1.000.000 Hände mit Heap-Grenze 2 GB

`tools/scale-test.js 1000000 5000 --work=…` mit `--max-old-space-size=2048`, Code 07b8d2a (Zwischenspeicher 1.000), in zwei Sitzungen
(jede ≤ 26 min; Sitzung 1 nach 26 min planmäßig beendet bei 720.000 Händen, mitten in einer Lieferung; Sitzung 2 setzte fort). Last
im Mittel 6,9 (max 12,5) – fremde Parallellast; 4 Kerne, 15,6 GB.

| Größe | vorher (scale-1m.json, Code laut Datei 6a5fd5e mit nicht committeten Änderungen, Heap-Grenze Standard, Last ≈ 1,3) | nachher (Heap-Grenze 2.048 MB, Last ≈ 6,9) |
|---|---|---|
| Spitzen-RSS Import | 5.124 MB (Heap 4.481 MB nach dem Import) | **1.443 MB** (Sitzung 1, 0–720k, VmHWM), **1.450 MB** (Sitzung 2: 720k–1 Mio., Abfragen, Prüfung, Stichprobe) |
| RSS Abfragen / Prüfung (Strom) / Stichprobe | 5.097 / 5.100 / 5.101 MB | 1.448 / 1.388 / 1.388 MB (Heap 920 / 304 / 1.053 MB) |
| Datenbank | 681,6 MB | 681,4 MB |
| Profilabruf Median / P95 (500, kalt) | 2,07 / 11,9 ms | 1,94 / 8,03 ms |
| Handverlauf Median / P95 (50) | 64,5 / 89,7 ms | 48,2 / 60,5 ms |
| Import Wand / CPU (nur Aufnahme) | 2.350 / 2.413 s | 2.152 / 1.944 s |
| Prüfsummen und Gültigkeit aller Hände | ok | ok (123 s), 0 Fehler |
| Physische Integrität | ok | ok (quick_check, keine verwaisten Einträge) |
| Stichprobe 240/4.800 Profile aus 300.000 Händen neu berechnet | 0 Abweichungen | 0 Abweichungen |

Das Werkzeug meldet `passed: false` nur wegen seines Zählkriteriums `added === N`: Die beim Ende von Sitzung 1 schon bestätigten 5.000
Hände der laufenden Lieferung erkannte Sitzung 2 als Dubletten (995.000 neu + 5.000 Dubletten = 1.000.000; Datenbankgröße wie vorher).
Mit 2 GB Heap trat kein Speicherfehler auf; der Bedarf liegt also unter 2 GB Heap. Ein Lauf mit 1 Mio. Händen und Standard-Heap-Grenze nach
der Änderung wurde nicht ausgeführt (über 30 min); ebenso nicht der begonnene 400k-Lauf (durch die Laufzeitgrenze bei 100k beendet).
Prüfsummen für einen Vorher/Nachher-Vergleich liegen bei 1 Mio. nicht vor (der frühere Lauf schrieb keine); die Gleichheit der
Ergebnisse ist bei 100k und 200k belegt, bei 1 Mio. durch Prüfung und Stichprobe gestützt.

### 4.4 Folgerung für 8 GB

- Der Import von 1 Mio. Händen braucht nach der Änderung ≈ 1,45 GB RSS (mit Heap-Grenze 2 GB) statt 5,1 GB; das passt auf einen Rechner mit
  8 GB neben Betriebssystem und Oberfläche. Für Werkzeuge in Node auf kleinen Rechnern empfiehlt sich `--max-old-space-size=2048`;
  ohne Grenze lässt V8 je nach Rechner mehr Müll stehen (100k: 849 MB statt 595 MB RSS), ohne dass mehr gebraucht wird.
- Desktop-Anwendung: Der Hauptprozess (Electron 45) hat eine Heap-Grenze von 4.192 MB (gemessen); das Gedächtnis läuft dort mit dem
  begrenzten Zwischenspeicher. Typische Trainerdaten (wenige Gegner) liegen weit darunter.
- Weiter speicherhungrig bleibt die **vollständige** Prüfung mit Neuberechnung aller Profile (1,1–1,3 GB bei 100k–200k; alle Profile
  gleichzeitig) – über 200k nutzen die Werkzeuge Prüfsummen/Gültigkeit als Strom und die Stichprobe (SPAETER, Prio 2).
- Gemessen auf einem 16-GB-Rechner mit Heap-Grenzen; ein Lauf auf einem echten 8-GB-Rechner ist **nicht geprüft**.

## 5. Offene Punkte

- Windows-Start und Übernahme auf Windows nicht geprüft (FAT W1–W6).
- Übernahme sehr großer IndexedDB-Bestände in der Desktop-Anwendung nicht gemessen (je Hand ein IPC-Aufruf; Sicherung als Objekt im
  Renderer).
- Nach einem Rückfall auf IndexedDB (Übernahme gescheitert) neu erfasste Hände werden beim nächsten erfolgreichen Versuch mit übernommen;
  wurde SQLite einmal aktiv und später (z. B. beim Start ohne SQLite) wieder IndexedDB benutzt, werden dort erfasste Hände nicht erneut
  übernommen (Kennzeichen `done`) – in der Desktop-Anwendung tritt das nur auf, wenn SQLite später nicht mehr geöffnet werden kann.
- Die Arbeitskopien einer Lieferung (bis zu einem vollen Profilsatz) bleiben; kleinere Lieferungen würden sie senken, ändern aber die
  Summationsreihenfolge (L-76) und wurden deshalb nicht geändert.
- Messungen unter Parallellast; eine Wiederholung in Ruhe steht weiter aus (L-45).
