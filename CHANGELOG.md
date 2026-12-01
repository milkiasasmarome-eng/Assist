# Änderungen

## 0.4.0 – 28.11.2026 (Entwicklungsfassung, nicht freigegeben; Zweig `entwicklung/0.4.0`)

- **Ursachenanalyse des Rückschritts 0.3.0** (`docs/STRATEGIE_ANALYSE_0.4.md`): schaltbare Engine bildet 0.2.0 und 0.3.0 Hand für Hand
  nach; kontrollierte Ablationen auf `dev03`: Re-Raise-Modell −53,2 BB/100, exakte Gleichstände −25,9 (über Besetzungen nicht gesichert),
  zusammen −63,9; Ursache Passivität (Bets/Raises je Entscheidung 0,390 → 0,243).
- **Strategischer Wiederaufbau** (`docs/STRATEGIE_WIEDERAUFBAU_0.4.md`): Strategie 0.2.0 + Relevanz-Sicht + gezielte Muster, Regel `v2`,
  ML `ensemble-v8@0.2`; Re-Raise-Modell, exakte Gleichstände, Rollen-Fold-Anteile, `ctx` und Kalibrator nicht übernommen.
- **Validierter Rückfall ohne ML** (`FALLBACK`), tatsächlich verwendet bei fehlendem, beschädigtem oder inkompatiblem Modell (V4-N1/N2);
  Modelle werden über Register und Prüfsumme identifiziert, beim Laden auf Kompatibilität mit dem Merkmalscode geprüft.
- **Coach:** ML-Profile werden aus allen gespeicherten Händen aufgebaut (vorher nach jedem Neuladen leer), Dubletten zählen einmal.
- **ML-Vergleich** (`docs/ML_BERICHT_0.4.md`): neue unberührte Gruppe `fresh04`, Kalibrierung, Merkmalswichtigkeit, fehlende Daten;
  neuronales Netz weiter ohne Vorteil.
- **Gedächtnis:** 13/13 Szenarien; Teststärkestudie Premium-Limp (`docs/GEDAECHTNIS_BERICHT_0.4.md`).
- **Datenbank** (`docs/DATENBANK_BERICHT_0.4.md`): Speicherformat 3 mit Migration, 9 Korrekturen (u. a. Mehrinstanz-Zwischenspeicher,
  atomare Sicherung, Profile nach Neustart), 33/33 Abbruchversuche, Skalierung 30.000/100.000 (1.000.000 offen).
- **System C** (`docs/SYSTEM_C_SPEZIFIKATION.md`): versioniertes Austauschformat, exakt prüfbare Fälle, Prototyp in Modul J.
- **Statistik:** neue Testgruppe `test5` (getrennt erzeugt), präregistrierter Abschlusstest mit Nichtunterlegenheit gegenüber 0.2.0
  (`docs/STRATEGIE_VALIDIERUNG_0.4.md`), Tischblöcke, Auswertungswerkzeug mit Grenzfallprüfungen.
- **Prüfungen:** Prüfberichte A–E, Regressionstests V4-A*, V4-B*, V4-C*; Lernprotokoll L-58 bis L-72.
- **Abschlusstest `test5`:** H1 (Nichtunterlegenheit, entartet: Hand für Hand identisch mit 0.2.0), H1L und H2 (Rückfall +49,4 gegen Referenz-Bot) belegt; **H0a nicht bestanden** (2 ungültige Entscheidungen, auch in 0.2.0) ⇒ keine Freigabeempfehlung (`docs/STRATEGIE_BERICHT_0.4.md`). Qualität ≈ 8,3/10.

## 0.3.0 – 27.11.2026 (Entwicklungsfassung, nicht freigegeben; Zweig `entwicklung/0.3.0`)

- **Prüfung von 0.2.0** (`docs/AUDIT_0.2.0.md`): R2c über Tische ausgewertet – „Robustheitsregel kostet“ ist nicht belegt; zwei
  Besetzungen reichen nicht für Aussagen über Gegnergruppen; `test2` ist verbraucht; Regressionstests V3-A1–A3.
- **Gegnergedächtnis (S7):** Relevanz-Sicht nach Pausen mit bayesianischem Gewicht älterer Beobachtungen, Langzeitgedächtnis bleibt
  vollständig; Speicherformat 2 mit Migration; Szenarien 0.3.0 (S7a–d, S8a–e, S10–S14) 13/13.
- **Gezielte Muster (S8):** vorab benannte Familie, E-Werte, Auswahlkorrektur am Showdown, Bestätigung nur aus späteren Daten; nur
  belastbare Schlussfolgerungen erreichen das Range-Modell.
- **Strategie-Engine `pai-g-0.3.0`:** Re-Raise-Modell mit Preflop-Rollen, exakte Gleichstandsbehandlung, Fold-Kalibrierung je Gegner,
  kontextabhängige Robustheitsregel `ctx`; Standard nach präregistrierten Regeln (`src/strategy/config.js`).
- **Fold-Kalibrierung:** Ursachen je Kontext, Methodenvergleich (Platt, logistisch mit Kontext, isoton), Validierung auf getrennten
  Daten; nach verschärfter Regel nur „adaptiv mit ML“ übernommen (`docs/KALIBRIERUNG_BERICHT_0.3.md`).
- **Neue Gegnerfamilien** (eq, polar, tilt, spr, mimic) und Pools `dev03`/`val03`/`test3`/`robstudy`; präregistrierter Abschlusstest
  auf `test3` (100.000 Hände je Variante) und Robustheitsstudie (`docs/STRATEGIE_BERICHT_0.3.md`).
- **Modul F:** Validierung gegen neue Gegnergruppen mit getrennter Kalibrierungsgruppe; neuronales Netz ohne Vorteil; aktiv `gbm-v6`.
- **Datenbank:** SQLite-Layout 2 (normalisiert, komprimiert, Migration mit geprüfter Sicherung), Stichprobenprüfung; Skalierung
  30.000/100.000/1.000.000 Hände neu gemessen (`docs/DATENBANK_BERICHT_0.3.md`).
- **Import historischer Daten:** `importHistory` mit Berechtigung, Prüfung je Zeile, Pseudonymisierung, Dubletten, Herkunftsprotokoll.
- **Oberfläche:** Langzeitgedächtnis und Relevanz, zeitliche Entwicklung, gezielte Muster, Diagnose, Import, Modellvergleich.
- **PokerTrainer-Integration:** Schnittstelle auf aktuellen `main` portiert (Zweig `pai-schnittstelle-2.1`, Entwurfs-PR #1),
  gemeinsamer End-to-End-Test.
- **Modul B:** Glyphen- und Lückenprüfung, neue unabhängige Splits `test2`/`test2b`; 19/21 Kriterien (K11 ohne Parallellast wiederholt), weiterhin nicht freigegeben.
- **Modul J:** reproduzierbarer Offline-Referenzdatensatz `pai-referenz-v1` für System C.
- **Prüfrunde 0.3.0** mit drei unabhängigen Prüfagenten (`docs/PRUEFRUNDE_0.3.md`): 5 hohe und 14 mittlere Befunde bestätigt,
  alle bis auf C-8 behoben, je mit Regressionstest; betroffene Messungen vollständig wiederholt.
- **Abschlusstest `test3`** (9 Varianten × 100.000 Hände, präregistriert): Standard nach den Regeln `pai-ctx-ml` (Regel `ctx`, ML an);
  gegen `tag` +64,7 BB/100, gegen 0.1.0 +74,9, **gegen 0.2.0 −21,4 [−37,8; −4,9]**; ohne ML unter dem Referenz-Bot. Regel `ctx`
  besser als `v2`; Robustheitsstudie mit sechs Gegnerkategorien. Nachträgliche Ursachenanalyse auf `dev03`/`val03` (Fold-Überschätzung
  des Basismodells, nicht übernommene Kalibratoren) und präregistrierte Bestätigung eines Kandidaten 0.3.1 auf dem neuen Pool `test4`
  (`docs/STRATEGIE_VALIDIERUNG_0.3.1.md`): Rückstand gegenüber 0.2.0 bestätigt (−26,1), Kandidat
  kalibriert, aber mit ML ohne Gewinn (T3 nicht belegt) ⇒ **nicht übernommen**; ohne ML +58,6 (beschreibend).
- **Coach:** Warnung, wenn die ML-Fold-Schätzung nicht geladen ist.
- **GitHub:** Zweige `entwicklung/0.3.0` und `referenz/v0.2.0` übertragen; CI grün.
- **Qualitätssicherung:** `npm run check`, CI-Jobs für Integration und Szenarien, Lernprotokoll L-38–L-56.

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
