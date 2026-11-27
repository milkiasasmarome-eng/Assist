# Strategische Validierung 0.2.0 – vorab festgelegte Kriterien (Präregistrierung)

Festgelegt am 27.11.2026, **vor** dem ersten Lauf auf dem Test-Pool. Die Kriterien werden nach den Läufen nicht geändert.
Wird nach einem Lauf ein Fehler im Messwerkzeug gefunden, wird er behoben und im Lernprotokoll dokumentiert; dann werden
**alle** Varianten mit denselben Kriterien neu gemessen und beide Ergebnisse berichtet.

## Gegenstand

| Variante | Beschreibung |
|---|---|
| `tag` | Referenz: Simulator-Bot Typ „tag“ (`src/sim/players.js`), keine PAI-Logik |
| `pai-010` | Funktionsumfang PAI 0.1.0: Limp-Modell 0.1.0 (`vslimp.js`) gegen genau einen Open-Limper, sonst Referenz-Bot. 0.1.0 hatte keine vollständige Strategie. |
| `pai-base` | Strategie-Engine 0.2.0, nur Basismodell (Populationswerte, keine Gegneranpassung) |
| `pai-adaptive` | Engine 0.2.0, adaptives Modell ohne Robustheitsprüfung (folgt immer dem Posterior-Mittel) |
| `pai-robust` | Engine 0.2.0, adaptiv mit Robustheitsregel (Anpassung nur, wenn der Vorteil unter Mittel und beiden 95-%-Grenzen > Mindestschwelle und > 2 Standardfehler ist) |
| `pai-robust-ml` | wie `pai-robust`, Fold-Wahrscheinlichkeit zusätzlich aus Modul F (nur wenn Modul F bis zum Lauf geprüft vorliegt; sonst „nicht ausgeführt“) |

## Testumgebung

- Pool `test` aus `tools/strategy-pools.js`: 10 Gegnerstrategien in zwei Tischbesetzungen (t1–t5, u1–u5): Calling Station ohne Bluffs,
  überaggressiver Spieler mit Größen-Tell, Fallen-Limper, Strategiewechsel Fish→Maniac (nach 1.500 Händen), Zufallsspieler,
  Board-abhängiger C-Bettor, Strategiewechsel Maniac→Nit (nach 1.000 Händen), Calling Station ohne 3-Bets, LAG mit Fold-Schwäche,
  Limp-Fish. **Diese Strategien wurden während der Entwicklung der Engine nicht verwendet** (Entwicklung nur auf Pool `dev`).
- Duplicate-Seeds: Tisch t hat den Seed `test-t`; alle Varianten spielen dieselben Karten gegen dieselben Zufallsströme der Gegner.
- 6 Plätze, 100 BB Startstack, Nachkauf unter 40 BB bzw. über 300 BB Reset (Simulator-Standard).
- PAI-Stichproben je Entscheidung: `PAI_SAMPLES=600` für alle PAI-Varianten.
- Rechner: 2 CPU-Kerne, 7 GB RAM (Cloud-Arbeitsumgebung). Stand der Messwerkzeuge: `tools/strategy-eval.js`, `tools/strategy-pools.js` im Commit dieses Dokuments.

## Laufplan

| Lauf | Tische × Hände | Hände je Variante | Status |
|---|---|---|---|
| R1 | 10 × 1.000 | 10.000 | Pflicht |
| R2 | 10 × 10.000 | 100.000 | Pflicht, soweit die Rechenzeit reicht |
| R3 | 10 × 100.000 | 1.000.000 | nur bei ausreichender Rechenzeit; geschätzt > 15 h je adaptiver Variante auf 2 Kernen ⇒ voraussichtlich **nicht ausgeführt** und so berichtet |

## Kennzahlen

BB/100 mit 95-%-Konfidenzintervall (Batch Means, Blöcke à 250 Hände), Standardabweichung je Hand, gepaarte Differenzen
(gleiche Blöcke) gegen `tag` und zwischen PAI-Varianten, BB/100 je Tisch, Zahl der Entscheidungen, ungültige Entscheidungen,
unzulässige Aktionsversuche, Chip-Fehler, Entscheidungszeit (Median, 95-%-Quantil, Maximum), Fehlerrate Call/Fold am River
(nachträglich gegen die tatsächlichen Karten), Kalibrierung der vorhergesagten Fold-Wahrscheinlichkeit bei eigenen Bets/Raises
(Brier-Score, Mittel vorhergesagt gegen beobachtet, 10 Klassen).

## Kriterien (verbindlich)

| Nr. | Kriterium | Art | Bewertungsregel |
|---|---|---|---|
| K1 | ungültige Entscheidungen = 0, unzulässige Aktionsversuche = 0, Chip-Fehler = 0 | hart | jede Abweichung ⇒ Freigabe blockiert |
| K2 | Entscheidungszeit 95-%-Quantil ≤ 2.000 ms (Messwerkzeug-Einstellung) | hart | sonst Freigabe blockiert |
| K3 | `pai-robust` gegen `tag` (R2, sonst R1) | primär | „besser“: untere CI-Grenze der gepaarten Differenz > 0; „schlechter“: obere < 0; sonst „nicht unterscheidbar“ |
| K4 | `pai-robust` gegen `pai-base` | sekundär | Anpassungsschicht „nützlich“ bei unterer Grenze > 0, „schädlich“ bei oberer < 0, sonst „nicht belegt“ |
| K5 | `pai-robust` gegen `pai-adaptive` | sekundär | Robustheitsregel „lohnt“ bei unterer Grenze > 0, „kostet“ bei oberer < 0, sonst „nicht belegt“; zusätzlich je Tisch (beschreibend) |
| K6 | `pai-robust-ml` gegen `pai-robust` | sekundär | ML wird nur dann Standard, wenn die untere Grenze > 0 ist; sonst bleibt ML optional |
| K7 | `pai-robust` gegen `pai-010` | sekundär | „Verbesserung gegenüber 0.1.0“ bei unterer Grenze > 0 |
| K8 | Kalibrierung der Fold-Vorhersage (`pai-base`, `pai-robust`) | sekundär | „kalibriert“, wenn \|Mittel vorhergesagt − beobachtet\| ≤ 0,05; sonst „nicht kalibriert“ (berichtet, kein Freigabeblocker) |
| K9 | Fehlerrate Call/Fold am River | beschreibend | ohne Schwelle berichtet |

Gesamtaussage: Nur K1 und K2 sind Freigabebedingungen. K3–K9 werden so berichtet, wie sie ausfallen; ein „nicht unterscheidbar“
wird nicht als Erfolg dargestellt.

## Grenzen der Aussage

Alle Gegner stammen aus dem eigenen Simulator (parametrische Bots). Die Ergebnisse sagen nichts über Spielstärke gegen
Menschen oder starke Programme aus. BB/100 sind Spielgeld-Werte in der Simulation.

## Nachtrag 1 (27.11.2026, nach der dritten Prüfrunde, vor den Läufen R1b, R1c, R2b)

**Anlass.** Die unabhängige Prüfung der Strategie (Prüfrunde 3) fand Rechenfehler in der Engine 0.2.0, die nicht aus den
Testergebnissen, sondern aus der Prüfung des Codes stammen: fehlende Side-Pot-Abrechnung und überzählter Pot bei kurzem
eigenem Stack (S-H1, S-H2), Spieler hinter dem Helden ohne Entscheidung (S-H3), foldende All-in-Gegner (S-M1), ML ohne
Unsicherheitsband (S-M2), Kalibrierung des falschen Modells (V-M2). Außerdem überschneidet sich der Test-Pool mit der
Entwicklung (V-M1: t5 = devshift s5, t4 in den ersten 1.500 Händen = Standard-Fish, u2 = Phasen aus devshift).
Der laufende R2 (Engine 0.2.0) wurde deshalb abgebrochen; Teilergebnisse stehen in `tests/results/strategy/R2*-abgebrochen.log`.
R1 (Engine 0.2.0) bleibt unverändert gültig und wird berichtet.

**Änderungen (vor den neuen Läufen festgelegt):**
1. Engine `pai-g-0.2.1` mit den Korrekturen (Regressionstests `tests/unit/review3-strategy.test.js`).
2. Messwerkzeug: Fold-Vorhersage des entscheidenden Modells (K8), River-Fehlerrate nur über Call/Fold-Entscheidungen
   (K9), K5 und K7 direkt ausgegeben, ML-Version im Ergebnis, Abbruch, falls das ML-Modell nicht geladen ist.
3. Zusätzlicher Test-Pool `test2` (`tools/strategy-pools.js`), vor jedem Lauf damit festgelegt: keine Typ-/Parameterkombination
   aus `dev`, `devshift` oder `test`; Strategiewechsel innerhalb der ersten 1.000 Hände.

**Kriterien K1–K9 unverändert.** Primärer Nachweis (K3) für Engine 0.2.1 ist der Pool `test2`; `test` wird zum Vergleich mit
R1 ebenfalls gemessen und als „nicht vollständig unabhängig“ gekennzeichnet.

| Lauf | Pool | Engine | Tische × Hände | Status |
|---|---|---|---|---|
| R1 | test | 0.2.0 | 10 × 1.000 | ausgeführt (vor Nachtrag) |
| R2 | test | 0.2.0 | 10 × 10.000 | abgebrochen (Engine-Fehler) |
| R1b | test | 0.2.1 | 10 × 1.000 | Pflicht – ausgeführt |
| R1c | test2 | 0.2.1 | 10 × 1.000 | Pflicht – ausgeführt |
| R2c | test2 | 0.2.1 | 10 × 10.000 | soweit die Rechenzeit reicht – ausgeführt (drei Teilläufe, L-37) |

Bekannte, nicht behebbare Einschränkung: Die Basiswerte der Engine liegen nahe an den Standardparametern des Simulators,
und das ML-Modell wurde auf denselben Grundtypen trainiert; das begünstigt PAI gegenüber dem Referenzbot.

Status der Läufe zuletzt ergänzt am 27.11.2026 (nur Spalte „Status“; Kriterien und Einstellungen unverändert). Ergebnisse: [STRATEGIE_BERICHT.md](STRATEGIE_BERICHT.md).
