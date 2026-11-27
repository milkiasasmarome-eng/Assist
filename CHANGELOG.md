# Änderungen

## 0.2.0 – 27.11.2026 (Entwicklungsfassung, nicht freigegeben; Zweig `entwicklung/0.2.0`)

- **Modul G:** Strategie-Engine `pai-g-0.2.0` für alle Straßen, Heads-up und Mehrwege: EV je legaler Option über modellierte Ranges (Monte Carlo), Basis-, adaptives und robustes Modell, MDF-Verteidigung und Equity-Regel gegen die wahrgenommene Hero-Range, stetige Equity Realization, Aktionsabstraktion, Klassen-Equity-Tabelle 169×169, deutsche Erklärung. Präregistrierte Validierung auf unbekannten Gegnerstrategien.
- **Modul F:** Modellvergleich (Bayes, Sequenz, logistische Regression, Baum, Forest, Boosting, MLP, Ensemble) mit vorab festgelegten Kriterien, Register mit Rücksetzung, Vorhersage-API; Anbindung an G.
- **Modul H:** Ereignis-Schnittstelle `pai-events-v1` (PokerTrainer 2.1.0), Coach-Sitzung mit Abbruch veralteter Empfehlungen, Nachbewertung, Fehlerprofil, Latenzmessung; Oberfläche `app/` (Dashboard, Coach, Trainingsanalyse, Gegnergedächtnis, ML, Datenverwaltung, Systemübersicht; Kompakt/Experte; Sprachausgabe).
- **Modul B:** Offline-Forschung auf synthetischen Renderings der eigenen Oberfläche (12/14 Kriterien).
- **Module A/I:** JSON Lines mit Fehlern je Zeile, Pseudonymisierung, gzip, Skalierungswerkzeug; Schreibsperre über Instanzen, Tabs und Prozesse.
- **Modul J:** `pai.benchmark/2` mit versiegeltem Entscheidungsteil und getrennt angehängten späteren Informationen.
- **Zweite unabhängige Prüfung:** P2-H1, P2-M1…M4, P2-N4…N6, N8 (teilweise), N10…N12 behoben, je mit Regressionstest (`docs/AUDIT2.md`).
- **Qualitätssicherung:** Oberflächentest (Chrome headless), Gedächtnis-Szenarien, Abhängigkeitsmatrix aus dem Code, CI für Entwicklungszweige, Pages-Workflow nur für Release-Tags.
- **Prüfrunde 3 und Engine `pai-g-0.2.1`:** Side Pots je Stichprobe, Call höchstens bis zum eigenen Stack, Spieler hinter dem Helden entscheiden, All-in-Gegner bleiben im Pot, ML mit Unsicherheitsband; Befunde und Regressionstests in `docs/PRUEFRUNDE3.md`.
- **Validierung:** R1b, R1c und R2c (Pool `test2`, 10 × 10.000 Hände je Variante, maßgeblich) nach Nachtrag 1; Ergebnisse in `docs/STRATEGIE_BERICHT.md`. Nach K6 ist die ML-Fold-Schätzung im Coach Standard (abschaltbar).
- **Skalierung:** 30.000, 100.000 und 1.000.000 Hände importiert und geprüft (`tests/results/scale-*.json`).
- **Abnahme:** Vorbereitung des Final Acceptance Test (`docs/ABNAHMETEST.md`), Qualitätsbewertung nach alter und neuer Matrix (`docs/QUALITAET.md`).

## 0.1.0 – 26.11.2026 (Entwicklungsfassung, nicht freigegeben)

- Modul C: Handbewertung (5–7 Karten), Ranges mit Gewichten und Card Removal, exakte und Monte-Carlo-Equity (2–9 Spieler), Odds- und EV-Bausteine, Board-Textur und Draws, statistische Funktionen.
- Modul A: Format `pai.hand/1`, Regel-Engine, vollständige Handprüfung, Import von PokerTrainer-Sicherungen, Simulator mit Spielertypen, Strategiewechseln und eingebauten Mustern.
- Module D/I: Gegnergedächtnis mit 33 Kennzahlen (je Position), zeitlichen Sichten, Bayes-Glättung, Belastbarkeit; Speicher Memory/SQLite/IndexedDB; Dubletten- und Konflikterkennung, Integritätsprüfung, Sicherung/Wiederherstellung, Migration, gezielte Löschung.
- Modul E: automatische Mustersuche (Fisher, Benjamini-Hochberg), Hypothesen mit Formation/Holdout und Selection-Bias-Kennzeichnung, Wechselerkennung.
- Modul G (Teil): Basis- gegen adaptives Modell im Limp-Szenario.
- Modul J: Austauschformat `pai.benchmark/1`.
- Modul K: Abnahmekriterien, Unit-Tests, Referenzabgleich, Langläufer, Testprotokoll-Generator, GitHub Actions.

### Korrekturen nach unabhängiger Prüfung (Zyklus 3, gleicher Tag)

- Hypothesen: Entscheidung genau einmal auf festem Holdout-Umfang, Vergleich im Holdout (Kontext gegen Rest) bzw. gegen vorab festgelegten Wert (K-1, M-8).
- Handprüfung: Auszahlung auch ohne Showdown und bei verdeckten Karten geprüft; alle Aktionsfelder geprüft (H-1, N-2).
- Regel-Engine: TDA-Regel 49-A für kumulierte kurze All-ins, kurzer Big Blind heads-up (M-1, N-1).
- Bayes-Glättung korrigiert (H-2); Statistik-Randbereiche ohne Auslöschung, Eingabeprüfung (N-5, N-6).
- Kennzahlen: Raise-Gelegenheiten nur bei erlaubtem Raise; Turn-/River-C-Bet nur nach gecallter C-Bet (M-2).
- Wechselerkennung: ohne `afq`, eine Beobachtung je Hand, Schwelle neu kalibriert (H-4).
- Gedächtnis: Inhalts-Prüfsumme ohne Import-Metadaten, Heilung nach Schreibfehler, vollständiges `verify()`, Löschmodi und physische Löschung, Wiederherstellung der Rohsicherung, Reihenfolge (Zeit, ID), reservierte IDs (M-3 bis M-7, H-3, N-3, N-4, N-7).
- IndexedDB: `IDBKeyRange` injizierbar (Fehler durch strengeres `verify()` gefunden).
