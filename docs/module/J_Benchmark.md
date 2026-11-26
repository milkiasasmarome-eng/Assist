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
| 18 | Version | Format `pai.benchmark/1` |
| 19 | Quellcode | `src/benchmark/format.js` |
| 20 | Für Nichtprogrammierer | Ein einheitlicher „Fahrtenschreiber" für Entscheidungen: Was war bekannt, was wurde gerechnet, was wurde empfohlen. Ein späteres Prüfsystem kann diese Aufzeichnungen lesen und vergleichen. |
