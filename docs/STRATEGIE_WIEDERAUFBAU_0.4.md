# Strategischer Wiederaufbau 0.4.0 (Arbeitspakete 3 und 4)

## Übernahmeregeln (festgelegt am 27.11.2026 nach den Ablationen auf `dev03`, vor den Validierungsläufen der Kandidaten auf `val04`)

Grundlage ist die Strategie von 0.2.0 (Verhalten `pai-g-0.2.1`, in der schaltbaren Engine exakt nachgebildet). Komponenten von 0.3.0
werden einzeln oder in fachlich begründeten Gruppen nur nach diesen Regeln übernommen:

1. **Funktional nötige Komponenten ohne strategische Wirkung** (Relevanz-Sicht nach Pausen S7, gezielte Muster S8): übernommen, wenn sie
   auf `dev03` das Ergebnis nicht verschlechtern (Punktschätzung ≥ 0) und auf `val04` nicht schlechter sind (obere Grenze des
   95-%-Intervalls der gepaarten Differenz > 0). Sie erhalten die bestandenen Gedächtnisszenarien und die Mustererkennung im Spiel.
2. **Strategische Komponenten** (Re-Raise-Modell, Rollen-Fold-Anteile, exakte Gleichstände, Regel `ctx`): übernommen nur, wenn sie auf
   `dev03` mindestens nicht schlechter (Punktschätzung > 0) **und** auf `val04` besser sind (untere Grenze > 0). Sonst bleibt das
   Verhalten von 0.2.0.
3. **ML-Modell:** aktiv wird das Modell mit nachgewiesen größerem strategischem Nutzen auf `val04` (untere Grenze > 0 im Vergleich);
   sind beide nicht unterscheidbar, entscheidet die Prognosegüte auf unabhängigen Daten (ML-Bericht 0.4.0); ist auch diese nicht
   unterscheidbar, das einfachere Modell. `gbm-v6` und `ensemble-v8` bleiben in jedem Fall unverändert im Register.
4. **Rückfall ohne ML** (Arbeitspaket 4): Kandidaten sind die mathematische Basisstrategie (keine Anpassung), 0.2.0 ohne ML (Regel `v2`),
   Regel `ctx` ohne ML, ungeprüfte Anpassung und – falls die Kalibrierung auf `val04` übernommen wird – 0.2.0 ohne ML mit Kalibrator.
   Gewählt wird die Variante mit dem höchsten Ergebnis auf `val04`, sofern sie dort besser als der Referenz-Bot ist und auf `dev03` nicht
   schlechter als 0.2.0 ohne ML (untere Grenze > −10); bei nicht unterscheidbaren Kandidaten die einfachere (Reihenfolge: Basis, `v2`,
   `ctx`, kalibriert). Ein Kalibrator wird nach der Regel von 0.3.0 (Nachtrag 2 in `docs/KALIBRIERUNG_0.3.md`) übernommen, mit `val04`
   (30 Gegner) statt `val03` (10 Gegner).
5. Nach der Wahl wird nichts mehr auf `val04` abgestimmt; die eingefrorenen Varianten gehen unverändert in den Abschlusstest `test5`
   ([Präregistrierung](STRATEGIE_VALIDIERUNG_0.4.md)).

## Ergebnisse

Alle Zahlen: BB/100, gepaarte Differenz je Tisch mit 95-%-Intervall über 12 Tische × 2.000 Hände; vollständige Tabellen mit
Intervallen über Besetzungen in [STRATEGIE_ABLATION_0.4.tabellen.md](STRATEGIE_ABLATION_0.4.tabellen.md).

### Regel 1 – funktionale Komponenten (S7 Relevanz-Sicht, S8 gezielte Muster)

| Gruppe | dev03 (gegen 0.2.0) | val04 (gegen 0.2.0) | Entscheidung |
|---|---|---|---|
| Relevanz-Sicht + gezielte Muster | 0,0 (Hand für Hand identisch) | 0,0 (Hand für Hand identisch, `c1-reltgt`) | **übernommen** |

Beide Komponenten werden in `dev03` und `val04` nie ausgelöst (keine Pausen, keine Premium-Limper); sie ändern dort keine einzige
Entscheidung. Übernommen, weil sie die Gedächtnisszenarien S7/S8 erfüllen und die Regel erfüllt ist: Punktschätzung auf `dev03` 0 ≥ 0;
auf `val04` ist das Intervall entartet ([0; 0], jede Hand gleich), die wörtliche Bedingung „obere Grenze > 0“ also nicht anwendbar.
**Auslegung (ausdrücklich gekennzeichnet):** Die Regel soll „nicht schlechter“ sicherstellen; bei Gleichheit in jeder einzelnen Hand ist
das exakt erfüllt. Ihre strategische Wirkung bei Auslösung ist durch diese Läufe **nicht** gemessen.

### Regel 2 – strategische Komponenten

| Komponente | dev03 | val04 | Entscheidung |
|---|---|---|---|
| Re-Raise-Modell | −53,2 [−77,0; −29,5] | – (nach dev03 ausgeschieden) | nicht übernommen |
| exakte Gleichstände | −25,9 [−44,2; −7,6] | – (nach dev03 ausgeschieden) | nicht übernommen |
| Preflop-Rollen-Fold-Anteile | +14,0 [−15,7; 43,7] | +10,2 [−13,9; 34,3] (`c3-roles`) | nicht übernommen (val04 untere Grenze ≤ 0) |
| Regel `ctx` | +17,5 [−21,2; 56,3] | +6,2 [−20,6; 32,9] (`c2-ctx`) | nicht übernommen (val04 untere Grenze ≤ 0) |

### Regel 3 – ML-Modell

Strategisch auf `val04`: `gbm-v6` − `ensemble-v8` −1,4 [−21,1; 18,2] (`g-gbm` gegen `v021-ens8`), auf `dev03` −4,0 [−17,9; 10,0]:
nicht unterscheidbar. Damit entscheidet die Prognosegüte auf unabhängigen Daten (ML-Bericht 0.4.0):

ML_ENTSCHEIDUNG

### Regel 4 – Rückfall ohne ML

| Kandidat | val04 gegen `tag` | val04 gegen `v2` ohne ML | dev03 gegen `v2` ohne ML | Bewertung |
|---|---|---|---|---|
| mathematische Basisstrategie | +71,3 [14,8; 127,9] | −20,9 [−41,0; −0,9] | −38,8 [−64,0; −13,6] | schlechter als `v2` |
| **0.2.0 ohne ML (Regel `v2`)** | **+92,3 [45,0; 139,5]** | – | – | **gewählt** |
| Regel `ctx` ohne ML | +90,2 [43,1; 137,2] | −2,1 [−26,2; 22,1] | +13,0 [−17,3; 43,4] | nicht unterscheidbar, komplexer |
| ungeprüfte Anpassung | – | – | +14,3 [−7,6; 36,1] | auf val04 nicht gemessen (nach dev03 kein Vorteil belegt), komplexer |
| mit Kalibrator 0.4.0 | (+93,2; verfälscht durch Prüfbefund B2) | – | – | ausgeschlossen: Kalibrator nicht übernommen |

Gewählt wird `v2` ohne ML: höchstes verwertbares Ergebnis auf `val04`, besser als der Referenz-Bot (untere Grenze +45,0), und unter den
nicht unterscheidbaren Kandidaten (`v2`, `ctx`) der einfachere. Die Basisstrategie ist auf `val04` schlechter als `v2`. Die Kalibrierung
ohne ML besteht zwar die Prognoseregel, ihre strategische Messung ist aber durch den Kalibrator-Pfad-Fehler B2 verfälscht; sie wird in
0.4.0 nicht übernommen.

### Ergebnis

Die Strategie 0.4.0 ist die Strategie von 0.2.0 (Verhalten 0.2.1) mit Relevanz-Sicht und gezielten Mustern, ohne Re-Raise-Modell,
ohne exakte Gleichstände, ohne Rollen-Fold-Anteile, Regel `v2`, ohne Kalibrator; ML-Modell nach Regel 3. Der Rückfall ohne ML ist dieselbe
Strategie ohne ML. Technische Verbesserungen von 0.3.0 (Gedächtnis S7/S8, kompakte Datenbank, Import, Mathematik, PokerTrainer-
Schnittstelle, Statistik, Oberfläche, Sicherheitskorrekturen) bleiben vollständig erhalten; sie liegen außerhalb der Entscheidungslogik.
Einfrieren und Abschlusstest: [Präregistrierung](STRATEGIE_VALIDIERUNG_0.4.md).

