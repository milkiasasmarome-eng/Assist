# PokerTH – Bewertungsaufnahme R5: vorab festgelegte Kriterien

Festgelegt am 28.11.2026 **vor** der Aufnahme von R5. R2 und R4 sind verbraucht (Entwicklung). Trainer, Lizenz, Aufnahme und Referenz wie in
`VISION_KRITERIEN_POKERTH_0.5.md` (PokerTH 1.1.2, lokale Bot-Partie, 6 Spieler, Spielgeld; Protokoll `.pdb` nur als Referenz, verdeckte
Karten anderer Spieler werden nicht verwendet). Zuordnung Bild → Hand: Zählerstand + Board-Platzhalter (L-79). Kalibrierung: wie bisher
ab Hand 1, bis Karten, Ziffern, Namen, Aktionswörter und Marken vollständig sind; ausgewertet werden alle späteren Hände.
Beschriftungen für Ziffern, Aktionswörter und Marken liest der Entwickler in der Rolle des Nutzers an vergrößerten Ausschnitten ab (vor der
Erkennung); Namen aus der Spielerliste des Protokolls (wie ein Nutzer sie abschreibt). Genauigkeit und Abdeckung werden immer gemeinsam
berichtet.

| Nr. | Kriterium | Grenze |
|---|---|---|
| R5-K | Karten: Genauigkeit erkannter Karten je Bild | ≥ 0,995 |
| R5-N | Namen: Genauigkeit / Abdeckung je Bild und besetztem Sitz (Sollwert Protokoll) | ≥ 0,99 / ≥ 0,90 |
| R5-S | Stacks: Genauigkeit / Abdeckung (Stichprobe 20 Bilder, Startwert `p4-R5`, manuell abgelesen) | ≥ 0,99 / ≥ 0,90 |
| R5-A | Sichtbare Aktionen je zugeordneter Hand: Anteil beobachteter Aktionen, die einer Protokollaktion (Sitz, Straße, Typ) entsprechen / Anteil der freiwilligen Protokollaktionen, die beobachtet wurden | ≥ 0,99 / ≥ 0,50 |
| R5-H | Handrekonstruktion (mit eigenem Platz oder im Zuschauermodus): „vollständig“ mit richtigem Board (und richtigen eigenen Karten, falls protokolliert) | ≥ 0,80 |
| R5-H0 | „vollständig“, aber falsch | 0 |
| R5-Z | Gegnerzuordnung: übernommene Hand mit falschem Namen an einem Sitz | 0 |
| R5-M | Gedächtnis-Übernahme: falsch übernommene Hände (Aktionsfolge oder Beträge ≠ Protokoll) / Übernahmequote der ausgewerteten Hände | 0 / ≥ 0,30 |

Erwartung offen gelegt (vor der Messung): Aktionswörter über den weißen eigenen Karten sind nur am Rand lesbar; R5-A-Abdeckung und R5-M-Quote
können verfehlt werden. Ein Verfehlen wird unverändert berichtet; Grenzen werden nicht gesenkt.

## Ergebnis R5 (angehängt nach der Auswertung, 28.11.2026)

Aufnahme 25 min, 1.442 zugeordnete Bilder, 38 protokollierte Hände; Kalibrierung bis Hand 11 (Ziffer „1“ erst dort sichtbar),
ausgewertet Hände 12–38 (27). Eigener Platz ab etwa Hand 19 ausgeschieden ⇒ überwiegend Zuschauermodus. Ablesungen vor der Erkennung
eingecheckt (b9d24f1, `tests/results/v05/pokerth-r5/labels.json`), Ergebnis `tests/results/v05/pokerth-r5/ergebnis.json`.

| Nr. | Ergebnis | Grenze | Bewertung |
|---|---|---|---|
| R5-K | 1,000 (802 erkannte Karten) | ≥ 0,995 | bestanden |
| R5-N | Genauigkeit 1,000 / Abdeckung **0,076** (2.822 Sitz-Bilder) | ≥ 0,99 / ≥ 0,90 | **nicht bestanden** |
| R5-S | 1,000 / 1,000 (74 Werte, 20 Bilder) | ≥ 0,99 / ≥ 0,90 | bestanden |
| R5-A | **0 beobachtete Aktionen** von 256 protokollierten | ≥ 0,99 / ≥ 0,50 | **nicht bestanden** |
| R5-H | **0/27** | ≥ 0,80 | **nicht bestanden** |
| R5-H0 | **18** „vollständig“, aber falsch (Board leer bzw. zu kurz) | 0 | **nicht bestanden** |
| R5-Z | 0 | 0 | bestanden (ohne übernommene Hand wenig aussagekräftig) |
| R5-M | 0 falsch / Quote **0/27** | 0 / ≥ 0,30 | Quote **nicht bestanden** |

Ursachen (nach der Auswertung ermittelt; Werte oben bleiben unverändert):

1. **Produktfehler Rekonstruktion (R5-H0):** Im Zuschauermodus wurde eine Hand „vollständig“, wenn das Board nie stabil erkannt
   wurde (Platz unsicher ⇒ Board blieb leer) und die Hand über den sinkenden Pot endete. Behoben: drei oder mehr unsichere Bilder ohne
   späteren stabilen Wert ⇒ „Karten unsicher: Board“ (unvollständig); Regressionstest V5-CV R5.
2. **Produktfehler Tatsachen (Absturz):** `buildFacts` stürzte ab, wenn ein Sitz nur eine Blind-Marke und keine Beschriftung hatte.
   Behoben (Stack nach der letzten gewerteten Aktion wird mitgeführt). Der erste Auswertungslauf brach daran ab, bevor Kennzahlen
   entstanden.
3. **Namen und Aktionswörter (R5-N, R5-A):** PokerTH zeichnet fette Schrift mit Kontur; Buchstaben berühren sich, die Zeichentrennung
   findet 6 statt 7 Glyphen („Player 1“) bzw. trennt Wörter auf Kartenrücken falsch. Das Lernen scheiterte (Fehlermeldung im Assistenten),
   übrig blieben zu wenige Vorlagen ⇒ fast alles „unsicher“. Falsch erkannt wurde nichts (Genauigkeit 1,000).
4. **Board-Abdeckung:** Karten mit wenigen Kalibrierungsbeispielen bleiben oft „unsicher“ (Genauigkeit 1,000, Abdeckung gering) ⇒
   Hände ohne sicheres Board.

Folge: AW-12/13 bleiben „teilweise“; der Nachweis an einem unabhängigen Trainer für Aktionen und Gedächtnis-Übernahme steht aus.
R5 ist verbraucht; eine Verbesserung wird nur an einer neuen Aufnahme mit vorab festgelegten Kriterien bewertet.
