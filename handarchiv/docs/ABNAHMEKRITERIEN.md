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

---

# Abnahmekriterien 0.2.0 (Korrekturrahmen K2)

**Festgelegt am 07.12.2026, vor jeder neuen Bewertungsaufnahme dieses Rahmens.** Anlass: unabhängige Prüfung von 0.1.0-rc.5
(Befunde H1–H6, M1–M11, N1–N3; der Prüfbericht selbst lag nicht vor, siehe `docs/BEFUNDMATRIX.md`). Die Kriterien K1–K15 oben bleiben
als Teilkriterien gültig, soweit unten nichts Strengeres steht. Grenzwerte werden nach dieser Festlegung nicht mehr gelockert.

## 1. Datenstatus

| Daten | Status |
|---|---|
| E1, E1′, E2, E3 | **verbraucht**: nur noch Regressionsdaten, nie wieder unabhängige Abschlussgruppe |
| D1b, D2b, dev1, f7, p3, p4, p5 | Entwicklungs- und Regressionsdaten |
| PokerTH-Aufnahmen (E1, E1′, D1b, dev1, f7, p3–p5) | nach AGENTS.md Grundsatz 2 derzeit **nicht zulässig**: nur noch für Negativtests der Sperre (keine Daten, keine Profile) |
| neue Bewertungsaufnahmen | erst nach diesem Commit; je Programm getrennte Sitzungen an verschiedenen Tagen, unter Windows (A8) |

## 2. Kriterien und Mindestwerte

Begründung der Stichproben: Bei 0 Fehlern in n unabhängigen Fällen ist die einseitige 95-%-Obergrenze der Fehlerquote 1 − 0,05^(1/n)
(≈ 3/n). 55 Hände (E2) belegen nur ≤ 5,3 %, 20 Hände (E1′) nur ≤ 13,9 %. Fehler der Bilderkennung treten gebündelt auf (gleiche
Darstellung, gleiche Namen, gleiche Sitzung); deshalb zählt zusätzlich die Zahl unabhängiger Sitzungen, und die Obergrenze wird auch
sitzungsrobust (Bootstrap über Sitzungen) berichtet.

| Nr. | Kriterium | Mindestwert / Grenzwert | Nachweis |
|---|---|---|---|
| A1 | Freigabe technisch wirksam (H1) | 100 % der Negativfälle gesperrt: nicht freigegebene, nicht zugeordnete, fremde und unbekannte Quellen erzeugen in Auswertung, Übernahme, Profilen, Berichten und Export **0** Daten; Nachweis nur mit passender Programmdatei **und** Bestätigung; Widerruf wirkt sofort | Unit-Tests HA-AU1–AU6, HA-K1; Paketprüfung `tests/praxis/k2-freigabe-paket.mjs` |
| A2 | Mathematische Referenzprüfung (H2) | alle Referenzfälle (All-in für weniger, Seitentöpfe, Mehrspieler mit noch handelnden Gegnern, kurzer Big Blind, effektiver Stack, Informationsstand, Einsatzgrößen) gleich der unabhängigen Rechnung: Beträge exakt, EV ±1 Chip bei exakter Equity; Equity exakt gegen unabhängigen Evaluator (Abweichung ≤ 1·10⁻⁶), Monte Carlo im ausgewiesenen 95-%-Band | HA-RM1–RM6; Gegenrechnung der Befundgruppe Mathematik |
| A3 | Falsch vollständige Hände (K1 verschärft) | **0** Fehler in **≥ 150** vollständigen Händen je unterstütztem Programm aus **≥ 10** unabhängigen Sitzungen (Obergrenze nominal ≤ 2,0 %; sitzungsrobust berichtet) | Messung gegen Referenz (`tests/praxis/messung.mjs`) |
| A4 | Unverträgliche Teilbeobachtungen (K4 verschärft) | **0** in **≥ 100** Teilbeobachtungen je Programm (Obergrenze ≤ 3,0 %) | wie A3 |
| A5 | Spieleridentifikation | 0 falsche Zuordnungen; sitzungsübergreifende Verknüpfung gegen Referenz-IDs mit **0** falschen Verknüpfungen über **≥ 59** unabhängige Identitäten (Obergrenze ≤ 5 %); 0 automatische Zusammenführungen generischer Namen; eigener Spieler nie mit einem Gegner zusammengeführt; Kollisionsschutz der Schlüssel (64 Bit) | HA-ID1/ID2, HA-I1; Referenzabgleich |
| A6 | Statistische Verzerrung und Abdeckung (H3) | jede Kennzahl mit Abdeckung; „belastbar“ nie bei Abdeckung < 90 % oder selektivem Fehlen; für jede als „belastbar“ gekennzeichnete Kennzahl liegt der Referenzwert (alle Hände, nur öffentliche Aktionen) im 95-%-Intervall – jede Ausnahme begründet; selektives Fehlen je Programm gemessen und dokumentiert | HA-ST1–ST3; Referenzvergleich je Programm |
| A7 | Praktisch relevante Erkennungsqualität | verwertbar (vollständig + teilweise) **≥ 50 %** der Hände im Textprotokoll je Programm, mit Intervall; Anteil vollständig berichtet | Messung |
| A8 | Windows-Erkennungsqualität | A3, A4 und A7 unter Windows 10 oder 11 x64 bei Skalierung 100 % **und** mindestens einer weiteren (125 % oder 150 %), mindestens 2 Bildschirmauflösungen; „Kalibrierung erforderlich“ bei abweichender Darstellung ausdrücklich geprüft | Windows-Lauf (W1–W12, `docs/FAT.md`) |
| A9 | Ressourcen | Spitzen-Arbeitsspeicher aller Prozesse **≤ 3 GiB** während Aufnahme und Auswertung; Auswertungsdauer **≤ 3 h je Aufnahmestunde** (4 Kerne); Speicherbedarf je Aufnahmestunde gemessen und nicht über dem in `docs/TESTERGEBNISSE.md` K2 festgehaltenen Entwicklungswert | Diagnoseprotokoll (Windows), Messung |
| A10 | Große Datenbestände | synthetisches Archiv mit **100.000** vollständigen Händen: Öffnen, alle Profile, Excel- und CSV-Export, Archivprüfung je **≤ 10 min**, kein Absturz | Lasttest |
| A11 | Excel-Grenzen | mehr als 1.048.575 Zeilen je Blatt ⇒ Aufteilung in Folgeblätter ohne Abbruch; Zellen über 32.767 Zeichen gekürzt und gekennzeichnet; Datei öffnet ohne Reparaturmeldung in Microsoft Excel und openpyxl | HA-AU6, K8; Excel unter Windows |
| A12 | Kompatibilitätsnachweis | Einstufung je Programm nach Korrekturauftrag § 12 (ohne Kalibrierung / nach grafischer Kalibrierung / nur Import / nicht unterstützt / nicht zulässig); „unterstützt“ nur mit A3, A4, A7; abgelehnte Layouts und Importe zählen nicht als Bilderkennungsnachweis | `docs/KOMPATIBILITAET.md` |
| A13 | Dauerhafte Sicherung der Testdaten | Bewertungs- und Regressionsdaten, Referenzen und Messergebnisse mit SHA-256 auf einem **dauerhaften, vom Nutzer genehmigten** Speicher; Wiederherstellung in frischer Umgebung geprüft | Sicherungsprotokoll |
| A14 | Wiederherstellbarkeit | aus der Sicherung: Quellstand (Git-Bündel) → `npm ci` → `npm run check` grün → Build; Archiv (auch älteres Format, mit Migration und Sicherung) → gleiche Zählwerte | HA-AU5; Wiederherstellungstest |
| A15 | Ausgangsprojekt unverändert | alle Referenzen außer dem Arbeitszweig gleich der Referenzliste der K2-Sicherung; Änderungen nur unter `handarchiv/`; PokerTrainer-Projekt und test6 unberührt | `git ls-remote`, `git diff`, `git status` |

### Ergänzungen nach der Gegenprüfung (07.12.2026, vor jeder neuen Bewertungsaufnahme; nur strenger)

- **Unabhängigkeit der Referenz (A3–A5):** Programm und Messreferenz bauen Hände derzeit mit demselben Baustein
  (`src/data/build-hand.js`, Regelwerk). Für A3–A5 zählt nur ein Abgleich, der die Rohangaben der Referenz (Trainer-Sicherung bzw.
  -Protokoll) feldweise **ohne** diesen gemeinsamen Baustein vergleicht, oder zusätzlich zur bisherigen Messung eine unabhängige
  Umsetzung. Bis dahin sind gemessene „0 Fehler“ nur gegen gleichartige Fehler im gemeinsamen Baustein blind.
- **Messung am freigegebenen Stand:** A3–A7 gelten nur für Messungen mit dem Build-Commit des Freigabekandidaten. Messungen älterer
  Stände sind Regressionshinweise.
- **Wiederholungen:** Jede Bewertungsaufnahme eines Stands wird berichtet und zählt. Scheitert sie, wird der Fehler behoben und mit
  **neuen** Daten am neuen Stand gemessen; die alte Aufnahme wird Regressionsdatum. „Messen bis bestanden“ an demselben Stand ist
  ausgeschlossen.
- **Testdaten-Sicherung (A13):** Zur Sicherung gehören auch die Messergebnisse (`*-messung.json`) und Referenzen jeder Bewertungs- und
  Entwicklungsaufnahme.

## 3. Gesamtbewertung

Abgenommen ist 0.2.0 erst, wenn A1–A15 sowie K6–K9 und K11–K13 erfüllt sind, die Windows-Teile (A8, A9, A11, FAT 1) **unter Windows**
bestanden sind und der Nutzer ausdrücklich freigibt. Solange ein Kriterium nur unter Linux geprüft ist, lautet der Status höchstens
„technisch geprüft unter Linux, Windows-Abnahme offen“. Mit derzeit **einem** zulässigen Programm (PokerTrainer 2.1) ist das Ziel von
mindestens zwei praktisch nachgewiesenen und langfristig fünf Programmen nicht erfüllt (A12); das wird als offener Punkt geführt.
