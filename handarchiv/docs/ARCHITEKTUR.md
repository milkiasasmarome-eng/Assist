# Architektur und Schnittstellen

Stand: 07.12.2026 · Handarchiv 0.2.0 (Korrekturrahmen K2) · Ausgangscommit `6b85b8cba6c0acae34f9d738f0547935cf2db5f4` (PAI 0.6.0-dev), Herkunft je Datei in
`HERKUNFT.json` und `docs/UEBERNAHME.md`.

## 1. Grundprinzip

```
 Bildschirm/Fenster ──► Aufnahme (Renderer) ──► Aufzeichnungsdatei (*.pai-rec.sqlite, nur Bilder, Prüfkette)
                                                         │  erst NACH dem Abschluss
                                                         ▼
                      Auswertungs-Thread: Layout erkennen → Textprotokoll lesen (OCR) → Hände rekonstruieren → Regelprüfung
                                                         │  Ergebnis (JSON)
                                                         ▼
                      Archivdienst-Thread: Übernahme ins Archiv (handarchiv.sqlite) → Identitäten → Profile → Berichte → Export
```

- **Trainerunabhängig**: Kein Programmcode nennt ein Trainingsprogramm. Ein Trainer ist ein Datenordner `src/layouts/<ordner>/` mit
  `profil.json` (Layoutprofil) und `grammatik.json` (Grammatik des sichtbaren Handverlaufs) bzw. eine vom Nutzer kalibrierte Umgebung
  im Archiv. Entfernen des Ordners entfernt den Trainer (Test HA-M1).
- **Aufnahme und Auswertung getrennt**: Die Aufnahme speichert nur Bilder. Während einer Aufnahme lehnt der Hauptprozess jede
  Auswertung, jeden Bildzugriff und jede Spieler-, Profil-, Hand- und Berichtsanzeige ab; eine laufende Auswertung wird angehalten und
  danach fortgesetzt (FAT 15). Statisch geprüft: Aufnahme und Oberfläche erreichen keine Erkennungs-, Statistik- oder Rückblickmodule
  (Regel R2).
- **Freigabe vor Auswertung (K2, H1)**: Ein erkanntes Layout ist kein Nachweis. Ausgewertet, angezeigt und exportiert wird nur eine
  Umgebung, deren Quelle nach `AGENTS.md` zulässig ist (`src/policy/quelle.js`: Quellklassen eigenes Programm, synthetisch, fremdes
  Programm, unbekannt), für die ein Nachweis vorliegt (SHA-256 der eigenen Programmdatei und ausdrückliche Bestätigung, gebunden an die
  Layout-Signatur, `ha_nachweise`, nur anhängen) und die der Aufzeichnung zugeordnet ist (`ha_quellen`). Gesperrte Kontexte werden
  ohne Bild- und Texterkennung übersprungen; gesperrte Altdaten bleiben unverändert gespeichert, sind aber in keiner Abfrage sichtbar.
- **Nichts erfinden**: Jede Angabe ist beobachtet, regelbasiert abgeleitet (gekennzeichnet), unsicher oder nicht beobachtbar. Unsichere
  Werte werden nicht geraten; eine Hand ist nur „vollständig“, wenn jede Angabe beobachtet oder eindeutig abgeleitet ist und die
  Regelprüfung (Chips, Reihenfolge, Board, Auszahlungen) besteht.

## 2. Module (Auftrag Abschnitt 4/16) und Dateien

| Modul | Aufgabe | Dateien |
|---|---|---|
| 01 Aufnahme | lokale Bildschirm-/Fenster-/Bereichsaufnahme, Pause, Status, Grenzen, verlustfreie RGB-Kodierung (K2, M7) | `src/capture/recorder.js`, `src/capture/png-rgb.js`, `src/capture/grenzen.js`, `src/capture/rec-store.js`, `desktop/main.cjs` (Freigabe, Sperren) |
| 02 Offline-Auswertung | Bildquelle, Zwischenspeicher, OCR, Ablaufsteuerung je Aufzeichnung | `src/pipeline/*.js`, `desktop/auswertung.mjs` (Thread) |
| 03 Trainerprofile | Layoutprofile, Grammatiken, mitgelieferte Profile | `src/layouts/grammar.js`, `src/layouts/profiles.js`, `src/layouts/<ordner>/`, `src/vision/layout.js` |
| 04 Handrekonstruktion | Textprotokoll → Hände, Teilbeobachtungen, Regelprüfung | `src/vision/textlog.js`, `textlog-run.js`, `src/observations/partial.js`, `src/data/*.js` |
| 05 Spieleridentität | Namensraum je Umgebung, Identitätsregeln, eigener Spieler, Zusammenführung nur auf Bestätigung (nicht bei gemeinsamer Hand, generisch nur mit Nachweis) | `src/identity/identity.js`, `src/archive/archive.js` |
| – Freigabe (K2) | Quellklassen nach `AGENTS.md`, Nachweis, Freigabe je Profilfassung | `src/policy/quelle.js`, `src/layouts/<ordner>/quelle.json`, `src/archive/archive.js` |
| – Aufbewahrung (K2) | Löschvorschläge nach Frist (Vorgabe nie) | `src/archive/retention.js` |
| 06 Bilderkennung/Archiv | Vorlagenvergleich, Bildbereiche, Kalibrierung; persistentes Archiv | `src/vision/*.js`, `src/archive/archive.js`, `src/memory/*` |
| 07 Statistik/Profile | Kennzahlen mit Gelegenheiten, Intervalle, Stil ab Mindestdaten, Veränderungen | `src/stats/profiles.js`, `src/memory/extract.js`, `src/patterns/change.js`, `src/math/statistics.js` |
| 08 Rückblick | retrospektive Trainingsberichte (Wissen zum Entscheidungszeitpunkt) | `src/review/retro.js`, `src/math/equity.js`, `odds.js`, `ranges.js` |
| 09 Export | Excel (9 Blätter), CSV | `src/export/*.js` |
| 10 Oberfläche/Betrieb | Electron-Hülle, 10 Bereiche, Datenordner, Sicherung | `desktop/*.cjs|mjs`, `app/*` |
| 11 Qualitätssicherung | Unit-/Integrations-/Referenztests, Architekturprüfung, Praxisgerüste | `tests/`, `tools/deps.mjs`, `tools/herkunft.mjs`, `tests/praxis/*` |

## 3. Prozesse und Threads (Desktop)

| Teil | Darf | Darf nicht |
|---|---|---|
| Hauptprozess (`desktop/main.cjs`) | Fenster, Bildschirmfreigabe, Aufzeichnungsdateien schreiben, Sperren, Warteschlange | Auswertungsmodule laden (R3), Netz (CSP + Anfragen außerhalb `app://pai/` abgebrochen; Rechtschreibprüfung samt Wörterbuch-Download beim Anlegen jeder Sitzung abgeschaltet, L-H21; Nachweis zur Laufzeit: `tests/praxis/netzpruefung.mjs`) |
| Oberfläche (`app/`, Renderer, kontextisoliert) | Bedienung, Anzeige über einen IPC-Kanal `ha:call` mit festen Auftragslisten | Dateisystem, Node, Netz (`connect-src 'self' blob: data:`) |
| Auswertungs-Thread (`desktop/auswertung.mjs`) | eine abgeschlossene Aufzeichnung lesen und auswerten, Zwischenstand | Archiv schreiben, Aufnahme |
| Archivdienst-Thread (`desktop/archiv-dienst.mjs`) | Archivdatei besitzen, Übernahme, Profile, Berichte, Export, Sicherung | Bilder lesen |

Betriebsgrenzen: Auswertungsthread höchstens 3.072 MB Heap und 6 Stunden je Aufzeichnung, höchstens 5 Versuche; Archivabfragen
höchstens 1.000 Zeilen je Seite.

**Berichtigt in K2 (Gegenprüfung Windows):** Die Heap-Grenze (`resourceLimits.maxOldGenerationSizeMb`) wirkt unter Electron 45 nicht
(gemessen: ein Thread mit Grenze 512 MB wuchs auf ≈ 3,9 GB, dann beendete ein Speicherüberlauf die ganze Anwendung). Sie ist damit
keine wirksame Schranke. Abhilfe wäre die Auswertung in einem eigenen Prozess (`utilityProcess`) statt in einem Thread – eine
Architekturänderung, die vor der Umsetzung abzustimmen ist.

## 4. Datenformate (Schnittstellen)

Alle Formate sind versioniert; Änderungen nur mit Migration (`src/memory/migrate.js`) und vorheriger Sicherung.

### 4.1 Aufzeichnung `pai.aufzeichnung/2` (`<uuid>.pai-rec.sqlite`)

Seit 0.2.0 (K2, M7) werden Bilder beim Erfassen verlustfrei als RGB-PNG (Filter 0, Deflate) statt als Chromium-RGBA-PNG gespeichert;
das Format bleibt `/2` (PNG-Bytes, Prüfkette über die gespeicherten Bytes). Grenzen an einer Stelle (`src/capture/grenzen.js`):
20.000 Bilder, 4 h, 12 GiB – die erste erreichte gilt. Eine Formatänderung mit Verweisen auf gleiche Folgebilder oder Kacheldifferenz
(bis −94 % gemessen) ist **nicht** umgesetzt (wesentliche Formatänderung, Abstimmung mit dem Eigentümer nötig).


Eine SQLite-Datei je Aufnahme (WAL, ein Eintrag je Bild; das Bild wird im Takt der Aufnahme synchron als PNG kodiert, L-H20): Tabelle `meta (k, v JSON)` und `frames (seq, t, w, h, sha256, chain, png)`.
- `meta`: `format`, `id`, `trainer`, `source` (`bildschirm|bilddateien|video`), `region`, `fps`, `created` (Anlegen der Datei, vor dem
  Freigabedialog), `status` (`läuft|abgeschlossen|wiederhergestellt`), `finished`, `frames`, `bytes`, `chain` (letzter Kettenwert) und
  **`start`** (neu, optional: Eingang des ersten Bildes − dessen `t`; Zeitbezug der Bildzeiten, L-H12).
- `frames.chain` = SHA-256(vorheriger Kettenwert ‖ seq ‖ t ‖ sha256 des Bildes): Veränderung, Lücke oder Vertauschung eines Bildes
  wird erkannt. Nach einem Abbruch stellt `recover()` alle vollständig geschriebenen Bilder bis zur ersten Unstimmigkeit wieder her.
- Ältere Aufzeichnungen ohne `start` bleiben gültig (Auswertung nutzt `created` und vermerkt „Zeitbezug ungenau“).

### 4.2 Layoutprofil `pai.layout/1` (`profil.json`)

`id`, `trainer`, `name`, `regions` (relative Rechtecke 0–1: `board[5]`, optional `boardBand`, `hero[2]`, `pot`, `seats[] {stack, name, …}`, `log`), `card`
(Rang-/Farbfeld relativ zur Karte, Vorderseite), `checks` (Prüfpunkte mit Farbwerten zur Layouterkennung), `templates` (`rank`,
`suit`, `digit`, `name`: gelernte Graustufenvorlagen), `thresholds`, `logGrammar`, `heroSeat`.
Neue Schwellen (alle optional, Standard = bisheriges Verhalten):
- `numberGap` (relativ zur Ziffernhöhe): Zahl endet an der ersten breiteren Lücke (L-H09).
- `numberLineSearch` (true/false): nur vollständig im Bereich liegende Textzeilen, genau eine Betragszeile (L-H10).
- `numberDecimals` (0–4): Betrag braucht genau so viele Nachkommastellen (L-H10).
- `boardSearch` (true/false, verlangt `regions.boardBand`): Board als Kartenreihe im Band suchen statt an festen Plätzen – für
  Oberflächen, die die Reihe zentrieren oder verschieben. Karten = zusammenhängende Läufe in Kartenfarbe mit 0,7–1,05-facher
  Platzgröße; Rand, mehr als fünf Karten oder unpassende Größe ⇒ alle Plätze unsicher; gefundene Kartenform mit abweichender
  Randfarbe ⇒ unsicher, nie „leer“ (L-H16).

### 4.3 Grammatik `pai.grammatik/1` (`grammatik.json`)

`id`, `label`, `zahl {tausender, dezimal, faktor}`, `strasse`, `keineStrasse`, `aktionswoerter`, `ausblenden` (Muster für Zeilen, die im
Bereich stehen, aber nicht zum Protokoll gehören), `regeln[]` (`art: hand|act`, regulärer Ausdruck, Gruppen für Name, Aktion, Betrag;
Aktionsart `to` = Gesamteinsatz „Raise auf“). Optional:
- `protokoll {zeilennummer, neuJeHand}`: `zeilennummer` = Muster mit einer Gruppe für die Zeilennummer der Oberfläche; innerhalb einer
  Hand müssen die Nummern lückenlos steigen, sonst Lücke mit betroffener Straße („Zeilennummer a → b“). `neuJeHand: true` (verlangt
  `zeilennummer`): ein nicht anschließendes Fenster, das mit dem Handkopf Nummer 1 beginnt, ist eine Handgrenze statt einer Lücke;
  ein Handkopf mit anderer Nummer bedeutet fehlenden Handanfang (L-H15).
- `tisch.nachkaufZwischenHaenden` (true/false): keine Fortschreibung der Stacks zwischen Händen (L-H07).
- `tisch.eigenerName` (Text): Name des eigenen Spielers; Button wird aus Protokollreihenfolge und festem eigenem Platz abgeleitet und
  gekennzeichnet (`hand.source.buttonFrom`, L-H11).
- `zeitfenster {stackWindowMs, dealerFrames, startstacks}`; `startstacks`: `vorHandkopf` (Standard) oder `ersteHandbilder`
  (Startstack = angezeigter Stack + bis dahin protokollierte Einsätze − Auszahlungen, aus ≥ 2 übereinstimmenden Bildern, L-H13).

### 4.4 Hand `pai.hand/1` (Gedächtnis des Ausgangsprojekts, unverändert)

Spieler und Plätze, Button, Blinds, Startstacks, Aktionen mit ganzzahligen Beträgen, Board, eigene Karten (nur wenn sicher erkannt),
Auszahlungen, `source` (Herkunft: Aufzeichnung, Sitzung, Umgebung, `via`, `buttonFrom`, `stackFrom`), `method: "model"`.
Das Feld `oracle` (verdeckte Karten synthetischer Hände) wird bei der Übernahme entfernt und nie angezeigt.

### 4.5 Archiv `pai.handarchiv/2` (`handarchiv.sqlite`)

**Seit 0.2.0 (K2): Format `/2`**, additiv aus `/1` migriert (`ARCHIVE_MIGRATIONS` in `src/memory/migrate.js`). Die Migration läuft nur
mit Sicherungsordner und legt vorher eine geprüfte Sicherung `…_vor-Migration-2.sqlite` an. Neu: `ha_nachweise` (Nachweise je
Umgebung und Layout-Signatur, nur anhängen, Widerruf als eigener Eintrag), `ha_quellen` (Zuordnung Aufzeichnung → freigegebene
Umgebung), Spalten `ha_umgebungen.quelle/eigener_name/eigener_bestaetigt`, `ha_haende.anwesend/situation` (Abdeckung, H3),
`ha_zusammenfuehrung.nachweis`. `ha_meta.aufbewahrungTage` (Aufbewahrungsfrist, Vorgabe null). Wiederherstellung nimmt `/1`- und
`/2`-Sicherungen an. `verify()` prüft zusätzlich Sitzungen ohne registrierte Umgebung und Kreise in Zusammenführungen.
Berichtsfassung `ha-rueckblick/4`.

Bisheriger Aufbau (gilt weiter):

Gedächtnistabellen (`meta`, `hands`, `players`, `hand_players`, `profiles`, `hypotheses`, `log`) und Archivtabellen `ha_*`: Umgebungen,
Aufnahmen (Prüfkette eindeutig ⇒ kein Doppelimport), Auswertungen, Sitzungen, Hände mit Status und Gründen, Teilbeobachtungen,
Spieler, Spieler je Sitzung, Zusammenführungen (nur bestätigt, umkehrbar), Berichte, Protokoll. Rohbeobachtungen werden angehängt;
Profile, Statistiken, Berichte und Exporte sind abgeleitet und jederzeit neu berechenbar. Gespeicherte Trainingsberichte tragen die
Version des Berichtsteils (`REVIEW_VERSION`, derzeit `ha-rueckblick/2`); nach jeder Auswertung und beim Programmstart erstellt
`refreshReports` fehlende Berichte und ersetzt solche älterer Version (L-H24) – Hände und Beobachtungen bleiben dabei unberührt.

### 4.6 Auswertungsergebnis `ha-auswertung/1` (Thread → Archivdienst)

Je Kontext (zusammenhängender Bildabschnitt mit erkanntem Layout): Hände, Teilbeobachtungen (Zeilen mit Sicherheitsstufe, Straßen,
geprüfte/ungeprüfte Beträge), verworfene Segmente mit Gründen, Spieler, Qualität (Bildabdeckung von Karten/Stacks/Button,
Protokolllücken, OCR-Zähler `runs/reused/cached`), Hinweise. Status `ausgewertet`, `kalibrierung-erforderlich`,
`quelle-nicht-freigegeben` oder `ohne-handuebernahme` (dann keine Hände). Seit K2 je Hand `anwesend` (sicher gelesene Spieler) und
`situation` des eigenen Spielers; gesperrte Kontexte mit `gesperrt: true` ohne Daten. Die Auswertung verlangt die Freigabeliste
(`freigabe`), sonst bricht sie ab.

### 4.7 IPC der Oberfläche (`window.handarchiv.call(bereich, auftrag, argumente)`)

Bereiche `aufnahme` (create, append, finish, list, info, verify, recover, remove, times, frame, importFile), `system` (status, auswerten,
auswertungAbbrechen, exportXlsx, exportCsv, sicherung, wiederherstellen, Datenordner, Lizenzen, seit K2 quelleNachweisen,
nachweisWiderrufen, quellenZuordnen, speicherUebersicht, aufbewahrungSetzen, aufbewahrungLoeschen) und `archiv` (Übersicht, Umgebungen,
Sitzungen, Hände, Teilbeobachtungen, Spieler, Profile, Zusammenführung, Berichte, Protokoll, Löschungen, Prüfung). Jeder Auftrag ist in
einer festen Liste mit Sperrvermerk für laufende Aufnahmen eingetragen (`ARCHIVE_OPS` in `desktop/main.cjs`) und zusätzlich in der
Liste des Preloads (`desktop/preload.cjs`); Test HA-K2-OP1 gleicht beide mit den Aufrufen der Oberfläche ab (L-H27).

## 5. Neue Entwicklungen gegenüber dem Ausgangsprojekt

- Trainer als Daten: Grammatik-Format `pai.grammatik/1` mit Prüfung (`src/layouts/grammar.js`), mitgelieferte Profile, Umgebungen mit
  Festlegungen (Identität, autorisiert).
- Offline-Auswertung als Thread mit Zwischenspeicher, Unterbrechung/Fortsetzung, Warteschlange, Aufnahmesperre. Schlüssel des
  Zwischenspeichers: Prüfkette der Aufzeichnung + Signatur aller Profile/Grammatiken + `CACHE_VERSION` (Ergebnisformat und Stand der
  Bilderkennung, `RECOGNITION_VERSION`); nach einer Änderung der Erkennung werden keine alten Bildergebnisse wiederverwendet (L-H18).
- Kartenfelder: Tintenläufe am Feldrand, die durch eine leere Zeile vom Zeichen getrennt sind (Nachbarsymbol), werden vor dem
  Vorlagenvergleich entfernt (`trimEdgeInk`, L-H18).
- Teilbeobachtungen mit Sicherheitsstufen und Pot-Prüfsumme (L-H02), Ersetzung durch spätere vollständige Hand.
- Spieleridentität je Umgebung, generische Namen, Zusammenführung nur auf Bestätigung.
- Archiv mit Sitzungen, Status je Hand, Berichten, Protokoll, geprüfter Sicherung/Wiederherstellung, kontrollierter Löschung.
- Profile mit Gelegenheiten, Intervallen, Quellen, Abdeckung, Stil ab Mindestdaten; Veränderungen je Sitzung.
- Retrospektive Berichte, Excel-Export mit neun Blättern, CSV.
- Bilderkennung für reale Oberflächen: Zahlenlücke, Zeilensuche, Dezimalstellen, Button aus eigenem Platz, Startstacks aus ersten
  Handbildern, Aufnahmebeginn, OCR nur bei geändertem Protokollbereich (L-H09 … L-H14).
- Desktop-Hülle mit 10 Bereichen, portabler Datenordner, Build mit Inhaltsliste, Prüfsummen und Build-Metadaten.

## 6. Prüfungen

- `npm test` – Unit- und Integrationstests (node:test), einschließlich der Bestandstests übernommener Module.
- `node tools/deps.mjs` – Architekturregeln R1–R7 (Kern ohne Trainer, Aufnahme ohne Analyse, Hauptprozess ohne Auswertung,
  keine ausgeschlossenen Module, kein Netz, nur freigegebene Abhängigkeiten, Erreichbarkeit).
- `node tools/herkunft.mjs --pruefen` – Herkunft jeder übernommenen Datei gegen den Ausgangscommit.
- `npm run check` – alle drei.
- Praxisgerüste (`tests/praxis/`, nicht im Paket): vollständige Kette mit der echten Anwendung, Messung gegen unabhängige Referenzen
  der Trainer, FAT-Fälle 10–14 und 5/6.
