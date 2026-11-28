# Anforderungsabweichungen (aktueller Stand)

Stand 28.11.2026, 0.5.0-dev. Eine Zeile je Abweichung, **aktueller** Stand (frühere Fassungen: Git-Verlauf und `PROJEKTSTAND.md`).
Eingeschränkte Funktionen gelten nicht als umgesetzt.

| Nr. | Anforderung | Stand | Grund / Nachweis | Modul | Nächster Schritt / Voraussetzung |
|---|---|---|---|---|---|
| AW-1 | (Aufträge 2.0/4.0) Live-Bildschirmauslesung beliebiger Clients mit Echtzeitempfehlungen | **abgelehnt** | nicht auf Trainingssimulationen begrenzbar; Echtzeit-Hilfsprogramm für Echtgeld-Plattformen | 06, 11 | keine Erweiterung vorgesehen |
| AW-2 | Lokale Aufnahme und Offline-Auswertung autorisierter Trainer | **umgesetzt, auf Windows ungeprüft** | `app/offline.html`: Aufnahme (Quellwahl-Dialog), Import Bild/Video, grafischer Kalibrierungsassistent, Karten/Zahlen/Namen, Rekonstruktion; synthetisch V1–V9 und N1–N6 erfüllt | 06, 07 | FAT A2 unter Windows |
| AW-3 | Nachweis an einem unabhängigen Trainer | **teilweise** | PokerTH 1.1.2, vorab festgelegte Kriterien: Karten 1,000 (R4, R5, R6); Stacks 1,000 Genauigkeit (Abdeckung R6 0,62); Namen, Aktionen, Handrekonstruktion und Übernahme in R5/R6 **nicht bestanden** (R6: Rekonstruktion 2/33, 3 falsch-vollständig, 0 falsche Übernahmen) | 06, 07 | neuer Ansatz für Handgrenzen/Bildrate, dann neue Aufnahme mit neuen Kriterien |
| AW-4 | Betriebsart B in der Windows-Anwendung | **umgesetzt** | Menü „Eigenen PokerTrainer öffnen“, Trainer unter `app://pai/trainer/`; Desktop-Test 5/5 mit Build 2.1 (db0e80f). PokerTrainer 2.3.0 enthält die Schnittstelle **nicht** | 10, 11 | Schnittstelle nach 2.3 portieren (PokerTrainer-Repository, eigener Auftrag) |
| AW-5 | Getestete Windows-Ausführung | **offen** | kein Windows-Rechner; Linux-Build desselben Codes getestet (ersetzt keinen Windows-Test) | 10, 12 | FAT W1–W6 durch den Nutzer |
| AW-6 | Qualität ≥ 9,0; strategischer Mehrwert gegenüber 0.2.0 | **offen** | Fold-Überschätzung diagnostiziert (Basismodell), Kandidat `pai-050` bestand dev03/val04; Abschlusstest test6 (376 Tische je Variante) läuft | 01–03 | Auswertung test6 nach Plan `KALIBRIERUNG_0.5.md` |
| AW-7 | Profilabruf ≤ 5 ms (100k), Test mit 1 Mio. Händen | **erfüllt** | 100k Median 1,66 ms; 1 Mio. Median 2,07 ms / P95 11,9 ms (mit begrenztem Zwischenspeicher 1,94 / 8,0 ms), Stichprobe 0 Abweichungen | 05 | – |
| AW-8 | Mehrtisch 2–4 Tische | **gesperrt** | Kern mit Grenze 4 und Stufe 1 (`src/tables/manager.js`); Erweiterung erst nach Einzeltisch-FAT und Freigabe | 09 | Freigabe |
| AW-9 | Externe Recherche | **erfüllt** | MODULARCHITEKTUR.md (Lizenzen geprüft); offen nur Zenodo-/IRC-Datenlizenzen | alle | – |
| AW-10 | Einheitliche Versionen | **erfüllt** | `VERSIONEN.md`, Test V5-V1–V3 | alle | – |
| AW-11 | Bilderkennung im ausgelieferten Paket | **erfüllt** | JS-Module im Paket, Paketprüfung im Build; Python-Modul B bleibt Forschungswerkzeug | 06, 10 | – |
| AW-12 | Spielhandlungen aus Bildern | **teilweise** | Aktionswörter kalibrierbar (Assistent, Zeichen- und Wortvorlagen), Tatsachen/Ableitungen getrennt, synthetische Kette 25/25 (V5-E2E). Am echten Trainer (R6): Präzision 0,82, Abdeckung 0,13 ⇒ nicht einsatzreif; Übernahme lehnt korrekt ab | 07, 04 | Handgrenzen über Marken, höhere Bildrate |
| AW-13 | Gegnerprofile aus Bildauswertung | **teilweise** | synthetisch Ende-zu-Ende nachgewiesen (Aufnahme → Erkennung → Rekonstruktion → Prüfung → SQLite → Profil, Neustart ohne Duplikate, VPIP/PFR gleich Referenz); am echten Trainer Namen-Abdeckung 0,13, keine übernommene Hand | 04, 07 | wie AW-12 |
| AW-14 | Desktop-Datenbank SQLite | **umgesetzt, auf Windows ungeprüft** | SQLite im Hauptprozess, schmale IPC-Brücke mit Methodenliste; Übernahme aus IndexedDB mit Sicherung, IndexedDB bleibt Rückweg; Rauchtest 23/23, SIGKILL 10/10; Spitzen-RSS 1 Mio. 1,45 GB (vorher 5,1 GB) – `DATENBANK_BERICHT_0.5.md` | 05, 10 | 8-GB-Rechner und Windows real prüfen |
| AW-15 | Erkennung des Musterendes (veraltete Schlussfolgerungen) | **umgesetzt** | e-CUSUM-Überwachung Standard; vorab festgelegte Kriterien alle bestanden: Musterende in 15/16 statt 0/16 Läufen erkannt, Fehlalarm 0,12 % (Schranke 2,5 %), Verzögerung 33 statt 121–510 Fälle (`MUSTERENDE_KRITERIEN_0.5.md`). Musterbeginn-Option bestanden, aber optional | 03, 04 | Beginn-Option erst nach Strategieprüfung; Wiederkehr eines Musters nach „verändert“ nicht erkannt |
