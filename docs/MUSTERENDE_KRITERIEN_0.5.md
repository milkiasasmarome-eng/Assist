# Musterende und Musterbeginn – Kriterien 0.5.0 (vor der Messung festgelegt)

Stand 28.11.2026. Festgelegt und eingecheckt **vor** dem ersten Lauf von `tools/change-05.mjs`. Ergebnisse werden unten
angehängt (append-only), Kriterien danach nicht geändert.

## Ausgangslage

Gezielte Muster (`src/patterns/targeted.js`, z. B. „limpt Premium-Hände“) sind seltene Ereignisse: etwa 5,4 bekannte
Premium-Fälle je 1.000 Hände (Regel „gewinner“). Gemessen in 0.4.0 (`GEDAECHTNIS_BERICHT_0.4.md`, T8/T9):

- Musterende bei Hand 8.000: **0/16** „verändert“ bis Hand 20.000; die veraltete Schlussfolgerung geht ≥ 12.000 Hände an die Strategie.
- Musterbeginn bei Hand 10.000: belastbar in **0/16** (p = 0,5) bzw. 1/16 Läufen in 10.000 Händen.

Ursache: Überwachung und Formation werten **alle** Fälle seit ihrem Beginn (kumulativer E-Wert); alte Fälle verdünnen die neuen.

## Geprüfte Verfahren

| Verfahren | Fehlalarmkontrolle | Eignung für ~50 Fälle | Entscheidung |
|---|---|---|---|
| M0 kumulativer E-Wert (bestehend) | gültig (Ville) | träge, abhängig von der Vorgeschichte | Vergleichsbasis |
| Bernoulli-GLR mit simulierter Schwelle (`src/patterns/change.js`, Kennzahlen) | nur über Simulation, nachträglicher Bruchpunkt | für häufige Kennzahlen gebaut, Mindestsegment 30 | nicht für seltene Muster |
| BOCPD (Adams & MacKay, arXiv:0710.3742) | keine frequentistische Schranke, Gefahrenrate als Annahme | gut, aber Schwelle ohne Garantie | abgelehnt (keine präregistrierbare Schranke) |
| gleitendes Fenster mit E-Wert | gültig je Fenster, Fensterwahl willkürlich | verschenkt Fälle | abgelehnt |
| **M1 e-CUSUM / E-Detektor** (Shin, Ramdas, Rinaldo, arXiv:2203.03532) | Ville je Startpunkt, Schranke über Horizont N | Statistik setzt sich nach unpassenden Fällen auf 0 zurück ⇒ unabhängig von der Vorgeschichte | **Kandidat** |

M1 (umgesetzt in `targeted.js`, `cusumState`/`cusumStep`, Option `endDetector`/`onset`): je Alternative q eines festen
Rasters (G = 4) W_n = max(W_{n−1}, 0) + ln LR_q(x_n). Ende: q = π0′·{0,03; 0,15; 0,35; 0,6} unterhalb der Nullgrenze π0′,
Schwelle c = G·N·K/α mit Horizont N = 1.000 Überwachungsfällen (ln c = 11,98) ⇒ falsches „verändert“ ≤ α/K = 2,5 % je Muster
in den ersten N Fällen, danach gilt die kumulative Regel M0 weiter. Beginn (nur Vorstufe „Hypothese“): q oberhalb π0′,
Schwelle G/α_screen = 40; die Fehlerkontrolle der Schlussfolgerung (Bestätigung auf späteren Fällen ≥ K/α) bleibt unverändert.
Gewichtung: keine ad-hoc-Gewichte; die Rücksetzung auf 0 wirkt als datengetriebenes Vergessen.

Erwartung (vorab, aus der Drift): Bei Rate 0 nach dem Ende ≈ 12/0,37 ≈ 33 Fälle bis zum Signal (≈ 6.000 Hände).

## Kriterien

Fallebene (Bernoulli-Folgen auf der Skala der aufgedeckten Fälle, limpPremium π0′ = 0,3139; Seeds `v5cf-*`):

| Nr. | Prüfung | Kriterium |
|---|---|---|
| E-F1 | Nullseite am ungünstigsten Punkt p = π0′, 1.000 Fälle, 20.000 Läufe (zusätzlich flatPremium π0′ = 0,6498) | Fehlalarmrate ≤ 0,025 |
| E-F2 | Muster aktiv p = 0,6, 1.000 Fälle, 5.000 Läufe | Fehlalarmrate ≤ 0,001 |
| E-D1 | 50 Fälle p = 0,7, danach p = 0 | Median Verzögerung ≤ 40 Fälle, 95-%-Quantil ≤ 60 |
| E-D2 | 300 Fälle p = 0,7 (lange Vorgeschichte), danach p = 0 | Median ≤ 40 Fälle |
| E-D3 | 50 Fälle p = 0,7, danach p = 0,10 | Median ≤ 100 Fälle; erkannt innerhalb 300 Fällen ≥ 0,95 |
| E-D4 | danach p = 0,20 (kleine Änderung) | nur berichtet |
| O-1 | 100 Fälle p = 0, danach p = 0,6 | Median bis „Hypothese“ ≤ 30 Fälle (M0 berichtet) |

Handebene (Simulator, Regel „gewinner“, neue Seeds, 20.000 Hände, Tisch wie 0.4.0 T8/T9):

| Nr. | Prüfung | Kriterium |
|---|---|---|
| H-T9 | tag mit Muster 0,85 bis Hand 8.000, danach ohne (16 Läufe `v5off-*`) | M1: „verändert“ bis Hand 20.000 in ≥ 14/16 |
| H-F1 | Muster 0,85 durchgehend (16 Läufe `v5pw-*`) | M1: falsches „verändert“ ≤ 1/16 |
| H-T8 | Beginn bei Hand 10.000, p = 0,85 bzw. 0,5 (je 16 Läufe `v5on-*`) | M1 mit Beginn-Option: belastbar bis 20.000 in ≥ 12/16 bzw. ≥ 6/16 |
| H-F2 | Spieler ohne Muster (6 Typen × 5 Läufe `v5nu-*`) | M1 mit Beginn-Option: falsches „belastbar“ ≤ 1/30 |

M0 wird in allen Zeilen zum Vergleich mitgemessen (gleiche Hände).

## Übernahmeregel

- Bestehen E-F1, E-F2, E-D1, E-D2, E-D3, H-T9 und H-F1 ⇒ `endDetector: 'ecusum'` wird Standard. Begründung: Das Signal
  beendet nur die Verwendung einer Schlussfolgerung; die Strategie fällt dann auf das Grundmodell zurück.
- Die Beginn-Option (`onset: 'ecusum'`) erhöht die Verwendung von Schlussfolgerungen. Sie bleibt auch bei bestandenen
  Kriterien O-1/H-T8/H-F2 **optional**, bis eine Strategieprüfung vorliegt (nicht Teil von test6).
- test6 ist davon unberührt (eingefrorener Stand 36436c5).
