# Abschlussbericht Poker-Handarchiv 0.1.0-rc.3

Stand: 07.12.2026. Alle Zahlen sind gemessen; was nicht geprüft wurde, steht als nicht geprüft da. Einzelwerte:
`docs/TESTERGEBNISSE.md`, Abnahme: `docs/FAT.md`, Kriterien: `docs/ABNAHMEKRITERIEN.md`, Fehler und Lehren: `docs/LERNPROTOKOLL.md`.

## 1. Ergebnis in Kürze

- Gebaut ist ein eigenständiges, lokales Programm (Electron, portabel), das autorisierte Trainingssitzungen nur aufzeichnet und erst
  nach dem Ende der Aufnahme offline auswertet: Hände rekonstruieren und prüfen, Spieler je Trainingsumgebung zuordnen, Profile mit
  Stichprobe und Unsicherheit, rückblickende Berichte, Excel/CSV, Sicherung und Wiederherstellung.
- Freigabekandidat **0.1.0-rc.3**, Build-Commit **`ed7ab10`**, Kennung `de.pai.handarchiv`. Unter Linux mit dem gebauten Paket
  geprüft: ⟨AB_FAT⟩ Kriterien K1–K14 erfüllt.
- **Status: „technisch geprüft unter Linux, Windows-Abnahme offen“.** Keine endgültige Freigabe: Es fehlen der Windows-Lauf (FAT 1/K15)
  und die ausdrückliche Freigabe durch den Nutzer.

## 2. Funktionsumfang (Module 01–11)

| Modul | Umfang |
|---|---|
| 01 Aufnahme | Bildschirm, Fenster oder Bereich; Start, Pause, Fortsetzen, Stopp, Status; nur lokale Speicherung (eine SQLite-Datei je Aufzeichnung mit Prüfkette); Import und kontrolliertes Löschen; Wiederherstellung nach Programmabbruch |
| 02 Offline-Auswertung | startet automatisch nach Aufnahmeende; eigener Thread; Zwischenstand je Bild, unterbrechbar (Aufnahmebeginn, Programmende) und fortsetzbar |
| 03 Trainerprofile | PokerTH 1.1.2 und PokerTrainer 2.1 mitgeliefert; Kalibrierungsassistent für weitere Programme; unbekanntes Layout ⇒ „Kalibrierung erforderlich“ ohne Daten |
| 04 Handrekonstruktion | Textprotokoll + Bildangaben → Hand; Regelprüfung; vollständig / teilweise / verworfen mit Gründen; nichts wird ergänzt oder geraten |
| 05 Spieleridentität | Schlüssel = Umgebung + sichtbarer Name (+ Sitzung, solange der Nutzer keine festen Identitäten festlegt); generische Namen nie automatisch zusammengeführt; Zusammenführung nur bestätigt und nur innerhalb einer Umgebung |
| 06 Archiv | persistentes SQLite-Archiv; Rohbeobachtungen nur angehängt; Archivprüfung; Sicherung, Wiederherstellung, kontrollierte Löschung, Änderungsprotokoll |
| 07 Statistik/Profile | VPIP, PFR, 3-Bet, Aggression u. a. mit Treffern, Gelegenheiten, Intervall, Belastbarkeit, Abdeckung, erstmals/zuletzt; Stil erst ab 50 Händen; kein ML |
| 08 Rückblick | Berichte je Sitzung nur mit Wissen zum Entscheidungszeitpunkt; `method` je Ergebnis; keine Optimalitätsaussage |
| 09 Export | Excel mit neun festen Blättern, CSV je Blatt |
| 10 Oberfläche/Betrieb | zehn Bereiche auf Deutsch; eigener Datenordner (`%APPDATA%\Poker-Handarchiv` oder portabel neben der EXE); kein Netz |
| 11 Qualitätssicherung | 128 automatische Tests, Architektur- und Herkunftsprüfung, Praxisgerüste (`tests/praxis/`) |

Nicht enthalten (auch nicht als Laufzeitabhängigkeit, geprüft durch K13): Echtzeit-Coach, Live-Empfehlungen, Gegnerprofile während der
Aufnahme, Solver, Spielsteuerung, ML-Modelle, Overlay, Netzwerkfunktionen.

## 3. Lieferumfang und Kennungen

| Bestandteil | Kennung |
|---|---|
| Quellstand | Zweig `claude/dazzling-cori-vevulu`, Ordner `handarchiv/`; Build-Commit `ed7ab10` (Programm), Bericht-Commit = der Commit, der diese Datei enthält (nur Dokumente und Prüfgerüste, kein Programmcode) |
| Windows-Paket | `Poker-Handarchiv-0.1.0-rc.3-win32-x64.zip`, 189.988.889 Byte, SHA-256 `d9a7ac7262eaac5b1c78b3c1c2f51c48beec220893bce127dc57b9669d61d210`; EXE SHA-256 `3e5f527ec128736910896bbb1102c0deaddc544ab911cae319d9ad0a1006507f`; `BUILD.json` SHA-256 `0b47b15e6c8f24aaa4e49b566be442dded0cee2aa40970b9ddcf187d1de14077` |
| Linux-Paket (Prüfgegenstand der FAT) | `Poker-Handarchiv-0.1.0-rc.3-linux-x64.zip`, 156.049.979 Byte, SHA-256 `39182c572a331dbae1a398214c74bd2dcdb3930874bc368580c6cdb338739e89` |
| Laufzeit | Electron 45.2.3 (im Paket), @electron/packager 20.3.0, Node.js 22; Texterkennung tesseract.js 7.0.0 mit englischen Daten |
| Build-Metadaten | `BUILD.json` im Paket: Version, Formatversionen, Build-Commit, Ausgangscommit, Werkzeugversionen, Zeitpunkt, `signed: false`, 52 Programmmodule, Abhängigkeiten mit Lizenzen, ausgeschlossene Pakete |
| Dokumente | Bedienungsanleitung, Build-Anleitung (PowerShell), Lizenzübersicht, Kompatibilität, Architektur (im Paket); Testbericht, FAT, Abnahmekriterien, Lernprotokoll, Übernahme, dieser Bericht (im Quellstand) |

Die Pakete liegen nur in der Arbeitsumgebung und in der Abschlusssicherung (Abschnitt 7). Sie wurden nicht veröffentlicht und nicht
auf GitHub hochgeladen. Mit `docs/BUILD-ANLEITUNG.md` lassen sie sich aus dem Build-Commit unter Windows neu bauen. Die EXE ist
nicht signiert. Ihre Windows-Versionsfelder zeigen „0.1.0“; die vollständige Version steht in `BUILD.json` und in der Anwendung.

## 4. Grenzen

- **Windows nicht geprüft** (FAT 1, K15): Programmstart, Bildschirmfreigabe und Dateidialoge unter Windows sind ungetestet.
- **Zwei Trainingsprogramme praktisch nachgewiesen** (PokerTH, PokerTrainer) plus ein unbekanntes Layout. Programme 4 und 5 sind
  nicht ausgewählt. PyPokerGUI zeigt keinen Handverlauf als Text und ist deshalb nur eingeschränkt nutzbar.
- **Gezeigte Karten anderer Spieler** werden nicht gelesen. Im Archiv stehen sie als unbekannt (E1′: 10, E2: 25 vollständige Hände
  mit gezeigten Karten in der Referenz).
- **Hände am Aufnahmerand** werden verworfen („Handende fehlt“). Hände mit Dead Button bleiben Teilbeobachtungen.
- **Eigene Karten in PokerTH** wurden nicht aussagekräftig geprüft, weil PokerTH sie nur bei Showdown protokolliert.
- **Nur ein Tisch.** Mehrere Tische in einer Aufnahme sind nicht umgesetzt [OFFEN].
- **Auswertungsdauer:** 0,2 s je Bild (PokerTH) bis 1,1 s je Bild (PokerTrainer, längeres Textprotokoll) auf 4 Kernen. Eine Stunde
  Aufnahme braucht also etwa 24 min bzw. 2 h Auswertung.
- **Speicherbedarf der Aufnahmen:** PokerTH etwa 1,04 MiB je Bild (rund 7,3 GiB je Stunde bei 2 Bildern/s), PokerTrainer etwa
  0,46 MiB je Bild (rund 3,3 GiB je Stunde).
- Bei Fensteraufnahmen steht in der Aufzeichnung nur die Art („bildschirm“, d. h. Bildschirmfreigabe), nicht der gewählte Fenstertitel.

## 5. Ressourcen

| Größe | Messwert |
|---|---|
| Auswertung E1 / E1′ (PokerTH, 1.809 Bilder) | 6 min 07 s / 6 min 05 s |
| Auswertung E2 (PokerTrainer, 1.209 Bilder, parallel lief eine Aufnahme) | 21 min 46 s |
| Auswertung D2b-Import im Paket (840 Bilder) / Fall-7-Aufnahme (729 Bilder) / Paketaufnahme (308 Bilder) | ⟨AB_D2B⟩ / ⟨AB_F7⟩ / 65 s |
| Unbekanntes Layout E3 (248 Bilder) | 7 s |
| Aufnahme | 2 Bilder/s ohne übersprungene Bilder (Paket rc.3: 308 Bilder in 154 s aktiver Aufnahme) |
| Build je Plattform | etwa 45 s (Paketierung und ZIP) |
| `npm run check` | etwa 130 s |
| Pakete | Windows: ZIP 181,2 MiB, entpackt 420,3 MiB; Linux: ZIP 148,8 MiB, entpackt 337,4 MiB |
| Arbeitsdaten dieser Entwicklung | ⟨AB_DISK⟩ (Aufnahmen, Kopien für die FAT, Pakete) – nur in der Arbeitsumgebung |
| Nutzungskontingente (Claude, GitHub) | **aus der Sitzung nicht auslesbar**; Verbrauchswerte werden deshalb nicht angegeben. Manuelle Prüfung: Nutzungsanzeige in den Claude-Kontoeinstellungen; GitHub-Aktionen wurden nicht verwendet |

## 6. Kosten

Zusätzliche Ausgaben: **0,00 Euro**. Keine Käufe, keine kostenpflichtigen Dienste oder Schnittstellen, keine Codesignierung. Alle
Bestandteile sind frei lizenziert (`docs/LIZENZEN.md`).

## 7. Sicherungen

| Sicherung | Inhalt | Prüfung |
|---|---|---|
| `Sicherung_PAI_2026-12-07_Ausgangsstand-Handarchiv` (vor Beginn) | Git-Bündel aller Zweige des Ausgangs-Repositorys, Dateiliste des Ausgangscommits `6b85b8c`, Referenzliste (`ls-remote.txt`) | `SHA256SUMS` am Ende erneut geprüft: unversehrt |
| ⟨AB_SICHERUNG⟩ | | |
| Quellstand | Arbeitszweig `claude/dazzling-cori-vevulu` im GitHub-Repository des Nutzers, jeder Commit gepusht | `git ls-remote` |

Die Sicherungen liegen unter `/home/user/Sicherungen/` in der Arbeitsumgebung, die nur vorübergehend besteht. Dauerhaft ist nur der
Quellstand auf GitHub. Aufzeichnungen (Bilddaten) wurden absichtlich nicht hochgeladen.

## 8. Wiederherstellungswege

- **Ausgangsprojekt:** `git clone Sicherung_…/assist-alle-zweige.bundle` stellt alle Zweige wieder her; Ausgangscommit `6b85b8c`.
- **Programmstand:** Build-Commit `ed7ab10` auschecken, `npm ci`, `npm run build:windows` (`docs/BUILD-ANLEITUNG.md`); Prüfsummen
  gegen Abschnitt 3.
- **Nutzerdaten:** „Sicherung erstellen“ (Bereich 10) legt `Sicherungen\Sicherung_Handarchiv_<Datum>_<Zeit>_<Inhalt>.sqlite` an.
  „Wiederherstellen“ prüft die gewählte Datei, legt den aktuellen Stand vorher als `…_vor-Wiederherstellung.sqlite` ab und ersetzt
  dann das Archiv (FAT 14). Aufzeichnungsdateien bleiben dabei unberührt.
- **Abgebrochene Aufnahme:** wird beim nächsten Start erkannt und lässt sich wiederherstellen (FAT 12).

## 9. Windows-Abnahme (vom Nutzer durchzuführen)

1. Unter Windows 10/11 x64 das Paket nach `docs/BUILD-ANLEITUNG.md` bauen (oder die Datei aus der Abschlusssicherung übernehmen) und
   die SHA-256-Prüfsumme mit `Get-FileHash` gegen Abschnitt 3 vergleichen.
2. ZIP entpacken, `Poker-Handarchiv.exe` ohne Administratorrechte starten (SmartScreen-Warnung bei unsigniertem Programm:
   „Weitere Informationen“ → „Trotzdem ausführen“).
3. Bereich 1: eine kurze Aufnahme eines eigenen Trainingsprogramms (Fenster oder Bildschirm) starten, pausieren, fortsetzen, beenden.
4. Bereich 3: Die Auswertung muss von selbst starten und abschließen. Bereich 5: Hände prüfen.
5. Bereich 9: Excel-Datei erstellen und in Excel öffnen. Bereich 10: Sicherung erstellen.
6. Ergebnis (bestanden/fehlgeschlagen je Schritt) in `docs/FAT.md` Fall 1 eintragen; danach ausdrückliche Freigabe.

## 10. Offene Punkte

- [OFFEN: Windows-Lauf FAT 1/K15 – braucht einen Windows-Rechner des Nutzers]
- [OFFEN: Programme 4 und 5 auswählen – lokal, ohne Echtgeld, mit Handverlauf als Text, Lizenz erlaubt Aufnahmen]
- [OFFEN: Mehrtischbetrieb]
- [OFFEN: ausdrückliche Freigabe durch den Nutzer]

## 11. Liste „Später“ (bewusst nicht umgesetzt)

- Gezeigte Karten anderer Spieler aus dem Bild lesen (mit eigener Messung gegen Referenz).
- Gewählte Quelle (Bildschirm oder Fenstertitel) in den Metadaten der Aufzeichnung vermerken.
- Größenangaben der Oberfläche als MiB beschriften (die Anzeige „MB“ rechnet mit 2^20 Byte).
- Windows-Versionsfelder der EXE mit Vorabkennung (z. B. Dateiversion 0.1.0.3).
- Schnellere Auswertung langer Textprotokolle (PokerTrainer: 1,1 s je Bild).
- Weitere Trainerprofile über den Kalibrierungsassistenten, jeweils mit eigener Bewertungsaufnahme.

## 12. Build-Commit und Bericht-Commit

Der Build-Commit `ed7ab10` enthält das geprüfte Programm. Alle späteren Commits auf dem Arbeitszweig ändern nur Dokumente (`docs/`
außer den fünf Anwenderdokumenten im Paket) und Prüfgerüste (`tests/praxis/`), kein Programm und kein Profil:
`git diff --stat ed7ab10..HEAD -- app src desktop package.json` ist leer (nachgeprüft im Bericht-Commit, Abschnitt 13).

## 13. Nachweis „Ausgangsprojekt unverändert“

⟨AB_K14⟩
