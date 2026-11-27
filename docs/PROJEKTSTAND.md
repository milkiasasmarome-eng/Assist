# Projektstand

Stand 27.11.2026, Version 0.3.0 (Entwicklungsfassung auf Zweig `entwicklung/0.3.0`, **nicht freigegeben**; `main` enthält 0.1.0,
`entwicklung/0.2.0` und `referenz/v0.2.0` = Referenz 0.2.0, beide auf GitHub).

## Auftrag und Rahmen

- Master-Prompt 2.0 („RTA“, 26.11.2026) in diesem Umfang abgelehnt: allgemeine Live-Bildschirmauslesung beliebiger Poker-Clients mit
  Echtzeit-Empfehlungen wird nicht gebaut. Umgesetzt wird „Adaptive Poker Intelligence“ (Module A–K) für eigene Trainings- und
  Forschungsumgebungen (AGENTS.md).
- 0.1.0 am 26.11., 0.2.0 am 27.11.; **Entwicklungsauftrag 0.3.0** (19 Abschnitte) am 27.11.2026, Basis 0.2.0 (Commit 8f64825,
  Qualität ≈ 7,5/10), Ziel ≥ 9,0.
- Repositorys: `milkiasasmarome-eng/Assist` (PAI), `milkiasasmarome-eng/pokertrainer` (System A; Schnittstelle auf Zweig
  `pai-schnittstelle-2.1`, Entwurfs-Pull-Request #1).

## Arbeitspakete 0.3.0

| § | Inhalt | Stand | Nachweis |
|---|---|---|---|
| 2 | Sicherung und Prüfung von 0.2.0 | erledigt: R2c-Statistik über Tische (K5 „kostet“ nicht belegt), Leckage/Generalisierung, Regressionen, Lernprotokoll-Abgleich | [AUDIT_0.2.0](AUDIT_0.2.0.md), V3-A1–A3 |
| 3 | S7 (Rückkehr nach Pausen) und S8 (seltene Muster) | erledigt: Relevanz-Sicht, gezielte Muster mit E-Werten; Szenarien 0.3.0 13/13 | [Kriterien](GEDAECHTNIS_KRITERIEN_0.3.md), Testprotokoll §5 |
| 4 | Fold-Kalibrierung | erledigt: Ursachen je Kontext, fünf Methoden, Validierung; nach der verschärften Regel nur der Kalibrator „adaptiv mit ML“ übernommen | [Bericht](KALIBRIERUNG_BERICHT_0.3.md) |
| 5 | Gegner-Re-Raises | erledigt: Re-Raise-Modell mit Rollen, Referenzsituationen V3-RR*, V3-B4–B9 | Modul G |
| 6 | Robustheitsregel | erledigt: Regel `ctx`, Robustheitsstudie mit 6 Gegnerkategorien | [Strategie-Bericht 0.3.0](STRATEGIE_BERICHT_0.3.md) |
| 7 | ML gegen neue Gegnergruppen | erledigt: getrennte Gruppen, neuronales Netz ohne Vorteil, aktiv `gbm-v6` | Modul F, [Register](MODELLREGISTER.md) |
| 8 | Modul B | erledigt mit offenen Kriterien: Glyphen- und Lückenprüfung, zwei neue Splits, 19/21 (K11 ohne Parallellast bestanden) | Modul B |
| 9 | Datenbank/Arbeitsspeicher | erledigt: Layout 2, Migration, 30k/100k/1 Mio. neu gemessen | [Datenbankbericht](DATENBANK_BERICHT_0.3.md) |
| 10 | Import historischer Daten | erledigt: Berechtigung, Prüfung, Pseudonymisierung, Dubletten, Herkunft, Prüflauf | Modul A, V3-I1–I6 |
| 11 | Oberfläche | erledigt (ohne Hör- und Screenreader-Test): Relevanz, Verlauf, Muster, Diagnose, Import, Modellvergleich | Modul H, E2E 37/37 |
| 12 | PokerTrainer-Integration | erledigt: Port auf aktuellen `main`, gemeinsamer E2E 15/15, Entwurfs-PR; Zusammenführung erst nach Freigabe | PR #1 |
| 13 | Strategischer Vergleich | erledigt: präregistriert, neuer Pool `test3`, 9 Varianten × 100.000 Hände; Standard `pai-ctx-ml`, gegen 0.2.0 schlechter (K4); Ursachenanalyse und präregistrierte Bestätigung eines Kandidaten auf `test4` (Rückstand bestätigt, Kandidat nicht übernommen) | [Strategie-Bericht 0.3.0](STRATEGIE_BERICHT_0.3.md) |
| 14 | Modul J / System C | erledigt: reproduzierbarer Referenzdatensatz | Modul J |
| 15 | Pages, CI/CD, Release-Vorbereitung | Zweige übertragen, CI auf GitHub grün (Unit, E2E, Integration, Referenz, Szenarien); Pages-Workflow nur für Release-Tags; Release, Tag und Pages durch den Nutzer nach Freigabe | `.github/workflows`, [CI-Lauf](https://github.com/milkiasasmarome-eng/Assist/actions/runs/46062010019) |
| 16 | Qualitätsbewertung (Matrix unverändert) | erledigt | [QUALITAET](QUALITAET.md) |
| 17 | Unabhängige Prüfagenten | erledigt: drei Prüfer, alle bestätigten hohen und mittleren Befunde behoben (außer C-8), Messungen wiederholt | [Prüfrunde 0.3](PRUEFRUNDE_0.3.md) |
| 18 | Lieferung | erledigt (diese Dokumente, Zweige auf GitHub) | – |

## Entwicklungszyklen 0.3.0

| Zyklus | Inhalt | Ergebnis |
|---|---|---|
| 1 | Audit 0.2.0, S7/S8, Re-Raise-Modell, Kalibrierungsschnittstelle, Familien, Pools, Präregistrierungen | Szenarien 13/13; Kalibrierung (erste Fassung) übernommen |
| 2 | Gleichstands-Fehler (L-39), Kalibrierungsdaten neu, ML gegen neue Gegner, SQLite-Layout 2, Oberfläche, Integration, Modul B, Modul J | test3 gestartet |
| 3 | Prüfrunde mit drei Agenten: 4 hohe und 8 mittlere Befunde zu Mathematik, Gedächtnis, Engine und Modellen, 1 hoher und 6 mittlere zu Datenbank und Oberfläche | test3 abgebrochen, Korrekturen mit Regressionstests, Kalibrierung neu (verschärfte Regel), alle betroffenen Messungen neu |
| 4 | Abschlusstest `test3` ausgewertet, Robustheitsstudie, nachträgliche Ursachenanalyse (Ablationen auf `dev03`/`val03`), Präregistrierung und Lauf der Bestätigung 0.3.1 auf dem neuen Pool `test4` | Standard `pai-ctx-ml`; K4 und T5: schwächer als 0.2.0; Kandidat 0.3.1 kalibriert, aber ohne Gewinn mit ML ⇒ nicht übernommen; Lernprotokoll L-56, L-57 |

## Offene Punkte

Siehe [SPAETER.md](SPAETER.md). Insbesondere offen: Hör- und Screenreader-Test, Modul B (K8, K19, C-8), Strategie gegenüber 0.2.0
(Fold-Modell aus Daten statt fester Annahmen, Kalibrierungsdaten mit mehr Gegnern), Release und Pages.

## Zwingend vom Nutzer

1. Abnahmetest nach [ABNAHMETEST.md](ABNAHMETEST.md) durchführen (inklusive Hör- und Screenreader-Test, N2–N11 im eigenen Browser) und
   über die Freigabe entscheiden. Empfehlung: 0.3.0 **nicht** als strategischen Ersatz für 0.2.0 freigeben, solange der Standard im
   Simulator schwächer ist als 0.2.0 (K4 −21,4 und T5 −26,1 BB/100).
2. Nach einer Freigabe: PokerTrainer-Pull-Request #1 (Entwurf) übernehmen; Assist `entwicklung/0.3.0` in `main` übernehmen, Tag `v0.3.0`
   setzen, Settings → Pages → Source „GitHub Actions“.
