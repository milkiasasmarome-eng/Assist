# Änderungen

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
