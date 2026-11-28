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

### 4.0 Umfang

Ausgeführt **350 von 350** geplanten Läufen (T11), Kriterien und Plan unverändert seit der Präregistrierung (Textvergleich,
Prüfbericht D). Eine frühere Fassung dieses Berichts beruhte auf 138 Läufen und führte P3, P4, P5, P7 als offen; die Teildateien
wurden danach mit denselben Seeds und unverändertem Code ergänzt (`tests/results/v04/memory/teile/`, ohne Lücken und Dubletten).
Die 13 Gedächtnisszenarien der Definition 0.3.0 bestehen mit dem Stand 0.4.0 (Speicherformat 3) 13/13 (`tests/results/memory-scenarios.json`;
von Prüfer D unabhängig wiederholt).

### 4.1 Kriterien

| Nr. | Ergebnis |
|---|---|
| P1 | **bestanden** – 1.050 Vergleichsströme (350 Läufe × 3 Aufdeckregeln), nach jeder Hand und an jedem Prüfpunkt 0 Abweichungen zur Kopie 0.3.0; zusätzlich V4-M1b |
| P2 | **bestanden** – exakt: belastbar an der Grenze 0,00135 ≤ 0,0025; Bestätigungsstufe allein 0,01679 ≤ 0,025; Ausschluss an der Grenze 0,02124 ≤ 0,025 |
| P3 | **bestanden** – 0/82 falsche belastbare Schlüsse an der Grenze (Wilson bis 0,045) |
| P4 | **bestanden** – 0/60 je Aufdeckregel bei Nulltypen (Wilson bis 0,060) |
| P5 | **bestanden** – 0/242 jemals fälschlich „ausgeschlossen“ je Regel (Wilson bis 0,016) |
| P6 | **bestanden** – 1.814/1.814 Prüfpunkte bei „keine“: „beobachtet“ und „unzureichende Daten“ |
| P7 | **bestanden** – 25/25 Zellen: exakte Vorhersage im Wilson-Intervall |

### 4.2 Wichtigste Befunde

1. **Benötigte Beobachtungen (exakt, T5).** Mit dem Auswahlverhältnis ρ̂ = 1,6052 braucht eine belastbare Erkennung mit 80 %
   Teststärke 13 bekannte Premium-Fälle bei p = 0,85, 20 bei 0,7, 54 bei 0,5, 125 bei 0,4 und 646 bei 0,3; bei p = 0,2 und 0,15
   mehr als 800. Gemessen wurde ρ = 1,82–1,91 (Regel „gewinner“) bzw. 1,81–1,97 („alle“), also zwischen ρ̂ und ρmax.
2. **Umrechnung auf Hände.** Je 1.000 Hände fallen 157,7 Gelegenheiten, aber nur 5,36 bekannte Premium-Fälle an („gewinner“;
   „alle“ 7,18). Teststärke „gewinner“ (T2): p = 0,5 ⇒ 0,20 [0,10; 0,35] nach 3.000, 0,65 [0,50; 0,78] nach 6.000 und 40/40 nach
   12.000 Händen; p = 0,3 ⇒ 0,13 [0,05; 0,26] nach 20.000 Händen; p = 0,7 ⇒ 0,80 [0,65; 0,90] nach 3.000 Händen;
   p = 0,85 ⇒ 0,95 [0,83; 0,99] nach 3.000 Händen; p = 0,15 ⇒ 0/40. „Alle Showdowns“ erhöht die Teststärke nur mäßig
   (p = 0,5 nach 6.000: 0,80 [0,65; 0,90]).
3. **Zeit bis „belastbar“ (T3).** Median p = 0,5: 4.799 Hände (95-%-KI 4.427 bis 6.473) bzw. 26 bekannte Fälle; p = 0,7:
   2.006 Hände bzw. 13 Fälle; p = 0,85: 1.377 Hände bzw. 11 Fälle. Bei p = 0,3 wird der Median in 20.000 Händen nicht erreicht.
4. **Simulation = exakte Rechnung.** In allen 25 Zellen liegt die Vorhersage im Wilson-Intervall (P7 bestanden). Die Annahme unabhängiger Fälle mit konstantem Anteil s ist für stationäre Gegner damit gut gestützt; die
   Teststärke für andere Effekte und Fallzahlen lässt sich aus T5 und λ ablesen.
5. **Fehler 1. Art.** Exakt an der verschobenen Grenze 0,00135 (zweistufig) – deutlich unter α/K = 0,025, weil Formation und
   Bestätigung beide bestehen müssen. In der Simulation keine falsche Schlussfolgerung (0/82 an der Grenze, 0/60 Nulltypen je Regel).
6. **Aufdeckregeln.** Ohne Showdowns gibt es keine Belege: nie „belastbar“, nie „ausgeschlossen“ (P6). Die Kalibrierung ρmax
   (nur „gewinner“ und „halb“ kalibriert) wird auch bei „alle Showdowns“ eingehalten (gemessen ≤ 1,97 < 2,59).
7. **Muster beginnt mitten im Lauf (T8, p = 0,5 ab Hand 10.000).** Vor dem Beginn standen 11/16 („gewinner“) bzw. 16/16 („alle“)
   Spieler auf „ausgeschlossen“; dieser veraltete Ausschluss endet nach median 176 bzw. 130 Händen (die ersten passiven Fälle
   heben ihn auf). **Belastbar erkannt wurde das neue Muster in den folgenden 10.000 Händen in 0/16 bzw. 1/16 Läufen – gegenüber
   40/40 innerhalb von 10.000 Händen, wenn es von Beginn an besteht.** Ursache: Die Formationsstufe wertet alle Fälle seit der
   ersten Beobachtung; die nicht-passiven Fälle vor dem Beginn (median 36 bei „gewinner“, 48 bei „alle“) verdünnen den Anteil (gemessene wahre Rate vor/nach 0,000/0,505).
8. **Muster endet mitten im Lauf (T9, gemessen; Prüfbericht D, M-5).** Endet das Muster bei Hand 8.000 (vorher 16/16 belastbar),
   erreicht kein einziger Lauf bis Hand 20.000 den Status „verändert“ (0/16 bei „gewinner“ und „alle“); **alle 16 Spieler stehen
   bei Hand 20.000 weiter auf „vorhanden“**, und `conclusions()` gibt die veraltete Schlussfolgerung mindestens 12.000 Hände lang
   an die Strategie weiter. Ursache wie exakt vorhergesagt: Die Überwachung wertet alle Fälle seit der Schlussfolgerung (median 42
   bzw. 64 Überwachungsfälle vor dem Ende); bei 20 Fällen sind 82 Fälle ohne Limp nötig (≈ 15.300 Hände bei λ = 5,36), bei 50
   bereits 160 (≈ 29.900 Hände). **Offene Einschränkung von 0.4.0**; die Oberfläche zeigt Fälle seit der Schlussfolgerung und die
   Zeit seit dem letzten bestätigenden Fall an. Endet das Muster vor der Bestätigung, bleibt der Status dauerhaft „Hypothese“.
9. **Pausen.** Gezielte Muster sind zeitunabhängig: 365 Tage Pause ändern Status, E-Werte und Ausschluss nicht (V4-M7). Die
   Relevanz-Sicht der Kennzahlen (Vorwert 0,2 nach einem Jahr) wirkt auf gezielte Muster nicht. Gemessen (T10): mit und ohne
   365 Tage Pause identische Angaben in 16/16 Läufen; die Relevanz-Sicht von `openLimp` folgt dem Ende des Musters schneller
   (0,0073 gegen 0,0137 nach 200 Händen), die Lebenszeitwerte bleiben erhalten.

## 5 „Nicht vorhanden“ gegenüber „zu wenig Daten“

| Lage | Angabe | Belege (T6, T7, T8) |
|---|---|---|
| Spieler limpt Premium-Hände nie (tag, nit, lag, calling, maniac; wahre Rate 0,000) | „ausgeschlossen“ ab 33 bekannten Fällen ohne Limp (exakt) | 10/10 je Typ bis 20.000 Hände; Median 8.230–10.784 Hände („gewinner“), 5.419–7.663 („alle“) |
| fast nie (fish, wahre Rate 0,018) | „ausgeschlossen“ später (exakt bei s = 0,02: 80 % nach 62 Fällen) | 8/10 bzw. 7/10 bis 20.000 Hände; Median 10.455 bzw. 9.608 Hände |
| knapp unter der Relevanzgrenze (tag mit 0,15, wahre Rate 0,141) | „unzureichende Daten“ – richtig, weil weder belegt noch ausschließbar (exakt bei s = 0,15: jemals ausgeschlossen 0,0212 in 4.000 Fällen) | 0/6 ausgeschlossen, 0/6 belastbar |
| keine aufgedeckten Karten | „unzureichende Daten“, obere Grenze nicht angegeben | 1.814/1.814 Prüfpunkte |
| belastbar und zugleich ausgeschlossen (Widerspruch, Prüfbefund A9) | „widersprüchlich“ (rein berichtend) | in der Studie nicht aufgetreten |
| Muster beginnt nach langer Phase ohne Limps | kurz „ausgeschlossen“ (veraltet, median 130–176 Hände), danach „unzureichende Daten“ | T8 |

Die Angabe trennt damit, was sie trennen soll: Bei Spielern ohne Premium-Limps meldet sie im Median nach 8.230–10.784 Händen
(Regel „gewinner“) bzw. 5.419–7.663 Händen (Regel „alle“; je 10 Läufe, exakt mindestens 33 bekannte Fälle) „ausgeschlossen“, bei Spielern nahe der Grenze bleibt sie zu Recht bei „unzureichende Daten“. Exakt (`exakt.json`): bei einer
beobachteten Rate von 0,05 braucht der Ausschluss für 80 % 128 Fälle, bei 0,08 329, bei 0,10 736; ab ≈ 0,12 ist er praktisch
nicht erreichbar. Das ist beabsichtigt – „ausgeschlossen“ ist eine Aussage mit kontrolliertem Fehler (≤ 2,5 % je Muster), keine
Punktschätzung.

## 6 Grenzen

- Veraltete Schlussfolgerungen nach dem Ende eines Musters (T9: 0/16 „verändert“ in 12.000 Händen) – offene Einschränkung, siehe 4.2 Punkt 8.
- Alle Gegner sind Simulator-Typen; ρ (Auswahl am Showdown) gilt für deren Postflop-Logik. ρmin = 1 ist eine Annahme
  (auf Entwicklungsdaten beobachtet ≥ 1,11): Ein Gegner, dessen passive Premium-Linien seltener aufgedeckt werden als aggressive,
  könnte fälschlich „ausgeschlossen“ werden.
- Die exakte Rechnung setzt unabhängige Fälle mit konstantem Anteil voraus; sie gilt nicht für Wechsel (Abschnitt 4.2, Punkte 7–8).
- Der Ausschluss bezieht sich auf alle Fälle seit der ersten Beobachtung (wie die Formationsstufe). Er ist nicht haftend und
  wird durch neue passive Fälle schnell aufgehoben, kann aber nach einem Strategiewechsel kurz veraltet sein.
- Zeitmessungen dieser Sitzung liefen unter starker Last (L-45); die CPU-Angaben sind Prozess-CPU-Zeiten.

## 7 Empfehlungen

1. **Wechsel berücksichtigen (größter Befund):** Formations- und Überwachungsstufe sind bei Wechseln träge (0/16 Erkennungen nach
   Beginn bei Hand 10.000; „verändert“ erst nach 53–160 Fällen ohne Limp). Für 0.5 vorschlagen und vorab gegen Nullsimulationen
   prüfen: Neustart der Formation nach einem Bruchpunkt (Modul E, `detectChanges`) oder nach langen Pausen, bzw. ein
   E-Prozess mit Vergessen (z. B. gleitendes Fenster mit gültiger Fehlerkontrolle). Bis dahin: veraltete Schlussfolgerungen
   in der Oberfläche als solche kennzeichnen (Fälle seit der Schlussfolgerung, Zeit seit dem letzten bestätigenden Fall).
2. **Erwartungen an seltene Muster:** Unter p ≈ 0,4 ist das Muster in praxisnahen Handzahlen (≤ 20.000) kaum belastbar
   erkennbar (T5: ≥ 125 bekannte Fälle ≈ 23.000 Hände bei p = 0,4). Das ist eine Folge der strengen Fehlerkontrolle und der wenigen
   aufgedeckten Premium-Hände, kein Fehler. Die Anforderungen nicht senken; stattdessen „unzureichende Daten“ deutlich anzeigen.
3. **Zeit bis „verändert“** für 0.5 als präregistriertes Kriterium aufnehmen (T9 zeigt 0/16 in 12.000 Händen).
4. **Kalibrierung ρ für „alle Showdowns“** ergänzen (bisher nur „gewinner“/„halb“); gemessen ≤ 1,97, also derzeit unkritisch.

## 8 Reproduktion

```bash
node tools/memory-power-04.js --exakt                      # exakte Rechnung → exakt.json
node tools/memory-power-04.js --teil raster-0.5            # je Teil (Liste im Kopf des Werkzeugs), optional --bereich a-b
node tools/memory-power-04.js --zusammenfassen             # → power-04.json mit Kriterien P1–P7
node tools/memory-power-04.js --tabellen                   # → docs/GEDAECHTNIS_BERICHT_0.4.tabellen.md
python3 tools/memory-power-04-plot.py                      # → docs/img/gedaechtnis-teststaerke-0.4.svg
```

![Teststärkekurven](img/gedaechtnis-teststaerke-0.4.svg)

## Anhang: Tabellen (erzeugt, `docs/GEDAECHTNIS_BERICHT_0.4.tabellen.md`, 350 Läufe)

#### T1 Kriterien P1–P7

| Nr. | Ergebnis | bewertet |
|---|---|---|
| P1 | 1050 Vergleichsströme, 0 abweichende Hände, 0 abweichende Prüfpunkte | bestanden |
| P2 | belastbar an der Grenze 0,00135 (≤ 0,0025), Bestätigung allein 0,01679 (≤ 0,025), Ausschluss 0,02124 (≤ 0,025) | bestanden |
| P3 | falsche belastbare Schlüsse 0/82, Wilson 0,000–0,045 | bestanden |
| P4 | gewinner 0/60, alle 0/60, keine 0/60 | bestanden |
| P5 | jemals ausgeschlossen: gewinner 0/242 (Wilson bis 0,016), alle 0/242 (bis 0,016) | bestanden |
| P6 | 1814/1814 Prüfpunkte „beobachtet“ + „unzureichende Daten“ | bestanden |
| P7 | 25/25 Zellen: Vorhersage im Wilson-Intervall | bestanden |

#### T2-gewinner Teststärke „belastbar“ (Regel „gewinner“): Anteil der Läufe [Wilson-95-%-Intervall] (erkannt/Läufe); in Klammern exakte Vorhersage

| Effekt (gemessen) | ρ gemessen [95 %] | s beobachtet | 1.000 Hände | 3.000 Hände | 6.000 Hände | 12.000 Hände | 20.000 Hände |
|---|---|---|---|---|---|---|---|
| 0,15 (0,153) | 1,92 [1,80; 2,03] | 0,257 | 0,00 [0,00; 0,09] (0/40) · 0,00 | 0,00 [0,00; 0,09] (0/40) · 0,00 | 0,00 [0,00; 0,09] (0/40) · 0,00 | 0,00 [0,00; 0,09] (0/40) · 0,00 | 0,00 [0,00; 0,09] (0/40) · 0,00 |
| 0,30 (0,296) | 1,91 [1,82; 2,01] | 0,445 | 0,00 [0,00; 0,09] (0/40) · 0,00 | 0,00 [0,00; 0,09] (0/40) · 0,01 | 0,03 [0,00; 0,13] (1/40) · 0,02 | 0,05 [0,01; 0,17] (2/40) · 0,08 | 0,13 [0,05; 0,26] (5/40) · 0,18 |
| 0,50 (0,501) | 1,82 [1,73; 1,92] | 0,647 | 0,00 [0,00; 0,09] (0/40) · 0,01 | 0,20 [0,10; 0,35] (8/40) · 0,20 | 0,65 [0,50; 0,78] (26/40) · 0,63 | 1,00 [0,91; 1,00] (40/40) · 0,96 | 1,00 [0,91; 1,00] (40/40) · 1,00 |
| 0,70 (0,704) | 1,92 [1,80; 2,04] | 0,820 | 0,07 [0,03; 0,20] (3/40) · 0,08 | 0,80 [0,65; 0,90] (32/40) · 0,83 | 1,00 [0,91; 1,00] (40/40) · 1,00 | 1,00 [0,91; 1,00] (40/40) · 1,00 | 1,00 [0,91; 1,00] (40/40) · 1,00 |
| 0,85 (0,846) | 1,88 [1,73; 2,04] | 0,911 | 0,17 [0,09; 0,32] (7/40) · 0,17 | 0,95 [0,83; 0,99] (38/40) · 0,97 | 1,00 [0,91; 1,00] (40/40) · 1,00 | 1,00 [0,91; 1,00] (40/40) · 1,00 | 1,00 [0,91; 1,00] (40/40) · 1,00 |

Mittlere Zahl bekannter Premium-Fälle: p = 0,15: 4,5 / 13,4 / 27,0 / 53,8 / 88,0; p = 0,30: 5,0 / 14,4 / 29,5 / 59,2 / 100,3; p = 0,50: 5,5 / 16,9 / 34,0 / 67,8 / 114,7; p = 0,70: 6,8 / 19,9 / 39,5 / 77,3 / 129,8; p = 0,85: 6,8 / 20,1 / 43,0 / 83,9 / 137,5 (je Prüfpunkt).

#### T3-gewinner Zeit bis „belastbar“ (Regel „gewinner“): Median (Quartile; 95-%-KI des Medians), nicht erkannt = zensiert

| Effekt | Hände | bekannte Fälle | Hypothese nach Händen |
|---|---|---|---|
| 0,15 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 40) | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 40) | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 40) |
| 0,30 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 40) | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 40) | 14.425 (Q1 3.918, Q3 n. e.; KI 9.013 bis n. e.; n = 40) |
| 0,50 | 4.799 (Q1 3.500, Q3 6.828; KI 4.427 bis 6.473; n = 40) | 26 (Q1 22, Q3 38; KI 23 bis 34; n = 40) | 1.324 (Q1 650, Q3 2.685; KI 864 bis 2.149; n = 40) |
| 0,70 | 2.006 (Q1 1.491, Q3 2.557; KI 1.609 bis 2.273; n = 40) | 13 (Q1 11, Q3 16; KI 11 bis 15; n = 40) | 569 (Q1 405, Q3 936; KI 497 bis 756; n = 40) |
| 0,85 | 1.377 (Q1 1.109, Q3 1.741; KI 1.170 bis 1.599; n = 40) | 11 (Q1 8, Q3 11; KI 8 bis 11; n = 40) | 451 (Q1 298, Q3 625; KI 335 bis 581; n = 40) |

#### T2-alle Teststärke „belastbar“ (Regel „alle“): Anteil der Läufe [Wilson-95-%-Intervall] (erkannt/Läufe); in Klammern exakte Vorhersage

| Effekt (gemessen) | ρ gemessen [95 %] | s beobachtet | 1.000 Hände | 3.000 Hände | 6.000 Hände | 12.000 Hände | 20.000 Hände |
|---|---|---|---|---|---|---|---|
| 0,15 (0,153) | 1,94 [1,85; 2,03] | 0,259 | 0,00 [0,00; 0,09] (0/40) · 0,00 | 0,00 [0,00; 0,09] (0/40) · 0,00 | 0,00 [0,00; 0,09] (0/40) · 0,00 | 0,00 [0,00; 0,09] (0/40) · 0,00 | 0,00 [0,00; 0,09] (0/40) · 0,00 |
| 0,30 (0,296) | 1,92 [1,84; 2,00] | 0,446 | 0,00 [0,00; 0,09] (0/40) · 0,00 | 0,00 [0,00; 0,09] (0/40) · 0,01 | 0,05 [0,01; 0,17] (2/40) · 0,04 | 0,15 [0,07; 0,29] (6/40) · 0,13 | 0,25 [0,14; 0,40] (10/40) · 0,30 |
| 0,50 (0,501) | 1,81 [1,74; 1,89] | 0,645 | 0,03 [0,00; 0,13] (1/40) · 0,02 | 0,28 [0,16; 0,43] (11/40) · 0,34 | 0,80 [0,65; 0,90] (32/40) · 0,80 | 1,00 [0,91; 1,00] (40/40) · 0,99 | 1,00 [0,91; 1,00] (40/40) · 1,00 |
| 0,70 (0,704) | 1,87 [1,78; 1,97] | 0,817 | 0,38 [0,24; 0,53] (15/40) · 0,25 | 0,97 [0,87; 1,00] (39/40) · 0,95 | 1,00 [0,91; 1,00] (40/40) · 1,00 | 1,00 [0,91; 1,00] (40/40) · 1,00 | 1,00 [0,91; 1,00] (40/40) · 1,00 |
| 0,85 (0,846) | 1,85 [1,74; 1,98] | 0,910 | 0,30 [0,18; 0,45] (12/40) · 0,37 | 1,00 [0,91; 1,00] (40/40) · 1,00 | 1,00 [0,91; 1,00] (40/40) · 1,00 | 1,00 [0,91; 1,00] (40/40) · 1,00 | 1,00 [0,91; 1,00] (40/40) · 1,00 |

Mittlere Zahl bekannter Premium-Fälle: p = 0,15: 5,8 / 17,5 / 35,5 / 72,0 / 117,3; p = 0,30: 6,4 / 19,4 / 39,9 / 79,4 / 134,8; p = 0,50: 7,5 / 22,1 / 44,4 / 89,1 / 151,9; p = 0,70: 9,3 / 27,3 / 53,8 / 104,5 / 175,3; p = 0,85: 8,6 / 25,6 / 55,2 / 109,9 / 181,7 (je Prüfpunkt).

#### T3-alle Zeit bis „belastbar“ (Regel „alle“): Median (Quartile; 95-%-KI des Medians), nicht erkannt = zensiert

| Effekt | Hände | bekannte Fälle | Hypothese nach Händen |
|---|---|---|---|
| 0,15 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 40) | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 40) | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 40) |
| 0,30 | n. e. (Q1 19.728, Q3 n. e.; KI n. e. bis n. e.; n = 40) | n. e. (Q1 132, Q3 n. e.; KI n. e. bis n. e.; n = 40) | 8.947 (Q1 2.959, Q3 18.198; KI 5.236 bis 15.594; n = 40) |
| 0,50 | 4.158 (Q1 2.624, Q3 5.514; KI 3.551 bis 4.971; n = 40) | 32 (Q1 19, Q3 42; KI 24 bis 40; n = 40) | 1.064 (Q1 475, Q3 2.600; KI 796 bis 2.108; n = 40) |
| 0,70 | 1.552 (Q1 804, Q3 1.911; KI 920 bis 1.835; n = 40) | 13 (Q1 11, Q3 17; KI 11 bis 16; n = 40) | 439 (Q1 215, Q3 799; KI 282 bis 684; n = 40) |
| 0,85 | 1.121 (Q1 929, Q3 1.352; KI 1.050 bis 1.289; n = 40) | 11 (Q1 8, Q3 13; KI 8 bis 11; n = 40) | 408 (Q1 250, Q3 492; KI 316 bis 457; n = 40) |

#### T4 Bekannte Premium-Fälle je 1.000 Hände (λ, Raster) und Gelegenheiten

| Regel | λ |
|---|---|
| gewinner | 5,70 |
| alle | 7,61 |
| keine | 0,00 |

Gelegenheiten „limpPremium“ (alle Klassen) je 1.000 Hände: 157,4.

#### T5 Exakt benötigte bekannte Fälle für 50/80/90/95 % Teststärke „belastbar“ (exakt.json)

| wahre Rate p | ρ = 1 | ρ̂ = 1,6052 | ρmax = 2,5923 |
|---|---|---|---|
| 0,15 | s = 0,150: > 800 / > 800 / > 800 / > 800 | s = 0,221: > 800 / > 800 / > 800 / > 800 | s = 0,314: > 800 / > 800 / > 800 / > 800 |
| 0,20 | s = 0,200: > 800 / > 800 / > 800 / > 800 | s = 0,286: > 800 / > 800 / > 800 / > 800 | s = 0,393: 590 / > 800 / > 800 / > 800 |
| 0,30 | s = 0,300: > 800 / > 800 / > 800 / > 800 | s = 0,408: 411 / 646 / 786 / > 800 | s = 0,526: 71 / 114 / 139 / 163 |
| 0,40 | s = 0,400: 493 / 773 / > 800 / > 800 | s = 0,517: 79 / 125 / 153 / 179 | s = 0,633: 30 / 48 / 59 / 68 |
| 0,50 | s = 0,500: 94 / 150 / 184 / 215 | s = 0,616: 34 / 54 / 66 / 77 | s = 0,722: 19 / 28 / 34 / 40 |
| 0,60 | s = 0,600: 38 / 61 / 74 / 87 | s = 0,707: 20 / 30 / 38 / 44 | s = 0,795: 15 / 20 / 24 / 27 |
| 0,70 | s = 0,700: 21 / 32 / 38 / 45 | s = 0,789: 15 / 20 / 24 / 28 | s = 0,858: 11 / 16 / 18 / 20 |
| 0,85 | s = 0,850: 11 / 16 / 18 / 21 | s = 0,901: 11 / 13 / 15 / 17 | s = 0,936: 8 / 11 / 13 / 14 |

#### T6 Grenztypen (nominelle Rate 0,15)

| Regel | Typ | wahre Rate | ρ gemessen | s beob. | falsch belastbar | Hypothese | jemals ausgeschlossen | ausgeschlossen bei 6.000 / 12.000 / 20.000 | Zeit bis Ausschluss (Hände) | bek. Fälle bei 20.000 |
|---|---|---|---|---|---|---|---|---|---|---|
| gewinner | tag | 0,143 | 1,83 | 0,234 | 0/14 | 0/14 | 0/14 | 0/14 / 0/14 / 0/14 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 14) | 72,4 |
| gewinner | nit | 0,151 | 1,72 | 0,234 | 0/14 | 0/14 | 0/14 | 0/14 / 0/14 / 0/14 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 14) | 73,7 |
| gewinner | lag | 0,150 | 1,86 | 0,248 | 0/14 | 0/14 | 0/14 | 0/14 / 0/14 / 0/14 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 14) | 75,8 |
| alle | tag | 0,143 | 1,90 | 0,241 | 0/14 | 0/14 | 0/14 | 0/14 / 0/14 / 0/14 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 14) | 94,7 |
| alle | nit | 0,151 | 1,72 | 0,234 | 0/14 | 0/14 | 0/14 | 0/14 / 0/14 / 0/14 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 14) | 93,3 |
| alle | lag | 0,150 | 1,80 | 0,241 | 0/14 | 0/14 | 0/14 | 0/14 / 0/14 / 0/14 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 14) | 97,6 |
| keine | tag | 0,143 | – | – | 0/14 | 0/14 | 0/14 | 0/14 / 0/14 / 0/14 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 14) | 0,0 |
| keine | nit | 0,151 | – | – | 0/14 | 0/14 | 0/14 | 0/14 / 0/14 / 0/14 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 14) | 0,0 |
| keine | lag | 0,150 | – | – | 0/14 | 0/14 | 0/14 | 0/14 / 0/14 / 0/14 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 14) | 0,0 |

#### T7 Nulltypen ohne Muster

| Regel | Typ | wahre Rate | ρ gemessen | s beob. | falsch belastbar | Hypothese | jemals ausgeschlossen | ausgeschlossen bei 6.000 / 12.000 / 20.000 | Zeit bis Ausschluss (Hände) | bek. Fälle bei 20.000 |
|---|---|---|---|---|---|---|---|---|---|---|
| gewinner | tag | 0,000 | – | 0,000 | 0/10 | 0/10 | 10/10 | 0/10 / 9/10 / 10/10 | 9.556 (Q1 9.257, Q3 10.346; KI 7.728 bis 10.532; n = 10) | 70,4 |
| gewinner | nit | 0,000 | – | 0,000 | 0/10 | 0/10 | 10/10 | 0/10 / 10/10 / 10/10 | 9.287 (Q1 8.590, Q3 10.342; KI 7.590 bis 11.581; n = 10) | 65,0 |
| gewinner | lag | 0,000 | – | 0,000 | 0/10 | 0/10 | 10/10 | 1/10 / 8/10 / 10/10 | 9.322 (Q1 8.668, Q3 10.742; KI 6.841 bis 12.107; n = 10) | 69,0 |
| gewinner | fish | 0,018 | 1,77 | 0,032 | 0/10 | 0/10 | 8/10 | 0/10 / 2/10 / 8/10 | 10.455 (Q1 9.468, Q3 14.311; KI 8.448 bis n. e.; n = 10) | 76,1 |
| gewinner | calling | 0,000 | – | 0,000 | 0/10 | 0/10 | 10/10 | 1/10 / 9/10 / 10/10 | 8.230 (Q1 6.971, Q3 9.630; KI 6.794 bis 10.879; n = 10) | 79,4 |
| gewinner | maniac | 0,000 | – | 0,000 | 0/10 | 0/10 | 10/10 | 0/10 / 7/10 / 10/10 | 10.784 (Q1 8.450, Q3 12.654; KI 7.657 bis 12.764; n = 10) | 61,5 |
| alle | tag | 0,000 | – | 0,000 | 0/10 | 0/10 | 10/10 | 3/10 / 10/10 / 10/10 | 6.579 (Q1 5.834, Q3 7.750; KI 5.712 bis 8.790; n = 10) | 91,8 |
| alle | nit | 0,000 | – | 0,000 | 0/10 | 0/10 | 10/10 | 2/10 / 10/10 / 10/10 | 6.887 (Q1 6.154, Q3 8.052; KI 5.944 bis 8.304; n = 10) | 84,4 |
| alle | lag | 0,000 | – | 0,000 | 0/10 | 0/10 | 10/10 | 2/10 / 10/10 / 10/10 | 7.469 (Q1 6.581, Q3 8.768; KI 5.832 bis 9.172; n = 10) | 88,7 |
| alle | fish | 0,018 | 2,01 | 0,036 | 0/10 | 0/10 | 8/10 | 0/10 / 4/10 / 7/10 | 9.608 (Q1 9.141, Q3 16.502; KI 8.122 bis n. e.; n = 10) | 103,6 |
| alle | calling | 0,000 | – | 0,000 | 0/10 | 0/10 | 10/10 | 7/10 / 10/10 / 10/10 | 5.419 (Q1 5.183, Q3 7.871; KI 4.460 bis 7.916; n = 10) | 111,9 |
| alle | maniac | 0,000 | – | 0,000 | 0/10 | 0/10 | 10/10 | 1/10 / 10/10 / 10/10 | 7.663 (Q1 6.835, Q3 9.061; KI 6.128 bis 9.759; n = 10) | 83,1 |
| keine | tag | 0,000 | – | – | 0/10 | 0/10 | 0/10 | 0/10 / 0/10 / 0/10 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 10) | 0,0 |
| keine | nit | 0,000 | – | – | 0/10 | 0/10 | 0/10 | 0/10 / 0/10 / 0/10 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 10) | 0,0 |
| keine | lag | 0,000 | – | – | 0/10 | 0/10 | 0/10 | 0/10 / 0/10 / 0/10 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 10) | 0,0 |
| keine | fish | 0,018 | – | – | 0/10 | 0/10 | 0/10 | 0/10 / 0/10 / 0/10 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 10) | 0,0 |
| keine | calling | 0,000 | – | – | 0/10 | 0/10 | 0/10 | 0/10 / 0/10 / 0/10 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 10) | 0,0 |
| keine | maniac | 0,000 | – | – | 0/10 | 0/10 | 0/10 | 0/10 / 0/10 / 0/10 | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 10) | 0,0 |

#### T8 Muster beginnt bei Hand 10.000

| Effekt | Regel | wahre Rate vor / nach | Angabe bei Beginn | veraltete Ausschlüsse: Dauer (Hände) | erkannt nach 2.000 / 10.000 Händen | Verzögerung bis „belastbar“ (Hände nach Beginn) | Vergleich: von Beginn an, erkannt bis 10.000 |
|---|---|---|---|---|---|---|---|
| 0.85 | gewinner | 0,000 / 0,843 | ausgeschlossen 14, unzureichende Daten 2 | 104 (Q1 56, Q3 215; KI 33 bis 318; n = 14) | 0,00 [0,00; 0,19] (0/16) · 1,00 [0,81; 1,00] (16/16) | 6.511 (Q1 6.147, Q3 7.741; KI 6.147 bis 8.439; n = 16) | 1,00 [0,91; 1,00] (40/40) |
| 0.85 | alle | 0,000 / 0,843 | ausgeschlossen 16 | 212 (Q1 85, Q3 255; KI 85 bis 256; n = 16) | 0,00 [0,00; 0,19] (0/16) · 1,00 [0,81; 1,00] (16/16) | 6.197 (Q1 5.641, Q3 6.575; KI 5.641 bis 6.814; n = 16) | 1,00 [0,91; 1,00] (40/40) |
| 0.5 | gewinner | 0,000 / 0,505 | ausgeschlossen 11, unzureichende Daten 5 | 176 (Q1 29, Q3 223; KI 26 bis 231; n = 11) | 0,00 [0,00; 0,19] (0/16) · 0,00 [0,00; 0,19] (0/16) | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 16) | 1,00 [0,91; 1,00] (40/40) |
| 0.5 | alle | 0,000 / 0,505 | ausgeschlossen 16 | 130 (Q1 93, Q3 252; KI 93 bis 262; n = 16) | 0,00 [0,00; 0,19] (0/16) · 0,06 [0,01; 0,28] (1/16) | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 16) | 1,00 [0,91; 1,00] (40/40) |

#### T9 Muster endet bei Hand 8.000

| Regel | wahre Rate vor / nach | belastbar vor dem Ende | „verändert“ bis 20.000 | Hände bis „verändert“ nach dem Ende | Überwachungsfälle vor dem Ende | Angabe bei 20.000 |
|---|---|---|---|---|---|---|
| gewinner | 0,835 / 0,000 | 1,00 [0,81; 1,00] (16/16) | 0,00 [0,00; 0,19] (0/16) | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 16) | 42 (Q1 38, Q3 47; KI 38 bis 47; n = 16) | vorhanden 16 |
| alle | 0,835 / 0,000 | 1,00 [0,81; 1,00] (16/16) | 0,00 [0,00; 0,19] (0/16) | n. e. (Q1 n. e., Q3 n. e.; KI n. e. bis n. e.; n = 16) | 64 (Q1 58, Q3 66; KI 58 bis 68; n = 16) | vorhanden 16 |

#### T10 Pause von 365 Tagen nach Hand 8.000 (Muster endet dort)

Gezielte Muster mit und ohne Pause identisch (Status, Angabe, Prüfpunkte): 16/16 Läufe.

| Kennzahl | Hände nach der Pause | ohne Pause: lifetime / Relevanz | mit Pause: Relevanz | Gewicht älterer Beobachtungen (Vorwert → Posterior) |
|---|---|---|---|---|
| openLimp | 200 | 0,0215 / 0,0137 | 0,0073 | 0,200 → 0,314 |
| pfr | 200 | 0,1327 / 0,1354 | 0,1394 | 0,200 → 0,300 |
| vpip | 200 | 0,1810 / 0,1795 | 0,1810 | 0,200 → 0,305 |
| openLimp | 2000 | 0,0177 / 0,0002 | 0,0001 | 0,200 → 0,265 |
| pfr | 2000 | 0,1354 / 0,1484 | 0,1485 | 0,200 → 0,266 |
| vpip | 2000 | 0,1816 / 0,1857 | 0,1858 | 0,200 → 0,259 |

openLimp nach dem Ende des Musters (neue Phase, 2.000 Hände): 0,0000.

#### T11 Umfang und Rechenzeit

Ausgeführt 350 von 350 geplanten Läufen; nicht ausgeführt: –.

| Teil | Läufe | CPU-s | vollständig |
|---|---|---|---|
| beginn-0.5 | 16 | 23 | ja |
| beginn-0.85 | 16 | 23 | ja |
| ende | 16 | 42 | ja |
| grenze | 42 | 60 | ja |
| null | 60 | 96 | ja |
| raster-0.15 | 40 | 63 | ja |
| raster-0.3 | 40 | 55 | ja |
| raster-0.5 | 40 | 69 | ja |
| raster-0.7 | 40 | 77 | ja |
| raster-0.85 | 40 | 73 | ja |
| gesamt | 350 | 581 (9,7 min) | |

