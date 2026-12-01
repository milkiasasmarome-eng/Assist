# Befundliste 0.6.0 (Ausgang: unabhängige Bestandsklärung 0.5.1-dev)

Ausgangsstand 0f87a70 (Paket 1be60a8), gesichert als `Sicherung_PAI_2026-11-29_Bestand-0.5.1`
(`docs/sicherungen/`, Prüfung: 1599/1599 Dateien, 454/454 test6-Blöcke). Status: **offen** · **behoben** (mit Test) ·
**nicht anwendbar** (mit Begründung) · **teilweise**. Ohne Nachweis gilt ein Befund als offen. Desktop-Nachweise: Linux-Build
desselben Codes (Windows nur durch den Nutzer, FAT_0.6).

## Sicherheit (S)

| Nr. | Befund (0.5.1) | Status | Nachweis |
|---|---|---|---|
| S1 | Trainer-HTML im selben Ursprung wie PAI | behoben | eigener Ursprung `trainer://local/`, Sitzung `persist:pai-trainer`; `tests/desktop/security.mjs` SE1–SE9, SE11 (feindlicher Trainer) |
| S2 | Quellprüfung gegen eine Konstante | behoben | Hauptprozess prüft Fenster, Hauptrahmen, Adresse (`desktop/main.cjs`, `pai:trainer-event`); V6-S2, SE10 |
| S3 | `acted`/decisionId ungeprüft | behoben | `src/modes/authority.js` (Form, Kennung ≤ 120), `src/coach/session.js` (Handlungsform); V6-S2, V6-S4 |
| S4 | keine Ratenbegrenzung | behoben | Hauptprozess 20/s (Spitze 40), Entscheidungen 8/s; Coach ≤ 50 Entscheidungen/s; V6-S2, V6-S4, SE14 |
| S5 | Bildschirmfreigabe nur über Frame-URL; iframe | behoben | nur Hauptrahmen der Offline-Seite, Betriebsart A, angemeldete Aufnahme; CSP `frame-ancestors 'none'`, `X-Frame-Options: DENY`; SE6, SE8, SE15 |
| S6 | Demo umgeht Betriebsartenprüfung | behoben | Beispiel nur ohne laufende Aufnahme, gekennzeichnet (`app/main.js`, Aktion `demo`) |
| S7 | Herzschlag „fail open“ | behoben | Hauptprozess: unklarer Aufnahmezustand sperrt B; Browser: Lesefehler ⇒ „Aufnahme läuft“; V6-S1, SE16–SE17 |
| S8 | Namensraum `pokertrainer` fest im Coach | behoben | Namensraum vom Adapter, ohne ihn keine Berechnung (`compute.js`, `view.js`); V6-AD5 |
| S9 | IPC ohne Grenzen, kein Schreibabschnitt-Timeout | behoben | `ipc-api.js` LIMITS (meta 4 MiB, log 64 KiB, Profil 2 MiB, Sicherung 400 MiB, Abschnitt 120 s); V6-S3 |
| S10 | PokerTH synchron im Hauptprozess | behoben | eigener Thread mit 768 MiB / 60 s (`desktop/pokerth-worker.cjs`); Rauchtest T22 |
| S11 | keine CSP auf der Trainerseite; WebRTC | behoben | Trainer-CSP `connect-src 'none'`, WebRTC ohne direkte UDP-Verbindungen; SE4 |
| S12 | keine Einzelinstanz-Sperre | behoben | `app.requestSingleInstanceLock()` je Nutzerdatenordner [OFFEN: zweiter Start unter Windows nur im FAT prüfbar] |
| S13 | Architekturprüfung nur `src/` | behoben | `tools/deps.js` über src/, app/, desktop/ mit Regeln Kern→Adapter, A/B-Seiten |
| S14 | Web-Fassung gleicher Ursprung | nicht anwendbar (Auslieferung) | ausgeliefert wird nur die Desktop-Anwendung; Browser-Fassung als Testbetrieb gekennzeichnet (`BETRIEBSARTEN.md` Regel 10) |

## Blocker (B)

| Nr. | Befund | Status | Nachweis |
|---|---|---|---|
| B1 | Windows-FAT nicht durchgeführt | offen (nur Nutzer) | `docs/FAT_0.6.md` |
| B2 | Lizenzhinweise der gebündelten Dateien | behoben | `desktop/licenses/`, Paketordner `LIZENZEN/`, Build bricht bei fehlendem Text ab |
| B3 | Messwerkzeug liest anders als das Produkt | behoben | `tools/ocr/machbarkeit-log.mjs` nutzt `textlog.js` + Adaptergrammatik + Profilbereich; Diagnose R7 (verbraucht) `tests/results/v06/diagnose-r7-produktlogik.json` |
| B4 | Aufzeichnung > ≈ 650 Bilder, Fehler verschluckt | behoben | `src/capture/rec-store.js` (SQLite je Aufnahme), Recorder ohne stilles Verwerfen; V6-RF1–RF4; 10/30/60 min `tests/results/v06/aufzeichnung-leistung.json` |
| B5 | Trainer-Ursprung (S1, S2, S7) | behoben | siehe S1, S2, S7 |
| B6 | Dubletten über Quellen, Ich-Kennung | behoben | `src/memory/dedup.js` (R1–R4, Prüfliste), `hero` nicht in der Population; V6-IN1–IN3 |

## Daten, Ressourcen, Architektur, Doku (D, R, A, Q, L)

| Nr. | Befund | Status | Nachweis |
|---|---|---|---|
| D1 | `validateHand` nimmt Unentscheidbares an | behoben | dreiwertig; Gedächtnis weist `undecidable` getrennt aus; V6-HV1–HV3 |
| D2 | Spielerschlüssel kollisionsanfällig | behoben | `src/data/identity.js`; Altdaten-Bericht in Migration 3→4; V6-AD4, V6-IN5 |
| D3 | Zeit: relative Aufnahmezeit/Index als `ts` | behoben | `source.time.kind`, keine zeitabhängige Auswertung ohne absoluten Zeitpunkt (`profile.js`); V6-IN4 |
| D4 | keine Kennzeichnung beobachtet/abgeleitet | teilweise | Textprotokoll-Hände tragen `source.fields`; übrige Quellen ohne Feldkennzeichnung (dort alle Felder beobachtet) |
| D5 | Sicherung vor Migration nur als Download | behoben | Desktop: Dateikopie über `snapshot` im Hauptprozess (`app/main.js` onBeforeMigration); V4-M1–M3 unverändert grün |
| R1 | Offline-Import ohne Größenprüfung | behoben | Altformat ≤ 400 MB vor dem Lesen; Bild-/Videoimport Bild für Bild in SQLite (Desktop) bzw. ≤ 300 MB (Browser) |
| R2 | JSONL 512 MiB, gzip unbegrenzt | behoben | 400 MB, gzip-Entpackgröße begrenzt; V6-S5 |
| R3 | Sicherungs-Importe ohne Grenze | behoben | 400 MB vor `JSON.parse` (`app/main.js` readFile), IPC-Sicherung 400 MiB |
| R4 | PokerTH-Grenze nicht im Handler; Temp-Datei | behoben | Handler 64 MB, Zeilengrenzen, Thread-Grenzen, Bereinigung beim Start |
| A1 | Bilderkennung baut PokerTH-Zeilen nach | behoben | `src/data/build-hand.js`; `textlog.js` ohne Adapterimport; V6-AD1 |
| A2 | Trainerspezifische Vorgaben im Kern | behoben | Grammatik `src/data/adapters/pokerth-textlog.js`, keine Vorgaben; V6-AD2, V6-AD5 |
| A3 | Coach importiert Adapter statisch | behoben | Adapterverzeichnis `registry.js`; Entfernungsnachweis `tests/results/v06/adapter-entfernung.json` |
| Q1 | QUALITAET.md veraltete Werte | offen bis AP10 | |
| Q2 | Noten ohne Pflichtkriterien | offen bis AP10 | |
| L1 | LIZENZEN.md fehlerhaft | behoben | neu nach Laufzeit/Build/Test getrennt |

## Unabhängige Vorprüfung vor R8 (Prüfagent, Stand 7ae46e2; Befunde V-…)

| Nr. | Befund | Status | Nachweis |
|---|---|---|---|
| V-H1 | Zeitgrenze des Schreibabschnitts hob die Atomarität auf | behoben | Leerlaufgrenze, danach Schreibaufrufe abgewiesen bis Abschluss (`ipc-server.js`); V6-S6 |
| V-H2 | Migration 3→4 baute keinen Dublettenindex; `verify` prüfte ihn nicht | behoben | Migration schreibt Index je Hand; `verify` prüft ihn (erste 2.000 Hände, dann ≈ 2 %); V6-IN5 mit Datensätzen in 0.5.1-Form |
| V-H3 | neue Spielerkennung ohne Umschlüsselung des Bestands | behoben | Migration stellt namensbasierte Quellen um (Bericht `renamedKeys`); erneuter Import ⇒ Dubletten statt Konflikte (Herkunftsangaben `time`/`fields` zählen nicht als Inhalt); V6-IN5 |
| V-H4 | Entfernungsnachweis lief auf veränderlichem Arbeitsbaum | behoben | Kopie per `git archive HEAD`, Commit und Tree im Bericht |
| V-M1 | R1 trotz abweichender Partie-Koordinaten | behoben | `dedup.js`; V6-IN6 |
| V-M2 | Koordinate ohne Sitzung (Spielnummern je Datei neu) | offen (bewusst konservativ) | Folge höchstens Prüfliste (R2) statt Zusammenführung; verpasste Dublette bei abweichend gelesenem Stack möglich – Grenze dokumentiert |
| V-M3 | relative `ts` mischt Aufnahmen | behoben | Ordnungsschlüssel = Aufnahmebeginn + Abstand (`textlog.js`, `offline.js`), Zeitart bleibt relativ |
| V-M4 | Prüfliste: Löschung, Sicherung, stilles Verwerfen | behoben | Löschung entfernt Einträge, Sicherung enthält die Liste, Überlauf gezählt (`reviewDropped`) |
| V-M5 | Ereignisflut vor der Ratenprüfung serialisiert | behoben | Rate vor Serialisierung (`authority.js`), Grobgrenze 60/s im Trainer-Preload |
| V-M6 | Einzelinstanz: zweite Instanz lief weiter | behoben | `app.exit(0)`, `whenReady` bricht ab [OFFEN: Windows im FAT W3] |
| V-M7 | Werkzeug ≠ Produkt (Bildfilter, Partie, Einfrieren, Cache, Exit) | behoben | `FRAMES_DUMP`-Filter, genau eine Partie, Baumprüfung inkl. tools/tests/desktop, Cache gelöscht, Exit-Status (`r8-auswertung.sh`) |
| V-M8 | Platzzuordnung über Partien | behoben | `textlog-run.js` setzt sie je Partie zurück |
| V-G1 | Freigabe bleibt offen, wenn die Aufzeichnungsdatei scheitert | behoben | Datei vor der Freigabe öffnen (`recorder.js`) |
| V-G2 | Entfernen bei offenem Leser; Fehler unbeachtet | behoben | Leser schließen, Ergebnis gemeldet, übersprungene Bilder gezählt |
| V-G3 | Wiederherstellung ignorierte `undecidable` | behoben | Abbruch mit Grund (`memory.js`) |
| V-G4 | Pseudonymisierung verwarf Eingangsweg/Zeitart | behoben | V6-IN6 |
| V-G5 | `to-memory.js` mit Rohnamen als Kennung | behoben | `playerIdFor` |
| V-G6 | bei Dubletten gewinnt die zuerst gespeicherte Fassung | offen (dokumentiert) | keine Doppelzählung; welche Fassung bleibt, ist Reihenfolge |
| V-G7 | Seiteneffekt-Importe in `deps.js`; PokerTH-Zeitwerte als Vorgabe | behoben | Regex erweitert; Zeitfenster nur aus der Grammatik |
| V-G8 | Desktop-Ergebnisse nicht als Datei | behoben | `tests/results/v06/desktop-*.json` |
| V-G9 | Regression deckte den Live-Pfad nicht ab | behoben | `tools/regression-live.mjs`: 0.5.1 und 0.6.0 je Entscheidung bitgleich (40 Entscheidungen mit Gegnerprofilen) |

## R8 (unabhängige Offline-Prüfung, Ergebnis `VISION_KRITERIEN_POKERTH_R8.md`)

| Nr. | Befund | Status | Nachweis |
|---|---|---|---|
| R8-1 | Blindstufe bei All-in-Small-Blind falsch übernommen ⇒ 1 von 47 Händen doppelt gezählt (R8-DUP, X7) | behoben, **nicht unabhängig bestätigt** | Korrektur 223d24e (L-100), Test V6-IN7, Diagnose an R8 46/46 |

## Erster Lauf mit echter Bildschirmquelle, Vorbereitung des Windows-Tests (30.11.2026, Befunde W-…)

Die Aufnahme über die Oberfläche (Bildschirmfreigabe → Quellwahl → PNG → Aufzeichnungsdatei) war bis dahin nie durchgehend gelaufen:
Die Desktop-Tests liefen ohne Bildschirm, die Aufzeichnungsmessungen direkt gegen die Datei. Neu: `tests/desktop/capture.mjs` (Linux mit
virtuellem Bildschirm; unter Windows im Selbsttest). Die unabhängige Windows-Prüfung des Produktcodes brach am Nutzungslimit ab: nur der
Blickwinkel Dateisystem wurde fertig, Electron/Chromium und Nutzerdaten nicht, eine Gegenprüfung fand nicht statt [OFFEN].

| Nr. | Befund | Schwere | Status | Nachweis |
|---|---|---|---|---|
| W-1 | Aufnahme startete nicht („Invalid capture constraints“): gemeinsame Quellenabfrage lieferte zeitweise keine Quelle; Ablehnung mit `callback({})` statt `null` (Fehler und zweiter Rückruf im Hauptprozess); nach Abbruch blieb eine leere Aufzeichnung in der Liste; Reihenfolge der Quellen zufällig, bei vielen Fenstern konnte der Bildschirm fehlen | hoch | behoben (Linux) | getrennte Abfragen, Bildschirme zuerst, eigene Fenster nicht angeboten, Rückruf genau einmal, leere Datei verworfen, deutsche Meldung; capture C1–C3, V6-RF5 |
| W-2 | Bei verborgenem Fenster drosselt Chromium die Zeitgeber: 533 statt 800 Bilder in 400 s bei 2 Bildern/s (kurz gemessen 20 statt 48 bei 4/s), ohne Hinweis; unter Windows gilt ein vollständig verdecktes Fenster voraussichtlich ebenfalls als verborgen (Trainer im Vordergrund) | hoch | behoben, unter Windows bestätigt | `backgroundThrottling: false`; Linux 801 von 800; Windows 720 von 720 in 6 min hinter dem maximierten Trainer (Langlauf L1) |
| W-3 | Quellwahl als Reihe von bis zu neun Schaltflächen | mittel | erledigt | unter Windows als Liste, vom Nutzer angesehen (01.12.2026); Beschriftung „Gesamter Bildschirm“ nachgebessert |
| W-4 | Datenordner liegt fest auf dem Systemlaufwerk; unter 2 GiB frei endet jede Aufnahme sofort (Reserve). Rechner des Nutzers: C: 3,2 GB frei | mittel | behoben, unter Windows bestätigt (Verweis als Datei gesetzt; Menüpunkt von Hand offen) | Menü Hilfe → „Datenordner wählen …“: Verweis im Standardordner, wirkt nach Neustart, keine stille Verschiebung, fehlender Ordner ⇒ Meldung und Ende statt leerem Bestand; `tests/desktop/datafolder.mjs` DF1–DF7 |
| W-5 | Umbenennen/Löschen direkt nach dem Schreiben ohne Wiederholung (kurze Sperre durch Schutzprogramme unter Windows) | gering | behoben (nicht unter Windows ausgelöst) | `fs-retry.js`, V6-S7; Nebendateien vor der Hauptdatei gelöscht |
| W-6 | Aufnahme endete nach 3600 Bildern (30 min bei 2 Bildern/s, 15 min bei 4) statt nach 20.000 Bildern/4 h wie dokumentiert; gefunden im 60-min-Lauf unter Windows (Schreiben endete nach 30 min) | hoch | behoben (Unit), **60-min-Lauf steht aus** | Vorgabe = `MAX_FRAMES`; V6-RF6. Die 10/30/60-min-Messungen aus AP5 liefen direkt gegen die Datei und trafen die Grenze der Oberfläche nicht |
