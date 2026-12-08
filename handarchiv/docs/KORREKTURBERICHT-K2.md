# Korrekturbericht K2 – Poker-Handarchiv 0.2.0-rc.4

Stand 07.12.2026. Grundlage: Korrekturauftrag K2 (§ 1–17) und Master-Entwicklungsauftrag. **Der unabhängige Prüfbericht zu
0.1.0-rc.5 lag nicht vor.** Weder die Nachricht noch das Repository, Artefakte, OneDrive, Outlook, das Gedächtnis oder die
Arbeitsumgebung enthalten ihn. Die Befunde sind deshalb aus den Kurzangaben des Korrekturauftrags zugeordnet; H5 und M10 sind
inhaltlich unbekannt.

## 1. Ergebnis in Kürze

- **Status: technisch geprüft unter Linux, Windows-Abnahme offen – nicht freigegeben.** Keine Veröffentlichung, kein Merge, kein Tag.
- **Befunde:** 6 schwere, 11 mittlere und 3 leichte Befunde wurden reproduziert und gegengeprüft (Matrix:
  `docs/BEFUNDMATRIX.md`). Bei der Reproduktion kamen weitere Befunde hinzu, ebenso durch die Gegenprüfung und die Paketprüfung.
  Alle bestätigten Funktionsfehler sind korrigiert und durch Regressionstests abgesichert. Offen bleiben die Punkte, die Windows oder
  eine Entscheidung des Eigentümers brauchen.
- **Schwerpunkte der Korrektur:**
  - **Freigabe vor Auswertung (H1):** Nachweis über die Programmdatei, Quellklassen nach `AGENTS.md`, PokerTH gesperrt.
  - **Mathematik (H2):** gewinnbarer Pot, Seitentöpfe, wirksamer Call.
  - **Statistik (H3):** Abdeckung und Selektion.
  - **Identität:** 64-Bit-Schlüssel, eigener Spieler, Zusammenführungsregeln.
  - **Windows-Codepfade:** Unterbrechung statt Fehler, Dateisperren.
  - **Speicher (M7):** −42 % verlustfrei, Aufbewahrung.
  - **Excel-Grenzen.**
- **Programmunabhängige Bildschirmaufnahme bleibt erhalten** (§ 2). Aufgenommen werden kann jedes Fenster. Ausgewertet wird nur eine
  nachweislich freigegebene Quelle. Nach der geltenden `AGENTS.md` ist das derzeit nur das eigene Programm (PokerTrainer 2.1).

## 2. Bestand und Sicherungen (§ 1, § 4)

| Gegenstand | Stand |
|---|---|
| Repository | `milkiasasmarome-eng/Assist`, **öffentlich**, keine Branch-Protection, keine Rulesets (keine Änderung ohne Auftrag vorgenommen) |
| Ausgangsstand K2 | Arbeitszweig `claude/dazzling-cori-vevulu` = `29c13fd` (Bericht rc.5), Build rc.5 `5ba9c37` |
| Arbeitskopien | `/home/user/Handarchiv-Korrektur-K2-2026-12-07` (Klon, rc.5) und `…-entwicklung` (Zweig `k2-entwicklung`), Push nur auf den Arbeitszweig |
| Sicherung vor Beginn | `Sicherung_PAI_2026-12-07_K2-Ausgangsstand-alle-Staende`: Git-Bündel aller 11 Referenzen, Referenzliste, `ls-remote`. `git bundle verify` ok; Wiederherstellung in frischem Ordner: 11/11 Referenzen gleich, `git fsck` fehlerfrei, rc.5 daraus gebaut und `npm run check` 130/130 |
| Fehlende Stände | Pakete 0.1.0-rc.1 bis rc.4 sind nicht mehr vorhanden (beim Neubau überschrieben). Aus ihren Commits sind sie neu baubar, aber nicht bitgleich. Es wird keine Wiederherstellung behauptet |
| Aufzeichnungen | dev1, D1b, D2, D2b, E1, E1′, E2, E3, f7, p3–p5 sowie neu D4 und D5, nur in der Arbeitsumgebung |
| **Dauerhafte Ablage** | **nicht vorhanden.** Dauerhaft ist nur der Quellstand auf GitHub (öffentlich). Pakete, Sicherungen und Aufzeichnungen liegen im flüchtigen Container. Lieferung siehe Abschnitt 9; **Entscheidung nötig** (Speicherort) |
| Ausgangsprojekt (A15) | `git ls-remote` gegen die K2-Referenzliste: nur der Arbeitszweig hat sich geändert (`29c13fd` → aktueller Stand). Alle 53 geänderten Dateien liegen unter `handarchiv/`. PokerTrainer-Projekt unverändert (`270ed7e`, Arbeitsbaum sauber). test6 weder verändert noch ausgeführt |

## 3. Wesentliche Änderungen

| Bereich | Änderung | Befunde |
|---|---|---|
| Freigabe | `src/policy/quelle.js` und `quelle.json` je mitgeliefertem Profil. Nachweis = SHA-256 der Programmdatei + Bestätigung, gebunden an die Layout-Signatur, nur anhängen, widerrufbar. Zuordnung je Aufzeichnung. Sperre in Auswertung (ohne Erkennung), Übernahme, allen Abfragen und Export. Checkbox „autorisiert“ entfernt. Zwischenspeicher bereinigt | H1, H1-a–d, M9-a, M9-f |
| Archivformat | `pai.handarchiv/2` mit Migration in `src/memory/migrate.js` und geprüfter Sicherung vorher. Wiederherstellung nimmt `/1` an | M9-d, L-H28 |
| Mathematik | gewinnbare Töpfe je Einsatzschicht, wirksamer Call, effektiver Stack, SPR zu Beginn der Straße, kein Vergleich bei noch handelnden Gegnern, keine Handlungsrichtung aus Zufallsequity, Antes als totes Geld, Equity reproduzierbar (ohne Zeitabbruch), Einsatzgrößen definiert | H2, MN-a–e, NEU-1, L-H29–31 |
| Statistik | Anwesenheit und Situation je Hand, Abdeckung (alle Beobachtungen / nur vollständige Hände), Selektionsprüfung, Beurteilung statt Intervallbreite, Schranken, Stil und Muster nur bei ausreichender Abdeckung, Bonferroni, „beschreibend“ für abhängige Entscheidungen, Identitätswechsel an Sitzungsgrenzen | H3, M2, M3, N1, N2, L-H32/33 |
| Identität | 64-Bit-Kürzel und Kollisionsschutz, Namenskennung wie im Gedächtnis, erweiterte generische Namen, eigener Spieler je Umgebung. Zusammenführung: nicht bei gemeinsamer Hand, generisch nur mit Nachweis, keine Kreise oder Ketten | M1, M2, M3, NEU-1–3, L-H35 |
| Windows-Codepfade | „unterbrochen“ statt Fehler, kein Fehlversuch, kein Thread bei offener Aufnahme, Wiederholung bei Dateisperren, Schreibprobe des Datenordners, Kantenrundung | M5, M6, M8 |
| Speicher | verlustfreie RGB-Kodierung (−42 %, pixelgleich), Grenzen an einer Stelle mit Restdauer, Aufbewahrung (Vorgabe nie), Speicherübersicht, Nebendateien | M7, L-H34 |
| Export | Aufteilung über 1.048.575 Zeilen, Kürzung über 32.767 Zeichen, Abdeckung und Selektion in den Blättern | M11-g, M3 |
| Kompatibilität | fünf Kategorien, Status „ohne Handübernahme“ statt „ausgewertet“ | H6 |
| Abnahme | Kriterien A1–A15 mit Mindeststichproben, vor neuen Bewertungsdaten festgelegt | N3, M11 |

## 4. Prüfungen

Einzelheiten: `docs/TESTERGEBNISSE.md`, Abschnitt 8.

- **Automatische Tests:** `npm run check` (Architektur, Herkunft, Unit/Integration, Excel-Gegenprobe mit openpyxl) am Build-Commit
  `613fe10`: 165 bestanden, 0 fehlgeschlagen, 0 übersprungen.
- **Pakete 0.2.0-rc.4:** K13 für Windows und Linux bestanden (Prüfsummen, 56 Module, keine verbotenen Inhalte, nicht signiert).
  Freigabeprüfung A1 sowie Speicher und Aufbewahrung am Linux-Paket bestanden. Aufnahmen mit Auswertung am Paket: D5 (rc.2, 14/14
  vollständige Hände richtig, 9/9 Teilbeobachtungen, alle Aufträge während der Aufnahme gesperrt), D6 (rc.3, 10/10, 1/1).
  Zwischenstände rc.2 und rc.3 sind nicht freigegeben und werden nicht ausgeliefert.
- **Speicher vorher/nachher an Entwicklungsdaten:** D2b und dev1 umkodiert, pixelgleich, Auswertung identisch. D4: 0 übersprungene
  Bilder, −42 % je Bild, 27/27 vollständige Hände richtig.
- **Gegenprüfung:** Jede Befundgruppe wurde unabhängig gegengeprüft. Die Einwände sind eingearbeitet (L-H29–L-H37) oder als offen
  begründet (Heap-Grenze, Formatänderung, Abdeckung je einzelner Gelegenheit, rückwirkende Identitätsregel).
- **Nicht ausgeführt** (gilt als nicht geprüft): alles unter Windows (FAT 1, A8, A9, A11 mit Excel), Lasttest A10 (100.000 Hände),
  neue Bewertungsaufnahmen für A3–A7, Python-Referenztests der Equity (`eval7` u. a. hier nicht installiert), Netzprüfung zur
  Laufzeit mit 0.2.0 (statische Regel R5 bestanden; letzter Laufzeitnachweis rc.5).

## 5. Abnahmekriterien 0.2.0 (A1–A15)

| Nr. | Stand |
|---|---|
| A1 Freigabe | **erfüllt unter Linux** (Unit-Tests, Paketprüfung). Windows-Paket nicht gestartet |
| A2 Mathematik | Referenzfälle HA-RM1–RM7 mit unabhängig gerechneten Sollwerten bestanden; Abgleich mit externen Evaluatoren nicht ausgeführt |
| A3/A4 Stichprobe | **offen**: neue Bewertungsdaten nötig (≥ 150 vollständige Hände aus ≥ 10 Sitzungen, ≥ 100 Teilbeobachtungen); D4/D5 sind Entwicklungsdaten |
| A5 Identität | Unit-Tests bestanden; Referenzabgleich über ≥ 59 Identitäten offen |
| A6 Verzerrung | Mechanismus umgesetzt und getestet; Referenzvergleich je Programm mit neuen Daten offen |
| A7 Erkennungsqualität | offen (neue Bewertungsdaten) |
| A8 Windows-Qualität | **offen – kein Windows-Rechner verbunden** |
| A9 Ressourcen | Speicher je Stunde gemessen (Linux); RAM und Dauer unter Windows offen |
| A10 Große Datenbestände | **nicht ausgeführt** |
| A11 Excel-Grenzen | Aufteilung und Kürzung getestet; Öffnen in Microsoft Excel offen |
| A12 Kompatibilität | eingestuft; Ziel ≥ 5 Programme nach geltender `AGENTS.md` nicht erreichbar |
| A13 Dauerhafte Testdaten | **offen – kein genehmigter dauerhafter Speicher** |
| A14 Wiederherstellbarkeit | **unter Linux erfüllt.** Zu Beginn wurde der Ausgangsstand aus dem Bündel wiederhergestellt. Am Ende wurde das Bündel `Sicherung_Handarchiv_K2_2026-12-08_alle-Staende.bundle` in einen frischen Ordner zurückgespielt: alle 11 Referenzen gleich GitHub, `git fsck` fehlerfrei, `npm ci`, `npm run check` 165/165 (mit Herkunftsprüfung gegen `6b85b8c`), Build und K13 bestanden. Archivmigration und Wiederherstellung `/1` sind getestet |
| A15 Ausgangsprojekt | **erfüllt** (Abschnitt 2) |

## 6. Entscheidungen des Eigentümers (nicht delegierbar)

1. **PokerTH und andere fremde Programme:** `AGENTS.md` Grundsatz 2 erlaubt Bildauswertung nur der eigenen Oberfläche. Soll die Regel
   geändert werden? Das Herkunftsprojekt kannte eine „Betriebsart A“ für autorisierte Trainer. Ohne Änderung bleibt es bei einem
   Programm, und das Ziel von fünf Programmen ist nicht erreichbar.
2. **Auslegung von Grundsatz 2 Satz 1** („Spielzustand nur über direkte Schnittstellen“), bezogen auf den Coach bzw. das Handarchiv.
3. **Ausnahmen von Technik- und Datenregeln:**
   - Laufzeitabhängigkeit tesseract.js und CommonJS in der Electron-Hülle (M9-c);
   - echter Zufall für Pseudonyme und Kennungen (M9-e);
   - kontrollierte Löschung bzw. Pseudonymisierung gegenüber „Rohdaten unveränderlich“ (M9-g, ebenso die Aufbewahrungsfrist).
4. **Kalibrierte Profile des eigenen Programms** (andere Fenstergröße): Sie sind derzeit „unbekannte Quelle“ und gesperrt. Wie soll ihr
   Nachweis aussehen (H6-c)?
5. **Formatänderung `pai.aufzeichnung/3`** (gleiche Folgebilder als Verweis, optional Kacheldifferenz; bis −94 % gemessen): umsetzen
   oder nicht?
6. **Historischer Import (Modul 08):** Pflicht für 0.2.0 oder später? Er ist nach § 11 optional und nicht umgesetzt.
7. **Dauerhafter Speicherort** für Sicherungen, Pakete, Aufzeichnungen und Messdaten (A13). Hochladen zu GitHub oder OneDrive nur nach
   ausdrücklicher Genehmigung.
8. **Windows-Rechner** für FAT 1, A8, A9 und A11, z. B. über die Claude-Desktop-App (Remote Control).
9. **Fehlerziel** für A3: ≤ 2 % (150 Hände) oder ≤ 1 % (≈ 300 Hände). Ebenso Programme 4 und 5.
10. **Öffentliches Repository und fehlende Branch-Protection:** Belassen oder ändern? Ich nehme keine Änderung ohne Auftrag vor.

## 7. Ressourcen und Kosten (§ 15)

- **Zusatzkosten: 0,00 €.** Keine Käufe, keine kostenpflichtigen Dienste oder APIs, keine Codesignierung.
- **Kontingent:** Der prozentuale Verbrauch des Kontingents, der Rest und eine Prognose sind aus der Sitzung nicht abrufbar. Ich
  nenne deshalb keine Prozentwerte. Eine Warnung bei 75 % bzw. ein Stopp bei 80 % kann ich nur auslösen, wenn das System eine Grenze
  meldet; bisher kam keine solche Meldung. Vom System gemeldet ist nur der Verbrauch des Prüf-Workflows: 14 Agenten,
  4.014.549 Tokens, 1.042 Werkzeugaufrufe, 2 h 10 min.
- **Agenten:** höchstens 2 gleichzeitig (7 Reproduktionen, 7 Gegenprüfungen).
- **Fehlversuche:** je Schritt höchstens 2 (z. B. Paketprüfung A1: 1 Fehlschlag durch L-H27, danach bestanden; Test HA-AU5: 1 Fehlschlag
  durch L-H28). Keine unveränderte Wiederholung. Freigabekandidaten in K2: rc.1 (nur Linux gebaut), rc.2, rc.3, rc.4 – jeder Neubau
  folgte auf einen in der Prüfung gefundenen Fehler oder Einwand.
- **Korrekturrahmen K2:** eigener Rahmen, getrennt von der früheren Abnahmeschleife. Deren 4 von 5 Korrekturrunden sind verbraucht und
  wurden nicht zurückgesetzt.

## 8. Grenzen (unverändert oder neu)

- Hände entstehen nur aus dem sichtbaren Textprotokoll (H6-b).
- Teilbeobachtungen mit kurzem Big Blind werden verworfen, nicht falsch gezählt. Das ist sicher, kostet aber Daten.
- Die Situation des eigenen Spielers liegt in verworfenen Händen oft selbst in der Lücke. Die Selektionsprüfung ist dann nicht
  möglich, und eine Kennzahl wird nicht „belastbar“.
- Abdeckung wird je Basis ausgewiesen (alle Beobachtungen / nur vollständige Hände), nicht je einzelner Gelegenheit.
- Eine geänderte Identitätsregel wirkt nicht rückwirkend.
- Die Formatänderung der Aufzeichnung ist nicht umgesetzt (Entscheidung 5).

## 9. Lieferumfang

Build-Commit `613fe10`, Bericht-Commits ab `aaa5391` auf dem Arbeitszweig `claude/dazzling-cori-vevulu`. Lieferordner
`lieferung-0.2.0-rc.4` (an den Nutzer übergeben, Prüfsummen in `SHA256SUMS.txt`):

| Datei | Inhalt |
|---|---|
| `Poker-Handarchiv-0.2.0-rc.4-win32-x64.zip` | portables Windows-Paket mit Laufzeit (EXE, nicht signiert) |
| `Poker-Handarchiv-0.2.0-rc.4-linux-x64.zip` | Linux-Paket (Prüfgegenstand der Paketläufe) |
| `BUILD-win32.json`, `BUILD-linux.json` | Build-Metadaten |
| `Poker-Handarchiv-0.2.0-rc.4-quelle.zip` | Quellstand `handarchiv/` am Build-Commit |
| `Sicherung_Handarchiv_K2_2026-12-08_alle-Staende.bundle` | Git-Bündel aller Referenzen, vollständige Historie (Wiederherstellung siehe A14) |
| `Pruefergebnisse-K2-0.2.0-rc.4.zip` | Messungen und Referenzen D4–D6, Paketprüfungen rc.2–rc.4, Befundergebnisse, Referenzlisten |
| Berichte (`*.md`) | Korrekturbericht, Befundmatrix, Testergebnisse, FAT, Kompatibilität, Bedienungsanleitung, Build-Anleitung (PowerShell), Lernprotokoll, Abnahmekriterien, Architektur |

Nicht im Lieferordner (zu groß, nur in der Arbeitsumgebung): die Aufzeichnungen selbst (D4 135 MB, D5 104 MB, D6 51 MB sowie die
älteren). Für A13 fehlt weiterhin ein dauerhafter, genehmigter Speicherort.
