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
