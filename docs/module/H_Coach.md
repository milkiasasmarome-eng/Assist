# Modul H – Coach, Oberfläche und Ereignis-Schnittstelle (0.4.0, Entwicklungsfassung)

| Nr. | Punkt | Inhalt |
|---|---|---|
| 1 | Bezeichnung, ID | Coach und Analyseoberfläche, `PAI-H`; Schnittstelle `pai-events-v1` |
| 2 | Aufgabenbereich | Entscheidungssituationen des Spielers im eigenen PokerTrainer selbstständig bewerten, Empfehlung mit Begründung, Alternativen und Unsicherheit anzeigen und sprechen, veraltete Empfehlungen verwerfen, Entscheidungen nachbewerten, persönliches Fehlerprofil und Analysehistorie führen, Gegner aus abgeschlossenen Händen lernen. Seit 0.4.0 außerdem technische Transparenz: aktive Strategie (Standard oder Rückfall ohne ML, mit Grund), Zustand des ML-Modells, Modellregister mit Prüfsummen und Rückkehr zu einer validierten Version, Vergleich früherer Strategie- und Modellversionen, Hypothesenstatus, Datenbankdiagnose, Modulübersicht A–K. |
| 3 | Implementierte Funktionen | PokerTrainer 2.1.0 (Zweig `pai-schnittstelle-2.1`): `PT.paiBridge` mit `decisionEvent`, `actedEvent`, `handEvent`, `Sender` (BroadcastChannel); Einstellung „PAI-Schnittstelle“ (Standard aus). PAI: `CoachSession` (`src/coach/session.js`), `computeDecision` (`compute.js`, setzt `result.config`), `decisionEventsFromHand` (`replay.js`), Oberfläche `app/` mit acht Ansichten (Dashboard, Coach, Trainingsanalyse, Gegnergedächtnis, Modelle, Versionen, Datenverwaltung, Systemübersicht) in Kompakt- und Expertenansicht; Web Worker `app/coach-worker.js` (Berechnung, Zustand des ML-Modells, Prüfsummen, Rückkehr im Register); `tools/ui-vergleich.js` (Vergleichsdaten aus Ergebnisdateien). |
| 4 | Eingabedaten | Ereignisse `decision` (heroSeat, heroCards, board, street, button, sb, bb, seats{seat,id,name,start}, actions{st,s,t,a}), `acted` (tatsächliche Aktion), `hand` (öffentlicher Handdatensatz: aufgedeckte Karten, Gewinne). Außerdem: Strategie-Konfiguration `src/strategy/config.js` (`STANDARD`, `FALLBACK`, `configFor`), Modellregister `models/registry.json` mit Modelldateien, Vergleichsdaten `app/data/vergleich.json`, Gegnergedächtnis (IndexedDB). |
| 5 | Ausgabedaten | Anzeige und Sprache der Empfehlung; Kennzeichnung der verwendeten Konfiguration je Entscheidung (`result.config`: Strategie, ML-Modell, Rückfall, Regel, Kalibrator, genutzte Muster); Verlauf mit Status (rechnet/angezeigt/gehandelt/veraltet/abgelehnt), Latenz, Bewertung (Gut/Kleiner Fehler/Fehler/Großer Fehler, EV-Verlust in BB); Fehlerprofil je Situation; gespeicherter Auszug `coachSnapshot` (höchstens 200 bewertete Entscheidungen über Sitzungen hinweg, seit 0.4.0 mit Zeitpunkt, Strategie, ML-Modell, Rückfall). |
| 6 | Algorithmen | Ereignis → Nachspielen mit der **eigenen** Regel-Engine (`fromTrainerDecision`) → Strategie-Engine G im Worker → Anzeige; neue Entscheidung oder `acted` ⇒ Sprachabbruch und Status „veraltet“ bzw. „gehandelt“; Nachbewertung: EV-Verlust = EV(Empfehlung) − EV(gewählte Option, gewählte Größe nachgerechnet), Einstufung mit Toleranz 2 Standardfehler. Konfiguration: `configFor(ML-Modell nutzbar)` – nutzbar nur bei Quelle `active` des Registers; Zustand des ML-Modells aus den Meldungen von Register und Vorhersage-API (geladen / fehlt / beschädigt / nicht verfügbar / aus). Statuskategorien der Gegneranalyse: Abbildung der Felder aus `src/patterns` (siehe 0.4.0 unten). |
| 7 | Mathematische Grundlagen | wie Modul G; Bewertungsschwellen 0,05 / 0,5 / 2 BB; angezeigte Intervalle: Equity und EV ± 1,96 Standardfehler der Monte-Carlo-Schätzung, adaptive EV-Spanne aus den 95-%-Grenzen der Gegnerparameter, Kennzahlen mit Wilson-95-%-Intervall (Modul D). |
| 8 | Abhängigkeiten | `src/coach`: G (Engine, Konfiguration, Kalibrator), A (Regel-Engine, Adapter) – laut `tools/deps.js` keine weiteren Module. Oberfläche `app/` (nicht von `tools/deps.js` erfasst): D/I (Gedächtnis, IndexedDB), E (gezielte Muster, Bruchpunkte), F (Modellregister, ML-Brücke im Worker), Basis. Der PokerTrainer hängt nicht von PAI ab (einseitiger Kanal). |
| 9 | Technologien | BroadcastChannel (gleiche Herkunft), Web Worker (Modul), Web Speech API (de-DE), IndexedDB, Web Locks API, localStorage (Einstellungen, lokale Rückkehr im Modellregister). Nur für Tests: playwright-core, axe-core (devDependencies). |
| 10 | Leistungsfähigkeit | Testprotokoll (E2E 27.11.2026, Chrome headless): Beispielsituation 307 ms, über die Schnittstelle Median 71 ms, Maximum 88 ms (12 Entscheidungen); gemeinsamer E2E-Test mit dem PokerTrainer: Median 75 ms, p95 136 ms. Ziel ≤ 2 s. |
| 11 | Bekannte Schwachstellen | Nachbewertung misst gegen das eigene Modell (nicht gegen eine objektive Wahrheit); Sprachqualität hängt von der installierten Stimme ab; der Coach rechnet nur, solange die PAI-Seite geöffnet ist; die Rückkehr im Modellregister gilt nur im jeweiligen Browser; der Versionsvergleich zeigt nur Läufe mit Ergebnisdatei und muss nach neuen Läufen neu erzeugt werden; Bedienung mit einem echten Screenreader und Hörtest der Stimme sind nicht geprüft (offen). |
| 12 | Nutzungsgrenzen | Nur Hände des eigenen PokerTrainers über die direkte Schnittstelle. Keine Bilderkennung, keine fremden Clients, keine Empfehlungen außerhalb der eigenen Trainingsumgebung. |
| 13 | Fehlerbehandlung | Unbekannte Version/Typ verworfen und gezählt; widersprüchliche Ereignisse „abgelehnt“ mit Grund, nie geraten; Worker-Fehler protokolliert; ohne IndexedDB Betrieb im Arbeitsspeicher mit sichtbarer Warnung; ML-Modell fehlt oder beschädigt ⇒ validierter Rückfall `FALLBACK` mit sichtbarem Grund (Kopfzeile, Dashboard, Coach-Karte, Ansicht „Modelle“); Register oder Vergleichsdaten nicht ladbar ⇒ Meldung statt Anzeige. |
| 14 | Datenschutz | Ereignisse enthalten nur Wissen des Spielers (Test im PokerTrainer: Felder und Kartenlecks); Daten bleiben im Browser; keine Server. Die lokale Rückkehr speichert nur das Modellregister (Metadaten der Modelle), keine Spielerdaten. |
| 15 | Erweiterungen | Lernziele aus dem Fehlerprofil, Übungen aus schwachen Situationen, Export der Analysehistorie (CSV), Rückkehr auch für Strategie-Konfigurationen (derzeit nur ML-Modelle). |
| 16 | Automatisierte Tests | `tests/unit/coach.test.js` (C1–C9), `tests/unit/bridge.test.js` (H1–H7), `tests/unit/v04-oberflaeche.test.js` (V4-U1 Vergleichsdaten = Ergebnisdateien, V4-U2 Analysehistorie), `tests/e2e.mjs` (Oberfläche, Chrome headless), `tests/a11y.mjs` (axe-core in allen Ansichten, Logik der Sprachausgabe), `tests/e2e-integration.mjs` (mit dem PokerTrainer), PokerTrainer `tests/run.js` „PAI-Schnittstelle“. |
| 17 | Erreichte Ergebnisse | Testprotokoll (27.11.2026): 195/195 Trainer-Entscheidungen exakt nachgespielt (H1), E2E 37/37, gemeinsamer E2E 15/15. Arbeitspaket 14 (`tests/results/e2e.json`, `tests/results/a11y.json`): siehe Abschnitt „Änderungen in 0.4.0“. |
| 18 | Version | 0.4.0 (Entwicklungsfassung, nicht freigegeben); PokerTrainer 2.1.0 auf Zweig `pai-schnittstelle-2.1` |
| 19 | Quellcode | `src/coach/session.js`, `compute.js`, `replay.js`; `app/index.html`, `app/main.js`, `app/coach-worker.js`, `app/app.css`, `app/data/vergleich.json` (erzeugt von `tools/ui-vergleich.js`); PokerTrainer `assets/js/engine/pai-bridge.js`, Hooks in `assets/js/ui/app.js` |
| 20 | Für Nichtprogrammierer | Der PokerTrainer meldet PAI jede eigene Entscheidung – nur mit dem, was man am Tisch selbst sieht. PAI rechnet unabhängig vom eingebauten Trainer-Coach, zeigt und spricht seine Empfehlung und verwirft sie sofort, wenn man schon gehandelt hat. Danach wird die tatsächliche Entscheidung bewertet; daraus entsteht eine Liste der eigenen typischen Fehler. Die Oberfläche sagt jederzeit offen, mit welcher Strategie und welchem Modell gerechnet wird, wie gut diese Fassung in den Tests war und – falls das Lernmodell fehlt – dass eine einfachere, schwächere Rückfallstrategie läuft und warum. |

## Änderungen in 0.3.0 (27.11.2026)

- Coach mit Standardkonfiguration 0.3.0 (`src/strategy/config.js`): Robustheitsregel, Re-Raise-Modell, validierte Fold-Kalibrierung,
  belastbare gezielte Muster; Anzeige der Konfiguration und der tatsächlich verwendeten Muster (nur Gegner im Pot, C-12).
- Oberfläche: Langzeitgedächtnis und aktuelle Relevanz nach Pausen (Anzahl Pausen gesamt, C-11), zeitliche Entwicklung (VPIP/PFR je
  Abschnitt, zwischengespeichert), gezielte Muster mit Beleglage (inkrementell), technische Diagnose, Modellvergleich einschließlich
  neuer Gegner, Stichprobenprüfung mit Versatz, Import historischer Handdaten mit Pflichtbestätigung und Pseudonymisierung,
  Sicherung vor einer Formatmigration zum Herunterladen (C-16), Trainingshände aus Trainer-Sicherungen werden nicht übernommen (C-7).
- Kopplung mit dem PokerTrainer: Zweig `pai-schnittstelle-2.1` auf aktuellem `main` (Entwurfs-Pull-Request), gemeinsamer E2E-Test
  `tests/e2e-integration.mjs`.
- Weiterhin offen: Hörtest der Sprachausgabe und Test mit einem Screenreader (nur logisch bzw. über ARIA-Attribute geprüft).

## Integration 0.4.0 (27.11.2026, Arbeitspaket 13, Entwicklungsfassung)

Kompatibilität mit festen PokerTrainer-Ständen, Einzelheiten und Kompatibilitätsmatrix in `docs/INTEGRATION_BERICHT_0.4.md`.

| Stand (Zweig) | Commit | Version | Echtzeit-Schnittstelle `pai-events-v1` | Sicherung / Handformat | Ereignisstrom „PokerTrainer-Ereignisse“ |
|---|---|---|---|---|---|
| `pai-schnittstelle-2.1` | db0e80f | 2.1.0 | ja | Version 3 / 1 | nein |
| `main` | 270ed7e | 2.1.0 | nein | Version 3 / 1 | nein |
| `entwicklung-2.2` | 0dbb859 | 2.2.0 (nicht freigegeben) | nein | Version 3 / 1 (neu: `learning.pp`) | Schema 1 |
| `entwicklung-2.3` | 3cb136d | 2.3.0 (in Arbeit) | nein | Version 3 / 1 | Schema 1 |

- **Echtzeit-Coach** nur mit `pai-schnittstelle-2.1`. `main`, 2.2 und 2.3 enthalten die Schnittstelle nicht; dort arbeitet PAI über
  die Sicherung (Gedächtnis, Nachanalyse) und ab 2.2 über den Ereignisstrom (Nachanalyse). Portierungsvorschlag für 2.3.0 (nur als
  Patch, nicht im Trainer-Repository): `docs/patches/pokertrainer-2.3.0-pai-schnittstelle.patch`; er unterdrückt Ereignisse während
  des Vorher-Nachher-Tests des Trainers (sonst flössen PAI-Empfehlungen in dessen Messung ein).
- **Neu in PAI:** Adapter `src/data/adapters/pokertrainer-events.js` (`fromPokerTrainerEvents`) für den Ereignisstrom Schema 1 und
  `decisionEventsFromTrainerEvents` (`src/coach/replay.js`) mit Abgleich gegen die eigene Regel-Engine (Pot, Call-Betrag,
  Raise-Grenzen). Gelesen wird nur der beobachtete Zustand (`observed.publicView`, Positivliste); nicht gelesen werden der Kanal
  `pokertrainer-coach`, die Gegnerwerte des Trainers (`observed.opponents`), `afterHand` und `handRecord` (ohne Zeitstempel, nicht
  sprechende ID ⇒ für das Gedächtnis ungeeignet; Hände ins Gedächtnis weiter über Sicherung oder Live-Schnittstelle). Abgelehnt mit
  Grund: verdeckte Karten (auch unter anderem Feldnamen), `oracle`, spätere Boardkarten oder Aktionen, gefüllter Kanal `pai`,
  unbekannte Felder, falsche Prüfsumme, unbekannte Schema-Version.
- **Sicherungsadapter:** meldet die nachgerechnete Prüfsumme des Trainers (`meta.checksum`: ok/abweichend/fehlt); abgelehnt wird
  weiterhin je Hand nach eigener Prüfung.
- **Tests:** `tests/unit/v04-integration.test.js` (I1–I7, Fixtures aus PokerTrainer 2.3.0, mit Mutationsprobe), Kompatibilitätstest
  je Stand `tests/compat-pokertrainer.mjs` (Generator `tests/compat/pt-generate.cjs` in eigenem Prozess, Laufzeittrennung),
  `tests/e2e-integration.mjs` hält Commit, Version und Schnittstelle des Stands fest und führt ohne Schnittstelle die davon abhängigen
  Prüfungen als „nicht anwendbar“ (vorher wären leere Ereignislisten als bestanden gezählt worden), `tests/compat/pt-prepost-silence.mjs`
  für den Portierungsvorschlag.
- **Ergebnisse (unter Last):** Kompatibilitätstest je Stand ohne Fehlschlag (S21/M je 14 bestanden + 4 nicht anwendbar, E22/E23 je
  18 bestanden); Browser-Test S21 15/15, M/E22/E23 je 4 bestanden + 11 nicht anwendbar, Portierungsvorschlag 15/15 und
  Vorher-Nachher-Test 5/5; Trainer-eigener Test `tests/pai-integration.mjs` (E23) 13/15 (Prüfung 7 lastabhängiger Trainer-Coach,
  Prüfung 10 veraltete Suchzeile; Vorschlag `docs/patches/pokertrainer-2.3.0-pai-integrationstest.patch`).
- **Unabhängigkeit:** Trainer-Coach und PAI-Empfehlung bleiben getrennte Rechnungen; Equity (exakt), Handbewertung, Pot Odds und
  VPIP/PFR beider Engines stimmen an festen Situationen überein; die Empfehlungen selbst unterscheiden sich modellbedingt
  (beschreibender Vergleich im Bericht).


## Änderungen in 0.4.0 – Arbeitspaket 14: Bedienbarkeit und technische Transparenz (27./28.11.2026)

**Strategie und ML-Nutzung folgen der Engine (Prüfbefund B4).** Maßgeblich ist allein `result.config` aus `src/coach/compute.js`
({strategy, label, validated, fallback, mlModel, robustRule, reraise, features, calibration, targeted}). Vor der ersten Entscheidung
meldet der Rechen-Worker mit jeder Antwort `engine` = `engineConfig(ml).config` – dieselbe Funktion, aus der `computeDecision` die
Konfiguration baut, ausgewertet mit dem tatsächlich geladenen ML-Objekt. „ML aktiv (Modell)“ erscheint nur, wenn die letzte
Entscheidung laut `result.config` mit ML gerechnet hat (fallback = aus, mlModel gesetzt) und die nächste mit derselben Konfiguration
rechnet; vorher heißt es „ML-Modell … geladen, noch keine Entscheidung“. Bei `fallback = true` zeigen Kopfzeile, Dashboard,
Coach-Karte und die Ansicht „Modelle“ „Rückfall ohne ML (validiert: …)“ mit Grund (ML abgeschaltet, Modell fehlt, beschädigt, nicht
verfügbar, geladen, aber nicht das konfigurierte Modell laut `mlMatches`, oder „ML wird vorbereitet (Rückfall ohne ML)“, solange die
ML-Profile aus den gespeicherten Händen aufgebaut werden – Prüfbefund C H-1). Die Ansicht „Modelle“ hat die Zeile „Von der
Engine verwendet“, die Systemübersicht die Diagnose „verwendete Konfiguration (result.config)“ mit allen Feldern der letzten und
der nächsten Entscheidung (auch künftig hinzukommende Felder). Logik in `src/coach/status.js` (reine Funktionen).
*Vorher:* Die Oberfläche leitete die Strategie aus dem Ladezustand ab (`configFor(Zustand === 'geladen')`). Seit Prüfbefund B3 rechnet
die Engine mit einem geladenen, aber anderen Modell ohne ML – angezeigt wurde trotzdem der Standard mit ML. Der frühere
Oberflächentest prüfte sogar das alte Verhalten („Coach nutzt die Vorversion“). Regressionstests: Unit V4-U4/V4-U4b (mit Gegenprobe
der alten Regel, falscher Prüfsumme und Vorbereitungsphase) und E2E „Prüfbefund B4: anderes Modell geladen …“ (Register der
Strategie liefert eine andere aktive Version).

**ML-Modell und Register (Prüfbefund C M-4, N-5).** Angezeigt wird das Modell der Konfiguration so, wie `mlMatches` es prüft:
„ensemble-v8@0.2 (Register models/ref-0.2.0, Prüfsumme 34a429dd…)“, dazu Zustand, geladene Version, „Von der Engine verwendet“ und
die Vorhersagefehler der ML-Brücke zur Laufzeit (`runtimeErrors`, auch in der Diagnose und – falls > 0 – auf der Coach-Karte). Das
Hauptregister `models/registry.json` erscheint getrennt („aktiv dort: gbm-v6“, von der Strategie 0.4.0 nicht verwendet).
„Prüfsummen prüfen“ prüft beide Register. „Zur validierten Vorversion zurückkehren“ (`ModelRegistry.rollback`) wirkt nur im
Hauptregister und nur in diesem Browser; die Empfehlungen ändern sich dadurch nicht. Welches Modell die Strategie nutzt, legt in
0.4.0 die Konfiguration fest (Übernahmeregel 3), nicht ein Übernahmekriterium des Registers.

**Versionen.** Überblick 0.1.0 – 0.4.0 und alle vorhandenen Messläufe (derzeit `test4`, `robstudy`, `test3`, `test2`) mit Varianten,
Engine, ML-Modell, Regel, BB/100 und 95-%-Intervall in Worten, Kriterien bzw. gepaarten Vergleichen. Datenquelle
`app/data/vergleich.json` (Format `pai.ui-vergleich/2`), erzeugt von `tools/ui-vergleich.js` ausschließlich aus
`tests/results/**/ergebnis.json` und `tests/results/strategy/R2c.json` (SHA-256 je Quelle). Zuordnung der Varianten zu Versionen
(`VERSIONS`): 0.1.0 = `pai-010`; 0.2.0 = Engine `pai-g-0.2.1` mit `ensemble-v8`; 0.3.0 = Engine `pai-g-0.3.0`, Regel `ctx`, `gbm-v6`,
Kalibrator 0.3.0; **0.4.0 = `pai-040` nur aus dem Abschlusstest `test5` – solange dessen Ergebnisdatei fehlt, „ausstehend“ ohne
Zahlen** (Validierungsläufe `val04` sind Entwicklungsdaten). Hypothesen des Abschlusstests (`hypotheses`) werden wie Kriterien
angezeigt. Test V4-U1/V4-U6 und `node tools/ui-vergleich.js --check` schlagen fehl, wenn die Datei nicht zu den Ergebnisdateien passt.

**Unsicherheit in Alltagssprache.** Coach: „Equity wahrscheinlich zwischen … und … (Simulation mit N Stichproben gegen K Gegner)“,
Erwartungswert der Empfehlung als Spanne, Spanne bei vorsichtiger bis optimistischer Auslegung der Gegnerdaten, Datenbasis je Gegner
(Hände im Gedächtnis). Gegnergedächtnis: Kennzahlen „in Worten“ (x von n Gelegenheiten, wahrscheinlicher Bereich, Belastbarkeit).

**Hypothesenstatus und Beleglage.** Sechs Statuskategorien mit Legende (beobachtet, geschätzt, unbestätigt, belastbar gestützt,
widersprüchlich, nachhaltige Veränderung), abgebildet aus vorhandenen Feldern. Für gezielte Muster zusätzlich die **Beleglage** aus
`src/patterns/targeted.js` (`evidenceState`/`evidence`): vorhanden · ausgeschlossen – nicht vorhanden · verändert · unzureichende
Daten · widersprüchlich, je Muster mit bekannten Premium-Fällen, unbekannten Karten, **Fällen seit der Schlussfolgerung**
(`evidence.sinceConclusion`), **Zeit seit dem letzten bestätigenden Fall** (`evidence.lastConfirmingAt`, „vor …“), oberer Grenze der
Rate und einer Erklärung in Worten. „Unzureichende Daten“ wird ausdrücklich als „weder belegt noch ausgeschlossen – nicht „nicht
vorhanden““ erklärt und anders dargestellt (gepunkteter Rahmen, kursiv) als „ausgeschlossen“ (Doppelrahmen, obere Grenze unter der
Relevanzgrenze). Die beiden neuen Felder in `targeted.js` sind rein berichtend; Status, E-Werte und Schlussfolgerungen bleiben
bitgleich (Fingerabdrücke 0.3.0, Test V4-M1b).

**Weitere Anzeigen.** Analysehistorie (diese und frühere Sitzungen, je Entscheidung Strategie, ML-Modell, Rückfall; der gespeicherte
Auszug behält frühere Sitzungen – vorher gingen sie beim ersten Speichern einer neuen Sitzung verloren), Gedächtnisstatus auf dem
Dashboard (Speicherort, letzte Integritätsprüfung), Datenbankdiagnose (Speicher- und Profilformat, Zählwerte, Schreibzähler,
übersprungene beschädigte Datensätze, letzte Prüfung, Speicherprotokoll auf Abruf), Modulübersicht A–K mit Verweis auf die
Pflichtangaben dieser Dokumentation.

**Barrierefreiheit.** Landmarken korrigiert (Hauptbereich war durch `role="tabpanel"` keine Landmarke, die Navigation durch
`role="tablist"` keine Navigation), unsichtbare Überschrift je Ansicht (Gliederung h1 → h2 → h3), Beschriftung aller Formularfelder,
scrollbare Tabellen per Tastatur erreichbar (nur wenn sie tatsächlich scrollen), Kontraste, Link „Zum Inhalt springen“, Pos1/Ende
in der Registerleiste, „(empfohlen)“ bzw. „(aktiv)“ für Screenreader statt nur Fettdruck, Zustände nie nur über Farbe. Keine
Inline-Styles (CSP, L-26).

**Ergebnisse (ausgeführt am 28.11.2026, Chrome headless, parallel liefen Strategie-Simulationen):**

| Prüfung | Ergebnis |
|---|---|
| `npm test` | 286/286 bestanden, darunter `v04-oberflaeche.test.js` 7/7 (V4-U1…U6) |
| `node tests/e2e.mjs` | 60/60 bestanden (`tests/results/e2e.json`) |
| `node tests/a11y.mjs` vorher (Stand vor AP 14, 27.11.2026) | 48 Prüfungen, alle mit Verstößen: 222 Verstöße aus 7 Regeln, 1.115 Elemente (`tests/results/a11y-vorher.json`) |
| `node tests/a11y.mjs` nachher | 54 Prüfungen (8 Ansichten × Kompakt/Experte × hell/dunkel, Smartphone, „ML-Modell fehlt“), 0 Verstöße; manuell zu prüfen: Kontrast von 827 Elementen in 16 Prüfungen (von axe nicht bestimmbar) (`tests/results/a11y.json`) |
| Sprachausgabe (Logik, Ersatzobjekt für `speechSynthesis`) | 8/8 bestanden: Sprache de-DE und deutsche Stimme, deutscher Ansagetext, Abbruch bei neuer Entscheidung, eigener Aktion und Abschalten, veraltete Empfehlung nie gesprochen, Live-Region, Tastaturbedienung der Register |
| `node tools/ui-vergleich.js --check` | aktuell (4 Läufe; 0.1.0–0.3.0 gemessen, 0.4.0 ausstehend) |

**Offen (nicht ausgeführt, daher nicht geprüft – Nutzerhandlung nötig):** Bedienung mit einem echten Screenreader (NVDA, JAWS,
VoiceOver, TalkBack); Hörtest der deutschen Sprachausgabe (Verständlichkeit, Aussprache der Fachbegriffe, Tempo) – in dieser
Umgebung gibt es weder Audio noch Screenreader; manuelle Kontrastprüfung der von axe als „nicht bestimmbar“ gemeldeten Elemente.

## Pflichtangaben (Stand 0.4.0, Arbeitspaket 14, 28.11.2026)

Zehn Pflichtpunkte nach Arbeitspaket 14 (geprüft mit `node tools/module-docs.js --check` und Test V4-U3). Testergebnisse nur aus tatsächlich ausgeführten Läufen: `npm test` vom 28.11.2026 (286 Tests, Zählung je Datei mit `tools/test-files-reporter.mjs`, `tests/results/unit-files.json`); ältere Läufe sind mit Datum und Ergebnisdatei genannt und in diesem Arbeitspaket nicht wiederholt. Prüftabelle aller Module: [README.md](README.md).

| Nr. | Punkt | Inhalt |
|---|---|---|
| P1 | Zweck | Coach und Analyseoberfläche: Entscheidungen des Spielers im eigenen PokerTrainer selbst berechnen, anzeigen und sprechen, nach der eigenen Aktion nachbewerten, Gegner aus abgeschlossenen Händen lernen; Transparenz über verwendete Strategie, ML-Nutzung, Unsicherheit, Gedächtnis, Hypothesen, Versionen, Analysehistorie, Datenbank und Module. |
| P2 | Eingaben | Ereignisse `decision`, `acted`, `hand` der Schnittstelle `pai-events-v1` (BroadcastChannel, gleiche Herkunft, PokerTrainer-Zweig `pai-schnittstelle-2.1`); PokerTrainer-Sicherung bzw. Ereignisstrom für die Nachanalyse; Einstellungen des Nutzers; Ergebnisdateien über `app/data/vergleich.json`. |
| P3 | Ausgaben | Empfehlung mit Begründung und Unsicherheit in Worten, Sprachausgabe (de-DE, veraltete Ansagen werden abgebrochen), Live-Region für Screenreader, Nachbewertung (EV-Verlust, Fehlerprofil), gespeicherter Coach-Auszug mit Analysehistorie (Strategie, ML-Modell, Rückfall je Entscheidung), Anzeige von `result.config` vollständig in der Diagnose. |
| P4 | Schnittstellen | `CoachSession` (`onEvent`, `displayEntry`, `snapshot`, `restore`, `latency`, `errorProfile`; `session.js`); `computeDecision`, `engineConfig`, `mlUsable`, `bridgeHandToPai` (`compute.js`); `decisionEventsFromHand`, `decisionEventsFromTrainerEvents` (`replay.js`); `strategyStatus`, `usedMl`, `mlLabel`, `fallbackReason` (`status.js`, Prüfbefund B4); Worker-Befehle `decide`, `replay`, `observe`, `ml` (mit allen gespeicherten Händen zum Aufbau der ML-Profile, `primeMl`/`reprimeMl`), `ml-verify`, `ml-rollback` (nur Hauptregister) (`app/coach-worker.js`, jede Antwort mit `engine` = Konfiguration der nächsten Entscheidung und `runtimeErrors`). |
| P5 | Abhängigkeiten | Laut `node tools/deps.js` (28.11.2026): `src/coach` importiert A (2) und G (5); die App (`app/`) nutzt zusätzlich C (Karten), D/I (Gedächtnis, Backends), E (gezielte Muster, Bruchpunkte) und F (Register). Keine Laufzeitbibliotheken; Tests mit `playwright-core` und `axe-core` (Dev-Abhängigkeiten). |
| P6 | Verfahren (method) | Zeigt die Kennzeichnung der Ergebnisse unverändert: Empfehlung `model` (vereinfachtes Modell, nie „GTO“), Equity `monte-carlo` mit Intervall in Worten; „ML aktiv“ nur, wenn `result.config` ML ausweist (fallback = aus, mlModel gesetzt); Rückfall als „Rückfall ohne ML (validiert: …)“, während des Aufbaus der ML-Profile „ML wird vorbereitet (Rückfall ohne ML)“. |
| P7 | Grenzen | Nachbewertung misst gegen das eigene Modell; Echtzeit-Coach nur mit dem PokerTrainer-Zweig `pai-schnittstelle-2.1` (andere Stände: Sicherung/Ereignisstrom für die Nachanalyse); keine Bildschirmerfassung, keine fremden Plattformen; Analysehistorie höchstens 200 bewertete Entscheidungen; Zeitangaben „vor …“ beruhen auf den Zeitstempeln der Hände und der Uhr des Geräts. |
| P8 | Tests mit Ergebnis | `npm test` 28.11.2026: `coach.test.js` 9/9, `bridge.test.js` 7/7, `v04-oberflaeche.test.js` 7/7 (V4-U1…U6, darunter B4-Regression V4-U4), `v04-integration.test.js` 7/7, `v04-review-c.test.js` 4/4 (Prüfbefund C H-1/M-2) – alle bestanden. Oberflächentest `node tests/e2e.mjs` 28.11.2026: 60/60 bestanden; Barrierefreiheit `node tests/a11y.mjs` 28.11.2026: 54 Prüfungen (8 Ansichten × Kompakt/Experte × hell/dunkel, Smartphone, „ML-Modell fehlt“), 0 Verstöße; manuell zu prüfen: Kontrast von 827 Elementen in 16 Prüfungen (von axe nicht bestimmbar); Sprachausgabe (Logik, Ersatzobjekt) 8/8 bestanden. Gemeinsamer Test mit dem PokerTrainer (`tests/e2e-integration.mjs`) zuletzt 28.11.2026 00:18 UTC 15/15 (`tests/results/e2e-integration.json`), hier nicht erneut ausgeführt. Echter Screenreader- und Hörtest: nicht ausgeführt. |
| P9 | Konfiguration | Einstellungen je Browser (`localStorage` `pai-settings`): Modus robust/base/adaptive (Standard aus `STANDARD.mode`), Stichproben 200–20.000 (Standard 1.500), ML-Fold-Schätzung an/aus, Sprachausgabe an/aus, Tempo 0,7–1,5, Expertenansicht; Ziel-Antwortzeit `TARGET_MS` = 2.000 ms; Kanal `CHANNEL` = `pai-events-v1`; Vergleichsdaten aus `tools/ui-vergleich.js`. |
| P10 | Offene Punkte | **Nutzerhandlung nötig:** Bedienung mit einem echten Screenreader (NVDA, VoiceOver, TalkBack) und Hörtest der deutschen Sprachausgabe – beides offen, nicht als bestanden gewertet; manuelle Kontrastprüfung der Elemente, die axe als „nicht bestimmbar“ meldet. Nach dem Abschlusstest `test5`: `node tools/ui-vergleich.js` erneut ausführen (0.4.0 wird dann „gemessen“). |
