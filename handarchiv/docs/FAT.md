# Werksabnahme (FAT) Poker-Handarchiv 0.1.0-rc.3

**Status:** Freigabekandidat 0.1.0-rc.3 (Build-Commit `ed7ab10`) unter Linux mit dem gebauten Programmpaket geprüft.
⟨STATUS_ZAHL⟩ Fall 1 (Windows) ist hier nicht durchführbar.
Kriterien K1–K14 erfüllt (K3: E1 nicht erfüllt, Wiederholung E1′ erfüllt); K15 offen.
Gesamtstatus laut `ABNAHMEKRITERIEN.md` § 4: **„technisch geprüft unter Linux, Windows-Abnahme offen“** – keine Freigabe.
Für die Abnahme fehlen der Windows-Lauf (FAT 1/K15) und die ausdrückliche Freigabe durch den Nutzer.

Prüfgegenstand: `Poker-Handarchiv-0.1.0-rc.3-linux-x64.zip` (SHA-256 `39182c57…e89`) für alle Läufe; das Windows-Paket
`Poker-Handarchiv-0.1.0-rc.3-win32-x64.zip` (SHA-256 `d9a7ac72…210`) ist aus demselben Commit gebaut und inhaltlich geprüft (K13), aber
nicht gestartet. Umgebung: Linux-Container, virtuelle Bildschirme (Xvfb), Node.js 22, Electron 45.2.3. Kriterien:
`docs/ABNAHMEKRITERIEN.md`; Messwerte und Befehle: `docs/TESTERGEBNISSE.md`. Bewertung je Fall: bestanden / fehlgeschlagen / nicht
durchführbar.

## Prüffälle

**1. Anwendung unter Windows starten – nicht durchführbar.**
Kein Windows in dieser Umgebung; ein Linux-Lauf ersetzt ihn nicht. Vorbereitet: portables Paket (PE32+-GUI-Programm, Programmordner
`resources\app\`, eigener Datenbereich `%APPDATA%\Poker-Handarchiv`, keine Installation, keine Administratorrechte), Prüfsummen,
Build-Anleitung für PowerShell. Durchführung: Abschnitt „Windows-Abnahme“ in `docs/ABSCHLUSSBERICHT.md`.

**2. Autorisierte Trainingsaufzeichnung starten und beenden – bestanden.**
Paket rc.3, PokerTH 1.1.2, Bedienung über die Oberfläche: Bildschirm mit Bereich 80 % × 75 %, 308 Bilder in 165 s
(rund 2 Bilder/s ohne Pause), Pause hält die Bildzahl (120 → 120), Fortsetzen nimmt weiter auf (128), Stopp mit Status
„abgeschlossen“. Fensterquelle: Der Auswahldialog bietet Bildschirm und Fenster an, das eigene Fenster nicht; die Aufnahme eines Fensters
ergab 20 Bilder in Fenstergröße (604 × 394), Prüfkette in Ordnung. Programmabbruch während einer Aufnahme: siehe Fall 12. Zusätzlich
mit den Entwicklungsständen: E1, E2, E3, E1′ und die Aufnahme für Fall 7 (insgesamt 5.804 Bilder).

**3. Automatische nachträgliche Auswertung durchführen – ⟨F3_ERG⟩.**
Nach dem Stopp startete die Auswertung von selbst (Paket rc.3: 308 Bilder in 65 s; 2 vollständige, 2 teilweise Hände – gegen das
PokerTH-Protokoll: beide vollständigen Hände richtig, beide Teilbeobachtungen verträglich, 0 falsche Zuordnungen).
⟨F3_FORTSETZUNG⟩

**4. Spielerprofile aus validierten Beobachtungen erstellen – bestanden.**
Profile entstehen nur aus übernommenen Händen: vollständige, regelgeprüfte Hände und als beobachtet gekennzeichnete Aktionen aus
Teilbeobachtungen, jede Kennzahl mit Treffern, Gelegenheiten, Rate, 95-%-Intervall (Wilson), Belastbarkeit und `method`; Stil erst ab
50 Händen („keine Einordnung“ darunter). ⟨F4_BEISPIEL⟩ Grundlage: K1 = 0 und K4 = 0 in E2 und E1′.

**5. Erneute Trainingssitzung desselben Spielers auswerten – ⟨F5_ERG⟩.**
⟨F5_TEXT⟩

**6. Vorhandenes Spielerprofil korrekt erweitern – ⟨F6_ERG⟩.**
⟨F6_TEXT⟩

**7. Gleichnamige Spieler verschiedener Trainer getrennt behandeln – ⟨F7_ERG⟩.**
⟨F7_TEXT⟩

**8. Unterschiedliches Trainingsprogramm auswerten – bestanden.**
Zwei Trainer mit eigener Darstellung: PokerTrainer 2.1 (E2: 55 vollständige Hände, alle richtig, 14 verträgliche Teilbeobachtungen,
K10 50 richtig / 0 falsch) und PokerTH 1.1.2 (E1′: 20 vollständige Hände, alle richtig, 1 verträgliche Teilbeobachtung). K1 = K2 = K4 = 0
in beiden. Die erste PokerTH-Bewertungsaufnahme E1 erfüllte K3 nicht (6 < 10, L-H18); beide Ergebnisse stehen im Testbericht.

**9. Unbekanntes Layout korrekt erkennen oder kalibrieren – bestanden.**
E3 (PokerTrainer in 1100 × 900, für die kein Profil existiert): Status „kein bekanntes Layout erkannt – Kalibrierung erforderlich“,
0 Hände, 0 Teilbeobachtungen, 0 Spieler (K5).

**10. Programmneustart ohne Datenverlust – bestanden.**
Paket rc.3 auf Kopien von E1 und E2: Zeilenzahl aller Archivtabellen vor und nach dem Neustart gleich, Archivprüfung beide Male „ok“.

**11. Dieselbe Aufnahme erneut importieren, ohne Daten zu verdoppeln – bestanden.**
E1 und E2 je zweimal importiert: gleiche Kennung abgewiesen („bereits vorhanden – kein Doppelimport“), gleiche Prüfkette unter neuer
Kennung abgewiesen, Zählwerte unverändert, keine zusätzliche Aufzeichnungsdatei (K6).

**12. Fehlerhafte oder unvollständige Aufzeichnung sicher behandeln – bestanden.**
Abgewiesen mit Meldung, Archiv unverändert: Zufallsbytes, abgeschnittene Aufzeichnung (40 %), fremde SQLite-Datei, falscher Dateiname.
Programmabbruch (SIGKILL) während einer Aufnahme: beim Neustart als offen erkannt, wiederhergestellt (Status „wiederhergestellt“),
Prüfkette in Ordnung; ihre Auswertung (leerer Bildschirm) erzeugte keine Daten.

**13. Excel-Datei exportieren – bestanden.**
Export aus dem Paket (E1 und E2): neun Blätter in fester Reihenfolge, mit openpyxl 3.1.5 unabhängig gelesen, ZIP in Ordnung, Zeilen im
Blatt „Handhistorien“ = Hände im Archiv (E1: 22 = 22, E2: ⟨F13_E2⟩), dazu neun CSV-Dateien (K8).

**14. Datenbank sichern und wiederherstellen – bestanden.**
Sicherung → kontrollierte Löschung einer Aufzeichnung (Zählwerte ändern sich, Archivprüfung „ok“) → Wiederherstellung → Zählwerte aller
Tabellen wieder gleich, Archivprüfung „ok“ (K9), in E1 und E2.

**15. Nachweisen, dass während der Aufnahme keine strategische Analyse stattfindet – bestanden.**
Während der Aufnahme (Paket rc.3 und alle Bewertungsaufnahmen) wiesen Oberfläche und Hauptprozess 18 von 18 Aufträgen ab:
Archiv-, Spieler-, Profil-, Hand- und Berichtsanzeigen, Auswertung, Export, Bildzugriff, Import, zweite Aufnahme. ⟨F15_ANHALTEN⟩
Architekturprüfung: Aufnahmemodule importieren keine Analysemodule (R2/R3); kein Netzzugriff (⟨F15_NETZ⟩).

**16. Nachweisen, dass der ursprüngliche Entwicklungsstand unverändert ist – bestanden.**
Alle 11 Referenzen des Ausgangs-Repositorys (Ausgangscommit `6b85b8c`, Zweig `entwicklung/0.4.0`) gleich den in der Sicherung
festgehaltenen; einzige neue Referenz: Arbeitszweig `claude/dazzling-cori-vevulu`. Gegenüber `main` nur hinzugefügte Dateien, alle unter
`handarchiv/` (0 geänderte, 0 gelöschte). Sicherung laut `SHA256SUMS` unversehrt. Der strategische Abschlusstest test6 wurde weder
geändert noch ausgeführt (K14).

## Zusatznachweise (ohne eigene FAT-Nummer)

| Prüfung | Ergebnis |
|---|---|
| K13 Paketinhalt | Windows- und Linux-Paket: 0 Verstöße, 52 Programmmodule wie in `BUILD.json`, Prüfsummen richtig (Gegenprobe: ein Paket mit sieben eingebauten Verstößen wird vollständig abgelehnt) |
| K11 verbotene Aussagen | ⟨Z_K11⟩ |
| K12 Netz | ⟨Z_K12⟩ |
| Automatische Tests | `npm run check` am Build-Commit: Architektur- und Herkunftsprüfung, 128 von 128 Tests bestanden, 0 übersprungen |
| Modularität | Trainerprofil entfernbar ohne Änderung am Kern (HA-M1), Architekturprüfung R1–R7 (HA-M2) |
