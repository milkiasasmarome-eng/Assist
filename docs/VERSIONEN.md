# Versionsverwaltung

Stand 29.11.2026. Geprüft durch `tests/unit/v05-versions.test.js` und das Build-Manifest (`BUILD.json`, `tools/build-desktop.mjs`).

| Kennung | Quelle (einzige Stelle) | Ändert sich, wenn … | aktuell |
|---|---|---|---|
| Programmversion | `src/core/version.js` `VERSION` (übernommen von `package.json`, `desktop/package.json`, Oberfläche, Sicherungen, Benchmark) | jede Auslieferung | `0.5.1-dev` |
| Engine | `src/strategy/engine.js` `ENGINE_VERSION` | **jede** Änderung, die eine Entscheidung verändern kann – auch über Eingaben der Engine (z. B. gezielte Muster) | `pai-g-0.5.1` |
| Strategiekonfiguration | `src/strategy/config.js` `STANDARD.id` / `FALLBACK.id` (+ Feld `engine`) | Auswahl von Modus, Regel, ML-Modell, Merkmalen, Musterende (`targetedEnd`) | `pai-040` / `pai-040-noml` auf `pai-g-0.5.1` (`targetedEnd: ecusum`) |
| ML-Modell | Register `models/ref-0.2.0` + SHA-256 (`mlChecksum`) | neues Modell oder neue Gewichte | `ensemble-v8@ref-0.2.0` (34a429dd…) |
| Speicherformat | `SCHEMA.store` | Datenformat (nur mit Migration) | 3 |
| Benchmark-Format | `SCHEMA.benchmark` | Format | `pai.benchmark/1` (Referenzdatensatz /2) |

Eine strategisch relevante Verhaltensänderung ist eindeutig als Paar **Konfiguration@Engine** identifizierbar, z. B. `pai-040@pai-g-0.5.1`.

## Engine-Verlauf

| Engine | Programm | Änderung | Belegt durch |
|---|---|---|---|
| `pai-g-0.3.0` | 0.3.0–0.4.0 | schaltbare Merkmale; Standard 0.4.0 = Strategie 0.2.0 | test5 (STRATEGIE_BERICHT_0.4.md) |
| `pai-g-0.5.0` | 0.5.0-dev | H0a: Stichprobe bei unverträglichen Ranges (SIR-Rückfall, minimale gemeldete Lockerung); sonst bitgleich | L-73, V5-S1–S8, Referenzdatensatz bitgleich; **test6** (eingefroren 36436c5) |
| `pai-g-0.5.1` | 0.5.1-dev (Verhalten schon im Paket 3a018f3) | Musterende der gezielten Muster e-CUSUM statt kumulativ (`targetedEnd`); Engine-Code unverändert. Das Paket 3a018f3 enthielt das Verhalten bereits, aber noch unter der Kennung `pai-g-0.5.0` (Kennungsfehler, L-90) | MUSTERENDE_KRITERIEN_0.5.md; kontrollierter Vergleich gegen `pai-040-k` (STRATEGIE_VERGLEICH_0.5.1.md) |

Programm **0.6.0-dev** (30.11.2026): Engine bleibt `pai-g-0.5.1` – Strategie-Code, Konfigurationen, Kalibratoren und ML-Modelle
unverändert; Regression je Hand identisch (`tests/results/v06/regression/`, pai-040/pai-050/pai-040-noml, dev03 2×500). Geändert:
Speicherformat 4 (Migration 3→4, nur abgeleitete Daten und Dublettenindex), Aufzeichnungsformat `pai.aufzeichnung/2`, Handprüfung
dreiwertig, neutraler Handbaustein, Adapterverzeichnis, Sicherheitsarchitektur (Hauptprozess). Diese Änderungen betreffen Eingangsdaten
und Gedächtnis, nicht die Entscheidungslogik; Hände mit tatsächlichem Zeitpunkt und ohne eigenen Spieler (Simulation) werden exakt wie
in 0.5.1 verarbeitet.

### Welcher Nachweis gilt für welche Konfiguration?

| Konfiguration@Engine | Musterende | Nachweis | Übertragbar auf die aktuelle Konfiguration? |
|---|---|---|---|
| `pai-040@pai-g-0.5.0`, `pai-050@pai-g-0.5.0` | kumulativ | test6 (läuft) | nur soweit der kontrollierte Vergleich keine Entscheidungsunterschiede zeigt (STRATEGIE_VERGLEICH_0.5.1.md) |
| `pai-040@pai-g-0.5.1` | e-CUSUM | Musterende-Studie (Mustererkennung), kontrollierter Vergleich | – |

Der Referenzdatensatz `pai-referenz-v1` wurde mit `pai-g-0.3.0` erzeugt; `--verify` übernimmt Software- und Engine-Kennung aus dem Manifest
(L-72) und verlangt bitgleichen übrigen Inhalt.
