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
