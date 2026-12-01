# Fold-Kalibrierung 0.3.0 – Vorgehen und Übernahmeregel (vorab festgelegt)

Festgelegt am 27.11.2026 vor der Auswertung der Validierungsdaten (`val03`). Werkzeug: `tools/calibration/fit.js`.

## Fragestellung

In R2c (0.2.0) sagte die Engine im Mittel 44 % „alle folden“ voraus, beobachtet wurden 36 % (K8 „nicht kalibriert“).
Untersucht werden Ursache und Korrektur. Bewertet wird nicht nur der Mittelwert, sondern Brier Score, Log Loss,
Expected Calibration Error (10 gleich breite Klassen), Kalibrierungsdiagramme, Kalibrierung je Entscheidungskontext und
die statistische Unsicherheit (Cluster-Bootstrap).

## Daten

- Einheit: Reaktion eines Gegners auf einen eigenen Bet/Raise (erste Reaktion auf der Straße, nur bis zu einem fremden Raise –
  danach steht der Gegner einem anderen Einsatz gegenüber; Gegner all-in oder ohne Entscheidung entfallen).
- Vorhersage: Anteil der Monte-Carlo-Stichproben, in denen der Gegner foldet (je Gegner, Basis- und adaptives Modell),
  Engine `pai-g-0.3.0` mit Re-Raise-Modell, ohne Kalibrierung (PAI_CAL=0), Entscheidungsregel robust (0.2.0).
- Anpassung: Pool `dev03` (6 Tische × 2.000 Hände, Seeds `dev03-t`). Validierung: Pool `val03` (4 Tische × 2.000 Hände, andere Gegner
  einschließlich der Familie `tilt`, die in `dev03` nicht vorkommt).
- Kontextmerkmale: Straße, Einsatzgröße (Anteil am Pot, Klassen), Mehrweg, Bet oder Raise des Helden, Position des Helden,
  Preflop-Stufe (Open, 3-Bet, 4-Bet+).

## Methoden

roh (keine Kalibrierung), Platt (logistisch auf logit p), logistisch mit Kontext (logit p + Kontext-Dummies, L2 1e-3),
isotone Regression (global), isotone Regression je Straße.

## Übernahmeregel

1. Wahl der Methode **nur auf dev03** über 5-fache Kreuzvalidierung nach Tischen: kleinster Log Loss.
2. Anpassung der gewählten Methode auf ganz dev03.
3. Einmalige Prüfung auf val03, getrennt für Basis- und adaptives Modell. Übernahme, wenn
   - obere 95-%-Grenze von ΔLog Loss (kalibriert − roh) < 0 **und**
   - obere 95-%-Grenze von ΔBrier < 0 **und**
   - ECE (kalibriert) < ECE (roh).
   Bootstrap: 1.000 Wiederholungen über Cluster aus Tisch × Block von 100 Händen.
4. Die übrigen Methoden werden auf val03 nur beschreibend berichtet; sie beeinflussen die Wahl nicht.
5. Wird der Kalibrator übernommen, wendet die Engine ihn auf die Fold-Wahrscheinlichkeit je Gegner an
   (Verteidiger = stärkster Anteil 1 − p_kal). Seine Wirkung auf Spielgeldgewinn und auf die Kalibrierung „alle folden“ wird im
   Abschlusstest `test3` gemessen (Varianten mit und ohne Kalibrierung sind nicht vorgesehen; die Kennzahl K8 wird berichtet).

## Nachtrag 2 (27.11.2026, vor der erneuten Datenerhebung)

Anlass: Prüfrunde 0.3.0 (Prüfberichte A und B). Bestätigte Fehler, die Kalibrierungsdaten und Kalibratoren betreffen:
B-1 (Kalibrator unterschied sich zwischen Basis- und adaptiven Varianten auch für Gegner ohne jede Beobachtung ⇒ Scheinanpassung),
B-2/A-3 (isotone Kalibratoren mit Randblöcken aus einer einzigen Beobachtung), B-4 (Preflop-Re-Raise- und Verteidigungsanteile auf
falsche Ranges angewandt ⇒ andere Rohvorhersagen), B-5–B-9 (Re-Raise-Zweig), B-10 (TiltBot in `val03` erkannte Verluste falsch).
Die bisherigen Daten wurden mit fehlerhaftem Code erhoben und werden **verworfen und neu erhoben** (L-39). Änderungen am Vorgehen:

1. Engine `pai-g-0.3.0` mit allen Korrekturen; Erhebung wie bisher (`pai-robust` bzw. `pai-robust-ml`, `PAI_CAL=0`, dev03 6 × 2.000,
   val03 4 × 2.000 Hände).
2. Je Reaktion wird erfasst, ob die adaptive Vorhersage für diesen Gegner tatsächlich angepasst war (Profilparameter `vAdapted`,
   ML-Wert `vMl`). Der **Basis-Kalibrator** wird auf allen Reaktionen angepasst, der **adaptive** nur auf Reaktionen angepasster
   Gegner ohne ML, der **adaptive mit ML** nur auf Reaktionen mit ML-Wert. Die Engine verwendet für Gegner ohne Anpassung in allen
   Varianten den Basis-Kalibrator.
3. Isotone Verfahren mit **Mindestblockgröße 50** (kleinere Blöcke werden mit dem näheren Nachbarblock zusammengelegt).
4. Übernahmeregel verschärft: Die oberen 95-%-Grenzen von ΔLog Loss und ΔBrier müssen < 0 sein für **beide** Cluster-Bootstraps
   (Tisch × 100-Hände-Block wie bisher **und** Gegner als Cluster, Prüfbefund M-1); ECE muss sinken.
5. Zusätzlich beschreibend: Kalibrierung je Bereich der Rohvorhersage (10 Klassen) und je Gegner nach der Kalibrierung.
6. `val03` wird damit ein zweites Mal für eine Übernahmeentscheidung verwendet (gleiche Gegner, neue Daten). Das ist eine
   Abweichung von „einmalig“; der maßgebliche unabhängige Test bleibt `test3` (K9).
