# Windows-Anwendung – Bedienung, Build, Sicherung

Stand 28.11.2026, Version 0.5.0-dev (Entwicklungsfassung, **nicht freigegeben**).

## Mindestvoraussetzungen
Windows 10/11 64 Bit, ≈ 500 MB freier Speicher, 4 GB RAM. Keine Installation, kein Browser, keine Internetverbindung nötig.
**Noch nicht auf Windows getestet** (siehe `docs/FAT_0.5.md`, W1–W6).

## Start (portabel)
1. `Poker-Trainingsanalyse-win32-x64.zip` entpacken (Pfad ohne Sonderrechte, z. B. `Dokumente`).
2. Prüfsumme vergleichen: `certutil -hashfile Poker-Trainingsanalyse-win32-x64.zip SHA256` = Wert in `…zip.sha256`.
3. `Poker-Trainingsanalyse.exe` starten. Das Paket ist unsigniert: SmartScreen „Weitere Informationen → Trotzdem ausführen“.
4. Nutzerdaten liegen getrennt unter `%APPDATA%\Poker-Trainingsanalyse` (Menü Hilfe → Datenordner).
5. Gegnergedächtnis (ab 0.5.0): SQLite-Datei `pai-gedaechtnis.sqlite` im Datenordner. Beim ersten Start mit dieser Fassung wird ein
   vorhandenes Gedächtnis aus der IndexedDB übernommen: Sicherung `pai-sicherung-indexeddb-vor-sqlite.json` im Datenordner, Import,
   Prüfung beider Seiten und Vergleich (Datenverwaltung → Datenbankdiagnose, Zeile „Übernahme“). Erst danach wird SQLite benutzt; die
   IndexedDB bleibt unverändert erhalten. Schlägt ein Schritt fehl, arbeitet das Programm mit der IndexedDB weiter (rote Meldung auf
   der Startseite) und versucht die Übernahme beim nächsten Start erneut.

## Betriebsarten
- **B – Echtzeit mit dem eigenen PokerTrainer:** Kopfzeile „Betriebsart B“ einschalten. Ereignisse nur über die Trainer-Schnittstelle.
  In der Desktop-Anwendung ist der Trainer noch nicht angebunden (AW-4); im Browser funktioniert B wie in 0.4.0.
- **A – Offline-Analyse:** Kopfzeile „Offline-Analyse“ → Betriebsart A einschalten. Aufnahme (Quelle im Dialog wählen, sichtbare
  Anzeige, Pause/Ende), oder Aufzeichnung/Bilder/Video laden. Layoutprofil anlegen, Bereiche eintragen (relativ 0..1), am Standbild
  Prüfpunkte, Kartenvorderseite, Karten (z. B. `Ah`) und Zahlen (z. B. `12,450`) lernen, bis „vollständig kalibriert“ erscheint.
  Dann „Auswerten“. Unsichere Angaben bleiben leer; Hände tragen den Status vollständig/unvollständig/unsicher.

## Sicherung und Wiederherstellung
- Gegnergedächtnis: Datenverwaltung → „Sicherung herunterladen“ (PAI-Backup mit Prüfsumme); Wiederherstellen über „Import“.
- Layoutprofile: „Profil exportieren“ / „Profil laden“ (Prüfung beim Import, manipulierte Profile werden abgelehnt).
- Aufzeichnungen: „Aufzeichnung speichern“ (mit SHA-256; veränderte Dateien werden beim Laden abgelehnt).
- Vollständig: Programm schließen, Ordner `%APPDATA%\Poker-Trainingsanalyse` kopieren; zum Wiederherstellen zurückkopieren.
- Rückweg zur Vorversion: ältere ZIP entpacken und starten (Speicherformat 3 unverändert). Eine Vorversion ohne SQLite liest die
  unverändert erhaltene IndexedDB, also den Stand **vor** der Übernahme; danach in SQLite gespeicherte Hände sind dort nicht enthalten
  (vorher „Sicherung herunterladen“ und in der Vorversion importieren).

## Build (reproduzierbar, kostenlos)
Voraussetzung: Node.js 22, Git, Internetzugang nur für den Download von Electron beim Build.
```
git clone https://github.com/milkiasasmarome-eng/Assist && cd Assist && git checkout entwicklung/0.4.0
npm ci
npm run check              # Unit-Tests, Abhängigkeitsregeln, Referenzdaten
npm run build:windows      # dist/desktop/Poker-Trainingsanalyse-win32-x64(.zip) + BUILD.json + SHA256SUMS.txt
npm run test:desktop       # Linux-Build desselben Codes + Rauchtest
```
Der Build bricht ab, wenn ein Modul, Modellgewicht oder Datenfile im Paket fehlt (`tools/package-check.mjs`).
