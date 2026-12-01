# Projektstand

Stand 28.11.2026, Version 0.4.0 (Entwicklungsfassung `0.4.0-dev` auf Zweig `entwicklung/0.4.0`, **nicht freigegeben**). Gesicherte
Referenzen auf GitHub: `referenz/v0.1.0` (1b0c4da), `referenz/v0.2.0` (8f64825), `referenz/v0.3.0` und `referenz/v0.3.1-kandidat`
(9ba0f89); `main` enthält 0.1.0.

## Auftrag und Rahmen

- Master-Prompt 2.0 („RTA“) in diesem Umfang abgelehnt: keine allgemeine Live-Bildschirmauslesung fremder Clients, keine
  Echtzeit-Empfehlungen für fremde Plattformen. Umgesetzt wird „Adaptive Poker Intelligence“ (Module A–K) für die eigene
  Trainingsumgebung (AGENTS.md).
- **Entwicklungsauftrag 0.4.0** (28.11.2026): Rückschritt von 0.3.0 aufklären, Strategie auf 0.2.0-Basis neu aufbauen, validierter
  Rückfall ohne ML, neue unabhängige Testgruppe, Nichtunterlegenheit gegenüber 0.2.0, fünf Prüfagenten, Zwischenziel ≥ 9,0.

## Arbeitspakete 0.4.0

| AP | Ergebnis | Beleg |
|---|---|---|
| 1 Sicherung | Referenzzweige 0.1.0–0.3.1, Manifest mit 162 Dateien, Reproduktion 20/20 Hand für Hand | `docs/REFERENZEN_0.4.md`, `tests/results/v04/repro.json` |
| 2 Ursachen | Re-Raise-Modell −53,2 (auch in 0.3.0: Entfernen +31,8), exakte Gleichstände −25,9, zusammen −63,9; Passivität | `docs/STRATEGIE_ANALYSE_0.4.md` |
| 3 Wiederaufbau | Strategie 0.2.0 + Relevanz-Sicht + gezielte Muster, Regel `v2`, `ensemble-v8@0.2`; übrige Komponenten nach Regeln nicht übernommen | `docs/STRATEGIE_WIEDERAUFBAU_0.4.md` |
| 4 Rückfall ohne ML | `pai-040-noml`, tatsächlich verwendet (V4-N1/N2); test5 +49,4 gegen Referenz-Bot | `src/strategy/config.js` |
| 5 ML | Vergleich auf `fresh04`, Prognose vs. Nutzen getrennt, NN ohne Vorteil, Kompatibilitätsprüfung | `docs/ML_BERICHT_0.4.md` |
| 6 Regeln | `ctx` und Rollen auf val04 nicht belegt; `v2` bleibt; Beleglage der Muster | Wiederaufbau, Gedächtnisbericht |
| 7 Gedächtnis | 13/13 Szenarien, Teststärkestudie 350 Läufe (P1–P7) | `docs/GEDAECHTNIS_BERICHT_0.4.md` |
| 8 Modul B | 37/37 auf neuen Splits | `tests/results/vision/REPORT.md` |
| 9 Datenbank | Speicherformat 3, 9 Korrekturen, 33/33 Abbruchversuche, 30.000/100.000 (1 Mio. offen) | `docs/DATENBANK_BERICHT_0.4.md` |
| 10/11 Testgruppe und Abschlusstest | `test5` getrennt erzeugt; präregistriert; H1, H1L, H2 belegt, **H0a nicht bestanden** | `docs/STRATEGIE_VALIDIERUNG_0.4.md`, `docs/STRATEGIE_BERICHT_0.4.md` |
| 12 System C | Spezifikation, Format, exakt prüfbare Fälle, Prototyp | `docs/SYSTEM_C_SPEZIFIKATION.md` |
| 13 PokerTrainer | Integration 15/15 und Kompatibilität 14 + 4 n. a. mit Commit `db0e80f`; CI auf festen Commit | `docs/INTEGRATION_BERICHT_0.4.md` |
| 14 Oberfläche, Doku | Transparenz der verwendeten Konfiguration, Moduldoku A–K mit 10 Pflichtpunkten | `docs/module/` |
| 15 Prüfungen | Prüfberichte A–E, alle bestätigten Befunde mit Regressionstest behoben (V4-A*, B*, C*, D-*, E*) | Lernprotokoll L-58–L-72 |

## Wichtige Entscheidungen

- Strategie nach vorab festgelegten Übernahmeregeln (dev03 → val04); Regel 3 (ML-Modell) mit ausdrücklich gekennzeichneter Auslegung
  (primäres Prognosemaß Log Loss); Abweichung von `promote` und der Praxisschwelle des Moduls F dokumentiert.
- Testplan auf 100 Tische für H1 erhöht (gemessene Streuung, Prüfbericht A); H1L über Besetzungen als Pflichtbedingung.
- Abschlusstest in einem eingefrorenen Arbeitsbaum in Tischblöcken; Prüfungen vor dem Start abgeschlossen (L-54).

## Offene Punkte

Siehe [SPAETER.md](SPAETER.md): Fehler der Stichprobenziehung (H0a), Fold-Überschätzung in der Engine, Musterende, 1 Mio. Hände mit
Format 3, Hör- und Screenreader-Test, Release und Pages.

## Zwingend vom Nutzer

1. Abnahmetest nach [ABNAHMETEST.md](ABNAHMETEST.md) (Hör- und Screenreader-Test, Kontrast, N2–N10 im eigenen Browser) und
   Freigabeentscheidung. Empfehlung: **keine Freigabe von 0.4.0**, solange H0a nicht bestanden ist; nach Korrektur neuer Abschlusstest
   auf einer neuen, unberührten Gruppe.
2. Nach einer Freigabe: PokerTrainer-Pull-Request #1 (Zweig `pai-schnittstelle-2.1`; Portierung auf 2.3.0 siehe Integrationsbericht)
   übernehmen; Tag setzen; Settings → Pages → Source „GitHub Actions“.

---

## Nachtrag 28.11.2026 – Auftrag 5.0 (Arbeit an 0.5.0, nicht freigegeben)

**Rahmen:** Auftrag 5.0 übernommen mit zwei Betriebsarten ([BETRIEBSARTEN.md](BETRIEBSARTEN.md)): A Offline-Analyse abgeschlossener
Aufzeichnungen und Handverläufe (trainerunabhängig), B Echtzeit nur über die Schnittstelle des eigenen Trainers. Live-Auslesung fremder
Clients mit Empfehlungen (Aufträge 2.0/4.0) bleibt abgelehnt ([ANFORDERUNGSABWEICHUNGEN.md](ANFORDERUNGSABWEICHUNGEN.md), AW-1).
Modulzuordnung 01–12 ↔ A–K: [MODULARCHITEKTUR.md](MODULARCHITEKTUR.md). Pages-Workflow entfernt (keine Veröffentlichung).

**Erledigt (aus ausgeführten Tests):**
- H0a reproduziert (test5 nur gelesen/nachgerechnet, Tisch 79, Hand 26): in der Grenzvariante `lo` drei Gegner nur mit Ass-Händen bei
  zwei verbleibenden Assen – gemeinsam unmöglich. Korrektur: SIR-Rückfall, minimale gemeldete Lockerung, `SamplingError` (L-73).
  V5-S1–S7 bestanden; Tisch 70 Hand für Hand identisch, Tisch 79 erste Abweichung genau Hand 26 (0 statt 2 ungültige Entscheidungen);
  Referenzdaten bitgleich (948); `npm run check` 297 bestanden, 1 übersprungen (scikit-learn fehlt), 0 fehlgeschlagen.
- Windows-Desktop-Hülle (Electron 45.2.3, `desktop/main.cjs`, `npm run build:windows`): portabler Ordner mit
  `Poker-Trainingsanalyse.exe` und ZIP gebaut (lokal `dist/desktop/`, nicht im Repository). Offline-Sperre, Sandbox, Daten im
  Nutzerprofil. Rauchtest am Linux-Build desselben Codes 11/11 (`npm run test:desktop`). **Auf Windows nicht gestartet.**
- Erste externe Recherche (Electron, PokerKit, PHH-Datensatz, Bildschirmaufnahme, Tesseract.js) – Tabelle in MODULARCHITEKTUR.md.

**Sicherung:** Referenzzweige `referenz/v0.1.0` … `referenz/v0.3.1-kandidat` und `entwicklung/0.4.0` @ 37ef67a unverändert auf GitHub;
zusätzlich Git-Bündel aller Zweige `Sicherung_Assist_2026-11-28_alle-Zweige.bundle` (nur im Sitzungs-Container, flüchtig).
Wiederherstellung: `git checkout 37ef67a` bzw. `git clone <bündel>`.

**Nächster konkreter Schritt:** Fold-Überschätzung (ML-Bericht 0.4.0 §12) auf `dev03`/`val04` diagnostizieren; danach Modul 06
(sichtbare Aufnahme in Datei, Analyse erst nach Abschluss) und Anbindung von Betriebsart B in der Desktop-Hülle.

**Zwingend vom Nutzer:**
1. Windows-Test der ZIP (FAT W1–W6 in [FAT_0.5.md](FAT_0.5.md)).
2. Zweiter, unabhängiger autorisierter Trainer oder eigene Aufzeichnungen davon für Modul 06 (sonst bleibt Kompatibilität offen).
3. Angabe, ob PokerTrainer 2.3.0 die Schnittstelle `pai-bridge` enthält (sonst Portierung von PR #1 nötig).

---

## Nachtrag 28.11.2026 (2) – Fortsetzungsauftrag: Auswertung des Windows-Pakets

**Befund der Paketprüfung bestätigt:** Das Paket aus db0b86c enthielt keine Bilderkennung (Modul B ist Python, nicht paketierbar), die
Versionen waren uneinheitlich (Paket 0.5.0-dev, Kern 0.4.0-dev, Engine pai-g-0.3.0). Beides behoben (L-77, AW-10, AW-11).

**Erledigt (aus ausgeführten Tests):**
- Versionen: 0.5.0-dev überall, Engine `pai-g-0.5.0`, Konfiguration als `pai-040@pai-g-0.5.0` (docs/VERSIONEN.md, V5-V1–V3); Referenzdaten
  weiterhin bitgleich (948).
- Stichprobe (H0a): unabhängige Referenz mit exakter Enumeration und eval7 (`tests/reference/sir_check.py`): Totalvariation ≤ 0,007,
  Equity innerhalb 4 SE, Negativkontrolle (ungewichtete Sequenz, TV 0,168) erkannt. Bestehende Python-Referenzen und F8 (scikit-learn)
  bestanden.
- Modul 06 in JavaScript im Paket: sichtbare Aufnahme, Import (Aufzeichnung, Bilder, Video), Layoutprofile mit Kalibrierung,
  Erkennung mit Unsicherheit, zeitliche Rekonstruktion. Synthetisch (2 Stile, 1,25-fache Skalierung) V1–V9 erfüllt – erst im dritten
  Lauf; die beiden Fehlschläge sind dokumentiert (VISION_KRITERIEN_0.5.md, L-74, L-75). Unabhängiger Trainer: **offen**.
- Modul 11 durchgesetzt: sicherer Standard, B nur aus der Trainer-Schnittstelle und nicht während einer Aufnahme, A nur für
  abgeschlossene geprüfte Aufzeichnungen; verbotene Abhängigkeiten 06↔G/H in der CI-Prüfung; Bildschirmfreigabe nur für die Offline-Seite.
- Modul 09: Kern mit technischer Grenze 4, Stufe 1 freigegeben, Isolation je Tisch (nicht in der Oberfläche).
- Datenbank: 100.000 Hände ohne Last – Profilabruf Median 1,66 ms, P95 3,14 ms (Kriterium ≤ 5 ms **bestanden**; 0.4.0 unter Last
  11,7 ms), vollständige Prüfung ok. Vergleich mit echtem IndexedDB (100k): Profilabruf 1,6/2,7/9 ms gegenüber SQLite 1,5/2,4/10 ms;
  Speicher 450 gegenüber 80 MB, Handverlauf 175 gegenüber 17 ms; Profile gleich innerhalb 8·10⁻¹⁵ (L-76).
- ML: Algorithmen, Gewichte und validierte Modelle getrennt (ML_PRUEFUNG_0.5.md); produktiv unverändert Ensemble 0.2 + Rückfall.
- Recherche abgeschlossen (MODULARCHITEKTUR.md): keine externe Engine zur Laufzeit; AGPL-Solver ausgeschlossen; PokerKit als
  Testreferenz, PokerTH als Kandidat für den zweiten Trainer.
- Windows-Paket aus 4729637: `BUILD.json`, `SHA256SUMS.txt` (80 Dateien), ZIP-SHA-256, Lizenzübersicht, Anleitung; Build bricht bei
  unvollständigem Paket ab. Unabhängig geprüft: ZIP- und asar-Integrität, alle neuen Module und 13 Modellgewichte enthalten.
  Tests: `npm run check` 317/317, E2E 61/61, a11y 0 Verstöße, Desktop-Rauchtest 15/15 (Linux-Build desselben Codes).

**Nicht getestet / offen:** Start auf Windows (W1–W6), echte Bildschirmaufnahme mit Quellwahl-Dialog, unabhängiger Trainer (AW-3),
Betriebsart B in der Desktop-Anwendung (AW-4), Fold-Überschätzung, Musterende, strategische Abschlussmessung auf neuer Testgruppe.
- **Langzeittest 1.000.000 Hände (offen seit 0.3.0): bestanden.** SQLite, 4 Kerne Xeon 2,1 GHz, 16 GB, Last ≈ 1,2, Code fb236e3:
  Import 2.350 s (2.413 CPU-s), Datenbank 681 MB, Profilabruf Median 2,07 ms / P95 11,9 ms (500 Abrufe), Handverlauf Median 64,5 ms,
  Stichprobenprüfung 240/4.800 Spieler (300.000 Hände neu berechnet) 0 Abweichungen, Integrität ok, JSON-Lines-Rundreise ok.
  Spitzen-RSS 5,1 GB (Import) – für Rechner mit 8 GB knapp; Senkung steht in SPAETER. Rohdaten: `tests/results/v05/db/scale-1m.json`.

**Windows-Paket:** `dist/desktop/Poker-Trainingsanalyse-win32-x64.zip` (lokal, nicht im Repository), Build-Commit 4729637,
SHA-256 `8cae9e1dcbd65c4ccc573f29943154c5e91bde738fc8f4512a43c7382e3fbd80`.

**Nächster konkreter Schritt:** Windows-FAT W1–W6 und A2 durch den Nutzer; parallel Fold-Überschätzung auf `dev03`/`val04`.

---

## Nachtrag 28.11.2026 (3) – SQLite in der Desktop-Anwendung, Übernahme aus IndexedDB, Ressourcen bei 8 GB

**Erledigt (aus ausgeführten Tests; Einzelheiten [DATENBANK_BERICHT_0.5.md](DATENBANK_BERICHT_0.5.md)):**
- Desktop: Gegnergedächtnis im vorhandenen `SqliteBackend` im Hauptprozess, Datei `userData/pai-gedaechtnis.sqlite`; Renderer über
  `IpcProxyBackend` und `desktop/preload.cjs` (nur `db.call`, Methodenliste mit Argumentprüfung, im Hauptprozess erneut geprüft);
  Sandbox und contextIsolation an; Browser unverändert IndexedDB (Auswahl an einer Stelle, `openMemory`).
- Übernahme einer vorhandenen IndexedDB beim ersten Start: Sicherung (Datei in userData, geprüft), verify beider Seiten, Vergleich
  (Ganzzahlen exakt, Gleitkomma 1e-9), Kennzeichen erst bei vollem Erfolg; sonst weiter IndexedDB mit Meldung. Echte SIGKILL-Abbrüche
  in 10 Stufen (V5-D7) und im gebauten Programm (T21): Wiederholung jeweils vollständig und gleich der Referenz.
- Spitzen-RSS beim 1-Mio.-Import: Ursache unbegrenzter Profil-Zwischenspeicher (plus V8-Heap-Grenze); behoben (LRU 1.000 Profile),
  Ergebnisse gleich (Prüfsummen 100k/200k). 1 Mio. Hände mit Heap-Grenze 2 GB: Spitzen-RSS 1,45 GB statt 5,1 GB, alle Prüfungen ok,
  Profilabruf Median 1,94 ms / P95 8,0 ms. Rohdaten `tests/results/v05/db/ressourcen-8gb.json`.
- Tests: `npm run check` 326/326, E2E 61/61, Desktop-Rauchtest 23/23 (Linux-Build 07b8d2a).

**Nicht geprüft / offen:** Windows (W1–W6) einschließlich Übernahme; echter 8-GB-Rechner; Übernahme sehr großer IndexedDB-Bestände in der
Desktop-Anwendung; 1 Mio. Hände nach der Änderung ohne Heap-Grenze.

**Nächster konkreter Schritt:** unverändert Windows-FAT W1–W6 und A2 durch den Nutzer (jetzt mit SQLite und Übernahme).

---

## Nachtrag 28.11.2026 (3) – Fortsetzungsauftrag nach statischer Paketprüfung

**Erledigt (aus ausgeführten Tests):**
- **Betriebsart B in der Desktop-Anwendung:** eigener Trainer (Build mit `pai-events-v1`, z. B. 2.1 db0e80f) unter `app://pai/trainer/`;
  5/5. PokerTrainer 2.3.0 enthält die Schnittstelle nicht (geprüft am Repository). Integrationstest Trainer↔PAI 15/15.
- **Modul 06/07:** grafischer Kalibrierungsassistent (Maus und Tastatur, 15/15), Spielernamen (synthetisch N1–N6 im 2. Lauf), Trennung
  Tatsachen/Ableitungen, Vollständigkeit je Aspekt, geprüfte Gedächtnis-Übernahme (nur vollständig und regelkonform, Namensraum je
  Trainer), Zuschauermodus. tesseract.js gemessen und verworfen (5–12 % gegen 100 %).
- **Unabhängiger Trainer PokerTH 1.1.2** (lokale Bot-Partien, Protokoll nur als Referenz): R2 nicht bestanden (Fehler im Testgerüst,
  L-79); R4: Karten 1,000, Stacks 1,000/0,975, fremdes Profil 100 % abgelehnt – Handrekonstruktion 0/11 (L-80, danach Zuschauermodus).
- **Fold-Überschätzung:** Ursache im Basismodell vor dem River (+0,135); Kandidat `pai-050` (vorhandener Kalibrator) dev03 −0,009,
  val04 −0,002 und +11,5 [−14,1; 37,1] BB/100. Unabhängige Prüfung fand W1–W4 (Kalibrator dämpft auch die Anpassung; Plan unvollständig;
  Fallzahl zu optimistisch; val04 mehrfach genutzt) – Plan vor test6 berichtigt. **Abschlusstest test6 läuft** (376 Tische je Variante,
  eingefrorener Arbeitsbaum 36436c5, Blöcke unter `scratchpad/test6wt/tests/results/v05/test6/blocks`, Warteschlange `t6queue.sh`
  fortsetzbar); Standard bleibt `pai-040` bis zur Entscheidung.
- **Desktop-Datenbank SQLite** (Agent): IPC-Brücke, Übernahme aus IndexedDB, Rauchtest 23/23, SIGKILL 10/10; Spitzen-RSS 1 Mio. 1,45 GB.
- Tests: `npm run check` 351/351, E2E 61/61, a11y 0 Verstöße (71 Prüfungen), Desktop 23/23 und 5/5 (Linux-Build). Qualität ≈ 8,6.

**Nächster konkreter Schritt:** test6 auswerten (Plan KALIBRIERUNG_0.5.md); neue PokerTH-Bewertungsaufnahme mit Zuschauermodus nach vorab
festgelegten Regeln; Aktionsbeschriftungen kalibrierbar machen (AW-12); Windows-FAT durch den Nutzer.

---

## Nachtrag 28.11.2026 (4) – Fortsetzungsauftrag „Vervollständigung der Kernfunktionen“

**Erledigt (aus ausgeführten Tests):**
- **test6 gesichert:** Container-Neustart beendete den Lauf (L-83). Eingefrorener Stand 36436c5, Plan, Pools, Seeds, Modell-Prüfsummen und
  fertige Blöcke blind (ohne Ansicht) mit SHA-256 im Zweig (`tools/test6/MANIFEST.json`, `secure.sh`); fortsetzbarer Läufer
  `tools/test6/run.sh` (Wiederaufnahme mit Abbruch mitten im Block: 12/12 inhaltsgleich). Es gibt keine val05; die Kalibrierung ist seit
  Stufe 2 unverändert, Plan unverändert. Stand: 61/120 Blöcke. Standard bleibt `pai-040`.
- **Musterende (Modul 03/04):** e-CUSUM-Überwachung, Kriterien vor der Messung (`MUSTERENDE_KRITERIEN_0.5.md`), alle bestanden: Fehlalarm
  0,12 % (Schranke 2,5 %), T9-Wiederholung 15/16 statt 0/16 „verändert“, Verzögerung 33 statt 121–510 Fälle. Ende-Erkennung Standard;
  Beginn-Option (15/16 statt 0/16) bleibt optional bis zu einer Strategieprüfung. Eine fehlerhafte erste Fassung (2α/K) fiel vor der
  Messung im Unit-Test auf (L-84).
- **Modul 06/07:** Aktionswörter, Marken (Dealer/SB/BB) und eigener Platz im Assistenten kalibrierbar (16/16); Tatsachen getrennt von
  Ableitungen, Beträge nur als Stack-Differenz an sichtbarer Beschriftung; Wortvorlagen bei sich berührenden Buchstaben; Rekonstruktion
  verschärft (unsicher ≠ leer, Straße unbekannt bei unsicherem Board, Handende vor dem River nur mit sichtbaren Folds und ≥ 2 Sitzen,
  Handtrennung über den Pot auch mit eigenem Platz). Synthetische Kette Aufnahme → Erkennung → Rekonstruktion → Prüfung → SQLite →
  Profil: 25/25 Hände, Neustart ohne Duplikate, VPIP/PFR gleich unabhängiger Referenz (V5-E2E).
- **PokerTH R5 und R6** (neue Aufnahmen, Kriterien jeweils vorher committet): Karten 1,000 (beide), Stacks genau; Namen (0,08/0,13
  Abdeckung), Aktionen (R6 0,82/0,13), Handrekonstruktion (0/27, 2/33) und Übernahmequote **nicht bestanden**; falsch-vollständige Hände
  18 → 3 (Ziel 0). Keine falsche Gedächtnis-Übernahme, kein falscher Name. Zwei Produktfehler erst am echten Trainer gefunden und
  behoben (L-85, L-87).
- **Paket:** Windows-ZIP 0.5.0-dev, Commit 3a018f3 (sauber), SHA-256 19cea19d…08c4, 80 interne Prüfsummen ok, Paketprüfung 82 Module /
  13 Modelle / 0 fehlend, Standard `pai-040`. Tests: `npm run check` 360/360, Desktop-Rauchtest 23/23 und Betriebsart B 5/5
  (Linux-Build desselben Commits), Assistent 16/16, a11y 0 Verstöße (73 Prüfungen). Qualität ≈ 8,6 (Nachtrag QUALITAET.md).

**Nicht geprüft / offen:** Windows-Start und 8-GB-Rechner (W1–W7, nur durch den Nutzer); test6-Auswertung (läuft weiter, nur solange die
Sitzung bzw. der Container aktiv ist – keine dauerhafte Hintergrundausführung zugesichert); Namen/Aktionen/Rekonstruktion am unabhängigen
Trainer; Mehrtisch gesperrt bis Einzeltisch-FAT und Freigabe.

**Nächster konkreter Schritt:** test6 zu Ende rechnen (`tools/test6/run.sh 3 …`, setzt fort) und nach Plan auswerten; Windows-FAT
W1–W7 und A2 durch den Nutzer; für Bilder am fremden Trainer neuer Ansatz (Handgrenzen über Marken, höhere Bildrate) vor einer R7.

---

## Nachtrag 29.11.2026 – Strategischer Abschluss und Neuausrichtung der Offline-Bilderkennung (0.5.1-dev)

**Erledigt (aus ausgeführten Tests):**
- **test6 abgeschlossen** (nach Neustart fortgesetzt, 120/120 Blöcke blind gesichert, Prüfsummen geprüft) und nach Plan ausgewertet:
  H0a, H1 (+12,6 BB/100 [7,3; 18,0]), H2, N1 bestanden; **H1L nicht** (p = 0,18, 3 von 10 Besetzungen schlechter) ⇒ **`pai-040` bleibt
  Standard**. Fehlende val05 als methodische Einschränkung vor der Auswertung festgehalten.
- **Versionsverwaltung:** e-CUSUM verändert Entscheidungen ⇒ Engine `pai-g-0.5.1`, Konfigurationsfeld `targetedEnd`, Programm
  0.5.1-dev. Kontrollierter Vergleich (Regeln vorab): V1 und V2 je Hand identisch (16.000 Hände) ⇒ keine Wiederholung von test6;
  V3 (Musterende-Szenario, 48.000 Hände) ebenfalls identisch – ein strategischer Nutzen von e-CUSUM ist nicht belegt.
- **Ursachenanalyse Bilderkennung** (`BILDERKENNUNG_URSACHEN_0.5.md`): Informationen stehen im sichtbaren Textprotokoll des Trainers;
  Hauptursachen waren Kalibrierung (zu wenig verschiedene Karten/Ziffern), ungeeignetes Verfahren für Platzbeschriftungen und ein Fehler
  im Testgerüst und im Bildimport (Sortierung als Text, L-89). Neues Verfahren: OCR des Textprotokolls (tesseract.js, Apache-2.0, offline
  im Paket) + Bilderkennung für Karten/Stacks/Dealer-Marke + Regelprüfung.
- **R7** (Kriterien vorab, Profil fest): Karten 1,000, Stacks 1,000/1,000, **28/40 Hände vollständig übernommen, 0 Abweichungen**,
  SQLite ohne Dubletten, Profile gleich der Referenz. Nicht bestanden: Präzision Textprotokoll 0,970 (< 0,98), Anwendungslauf 2/14.
  Korrigiert (jedes Bild, tolerante Straßenzeilen, sichere Fortschreibung): an R7 als Entwicklungsdaten 30/40 bzw. Anwendung 11/14,
  alle richtig – **nicht neu bewertet**.
- **Alternative Datenquelle:** Import regulärer PokerTH-Handprotokolle (*.pdb) in der Desktop-Anwendung, nur sichtbare Inhalte, Herkunft
  `pokerth-log`; R2–R7 175/181 Hände, Folgehand-Abgleich ohne Abweichung.
- **Paket** Windows 0.5.1-dev, Commit 1be60a8, SHA-256 2536df9a…99c4, 80 Paketprüfsummen ok, 86 Module / 13 Modelle. Tests:
  `npm run check` 370/370, Desktop-Rauchtest 24/24, Betriebsart B 5/5, Textprotokoll-Kette 6/6, Assistent 16/16, a11y 0 Verstöße,
  E2E 61/61 (Linux-Build desselben Codes). Qualität ≈ 8,7.

**Nicht geprüft / offen:** Windows-Ausführung und 8-GB-Rechner (W1–W7, nur durch den Nutzer); Korrekturen nach R7 an neuer Aufnahme;
Präzision des Textprotokolls ≥ 0,98; Aufzeichnungsgröße (PNG-Text, 10 min ≈ 500 MB); strategischer Mehrwert gegenüber 0.2.0.
Mehrtisch bleibt gesperrt.

**Nächster konkreter Schritt:** Windows-FAT (W1–W7, A2, X1, H1) durch den Nutzer; danach R8 mit vorab festgelegten Kriterien für die
Korrekturen nach R7.

## Nachtrag 30.11.2026 – Entwicklungsauftrag 0.6.0 (Zwischenstand, Arbeitspakete 1–7)

**Erledigt (aus ausgeführten Tests; Details und Nachweise je Befund: `docs/BEFUNDE_0.6.md`):**
- AP1 Sicherung `Sicherung_PAI_2026-11-29_Bestand-0.5.1` (git-Bündel, 1599 Prüfsummen, Pakete; Wiederherstellung geprüft:
  1599/1599 Dateien, 454/454 test6-Blöcke; Werkzeug `tools/sicherung.mjs`, Manifest `docs/sicherungen/`).
- AP9 Lizenztexte aller gebündelten/einkompilierten Drittkomponenten (`desktop/licenses/`, im Paket `LIZENZEN/`), LIZENZEN.md neu.
- AP4.4 Handprüfung dreiwertig (valid/invalid/undecidable), unentscheidbare Hände nie im Gedächtnis.
- AP3 neutraler Handbaustein `src/data/build-hand.js`, Grammatik im Adapter, Adapterverzeichnis `registry.js`, Kern ohne Trainernamen,
  `tools/deps.js` über src/app/desktop; Entfernungsnachweis `tools/adapter-removal.mjs` (PokerTrainer, PokerTH, beide).
- AP2 Trainer im getrennten Ursprung/Sitzung, Ereignisse nur über den Hauptprozess (Absender, Größe, Rate, Form), Betriebsart im
  Hauptprozess (`src/modes/authority.js`), Aufnahme sperrt B, CSP/frame-ancestors, Einzelinstanz, IPC-Grenzen; Desktop-Sicherheitstest
  mit feindlichem Trainer 17/17, echter PokerTrainer 5/5.
- AP4 Dublettenschutz über Quellen (R1–R4, Prüfliste), eigener Spieler nicht in der Population, Zeitart je Quelle, stabile
  Spielerkennung, Migration 3→4 mit Sicherung und Bericht (Speicherformat 4).
- AP5 Aufzeichnungsformat `pai.aufzeichnung/2` (SQLite je Aufnahme, PNG-BLOB, Prüfkette, Wiederherstellung); 10/30/60 min:
  339/1017/2034 MB, Schreiben p95 ≈ 13–15 ms, RSS ≈ 100–225 MB, SIGKILL bei 30 min ⇒ 1801 Bilder wiederhergestellt (Linux).
- AP6 Regression je Hand identisch (pai-040, pai-050, pai-040-noml); Engine bleibt `pai-g-0.5.1`, Programm 0.6.0-dev.
- AP7 Messwerkzeug mit Produktmodulen; Diagnose R7 (verbraucht): Präzision 0,992 / Abdeckung 0,983.

**Nächster Schritt:** Commit des Zwischenstands nach grüner Prüfkette → unabhängige Vorprüfung durch einen Prüfagenten →
Korrekturen → eingefrorener Commit → R8 nach `docs/VISION_KRITERIEN_POKERTH_R8.md` (`tools/pokerth/r8-auswertung.sh`) →
Qualitätsmatrix, Windows-Paket, FAT_0.6, Abschlussbericht.

## Nachtrag 30.11.2026 (2) – Abschluss Entwicklungsauftrag 0.6.0 (zur Windows-Abnahme vorbereitet, **nicht freigegeben**)

- **Stand:** Programm 0.6.0-dev, Engine `pai-g-0.5.1` (unverändert, Regression je Hand und im Live-Pfad identisch), Strategie
  `pai-040`, Rückfall `pai-040-noml`, Speicherformat 4, Aufzeichnungsformat `pai.aufzeichnung/2`. Paket Windows x64 aus Commit 76ca911,
  ZIP-SHA-256 `cbcf26a9ba01b8cbdf451bbabf0af8c677e98d1f3d57fe38b6265fcbbe5bf913`, 106 Dateiprüfsummen, 25 Lizenztexte, nicht signiert.
- **Selbsttests (Linux-Build desselben Codes):** Unit 395/395, Rauchtest 24/24, Betriebsart B mit echtem Trainer 5/5, Sicherheit mit
  feindlichem Trainer 17/17, E2E 61/61, Adapterentfernung 3/3 Szenarien (aus `git archive`), Aufzeichnung 10/30/60 min + SIGKILL.
- **Unabhängige Vorprüfung:** 4 hohe, 8 mittlere, 9 geringe Befunde; alle hohen behoben, mittlere bis auf V-M2 (dokumentiert), geringe bis
  auf V-G6 (dokumentiert) – `docs/BEFUNDE_0.6.md`.
- **R8:** K, S, P (0,996/0,958), H (47/68), H0, M bestanden; **R8-DUP und R8-D (X7) nicht bestanden** (1 von 47 Händen doppelt gezählt,
  Blindstufe bei All-in-Small-Blind). Korrektur danach (223d24e, L-100), nur diagnostisch bestätigt.
- **Zweite unabhängige Umgebung:** nicht praktisch geprüft (Installation von PyPokerEngine von der Sitzungsprüfung abgelehnt) –
  Programmunabhängigkeit ist im Code und durch Entfernungsnachweis belegt, praktisch nur an PokerTH.
- **Qualität** nach Pflichtkriterien: 0.5.1 ≈ 8,1 → 0.6.0 ≈ 8,6; Ziel 9,0 nicht erreicht. **Keine Freigabe:** P7 (R8-DUP) nicht erfüllt,
  P8 (Windows) offen.
- **Sicherungen:** `Sicherung_PAI_2026-11-29_Bestand-0.5.1` und `Sicherung_PAI_2026-11-30_Stand-0.6.0` (lokal unter
  `/home/user/Sicherungen`, Manifeste in `docs/sicherungen/`, Prüfung bestanden; dauerhaft ist der Fernzweig).

**Nächster Schritt:** Windows-FAT (`docs/FAT_0.6.md`, gebündelte Nutzerhandlungen) durch den Nutzer; danach R9 an einer neuen,
unberührten PokerTH-Aufnahme für die Korrektur L-100; Entscheidung über die zweite Umgebung (Installation PyPokerEngine).

## Nachtrag 30.11.2026 (3) – Vorbereitung des Windows-Tests, erste Befunde mit echter Bildschirmquelle

- **Befunde W-1 bis W-5** (`docs/BEFUNDE_0.6.md`): Aufnahme startete nicht und verlor bei verborgenem Fenster Bilder – beides behoben
  (Linux, virtueller Bildschirm); das Paket aus 76ca911 (`cbcf26a9…`) ist damit überholt.
- **Tests:** `tests/desktop/platform.mjs` (Windows-taugliche Starts), neu `capture.mjs`, `instance.mjs`, `selbsttest.mjs` (Paketprüfung,
  fünf Läufe, Zuordnung zu den FAT-Fällen); `tools/windows-testkit.mjs` baut ein ISO-Abbild mit Node für Windows und playwright-core.
- **Rechner des Nutzers** (Windows 11 Home, 7,8 GB, C: 3,2 GB frei): die VirtualBox-Maschine hing in der Firmware (Windows-Hypervisor
  aktiv, Speicher knapp), Windows wurde darin nie installiert. Empfehlung: Selbsttest direkt auf dem Rechner, Arbeitsordner auf D:.
- **Offen:** Lauf unter Windows (noch keiner); Windows-Prüfung des Produktcodes unvollständig (Nutzungslimit); P7 und P8 unverändert.

**Nächster Schritt:** Entscheidung des Nutzers (direkt auf dem Laptop oder virtuelle Maschine), Testpaket übergeben, Selbsttest unter
Windows, Ergebnis in `docs/FAT_0.6.md` eintragen.

## Nachtrag 30.11.2026 (4) – Erster Lauf unter Windows: Selbsttest bestanden (65/65)

- Rechner des Nutzers, Windows 11 Home 25H2 (10.0.26200), 7,8 GB, 0,9 GB frei bei Beginn; Paket aus 272e719
  (ZIP-SHA-256 `5278f18b837424668747366a633f90a4cc4d14427b0f5492860beabeef52c15a`), Testwerkzeug Stand 272e719, Zeitfaktor 3, Dauer ≈ 3 min.
- Paket 3/3, Rauchtest 25/25, Einzelinstanz 3/3, Sicherheit 17/17, Betriebsart B 5/5, Bildschirmaufnahme 12/12 (auch C12 verborgenes Fenster).
  Automatisch geprüfte FAT-Fälle W1–W5, A1–A5, A7, D2, S1 bestanden. Ergebnis beim Nutzer: `D:\PAI-Austausch\ergebnis`.
- Einschränkungen: ausgeführt über die Laptop-Sitzung, den Bildschirm hat niemand beobachtet (Windows-Meldungen nicht beurteilt);
  Start direkt, nicht per Doppelklick; Quellwahl-Dialog im Test beantwortet, nicht angesehen (W-3 offen); C12 prüft „verborgen“, nicht
  „vom Trainer verdeckt“. **Keine Abnahme, keine Freigabe**: Handprüfungen W1, W4, W6, W7, W8, A3, A6 und P7 (R9) stehen aus.

**Nächster Schritt:** Handprüfungen aus `docs/FAT_0.6.md` durch den Nutzer; R9 für L-100.

## Nachtrag 01.12.2026 – Langlauf unter Windows (Rechner des Nutzers, Paket `5278f18b…c15a`)

- **L1 Aufnahme hinter dem maximierten Trainerfenster, 6 min:** 720 von 720 Bildern, je Minute 120, Prüfkette bestätigt (561 MB),
  Testaufnahme gelöscht. W-2 damit unter Windows bei wirklich verdecktem Fenster bestätigt.
- **L2 Sicherung → neuer Datenordner:** 600/600 Hände, Profile gleich, Prüfung in Ordnung (W6, über die Programmschnittstelle).
- **L3 100.000 Hände:** Import 347 s, Abfrage 0,9 s, Neustart 0,9 s, höchstens 984 MB Arbeitsspeicher (W7, Teil).
- **L4 Quellwahl-Dialog:** vom Test als nicht bestanden gewertet, weil Esc den Dialog nicht erreichte (Windows-Fensterumschaltung lag
  darüber) – Mangel des Tests. Bildschirmfoto des Nutzers: Quellen als Liste, lesbar, Bildschirm zuerst, „Abbrechen“ zuletzt (W-3
  erledigt). Schönheitsfehler „Bildschirm: Gesamter Bildschirm“ im Code behoben (noch nicht im Paket).
- **Normaler Start (W1, W4):** vom Nutzer selbst per Doppelklick; Fenster „PAI – Adaptive Poker Intelligence“, Datenordner
  `%APPDATA%\Poker-Trainingsanalyse` mit `pai-gedaechtnis.sqlite` angelegt. Ob eine Windows-Warnung erschien, ist nicht festgehalten.
- **Offen:** W7 60-min-Aufnahme, W8 (Tastatur, Sprachausgabe), A6 (volles Laufwerk), W-4 (Datenordner auf C:), P7 (R9). Keine Freigabe.

## Nachtrag 01.12.2026 (2) – Wählbarer Datenordner (W-4)

- `desktop/main.cjs`: Verweis `pai-datenordner.json` im Standardordner, Auswertung vor der Einzelinstanz-Sperre; Menü Hilfe →
  „Datenordner wählen …“ / „Standard-Datenordner verwenden“. Keine Verschiebung vorhandener Daten; fehlender Ordner ⇒ Ende mit Meldung.
- Test `tests/desktop/datafolder.mjs` (nur Linux, Standardordner über XDG umgelenkt): 7/7 mit und ohne Bildschirm. **Unter Windows
  nicht automatisch prüfbar** (würde den echten Standardordner verändern) – Handprüfung durch den Nutzer.
- Neues Paket nötig (enthält auch die Beschriftung der Bildschirmquelle).

**Nächster Schritt:** Nutzer wählt den Datenordner auf D:, danach 60-min-Aufnahme (W7); W8; R9.

## Nachtrag 01.12.2026 (3) – Neues Paket und wählbarer Datenordner unter Windows bestätigt

- Paket aus 1710755 (ZIP-SHA-256 `77bc62c95df1493e567ce8199c68db4545007b5f0f10501b88963d1f25e64970`) auf dem Rechner des Nutzers:
  Selbsttest 65 von 65 bestanden.
- **W-4 unter Windows:** Verweis auf `D:\PAI-Daten` gesetzt ⇒ Programm startet, Gedächtnis und Profil liegen in `D:\PAI-Daten`,
  Dateien im Standardordner unverändert; zweiter Start: weiterhin ein Fenster. Gegenprobe (Ordner umbenannt): Meldung „Datenordner
  nicht erreichbar“ mit Grund und Rückweg, kein normaler Start, Standardordner unverändert. Ausgeführt über die Laptop-Sitzung; der
  Verweis wurde als Datei geschrieben, der Menüpunkt selbst ist nicht geklickt worden.
- **Offen:** W7 60-min-Aufnahme, W8, A6, Menüpunkt „Datenordner wählen …“ von Hand, P7 (R9). Keine Freigabe.

## Nachtrag 01.12.2026 (4) – 60-min-Lauf unter Windows fehlgeschlagen, Befund W-6

- Lauf 12:48–13:34 auf dem Rechner des Nutzers abgebrochen (Exit 1). Die Aufnahme schrieb ab 13:18:36 nichts mehr (2,75 GB): Bildgrenze
  3600 der Oberfläche (W-6), im Code behoben, noch nicht im Paket und nicht unter Windows bestätigt.
- Währenddessen lief C: voll (1,7 GB → 0 MB). Ursache nicht gesichert; der Test schrieb nach D:, C: schrumpfte auch nach Testende weiter
  (laut Laptop-Sitzung schreiben iCloud-Fotos/OneDrive). Die Testaufnahme `D:\PAI-Austausch\lang\l1` blieb wegen des Abbruchs liegen.
- **Offen:** Platz auf C: schaffen (Nutzer), Testaufnahme löschen, neues Paket, 60-min-Lauf wiederholen.
