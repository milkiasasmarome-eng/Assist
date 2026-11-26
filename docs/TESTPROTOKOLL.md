# Testprotokoll

Erzeugt von `tools/report.js` am 2026-11-26 21:36 UTC aus den Ergebnisdateien in `tests/results/`. Nicht ausgeführte Tests erscheinen nicht und gelten als nicht geprüft.

## 1. Unit- und Integrationstests (`npm test`)

Ergebnis: **57 bestanden, 0 fehlgeschlagen** von 57 (Dauer 9.3 s).

| Test | Ergebnis | Dauer |
|---|---|---|
| J1: Entscheidungsdatensatz besteht die Formatprüfung, Manipulation und Oracle-Leck werden erkannt | ✅ | 31 ms |
| A2: Side Pots – drei All-ins mit unterschiedlichen Stacks (handgerechnet) | ✅ | 2 ms |
| A2: Nicht gecallter Einsatz wird zurückgegeben, Fold-Gewinn ohne Showdown | ✅ | 0 ms |
| A2: Split Pot – ungerader Chip an den ersten Gewinner links vom Button | ✅ | 0 ms |
| A1-Regeln: Mindest-Raise und Re-Raise-Höhe | ✅ | 0 ms |
| A1-Regeln: Unvollständiger All-in-Raise öffnet das Raisen nicht wieder | ✅ | 0 ms |
| A1-Regeln: Spieler, der noch nicht gehandelt hat, darf nach unvollständigem Raise erhöhen | ✅ | 0 ms |
| A1-Regeln: Heads-up – Button ist Small Blind, handelt preflop zuerst, postflop zuletzt | ✅ | 0 ms |
| A1-Regeln: Check bei offenem Einsatz und Call ohne Einsatz werden abgelehnt | ✅ | 0 ms |
| A3: PokerTrainer-Sicherung wird vollständig importiert und geprüft | ✅ | 16 ms |
| A4: Beschädigte Daten werden mit Fehlermeldung abgelehnt, nichts wird teilweise übernommen | ✅ | 36 ms |
| A1/A5: Simulator – 2.000 Hände ohne Regel- oder Chipfehler, reproduzierbar | ✅ | 503 ms |
| Prüfbefund H-1: Auszahlungen an Gefoldete und falsche Rückgaben werden erkannt | ✅ | 1 ms |
| Prüfbefund N-2: erzwungene Einsätze und to/allIn-Felder werden vollständig geprüft | ✅ | 0 ms |
| Prüfbefund M-1: kumulierte kurze All-ins ab einem vollen Raise öffnen das Raisen wieder (TDA 49-A) | ✅ | 0 ms |
| Prüfbefund N-1: Heads-up, BB all-in für weniger als den SB – keine Aktion mehr nötig | ✅ | 0 ms |
| C1: 5-Karten-Vollenumeration ergibt die kombinatorischen Kategorienzahlen | ✅ | 66 ms |
| Bewertung stimmt mit der unabhängigen Referenzbewertung überein (200.000 zufällige 5–7-Karten-Hände) | ✅ | 2.4 s |
| Bewertung: Sonderfälle (Wheel, Steel Wheel, Kicker, Gleichstand) | ✅ | 1 ms |
| C7: Range-Parser und Kombinatorik | ✅ | 4 ms |
| C8: Odds-Formeln auf Referenzfällen | ✅ | 0 ms |
| Exakte Equity: Symmetrie, Summe 1, bekannte Werte | ✅ | 294 ms |
| Monte Carlo: Methode gekennzeichnet, reproduzierbar mit Seed, Intervall angegeben | ✅ | 28 ms |
| C6: Monte-Carlo-Kalibrierung – 95-%-Intervall überdeckt den exakten Wert in 93–97 % von 400 Läufen | ✅ | 627 ms |
| Monte Carlo mit Ranges berücksichtigt Card Removal (gegen exakten Wert) | ✅ | 49 ms |
| Board-Textur und Handmerkmale | ✅ | 1 ms |
| Statistik: Wilson, Beta-Posterior, BH, Belastbarkeit, Bruchpunkt | ✅ | 1 ms |
| D1: Szenario 1 – Open, Squeeze/3-Bet, Fold to 3-Bet, C-Bet, Check-Raise, Double Barrel | ✅ | 5 ms |
| D1: Szenario 2 – Limp, Overlimp, Iso, Limp-Call/-Fold, C-Bet, Fold to C-Bet, WTSD/W$SD | ✅ | 2 ms |
| D1: Szenario 3 – Steal, Blind Defense, 4-Bet, Fold to 4-Bet, 5-Bet | ✅ | 0 ms |
| D1: Szenario 4 – Walk: Big Blind ohne Entscheidung hat keine VPIP-Gelegenheit | ✅ | 0 ms |
| D1: Szenario 5 – Heads-up, Delayed C-Bet, Check-Raise am Turn, Blind Defense | ✅ | 0 ms |
| D10: Kennzahlen sind mit und ohne Oracle-Feld identisch | ✅ | 426 ms |
| D5: Dubletten verändern keine Kennzahl; Konflikte (gleiche ID, anderer Inhalt) werden gemeldet | ✅ | 133 ms |
| D3: Gleicher Name aus zwei Quellen ergibt zwei getrennte Profile | ✅ | 5 ms |
| Inkrementelle Profile = Neuberechnung aus Rohdaten, auch bei Lieferung außer der Reihe | ✅ | 1.4 s |
| D4: SQLite – Profil nach Prozessneustart identisch | ✅ | 178 ms |
| D4: IndexedDB – Profil nach Schließen und erneutem Öffnen identisch | ✅ | 177 ms |
| D6: Manipulierte Rohdaten werden erkannt | ✅ | 141 ms |
| D7: Sicherung und Wiederherstellung – Rundlauf gleich, Manipulation der Sicherung wird abgelehnt | ✅ | 377 ms |
| D8: Migration – unversionierter Speicher und neue Formatversion mit Sicherung davor | ✅ | 82 ms |
| D9: Gezielte Löschung – keine Spur des Spielers in Profilen, Rohdaten und Hypothesen | ✅ | 213 ms |
| Absturz mitten im Schreiben: Cache bleibt konsistent, beim nächsten Öffnen wird aus Rohdaten neu berechnet | ✅ | 295 ms |
| Prüfbefund H-2: Bayes-Glättung – n = 0 ergibt den Prior, Wert liegt im Glaubwürdigkeitsintervall | ✅ | 5 ms |
| Prüfbefund M-2: Raise-Gelegenheiten nur, wenn ein Raise erlaubt ist; Turn-C-Bet nur nach gecallter Flop-C-Bet | ✅ | 0 ms |
| Prüfbefund M-3: erneuter Import derselben PokerTrainer-Sicherung ergibt Dubletten, keine Konflikte | ✅ | 32 ms |
| Prüfbefund M-4: nach Schreibfehler heilt der nächste Import im selben Prozess | ✅ | 103 ms |
| Prüfbefund M-5: verify erkennt fehlende und in Nebenfeldern manipulierte Profile | ✅ | 106 ms |
| Prüfbefund M-6/H-3: Löschmodus "remove-hands" und physische Löschung in der SQLite-Datei | ✅ | 59 ms |
| Prüfbefund M-7/N-4: Sicherung vor Migration ist wiederherstellbar; fehlerhafte Wiederherstellung hinterlässt leeren Speicher | ✅ | 128 ms |
| Prüfbefund N-3: Spieler-IDs mit reserviertem Präfix werden beim Import abgelehnt | ✅ | 0 ms |
| Prüfbefund N-7: gleiche Zeitstempel – Ingest und Neuberechnung ergeben identische Profile | ✅ | 247 ms |
| E1: Limp-Referenzszenario – Schritte 1 bis 8 | ✅ | 704 ms |
| E2: Selection Bias – 20 von 100 Limps aufgedeckt, 80 bleiben unbekannt | ✅ | 51 ms |
| E5: Hypothesen werden nur mit Daten nach ihrer Entstehung bestätigt | ✅ | 23 ms |
| Mustersuche: findet ein eingebautes Limp-Muster über aufgedeckte Hände ohne vorprogrammierte Regel | ✅ | 13 ms |
| Prüfbefunde K-1/M-8: Entscheidung fällt genau einmal auf dem geplanten Umfang und wird nicht neu berechnet | ✅ | 16 ms |

## 2. Abgleich mit unabhängigen Referenzen (`npm run test:reference`)

Datum 2026-11-26 22:28, Dauer 24.9 s, Gesamt: ✅ bestanden.

| ID | Prüfung | Ergebnis | Detail |
|---|---|---|---|
| C9 | Statistische Funktionen gegen scipy (je 300 Zufallsfälle) | ✅ bestanden | betaInc 1.5e-13, betaQuantile 2.0e-14, normalQuantile 1.9e-14, normalCdf 1.9e-15, wilson 1.1e-16, binomialUpper 1.2e-13, binomialLower 8.2e-14 |
| C9b | Randbereiche: relativer Fehler gegen scipy | ✅ bestanden | binomialLower 1.1e-12, binomialUpper 2.9e-13, normalCdf 4.2e-15, normalQuantile 4.8e-11 |
| C4 | Exakte Heads-up-Equity gegen eval7-Enumeration (20 Matchups) | ✅ bestanden | größte Abweichung 1.11e-16, Fehler 0 |
| C5 | Exakte Multiway-Equity gegen Python-Enumeration (6 Matchups, inkl. 3-Wege-Preflop) | ✅ bestanden | größte Abweichung 0.00e+00 |
| C10 | Exakte Range-gegen-Range-Equity gegen Python-Enumeration (5 Fälle) | ✅ bestanden | größte Abweichung 5.55e-17 |
| C3a | Ordnung gegen phevaluator (1.000.000 Hände; ≙ alle Paarvergleiche) | ✅ bestanden | 0 Ordnungsverletzungen zwischen 4798 Rangklassen, 1.9 s |
| C3b | Ordnung gegen treys (200.000 Hände) | ✅ bestanden | 0 Ordnungsverletzungen zwischen 4715 Rangklassen |

## 3. Langläufer (`npm run test:long`)

### C2 – 7-Karten-Vollenumeration (133.784.560 Hände)

✅ bestanden · 2026-11-26T21:28:38.412Z · Node v22.23.5, linux/x64, Version 0.1.0 · Laufzeit 2.4 s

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
 "seconds": 2.4
}
```

### C11 – Performance Equity

✅ bestanden · 2026-11-26T21:28:41.015Z · Node v22.23.5, linux/x64, Version 0.1.0 · Laufzeit 2.6 s

```json
{
 "exactHUPreflop": {
  "runs": 15,
  "medianMs": 149.9,
  "p95Ms": 164.9
 },
 "monteCarlo10k": {
  "runs": 40,
  "medianMs": 3.9,
  "p95Ms": 12.5
 },
 "monteCarlo10k3way": {
  "runs": 20,
  "medianMs": 5.8,
  "p95Ms": 9.8
 }
}
```

### A1 – Simulator-Invarianten (≥ 100.000 Hände, 6er und 9er mit Ante)

✅ bestanden · 2026-11-26T21:28:47.853Z · Node v22.23.5, linux/x64, Version 0.1.0 · Laufzeit 6.8 s

```json
{
 "hands": 120000,
 "invalid": 0,
 "violations": 0,
 "chipErrors": 0,
 "showdowns": 37429,
 "allIns": 6150,
 "errors": [],
 "seconds": 6.8
}
```

### D2 – Kennzahlen gegen Simulator-Wahrheit (20.000 gegen 200.000 Hände)

✅ bestanden · 2026-11-26T21:29:09.469Z · Node v22.23.5, linux/x64, Version 0.1.0 · Laufzeit 21.6 s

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

✅ bestanden · 2026-11-26T21:30:29.430Z · Node v22.23.5, linux/x64, Version 0.1.0 · Laufzeit 80 s

```json
{
 "profiles": 5000,
 "hands": 100000,
 "generateSeconds": 4.9,
 "ingestSeconds": 52.6,
 "ingestPerHandMs": 0.526,
 "profileColdMs": {
  "median": 0.287,
  "p95": 0.55
 },
 "profileWarmMs": {
  "median": 0.096,
  "p95": 0.225
 },
 "handHistoryMs": {
  "median": 1.22,
  "p95": 1.84
 },
 "verifySeconds": 20.2,
 "verifyOk": true,
 "dbMB": 370.5
}
```

### E3 – Strategiewechsel-Erkennung (20 Wechsler, 200 stationär)

✅ bestanden · 2026-11-26T21:31:12.129Z · Node v22.23.5, linux/x64, Version 0.1.0 · Laufzeit 42.7 s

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

✅ bestanden · 2026-11-26T21:35:20.228Z · Node v22.23.5, linux/x64, Version 0.1.0 · Laufzeit 248.1 s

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

ℹ️ Auswertung · 2026-11-26T21:35:27.796Z · Node v22.23.5, linux/x64, Version 0.1.0 · Laufzeit 7.6 s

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

✅ bestanden · 2026-11-26T21:35:43.211Z · Node v22.23.5, linux/x64, Version 0.1.0 · Laufzeit 15.4 s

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

✅ bestanden · 2026-11-26T21:35:44.406Z · Node v22.23.5, linux/x64, Version 0.1.0 · Laufzeit 1.2 s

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
