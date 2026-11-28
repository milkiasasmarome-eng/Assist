# Final Acceptance Test 0.5.0 (Vorbereitung, Einzel-Tisch)

Stand 28.11.2026. Status: **B** bestanden (in dieser Umgebung ausgeführt), **N** nicht durchführbar hier, **O** offen (Funktion fehlt).

| Nr. | Bereich | Handlung | Erwartet | Status |
|---|---|---|---|---|
| W1 | Programmstart | ZIP `Poker-Trainingsanalyse-win32-x64.zip` entpacken, `Poker-Trainingsanalyse.exe` doppelklicken (SmartScreen: „Weitere Informationen → Trotzdem ausführen“, keine Signatur) | Fenster „Poker-Trainingsanalyse“ mit deutscher Oberfläche, ohne Browser | N (Linux-Build: B, T1/T4) |
| W2 | Offline | WLAN/LAN trennen, Programm starten, Coach-Demo laden (Einstellungen → Diagnose) | volle Funktion; keine Fehlermeldung | N (Linux: T5/T6 B) |
| W3 | Nutzerdaten getrennt | Hilfe → „Datenordner“ | öffnet `%APPDATA%\Poker-Trainingsanalyse`, nicht den Programmordner | N (Linux: T9 B) |
| W4 | Neustart | Gegnerdaten importieren, Programm schließen, neu starten | Gegnerprofile vorhanden | N (Linux: T8 B) |
| W5 | Sicherung/Wiederherstellung | Sicherung exportieren, Datenbank löschen, Sicherung importieren | gleiche Profile wie vorher | N |
| W6 | Barrierefreiheit | Bedienung nur mit Tastatur; Windows-Sprachausgabe (Narrator) | alle Bereiche erreichbar und vorgelesen | N |
| S1 | Strategie H0a | `node --test tests/unit/v05-sampling.test.js` | 7/7, protokollierte Lage entschieden | B |
| S2 | Regressionen | `npm run check` | 0 fehlgeschlagen | B (297/298, 1 übersprungen) |
| M1 | Betriebsart B in der Desktop-Hülle | eigenen Trainer im Programm öffnen | Coach erhält Entscheidungen | O (AW-4) |
| M2 | Bildschirmaufnahme | Aufnahme starten/pausieren/beenden | sichtbare Anzeige, Datei nur nach Aktivierung | O (AW-2) |
| M3 | Zweiter Trainer offline | Aufzeichnung eines fremden Trainers auswerten | Erkennungsquote nach vorab festgelegten Grenzen | O (AW-3) |
| R1 | Rückweg | `git checkout 37ef67a` | Stand 0.4.0 | B (Commit vorhanden) |
