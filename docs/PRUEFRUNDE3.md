# Dritte Prüfrunde (0.2.0-dev, Commit 760960d) – Befunde und Behebung

Drei unabhängige Prüfagenten haben den eingefrorenen Stand 760960d ohne Kenntnis der Entwicklungsentscheidungen geprüft und
jeden Befund mit einem ausgeführten Skript belegt. Die vollständigen Berichte mit Reproduktionen liegen außerhalb des
Repositorys in der Arbeitsumgebung; Zusammenfassung und Behebungsstand stehen hier. Regressionstests:
`tests/unit/review3-strategy.test.js` (Vorschläge des Strategieprüfers, unverändert übernommen),
`tests/unit/review3-ml.test.js` (Vorschläge des ML-Prüfers), `tests/unit/review3.test.js`, `tests/unit/bridge.test.js` H6–H7,
`tests/unit/coach.test.js` C9, `tests/e2e.mjs` (erweitert).

## Übersicht

| Prüfer | kritisch | hoch | mittel | niedrig |
|---|---|---|---|---|
| Strategie, Mathematik, Statistik | 0 | 3 | 6 | 9 |
| System, Datenbank, Sicherheit, Oberfläche, Doku | 0 | 2 | 12 | 15 |
| Machine Learning, Computer Vision | 0 | 0 | 6 | 7 |

## Strategie (Modul G, Coach-Bewertung, Validierung)

| Befund | Inhalt | Stand |
|---|---|---|
| S-H1 (hoch) | Call gegen einen Einsatz über dem eigenen Stack: Pot Odds und Call-EV mit nicht gewinnbarem Überschuss (72o callte mit 6,7 % Equity) | behoben: gewinnbarer Pot, Side-Pot-Abrechnung je Stichprobe |
| S-H2 (hoch) | keine Side Pots; nicht gecallter Überschuss als Einsatz gezählt (Side-Pot-Calls mit TT/JJ gefoldet) | behoben: `heroPayout` (Logik wie `HandState.settle`) |
| S-H3 (hoch) | Spieler hinter dem Helden gingen im Check/Call-EV immer bis zum Showdown, ohne zu bezahlen | behoben: sie verteidigen oder folden nach dem Gegnermodell |
| S-M1 | All-in-Gegner „foldete“ gegen einen Raise | behoben |
| S-M2 | ML-Fold-Rate umging die Robustheitsprüfung (lo = hi) | behoben: Unsicherheitsband mindestens ±0,10; nur Ecken „alle lo/alle hi“ bleiben eine dokumentierte Vereinfachung |
| C-M1 | „Fold, obwohl Check möglich“ wurde nicht bewertet | behoben |
| C-M2 | nicht angebotene Größen wurden der nächsten Option gleichgesetzt | behoben: Größe wird nachgerechnet (gleiche Stichproben), sonst „Größe nicht bewertet“ |
| V-M1 | Test-Pool nicht disjunkt zur Entwicklung, in R1 keine Strategiewechsel | neuer Test-Pool `test2` vor jedem Lauf festgelegt (Nachtrag 1 der Präregistrierung); `test` wird als „nicht vollständig unabhängig“ gekennzeichnet |
| V-M2 | K8 maß die Fold-Vorhersage des Basismodells statt des entscheidenden Modells | behoben |
| S-N1 | wahrgenommene Hero-Range schließt die eigenen Karten aus | offen (gering; Änderung hätte die laufenden Validierungsläufe vom ausgelieferten Code getrennt) |
| S-N2–S-N4 | grobe Annahmen (Limper-Fold 0,82, kalte Calls gegen 3-Bet), Größe fließt nicht in die Range, `callOpen` aus Lebenszeitwerten | dokumentiert (Modul G, Punkt 11), offen |
| V-N1 | River-Fehlerrate zählte Raises im Nenner | behoben |
| V-N2 | Tisch-CIs mit 4 Blöcken zu schmal (Überdeckung ≈ 86 %) | dokumentiert; Gesamt-CIs (40 bzw. 400 Blöcke) maßgeblich |
| V-N3 | K5 und K7 nicht ausgegeben | behoben |
| C-N1 | Toleranz „Gut“ mit unpaarigem SE zu groß in großen Pots | offen |
| H-N1 | Hypothesenbewertung setzte sortierte Eingaben voraus | behoben (sortiert selbst) |

Geprüft und korrekt (Auszug): legale Beträge und kein Fold bei möglichem Check in 35.372 Entscheidungen; absolute Nuts am River
nie gefoldet; EV-Formeln im Normalfall; EQ169 gegen eval7 (höchstens 1,97 Prozentpunkte); `fisherOneSided` gegen scipy
(rel. Fehler ≤ 2,9e-12); Hypothesen unter H0 mit Drift 2,5–4,3 %; `payoutRealizable` gegen Brute-Force (keine Abweichung);
Duplicate-Seeds wirksam; Oracle nur nachträglich; keine verdeckten Informationen in Entscheidungen.

## System (Gedächtnis, Schnittstelle, App, Doku)

| Befund | Inhalt | Stand |
|---|---|---|
| H-1 (hoch) | Rohsicherung fremder Speicherversion machte den Speicher unbenutzbar, App fiel still auf Arbeitsspeicher zurück | behoben: neuere Versionen abgelehnt, Migrationspfad geprüft; App zeigt den Fehler und kann die Datenbank löschen |
| H-2 (hoch) | alte Empfehlung nach der Aktion weiter als „Empfehlung“ angezeigt | behoben: Status „gehandelt“, Karte zeigt immer den neuesten Eintrag (auch „abgelehnt“) |
| M-1 | Cache behielt nach SQLite-Rollback ungespeicherte Hände | behoben |
| M-2 | `generation` bei Fehlern nicht erhöht, `clear()` außerhalb der Sperre | behoben (`clearAll`, Zähler nach Fehlern) |
| M-3 | Migration ohne Sperre | behoben |
| M-4 | Löschen bei offenem Leser blockiert; Klarname in `-wal` ohne Hinweis | teilweise: Warnung im Ergebnis bei fehlgeschlagener Verdichtung; Wartezeit bleibt (SQLite) |
| M-5 | aufgedeckte Karten gefoldeter Spieler angenommen | behoben (`validateHand`) |
| M-6, N-8 | widersprüchliche Ereignisse, verschachtelte Zusatzfelder | behoben (Positivlisten, Wertprüfung, Kartenprüfung) |
| M-7 | eigener Spieler als Gegner geführt | behoben: Handereignis enthält eigenen Platz und eigene Karten |
| M-8 | Trainer-Sicherung nach Schnittstellennutzung nur Konflikte | behoben: gleicher Inhalt ⇒ Dubletten; Konflikte im Protokoll |
| M-9 | Smartphone-Überlauf mit Inhalt | behoben (scrollbare Tabellen), E2E prüft alle Ansichten mit Inhalt |
| M-10 | Fokusverlust, keine Live-Region | behoben |
| M-11 | alle Profile bei jedem Ereignis gelesen | gemildert: Zwischenspeicher, gedrosseltes Neuzeichnen; eigene Übersichtstabelle offen |
| M-12 | Doku auf Stand 0.1.0 | behoben (README, Architektur mit erzeugter Matrix, Anleitung, Modul-Steckbriefe) |
| N-1, N-2 | zwei SQLite-Verbindungen im Prozess; lange Sperrabschnitte | behoben (Sperre je Datei, Teil-Importe à 5.000, `busy_timeout` 60 s) |
| N-3 | IndexedDB ohne Web Locks ungeschützt | dokumentiert |
| N-4 | `verify`/`exportBackup` ohne Sperre | behoben |
| N-5 | Coach-Daten: letzter Tab gewinnt, nicht in Sicherung | offen |
| N-6 | Hypothesen aus Sicherungen ungeprüft | offen |
| N-7 | Einstellungen ungeprüft; jede Seite derselben Herkunft kann senden | Einstellungen begrenzt; Herkunft dokumentiert (SECURITY.md) |
| N-9 | Unsicherheitsspanne verkehrt | behoben |
| N-10 | Barrierefreiheit (Tabs, h1, Kontrast „veraltet“) | weitgehend behoben (ARIA-Tabs mit Pfeiltasten, h1, Kennzeichnung über Text statt Deckkraft) |
| N-11 | Dateiname beim Import verloren | behoben |
| N-12 | Sicherung braucht Speicher proportional zur Datenmenge | offen |
| N-13 | `.gitignore` ohne Sicherungsdateien | behoben |
| N-14 | CI ohne E2E | behoben (E2E-Job); Langläufer und Modul B weiterhin lokal |
| N-15 | Architektur: App greift direkt auf den Speicher zu, doppelte Equity-Logik | teilweise (`clearAll`), offen |

## Machine Learning und Computer Vision

| Befund | Inhalt | Stand |
|---|---|---|
| F-1 | `canRaise` im ML-Kontext abweichend von der Regel-Engine | behoben |
| F-2 | `stack`/`limpers` abweichend vom Trainingskontext | behoben |
| F-3 | zweiter Rollback reaktivierte die zurückgenommene Version; `promote` ohne neue Prüfung | behoben |
| F-4 | NaN-Ausgaben ohne Rückfall | behoben |
| F-5 | Pfad mit Leerzeichen ⇒ stiller Rückfall; Ergebnis ohne Modellversion | behoben; Messwerkzeug bricht ab, wenn das Modell nicht geladen ist, und speichert die Version |
| F-6 | Toleranz für unbekannte Strategien schwach; Ensemble dort nicht besser als Bayes und schlechter kalibriert | dokumentiert; ML im Coach standardmäßig aus, Entscheidung über K6 |
| F-7–F-9 | Doku „nicht angebunden“, Mutationsprobe nicht im Repo, Bootstrap ohne Tisch-Cluster | Doku korrigiert; übrige offen |
| B-1 | Temperatur am Gitterrand, Sicherheit praktisch immer 1,0; K6 dadurch ohne Aussagekraft | dokumentiert: K6 „formal bestanden, ohne Aussagekraft“ |
| B-2 | Pot um Faktor 10 falsch gelesen und akzeptiert | bekannt (K8/K9 nicht bestanden), offen |
| B-3 | einige Kriterien nur auf Punktschätzung bestanden | dokumentiert |
| B-4, B-5 | Reproduzierbarkeitsprüfung nur einer Bedingung, fehlende Kriterien-Prüfsumme | offen |

Modul B ist nicht freigegeben und nicht an Coach oder Engine gekoppelt; die Befunde ändern daran nichts.
