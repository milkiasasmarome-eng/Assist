# Gegnergedächtnis 0.4.0 – seltenes Muster „limpt Premium-Hände“: Teststärke, Fehlerraten, Erkennungszeit

Arbeitspaket 7 (Gegnergedächtnis weiter validieren). Werkzeug: `tools/memory-power-04.js`, Tests: `tests/unit/v04-memory.test.js`,
Ergebnisse: `tests/results/v04/memory/` (Rohdaten je Teil in `teile/`, exakte Rechnung `exakt.json`, Zusammenfassung `power-04.json`),
Diagramm: `docs/img/gedaechtnis-teststaerke-0.4.svg`. Alle Zahlen in den Abschnitten 4–6 stammen aus diesen Dateien (L-55).

## 1 Fragestellung

Das gezielte Muster `limpPremium` (Premium-Hand AA, KK, QQ, AKs, AKo im ungeöffneten Pot gelimpt bzw. gecheckt statt erhöht;
unauffällig bis π0 = 0,15) wurde in 0.3.0 eingeführt (S8a–S8e). Offen war:

1. Wie viele Beobachtungen (bekannte Premium-Fälle und Hände) braucht eine belastbare Erkennung je nach Stärke des Musters
   (Teststärke, Zeit bis zur Erkennung)?
2. Wie hoch sind die Fehlerraten 1. Art an der Nullgrenze π0 = 0,15 und bei Typen ohne Muster?
3. Wie wirkt die Auswahl aufgedeckter Hände (nur Gewinner, alle Showdowns, keine Showdowns)?
4. Was passiert, wenn das Muster mitten im Lauf beginnt oder endet, und nach langen Pausen (Relevanz-Sicht)?
5. Wie lässt sich „Muster nicht vorhanden (belastbar ausgeschlossen)“ von „noch nicht genügend Informationen“ unterscheiden,
   ohne die bestehenden Schlussfolgerungen (Strategie-Engine) zu verändern?

## 2 Methode

### 2.1 Bestehendes Verfahren (unverändert)

Je Spieler und Muster: Gelegenheiten = erste freiwillige Preflop-Aktion mit Raise-Recht im ungeöffneten Pot; bekannte Fälle =
Gelegenheiten mit aufgedeckter Premium-Hand; unbekannte Karten zählen nie als Beleg. Wegen der Auswahl am Showdown (passive
Linien werden häufiger aufgedeckt, Verhältnis ρ) wird auf der Skala der aufgedeckten Fälle gegen π0′ = π0ρmax/(π0ρmax + 1 − π0)
= 0,3139 geprüft (ρmax = 2,5923 aus `tools/selection-calibration.js`). Stufen: Hypothese, sobald der E-Wert der Formationsfälle
≥ 10; belastbar, sobald der E-Wert NUR der späteren Fälle ≥ K/α = 40 (K = 2 Muster, α = 0,05 je Spieler); danach Überwachung
(„verändert“). Nur belastbare Schlussfolgerungen gehen an die Strategie (`conclusions()`).

### 2.2 Neue, rein berichtende Angabe: „ausgeschlossen“ oder „unzureichende Daten“

`src/patterns/targeted.js` ergänzt je Muster `evidence` (im Bericht) und `evidenceState(id)`:

| Angabe | Bedingung |
|---|---|
| vorhanden | Status „belastbar“ |
| ausgeschlossen | sonst, wenn der Ausschluss-E-Wert ≥ K/α = 40 |
| verändert | sonst, wenn Status „verändert“ |
| unzureichende Daten | sonst (auch: keine aufgedeckten Fälle) |

- **Relevanzgrenze** = π0 des Musters (0,15) – dieselbe Grenze, die „unauffällig“ definiert; vorab festgelegt, nicht aus Daten.
- **Auswahl am Showdown:** Für eine *obere* Grenze der wahren Rate ist ein *kleines* ρ ungünstig. ρmin = min(1, kleinste untere
  97,5-%-Grenze der 24 Kalibrierkonfigurationen), abgerundet: limpPremium 1 (beobachtet ≥ 1,1115), flatPremium 0,85. Geprüft wird
  gegen π0″ = π0ρmin/(π0ρmin + 1 − π0) = 0,15 (limpPremium).
- **Test:** E-Wert als Spiegelung der bestehenden Mischung (Gleichverteilung auf [0, π0″)) für H0: p ≥ π0″ gegen p < π0″ auf
  **allen** bekannten Premium-Fällen seit Beginn; gültig bei Prüfung nach jeder Hand (Ville): P(jemals fälschlich
  „ausgeschlossen“) ≤ 1/40 je Muster, ≤ 5 % je Spieler. Nicht haftend: passive Fälle heben den Ausschluss wieder auf.
- **Obere Grenze:** zeitgleichmäßig gültige Konfidenzfolge u = inf{q : E_q ≥ 40}, mit ρmin auf die wahre Rate umgerechnet;
  „ausgeschlossen“ ⇔ korrigierte Grenze < π0 (Test V4-M3; E_q ist in q monoton, 2,9 Mio. Gitterpunkte geprüft).
- **Nicht verändert:** Status, E-Werte, Schwellen, Zeitpunkte, `conclusions()` und alle bisherigen Berichtsfelder. Nachweis:
  eingefrorene Kopie 0.3.0 (`tests/fixtures/targeted-0.3.0.js`, bis auf Importpfade SHA-256-identisch mit dem Original),
  Fingerabdrücke vor der Änderung erzeugt (`tests/fixtures/targeted-golden-0.3.0.json`), Vergleich nach jeder Hand (V4-M1b) und in
  jedem Lauf der Studie (Kriterium P1).

### 2.3 Aufdeckregeln

Je Lauf eine Simulation mit allen Showdown-Karten; daraus drei Sichten (das Spiel ist identisch, weil der Simulator die
Aufdeckentscheidung erst nach der Abrechnung trifft):

| Regel | Bedeutung |
|---|---|
| gewinner | Verlierer am Showdown decken nicht auf; Gewinner und All-in-Beteiligte schon (= `muckLoser: true`, Standard von S8; kalibriert) |
| alle | alle Showdown-Hände werden aufgedeckt (nicht kalibriert: ρ wird gemessen) |
| keine | keine Karte wird aufgedeckt |

Die Ableitung „gewinner“ ist mit `generate({muckLoser: true})` Hand für Hand identisch (Test V4-M6).

### 2.4 Studienaufbau

Zieltyp im Raster: `tag` mit eingebautem Muster `limpStrong` für **alle fünf** Premium-Klassen (Grundstrategie limpt Premium-Hände
nie ⇒ wahre Rate = Effekt; gemessen per Oracle, nur zur Messung). Tisch wie S8a/S8b (tag, tag, lag, fish, nit). Jeder Lauf
20.000 Hände; Prüfpunkte 1.000/3.000/6.000/12.000/20.000 (geschachtelt: dieselben Läufe für alle Handzahlen, jede Zelle für sich
ein gültiger Anteil mit Wilson-Intervall).

| Teil | Inhalt | Läufe |
|---|---|---|
| raster-0.15 … raster-0.85 | Effekt 0,15/0,3/0,5/0,7/0,85 × 40 Seeds (`v4pw-<Effekt>-<i>`) | 200 |
| grenze | tag, nit, lag mit Effekt 0,15 (Nullgrenze), neue Tischbesetzung wie S8c, 14 Seeds je Typ (`v4gr-*`) | 42 |
| null | tag, nit, lag, fish, calling, maniac ohne Muster, neue Tischbesetzung, 10 Seeds je Typ (`v4nu-*`) | 60 |
| beginn-0.85, beginn-0.5 | tag ohne Muster, ab Hand 10.000 Muster 0,85 bzw. 0,5, 16 Seeds (`v4on-*`) | 32 |
| ende | tag mit Muster 0,85 bis Hand 8.000, danach ohne; zusätzlich dieselben Hände mit 365 Tagen Pause nach Hand 8.000 (`v4off-*`) | 16 |

**Seed-Zahl und Rechenzeit:** Ein Probelauf (Seeds `v4probe-*`, nicht ausgewertet) ergab ≈ 0,38 ms CPU je Hand (Simulation,
drei Aufdeckregeln mit Tracker 0.4.0 und Kopie 0.3.0, Vergleich nach jeder Hand). 350 Läufe × 20.000 Hände ≈ 44 CPU-Minuten
(Vorgabe ≲ 45). Vorrang hat das Raster (40 Seeds je Zelle: Wilson-Halbbreite ≤ 0,15 bei 50 %); Grenz- und Nulltypen ergänzen die
exakte Rechnung, die Fehlerraten ohne Simulationsfehler liefert. Jeder Teil läuft als eigener Prozess mit eigener Datei (L-37).

### 2.5 Exakte Rechnung

Bekannte Premium-Fälle als unabhängige Bernoulli-Versuche mit Anteil s (Skala der aufgedeckten Fälle). Dynamische Programmierung
über (Stufe, k, n) mit den Schwellen des Trackers liefert exakt P(belastbar nach m Fällen), P(jemals ausgeschlossen) und
P(ausgeschlossen bei m). Geprüft gegen vollständige Aufzählung aller 2¹² Folgen mit dem echten Tracker (V4-M5, Abweichung < 1e-12).
Umrechnung auf die wahre Rate: s = pρ/(pρ + 1 − p) für ρ = 1, ρ̂ = 1,6052, ρmax = 2,5923 und das gemessene ρ.

## 3 Vorab festgelegte Kriterien

Festgelegt am 27.11.2026 **vor** dem ersten Hauptlauf der Studie; Wortlaut identisch mit `CRITERIA_04` im Werkzeug. Bekannt waren
zu diesem Zeitpunkt nur die exakte Rechnung (reine Mathematik, `exakt.json`) und der Probelauf. Die Kriterien werden nach dem Lauf
nicht geändert (L-18); Fehler im Auswertecode werden mit Datum und Grund dokumentiert.

| Nr. | Kriterium (bewertet) |
|---|---|
| P1 | Unverändertes Verhalten: In allen Läufen der Studie (alle Teile, alle Aufdeckregeln) stimmen nach jeder Hand Status, ln E von Formation, Bestätigung und Überwachung, Zeitpunkte, Zähler und `conclusions()` sowie an jedem Prüfpunkt die vollständige Sicht 0.3.0 (Zustandsfelder, `conclusions()`, `report()` ohne `evidence`) mit der eingefrorenen Kopie 0.3.0 überein: 0 Abweichungen |
| P2 | Exakte Fehlergrenzen (dynamische Programmierung, Horizont 4.000 bekannte Fälle): P(belastbar) bei s = π0′ ≤ 1/400 (zwei Stufen), Bestätigungsstufe allein ≤ 1/40; P(jemals ausgeschlossen) bei s = π0″ ≤ 1/40 |
| P3 | Fehler 1. Art an der Nullgrenze (Regel „gewinner“): Läufe mit nomineller Rate 0,15 (Raster tag 0,15: 40 Läufe; Grenztypen tag/nit/lag mit 0,15: 42 Läufe) ⇒ falsche belastbare Schlüsse bis Hand 20.000 ≤ 1/82 |
| P4 | Nulltypen ohne Muster (tag, nit, lag, fish, calling, maniac × 10 Seeds, neue Tischbesetzung): falsche belastbare Schlüsse ≤ 1/60 je Aufdeckregel „gewinner“ und „alle“, 0 bei „keine“ |
| P5 | Falscher Ausschluss: Läufe mit nomineller Rate ≥ π0 = 0,15 (Raster 0,15–0,85: 200 Läufe; Grenztypen: 42 Läufe) ⇒ jemals „ausgeschlossen“ (bis Hand 20.000) in ≤ 2,5 % (≤ 6/242) je Aufdeckregel „gewinner“ und „alle“ |
| P6 | Keine Information ⇒ kein Ausschluss: Regel „keine“ ⇒ in allen Läufen an allen Prüfpunkten Status „beobachtet“ und Angabe „unzureichende Daten“ |
| P7 | Simulation und exakte Rechnung stimmen überein (Regel „gewinner“, Raster 5 Effekte × 5 Handzahlen): vorhergesagte Teststärke (exakte Rechnung mit der Fallzahl jedes Laufs und dem gepoolten Anteil s der Zelle) liegt in ≥ 22 von 25 Zellen im Wilson-95-%-Intervall der beobachteten Rate |

Beschreibend (vorab benannt, ohne Schwelle): **B1** Teststärke je Effekt × Handzahl × Aufdeckregel mit Wilson-Intervall;
**B2** benötigte bekannte Fälle (exakt) und Hände für 50/80/90/95 % Teststärke; **B3** Zeit bis zur belastbaren Erkennung (Median,
Quartile, verteilungsfreies 95-%-Intervall des Medians aus Ordnungsstatistiken, nicht erkannte Läufe als zensiert = ∞);
**B4** gemessenes ρ und λ (bekannte Fälle je 1.000 Hände) je Aufdeckregel, Vergleich mit ρmax und ρmin; **B5** Trennschärfe des
Ausschlusses bei Nulltypen; **B6** Muster beginnt bei Hand 10.000: Verzögerung bis „belastbar“, veraltete Ausschlüsse;
**B7** Muster endet bei Hand 8.000: Zeit bis „verändert“, Dauer veralteter Schlussfolgerungen; **B8** 365 Tage Pause nach Hand
8.000: Invarianz der gezielten Muster, Relevanz-Sicht (Gewicht älterer Beobachtungen für openLimp, PFR, VPIP).

A-priori-Teststärke aus der exakten Rechnung (vor dem Lauf bekannt, `exakt.json`): bei ρ̂ braucht p = 0,5 ⇒ 54 bekannte Fälle
für 80 %, p = 0,3 ⇒ 646 Fälle; p = 0,85 ⇒ 13 Fälle. Ausschluss bei s = 0 ⇒ genau 33 Fälle ohne Limp.

## 4 Ergebnisse

*Folgen nach dem Lauf.*
