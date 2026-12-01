# Referenzsicherung 0.4.0 (Arbeitspaket 1)

Erzeugt von `tools/reference-manifest-04.js` am 2026-11-27; Prüfung: `node tools/reference-manifest-04.js --verify`. Manifest mit allen Prüfsummen: `tests/results/v04/referenzen.json`.

## Referenzstände (unverändert, auf GitHub)

| Stand | Zweig | Commit |
|---|---|---|
| v0.1.0 | `referenz/v0.1.0` | `1b0c4da49b4e` |
| v0.2.0 | `referenz/v0.2.0` | `8f64825590f6` |
| v0.3.0 | `referenz/v0.3.0` | `9ba0f898ec18` |
| v0.3.1-kandidat | `referenz/v0.3.1-kandidat` | `9ba0f898ec18` |

Der verworfene Kandidat 0.3.1 ist Teil des Stands 0.3.0 (Datei `src/strategy/data/fold-calibration-0.3.1-kandidat.js`, Varianten `pai-031`/`pai-031-noml` in `tools/strategy-eval-03.js`, Ergebnisse `tests/results/v03/test4/`) und zusätzlich als eigener Zweig gesichert.

**Seeds:** Tisch t eines Pools hat den Seed "<pool>-<t>" für alle Varianten (Duplicate-Seeds); Besetzung = t mod Anzahl Besetzungen; Hero-Entscheidungen mit Seed "<tisch-seed>:<ts>:<aktionsindex>".

## Gesicherte Bestände

| Gruppe | Dateien | Beispiel (Prüfsumme gekürzt) |
|---|---|---|
| Modelle 0.3.0 (Modul F, aktiv gbm-v6) | 8 | `models/bayes-v1.json` 544c084f91e6… |
| Modelle 0.2.0 (Referenz, aktiv ensemble-v8) | 9 | `models/ref-0.2.0/bayes-v1.json` f71f4fca26bf… |
| Kalibratoren (0.3.0 aktiv, Kandidat 0.3.1) | 2 | `src/strategy/data/fold-calibration-0.3.1-kandidat.js` 1fd92b1e9779… |
| Gegnergruppen und Seeds | 4 | `tools/ml/config.js` 85fee7117258… |
| Testpläne (Präregistrierungen) und Kriterien | 6 | `docs/ABNAHMEKRITERIEN.md` 77bac3015b0c… |
| Strategische Rohdaten 0.2.0 (R1, R1b, R1c, R2c) | 17 | `tests/results/strategy/R1.json` dcee584492c1… |
| Strategische Rohdaten 0.3.0 (test3, test4, robstudy, Kalibrierung, Diagnose) | 106 | `tests/results/v03/calib/dev03-ml-robust.folds.json` a8e9ad93a5f5… |
| ML-Vergleiche | 3 | `tests/results/ml-v03/NEUE_GEGNER.md` d0c8d7129221… |
| Datenbankschemata und Migration | 3 | `docs/DATENBANKSCHEMA.md` 175f638c27d5… |
| Prüfberichte | 4 | `docs/AUDIT2.md` 9febb5656c9d… |

## Reproduzierbarkeit der strategischen Ergebnisse

`tools/repro-04.js` (2026-11-27): Die ersten 300 Hände von Tisch 0 jeder gespeicherten Variante wurden mit dem heutigen Code neu gerechnet und Hand für Hand mit der gespeicherten Rohreihe verglichen. Zusätzlich bilden Variantenbeschreibungen der schaltbaren Engine 0.4.0 alte Varianten nach.

| Pool | gespeicherte Variante | neu gerechnet mit | Ergebnis |
|---|---|---|---|
| test3 | tag | `tag` | ✅ identisch |
| test3 | pai-010 | `pai-010` | ✅ identisch |
| test3 | pai-020 | `pai-020` | ✅ identisch |
| test3 | pai-base | `pai-base` | ✅ identisch |
| test3 | pai-adaptive | `pai-adaptive` | ✅ identisch |
| test3 | pai-robust | `pai-robust` | ✅ identisch |
| test3 | pai-ctx | `pai-ctx` | ✅ identisch |
| test3 | pai-robust-ml | `pai-robust-ml` | ✅ identisch |
| test3 | pai-ctx-ml | `pai-ctx-ml` | ✅ identisch |
| test4 | pai-030 | `pai-030` | ✅ identisch |
| test4 | pai-031 | `pai-031` | ✅ identisch |
| test4 | pai-031-noml | `pai-031-noml` | ✅ identisch |
| test3 | pai-020 | `x:v021-ens8` | ✅ identisch |
| test3 | pai-ctx-ml | `x:v030-full` | ✅ identisch |
| test3 | pai-ctx | `x:f=030,rr=1,rule=ctx,tgt=1,ml=none,cal=act` | ✅ identisch |
| test3 | pai-robust | `x:f=030,rr=1,rule=v2,tgt=1,ml=none,cal=act` | ✅ identisch |
| test3 | pai-base | `x:f=030,rr=1,rule=v2,tgt=1,ml=none,cal=act,mode=base` | ✅ identisch |

**Alle Fälle identisch.** Insbesondere reproduziert die schaltbare Engine mit `FEATURES_021`, ohne Re-Raise-Modell, Regel `v2`, ohne gezielte Muster und mit `ensemble-v8` die Version 0.2.0 Hand für Hand – Grundlage der kontrollierten Ablationen (Arbeitspaket 2).

Vollständige Neuberechnung aller Läufe: Warteschlangen `tests/results/v03/*/queue*.txt` bzw. `tests/results/strategy/` (Befehle in den Berichten), Auswertung `tools/strategy-compare-03.js`.
