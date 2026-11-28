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
| 03 | Lernsystem und ML | F, E | `src/ml/*`, `src/patterns/*`, `models/registry.json` | Register mit Prüfsumme, `createMlFold()` | ML-, Muster-Tests | übernehmen (`ensemble-v8@0.2`, Rückfall ohne ML) | Musterende 0/16 erkannt |
| 04 | Gegnergedächtnis | D | `src/memory/memory.js`, `profile.js`, `extract.js` | `OpponentMemory` | 13/13 Szenarien | übernehmen | Identität je Quelle über Namensraum `ns` |
| 05 | Datenbank | I | `src/memory/backends/*`, `migrate.js` | SQLite / IndexedDB, Speicherformat 3 | 33/33 Abbruchtests | übernehmen | Profilabruf 11,7 ms, 1-Mio.-Test offen |
| 06 | Bildschirmerfassung, visuelle Analyse | B | `vision/*` (Python) | Bilddatei → JSON | 37/37 Kriterien | teilweise; Aufnahme fehlt | nur eigene Oberfläche |
| 07 | Spielzustand + Validierung | A | `src/data/*` | `validateHand`, `pai.hand/1` | Unit | übernehmen | – |
| 08 | Handhistorien | A, D | `src/memory/import-history.js`, `src/data/adapters/*` | Import mit Herkunft | Unit | übernehmen; PHH-Adapter fehlt | nur eigene Formate |
| 09 | Mehrtisch | – | – | – | – | neu (später) | nicht begonnen |
| 10 | Windows-Oberfläche | H | `app/*`, `desktop/main.cjs`, `tools/build-desktop.mjs` | Electron, `app://pai/` | 60/60 UI (Browser), Desktop-Rauchtest 11/11 (Linux) | neu: Hülle; App übernommen | Windows-Start ungetestet |
| 11 | Betriebsarten | – | `docs/BETRIEBSARTEN.md`, Schutz in `desktop/main.cjs`, `memory/ingest` | – | T5, D10 | neu (Dokumentation + Schutz) | Konfigurationsmodul im Code [OFFEN] |
| 12 | Qualitätssicherung | K, J | `tests/*`, `tools/*` | `npm run check` | 297/298 (1 übersprungen) | übernehmen | – |

## Externe Komponenten (Erstprüfung 28.11.2026)

| Kandidat | Lizenz | Eignung | Entscheidung |
|---|---|---|---|
| Electron 45.2.3 + @electron/packager 20.3.0 | MIT / BSD-2-Clause (npm) | führt die vorhandene JS-App ohne Umschreiben als Windows-Programm aus; Bau von Linux aus möglich | **übernommen** (Modul 10) |
| PokerKit (uoftcprg) | MIT (laut PyPI/GitHub) | Python ≥ 3.11, Mehrspieler-Simulation; als unabhängige Regel-Referenz geeignet, nicht als Laufzeitkomponente (JS-App) | Kandidat für `test:reference` |
| PHH-Datensatz (uoftcprg) | Repository MIT; Datenlizenz [OFFEN: Zenodo-Eintrag prüfen] | Pluribus- und WSOP-Hände im PHH-Format; Quelle für ≤ 5.000 allgemeine Hände (Modul 08, getrennt von Gegnerprofilen) | Kandidat, PHH-Adapter nötig |
| Electron desktopCapturer / getDisplayMedia | Teil von Electron | sichtbare, vom Nutzer gewählte Quelle; Freigabe nicht dauerhaft speicherbar (W3C) | Kandidat für Modul 06 |
| Tesseract.js | [OFFEN: LICENSE prüfen] | WebAssembly-OCR, offline mit lokal mitgelieferten Sprachdaten | Kandidat für fremde Schriften (Modul 06) |
| OpenSpiel, TexasSolver, Pluribus | nicht geprüft | – | AW-9 |
