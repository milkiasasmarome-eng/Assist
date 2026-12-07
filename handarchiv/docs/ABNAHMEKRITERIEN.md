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
dieser Fassung tatsächlich ausgeführt wurde. Nummerierung und Reihenfolge = die besonders wichtigen Abnahmefälle des Auftrags (§ 28).

| FAT | Prüffall (§ 28) | Kriterien | Nachweis in dieser Umgebung |
|---|---|---|---|
| 1 | Anwendung unter Windows starten (portable EXE, ohne Installation und ohne Administratorrechte, eigener Datenbereich) | K15 | nur auf einem Windows-Rechner |
| 2 | Autorisierte Trainingsaufzeichnung starten und beenden (Bildschirm/Fenster/Bereich; Start, Pause, Fortsetzen, Stopp, Status) | – | Desktop-Anwendung (Linux-Build) mit Bedienung über die Oberfläche: E1, E2, E3 |
| 3 | Automatische nachträgliche Auswertung durchführen (startet nach Aufnahmeende, unterbrechbar und fortsetzbar) | K7 | E1/E2 in der Anwendung; Unterbrechung/Fortsetzung |
| 4 | Spielerprofile aus validierten Beobachtungen erstellen (Stichprobe, Gelegenheiten, Intervall, Abdeckung, Aktualisierung; Stil erst ab Mindestdaten) | K1, K4 | Archiv nach E1/E2 |
| 5 | Erneute Trainingssitzung desselben Spielers auswerten | K2 | PokerTrainer: Gegner mit eigenem Namen in D2b und E2 (zwei Sitzungen derselben Umgebung) |
| 6 | Vorhandenes Spielerprofil korrekt erweitern (Zählwerte = Summe beider Sitzungen, keine Doppelzählung, Aktualisierungszeit) | K2, K6 | wie 5 |
| 7 | Gleichnamige Spieler verschiedener Trainer getrennt behandeln; generische Namen nicht automatisch zusammenführen | K2 | Archiv mit PokerTH- und PokerTrainer-Daten; Test HA-I* |
| 8 | Unterschiedliches Trainingsprogramm auswerten | K1–K4, K10 | E1 (PokerTH) und E2 (PokerTrainer) |
| 9 | Unbekanntes Layout korrekt erkennen oder kalibrieren | K5 | E3 |
| 10 | Programmneustart ohne Datenverlust | K9 (Zählwerte) | Anwendung beenden und neu starten, Zählwerte und Archivprüfung vergleichen |
| 11 | Dieselbe Aufnahme erneut importieren, ohne Daten zu verdoppeln | K6 | E1 ein zweites Mal importieren |
| 12 | Fehlerhafte oder unvollständige Aufzeichnung sicher behandeln (abgebrochene Aufnahme, beschädigte Datei, fremde Datei) | – | Import beschädigter/fremder Dateien, abgebrochene Aufnahme; keine Daten übernommen, klare Meldung |
| 13 | Excel-Datei exportieren (9 Blätter, CSV) | K8 | Export aus dem Archiv, Gegenprobe openpyxl |
| 14 | Datenbank sichern und wiederherstellen (Archivprüfung, kontrollierte Löschung) | K9 | Sicherung → Änderung → Wiederherstellung → Vergleich |
| 15 | Nachweisen, dass während der Aufnahme keine strategische Analyse stattfindet | K7, K11, K12 | Sperren während der Aufnahme (Oberfläche und Hauptprozess), Architekturprüfung (Aufnahme ohne Analyse) |
| 16 | Nachweisen, dass der ursprüngliche Entwicklungsstand unverändert ist | K14 | `git ls-remote` gegen die Sicherung, `git diff --stat` |

Zusätzlich berichtet (keine eigenen FAT-Nummern): Modularität (Trainerprofil entfernbar, Architekturprüfung R1–R7, HA-M1/HA-M2),
Kalibrierung des zweiten Trainers nur über Daten, retrospektiver Bericht (K11), Paketinhalt und Netz (K12, K13).

## 4. Gesamtbewertung

Die Anwendung gilt als **abgenommen**, wenn K1–K14 erfüllt sind, alle FAT-Fälle außer 01 bestanden sind **und** FAT 01 (Windows) auf
einem Windows-Rechner bestanden ist. Solange FAT 01 nicht durchgeführt ist, lautet der Status höchstens „technisch geprüft unter
Linux, Windows-Abnahme offen“. Eine endgültige Freigabe erfordert zusätzlich eine geeignete Sicherung und die ausdrückliche
Freigabe durch den Nutzer.

## Änderungen

Alle Änderungen außer der letzten vor der ersten Bewertungsaufnahme; Grenzwerte und Kriterien K1–K15 unverändert.

| Datum | Änderung | Grund |
|---|---|---|
| 07.12.2026 | Entwicklungsaufnahme D2 ersetzt durch **D2b** (PokerTrainer 2.1, Seite **1280×1120**). E2 wird in derselben Größe aufgezeichnet; E3 in einer anderen Größe (1100×900), für die kein Profil existiert | Bei 1280×1000 erscheint mit wachsendem Handverlauf eine Bildlaufleiste der Seite, die das Layout während der Aufnahme verschiebt (D2 für die Kalibrierung unbrauchbar). D2 wird nicht verwendet |
| 07.12.2026 | Referenz für E2: **„Vollständige Sicherung“ des PokerTrainers (JSON)** statt Textexport der Handhistorie; übernommen werden nur am Tisch sichtbare Inhalte (Umsetzer `tests/reference/pokertrainer-sicherung.js`) | Gleicher Inhalt maschinenlesbar mit Zeitstempeln; der Textexport müsste erst mit einem eigenen Leser zurückgewandelt werden (zusätzliche Fehlerquelle) |
| 07.12.2026 | Zuordnung Archivhand ↔ Referenzhand über Handnummer und Zeitstempel (±3 min); Messung am Archiv der Anwendung mit `tests/praxis/messung.mjs` | Der Trainer nummeriert Hände je Sitzung; die Sicherung enthält alle Sitzungen |
| 07.12.2026 | FAT-Liste auf die 16 besonders wichtigen Abnahmefälle des Auftrags (§ 28) umgestellt (Nummern 1–16 in dessen Reihenfolge); die bisherigen Prüffälle (Modularität, Kalibrierung über Daten, Rückblick, Paket) werden als Zusatznachweise berichtet | Abgleich mit dem Auftrag: Die Abnahme soll genau dessen 16 Fälle bewerten; Kriterien K1–K15 und Grenzwerte unverändert |
| 07.12.2026 (nach E1–E3, vor E1′) | K12: Messung zusätzlich zur Laufzeit mit Chromium-Netzprotokoll und strace über einen ganzen Ablauf (`tests/praxis/netzpruefung.mjs`); Grenzwert unverändert (0) | L-H21: eine browserinterne Anfrage (Wörterbuch der Rechtschreibprüfung) lief am Netzfilter vorbei; die bisherige Messung (Programmcode, CSP, Filter des Hauptprozesses) hätte sie nicht erkannt. K12 wird für beide Stände berichtet |
