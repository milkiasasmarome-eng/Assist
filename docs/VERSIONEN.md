# Versionsverwaltung

Stand 28.11.2026. Geprüft durch `tests/unit/v05-versions.test.js` und das Build-Manifest (`BUILD.json`, `tools/build-desktop.mjs`).

| Kennung | Quelle (einzige Stelle) | Ändert sich, wenn … | aktuell |
|---|---|---|---|
| Programmversion | `src/core/version.js` `VERSION` (übernommen von `package.json`, `desktop/package.json`, Oberfläche, Sicherungen, Benchmark) | jede Auslieferung | `0.5.0-dev` |
| Engine | `src/strategy/engine.js` `ENGINE_VERSION` | **jede** Änderung, die eine Entscheidung verändern kann | `pai-g-0.5.0` |
| Strategiekonfiguration | `src/strategy/config.js` `STANDARD.id` / `FALLBACK.id` (+ Feld `engine`) | Auswahl von Modus, Regel, ML-Modell, Merkmalen | `pai-040` / `pai-040-noml` auf `pai-g-0.5.0` |
| ML-Modell | Register `models/ref-0.2.0` + SHA-256 (`mlChecksum`) | neues Modell oder neue Gewichte | `ensemble-v8@ref-0.2.0` (34a429dd…) |
| Speicherformat | `SCHEMA.store` | Datenformat (nur mit Migration) | 3 |
| Benchmark-Format | `SCHEMA.benchmark` | Format | `pai.benchmark/1` (Referenzdatensatz /2) |

Eine strategisch relevante Verhaltensänderung ist eindeutig als Paar **Konfiguration@Engine** identifizierbar, z. B. `pai-040@pai-g-0.5.0`.

## Engine-Verlauf

| Engine | Programm | Änderung | Belegt durch |
|---|---|---|---|
| `pai-g-0.3.0` | 0.3.0–0.4.0 | schaltbare Merkmale; Standard 0.4.0 = Strategie 0.2.0 | test5 (STRATEGIE_BERICHT_0.4.md) |
| `pai-g-0.5.0` | 0.5.0-dev | H0a: Stichprobe bei unverträglichen Ranges (SIR-Rückfall, minimale gemeldete Lockerung); sonst bitgleich | L-73, V5-S1–S8, Referenzdatensatz bitgleich |

Der Referenzdatensatz `pai-referenz-v1` wurde mit `pai-g-0.3.0` erzeugt; `--verify` übernimmt Software- und Engine-Kennung aus dem Manifest
(L-72) und verlangt bitgleichen übrigen Inhalt.
