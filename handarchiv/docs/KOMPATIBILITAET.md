# Kompatibilität mit Trainingsprogrammen

Stand: 07.12.2026, Handarchiv 0.1.0-rc.1. Messwerte der Bewertungsaufnahmen stehen im Testbericht (`docs/TESTERGEBNISSE.md` im Quellstand, nicht im Programmpaket); hier nur,
was je Programm unterstützt wird, wie es eingerichtet ist und wo die Grenzen liegen.

Das Handarchiv kennt keinen Trainer im Programmcode. Ein Trainer wird ausschließlich durch Daten beschrieben:

- **Layoutprofil** `pai.layout/1` (`src/layouts/<ordner>/profil.json`): Bildbereiche (Board, eigene Karten, Stacks, Protokoll),
  Prüfpunkte, gelernte Vorlagen für Karten und Ziffern, Schwellen.
- **Grammatik** `pai.grammatik/1` (`src/layouts/<ordner>/grammatik.json`): Zeilenformen des sichtbaren Handverlaufs, Zahlenformat,
  Tischangaben (Nachkauf zwischen Händen, eigener Name) und Zeitfenster.

Ein Ordner entfernt ⇒ Trainer entfernt (Test HA-M1). Neue Trainer: Kalibrierassistent der Oberfläche (Layoutkalibrierung) und eine
Grammatik als JSON-Datei.

## Übersicht

| Programm | Version | Status | Profil | Hände | Teilbeobachtungen | Eigene Karten | Board | Belegt durch |
|---|---|---|---|---|---|---|---|---|
| PokerTH | 1.1.2 (lokales Spiel, 6 Spieler) | **unterstützt** | `pokerth-1.1` (Fenster 1280×800) | ja | ja | ja | ja | Entwicklungsaufnahmen D1/D1b, Bewertungsaufnahme E1 |
| PokerTrainer (eigenes Programm) | 2.1.0 (Offline-Einzeldatei, Browser) | **unterstützt** | `pokertrainer-2.1` (Seite 1280×1120) | ja | ja | ja | ja | Entwicklungsaufnahme D2b, Bewertungsaufnahme E2 |
| PokerTrainer in anderer Fenstergröße | 2.1.0 | **Kalibrierung erforderlich** (gewollt) | – | nein | nein | nein | nein | Bewertungsaufnahme E3 |
| PyPokerGUI | 0.0.6 (MIT, lokaler Server mit Beispiel-KI) | **eingeschränkt** | – | nein | nein | nur nach eigener Kalibrierung | nur nach eigener Kalibrierung | Erkundung (kein Textprotokoll im Bild) |
| Programm 4 | – | [OFFEN: Programm auswählen] | – | – | – | – | – | – |
| Programm 5 | – | [OFFEN: Programm auswählen] | – | – | – | – | – | – |

Langfristiges Ziel sind mindestens fünf Programme. Nachgewiesen sind zwei (PokerTH, PokerTrainer) sowie ein unbekanntes Layout (E3).
Voraussetzungen für ein weiteres Programm: lokal und ohne Echtgeld, Gegner sind Bots, ein **sichtbarer Handverlauf als Text** (ohne
ihn sind Aktionen nicht zuverlässig beobachtbar, das Handarchiv übernimmt dann nur Bildangaben und keine Hände), Lizenz erlaubt
Bildschirmaufnahmen für eigene Trainingszwecke. Ausgeschlossen sind Clients fremder Pokerplattformen (Grundsatz 1 in `AGENTS.md`).

## PokerTH 1.1.2

- Aufnahme: Fenster 1280×800, Aufnahmebereich ganzes Fenster; Textprotokoll rechts unten („Log“).
- Grammatik: englische Zeilen („Player 3 posts small blind ($20)“, „## Game: 1 | Hand: 7 ##“), Beträge in ganzen Chips.
- Button aus der Dealer-Marke (Bild), gegen die Blind-Reihenfolge geprüft. Startstacks aus dem Bild vor dem Handkopf, sonst
  Fortschreibung aus der Vorhand (PokerTH ändert Stacks nur durch Aktionen).
- Gezeigte Karten werden nicht gelesen (als unbekannt gekennzeichnet).
- Kartenbild: Die Spitze des Pik-Symbols ragt in das Rangfeld; bis L-H18 waren Pik-Ass und Pik-König deshalb immer „unsicher“ (Hände
  bis zum River wurden mit „Board zu kurz“ abgelehnt). Seit L-H18 auf allen 664 Bildern der Entwicklungsaufnahme dev1: Board 1862/1862
  richtig, 0 falsch, 0 unsicher (`tests/praxis/kartenpruefung.mjs`).
- Referenz für Messungen: PokerTH protokolliert Lochkarten nur bei gezeigten Händen; eigene Karten sind deshalb nur in Händen mit
  eigenem Showdown gegen die Referenz prüfbar.
- Grenzen: Partienummern wiederholen sich über Programmstarts; Zuordnung zu Referenzen deshalb je Partie.
- Bewertung (Einzelheiten `docs/TESTERGEBNISSE.md`): E1′ (Messstand `6cea5f9`, 15 Minuten, 22 Hände in der Referenz) – 20 vollständige
  Hände, alle richtig; 1 Teilbeobachtung, verträglich (totes Button am Partiebeginn); 1 verworfen (Aufnahme endete vor der Auszahlung).
  E1 (Stand `9a56fe9`, vor L-H18): 6 vollständige Hände, alle richtig, 15 Teilbeobachtungen verträglich – Mindestzahl 10 verfehlt.

## PokerTrainer 2.1 (eigenes Programm)

- Aufnahme: Browserseite 1280×1120 (bei 1280×1000 verschiebt eine Bildlaufleiste der Seite das Layout, sobald der Handverlauf lang
  wird), Aufnahmebereich = Seiteninhalt ohne Fensterleiste. Der Coach muss aus sein. Die Übersetzungsleiste von Chromium und andere
  Browserhinweise rechts oben stören nicht (keine Prüfpunkte dort).
- Grammatik (`pokertrainer-2.1/grammatik.json`): deutsche Zeilen („Udo postet Small Blind 0,50“, „Hanna: Raise auf 2,50“, „Nicht
  gecallter Einsatz 1,00 zurück an Udo“, „Hand #66 · Button: Yara“), Beträge mit Dezimalkomma (0,50 = 50 Einheiten), nummerierte
  Liste. Die Fußzeile der Seite unter einem kurzen Verlauf wird ausgeblendet (`ausblenden`). Texterkennungs-Lesarten von „zurück“
  („zuriick“, „zurlck“, „zurick“) werden in der Rückgabezeile toleriert (L-H16), Namen und Beträge nie.
- **Protokoll je Hand neu nummeriert** (`protokoll {zeilennummer, neuJeHand: true}`, L-H15): Der Trainer beginnt den Verlauf mit jeder
  Hand bei „1. Hand #N“. Der Neubeginn ist eine Handgrenze; ein Sprung der Zeilennummern (z. B. 6 → 9 beim Vorspulen nach eigenem
  Fold) ist eine nachgewiesene Lücke.
- **Board**: Der Trainer zentriert die Kartenreihe (Flop auf den mittleren Plätzen, Turn um eine halbe Karte versetzt) und schiebt
  sie bei sichtbarem Pot-Schild rund 18 px tiefer. Das Profil sucht das Board deshalb als Kartenreihe im Band `regions.boardBand`
  (`thresholds.boardSearch`, L-H16). Abgedunkelte Karten am Handende und vom Ergebnisbanner überdeckte Reihen gelten als unsicher.
- **Button**: aus Protokollreihenfolge und festem eigenem Platz abgeleitet (`tisch.eigenerName: "Du"`, eigener Platz unten), geprüft
  gegen die Kopfzeile „Button: NAME“; gekennzeichnet als `buttonFrom: "Protokollreihenfolge und eigener Platz"` (L-H11). Die
  Dealer-Marke des Trainers ist im Bild nicht zuverlässig lesbar (wandert mit der Boxhöhe, weiß auf weiß).
- **Startstacks**: aus den ersten Bildern der Hand zurückgerechnet (angezeigter Stack + sichtbare Einsätze), mindestens zwei
  übereinstimmende Bilder (`zeitfenster.startstacks: "ersteHandbilder"`, L-H13). Grund: Nachkauf und Gegnertausch zeigt der Trainer
  erst mit dem neuen Handkopf. Keine Fortschreibung zwischen Händen (`tisch.nachkaufZwischenHaenden: true`).
- **Stacks im Bild**: Die Sitzboxen ändern ihre Höhe (Zeilenumbruch, Spieler am Zug hervorgehoben); gelesen wird nur eine vollständig
  im Bereich liegende Zeile der Form „…,NN“ (L-H10), die graue BB-Angabe dahinter wird abgetrennt (L-H09).
- **Verhalten des Trainers mit Folgen für die Abdeckung**: Hat der eigene Spieler gefoldet, spielt der Trainer die Hand ohne sichtbare
  Zwischenschritte zu Ende; das Protokoll springt zur nächsten Hand. Solche Hände haben kein sichtbares Handende und werden nur als
  Teilbeobachtung (bis zum letzten sichtbaren Schritt) übernommen. Vollständige Hände entstehen, wenn der eigene Spieler bis zum Ende
  beteiligt ist oder alle anderen vor ihm aufgeben.
- Gegnertausch alle 30 Hände: Die erste Hand mit dem neuen Namen bleibt zurückgestellt, die Folgehand bestätigt den Wechsel (L-H07).
- Gezeigte Karten werden nicht gelesen.
- Profil erzeugt mit `tests/praxis/kalibrierung-pokertrainer.mjs` aus der Entwicklungsaufnahme D2b (Geometrie
  `tests/praxis/pokertrainer-2.1-geometrie.json`); Prüfung auf denselben Bildern: Karten 819 richtig, 0 falsch, 9 unsicher; Stacks
  458 richtig, 0 falsch, 6 unsicher; Board-Suche auf allen 840 Bildern: 311 Boards richtig, 0 falsch, 26 unsicher.
- Gesamtauswertung der Entwicklungsaufnahme D2b (Abgleich mit der Trainer-Sicherung, nur Entwicklung – keine Abnahmemessung): 40
  vollständige Hände, alle richtig; 8 Teilbeobachtungen, alle verträglich; eigene Karten 38 richtig, 2 fehlend, 0 falsch; 22 Hände
  abgelehnt (häufigste Gründe: Dealer-Marke nicht sicher, nachgewiesene Protokolllücke, Handende fehlt).
- Bewertung E2 (Messstand `9a56fe9`, Einzelheiten `docs/TESTERGEBNISSE.md`): 55 vollständige Hände, alle richtig; 14 Teilbeobachtungen,
  alle verträglich; eigene Karten 50 richtig, 0 falsch, 5 fehlend; 12 Hände verworfen (häufigster Grund: Dealer-Marke nicht sicher).
  E3 (gleicher Trainer in 1100×900, kein Profil): „Kalibrierung erforderlich“, keine Daten übernommen.

## PyPokerGUI 0.0.6

- Lokaler Server mit Beispiel-KI aus PyPokerEngine (beide MIT). Die Oberfläche zeigt Karten und Stacks, aber **keinen Handverlauf als
  Text**; Aktionen erscheinen nur kurz an den Plätzen.
- Das Handarchiv kann dafür ein Layoutprofil ohne Grammatik verwenden (Bildangaben: Karten, Stacks), übernimmt aber **keine Hände und
  keine Teilbeobachtungen** – Aktionen wären nicht zuverlässig beobachtbar (Hinweis in der Auswertung). Kein mitgeliefertes Profil.

## Mehrtisch

Nur Einzeltisch. Vorbereitet: Die Auswertung bildet Kontexte je zusammenhängendem Bildabschnitt mit passendem Profil; mehrere Tische
in einer Aufnahme würden eigene Bereiche je Tisch und je Tisch einen Kontext erfordern [OFFEN: Mehrtisch nicht umgesetzt].
