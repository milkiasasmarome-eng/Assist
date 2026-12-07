# Drittanbieter-Lizenztexte (im Desktop-Paket unter `LIZENZEN/`)

Quelle jedes Textes: Originalrepositorium zum genannten Stand (für die in `tesseract.js-core` 7.0.0 einkompilierten Bibliotheken:
Submodul-Stände des Tags `v7.0.0` von naptha/tesseract.js-core, `.gitmodules`/`git ls-tree`), abgerufen am 29.11.2026.
Texte der npm-Pakete aus `node_modules` kopiert das Build-Skript (`tools/build.mjs`) bei jedem Build; fehlt ein Paket, bricht der Build ab.

**Poker-Handarchiv (seit 0.1.0):** Die Texterkennung läuft im Hauptprogramm über den **Node-Pfad** von tesseract.js
(`node_modules/tesseract.js/src`, Thread `worker-script/node`). Die Browser-Bündel (`tesseract.js/dist`, `worker.min.js`) und die
Netzbibliotheken (`node-fetch`, `whatwg-url`, `tr46`, `webidl-conversions`) sowie `idb-keyval` werden **nicht** ausgeliefert
(Liste `excluded` in `BUILD.json`). Damit entfallen die nur in `worker.min.js` gebündelten Pakete buffer, ieee754 und base64-js;
ihre Lizenztexte liegen deshalb nicht mehr bei.

| Bestandteil | Stand | Lizenz | Enthalten in | Datei |
|---|---|---|---|---|
| Tesseract OCR (Fork Balearica/tesseract) | 2a9c1c4 | Apache-2.0 | `web/node_modules/tesseract.js-core/*.wasm.js` | tesseract-LICENSE.txt |
| Leptonica | 4af068b | BSD-2-Clause (Leptonica-Lizenz) | core | leptonica-license.txt |
| zlib | 21767c6 (1.2.12) | Zlib | core | zlib-README.txt (Abschnitt „Copyright notice“) |
| libpng | a37d483 (1.6.38) | libpng-2.0 / PNG Reference Library License | core | libpng-LICENSE.txt |
| libjpeg (IJG, LuaDist-Spiegel) | 6c0fcb8 | IJG | core | libjpeg-README.txt (Abschnitt „LEGAL ISSUES“) |
| libtiff | b51bb15 | libtiff | core | libtiff-COPYRIGHT.txt |
| giflib | fa37672 | MIT | core | giflib-COPYING.txt |
| libwebp | 20ef03e | BSD-3-Clause + Patentzusage | core | libwebp-COPYING.txt, libwebp-PATENTS.txt |
| openlibm | ae2d916 | MIT / BSD / ISC (je Datei) | core | openlibm-LICENSE.md |
| regenerator-runtime, zlibjs, wasm-feature-detect, bmp-js, is-url | aus `node_modules` | MIT / MIT / Apache-2.0 / MIT / MIT | `web/node_modules/` (Node-Pfad) | beim Build kopiert |
| tesseract.js (nur `src/`), tesseract.js-core | 7.0.0 | Apache-2.0 | `web/node_modules/` | beim Build kopiert |
| Sprachdaten eng (@tesseract.js-data/eng, Daten aus tesseract-ocr/tessdata 4.0.0) | 1.0.0 / 4.0.0 | MIT (npm-Paket, ohne Lizenzdatei) / Apache-2.0 (tessdata) | `web/node_modules/@tesseract.js-data/eng` | tessdata-LICENSE.txt (Repositoriumslizenz, Stand main; der Tag 4.0.0 enthält keine Lizenzdatei) |

Hinweis zum Ausgangsprojekt: Dort wurden zusätzlich die Browser-Bündel `tesseract.min.js`/`worker.min.js` ausgeliefert (Inhalt laut
Source-Maps u. a. buffer, ieee754, base64-js, idb-keyval). Im Handarchiv entfallen diese Bündel.
