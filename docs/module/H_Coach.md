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
