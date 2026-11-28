# Anforderungsabweichungen

Stand 28.11.2026. Jede Zeile: ursprüngliche Anforderung → tatsächlicher Umfang. Eingeschränkte Funktionen gelten nicht als umgesetzt.

| Nr. | Ursprüngliche Anforderung | Tatsächlich | Grund | Modul | Zulässige Alternative / Voraussetzung einer Erweiterung |
|---|---|---|---|---|---|
| AW-1 | (Auftrag 2.0 und 4.0) Live-Bildschirmauslesung beliebiger Poker-Clients mit Echtzeitempfehlungen, trainerunabhängig, bis 4 Tische | **abgelehnt**, nicht umgesetzt | technisch nicht auf Trainingssimulationen begrenzbar; entspräche einem Echtzeit-Hilfsprogramm für Echtgeld-Plattformen | 06, 11 | Betriebsart A (offline, abgeschlossene Aufzeichnungen) und B (eigener Trainer über Schnittstelle). Keine Erweiterung vorgesehen. |
| AW-2 | Lokale Bildschirmaufnahme autorisierter Trainingsaufzeichnungen | **nicht implementiert**; Desktop-Hülle verweigert Bildschirmfreigabe | Reihenfolge: zuerst H0a, Desktop-Hülle | 06 | sichtbare Freigabe über `setDisplayMediaRequestHandler`, Aufnahme nur in Datei, Analyse erst nach Abschluss (BETRIEBSARTEN Regel 3) |
| AW-3 | Offline-Bilderkennung unterschiedlicher Trainer | nur eigene Oberfläche (Modul B 0.4.0, Python, synthetische Renderings) | kein zweiter autorisierter Trainer und keine Fremdaufzeichnungen verfügbar | 06 | [OFFEN: kostenloser, autorisierter zweiter Trainer oder Nutzeraufzeichnungen]; Kompatibilität bis dahin **offen** |
| AW-4 | Betriebsart B in der Windows-Anwendung | Browser-App (BroadcastChannel, gleiche Herkunft) funktioniert; Desktop-Hülle noch ohne Trainer-Anbindung | Trainer läuft in eigenem Browser, BroadcastChannel wirkt nur innerhalb derselben Herkunft | 10, 11 | eigenen Trainer (`dist/PokerTrainer_2.3.html`) als zweites Fenster unter `app://pai/` laden. [OFFEN: enthält 2.3.0 die Schnittstelle `pai-bridge`?] |
| AW-5 | Tatsächlich getestete Windows-Ausführung | Windows-Paket gebaut (ZIP, `.exe`), **nicht auf Windows gestartet**; derselbe Code als Linux-Build 11/11 Rauchtests | kein Windows-Rechner in der Arbeitsumgebung | 10, 12 | Nutzerhandlung: FAT-Fälle W1–W6 auf Windows |
| AW-6 | Qualität ≥ 9,0 | ≈ 8,3 (0.4.0); H0a behoben, keine neue Messung | Abschlussmessung erst nach Korrekturen und neuer unberührter Testgruppe | 01, 02, 12 | Fold-Überschätzung, Musterende, dann präregistrierte Messung |
| AW-7 | Profilabruf ≤ 5 ms bei 100.000 Händen; 1-Mio.-Test | offen (11,7 ms gemessen in 0.4.0) | noch nicht bearbeitet | 05 | DB-Leistungstest wiederholen |
| AW-8 | Mehrtisch (2–4 Tische) | nicht begonnen | erst nach Einzel-Tisch-Abnahme und Freigabe | 09 | – |
| AW-9 | Externe Recherche vollständig | erste Auswahl (PokerKit, PHH-Datensatz, Electron-Capture, Tesseract.js); OpenSpiel, TexasSolver, Pluribus, Trainer nicht geprüft | Ressourcen; Priorität H0a | alle | Fortsetzung in 0.5 |
| AW-10 | Eigene Engine-Kennung bei Verhaltensänderung | `ENGINE_VERSION` bleibt `pai-g-0.3.0` trotz H0a-Korrektur | Kennung steht in reproduzierbaren Referenzdaten (L-72) | 01 | Kennung mit neuer Referenzerzeugung für 0.5.0 erhöhen |

## Nachtrag 28.11.2026 (Fortsetzungsauftrag, Auswertung des Windows-Pakets)

| Nr. | Stand |
|---|---|
| AW-2 | **teilweise behoben:** Aufnahme, Import, Kalibrierung, Erkennung und Rekonstruktion in JavaScript im Paket (`app/offline.html`). Echte Bildschirmaufnahme nur unter Windows prüfbar (Dialog zur Quellwahl, FAT M2). Spielernamen werden nicht erkannt (Spieleridentität bleibt bei Bildauswertung offen). |
| AW-3 | offen; Kandidat PokerTH 2.1.11 (AGPL-3.0, Bots, kein Echtgeld) – Installation ist Nutzerentscheidung |
| AW-9 | **behoben** (Recherche in MODULARCHITEKTUR.md); offen nur Lizenzen Zenodo/IRC-Datenbank (Seiten im Sitzungsnetz gesperrt) |
| AW-10 | **behoben:** `pai-g-0.5.0`, Programmversion 0.5.0-dev überall (docs/VERSIONEN.md, Test V5-V1–V3) |
| AW-11 | Paket 0.5.0-dev (db0b86c) enthielt keine Bilderkennung: Modul B ist Python (PIL, scipy) und nicht paketierbar. Jetzt JS-Erkennung im Paket; Python-Modul B bleibt Forschungswerkzeug im Repository. Im Paket fehlen bewusst: `vision/` (Python), `tools/`, `tests/` (außer Demo-Fixture), Entwicklerdoku. |
| AW-12 | Mehrtisch: Kern mit technischer Grenze 4 und Stufe 1 (`src/tables/manager.js`); in der Oberfläche nicht verwendet, bis die Einzeltisch-Abnahme bestanden und Stufe 2 freigegeben ist |
