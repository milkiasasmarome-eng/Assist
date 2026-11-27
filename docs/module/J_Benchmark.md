# Modul J – Benchmark Intelligence Interface

| Nr. | Punkt | Inhalt |
|---|---|---|
| 1 | Bezeichnung, ID | Benchmark Interface, `PAI-J`, Format `pai.benchmark/1` |
| 2 | Aufgabenbereich | Versioniertes Austauschformat, damit eine spätere unabhängige Benchmark-Engine Entscheidungen von PokerTrainer und PAI nachvollziehbar vergleichen kann. |
| 3 | Implementierte Funktionen | `makeDecisionRecord`, `validateDecisionRecord`. |
| 4 | Eingabedaten | Hand-ID, Entscheidungs-ID, Zeitstempel, beobachteter Zustand, verfügbare Informationen, Beobachtungsqualität, verwendete Profile, Rechenergebnisse, Alternativen mit EV und Methode, Empfehlung, Unsicherheit, Rechenzeit, Modellversion, optional Referenz (nur Test). |
| 5 | Ausgabedaten | JSON-Datensatz mit Software- und Modellversion und SHA-256-Prüfsumme. |
| 6 | Algorithmen | Kanonisches JSON, Prüfsumme. |
| 7 | Mathematische Grundlagen | – |
| 8 | Abhängigkeiten | `src/core` |
| 9 | Technologien | JavaScript, WebCrypto. |
| 10 | Leistungsfähigkeit | < 1 ms je Datensatz. |
| 11 | Bekannte Schwachstellen | Noch kein Export ganzer Sitzungen; PokerTrainer schreibt das Format noch nicht. |
| 12 | Nutzungsgrenzen | Übereinstimmung zweier Systeme ist kein Richtigkeitsbeweis. |
| 13 | Fehlerbehandlung | Prüfung meldet fehlende Felder, ungültige Alternativen, Empfehlung außerhalb der Alternativen, Oracle-Daten im Feld `available`, falsche Prüfsumme. |
| 14 | Datenschutz | Verdeckte Informationen nur im markierten Feld `reference`. |
| 15 | Erweiterungen | Sitzungsdateien (JSON Lines), Adapter für PokerTrainer-Entscheidungen. |
| 16 | Automatisierte Tests | `tests/unit/benchmark.test.js` |
| 17 | Erreichte Ergebnisse | J1 ✅ |
| 18 | Version | 0.3.0 (Entwicklungsfassung) |
| 19 | Quellcode | `src/benchmark/format.js` |
| 20 | Für Nichtprogrammierer | Ein einheitlicher „Fahrtenschreiber" für Entscheidungen: Was war bekannt, was wurde gerechnet, was wurde empfohlen. Ein späteres Prüfsystem kann diese Aufzeichnungen lesen und vergleichen. |

## Änderungen in 0.2.0 (27.11.2026)

Neu: Format `pai.benchmark/2` (`src/benchmark/session.js`): versiegelter Entscheidungsteil `decisionTime` (nur Wissen zur Entscheidungszeit, SHA-256-Siegel) und getrennt angehängtes `laterKnown` (tatsächliche Aktion, Board, Showdown, Ergebnis, in der Simulation `oracle`); Prüfung erkennt Manipulation, spätere Felder, zukünftige Board-Karten und Aktionen; Sitzungen als JSON Lines; Export `tools/benchmark-export.js`. Tests J2-1…3. Format /1 bleibt lesbar.

## Änderungen in 0.3.0 (27.11.2026)

Reproduzierbarer Offline-Referenzdatensatz `pai-referenz-v1` für System C (`tools/benchmark-reference.js`): Entscheidungen aus
festgelegten Seeds mit modellfreier Equity, Engine- und Modellversionen, Unsicherheiten; `--verify` erzeugt den Datensatz neu und
vergleicht die Listen-Prüfsumme. Der Datensatz enthält Empfehlungen der Engine; nach den Korrekturen der Prüfrunde 0.3.0 wurde er neu
erzeugt (Manifest mit neuer Prüfsumme). Die Datei wird jetzt versioniert (`.gitignore`-Ausnahme, C-5) und mit Pages veröffentlicht.
