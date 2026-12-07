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
| K7 Trennung Aufnahme ↔ Auswertung | ✔ in E1, E2, E3 und E1′: 18 Aufträge während der Aufnahme abgewiesen (Archivanzeigen, Auswertung, Export, Bildzugriff, Import, zweite Aufnahme); Pause hält die Bildzahl (120 → 120), Fortsetzen nimmt weiter auf | `kette-aufnahme.mjs` (Prüfung während der Aufnahme); Architekturprüfung R2/R3 |
| K8 Excel-Export | ✔ Export des Pakets rc.3 aus E1 und E2: 9 Blätter in fester Reihenfolge, openpyxl 3.1.5 liest beide, ZIP in Ordnung; Zeilen „Handhistorien“ = Hände im Archiv (E1 22 = 22, E2 ⟨K8_E2⟩); 9 CSV-Dateien je Export | Export der Anwendung, unabhängige Gegenprobe `tests/reference/xlsx_check.py` (openpyxl 3.1.5) |
| K9 Sicherung/Wiederherstellung | ✔ E1 und E2: Sicherung → kontrollierte Löschung (Zählwerte ändern sich, Prüfung „ok“) → Wiederherstellung → Zählwerte aller Tabellen gleich, Prüfung „ok“ | FAT 14 |
| K11 verbotene Aussagen | ✔ Paket rc.3: 0 Treffer für „GTO“, „Solver“, „optimal“, „garantiert“ in Oberfläche, Programmtexten, gespeicherten Berichten (E1, E2 und neu erstellte), Excel und CSV. Weitere Treffer geprüft und zulässig: „keine Empfehlungen“ (verneinender Hinweis, 3×), „empfohlen, eine Sicherung zu erstellen“ (Datensicherung, keine Spielhandlung), „autorisierte Bot-Trainingsumgebung (Ihre Angabe)“ und „feste Bot-Identität (Umgebung)“ (Nutzerangabe, nicht aus dem Bild), Profilname „lokale Bot-Partie“ (nur Beschreibung der Kalibrieraufnahme, wird nicht angezeigt). Funde in rc.1/rc.2: L-H23, L-H24 | Suche in Oberfläche, Programmtexten, Berichten und Export |
| K12 kein Netzzugriff | ✔ Paket rc.3, zwei Programmstarts mit Besuch aller Bereiche, Aufnahme, Auswertung, Excel- und CSV-Export: 0 externe Anfragen, 0 Verbindungen, 0 Namensauflösungen (Chromium-Netzprotokoll), 0 IP-Verbindungsaufrufe außer Loopback (strace); `fetch` der Oberfläche an eine externe Adresse abgewiesen. In den Ständen bis `06897c3` nicht erfüllt (L-H21) | Architekturprüfung R5; `tests/praxis/netzpruefung.mjs` (Chromium-Netzprotokoll + strace) |
| K13 Paketinhalt | ✔ Pakete rc.3 (win32-x64, linux-x64): 0 Verstöße, Prüfsummen richtig, 52 Programmmodule wie in `BUILD.json`, nur freigegebene Abhängigkeiten (tesseract.js, Daten, 6 Hilfspakete), kein `app.asar`, keine Tests/Werkzeuge/Aufzeichnungen. Gegenprobe: künstliches Paket mit 7 Verstoßarten vollständig abgelehnt (L-H22) | `tests/praxis/paketpruefung.mjs` |
| K14 Ausgangsprojekt unverändert | ✔ alle 11 Referenzen des Ausgangs-Repositorys identisch mit `ls-remote.txt` der Sicherung (einzige neue Referenz: Arbeitszweig `claude/dazzling-cori-vevulu`); `main..HEAD`: 0 Dateien außerhalb `handarchiv/`, nur Hinzufügungen; Sicherung laut `SHA256SUMS` unversehrt | `git ls-remote`, `git diff --name-only`, `sha256sum -c` |
| K15 Windows-Lauf | **nicht durchführbar** (kein Windows in dieser Umgebung) | – |

## 4. Automatische Tests

`npm run check` am Build-Commit `ed7ab10` (Architekturprüfung `tools/deps.mjs` R1–R7, Herkunftsprüfung: 88 Einträge ohne Abweichung gegenüber `6b85b8c`, dann 128 Tests mit `node:test`): **128 bestanden, 0 fehlgeschlagen, 0 übersprungen**, Testdauer 132 s. Mit `XLSX_PYTHON=python3` läuft die openpyxl-Gegenprobe im Test mit; ohne Python wird sie übersprungen und gilt als nicht geprüft.
Neu in dieser Abnahme: HA-C1–C3 (Aufnahme ohne Leerlaufabhängigkeit, L-H20), HA-X2 (verbotene Begriffe in Oberfläche und Hauptprozess, L-H23), HA-X3 (veraltete Berichte erneuern, L-H24). Die Referenztests des Ausgangsprojekts (`npm run test:reference`) gehören nicht zum Handarchiv; sie wurden hier nicht ausgeführt.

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
| L-H25 | Auswertungseintrag blieb nach Programmende dauerhaft „läuft“ (rc.3, gefunden in FAT 3) | falsche Statusanzeige in Bereich 3, keine Auswirkung auf Hände oder Profile; behoben in rc.4, alle Paketläufe mit rc.4 wiederholt |
| L-H26 | Teilbeobachtung mit fehlender Flop-Zeile: Flop-Aktionen als Preflop gezählt (Paketaufnahme p4 mit rc.4: 2 von 4 Teilbeobachtungen unverträglich) | betrifft nur p4; alle gespeicherten Teilbeobachtungen von E1, E2, E1′ und den übrigen Archiven bestehen die neue Prüfung (keine Änderung ihrer Messwerte); behoben in rc.5, alle Paketläufe mit rc.5 wiederholt |
