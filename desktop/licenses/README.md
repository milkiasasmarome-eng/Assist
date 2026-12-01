# Drittanbieter-Lizenztexte (im Desktop-Paket unter `LIZENZEN/`)

Quelle jedes Textes: Originalrepositorium zum genannten Stand (für die in `tesseract.js-core` 7.0.0 einkompilierten Bibliotheken:
Submodul-Stände des Tags `v7.0.0` von naptha/tesseract.js-core, `.gitmodules`/`git ls-tree`), abgerufen am 29.11.2026.
Texte der npm-Pakete aus `node_modules` kopiert das Build-Skript (`tools/build-desktop.mjs`) bei jedem Build; fehlt einer, bricht der Build ab.

| Bestandteil | Stand | Lizenz | Enthalten in | Datei |
|---|---|---|---|---|
| Tesseract OCR (Fork Balearica/tesseract) | 2a9c1c4 | Apache-2.0 | `vendor/tesseract/core/*.wasm.js` | tesseract-LICENSE.txt |
| Leptonica | 4af068b | BSD-2-Clause (Leptonica-Lizenz) | core | leptonica-license.txt |
| zlib | 21767c6 (1.2.12) | Zlib | core | zlib-README.txt (Abschnitt „Copyright notice“) |
| libpng | a37d483 (1.6.38) | libpng-2.0 / PNG Reference Library License | core | libpng-LICENSE.txt |
| libjpeg (IJG, LuaDist-Spiegel) | 6c0fcb8 | IJG | core | libjpeg-README.txt (Abschnitt „LEGAL ISSUES“) |
| libtiff | b51bb15 | libtiff | core | libtiff-COPYRIGHT.txt |
| giflib | fa37672 | MIT | core | giflib-COPYING.txt |
| libwebp | 20ef03e | BSD-3-Clause + Patentzusage | core | libwebp-COPYING.txt, libwebp-PATENTS.txt |
| openlibm | ae2d916 | MIT / BSD / ISC (je Datei) | core | openlibm-LICENSE.md |
| buffer | 6.0.3 | MIT | `vendor/tesseract/worker.min.js` | buffer-LICENSE.txt |
| ieee754 | 1.2.1 | BSD-3-Clause | worker.min.js | ieee754-LICENSE.txt |
| base64-js | 1.5.1 | MIT | worker.min.js | base64-js-LICENSE.txt |
| regenerator-runtime, zlibjs, wasm-feature-detect, bmp-js, is-url, idb-keyval | aus `node_modules` | MIT / MIT / Apache-2.0 / MIT / MIT / Apache-2.0 | tesseract.min.js bzw. worker.min.js | beim Build kopiert |
| tesseract.js, tesseract.js-core | 7.0.0 | Apache-2.0 | vendor/tesseract | beim Build kopiert |
| Sprachdaten eng (@tesseract.js-data/eng, Daten aus tesseract-ocr/tessdata 4.0.0) | 1.0.0 / 4.0.0 | MIT (npm-Paket, ohne Lizenzdatei) / Apache-2.0 (tessdata) | vendor/tesseract/lang | tessdata-LICENSE.txt (Repositoriumslizenz, Stand main; der Tag 4.0.0 enthält keine Lizenzdatei) |

Welche npm-Pakete in `tesseract.min.js` und `worker.min.js` gebündelt sind, wurde aus den mitgelieferten Source-Maps
(`*.min.js.map`, Feld `sources`) ermittelt: tesseract.min.js → regenerator-runtime; worker.min.js → regenerator-runtime, zlibjs,
wasm-feature-detect, bmp-js, is-url, buffer, idb-keyval, base64-js, ieee754. Die Lizenzbanner der Bündel (`*.min.js.LICENSE.txt`)
liegen zusätzlich unverändert bei.
