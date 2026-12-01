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

### Unabhängige Prüfung vor test6 (28.11.2026) – Befunde und Berichtigung (vor jeder Messung auf test6)

- **W1 (wesentlich):** Der Kalibrator enthält nur ein Basismodell; nach Prüfbefund B2 (0.4.0) gilt es dann für **alle** Modellvarianten
  (`calibration.js:37`), auch für adaptive und ML-gestützte Vorhersagen. Die Beschreibung oben („wirkt nur auf das Basismodell“) ist
  **falsch**. Tatsächlich gemessen wurde: einheitliche Kalibrierung aller Fold-Schätzungen; die ML-/Profilanpassung wird dadurch stark
  gedämpft (angepasste Entscheidungen dev03 2.754 → 442, val04 2.612 → 513; angepasste Teilmenge val04 nun 0,215 vorhergesagt gegen
  0,269 beobachtet; preflop +0,053). Ein Kalibrator nur für das Basismodell würde wieder eine Scheinanpassung erzeugen (L-48/L-59) und
  wird deshalb nicht gebaut. **K1 = `pai-050` bleibt technisch unverändert; Hypothese entsprechend:** „einheitlich kalibrierte
  Fold-Schätzung mit gedämpfter Anpassung“.
- **W4:** val04 wurde in 0.4.0 bereits mehrfach genutzt; Stufe 2 ist keine unabhängige Bestätigung (bei Δ = 0 besteht sie mit ≈ 50 %).
- **G1:** Die Kennzahlen des Kalibrators für das Basismodell auf val04 lauten Log Loss 0,687 → 0,643, ECE 0,098 → 0,032 (oben falsch
  aus cvDev zitiert).

### Vollständiger Plan test6 (präregistriert, vor jeder Verwendung von test6)

Varianten (eingefroren auf einem Commit, Arbeitsbaum ohne Änderungen): `pai-040` (Standard 0.4.0 = Strategie 0.2.0 mit H0a-Korrektur),
`pai-050` (K1), `pai-040-noml` (Rückfall = `FALLBACK`, ohne Kalibrator), `tag` (Referenz-Bot). Je Tisch gleiche Seeds/Besetzung.

| Hypothese | Prüfgröße (gepaart je Tisch, BB/100) | Entscheidung |
|---|---|---|
| H0a | keine ungültige Entscheidung, kein Chip-/Regelfehler (alle Varianten) | hart |
| H1 Mehrwert | `pai-050` − `pai-040` > 0 | zweiseitiger t-Test, Holm (Familie H1, H2), α = 0,05 |
| H1L | H1 über Besetzungen gesichert (Mittel je Besetzung, t-Test über 10 Besetzungen) | Pflicht für „verbesserte Strategie“ |
| H2 Rückfall | `pai-040-noml` − `tag` > 0 | Holm (Familie H1, H2) |
| N1 Nichtunterlegenheit | untere 95-%-Grenze von `pai-050` − `pai-040` > −10 BB/100 | Voraussetzung jeder Übernahme |

**Stichprobenumfang (L-63, vorsichtig):** Δ = 8 BB/100 (Stufe-2-Wert 11,5 ist durch die Auswahl nach oben verzerrt), SD = 50,1 (dev03),
Holm-Stufe α = 0,025, Trennschärfe 0,8, nichtzentrale t-Verteilung ⇒ **376 Tische × 2.000 Hände** für `pai-050` und `pai-040`;
`pai-040-noml` und `tag` je 100 Tische. Rechenzeit auf 4 Kernen ≈ 6–7 h; Blöcke zu 10 Tischen, fortsetzbar (L-65).
Freigabe von `pai-050` als Standard nur bei H0a ∧ N1 ∧ H1 ∧ H1L; sonst bleibt `pai-040` Standard.

### Sicherung und Wiederaufnahme test6 (28.11.2026)

- Der erste Lauf endete durch einen Neustart der Umgebung um 19:38 nach 12 vollständigen Blöcken (`pai-050` und `pai-040`, Tische 0–47).
  Diese Blöcke sind unverändert und **ungesehen** nach `tests/results/v05/test6/blocks` übernommen (SHA-256 in `tools/test6/MANIFEST.json`);
  keine Zwischenauswertung.
- Wiederaufnahme: `tools/test6/run.sh` (eingefrorener Commit 36436c5, Seeds `test6-<tisch>`, überspringt fertige Blöcke, rechnet
  abgebrochene neu). Geprüft mit getrenntem Test auf dev03 (harter Abbruch mitten im Block, Fortsetzung): 12/12 Ergebnisdateien gleich
  dem ununterbrochenen Lauf (ohne Zeitfelder).
- **Einschränkung (W4):** Die Kalibrierung wurde vor test6 **nicht** auf einer neuen Validierungsgruppe (val05) bestätigt; es gibt
  keine val05. K1 ist seit Stufe 2 technisch unverändert (Berichtigung betraf nur die Beschreibung). Der Plan bleibt unverändert;
  die Aussagekraft von Stufe 2 ist entsprechend begrenzt, die Entscheidung trifft allein test6.

### Methodische Einschränkung (festgehalten am 29.11.2026, vor der Auswertung von test6)

Die korrigierte Kalibrierung (Kandidat `pai-050`) wurde vor test6 nur auf dev03 und val04 geprüft; eine weitere, unberührte
Validierungsgruppe (val05) gab es nicht. val04 wurde mehrfach genutzt (Prüfbefund W4). test6 ist damit zugleich die erste
unabhängige Prüfung des Kandidaten. Ein bestandenes test6 belegt den Kandidaten für die getestete Konfiguration
(`pai-050@pai-g-0.5.0`, Musterende kumulativ); für `pai-g-0.5.1` gilt die Übertragung nur nach STRATEGIE_VERGLEICH_0.5.1.md
(Gegner ohne beendetes Muster). Hypothesen, Fallzahl, Modelle und Übernahmekriterien bleiben unverändert; die Blöcke werden blind
gesichert (`tools/test6/secure.sh`) und erst nach dem letzten Block nach Plan ausgewertet.

### Ergebnis test6 (ausgewertet am 29.11.2026 nach dem letzten Block, `tools/test6/evaluate.mjs`, Plan unverändert)

120/120 Blöcke, Prüfsummen laut MANIFEST, 376/376/100/100 Tische × 2.000 Hände. Rohdaten `tests/results/v05/test6/`,
Auswertung `tests/results/v05/test6/auswertung.json`.

| Hypothese | Ergebnis | Entscheidung |
|---|---|---|
| H0a | 2.557.257 Entscheidungen, 0 ungültig, 0 Regelverstöße, 0 Chipfehler | bestanden |
| H1 `pai-050` − `pai-040` | **+12,6 BB/100**, 95 % [7,3; 18,0], SD 52,9 je Tisch, p (zweiseitig) = 5,2·10⁻⁶, Holm-Stufe 0,05 | bestanden |
| H2 `pai-040-noml` − `tag` | +71,3 BB/100 [58,9; 83,6], p = 8·10⁻²⁰, Holm-Stufe 0,025 | bestanden |
| H1L (10 Besetzungen) | Mittel +12,5, p = **0,18**; je Besetzung −7,0 · −8,9 · +28,1 · +71,8 · +26,4 · +3,7 · +26,3 · +5,0 · −26,5 · +6,2 | **nicht bestanden** |
| N1 | untere 95-%-Grenze +7,3 > −10 | bestanden |

**Entscheidung nach Plan: `pai-040` bleibt Standard** (Freigabe nur bei H0a ∧ N1 ∧ H1 ∧ H1L). Der Kandidat ist im Mittel über Tische
besser und nicht unterlegen, aber der Vorteil ist nicht über die Gegnerbesetzungen gesichert: In 3 von 10 Besetzungen ist er schlechter.
Einschränkungen: keine val05 (siehe oben); geprüft ist `pai-g-0.5.0`; für `pai-g-0.5.1` gilt die Übertragung nach
STRATEGIE_VERGLEICH_0.5.1.md. Keine nachträgliche Änderung von Hypothesen, Fallzahl oder Kriterien.
