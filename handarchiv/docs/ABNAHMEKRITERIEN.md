# Abnahmekriterien Poker-Handarchiv 0.1.0

**Festgelegt am 07.12.2026, vor der Abschlussmessung und vor dem Aufzeichnen der Bewertungsaufnahmen.** Der Commit, der diese Datei
einführt, liegt zeitlich vor jeder Bewertungsaufnahme. Kriterien werden danach nicht mehr geändert; muss doch etwas geändert werden,
steht die Änderung mit Datum und Grund unten im Abschnitt „Änderungen“, und beide Bewertungen werden berichtet (Lernprotokoll
Ausgangsprojekt L-18).

## 1. Daten: Entwicklung und Bewertung strikt getrennt

| Kennung | Art | Trainer | Verwendung |
|---|---|---|---|
| D1 | Entwicklungsaufnahme | PokerTH 1.1.2 (lokales Spiel, 6 Spieler, 1280×800) | darf beliebig oft ausgewertet werden; Grundlage der Kernentwicklung |
| D2 | Entwicklungsaufnahme | PokerTrainer 2.1 (eigenes Programm, 1280×1000) | nur zum Kalibrieren des PokerTrainer-Profils und Schreiben seiner Grammatik |
| E1 | **Bewertungsaufnahme** | PokerTH 1.1.2 | genau eine Auswertung mit dem eingefrorenen Messcommit |
| E2 | **Bewertungsaufnahme** | PokerTrainer 2.1 (neue Sitzung, neue Hände) | genau eine Auswertung mit dem eingefrorenen Messcommit |
| E3 | **Bewertungsaufnahme** | Layout, das in der Entwicklung nicht verwendet wurde (PokerTrainer 2.1 in anderer Fenstergröße, für die kein Profil existiert) | genau eine Auswertung; erwartet wird „Kalibrierung erforderlich“ ohne Daten |

Regeln:
- E1–E3 werden erst nach dem Einchecken dieser Datei aufgezeichnet. Zwischen Aufzeichnung und Messung wird kein Programmcode und kein
  Profil geändert. Der Messcommit wird im Testbericht genannt.
- Für E1/E2 spielt der eigene Testspieler gemischt (Fold/Check/Call, gesteuert durch das Testgerüst), damit er in Händen bleibt und
  eigene Karten sowie Entscheidungen messbar sind.
- Referenzen dienen **nur der Messung**, nie als Eingabe der Auswertung: E1 – PokerTHs eigenes Protokoll (`.pdb`); E2 – die
  Handhistorie des eigenen PokerTrainers (Textexport). Die Auswertung sieht ausschließlich die Bilddateien der Aufzeichnung.
- Nach einer fehlgeschlagenen Messung werden E1/E2 nicht erneut „passend“ gemacht. Für eine Wiederholung nach Fehlerbehebung wird eine
  neue Bewertungsaufnahme (E1′, E2′) erstellt; beide Ergebnisse werden berichtet.

## 2. Messbare Kriterien

| Nr. | Kriterium | Grenzwert | Messung |
|---|---|---|---|
| K1 | Falsch vollständige Hände | **0** in E1 und E2 | Jede als „vollständig“ übernommene Hand gegen die Referenz: Spieler und Plätze, Button, Blinds, jede Aktion mit Betrag (ganze Chips), Board, gezeigte Karten, Auszahlungen |
| K2 | Falsche Zuordnungen | **0** | Keine Aktion/Hand einem falschen Spieler zugeordnet (Abgleich mit Referenz); kein Spielerschlüssel über zwei Umgebungen; keine automatische Zusammenführung generischer Namen |
| K3 | Korrekt übernommene vollständige Hände | **≥ 10 je Bewertungsaufnahme** (E1 und E2 einzeln) | Anzahl Hände, die K1 erfüllen |
| K4 | Unverträgliche Teilbeobachtungen | **0** | Jede als beobachtet übernommene Aktion (Spieler, Art, Betrag) einer Teilbeobachtung stimmt mit der Referenz; als „ungeprüft“ gekennzeichnete Beträge werden getrennt gezählt und berichtet |
| K5 | Unbekanntes Layout | E3: Status „Kalibrierung erforderlich“, **0** Hände, **0** Teilbeobachtungen, **0** Spieler | Archivzählung nach der Auswertung |
| K6 | Doppelimport | **0** zusätzliche Hände/Spieler/Sitzungen | E1 ein zweites Mal importieren |
| K7 | Trennung Aufnahme ↔ Auswertung | alle Prüfpunkte bestanden | Während einer Aufnahme: laufende Auswertung angehalten und wieder eingereiht, keine neue Auswertung, keine Spiel-/Spieler-/Profil-/Berichtsanzeige, kein Export, kein Bildzugriff, keine zweite Aufnahme; danach Fortsetzung mit gleichem Ergebnis |
| K8 | Excel-Export | 9 Blätter in fester Reihenfolge, mit openpyxl lesbar; Handzeilen = Hände im Archiv | unabhängige Gegenprobe Python/openpyxl |
| K9 | Sicherung/Wiederherstellung | Zählwerte aller Tabellen nach Wiederherstellung identisch, Archivprüfung „ok“ | Sicherung → Änderung → Wiederherstellung → Vergleich |
| K10 | Eigene Karten | **0** falsche eigene Karten in E1/E2; Anteil Hände mit erkannten eigenen Karten wird berichtet | Abgleich mit Referenz |
| K11 | Verbotene Aussagen | **0** Treffer | Suche in Oberfläche, Berichten und Export nach „GTO“, „Solver“, „optimal“, „garantiert“, Handlungsempfehlungen für laufende Sitzungen und Bot-Behauptungen aus der Bilddarstellung |
| K12 | Kein Netzzugriff | **0** | Architekturprüfung R5 (Programmcode); keine Netzbibliotheken im Paket; zur Laufzeit: eine Anfrage der Oberfläche an eine externe Adresse wird abgebrochen (CSP `connect-src` nur `'self' blob: data:`, Hauptprozess bricht jede Anfrage außerhalb `app://pai/` ab) |
| K13 | Paketinhalt | keine ausgeschlossenen Module/Abhängigkeiten im Paket; SHA-256 der Dateien stimmt mit `SHA256SUMS.txt` | Inhaltsliste des ZIP gegen Regel R4 und die Ausschlussliste in `BUILD.json`; `sha256sum -c` |
| K14 | Ausgangsprojekt unverändert | alle Zweige/Referenzen außer dem Arbeitszweig identisch mit der Sicherung; Änderungen nur unter `handarchiv/` | `git ls-remote` gegen `ls-remote.txt` der Sicherung; `git diff --stat main..HEAD` |
| K15 | Windows-Lauf | portable EXE startet, Aufnahme und Auswertung laufen unter Windows | **in dieser Umgebung nicht durchführbar** (Linux-Container ohne Windows); ein Linux-Rauchtest ersetzt ihn nicht |

Grenzwerte für Laufzeit und Ressourcen (Betriebsgrenzen, keine Bestehenskriterien): Auswertungsthread höchstens 3.072 MB Heap und
6 Stunden je Aufzeichnung, höchstens 5 Versuche je Aufzeichnung und Programmstart; Archivabfragen höchstens 1.000 Zeilen je Seite.

## 3. Werksabnahme (FAT): 16 Kernprüffälle

Bewertung je Fall: **bestanden** / **fehlgeschlagen** / **nicht durchführbar** (mit Grund). Ein Fall ist nur bestanden, wenn er in
dieser Fassung tatsächlich ausgeführt wurde.

| FAT | Prüffall | Kriterien |
|---|---|---|
| 01 | Portable Windows-EXE startet ohne Installation und ohne Administratorrechte, Datenbereich getrennt | K15 |
| 02 | Aufnahme Bildschirm/Fenster/Bereich: Start, Pause, Fortsetzen, Stopp, Status | – |
| 03 | Technische Trennung Aufnahme ↔ Auswertung | K7 |
| 04 | Aufnahmeverwaltung: Import, Prüfen, Löschen, Doppelimport verhindert | K6 |
| 05 | Automatische Offline-Auswertung nach Aufnahmeende; unterbrechbar und fortsetzbar | K7 |
| 06 | Unbekanntes Layout ⇒ „Kalibrierung erforderlich“, keine erfundenen Daten | K5 |
| 07 | Kalibrierung eines zweiten Trainers (PokerTrainer 2.1) nur über Daten (Profil + Grammatik), ohne Kernänderung | R1, HA-M1 |
| 08 | Handrekonstruktion PokerTH (E1) | K1, K2, K3, K4, K10 |
| 09 | Handrekonstruktion PokerTrainer (E2) | K1, K2, K3, K4, K10 |
| 10 | Spieleridentität: sitzungsübergreifend je Umgebung; gleiche Namen in verschiedenen Trainern getrennt; generische Namen nicht zusammengeführt | K2 |
| 11 | Profile mit Stichprobe, Gelegenheiten, Intervall, Abdeckung, Aktualisierung; Stilkategorie erst ab Mindestdaten | – |
| 12 | Retrospektiver Trainingsbericht: nur Wissen zum Entscheidungszeitpunkt, getrennte Kategorien, `method`-Kennzeichnung, keine Optimalitätsaussage | K11 |
| 13 | Excel-Export (9 Blätter) und CSV | K8 |
| 14 | Sicherung, Wiederherstellung, Archivprüfung, kontrollierte Löschung | K9 |
| 15 | Modularität: Trainerprofil entfernbar ohne Kernänderung; Architekturprüfung R1–R7 | HA-M1, HA-M2 |
| 16 | Paket: ZIP, SHA-256, BUILD.json, keine ausgeschlossenen Laufzeitbestandteile, kein Netz | K12, K13 |

## 4. Gesamtbewertung

Die Anwendung gilt als **abgenommen**, wenn K1–K14 erfüllt sind, alle FAT-Fälle außer 01 bestanden sind **und** FAT 01 (Windows) auf
einem Windows-Rechner bestanden ist. Solange FAT 01 nicht durchgeführt ist, lautet der Status höchstens „technisch geprüft unter
Linux, Windows-Abnahme offen“. Eine endgültige Freigabe erfordert zusätzlich eine geeignete Sicherung und die ausdrückliche
Freigabe durch den Nutzer.

## Änderungen

Alle Änderungen vor der ersten Bewertungsaufnahme; Grenzwerte und Kriterien K1–K15 unverändert.

| Datum | Änderung | Grund |
|---|---|---|
| 07.12.2026 | Entwicklungsaufnahme D2 ersetzt durch **D2b** (PokerTrainer 2.1, Seite **1280×1120**). E2 wird in derselben Größe aufgezeichnet; E3 in einer anderen Größe (1100×900), für die kein Profil existiert | Bei 1280×1000 erscheint mit wachsendem Handverlauf eine Bildlaufleiste der Seite, die das Layout während der Aufnahme verschiebt (D2 für die Kalibrierung unbrauchbar). D2 wird nicht verwendet |
| 07.12.2026 | Referenz für E2: **„Vollständige Sicherung“ des PokerTrainers (JSON)** statt Textexport der Handhistorie; übernommen werden nur am Tisch sichtbare Inhalte (Umsetzer `tests/reference/pokertrainer-sicherung.js`) | Gleicher Inhalt maschinenlesbar mit Zeitstempeln; der Textexport müsste erst mit einem eigenen Leser zurückgewandelt werden (zusätzliche Fehlerquelle) |
| 07.12.2026 | Zuordnung Archivhand ↔ Referenzhand über Handnummer und Zeitstempel (±3 min); Messung am Archiv der Anwendung mit `tests/praxis/messung.mjs` | Der Trainer nummeriert Hände je Sitzung; die Sicherung enthält alle Sitzungen |
