# Änderungen

## 0.1.0 – 26.11.2026 (Entwicklungsfassung, nicht freigegeben)

- Modul C: Handbewertung (5–7 Karten), Ranges mit Gewichten und Card Removal, exakte und Monte-Carlo-Equity (2–9 Spieler), Odds- und EV-Bausteine, Board-Textur und Draws, statistische Funktionen.
- Modul A: Format `pai.hand/1`, Regel-Engine, vollständige Handprüfung, Import von PokerTrainer-Sicherungen, Simulator mit Spielertypen, Strategiewechseln und eingebauten Mustern.
- Module D/I: Gegnergedächtnis mit 33 Kennzahlen (je Position), zeitlichen Sichten, Bayes-Glättung, Belastbarkeit; Speicher Memory/SQLite/IndexedDB; Dubletten- und Konflikterkennung, Integritätsprüfung, Sicherung/Wiederherstellung, Migration, gezielte Löschung.
- Modul E: automatische Mustersuche (Fisher, Benjamini-Hochberg), Hypothesen mit Formation/Holdout und Selection-Bias-Kennzeichnung, Wechselerkennung.
- Modul G (Teil): Basis- gegen adaptives Modell im Limp-Szenario.
- Modul J: Austauschformat `pai.benchmark/1`.
- Modul K: Abnahmekriterien, 42 Unit-Tests, Referenzabgleich, Langläufer, Testprotokoll-Generator, GitHub Actions.
