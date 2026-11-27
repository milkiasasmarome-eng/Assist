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

ERGEBNISSE_WIEDERAUFBAU
