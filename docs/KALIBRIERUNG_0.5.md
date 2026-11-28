# Fold-Überschätzung 0.5.0 – Diagnose und vorab festgelegtes Vorgehen

Festgelegt am 28.11.2026 vor jeder Messung mit dem Kandidaten.

## Diagnose (dev03, 12 Tische × 2.000 Hände, `pai-040@pai-g-0.5.0`, nur Entwicklungsdaten)

„Alle Gegner folden“ nach eigenem Bet/Raise: vorhergesagt 0,410, beobachtet 0,281 (n = 14.487).

| Teilmenge | vorhergesagt | beobachtet | Differenz |
|---|---|---|---|
| Entscheidungen mit Basismodell (n = 13.704) | 0,413 | 0,277 | **+0,135** |
| angepasste Entscheidungen (n = 783) | 0,349 | 0,341 | +0,008 |
| Preflop / Flop / Turn / River | 0,452/0,378/0,337/0,231 | 0,322/0,235/0,169/0,224 | +0,13/+0,14/+0,17/+0,01 |
| ein aktiver Gegner | 0,472 | 0,336 | +0,136 |

Folgerung: Die Überschätzung stammt aus dem **Basismodell** (Populationsparameter) vor dem River; sie tritt auch heads-up auf, ist also
nicht nur Abhängigkeit zwischen Gegnern. Die angepasste Schätzung je Gegner ist kalibriert.

## Kandidat (vorhandene Komponente, keine Neuentwicklung)

K1 = `pai-040` + Kalibrator `fold-calibration-0.4.0-noml` (logistisch mit Kontext: Straße, Einsatzgröße, Mehrweg, Position,
3-/4-Bet; auf dev03 angepasst, val04 gemessen: Log Loss 0,664 → 0,618, ECE 0,100 → 0,019; in 0.4.0 wegen verfälschter Messung (B2)
nicht bewertet). Wirkt nur auf das Basismodell und adaptive Vorhersagen ohne ML; ML-gestützte adaptive Vorhersagen bleiben unverändert.
Variante: `x:f=030,ties=v021,roles=0,rel=1,rr=0,rule=v2,mode=robust,tgt=1,ml=ens8,cal=fold-calibration-0.4.0-noml`.
Rückfall ohne ML (K1-noml) analog mit `ml=none`.

## Stufen und Regeln

1. **dev03** (Tische 0–11, gleiche Seeds wie die Diagnose): Kalibrierung |vorhergesagt − beobachtet| ≤ 0,03; BB/100 gegenüber `pai-040`
   gepaart beschreibend. Verfehlt K1 die Kalibrierung, wird K1 verworfen.
2. **val04** (12 Tische): Übernahme von K1 als neuer Standard nur, wenn die gepaarte Differenz K1 − `pai-040` ≥ 0 (Punktschätzer)
   **und** |vorhergesagt − beobachtet| ≤ 0,03. Sonst bleibt `pai-040` Standard (L-57: Prognosegüte allein entscheidet nicht).
3. **test6** (neue, unberührte Gruppe, von einem getrennten Agenten angelegt, vor Verwendung committet): eingefrorene Varianten
   `pai-040`, ggf. K1, Rückfall ohne ML, Referenz-Bot; Stichprobenumfang aus der gemessenen Streuung (L-63); Hypothesen vor dem Lauf.
   Strategischer Mehrwert gegenüber 0.2.0 nur, wenn die untere 95-%-Grenze der gepaarten Differenz > 0.

Ergebnisse append-only unten.

### Ergebnis Stufe 1 (dev03, 12 Tische, 28.11.2026)
K1: vorhergesagt 0,302, beobachtet 0,311, Differenz −0,009 (≤ 0,03: **erfüllt**; `pai-040`: +0,128). BB/100 gepaart K1 − `pai-040`
+13,3 [−18,5; 45,1] (beschreibend). Weiter mit Stufe 2.

### Ergebnis Stufe 2 (val04, 12 Tische, 28.11.2026)
K1: vorhergesagt 0,280, beobachtet 0,282, Differenz −0,002 (`pai-040`: +0,103). BB/100 gepaart K1 − `pai-040` **+11,5 [−14,1; 37,1]**,
SD je Tisch 40,3. Regel erfüllt (Punktschätzer ≥ 0 und |Differenz| ≤ 0,03) ⇒ K1 als Kandidat `pai-050` in den Abschlusstest. Standard im
Produkt bleibt `pai-040`, bis test6 entschieden ist. Stichprobenumfang test6 aus der gemessenen Streuung (L-63): für Trennschärfe 0,8
bei Δ = 11,5 und SD 40,3 rund 96 Tische ⇒ **100 Tische × 2.000 Hände** für das Paar `pai-050`/`pai-040`.
