# Kompatibilität mit Trainingsprogrammen

Stand: 07.12.2026, Handarchiv 0.2.0-rc.1 (Korrekturrahmen K2; Messwerte der Programme stammen aus 0.1.0-rc.5). Messwerte der Bewertungsaufnahmen stehen im Testbericht (`docs/TESTERGEBNISSE.md` im Quellstand, nicht im Programmpaket); hier nur,
was je Programm unterstützt wird, wie es eingerichtet ist und wo die Grenzen liegen.

Das Handarchiv kennt keinen Trainer im Programmcode. Ein Trainer wird ausschließlich durch Daten beschrieben:

- **Layoutprofil** `pai.layout/1` (`src/layouts/<ordner>/profil.json`): Bildbereiche (Board, eigene Karten, Stacks, Protokoll),
  Prüfpunkte, gelernte Vorlagen für Karten und Ziffern, Schwellen.
- **Grammatik** `pai.grammatik/1` (`src/layouts/<ordner>/grammatik.json`): Zeilenformen des sichtbaren Handverlaufs, Zahlenformat,
  Tischangaben (Nachkauf zwischen Händen, eigener Name) und Zeitfenster.

Ein Ordner entfernt ⇒ Trainer entfernt (Test HA-M1). Neue Trainer: Kalibrierassistent der Oberfläche (Layoutkalibrierung) und eine
Grammatik als JSON-Datei.
Seit 0.2.0 gehört zu jedem mitgelieferten Profil eine Quellangabe `quelle.json` (Quellklasse nach `AGENTS.md`, Nachweisart).
Selbst kalibrierte Profile haben die Quellklasse „unbekannt“ und werden nicht ausgewertet (siehe Bedienungsanleitung, Freigabe).

## Übersicht (Stand 0.2.0-rc.1, Korrekturrahmen K2)

Fünf Kategorien (Korrekturauftrag K2 § 12). Gezählt wird nur, was mit einer Messung am echten Programm belegt ist. Ein erkanntes
Layout allein ist keine Unterstützung, und ein Import zählt nicht als Bildschirmanalyse.

| Kategorie | Bedeutung |
|---|---|
| **ohne Kalibrierung unterstützt** | mitgeliefertes Profil, Quelle nach `AGENTS.md` zulässig, mit Nachweis freigegeben, Messung gegen eine unabhängige Referenz |
| **nach grafischer Kalibrierung unterstützt** | Nutzer kalibriert ein unbekanntes Layout über die Oberfläche, danach Messung gegen eine Referenz |
| **nur historischer Import** | keine Bildschirmanalyse, nur Übernahme vorhandener Handverläufe |
| **nicht unterstützt** | technisch nicht auswertbar (z. B. kein sichtbares Textprotokoll) |
| **nach Regeln nicht zulässig** | technisch auswertbar, aber nach `AGENTS.md` keine zulässige Quelle; Daten werden weder ausgewertet noch angezeigt noch exportiert |

| Programm | Version | Kategorie | Profil | Belegt durch | Hinweis |
|---|---|---|---|---|---|
| PokerTrainer (eigenes Programm) | 2.1.0 (Offline-Einzeldatei, Browser, 1280×1120) | **ohne Kalibrierung unterstützt** | `pokertrainer-2.1` mit `quelle.json` (eigenes Programm, Nachweis: SHA-256 der Programmdatei) | D2b (Entwicklung), E2 (Bewertung, verbraucht), Paketprüfung A1 (Freigabe) | Freigabe erst nach Nachweis der Programmdatei `PokerTrainer_2.1.html` (SHA-256 `8809a4df…48b6`) und Bestätigung. Nur unter Linux gemessen; Windows (A8) offen |
| PokerTrainer in anderer Fenstergröße | 2.1.0 | **nach Regeln nicht zulässig** (vorläufig) | – | E3 | Ein neu kalibriertes Profil hat die Quellklasse „unbekannt“ und wird nicht freigegeben. Ein Weg, ein kalibriertes Profil des eigenen Programms nachzuweisen, fehlt: **Entscheidung nötig** (siehe H6-c) |
| PokerTH | 1.1.2 (lokales Spiel) | **nach Regeln nicht zulässig** | `pokerth-1.1` (Quellklasse „fremdes Programm“) | D1/D1b, E1, E1′ (alle verbraucht, nur noch Negativtests) | Fremdes Programm: Bildauswertung nach `AGENTS.md` Grundsatz 2 nicht zulässig. Technisch wäre es auswertbar (E1′: 20 vollständige Hände, alle richtig). Gespeicherte Altdaten bleiben unverändert und gesperrt. **Entscheidung des Eigentümers nötig** |
| PyPokerGUI | 0.0.6 (MIT) | **nicht unterstützt** (und nach Regeln nicht zulässig) | – | Erkundung | Kein sichtbares Textprotokoll ⇒ keine Hände (Status „ohne Handübernahme“). Zudem fremdes Programm |
| Programm 4 | – | – | – | – | nicht ausgewählt |
| Programm 5 | – | – | – | – | nicht ausgewählt |
| Historischer Import (alle Programme) | – | **nur historischer Import**: nicht vorhanden | – | – | Modul 08 nicht übernommen; optional nach § 11 (**Entscheidung**: Pflicht oder später) |

**Ergebnis:** Eine Bildschirmanalyse ist für 1 Programm nachgewiesen (PokerTrainer, nur Linux). Das Ziel von mindestens fünf
Programmen ist unter der geltenden `AGENTS.md` nicht erreichbar, weil nur die eigene Oberfläche als Quelle zulässig ist. Für weitere
Programme braucht es eine Regeländerung durch den Eigentümer. Unabhängig davon setzt jedes weitere Programm technisch voraus:
lokal und ohne Echtgeld, Bots als Gegner, ein **sichtbarer Handverlauf als Text** und eine Lizenz, die Bildschirmaufnahmen für
eigene Trainingszwecke erlaubt. Clients fremder Pokerplattformen bleiben ausgeschlossen (Grundsatz 1).

**Abhängigkeit vom Textprotokoll (H6-b):** Hände und Aktionen entstehen nur aus dem sichtbaren Textprotokoll. Das Bild liefert
Karten, Stacks und Button. Ohne Protokoll endet die Auswertung mit „ohne Handübernahme“ (früher irreführend „ausgewertet“).

## PokerTH 1.1.2

**Nach Regeln nicht zulässig** (fremdes Programm, `AGENTS.md` Grundsatz 2). Dieser Abschnitt beschreibt nur den technischen
Stand aus 0.1.0-rc.5 für den Fall, dass der Eigentümer die Regel ändert. Seit 0.2.0 werden PokerTH-Daten weder ausgewertet noch
angezeigt noch exportiert.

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
- **Verhalten des Trainers mit Folgen für die Abdeckung** (korrigiert in K2; die frühere Beschreibung „nur als Teilbeobachtung“ war
  falsch): Hat der eigene Spieler gefoldet, spielt der Trainer den Rest der Hand in einem Schritt ohne Zwischenbilder. Danach bleiben
  die letzten Zeilen samt Handende sichtbar. Kurze Reste werden deshalb vollständig gelesen; lange Reste fehlen im Bild, und die Hand
  wird verworfen („Lücke im Textprotokoll“). Als Teilbeobachtung landen solche Hände kaum. Gemessen (gegen die Trainer-Sicherung):
  E2, eigener Fold preflop: 20 von 32 vollständig, 1 teilweise, 11 verworfen; sonst 35 von 49 vollständig, 1 verworfen (Fisher
  p = 9·10⁻⁵). Nach Zahl der Aktionen nach dem eigenen Fold: 0–4 → 15 von 17 vollständig, 5–8 → 5 von 11, ≥ 9 → 0 von 4.
  **Folge**: Die übernommenen Hände sind keine Zufallsstichprobe. Hände mit vielen Gegneraktionen nach eigenem Fold fehlen, und in
  ihnen setzen Gegner häufiger freiwillig (E2: Gegner-VPIP 36,7 % in verworfenen gegen 21,4 % in vollständigen Händen). Seit 0.2.0
  speichert die Auswertung je Hand die anwesenden Spieler und die Situation des eigenen Spielers; Profile zeigen die Abdeckung und
  eine Selektionsprüfung und erklären Kennzahlen bei selektiver Abdeckung nie für „belastbar“ (H3, siehe Bedienungsanleitung).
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
