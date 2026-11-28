# Modul 06 (JavaScript) – vorab festgelegte Kriterien 0.5.0

Festgelegt am 28.11.2026 **vor** der ersten Auswertung (L-71: Kriterien und Splits vor deren Erzeugung committen).
Gilt für `tests/unit/v05-vision.test.js` auf **synthetischen** Bildern (`tests/vision/synth.js`): Stil A (800×500, eigener
Darstellungsstil) und Stil B (1000×625 = Skalierung 125 %, andere Farben, Positionen und Glyphenformen). Synthetische Layouts ersetzen
**nicht** die Prüfung eines tatsächlich unabhängigen Trainers (Auftrag 5.0 §22); dieser Nachweis bleibt offen (AW-3).

Kalibrierung je Stil auf Seeds `kal-*`, Auswertung auf getrennten Seeds `test-*` (keine Überschneidung, im Test geprüft).

| Nr. | Kriterium | Grenze (je Stil) |
|---|---|---|
| V1 | Genauigkeit erkannter Karten (richtig / erkannt) | ≥ 0,995 |
| V2 | Abdeckung Karten (erkannt / sichtbar, ohne Animationsbilder) | ≥ 0,95 |
| V3 | Falsch als Karte erkannte leere Bereiche | 0 |
| V4 | Animationsbilder (Karte ohne Symbol) als Karte erkannt | 0 (müssen „unsicher“ sein) |
| V5 | Genauigkeit Zahlen (Pot, Stacks), Abdeckung | ≥ 0,99 / ≥ 0,95 |
| V6 | Hände „vollständig“ mit richtigen Startkarten und richtigem Board, Anteil an allen Händen | ≥ 0,90 |
| V7 | Hände „vollständig“ mit falschen Startkarten oder falschem Board | 0 |
| V8 | Profil A auf Bildern von Stil B (und umgekehrt): Layout „unpassend“ | 100 % |
| V9 | Hand mit widersprüchlichem Board (eingestreut) | Status „unsicher“ |

Genauigkeit und Abdeckung werden immer gemeinsam berichtet; hohe Genauigkeit durch Verwerfen ist kein Nachweis (§26).

## Verlauf (append-only)

- 28.11.2026, 1. Lauf auf `test-*`: **V1 und V6 nicht erreicht** (beide Stile; V3, V4, V5, V8 erreicht). Ursachen, ausschließlich auf
  getrennten Entwicklungs-Seeds `dev-*` untersucht: (1) Filzrand im Kartenbereich wurde von der Otsu-Schwelle als Tinte gewertet;
  (2) Gleitkomma-Rundung in `toPixels` (0,5075 · 800 → Pixel 405 statt 406) verschob Glyphenrahmen um eine Filzspalte. Korrektur:
  Kartenfläche über die kalibrierte Vorderseitenfarbe bestimmen (`cardBounds`), Tinte als Farbabstand zur Vorderseite, Rundung mit
  Toleranz. `test-*` gilt als verbraucht; Auswertung neu auf unberührten Seeds `test2-*` mit unveränderten Grenzen.
- 28.11.2026, 2. Lauf auf `test2-*`: V1–V4, V6–V9 erreicht (Karten Genauigkeit und Abdeckung je 1,000; 30/30 Hände richtig je Stil);
  **V5 nicht erreicht** (A: Genauigkeit 1,000, Abdeckung 0,619; B: 0,844 / 0,793). Ursache auf `dev-*`: Das Tausender-Komma berührt die
  folgende Ziffer; die Spaltenprojektion verschmolz beide, auch beim Lernen der Vorlagen. Korrektur: Randspalten mit Tinte nur im
  unteren Drittel der Zeile werden als Trennzeichen abgetrennt. `test2-*` verbraucht; Auswertung neu auf `test3-*`, Grenzen unverändert.
