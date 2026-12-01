# Windows-Anwendung – Bedienung, Build, Sicherung

Stand 30.11.2026, Version 0.6.0-dev (Entwicklungsfassung, **nicht freigegeben**, **nicht signiert**).

## Mindestvoraussetzungen
Windows 10/11 64 Bit, ≈ 500 MB freier Speicher für das Programm, für Aufzeichnungen zusätzlich ≈ 0,6 GB je Stunde bei 1 Bild/s
(mindestens 2 GB frei bleiben stets reserviert), 8 GB RAM empfohlen. Keine Installation, kein Browser, keine Internetverbindung nötig.
**Noch nicht auf Windows getestet** (siehe `docs/FAT_0.6.md`, W-Fälle).

## Start (portabel)
1. `Poker-Trainingsanalyse-win32-x64.zip` entpacken (Pfad ohne Sonderrechte, z. B. `Dokumente`).
2. Prüfsumme vergleichen: `certutil -hashfile Poker-Trainingsanalyse-win32-x64.zip SHA256` = Wert in `…zip.sha256`.
3. `Poker-Trainingsanalyse.exe` starten. **Das Programm ist nicht code-signiert.** Windows (SmartScreen) zeigt deshalb eine Warnung
   „unbekannter Herausgeber“. Starten Sie es nur, wenn die Prüfsumme aus Schritt 2 übereinstimmt und das Paket aus Ihrem eigenen
   Build bzw. Ihrer eigenen Übergabe stammt; ob Sie die Warnung übergehen, entscheiden Sie selbst. Eine Signatur ist nicht Teil dieser
   Fassung (kostenpflichtig).
4. Nutzerdaten liegen getrennt unter `%APPDATA%\Poker-Trainingsanalyse` (Menü Hilfe → Datenordner).
5. Gegnergedächtnis (ab 0.5.0): SQLite-Datei `pai-gedaechtnis.sqlite` im Datenordner. Beim ersten Start mit dieser Fassung wird ein
   vorhandenes Gedächtnis aus der IndexedDB übernommen: Sicherung `pai-sicherung-indexeddb-vor-sqlite.json` im Datenordner, Import,
   Prüfung beider Seiten und Vergleich (Datenverwaltung → Datenbankdiagnose, Zeile „Übernahme“). Erst danach wird SQLite benutzt; die
   IndexedDB bleibt unverändert erhalten. Schlägt ein Schritt fehl, arbeitet das Programm mit der IndexedDB weiter (rote Meldung auf
   der Startseite) und versucht die Übernahme beim nächsten Start erneut.

## Datenordner auf einem anderen Laufwerk
Menü Hilfe → „Datenordner wählen …“: einen eigenen, leeren Ordner wählen (z. B. `D:\\PAI-Daten`), dann neu starten. Gedächtnis, Einstellungen
und Aufzeichnungen liegen danach dort. Vorhandene Daten werden nicht verschoben; wer sie mitnehmen will, kopiert bei beendetem Programm
den Inhalt des bisherigen Ordners in den neuen. Ist der gewählte Ordner beim Start nicht erreichbar, startet das Programm nicht
(kein leerer Bestand), sondern nennt den Grund. Zurück: Hilfe → „Standard-Datenordner verwenden“. Aufnahmen brauchen stets 2 GB freien Platz.

## Betriebsarten
- **B – Echtzeit mit dem eigenen Trainer:** Menü Datei → „Eigenen Trainer öffnen …“ (HTML-Datei mit Schnittstelle `pai-events-v1`),
  dann in der Kopfzeile „Betriebsart B“ einschalten. Der Trainer läuft in einem getrennten Fenster mit eigenem Ursprung und Speicher;
  seine Ereignisse prüft der Hauptprozess. Beim Programmstart ist keine Betriebsart aktiv. Während einer Aufnahme ist B gesperrt.
- **A – Offline-Analyse:** Kopfzeile „Offline-Analyse“ → Betriebsart A einschalten. Aufnahme (Quelle im Dialog wählen, sichtbare
  Anzeige mit Bildzahl und Größe, Pause/Ende), oder Aufzeichnung/Bilder/Video laden. Aufnahmen werden fortlaufend als eigene Datei
  `<Kennung>.pai-rec.sqlite` im Datenordner unter `aufzeichnungen` geschrieben; nach einem Absturz erscheinen sie als „unvollständig“ und
  lassen sich wiederherstellen. Grenzen: 20.000 Bilder, 4 Stunden, 12 GB je Aufnahme, 2 GB freier Platz; jede Grenze beendet die
  Aufnahme sichtbar. Auswertung lässt sich abbrechen. Layoutprofil anlegen, Bereiche eintragen (relativ 0..1), am Standbild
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
