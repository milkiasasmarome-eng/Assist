# Final Acceptance Test – Vorbereitung (0.2.0)

Der Abnahmetest entscheidet über die Freigabe. Er besteht aus automatisierten Prüfungen (Ergebnisse unten, Stand 27.11.2026)
und Prüfungen, die nur der Nutzer selbst durchführen kann. **Freigabe erst, wenn alle Pflichtpunkte bestanden sind und der
Nutzer ausdrücklich zustimmt.**

## 1. Automatisiert (vor der Abnahme erneut ausführen)

| Nr. | Prüfung | Befehl | Letzter Stand |
|---|---|---|---|
| A1 | Unit- und Integrationstests | `npm test` | 146/146 bestanden |
| A2 | Oberflächentest (Chrome headless) | `npm run test:e2e` | 31/31 bestanden (inkl. geladener ML-Schätzung) |
| A3 | Referenzabgleich (eval7, treys, phevaluator, scipy) | `npm run test:reference` | 7/7 bestanden |
| A4 | Langläufer | `PT_DIR=<PokerTrainer> npm run test:long` | alle Abnahmekriterien bestanden (G1 nur Auswertung) |
| A5 | Gedächtnis über die Zeit | `node tools/memory-scenarios.js` | 7/9 (S7, S8 nicht bestanden) |
| A6 | Skalierung | `node tools/scale-test.js 30000` (ebenso 100000, 1000000) | 30.000, 100.000, 1.000.000 bestanden |
| A7 | Strategische Validierung | `node tools/strategy-eval.js test2 10000 10 …` (R2c, ≈ 3 CPU-Stunden) | K1–K4, K6, K7 erfüllt; K5 „kostet“; K8 nicht kalibriert |
| A8 | PokerTrainer mit Schnittstelle | im PokerTrainer-Zweig: `node tests/run.js`, `node tests/e2e.js` | 42/42, 19/19 |
| A9 | Modul B (offline) | `python3 vision/evaluate.py`, `python3 -m pytest vision/test_vision.py` | 12/14 Kriterien, 14/14 Tests |

## 2. Durch den Nutzer (Pflicht)

| Nr. | Prüfung | Vorgehen | Erwartung |
|---|---|---|---|
| N1 | Bildschirmfreigabe | entfällt (nicht gebaut, Grundsatz AGENTS.md) | – |
| N2 | Kopplung Trainer ↔ PAI | PokerTrainer 2.1.0 (Zweig) und PAI im selben Browser öffnen, Schnittstelle einschalten, 20 Hände spielen | Zu jeder eigenen Entscheidung erscheint eine Empfehlung; nach dem Handeln steht „Vergangen“; das Gedächtnis zeigt die Gegner ohne „Du“ |
| N3 | Sprachausgabe | „Coach“ → Sprachausgabe an, „Sprache testen“, dann spielen | deutsche Stimme; eine laufende Ansage bricht ab, wenn gehandelt wird |
| N4 | Neustart | Browser schließen und neu öffnen | Gegner, Hände und Fehlerprofil sind erhalten |
| N5 | Sicherung | „Datenverwaltung“ → Sicherung herunterladen; in einem zweiten Browserprofil importieren | gleiche Handzahl, Integritätsprüfung „In Ordnung“ |
| N6 | Gezielte Löschung | einen Gegner löschen | Gegner verschwindet, Integritätsprüfung „In Ordnung“ |
| N7 | Smartphone | App auf dem eigenen Telefon öffnen | alle Bereiche bedienbar, kein seitliches Verschieben |
| N8 | Verständlichkeit | Empfehlung und Begründung in Kompakt- und Expertenansicht lesen | Begründung nachvollziehbar, Kennzeichnung „keine gelöste GTO-Strategie“ sichtbar |
| N9 | Fehlerfall | PAI ohne Trainer öffnen, „Beispielsituation analysieren“; Speicher voll/gesperrt simulieren ist nicht nötig | Empfehlung erscheint; bei Speicherfehler ist eine Meldung sichtbar |
| N10 | Freigabeentscheidung | Ergebnisse A1–A9 und N2–N9 bewerten | ausdrückliche Zustimmung oder Liste der Nachbesserungen |

## 3. Bekannte Einschränkungen, die der Nutzer bewusst akzeptieren müsste

- Strategie: vereinfachtes Modell, nur gegen Simulator-Gegner geprüft; die Robustheitsregel kostet gegen weitgehend stationäre
  Gegner rund 11 BB/100 (K5); Fold-Vorhersage nicht kalibriert (K8); ML-Nutzen nur im großen Lauf signifikant (K6).
- Gedächtnis: S7 (Pause) und S8 (seltenes Premium-Limp-Muster) nicht bestanden.
- Modul B: nicht freigegeben (Pot-Lesen, Kalibrierung).
- GitHub Pages: gemeinsame Herkunft aller Projekte unter `milkiasasmarome-eng.github.io` (SECURITY.md).
