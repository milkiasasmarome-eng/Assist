# Datenbank und Langzeitstabilität 0.4.0 – Bericht (Arbeitspaket 9)

Erzeugt mit `node tools/db-report-04.js` am 2026-11-28 aus den Ergebnisdateien unter `tests/results/v04/`; alle Zahlen stammen aus diesen Dateien. Nicht ausgeführte oder nicht abgeschlossene Prüfungen sind als **offen** gekennzeichnet.

## 1. Lastbedingungen (L-45)

Alle Läufe dieser Sitzung liefen mit niedrigster Priorität (`nice 15`, Autogruppe 15) neben den Strategie-Simulationen des Hauptagenten (2 Kerne). Die Wandzeiten sind deshalb **nicht** mit 0.3.0 vergleichbar. Maßgeblich für Vergleiche ist die **CPU-Zeit des Prozesses**; `CPU-Anteil` = CPU-Zeit / Wandzeit (1,0 = ein voller Kern) zeigt, wie viel Rechenzeit ein Lauf tatsächlich bekam. Auch die CPU-Zeit ist unter Last durch geteilte Caches etwas erhöht; Vergleiche alt/neu wurden deshalb abwechselnd unter gleichen Bedingungen gemessen (Abschnitt 4).

## 2. Gefundene und behobene Fehler

| Nr. | Befund | Ursache | Behebung | Regressionstest |
|---|---|---|---|---|
| DB4-1 | Zweite Instanz liefert nach Löschen und Neuanlage desselben Spielers in einer anderen Instanz **keine** Hände (0 statt 7) | Spieler-ID-Zwischenspeicher wurde auch außerhalb der Schreibsperre gefüllt und benutzt (`handIdsOf` beim Lesen); nach Löschung und Neuanlage zeigte die alte ID ins Leere | Zwischenspeicher nur innerhalb eines Schreibabschnitts; außerhalb immer frisch lesen | V4-D1, V4-D5 |
| DB4-2 | Zweite Instanz liefert das Profil eines in einer anderen Instanz **gelöschten** Spielers (mit Klarnamen) weiter aus; nach Neuanlage veraltete Zähler | `rawProfile`/`profile` prüften den Zähler `generation` nicht vor dem Zwischenspeicher | `rawProfile` gleicht vor dem Zwischenspeicher ab (`_sync`) | V4-D2 |
| DB4-3 | Dateien aus dem veröffentlichten Entwicklungsstand `cae3b43` (Layout 2, Tabelle `players` **ohne** AUTOINCREMENT) behalten das Problem C-1: freigegebene Spieler-IDs werden neu vergeben; eine zweite Instanz las unter dem gelöschten Spieler die 5 Hände eines neuen Spielers | `CREATE TABLE IF NOT EXISTS` lässt das alte Schema stehen | Beim Öffnen geprüfte Sicherung (`.players-autoinc.bak`) und Umbau auf AUTOINCREMENT mit unveränderten IDs (Layout bleibt 2, 0.3.0 öffnet die Datei weiter) | V4-D3 |
| DB4-4 | Zwei Prozesse öffnen gleichzeitig eine Datei im Rollback-Modus (z. B. eine Sicherung): „database is locked“ | `busy_timeout` wurde erst nach dem Wechsel in den WAL-Modus gesetzt | `busy_timeout` zuerst | V4-M3 |
| DB4-5 | Zwei Prozesse öffnen gleichzeitig einen 0.2.0-Speicher: „disk I/O error“ (beide schrieben ihre Sicherung in dieselbe Datei); ohne erneute Prüfung unter der Sperre hätte der zweite Prozess die Migration auf Layout 2 noch einmal versucht | Sicherung und Prüfung „Layout 1?“ vor der Sperre | Sperre (`BEGIN IMMEDIATE`) zuerst, erneute Prüfung, Sicherung über eine zweite lesende Verbindung in eine prozesseigene temporäre Datei | V4-M3 |
| DB4-6 | Ein Abbruch während der Sicherung vor einer Migration hinterließ eine unvollständige Datei mit dem endgültigen Namen `.layout1.bak` (sah wie eine gültige Sicherung aus) | `VACUUM INTO` direkt in den Zielnamen | Sicherung atomar: temporäre Datei, quick_check und Zeilenzahl **jeder** Tabelle, fsync, Umbenennen; Reste (`.bak.<pid>.tmp`) werden bei der Löschwarnung mitgemeldet und vor einer neuen Sicherung entfernt | V4-M2, Abbruchversuche Migration |
| DB4-7 | Ein Sperr-Eintrag je jemals geöffneter Datei blieb im Prozess (kleines Leck bei langen Prozessen mit vielen Dateien) | Eintrag wurde nie entfernt | Entfernen, sobald kein Abschnitt mehr wartet | V4-S1 |
| DB4-9 | **Profile hingen von Neustarts ab** (Fehler seit 0.3.0): Nach Abbruch und Fortsetzung wich das Profil von 2 der 300 Spieler von der Neuberechnung aus den Rohdaten ab, `verify()` meldete Profilabweichungen; die ersten vier Abbruchversuche mit Fortsetzung (Teil A, erster Lauf) scheiterten daran (Ergebnisdatei vom Wiederholungslauf überschrieben) | Die Relevanz-Sicht (`rel`) wurde auch für die Verhältnis-Kennzahl `af` ([Bets+Raises, Calls], x > n) geführt; nach einer Pause ergab das Beta-Binomial-Modell NaN (z. B. `af@HJ` = [0,90; 0,90; 2; 1]). NaN wird als `null` gespeichert und nach dem Laden als 0 weitergerechnet. In den Skalierungsläufen unsichtbar, weil dort ein Prozess alle Profile im Zwischenspeicher hält | Keine Relevanz-Sicht für Verhältnis-Kennzahlen (sie wurde nirgends verwendet; die Strategie liest `rel` nur für Raten); **Speicherformat 3** mit Migration (Rohsicherung an `onBeforeMigration`, Neuberechnung aller Profile, Rohdaten unverändert) | V4-P1 (scheitert mit dem alten Code), V4-P2, Abbruchversuche Teil A |
| DB4-8 | `verify()` erkannte verwaiste Zuordnungen (Zuordnung ohne Hand) und Spieler ohne Zuordnung nicht (die Abfrage verbindet über die Hand und blendet sie aus) | keine physische Prüfung | `integrity()` (quick_check, verwaiste Zuordnungen, Zeitstempel-Abweichungen, unbekannte und verwaiste Spieler, AUTOINCREMENT); `verify()` meldet sie unter `storage` | V4-L1, alle Abbruchversuche |

## 3. Schnelle Tests (`tests/unit/v04-db.test.js`) und Gesamtlauf `npm test`

| Ergebnis | Test |
|---|---|
| bestanden | V4-D1 Zweite Instanz: Löschen und Neuanlage desselben Spielers in A ⇒ B liefert die neuen Hände (kein veralteter Spieler-ID-Zwischenspeicher außerhalb der Sperre) |
| bestanden | V4-D2 Zweite Instanz: Profil-Zwischenspeicher von B folgt Löschung und Neuanlage in A (kein gelöschtes Profil mit Klarnamen aus dem Speicher) |
| bestanden | V4-D3 Layout 2 ohne AUTOINCREMENT (Entwicklungsstand cae3b43): beim Öffnen mit geprüfter Sicherung repariert; danach keine Wiederverwendung freigegebener Spieler-IDs |
| bestanden | V4-D4 Fehlerinjektion an fünf Stellen eines Schreibabschnitts, dazwischen legt eine zweite Instanz neue Spieler an: eindeutige IDs, Ergebnis = Referenz ohne Fehler |
| bestanden | V4-D5 Speicher direkt (ohne Sperre) und zweite Instanz: handIdsOf liest nach Löschen und Neuanlage frisch; ROLLBACK im direkten Schreiben hinterlässt keine IDs |
| bestanden | V4-E1 canonicalPair: zeichengleich zu canonical(h) und dem Prüfsummentext von contentHash – simulierte Hände, Hände mit Import-Metadaten, Sonderfälle, 3.000 Zufallsobjekte |
| bestanden | V4-E2 sha256 (Node, synchron) = WebCrypto für Zufallstexte mit Unicode, einzelnen Ersatzzeichen und Länge 0 |
| bestanden | V4-E3 Gespeicherte Rohdaten nach dem beschleunigten Import: json = canonical(Hand), hash = contentHash(Hand) je Datensatz (unabhängig berechnet) |
| bestanden | V4-M1 Migration eines mit PAI 0.2.0 angelegten Speichers: geprüfte Sicherung davor (Datei und Rohsicherung), Rohdaten bytegleich, Lebenszeit-Kennzahlen gleich, Hypothese erhalten, Profile Format 2, verify ok |
| bestanden | V4-M2 Abbruch während der Sicherung vor der Migration: keine unvollständige .bak, nur .<pid>.tmp; nächstes Öffnen migriert mit neuer geprüfter Sicherung und meldet die Reste |
| bestanden | V4-M3 Zwei Prozesse öffnen gleichzeitig einen 0.2.0-Speicher: genau eine Migration, beide öffnen fehlerfrei, eine Sicherung |
| bestanden | V4-B1 Sicherung und Wiederherstellung (SQLite → Datei → SQLite): Prüfsumme und Rohdaten gleich, Profile gleich, zweite Sicherung inhaltsgleich; Manipulationen abgelehnt |
| bestanden | V4-L1 Gezielte Löschung (beide Modi): Klarname physisch entfernt, WAL leer, andere Spieler unverändert bzw. = Referenz, keine verwaisten Datensätze |
| bestanden | V4-S1 Öffnen/Schließen 60-mal mit kleinen Lieferungen: keine offenen Dateideskriptoren, keine liegengebliebenen Sperren, Datei wächst je Hand gleichmäßig, Ergebnis = Referenz |
| bestanden | V4-P1 Profile hängen nicht von Neustarts ab: Fortschreiben nach JSON-Rundreise je Lieferung = Neuberechnung in einem Durchlauf; keine NaN/Infinity, keine Relevanz-Sicht für af |
| bestanden | V4-P2 Migration Speicherformat 2 → 3: Sicherung davor, Rohdaten unverändert, Profile neu berechnet (ohne af-Relevanz) |
| bestanden | V4-P0 val04: 30 neue Spieler-IDs, kein Typ-/Parametersatz aus einem bisherigen Pool |

V4-DB: 16 von 16 Tests aus `v04-db.test.js` bestanden (dazu V4-P0 aus `v04-pools.test.js`; Prüfbericht D, N-4). Gesamtlauf `npm test` (Ausgabe `tests/results/v04/db/npm-test.txt`, unter Last): 218 von 218 bestanden, 0 nicht bestanden, Dauer 96 s.

Hinweis: In zwei früheren Gesamtläufen dieser Sitzung unter Lastmittel ≈ 15 (2 Kerne, `nice 15`) scheiterten ausschließlich die harten Zeitgrenzen H2, C1, C5 (≤ 2 s je Empfehlung); die Gegenprobe C1 scheiterte unter derselben Last ebenso mit dem unveränderten Ausgangsstand 0ceda36. Bei geringerer Last bestanden alle drei (`tests/results/v04/db/latenz-wiederholung.txt`) und der obige Gesamtlauf (L-45). `node tools/deps.js`: keine Zyklen zwischen Modulen.

## 4. Effizienz ohne Qualitätsverlust

Änderungen: (1) Import und Prüfung bilden den kanonischen Text einer Hand und den Text der Inhalts-Prüfsumme in **einem** Durchlauf (`canonicalPair`, zeichengleich zu `canonical` und `contentHash`: V4-E1 mit 3.250 Fällen, V4-E3); (2) SHA-256 in Node synchron über `node:crypto` statt eines WebCrypto-Auftrags je Hand (gleiche Bytes über `TextEncoder`; V4-E2 gegen WebCrypto und FIPS-180-2-Testvektor; im Browser unverändert WebCrypto). Datenformat unverändert. Gemessen vor der Behebung von DB4-9 (Vergleich identischer Stände außer diesen beiden Änderungen).

Messung `tools/db-bench.js`: 3.000 Hände, 300 Spieler, Lieferungen à 2.500, Reihenfolge Vergleich → aktuell → aktuell → Vergleich, Vergleichsstand 0ceda36 (Beginn 0.4.0), aktuell b580d30; Lastmittel zu Beginn 12,1, am Ende 20,7.

| Stand | Import CPU s (Median) | Import Wand s | Prüfung CPU s | Prüfung Wand s | verify ok | Spitzen-RSS MB |
|---|---|---|---|---|---|---|
| Vergleich | 3,91 | 159,6 | 3,83 | 147,9 | ja | 269 |
| aktuell | 3,27 | 143,5 | 2,87 | 116,3 | ja | 287 |

Verhältnis aktuell/Vergleich (CPU): Import **0,836**, Prüfung **0,749**.

Zeilenvergleich der Dateien (Hände mit gespeicherten Bytes, Spieler, Zuordnungen, Profile, Metadaten, Hypothesen): **identisch** (hands 3.000 Zeilen =, players 300 Zeilen =, hand_players 18.000 Zeilen =, profiles 300 Zeilen =, meta 4 Zeilen =, hypotheses 0 Zeilen =).

Geprüft und verworfen: größerer SQLite-Seitencache und Verzicht auf den Index `hp_rid` – der reine SQLite-Anteil des Imports lag in einer Erkundungsmessung bei ≈ 2 % der Import-CPU-Zeit; der Index-Verzicht hätte eine Formatänderung (Migration, Sicherung) für ≈ 20 % Dateigröße bei 1 Mio. Händen bedeutet und das Löschen von der Übereinstimmung zwischen Rohdaten und Zuordnung abhängig gemacht (Abschnitt 8).

## 5. Konsistenz nach echten Prozessabbrüchen (SIGKILL)

`tools/db-crash-test.js`: Ein Kindprozess schreibt in eine SQLite-Datei und wird mit SIGKILL beendet – an genau bestimmten Stellen (der Prozess sendet sich selbst SIGKILL; für die Datei gleichwertig mit `kill -9`) oder zu zufälligen Zeitpunkten durch den Elternprozess. Danach: `quick_check`, Öffnen (Wiederanlauf), `verify()` vollständig einschließlich verwaister Datensätze, Prüfung auf Teil-Lieferungen, Fortsetzen der unterbrochenen Arbeit; das Endergebnis muss einem Lauf ohne Abbruch gleichen (Prüfsummen über Rohdaten, Profile, Populationswerte).

Teil A (Import): Code 38302c5; Teil B (Löschung, Migration, Wiederherstellung, Langzeit): Code b580d30 + Änderungen am Werkzeug – Teil B lief vor der Behebung von DB4-9 (betrifft nur abgeleitete af-Werte der Profile, nicht Löschung, Migration oder Wiederherstellung) und wurde aus Zeitgründen nicht wiederholt.

### 5.1 Großer Import in Lieferungen

Grundbestand 1500 Hände, Import von 6000 Händen in Lieferungen à 2000 (je Lieferung ein Schreibabschnitt); Abbruch an 5 festen Stellen und zu zufälligen Zeitpunkten innerhalb einer zufälligen Lieferung

| # | Abbruch | quick_check | verify | gespeicherte Lieferungen (erwartet) | Fortsetzung: Dubletten/neu | Ende = Referenz | bestanden |
|---|---|---|---|---|---|---|---|
| 1 | fest: start, Lieferung 1 | ok | ja | 1 (1) | 2.000/4.000 | ja | ja |
| 2 | fest: hands, Lieferung 1 | ok | ja | 1 (1) | 2.000/4.000 | ja | ja |
| 3 | fest: profiles, Lieferung 1 | ok | ja | 1 (1) | 2.000/4.000 | ja | ja |
| 4 | fest: precommit, Lieferung 1 | ok | ja | 1 (1) | 2.000/4.000 | ja | ja |
| 5 | fest: postcommit, Lieferung 1 | ok | ja | 2 (2) | 4.000/2.000 | ja | ja |
| 6 | zufällig: Lieferung 1, 151.408 ms | ok | ja | 1 | 2.000/4.000 | ja | ja |
| 7 | zufällig geplant (Anteil 0,991), **kein Abbruch**: Kind vorher fertig | ok | ja | 3 | 6.000/0 | ja | kein Abbruch – nicht gewertet |
| 8 | zufällig: Lieferung 0, 4.769 ms | ok | ja | 0 | 0/6.000 | ja | ja |

### 5.2 Import einer großen JSON-Lines-Datei

importHistory einer JSON-Lines-Datei mit 6000 Händen (intern Schreibabschnitte à 5.000 Hände in Reihenfolge Zeit/ID) in einen Bestand von 1500 Händen; SIGKILL nach zufälligem Anteil der geschätzten Dauer; danach erneuter Import derselben Datei

| # | Abbruch | quick_check | verify | neue Hände gespeichert | nur ganze Teile | Fortsetzung neu/Dubletten | Ende = Referenz | bestanden |
|---|---|---|---|---|---|---|---|---|
| 1 | 1.877 ms (Anteil 0,09) | ok | ja | 0 | ja | 6.000/0 | ja | ja |
| 2 | nach Ende | ok | ja | 6.000 | ja | 0/6.000 | ja | ja |
| 3 | 3.606 ms (Anteil 0,31) | ok | ja | 0 | ja | 6.000/0 | ja | ja |
| 4 | 9.504 ms (Anteil 0,83) | ok | ja | 0 | ja | 6.000/0 | ja | ja |

### 5.3 Gezielte Löschung

deletePlayer eines Spielers mit 50 Händen (Bestand 1500 Hände) in beiden Modi; SIGKILL nach Vermerk des Auftrags, nach der Hälfte der Rohdaten, nach dem Entfernen aus der Spieler-Tabelle, vor und nach COMMIT, während VACUUM

| # | Modus | Abbruch | quick_check | verify | Zustand nach Abbruch | Klarname noch in Datei | bestanden |
|---|---|---|---|---|---|---|---|
| 1 | pseudonymize | del-pending | ok | ja | unverändert (zurückgerollt) (wie erwartet) | nein (nach erneuter Löschung) | ja |
| 2 | pseudonymize | del-mid | ok | ja | unverändert (zurückgerollt) (wie erwartet) | nein (nach erneuter Löschung) | ja |
| 3 | pseudonymize | del-forget | ok | ja | unverändert (zurückgerollt) (wie erwartet) | nein (nach erneuter Löschung) | ja |
| 4 | pseudonymize | del-precommit | ok | ja | unverändert (zurückgerollt) (wie erwartet) | nein (nach erneuter Löschung) | ja |
| 5 | pseudonymize | del-postcommit | ok | ja | vollständig gelöscht (wie erwartet) | nein | ja |
| 6 | pseudonymize | del-vacuum (+24 ms) | ok | ja | vollständig gelöscht (wie erwartet) | nein | ja |
| 7 | remove-hands | del-pending | ok | ja | unverändert (zurückgerollt) (wie erwartet) | nein (nach erneuter Löschung) | ja |
| 8 | remove-hands | del-mid | ok | ja | unverändert (zurückgerollt) (wie erwartet) | nein (nach erneuter Löschung) | ja |
| 9 | remove-hands | del-forget | ok | ja | unverändert (zurückgerollt) (wie erwartet) | nein (nach erneuter Löschung) | ja |
| 10 | remove-hands | del-precommit | ok | ja | unverändert (zurückgerollt) (wie erwartet) | nein (nach erneuter Löschung) | ja |
| 11 | remove-hands | del-postcommit | ok | ja | vollständig gelöscht (wie erwartet) | nein | ja |
| 12 | remove-hands | del-vacuum (+105 ms) | ok | ja | vollständig gelöscht (wie erwartet) | nein | ja |

### 5.4 Layout-Migration einer 0.2.0-Datei

Datei mit 4000 Händen, angelegt mit dem Code von PAI 0.2.0 (Layout 1, Speicherformat 1); Öffnen mit dem aktuellen Code (Sicherung, Umbau, VACUUM), SIGKILL in jeder Phase

| # | Abbruch in Phase | quick_check | Datei danach | Sicherungen vollständig/unvollständig/.tmp | verify nach Öffnen | Rohdaten unverändert | bestanden |
|---|---|---|---|---|---|---|---|
| 1 | BK0 (+231 ms) | ok | Layout 1 (unverändert) | 0/0/1 | ja | ja | ja |
| 2 | BK1 (+139 ms) | ok | Layout 1 (unverändert) | 1/0/0 | ja | ja | ja |
| 3 | COPY (+327 ms) | ok | Layout 1 (unverändert) | 1/0/0 | ja | ja | ja |
| 4 | mig-precommit | ok | Layout 1 (unverändert) | 1/0/0 | ja | ja | ja |
| 5 | VAC (+307 ms) | ok | Layout 2 | 1/0/0 | ja | ja | ja |
| 6 | BK0 (+228 ms) | ok | Layout 1 (unverändert) | 0/0/1 | ja | ja | ja |
| 7 | COPY (+121 ms) | ok | Layout 1 (unverändert) | 1/0/0 | ja | ja | ja |
| 8 | VAC (+199 ms) | ok | Layout 2 | 1/0/0 | ja | ja | ja |

### 5.5 Wiederherstellung einer Sicherung

importBackup einer Sicherung mit 1500 Händen in eine leere Datei (ein Schreibabschnitt); SIGKILL nach zufälligem Anteil der geschätzten Dauer

| # | Abbruch | Hände danach | verify | Ende = Quelle | bestanden |
|---|---|---|---|---|---|
| 1 | 9.055 ms | 0 | ja | ja | ja |
| 2 | 2.012 ms | 0 | ja | ja | ja |
| 3 | 5.752 ms | 0 | ja | ja | ja |

Gesamt: 35 Versuche, davon 33 mit tatsächlichem SIGKILL – **33 von 33 bestanden**. 2 Versuch(e) ohne Abbruch (Kindprozess vor dem geplanten Zeitpunkt fertig; Endzustand geprüft: in Ordnung) – zählen nicht als Abbruchversuch. Beim JSON-Lines-Import traf kein zufälliger Abbruch den Zustand „erster Teil à 5.000 bestätigt, zweiter offen“ (Abbruch vor dem ersten Teil oder nach dem Ende); dieser Zustand ist durch die festen Stellen des Lieferungsimports (gleicher Schreibabschnitt) abgedeckt, für den Dateiimport selbst offen. Teil A: 5.924 s Wandzeit, Lastmittel 10,2 → 3,7; Teil B: 3.629 s Wandzeit, Lastmittel 11,5 → 16,9.

## 6. Langzeitstabilität

120 Sitzungen à 40 Hände (120 Spieler) mit Öffnen/Schließen je Sitzung, Profilabrufen, Handverlauf, Löschung alle 30 Sitzungen, Stichprobenprüfung und GC alle 15 Sitzungen

| Sitzung | Hände | Heap nach GC MB | RSS MB | Datei MB | offene Deskriptoren (Differenz) | Stichprobe ok |
|---|---|---|---|---|---|---|
| 15 | 600 | 129,9 | 448 | 0,75 | 0 | ja |
| 30 | 1.200 | 137,8 | 448 | 1,36 | 0 | ja |
| 45 | 1.800 | 130,0 | 448 | 1,98 | 0 | ja |
| 60 | 2.400 | 139,1 | 449 | 2,35 | 0 | ja |
| 75 | 3.000 | 130,2 | 449 | 2,83 | 0 | ja |
| 90 | 3.600 | 139,7 | 449 | 3,18 | 0 | ja |
| 105 | 4.200 | 130,2 | 449 | 3,65 | 0 | ja |
| 120 | 4.800 | 140,3 | 425 | 3,93 | 0 | ja |

Endprüfung verify: ja; Endstand = Referenz ohne Schließen (alle Profile zeichengleich): ja; Dateiwachstum je 1.000 Hände erste/zweite Hälfte: 0,867 / 0,611 MB; Heap letzte/frühe Messpunkte: 1,010 (Kriterium ≤ 1,1); gelöschte Spieler: 4. Bestanden: ja (815 s).

## 7. Skalierung 30.000 / 100.000 / 1.000.000 Hände

`tools/scale-test.js` (5.000 Spieler, Sitzungen à 25 Hände, Lieferungen à 5.000 Hände). 0.3.0: `tests/results/v03/scale/`, unter anderer Parallellast (dort nur Wandzeiten). 0.4.0: `tests/results/v04/scale/` mit CPU-Zeiten und Lastangaben. Ein Lauf mit `partial` ist **nicht abgeschlossen** (offen).

| Hände | Version | Status | DB MB | Import Wand s | Import CPU s (Hände je CPU-s) | CPU-Anteil Import | Lastmittel je Block/Phase (Mittel/Max) | Profilabruf ms Median/p95 | Handverlauf ms Median | Prüfung | Integrität | Stichprobe | Spitzen-RSS MB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 30.000 | 0.3.0 | abgeschlossen | 43,4 | 25,1 | – | – | – (unter Last) | 0,96 / 3,6 | 1,21 | vollständig ja (27 s) | – | 240/4800, 0 Abw. | 1.599 |
| 30.000 | 0.4.0 | abgeschlossen, bestanden | 43,4 | 1.015,8 | 23,7 (1.266) | 0,02 | 18,1 / 20,2 | 1,25 / 282,5 | 34,70 | vollständig ja (975 s) | ja (1 s) | 240/4800, 0 Abw. | 2.131 |
| 100.000 | 0.3.0 | abgeschlossen | 107,7 | 170,3 | – | – | – (unter Last) | 2,07 / 7,5 | 6,61 | vollständig ja (144 s) | – | 240/4800, 0 Abw. | 2.742 |
| 100.000 | 0.4.0 | abgeschlossen, **nicht bestanden**: Profilabruf-Median ≤ 5 ms (gemessen 11,7 ms unter Last) (2 Sitzungen, Code b580d30 → 38302c5) | 107,7 | 2.561,9 | 161,3 (620) | 0,06 | 9,6 / 16,4 | 11,70 / 46,4 | 37,98 | vollständig ja (231 s) | ja (0 s) | 240/4800, 0 Abw. | 2.736 |
| 1.000.000 | 0.3.0 | abgeschlossen | 681,6 | 3.363,0 | – | – | – (unter Last) | 2,08 / 10,7 | 41,23 | Prüfsummen/Gültigkeit ja (266 s) | – | 240/4800, 0 Abw. | 2.446 |
| 1.000.000 | 0.4.0 | **offen**: 100.000 von 1.000.000 importiert (Stand „import 100000“, 2 Sitzung(en)) | – | 3.739,9 | 145,8 (686) | 0,04 | 17,6 / 27,1 | – | – | – | – | – | 2.181 |

Importblöcke 30.000 (je 20.000 Hände; CPU s je Block, Lastmittel): 20k: 14,8 s (18,8); 30k: 8,9 s (20,2).

Importblöcke 100.000 (je 20.000 Hände; CPU s je Block, Lastmittel): 20k: 12,6 s (16,4); 40k: 17,1 s (15,8); 60k: 38,8 s (9,3); 80k: 45,5 s (15,9); 100k: 47,4 s (9,2).

Importblöcke 1.000.000 (je 20.000 Hände; CPU s je Block, Lastmittel): 20k: 13,2 s (27,1); 40k: 15,0 s (15,9) fortgesetzt; 60k: 33,5 s (19,4); 80k: 42,0 s (15,8); 100k: 42,2 s (10,0).

Speicher je Phase (0.4.0, RSS / Heap MB): 30.000: import 1.089/882, nach Import 1.089/882, Abfragen 1.234/628, verify 1.974/1.749, Integrität 1.974/1.749, Stichprobe 2.093/1.872; 100.000: import 2.716/1.314, nach Import 2.718/1.314, Abfragen 2.736/1.772, verify 2.210/1.228, Integrität 2.210/1.228, Stichprobe 2.211/1.260; 1.000.000: .

## 8. Offene Punkte

- Alle Zeitmessungen dieser Sitzung unter starker Parallellast; eine Wiederholung ohne Parallellast steht aus ([SPAETER](SPAETER.md)).
- 1.000.000 Hände: siehe Tabelle in Abschnitt 7; ein nicht abgeschlossener Lauf lässt sich mit `node tools/scale-test.js 1000000 5000 tests/results/v04/scale/scale-1000000.json --work=<verzeichnis>` fortsetzen (Arbeitsverzeichnis mit Datenbank und Zwischenstand, nicht im Repository).
- Der 1-Mio.-Lauf wurde bei 100.000 Händen vom Speicherwächter der Arbeitsumgebung beendet (gemeinsame Speichergrenze aller parallelen Läufe; RSS des Prozesses 2,76 GB laut Systemprotokoll) und danach wegen der Zeitvorgabe nicht fortgesetzt. Der Arbeitsspeicher während des Imports (≈ 2,7 GB RSS bereits bei 100.000 Händen, wie in 0.3.0) ist der nächste Ansatzpunkt: Zwischenspeicher begrenzen, Erzeugung in kleineren Blöcken.
- 100.000 Hände: Import und Abfragen mit Code b580d30 (vor DB4-9), Fortsetzung nach Abbruch durch die Laufzeitgrenze mit 38302c5 – dabei lief die Migration 2 → 3 (Neuberechnung aller Profile) mit; die Prüfungen gelten für den neuen Stand. Das Kriterium Profilabruf ≤ 5 ms ist mit 11,7 ms **nicht bestanden** (gemessen unter Last, L-45; Wiederholung ohne Last offen). Der 30.000-Hände-Lauf lief mit Code b580d30 (vor DB4-9, Speicherformat 2).
- Verzicht auf den Index `hp_rid` (≈ 20 % der Datei bei 1 Mio. Händen, Messung 0.3.0) und Kompression je Stapel: Formatänderungen, nicht umgesetzt.
- Der Profil-Zwischenspeicher einer Instanz ist nicht begrenzt (≈ 64 MB JSON bzw. ≈ 250 MB Heap bei 4.800 Profilen nach 20.000 Händen); für den Trainer mit wenigen Gegnern unkritisch, bei sehr vielen Spielern begrenzen.
- Abbruchversuche prüfen Prozessabbrüche, keine Stromausfälle (synchronous = NORMAL: nach einem Betriebssystemabsturz können die letzten bestätigten Schreibabschnitte fehlen, die Datei bleibt konsistent).
