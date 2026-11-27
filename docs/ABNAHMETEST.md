# Final Acceptance Test – Vorbereitung (0.2.0)

Der Abnahmetest entscheidet über die Freigabe. Er besteht aus automatisierten Prüfungen (Ergebnisse unten, Stand 27.11.2026)
und Prüfungen, die nur der Nutzer selbst durchführen kann. **Freigabe erst, wenn alle Pflichtpunkte bestanden sind und der
Nutzer ausdrücklich zustimmt.**

## 1. Automatisiert (vor der Abnahme erneut ausführen)

| Nr. | Prüfung | Befehl | Letzter Stand |
|---|---|---|---|
| A1 | Unit- und Integrationstests | `npm test` | 146/146 bestanden |
| A2 | Oberflächentest (Chrome headless) | `npm run test:e2e` | 30/30 bestanden (lokal und GitHub Actions) |
| A3 | Referenzabgleich (eval7, treys, phevaluator, scipy, scikit-learn) | `npm run test:reference` | siehe Testprotokoll |
| A4 | Langläufer | `npm run test:long` | siehe Testprotokoll |
| A5 | Gedächtnis über die Zeit | `node tools/memory-scenarios.js` | 7/9 (S7, S8 nicht bestanden) |
| A6 | Skalierung | `node tools/scale-test.js 30000` | bestanden |
| A7 | Strategische Validierung | `node tools/strategy-eval.js test2 1000 10 …` | K1, K2, K3 bestanden; K4–K8 siehe Bericht |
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

- Strategie: vereinfachtes Modell; Nutzen der Gegneranpassung und des ML-Modells auf unabhängigen Gegnern nicht belegt;
  Fold-Vorhersage nicht kalibriert (K4–K6, K8).
- Gedächtnis: S7 (Pause) und S8 (seltenes Premium-Limp-Muster) nicht bestanden.
- Modul B: nicht freigegeben (Pot-Lesen, Kalibrierung).
- GitHub Pages: gemeinsame Herkunft aller Projekte unter `milkiasasmarome-eng.github.io` (SECURITY.md).
