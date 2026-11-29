# Final Acceptance Test 0.5.0 (Vorbereitung, Einzel-Tisch)

Stand 29.11.2026, Paket 0.5.1-dev (Build-Commit siehe `BUILD.json`). Status: **B** bestanden (hier ausgeführt), **N** nur auf Windows
bzw. mit Nutzerhandlung durchführbar, **O** offen (Funktion fehlt oder Nachweis fehlt).

| Nr. | Bereich | Handlung | Erwartet | Status |
|---|---|---|---|---|
| W1 | Programmstart | ZIP entpacken, SHA-256 mit `…zip.sha256` vergleichen, `Poker-Trainingsanalyse.exe` starten (SmartScreen: „Trotzdem ausführen“) | Fenster mit deutscher Oberfläche, ohne Browser | N (Linux-Build: B, Rauchtest T1/T4) |
| W2 | Offline | Netz trennen, starten, Coach-Beispiel (Coach → Beispiel) | volle Funktion | N (Linux: T5/T6 B) |
| W3 | Nutzerdaten getrennt | Hilfe → Datenordner | `%APPDATA%\Poker-Trainingsanalyse` | N (Linux: T9 B) |
| W4 | Neustart | Daten importieren, schließen, neu starten | Daten vorhanden | N (Linux: T8 B) |
| W5 | Sicherung/Wiederherstellung | Datenverwaltung → Sicherung; alles löschen; Sicherung importieren | gleiche Profile | N (Unit V4-B1: B) |
| W6 | Barrierefreiheit | nur Tastatur; Windows-Sprachausgabe (Narrator) | alles erreichbar und vorgelesen | N (axe: 0 Verstöße, B) |
| A1 | Betriebsartenauswahl | Coach: „Betriebsart B“ aus; Trainer-Ereignis senden | „nicht verarbeitet“, keine Empfehlung | B (E2E) |
| A2 | Aufnahme | Offline-Analyse → Betriebsart A → Aufnahme starten → Quelle im Dialog wählen → pausieren → beenden | sichtbare rote Anzeige, Bildzähler, Freigabe endet, Speichern nur auf Knopfdruck | N (Quellwahl-Dialog nur mit Bildschirm; Coach-Seite abgelehnt: T11 B) |
| A3 | Aufnahme und Coach | während A2 im Coach ein Trainer-Ereignis senden | „nicht verarbeitet (Bildschirmaufzeichnung)“ | B (E2E-Gegenprobe) |
| A4 | Offline-Auswertung | Aufzeichnung + Profil laden, Auswerten | Hände mit Status, unsichere Angaben leer | B (Rauchtest T13 synthetisch, 6/6) |
| A5 | Manipulation | veränderte Aufzeichnung / manipuliertes Profil laden | Ablehnung mit Grund | B (T14, V5-CV) |
| A6 | Zweiter unabhängiger Trainer | PokerTH-Aufzeichnung mit Profil `tests/fixtures/pokerth/profil-pokerth-1.1.2.json` (inkl. Textprotokoll) auswerten | Kriterien VISION_KRITERIEN_POKERTH_R7.md | teilweise B: R7 Karten/Stacks 1,000, 28/40 Hände übernommen, 0 Abweichungen; Textprotokoll-Präzision 0,970 verfehlt (VISION_KRITERIEN_POKERTH_R7.md) |
| A7 | Eigener PokerTrainer ohne Installation | Offline-Auswertung ohne PokerTrainer | funktioniert | B (keine Abhängigkeit; T13) |
| S1 | Strategie H0a | `node --test tests/unit/v05-sampling.test.js`; `python3 tests/reference/sir_check.py` | Entscheidung statt Abbruch; Verteilung = exakte Enumeration | B |
| S2 | Regressionen | `npm run check`, `npm run test:reference` | 0 Fehler | B |
| D1 | Profilabruf 100.000 Hände | `node tools/scale-test.js 100000` | Median ≤ 5 ms | B (1,66 ms, ohne Last) |
| D2 | 1 Mio. Hände | `node tools/scale-test.js 1000000` | Prüfung ok, Abfragen gemessen | B (Median 2,07 ms, Stichprobe 0 Abweichungen) |
| M1 | Betriebsart B in der Desktop-Anwendung | Datei → „Eigenen PokerTrainer öffnen“ (Build mit Schnittstelle, z. B. 2.1), Betriebsart B einschalten, spielen | Coach zeigt Empfehlungen; ohne B keine | B (Linux-Build, `tests/desktop/mode-b.mjs` 5/5); Windows N |
| K1 | Grafische Kalibrierung | Offline-Analyse → Assistent: Bereiche mit der Maus ziehen, Karten/Zahlen/Namen beschriften, Kontrolle | Profil „vollständig kalibriert“ ohne JSON-Eingabe | B (`tests/offline-wizard.mjs` 16/16, mit Schritt „Aktionen, Button, eigener Platz“) |
| G1 | Gedächtnis-Übernahme | nach Auswertung „Geprüfte Hände … exportieren“, Datenverwaltung → Handhistorie importieren | nur vollständige, regelgeprüfte Hände; sonst Gründe | B: Desktop-Test Textprotokoll X1–X6 (R6-Ausschnitt 4/4 richtig, SQLite ohne Dubletten); synthetisch V5-E2E 25/25 |
| T1 | Mehrtisch | – | erst nach bestandener Einzeltisch-Abnahme und Freigabe | O (Kern mit Grenze 4 vorhanden) |
| P1 | Musterende | `node tools/change-05.mjs --zusammenfassen` (nach `--fall` und `--hand …`) | alle Kriterien `MUSTERENDE_KRITERIEN_0.5.md` | B (alle bestanden, `tests/results/v05/musterende/ergebnis.json`) |
| W7 | 8-GB-Rechner | Windows-Rechner mit 8 GB RAM: Start, Import 100.000 Hände, Profilabruf, Neustart | flüssig, keine Speicherwarnung | N (nicht durchgeführt; Linux mit Heap-Grenze: Spitzen-RSS 1,45 GB bei 1 Mio.) |
| H1 | PokerTH-Handprotokoll importieren (Desktop) | PokerTH: Einstellungen → Log einschalten, Partie spielen; PAI: Datenverwaltung → Import → „PokerTH-Handprotokoll (*.pdb)“ | Hände regelgeprüft übernommen, Herkunft `pokerth-log`, Gründe für Ablehnungen | B (V5-PT1–4, Rauchtest T22); N unter Windows |
| X1 | Textprotokoll in der Offline-Auswertung | Profil mit eingerahmtem Log-Fenster und Grammatik „PokerTH 1.1“ laden, Aufzeichnung auswerten | „Textprotokoll: … Hände“, übernehmbare Hände, keine Netzanfrage | B (Linux-Build 0.5.1-dev, `tests/desktop/textlog.mjs` 6/6, R7-Ausschnitt 11/11 richtig); N unter Windows |
| R1 | Rückweg | ältere ZIP starten bzw. `git checkout 37ef67a` | Stand 0.4.0 | B |
