# System C – Spezifikation der unabhängigen Benchmark Intelligence

Stand: 27.11.2026, Entwurf 0.1 (Arbeitspaket 12, PAI 0.4.0 Entwicklungsfassung). Diese Spezifikation bereitet System C vor; die
volle Entwicklung folgt in einem eigenen Auftrag. Implementiert ist ein kleiner Offline-Validierungsprototyp in Modul J
(`src/benchmark/validator/`, Abschnitt 10). Alle Zahlen in Abschnitt 10 stammen aus den Ergebnisdateien unter
`tests/results/system-c/`.

## 1. Zweck und Grundsätze

System C vergleicht und prüft Entscheidungen und Berechnungen von **System A** (PokerTrainer, eigener Spielgeld-Trainer) und
**System B** (PAI) offline, reproduzierbar und wissenschaftlich nachvollziehbar.

| Nr. | Grundsatz |
|---|---|
| G1 | **Keine geliehene Wahrheit.** System C übernimmt mathematische oder strategische Bewertungen von System A oder B **nie** als Referenz. Jeder Referenzwert ist entweder exakt beweisbar (von Hand, geschlossene Formel, vollständige Aufzählung) oder mit eigener Implementierung unabhängig berechnet und gegen mindestens eine Drittquelle geprüft. |
| G2 | **Code-Unabhängigkeit.** Der Validator importiert keine Module von System B (`src/math`, `src/strategy`, `src/data`, `src/core` u. a.) und nutzt eigene Verfahren (eigene Handbewertung, eigener Zufall, eigene Regel- und Pot-Logik, eigene Statistik). Ein automatischer Test prüft die Importe (V4-SC1). |
| G3 | **Ehrliche Kennzeichnung.** Jeder Referenzwert trägt sein Nachweisverfahren und seine Nachweisstufe (P1–P3, Abschnitt 5.1). Monte Carlo ist nie „exakt“, Modellwerte von A/B sind nie „falsch gerechnet“, nur weil sie von einem exakten Wert abweichen (Abschnitt 9). |
| G4 | **Abweichungen werden berichtet, nicht korrigiert.** System C ändert nie Daten oder Code von A/B. |
| G5 | **Informationsstand.** Geprüft wird nur, was zur Entscheidungszeit bekannt war (`decisionTime`); später Bekanntes (`laterKnown`) dient nur der nachträglichen Bewertung und der Leckprüfung. |
| G6 | **Nicht ausgeführte Prüfungen sind offen**, nie „bestanden“. |
| G7 | **Geltungsbereich.** Nur eigene Trainings- und Forschungsumgebungen (PokerTrainer, synthetische Simulationen); keine fremden Plattformen, keine Daten echter Mitspieler (AGENTS.md, Grundsatz 1). |

## 2. Rollen und Datenfluss

```mermaid
flowchart LR
  A[System A – PokerTrainer] -- pai.benchmark/3 decision --> C
  B[System B – PAI] -- pai.benchmark/2 bzw. /3 decision --> C
  C[System C – Benchmark Intelligence] -- reference-case --> A
  C -- reference-case --> B
  C -- validation-result --> R[(Prüfberichte)]
  D[Drittquellen: eval7, treys, phevaluator, scipy, jsonschema] -. Gegenprüfung .-> C
```

System C liefert (1) Referenzfälle mit bewiesenen Erwartungswerten, gegen die A und B rechnen können, und (2) Prüfergebnisse zu
fremden Entscheidungsdatensätzen. A und B kennen die Referenzwerte eines Falls nicht, bevor sie ihr Ergebnis abgegeben haben
(bei Referenzfällen mit strategischer Bewertung, Abschnitt 5.8).

## 3. Austauschformat `pai.benchmark/3`

### 3.1 Container

JSON Lines (UTF-8, eine JSON-Zeile je Datensatz). Erste Zeile ist eine Kopfzeile `{"format":"pai.benchmark/3","kind":"header", ...}`
mit Erzeuger (`producer: {system: "A"|"B"|"C", name, version}`), Zeitpunkt, Datensatzname, Regelsatz und Kartenkodierung. Defekte
Zeilen werden mit Zeilennummer gemeldet (E-FORMAT), nie verschluckt.

### 3.2 Arten von Datensätzen

| `kind` | Inhalt | Siegel über |
|---|---|---|
| `header` | Kopfzeile | – |
| `decision` (Standard, wenn `kind` fehlt) | eine Entscheidung: `ids`, `ts`, versiegelter `decisionTime`, später angehängtes `laterKnown` | `{ids, ts, decisionTime}` (wie /2) |
| `reference-case` | Referenzfall von System C: `caseId`, `category`, `generator {name, version, seed, index}`, `input`, `expected`, `proof {method, level, …}` | `{caseId, category, generator, input, expected, proof}` |
| `validation-result` | Prüfergebnis: `target {system, ref, seal, dataset}`, `validator {name, version}`, `checks [{id, passed}]`, `findings [Befund]` | – (Siegel offen, Abschnitt 11) |

Kategorien von Referenzfällen: `hand-ranking`, `showdown`, `side-pot`, `equity`, `pot-odds`, `mdf`, `legality`, `decision`.

### 3.3 Kodierung

- **Karten:** ganze Zahl `Rang · 4 + Farbe` (Rang 0 = 2 … 12 = A; Farbe 0 = c, 1 = d, 2 = h, 3 = s) oder Text (`"Ah"`, `"AhKd"`).
- **Chips:** ganze Zahlen (kleinste Einheit). EV-Werte von System C als gekürzter Bruch `{num, den, value}`.
- **Methode** je Wert: `exact` | `monte-carlo` | `model` | `reference-bot` | `human` (wie /2).
- **Kanonisches JSON** für Siegel: Schlüssel nach UTF-16-Codeeinheiten sortiert, kein Leerraum, Schlüssel mit `undefined` entfallen,
  Zahlen wie `JSON.stringify` (`Infinity` ⇒ `null`). Siegel = SHA-256 (Hex) über das kanonische JSON des Siegelumfangs.

### 3.4 Neu gegenüber `pai.benchmark/2`

| Feld | Pflicht | Zweck |
|---|---|---|
| `kind` | nein (Standard `decision`) | Art des Datensatzes |
| `decisionTime.producer` | nein | erzeugendes System (A/B/C) |
| `decisionTime.legal {toCall, canCheck, canRaise, minTo, maxTo}` | empfohlen | zulässige Menge aus Sicht des Erzeugers; System C prüft sie gegen den eigenen Regelsatz |
| `decisionTime.timing {computeMs, load}` | empfohlen | `load` ∈ `ohne Last` / `unter Last` / `unbekannt`; nur Messungen ohne Last sind für E-ZEIT beweiskräftig (L-45) |
| Arten `reference-case`, `validation-result` | – | siehe 3.2 |

### 3.5 Abwärtskompatibilität

| gelesenes Format | Behandlung | prüfbar |
|---|---|---|
| `pai.benchmark/1` | gültiger Entscheidungsdatensatz (Prüfsumme `checksum` über den ganzen Datensatz) | Struktur, Prüfsumme, Oracle im Feld `available`; kein Nachspielen (Zustand nicht normiert) |
| `pai.benchmark/2` | gültiger `decision`-Datensatz von /3 ohne Änderung; Siegel bleiben gültig | vollständig (Abschnitt 5.9) |
| `pai.benchmark/3` | – | vollständig |

Eine „Hochstufung“ eines /2-Datensatzes durch Ergänzen von Feldern im versiegelten Teil ist nicht vorgesehen (das Siegel würde
ungültig); neue Felder entstehen nur in neu erzeugten Datensätzen. Abwärtskompatibilität wird automatisch geprüft: Stichprobe aus
`pai-referenz-v1` (/2) gegen das Schema /3 (Prüfung X10b) und Lesen/Prüfen aller 948 Datensätze mit dem Validator.

### 3.6 JSON-Schema

`docs/schemas/pai.benchmark-3.schema.json` (Draft 2020-12, `$id` `urn:pai:schema:pai.benchmark:3`). Das Schema prüft Pflichtfelder,
Typen, Wertebereiche, Board-Länge je Straße und verbotene Schlüssel im Entscheidungsteil (`oracle`, `laterKnown`, `outcome`,
`showdown`, `actualAction`). Nicht im Schema prüfbar (deshalb im Validator): Siegel, Konsistenz von Zustand und Aktionen,
verdeckte Karten unter anderen Feldnamen, Regelgültigkeit.

### 3.7 Versionierung

Neue **optionale** Felder ändern die Formatversion nicht (Schema bleibt offen für Zusatzfelder). Jede Änderung an Bedeutung,
Pflichtfeldern, Kodierung oder Siegelumfang erhöht die Version (`pai.benchmark/4`) und braucht eine dokumentierte Leseregel für
alle älteren Versionen (AGENTS.md, Grundsatz 6).

## 4. Regelsätze für exakte Prüfungen

### 4.1 Setzregeln `systemc-nlhe-1`

| Regel | Wortlaut |
|---|---|
| R-1 | Antes von allen, dann Small Blind und Big Blind (heads-up postet der Button den Small Blind); jeweils höchstens der Stack (sonst all-in). Der zu callende Betrag preflop ist der volle Big Blind, auch wenn der Big Blind kürzer ist (Konvention V-2). |
| R-2 | Preflop beginnt der Spieler links vom Big Blind (heads-up der Button), auf späteren Straßen der erste aktive Spieler links vom Button. Am Zug ist reihum der nächste nicht gefoldete, nicht all-in Spieler, der noch handeln muss. |
| R-3 | Eine Setzrunde endet, wenn jeder nicht gefoldete, nicht all-in Spieler seit dem letzten Bet/Raise gehandelt und den höchsten Einsatz erreicht hat, oder wenn höchstens ein Spieler handeln kann und sein Einsatz nicht unter dem höchsten Einsatz der übrigen liegt. |
| R-4 | Check nur ohne offenen Betrag; Call = min(offener Betrag, Stack); Fold ist immer zulässig (bei möglichem Check dominiert: Hinweis, kein Regelfehler, V-3). |
| R-5 | Bet/Raise „auf T“: Mindestbetrag = höchster Einsatz + Größe des letzten vollen Bets/Raises (zu Beginn jeder Straße = Big Blind; ein erster Bet mindestens den Big Blind); höchstens Einsatz + Stack. Liegt das Minimum über dem Stack, ist nur all-in zulässig. Kleinere Beträge nur als all-in (unvollständiger Raise). |
| R-6 | Raise-Recht (Wiedereröffnung nach TDA): erhöhen darf, wer in der Setzrunde noch nicht gehandelt hat oder wem gegenüber der höchste Einsatz seit seiner letzten Handlung um mindestens die Größe des letzten vollen Raises gestiegen ist (unvollständige All-ins zählen kumuliert); zusätzlich muss ein anderer Spieler weder gefoldet noch all-in sein. |

Konventionen (Regelvarianten, deren Quelle für den Prototyp nicht abschließend geprüft ist; Abweichungen eines Systems an diesen
Stellen werden als Hinweis „Regelvariante“ gemeldet, nicht als E-REGEL):
**V-1** Nach einem unvollständigen Eröffnungs-All-in unter dem Big Blind ist der Mindest-Raise „All-in-Betrag + Big Blind“.
**V-2** Bei kurzem Big Blind ist preflop der volle Big Blind zu callen. **V-3** Fold trotz möglichem Check ist zulässig.

### 4.2 Pot-Regeln

| Regel | Wortlaut |
|---|---|
| R-P1 | Der Teil des höchsten Gesamteinsatzes über dem zweithöchsten wurde nicht gecallt und geht zurück. |
| R-P2 | Stufen: Solange ein nicht gefoldeter Spieler Resteinsatz hat, bildet der kleinste positive Resteinsatz m die nächste Stufe; jeder Spieler (auch gefoldete) gibt min(Rest, m) in diesen Pot; berechtigt sind die nicht gefoldeten Spieler mit Rest ≥ m. Reste gefoldeter Spieler oberhalb aller Stufen gehen in den zuletzt gebildeten Pot. |
| R-P3 | Je Pot gewinnt die höchste Hand der Berechtigten; Gleichstand ⇒ gleiche Teile, ungerade Chips einzeln an die Gewinner, beginnend beim ersten Platz links vom Button. |
| R-P4 | Ohne Showdown gewinnt der verbleibende Spieler alle Pots. |

### 4.3 Handrangfolge

Kategorien Straight Flush > Four of a Kind > Full House > Flush > Straight > Three of a Kind > Two Pair > One Pair > High Card;
beste 5 aus 5–7 Karten; Ass niedrig nur im Wheel (A-2-3-4-5, Höchstrang 5); bei drei Paaren zählt das dritte Paar nur als Kicker;
zwei Drillinge ⇒ Full House aus dem höheren Drilling und dem höheren übrigen Rang.

## 5. Referenzsituationen und exakt überprüfbare Testfälle

### 5.1 Nachweisstufen

| Stufe | Bedeutung | Beispiele |
|---|---|---|
| **P1** beweisbar | von Hand begründet oder geschlossene Formel; Begründung steht im Fall (`proof.reason`/`formulas`) | Kombinatorik der 2.598.960 5-Karten-Hände, Outs-Zählung, Side-Pot-Beispiele, TDA-Wiedereröffnung, MDF |
| **P2** exakt berechnet und gegengeprüft | vollständige Aufzählung bzw. Regelanwendung mit der eigenen Implementierung, Ergebnis als ganze Zahlen/Brüche; gegen mindestens eine Drittquelle geprüft | Showdowns, exakte Equity, Side Pots aus Zufallshänden, exakter EV |
| **P3** statistisch | Monte Carlo mit eigenem Zufall, Standardfehler, Tests mit Holm-Korrektur; nie Referenzwahrheit, nur Gegenprobe | Preflop-Equity gegen eine zufällige Hand |

### 5.2 Datensatz `systemc-referenz-c1`

Erzeugt mit `node tools/system-c-prototype.js` aus dem festen Seed `systemc-c1` (eigener Zufall sfc32), Datei
`tests/results/system-c/referenz-c1.jsonl`, Manifest mit Siegelliste `referenz-c1.manifest.json`; `--verify` erzeugt alle Fälle neu
und vergleicht die Siegel (Abschnitt 10). Kategorien und Umfang siehe Abschnitt 10.2.

### 5.3 Showdown-Sieger und Split

Eingabe: Board (5 Karten), 2–9 Hände. Erwartet: Gewinnermenge (Split bei mehreren), Kategorie je Hand. Zusätzlich 20 von Hand
begründete Rangfolge-Randfälle (Wheel gegen 6-high Straight, Steel Wheel, fünfte Flush-Karte, drittes Paar als Kicker, zwei
Drillinge, Quads-Kicker, sieben Karten einer Farbe ohne Straße usw.) und die Vollenumeration aller 5-Karten-Hände gegen die
geschlossene Kombinatorik (Kategoriezahlen und 7.462 Rangklassen = 10 + 156 + 156 + 1.277 + 10 + 858 + 858 + 2.860 + 1.277).

### 5.4 Side-Pot-Aufteilung, Pot Odds und MDF

Side Pots: Gesamteinsätze, Fold-Status, Button und Karten bzw. abstrakte Handwerte ⇒ Rückgabe, Pots mit Berechtigten und Gewinnern,
Auszahlung je Platz; Chip-Erhaltung ist Pflicht. Die Zufallsfälle stammen aus vollständig nach R-1…R-6 gespielten Zufallshänden
(viele kurze Stacks und All-ins), die P1-Fälle sind von Hand gerechnet (z. B. drei All-ins, tote Einsätze gefoldeter Spieler,
ungerader Chip bei Dreifach-Split).

Definitionen (Konvention von System C, aus den Pot-Regeln abgeleitet):
- **Break-even eines Calls** = c / W, c = Call-Betrag (höchstens der Stack), W = Summe der Pots, für die der Spieler **nach** dem Call
  berechtigt ist (R-P1/R-P2). Ohne All-in für weniger gilt W = Pot inkl. gegnerischem Einsatz + c, also c/(Pot + c).
- **Pot Odds** = (W − c) : c.
- **MDF** gegen einen Einsatz B in einen Pot P (vor dem Einsatz) = P/(P + B); Break-even des Calls = B/(P + 2B).

### 5.5 Exakte Equity per vollständiger Enumeration

Alle Boardergänzungen × alle zulässigen Zuordnungen der Ranges (ganzzahlige Gewichte); Split ⇒ 1/k je Gewinner; gerechnet in
Einheiten 1/kgV(1..n), Ergebnis als gekürzter Bruch. Zu große Fälle (Standardgrenze 6·10⁷ Bewertungen bzw. Zuordnungsprüfungen)
werden **abgelehnt**, nicht durch Monte Carlo ersetzt. Preflop gegen eine zufällige Hand ist zu groß ⇒ nur P3-Gegenprobe.

### 5.6 Regelgültigkeit von Aktionen

Zufallshände mit zufälligen zulässigen Aktionen; vor jeder Aktion die zulässige Menge (Platz am Zug, offener Betrag, Check möglich,
Raise möglich, Mindest-/Höchstbetrag, Bet/Raise); dazu **Proben unzulässiger Aktionen** mit erwartetem Regelcode
(`CHECK_UNZULAESSIG`, `NICHTS_ZU_CALLEN`, `RAISE_ZU_KLEIN`, `BETRAG_UEBER_STACK`, `KEIN_RAISE_RECHT`, `TYP_FALSCH`,
`NICHT_AM_ZUG`). P1-Fälle: Heads-up-Reihenfolge, BB-Option, kurzes All-in öffnet nicht, kumulierte kurze All-ins öffnen,
voller Re-Raise, kurzer Big Blind, einzelner Spieler gegen All-in.

### 5.7 Prüfung einer Entscheidung gegen exakt berechnete Werte

Exakt bewertbar sind nur Entscheidungen, nach denen **kein weiterer Entscheidungsknoten** folgt, bei **festgelegter,
dokumentierter Gegnerstrategie**: River (Fold, Check mit sofortigem Showdown, Call, Bet/Raise, auf den jede Gegnerkombination nur
foldet oder callt) und All-in-Situationen früherer Straßen (Restkarten vollständig aufgezählt). EV relativ zum Zustand vor der
Entscheidung (EV(Fold) = 0), nicht gecallte Teile gehen zurück, Ergebnis als Bruch. Geprüft werden:
Zulässigkeit (E-REGEL), EV-Verlust gegenüber der besten Alternative (E-STRAT, Schweregrad nach Verlust in BB) und – nur wenn das
geprüfte System seine EVs als `exact` oder `monte-carlo` kennzeichnet – deren Richtigkeit (E-RECHEN). Werte mit `method: "model"`
werden nicht als Rechenfehler gewertet. Die Gegner-Ranges der Referenzfälle sind vereinfachte, dokumentierte Modelle (kein
Gleichgewicht); ein EV-Verlust ist deshalb „Verlust gegen genau diesen Gegner“, kein Gütesiegel einer Strategie.

### 5.8 Prüfung fremder Entscheidungsdatensätze

| Prüfung | Inhalt | Befund |
|---|---|---|
| C-FMT | Struktur und Siegel | E-FORMAT |
| C-LECK | spätere Schlüssel, Board-Länge, Aktionen späterer Straßen, verdeckte Karten anderer Spieler (als Zahlenpaar in einem Feld oder als Kartennotation im Text) und spätere Board-Karten irgendwo im Entscheidungsteil (Abgleich mit `laterKnown`) | E-LECK |
| C-REG | Nachspielen aller öffentlichen Aktionen mit `systemc-nlhe-1` (Startstacks = Stack + Einsätze); Vergleich von Pot, offenem Betrag, Mindest-/Höchstbetrag, Stacks, Einsätzen, Fold-Status, Platz am Zug; Zulässigkeit jeder Alternative und der Empfehlung | E-REGEL (Fold trotz Check: E-STRAT Hinweis) |
| C-ODDS | Pot Odds nach 5.4 | E-RECHEN |
| C-EQ | Equity gegen eine zufällige Hand: Flop/Turn/River exakt (eigene Enumeration); als `exact` gekennzeichnete Werte mit Toleranz 10⁻⁶ (gespeicherte Rundung), `monte-carlo`-Werte über z-Test mit Holm-Korrektur über die Familie; preflop P3 gegen eigene Monte-Carlo-Schätzung je Handklasse | E-RECHEN |
| C-ZEIT | Rechenzeit gegen das Budget 2.000 ms | E-ZEIT (Hinweis, solange die Last nicht dokumentiert ist) |

## 6. Standardisierte Vergleichsmethodik (strategische Vergleiche)

Gilt für Vergleiche von Varianten (z. B. PAI-Versionen, PokerTrainer-Bots, Referenz-Bots) über simuliertes Spiel.

1. **Präregistrierung vor dem Lauf** (L-10, L-18, L-24): Varianten, Basis, primärer Endpunkt (BB/100 des Helden), Pools und
   Besetzungen, Anzahl Seeds/Cluster, Nichtunterlegenheitsgrenze δ, Signifikanzniveau, Testfamilien für Holm, Abbruch- und
   Wiederholungsregeln. Keine Anpassung nach Einsicht in Ergebnisse; jede spätere Änderung mit Datum und Grund.
2. **Gepaarte Duplicate-Seeds:** Jede Variante spielt dieselben Seeds (gleiche Karten, gleiche Gegner, gleicher Platz) mit
   Platzrotation; Analyseeinheit ist die gepaarte Differenz d = Variante − Basis.
3. **Cluster nach Tisch/Besetzung:** Hände eines Tisches sind abhängig (gleiche Gegner, Gedächtnis). Je Cluster
   (Tisch × Besetzung) wird der Mittelwert der Differenzen in BB/100 gebildet; das Intervall wird über die k Clustermittel
   berechnet (t-Verteilung, df = k − 1). Mindestens k = 10 Cluster, empfohlen ≥ 20; erreichbare Intervallbreite vorab abschätzen (L-31).
4. **t-Intervall:** d̄ ± t₍₁₋α/2; k−1₎ · s/√k (zweiseitig, Standard 95 %).
5. **Nichtunterlegenheit:** H0: μ_d ≤ −δ. Nicht unterlegen, wenn die einseitige untere (1 − α)-Grenze (α = 0,025) über −δ liegt.
   δ wird vorab begründet festgelegt (Größenordnung des praktisch irrelevanten Unterschieds, z. B. 5 BB/100). Überlegenheit nur
   als zusätzlicher, ebenfalls vorab benannter Test.
6. **Mehrfachvergleiche:** Holm über die vorab benannte Familie (z. B. alle Varianten × Gegnerkategorien); nie nach beobachtetem
   Effekt vorfiltern (L-07).
7. **Abgebrochene Läufe:** Eine Einheit (Cluster) zählt nur, wenn alle ihre Seeds für **beide** Varianten vollständig vorliegen
   (gepaarte Vollständigkeit). Fehlende Einheiten werden als E-ABBRUCH gemeldet und nicht ersetzt (keine Imputation, keine
   Ersatz-Seeds). Wiederholung nur mit identischen Seeds und identischer Softwareversion; je Variante ein eigener Prozess und eine
   eigene Ergebnisdatei (L-37). Fehlen mehr als 10 % der vorab geplanten Cluster, gilt der Vergleich als nicht durchgeführt.
8. **Bericht:** Intervall, p-Wert, Holm-adjustierter p-Wert, Anzahl Cluster und Hände, Rechenlast während der Messung.

## 7. Kriterien für strategische Robustheit

| Nr. | Kriterium | Entscheidungsregel (vorab festzulegen) |
|---|---|---|
| RB1 | **Gegnerkategorien** (z. B. tight-passiv, loose-aggressiv, Calling Station, Maniac, Nit, zustandsbehaftet/Tilt, adaptiv) | in jeder Kategorie nicht unterlegen gegenüber der Basis (Holm über die Kategorien) |
| RB2 | **Besetzungen** | über alle Besetzungen gemeinsam nicht unterlegen (Cluster = Besetzung × Tisch) |
| RB3 | **Schlechteste Besetzung** | untere 95-%-Grenze der schlechtesten Besetzung > −δ_w (vorab, z. B. 2δ); die schlechteste Besetzung wird auf Entwicklungsdaten bestimmt und auf getrennten Daten bestätigt (keine Auswahl auf den Testdaten, L-13) |
| RB4 | **Stabilität über Seeds** | Seeds in ≥ 5 vorab gebildete, disjunkte Blöcke: gleiches Vorzeichen der mittleren Differenz in ≥ 4 von 5 Blöcken und Homogenitätstest (χ² über die Blockmittel) nicht signifikant bei α = 0,01 |
| RB5 | **Keine signifikante Unterlegenheit** | keine Kategorie mit Holm-signifikanter Unterlegenheit (zweiseitig) |

Robust ist eine Variante nur, wenn RB1–RB5 erfüllt sind; Ergebnisse je Kriterium werden einzeln berichtet.

## 8. Kriterien für Modellkalibrierung

Für Wahrscheinlichkeitsvorhersagen (z. B. P(Fold) je Gegner und Situation):

- **Brier-Score** (1/n)·Σ(p − y)², **Log Loss** −(1/n)·Σ[y ln p + (1 − y) ln(1 − p)] mit p auf [10⁻¹², 1 − 10⁻¹²] begrenzt.
- **ECE** über Blöcke gleicher Besetzung nach aufsteigender Vorhersage: Blockzahl B = min(10, ⌊n/50⌋), **Mindestblockgröße 50** (L-49);
  ECE = Σ (n_b/n)·|p̄_b − ȳ_b|.
- **Zuverlässigkeitsdiagramm:** je Block mittlere Vorhersage gegen beobachtete Häufigkeit, Blockgröße, Holm-adjustierter p-Wert.
- **Blocktest:** z = (Σy − Σp)/√Σp(1 − p) (Varianz der Poisson-Binomialverteilung), zweiseitig; **Holm über alle Blöcke aller
  Kontexte eines Berichts** (Familie je Bericht).
- **Je Kontext** (z. B. Straße × Situation × Gegnerkategorie) mit Mindestumfang 50; darunter „zu wenig Daten“ (nie „kalibriert“).
- **Urteil:** „kalibriert“, wenn ECE ≤ 0,05 und kein Block Holm-signifikant bei α = 0,01; sonst „nicht kalibriert“ (E-KALIB).
- Kalibrierung und Entscheidungsnutzen werden getrennt bewertet (L-57): Kalibrierung ist notwendig, nicht hinreichend.
- Die Fehlalarmrate des Urteils wird durch eine Nullsimulation (korrekt kalibrierte Vorhersagen) belegt (Abschnitt 10).

## 9. Fehlerklassifikation

Ein Befund wird nur erzeugt, wenn der Nachweis der Klasse vorliegt (`finding()` lehnt Befunde ohne Nachweis ab). Schweregrade:
`hinweis` < `gering` < `mittel` < `hoch` < `kritisch`.

| Klasse | Name | Standard-Schweregrad | Nachweisregel |
|---|---|---|---|
| E-REGEL | Regelfehler | kritisch | Gegenbeispiel: Aktion bzw. Zustand verletzt eine benannte Regel (R-1…R-6, R-P1…R-P4); Zustand vor der Aktion und zulässige Menge werden mitgeliefert |
| E-RECHEN | Rechenfehler | hoch | als `exact` gekennzeichneter Wert weicht um mehr als die Toleranz vom bewiesenen Referenzwert ab, oder `monte-carlo`-Wert liegt nach Holm-Korrektur signifikant neben dem exakten Wert |
| E-LECK | Informationsleck | kritisch | Feldpfad im Entscheidungsteil mit Information, die zur Entscheidungszeit nicht öffentlich war |
| E-KALIB | Kalibrierungsfehler | mittel | Urteil „nicht kalibriert“ in einem Kontext mit Mindestumfang (Abschnitt 8), Zuverlässigkeitsdiagramm beigefügt |
| E-STRAT | Strategischer Fehler mit EV-Verlust | nach Verlust: < 0,1 BB gering, < 1 BB mittel, sonst hoch; dominierter Fold ohne exakten EV: Hinweis | nur in Referenzsituationen mit festgelegter Gegnerstrategie: exakter EV jeder Alternative, Verlust = max EV − EV(gewählt) > 0 |
| E-ZEIT | Zeitüberschreitung | mittel (bei unbekannter/paralleler Last: Hinweis) | gemessene Rechenzeit über dem Budget (2.000 ms) bei dokumentierter Messung ohne Last |
| E-FORMAT | Datenformatfehler | hoch | Schemaverstoß (Feldpfad), falsches Siegel/Prüfsumme, nicht lesbare Zeile (Zeilennummer) |
| E-ABBRUCH | Unvollständiger Lauf | hoch | erwartete Einheiten (Seeds, Cluster, Datensätze) fehlen; der Vergleich gilt als nicht durchgeführt |

Jede Fehlerklasse wird im Prototyp durch eine Mutationsprobe belegt (absichtlich eingebauter Fehler muss mit genau dieser Klasse
erkannt werden; Kontrollen ohne Fehler dürfen keinen Befund erzeugen; Abschnitt 10.5).

## 10. Prototyp (Modul J 0.4.0) und tatsächlich erreichte Ergebnisse

Lauf vom 27./28.11.2026 mit `node tools/system-c-prototype.js` (Exit-Code 0); Quellen: `tests/results/system-c/prototyp-ergebnis.json`,
`referenz-c1.manifest.json`, `drittquelle.json`, `referenz-v1-pruefung.json`. CPU-Zeit 39,9 s (2 Kerne, Lastmittel 15–18 durch
parallele Strategie-Simulationen; Wanduhrzeiten deshalb nicht aussagekräftig).

### 10.1 Aufbau

| Datei | Inhalt |
|---|---|
| `src/benchmark/validator/cards.js` | Kartenkodierung, Kombinatorik, Brüche |
| `rng.js` | eigener Zufall sfc32 mit cyrb128-Seed (PAI: xoshiro128**) |
| `evaluator.js` | 7-Karten-Bewertung „Histogramm-Verfahren“ (Rang-/Farbzählung, Kategorien absteigend, Wert in Basis 13; PAI: Bitmasken mit Tabellen) |
| `equity.js` | exakte Enumeration (Ergänzung außen, Zuordnung innen, Bruch), Ablehnung zu großer Fälle; Monte-Carlo-Gegenprobe |
| `pots.js` | R-P1…R-P4 (Schälverfahren), Pot Odds aus dem gewinnbaren Pot |
| `rules.js` | Regelsatz `systemc-nlhe-1`, Nachspielen, Regelcodes |
| `decision.js` | exakter EV je Alternative bei fester Gegnerstrategie, EV-Verlust, Prüfung einer Entscheidung |
| `classify.js` | Fehlerklassen, Schweregrade, Befund nur mit Nachweis, Vollständigkeit |
| `records.js` | pai.benchmark/1–3 lesen, kanonisches JSON, SHA-256, Struktur-, Siegel-, Leckprüfung, Referenzfälle |
| `check-record.js` | Prüfung fremder Entscheidungsdatensätze (C-FMT … C-ZEIT) |
| `stats.js`, `calibration.js` | t-Verteilung (A&S 26.7.3/26.7.4), Holm, Nichtunterlegenheit, Normalverteilung; Brier, Log Loss, ECE, Blocktests |
| `generate.js` | Referenzfälle mit festen Seeds |
| `tools/system-c-prototype.js` | Lauf, PAI-Vergleich, Mutationsproben, Aufruf der Drittquelle |
| `tests/reference/system_c_cross.py` | Drittquelle (eval7, treys, phevaluator, scipy, jsonschema; eigene Python-Aufzählung mit Brüchen) |

Unabhängigkeit: Test V4-SC1 liest alle Validator-Dateien, findet nur Importe innerhalb des Ordners (keine `node:`-Module, keine
dynamischen Importe) und erkennt in einer Gegenprobe verbotene Importe. Nur das Werkzeug lädt PAI, und zwar ausschließlich zum Vergleich.

### 10.2 Referenzfälle und Übereinstimmung

1.470 Referenzfälle (104 P1, 1.366 P2), Seed `systemc-c1`, Siegelliste `933cef1154014a80f356dc46589724a04933260bf61738add564130453e6abc7`.

| Kategorie | Fälle | P1 / P2 | Selbstprüfung | PAI verglichen | übereinstimmend mit PAI | Drittquelle |
|---|---|---|---|---|---|---|
| Handrangfolge | 21 | 21 / 0 | 21/21 | 20 | 20/20 | eval7 20/20 (X2b) |
| Showdown/Split | 600 | 0 / 600 | 600/600 | 600 | 600/600 | eval7, phevaluator, treys 1.800/1.800 (X2a) |
| Side Pots | 309 | 9 / 300 | 309/309 | 309 (+ 300 nachgespielt) | 309/309 (300/300) | Python-Stufenverfahren 309/309 (X4) |
| Regelgültigkeit | 311 | 11 / 300 | 311/311 | 311 | 311/311 | keine (X7 nicht geprüft) |
| Exakte Equity | 127 | 1 / 126 | 127/127 | 127 | 127/127, max. Abweichung 1,1·10⁻¹⁵ | Python-Enumeration 125/125 als Bruch (X3; 2 von 4 Preflop-Fällen nicht nachgerechnet) |
| Pot Odds | 32 | 32 / 0 | 32/32 | 30 | 30/30 | Bruchrechnung (X5) |
| MDF | 30 | 30 / 0 | 30/30 | 30 | 30/30 | Bruchrechnung (X5; X5 gesamt 62/62) |
| Entscheidungen (exakter EV) | 40 | 0 / 40 | 40/40 | 40 | 40/40, max. Abweichung 9,1·10⁻¹³ Chips | Python-Neuberechnung 150/150 Alternativen als Bruch (X6) |
| **Summe** | **1.470** | **104 / 1.366** | **1.470/1.470** | **1.467** | **1.467/1.467** | |

Weitere Ergebnisse:
- 5-Karten-Vollenumeration (2.598.960 Hände): alle Kategoriezahlen gleich der geschlossenen Kombinatorik, 7.462 verschiedene Werte.
- Ordnung der 7-Karten-Bewertung auf 200.000 Zufallshänden (Seed `systemc-c1:order`): 0 Ordnungsverletzungen, 4.728 Rangklassen
  gegen PAI, phevaluator und eval7; treys auf 50.000 Händen (4.118 Klassen) 0 Verletzungen; Kategorie 200.000/200.000 wie PAI.
- Regeln: 3.261 zulässige Mengen vor jeder Aktion identisch mit der PAI-Regel-Engine; 796 Proben unzulässiger Aktionen von
  System C mit dem erwarteten Regelcode und von PAI alle abgelehnt; die 11 von Hand begründeten Regelfälle stimmen mit System C
  und PAI überein.
- Statistik: t-Quantile gegen scipy relativ ≤ 3,4·10⁻¹³ (60 Punkte), gegen PAI ≤ 7,4·10⁻¹¹; Normalverteilung ≤ 3,4·10⁻¹⁴;
  Brier/Log Loss/ECE gegen Python und sklearn ≤ 1,0·10⁻¹⁵.
- Schema: 2.420 eigene Zeilen /3 gültig; 65 Zeilen /2 aus `pai-referenz-v1` gegen das Schema /3 gültig (Abwärtskompatibilität);
  8/8 Negativproben abgelehnt.

### 10.3 Gefundene Abweichungen zu PAI

**Keine** in den 1.467 verglichenen Referenzfällen und keine Befunde in den 948 Datensätzen von `pai-referenz-v1` (alle sechs
Prüfungen bestanden, Abschnitt 10.4). Abweichungen während der Entwicklung lagen bei System C bzw. in der Drittquelle:
- Die erste Referenzformel für Pot Odds (c/(Pot + c)) wich in 17 Datensätzen von PAI ab. Ursache: Bei einem Call all-in für weniger
  kann der Spieler nur den Teil des Pots gewinnen, für den er berechtigt ist. System C leitet den gewinnbaren Pot jetzt aus den
  eigenen Pot-Regeln ab (Abschnitt 5.4) und stimmt dann in 683/683 Fällen mit PAI überein (17 davon all-in für weniger).
- `eval7.py_hand_vs_range_exact` liefert bei unvollständigem Board andere Werte als die vollständige Aufzählung (Turn: 0,889855
  statt 0,844642; River gleich). Die Funktion wird deshalb nicht als Referenz verwendet (Hinweis X0).

### 10.4 Prüfung von `pai-referenz-v1` (System B)

| Prüfung | bestanden |
|---|---|
| C-FMT Struktur und Siegel | 948/948 |
| C-LECK Informationsstand | 948/948 |
| C-REG Nachspielen mit eigenem Regelsatz, Zulässigkeit aller Alternativen und der Empfehlung | 948/948 |
| C-ODDS Pot Odds (gewinnbarer Pot) | 683/683 (Datensätze mit Pot Odds) |
| C-EQ Turn/River (PAI exakt) | 164/164, größte Abweichung 5,0·10⁻⁷ (gespeicherte Rundung auf 6 Stellen) |
| C-EQ Flop (PAI Monte Carlo, 20.000 Durchgänge) gegen eigene exakte Werte | 151 Tests, 0 nach Holm (α = 0,01) abgelehnt; 145/151 = 96,0 % der exakten Werte im angegebenen 95-%-Intervall |
| C-EQ Preflop (P3) gegen eigene Monte-Carlo-Schätzung (155 Handklassen, je 50.000 Durchgänge) | 633 Tests, 0 nach Holm abgelehnt |
| C-ZEIT | 948/948 unter 2.000 ms |

Die Prüfergebnisse je Datensatz liegen als `validation-result` in `tests/results/system-c/validierung-referenz-v1.jsonl`.

### 10.5 Mutationsproben (Fehlerklassifikation)

20/20 Proben richtig: Kontrolle ohne Fehler (kein Befund); E-FORMAT (Siegel, Pflichtfeld, defekte Zeile); E-REGEL (Zustand,
Raise unter dem Minimum, Check gegen Einsatz); E-RECHEN (Equity, Pot Odds, als exakt gekennzeichneter EV); E-LECK (verdeckte Karten
als Text, als Zahlenpaar, spätere Board-Karte, Schlüssel `oracle`, Aktion einer späteren Straße); E-ZEIT; E-STRAT (schlechteste
Alternative, Schweregrad „hoch“, 7,92 BB); Modellwerte (`model`) ohne Rechenfehler-Befund; E-KALIB; E-ABBRUCH.
Begleitbefunde sind erwartbar und dokumentiert (z. B. verändertes Board ⇒ zusätzlich falsche Equity; Aktion einer späteren Straße
⇒ zusätzlich Regelfehler).

### 10.6 Kalibrierung, Methodik und Entscheidungen der Strategie-Engine (beschreibend)

- Kalibrierungsprobe (6.000 synthetische Vorhersagen, drei Kontexte, Turn um +0,12 verzerrt): Turn „nicht kalibriert“
  (ECE 0,132), Flop und River „kalibriert“ (ECE Flop 0,014). Die unverzerrte Kontrolle ist je Kontext „kalibriert“, das
  **Gesamturteil der Kontrolle ist ein Fehlalarm** (ein Block mit z = −3,3, Holm-p < 0,01). Nullsimulation: 1 Fehlalarm in
  200 Seeds (0,5 %; Ziel ≤ 1 %). Der Seed wurde nach dem Fehlalarm nicht geändert.
- Nichtunterlegenheitsprobe (synthetisch, 12 Cluster à 50): untere Grenze 0,88 > −3 ⇒ nicht unterlegen (nur Funktionsnachweis).
- PAI-Strategie-Engine `pai-g-0.3.0` (Modus `base`, ohne Profile) auf den 40 Entscheidungsfällen: 40/40 Empfehlungen regelkonform;
  18/40 ohne EV-Verlust gegen die festgelegte Gegnerstrategie; mittlerer Verlust 5,13 BB, Median 0,92 BB, Maximum 56,4 BB
  (River nach Bet 4,57 BB, River nach Check 10,28 BB, Turn gegen All-in 1,09 BB im Mittel). Die Engine kennt die Gegnerstrategie
  nicht, und die Fall-Ranges sind vereinfachte Modelle (Abschnitt 5.7); die Zahlen belegen die Prüfkette, sie bewerten die
  Strategie nicht.

### 10.7 Grenzen und offene Punkte

| Nr. | Punkt | Status |
|---|---|---|
| O1 | Regelgültigkeit ohne Drittquelle (keine Regel-Bibliothek); geprüft gegen von Hand begründete Fälle und PAI | offen |
| O2 | Regelvarianten V-1/V-2 nicht gegen den aktuellen TDA-Wortlaut geprüft | offen |
| O3 | Preflop-Equity gegen eine zufällige Hand nur statistisch (P3); 2 von 4 exakten Preflop-Matchups nicht in Python nachgerechnet | offen |
| O4 | 7-Karten-Vollenumeration (133.784.560 Hände) mit der eigenen Bewertung nicht ausgeführt | nicht geprüft |
| O5 | Exakter EV nur für Knoten ohne Folgeentscheidung und mit fester Gegnerstrategie; keine Spielbaumlösung | Grenze |
| O6 | Methodik (Abschnitte 6–7) als Funktionen vorhanden und gegen scipy geprüft, aber noch nicht an einem echten Strategievergleich angewandt | offen |
| O7 | PokerTrainer (System A) und PAI schreiben noch kein `pai.benchmark/3` (Felder `legal`, `timing.load`) | offen |
| O8 | `validation-result` ohne Siegel; keine Signatur (nur SHA-256, wie Architekturentscheidung E8) | offen |
| O9 | Leckprüfung erkennt verdeckte Karten nur als Zahlenpaar in einem Feld oder als Kartennotation; andere Kodierungen (z. B. Kombinationsindex) nicht | Grenze |
| O10 | Wanduhrzeiten der Prüfungen nur unter paralleler Last gemessen | Grenze |

## 11. Volle Entwicklung (separater Auftrag)

Schreiber für `pai.benchmark/3` in System A und B; Benchmark-Läufe nach Abschnitt 6–8 mit Präregistrierung; Siegel/Signatur für
Prüfergebnisse; Erweiterung der exakten Fälle (Multiway-River mit festen Strategien, Ranges mit Gewichten in A/B); unabhängige
Regelquelle; Bericht je Version mit Vergleich gegen frühere Läufe.
