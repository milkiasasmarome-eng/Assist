# Befundmatrix Korrekturrahmen K2 (0.1.0-rc.5 → 0.2.0-rc.1)

Stand 07.12.2026. Grundlage: Korrekturauftrag K2 und Master-Entwicklungsauftrag (liegt vor). **Der unabhängige Prüfbericht zu
0.1.0-rc.5 liegt nicht vor.** Die Kennungen H1–H6, M1–M11 und N1–N3 sind deshalb aus den Kurzangaben des Korrekturauftrags
(§ 5–14) zugeordnet. H5 und M10 werden dort inhaltlich nicht beschrieben und sind ohne den Bericht nicht bestimmbar. Jeder Befund
wurde am Stand rc.5 (Build 5ba9c37, Bericht 29c13fd) mit eigenen Skripten reproduziert und von einer zweiten, unabhängigen
Prüfung gegengeprüft. Befunde, die bei der Reproduktion zusätzlich gefunden wurden, heißen „NEU-…“ (je Gruppe nummeriert).

Spalten: **R** = Reproduktion am Stand rc.5 · **Status** = bestätigt / widerlegt / unklar / nur unter Windows prüfbar.
„besteht“ bedeutet: ausgeführt am Stand 0.2.0-rc.1 (Linux-Container, Node 22) und bestanden. Nicht ausgeführte Prüfungen gelten
als nicht geprüft.

## Autorisierung und Regeln (H1, M9)

| Befund | Reproduktion (R) | Status | Ursache | Korrektur | Regressionstest | Ergebnis | Verbleibende Einschränkung |
|---|---|---|---|---|---|---|---|
| H1 Autorisierung nicht technisch geprüft | Synthetisch und an 6 Praxisarchiven: Umgebung mit `autorisiert=false` (PokerTH) wird ausgewertet, übernommen, profiliert, berichtet und exportiert | bestätigt | Feld `autorisiert` wurde nur gespeichert und angezeigt, nie ausgewertet | Neues Freigabemodell `src/policy/quelle.js`. Eine Freigabe braucht drei Dinge: eine zulässige Quellklasse nach AGENTS.md, einen Nachweis (SHA-256 der eigenen Programmdatei und ausdrückliche Bestätigung), gebunden an die Layout-Signatur, und die Zuordnung zur Aufzeichnung. Sperren bei Auswertung (ohne Texterkennung), Übernahme, Sitzungen, Spielern, Profilen, Berichten und Export. Checkbox „autorisiert“ entfernt | HA-AU1–AU5, HA-K1 (Negativfälle), Paketprüfung `tests/praxis/k2-freigabe-paket.mjs` | besteht (Unit). Paketprüfung A1 am Linux-Paket bestanden: ohne Nachweis 0 Spieler, Sitzungen und Berichte, Export ohne Spielerdaten; falsche Datei, fehlende Bestätigung und PokerTH abgelehnt; danach nur PokerTrainer sichtbar; nach Widerruf 0 | Nachweis belegt die Programmdatei, nicht das tatsächlich aufgenommene Fenster. Die Zuordnung bestätigt der Nutzer (vgl. § 6: Bestätigung allein ist kein Nachweis; hier ist sie zusätzlich zum Datei-Nachweis nötig). Windows-Paket nicht geprüft |
| H1-a Erkanntes Layout ist kein Programmnachweis | Einfarbig grünes Bild besteht das PokerTH-Profil (2 Farbprüfpunkte) | bestätigt | Layouttreffer entschied allein | Layouttreffer bestimmt nur das Profil; zulässig ist eine Quelle nur nach Freigabe (siehe H1). Nicht freigegebene Treffer ⇒ Kontext gesperrt, keine Bild- und Texterkennung | HA-K1 (Negativfälle), HA-AU3 | besteht | Farbprüfpunkte selbst unverändert schwach (nur Zuordnung, keine Freigabewirkung) |
| H1-b `tools/auswerten.mjs` erklärte alles für autorisiert | Code gelesen; Regressionstest war rot | bestätigt | Messwerkzeug setzte `autorisiert: true` pauschal | Werkzeug verlangt `--programmdatei` und `--bestaetigt`; Freigabe über `pruefeAngebot`; `kartenpruefung.mjs` lehnt unzulässige Quellklassen ab (Exit 3) | HA-AU4-Teil (Werkzeugtext), manuell: Aufruf ohne Nachweis abgelehnt | besteht | – |
| H1-c Zwischenspeicher wird nie geleert | Zwischenspeicher FAT-E2 enthält Texterkennung von PokerTH („Hanna checks.“, „Human Player“) | bestätigt | `dropScope` nie aufgerufen | Zwischenstand nach Übernahme, Sperre und Löschen der Aufzeichnung gelöscht. Beim Start bleibt nur der Zwischenstand noch auszuwertender Aufzeichnungen (entfernt auch Reste älterer Stände) | HA-AU7 | besteht | Ältere Installationen werden erst beim ersten Start von 0.2.0 bereinigt |
| H1-d Feste Bot-Identität unabhängig von der Autorisierung | `identify` liefert „stabil“ auch bei `autorisiert=false` | bestätigt | Identitätsregel ohne Freigabebezug | Stabile Identität nur bei freigegebener Umgebung | HA-ID1 | besteht | – |
| Gegenprüfung: Ingest einer nicht registrierten Umgebung | Kontext einer unbekannten Umgebung wurde übernommen, `verify()` meldete ok | bestätigt | Keine Prüfung der Umgebung bei Übernahme und Archivprüfung | Übernahme nur für zugeordnete und freigegebene Umgebungen; `verify()` meldet Sitzungen ohne registrierte Umgebung | HA-AU3 | besteht | – |
| M9-a Regelkonflikt PokerTH ↔ AGENTS.md Grundsatz 2 | PokerTH-Daten in allen Bewertungsarchiven (E1, E1′, p3–p5) | bestätigt | Arbeitskopie-AGENTS.md erlaubt Bildauswertung nur der eigenen Oberfläche; Herkunftsprojekt (6b85b8c) kannte „Betriebsart A“ | PokerTH als „fremdes Programm“ dauerhaft gesperrt (Quellklasse); Daten bleiben gespeichert, werden aber nicht ausgewertet, angezeigt oder exportiert | HA-AU1, Paketprüfung A1 | besteht | **Entscheidung des Eigentümers**: Regel ändern (dann Freigabeklasse ergänzen) oder Sperre beibehalten. Ohne Änderung erfüllt nur ein Programm (PokerTrainer) die Regel |
| M9-b Grundsatz 2 Satz 1 („Spielzustand nur über direkte Schnittstellen“) | – | unklar | Satz betrifft laut Wortlaut den Coach (Modul H); Handarchiv ist nicht an den Coach gekoppelt | keine | – | – | **Auslegung durch den Eigentümer** |
| M9-c Laufzeitabhängigkeiten (tesseract.js) und CommonJS in der Desktop-Hülle | `package.json`, `preload.cjs` | bestätigt | Texterkennung und Electron-Hülle | keine (bewusste Ausnahme, dokumentiert) | – | – | **Ausnahme vom Eigentümer zu bestätigen** |
| M9-d Datenformat ohne Migration | `ha_*`-Schema nur mit CREATE IF NOT EXISTS; Präzedenz e57b6b7 | bestätigt | Archivformat hatte keine Migrationen | `ARCHIVE_MIGRATIONS` in `src/memory/migrate.js` (/1 → /2, additiv); Migration nur mit geprüfter Sicherung „…_vor-Migration-2“; Wiederherstellung akzeptiert /1-Sicherungen und migriert sie mit eigener Sicherung | HA-AU5 (auch Wiederherstellung /1), Paketprüfung A1 (Migration am FAT-Archiv) | besteht | – |
| M9-e Zufall außerhalb `rng.js` | `Math.random` (ungenutzt), `getRandomValues` für Pseudonyme, `randomUUID` für Aufzeichnungskennungen | bestätigt | Pseudonyme und Kennungen brauchen echten Zufall, nicht Reproduzierbarkeit | keine | – | – | **Ausnahme vom Eigentümer zu bestätigen** (Pseudonyme dürfen nicht reproduzierbar sein) |
| M9-f Keine Daten echter Mitspieler ohne Berechtigung | Quellwahl listet jedes Fenster; Hürde war nur ein Hinweistext | bestätigt | wie H1 | Durch H1 wirksam: ohne Freigabe keine Auswertung und keine Übernahme. Die Aufnahme selbst bleibt programmunabhängig | wie H1 | besteht | Aufnahme jedes Fensters bleibt möglich (§ 2); die Daten werden nur nicht ausgewertet |
| M9-g Rohdaten unveränderlich ↔ Löschen/Pseudonymisieren | `deleteRecordingData`, `deletePlayer` | unklar | Datenschutz-Löschung widerspricht Grundsatz 5 | keine | – | – | **Ausnahme vom Eigentümer zu bestätigen** |
| M9-h Übrige Grundsätze (oracle, Begriffe, Deutsch) | grep, Tests | widerlegt | – | oracle-Test ergänzt (siehe NEU-3 Abnahme) | HA-AU6 | besteht | – |

## Mathematik (H2, M4, N1, N2 – mathematischer Teil)

Die Zuordnung der Teilbefunde MN-a bis MN-e zu M4, N1 oder N2 ist ohne Prüfbericht nicht eindeutig.

| Befund | Reproduktion (R) | Status | Ursache | Korrektur | Regressionstest | Ergebnis | Verbleibende Einschränkung |
|---|---|---|---|---|---|---|---|
| H2 All-in für weniger: ganzer statt gewinnbarer Pot | 72o callt 900 all-in gegen 5000: Break-even und EV mit 6000 statt 2000; EV +1205 statt negativ | bestätigt | Pot ohne Begrenzung auf den eigenen Stack | `winnablePots` (Schichten je Einsatzhöhe); Pot Odds, Break-even und EV nur aus dem gewinnbaren Pot; nicht gewinnbare Chips ausgewiesen | HA-RM1 (unabhängige Sollwerte, exakte Equity) | besteht | Spätere Einsätze nicht modelliert (Annahme ausgewiesen) |
| H2-b Seitentöpfe | eine Equity für alle Töpfe | bestätigt | keine Topfzerlegung im Rückblick | Je Topf eigene Gegnerzahl und Equity; Break-even nur bei einem Topf | HA-RM2 | besteht | wie H2 |
| H2-c Effektiver Stack und SPR = 0 bei Gegner-All-in | Code und Beispiel | bestätigt | Reststack nach Einsatz statt vor der Straße | eff. Stack = min(Rest Held, max(Rest_j + Einsatz_j − Einsatz Held)); SPR zu Beginn der Straße, nur postflop | HA-RM3 | besteht | Definition festgelegt und in Bericht/Export benannt |
| MN-a Noch handelnde Gegner als Showdown-Gegner | UTG-Fold am 6er-Tisch mit Vergleich | bestätigt | alle nicht gefoldeten Gegner zählten | Kein Call/Fold-Vergleich, solange Gegner noch handeln können oder nur Blinds gegenüberstehen | HA-RM4 | besteht | Vergleichbare Entscheidungen werden weniger |
| MN-b Zufallsequity als Handlungshinweis („Untergrenze“) | Hinweistext | bestätigt | Hinweis aus Zufallsequity gegen Break-even | Kein „mehr für Call“; Hinweis „keine Aussage über die richtige Entscheidung“; „meist eine Obergrenze“ | HA-RM4 | besteht | – |
| MN-c Preflop-Raise in BB = zugesetzte Chips | SB raist auf 3 BB ⇒ 2,5 | bestätigt | `amount` statt Gesamteinsatz | `to / bb` („Raise auf … BB, Gesamteinsatz“) | HA-RM6 | besteht | – |
| MN-d Raise-Größe relativ zum Pot zu groß | Raise auf 600 über Bet 200 in Pot 600 ⇒ 0,75 | bestätigt | Zuwachs und Pot inkonsistent | Größe = (to − Höhe) / (Pot vorher + zu zahlen) | HA-RM6 | besteht | Definition festgelegt (keine Norm vorhanden) |
| MN-e Vorwissen-Range ohne freiwilligen Einsatz | BB-Check bekam VPIP-Range | bestätigt | Range für alle lebenden Gegner | Range nur bei freiwilligem Einsatz preflop | HA-RM4 | besteht | Modell bleibt Modell (`method: "model"`) |
| NEU-1 Kurzer Big Blind | BB all-in mit 60 bei Blind 100 ⇒ zu zahlen 60 | bestätigt | Höhe = höchster Einsatz statt Blindstufe | Höhe ≥ BB preflop (Rückblick, Gelegenheiten, Teilhände) | HA-RM3 | besteht | – |
| MN-f Equity-Berechnung fehlerhaft | Gegenrechnung | widerlegt | – | – | – | – | – |
| MN-g Spätere Information in früheren Entscheidungen | Gegenprobe | widerlegt | – | – | HA-RM5 (sichert den Zustand) | besteht | – |

## Statistik und Abdeckung (H3, M2, M3, N1)

| Befund | Reproduktion (R) | Status | Ursache | Korrektur | Regressionstest | Ergebnis | Verbleibende Einschränkung |
|---|---|---|---|---|---|---|---|
| H3 Selektiv fehlende Hände wie Zufallsstichprobe | PokerTrainer: nach eigenem Fold preflop gehen Hände systematisch verloren (Fisher p = 0,009) | bestätigt | Profile kannten nur beobachtete Hände | Je Hand anwesende Spieler (Name ≥ 2× gelesen) und Situation des eigenen Spielers; Abdeckung je Spieler, Selektionsprüfung (Fisher bzw. > 10 Prozentpunkte); Schranken für VPIP/PFR | HA-ST1 | besteht | Archive vor Format /2: Abdeckung „unbekannt“ (Paketprüfung A1: so angezeigt) |
| H3-pth PokerTH verliert nach Fold | E1′ gegen .pdb | widerlegt | – | – | – | – | geringe Fallzahl |
| H3-b Bericht aus selektierter Teilmenge | Netto/VPIP ohne Vorbehalt | bestätigt | wie H3 | Bericht: `repraesentativ`, Abdeckung, Vorbehalt „nicht repräsentativ“ | HA-ST1 | besteht | – |
| M2 Belastbarkeit nur nach Stichprobenfehler | 0/35 galt als „belastbar“ | bestätigt | Wilson-Breite allein | „belastbar“ nur bei Abdeckung ≥ 90 %, nicht selektiv, ≥ 5 Treffer und ≥ 5 Nicht-Treffer, relative Genauigkeit ≤ 0,25; Stil und Muster nur mit ausreichender Abdeckung | HA-ST2 | besteht | Schwellen sind Festlegungen (Abnahmekriterien A4) |
| M3 Abdeckung und Gelegenheiten fehlen | Oberfläche, Profil, Export | bestätigt | – | Abdeckung, Selektion und Schranken in Profil, Oberfläche und Export (Blatt 2, 3, 9); Straßenhäufigkeiten mit echten Gelegenheiten | HA-ST1 | besteht | Anwesenheit hängt an der Namenslesung |
| N1 (Statistik) abhängige Entscheidungen, seltene Kennzahlen, Mehrfachtests | AFq als unabhängige Versuche | bestätigt | – | Entscheidungszählungen „beschreibend“; Muster mit Bonferroni | HA-ST2 | besteht | Designeffekt nicht geschätzt, nur ausgewiesen |
| NEU-1 Doku zum Trainerverhalten nach Fold falsch | Doku gegen Daten | bestätigt | Beobachtung ohne Messung | Kompatibilitätsdoku korrigiert | – | – | Restlänge nicht gemessen |

## Identität (M1, M2, M3, N2)

| Befund | Reproduktion (R) | Status | Ursache | Korrektur | Regressionstest | Ergebnis | Verbleibende Einschränkung |
|---|---|---|---|---|---|---|---|
| M1 Sitzungskürzel 24 Bit | konstruierte Kollision | bestätigt | FNV-32 auf 6 Hexzeichen gekürzt | 64-Bit-Kürzel; Kollisionsschutz bei der Übernahme (Sitzung und Schlüssel) | HA-ID1 | besteht | – |
| M2-a Zusammenführung ohne Prüfung | generisch und eigener Spieler zusammenführbar | bestätigt | keine Regeln | Nur in freigegebener Umgebung, nie mit dem eigenen Spieler, generische Namen nur mit Nachweistext (≥ 10 Zeichen), keine Ketten | HA-ID2 | besteht | – |
| M2-b Lücken der Erkennung generischer Namen | „Player_1“, „Bot_3“, „P1“ … galten als individuell | bestätigt | enger Regex | erweiterter Regex und Zusatzregeln | HA-ID1 | besteht | Heuristik; nur für zwei Programme belegt |
| M2-c Gleichnamige Spieler verschiedener Programme | – | widerlegt | – | – | – | – | – |
| M3 Eigener Spieler ohne stabile Identität | „Du“ je Sitzung neuer Schlüssel | bestätigt | „du“ generisch | Eigener Spielername je Umgebung ausdrücklich festlegbar (`_eigener`) | HA-ID1 | besteht | Festlegung durch den Nutzer |
| N2 Identitätswechsel ↔ Verhaltensänderung | Bruch an Sitzungsgrenze nicht unterschieden | bestätigt | Folge ohne Sitzungsbezug | Bruch an der Sitzungsgrenze als „möglicher Identitätswechsel“ mit Prüfhinweis | HA-ST3 | besteht | Unterscheidung ist Hinweis, kein Beweis |
| NEU-1 Zyklus in Zusammenführungen | Spieler verschwinden, Hände doppelt | bestätigt | INSERT OR REPLACE ohne Prüfung | Zyklen und Selbstverweise abgelehnt und beim Lesen gefiltert; Gruppen ohne Duplikate | HA-ID2 | besteht | – |
| NEU-2 Verlustbehaftete Umgebungskennung | zwei Layout-Kennungen ⇒ eine Umgebung | bestätigt | Kennung normalisiert und gekürzt | Speichern mit anderer Layout-Kennung unter gleicher Umgebungskennung abgelehnt | HA-ID1 | besteht | – |
| NEU-3 Namenskennung 32 Bit, abweichend | konstruierte Kollision | bestätigt | eigene FNV-32-Funktion | `playerIdFor` (64 Bit) wie im Gedächtnis | HA-ID1 | besteht | – |

## Windows (H4, M5, M6, M8)

| Befund | Reproduktion (R) | Status | Ursache | Korrektur | Regressionstest | Ergebnis | Verbleibende Einschränkung |
|---|---|---|---|---|---|---|---|
| H4-a Kein Windows-Lauf | FAT 1/K15 offen | bestätigt | kein Windows-Rechner in der Umgebung | Abnahmekriterien A8/A9 mit Mindestumfang (100 %, 125 %, 150 % Skalierung) | – | nicht geprüft | **Blockiert**: kein Windows-Rechner verbunden |
| H4-b Nur unter Windows prüfbar (EXE, Aufnahme, Skalierung, Sperren, Excel, RAM, Dauer) | – | nur unter Windows prüfbar | – | – | – | nicht geprüft | wie H4-a |
| M5/M6/M8-a Unterbrechungen zählen als Fehlversuche | 6 Aufnahmen während der Auswertung ⇒ ausgeschlossen | bestätigt | Zähler bei jedem Herausnehmen | Nur echte Fehler zählen | W-V1 | besteht | – |
| M5/M6/M8-b Unterbrechung erzeugt Fehlerstatus | Status „abgebrochen“ mit Fehlertext | bestätigt | – | Status „unterbrochen“ ohne Fehlertext; Übernahme und Berichte laufen zu Ende | W-V1, HA-A3 | besteht | – |
| M5/M6/M8-c Keine Wiederholung bei Dateisperren | Linux-Simulation | bestätigt | `fs-retry` nicht genutzt | Wiederholung bei Sicherung, Wiederherstellung, Excel-Export und Datenordner-Verweis; dauerhafte Sperre ⇒ deutsche Meldung, keine Reste | W-S1–S4 | besteht | echte Windows-Sperren nicht geprüft |
| M5/M6/M8-d1 DPI-Fehlumrechnung | – | widerlegt | – | – | – | – | – |
| M5/M6/M8-d2 Bereich ragt 1 px über den Rand | getrennt gerundet | bestätigt | – | Kantenrundung | W-B1 | besteht | – |
| M5/M6/M8-d3 Profile bei 125/150 % Skalierung | – | nur unter Windows prüfbar | – | – | – | nicht geprüft | wie H4-a |
| NEU-1 Auswertungsthread trotz offener Aufnahme | Aufnahme in der Vorbereitungsphase | bestätigt | keine Prüfung vor dem Thread-Start | Prüfung von Aufnahme und Abbruch unmittelbar vor dem Start | W-V2 | besteht | – |
| NEU-2 Speicher und Dauer (Dateigrenze nach ≈ 98 min) | Hochrechnung aus Messwerten | bestätigt | siehe M7 | siehe M7 | – | siehe M7 | – |
| NEU-3 Dateigriffe nach `terminate()` | Linux | widerlegt | – | – | – | – | unter Windows nicht geprüft |
| NEU-4 Schreibrechte des Datenordners (ACL) | – | nur unter Windows prüfbar | `accessSync(W_OK)` | echte Schreibprobe | – | Linux besteht | unter Windows nicht geprüft |

## Speicher (M7)

| Befund | Reproduktion (R) | Status | Ursache | Korrektur | Regressionstest | Ergebnis | Verbleibende Einschränkung |
|---|---|---|---|---|---|---|---|
| M7 3,3–7,3 GiB je Aufnahmestunde (gemessen 2,4–7,4) | Größe ÷ Dauer aller Aufzeichnungen (PokerTH 6,9–7,4; PokerTrainer 2,4–3,3 GiB/h) | bestätigt | jedes Bild als Chromium-PNG (RGBA, schwache Kompression), keine Deduplizierung | siehe M7-a bis M7-h | HA-SP1–SP5 | D4: −42 % je Bild | Messung nur unter Linux |
| M7-a Kodierung | verlustfreie Neukodierung spart 38–42 % (alle Bilder pixelgleich) | bestätigt | RGBA mit Alpha überall 255, schnelle Kompression | `src/capture/png-rgb.js` (RGB, Filter 0, Deflate) beim Erfassen, ohne Formatänderung; Anhängen in Bildreihenfolge; Rückfall sichtbar gezählt; ebenso beim Bildimport | HA-SP1, HA-SP2, HA-C1/C2 | besteht. Vorher/Nachher an D2b und dev1: pixelgleich, Auswertung identisch. D4 (Entwicklung) 280 statt 486 KB je Bild, 0 übersprungen; D5 mit Paket rc.2: 281 KB, 0 übersprungen, 14/14 richtig | Kodierzeit unter Windows nicht gemessen |
| M7-b, M7-d Gleiche bzw. fast gleiche Folgebilder | 2,5–22 % identische Folgebilder; Kacheldifferenz bis −94 % | bestätigt | jedes Bild vollständig gespeichert | **nicht umgesetzt** (Formatänderung `pai.aufzeichnung/3`) | – | – | **Entscheidung nötig** |
| M7-c WebP | verlustfrei möglich, aber nicht besser als M7-a und ohne Node-Dekoder | bestätigt | – | nicht einführen; verlustbehaftete Formate ausgeschlossen | – | – | – |
| M7-e Fenster/Bereich | vorhanden | widerlegt | – | – | – | – | – |
| M7-f Zwischenspeicher wächst unbegrenzt | Einträge übernommener und gelöschter Aufzeichnungen bleiben | bestätigt | `dropScope` nie aufgerufen | nach Übernahme/Löschen und beim Start bereinigt, ohne ausstehende Auswertung verdichtet | HA-AU7 | besteht; Paket: 0 Einträge nach Übernahme | – |
| M7-g Nebendateien abgewiesener Importe | `-wal`/`-shm` bleiben | bestätigt | nur Hauptdatei gelöscht | vollständiges Entfernen; verwaiste Nebendateien beim Start | HA-SP3 | besteht | – |
| M7-h Keine Aufbewahrung, keine Speicherübersicht | – | bestätigt | nicht umgesetzt | Frist (Vorgabe nie), Vorschläge nur für vollständig übernommene Aufzeichnungen mit Ergebnis „ausgewertet“ (nicht „Kalibrierung erforderlich“, L-H37), Löschen nur nach Bestätigung, Protokoll; Speicherzeile; Warnung beim Löschen nicht übernommener Aufzeichnungen | HA-SP4; Paketprüfung `speicher-paket` | besteht | Frist-Vorgabe ist Produktentscheidung (hier „nie“) |
| M7-i Puffer der Aufnahme | WAL ≤ 4,4 MiB, ≤ 2 Bilder unterwegs | widerlegt | – | – | – | – | – |
| M7-Q Qualitätsnachweis | Verfahren mit Pixelvergleich und Vergleich der Auswertung | bestätigt | – | als Pflicht für jedes Speicherverfahren festgelegt | – | durchgeführt (siehe M7-a) | – |
| M7 NEU-1 Wirksame Höchstdauer < 4 h | PokerTH-Datei voll nach ≈ 1,65 h; Bildgrenze bei 2 Bildern/s nach 2 h 46 min | bestätigt | drei unabhängige Grenzen | Grenzen an einer Stelle (`src/capture/grenzen.js`), Restdauer in der Aufnahmezeile, Doku nennt die erste Grenze | HA-SP5 | besteht; Paket zeigt „noch etwa 2 h 46 min“ | – |

## Abnahme, Kompatibilität, Import (H5, H6, M10, M11, N3)

| Befund | Reproduktion (R) | Status | Ursache | Korrektur | Regressionstest | Ergebnis | Verbleibende Einschränkung |
|---|---|---|---|---|---|---|---|
| N3 „0 Fehler“ bei wenigen Händen | K1/K4 ohne Mindeststichprobe | bestätigt | Kriterien ohne Konfidenz | Abnahmekriterien 0.2.0: Mindestzahlen vor neuen Bewertungsdaten (z. B. A3 ≥ 150 vollständige Hände aus ≥ 10 Sitzungen), Abhängigkeit berücksichtigt | – | festgelegt | Neue Bewertungsdaten noch nicht erhoben |
| M11-a bis M11-j Kriterienlücken (Autorisierung, Mathematik, Identität, Verzerrung, Windows-Qualität, Ressourcen, Excel, Kompatibilität, dauerhafte Testdaten, Wiederherstellbarkeit) | Kriterienkatalog | bestätigt | – | A1–A15 in `ABNAHMEKRITERIEN.md` | – | festgelegt | Teile nur unter Windows prüfbar |
| M11-g Excel-Grenzen brechen den Export ab | > 1 048 575 Zeilen ⇒ RangeError | bestätigt | keine Aufteilung | Blätter aufgeteilt, Zellen über 32 767 Zeichen gekürzt, Hinweise im Ergebnis | HA-AU6 | besteht | Excel selbst nicht verfügbar |
| M11-k Ausgangsprojekt unverändert | – | widerlegt | – | – | – | – | – |
| H6-a Kompatibilität: 5 Kategorien, Ziel ≥ 5 Programme | Doku | bestätigt | – | Kompatibilitätsübersicht mit den fünf Kategorien | – | siehe `KOMPATIBILITAET.md` | Ziel ≥ 5 nach geltender AGENTS.md nicht erreichbar (nur PokerTrainer zulässig) |
| H6-b Abhängigkeit vom Textprotokoll | Erkennung ohne Protokoll ⇒ „ausgewertet“ ohne Hände | bestätigt | Hände nur aus dem Textprotokoll | Status „ohne Handübernahme“ statt „ausgewertet“ | HA-K1 | besteht | Programme ohne sichtbares Protokoll bleiben nicht unterstützt |
| H6-c „Nach grafischer Kalibrierung“ nicht nachgewiesen | – | bestätigt | Grammatik nur als JSON | keine | – | – | Kalibrierte Profile sind nach AGENTS.md „unbekannt“ und gesperrt; **Entscheidung nötig** |
| H5 | – | unklar | Prüfbericht fehlt | – | – | – | vermutlich M11-i |
| M10 | – | unklar | Prüfbericht fehlt | – | – | – | – |
| NEU-1 Kein historischer Import | Modul 08 nicht übernommen | bestätigt | Übernahmeregel R7 | keine | – | – | **Entscheidung**: Pflicht oder später (§ 11: optional) |
| NEU-2 Dublettenschutz Bild ↔ Import wirkungslos | Familien `env-pokerth` ≠ `pokerth` | bestätigt | Namensräume | keine (erst mit Import relevant) | – | – | wie NEU-1 |
| NEU-3 Kein oracle-Test im Handarchiv | – | bestätigt | Bestandstests nicht übernommen | Test ergänzt | HA-AU6 | besteht | – |

## Während der Korrektur gefunden

| Befund | Reproduktion | Status | Ursache | Korrektur | Regressionstest | Ergebnis | Verbleibende Einschränkung |
|---|---|---|---|---|---|---|---|
| L-H27 Neue Aufträge im Preload nicht zugelassen | Paketprüfung A1: „Auftrag nicht zugelassen: system/quelleNachweisen“ | bestätigt | zwei Zulassungslisten, nur eine ergänzt | Preload ergänzt | HA-K2-OP1 (schlägt mit altem Preload fehl) | besteht; Paketprüfung A1 bestanden | – |
| L-H28 Sicherung gleicher Bezeichnung in derselben Sekunde scheitert | Wiederherstellung einer /1-Sicherung: „Sicherungsdatei existiert bereits“ | bestätigt | Name nur aus Sekunde und Bezeichnung, vor der Sperre gewählt | Name unter der Schreibsperre, Zählsuffix | HA-AU5 (schlägt mit altem Stand fehl) | besteht | – |

## Gegenprüfung der Korrekturen (unabhängige zweite Prüfung je Gruppe)

| Befund | Reproduktion | Status | Ursache | Korrektur | Regressionstest | Ergebnis | Verbleibende Einschränkung |
|---|---|---|---|---|---|---|---|
| L-H29 Kurzer BB: ungecallter Rest als gewinnbarer Pot | 210 statt 170; Break-even 47,62 % statt 35,29 % | bestätigt | eigener Einsatz nicht auf den höchsten Beitrag der anderen begrenzt | wirksamer Call, Rückgabe ausgewiesen | HA-RM3 | besteht | – |
| L-H30 Equity hing von der Rechenzeit ab | „langsame Uhr“ ⇒ anderes Ergebnis | bestätigt | Zeitabbruch 250 ms | Abbruch nur nach Genauigkeit oder Durchgängen; mitgespeichert | HA-RM7 (schlägt mit altem Stand fehl) | besteht | Berichte rechnen länger |
| L-H31 Antes als Straßeneinsatz | Raise auf 3 BB ⇒ 3,1 BB | bestätigt | Ante im Straßeneinsatz | Ante nur im Pot | HA-RM7 | besteht | – |
| Gegenprüfung Statistik: Abdeckung je Kennzahl | Gelegenheiten 3-Bet 64 %, WTSD 54 % gegen VPIP 85 % | teilweise umgesetzt | – | Abdeckung je Basis (alle Beobachtungen / nur vollständige Hände) | HA-ST1 | besteht | nicht je einzelner Gelegenheit |
| L-H32 Blind als eigene Entscheidung | Fold in der Lücke ⇒ „im Pot“ | bestätigt | Blinds mitgezählt | nur echte Entscheidungen | HA-ST4 | besteht | Situation oft „unbekannt“ |
| L-H33 „belastbar“ ohne prüfbare Selektion | – | bestätigt | nur nachgewiesene Selektion sperrte | „unsicher (Selektion nicht prüfbar)“ | HA-ST2 | besteht | – |
| L-H35 Zusammenführung trotz gemeinsamer Hand | „Du“ + „Udo“: 106 statt 95 Hände | bestätigt | stärkster Gegenbeleg nicht geprüft | Ablehnung; `verify()` meldet Kreise | HA-ID2 | besteht | – |
| Gegenprüfung Identität: Regelwechsel wirkt nicht rückwirkend; neue generische Muster brechen bestehende stabile Schlüssel | Skripte der Gegenprüfung | bestätigt | Identität in den Rohhänden festgeschrieben | keine (dokumentiert) | – | – | betrifft nur Archive mit solchen Namen (PokerTrainer-Daten nicht) |
| L-H36 (1) Unterbrochene Berichte nicht nachgeholt | Code | bestätigt | – | nach jedem Aufnahmeende nachgeholt | – (nur Code) | – | ohne eigenen Test |
| L-H36 (2) Heap-Grenze des Auswertungsthreads wirkungslos (Electron) | Messung der Gegenprüfung: 512-MB-Grenze, Wachstum bis ≈ 3,9 GB, Abbruch der ganzen Anwendung | bestätigt (Gegenprüfung, Log liegt vor) | `resourceLimits` in Electron nicht durchgesetzt | **nicht korrigiert** – Vorschlag: eigener Prozess (`utilityProcess`) | – | – | **Architekturänderung, Abstimmung nötig**; Spitzen-RAM unter Windows (A9) offen |
| L-H36 (3) Schwache Regressionstests | W-V2 ohne `finally`, W-S3 ohne Prüfung | bestätigt | – | Tests verschärft, W-V4 neu | W-V2, W-V4, W-S3 | besteht | – |
| Gegenprüfung Abnahme: gemeinsamer Baustein von Programm und Messreferenz | `build-hand.js` in beiden | bestätigt | – | Abnahmekriterium „Unabhängigkeit der Referenz“ ergänzt | – | festgelegt | Messwerkzeug noch nicht unabhängig |
| Gegenprüfung Abnahme: FAT 2 rc.5 nannte PokerTH „autorisiert“ | Archiv p5 | bestätigt | Feld nie geprüft (H1) | durch H1 behoben; FAT 0.2.0 neu | – | – | – |
| Gegenprüfung Abnahme: Freigabekandidat rc.5 nie an E2/E1′ gemessen; keine Wiederholungsregel | Commits | bestätigt | – | Kriterien „Messung am freigegebenen Stand“ und „Wiederholung nur mit neuen Daten“ | – | festgelegt | – |
| Gegenprüfung Abnahme: `UEBERNAHME.md` behauptete unveränderte Referenzprüfungen | `git ls-tree 6b85b8c` | bestätigt | – | Doku berichtigt | – | – | Python-Gegenproben fehlen weiter |
| L-H37 Aufbewahrung hätte Aufzeichnungen mit „Kalibrierung erforderlich“ vorgeschlagen | Felddaten: Status „übernommen“ bei Ergebnis „kalibrierung-erforderlich“ | bestätigt | Status ohne Ergebnis geprüft | nur Ergebnis „ausgewertet“; Anzeige „übernommen ohne Daten“ | HA-SP4 | besteht | – |
| Gegenprüfung Speicher: Windows-Skalierung > 100 % liefert physische Pixel | – | nur unter Windows prüfbar | – | Hinweis in der Anleitung | – | – | Speicherbedarf unter Windows offen |
