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
