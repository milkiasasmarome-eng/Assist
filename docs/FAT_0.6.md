# Final Acceptance Test 0.6.0 (Vorbereitung, Einzeltisch)

Vorbereiteter Stand: Windows-Paket 0.6.0-dev (Build-Commit in `BUILD.json`, nicht signiert). Selbst geprüft am Linux-Build desselben
Codes: Rauchtest, Sicherheit mit feindlichem Trainer, Betriebsart B mit echtem PokerTrainer, Adapterentfernung, Aufzeichnung 10/30/60 min,
E2E, Unit-Tests; R8 siehe `VISION_KRITERIEN_POKERTH_R8.md`. **Nicht** geprüft: alles auf Windows (W-Fälle), 8-GB-Rechner, reale
Bildschirmfreigabe mit Quellwahl-Dialog. Status: **B** bestanden (hier ausgeführt, Linux) · **N** nur auf Windows/durch den Nutzer ·
**F** fehlgeschlagen · **O** offen (Nachweis fehlt).

## Testfälle

| Nr. | Bereich | Nutzerhandlung | Soll-Ergebnis | Status (Linux-Selbsttest) |
|---|---|---|---|---|
| W1 | Start | ZIP entpacken, `certutil -hashfile …zip SHA256` mit `…zip.sha256` vergleichen; bei Gleichheit `Poker-Trainingsanalyse.exe` starten (Warnung „nicht signiert“ selbst beurteilen) | Fenster „Poker-Trainingsanalyse“, deutsche Oberfläche, keine Betriebsart aktiv | N (Linux: Rauchtest T1–T4 B) |
| W2 | Offline | Netzwerk trennen, starten, Datenverwaltung öffnen | volle Funktion, keine Fehlermeldung | N (Linux: T5/T6 B) |
| W3 | Einzelinstanz | Programm ein zweites Mal starten | kein zweites Fenster; das vorhandene kommt nach vorn | N |
| W4 | Datenordner | Hilfe → Datenordner | `%APPDATA%\Poker-Trainingsanalyse` mit `pai-gedaechtnis.sqlite` | N (Linux: T9 B) |
| W5 | Persistenz | Handhistorie importieren, schließen, neu starten | Daten vorhanden, Datenverwaltung → Integritätsprüfung „In Ordnung“ | N (Linux: T17 B) |
| W6 | Sicherung/Wiederherstellung | Datenverwaltung → Sicherung herunterladen; neuen Datenordner verwenden; Sicherung importieren | gleiche Profile | N (Unit V4-B1 B) |
| W7 | 8-GB-Rechner | 60-min-Aufnahme (W11), Import 100.000 Hände (`node tools/scale-test.js 100000` als JSONL), Profilabruf, Neustart | flüssig, keine Speicherwarnung, Taskmanager < 2 GB für die Anwendung | N (Linux-Vorprüfung: Aufnahme RSS ≤ 225 MB, 1 Mio. Hände RSS 1,45 GB) |
| W8 | Barrierefreiheit | nur Tastatur; Windows-Sprachausgabe (Narrator) | alles erreichbar und vorgelesen | N (axe: 0 Verstöße) |
| A1 | Betriebsartentrennung | Betriebsart B aus; eigenen Trainer öffnen und spielen | Statuszeile „vom Hauptprozess verworfen … Betriebsart B nicht aktiv“, keine Empfehlung | B (mode-b B3) |
| A2 | Betriebsart B | Datei → „Eigenen Trainer öffnen …“ (Build mit `pai-events-v1`), B einschalten, spielen | Empfehlungen der eigenen Engine | B (mode-b B1–B4) / N (Windows) |
| A3 | Aufnahme sperrt B | Offline-Seite: A einschalten, Aufnahme starten (Quelle im Dialog wählen) | sichtbare rote Anzeige mit Bildern/MB; B lässt sich nicht einschalten; Trainer-Ereignisse verworfen | B (security SE15–SE17) / N (reale Quellwahl) |
| A4 | Aufnahme | Aufnahme 10 min, beenden | Aufzeichnung „abgeschlossen“, Prüfkette bestätigt, in der Liste | N (Linux: Format V6-RF1, Leistung 10/30/60 min B) |
| A5 | Abbruch | während einer Aufnahme das Programm im Taskmanager beenden, neu starten | Aufzeichnung „unvollständig – nach Abbruch“, „wiederherstellen“ liefert alle vollständigen Bilder | N (Linux: SIGKILL V6-RF3 und 60-min-Lauf B) |
| A6 | Speicherplatz | Aufnahme auf einem fast vollen Laufwerk | Aufnahme endet kontrolliert mit „Speicherplatz knapp“, Daten bis dahin erhalten | N (Unit V6-RF2 B) |
| A7 | Offline-Auswertung | Aufzeichnung laden, Profil laden, Auswerten; Abbrechen ausprobieren | Hände mit Status; Abbruch beendet ohne Fehler | B (Rauchtest T13; R8-D) |
| A8 | Zweiter Trainer | PokerTH-Aufzeichnung mit Profil `profil-pokerth-1.1.2.json` auswerten | Kriterien R8 | teilweise B: K/S/P/H/H0/M bestanden, DUP/D (X7) **F** (1 von 47); korrigiert, neue Aufnahme nötig |
| D1 | Historische Daten | Datenverwaltung → Handhistorie (JSONL) importieren | „n gültig, n neu“ | B (E2E, Adapterentfernung) |
| D2 | PokerTH-Protokoll | eigenen Spielernamen eintragen (oder „kein Spieler“), `*.pdb` importieren | regelgeprüft übernommen; ohne Angabe Hinweis statt Import | B (T22, V6-IN3) / N |
| D3 | Dubletten | dieselbe Partie als Aufzeichnung und als `*.pdb` importieren | „… bereits aus anderer Quelle (nicht doppelt gezählt)“; Profile unverändert | B (V6-IN1, V6-IN7); R8 **F** 46/47 vor der Korrektur |
| D4 | Prüfliste | widersprüchliche Hand importieren (z. B. R8-Diagnose) | erscheint unter „Prüfliste“, nicht in Profilen; übernehmen/verwerfen | B (V6-IN2) |
| D5 | Spieleridentität | Spieler „A B“ und „A_B“ importieren | zwei verschiedene Profile | B (V6-AD4) |
| D6 | Formatumstellung | Datenordner von 0.5.1 (Speicherformat 3) mit 0.6.0 öffnen | Dateikopie `…store-v3.bak` im Datenordner, Bericht in der Prüfliste-Karte, Integritätsprüfung „In Ordnung“ | B (V6-IN5, V4-M1) / N |
| S1 | Trainer getrennt | Datei → „Eigenen Trainer öffnen …“ mit `tests/fixtures/trainer-feindlich.html` | Trainer erreicht weder Datenbank noch Betriebsart; Gedächtnis unverändert | B (security SE1–SE14) |
| S2 | Adapter entfernt | (Entwicklung) `node tools/adapter-removal.mjs` | alle Szenarien bestanden; Funktionen „nicht verfügbar“ | B (`tests/results/v06/adapter-entfernung.json`) |
| S3 | Lizenzen | Ordner `LIZENZEN/` im Paket öffnen | alle Texte laut `desktop/licenses/README.md` vorhanden | B (Build prüft) |
| G1 | Strategie | (Entwicklung) Regression je Hand gegen die eingefrorene Referenz | identisch | B (`tests/results/v06/regression/`) |
| T1 | Mehrtisch | – | gesperrt bis zur bestandenen Einzeltisch-Abnahme und Freigabe | O (gesperrt) |

## Selbsttest unter Windows (automatisch, vor der Abnahme)

`node tools/windows-testkit.mjs` baut ein ISO-Abbild: `Selbsttest-starten.cmd` prüft das unveränderte Paket gegen seine Prüfsummen und
lässt Rauchtest, Einzelinstanz, Sicherheit, Betriebsart B und Bildschirmaufnahme laufen (ohne Internet, ohne Installation, eigene
Testordner). Ergebnis mit Zuordnung zu W1–W5, A1–A5, A7, D2, S1. **Lauf vom 30.11.2026 auf dem Rechner des Nutzers (Windows 11 Home, 7,8 GB), Paket `5278f18b…c15a`: 65 von 65 bestanden** (W1–W5, A1–A5, A7, D2, S1; Bildschirm dabei nicht beobachtet). Kein Ersatz für die Abnahme: von Hand bleiben W1 (Doppelklick, Warnung), W4, W6, W7, W8, A3 (Quellwahl ansehen), A6.
Seit dem Paket aus 76ca911 behoben: W-1, W-2, W-5 (`BEFUNDE_0.6.md`); Linux mit virtuellem Bildschirm: Aufnahme `capture.mjs` bestanden.

## Gebündelte Nutzerhandlungen (Windows)

1. W1–W5 in einem Durchgang (Start, offline, zweiter Start, Datenordner, Neustart nach Import).
2. A2–A5 mit dem eigenen Trainer und einer kurzen Aufnahme (einmal regulär beenden, einmal im Taskmanager abbrechen).
3. W6–W8 (Sicherung, 8-GB-Rechner mit 60-min-Aufnahme, Tastatur/Narrator).
4. Ergebnis je Nummer als B/F mit kurzer Beobachtung zurückmelden. Ohne bestandene W- und A-Fälle keine Freigabe.
