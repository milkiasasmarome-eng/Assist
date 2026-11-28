# Ursachenanalyse der strategischen Rückschritte 0.3.0 (Arbeitspaket 2)

Stand 28.11.2026. Alle Läufe in der eigenen Spielgeld-Simulation gegen Programme des Simulators. Entwicklung auf `dev03` (12 Tische ×
2.000 Hände, 3 Besetzungen), Validierung auf `val04` (12 × 2.000, 6 neue Besetzungen); `test3`/`test4` nur für Regression.
Tabellen mit allen Zahlen: [STRATEGIE_ABLATION_0.4.tabellen.md](STRATEGIE_ABLATION_0.4.tabellen.md) (erzeugt von
`tools/strategy-ablation-04.js`); Rohdaten `tests/results/v04/abl-dev/`, `tests/results/v04/val/`.

## 1. Methode: kontrollierte Ablation mit nachgewiesen exakter Ausgangslage

Die Engine 0.4.0 enthält alle Unterschiede zwischen 0.2.1 und 0.3.0 als einzeln schaltbare Merkmale (`src/strategy/engine.js`:
`ties`, `preRoles`, `relevance`; dazu Re-Raise-Modell, Robustheitsregel, gezielte Muster, Kalibrator und ML-Modell als Eingaben;
Beschreibung `x:…` in `tools/variant-spec.js`). Vor jeder Ablation wurde geprüft, dass die Ausgangslagen exakt stimmen
(`tools/repro-04.js`, [Referenzsicherung](REFERENZEN_0.4.md)): `x:v021-ens8` reproduziert 0.2.0 und `x:v030-full` den Standard 0.3.0
**Hand für Hand**; alle zwölf gespeicherten Varianten von `test3`/`test4` werden mit dem heutigen Code identisch nachgerechnet.
Damit ist jede gemessene Differenz einer Ablation allein der geschalteten Komponente zuzuordnen (Duplicate-Seeds, gepaart je Tisch).

Vorgehen „vorwärts“: Ausgehend von 0.2.0 wird jeweils **eine** Komponente von 0.3.0 hinzugefügt. Das beantwortet zugleich die Frage
von Arbeitspaket 3, welche Komponente eine Übernahme in die 0.2.0-Basis rechtfertigt.

## 2. Ergebnisse (dev03, gepaart gegen 0.2.0 = 164,0 BB/100)

| Komponente (zur 0.2.0-Basis hinzugefügt) | Differenz BB/100 [95-%-KI über 12 Tische] | [95-%-KI über 6 Besetzungen] | eigene Bets/Raises je Entscheidung | Urteil |
|---|---|---|---|---|
| alle Komponenten 0.3.0 (Standard 0.3.0) | −46,8 [−67,1; −26,5] | [−72,7; −20,9] | 0,263 (Basis 0,390) | schlechter |
| Re-Raise-Modell | **−53,2 [−77,0; −29,5]** | [−74,6; −31,8] | 0,243 | schlechter |
| exakte Gleichstandsaufteilung | **−25,9 [−44,2; −7,6]** | [−67,5; 15,8] | 0,429 | schlechter über Tische, über Besetzungen nicht unterscheidbar |
| Preflop-Rollen-Fold-Anteile (B-4) | +14,0 [−15,7; 43,7] | – | 0,486 | nicht unterscheidbar |
| Robustheitsregel `ctx` | +17,5 [−21,2; 56,3] | – | 0,442 | nicht unterscheidbar |
| ML-Modell `gbm-v6` statt `ensemble-v8` | −4,0 [−17,9; 10,0] | – | 0,389 | nicht unterscheidbar |
| Relevanz-Sicht (S7) | 0,0 | – | 0,390 | identisch Hand für Hand (keine Pausen in der Simulation) |
| gezielte Muster (S8) | 0,0 | – | 0,390 | identisch Hand für Hand (keine Premium-Limper in `dev03`) |
| ohne ML (Regel `v2`) | −39,8 [−58,5; −21,0] | – | 0,404 | schlechter |

Vollständige Tabelle mit allen Intervallen: [STRATEGIE_ABLATION_0.4.tabellen.md](STRATEGIE_ABLATION_0.4.tabellen.md). Die Intervalle sind
unkorrigiert; bei 9 Vergleichen gegen die Basis ist im Mittel etwa ein halbes Urteil „besser/schlechter“ allein durch Zufall zu
erwarten (Prüfbefund B7). Die beiden Hauptbefunde (Re-Raise-Modell, Gesamtvergleich) bleiben auch über Besetzungen und nach
Bonferroni (9 Vergleiche, je 99,4-%-Intervall) eindeutig; der Befund zu exakten Gleichständen ist schwächer belegt.

**Nachprüfung der Wechselwirkung (Prüfbefund B6):** Die Einzelablation des Re-Raise-Modells lief mit der Gleichstandsbehandlung von
0.2.1. Zwei zusätzliche Läufe trennen beides: Entfernt man im vollständigen 0.3.0 (exakte Gleichstände) nur das Re-Raise-Modell, steigt
das Ergebnis um **+31,8 [6,9; 56,6]** BB/100 (`p-v030-ohne-rr` gegen `j-v030-full`); 0.3.0 ohne Re-Raise-Modell ist von 0.2.0 nicht
unterscheidbar (−15,0 [−42,0; 12,0]). Das Re-Raise-Modell schadet also auch zusammen mit exakten Gleichständen. Re-Raise-Modell und
exakte Gleichstände zusammen zur 0.2.0-Basis (`q-rr-ties`): **−63,9 [−85,4; −42,4]** – schlechter als jede Komponente allein (Re-Raise-Modell −53,2, exakte Gleichstände −25,9), aber weniger als die Summe; die beiden Schäden überlappen teilweise, verstärken sich aber nicht.

Der Rückschritt wiederholt sich auf der neuen Validierungsgruppe `val04`: Standard 0.3.0 gegen 0.2.0 −36,8 [−73,4; −0,3].

## 3. Nachgewiesene Ursachen

1. **Das Re-Raise-Modell ist die Hauptursache** (−53,2 BB/100 allein, mehr als der gesamte Rückstand von −46,8). Es macht den Helden
   messbar passiv: Anteil eigener Bets/Raises je Entscheidung 0,390 → 0,243; preflop sinkt der aggressive Anteil von 41 % auf 20 %,
   Folds steigen von 58 % auf 76 % (`tools/analysis/aggression-04.js`, 3 Tische × 600 Hände). Im vollständigen 0.3.0 gleichen die
   Rollen-Anteile die Preflop-Passivität aus (42 % aggressiv), dafür sinkt die Flop-Aggression von 54 % auf 35 %.
2. **Die exakte Gleichstandsaufteilung verschlechtert das Ergebnis** (−25,9): Sie erhöht die vorhergesagte Fold-Wahrscheinlichkeit
   (0,409 → 0,448 bei unverändert beobachteten 0,276) und vergrößert damit die schon bestehende Fold-Überschätzung; der Held blufft
   öfter (Aggression 0,390 → 0,429) in Spots, in denen die Gegner nicht folden. Die alte, ungenaue Gleichstandsbehandlung hatte die
   Überschätzung der Fold-Rate teilweise ausgeglichen (L-56 bestätigt).
3. **Das ML-Modell ist nicht die Ursache:** `gbm-v6` statt `ensemble-v8` ändert das Ergebnis nicht messbar (dev03 −4,0, val04 −1,4).
4. **S7 und S8 kosten nichts:** Relevanz-Sicht und gezielte Muster lassen die Entscheidungen in der Entwicklungsgruppe Hand für Hand
   unverändert (es gibt dort keine Pausen und keine Premium-Limper); sie wirken nur, wenn ihre Bedingungen eintreten.
5. **Ohne ML fehlt eine kalibrierte Fold-Schätzung:** 0.2.0 ohne ML verliert −39,8 (dev03) bzw. −19,1 (val04) gegenüber mit ML. Ein
   Basis-Kalibrator für das Modell ohne ML besteht auf `val04` (30 Gegner) die Prognoseregel von 0.3.0 (Log Loss 0,6871 → 0,6426,
   Mittel 0,628 → 0,536 bei beobachteten 0,534). Seine strategische Wirkung wurde aber mit einem fehlerhaften Kalibrator-Pfad gemessen
   (Prüfbefund B2: das unkalibrierte adaptive Modell wurde gegen das kalibrierte Basis-Modell verglichen, Scheinanpassung); die Läufe
   `n-noml-cal` und `noml-cal` sind daher nicht verwertbar. Der Kalibrator wird in 0.4.0 **nicht** übernommen (offen für eine spätere
   Version mit neuer, unberührter Validierungsgruppe).

## 4. Plausible, nicht vollständig nachgewiesene Erklärungen

1. **Asymmetrische Modellierung erklärt die Passivität (Vermutung, mit den Messungen vereinbar):** Das Re-Raise-Modell berechnet
   gegnerische Aggression nur für die Optionen Bet/Raise des Helden. Für Check und Call werden Bets bzw. Raises der Gegner weiterhin
   nicht modelliert (Code-Kommentar in `engine.js`: „Nicht modelliert: … Re-Raises nach Check/Call des Helden“). Damit wird Aggression
   des Helden systematisch schlechter gestellt als Passivität – eine Teilverbesserung führt zu einer neuen, einseitigen Verzerrung.
   Nicht direkt nachgewiesen (dafür wäre ein symmetrisches Modell nötig).
2. **Zusammensetzung der Raise-Ranges:** Das Modell unterstellt, dass nur der stärkste Anteil r raist. In der Simulation stammen 79 %
   der Raises gegen einen Bet aus starken Händen, 11 % aus mittleren und 10 % aus Draws/schwachen Händen; 14 % liegen unter dem
   70. Perzentil aller möglichen Hände (`tools/analysis/raise-composition-04.js`, 196 Raises). Die Annahme „reine Value-Range“ ist also
   leicht zu pessimistisch; das erklärt allein vermutlich nicht −53 BB/100.
3. **Antwort des Helden auf Re-Raises:** Das Modell erlaubt nach einem Re-Raise nur Fold oder Call (keine erneute Erhöhung, keine
   spätere Entscheidung mit neuer Information); der tatsächliche Fortgang ist für den Helden besser als modelliert.

## 5. Warum eine genauere Prognose nicht zu besseren Entscheidungen führt

Die Re-Raise-Wahrscheinlichkeit wird in 0.3.0 gut vorhergesagt (0,105 gegen 0,110 beobachtet), der Kandidat 0.3.1 sagt sogar die
Fold-Rate richtig vorher (0,345 gegen 0,371) – und trotzdem entscheiden beide schlechter als 0.2.0. Die Ablationen zeigen drei Gründe:

1. **Entscheidungen hängen an Differenzen zwischen Optionen, nicht an einer Randwahrscheinlichkeit.** Eine Komponente, die nur den
   EV einer Option realistischer macht (Bet mit Re-Raises), verschiebt den Vergleich gegen Optionen, deren Fehler unverändert bleiben
   (Check/Call ohne gegnerische Aggression). Genauigkeit eines Teils ≠ Genauigkeit des Vergleichs.
2. **Kompensierende Fehler:** Das 0.2.0-Modell enthält mehrere Verzerrungen mit entgegengesetzter Wirkung (zu hohe Fold-Annahmen,
   zu großer Verteidigungsanteil durch die Gleichstandsbehandlung). Wird nur eine davon korrigiert, wird das Gesamtergebnis
   schlechter (exakte Gleichstände: −25,9).
3. **Kalibrierung misst die Randverteilung, nicht die Zusammensetzung:** Eine richtige Fold-Rate kann mit einer falschen
   Zusammensetzung der weiterspielenden bzw. raisenden Hände einhergehen; für den EV zählt beides. Bewertungsmaße wie Log Loss oder
   ECE belohnen Verbesserungen auch dort, wo sie keine Entscheidung ändern.

Folgerung für 0.4.0 (Arbeitspaket 3): Komponenten werden nur nach ihrem gemessenen Entscheidungsnutzen übernommen, nicht nach ihrer
Vorhersagegüte (L-57); Vorhersagegüte und strategischer Nutzen werden getrennt berichtet.

## 6. Grenzen

- 12 Tische je Ablation: Intervalle von ±14–40 BB/100; nur große Effekte sind einzeln belastbar. Über die 6 Besetzungen (5 Freiheitsgrade)
  sind die Intervalle teils deutlich breiter; die Korrelation der Tischdifferenzen innerhalb einer Besetzung liegt im Median bei etwa 0
  (Prüfbericht A), ein Designeffekt ist nicht erkennbar.
- S7 und S8 wurden in `dev03` und `val04` nie ausgelöst (keine Pausen, keine Premium-Limper); ihre Unschädlichkeit ist damit nur für
  Gegner ohne diese Merkmale gezeigt. Ihre Wirkung bei Auslösung prüfen die Gedächtnisszenarien (13/13) und die Mustertests.
- Die Messläufe verwenden 600 Monte-Carlo-Stichproben je Entscheidung, der Coach 1.500 (Prüfbefund B9); die Rangfolge der Optionen
  ist bei 600 Stichproben verrauschter, die Messung ist für die ausgelieferte Konfiguration eher konservativ.
- Komponenten wurden einzeln zur 0.2.0-Basis hinzugefügt; Wechselwirkungen zwischen mehreren 0.3.0-Komponenten sind nur über den
  Gesamtvergleich (0.3.0 vollständig) und die Diagnose 0.3.0 (`tests/results/v03/diagnose/`) erfasst.
- Nur Simulator-Gegner; die Mechanismen gelten für dieses vereinfachte Modell, nicht allgemein.
