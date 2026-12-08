# Werksabnahme (FAT) Poker-Handarchiv 0.2.0-rc.4 (Korrekturrahmen K2)

**Status:** technisch geprüft unter Linux, Windows-Abnahme offen – **keine Freigabe**. Kriterien: `docs/ABNAHMEKRITERIEN.md`
(Abschnitt 0.2.0, A1–A15); Messwerte: `docs/TESTERGEBNISSE.md`, Abschnitt 8. Geprüft mit den gebauten Linux-Paketen 0.2.0-rc.2 bis
rc.4; die Windows-Pakete sind gebaut und inhaltlich geprüft (K13), aber nicht gestartet.

| Fall | 0.2.0 | Nachweis |
|---|---|---|
| 1 Start unter Windows | **nicht durchführbar** (kein Windows-Rechner verbunden) | – |
| 2 Trainingsaufzeichnung starten und beenden | bestanden (Linux, ganzer Bildschirm). Vorher Nachweis der Programmdatei über die Oberfläche; die Aufnahme zeigt „Auswertbar für: PokerTrainer 2.1 (nachweislich freigegeben)“. Fensterquelle nicht erneut geprüft | D5 (rc.2), D6 (rc.3) |
| 3 Automatische nachträgliche Auswertung | bestanden (Auswertung nach Aufnahmeende ohne Eingriff). Fortsetzung nach Programmende im Paket nicht erneut geprüft (Unit-Tests W-V1–V4, HA-A3) | D5, D6 |
| 4 Profile aus validierten Beobachtungen | bestanden: Profil mit Abdeckung und Beurteilung; Altdaten „Abdeckung unbekannt“, deshalb keine Stileinordnung | A1 im Paket, HA-ST1–ST4 |
| 5/6 Erneute Sitzung, Profil erweitern | im Paket nicht erneut; Unit-Test über zwei Sitzungen | HA-ST3 |
| 7 Gleichnamige Spieler verschiedener Trainer | mit dem Paket **nicht durchführbar**: nur ein zulässiges Programm. Unit-Tests bestanden | HA-ID1 |
| 8 Unterschiedliches Trainingsprogramm | **geändert:** PokerTH ist nach `AGENTS.md` nicht zulässig. Die Sperre ist bestanden: Nachweis abgelehnt, 0 PokerTH-Daten in Anzeige und Export | A1 im Paket |
| 9 Unbekanntes Layout | im Paket nicht erneut; unverändert „Kalibrierung erforderlich“. Neu: Solche Aufzeichnungen werden nie zum Löschen vorgeschlagen | HA-SP4 |
| 10 Neustart ohne Datenverlust | bestanden: Datenordner von D5 mit neuem Paket geöffnet, Aufzeichnung und Archiv vollständig | Speicherprüfung im Paket |
| 11 Erneuter Import ohne Verdopplung | im Paket nicht erneut; Unit-Tests | HA-A1, HA-SP3 |
| 12 Fehlerhafte Aufzeichnung | im Paket nicht erneut; Nebendateien abgewiesener Importe werden jetzt entfernt | HA-SP3 |
| 13 Excel-Export | bestanden (Export mit und ohne Freigabe; Gegenprobe mit openpyxl im Testlauf) | A1 im Paket, HA-X1, HA-AU6 |
| 14 Sichern und Wiederherstellen | Migrationssicherung im Paket bestanden; Wiederherstellung (auch Format /1) im Unit-Test | A1, HA-AU5, W-S1–S3 |
| 15 Keine Analyse während der Aufnahme | bestanden: alle 18 Aufträge während der Aufnahme abgewiesen, Pause hält die Bildzahl | D5 |
| 16 Ausgangsstand unverändert | bestanden: nur der Arbeitszweig geändert, alle Änderungen unter `handarchiv/` | `git ls-remote`, `git diff` |

Für die Abnahme fehlen: Windows-Lauf (Fall 1, A8, A9, A11), neue Bewertungsaufnahmen (A3–A7), Lasttest (A10), dauerhafte Sicherung
(A13) und die ausdrückliche Freigabe durch den Nutzer.

---

# Werksabnahme (FAT) Poker-Handarchiv 0.1.0-rc.5

**Status:** Freigabekandidat 0.1.0-rc.5 (Build-Commit `5ba9c37`) unter Linux mit dem gebauten Programmpaket geprüft.
15 von 16 Prüffällen bestanden, 0 fehlgeschlagen; Fall 1 (Windows) ist hier nicht durchführbar.
Kriterien K1–K14 erfüllt (K3: E1 nicht erfüllt, Wiederholung E1′ erfüllt); K15 offen.
Gesamtstatus laut `ABNAHMEKRITERIEN.md` § 4: **„technisch geprüft unter Linux, Windows-Abnahme offen“** – keine Freigabe.
Für die Abnahme fehlen der Windows-Lauf (FAT 1/K15) und die ausdrückliche Freigabe durch den Nutzer.

Prüfgegenstand: `Poker-Handarchiv-0.1.0-rc.5-linux-x64.zip` (SHA-256 `d7adcfa0…8c3`) für alle Läufe. Das Windows-Paket
`Poker-Handarchiv-0.1.0-rc.5-win32-x64.zip` (SHA-256 `16ab6979…37f`) ist aus demselben Commit gebaut und inhaltlich geprüft (K13), aber
nicht gestartet. Umgebung: Linux-Container, virtuelle Bildschirme (Xvfb), Node.js 22, Electron 45.2.3. Kriterien:
`docs/ABNAHMEKRITERIEN.md`; Messwerte und Befehle: `docs/TESTERGEBNISSE.md`. Bewertung je Fall: bestanden / fehlgeschlagen / nicht
durchführbar.

Frühere Freigabekandidaten wurden nicht abgenommen. Die FAT-Läufe mit rc.1 bis rc.4 fanden L-H23, L-H24, L-H25 und L-H26
(`docs/LERNPROTOKOLL.md`). Nach jeder Korrektur wurden alle Paketläufe mit dem neuen Paket wiederholt. Alle Angaben unten gelten für
rc.5.

## Prüffälle

**1. Anwendung unter Windows starten – nicht durchführbar.**
Kein Windows in dieser Umgebung; ein Linux-Lauf ersetzt ihn nicht. Vorbereitet: portables Paket (PE32+-GUI-Programm, Programmordner
`resources\app\`, eigener Datenbereich `%APPDATA%\Poker-Handarchiv`, keine Installation, keine Administratorrechte), Prüfsummen,
Build-Anleitung für PowerShell. Durchführung: Abschnitt „Windows-Abnahme“ in `docs/ABSCHLUSSBERICHT.md`.

**2. Autorisierte Trainingsaufzeichnung starten und beenden – bestanden.**
- Ablauf mit Paket rc.5 und PokerTH 1.1.2 über die Oberfläche: Bildschirm mit Bereich 80 % × 75 %.
- 308 Bilder in 165 s einschließlich Pause (2 Bilder/s, nichts übersprungen).
- Pause hält die Bildzahl (120 → 120), Fortsetzen nimmt weiter auf (128), Stopp mit Status „abgeschlossen“.
- Fensterquelle: Der Auswahldialog bietet „Ganzer Bildschirm“ und „Fenster: Trainingsfenster-Probe“ an, das eigene Fenster nicht. Die
  Aufnahme des Fensters ergab 20 Bilder in Fenstergröße (604 × 394), Prüfkette in Ordnung.
- Programmabbruch während einer Aufnahme: siehe Fall 12.
- Zusätzlich aufgenommen wurde mit den Entwicklungsständen: E1, E2, E3, E1′ und die Aufnahme für Fall 7, insgesamt 5.804 Bilder.

**3. Automatische nachträgliche Auswertung durchführen – bestanden.**
- Nach dem Stopp startete die Auswertung von selbst: 308 Bilder in 71 s.
- Ergebnis: 2 vollständige Hände, 1 Teilbeobachtung, 1 verworfene Hand („Handende fehlt“, die Aufnahme endete in der Hand).
- Abgleich mit dem PokerTH-Protokoll: beide vollständigen Hände in allen Feldern richtig, die Teilbeobachtung verträglich, 0 falsche
  Zuordnungen.
- Unterbrechung und Fortsetzung auf einer Kopie der Fall-7-Daten nach Programmende während der Auswertung:
  - Beim Start setzt die Auswertung aus dem Zwischenstand fort (394 Bilder erkannt).
  - Eine Aufnahme hält sie an (597 Bilder erkannt) und reiht sie wieder ein. Während der Aufnahme wird nichts ausgewertet.
  - Nach dem Stopp setzt sie fort („Fortsetzung aus Zwischenstand (erkennung: 597)“) und schließt ab: 5 vollständige Hände und
    4 Teilbeobachtungen, gleich der ununterbrochenen Auswertung aus Fall 7.
  - Der durch Programmende unterbrochene Lauf steht als „abgebrochen – Programm während der Auswertung beendet“ da, keiner mehr auf
    „läuft“ (L-H25).
- Vorgeschichte: Mit rc.4 ergab dieselbe Messung an der Paketaufnahme p4 2 von 4 unverträglichen Teilbeobachtungen. Flop-Aktionen
  standen als Preflop, weil die Flop-Zeile unlesbar war (L-H26). Mit rc.5 wird eine solche Hand verworfen; Neuauswertung p4: 0
  unverträglich.

**4. Spielerprofile aus validierten Beobachtungen erstellen – bestanden.**
- Profile entstehen nur aus übernommenen Händen: vollständige, regelgeprüfte Hände und als beobachtet gekennzeichnete Aktionen aus
  Teilbeobachtungen.
- Teilbeobachtungen werden auch auf Setzrunde und Zugfolge geprüft (L-H26).
- Jede Kennzahl trägt Treffer, Gelegenheiten, Rate, 95-%-Intervall (Wilson), Belastbarkeit und `method`.
- Einen Stil gibt es erst ab 50 Händen („keine Einordnung“ darunter).
- Beispiel aus dem Export des Pakets (E2, Hanna):
  - VPIP 9/69 = 0,1304 (0,0702–0,2297, mittel, `model`), PFR 6/69.
  - 3-Bet 0/19, nur vollständige Hände.
  - Stil „keine eindeutige Einordnung (Intervall im Grenzbereich)“; Neigung „PFR selten“ (6/69, 95 %: 4 %–18 %).
- Grundlage: K1 = 0 und K4 = 0 in E2 und E1′.

**5. Erneute Trainingssitzung desselben Spielers auswerten – bestanden.**
- Auf einer Kopie von E2 importiert: die zweite PokerTrainer-Sitzung D2b (840 Bilder), automatisch ausgewertet in 986 s.
- Ergebnis: 40 vollständige Hände, 8 Teilbeobachtungen, 14 verworfen.
- Fünf Spieler (Hanna, Hedda, Mila, Udo, Yusuf) haben danach je zwei Sitzungen unter demselben Spielerschlüssel der Umgebung.
- Die generischen Namen „Du“ bleiben je Sitzung getrennt (zwei Schlüssel); neue Spieler (Vivi, Yara) erhalten eigene Profile.

**6. Vorhandenes Spielerprofil korrekt erweitern – bestanden.**
- Hände vorher → nachher: Hanna 69 → 117, Hedda 35 → 83, Mila 69 → 98, Udo 13 → 61, Yusuf 69 → 73.
- Je Spieler ist die Summe der Sitzungswerte gleich dem Gesamtwert, also keine Doppelzählung.
- Die alte Sitzung ist unverändert.
- „erstmals“ rückt auf den früheren Zeitpunkt der importierten Sitzung, „zuletzt“ bleibt.
- Spieler ohne neue Sitzung sind unverändert.

**7. Gleichnamige Spieler verschiedener Trainer getrennt behandeln – bestanden.**
- Dieselbe Kopie, dazu eine PokerTH-Aufnahme (729 Bilder, ausgewertet in 147 s), in der die Gegner wie im PokerTrainer heißen.
- Die fünf Namen stehen danach in beiden Umgebungen mit getrennten Schlüsseln, z. B. `env-pokerth-1-1-2/Hanna.sca9780` (9 Hände)
  neben `env-pokertrainer-2-1/Hanna` (117 Hände). Jeder Schlüssel gehört zu genau einer Umgebung.
- 0 umgebungsübergreifende Zusammenführungsvorschläge.
- Eine erzwungene Zusammenführung wurde abgewiesen („Zusammenführung nur innerhalb derselben Trainingsumgebung“).
- Die bisherigen Profile sind unverändert.

**8. Unterschiedliches Trainingsprogramm auswerten – bestanden.**
- Zwei Trainer mit eigener Darstellung, je mit Bewertungsaufnahme:
  - PokerTrainer 2.1 (E2): 55 vollständige Hände, alle richtig, 14 verträgliche Teilbeobachtungen, K10 50 richtig / 0 falsch.
  - PokerTH 1.1.2 (E1′): 20 vollständige Hände, alle richtig, 1 verträgliche Teilbeobachtung.
- K1 = K2 = K4 = 0 in beiden.
- Die erste PokerTH-Bewertungsaufnahme E1 erfüllte K3 nicht (6 < 10, L-H18); beide Ergebnisse stehen im Testbericht.

**9. Unbekanntes Layout korrekt erkennen oder kalibrieren – bestanden.**
E3 (PokerTrainer in 1100 × 900, für die kein Profil existiert): Status „kein bekanntes Layout erkannt – Kalibrierung erforderlich“,
0 Hände, 0 Teilbeobachtungen, 0 Spieler (K5).

**10. Programmneustart ohne Datenverlust – bestanden.**
Paket rc.5 auf Kopien von E1 und E2: Zeilenzahl aller Archivtabellen vor und nach dem Neustart gleich, Archivprüfung beide Male „ok“.

**11. Dieselbe Aufnahme erneut importieren, ohne Daten zu verdoppeln – bestanden.**
E1 und E2 je zweimal importiert: gleiche Kennung abgewiesen („bereits vorhanden – kein Doppelimport“), gleiche Prüfkette unter neuer
Kennung abgewiesen, Zählwerte unverändert, keine zusätzliche Aufzeichnungsdatei (K6).

**12. Fehlerhafte oder unvollständige Aufzeichnung sicher behandeln – bestanden.**
- Mit Meldung abgewiesen, Archiv unverändert: Zufallsbytes, abgeschnittene Aufzeichnung (40 %), fremde SQLite-Datei, falscher
  Dateiname.
- Programmabbruch (SIGKILL) während einer Aufnahme: beim Neustart als offen erkannt und wiederhergestellt (Status
  „wiederhergestellt“), Prüfkette in Ordnung. Ihre Auswertung (leerer Bildschirm) erzeugte keine Daten.

**13. Excel-Datei exportieren – bestanden.**
- Export aus dem Paket (E1 und E2): neun Blätter in fester Reihenfolge, mit openpyxl 3.1.5 unabhängig gelesen, ZIP in Ordnung.
- Zeilen im Blatt „Handhistorien“ = Hände im Archiv: E1 22 = 22, E2 81 = 81.
- Dazu neun CSV-Dateien (K8).

**14. Datenbank sichern und wiederherstellen – bestanden.**
- Ablauf in E1 und E2:
  - Sicherung.
  - Kontrollierte Löschung einer Aufzeichnung: Die Zählwerte ändern sich, Archivprüfung „ok“.
  - Wiederherstellung: Zählwerte aller Tabellen wieder gleich, Archivprüfung „ok“ (K9).

**15. Nachweisen, dass während der Aufnahme keine strategische Analyse stattfindet – bestanden.**
- Während der Aufnahme (Paket rc.5 und alle Bewertungsaufnahmen) wiesen Oberfläche und Hauptprozess 18 von 18 Aufträgen ab:
  Archiv-, Spieler-, Profil-, Hand- und Berichtsanzeigen, Auswertung, Export, Bildzugriff, Import, zweite Aufnahme.
- Eine laufende Auswertung wird bei Aufnahmebeginn angehalten und erst nach dem Stopp fortgesetzt (Fall 3).
- Architekturprüfung: Aufnahmemodule importieren keine Analysemodule (R2/R3).
- Kein Netzzugriff: Paket rc.5, zwei Programmstarts mit allen Bereichen, Aufnahme, Auswertung und Export ergaben 0 Anfragen,
  0 Verbindungen, 0 Namensauflösungen (K12).

**16. Nachweisen, dass der ursprüngliche Entwicklungsstand unverändert ist – bestanden.**
- Alle 11 Referenzen des Ausgangs-Repositorys (Ausgangscommit `6b85b8c`, Zweig `entwicklung/0.4.0`) sind gleich den in der Sicherung
  festgehaltenen. Einzige neue Referenz: der Arbeitszweig `claude/dazzling-cori-vevulu`.
- Gegenüber `main` gibt es nur hinzugefügte Dateien, alle unter `handarchiv/` (0 geänderte, 0 gelöschte).
- Die Sicherung ist laut `SHA256SUMS` unversehrt.
- Der strategische Abschlusstest test6 wurde weder geändert noch ausgeführt (K14).
- Nachweis im Detail: `docs/ABSCHLUSSBERICHT.md` Abschnitt 13.

## Zusatznachweise (ohne eigene FAT-Nummer)

| Prüfung | Ergebnis |
|---|---|
| K13 Paketinhalt | Windows- und Linux-Paket rc.5: 0 Verstöße, 52 Programmmodule wie in `BUILD.json`, Prüfsummen richtig. Gegenprobe: Ein Paket mit sieben eingebauten Verstößen wird vollständig abgelehnt |
| K11 verbotene Aussagen | Paket rc.5: 0 Treffer für „GTO“, „Solver“, „optimal“, „garantiert“ in Oberfläche, Programmtexten, gespeicherten Berichten (alle `ha-rueckblick/2`), Excel und CSV von E1, E2 und p5. Die übrigen Treffer sind verneinende Hinweise oder Angaben des Nutzers (Testbericht K11) |
| K12 Netz | siehe Fall 15 |
| Automatische Tests | `npm run check` am Build-Commit mit openpyxl-Gegenprobe: Architektur- und Herkunftsprüfung, 130 von 130 Tests bestanden, 0 übersprungen |
| Modularität | Trainerprofil entfernbar ohne Änderung am Kern (HA-M1), Architekturprüfung R1–R7 (HA-M2) |
