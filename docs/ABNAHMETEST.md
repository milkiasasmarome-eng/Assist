# Final Acceptance Test – 0.4.0

Der Abnahmetest entscheidet über die Freigabe. Er besteht aus automatisierten Prüfungen (Ergebnisse unten, Stand 28.11.2026,
Zweig `entwicklung/0.4.0`) und Prüfungen, die nur der Nutzer selbst durchführen kann. **Freigabe erst, wenn alle Pflichtpunkte
bestanden sind und der Nutzer ausdrücklich zustimmt.** Bis dahin ist 0.4.0 eine Entwicklungsfassung.

## 1. Automatisiert (vor der Abnahme erneut ausführen)

| Nr. | Prüfung | Befehl | Ergebnis 28.11.2026 |
|---|---|---|---|
| A1 | Unit- und Integrationstests | `npm test` | 291/291 bestanden (Testprotokoll, Abschnitt 1) |
| A2 | Oberflächentest (Chrome headless) | `npm run test:e2e` | 60/60 bestanden |
| A2b | Barrierefreiheit (axe-core) und Logik der Sprachausgabe | `npm run test:a11y` | 54 Prüfungen, 0 Verstöße; Sprachlogik 8/8; 915 Elemente Kontrast „manuell zu prüfen“ |
| A3 | Referenzabgleich (eval7, treys, phevaluator, scipy) | `npm run test:reference` | 7/7 bestanden |
| A4 | Langläufer | `PT_DIR=<PokerTrainer> npm run test:long` | 9/9 bestanden, G1 beschreibend |
| A5 | Gedächtnis über die Zeit | `npm run scenarios` | Definitionen 0.3.0: 13/13 (Speicherformat 3); Definitionen 0.2.0: 7/9 (dokumentiert) |
| A6 | Gedächtnisstudie gezielte Muster | `node tools/memory-power-04.js …` (Gedächtnisbericht §8) | 350/350 Läufe, P1–P7 bestanden |
| A7 | Datenbank: Abbruch, Migration, Skalierung | `node tools/db-crash-test.js`, `node tools/scale-test.js 30000` / `100000` | 33/33 Abbruchversuche; 30.000 bestanden; 100.000: Profilabruf 11,7 ms > 5 ms (nicht bestanden, unter Last); 1.000.000 offen |
| A8 | Reproduktion aller gespeicherten Strategie-Ergebnisse | `node tools/repro-04.js 300` | 20/20 Hand für Hand identisch |
| A9 | **Strategischer Abschlusstest `test5`** (präregistriert) | Warteschlange `tests/results/v04/test5/queue.sh`, Zusammenführung `tools/merge-chunks-04.js`, Auswertung `node tools/strategy-compare-04.js tests/results/v04/test5 2000` | H1 und H1L belegt (entartet: identisch mit 0.2.0), H2 belegt, H0b bestanden, **H0a nicht bestanden** (2 ungültige Entscheidungen) ⇒ Freigabebedingung **nicht erfüllt** |
| A10 | Rückfall ohne ML tatsächlich verwendet | `node --test tests/unit/v04-noml.test.js` | bestanden (fehlend, beschädigt, ungültig, inkompatibel, Register fehlt) |
| A11 | PokerTrainer + PAI gemeinsam | `PT_DIR=<Trainer db0e80f> npm run test:integration` | 15/15 bestanden |
| A11b | Kompatibilität mit dem Trainer | `PT_DIR=… PT_LABEL=… node tests/compat-pokertrainer.mjs` | 14 bestanden, 4 nicht anwendbar, 1 beschreibend, 0 fehlgeschlagen |
| A12 | Modul B (offline) | `python3 -m pytest vision/test_vision.py`, Abschlusslauf `vision/evaluate.py` | 18/18; 37/37 Kriterien |
| A13 | Referenzdatensatz System C | `node tools/benchmark-reference.js --verify` | reproduziert (948 Datensätze) |
| A14 | Abhängigkeiten, Moduldoku | `node tools/deps.js`, `node tools/module-docs.js --check` | keine Zyklen; 10 × 10 Pflichtpunkte |
| A15 | Referenzsicherung 0.1.0–0.3.1 | `node tools/reference-manifest-04.js --verify` | 159 von 162 Dateien unverändert; 3 durch den Datenbank-Merge beabsichtigt geändert (`DATENBANKSCHEMA.md`, `sqlite.js`, `migrate.js`); Referenzzweige `referenz/v0.1.0` … `v0.3.1-kandidat` unverändert |

## 2. Durch den Nutzer (Pflicht)

| Nr. | Prüfung | Vorgehen | erwartetes Ergebnis |
|---|---|---|---|
| N1 | Bildschirmfreigabe | entfällt (nicht gebaut, Grundsatz AGENTS.md) | – |
| N2 | Kopplung Trainer ↔ PAI | PokerTrainer (Zweig `pai-schnittstelle-2.1`, Commit `db0e80f`) und PAI im selben Browser öffnen, Schnittstelle einschalten, 20 Hände spielen | Empfehlungen erscheinen, „ML aktiv (ensemble-v8@0.2)“ erst nach dem Aufbau der Profile, keine Konsolenfehler |
| N3 | Sprachausgabe (Hörtest) | „Coach“ → Sprachausgabe an, „Sprache testen“, dann spielen | deutsche Stimme; laufende Ansage bricht bei neuer Entscheidung ab |
| N4 | Screenreader | App mit NVDA, VoiceOver oder TalkBack bedienen | Bereiche, Tabellen und Meldungen werden vorgelesen |
| N4b | Kontrast | die von axe nicht bestimmbaren Elemente stichprobenartig ansehen | ausreichend lesbar |
| N5 | Neustart | Browser schließen und neu öffnen | Gegner, Hände, Fehlerprofil, Analysehistorie erhalten; ML-Profile wieder aufgebaut |
| N6 | Sicherung | „Daten“ → Sicherung herunterladen; in einem zweiten Browserprofil importieren | gleiche Handzahl, Integritätsprüfung „In Ordnung“ |
| N7 | Import historischer Daten | „Daten“ → Handhistorie (JSON Lines) mit und ohne Berechtigungshäkchen | Ablehnung ohne Häkchen; Prüflauf; Import mit Dubletten-Meldung |
| N8 | Gezielte Löschung | einen Gegner löschen | Gegner verschwindet, Integritätsprüfung „In Ordnung“ |
| N9 | Rückfall ohne ML | „ML-Fold-Schätzung“ ausschalten | Anzeige „Rückfall ohne ML (validiert …)“, Empfehlungen weiter |
| N10 | Smartphone | App auf dem eigenen Telefon öffnen | alle Bereiche bedienbar, kein seitliches Verschieben |
| N11 | Freigabeentscheidung | Ergebnisse A1–A15 und N2–N10 bewerten | ausdrückliche Zustimmung oder Liste der Nachbesserungen |

## 3. Bekannte Einschränkungen, die der Nutzer bewusst akzeptieren müsste

- **H0a nicht bestanden:** 2 ungültige Entscheidungen in 295.659 (Stichprobenziehung bei sich ausschließenden Ranges, auch in 0.2.0);
  Rückfall in dieser Lage Check/Fold. Nach der Präregistrierung keine Freigabeempfehlung (Strategie-Bericht 0.4.0 §4).
- Strategie: nur wieder auf dem Stand von 0.2.0 (Hand für Hand identisch), keine nachgewiesene Verbesserung; vereinfachtes Modell, nur
  Simulator-Gegner; Fold-Wahrscheinlichkeit weiterhin überschätzt (0,43 gegen 0,35).
- Gezielte Muster: veraltete Schlussfolgerung nach dem Ende eines Musters (0/16 „verändert“ in 12.000 Händen).
- Modul B: fremde Schriften werden überwiegend nicht gelesen (Enthaltung); keine echten Windows-/macOS-Aufnahmen; bleibt offline.
- Datenbank: 1 Mio. Hände mit Format 3 und Profilabruf ohne Last offen.
- GitHub: Zweig `entwicklung/0.4.0` übertragen, CI grün; kein Release, kein Tag, Pages nicht eingeschaltet (Freigaberegel).
