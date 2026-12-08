# Testergebnisse Poker-Handarchiv

Stand: 07.12.2026. Alle Werte sind gemessen; nicht ausgeführte Prüfungen sind als solche gekennzeichnet und gelten als nicht geprüft.
Kriterien und Grenzwerte: `docs/ABNAHMEKRITERIEN.md` (vor der ersten Bewertungsaufnahme festgelegt). Abnahmetest: `docs/FAT.md`.

**Umgebung aller Messungen:** Linux-Container (4 Kerne, 16 GB), virtuelle Bildschirme (Xvfb 1280×800 und 1280×1300), Node.js 22,
Electron 45.2.3. **Kein Windows** – FAT 1 und K15 sind hier nicht durchführbar; ein Linux-Lauf ersetzt den Windows-Lauf nicht.

## 1. Messstände und Daten

| Kennung | Art | Trainer | Aufzeichnung | Bilder | Größe | Messstand |
|---|---|---|---|---|---|---|
| dev1 | Entwicklung | PokerTH 1.1.2 | `1c244a5e…` | 664 | – | beliebig oft ausgewertet |
| D1b | Entwicklung | PokerTH 1.1.2 | `53942694…` | 180 | – | beliebig oft ausgewertet |
| D2b | Entwicklung | PokerTrainer 2.1 (1280×1120) | `d2499744…` | 840 | – | beliebig oft ausgewertet |
| E1 | **Bewertung** | PokerTH 1.1.2 | `d685f60f…` | 1.809 | 1.885,1 MB | `9a56fe9`, genau eine Auswertung |
| E2 | **Bewertung** | PokerTrainer 2.1 (1280×1120) | `2b26db1a…` | 1.209 | 560,5 MB | `9a56fe9`, genau eine Auswertung |
| E3 | **Bewertung** | PokerTrainer 2.1 in 1100×900 (kein Profil) | `c9fb672f…` | 248 | 91,2 MB | `9a56fe9`, genau eine Auswertung |
| E1′ | **Bewertung** (Wiederholung nach K3-Fehlschlag in E1) | PokerTH 1.1.2 | `a535f998…` | 1.809 | 1.888,5 MB | `6cea5f9`, genau eine Auswertung |

Referenzen dienen nur der Messung: PokerTH-Protokoll (`.pdb`) für dev1/D1b/E1/E1′, „Vollständige Sicherung“ des PokerTrainers
(JSON) für D2b/E2. Die Auswertung sieht ausschließlich die Bilddateien. Messwerkzeug: `tests/praxis/messung.mjs` (Abgleich jeder
vollständigen Hand in allen Feldern, jeder Aktion einer Teilbeobachtung, eigener Karten, Spielerzuordnung).

Zwischen Aufzeichnung und Messung wurde weder Programmcode noch Profil geändert. Zwei Versuche, E1′ aufzunehmen, wurden nach
3 Minuten **ohne Auswertung** abgebrochen, weil die Aufnahme nur rund 0,55 statt 2 Bilder/s speicherte (L-H20); ihre Daten sind
zurückgelegt (`e1b-abgebrochen-1`, `-2`) und gehen in keine Messung ein.

## 2. Ergebnisse der Bewertungsaufnahmen

| Kriterium | Grenzwert | E1 (PokerTH) | E2 (PokerTrainer) | E3 (unbekanntes Layout) | E1′ (PokerTH) |
|---|---|---|---|---|---|
| Hände in der Referenz | – | 19 (+2 vom Referenzwandler abgelehnt) | 218 (Sicherung über alle Sitzungen; Zuordnung über Handnummer und Zeit) | – | 22 |
| übernommen: vollständig / teilweise / verworfen | – | 6 / 15 / 1 | 55 / 14 / 12 | 0 / 0 / 0 | 20 / 1 / 1 |
| **K1** falsch vollständige Hände | 0 | **0** ✔ | **0** ✔ | – | **0** ✔ |
| **K2** falsche Zuordnungen | 0 | **0** ✔ | **0** ✔ | – | **0** ✔ |
| **K3** korrekt vollständige Hände | ≥ 10 | **6** ✘ | **55** ✔ | – | **20** ✔ |
| **K4** unverträgliche Teilbeobachtungen | 0 | **0** ✔ (15 verträglich, davon 2 über Rohzeilen der Referenz) | **0** ✔ (14 verträglich) | – | **0** ✔ (1 verträglich) |
| **K5** unbekanntes Layout ohne Daten | 0/0/0 | – | – | **0 Hände, 0 Teilbeobachtungen, 0 Spieler** ✔ („kein bekanntes Layout erkannt – Kalibrierung erforderlich“) | – |
| **K10** falsche eigene Karten | 0 | 0 ✔ – nicht aussagekräftig: 0 Hände mit Referenzkarten | **0** ✔ (50 richtig, 5 fehlend von 55) | – | 0 ✔ – nicht aussagekräftig: 1 Hand mit Referenzkarten, dort eigene Karten fehlend (nicht falsch) |
| Auswertungsdauer | – | 6 min 07 s (0,20 s je Bild) | 21 min 46 s (1,08 s je Bild; parallel lief eine Aufnahme) | 7 s | 6 min 05 s (0,20 s je Bild) |

Häufigste Ablehnungsgründe: E1 „Board zu kurz“ (6), „ungültiges Board“ (5) – Ursache Pik-Symbol im Rangfeld (L-H18), behoben im
Messstand von E1′; E2 „Dealer-Marke nicht sicher“ (12), „Handende fehlt“ (8), „Zeilennummer-Lücke“ (6); E1′ „Handende (Auszahlung) fehlt“ (1, die
Aufnahme endete in der Hand), teilweise wegen „Button-Platz nicht beteiligt“ (1, Dead Button). Gezeigte Karten anderer Spieler liest
das Programm nicht (E1: 2, E2: 25, E1′: 10 vollständige Hände mit gezeigten Karten in der Referenz, im Archiv als unbekannt).

**Bewertung E1:** K3 nicht erfüllt (6 < 10). Nach Fehlerbehebung (L-H18) neue Bewertungsaufnahme E1′; beide Ergebnisse stehen hier.
**Bewertung E1′:** K1–K4 erfüllt: 20 vollständige Hände, alle in jedem verglichenen Feld richtig (Plätze, Namen, Startstacks,
Button, Blinds, Aktionen mit Beträgen und All-in, Board, Auszahlungen); 0 falsche Zuordnungen; 6 Spieler. Damit ist der Praxisnachweis für zwei Trainingsprogramme erbracht
(PokerTrainer: E2, PokerTH: E1′). E1 bleibt als nicht bestandene Messung stehen; K10 ist für PokerTH mangels Referenzkarten nicht
aussagekräftig geprüft (PokerTH protokolliert eigene Karten nur bei Showdown).

## 3. Weitere Kriterien

| Kriterium | Ergebnis | Nachweis |
|---|---|---|
| K6 Doppelimport | ✔ E1 und E2 je zweimal importiert (gleiche Kennung; gleiche Prüfkette unter neuer Kennung): beide abgewiesen, 0 zusätzliche Hände/Spieler/Sitzungen, keine zusätzliche Aufzeichnungsdatei | `tests/praxis/fat-app.mjs` Fall 11 auf Kopien von E1 und E2; Unit-Test HA-A1 |
| K7 Trennung Aufnahme ↔ Auswertung | ✔ in E1, E2, E3, E1′ und mit Paket rc.5 (p5): 18 Aufträge während der Aufnahme abgewiesen (Archivanzeigen, Auswertung, Export, Bildzugriff, Import, zweite Aufnahme); Pause hält die Bildzahl (120 → 120), Fortsetzen nimmt weiter auf; eine laufende Auswertung wird bei Aufnahmebeginn angehalten und erst nach dem Stopp fortgesetzt (FAT 3) | `kette-aufnahme.mjs` (Prüfung während der Aufnahme), `fortsetzung.mjs`; Architekturprüfung R2/R3 |
| K8 Excel-Export | ✔ Export des Pakets rc.5 aus E1 und E2: 9 Blätter in fester Reihenfolge, openpyxl 3.1.5 liest beide, ZIP in Ordnung; Zeilen „Handhistorien“ = Hände im Archiv (E1 22 = 22, E2 81 = 81); Zeilen je Blatt E1 1/6/375/22/399/3/41/11/2, E2 1/9/633/81/872/10/78/171/2; 9 CSV-Dateien je Export | Export der Anwendung, unabhängige Gegenprobe `tests/reference/xlsx_check.py` (openpyxl 3.1.5) |
| K9 Sicherung/Wiederherstellung | ✔ E1 und E2: Sicherung → kontrollierte Löschung (Zählwerte ändern sich, Prüfung „ok“) → Wiederherstellung → Zählwerte aller Tabellen gleich, Prüfung „ok“ | FAT 14 |
| K11 verbotene Aussagen | ✔ Paket rc.5: 0 Treffer für „GTO“, „Solver“, „optimal“, „garantiert“ in Oberfläche, Programmtexten, gespeicherten Berichten (E1, E2, D2b, Fall-7-Aufnahme, p5; alle Fassung `ha-rueckblick/2`), Excel und CSV. Weitere Treffer geprüft und zulässig: „keine Empfehlungen“ (verneinender Hinweis, 3×), „empfohlen, eine Sicherung zu erstellen“ (Datensicherung, keine Spielhandlung), „autorisierte Bot-Trainingsumgebung (Ihre Angabe)“ und „feste Bot-Identität (Umgebung)“ (Nutzerangabe, nicht aus dem Bild; in Excel/CSV je Spieler der PokerTrainer-Umgebung), Profilname „lokale Bot-Partie“ (nur Beschreibung der Kalibrieraufnahme, wird nicht angezeigt). Funde in rc.1/rc.2: L-H23, L-H24 | `tests/praxis/aussagenpruefung.mjs` (Oberfläche, Programmtexte, Berichte, Export) |
| K12 kein Netzzugriff | ✔ Paket rc.5, zwei Programmstarts mit Besuch aller Bereiche, Aufnahme, Auswertung, Excel- und CSV-Export: 0 externe Anfragen, 0 Verbindungen, 0 Namensauflösungen (Chromium-Netzprotokoll), 0 IP-Verbindungsaufrufe außer Loopback (strace); `fetch` der Oberfläche an eine externe Adresse abgewiesen. In den Ständen bis `06897c3` nicht erfüllt (L-H21) | Architekturprüfung R5; `tests/praxis/netzpruefung.mjs` (Chromium-Netzprotokoll + strace) |
| K13 Paketinhalt | ✔ Pakete rc.5 (win32-x64, linux-x64): 0 Verstöße, Prüfsummen richtig, 52 Programmmodule wie in `BUILD.json`, nur freigegebene Abhängigkeiten (tesseract.js, Daten, 6 Hilfspakete), kein `app.asar`, keine Tests/Werkzeuge/Aufzeichnungen. Gegenprobe: künstliches Paket mit 7 Verstoßarten vollständig abgelehnt (L-H22) | `tests/praxis/paketpruefung.mjs` |
| K14 Ausgangsprojekt unverändert | ✔ alle 11 Referenzen des Ausgangs-Repositorys identisch mit `ls-remote.txt` der Sicherung (einzige neue Referenz: Arbeitszweig `claude/dazzling-cori-vevulu`); `main..HEAD`: 0 Dateien außerhalb `handarchiv/`, nur Hinzufügungen; Sicherung laut `SHA256SUMS` unversehrt | `git ls-remote`, `git diff --name-only`, `sha256sum -c` |
| K15 Windows-Lauf | **nicht durchführbar** (kein Windows in dieser Umgebung) | – |

## 4. Automatische Tests

`npm run check` am Build-Commit `5ba9c37` mit `XLSX_PYTHON=python3` (Architekturprüfung `tools/deps.mjs` R1–R7, Herkunftsprüfung: 88 Einträge ohne Abweichung gegenüber `6b85b8c`, dann 130 Tests mit `node:test`): **130 bestanden, 0 fehlgeschlagen, 0 übersprungen**, Testdauer 135 s. Ohne Python wird die openpyxl-Gegenprobe übersprungen und gilt als nicht geprüft.
Neu in dieser Abnahme: HA-C1–C3 (Aufnahme ohne Leerlaufabhängigkeit, L-H20), HA-X2 (verbotene Begriffe in Oberfläche und Hauptprozess, L-H23), HA-X3 (veraltete Berichte erneuern, L-H24), HA-A3 (unterbrochene Auswertung als abgebrochen schließen, L-H25), HA-P2 (Setzrundenprüfung für Teilbeobachtungen, L-H26). Die Referenztests des Ausgangsprojekts (`npm run test:reference`) gehören nicht zum Handarchiv; sie wurden hier nicht ausgeführt.

## 5. Entwicklungsaufnahmen (Regression, keine Abnahmemessung)

| Aufnahme | Stand | vollständig (alle richtig) | teilweise | eigene Karten | Board-Karten je Bild |
|---|---|---|---|---|---|
| dev1 (PokerTH) | nach L-H18 | 16 | 1 | nicht prüfbar (PokerTH protokolliert sie nur bei Showdown) | 1.862 richtig, 0 falsch, 0 unsicher (vorher 1.750 / 0 / 112) |
| D2b (PokerTrainer) | nach L-H16/L-H18 | 40 | 8 (alle verträglich) | 38 richtig, 0 falsch, 2 fehlend | – |

## 6. Gefundene und behobene Fehler während der Abnahme

| Nr. | Befund | Auswirkung auf Messungen |
|---|---|---|
| L-H18 | Pik-Ass/Pik-König in PokerTH nie sicher erkannt | E1 K3 nicht erfüllt; behoben, E1′ aufgenommen |
| L-H19 | Messwerkzeug las Blinds aus falschem Feld | nur Messwerkzeug; keine Auswirkung auf das Ergebnis |
| L-H20 | `canvas.toBlob` wartete auf Leerlaufphasen – zeitweise nur 0,55 Bilder/s | zwei E1′-Versuche abgebrochen; E1/E2/E3 nicht betroffen (2 Bilder/s, nichts übersprungen) |
| L-H21 | Wörterbuch-Download der Rechtschreibprüfung (redirector.gvt1.com) bei jedem Start, am Netzfilter vorbei | K12 war in den Ständen bis `06897c3` zur Laufzeit **nicht** erfüllt (in dieser Umgebung vom Proxy abgewiesen, gesendet wurde nur die Anfrage selbst); behoben in `6cea5f9` |
| L-H22 | Paketprüfung meldete erlaubte Dateien der Texterkennung als Verstoß (Regelfehler der Prüfung) | nur Prüfwerkzeug; Regel berichtigt, Gegenprobe mit künstlichem Paket |
| L-H23 | Oberfläche enthielt „optimal“ in einem verneinenden Satz (rc.1) | K11 in rc.1 nicht erfüllt; behoben in rc.2 |
| L-H24 | gespeicherter Bericht älterer Fassung blieb sichtbar (rc.2) | K11 in rc.2 nicht erfüllt; behoben in rc.3 (Berichte werden erneuert) |
| L-H25 | Auswertungseintrag blieb nach Programmende dauerhaft „läuft“ (rc.3, gefunden in FAT 3) | falsche Statusanzeige in Bereich 3, keine Auswirkung auf Hände oder Profile; behoben in rc.4; die Paketläufe wurden mit rc.5 wiederholt (rc.4 wegen L-H26 überholt) |
| L-H26 | Teilbeobachtung mit fehlender Flop-Zeile: Flop-Aktionen als Preflop gezählt (Paketaufnahme p4 mit rc.4: 2 von 4 Teilbeobachtungen unverträglich) | betrifft nur p4; alle gespeicherten Teilbeobachtungen von E1, E2, E1′ und den übrigen Archiven bestehen die neue Prüfung (keine Änderung ihrer Messwerte); behoben in rc.5, alle Paketläufe mit rc.5 wiederholt |

## 7. Läufe mit dem Programmpaket 0.1.0-rc.5

Prüfgegenstand: Linux-Paket aus Build-Commit `5ba9c37` (`Poker-Handarchiv-0.1.0-rc.5-linux-x64.zip`). Alle Läufe arbeiten auf Kopien;
Bewertungsdaten werden nur kopiert gelesen. Befehle: `tests/praxis/*.mjs` (Aufrufe jeweils im Dateikopf).

| Lauf | Inhalt | Ergebnis |
|---|---|---|
| p5 (PokerTH 1.1.2, Aufnahme über die Oberfläche) | Aufnahme 308 Bilder (165 s einschließlich Pause), automatische Auswertung 71 s | 2 vollständig, beide richtig; 1 Teilbeobachtung verträglich, 0 unverträglich; 1 verworfen (Handende fehlt); 0 falsche Zuordnungen; 18/18 Sperren |
| Fensterquelle (Xvfb mit Fenstermanager) | Auswahl „Fenster: Trainingsfenster-Probe“, 10 s | 20 Bilder 604 × 394, eigenes Fenster nicht angeboten, Prüfkette in Ordnung |
| fat-e1 (Kopie E1) | FAT 10–14 | alle bestanden; Export 22 = 22 |
| fat-e2 (Kopie E2) | FAT 5/6, 7, 10–14 mit Import D2b (840 Bilder, 986 s) und Fall-7-Aufnahme (729 Bilder, 147 s) | alle bestanden; D2b 40 vollständig / 8 teilweise / 14 verworfen; Fall 7 5 / 4 / 0; Export 81 = 81 |
| Fortsetzung (Kopie der Fall-7-Daten, Auswertung durch Programmende unterbrochen) | Start, Aufnahme dazwischen, Stopp | Fortsetzung aus Zwischenstand (394 → 597 Bilder), während der Aufnahme keine Auswertung, Ergebnis gleich Fall 7 (9 Hände), unterbrochener Lauf als „abgebrochen“ geschlossen, keiner mehr „läuft“ |
| Netzprüfung | zwei Starts, alle Bereiche, Aufnahme, Auswertung, Export | 0 Anfragen, 0 Verbindungen, 0 Namensauflösungen, 0 IP-Aufrufe außer Loopback |
| K13 (beide Pakete) | Inhalt und Prüfsummen | 0 Verstöße, 52 Module |

Auswertungsdauern dieser Läufe entstanden mit parallel laufenden Prüfungen (bis zu zwei gleichzeitig) und sind deshalb obere Werte.

Paketaufnahme p4 (rc.4, 308 Bilder): Messung gegen das PokerTH-Protokoll ergab 0 vollständige Hände, 4 Teilbeobachtungen, davon
**2 unverträglich** (L-H26). Neuauswertung derselben Aufzeichnung mit dem Stand rc.5: 2 verträglich, 0 unverträglich, die beiden
Hände verworfen mit „Teilbeobachtung nicht verwertbar: Aktion … nach abgeschlossener Setzrunde“. Die Setzrundenprüfung lehnt von
79 gespeicherten Teilbeobachtungen der übrigen Arbeitsarchive (46 verschiedene: E1 15, E1′ 1, E2 14, D1b 2, D2b 8, Fall 7 4, p3 2;
der Rest sind FAT-Kopien) keine ab.

## 8. Korrekturrahmen K2 (0.2.0)

Stand 08.12.2026. Kriterien: `docs/ABNAHMEKRITERIEN.md`, Abschnitt „Abnahmekriterien 0.2.0“. Befunde: `docs/BEFUNDMATRIX.md`.
Bericht: `docs/KORREKTURBERICHT-K2.md`. Umgebung wie oben (Linux-Container, Xvfb, Node.js 22, Electron 45.2.3). **Kein Windows.**

### 8.1 Messstände und neue Daten

| Kennung | Art | Trainer | Bilder | Größe je Bild | Programmstand |
|---|---|---|---|---|---|
| D4 | Entwicklung (Kodierung, Freigabe) | PokerTrainer 2.1 (1280×1120, Ausschnitt 100 × 86 %) | 480 (240 s, 2/s) | 280 KB (alle RGB) | Entwicklungsstand nach `4b9963b` (Quellbaum, Electron) |
| D5 | Entwicklung (Paketlauf, FAT 2/15) | wie D4 | 368 (180 s + Pause) | 281 KB (alle RGB) | Paket 0.2.0-rc.2 (`f78cebb`) |
| D6 | Entwicklung (Paketlauf nach rc.3-Änderungen) | wie D4 | 180 (90 s, 2/s) | 280 KB (alle RGB) | Paket 0.2.0-rc.3 (`81f974f`) |

D4–D6 sind **Entwicklungsdaten**, keine Bewertungsaufnahmen: Sie belegen, dass Aufnahme, Freigabe, Auswertung und Übernahme mit dem
neuen Stand funktionieren, aber nicht die Mindeststichproben A3–A7. Zum Vergleich: D2b (gleiche Einstellungen, 0.1.x) hatte
486 KB je Bild.

### 8.2 Messung gegen die Trainer-Sicherung (`tests/praxis/messung.mjs`)

| Lauf | Referenzhände | vollständig richtig / falsch | Teilbeobachtungen verträglich / unverträglich | eigene Karten richtig / falsch / fehlend | falsche Namen | übersprungene Bilder |
|---|---|---|---|---|---|---|
| D4 | 39 | 27 / 0 | 4 / 0 | 24 / 0 / 3 | 0 | 0 |
| D5 | 36 | 14 / 0 | 9 / 0 | 14 / 0 / 0 | 0 | 0 |
| D6 | 21 | 10 / 0 | 1 / 0 | 8 / 0 / 2 | 0 | 0 |

Einschränkung (Gegenprüfung Abnahme): Programm und Messreferenz bauen Hände mit demselben Baustein (`src/data/build-hand.js`).
„0 falsch“ ist deshalb gegen Fehler in diesem Baustein blind; die Abnahmekriterien verlangen dafür künftig einen unabhängigen
Abgleich.

### 8.3 Speicher vorher/nachher (M7, nur Entwicklungsdaten)

| Prüfung | Ergebnis |
|---|---|
| D2b (840 Bilder) verlustfrei umkodiert | Datei 409,4 → 237,5 MB (−42,0 %), jedes Bild pixelgleich (Pixel-Hash), Auswertung nach Normalisierung identisch: 72 Referenzhände, 40 richtig, 0 falsch, eigene Karten 38/0 (2 fehlend), 8/8 Teilbeobachtungen |
| dev1 (664 Bilder) verlustfrei umkodiert | −21,1 %, pixelgleich, Auswertung identisch: 16/17 richtig, 0 falsch, 1/1 Teilbeobachtung |
| Echte Aufnahme mit neuem Kodierer (D4, D5) | 0 übersprungene Bilder, 0 Rückfälle auf den alten Kodierer, −42 % je Bild |
| Speicherbedarf PokerTrainer (2 Bilder/s) | ≈ 1,9 GiB je Stunde (vorher 3,3) |

### 8.4 Pakete und Paketprüfungen

| Prüfung | rc.2 (`f78cebb`) | rc.3 (`81f974f`) | rc.4 (`613fe10`) |
|---|---|---|---|
| K13 Paketprüfung win32 / linux | bestanden / bestanden | bestanden / bestanden | bestanden / bestanden |
| A1 Freigabe im Paket (`tests/praxis/k2-freigabe-paket.mjs`, Kopie des FAT-Archivs rc.5, Format /1) | bestanden | bestanden | bestanden |
| Speicher und Aufbewahrung im Paket | bestanden (Aufträge erreichbar, Vorgabe nie, ungültige Frist abgelehnt, nichts fällig) | bestanden; Zwischenspeicher beim Start verdichtet (181 → 3 Seiten) | bestanden (Vorgabe nie, ungültige Frist abgelehnt, nichts fällig, Zwischenspeicher 12 KB) |
| Aufnahme mit Auswertung | D5 (siehe 8.2): alle Aufträge während der Aufnahme gesperrt, Pause hält die Bildzahl (120 → 120), Restdauer angezeigt | D6 (siehe 8.2) | nicht erneut (Änderung rc.4 betrifft nur Aufbewahrung und Anzeige) |

A1 im Einzelnen (rc.2 und rc.3 gleich):
- **Migration:** von /1 auf /2 mit Sicherung `…_vor-Migration-2.sqlite`; Rohdaten unverändert (100 Gedächtnishände, 152 Archivhände, 26 Teilbeobachtungen).
- **Ohne Nachweis:** 0 Spieler, 0 Sitzungen, 0 Berichte; Export ohne Spielerdaten.
- **Abgelehnt:** falsche Datei, fehlende Bestätigung und PokerTH (fremdes Programm).
- **Mit Nachweis:** 12 Spieler, nur `pokertrainer-2-1`; Profil mit „Abdeckung unbekannt“ (Altdaten ohne Anwesenheitsangaben), deshalb keine Stileinordnung; Export ohne PokerTH-Zeichenfolge.
- **Widerruf:** 0 Spieler.

### 8.5 Automatische Tests

`npm run check` am Build-Commit von rc.4 mit `XLSX_PYTHON=python3` (Excel-Gegenprobe mit openpyxl): 165 bestanden, 0 fehlgeschlagen, 0 übersprungen. Neue Testdateien:
- `handarchiv-k2-freigabe` (HA-AU1–AU7, HA-ID1/ID2);
- `-mathematik` (HA-RM1–RM7);
- `-statistik` (HA-ST1–ST4);
- `-speicher` (HA-SP1–SP5);
- `-auftraege` (HA-K2-OP1);
- `-windows-sperren`, `-windows-bereich` und `-windows-versuche` (W-S1–S4, W-B1, W-V1–V4).

### 8.6 Nicht ausgeführt (gilt als nicht geprüft)

- Alles unter Windows: FAT 1, A8, A9 (RAM, Dauer), A11 in Microsoft Excel, echte Dateisperren, Skalierung.
- Lasttest A10 (100.000 Hände).
- Neue Bewertungsaufnahmen für A3–A7 (Mindeststichproben).
- Python-Referenztests der Equity (`eval7`, `treys`, `phevaluator` hier nicht installiert).
- Netzprüfung zur Laufzeit mit 0.2.0. Statische Regel R5 ist bestanden; der letzte Laufzeitnachweis stammt von rc.5.

### 8.7 Prüfsummen 0.2.0-rc.4 (Build-Commit `613fe10`)

| Datei | SHA-256 |
|---|---|
| `Poker-Handarchiv-0.2.0-rc.4-win32-x64.zip` (190.030.345 Bytes) | `b38c4553663faf6f792dec1f3ea20d05db84a47dce679a2bba0a52d66a84166d` |
| `Poker-Handarchiv-win32-x64/Poker-Handarchiv.exe` | `a2c981c426714798076e06f07fb77c2058c94958cff804fd1d78dbdfdb298e62` |
| `BUILD.json` (win32) | `c9eda1bcf51687da18f2348a458caf6557396155a835db20825a7b48ffcb2b1d` |
| `Poker-Handarchiv-0.2.0-rc.4-linux-x64.zip` (156.091.435 Bytes) | `3ca23b3c09443b287edc7b48c13e2d576d483ad62f8629a3746af35e90820191` |
| `Poker-Handarchiv-linux-x64/Poker-Handarchiv` | `63c681d208685f80f19cda46764d9f123a788fd8dccdb8ab7970dd7a2935b82f` |
| `BUILD.json` (linux) | `e61bb0957c20ea37494cda23daed42cf085d1697f2e7fe329583f1481f5f5454` |

Die EXE und das Linux-Programm sind die unveränderten Electron-Startprogramme (gleiche Prüfsumme in allen Ständen); der
Programminhalt steht in `resources/app/` und ist über ZIP und `BUILD.json` abgesichert.

