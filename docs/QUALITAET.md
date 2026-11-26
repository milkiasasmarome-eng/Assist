# Qualitätsbewertung

Stand 26.11.2026, Version 0.1.0 nach drei Entwicklungs-, Prüfungs- und Verbesserungszyklen. Grundlage sind ausschließlich ausgeführte Tests ([Testprotokoll](TESTPROTOKOLL.md)) und die unabhängige Prüfung.

## 1. Ergebnis in einem Satz

Die gebauten Module (Mathematik, Regeln/Import, Gegnergedächtnis/Datenbank, Mustererkennung, Benchmark-Format) erfüllen alle vorab festgelegten Abnahmekriterien. Gemessen am Gesamtauftrag ergibt die gewichtete Qualitätsmatrix aber nur **≈ 5,4 von 10**, weil Oberfläche, Coach, Sprachausgabe, Machine Learning und Computer Vision noch fehlen. **Keine Freigabe.**

## 2. Unabhängige Prüfung

Ein getrennter Prüfagent ohne Kenntnis der Entwicklung hat Code und Tests geprüft und jeden Befund mit Skript und Ausgabe belegt: 1 kritisch, 4 hoch, 8 mittel, 7 niedrig.

| Befund | Kurzbeschreibung | Status | Beleg |
|---|---|---|---|
| K-1 | Hypothesen wurden gegen eine verzerrte Formationsbasis bestätigt (13–85 % Fehlbestätigungen unter H0) | behoben: Vergleich im Holdout, feste Stichprobe | E6: 1,75 % [0,85 %; 3,6 %] |
| H-1 | Auszahlungen an Gefoldete wurden akzeptiert | behoben | Unit-Test „Prüfbefund H-1" |
| H-2 | Bayes-Glättung mit falschem Nenner | behoben | Unit-Test „Prüfbefund H-2" |
| H-3 | Gelöschter Spieler im Klartext in der SQLite-Datei | behoben für SQLite; IndexedDB und alte Sicherungen bleiben eine dokumentierte Grenze | Unit-Test „M-6/H-3" |
| H-4 | 13 % Fehlalarme der Wechselerkennung über `afq` | behoben: ohne `afq`, eine Beobachtung je Hand, Schwelle neu kalibriert | E3: 1/200 [0,1 %; 2,8 %] |
| M-1 | TDA-Regel 49-A fehlte | behoben | Unit-Test „M-1" |
| M-2 | Raise-Gelegenheiten ohne erlaubten Raise | behoben | Unit-Test „M-2" |
| M-3 | Erneuter Import ⇒ Konflikte statt Dubletten | behoben | Unit-Test „M-3" |
| M-4 | Profile nach Schreibfehler dauerhaft veraltet | behoben | Unit-Test „M-4" |
| M-5 | `verify()` unvollständig | behoben | Unit-Test „M-5" |
| M-6 | Pseudonymisierung verknüpfbar | Aussage korrigiert, Modus `remove-hands` ergänzt; Pseudonymisierung bleibt verknüpfbar (dokumentiert) | Unit-Test „M-6/H-3" |
| M-7 | Sicherung vor Migration nicht wiederherstellbar | behoben | Unit-Test „M-7/N-4" |
| M-8 | Wiederholte Auswertung ohne Korrektur | behoben: Entscheidung genau einmal | E6 „jemals gestützt" 1,75 % |
| N-1 … N-7 | kurzer BB heads-up, Feldprüfung, reservierte IDs, Teil-Wiederherstellung, Randgenauigkeit, Eingabeprüfung, Reihenfolge | alle behoben | Unit-Tests „Prüfbefund N-…", C9b |
| Definitionsfragen | Turn-C-Bet nach Check-Raise; Limp-Reraise als 3-Bet | Turn/River-C-Bet nur nach gecallter C-Bet; Limp-Reraise bewusst als 3-Bet gezählt und dokumentiert | Unit-Test „M-2", STAT_DEFS |

Der Prüfagent hat außerdem bestätigt: Regelreihenfolge, Side Pots, ungerade Chips, Squeeze-, Donk-, WTSD-Grenzfälle, Unverzerrtheit des Monte Carlo (5 Mio. Durchgänge), Fisher-Test und BH gegen scipy.

Beim Wiederholungslauf fiel durch das strengere `verify()` ein weiterer Fehler auf (IndexedDB, Lernprotokoll L-11), behoben.

## 3. Abnahmekriterien (Schlusslauf)

| Bereich | Kriterien | Ergebnis |
|---|---|---|
| Modul C | C1–C11, C9b | alle bestanden |
| Modul A | A1–A7, Querprüfung AX (3.000 Hände einer fremden Engine) | alle bestanden |
| Module D/I | D1–D13 | alle bestanden |
| Modul E | E1–E6 | alle bestanden; **E4 nur nach dem vorab festgelegten Kriterium**: Fehlfundrate 2/84 = 2,4 % (95-%-Intervall 0,7–8,3 %). Die nachträglich versuchte Verschärfung „obere Grenze ≤ 5 %" ist nicht erfüllt. |
| Modul J | J1 | bestanden |
| Modul G | G1 (Auswertung, kein Kriterium) | adaptives Modell verschiebt EVs (Call +0,08 BB, Iso-Raise −0,33 BB im Mittel), ändert aber keine der 30 Preflop-Entscheidungen ⇒ **kein messbarer Entscheidungsvorteil** |

Kritische Fehler in Mathematik, Datenintegrität, Identitätszuordnung oder Bildschirmberechtigungen: keine bekannt.

## 4. Qualitätsmatrix des Master-Prompts

Methode: Für jede Kategorie zuerst der Anteil bestandener Kriterien (gebaute Teile), dann eine ausdrücklich begründete Abdeckung der Anforderungen dieser Kategorie. Nicht gebaute Kategorien erhalten 0.

| Kategorie | Gewicht | Kriterien bestanden | Abdeckung der Anforderungen | Punkte | Begründung |
|---|---|---|---|---|---|
| Bildschirmfreigabe und visuelle Erkennung | 15 % | – | 0 % | 0 | nicht gebaut; Live-Auslesung fremder Clients bewusst ausgeschlossen, Modul B (offline) nicht begonnen |
| Situationsrekonstruktion | 10 % | 100 % | ≈ 50 % | 5 | Rekonstruktion aus Ereignissen/Importen vollständig geprüft; aus Bilddaten und als laufender Strom nicht vorhanden |
| Mathematische Zuverlässigkeit | 15 % | 100 % | ≈ 90 % | 9 | alles gegen unabhängige Referenzen geprüft; Showdown Value und exakte Preflop-Range-Equity fehlen |
| Permanentes Gegnergedächtnis | 15 % | 100 % | ≈ 90 % | 9 | alle Pflichtfelder; noch nicht im Browser Ende-zu-Ende betrieben |
| Statistische Mustererkennung | 10 % | 100 % | ≈ 85 % | 8,5 | E4-Fehlfundrate nicht mit 95 % Sicherheit unter 5 % belegt; Selection Bias nur gekennzeichnet, nicht korrigiert |
| Adaptive Strategieanalyse | 10 % | – | ≈ 20 % | 2 | nur Limp-Modell, kein messbarer Vorteil |
| Machine-Learning-Architektur | 5 % | – | 0 % | 0 | nicht gebaut |
| Performance und Stabilität | 5 % | 100 % | ≈ 50 % | 5 | Mathe und Datenbank gemessen; keine Ende-zu-Ende-Messung „Empfehlung in 2 s" |
| Datenbank und Datensicherheit | 5 % | 100 % | ≈ 90 % | 9 | physische Löschung nur SQLite; alte Sicherungen nicht erfasst |
| Benutzeroberfläche und Sprache | 5 % | – | 0 % | 0 | nicht gebaut |
| Qualitätssicherung | 5 % | – | ≈ 85 % | 8,5 | Kriterien vorab, Referenzen, Nullmodelle, unabhängige Prüfung, drei Zyklen; keine Oberflächen-/E2E-Tests, CI-Lauf auf GitHub noch nicht beobachtet |
| **Gewichtet** | 100 % | | | **≈ 5,4** | Ziel 9,5 nicht erreicht |

Die Abdeckungsprozente sind eine begründete Einschätzung, keine Messung; sie sind deshalb einzeln aufgeführt. Ohne sie (10 Punkte für jede Kategorie mit vollständig bestandenen Kriterien, 0 für Kategorien ohne Kriterien bzw. ohne Bau) ergäbe sich 6,5 – dieser Wert überschätzt, weil er fehlende Teilanforderungen ignoriert.

## 5. Weg zu 9,5

Die größten Hebel nach Gewicht: Situationsrekonstruktion als laufender Ereignisstrom aus dem PokerTrainer (10 %), Coach mit Oberfläche und Sprachausgabe im Trainer (5 % + 5 % + Teil von 10 % Strategie), Postflop-Strategiemodelle mit gemessenem Vorteil (10 %), ML-Vergleich (5 %). Die Kategorie „Bildschirmfreigabe" (15 %) ist nach den Grundsätzen in AGENTS.md nur als Offline-Forschung (Modul B) erreichbar; 9,5 ist daher nur erreichbar, wenn diese Kategorie entsprechend neu definiert wird – das entscheidet der Nutzer.
