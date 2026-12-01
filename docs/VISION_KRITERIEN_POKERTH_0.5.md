# Unabhängiger Trainer PokerTH – vorab festgelegte Kriterien (0.5.0)

Festgelegt am 28.11.2026 **vor** der ersten Auswertung der Aufzeichnung. Gegenstand: Offline-Bilderkennung (Betriebsart A) an einem
unabhängig entwickelten Trainer.

**Trainer:** PokerTH 1.1.2 (Ubuntu-Paket `pokerth` 1.1.2-3build4, AGPL-3.0; Kartengrafiken GFDL-1.2+/gemeinfrei laut
`/usr/share/doc/pokerth/copyright`), kostenlos, lokales Spiel gegen 5 Bots, Spielgeld, keine Internet-Lobby. Installation nur im
isolierten Entwicklungscontainer.

**Aufzeichnung:** `tools/pokerth/record.sh` (Xvfb 1280×800, Fenster 1024×600, Bild alle ≈ 0,5 s). Der Tester spielt Check/Call (F2),
damit alle Straßen sichtbar sind – die Anwendung selbst führt keine Spielhandlungen aus.

**Referenz:** PokerTHs Protokolldatei (`.pdb`) – ausschließlich zur Bewertung in dieser Testumgebung (Auftrag 5.0 §3), nie Eingabe der
Analyse. Verdeckte Karten anderer Spieler aus dem Protokoll werden nicht verwendet.

**Aufteilung:** Kalibrierung ausschließlich mit Bildern der ersten 4 protokollierten Hände (Beschriftung aus dem Protokoll, wie ein Nutzer
sie eintragen würde); Auswertung auf allen späteren Händen. Bereiche einmal festgelegt, danach nicht mehr an Testbildern angepasst.

| Nr. | Kriterium | Grenze |
|---|---|---|
| P1 | Anteil der ausgewerteten Hände, die als „vollständig“ mit richtigen eigenen Karten und richtigem Board rekonstruiert werden | ≥ 0,80 |
| P2 | Hände „vollständig“ mit falschen eigenen Karten oder falschem Board | 0 |
| P3 | Genauigkeit erkannter Karten je Bild (Board und eigene Karten der zugeordneten Hand) | ≥ 0,995 |
| P4 | Stacks im ersten stabilen Bild jeder Hand: Genauigkeit (Sollwert: Protokollkasse, bei Small/Big Blind abzüglich Blind) / Abdeckung | ≥ 0,99 / ≥ 0,90 |
| P5 | Kein Bild mit unpassendem Layout als Spielinformation ausgewertet; Profil des synthetischen Stils A auf PokerTH-Bildern | 100 % „unpassend“ |

Ergebnisse werden unverändert berichtet; Fehlschläge append-only unten ergänzt. Ein Nicht-Erreichen ist kein Anlass, Grenzen zu senken.

## Klarstellung vor der ersten Auswertung (28.11.2026, nach Sichtung des Protokollformats, vor jeder Erkennung)

- PokerTHs Protokoll enthält eigene Karten nur bei Aufdeckung im Showdown. Hände ohne protokollierte eigene Karten werden für P1/P2/P3
  nur am Board bewertet (eigene Karten dort nicht bewertbar); ihr Anteil wird berichtet.
- Sichtbares Board je Hand = protokollierte Boardkarten bis zur letzten Setzrunde mit Aktionen (BeRo 1 → 3 Karten, 2 → 4, 3 → 5);
  bei All-in-Showdown alle fünf.
- Kartenkodierung des Protokolls: Rang = n mod 13 (0 = 2 … 12 = A; an zwei Händen gegen den Klartext geprüft), Farbe = ⌊n/13⌋ in einer
  Reihenfolge, die an einem Kalibrierungsbild bestimmt wird.
- Aufzeichnung R1 (17:48–17:56, 414 Bilder, 9 Hände, Skriptfehler: altes Fenster lief weiter) dient **nur der Entwicklung**
  (Bereiche, Farbreihenfolge der Kodierung, Fehlersuche). Bewertet wird ausschließlich eine neue, längere Aufzeichnung R2 mit
  unverändertem Ablauf; Kalibrierung nur an den ersten 4 Händen von R2, Auswertung an allen übrigen Händen von R2.

## Klarstellung vor der Auswertung von R2 (28.11.2026; R2 aufgezeichnet, noch nicht erkannt oder ausgewertet)

- **Zuordnung Bild → Hand:** PokerTH schreibt Hand und Aktionen gemeinsam am Handende (Zähler in `logstate.txt` je Bild). Bild mit
  Zählerstand c gehört zu Hand c + 1. Bilder bis 2 s vor oder nach einem Zählerwechsel gehen nicht in P3/P4 ein (Schreibzeitpunkt).
- **Kalibrierung:** zuerst Hände 1–4; fehlen danach Ränge, Farben oder Ziffern, werden weitere Hände in Reihenfolge hinzugenommen, bis
  das Profil vollständig ist (wie ein Nutzer nachkalibrieren würde). Ausgewertet werden nur die Hände danach.
  Kartenbeschriftung: Board-Platz i zeigt Protokollkarte i (sobald eine Vorderseite sichtbar ist); eigene Karten nur bei Aufdeckung.
  Ziffern: nur Stacks von Sitzen, deren Stack in der Hand unverändert bleibt (kein Blind, nur Check/Fold) – Sollwert = Protokollkasse.
- **P4** wird entsprechend an genau diesen Sitzen gemessen (alle zugeordneten Bilder der Hand, ohne Grenzbilder), Sollwert =
  Protokollkasse; „erste stabile Bild“ entfällt, weil der Stack dort über die ganze Hand gilt.

## Änderung vor der Auswertung von R2 (28.11.2026; Befund nur an der Entwicklungsaufnahme R3)

Die PokerTH-Bots gehen preflop praktisch immer mit (R3: in keiner Hand ein Sitz mit unverändertem Stack). Die Regel „Ziffern und P4
nur an Sitzen mit unverändertem Stack“ ist damit nicht anwendbar. Ersatz, wie ein Nutzer kalibrieren würde:
- **Ziffern-Kalibrierung:** Stack-Werte werden an vergrößerten Ausschnitten aus Bildern der Kalibrierungshände von Hand abgelesen
  (Entwickler in der Rolle des Nutzers) und als Beschriftung verwendet.
- **P4:** Stichprobe von 20 Auswertungsbildern (fester Zufallsgenerator, Startwert `p4-R2`, ohne Grenzbilder), alle sichtbaren Stacks
  von Hand abgelesen, **bevor** die Erkennung auf diesen Bildern läuft (`labels.json`, committet). Genauigkeit und Abdeckung wie
  festgelegt (≥ 0,99 / ≥ 0,90).

## Verlauf (append-only)

- 28.11.2026, **R2 ausgewertet: nicht bestanden.** P1 0/27, P2 0 (erfüllt), P3 0,063, P4 Genauigkeit 1,000 / Abdeckung 0,867 (verfehlt),
  P5 73/73 (erfüllt); Ergebnis `tests/results/v05/pokerth/eval-R2.json`. Ursache (Fehler im **Testgerüst**, nicht in der Erkennung;
  belegt an einem R2-Bild und an den Kalibrierungsbildern): PokerTH schreibt die Hand beim Handende ins Protokoll, Board und
  Showdown-Anzeige bleiben danach mehrere Sekunden sichtbar. Diese Bilder wurden der nächsten Hand zugeordnet, die Kalibrierung lernte
  dadurch falsch beschriftete Vorlagen (Selbsttest auf Lernbildern 1/8). Korrektur: Zuordnung zur alten Hand, bis Board-Platz 0 wieder
  der leere Platzhalter ist (Streuung < 6, an R3 gemessen). Selbsttest auf Kalibrierungsbildern danach R3 573/573, R2 317/317.
  **R2 ist verbraucht.** Bewertet wird eine neue Aufzeichnung R4 mit unverändertem Profil, Regeln und Grenzen.
- 28.11.2026, **R4 ausgewertet** (1.306 Bilder, 24 Hände; Kalibrierung bis Hand 13, ausgewertet Hände 14–24; Ergebnis
  `tests/results/v05/pokerth/eval-R4.json`): **P3 1,000** (430 erkannte Karten, 0 falsch), **P4 1,000 / 0,975** (n = 40), **P5 27/27**,
  P2 0 – erfüllt. **P1 0/11 – nicht erfüllt.** Ursache: Der eigene Platz schied in Hand 7 aus; die Rekonstruktion beginnt Hände an den
  eigenen Karten und erkennt ohne eigenen Platz keine Hand (strukturelle Grenze, L-80). Die Bilderkennung selbst ist am unabhängigen
  Trainer damit für Karten und Stacks belegt; die Handrekonstruktion nicht.
