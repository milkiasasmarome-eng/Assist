# Modul 06 (JavaScript) – Spielernamen: vorab festgelegte Kriterien 0.5.0

Festgelegt am 28.11.2026 **vor** dem ersten Auswertungslauf (L-71: Kriterien und Seeds vor der Auswertung committen). Betriebsart A
(Offline-Analyse abgeschlossener Aufzeichnungen autorisierter Trainingssimulationen); keine Verbindung zu Coach oder Strategie
(`tools/deps.js`). Gilt für die Namenstests in `tests/unit/v05-vision.test.js` auf **synthetischen** Bildern (`tests/vision/synth.js`,
Stil A 800×500 und Stil B 1000×625 mit je eigenem Namens-Glyphensatz). Synthetische Stile ersetzen keinen unabhängigen Trainer (AW-3).

## Verfahren (ohne neue Laufzeitabhängigkeit)

- Bereichstyp `seats[i].name` (Rechteck relativ 0..1), Zeichenklassen `[A-Za-z0-9_.-]`, Namen 1–24 Zeichen.
- Kalibrierung durch Beschriften eines sichtbaren Namens (`learnName`): Glyphen per Spaltenprojektion trennen; stimmt die Glyphenzahl
  nicht mit der Beschriftung überein, wird abgelehnt. Je Zeichen höchstens 40 Vorlagen (`templates.name`).
- Erkennung (`recognizeName`): jede Glyphe wird mit allen gelernten Zeichen verglichen (normierte Kreuzkorrelation, Lage und Breite
  der Glyphe innerhalb der Feldhöhe bleiben erhalten). Ergebnis „erkannt“ nur, wenn **jede** Glyphe über den Schwellen des Profils liegt,
  sonst „unsicher“ (Wert null); ohne Kontrast „leer“. Nicht gelernte Zeichen dürfen nie zu einem anderen Zeichen geraten werden.

## Seeds (getrennt, im Test geprüft)

| Zweck | Seeds |
|---|---|
| Kalibrierung | `kaln-A`, `kaln-B` |
| Diagnose und Einstellung der Verfahrensparameter | ausschließlich `dev-*` (z. B. `dev-names-A`) |
| Auswertung | `testn1-*` (unberührt bis zum ersten Lauf) |

## Kriterien (je Stil)

| Nr. | Kriterium | Grenze |
|---|---|---|
| N1 | Genauigkeit Namen (exakt richtig / als Name erkannt) | ≥ 0,99 |
| N2 | Abdeckung Namen (erkannt / sichtbare Namen; alle Zeichen kalibriert) | ≥ 0,95 |
| N3 | Leere Namensfelder (freier Sitz) als Name erkannt | 0 |
| N4 | Namen mit mindestens einem **nicht kalibrierten** Zeichen als Name erkannt | 0 (müssen „unsicher“ sein) |
| N5 | Spielerwechsel zwischen Händen: Anteil (Hand, Sitz) mit mindestens einer richtigen und keiner falschen Erkennung | ≥ 0,95 |
| N6 | Profil des einen Stils auf Bildern des anderen: Layout „unpassend“, keine Namen ausgegeben | 100 % |

Genauigkeit und Abdeckung werden immer gemeinsam berichtet (hohe Genauigkeit durch Verwerfen ist kein Nachweis, §26).

Für N4 werden vorab festgelegte Zeichen bei der Kalibrierung weggelassen (alle Namen mit diesen Zeichen werden nicht beschriftet):
Diagnose (`dev-*`): `E b 3 -`; Auswertung (`testn1-*`): `R F q 7 _ O` (absichtlich mit ähnlichen gelernten Zeichen wie P/B, E, g/p, 1,
o/0/Q). Die Auswertungsmenge wird während der Diagnose nicht verwendet.

Testumfang je Stil: 40 Hände mit Spielerwechseln (je Sitz und Hand Wechsel mit Wahrscheinlichkeit 0,35, freier Sitz 0,1), zwei Sitze
mit Namen; N4 auf einer eigenen Folge mit 60 Händen.

## Vergleich mit tesseract.js (Apache-2.0) – nur Dokumentation, keine Abhängigkeit

Gemessen am 28.11.2026 in einem Arbeitsordner außerhalb des Repositorys (`npm install --ignore-scripts tesseract.js@7.0.0
@tesseract.js-data/eng@1.0.0`, Kosten 0 €); **nicht** in `package.json` eingetragen. Gleiche synthetische Namensfelder für beide
Verfahren, eigene Seeds `tess-*` (weder Kalibrierung noch Auswertung der Kriterien), je Stil 100 Namensfelder (Spieler bleiben über
mehrere Hände sitzen, Namen kommen daher mehrfach vor). tesseract.js: Worker mit `eng`, Zeichen-Whitelist `[A-Za-z0-9_.-]`,
Seitensegmentierung 7 (eine Textzeile), Ausschnitt 1:1 und 3-fach vergrößert (nächster Nachbar).

| | Stil A | Stil B |
|---|---|---|
| tesseract.js, exakt richtig (1:1 / 3-fach) | 6 % / 5 % | 12 % / 5 % |
| tesseract.js, Zeit je Feld (1:1 / 3-fach), Start des Workers 1,2 s | 27 / 29 ms | 36 / 55 ms |
| eigenes Verfahren (Profil `kal-*`/`kaln-*`): Genauigkeit / Abdeckung | 1,00 / 1,00 | 1,00 / 1,00 |

Typische Fehler von tesseract.js: P→F, 0→8/6, B→E, V→U, 4→A/lt (Pixelschrift ohne Kantenglättung, 2–3 px Strichstärke). Es liefert
außerdem immer einen Text; ein „unsicher“ je Zeichen müsste über Konfidenzwerte nachgebaut werden.

Paketgröße: `tesseract.js` 1,4 MB, `tesseract.js-core` 30,6 MB (mehrere WASM-Varianten), Sprachdaten `eng` 13,9 MB (gzip 10,9 MB
bzw. 3,0 MB „best_int“); installiert 64 MB. Offline-Pfade: im Browser lädt tesseract.js Worker, Kern und Sprachdaten standardmäßig
von einem CDN; für Betriebsart A müssten `workerPath`, `corePath` und `langPath` auf eigene Dateien zeigen, und die CSP der
Offline-Seite (`script-src 'self'`) müsste WebAssembly-Übersetzung (`'wasm-unsafe-eval'`) und Blob-Worker erlauben.

**Entscheidung:** keine Übernahme. Für die festen Pixelschriften eines kalibrierten Trainers sind trainierte Glyphenvorlagen genauer,
kleiner (Profil ≈ 0,5 MB statt 64 MB), ohne CSP-Lockerung und mit „unsicher“ je Zeichen. tesseract.js bleibt eine Option für
Trainer mit kantengeglätteten, proportionalen Schriften, in denen Glyphen ineinanderlaufen (dort trennt die Spaltenprojektion nicht);
das ist hier nicht gemessen und bleibt offen.

## Verlauf (append-only)

- 28.11.2026: Kriterien und Seeds festgelegt, noch kein Auswertungslauf.
- 28.11.2026, 1. Lauf auf `testn1-*` (Stand 571beb1): **Stil B: N2 und N5 nicht erreicht** (Genauigkeit 1,0000, Abdeckung 0,8598
  bei n = 328; N5 0,8372 bei 43 Hand-Sitz-Paaren; N3 0 von 286 leeren Feldern; N4 0 von 239). Stil A: alle Kriterien erreicht
  (Genauigkeit und Abdeckung 1,0000 bei n = 440, N3 0 von 120, N4 0 von 161, N5 1,0000 bei 62 Paaren); N6 erreicht.
  Ursache, untersucht ausschließlich auf Bildern der Seeds `dev-*` (mit dem Profil aus `kal-B`/`kaln-B`): In der fetten Schrift von
  Stil B ähneln sich „B“ und „8“ (normierte Kreuzkorrelation 0,949–0,955); der Abstand zur zweitbesten Klasse lag damit knapp unter
  der Mindestdifferenz 0,05, beide Zeichen wurden „unsicher“ (auf `dev-*` mit diesem Profil: Abdeckung 0,736, Fehler nur bei „B“
  und „8“). Korrektur: `nameMinMargin` 0,05 → 0,03 (die Mindestähnlichkeit 0,96 schützt weiter vor geratenen, nicht gelernten
  Zeichen). Auf `dev-*` danach Abdeckung 1,000 (n = 885). `testn1-*` gilt als verbraucht; Auswertung neu auf unberührten Seeds
  `testn2-*` mit unveränderten Grenzen.
- 28.11.2026, 2. Lauf auf `testn2-*` (Stand 2c23bf5, Grenzen unverändert): **alle Kriterien erreicht.**

  | Stil | N1 Genauigkeit | N2 Abdeckung | n sichtbar | N3 leer → Name | N4 nicht kalibriert → Name | N5 | Spielerwechsel | N6 |
  |---|---|---|---|---|---|---|---|---|
  | A | 1,0000 | 1,0000 | 412 | 0 von 280 | 0 von 240 (übrige 161/161 richtig) | 1,0000 (46 Paare) | 21 | erreicht |
  | B | 1,0000 | 1,0000 | 496 | 0 von 262 | 0 von 144 (übrige 41/41 richtig) | 1,0000 (52 Paare) | 19 | erreicht |

  Einordnung: Pixelschriften ohne Kantenglättung, Rauschen ±6; Werte 1,0000 bedeuten hier nicht, dass echte Trainer ebenso gut
  erkannt werden (AW-3 bleibt offen). Die Schwellen `nameMinScore` 0,96 / `nameMinMargin` 0,03 sind an synthetischen Bildern
  eingestellt und je Profil änderbar.
