# Strategische Abschlussvalidierung 0.4.0 – vorab festgelegte Kriterien (Präregistrierung)

Festgelegt am 28.11.2026 **vor** dem ersten Lauf auf der abschließenden Testgruppe `test5` und nach dem Einfrieren aller Varianten
(Code-Stand Commit `1cb9464`; dieses Dokument im unmittelbar folgenden Commit). Werkzeuge: `tools/strategy-eval-03.js` (eine Variante je Prozess), `tools/strategy-compare-04.js`
(Auswertung). Kriterien werden nach den Läufen nicht geändert. Wird ein Fehler im Messwerkzeug gefunden, wird er behoben, dokumentiert,
und alle Varianten werden vollständig neu gemessen.

## Testgruppe

- `test5` (`tools/pools-0.4-final.js`, SHA-256 `6c5b699ecb12a9496aa9a5b206fa91f1f05b7b212f282742836b5699f81a8cb8`): von einem getrennten
  Agenten erstellt und verwaltet; der Hauptagent, der die Modelle entwickelt hat, kennt die Gegnerdefinitionen nicht. 10 Besetzungen à
  5 Gegner (50 neue Gegner, alle fünf Familien und alle sechs Bot-Typen, darunter zustandsbehaftete und sich verändernde Gegner);
  Trennung von allen Entwicklungs-, Validierungs-, Test- und ML-Gruppen geprüft (Test V4-P1). Vor diesem Dokument wurde auf `test5`
  kein Lauf einer PAI-Variante ausgeführt.
- Kein Modell wurde auf `test5` entwickelt, trainiert, kalibriert oder ausgewählt; `test5` entscheidet über keine Modellwahl.

## Varianten (eingefroren)

| Variante | Beschreibung | Herkunft (eingefroren) |
|---|---|---|
| `tag` | Referenz-Bot (ParamAgent `tag`) | Simulator |
| `pai-010` | Nachbildung 0.1.0 (Pai010Agent) | `tools/strategy-eval-03.js` |
| `pai-020` | 0.2.0 im Original-Code, ML `ensemble-v8` | Zweig `referenz/v0.2.0` (Commit `8f64825`), Verzeichnis `PAI_020_ROOT` |
| `pai-030` | Standard 0.3.0 `pai-ctx-ml` (Regel `ctx`, Re-Raise-Modell, exakte Gleichstände, Rollen, ML `gbm-v6`, Kalibrator 0.3.0) | `STANDARD_030` in `src/strategy/config.js` |
| `pai-040` | **Standard 0.4.0**: Strategie 0.2.0 (Gleichstände `v021`, keine Rollen, kein Re-Raise-Modell, Regel `v2`) + Relevanz-Sicht + gezielte Muster, ML `ensemble-v8` aus 0.2.0 (`models/ref-0.2.0`, Prüfsumme `34a429dd…`), kein Kalibrator | `STANDARD` |
| `pai-040-noml` | **Rückfall 0.4.0**: wie `pai-040` ohne ML | `FALLBACK` |
| `pai-040-base` | Rückfall im Basismodus (mathematische Basisstrategie ohne Anpassung) | `FALLBACK`, Modus `base` |
| `pai-040-adaptive` | Standard ohne Robustheitsprüfung (ungeprüfte Anpassung) | `STANDARD`, Modus `adaptive` |

Alle PAI-Varianten mit 600 Monte-Carlo-Stichproben je Entscheidung (`PAI_SAMPLES`, wie in allen Entwicklungs- und Validierungsläufen;
der Coach verwendet 1.500). Reproduktion vor dem Abschlusstest (`tools/repro-04.js`, 20 Fälle, je 300 Hände): alle Hand für Hand
identisch, darunter `pai-040` ≡ 0.2.0, `pai-040-noml` ≡ 0.2.0 ohne ML und `pai-040-base` ≡ Basisstrategie auf `dev03`
(`tests/results/v04/repro.json`). Erwartung, offen ausgesprochen: Lösen Relevanz-Sicht und gezielte Muster in `test5` nicht aus, ist
`pai-040` mit `pai-020` Hand für Hand identisch und H1 entartet belegt; der Abschlusstest prüft dann vor allem, ob das zutrifft, und
H2 (Rückfall) sowie die beschreibenden Vergleiche.

## Umfang und unabhängige Beobachtungen

Tisch t: Seed `test5-t`, Besetzung aus `perTable[].lineup` (10 Besetzungen im Wechsel). Duplicate-Seeds: gleiche Karten und gleiche
Zufallsströme der Gegner für alle Varianten; Varianten mit weniger Tischen verwenden die Tische 0 … n−1 und werden auf den gemeinsamen
Tischen gepaart.

| Varianten | Tische × Hände | Hände je Variante | Zweck |
|---|---|---|---|
| `pai-040`, `pai-020` | 100 × 2.000 | 200.000 | H1 (Nichtunterlegenheit), je Besetzung 10 Tische |
| `pai-040-noml`, `tag`, `pai-030` | 50 × 2.000 | 100.000 | H2, H3 |
| `pai-010`, `pai-040-base`, `pai-040-adaptive` | 20 × 2.000 | 40.000 | beschreibend |

Viele Hände ergeben nicht viele unabhängige Beobachtungen: Hände eines Tisches hängen über Stacks, Lernen und Strategiewechsel
zusammen. **Analyseeinheit ist der Tisch** (unabhängige Seeds); zusätzlich wird über die 10 Besetzungen ausgewertet (9 Freiheitsgrade),
weil sich mehrere Tische eine Gegnerbesetzung teilen. Für H1 ist die Auswertung über Besetzungen eine **Pflichtbedingung** (H1L).

## Statistische Testplanung

Trennschärfe mit der nichtzentralen t-Verteilung (`tools/analysis/power-04.py`, Werte von Prüfbericht A bestätigt), für die
gemessene Streuung des Paars, das dem eingefrorenen Paar am nächsten kommt: auf `val04` hat `pai-040`-Kandidat mit `gbm-v6` gegen
`pai-020` eine SD der Tischdifferenzen von **31 BB/100** (`g-gbm` − `v021-ens8`); weiter entfernte Paare 32–42 (val04) bzw. bis 61
(dev03). Halbe Breite des 95-%-Intervalls bei 100 Tischen und SD 31: 6,2 BB/100.

| Tische | SD | wahrer Unterschied | Trennschärfe H1 bei α = 0,025 | bei α = 0,0125 | H1 und H1L zusammen (Simulation, α = 0,025) |
|---|---|---|---|---|---|
| 50 | 31 | 0 | 61 % | 49 % | – |
| 100 | 22 | 0 | 99 % | 99 % | – |
| 100 | 31 | 0 | 89 % | 83 % | 80 % |
| 100 | 31 | −4 | 48 % | 37 % | 38 % |
| 100 | 42 | 0 | 66 % | 54 % | 53 % |

Mit 50 Tischen wäre H1 bei der gemessenen Streuung nur mit rund 60 % Trennschärfe prüfbar; deshalb 100 Tische für das H1-Paar.
H2 (`pai-040-noml` − `tag`, val04: +92 bei SD 74) hat mit 50 Tischen eine Trennschärfe > 99,9 %; nach Holm wird H1 dann praktisch auf
der Stufe 0,025 geprüft. Ist die Strategie von `pai-040` mit `pai-020` Hand für Hand identisch, ist die Differenz je Tisch 0; H1 gilt dann
als entartet belegt (SD 0, p = 0) – das wird ausdrücklich so berichtet (`degenerate`, `identicalHands` in `ergebnis.json`).

## Hypothesen und Entscheidungsregeln (konfirmatorisch)

| Nr. | Hypothese | Prüfung |
|---|---|---|
| H1 | **Nichtunterlegenheit gegenüber 0.2.0:** `pai-040` − `pai-020` > −10 BB/100 | einseitiger t-Test von H0: Δ ≤ −10 über 100 Tische zur Holm-Stufe; gleichwertig: untere Grenze des zweiseitigen Intervalls zum Niveau 1 − 2·Stufe > −10 (bei Stufe 0,025 das 95-%-Intervall, bei 0,0125 das 97,5-%-Intervall) |
| H1L | **Pflichtbedingung zu H1 über Besetzungen:** dieselbe Nichtunterlegenheit über die 10 Besetzungsmittel | einseitiger t-Test von H0: Δ ≤ −10 über 10 Besetzungen (9 Freiheitsgrade) zur selben Holm-Stufe wie H1 |
| H2 | **Validierter Rückfall ohne ML:** `pai-040-noml` − `tag` > 0 | einseitiger t-Test von H0: Δ ≤ 0 über 50 Tische |

Korrektur für multiple Vergleiche: **Holm-Verfahren** über die freigaberelevante Familie H1, H2 bei familienweitem α = 0,025
(einseitig). Eine Hypothese gilt als belegt, wenn sie nach Holm abgelehnt wird. H1L ist keine eigene Hypothese der Familie, sondern
eine zusätzliche Bedingung für H1 (Schnitt-Vereinigungs-Prinzip: die Forderung beider Tests erhöht den Fehler 1. Art nicht).
Für H2 wird das Intervall über Besetzungen berichtet (kein eigenes Kriterium).

**Sekundär (nicht in der Familie, unkorrigiert, keine Entscheidung):** H3 Verbesserung gegenüber 0.3.0, `pai-040` − `pai-030` > 0
(einseitiger t-Test). H3 wurde bewusst nicht in die Familie aufgenommen, damit die Trennschärfe von H1 nicht sinkt; das Ergebnis wird
mit unkorrigiertem p-Wert berichtet.

**Begründung der Nichtunterlegenheitsgrenze (10 BB/100):** rund 10 % des Vorsprungs von 0.2.0 vor dem Referenz-Bot in `test3`/`test4`
(86–104 BB/100), deutlich kleiner als jede in den Ablationen gefundene schädliche Einzelkomponente (Re-Raise-Modell −53, exakte
Gleichstände −26) und mit 100 Tischen mit ausreichender Trennschärfe prüfbar (≈ 80–89 % bei gleichwertiger Strategie, siehe oben). Fehlende Signifikanz eines Unterschieds gilt ausdrücklich
**nicht** als Nachweis der Gleichwertigkeit – maßgeblich ist allein H1.

**Harte Kriterien (alle Varianten):** H0a keine ungültige Entscheidung, kein unzulässiger Aktionsversuch, kein Chip-Fehler;
H0b Entscheidungszeit 95-%-Quantil ≤ 2.000 ms (für jede PAI-Variante gemessen).

**Freigabeempfehlung** (zusätzlich zu den übrigen Bedingungen des Auftrags) nur, wenn H0a, H0b, H1, H1L und H2 erfüllt sind.

## Beschreibend (ohne Korrektur, ohne Entscheidung)

BB/100 und 95-%-Intervalle aller Varianten; alle Paarvergleiche gegen `tag`, `pai-010`, `pai-020`; `pai-040-noml` − `pai-020`
und − `pai-030`; Fold-Kalibrierung („alle folden“ vorhergesagt gegen beobachtet, Brier, ECE mit 10 Klassen); Re-Raise-Anteil;
River-Fehlerrate Call/Fold; Rechenzeit (Median, 95 %); strategische Robustheit: Ergebnis je Besetzung, Anzahl positiver Besetzungen,
schlechteste Besetzung, schlechtester Tisch.

## Umgang mit unterbrochenen Läufen

Jede Variante läuft in festen **Tischblöcken** zu je 10 Tischen (`tools/strategy-eval-03.js … --von N`, eigener Prozess und eigene
Ergebnisdatei je Block). Jeder Tisch hat einen eigenen Seed, einen neu erzeugten Helden und eigene ML-Profile; das Ergebnis eines Tisches
hängt nicht von anderen Tischen ab (Hand für Hand geprüft: Test V4-R1 und Vergleich für `pai-010`, `pai-020`, `pai-030`, `tag` und
ML-/Nicht-ML-Varianten). Ein unterbrochener Block wird **vollständig** mit denselben Seeds neu gestartet (die Simulation ist
deterministisch; nachgewiesen mit `tools/repro-04.js`); Teilergebnisse eines Blocks werden nie ausgewertet, ihr Protokoll bleibt erhalten.
Die Blöcke einer Variante werden mit `tools/merge-chunks-04.js` zusammengeführt; das Werkzeug bricht ab, wenn Tische fehlen, sich
überschneiden oder Variante, Pool, Handzahl, Stichprobenzahl oder Engine-/Modellangaben zwischen Blöcken abweichen. Die Auswertung (`tools/strategy-compare-04.js`) bricht ab (Exit-Code 2, kein `ergebnis.json`), wenn eine der
vier Hauptvarianten fehlt, eine Variante nicht die oben festgelegte Tischzahl hat, Rohreihen nicht zur Tischzahl passen oder nicht
endliche Werte enthalten, oder Pool bzw. Besetzung eines Tisches zwischen Varianten abweichen. Fehlende Entscheidungszeiten lassen H0b
durchfallen.

## Übernahme neuer Modelle

Alle Modellentscheidungen fielen vorher auf `dev03`/`robstudy` (Entwicklung) und `val04` (Validierung). Nach dem Einfrieren wird nichts
mehr geändert; `test5` wird nicht zur Auswahl verwendet. Fällt H1 oder H2 durch, gibt es keine Freigabeempfehlung, und das Ergebnis wird
so berichtet; eine spätere Änderung benötigt eine neue, unberührte Testgruppe.

## Grenzen

Nur Programme des eigenen Simulators; Ergebnisse sagen nichts über Spiel gegen Menschen. Vereinfachtes Modell, keine GTO-Lösung.
