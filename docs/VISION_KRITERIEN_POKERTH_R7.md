# PokerTH – Bewertungsaufnahme R7: vorab festgelegte Kriterien

Festgelegt am 29.11.2026 **vor** der Aufnahme von R7. R2–R6 sind keine unberührten Bewertungsaufnahmen mehr. Grundlage des Verfahrens:
`BILDERKENNUNG_URSACHEN_0.5.md` (Machbarkeitsnachweis auf R5/R6).

## Aufnahme und Ablauf

- PokerTH 1.1.2, lokale Bot-Partie, 6 Spieler, Spielgeld, Aufnahme 40 min (`tools/pokerth/record.sh`), Protokoll (*.pdb) nur als Referenz.
- **Profil fest:** `tests/fixtures/pokerth/profil-pokerth-1.1.2.json` (SHA-256 40cfcb11…dd8391, nur aus R6 gebaut). R7 wird nicht
  kalibriert; **alle** Hände werden ausgewertet.
- Code-Stand: der Commit, in dem diese Datei eingecheckt wird (Auswertung ohne Änderung an `src/`).
- Kette: abgeschlossene Aufzeichnung → Bilderkennung + OCR des Textprotokolls → Hände → Regelprüfung → SQLite → Gegnerprofil
  (`tools/ocr/machbarkeit-log.mjs`, `tools/pokerth/evaluate-r5.mjs --dump-frames`, `tools/ocr/machbarkeit-kette.mjs` mit denselben
  Produktmodulen wie die Anwendung). Zusätzlich die gebaute Desktop-Anwendung auf den ersten 10 Minuten (`tests/desktop/textlog.mjs`).
- Stacks-Stichprobe: 20 Bilder, Startwert `p4-R7`, vor jeder Erkennung manuell abgelesen und eingecheckt.

## Kriterien

| Nr. | Kriterium | Grenze |
|---|---|---|
| R7-K | Karten: Genauigkeit erkannter Karten je Bild | ≥ 0,995 |
| R7-S | Stacks: Genauigkeit / Abdeckung (Stichprobe) | ≥ 0,99 / ≥ 0,90 |
| R7-P | Textprotokoll: Präzision / Abdeckung der gelesenen Aktionen (Name, Typ, Betrag, Straße) gegen das Protokoll | ≥ 0,98 / ≥ 0,90 |
| R7-H | Vollständige, übernommene Hände / alle protokollierten Hände | ≥ 0,50 |
| R7-H0 | übernommene Hand, die vom Protokoll abweicht (Plätze, Namen, Stacks, Button, Aktionen, Beträge, Board, Auszahlung) | 0 |
| R7-M | SQLite: alle übernommenen Hände gespeichert, erneuter Import 0 neu; Profile aller Spieler gleich dem Referenzprofil derselben Hände (VPIP, PFR, 3-Bet, C-Bet, Fold to C-Bet, WTSD, AF) | erfüllt |
| R7-D | Desktop-Anwendung (erste 10 min): X1–X6 bestanden, alle exportierten Hände gleich dem Protokoll | erfüllt |

Berichtet werden immer gemeinsam: Genauigkeit, Abdeckung, vollständige Hände, erfolgreiche Übernahmen, Ablehnungsgründe.
Erwartung offen gelegt (aus der Machbarkeit): R7-H ≈ 0,6–0,75. Ein Verfehlen wird unverändert berichtet; Grenzen werden nicht gesenkt.

## Ergebnis R7 (angehängt nach der Auswertung, 29.11.2026)

Aufnahme 40 min, 2.466 Bilder; die Partie endete nach 40 Händen (≈ 21 min). Profil fest (40cfcb11…), keine Kalibrierung in R7,
alle 40 Hände ausgewertet. Ablesungen 1718c68, Auswertung `tools/pokerth/r7-auswertung.sh` (Code-Stand c0e3817…7404a57, `src/`
unverändert seit c0e3817). Rohdaten `tests/results/v05/pokerth-r7/`.

| Nr. | Ergebnis | Grenze | Bewertung |
|---|---|---|---|
| R7-K | 1,000 (2.480 Karten) | ≥ 0,995 | bestanden |
| R7-S | 1,000 / 1,000 (48 Werte) | ≥ 0,99 / ≥ 0,90 | bestanden |
| R7-P | Präzision **0,970** / Abdeckung 0,932 (449 von 482 Aktionen; 39 von 40 Handköpfen, 1 Lücke) | ≥ 0,98 / ≥ 0,90 | **nicht bestanden** (Präzision) |
| R7-H | **28/40 = 0,70** vollständig und übernommen | ≥ 0,50 | bestanden |
| R7-H0 | Werkzeug: 27 gleich Referenz, 1 „ohne Referenz“ (Hand 9). Hand 9 von Hand gegen die Rohzeilen des Protokolls geprüft: Plätze, Stacks, Button („starts as dealer“), alle Aktionen und Beträge, Board, Auszahlung gleich. Der Referenz-Import hatte Hand 9 abgelehnt, weil `Dealer_Seat` auf einen ausgeschiedenen Platz zeigt. **Abweichungen vom Protokoll: 0** | 0 | bestanden (nach manueller Prüfung, offen gelegt) |
| R7-M | 28 in SQLite, erneuter Import 0 neu; Werkzeug meldete „Profile ungleich“, weil Hand 9 in der Referenz fehlte; auf den 27 gemeinsamen Händen alle 6 Profile gleich (VPIP, PFR, 3-Bet, C-Bet, Fold to C-Bet, WTSD, AF) | erfüllt | bestanden (Vergleich auf denselben Händen, wie definiert) |
| R7-D | Desktop-Anwendung, erste 10 min (634 Bilder, 502 MB): X1, X2, X4–X6 bestanden; X3 formal 1/2 (die zweite Hand ist wieder Hand 9 ohne Referenz, manuell gleich). **Nur 2 von 14 Händen übernommen** | erfüllt | formal **nicht bestanden** (X3), inhaltlich keine falsche Übernahme |

Ursachen (nach der Auswertung; Werte oben unverändert):
1. R7-P: Straßenzeilen als „Turm“, „Rivero“ gelesen und nicht als Straßenwechsel erkannt ⇒ Aktionen der falschen Straße zugeordnet;
   das Messwerkzeug nutzt außerdem eine ältere Zeilengrammatik (ohne „hig blind“-Toleranz) als das Produktmodul.
2. R7-D: Die Anwendung liest das Protokoll nur in jedem 2. Bild. Bei R6 ohne Verlust (Entwicklungsprüfung), bei R7 nicht: weniger
   Lesarten je Zeile ⇒ falsch gelesene Straßen ⇒ falsch fortgeschriebene Stacks ⇒ Folgehände wegen Widerspruchs abgelehnt (sicher, aber
   geringe Abdeckung). Mit jedem Bild übernimmt dieselbe Logik 9 der ersten 14 Hände.
3. Fortschreibung aus Händen, die wegen eines Regelverstoßes abgelehnt wurden, überträgt deren Lesefehler.
4. Referenz-Import: totes Button – `Dealer_Seat` zeigt auf einen ausgeschiedenen Platz, PokerTH protokolliert den tatsächlichen Dealer
   als Aktion „starts as dealer“.

Folge: Die Kette ist am unabhängigen Trainer **nutzbar** (70 % der Hände vollständig übernommen, keine falsche Übernahme, Profile gleich
der Referenz). Nicht erreicht: Präzision des Textprotokolls 0,98 und die Abdeckung im Anwendungslauf. Korrekturen werden nur an einer
neuen Aufnahme bewertet.
