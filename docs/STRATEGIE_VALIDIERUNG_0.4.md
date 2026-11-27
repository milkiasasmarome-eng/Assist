# Strategische Abschlussvalidierung 0.4.0 – vorab festgelegte Kriterien (Präregistrierung)

Festgelegt am 28.11.2026 **vor** dem ersten Lauf auf der abschließenden Testgruppe `test5` und nach dem Einfrieren aller Varianten
(Commit EINGEFROREN_COMMIT). Werkzeuge: `tools/strategy-eval-03.js` (eine Variante je Prozess), `tools/strategy-compare-04.js`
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

VARIANTEN_TABELLE

## Umfang und unabhängige Beobachtungen

- **Hauptvergleiche:** 50 Tische × 2.000 Hände = **100.000 Hände je Variante**; Tisch t: Seed `test5-t`, Besetzung t mod 10 (je Besetzung
  5 Tische). Duplicate-Seeds: gleiche Karten und gleiche Zufallsströme der Gegner für alle Varianten.
- **Beschreibende Varianten:** 20 Tische × 2.000 Hände = 40.000 Hände (Tische 0–19, je Besetzung 2 Tische).
- Viele Hände ergeben nicht viele unabhängige Beobachtungen: Hände eines Tisches hängen über Stacks, Lernen und Strategiewechsel
  zusammen. **Analyseeinheit ist der Tisch** (50 unabhängige Seeds); zusätzlich wird über die 10 Besetzungen ausgewertet (9 Freiheitsgrade),
  weil sich je 5 Tische eine Gegnerbesetzung teilen.

## Statistische Testplanung

Streuung gepaarter Tischdifferenzen aus den Entwicklungsläufen 0.4.0 (`dev03`, 2.000 Hände je Tisch): SD 22–61 BB/100 je nach
Nähe der Varianten (nahe Varianten ≈ 22–30). Mit 50 Tischen (t, 49 Freiheitsgrade) ergibt sich eine halbe Intervallbreite von
≈ 6–13 BB/100. Trennschärfe der Nichtunterlegenheit (Grenze −10, einseitig α = 0,025; bei sehr deutlichem H2 entspricht Holm für H1
α = 0,025, sonst 0,0125): wahrer Unterschied 0 und SD 22 ⇒ ≈ 89 % (α = 0,0125: ≈ 80 %); SD 30 ⇒ ≈ 66 % (≈ 54 %); wahrer
Unterschied −4 und SD 22 ⇒ ≈ 47 %. Ist die Strategie von `pai-040` mit `pai-020` identisch, ist die Differenz je Tisch 0 und H1 sicher
belegt – das wird dann ausdrücklich so berichtet.

## Hypothesen und Entscheidungsregeln (konfirmatorisch)

| Nr. | Hypothese | Prüfung |
|---|---|---|
| H1 | **Nichtunterlegenheit gegenüber 0.2.0:** `pai-040` − `pai-020` > −10 BB/100 | einseitiger t-Test von H0: Δ ≤ −10 über 50 Tische; gleichwertig: untere Grenze des zweiseitigen 95-%-Intervalls > −10 |
| H2 | **Validierter Rückfall ohne ML:** `pai-040-noml` − `tag` > 0 | einseitiger t-Test von H0: Δ ≤ 0 über 50 Tische |

Korrektur für multiple Vergleiche: **Holm-Verfahren** über die freigaberelevante Familie H1, H2 bei familienweitem α = 0,025
(einseitig). Eine Hypothese gilt als belegt, wenn sie nach Holm abgelehnt wird; zusätzlich wird für jede Hypothese das Intervall über
die 10 Besetzungen berichtet (Bestätigung, kein eigenes Kriterium).

**Sekundär (nicht in der Familie, unkorrigiert, keine Entscheidung):** H3 Verbesserung gegenüber 0.3.0, `pai-040` − `pai-030` > 0
(einseitiger t-Test). H3 wurde bewusst nicht in die Familie aufgenommen, damit die Trennschärfe von H1 nicht sinkt; das Ergebnis wird
mit unkorrigiertem p-Wert berichtet.

**Begründung der Nichtunterlegenheitsgrenze (10 BB/100):** rund 10 % des Vorsprungs von 0.2.0 vor dem Referenz-Bot in `test3`/`test4`
(86–104 BB/100), deutlich kleiner als jede in den Ablationen gefundene schädliche Einzelkomponente (Re-Raise-Modell −53, exakte
Gleichstände −26) und mit 50 Tischen mit ausreichender Trennschärfe prüfbar. Fehlende Signifikanz eines Unterschieds gilt ausdrücklich
**nicht** als Nachweis der Gleichwertigkeit – maßgeblich ist allein H1.

**Harte Kriterien (alle Varianten):** H0a keine ungültige Entscheidung, kein unzulässiger Aktionsversuch, kein Chip-Fehler;
H0b Entscheidungszeit 95-%-Quantil ≤ 2.000 ms (für jede PAI-Variante gemessen).

**Freigabeempfehlung** (zusätzlich zu den übrigen Bedingungen des Auftrags) nur, wenn H0a, H0b, H1 und H2 erfüllt sind.

## Beschreibend (ohne Korrektur, ohne Entscheidung)

BB/100 und 95-%-Intervalle aller Varianten; alle Paarvergleiche gegen `tag`, `pai-010`, `pai-020`; `pai-040-noml` − `pai-020`
und − `pai-030`; Fold-Kalibrierung („alle folden“ vorhergesagt gegen beobachtet, Brier, ECE mit 10 Klassen); Re-Raise-Anteil;
River-Fehlerrate Call/Fold; Rechenzeit (Median, 95 %); strategische Robustheit: Ergebnis je Besetzung, Anzahl positiver Besetzungen,
schlechteste Besetzung, schlechtester Tisch.

## Umgang mit unterbrochenen Läufen

Jede Variante läuft in einem eigenen Prozess mit eigener Ergebnisdatei. Ein unterbrochener Lauf wird **vollständig** mit denselben Seeds
neu gestartet (die Simulation ist deterministisch; nachgewiesen mit `tools/repro-04.js`); Teilergebnisse werden nie ausgewertet, ihr
Protokoll bleibt erhalten. Die Auswertung bricht ab, wenn Rohreihen unterschiedlich lang sind oder Zeiten fehlen.

## Übernahme neuer Modelle

Alle Modellentscheidungen fielen vorher auf `dev03`/`robstudy` (Entwicklung) und `val04` (Validierung). Nach dem Einfrieren wird nichts
mehr geändert; `test5` wird nicht zur Auswahl verwendet. Fällt H1 oder H2 durch, gibt es keine Freigabeempfehlung, und das Ergebnis wird
so berichtet; eine spätere Änderung benötigt eine neue, unberührte Testgruppe.

## Grenzen

Nur Programme des eigenen Simulators; Ergebnisse sagen nichts über Spiel gegen Menschen. Vereinfachtes Modell, keine GTO-Lösung.
