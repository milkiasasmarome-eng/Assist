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

## Ergebnis R8 (angehängt nach der Auswertung, 30.11.2026; Werte unverändert)

Aufnahme 40 min, 2.909 Bilder (≈ 1,2/s, unbelastete Maschine), eine Partie mit 68 protokollierten Händen. Eingefrorener Stand 6626197
(Produktbereiche identisch zu b23ac50; Linux-Build `BUILD.json` dirty=false), Profil fest (40cfcb11…), keine Kalibrierung an R8,
Stack-Ablesung fe7bcf6 vor jeder Erkennung. Rohdaten `tests/results/v06/pokerth-r8/`.

| Nr. | Ergebnis | Grenze | Bewertung |
|---|---|---|---|
| R8-K | 1,000 (3.840 Karten, 0 falsch) | ≥ 0,995 | bestanden |
| R8-S | 1,000 / 1,000 (83 abgelesene Werte) | ≥ 0,99 / ≥ 0,90 | bestanden |
| R8-P | Präzision 0,996 / Abdeckung 0,958 (757 richtig von 760 gelesenen, 790 protokollierten Aktionen; 62 von 68 Handköpfen, 1 Lücke; 2.402 Bilder mit passendem Layout) | ≥ 0,98 / ≥ 0,90 | bestanden |
| R8-H | 47/68 = 0,691 vollständig und korrekt übernommen (Werkzeugkette) | ≥ 0,50 | bestanden |
| R8-H0 | 0 Abweichungen in den festgelegten Feldern (47/47 gleich) | 0 | bestanden – siehe Anmerkung |
| R8-M | 47 in SQLite, erneuter Import 0 neu; alle 6 Profile gleich dem Referenzprofil | erfüllt | bestanden |
| R8-DUP | 46 von 47 Bildhänden als Dublette erkannt; **1 Hand doppelt gezählt** (Hand 65); Profile der Bildhände unverändert | erfüllt | **nicht bestanden** |
| R8-D | Anwendung volle Länge (835 s): X1–X6, X8 bestanden (47 Hände, alle gleich dem Protokoll, 0 neu beim Wiederholen, keine Netzanfrage); **X7 nicht bestanden** (46 statt 47 Dubletten) | erfüllt | **nicht bestanden** (wegen R8-DUP) |

Ablehnungsgründe der 15 nicht übernommenen Hände (häufigste): Board ungültig/zu kurz (6), Dealer-Marke unsicher (2), Platz widerspricht
der Partie (2), Button-Platz nicht beteiligt (1).

**Ursache R8-DUP (Diagnose nach Abschluss der Bewertung):** In Hand 65 setzt der Small Blind all-in nur 840 (Stufe 2.560). Die
Bildauswertung übernimmt den gesetzten Betrag als Blindstufe (`game.sb` = 840), das Protokoll die Stufe (2.560). Aktionen, Beträge,
Board und Auszahlung sind gleich; der Inhaltsschlüssel enthielt aber die Blindstufe, deshalb keine Dublette. **Anmerkung zu R8-H0:** Die
Blindstufe gehört nicht zu den festgelegten Vergleichsfeldern (wie R7); fachlich ist `game.sb` dieser einen Hand dennoch falsch. Korrektur
nach R8 (eigener Commit, Test mit diesem Fall) – sie gilt erst nach einer neuen, unberührten Aufnahme als unabhängig bestätigt.

**Folge:** Die programmunabhängige Offline-Kette ist an PokerTH unabhängig bestätigt (alle Erkennungs-, Übernahme- und Gedächtniskriterien
bestanden, keine falsche Übernahme); der quellenübergreifende Dublettenschutz verfehlte das Kriterium in 1 von 47 Fällen.
