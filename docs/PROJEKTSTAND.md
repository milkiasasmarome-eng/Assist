# Projektstand

Stand 27.11.2026, Version 0.2.0 (Entwicklungsfassung auf Zweig `entwicklung/0.2.0`, **nicht freigegeben**; `main` enthält 0.1.0).

## Auftrag und Rahmen

- Master-Prompt 2.0 („RTA“, 26.11.2026) in diesem Umfang abgelehnt: allgemeine Live-Bildschirmauslesung beliebiger Poker-Clients mit Echtzeit-Empfehlungen wird nicht gebaut.
- Umgesetzt: „Adaptive Poker Intelligence“ (Module A–K) für eigene Trainings- und Forschungsumgebungen; 0.1.0 am 26.11., Entwicklungsauftrag 0.2.0 (zwölf Arbeitspakete) am 27.11.2026.
- Repositorys: `milkiasasmarome-eng/Assist` (PAI), `milkiasasmarome-eng/pokertrainer` (System A; Schnittstelle auf Zweig `pai-schnittstelle`, Version 2.1.0).

## Arbeitspakete 0.2.0

| AP | Inhalt | Stand |
|---|---|---|
| 1 | Sicherung 0.1.0, unabhängige Nachprüfung, Fehlerbehebung | Zweig `referenz/v0.1.0`; 2. Prüfung (1 hoch, 4 mittel, 14 niedrig) – hoch/mittel behoben, Regressionstests ([AUDIT2](AUDIT2.md)) |
| 2 | Strategie-Engine | Engine `pai-g-0.2.1` vollständig implementiert, 3 hohe Befunde der Prüfrunde 3 behoben; R2c: besser als Referenzbot, Anpassung nützlich, Robustheitsregel kostet 11 BB/100 gegenüber ungeprüfter Anpassung; Fälle mit schlechterer Anpassung untersucht ([Bericht](STRATEGIE_BERICHT.md)) |
| 3 | Machine Learning | acht Modellfamilien, Register, aktiv `ensemble-v8`; strategischer Nutzen in R2c belegt (K6), daher im Coach Standard (abschaltbar); System arbeitet ohne ML und ohne neuronales Netz |
| 4 | Gegnergedächtnis/Muster | Szenarien S1–S9: 7/9 bestanden (S7, S8 nicht), Selection Bias ausgewiesen, Mehrfachtests kontrolliert |
| 5 | Visuelle Offline-Forschung | Modul B, 12/14 Kriterien, nicht freigegeben, nicht an Coach gekoppelt |
| 6 | Coach im PokerTrainer | Schnittstelle `pai-events-v1`, Coach mit Veraltung, Nachbewertung, Fehlerprofil, Sprache; Latenz Median 35 ms |
| 7 | Oberfläche | `app/` mit sieben Bereichen, Kompakt/Experte, E2E 30/30 |
| 8 | Import historischer Daten | JSON Lines, Pseudonymisierung, gzip, Fehler je Zeile; Skalierung 30.000, 100.000 und 1.000.000 Hände bestanden |
| 9 | Benchmark-Schnittstelle | `pai.benchmark/2` mit versiegeltem Entscheidungsteil |
| 10 | Wissenschaftliche Validierung | präregistriert (mit Nachtrag); R1, R1b, R1c und R2c (100.000 Hände je Variante, maßgeblich) ausgeführt; R3 (1 Mio. je Variante, ≈ 28 CPU-Stunden) nicht ausgeführt |
| 11 | Dokumentation | Steckbriefe A–K, Architektur mit erzeugter Matrix, Anleitung, einfache Erklärung, Modellregister, Prüfberichte |
| 12 | GitHub, CI/CD, Pages | CI grün (Unit, E2E, Referenz, scikit-learn); Pages-Workflow nur für Release-Tags; Tags/Release und Pages-Aktivierung durch den Nutzer |

## Entwicklungszyklen 0.2.0

| Zyklus | Inhalt | Ergebnis |
|---|---|---|
| 1 | Engine, ML, Vision, Coach, App; Shove-Fehler der Engine (L-19) | Entwicklungspool von −281 auf +32 BB/100 |
| 2 | 2. unabhängige Prüfung von 0.1.0, Präregistrierung, R1 | P2-Befunde behoben; R1: robust besser als Referenz |
| 3 | Prüfrunde 3 (drei Prüfagenten), Korrekturen, Nachtrag, R1b/R1c/R2c, Skalierung bis 1 Mio. | 5 hohe Befunde behoben; neuer Test-Pool; R2c: K1–K4, K6, K7 erfüllt, K5 „kostet“, K8 nicht kalibriert; ML im Coach Standard |

## Offene Punkte

Siehe [SPAETER.md](SPAETER.md) und [Prüfrunde 3](PRUEFRUNDE3.md). Zwingend vom Nutzer:

1. Prüfen und Freigabeentscheidung: Final Acceptance Test nach [ABNAHMETEST.md](ABNAHMETEST.md) (Kriterien: [ABNAHMEKRITERIEN.md](ABNAHMEKRITERIEN.md), Bedienung: [Anleitung](ANLEITUNG.md)).
2. PokerTrainer: Zweig `pai-schnittstelle` (2.1.0) prüfen und in `main` übernehmen (veröffentlicht automatisch).
3. Assist: nach Freigabe `entwicklung/0.2.0` in `main` übernehmen, Release-Tag `v0.2.0` setzen, Settings → Pages → Source „GitHub Actions“.
