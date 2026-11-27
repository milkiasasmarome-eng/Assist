# Testprotokoll

Erzeugt von `tools/report.js` am 2026-11-27 07:13 UTC aus den Ergebnisdateien in `tests/results/`. Nicht ausgeführte Tests erscheinen nicht und gelten als nicht geprüft.

## 1. Unit- und Integrationstests (`npm test`)

Ergebnis: **146 bestanden, 0 fehlgeschlagen** von 146 (Dauer 56.2 s).

| Test | Ergebnis | Dauer |
|---|---|---|
| P2-H1a Zwei gleichzeitige Importe in eine Instanz: keine verlorenen Beobachtungen (Speicher und SQLite) | ✅ | 1.6 s |
| P2-H1b Zwei Instanzen auf derselben SQLite-Datei, abwechselnd: dritte Instanz meldet verify().ok | ✅ | 456 ms |
| P2-H1c Zwei Prozesse importieren gleichzeitig in dieselbe SQLite-Datei | ✅ | 2.3 s |
| P2-M1 Auszahlung bei verdeckten Karten: unmögliche Aufteilungen abgelehnt, echter Split mit ungeradem Chip angenommen | ✅ | 5 ms |
| P2-M2 Einseitiger exakter Test: gültig bei ungleichen Gruppen; bei gleichen Gruppen = halber zweiseitiger Wert | ✅ | 1 ms |
| P2-M3 Wiederherstellung der Rohsicherung wächst linear | ✅ | 3.7 s |
| P2-M4 Schreibfehler in rebuildPlayer: Zustand heilt beim nächsten Import und nach Neustart | ✅ | 110 ms |
| P2-N6 Fehlgeschlagene Wiederherstellung behält die Speicherversion (keine Scheinmigration) | ✅ | 2 ms |
| P2-N4 Unterbrochene Löschung: nach Neustart kein Profil und kein Klarname mehr | ✅ | 34 ms |
| P2-N5 Rohsicherung mit aktueller Speicherversion wird ebenfalls geprüft | ✅ | 5 ms |
| P2-N8 erfc ohne Auslöschung im rechten Rand | ✅ | 1 ms |
| P2-N10 Reine Board-Straße ist kein Draw des Spielers (Simulator-Bots behalten das alte Verhalten) | ✅ | 1 ms |
| P2-N11 Namen wie constructor und __proto__ werden korrekt gezählt | ✅ | 4 ms |
| J1: Entscheidungsdatensatz besteht die Formatprüfung, Manipulation und Oracle-Leck werden erkannt | ✅ | 104 ms |
| J2-1 Versiegelter Entscheidungsteil ist gültig; später Bekanntes ändert das Siegel nicht | ✅ | 348 ms |
| J2-2 Manipulation und zukünftige Information im Entscheidungsteil werden erkannt | ✅ | 44 ms |
| J2-3 JSON Lines: Rundreise und gemeldete Fehlzeilen | ✅ | 33 ms |
| H1 Alle Entscheidungsereignisse des Trainers werden unabhängig nachgespielt; Pot, Call-Betrag und Raise-Grenzen stimmen überein | ✅ | 14 ms |
| H2 Empfehlungen für alle Ereignisse: legal und innerhalb von 2 s | ✅ | 8.4 s |
| H3 Unzulässige Felder (z. B. Gegnerkarten, Coach-Empfehlung) werden abgelehnt | ✅ | 1 ms |
| H4 Widersprüchliche Ereignisse werden abgelehnt (falscher Platz am Zug, falsche Boardlänge) | ✅ | 1 ms |
| H5 Abgeschlossene Hände: gültiges pai.hand/1, Übernahme ins Gedächtnis, Duplikate erkannt | ✅ | 220 ms |
| H6 Eigener Spieler wird als „self“ erkannt und nicht als Gegner geführt; Trainer-Sicherung derselben Hand ist Dublette | ✅ | 12 ms |
| H7 Widersprüchliche oder erweiterte Ereignisse werden abgelehnt (Prüfrunde 3, M-5/M-6/N-8) | ✅ | 1 ms |
| C1 Entscheidung ⇒ eigene Empfehlung angezeigt und gesprochen, Latenz gemessen (≤ 2 s) | ✅ | 113 ms |
| C2 Aktion vor Ende der Berechnung ⇒ Empfehlung veraltet, nicht gesprochen, trotzdem nachbewertet | ✅ | 39 ms |
| C3 Neue Entscheidung während der Berechnung ⇒ vorherige veraltet, Sprache abgebrochen | ✅ | 92 ms |
| C4 Nachbewertung: Empfohlene Aktion ⇒ kein Verlust; Zuordnung der Größe zur nächsten Option | ✅ | 49 ms |
| C5 Fehlerprofil und Latenzübersicht über eine Sitzung | ✅ | 748 ms |
| C6 Unbekannte Version/Typ und widersprüchliche Ereignisse werden verworfen | ✅ | 1 ms |
| C7 Abgeschlossene Hand wird an das Gedächtnis weitergereicht | ✅ | 0 ms |
| C8 Nachanalyse: Entscheidungspunkte aus gespeicherten Trainer-Händen werden nachgespielt und bewertet | ✅ | 812 ms |
| C9 Coach-Karte: nach der eigenen Aktion „gehandelt“, eine abgelehnte neue Entscheidung wird angezeigt (Prüfrunde 3, H-2) | ✅ | 10 ms |
| A2: Side Pots – drei All-ins mit unterschiedlichen Stacks (handgerechnet) | ✅ | 3 ms |
| A2: Nicht gecallter Einsatz wird zurückgegeben, Fold-Gewinn ohne Showdown | ✅ | 1 ms |
| A2: Split Pot – ungerader Chip an den ersten Gewinner links vom Button | ✅ | 0 ms |
| A1-Regeln: Mindest-Raise und Re-Raise-Höhe | ✅ | 1 ms |
| A1-Regeln: Unvollständiger All-in-Raise öffnet das Raisen nicht wieder | ✅ | 0 ms |
| A1-Regeln: Spieler, der noch nicht gehandelt hat, darf nach unvollständigem Raise erhöhen | ✅ | 0 ms |
| A1-Regeln: Heads-up – Button ist Small Blind, handelt preflop zuerst, postflop zuletzt | ✅ | 0 ms |
| A1-Regeln: Check bei offenem Einsatz und Call ohne Einsatz werden abgelehnt | ✅ | 0 ms |
| A3: PokerTrainer-Sicherung wird vollständig importiert und geprüft | ✅ | 42 ms |
| A4: Beschädigte Daten werden mit Fehlermeldung abgelehnt, nichts wird teilweise übernommen | ✅ | 58 ms |
| A1/A5: Simulator – 2.000 Hände ohne Regel- oder Chipfehler, reproduzierbar | ✅ | 1.1 s |
| Prüfbefund H-1: Auszahlungen an Gefoldete und falsche Rückgaben werden erkannt | ✅ | 6 ms |
| Prüfbefund N-2: erzwungene Einsätze und to/allIn-Felder werden vollständig geprüft | ✅ | 1 ms |
| Prüfbefund M-1: kumulierte kurze All-ins ab einem vollen Raise öffnen das Raisen wieder (TDA 49-A) | ✅ | 0 ms |
| Prüfbefund N-1: Heads-up, BB all-in für weniger als den SB – keine Aktion mehr nötig | ✅ | 0 ms |
| I8-1 JSON Lines: Rundreise ohne Verlust, Herkunft ergänzt | ✅ | 62 ms |
| I8-2 Fehlerhafte, unvollständige und fremde Zeilen werden je Zeile gemeldet, gültige trotzdem übernommen | ✅ | 6 ms |
| I8-3 Pseudonymisierung: stabile Pseudonyme je Salz, keine Namen, gültig und importierbar | ✅ | 99 ms |
| I8-4 gzip: verlustfreie Rundreise, deutliche Verdichtung | ✅ | 52 ms |
| C1: 5-Karten-Vollenumeration ergibt die kombinatorischen Kategorienzahlen | ✅ | 1.1 s |
| Bewertung stimmt mit der unabhängigen Referenzbewertung überein (200.000 zufällige 5–7-Karten-Hände) | ✅ | 3.7 s |
| Bewertung: Sonderfälle (Wheel, Steel Wheel, Kicker, Gleichstand) | ✅ | 1 ms |
| C7: Range-Parser und Kombinatorik | ✅ | 9 ms |
| C8: Odds-Formeln auf Referenzfällen | ✅ | 1 ms |
| Exakte Equity: Symmetrie, Summe 1, bekannte Werte | ✅ | 1.2 s |
| Monte Carlo: Methode gekennzeichnet, reproduzierbar mit Seed, Intervall angegeben | ✅ | 54 ms |
| C6: Monte-Carlo-Kalibrierung – 95-%-Intervall überdeckt den exakten Wert in 93–97 % von 400 Läufen | ✅ | 1.4 s |
| Monte Carlo mit Ranges berücksichtigt Card Removal (gegen exakten Wert) | ✅ | 78 ms |
| Board-Textur und Handmerkmale | ✅ | 2 ms |
| Statistik: Wilson, Beta-Posterior, BH, Belastbarkeit, Bruchpunkt | ✅ | 2 ms |
| D1: Szenario 1 – Open, Squeeze/3-Bet, Fold to 3-Bet, C-Bet, Check-Raise, Double Barrel | ✅ | 14 ms |
| D1: Szenario 2 – Limp, Overlimp, Iso, Limp-Call/-Fold, C-Bet, Fold to C-Bet, WTSD/W$SD | ✅ | 6 ms |
| D1: Szenario 3 – Steal, Blind Defense, 4-Bet, Fold to 4-Bet, 5-Bet | ✅ | 1 ms |
| D1: Szenario 4 – Walk: Big Blind ohne Entscheidung hat keine VPIP-Gelegenheit | ✅ | 0 ms |
| D1: Szenario 5 – Heads-up, Delayed C-Bet, Check-Raise am Turn, Blind Defense | ✅ | 1 ms |
| D10: Kennzahlen sind mit und ohne Oracle-Feld identisch | ✅ | 1.2 s |
| D5: Dubletten verändern keine Kennzahl; Konflikte (gleiche ID, anderer Inhalt) werden gemeldet | ✅ | 292 ms |
| D3: Gleicher Name aus zwei Quellen ergibt zwei getrennte Profile | ✅ | 4 ms |
| Inkrementelle Profile = Neuberechnung aus Rohdaten, auch bei Lieferung außer der Reihe | ✅ | 2.7 s |
| D4: SQLite – Profil nach Prozessneustart identisch | ✅ | 436 ms |
| D4: IndexedDB – Profil nach Schließen und erneutem Öffnen identisch | ✅ | 273 ms |
| D6: Manipulierte Rohdaten werden erkannt | ✅ | 182 ms |
| D7: Sicherung und Wiederherstellung – Rundlauf gleich, Manipulation der Sicherung wird abgelehnt | ✅ | 546 ms |
| D8: Migration – unversionierter Speicher und neue Formatversion mit Sicherung davor | ✅ | 177 ms |
| D9: Gezielte Löschung – keine Spur des Spielers in Profilen, Rohdaten und Hypothesen | ✅ | 386 ms |
| Absturz mitten im Schreiben: Cache bleibt konsistent, beim nächsten Öffnen wird aus Rohdaten neu berechnet | ✅ | 312 ms |
| Prüfbefund H-2: Bayes-Glättung – n = 0 ergibt den Prior, Wert liegt im Glaubwürdigkeitsintervall | ✅ | 14 ms |
| Prüfbefund M-2: Raise-Gelegenheiten nur, wenn ein Raise erlaubt ist; Turn-C-Bet nur nach gecallter Flop-C-Bet | ✅ | 0 ms |
| Prüfbefund M-3: erneuter Import derselben PokerTrainer-Sicherung ergibt Dubletten, keine Konflikte | ✅ | 54 ms |
| Prüfbefund M-4: nach Schreibfehler heilt der nächste Import im selben Prozess | ✅ | 165 ms |
| Prüfbefund M-5: verify erkennt fehlende und in Nebenfeldern manipulierte Profile | ✅ | 150 ms |
| Prüfbefund M-6/H-3: Löschmodus "remove-hands" und physische Löschung in der SQLite-Datei | ✅ | 72 ms |
| Prüfbefund M-7/N-4: Sicherung vor Migration ist wiederherstellbar; fehlerhafte Wiederherstellung hinterlässt leeren Speicher | ✅ | 160 ms |
| Prüfbefund N-3: Spieler-IDs mit reserviertem Präfix werden beim Import abgelehnt | ✅ | 1 ms |
| Prüfbefund N-7: gleiche Zeitstempel – Ingest und Neuberechnung ergeben identische Profile | ✅ | 331 ms |
| F1: featurize – Merkmalsvektor, Maske, Situationsschlüssel; action/size werden nicht gelesen | ✅ | 2 ms |
| F2: Keine Leckage – Zeilen ändern sich nicht, wenn spätere Hände hinzukommen; Oracle wird nicht verwendet | ✅ | 733 ms |
| F2b: Keine Leckage aus der laufenden Hand – Profil zur Entscheidung = Profil aus strikt früheren Händen | ✅ | 1.3 s |
| F3: ML-Profil chronologisch; Adapter für Profile aus src/memory/profile.js | ✅ | 153 ms |
| F4: Reproduzierbarer Datensatz-Hash, Splits nach Spieler disjunkt | ✅ | 241 ms |
| F5: Alle Modelle – nur legale Aktionen > 0, Summe 1, JSON-Rundreise ohne Abweichung, API = Zeilenvorhersage | ✅ | 1.7 s |
| F6: Reproduzierbares Training (gleicher Seed ⇒ identische Gewichte) | ✅ | 1.6 s |
| F7: Gradient der maskierten Softmax (logistische Regression) gegen finite Differenzen; L-BFGS auf Rosenbrock | ✅ | 2 ms |
| F8: Logistische Regression gegen scikit-learn (unabhängige Referenz) | ✅ | 1.7 s |
| F9: Modellregister – Übernahme nur mit bestandenen Tests, Rollback, Prüfsumme, Rückfall des Predictors | ✅ | 26 ms |
| F10: Vorhersage-API – ohne Register, mit Gedächtnisprofil, Summen, Latenz < 1 ms | ✅ | 185 ms |
| F11: Kennzahlen auf handgerechnetem Beispiel; Bootstrap deterministisch | ✅ | 1 ms |
| F12: Verhaltensklassifizierung – Wahrscheinlichkeiten je Typ, Summe 1, besser als Gleichverteilung | ✅ | 130 ms |
| F13: Populations-Prior entspricht der Erzeugung (tools/ml/build-prior.js) | ✅ | 769 ms |
| F14: Dateispeicher – Register übersteht Neustart; ausgeliefertes Register models/ unbeschädigt und ladbar | ✅ | 356 ms |
| E1: Limp-Referenzszenario – Schritte 1 bis 8 | ✅ | 1.2 s |
| E2: Selection Bias – 20 von 100 Limps aufgedeckt, 80 bleiben unbekannt | ✅ | 114 ms |
| E5: Hypothesen werden nur mit Daten nach ihrer Entstehung bestätigt | ✅ | 132 ms |
| Mustersuche: findet ein eingebautes Limp-Muster über aufgedeckte Hände ohne vorprogrammierte Regel | ✅ | 50 ms |
| Prüfbefunde K-1/M-8: Entscheidung fällt genau einmal auf dem geplanten Umfang und wird nicht neu berechnet | ✅ | 20 ms |
| R1 (F-1): mlContext.canRaise entspricht der Regel-Engine, wenn der Held heads-up all-in geht | ✅ | 2 ms |
| R2 (F-2): mlContext stimmt für den unmittelbar folgenden Gegner mit dem Trainingskontext (extract.js) überein | ✅ | 463 ms |
| R3 (F-3): zweiter Rollback reaktiviert nicht die zurückgenommene Version | ✅ | 24 ms |
| R4 (F-3): zurückgenommene Version ist ohne neue Annahmeprüfung nicht erneut übernehmbar | ✅ | 9 ms |
| R5 (F-4): Predictor liefert auch bei einem Modell mit NaN-Ausgabe legale Wahrscheinlichkeiten und zählt den Fehler | ✅ | 3 ms |
| R6 (Kontrolle): Rollback überspringt beschädigte Versionen | ✅ | 15 ms |
| S-H1 Call mit kurzem Stack: Pot Odds und Call-EV nur über den gewinnbaren Pot | ✅ | 60 ms |
| S-H2 Side Pot: Royal Flush auf dem Board ⇒ jeder Bet hat denselben EV wie Check | ✅ | 204 ms |
| S-H2b Side-Pot-Call (R18): TT gegen River-Bet in den Side Pot mit kurzem All-in-Gegner wird nicht gefoldet | ✅ | 270 ms |
| S-M1 All-in-Gegner kann nicht folden: P(alle folden) = 0 für jeden Raise | ✅ | 134 ms |
| S-H3 Spieler hinter dem Helden: Call mit QQ am BTN gegen UTG-Open ist nicht ≈ 0 BB | ✅ | 56 ms |
| C-M1 Fold, obwohl Check möglich war, wird bewertet (nicht null) | ✅ | 49 ms |
| C-M2 Nicht angebotene Größe weit weg von jeder Option wird nicht als "Gut" bewertet | ✅ | 52 ms |
| S-M2 ML ohne Profildaten: keine Anpassung mit der Begründung "über den ganzen Unsicherheitsbereich" | ✅ | 35 ms |
| V-M2 Kalibrierung: Ergebnis enthält die Fold-Vorhersage des tatsächlich verwendeten Modells | ✅ | 61 ms |
| V-M1 Test-Pool disjunkt zu dev/devshift; Strategiewechsel liegen innerhalb von R1 (1.000 Hände) | ✅ | 1 ms |
| R3-H1 Rohsicherung einer neueren Speicherversion wird abgelehnt; der Speicher bleibt nutzbar | ✅ | 105 ms |
| R3-M1 SQLite: Fehler am Ende eines Schreibabschnitts ⇒ Rollback und verworfener Cache; Folgeimport bleibt korrekt | ✅ | 492 ms |
| R3-M2 clearAll unter der Sperre: eine zweite Instanz übernimmt keine gelöschten Hände in Profile | ✅ | 89 ms |
| R3-N1 Zwei SQLite-Verbindungen im selben Prozess: kein Stillstand, keine verlorenen Aktualisierungen | ✅ | 466 ms |
| R3-N4 Große Lieferungen werden in Teilen geschrieben; verify während eines Imports meldet keine Scheinabweichungen | ✅ | 506 ms |
| G2-1 AA UTG ungeöffnet: Raise, kein Limp/Fold, kein All-in bei 100 BB | ✅ | 152 ms |
| G2-2 72o UTG ungeöffnet: Fold | ✅ | 76 ms |
| G2-3 Check möglich ⇒ Fold wird nicht angeboten | ✅ | 31 ms |
| G2-4 River mit den Nuts (Royal Flush) wird nicht gecheckt | ✅ | 42 ms |
| G2-5 Nut Flush gegen River-Bet: nie Fold | ✅ | 40 ms |
| G2-6 Alle angebotenen Beträge sind legal | ✅ | 10 ms |
| G2-7 Mehrwege: Equity gegen alle aktiven Gegner (5 Spieler am Flop ⇒ 4 Gegner) | ✅ | 38 ms |
| G2-8 Kurzer Stack (15 BB): All-in wird angeboten, mit AKo am Button gespielt | ✅ | 27 ms |
| G2-9 Ohne Gegnerdaten keine Anpassung (robust) | ✅ | 116 ms |
| G2-10 Eine einzelne Beobachtung genügt nicht für eine Anpassung | ✅ | 213 ms |
| G2-11 Determinismus: gleicher Seed ⇒ gleiche Empfehlung und gleiche EVs | ✅ | 28 ms |
| G2-12 Laufzeit: Mehrwege-Flop mit 1.500 Stichproben unter 2 s | ✅ | 23 ms |
| G2-13 Kennzeichnung: Methode "model", Hinweis "keine gelöste GTO-Strategie" | ✅ | 21 ms |
| G2-14 Verteidigungsanteil: monoton fallend in der Einsatzgröße, Standardgröße ⇒ 1 − f0 | ✅ | 0 ms |
| G2-15 Klassen-Equity-Tabelle: Plausibilität (AA vs. KK ≈ 82 %, Symmetrie) | ✅ | 2 ms |
| G2-16 Gegen einen All-in-Shove (4-Bet-Pot) callt 72o nicht | ✅ | 9 ms |
| G2-17 Unter MIN_N Beobachtungen bleibt das adaptive Modell beim Basiswert; mit Daten Beta-Posterior mit Intervall | ✅ | 1 ms |

## 2. Abgleich mit unabhängigen Referenzen (`npm run test:reference`)

Datum 2026-11-27 06:44, Dauer 33 s, Gesamt: ✅ bestanden.

| ID | Prüfung | Ergebnis | Detail |
|---|---|---|---|
| C9 | Statistische Funktionen gegen scipy (je 300 Zufallsfälle) | ✅ bestanden | betaInc 1.5e-13, betaQuantile 2.0e-14, normalQuantile 1.9e-14, normalCdf 1.9e-15, wilson 1.1e-16, binomialUpper 1.2e-13, binomialLower 8.2e-14 |
| C9b | Randbereiche: relativer Fehler gegen scipy | ✅ bestanden | binomialLower 1.1e-12, binomialUpper 2.9e-13, normalCdf 4.2e-15, normalQuantile 4.8e-11 |
| C4 | Exakte Heads-up-Equity gegen eval7-Enumeration (20 Matchups) | ✅ bestanden | größte Abweichung 1.11e-16, Fehler 0 |
| C5 | Exakte Multiway-Equity gegen Python-Enumeration (6 Matchups, inkl. 3-Wege-Preflop) | ✅ bestanden | größte Abweichung 0.00e+00 |
| C10 | Exakte Range-gegen-Range-Equity gegen Python-Enumeration (5 Fälle) | ✅ bestanden | größte Abweichung 5.55e-17 |
| C3a | Ordnung gegen phevaluator (1.000.000 Hände; ≙ alle Paarvergleiche) | ✅ bestanden | 0 Ordnungsverletzungen zwischen 4798 Rangklassen, 2.4 s |
| C3b | Ordnung gegen treys (200.000 Hände) | ✅ bestanden | 0 Ordnungsverletzungen zwischen 4715 Rangklassen |

## 3. Langläufer (`npm run test:long`)

### C2 – 7-Karten-Vollenumeration (133.784.560 Hände)

✅ bestanden · 2026-11-27T05:45:26.315Z · Node v22.23.5, linux/x64, Version 0.2.0-dev · Laufzeit 3 s

```json
{
 "counts": [
  23294460,
  58627800,
  31433400,
  6461620,
  6180020,
  4047644,
  3473184,
  224848,
  41584
 ],
 "expected": [
  23294460,
  58627800,
  31433400,
  6461620,
  6180020,
  4047644,
  3473184,
  224848,
  41584
 ],
 "total": 133784560,
 "seconds": 3
}
```

### C11 – Performance Equity

✅ bestanden · 2026-11-27T05:45:30.087Z · Node v22.23.5, linux/x64, Version 0.2.0-dev · Laufzeit 3.8 s

```json
{
 "exactHUPreflop": {
  "runs": 15,
  "medianMs": 204.5,
  "p95Ms": 342.7
 },
 "monteCarlo10k": {
  "runs": 40,
  "medianMs": 4.4,
  "p95Ms": 26.1
 },
 "monteCarlo10k3way": {
  "runs": 20,
  "medianMs": 7.7,
  "p95Ms": 21.1
 }
}
```

### A1 – Simulator-Invarianten (≥ 100.000 Hände, 6er und 9er mit Ante)

✅ bestanden · 2026-11-27T05:45:42.174Z · Node v22.23.5, linux/x64, Version 0.2.0-dev · Laufzeit 12.1 s

```json
{
 "hands": 120000,
 "invalid": 0,
 "violations": 0,
 "chipErrors": 0,
 "showdowns": 37429,
 "allIns": 6150,
 "errors": [],
 "seconds": 12.1
}
```

### D2 – Kennzahlen gegen Simulator-Wahrheit (20.000 gegen 200.000 Hände)

✅ bestanden · 2026-11-27T05:46:12.701Z · Node v22.23.5, linux/x64, Version 0.2.0-dev · Laufzeit 30.5 s

```json
{
 "pairs": 177,
 "covered": 172,
 "coverage": 0.9718,
 "misses": [
  "sim/d0 foldToCbetTurn: Stichprobe 0.210 [0.155, 0.277], Wahrheit 0.301",
  "sim/d4 fourBet: Stichprobe 0.116 [0.097, 0.139], Wahrheit 0.143",
  "sim/d4 foldToCbetTurn: Stichprobe 0.074 [0.045, 0.121], Wahrheit 0.126",
  "sim/d5 donkFlop: Stichprobe 0.074 [0.062, 0.089], Wahrheit 0.060",
  "sim/d5 wtsd: Stichprobe 0.724 [0.712, 0.735], Wahrheit 0.704"
 ]
}
```

### D11 – Skalierung: 5.000 Profile, 100.000 Hände (SQLite)

✅ bestanden · 2026-11-27T05:47:59.530Z · Node v22.23.5, linux/x64, Version 0.2.0-dev · Laufzeit 106.8 s

```json
{
 "profiles": 5000,
 "hands": 100000,
 "generateSeconds": 7.3,
 "ingestSeconds": 72,
 "ingestPerHandMs": 0.72,
 "profileColdMs": {
  "median": 0.358,
  "p95": 0.566
 },
 "profileWarmMs": {
  "median": 0.107,
  "p95": 0.212
 },
 "handHistoryMs": {
  "median": 1.57,
  "p95": 2.66
 },
 "verifySeconds": 22.5,
 "verifyOk": true,
 "dbMB": 370.5
}
```

### E3 – Strategiewechsel-Erkennung (20 Wechsler, 200 stationär)

✅ bestanden · 2026-11-27T05:49:01.301Z · Node v22.23.5, linux/x64, Version 0.2.0-dev · Laufzeit 61.8 s

```json
{
 "shiftPlayers": 20,
 "detected": 19,
 "recall": 0.95,
 "stationaryPlayers": 200,
 "falseAlarms": 1,
 "falseAlarmRate": 0.005,
 "falseAlarmCI95": [
  0.0009,
  0.0278
 ],
 "handsPerPlayer": 3000,
 "details": [
  "Fehlalarm sim/stat155: wtsd (2LLR 22.03 > 21.47, Δ 0.148)",
  "nicht erkannt sim/chg16"
 ]
}
```

### E4 – Automatische Mustersuche (84 Musterspieler, 84 Zufallsspieler)

✅ bestanden · 2026-11-27T05:55:42.222Z · Node v22.23.5, linux/x64, Version 0.2.0-dev · Laufzeit 400.9 s

```json
{
 "strictUpperBoundMet": false,
 "randomFindingCI95": [
  0.0066,
  0.0827
 ],
 "handsPerTable": 20000,
 "patternPlayers": 84,
 "found": 84,
 "recall": 1,
 "randomPlayers": 84,
 "randomWithFinding": 2,
 "randomFindingRate": 0.023809523809523808,
 "testsTotal": 967211,
 "notes": [
  "sim/rnd92: In Situation Turn/gegen Bet mit pos=UTG & ip=true: raise 24 % statt 13 % (n = 303 gegen 2318) (q 2.47e-2)",
  "sim/rnd110: In Situation Preflop/nach Limp, Check möglich mit nOppB=3+: check 37 % statt 62 % (n = 81 gegen 1326) (q 1.30e-2)"
 ]
}
```

### G1 – Basismodell vs. adaptives Modell gegen bekannte Wahrheit

ℹ️ Auswertung · 2026-11-27T05:55:54.048Z · Node v22.23.5, linux/x64, Version 0.2.0-dev · Laufzeit 11.8 s

```json
{
 "kind": "Auswertung (kein Abnahmekriterium)",
 "method": "model",
 "withPattern": {
  "scenarios": 30,
  "decisionsDiffer": 0,
  "meanEvShiftCallBB": 0.084,
  "meanEvShiftIsoBB": -0.334,
  "lossBaseBB": 0,
  "lossAdaptiveBB": 0,
  "rows": [
   "2h2d 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "2h2d 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "2h2d 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "3h3d 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "3h3d 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "3h3d 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "4h4d 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "4h4d 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "4h4d 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "5h5d 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "5h5d 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "5h5d 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "6h6d 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "6h6d 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "6h6d 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "7h7d 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "7h7d 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "7h7d 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "8h8d 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "8h8d 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "8h8d 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "Ah5h 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "Ah5h 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "Ah5h 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "KhJd 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "KhJd 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "KhJd 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "Th9h 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "Th9h 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "Th9h 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)"
  ]
 },
 "patternGone": {
  "scenarios": 30,
  "decisionsDiffer": 0,
  "meanEvShiftCallBB": 0.084,
  "meanEvShiftIsoBB": -0.334,
  "lossBaseBB": 0,
  "lossAdaptiveBB": 0,
  "rows": [
   "2h2d 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "2h2d 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "2h2d 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "3h3d 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "3h3d 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "3h3d 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "4h4d 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "4h4d 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "4h4d 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "5h5d 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "5h5d 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "5h5d 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "6h6d 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "6h6d 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "6h6d 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "7h7d 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "7h7d 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "7h7d 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "8h8d 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "8h8d 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "8h8d 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "Ah5h 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "Ah5h 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "Ah5h 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "KhJd 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "KhJd 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "KhJd 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adap
```

### E6 – Nullsimulation der Hypothesenprüfung (400 Läufe)

✅ bestanden · 2026-11-27T05:56:21.938Z · Node v22.23.5, linux/x64, Version 0.2.0-dev · Laufzeit 27.9 s

```json
{
 "runs": 400,
 "statusAtEnd": {
  "nicht bestätigt": 385,
  "gestützt": 7,
  "widerlegt": 8
 },
 "supportedRate": 0.0175,
 "supportedCI95": [
  0.0085,
  0.0357
 ],
 "everSupportedRate": 0.0175,
 "everSupportedCI95": [
  0.0085,
  0.0357
 ]
}
```

### AX – Regel-Querprüfung gegen die PokerTrainer-Engine (3.000 Hände)

✅ bestanden · 2026-11-27T05:56:43.838Z · Node v22.23.5, linux/x64, Version 0.2.0-dev · Laufzeit 2.4 s

```json
{
 "pokertrainer": {
  "hands": 3000,
  "errors": 0,
  "showdowns": 999,
  "sidePots": 53,
  "splitPots": 26,
  "allIns": 710
 },
 "imported": 3000,
 "rejected": 0,
 "firstErrors": []
}
```

## 4. Strategische Validierung (präregistriert, `docs/STRATEGIE_VALIDIERUNG.md`)

Laufplan und Kriterien: `docs/STRATEGIE_VALIDIERUNG.md` (mit Nachtrag 1); Bewertung je Kriterium: `docs/STRATEGIE_BERICHT.md`. R2 (Engine 0.2.0) wurde nach Prüfrunde 3 abgebrochen (Teilausgaben `strategy/R2*-abgebrochen.log`); R3 (1.000.000 Hände je Variante) nicht ausgeführt.

### R1 (Pool test, Engine 0.2.0, 10 × 1.000 Hände)

Pool `test`, 10 Tische × 1000 Hände, 600 Stichproben je Entscheidung, Blöcke à 250 Hände, Datum 2026-11-26T23:52:28.109Z.

| Variante | BB/100 | 95-%-KI | SD/Hand | Entscheidungen | ungültig | unzulässig | Chip-Fehler | angepasst | ms p95 / max | River-Fehlerrate | Fold-Vorhersage (vorhergesagt / beobachtet, Brier) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| tag | 57.0 | [26.6; 87.4] | 16.4 | 0 | 0 | 0 | 0 | 0 | – | – | – |
| pai-010 | 45.7 | [8.7; 82.7] | 22.7 | 2041 | 0 | 0 | 0 | 0 | 3.97 / 28.3 | – | – |
| pai-base | 124.2 | [75.6; 172.7] | 26.3 | 15683 | 0 | 0 | 0 | 0 | 5.29 / 23.8 | 22.2 % (293) | 0.397 / 0.2637, 0.2086 |
| pai-adaptive | 145.3 | [95.1; 195.4] | 24.8 | 14723 | 0 | 0 | 0 | 2990 | 16.23 / 47.2 | 17.5 % (245) | 0.4011 / 0.2815, 0.2134 |
| pai-robust | 168.8 | [119.5; 218.2] | 25.6 | 15415 | 0 | 0 | 0 | 667 | 16.2 / 56.6 | 17.0 % (294) | 0.4004 / 0.2712, 0.2113 |
| pai-robust-ml | 209.4 | [160.9; 257.9] | 25.6 | 15694 | 0 | 0 | 0 | 1879 | 16.33 / 84.6 | 17.1 % (299) | 0.3818 / 0.3007, 0.216 |

| Gepaarter Vergleich | Differenz BB/100 | 95-%-KI |
|---|---|---|
| pai-010 − tag | -11.3 | [-44.7; 22.1] |
| pai-base − tag | 67.2 | [21.6; 112.8] |
| pai-adaptive − tag | 88.3 | [34.0; 142.6] |
| pai-robust − tag | 111.9 | [62.1; 161.7] |
| pai-robust-ml − tag | 152.4 | [102.6; 202.2] |
| pai-robust − pai-base | 44.7 | [12.3; 77.1] |
| pai-adaptive − pai-base | 21.1 | [-29.6; 71.8] |
| pai-robust-ml − pai-robust | 40.5 | [1.4; 79.7] |

BB/100 je Tisch:

| Tisch | Gegner | tag | pai-010 | pai-base | pai-adaptive | pai-robust | pai-robust-ml |
|---|---|---|---|---|---|---|---|
| 0 | t1,t2,t3,t4,t5 | 13.8 | -16.3 | 208.6 | 211.3 | 208.1 | 325.8 |
| 1 | u1,u2,u3,u4,u5 | 81.2 | 88.1 | 153.4 | 158.6 | 234.4 | 264.6 |
| 2 | t1,t2,t3,t4,t5 | 68.2 | 190.7 | -72.3 | 86.5 | 35.1 | 49.9 |
| 3 | u1,u2,u3,u4,u5 | 49.6 | -9.4 | 196.7 | 166.2 | 170.7 | 287.8 |
| 4 | t1,t2,t3,t4,t5 | 81.3 | 18.5 | 183.0 | 197.4 | 262.8 | 280.9 |
| 5 | u1,u2,u3,u4,u5 | -38.3 | -81.8 | 69.0 | 103.0 | 84.7 | 133.0 |
| 6 | t1,t2,t3,t4,t5 | 104.3 | 126.9 | 154.0 | 159.9 | 152.4 | 130.1 |
| 7 | u1,u2,u3,u4,u5 | 119.6 | 38.4 | 162.0 | 201.6 | 207.8 | 301.4 |
| 8 | t1,t2,t3,t4,t5 | 65.5 | 66.4 | 21.3 | 34.4 | 113.1 | 74.6 |
| 9 | u1,u2,u3,u4,u5 | 24.5 | 35.1 | 165.9 | 133.6 | 219.3 | 245.7 |

### R1b (Pool test, Engine 0.2.1, 10 × 1.000 Hände)

Pool `test`, 10 Tische × 1000 Hände, 600 Stichproben je Entscheidung, Blöcke à 250 Hände, Datum 2026-11-27T00:48:50.051Z.

| Variante | BB/100 | 95-%-KI | SD/Hand | Entscheidungen | ungültig | unzulässig | Chip-Fehler | angepasst | ms p95 / max | River-Fehlerrate | Fold-Vorhersage (vorhergesagt / beobachtet, Brier) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| tag | 57.0 | [26.6; 87.4] | 16.4 | 0 | 0 | 0 | 0 | 0 | – | – | – |
| pai-010 | 45.7 | [8.7; 82.7] | 22.7 | 2041 | 0 | 0 | 0 | 0 | 6 / 44.1 | – | – |
| pai-base | 139.9 | [97.0; 182.8] | 25.7 | 15722 | 0 | 0 | 0 | 0 | 8.01 / 31.4 | 25.7 % (265) | 0.3975 / 0.2637, 0.2085 |
| pai-adaptive | 153.7 | [101.1; 206.3] | 24.7 | 14802 | 0 | 0 | 0 | 3009 | 25.32 / 82.5 | 19.9 % (216) | 0.4029 / 0.2804, 0.2117 |
| pai-robust | 179.2 | [133.9; 224.5] | 25.7 | 15475 | 0 | 0 | 0 | 666 | 24.65 / 87.4 | 20.8 % (264) | 0.4005 / 0.2714, 0.211 |
| pai-robust-ml | 207.8 | [160.9; 254.7] | 25.4 | 15679 | 0 | 0 | 0 | 1177 | 26.08 / 74.4 | 22.1 % (240) | 0.3923 / 0.2856, 0.2072 |

| Gepaarter Vergleich | Differenz BB/100 | 95-%-KI |
|---|---|---|
| pai-010 − tag | -11.3 | [-44.7; 22.1] |
| pai-base − tag | 83.0 | [39.0; 126.9] |
| pai-adaptive − tag | 96.7 | [42.7; 150.8] |
| pai-robust − tag | 122.2 | [76.5; 167.9] |
| pai-robust-ml − tag | 150.8 | [103.4; 198.2] |
| pai-robust − pai-base | 39.2 | [5.2; 73.3] |
| pai-adaptive − pai-base | 13.8 | [-30.2; 57.8] |
| pai-robust-ml − pai-robust | 28.6 | [-6.3; 63.5] |
| pai-robust − pai-adaptive | 25.5 | [-16.6; 67.5] |
| pai-robust − pai-010 | 133.5 | [76.3; 190.7] |

BB/100 je Tisch:

| Tisch | Gegner | tag | pai-010 | pai-base | pai-adaptive | pai-robust | pai-robust-ml |
|---|---|---|---|---|---|---|---|
| 0 | t1,t2,t3,t4,t5 | 13.8 | -16.3 | 250.1 | 259.8 | 208.7 | 276.2 |
| 1 | u1,u2,u3,u4,u5 | 81.2 | 88.1 | 160.3 | 155.4 | 244.1 | 270.5 |
| 2 | t1,t2,t3,t4,t5 | 68.2 | 190.7 | -46.5 | 107.6 | 60.4 | 159.4 |
| 3 | u1,u2,u3,u4,u5 | 49.6 | -9.4 | 188.0 | 119.7 | 188.7 | 201.9 |
| 4 | t1,t2,t3,t4,t5 | 81.3 | 18.5 | 148.9 | 215.0 | 248.1 | 261.9 |
| 5 | u1,u2,u3,u4,u5 | -38.3 | -81.8 | 104.7 | 89.6 | 94.4 | 138.3 |
| 6 | t1,t2,t3,t4,t5 | 104.3 | 126.9 | 205.1 | 186.3 | 178.1 | 145.0 |
| 7 | u1,u2,u3,u4,u5 | 119.6 | 38.4 | 162.0 | 197.0 | 207.8 | 291.5 |
| 8 | t1,t2,t3,t4,t5 | 65.5 | 66.4 | 38.0 | 44.2 | 139.5 | 85.7 |
| 9 | u1,u2,u3,u4,u5 | 24.5 | 35.1 | 188.8 | 162.5 | 222.2 | 247.6 |

### R1c (Pool test2, Engine 0.2.1, 10 × 1.000 Hände)

Pool `test2`, 10 Tische × 1000 Hände, 600 Stichproben je Entscheidung, Blöcke à 250 Hände, Datum 2026-11-27T00:48:50.057Z.

| Variante | BB/100 | 95-%-KI | SD/Hand | Entscheidungen | ungültig | unzulässig | Chip-Fehler | angepasst | ms p95 / max | River-Fehlerrate | Fold-Vorhersage (vorhergesagt / beobachtet, Brier) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| tag | 16.6 | [-7.2; 40.3] | 12.8 | 0 | 0 | 0 | 0 | 0 | – | – | – |
| pai-010 | 13.6 | [-12.4; 39.7] | 14.2 | 551 | 0 | 0 | 0 | 0 | 10.44 / 23.9 | – | – |
| pai-base | 56.0 | [12.1; 99.8] | 22.5 | 14591 | 0 | 0 | 0 | 0 | 7.5 / 38.1 | 25.7 % (214) | 0.4348 / 0.3616, 0.2282 |
| pai-adaptive | 85.0 | [38.7; 131.3] | 22.2 | 15233 | 0 | 0 | 0 | 3169 | 23.83 / 79.3 | 28.2 % (255) | 0.4365 / 0.3714, 0.2289 |
| pai-robust | 64.8 | [20.6; 109.1] | 21.7 | 14609 | 0 | 0 | 0 | 264 | 23.54 / 77 | 27.8 % (234) | 0.4368 / 0.367, 0.2286 |
| pai-robust-ml | 83.5 | [51.4; 115.6] | 20.4 | 14803 | 0 | 0 | 0 | 878 | 26.42 / 80.6 | 24.3 % (239) | 0.4396 / 0.3813, 0.2299 |

| Gepaarter Vergleich | Differenz BB/100 | 95-%-KI |
|---|---|---|
| pai-010 − tag | -2.9 | [-15.4; 9.5] |
| pai-base − tag | 39.4 | [-2.0; 80.7] |
| pai-adaptive − tag | 68.4 | [24.6; 112.2] |
| pai-robust − tag | 48.3 | [8.5; 88.0] |
| pai-robust-ml − tag | 67.0 | [32.5; 101.4] |
| pai-robust − pai-base | 8.9 | [-9.3; 27.1] |
| pai-adaptive − pai-base | 29.0 | [-10.7; 68.7] |
| pai-robust-ml − pai-robust | 18.7 | [-6.6; 44.0] |
| pai-robust − pai-adaptive | -20.1 | [-54.9; 14.6] |
| pai-robust − pai-010 | 51.2 | [9.5; 92.9] |

BB/100 je Tisch:

| Tisch | Gegner | tag | pai-010 | pai-base | pai-adaptive | pai-robust | pai-robust-ml |
|---|---|---|---|---|---|---|---|
| 0 | w1,w2,w3,w4,w5 | 26.3 | 24.8 | 117.9 | 140.4 | 121.4 | 106.8 |
| 1 | x1,x2,x3,x4,x5 | 77.3 | 92.8 | 160.0 | 189.3 | 172.8 | 157.1 |
| 2 | w1,w2,w3,w4,w5 | 20.1 | 23.3 | 7.6 | 48.9 | 10.3 | 26.9 |
| 3 | x1,x2,x3,x4,x5 | 37.5 | 9.1 | 197.4 | 127.6 | 192.9 | 189.7 |
| 4 | w1,w2,w3,w4,w5 | 98.7 | 65.9 | 108.9 | 44.3 | 100.5 | 112.4 |
| 5 | x1,x2,x3,x4,x5 | -28.5 | -30.4 | 65.4 | 73.8 | 25.9 | 79.5 |
| 6 | w1,w2,w3,w4,w5 | -35.2 | -35.0 | -19.6 | 101.7 | 19.0 | 39.0 |
| 7 | x1,x2,x3,x4,x5 | 8.4 | 20.1 | -23.0 | 75.8 | 29.7 | 40.1 |
| 8 | w1,w2,w3,w4,w5 | -13.8 | 0.5 | -40.9 | 10.8 | -40.9 | -7.3 |
| 9 | x1,x2,x3,x4,x5 | -25.1 | -34.8 | -14.3 | 37.4 | 16.9 | 91.1 |

### R2c (Pool test2, Engine 0.2.1, 10 × 10.000 Hände, aus drei Teilläufen zusammengeführt)

Pool `test2`, 10 Tische × 10000 Hände, 600 Stichproben je Entscheidung, Blöcke à 250 Hände, Datum 2026-11-27T01:04:55.252Z.

| Variante | BB/100 | 95-%-KI | SD/Hand | Entscheidungen | ungültig | unzulässig | Chip-Fehler | angepasst | ms p95 / max | River-Fehlerrate | Fold-Vorhersage (vorhergesagt / beobachtet, Brier) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| tag | 11.0 | [2.9; 19.2] | 13.0 | 0 | 0 | 0 | 0 | 0 | – | – | – |
| pai-010 | 7.4 | [-1.2; 15.9] | 13.4 | 4302 | 0 | 0 | 0 | 0 | 4.69 / 20.5 | – | – |
| pai-base | 39.3 | [25.2; 53.4] | 22.4 | 146423 | 0 | 0 | 0 | 0 | 7.82 / 72 | 27.2 % (2294) | 0.4351 / 0.3552, 0.229 |
| pai-adaptive | 79.2 | [65.3; 93.1] | 21.6 | 150385 | 0 | 0 | 0 | 33605 | 25.87 / 126 | 25.0 % (2505) | 0.4336 / 0.3806, 0.2313 |
| pai-robust | 67.8 | [54.0; 81.5] | 21.6 | 146874 | 0 | 0 | 0 | 4599 | 51.13 / 482.8 | 25.6 % (2492) | 0.4363 / 0.3642, 0.2299 |
| pai-robust-ml | 87.9 | [74.8; 100.9] | 20.5 | 147498 | 0 | 0 | 0 | 8460 | 53.52 / 1297.2 | 25.6 % (2390) | 0.4374 / 0.3768, 0.2311 |

| Gepaarter Vergleich | Differenz BB/100 | 95-%-KI |
|---|---|---|
| pai-robust − tag | 56.7 | [43.2; 70.3] |
| pai-base − tag | 28.2 | [14.6; 41.9] |
| pai-adaptive − tag | 68.2 | [54.2; 82.2] |
| pai-010 − tag | -3.7 | [-6.7; -0.6] |
| pai-robust-ml − tag | 76.8 | [64.0; 89.7] |
| pai-robust − pai-base | 28.5 | [21.5; 35.5] |
| pai-adaptive − pai-base | 39.9 | [28.3; 51.5] |
| pai-robust − pai-adaptive | -11.4 | [-22.2; -0.6] |
| pai-robust-ml − pai-robust | 20.1 | [12.8; 27.4] |
| pai-robust − pai-010 | 60.4 | [46.8; 74.0] |

BB/100 je Tisch:

| Tisch | Gegner | tag | pai-010 | pai-base | pai-adaptive | pai-robust | pai-robust-ml |
|---|---|---|---|---|---|---|---|
| 0 | w1,w2,w3,w4,w5 | 38.4 | 38.4 | 63.2 | 74.9 | 80.2 | 89.3 |
| 1 | x1,x2,x3,x4,x5 | 19.1 | 17.5 | 42.3 | 120.3 | 91.1 | 101.1 |
| 2 | w1,w2,w3,w4,w5 | 11.6 | 0.3 | 51.4 | 89.0 | 61.9 | 90.0 |
| 3 | x1,x2,x3,x4,x5 | 20.6 | 19.4 | 65.3 | 85.1 | 108.3 | 119.5 |
| 4 | w1,w2,w3,w4,w5 | 12.1 | -0.8 | 39.5 | 57.7 | 44.4 | 60.7 |
| 5 | x1,x2,x3,x4,x5 | 16.5 | 11.6 | 67.8 | 120.7 | 105.7 | 147.0 |
| 6 | w1,w2,w3,w4,w5 | -7.6 | -3.3 | 27.1 | 74.7 | 54.0 | 67.2 |
| 7 | x1,x2,x3,x4,x5 | -4.4 | -7.3 | -2.4 | 63.4 | 39.4 | 67.5 |
| 8 | w1,w2,w3,w4,w5 | 4.6 | 4.5 | 19.9 | 41.8 | 40.8 | 58.5 |
| 9 | x1,x2,x3,x4,x5 | -0.6 | -6.4 | 18.8 | 64.2 | 52.1 | 77.9 |

## 5. Gegnergedächtnis über die Zeit (`tools/memory-scenarios.js`)

7/9 bestanden, 2026-11-27T00:06:12.928Z.

| Szenario | Kriterium (vorab festgelegt) | Ergebnis | Messwerte |
|---|---|---|---|
| S1 | stabil: kein Wechselalarm in 9 Kennzahlen; |jüngst − gesamt| ≤ 0,05 für VPIP und PFR | ✅ bestanden | {"alarms":[],"diffVpip":0.007,"diffPfr":0.002} |
| S2 | abrupter Wechsel bei Hand 1.000: Alarm bei VPIP oder PFR, Bruchstelle innerhalb ±150 Händen; 600 Hände danach liegt die jüngste Rate näher am neuen Verhalten als die Gesamtrate | ✅ bestanden | {"alarms":["vpip@1000","pfr@993"],"vpipAfter":0.254,"recent":0.214,"lifetime":0.166} |
| S3 | allmählicher Wechsel über 2.000 Hände: am Ende liegt die jüngste PFR-Rate näher an der Rate des letzten Viertels als die Gesamtrate | ✅ bestanden | {"lastQuarterPfr":0.215,"recent":0.195,"lifetime":0.14,"alarms":["vpip","pfr","rfi","threeBet"]} |
| S4 | Zufallsspieler (2.000 Hände): kein Wechselalarm in 9 Kennzahlen | ✅ bestanden | {"alarms":[]} |
| S5 | sehr wenige Beobachtungen (10 Hände): alle Modellparameter bleiben beim Basiswert, keine Kennzahl „belastbar“ | ✅ bestanden | {"hands":10,"adaptedParams":0,"strong":[]} |
| S6 | widersprüchliche Historie (Nit 800 Hände, dann Maniac): Alarm bei PFR; jüngste PFR 400 Hände nach dem Wechsel > 2 × Gesamt-PFR der ersten Phase | ✅ bestanden | {"alarmPfr":true,"pfrPhase1":0.098,"recentPfr":0.229,"lifetimePfr":0.166} |
| S7 | Rückkehr nach 120 Tagen Pause mit neuem Verhalten: Sitzungszähler ≥ 2, zeitgewichtete Gelegenheiten vor der Rückkehr ≤ 5 % der Gesamtzahl; nach 300 neuen Händen liegt die zeitgewichtete VPIP näher am neuen Verhalten als die Gesamtrate | ❌ nicht bestanden | {"sessions":6,"timedShareBeforeReturn":0.0617,"newVpip":0.422,"timed":0.389,"lifetime":0.22} |
| S8 | erweitertes Limp-Szenario (Premium-Limps 85 %): Mustersuche findet „Limp ⇒ starke Hand“ (FDR 5 %), Hypothese im Holdout „gestützt“, Range-Modell gewichtet AA nach Limp mit ≥ 0,5 | ❌ nicht bestanden | {"tests":2718,"limpFindings":["c⇒strong: 0.110 gegen 0.286","c⇒medium: 0.553 gegen 0.325"],"finding":null,"holdoutStatus":null,"rangeWeightAA":0.85} |
| S9 | Selektionsverzerrung: Hypothese über Starthände nennt den Anteil bekannter Karten (< 1) und einen Hinweis | ✅ bestanden | {"knownShare":0.157,"selectionBias":"Nur 34 von 217 relevanten Fällen haben bekannte Karten; Aussagen über die übrigen 183 Fälle sind nicht belegt."} |

## 6. Skalierung (`tools/scale-test.js`)

| Hände | Spieler | Erzeugung s | Import s | Hände/s | Profile | Profilabruf ms (Median/p95) | Prüfung | DB MB | JSON Lines gzip (2.000 Hände) | Spitzen-RSS MB | Ergebnis |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 30000 | 5000 | 3.1 | 13.6 | 2214 | 4800 | 0.231 / 3.86 | vollständig ok (21.7 s) | 143.4 | 2.86 → 0.16 MB (×18.2) | 1082 | ✅ bestanden |
| 100000 | 5000 | 9.8 | 77.1 | 1297 | 4800 | 0.404 / 2.015 | vollständig ok (63 s) | 383.3 | 2.86 → 0.16 MB (×18.2) | 2665 | ✅ bestanden |
| 1000000 | 5000 | 135.5 | 1177.9 | 849 | 4800 | 0.837 / 1.597 | Prüfsummen/Gültigkeit ok (350.5 s) | 3148.6 | 2.86 → 0.16 MB (×18.2) | 3274 | ✅ bestanden |

## 7. Oberflächentest (`npm run test:e2e`)

31/31 bestanden, 2026-11-27T07:10:47.524Z.

| Prüfung | Ergebnis | Detail |
|---|---|---|
| Dashboard gerendert | ✅ |  |
| Beispielsituation berechnet | ✅ | {"status":"angezeigt","ms":287.20000000018626,"best":"Fold"} |
| Latenz ≤ 2 s | ✅ | 287 ms |
| ML-Fold-Schätzung standardmäßig aktiv und geladen | ✅ | {"on":true,"info":"ensemble-v8 (active)"} |
| Hände über die Schnittstelle im Gedächtnis | ✅ | 30 |
| Schnittstellen-Latenz p95 ≤ 2 s | ✅ | Median 49 ms, max 96 ms |
| Nach der Aktion keine „Empfehlung“ mehr für die alte Situation | ✅ | Vergangen – du hast gehandelt (Gut, EV-Verlust 0,00 BB) · Preflop · ge |
| Live-Region für Screenreader gefüllt | ✅ | Empfehlung: Fold |
| Eigener Spieler nicht als Gegner gezählt (5 Gegner) | ✅ | 5 Gegner |
| Nachbewertung nach „acted“ | ✅ | 12 |
| Veraltete Empfehlung wird nicht als aktuell angezeigt | ✅ |  |
| Ansicht dashboard (Kompakt) | ✅ | Gegnergedächtnis 30 Hände · 5 Gegner Coach-Entscheidungen 14 |
| Ansicht dashboard (Experte) | ✅ | Gegnergedächtnis 30 Hände · 5 Gegner Coach-Entscheidungen 14 |
| Ansicht coach (Kompakt) | ✅ |  Sprachausgabe Modell  robust (Standard) nur Basismodell ada |
| Ansicht coach (Experte) | ✅ |  Sprachausgabe Tempo  Modell  robust (Standard) nur Basismod |
| Ansicht analyse (Kompakt) | ✅ | Bewertungen dieser Sitzung Fehler 3 Kleiner Fehler 3 Gut 7 P |
| Ansicht analyse (Experte) | ✅ | Bewertungen dieser Sitzung Fehler 3 Kleiner Fehler 3 Gut 7 P |
| Ansicht memory (Kompakt) | ✅ | 5 Gegner Name	Hände	zuletzt Quirin	30	1.1.1970, 01:00:00 Alm |
| Ansicht memory (Experte) | ✅ | 5 Gegner Name	Hände	zuletzt Quirin	30	1.1.1970, 01:00:00 Alm |
| Ansicht ml (Kompakt) | ✅ | Modellregister (Modul F) · aktiv: ensemble-v8 Version	Modell |
| Ansicht ml (Experte) | ✅ | Modellregister (Modul F) · aktiv: ensemble-v8 Version	Modell |
| Ansicht data (Kompakt) | ✅ | Speicher  IndexedDB (dieser Browser)  30 Hände · belegt 0,3  |
| Ansicht data (Experte) | ✅ | Speicher  IndexedDB (dieser Browser)  30 Hände · belegt 0,3  |
| Ansicht system (Kompakt) | ✅ | Versionen  PAI 0.2.0-dev (Entwicklungsfassung) · Engine pai- |
| Ansicht system (Experte) | ✅ | Versionen  PAI 0.2.0-dev (Entwicklungsfassung) · Engine pai- |
| Import Trainer-Sicherung | ✅ | 08:10:32 Import pokertrainer-sicherung.json: 15 neu, 0 Dubletten, 0 Konflikte (gleiche ID, anderer Inhalt – nicht übernommen), 0 abgelehnt |
| Integritätsprüfung | ✅ | In Ordnung: 45 Hände, Profile und Index stimmen mit den Rohdaten überein. |
| Nachanalyse | ✅ | 76 Zeilen |
| Nach Neustart: Gedächtnis und Fehlerprofil erhalten | ✅ | {"hands":45,"err":2} |
| Smartphone mit Inhalt: kein horizontaler Überlauf (alle Ansichten, beide Darstellungen) | ✅ | 0 px |
| Keine Konsolenfehler | ✅ |  |

## 8. Modul F (Machine Learning) und Modul B (Computer Vision, offline)

Modul F: Abschlusslauf 2026-11-26T23:44:45.954Z, Modus final, aktives Modell laut Register: siehe `docs/MODELLREGISTER.md`; vollständiger Bericht `tests/results/ml/REPORT.md`.

Modul B: 12/14 Kriterien bestanden (2026-11-27T00:53:39+01:00); Bericht `tests/results/vision/REPORT.md`.

| Kriterium | Beschreibung | Schwelle | Wert | Ergebnis |
|---|---|---|---|---|
| K1 | Saubere Testbilder: vollständig richtig erkannte unverdeckte offene Karten | >= 0.99 | 1 | ✅ bestanden |
| K2 | Standard-Testsplit: vollständig richtig erkannte unverdeckte offene Karten | >= 0.97 | 0.98685 | ✅ bestanden |
| K3 | Standard-Testsplit: Fehlerrate akzeptierter Merkmale (Maximum aus Rang und Farbe) | <= 0.005 | 0.00077 | ✅ bestanden |
| K4 | Test + Robustheit: erfundene Karten (akzeptierte Angaben ohne Sollkarte oder auf Rückseiten) | <= 0 | 0 | ✅ bestanden |
| K5 | Test + Robustheit: akzeptierte Angaben zu vollständig verdeckten Karten | <= 0 | 0 | ✅ bestanden |
| K6 | Standard-Testsplit: ECE der Sicherheit (Maximum aus Rang und Farbe) | <= 0.03 | 0.0023 | ✅ bestanden |
| K7 | Robustheitssplit: Fehlerrate akzeptierter Merkmale je Bedingung (Maximum) | <= 0.02 | 0 | ✅ bestanden |
| K8 | Pot (Standard-Testsplit, unverdeckt): richtig gelesen | >= 0.95 | 0.92627 | ❌ nicht bestanden |
| K9 | Pot (Test + Robustheit): Fehlerrate akzeptierter Pot-Werte | <= 0.005 | 0.00735 | ❌ nicht bestanden |
| K10 | Laufzeit je Bild (gewähltes Verfahren, Standard-Testsplit): Median in ms | <= 300 | 81.1 | ✅ bestanden |
| K11 | Laufzeit je Bild: 95-%-Quantil in ms | <= 1000 | 234.6 | ✅ bestanden |
| K12 | Speicher eines Erkennungsaufrufs (größtes Testbild, tracemalloc) in MB | <= 250 | 85.9 | ✅ bestanden |
| K13 | Reale Bildschirmfotos des eigenen Trainers: falsch akzeptierte Werte | <= 0 | 0 | ✅ bestanden |
| K14 | Prüfsummen: abweichende oder fehlende Bilder | <= 0 | 0 | ✅ bestanden |
