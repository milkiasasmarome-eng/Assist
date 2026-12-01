# Strategie-Bericht 0.3.0 – Abschlusstest `test3`, Robustheitsstudie und Bestätigung `test4`

Stand 27.11.2026. Kriterien, Pool und Auswertung wurden vor den Läufen festgelegt: [STRATEGIE_VALIDIERUNG_0.3.md](STRATEGIE_VALIDIERUNG_0.3.md)
(mit Nachtrag 1 vor den Läufen der korrigierten Varianten). Alle Zahlen in den Tabellen stammen aus den Ergebnisdateien und werden
von `tools/strategy-report-03.js` erzeugt: [STRATEGIE_BERICHT_0.3.tabellen.md](STRATEGIE_BERICHT_0.3.tabellen.md). Rohdaten:
`tests/results/v03/test3/` und `tests/results/v03/robstudy/`.

Alle Gegner sind Programme des eigenen Simulators. BB/100 sind Spielgeld-Werte in der Simulation; die Ergebnisse sagen nichts über
Spiel gegen Menschen oder starke Programme aus. Die Engine ist ein vereinfachtes Modell (Monte Carlo über modellierte Ranges,
`method` = monte-carlo bzw. model), keine GTO-Lösung.

## 1. Ergebnis in Kürze

- **Standard 0.3.0 nach den vorab festgelegten Regeln: `pai-ctx-ml`** (kontextabhängige Robustheitsregel `ctx`, ML-Fold-Schätzung an,
  kalibriert). Beide Übernahmeregeln waren über Tische **und** über Besetzungen erfüllt (K6, K8).
- **Harte Kriterien bestanden:** keine ungültige Entscheidung, kein unzulässiger Aktionsversuch, kein Chip-Fehler in rund 1,05 Mio.
  Entscheidungen (K1); Entscheidungszeit p95 höchstens 88 ms unter Volllast (K2, Grenze 2.000 ms).
- **Gegen den Referenz-Bot und 0.1.0 deutlich besser:** +64,7 BB/100 [46,8; 82,6] gegen `tag` (K3), positiv in 8 von 8 Besetzungen (K12);
  +74,9 [54,9; 94,9] gegen 0.1.0 (K10).
- **Gegen 0.2.0 schlechter:** −21,4 BB/100 [−37,8; −4,9], auch über Besetzungen [−41,9; −0,9] (K4). Das strategische Ziel von 0.3.0
  ist damit **nicht erreicht**; 0.3.0 spielt in der Simulation schwächer als der Standard 0.2.0.
- **Ohne ML ist 0.3.0 schwach:** `pai-robust` −14,6, `pai-ctx` +14,5, `pai-base` −93,0 BB/100; alle schlechter als `tag`. Ursache
  ist vor allem die stark überschätzte Fold-Wahrscheinlichkeit des Basismodells (vorhergesagt 0,495, beobachtet 0,288), die ohne
  übernommenen Kalibrator in die Entscheidungen eingeht (Abschnitt 6).
- **Robustheitsregel (Arbeitspaket 6) erfolgreich:** `ctx` ist besser als die Regel 0.2.0 (+29,1 [15,4; 42,9] ohne ML, +21,1 [10,8; 31,6]
  mit ML) und kostet gegenüber ungeprüfter Anpassung nichts Messbares (−8,7 [−21,8; 4,5]); die Regel 0.2.0 kostet −37,8 [−56,1; −19,5] (K7).
- **ML (Arbeitspaket 7) mit großem Nutzen:** +96,4 BB/100 [80,3; 112,5] (`ctx`) bzw. +104,4 (`v2`) gegenüber derselben Regel ohne ML.
- **Re-Raise-Modell (Arbeitspaket 5) gut kalibriert:** Re-Raise-Anteil vorhergesagt 0,105, beobachtet 0,110 (Standard). Die Fold-
  Vorhersage „alle folden“ bleibt **nicht kalibriert** (0,476 gegen 0,400; K9).
- **Bestätigung auf neuem Pool `test4`** (präregistriert nach `test3`): Der Rückstand gegenüber 0.2.0 wiederholt sich (−26,1 [−40,0; −12,3]).
  Der Kandidat 0.3.1 mit zusätzlichen Kalibratoren sagt Folds richtig vorher (0,345 gegen 0,371), spielt mit ML aber nicht besser
  (−6,0 [−13,5; 1,4]) und wird **nicht übernommen**; ohne ML hilft er deutlich (+58,6, beschreibend). Abschnitt 7.

## 2. Durchführung

| | |
|---|---|
| Pool | `test3`: 8 Besetzungen, darunter die Familien `spr` und `mimic`, die in keiner Entwicklung, Kalibrierung oder im Training vorkamen |
| Umfang | 40 Tische × 2.500 Hände = 100.000 Hände je Variante, 9 Varianten (900.000 Hände); Duplicate-Seeds |
| Code | Engine `pai-g-0.3.0`, eingefrorener Stand `87f7cae` (Engine danach unverändert, geprüft mit `git diff 87f7cae -- src/ tools/strategy-eval-03.js tools/ml/`); `pai-020` aus `referenz/v0.2.0` (`8f64825`) |
| Ablauf | Je Variante ein Prozess (L-37), Warteschlange `tools/run-queue.sh`, 2 Kerne, Last ≈ 2–4 |
| Verworfen | Erster Lauf von `pai-robust-ml` mit der Engine vor der Prüfrunde (21 Tische, nicht ausgewertet, Protokoll `abgebrochen-vor-korrektur.log`, L-54) |
| Auswertung | `tools/strategy-compare-03.js` → `ergebnis.json`; primär t-Intervall über 40 Tische, für die Übernahmeregeln zusätzlich über 8 Besetzungen |

Die Duplicate-Seeds prüfen sich selbst: `tag`, `pai-010` und `pai-020` wurden vor der Prüfrunde gemessen und nicht wiederholt (Nachtrag 1);
ihre Gegner und Karten sind dieselben wie bei den neu gemessenen Varianten.

## 3. Ergebnisse

Vollständige Tabellen (Varianten, alle gepaarten Vergleiche mit Intervallen über Tische und Besetzungen, Werte je Besetzung):
[STRATEGIE_BERICHT_0.3.tabellen.md](STRATEGIE_BERICHT_0.3.tabellen.md). Auszug:

| Variante | BB/100 | 95-%-KI | „alle folden“ vorhergesagt / beobachtet |
|---|---|---|---|
| `tag` (Referenz-Bot) | 46,3 | [34,3; 58,2] | – |
| `pai-010` | 36,1 | [23,0; 49,1] | – |
| `pai-020` (Standard 0.2.0) | **132,3** | [109,6; 155,0] | 0,417 / 0,322 |
| `pai-base` | −93,0 | [−118,3; −67,7] | 0,495 / 0,288 |
| `pai-adaptive` | 23,2 | [4,8; 41,5] | 0,495 / 0,336 |
| `pai-robust` | −14,6 | [−30,6; 1,3] | 0,498 / 0,329 |
| `pai-ctx` | 14,5 | [−4,4; 33,5] | 0,499 / 0,338 |
| `pai-robust-ml` | 89,8 | [71,0; 108,5] | 0,493 / 0,373 |
| **`pai-ctx-ml` (Standard 0.3.0)** | **111,0** | [91,5; 130,3] | 0,476 / 0,400 |

## 4. Kriterien

| Nr. | Ergebnis | Bewertung |
|---|---|---|
| K1 | 0 ungültig / 0 unzulässig / 0 Chip-Fehler | ✅ bestanden (hart) |
| K2 | p95 6,7–88,5 ms | ✅ bestanden (hart) |
| K3 | Standard − `tag` +64,7 [46,8; 82,6] | besser |
| K4 | Standard − `pai-020` −21,4 [−37,8; −4,9] | **schlechter** |
| K5 | `pai-robust` − `pai-base` +78,3 [53,9; 102,7] | Anpassungsschicht nützlich |
| K6 | `pai-ctx` − `pai-robust` +29,1 [15,4; 42,9], Besetzungen [4,6; 53,6] | lohnt ⇒ Regel `ctx` |
| K7 | `ctx` − adaptiv −8,7 [−21,8; 4,5]; `v2` − adaptiv −37,8 [−56,1; −19,5] | `ctx` ohne messbare Kosten, `v2` kostet |
| K8 | `pai-ctx-ml` − `pai-ctx` +96,4 [80,3; 112,5], Besetzungen [68,7; 124,2] | lohnt ⇒ ML an |
| K9 | „alle folden“ 0,476 gegen 0,400 (Lücke 0,076), Brier 0,228, ECE 0,085; Re-Raise 0,105 gegen 0,110 | ❌ nicht kalibriert |
| K10 | Standard − `pai-010` +74,9 [54,9; 94,9] | besser |
| K11 | River-Fehlerrate Call/Fold 22,0–24,8 % (0.2.0: 23,0 %) | beschreibend, unverändert |
| K12 | 8/8 Besetzungen positiv, Intervall über Besetzungen [30,6; 98,8] | generalisiert gegen `tag` |

Auswahleffekt: Die Standardvariante wurde mit zwei Ja/Nein-Entscheidungen auf demselben Pool bestimmt; ihr Ergebnis ist deshalb leicht
optimistisch. Beide Entscheidungen fielen mit großem Abstand (untere Grenzen über Besetzungen 4,6 bzw. 68,7 BB/100).

## 5. Robustheitsstudie (Arbeitspaket 6, Pool `robstudy`)

Fragestellung des Auftrags: Wie verhalten sich die Robustheitsregeln gegen stationäre Gegner, abrupte und langsame Veränderungen,
seltene Muster, wenige Beobachtungen und widersprüchliche Historien? Pool `robstudy` (`tools/pools-0.3.js`, Entwicklungsdaten, nicht
unberührt): 6 Kategorien × 3 Tische × 1.500 Hände = 27.000 Hände je Variante; vier Varianten ohne ML (vorab geplant) und zusätzlich
die beiden ML-Varianten (nach `test3` ergänzt, weil der Standard ML verwendet; beschreibend). Vollständige Tabellen:
[STRATEGIE_BERICHT_0.3.tabellen.md](STRATEGIE_BERICHT_0.3.tabellen.md), Abschnitt „Robustheitsstudie“.

| Vergleich | gesamt BB/100 [95-%-KI] | gleichbleibend | abrupt | langsam | seltene Muster | widersprüchlich | neue Familien |
|---|---|---|---|---|---|---|---|
| `ctx` − `v2` (ohne ML) | +54,2 [28,5; 79,8] | +102,1 | +87,1 | +10,4 | +10,8 | +57,9 | +56,6 |
| `ctx` − `v2` (mit ML) | +29,4 [3,4; 55,5] | +5,5 | +58,7 | −5,8 | +21,7 | +46,1 | +50,4 |
| `v2` − ungeprüft adaptiv | −36,9 [−60,6; −13,2] | −69,2 | −47,6 | +15,6 | −20,4 | −47,3 | −52,7 |
| `ctx` − ungeprüft adaptiv | +17,2 [−1,4; 35,9] | +32,9 | +39,5 | +26,0 | −9,6 | +10,6 | +4,0 |

Je Kategorie nur 3 Tische (Werte je Kategorie beschreibend, ohne Intervall).

**Wenige Beobachtungen** (erste 300 Hände je Tisch gegen Hände 301–1.500): `ctx` − adaptiv −54,7 [−90,1; −19,2] in den ersten
300 Händen, danach +35,2 [12,6; 57,8]; `ctx` − `v2` −2,2 [−34,9; 30,4] bzw. +68,3 [36,3; 100,3]. Die kontextabhängige Regel ist am
Anfang also vorsichtiger als ungeprüfte Anpassung und kostet dort, gewinnt aber, sobald genug Beobachtungen vorliegen. Die ML-Schätzung
hilft gerade am Anfang am meisten (+169 bis +172 BB/100 in den ersten 300 Händen).

**Folgerung für Arbeitspaket 6:** Die Regel `ctx` ersetzt `v2` zu Recht: In `test3` (unberührt) und in der Studie ist sie besser als `v2`
und nicht messbar teurer als ungeprüfte Anpassung; die Kosten der alten Regel (0.2.0: −11,4, `test3`: −37,8) sind beseitigt. Schwach
bleibt sie bei langsamer Veränderung und seltenen Mustern sowie in den ersten Händen gegen einen Gegner.

## 6. Ursachenanalyse der Schwäche ohne ML (nachträglich, nur Entwicklungs- und Validierungsdaten)

Die folgenden Läufe wurden **nach** dem Ergebnis von `test3` geplant. Sie verwenden ausschließlich `dev03` (6 Tische × 2.000 Hände)
und `val03` (4 × 2.000) mit denselben Seeds wie die Kalibrierungsläufe der korrigierten Engine, ohne Fold-Kalibrator (`PAI_CAL=0`),
und vergleichen gepaart mit `pai-robust` der eingefrorenen Engine (`tests/results/v03/calib/dev03-robust`, `val03-robust`).
Die Ablationen liefen in einem getrennten Arbeitsbaum (Schalter `PAI_ABL`, nicht im Lieferstand); ihre Rohdaten liegen unter
`tests/results/v03/diagnose/`. `test3` wurde dafür nicht verwendet und wird für keine weitere Entscheidung herangezogen.

Tabelle (erzeugt von `tools/strategy-diagnose-03.js`, auch als [STRATEGIE_DIAGNOSE_0.3.tabellen.md](STRATEGIE_DIAGNOSE_0.3.tabellen.md)):

Vergleichsbasis: `pai-robust` der eingefrorenen Engine `pai-g-0.3.0` ohne Fold-Kalibrator (dev03: 6 × 2.000 Hände, val03: 4 × 2.000), gleiche Seeds. Alle Ablationen ebenfalls ohne Kalibrator (`PAI_CAL=0`), außer der Zeile „erzwungen“ und der 0.2.0-Referenz.

| Pool | Änderung gegenüber der eingefrorenen Engine | BB/100 Basis | BB/100 Ablation | gepaarte Differenz | 95-%-KI über Tische | „alle folden“ vorhergesagt / beobachtet |
|---|---|---|---|---|---|---|
| dev03 | Engine vor der Prüfrunde (Stand acab72b, alle Korrekturen B-1–B-13 fehlen) | 58,1 | 103,4 | 45,3 | [-2,5; 93,0] | – |
| dev03 | Preflop-Rollen zurückgesetzt (B-4: Re-Raise- und Fold-Anteile wie 0.2.0, Kennzahl fourBet) | 58,1 | 97,2 | 39,1 | [-8,4; 86,6] | 0.469 / 0.2987 |
| dev03 | Gleichstandsaufteilung je Stichprobe zurückgesetzt (q = need/equal) | 58,1 | 120,0 | 61,9 | [13,7; 110,0] | 0.4835 / 0.3055 |
| dev03 | Rollen und Gleichstände zurückgesetzt | 58,1 | 112,1 | 54,0 | [11,3; 96,6] | 0.4632 / 0.3005 |
| dev03 | Mehrwege-Re-Raise (B-5) und Mindest-Raise (B-6/B-8) zurückgesetzt | 58,1 | 56,8 | -1,3 | [-20,4; 17,7] | 0.4919 / 0.3029 |
| dev03 | Re-Raise-Modell aus (PAI_RERAISE=0), sonst eingefrorene Engine | 58,1 | 35,0 | -23,1 | [-78,0; 31,8] | 0.4803 / 0.2712 |
| dev03 | ML-Fold-Schätzung an (gbm-v6), eingefrorene Engine ohne Kalibrator | 58,1 | 127,3 | 69,2 | [17,3; 121,1] | 0.4911 / 0.3079 |
| dev03 | PAI 0.2.0 Standard (Referenz, mit ML und ohne Kalibrator) | 58,1 | 184,5 | 126,4 | [57,6; 195,3] | 0.4093 / 0.2833 |
| val03 | Gleichstandsaufteilung zurückgesetzt | 15,0 | 36,6 | 21,6 | [-36,8; 80,0] | 0.469 / 0.268 |
| val03 | Preflop-Rollen zurückgesetzt | 15,0 | 76,3 | 61,3 | [29,6; 93,0] | 0.4742 / 0.2889 |
| val03 | nicht übernommene Kalibratoren base/adaptive erzwungen (PAI_FORCECAL) | 15,0 | 150,9 | 136,0 | [102,0; 170,0] | 0.3152 / 0.278 |

Basis „alle folden“: dev03 0.4921 / 0.3031, val03 0.4786 / 0.2717.

**Befunde** (Intervalle mit 5 bzw. 3 Freiheitsgraden, daher breit; nur Richtungen und große Effekte sind belastbar):

1. **Fold-Überschätzung ist der Haupthebel ohne ML.** Mit den auf `dev03` angepassten, in 0.3.0 aber nicht übernommenen Kalibratoren
   `base`/`adaptive` steigt `pai-robust` auf `val03` um +136,0 BB/100 [102,0; 170,0]; die Vorhersage „alle folden“ sinkt von 0,479
   auf 0,315 (beobachtet 0,278). Ohne Kalibrator überschätzt das Basismodell Folds um ≈ 0,19–0,21 und blufft entsprechend zu oft.
   Die Übernahmeregel 0.3.0 verlangte ein oberes Bootstrap-Ende < 0 auch über Gegner; mit nur 10 Gegnern in `val03` lag es bei
   +0,0012 (base) bzw. +0,011 (adaptive) im Log Loss, obwohl Mittelwert und Brier-Intervall klar für die Kalibratoren sprachen.
2. **Zwei Korrekturen der Prüfrunde verschlechterten das Spiel ohne Kalibrator**, obwohl sie das Gegnermodell in sich richtiger
   machten: die exakte Gleichstandsaufteilung (dev03 +61,9 [13,7; 110,0] beim Zurücksetzen) und die Preflop-Rollen aus B-4 (val03
   +61,3 [29,6; 93,0], dev03 +39,1 [−8,4; 86,6]). Die festen Rollen-Fold-Anteile `PRE_FOLD` (z. B. kalter Spieler gegen 3-Bet 0,96)
   sind Annahmen, nicht aus Daten geschätzt; zusammen mit der überschätzten Fold-Rate machten sie 3-Bet-Bluffs zu attraktiv. Die
   früheren Verzerrungen hatten die Fold-Überschätzung teilweise ausgeglichen (L-56).
3. **Das Re-Raise-Modell selbst ist nicht die Ursache:** ausgeschaltet −23,1 [−78,0; 31,8]; die Re-Raise-Vorhersage ist gut kalibriert.
   Mehrwege- und Mindest-Raise-Korrekturen (B-5/B-6/B-8) sind neutral (−1,3 [−20,4; 17,7]).
4. **Der Rückstand gegenüber 0.2.0 war schon auf den Entwicklungsdaten sichtbar:** `pai-020` erreicht auf `dev03` 184,5 BB/100,
   die eingefrorene Engine mit ML ohne Kalibrator 127,3. Eine Ende-zu-Ende-Messung gegen die Vorversion vor dem Einfrieren hätte
   das gezeigt; sie war nicht vorgesehen (Arbeitsregel aus L-56).

Diese Ablationen sind **nachträglich** und auf Daten, die bereits für Entwicklung bzw. Kalibrierungsvalidierung genutzt wurden;
sie begründen eine Hypothese, keinen Nachweis. Geprüft wurde sie auf dem neuen Pool `test4` (Abschnitt 7): bestätigt **ohne ML**, nicht bestätigt für den Standard mit ML.

## 7. Folgerungen

### 7.1 Bestätigungslauf `test4` (präregistriert in [STRATEGIE_VALIDIERUNG_0.3.1.md](STRATEGIE_VALIDIERUNG_0.3.1.md))

Neuer, vorher nie verwendeter Pool, 40 Tische × 2.500 Hände je Variante, Präregistrierung vor dem ersten Lauf übertragen
(Commit `e5bfe26`). Tabellen: [STRATEGIE_BERICHT_0.3.tabellen.md](STRATEGIE_BERICHT_0.3.tabellen.md), Abschnitt `test4`.

| Variante | BB/100 [95-%-KI] | „alle folden“ vorhergesagt / beobachtet |
|---|---|---|
| `tag` | 46,0 [31,8; 60,2] | – |
| `pai-020` (0.2.0) | **150,4** [128,0; 172,8] | 0,414 / 0,311 |
| `pai-030` (Standard 0.3.0) | 124,3 [106,8; 141,9] | 0,461 / 0,372 |
| `pai-031` (Kandidat) | 118,3 [102,5; 134,1] | **0,345 / 0,371** |
| `pai-031-noml` (Kandidat ohne ML) | 111,8 [95,4; 128,1] | 0,331 / 0,343 |
| `pai-ctx` (0.3.0 ohne ML, Ergänzung) | 53,2 [32,4; 74,0] | 0,490 / 0,328 |

| Nr. | Ergebnis |
|---|---|
| T1, T2 | ✅ bestanden (0 Fehler; p95 34–72 ms) |
| T3 | `pai-031` − `pai-030` −6,0 [−13,5; 1,4], Besetzungen [−12,3; 0,2] ⇒ **nicht belegt – Standard bleibt 0.3.0**, Kandidat nicht übernommen |
| T4 | Kandidat − 0.2.0 −32,2 [−47,2; −17,1] – schlechter |
| T5 | 0.3.0 − 0.2.0 −26,1 [−40,0; −12,3] – schlechter (bestätigt K4 auf neuen Gegnern) |
| T6 | Kandidat ohne ML − `tag` +65,7 [51,4; 80,1] – besser |
| T7 | 0.3.0 − `tag` +78,3 [64,5; 92,1] – besser (bestätigt K3) |
| T8 | Kandidat kalibriert: 0,345 gegen 0,371 (Lücke −0,025), ECE 0,034 |

Ergänzung (nach T3 beschlossen, nicht präregistriert, beschreibend): `pai-031-noml` − `pai-ctx` +58,6 [40,4; 76,8] – die Kalibratoren
verbessern das Spiel **ohne ML** auch auf neuen Gegnern deutlich (auf `val03` +136). Übernommen wird nichts, weil die präregistrierte
Regel nur T3 als Übernahmekriterium vorsieht.

### 7.2 Folgerungen

1. **0.3.0 ist strategisch schwächer als 0.2.0** – auf zwei unabhängigen, unberührten Pools (−21,4 und −26,1 BB/100, beide über Tische
   und Besetzungen „schlechter“). Das ist das wichtigste Ergebnis dieses Berichts.
2. **Fold-Kalibrierung ist nicht die Ursache des Rückstands mit ML.** Der Kandidat sagt Folds richtig vorher (T8), entscheidet aber nicht
   besser (T3). Bessere Vorhersage ≠ bessere Entscheidung (L-57). Der Rückstand liegt im Entscheidungsmodell selbst (Re-Raise-Antwort des
   Helden, feste Rollen-Anteile, Gleichstandsbehandlung im Zusammenspiel); 0.2.0 gewinnt trotz schlechter kalibrierter Fold-Vorhersage.
3. **Ohne ML sind die Kalibratoren nützlich** (+58,6 auf `test4`, +136 auf `val03`). Für den Coach ohne geladene ML-Schätzung ist das der
   nächste präregistriert zu prüfende Schritt (Übernahme für den Rückfall ohne ML).
4. **Arbeitspakete 5–7 haben ihre Teilziele erreicht** (Re-Raise-Vorhersage kalibriert, Regel `ctx` ohne Robustheitskosten, ML mit großem
   Nutzen), aber zusammen nicht das Gesamtziel „stärker als 0.2.0“.
5. **Empfehlung an den Nutzer:** 0.3.0 nicht als strategischen Ersatz für 0.2.0 freigeben. Die übrigen Verbesserungen von 0.3.0
   (Gedächtnis, Muster, Datenbank, Import, Oberfläche, ML-Validierung) sind davon unabhängig. Nächste Entwicklung: Fold-Anteile der Rollen
   aus Entwicklungsdaten schätzen, Antwort des Helden auf Re-Raises getrennt prüfen, jede Teiländerung Ende-zu-Ende gegen 0.2.0 auf
   `dev03`/`val03` messen (L-56), danach ein neuer unberührter Pool (`test3` und `test4` sind verbraucht).

## 8. Grenzen

- Nur Simulator-Gegner; die neuen Familien (`spr`, `mimic`) stammen vom selben Entwickler.
- 40 Tische ergeben Intervalle von ±15–20 BB/100; kleinere Unterschiede (z. B. zwischen den ML-Varianten je Besetzung) bleiben unsicher.
- Die Besetzungsintervalle haben nur 7 Freiheitsgrade.
- Zeitmessungen unter Volllast (zwei Läufe und Diagnosen parallel auf 2 Kernen).
- Ein Lauf mit 1.000.000 Händen je Variante wurde nicht ausgeführt (≈ 60 CPU-Stunden für 9 Varianten; Begründung in der
  Präregistrierung); die erreichten Intervalle reichen für alle Übernahmeentscheidungen und für K4.
