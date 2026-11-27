# Strategische Validierung 0.3.0 – vorab festgelegte Kriterien (Präregistrierung)

Festgelegt am 27.11.2026 **vor** dem ersten Lauf auf dem Pool `test3`. Werkzeuge: `tools/strategy-eval-03.js` (eine Variante je
Prozess, L-37), `tools/strategy-compare-03.js` (Auswertung). Kriterien werden nach den Läufen nicht geändert (L-18). Wird ein Fehler
im Messwerkzeug gefunden, wird er behoben, dokumentiert und **alle** Varianten werden neu gemessen.

## Gegenstand

| Variante | Beschreibung |
|---|---|
| `tag` | Referenz-Bot des Simulators |
| `pai-010` | Funktionsumfang PAI 0.1.0 |
| `pai-020` | PAI 0.2.0 Standard (robust + ML, Engine `pai-g-0.2.1`, Modell `ensemble-v8`), Code des Referenzzweigs `referenz/v0.2.0` |
| `pai-base` | 0.3.0 mathematisches Basismodell (Re-Raise-Modell, Fold-Kalibrierung, keine Gegneranpassung) |
| `pai-adaptive` | 0.3.0 adaptiv ohne Robustheitsprüfung |
| `pai-robust` | 0.3.0 adaptiv mit Robustheitsregel 0.2.0 (`v2`) |
| `pai-ctx` | 0.3.0 adaptiv mit kontextabhängiger Robustheitsentscheidung (`ctx`, Arbeitspaket 6) |
| `pai-robust-ml` | wie `pai-robust`, ML-Fold-Schätzung aus Modul F (aktiv: `gbm-v6`, Auswahl 0.3.0) |
| `pai-ctx-ml` | wie `pai-ctx`, mit ML |

Alle 0.3.0-Varianten: Engine `pai-g-0.3.0`, Re-Raise-Modell an, Fold-Kalibrierung nach `docs/KALIBRIERUNG_0.3.md` (Kalibrator nur für die
validierten Modelle; adaptive Vorhersagen mit ML nur, wenn auch dafür validiert), gezielte Muster (S8) an, Relevanz-Sicht (S7),
`PAI_SAMPLES=600`.

## Testumgebung

- Pool `test3` (`tools/pools-0.3.js`): 8 verschiedene Besetzungen, darunter die Familien `spr` und `mimic`, die in keiner Entwicklung,
  keiner Kalibrierung und keinem Training vorkamen; Test V3-P1 prüft die Trennung. Vor diesem Dokument nur ein Rauchtest der
  Regelkonformität (Referenz-Bot gegen die Besetzungen, keine Auswertung).
- 40 Tische × 2.500 Hände = **100.000 Hände je Variante**; Tisch t: Seed `test3-t`, Besetzung t mod 8 (je Besetzung 5 Tische).
  Duplicate-Seeds: gleiche Karten und gleiche Zufallsströme der Gegner für alle Varianten.
- 6 Plätze, 100 BB, Nachkauf/Reset wie Simulator-Standard. Rechner: 2 Kerne, 7 GB.

## Statistische Testplanung

Aus den Rohwerten von R2c (Streuung gepaarter Differenzen über Blöcke à 2.500 Hände): SD je Tisch 23–41 BB/100.
Bei 40 Tischen (t-Intervall, 39 Freiheitsgrade) ergibt sich eine halbe Intervallbreite von 7–13 BB/100 und eine kleinste mit 80 %
Trennschärfe erkennbare Differenz von **10–19 BB/100**. 400 Tische (1 Mio. Hände je Variante) würden sie auf 3–6 BB/100 senken, kosten
aber ≈ 60 CPU-Stunden (9 Varianten) – auf 2 Kernen nicht verhältnismäßig. Große Effekte (gegen `tag`, ≈ 50 BB/100 in R2c) sind mit
100.000 Händen sicher erkennbar; Unterschiede zwischen Robustheitsregeln unter ≈ 15 BB/100 bleiben voraussichtlich „nicht unterscheidbar“.

## Auswertung

- **Primär:** gepaarte Differenz je Tisch (40 Werte), Mittel und t-Intervall (95 %, 39 Freiheitsgrade). Das berücksichtigt
  Abhängigkeiten zwischen Händen eines Tisches (Stacks, Lernen, Strategiewechsel) – Befund des Audits 0.3.0 zu R2c.
- Sekundär (berichtet): Batch Means mit Blöcken à 250 Händen (Verfahren 0.2.0), Intervall über die 8 Besetzungen (t, 7 Freiheitsgrade),
  Ergebnis je Besetzung.
- „besser“: untere Grenze > 0; „schlechter“: obere Grenze < 0; sonst „nicht unterscheidbar“.

## Kriterien (verbindlich)

| Nr. | Kriterium | Art |
|---|---|---|
| K1 | ungültige Entscheidungen = 0, unzulässige Aktionsversuche = 0, Chip-Fehler = 0 (alle Varianten) | hart |
| K2 | Entscheidungszeit 95-%-Quantil ≤ 2.000 ms | hart |
| K3 | 0.3.0-Standard − `tag` | primär |
| K4 | 0.3.0-Standard − `pai-020` | sekundär |
| K5 | `pai-robust` − `pai-base` (Anpassungsschicht) | sekundär |
| K6 | `pai-ctx` − `pai-robust`: neue Robustheitsentscheidung „lohnt“ bei unterer Grenze > 0 | Übernahmeregel |
| K7 | `pai-ctx` − `pai-adaptive` und `pai-robust` − `pai-adaptive` (Kosten/Nutzen der Robustheit) | beschreibend |
| K8 | ML: (Regel des Standards)-ml − (Regel des Standards): ML bleibt Standard nur bei unterer Grenze > 0 | Übernahmeregel |
| K9 | Fold-Kalibrierung des Standards: \|Mittel vorhergesagt − beobachtet\| ≤ 0,05 für „alle folden“; Brier, ECE (10 Klassen) und Re-Raise-Vorhersage berichtet | sekundär |
| K10 | 0.3.0-Standard − `pai-010` | sekundär |
| K11 | Fehlerrate Call/Fold am River | beschreibend |
| K12 | Generalisierung: Ergebnis 0.3.0-Standard − `tag` je Besetzung (8), Anzahl positiver Besetzungen, Intervall über Besetzungen | beschreibend |

**0.3.0-Standard** (keine eigene Variante, sondern nach Regeln bestimmt): Regel = `ctx`, wenn K6 „lohnt“, sonst `v2`;
ML = an, wenn K8 für diese Regel „lohnt“, sonst aus. Der Standard ist dann genau eine der Varianten `pai-robust`, `pai-ctx`,
`pai-robust-ml`, `pai-ctx-ml`. Hinweis: Weil zwei Ja/Nein-Entscheidungen auf demselben Pool fallen, ist das berichtete Ergebnis des
Standards leicht optimistisch (Auswahleffekt); die Entscheidungsregeln verlangen deshalb eine untere Grenze > 0.

Nur K1 und K2 sind Freigabebedingungen. Alle übrigen Ergebnisse werden berichtet, wie sie ausfallen.

## Grenzen der Aussage

Alle Gegner sind Programme des eigenen Simulators (parametrische Bots und fünf weitere Familien). Ergebnisse sagen nichts über Spiel
gegen Menschen oder starke Programme aus. BB/100 sind Spielgeld-Werte in der Simulation. Das Strategiemodell bleibt vereinfacht
(keine GTO-Lösung).

## Nachtrag 1 (27.11.2026, vor den Läufen der korrigierten 0.3.0-Varianten)

Anlass: Prüfrunde 0.3.0 fand Fehler in der Engine (B-1 Scheinanpassung über unterschiedliche Kalibratoren, B-2 Kalibrator-Ränder,
B-3 Regel `ctx`, B-4 Preflop-Rollen, B-5–B-9 Re-Raise-Zweig, B-13 Protokoll) und im Auswertungswerkzeug (A-7: fehlende Messungen
galten als bestanden, ungleich lange Rohreihen ergaben stillschweigend „nicht unterscheidbar“). Gemäß der Regel oben werden
**alle betroffenen Varianten neu gemessen**: `pai-base`, `pai-adaptive`, `pai-robust`, `pai-ctx`, `pai-robust-ml`, `pai-ctx-ml`.
Nicht betroffen und unverändert gültig sind `tag` (Referenz-Bot), `pai-010` (Funktionsumfang 0.1.0, eigenes Limp-Modell) und
`pai-020` (Code 0.2.0); ihre Gegner sind identisch (Duplicate-Seeds; die Änderungen am Simulator betreffen nur TiltBot, der in
`test3` nicht vorkommt). Der abgebrochene Lauf `pai-robust-ml` (Engine vor der Korrektur, 21 Tische) wird nicht ausgewertet;
sein Protokoll bleibt erhalten (`tests/results/v03/test3/abgebrochen-vor-korrektur.log`).

Änderungen der Auswertung (vor jedem Ergebnis der korrigierten Varianten festgelegt):

1. **K6 und K8 (Übernahmeregeln) verlangen zusätzlich** eine untere Grenze > 0 im Intervall über die 8 Besetzungen (t, 7 Freiheitsgrade),
   nicht nur über die 40 Tische (Prüfbefund M-4: je 5 Tische teilen eine Besetzung; das Tisch-Intervall unterschätzt die Streuung
   zwischen Gegnergruppen). Alle anderen Kriterien werden weiter primär über Tische und sekundär über Besetzungen berichtet.
2. K2 gilt nur als bestanden, wenn für jede PAI-Variante Entscheidungszeiten gemessen wurden; ungleich lange Rohreihen führen zum
   Abbruch der Auswertung.
3. Die kalibrierten Fold-Vorhersagen beruhen auf dem nach Nachtrag 2 von `docs/KALIBRIERUNG_0.3.md` neu angepassten Kalibrator.
