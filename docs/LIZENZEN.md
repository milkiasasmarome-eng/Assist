# Lizenzübersicht (Desktop-Paket 0.5.0-dev)

Stand 28.11.2026. Geprüft anhand der npm-Registry bzw. der im Paket mitgelieferten Lizenzdateien.

| Bestandteil | Version | Lizenz | Im Paket | Zweck |
|---|---|---|---|---|
| Eigener Quellcode (app/, src/, models/, desktop/) | 0.5.0-dev | nicht lizenziert (privat, `UNLICENSED`) | ja | Anwendung |
| Electron | 45.2.3 | MIT (`LICENSE` im Paket) | ja | Laufzeit (Fenster, Chromium, Node) |
| Chromium und Drittkomponenten in Electron | mit Electron | diverse (`LICENSES.chromium.html` im Paket) | ja | Laufzeit |
| @electron/packager | 20.3.0 | BSD-2-Clause | nein (nur Build) | Paketierung |
| axe-core | 4.14.x | MPL-2.0 | nein (nur Tests) | Barrierefreiheitstests |
| fake-indexeddb | 6.2.x | Apache-2.0 | nein (nur Tests) | Unit-Tests |
| playwright-core | 1.65.x | Apache-2.0 | nein (nur Tests) | Oberflächentests |
| Python-Referenzen eval7, treys, phevaluator, scipy, scikit-learn, numpy | – | Apache-2.0 / MIT / BSD | nein (nur Tests) | unabhängige Referenzprüfungen |

| PokerTH 1.1.2 | – | AGPL-3.0 (Kartengrafik GFDL-1.2+/gemeinfrei) | nein (nur Testumgebung, Aufzeichnungen nicht im Repository) | unabhängiger Testtrainer |
| tesseract.js 7.0.0 + tesseract.js-core 7.0.0 | – | Apache-2.0 | **ja** (ab 0.5.1: `vendor/tesseract`, nur Laufzeitdateien) | Texterkennung des Textprotokolls (Betriebsart A) |
| Sprachdaten eng 4.0.0 (@tesseract.js-data/eng 1.0.0; tessdata) | – | MIT (Paket), Apache-2.0 (tessdata) | **ja** (`vendor/tesseract/lang`) | Texterkennung |

Keine Laufzeitabhängigkeiten aus npm; keine kostenpflichtigen Komponenten; keine Codesignierung. Externe Kandidaten (PokerKit MIT,
OpenSpiel Apache-2.0, AGPL-Solver) sind **nicht** im Paket; tesseract.js ist seit 0.5.1 enthalten – Bewertung in `MODULARCHITEKTUR.md`.
