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
