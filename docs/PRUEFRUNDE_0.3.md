# Prüfrunde 0.3.0 – drei unabhängige Prüfagenten (27.11.2026)

Gegenstand: Zweig `entwicklung/0.3.0`, Stände f999af0 bis 7ad098a. Die Prüfer hatten nur Lesezugriff auf das Repository und
schrieben eigene Prüfskripte; jeder Befund ist mit einem nachvollziehbaren Gegenbeispiel belegt. Prüfbereiche:

- **A** – Mathematik, Statistik, Gegnergedächtnis (Relevanz nach Pausen, E-Werte, gezielte Muster, Szenarien, Kalibrierung, Auswertung)
- **B** – Strategie-Engine, Machine Learning, Messwerkzeuge (Re-Raise-Modell, Kalibrierung in der Engine, Regel `ctx`, Pools, Familien)
- **C** – Datenbank, Datensicherheit, Modul B, Oberfläche, Integration, CI

Folge: Der laufende Abschlusstest `test3` wurde für die betroffenen 0.3.0-Varianten abgebrochen; nach den Korrekturen wurden
Kalibrierungsdaten neu erhoben, die Kalibratoren neu angepasst und validiert, `test3`, Robustheitsstudie, Gedächtnisszenarien und
Skalierungstests neu ausgeführt (Nachträge zu den Präregistrierungen jeweils **vor** den neuen Läufen).

Status: **behoben** = Code geändert und Regressionstest; **dokumentiert** = als Grenze beschrieben, nicht geändert; **offen** = nicht behoben.

## Prüfer A

| Nr. | Schwere | Befund | Status | Test/Beleg |
|---|---|---|---|---|
| A-1 | hoch | Gitter-Prior in `compatibilityWeight` verfälscht (Gewicht alter Daten ≈ 0,88 statt ≈ 0,98 bei kurzen Pausen); Testerwartung V3-R3 war am Fehler ausgerichtet | behoben (exakte Prior-Zellen) | V3-R3 gegen scipy-Integration |
| A-2 | mittel | `uncertainty()` markiert jede Rückkehr nach ≥ 42 Tagen als „verändert“ | behoben (Rückgang gegenüber dem Vorwert) | V3-A2 |
| A-3 | mittel | isotone Kalibrierung: Randblöcke aus 1 Beobachtung | behoben (Mindestblockgröße 50, Neuanpassung) | Kalibrierungsbericht, V3-K1 |
| A-4 | mittel | erzwungene All-in-Calls zählen als „flat“ | behoben | V3-A4, V3-T3 |
| A-5 | mittel | S14 prüft Hashes nicht | behoben | Szenario S14 (Lauf 3) |
| A-6 | niedrig | Relevanzgewicht wird bei jeder Abfrage aus abgeklungenen Zählern neu berechnet ⇒ Rate wandert ohne neue Beobachtung | dokumentiert | Modul D |
| A-7 | niedrig | Auswertung: fehlende Zeiten = K2 bestanden; ungleiche Rohreihen still „nicht unterscheidbar“ | behoben | strategy-compare-03.js |
| A-8 | niedrig | Szenario-Code prüft weniger als die Kriterien (S7a, S7b, S12; S8c-Nulltyp nicht an der Grenze) | behoben bzw. dokumentiert (S8c) | Szenarien Lauf 3 |
| A-9 | niedrig | E-Wert: Auslöschung bei kleinen, Überlauf bei großen Werten | behoben (ln E) | Vergleich mit scipy |
| M-1 | methodisch | Kalibrierungs-Bootstrap über Tisch×Block bei nur 10 Gegnern zu optimistisch | behoben (zusätzlich Gegner-Cluster in der Übernahmeregel, Nachtrag 2) | Kalibrierungsbericht |
| M-2 | methodisch | „verändert“ prüft gegen die verschobene Grenze | dokumentiert | Modul E |
| M-3 | methodisch | `flatPremium` praktisch ohne Trennschärfe | dokumentiert | Modul E |
| M-4 | methodisch | Tisch-Intervall unterschätzt Streuung zwischen Besetzungen | behoben für K6/K8 (Nachtrag 1) | Strategie-Bericht |
| M-5 | methodisch | Doku „Modellmittelung“, implementiert ist E[w]-Einsetzen | dokumentiert (Doku korrigiert) | GEDAECHTNIS_KRITERIEN_0.3 |
| M-6 | methodisch | S7c vergleicht nur gegen „nur neue Hände“ | dokumentiert | Testprotokoll |

## Prüfer B

| Nr. | Schwere | Befund | Status | Test/Beleg |
|---|---|---|---|---|
| B-1 | hoch | Scheinanpassung ohne Gegnerdaten durch unterschiedliche Kalibratoren in Basis- und adaptiven Varianten (verfälscht K5–K7) | behoben (Kalibrator je Gegner; adaptive Kalibratoren nur auf angepasste Gegner) | V3-B1, V3-B1b |
| B-2 | hoch | isotone Ränder: Overfolder nicht ausnutzbar bzw. Fold-Wahrscheinlichkeit 0,98 aus einer Beobachtung | behoben (wie A-3) | Kalibrierungsbericht |
| B-3 | mittel | Regel `ctx` passt trotz negativer Grenzvarianten an | behoben | V3-B3 |
| B-4 | hoch | Preflop: 4-Bet-/5-Bet-Anteile auf alle Gegner (auch kalte) angewandt; kalte Spieler verteidigten mit ≈ 35 % aller Hände gegen 3-Bets (seit 0.2.0) | behoben (Rollen, Kennzahl `fourBetOpener`, `foldTo4Bet`) | V3-B4 |
| B-5 | mittel | Mehrweg nach Re-Raise: Calls anderer Gegner verschwanden, sichere Splits wurden aufgegeben | behoben | V3-B5 |
| B-6 | mittel | Re-Raise mit 1 Chip Rest | behoben (voller Mindest-Raise nötig) | V3-B6 |
| B-7 | niedrig | Raiser nach Sitznummer statt Handlungsreihenfolge | behoben | V3-B7 |
| B-8 | niedrig | Re-Raise gegen ein All-in des Helden gemeldet | behoben | V3-B6 |
| B-9 | niedrig | Postflop-3-Bets mit `raiseVsBet`/`checkRaise` | behoben (feste Anteile) | V3-B9 |
| B-10 | mittel | TiltBot erkennt Verluste mit Nachkauf nicht, Resets nach Gewinnen als Verlust | behoben (Rückruf `handEnd`) | V3-B10 |
| B-11 | niedrig | Tests prüfen weniger als ihr Name | behoben (neue Tests B-*, MimicBot, Tilt-Auslösung) | v03-review.test.js |
| B-12 | niedrig | 11 test3-Gegner verhaltensgleich mit ML-Testgruppe; Kommentar „nirgends sonst“ falsch; ML-Gruppe 27 statt 31 Spieler | dokumentiert (Kommentar korrigiert; Code der ML-Gruppe unverändert, weil seine Prüfsumme im Ergebnis steht) | pools-0.3.js, Modul F |
| B-13 | niedrig | Re-Raise-Wahrscheinlichkeit im Protokoll aus dem Basismodell | behoben | agent.js |
| Vorschlag | – | Gleichstände nur im Mittel exakt | umgesetzt (Aufteilung je Stichprobe) | t8: 0,077–0,080 statt 0,071–0,082 |
| Vorschlag | – | Kalibrierungsdaten nur aus gewählten Optionen | dokumentiert | Kalibrierungsbericht |
| Vorschlag | – | Variante `pai-030` ignorierte die Standardkonfiguration | behoben | strategy-eval-03.js |

## Prüfer C

| Nr. | Schwere | Befund | Status | Test/Beleg |
|---|---|---|---|---|
| C-1 | hoch | SQLite-Spieler-ID-Zwischenspeicher veraltet nach ROLLBACK/anderer Instanz ⇒ geteilte IDs, Löschung trifft fremde Hände | behoben (Zwischenspeicher je Schreibabschnitt, AUTOINCREMENT) | V3-C1, V3-C1b |
| C-2 | mittel | Klarname nach Löschung in der WAL-Datei trotz `compacted: true` | behoben (Ergebnis des Checkpoints geprüft, ehrliche Meldung; Browser: `null` mit Hinweis) | V3-C2 |
| C-3 | mittel | Sicherung vor Layout-Migration kann leer sein; `deletePlayer` erwähnt Sicherungen nicht | behoben (`VACUUM INTO` mit Zählprüfung, Zeitstempel, Warnung) | Code, manuell (c3c) |
| C-4 | mittel | Fortschreiben ohne Kopie: Leser sahen nie gespeicherte Zwischenstände | behoben (Kopie je Profil und Lieferung) | Code, Unit-Tests |
| C-5 | mittel | CI: Referenzzweig nicht auf dem Server; Referenzdatensatz durch `.gitignore` ausgeschlossen | behoben (Fallback auf `entwicklung/0.2.0` mit SHA-Prüfung; Datei versioniert) | tests.yml |
| C-6 | mittel | gezielte Muster und Verlauf bei jeder Hand aus allen Händen neu (bis 4,5 s) | behoben (inkrementell, Zwischenspeicher) | V3-C6 |
| C-7 | mittel | Trainingshände aus Trainer-Sicherungen verfälschen Profile | behoben | V3-C7 |
| C-8 | niedrig | Modul B: fehlende führende Ziffer („1“) wird nicht erkannt | **offen** (Modul B ist nicht freigegeben; eine Korrektur bräuchte einen weiteren unabhängigen Testsplit) | Modul B |
| C-9 | niedrig | beschädigter Datensatz bricht Sicherung, `handsOf`, Neuberechnung ab | behoben (überspringen und melden) | V3-C9 |
| C-10 | niedrig | `verifySample` ohne geprüftes Profil „ok“ | behoben | V3-C10 |
| C-11 | niedrig | höchstens 10 Pausen angezeigt | behoben (`epochsTotal`) | Code |
| C-12 | niedrig | Coach zählt Gegner statt verwendeter Muster | behoben | Code |
| C-13 | niedrig | neueres SQLite-Layout wurde herabgestuft | behoben | V3-C13 |
| C-14 | niedrig | verwaiste Spieler-Schlüssel nach `remove-hands` | behoben | V3-C14 |
| C-15 | niedrig | Reproduzierbarkeit von test2/test2b hängt von Systemschriften ab | dokumentiert (`vision/dataset/fonts-0.3.json` mit SHA-256; DM Sans als variable Standardinstanz) | Modul B |
| C-16 | niedrig | Browser-App: keine Sicherung vor Migration | behoben (Download in „Daten“) | Code |

## Was die Prüfer ausdrücklich bestätigt haben

Pot-Abrechnung im Re-Raise-Zweig (gegen `HandState.settle`), keine Oracle-Information in Entscheidungen, Ausrichtung der
Protokollindizes, Duplicate-Seeds, Zensierung nach fremdem Raise, Trennung der ML-Gruppen (keine Leckage), E-Wert-Fehlerkontrolle
(konservativ), t-Quantile und `r2c_stats.py`, Reproduktion von `fit.js`, Escaping und CSP der Oberfläche, Unveränderlichkeit der alten
Vision-Bilder, keine Kopplung von Modul B an Coach oder Engine, Feld-Positivliste der Trainer-Schnittstelle, reproduzierbarer Build.
