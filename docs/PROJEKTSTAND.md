# Projektstand

Stand 27.11.2026, Version 0.3.0 (Entwicklungsfassung auf Zweig `entwicklung/0.3.0`, **nicht freigegeben**; `main` enthält 0.1.0,
`entwicklung/0.2.0` = Referenz 0.2.0, lokal zusätzlich als `referenz/v0.2.0` gesichert).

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
| 8 | Modul B | erledigt mit offenen Kriterien: Glyphen- und Lückenprüfung, zwei neue Splits, 18/21 | Modul B |
| 9 | Datenbank/Arbeitsspeicher | erledigt: Layout 2, Migration, 30k/100k/1 Mio. neu gemessen | [Datenbankbericht](DATENBANK_BERICHT_0.3.md) |
| 10 | Import historischer Daten | erledigt: Berechtigung, Prüfung, Pseudonymisierung, Dubletten, Herkunft, Prüflauf | Modul A, V3-I1–I6 |
| 11 | Oberfläche | erledigt (ohne Hör- und Screenreader-Test): Relevanz, Verlauf, Muster, Diagnose, Import, Modellvergleich | Modul H, E2E 37/37 |
| 12 | PokerTrainer-Integration | erledigt: Port auf aktuellen `main`, gemeinsamer E2E 15/15, Entwurfs-PR; Zusammenführung erst nach Freigabe | PR #1 |
| 13 | Strategischer Vergleich | erledigt: präregistriert, neuer Pool `test3`, 100.000 Hände je Variante, nach Prüfrunde neu gemessen | [Strategie-Bericht 0.3.0](STRATEGIE_BERICHT_0.3.md) |
| 14 | Modul J / System C | erledigt: reproduzierbarer Referenzdatensatz | Modul J |
| 15 | Pages, CI/CD, Release-Vorbereitung | vorbereitet: CI-Jobs, Pages mit Referenzdatensatz; Push/Release durch den Nutzer | `.github/workflows` |
| 16 | Qualitätsbewertung (Matrix unverändert) | erledigt | [QUALITAET](QUALITAET.md) |
| 17 | Unabhängige Prüfagenten | erledigt: drei Prüfer, alle bestätigten hohen und mittleren Befunde behoben (außer C-8), Messungen wiederholt | [Prüfrunde 0.3](PRUEFRUNDE_0.3.md) |
| 18 | Lieferung | erledigt (diese Dokumente, Bündel) | – |

## Entwicklungszyklen 0.3.0

| Zyklus | Inhalt | Ergebnis |
|---|---|---|
| 1 | Audit 0.2.0, S7/S8, Re-Raise-Modell, Kalibrierungsschnittstelle, Familien, Pools, Präregistrierungen | Szenarien 13/13; Kalibrierung (erste Fassung) übernommen |
| 2 | Gleichstands-Fehler (L-39), Kalibrierungsdaten neu, ML gegen neue Gegner, SQLite-Layout 2, Oberfläche, Integration, Modul B, Modul J | test3 gestartet |
| 3 | Prüfrunde mit drei Agenten: 4 hohe und 8 mittlere Befunde zu Mathematik, Gedächtnis, Engine und Modellen, 1 hoher und 6 mittlere zu Datenbank und Oberfläche | test3 abgebrochen, Korrekturen mit Regressionstests, Kalibrierung neu (verschärfte Regel), alle betroffenen Messungen neu |

## Offene Punkte

Siehe [SPAETER.md](SPAETER.md) und die Liste der Nutzerhandlungen unten. Insbesondere offen: Hör- und Screenreader-Test, Langläufer
in 0.3.0, C-8 (Modul B), Zeitkriterium K11 ohne Parallellast, Release und Pages.

## Zwingend vom Nutzer

1. Bündel `pai-0.3.0.bundle` in das Repository Assist übertragen (Zweige `entwicklung/0.3.0` und `referenz/v0.2.0`); aus dieser
   Sitzung war der Push nicht erlaubt.
2. Abnahmetest nach [ABNAHMETEST.md](ABNAHMETEST.md) durchführen (inklusive Hör- und Screenreader-Test) und über die Freigabe entscheiden.
3. Nach Freigabe: PokerTrainer-Pull-Request #1 übernehmen; Assist `entwicklung/0.3.0` in `main` übernehmen, Tag `v0.3.0` setzen,
   Settings → Pages → Source „GitHub Actions“.
