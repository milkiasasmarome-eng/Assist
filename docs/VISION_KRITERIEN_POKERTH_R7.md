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
