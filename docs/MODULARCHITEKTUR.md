# Modularchitektur (Auftrag 5.0)

Stand 28.11.2026. Die logischen Module 01–12 des Auftrags werden auf die bestehenden, getesteten Module A–K abgebildet.
Der Code wird nicht umbenannt (unnötige Neuprogrammierung vermeiden). Ausführliche Modulbeschreibungen: `docs/module/*.md`,
Abhängigkeiten aus dem Code: `node tools/deps.js` (keine Zyklen), Übersicht: `docs/ARCHITEKTUR.md`.

```mermaid
flowchart LR
  subgraph Eingang
    M08[08 Handhistorien<br/>src/memory/import-history.js]
    M06[06 Bildaufnahme + Offline-Erkennung<br/>vision/ – offline]
    PT[Eigener PokerTrainer<br/>Ereignis-Schnittstelle]
  end
  M11{{11 Betriebsarten<br/>docs/BETRIEBSARTEN.md}}
  M07[07 Rekonstruktion + Validierung<br/>src/data/state.js, adapters]
  M05[(05 Datenbank<br/>src/memory/backends)]
  M04[04 Gegnergedächtnis<br/>src/memory/profile.js]
  M03[03 Lernen/ML/Wechsel<br/>src/ml, src/patterns]
  M01[01 Mathematik + Grundstrategie<br/>src/math, src/strategy/engine.js]
  M02[02 Adaptive Strategie<br/>src/strategy/engine.js robust v2]
  M10[10 Oberfläche<br/>app/, desktop/]
  M08 --> M07
  M06 -. nur abgeschlossene Aufzeichnungen (A) .-> M07
  PT -- nur Betriebsart B --> M07
  M11 --- M07
  M07 --> M05 --> M04 --> M02
  M03 --> M02
  M01 --> M02 --> M10
```

| Nr. | Modul (Auftrag 5.0) | Bestehendes Modul | Quellverzeichnis | Schnittstelle | Tests | Bewertung | Bekannte Grenzen |
|---|---|---|---|---|---|---|---|
| 01 | Mathematische Strategie-Engine | C, G (Basis) | `src/math/*`, `src/strategy/engine.js`, `range-model.js` | `decide(view, ctx)` → `{action, options, sampling, method:'model'}` | `npm test` (math, strategy, v05-sampling), `npm run test:reference` | übernehmen, H0a behoben | vereinfachtes Modell (Equity Realization statt Spielbaum), keine GTO-Lösung |
| 02 | Adaptive Strategie | G (robust v2) | `src/strategy/engine.js`, `opponent-model.js`, `config.js` | Varianten base/mean/lo/hi, Regel v2 | strategy-Tests, Benchmarks | übernehmen; kein Mehrwert gegenüber 0.2.0 nachgewiesen | Fold-Überschätzung (0,43 vs. 0,35) |
| 03 | Lernsystem und ML | F, E | `src/ml/*`, `src/patterns/*`, `models/registry.json` | Register mit Prüfsumme, `createMlFold()` | ML-, Muster-Tests | übernehmen (`ensemble-v8@0.2`, Rückfall ohne ML) | Musterende: e-CUSUM Standard (H-T9 15/16 statt 0/16, `MUSTERENDE_KRITERIEN_0.5.md`); Musterbeginn-Option nur optional |
| 04 | Gegnergedächtnis | D | `src/memory/memory.js`, `profile.js`, `extract.js` | `OpponentMemory` | 13/13 Szenarien | übernehmen | Identität je Quelle über Namensraum `ns` |
| 05 | Datenbank | I | `src/memory/backends/*`, `migrate.js` | SQLite / IndexedDB, Speicherformat 3 | 33/33 Abbruchtests | übernehmen | Profilabruf 11,7 ms, 1-Mio.-Test offen |
| 06 | Bildschirmerfassung, visuelle Analyse | B (Python, Forschung, nicht im Paket) + JS | `src/vision/*` (image, layout, recognize, regions, recording), `src/capture/recorder.js`, `app/offline.*`, `app/calibrate-ui.js` | `pai.layout/1`, `pai.aufzeichnung/1`, `recognizeFrame` (Karten, Zahlen, Namen) | v05-vision, v05-vision-names, v05-regions, offline-wizard 16/16, v05-words, PokerTH R4–R6 (Karten 1,000; R6 Namen 0,13 / Aktionen 0,82·0,13 Abdeckung) | neu, im Paket | Namen/Aktionen am echten Trainer nicht einsatzreif |
| 07 | Spielzustand + Validierung | A + `src/vision/reconstruct.js`, `src/vision/to-memory.js` | `src/data/*`, `src/vision/reconstruct.js`, `src/vision/to-memory.js` | `validateHand`, `reconstruct` (observed/derived/completeness, Zuschauermodus), `memoryCandidates` | v05-visual-memory, v05-vision, v05-e2e-offline (25/25 synthetisch) | erweitert | Handrekonstruktion am echten Trainer nicht belegt (R6 2/33, 3 falsch-vollständig; danach verschärft) |
| 08 | Handhistorien | A, D | `src/memory/import-history.js`, `src/data/adapters/*` | Import mit Herkunft | Unit | übernehmen; PHH-Adapter fehlt | nur eigene Formate |
| 09 | Mehrtisch | – | `src/tables/manager.js` | `TableManager` (Grenze 4, Stufe 1 freigegeben) | v05-tables | Kern neu, nicht in der Oberfläche | Erweiterung erst nach Einzeltisch-FAT und Freigabe |
| 10 | Windows-Oberfläche | H | `app/*`, `desktop/main.cjs`, `tools/build-desktop.mjs`, `tools/package-check.mjs` | Electron, `app://pai/`, Trainer-Fenster `app://pai/trainer/` | E2E 61/61, a11y 0 Verstöße, Desktop-Rauchtest 15/15, Betriebsart B 5/5 (Linux-Build) | übernommen + Hülle | Windows-Start ungetestet |
| 11 | Betriebsarten | – | `src/modes/modes.js`, `docs/BETRIEBSARTEN.md`, Durchsetzung in `app/main.js`, `app/offline.js`, `desktop/main.cjs`, `tools/deps.js` | `loadModeConfig`, `assertLiveRecommendation`, `assertOfflineAnalysis` | v05-modes (Gegenproben), E2E „Betriebsart B aus“, Desktop T11/T12 | neu | – |
| 12 | Qualitätssicherung | K, J | `tests/*`, `tools/*` | `npm run check` | 297/298 (1 übersprungen) | übernehmen | – |

## Externe Komponenten (Recherche 28.11.2026, Lizenzen aus LICENSE-Dateien bzw. npm-Registry)

| Kandidat | Lizenz | Leistung / Grenzen | Entscheidung |
|---|---|---|---|
| Electron 45.2.3 + @electron/packager 20.3.0 | MIT / BSD-2-Clause | führt die vorhandene JS-App ohne Umschreiben als Windows-Programm aus | **übernommen** (Modul 10) |
| OpenSpiel | Apache-2.0 | universal_poker 2–10 Spieler über ACPC („not extensively reviewed or tested“), CFR/MCCFR/Deep CFR | nur als mögliche Regel-/Forschungsreferenz; 6–8-Spieler-NL nicht praktisch lösbar |
| TexasSolver | AGPL-3.0 | Postflop-Solver (Heads-up) | **nicht** einbinden (AGPL, kein Mehrspieler) |
| postflop-solver (b-inary) | AGPL-3.0 | Postflop 2 Spieler, Entwicklung seit 10/2023 ausgesetzt | **nicht** einbinden |
| PokerKit | MIT | Mehrspieler-NLHE-Simulation, Pots, Handbewertung (Python ≥ 3.11) | Kandidat für unabhängige Regel-/Side-Pot-Referenz in Tests |
| pokersolver / phe (npm) | MIT | JS-Handbewertung | nicht nötig (eigener Evaluator gegen eval7/treys/phevaluator geprüft, 0 Abweichungen) |
| Pluribus | kein Code veröffentlicht | – | nur als Datenquelle (10.000 Hände im PHH-Satz) |
| ReBeL | Apache-2.0 | Implementierung nur für Liar's Dice | nicht geeignet |
| PHH-Datensatz (GitHub) | Repository MIT; Rechte an Original-Logs [OFFEN]; Zenodo-Lizenz [OFFEN] | HandHQ-NLHE, Pluribus 6-max, WSOP | Kandidat für ≤ 5.000 allgemeine Hände (Modul 08), nicht mitliefern |
| tesseract.js 7.0.0 + tessdata_fast | Apache-2.0 | WASM-OCR, offline mit lokalen Pfaden; gemessen an Pixelschrift-Namen 5–12 % exakt gegen 100 % beim eigenen Verfahren, 64 MB, CSP-Lockerung nötig | **nicht übernommen** (VISION_KRITERIEN_NAMEN_0.5.md) |
| opencv.js / onnxruntime-web | Apache-2.0 / MIT | allgemeine CV / Modelle | zurückgestellt (kein gemessener Bedarf) |
| PokerTH 1.1.2 (Ubuntu-Paket) | AGPL-3.0, Kartengrafik GFDL/gemeinfrei | unabhängig entwickelter Trainer, lokale Bot-Partien, Spielgeld | **als unabhängiger Testtrainer genutzt** (nur Testumgebung, nicht im Paket); Protokoll nur als Referenz |
| e-CUSUM / E-Detektoren (Shin, Ramdas, Rinaldo, arXiv:2203.03532), BOCPD (arXiv:0710.3742) | Verfahren | Veränderungserkennung mit präregistrierbarer Fehlalarmschranke | übernommen für „Musterende“ (`targeted.js`, alle Kriterien bestanden); BOCPD abgelehnt (keine frequentistische Schranke) |
| IPS/Doubly Robust (arXiv:1103.4601), gewichtete Conformal-Intervalle (arXiv:1904.06019) | Verfahren | Kalibrierung bei Selektion (Fold-Überschätzung) | Kandidat (offen) |
