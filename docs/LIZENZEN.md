# Lizenzübersicht (Desktop-Paket 0.6.0-dev)

Stand 29.11.2026. Versionen aus `node_modules/*/package.json` bzw. den Submodul-Ständen von tesseract.js-core v7.0.0; Lizenzen aus den
mitgelieferten bzw. beim Build kopierten Lizenzdateien. Vollständige Texte: im Paket `LIZENZEN/`, Quelle `desktop/licenses/`
(Index mit Herkunft je Text: `desktop/licenses/README.md`). Das Programm ist **nicht signiert**; keine kostenpflichtigen Komponenten.

## Laufzeit (im Paket enthalten)

| Bestandteil | Version | Lizenz | Ort im Paket | Zweck |
|---|---|---|---|---|
| Eigener Quellcode (app/, src/, models/, desktop/) | 0.6.0-dev | nicht lizenziert (privat, `UNLICENSED`) | `resources/app.asar` | Anwendung |
| Electron (inkl. Chromium, Node.js) | 45.2.3 | MIT; Chromium-Komponenten diverse | `LICENSE`, `LICENSES.chromium.html` | Fenster, Laufzeit |
| tesseract.js | 7.0.0 | Apache-2.0 | `vendor/tesseract/tesseract.min.js`, `worker.min.js` | Texterkennung des Textprotokolls (Betriebsart A) |
| tesseract.js-core | 7.0.0 | Apache-2.0 | `vendor/tesseract/core/*.wasm.js` | OCR-Kern (WebAssembly) |
| darin einkompiliert: Tesseract OCR, Leptonica, zlib 1.2.12, libpng 1.6.38, libjpeg (IJG), libtiff, giflib, libwebp, openlibm | Submodul-Stände v7.0.0 | Apache-2.0, BSD-2, Zlib, libpng, IJG, libtiff, MIT, BSD-3 (+Patentzusage), MIT/BSD/ISC | `LIZENZEN/` | – |
| in `worker.min.js`/`tesseract.min.js` gebündelt: regenerator-runtime 0.13.11, zlibjs 0.3.1, wasm-feature-detect 1.10.1, bmp-js 0.1.0, is-url 1.2.4, idb-keyval 6.3.0, buffer 6.0.3, base64-js 1.5.1, ieee754 1.2.1 | siehe links | MIT, MIT, Apache-2.0, MIT, MIT, Apache-2.0, MIT, MIT, BSD-3-Clause | `LIZENZEN/`, Banner `*.min.js.LICENSE.txt` | Hilfsbibliotheken der OCR |
| Sprachdaten eng (@tesseract.js-data/eng; tessdata) | 1.0.0 / 4.0.0 | MIT (npm-Paket) / Apache-2.0 (tessdata) | `vendor/tesseract/lang` | OCR-Sprachmodell |

Die Laufzeit nutzt damit **ein npm-Paket** (tesseract.js mit Kern und Sprachdaten) samt den oben genannten gebündelten Bestandteilen;
alle übrigen Laufzeitteile sind eigener Code oder Electron.

## Nur Build (nicht im Paket)

| Bestandteil | Version | Lizenz | Zweck |
|---|---|---|---|
| @electron/packager | 20.3.0 | BSD-2-Clause | Paketierung |

## Nur Tests und Referenzen (nicht im Paket)

| Bestandteil | Version | Lizenz | Zweck |
|---|---|---|---|
| axe-core | 4.14.1 | MPL-2.0 | Barrierefreiheitstests |
| fake-indexeddb | 6.2.8 | Apache-2.0 | Unit-Tests |
| playwright-core | 1.65.1 | Apache-2.0 | Oberflächentests |
| Python: eval7, treys, phevaluator, scipy, scikit-learn, numpy | lokal installierte Stände, nicht festgeschrieben | MIT, MIT, Apache-2.0, BSD-3, BSD-3, BSD-3 | unabhängige Referenzprüfungen (`tests/reference/`) |
| PokerTH | 1.1.2 (Debian 1.1.2-3build4) | AGPL-3.0; Standard-Kartengrafik GFDL-1.2+ oder gemeinfrei (Wikimedia, Nutzer „Xiong“) | unabhängige Testumgebung; kein PokerTH-Code im Repository oder Paket |

## Testdaten und Vorlagen

- `tests/fixtures/pokerth/profil-pokerth-1.1.2.json` (nur Repository, **nicht im Paket**) enthält aus eigenen Bildschirmaufnahmen (R6)
  abgeleitete, verkleinerte und normierte Merkmalsvektoren der PokerTH-Standardkarten (GFDL-1.2+ oder gemeinfrei, siehe
  `/usr/share/doc/pokerth-data/copyright`) und gerenderter Spielernamen. Keine Bilddateien. Bei Weitergabe außerhalb des privaten
  Repositoriums gilt für die Kartenmerkmale die Wahl „gemeinfrei“ bzw. die GFDL-Pflichten.
- `tests/fixtures/pokerth/r6-lokale-botpartie.pdb`: Protokoll einer eigenen lokalen Bot-Partie (Spielgeld, keine echten Personen).
- Layoutprofile, die Nutzer selbst anlegen, entstehen lokal aus ihren eigenen Aufnahmen und werden nicht mitgeliefert.

Externe Kandidaten (PokerKit MIT, OpenSpiel Apache-2.0, AGPL-Solver) sind **nicht** im Paket; Bewertung in `MODULARCHITEKTUR.md`.
