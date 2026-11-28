# Modul H – Coach und Ereignis-Schnittstelle (0.2.0, Entwicklungsfassung)

| Nr. | Punkt | Inhalt |
|---|---|---|
| 1 | Bezeichnung, ID | Coach, `PAI-H`; Schnittstelle `pai-events-v1` |
| 2 | Aufgabenbereich | Entscheidungssituationen des Spielers im eigenen PokerTrainer selbstständig bewerten, Empfehlung mit Begründung, Alternativen und Unsicherheit anzeigen und sprechen, veraltete Empfehlungen verwerfen, Entscheidungen nachbewerten, persönliches Fehlerprofil führen, Gegner aus abgeschlossenen Händen lernen. |
| 3 | Implementierte Funktionen | PokerTrainer 2.1.0 (Zweig `pai-schnittstelle`): `PT.paiBridge` mit `decisionEvent`, `actedEvent`, `handEvent`, `Sender` (BroadcastChannel); Einstellung „PAI-Schnittstelle" (Standard aus). PAI: `CoachSession` (`src/coach/session.js`), `computeDecision` (`compute.js`), `decisionEventsFromHand` (`replay.js`, Nachanalyse gespeicherter Hände), Oberfläche `app/` mit Web Worker. |
| 4 | Eingabedaten | Ereignisse `decision` (heroSeat, heroCards, board, street, button, sb, bb, seats{seat,id,name,start}, actions{st,s,t,a}), `acted` (tatsächliche Aktion), `hand` (öffentlicher Handdatensatz: aufgedeckte Karten, Gewinne). |
| 5 | Ausgabedaten | Anzeige und Sprache der Empfehlung; Verlauf mit Status (rechnet/angezeigt/veraltet/abgelehnt), Latenz, Bewertung (Gut/Kleiner Fehler/Fehler/Großer Fehler, EV-Verlust in BB); Fehlerprofil je Situation (Straße × Einsatz offen × Heads-up/Mehrwege). |
| 6 | Algorithmen | Ereignis → Nachspielen mit der **eigenen** Regel-Engine (`fromTrainerDecision`) → Strategie-Engine G im Worker → Anzeige; neue Entscheidung oder `acted` ⇒ Sprachabbruch und Status „veraltet"; Nachbewertung: EV-Verlust = EV(Empfehlung) − EV(gewählte Option, nächste angebotene Größe), Einstufung mit Toleranz 2 Standardfehler. |
| 7 | Mathematische Grundlagen | wie Modul G; Bewertungsschwellen 0,05 / 0,5 / 2 BB. |
| 8 | Abhängigkeiten | G (Engine), A (Regel-Engine, Adapter), D/I (Gedächtnis), F (ML-Fold-Schätzung; Standard an, abschaltbar; ohne F arbeitet der Coach mit dem Strategiemodell allein). Der PokerTrainer hängt nicht von PAI ab (einseitiger Kanal). |
| 9 | Technologien | BroadcastChannel (gleiche Herkunft), Web Worker (Modul), Web Speech API (de-DE), IndexedDB, Web Locks API. |
| 10 | Leistungsfähigkeit | E2E (Chrome headless): Median 32 ms, Maximum 69 ms vom Ereignis bis zur Empfehlung (12 Entscheidungen); Beispielsituation 104 ms; Node-Test über 195 Trainer-Ereignisse: alle < 2 s. |
| 11 | Bekannte Schwachstellen | Nachbewertung misst gegen das eigene Modell (nicht gegen eine objektive Wahrheit); nicht angebotene Größen werden der nächsten Option zugeordnet; Sprachqualität hängt von der installierten Stimme ab; der Coach rechnet nur, solange die PAI-Seite geöffnet ist. |
| 12 | Nutzungsgrenzen | Nur Hände des eigenen PokerTrainers über die direkte Schnittstelle. Keine Bilderkennung, keine fremden Clients, keine Empfehlungen außerhalb der eigenen Trainingsumgebung. |
| 13 | Fehlerbehandlung | Unbekannte Version/Typ verworfen und gezählt; widersprüchliche Ereignisse „abgelehnt" mit Grund, nie geraten; Worker-Fehler protokolliert; ohne IndexedDB Betrieb im Arbeitsspeicher. |
| 14 | Datenschutz | Ereignisse enthalten nur Wissen des Spielers (Test im PokerTrainer: Felder und Kartenlecks); Daten bleiben im Browser; keine Server. |
| 15 | Erweiterungen | Größen-genaue Nachbewertung (Neuberechnung mit der gewählten Größe), Lernziele aus dem Fehlerprofil, Übungen aus schwachen Situationen. |
| 16 | Automatisierte Tests | `tests/unit/coach.test.js` (C1–C8), `tests/unit/bridge.test.js` (H1–H5), `tests/e2e.mjs` (27 Prüfungen), PokerTrainer `tests/run.js` „PAI-Schnittstelle" (818 Prüfungen). |
| 17 | Erreichte Ergebnisse | 195/195 Trainer-Entscheidungen exakt nachgespielt (Pot, Call-Betrag, Raise-Grenzen); E2E 27/27; PokerTrainer-Suite 42/42. |
| 18 | Version | 0.2.0 (Entwicklungsfassung); PokerTrainer 2.1.0 auf Zweig `pai-schnittstelle` |
| 19 | Quellcode | `src/coach/`, `app/`; PokerTrainer `assets/js/engine/pai-bridge.js`, Hooks in `assets/js/ui/app.js` |
| 20 | Für Nichtprogrammierer | Der PokerTrainer meldet PAI jede eigene Entscheidung – nur mit dem, was man am Tisch selbst sieht. PAI rechnet unabhängig vom eingebauten Trainer-Coach, zeigt und spricht seine Empfehlung und verwirft sie sofort, wenn man schon gehandelt hat. Danach wird die tatsächliche Entscheidung bewertet; daraus entsteht eine Liste der eigenen typischen Fehler. |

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
