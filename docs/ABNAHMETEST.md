# Final Acceptance Test – Vorbereitung (0.3.0)

Der Abnahmetest entscheidet über die Freigabe. Er besteht aus automatisierten Prüfungen (Ergebnisse unten, Stand 27.11.2026,
Zweig `entwicklung/0.3.0`) und Prüfungen, die nur der Nutzer selbst durchführen kann. **Freigabe erst, wenn alle Pflichtpunkte
bestanden sind und der Nutzer ausdrücklich zustimmt.** Bis dahin ist 0.3.0 eine Entwicklungsfassung.

## 1. Automatisiert (vor der Abnahme erneut ausführen)

| Nr. | Prüfung | Befehl | Letzter Stand (0.3.0) |
|---|---|---|---|
| A1 | Unit- und Integrationstests | `npm test` (schnelle CI-Schritte: `npm run check`) | siehe [Testprotokoll](TESTPROTOKOLL.md), Abschnitt 1 |
| A2 | Oberflächentest (Chrome headless) | `npm run test:e2e` | 37/37 bestanden |
| A3 | Referenzabgleich (eval7, treys, phevaluator, scipy) | `npm run test:reference` | 7/7 bestanden |
| A4 | Langläufer | `PT_DIR=<PokerTrainer> npm run test:long` | 9/9 bestanden, dazu G1 beschreibend (27.11.2026, ohne Parallellast) |
| A5 | Gedächtnis über die Zeit | `npm run scenarios` | Definitionen 0.3.0: 13/13 (+ S8e beschreibend); Definitionen 0.2.0: 7/9 (S7, S8 in der alten Form) |
| A6 | Skalierung | `node tools/scale-test.js 30000` (ebenso 100000, 1000000) | siehe [Datenbankbericht](DATENBANK_BERICHT_0.3.md) |
| A7 | Strategischer Abschlusstest | Warteschlange `tests/results/v03/test3/queue.txt`, Auswertung `node tools/strategy-compare-03.js tests/results/v03/test3 test3` (≈ 8 CPU-Stunden) | K1, K2 bestanden (harte Kriterien); Standard `pai-ctx-ml`; K4 gegen 0.2.0 **schlechter** (−21,4 BB/100) – [Strategie-Bericht 0.3.0](STRATEGIE_BERICHT_0.3.md) |
| A7b | Bestätigung 0.3.1 | Warteschlange `tests/results/v03/test4/queue.txt`, Auswertung `node tools/strategy-compare-03.js tests/results/v03/test4 test4` | T1, T2 bestanden; T3 nicht belegt (Kandidat nicht übernommen); T5 0.3.0 − 0.2.0 −26,1 **schlechter** – [Strategie-Bericht 0.3.0](STRATEGIE_BERICHT_0.3.md), Abschnitt 7 |
| A8 | Fold-Kalibrierung | `node tools/calibration/fit.js …` (siehe [Kalibrierung](KALIBRIERUNG_0.3.md)) | Basis/adaptiv nicht übernommen, adaptiv mit ML übernommen ([Bericht](KALIBRIERUNG_BERICHT_0.3.md)) |
| A9 | PokerTrainer + PAI gemeinsam | `PT_DIR=<PokerTrainer-Zweig pai-schnittstelle-2.1> npm run test:integration` | 15/15 bestanden |
| A10 | PokerTrainer allein (Zweig) | im PokerTrainer: `node tests/run.js` | 115/115 bestanden |
| A11 | Modul B (offline) | `python3 vision/evaluate.py --extra-manifest …`, `python3 -m pytest vision/test_vision.py` | 19/21 Kriterien (K8, K19 nicht bestanden; K11 ohne Parallellast bestanden: 345 ms) |
| A12 | Referenzdatensatz System C | `node tools/benchmark-reference.js --verify` | reproduziert |
| A13 | Abhängigkeiten ohne Zyklen | `node tools/deps.js` | keine Zyklen |

## 2. Durch den Nutzer (Pflicht)

| Nr. | Prüfung | Vorgehen | Erwartung |
|---|---|---|---|
| N1 | Bildschirmfreigabe | entfällt (nicht gebaut, Grundsatz AGENTS.md) | – |
| N2 | Kopplung Trainer ↔ PAI | PokerTrainer (Zweig `pai-schnittstelle-2.1`) und PAI im selben Browser öffnen, Schnittstelle einschalten, 20 Hände spielen | zu jeder eigenen Entscheidung eine Empfehlung; nach dem Handeln „Vergangen“; Gegner im Gedächtnis ohne „Du“ |
| N3 | Sprachausgabe (Hörtest) | „Coach“ → Sprachausgabe an, „Sprache testen“, dann spielen | deutsche Stimme; eine laufende Ansage bricht ab, wenn gehandelt wird |
| N4 | Screenreader | App mit einem Screenreader (z. B. NVDA, VoiceOver) bedienen | Bereiche, Tabellen und Meldungen werden vorgelesen |
| N5 | Neustart | Browser schließen und neu öffnen | Gegner, Hände, Fehlerprofil erhalten |
| N6 | Sicherung | „Daten“ → Sicherung herunterladen; in einem zweiten Browserprofil importieren | gleiche Handzahl, Integritätsprüfung „In Ordnung“ |
| N7 | Import historischer Daten | „Daten“ → Handhistorie (JSON Lines): ohne Häkchen ⇒ Ablehnung; mit Häkchen und „nur prüfen“ ⇒ Prüfbericht; dann Import | Prüfbericht mit Zeilen, Fehlern, Prüfsumme; Spieler pseudonymisiert |
| N8 | Gezielte Löschung | einen Gegner löschen | Gegner verschwindet, Integritätsprüfung „In Ordnung“; Hinweis zur Verdichtung des Browserspeichers |
| N9 | Gedächtnis nach Pause | einen Tag später weiterspielen | Gegnerkarte zeigt Langzeitgedächtnis und „aktuell relevant“ mit Pausenhinweis |
| N10 | Smartphone | App auf dem eigenen Telefon öffnen | alle Bereiche bedienbar, kein seitliches Verschieben |
| N11 | Verständlichkeit | Empfehlung, Re-Raise-Spalte und Begründung in Kompakt- und Expertenansicht lesen | nachvollziehbar, Kennzeichnung „keine gelöste GTO-Strategie“ sichtbar |
| N12 | Freigabeentscheidung | Ergebnisse A1–A13 und N2–N11 bewerten | ausdrückliche Zustimmung oder Liste der Nachbesserungen |

## 3. Bekannte Einschränkungen, die der Nutzer bewusst akzeptieren müsste

- Strategie: vereinfachtes Modell (keine GTO-Lösung), nur gegen Programme des eigenen Simulators geprüft; Ergebnisse und offene
  Kriterien im [Strategie-Bericht 0.3.0](STRATEGIE_BERICHT_0.3.md).
- **Strategie schwächer als 0.2.0** im Simulator (K4 −21,4, T5 −26,1 BB/100); ohne geladene ML-Schätzung höchstens auf dem Niveau des Referenz-Bots.
- Fold-Kalibrierung: für Basis- und adaptives Modell nicht übernommen (Übernahmeregel 0.3.0 nicht erfüllt; Kandidat auf `test4` mit ML ohne Gewinn).
- Modul B: nicht freigegeben (K8, K19; führende Ziffer, C-8 offen); nur Offline-Forschung, nicht an den Coach gekoppelt.
- Gedächtnis: Relevanzgewicht wird bei jeder Abfrage neu berechnet (A-6); `flatPremium` praktisch ohne Trennschärfe.
- Leistung: Import langsamer als in 0.2.0 (Kompression, Kopie je Lieferung); Zeiten dieser Sitzung unter Parallellast gemessen.
- GitHub: Zweige `entwicklung/0.3.0` und `referenz/v0.2.0` übertragen, CI auf GitHub grün; kein Release, kein Tag, Pages nicht eingeschaltet (Freigaberegel).
- GitHub Pages: gemeinsame Herkunft aller Projekte unter `milkiasasmarome-eng.github.io` (SECURITY.md).
