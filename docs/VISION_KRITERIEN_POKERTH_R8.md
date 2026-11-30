# PokerTH – unabhängige Offline-Prüfung R8: vorab festgelegte Kriterien (0.6.0)

Festgelegt am 30.11.2026 **vor** der Aufnahme von R8 (Ergänzungen aus der unabhängigen Vorprüfung ebenfalls vor der Aufnahme;
ein erster Aufnahmeversuch unter Last wurde unausgewertet verworfen, L-98). R2–R7 sind verbraucht (R7 nur noch Diagnose). Zweck: unabhängiger Abschlusstest
der Offline-Kette 0.6.0 (Korrekturen nach R7, neutraler Handbaustein, Dublettenschutz, Aufzeichnungsformat) am unabhängig entwickelten
Trainer PokerTH.

## Aufnahme und Ablauf

- PokerTH 1.1.2 (Debian 1.1.2-3build4), lokale Bot-Partie, 6 Spieler, Spielgeld, Aufnahme 40 min mit `tools/pokerth/record.sh`
  (externes Testgerüst, Fenster 1024×600, ≈ 1 Bild/s). PokerTHs Protokoll (*.pdb) ist **nur Referenz**, nie Eingabe der Analyse.
- **Eingefrorener Produktstand:** der Commit, in dem diese Datei eingecheckt wird; bis zum Abschluss der Bewertung keine Änderung an
  `src/`, `app/`, `desktop/`, `models/`, `tools/`, `tests/desktop/` (Ergänzung nach der unabhängigen Vorprüfung, vor der Aufnahme:
  das Auswertungsskript bricht bei geändertem Baum ab und schreibt Commit und Tree-Kennung nach `stand.json`). Gebaut wird der
  Linux-Build genau dieses Commits. OCR-Zwischenstände werden vor dem Lauf gelöscht; gelesen werden wie im Produkt nur Bilder mit
  passendem Layout; die Referenz muss genau eine Partie enthalten.
- **Profil fest:** `tests/fixtures/pokerth/profil-pokerth-1.1.2.json` (SHA-256 40cfcb11…dd8391, aus R6). Keine Kalibrierung an R8.
- **Einheitliche Produkt- und Messlogik:** Textprotokoll über `tools/ocr/machbarkeit-log.mjs` (seit 0.6.0 mit `src/vision/ocr-log.js`,
  `src/vision/textlog.js` und der Adaptergrammatik), Kette über `tools/ocr/machbarkeit-kette.mjs` (Produktmodule), Bilderkennung über
  `tools/pokerth/evaluate-r5.mjs --dump-frames` (Produktmodule `recognize`, `layout`), und **zusätzlich die gebaute Anwendung über
  die volle Länge** (`tests/desktop/textlog.mjs` mit Bilderordner ⇒ Aufzeichnungsdatei pai.aufzeichnung/2).
- **Stack-Stichprobe:** 20 Bilder, Startwert `p4-R8`, vor jeder Erkennung manuell abgelesen und eingecheckt.
- Reihenfolge: Kriterien einchecken → Aufnahme → Ablesungen einchecken → Auswertung mit `tools/pokerth/r8-auswertung.sh` → Ergebnis
  unverändert anhängen. Keine Anpassung an R8-Daten vor Abschluss der Bewertung; Grenzen werden nicht gesenkt.

## Kriterien (mindestens die R7-Anforderungen)

| Nr. | Kriterium | Grenze |
|---|---|---|
| R8-K | Karten: Genauigkeit erkannter Karten je Bild | ≥ 0,995 |
| R8-S | Stacks: Genauigkeit / Abdeckung (Stichprobe 20 Bilder) | ≥ 0,99 / ≥ 0,90 |
| R8-P | Textprotokoll: Präzision / Abdeckung der gelesenen Aktionen (Name, Art, Betrag, Straße) gegen das Protokoll | ≥ 0,98 / ≥ 0,90 |
| R8-H | vollständig und korrekt übernommene Hände / alle protokollierten Hände (Werkzeugkette) | ≥ 0,50 |
| R8-H0 | übernommene Hand, die vom Protokoll abweicht (Plätze, Namen, Stacks, Button, Aktionen, Beträge, Board, Auszahlung) | 0 |
| R8-M | SQLite: alle übernommenen Hände gespeichert, erneuter Import 0 neu; Profile aller Spieler gleich dem Referenzprofil derselben Hände (VPIP, PFR, 3-Bet, C-Bet, Fold to C-Bet, WTSD, AF) | erfüllt |
| R8-DUP | Import des regulären Protokolls derselben Partie ins selbe Gedächtnis: jede übernommene Bildhand als Dublette aus anderer Quelle erkannt, kein doppelter statistischer Import, Profile unverändert | erfüllt |
| R8-D | gebaute Anwendung, volle Länge: Auswertung abgeschlossen, keine Netzanfrage, übernommene Hände ≥ 0,50 aller protokollierten und alle gleich dem Protokoll, erneuter Import 0 neu, R8-DUP in der Anwendung (X1–X8) | erfüllt |

Berichtet werden immer: Werte, Stichprobenumfänge (Bilder, Karten, Stack-Werte, Aktionen, Hände), Ablehnungsgründe, verbleibende
Fehler. Offen gelegte Erwartung (aus der Diagnose an verbrauchten R7-Daten, `tests/results/v06/diagnose-r7-produktlogik.json`):
Präzision ≈ 0,99, Abdeckung ≈ 0,98, R8-H ≈ 0,6–0,8. Ein Verfehlen wird unverändert berichtet.

## Testklassen (Klärung des Widerspruchs aus 0.5.1)

- **Synthetische Unit-Tests:** `tests/unit/v05-textlog.test.js`, `v06-adapter.test.js` – künstliche Protokolle, keine Bilder.
- **Diagnose auf verbrauchten Entwicklungsdaten:** Wiederholungen an R7 nach den Korrekturen (0.5.1: 30/40 Werkzeug, 11/14
  Anwendung; 0.6.0: Präzision 0,992 / Abdeckung 0,983 mit Produktlogik). Diese Zahlen zeigen nur, dass die Korrekturen auf den Daten
  wirken, an denen die Fehler gefunden wurden; sie sind **kein** unabhängiges Ergebnis. „Nur synthetisch geprüft“ (0.5.1) meinte: nicht an
  unberührten Daten bewertet – beide Aussagen gelten zugleich.
- **Integrationstests:** Desktop-Rauchtest, Betriebsart B mit echtem Trainer, Sicherheitstest, E2E, Adapterentfernung.
- **Unabhängiger Abschlusstest:** nur R8 (diese Datei).
