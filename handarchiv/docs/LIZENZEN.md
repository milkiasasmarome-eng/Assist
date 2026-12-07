# Lizenzübersicht

Stand: 07.12.2026, Handarchiv 0.1.0-rc.2. Kosten aller Bestandteile: 0,00 Euro (keine kostenpflichtigen Bibliotheken, Dienste oder
Codesignierung).

## 1. Eigenes Programm

| Bestandteil | Lizenz |
|---|---|
| Poker-Handarchiv (`handarchiv/`, Programmcode, Oberfläche, Profile, Dokumentation) | keine Lizenz vergeben (`UNLICENSED`, private Nutzung durch den Auftraggeber); übernommene Teile des Ausgangsprojekts PAI siehe `docs/UEBERNAHME.md` und `HERKUNFT.json` |

## 2. Im Paket enthalten (Laufzeit)

Ort im Paket: Programmordner (`LICENSE`, `LICENSES.chromium.html`) und `resources/app/LIZENZEN/` (Texte und Herkunftstabelle
`README.md`). Die Liste der npm-Pakete mit Version und Lizenz steht zusätzlich in `BUILD.json` (`dependencies`).

| Bestandteil | Version | Lizenz | Lizenztext im Paket |
|---|---|---|---|
| Electron | 45.2.3 | MIT | `LICENSE` |
| Chromium und dessen Drittkomponenten (Teil von Electron) | mit Electron 45.2.3 | BSD-3-Clause und weitere, je Komponente | `LICENSES.chromium.html` |
| tesseract.js (nur Node-Pfad `src/`) | 7.0.0 | Apache-2.0 | `LIZENZEN/tesseract.js-7.0.0-LICENSE.md.txt` |
| tesseract.js-core (WebAssembly) | 7.0.0 | Apache-2.0 | `LIZENZEN/tesseract.js-core-7.0.0-LICENSE.txt` |
| darin einkompiliert: Tesseract OCR, Leptonica, zlib, libpng, libjpeg, libtiff, giflib, libwebp, openlibm | Stände siehe `LIZENZEN/README.md` | Apache-2.0, BSD-2-Clause, Zlib, libpng-2.0, IJG, libtiff, MIT, BSD-3-Clause + Patentzusage, MIT/BSD/ISC | je eigene Datei in `LIZENZEN/` |
| @tesseract.js-data/eng (Sprachdaten aus tessdata 4.0.0) | 1.0.0 | MIT (Paket), Apache-2.0 (Daten) | `LIZENZEN/tessdata-LICENSE.txt` |
| bmp-js | 0.1.0 | MIT | `LIZENZEN/bmp-js-0.1.0-LICENSE.txt` |
| is-url | 1.2.4 | MIT | `LIZENZEN/is-url-1.2.4-LICENSE-MIT.txt` |
| regenerator-runtime | 0.13.11 | MIT | `LIZENZEN/regenerator-runtime-0.13.11-LICENSE.txt` |
| wasm-feature-detect | 1.10.1 | Apache-2.0 | `LIZENZEN/wasm-feature-detect-1.10.1-LICENSE.txt` |
| zlibjs | 0.3.1 | MIT | `LIZENZEN/zlibjs-0.3.1-LICENSE.txt` |

Nicht ausgeliefert (vom Build ausgeschlossen, Liste `excluded` in `BUILD.json`): die Browser-Bündel von tesseract.js und die
Netzbibliotheken `node-fetch`, `whatwg-url`, `tr46`, `webidl-conversions` sowie `idb-keyval` – das Programm lädt keine Daten aus dem
Netz.

## 3. Nur für den Build (nicht im Paket)

| Werkzeug | Version | Lizenz |
|---|---|---|
| Node.js mit npm | 22 LTS | MIT (npm: Artistic-2.0) |
| @electron/packager (per `npm exec`, nicht in `package.json`) | 20.3.0 | BSD-2-Clause |
| ZIP: `tar.exe` (Windows, Systembestandteil) bzw. Info-ZIP (Linux) | System | Systemlizenz bzw. Info-ZIP-Lizenz |

## 4. Nur für Tests und Praxisaufnahmen (nicht im Paket)

| Werkzeug / Programm | Version | Lizenz | Zweck |
|---|---|---|---|
| PokerTH | 1.1.2 (Debian-Paket) | AGPL-3.0+ (mit OpenSSL-Ausnahme) | Trainingsprogramm der Aufnahmen D1/D1b/E1; wird nur bedient und aufgenommen, nicht verändert oder ausgeliefert |
| PokerTrainer 2.1 | eigenes Programm des Auftraggebers | – | Trainingsprogramm der Aufnahmen D2b/E2/E3; unverändert benutzt |
| PyPokerGUI / PyPokerEngine | 0.0.6 | MIT | nur Erkundung (Kompatibilität) |
| Playwright | 1.63.0 | Apache-2.0 | Steuerung des Browsers mit dem PokerTrainer und der Desktop-Anwendung im Testgerüst |
| Python openpyxl | 3.1.5 | MIT | unabhängige Gegenprobe der Excel-Datei (optional, `XLSX_PYTHON`) |
| Xvfb, xdotool | System | MIT/X11 | virtuelle Bildschirme und Tastatur für die Praxisaufnahmen |
| strace | System (6.x) | LGPL-2.1-or-later | Mitschnitt der Verbindungsaufrufe in der Netzprüfung (K12, `tests/praxis/netzpruefung.mjs`) |
| Info-ZIP `unzip` | System | Info-ZIP-Lizenz | Inhaltsliste des Pakets in der Paketprüfung (K13) |

## 5. Hinweise

- Die Texte unter `LIZENZEN/` werden bei jedem Build aus `node_modules` bzw. `desktop/licenses/` kopiert; fehlt eines der Pakete,
  bricht der Build ab. `@tesseract.js-data/eng` hat keine eigene Lizenzdatei; die Daten sind durch `tessdata-LICENSE.txt` abgedeckt.
- Das Paket ist nicht signiert (keine kostenpflichtige Codesignierung); Integrität über `SHA256SUMS.txt`.
