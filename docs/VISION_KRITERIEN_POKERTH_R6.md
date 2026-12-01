# PokerTH – Bewertungsaufnahme R6: vorab festgelegte Kriterien

Festgelegt am 28.11.2026 **vor** der Aufnahme von R6. R2, R4, R5 sind verbraucht. Zweck: die nach R5 geänderten Teile an einer
neuen Aufnahme prüfen (Wortvorlagen für Namen/Aktionswörter; Rekonstruktion: unsicheres Board ⇒ unvollständig, Straße unbekannt bei
unsicherem Board, Handtrennung über sinkenden Pot auch mit eigenem Platz, Handende vor dem River nur mit sichtbaren Folds).
Aufnahme, Referenz, Zuordnung und Kalibrierung wie R5 (`VISION_KRITERIEN_POKERTH_R5.md`): 25 min, Kalibrierung ab Hand 1 bis
vollständig, Ablesungen vor der Erkennung eingecheckt, Werkzeug `tools/pokerth/evaluate-r5.mjs` (Startwert der Stichprobe `p4-R5`).
Aktionswörter/Marken werden nur in den Händen 1–5 abgelesen.

Kriterien und Grenzen **unverändert** wie R5 (R5-K, R5-N, R5-S, R5-A, R5-H, R5-H0, R5-Z, R5-M; hier R6-…).
Zusatz (vorab): Aktionen ohne sichere Straße werden nicht erfasst und zählen weder als beobachtet noch als richtig.

Erwartung offen gelegt (aus der Entwicklungsprüfung an den Kalibrierungshänden 6–11 von R5, nicht Bewertungsdaten):
Namen Abdeckung ≈ 0,3, Aktionen Präzision ≈ 0,9 / Abdeckung ≈ 0,2, vollständig-aber-falsch 0. R6-N-Abdeckung, R6-A, R6-H und
R6-M-Quote werden voraussichtlich verfehlt; R6-H0 = 0 ist das wichtigste Sicherheitskriterium. Grenzen werden nicht gesenkt.

## Ergebnis R6 (angehängt nach der Auswertung, 28.11.2026)

Code-Stand der Auswertung 7f76e56 (vor der Auswertung eingecheckt, während der Aufnahme), Ablesungen 4a52fbc. 25 min, 1.333 zugeordnete
Bilder, 39 Hände; Kalibrierung bis Hand 6, ausgewertet 33 Hände. Eigener Platz früh ausgeschieden, ab etwa Hand 10 nur 2–3 Spieler.
Ergebnis `tests/results/v05/pokerth-r6/ergebnis.json`.

| Nr. | R6 | R5 (zum Vergleich) | Grenze | Bewertung |
|---|---|---|---|---|
| R6-K | 1,000 (1.264 Karten) | 1,000 (802) | ≥ 0,995 | bestanden |
| R6-N | 1,000 / **0,126** | 1,000 / 0,076 | ≥ 0,99 / ≥ 0,90 | nicht bestanden |
| R6-S | 1,000 / **0,617** (47 Werte) | 1,000 / 1,000 | ≥ 0,99 / ≥ 0,90 | **nicht bestanden** (Abdeckung) |
| R6-A | **0,818** / **0,128** (33 von 227) | – / 0 | ≥ 0,99 / ≥ 0,50 | nicht bestanden |
| R6-H | **2/33** | 0/27 | ≥ 0,80 | nicht bestanden |
| R6-H0 | **3** | 18 | 0 | **nicht bestanden** |
| R6-Z | 0 | 0 | 0 | bestanden |
| R6-M | 0 falsch / Quote 0/33 | 0 / 0 | 0 / ≥ 0,30 | Quote nicht bestanden |

Ursachen (nach der Auswertung; Werte oben unverändert):
- R6-H0: zwei Hände endeten über den sinkenden Pot mit nur **einem** sicher gelesenen Stack (die Fold-Regel war damit erfüllt);
  eine Hand mit einem Fold-Wort, das zur Nachbarhand gehörte. Nach R6 geändert: mindestens zwei gesehene Sitze nötig (Test V5-CV R6) –
  **nicht** an einer neuen Aufnahme geprüft.
- R6-A: falsche Aktionen fast nur an Handgrenzen (Beschriftung der Nachbarhand); Abdeckung begrenzt durch die Bildrate (≈ 1 Bild/s,
  Beschriftungen wechseln schneller) und unsichere Wörter.
- R6-S: fünfstellige Stacks (z. B. 19,320) erst nach der Kalibrierung (bis Hand 6 nur vierstellige) – nicht weiter untersucht.
- Gedächtnis-Übernahme: Sicherheitskriterien gehalten (0 falsche Übernahmen, 0 falsche Namen), aber keine Hand vollständig belegt.

Bewertung: Karten am unabhängigen Trainer belastbar; Namen, Aktionen und Handrekonstruktion sind dort **nicht** einsatzreif. Die
Gedächtnis-Übernahme aus Bildern lehnt korrekt ab, liefert aber keine Daten. Weitere PokerTH-Aufnahmen nur mit neuem Ansatz (z. B.
höhere Bildrate, Handgrenzen über die Marken) und neuen Kriterien.
