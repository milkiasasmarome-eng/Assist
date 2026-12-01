<!-- erzeugt von tools/strategy-diagnose-03.js – nicht von Hand ändern -->

Vergleichsbasis: `pai-robust` der eingefrorenen Engine `pai-g-0.3.0` ohne Fold-Kalibrator (dev03: 6 × 2.000 Hände, val03: 4 × 2.000), gleiche Seeds. Alle Ablationen ebenfalls ohne Kalibrator (`PAI_CAL=0`), außer der Zeile „erzwungen“ und der 0.2.0-Referenz.

| Pool | Änderung gegenüber der eingefrorenen Engine | BB/100 Basis | BB/100 Ablation | gepaarte Differenz | 95-%-KI über Tische | „alle folden“ vorhergesagt / beobachtet |
|---|---|---|---|---|---|---|
| dev03 | Engine vor der Prüfrunde (Stand acab72b, alle Korrekturen B-1–B-13 fehlen) | 58,1 | 103,4 | 45,3 | [-2,5; 93,0] | – |
| dev03 | Preflop-Rollen zurückgesetzt (B-4: Re-Raise- und Fold-Anteile wie 0.2.0, Kennzahl fourBet) | 58,1 | 97,2 | 39,1 | [-8,4; 86,6] | 0.469 / 0.2987 |
| dev03 | Gleichstandsaufteilung je Stichprobe zurückgesetzt (q = need/equal) | 58,1 | 120,0 | 61,9 | [13,7; 110,0] | 0.4835 / 0.3055 |
| dev03 | Rollen und Gleichstände zurückgesetzt | 58,1 | 112,1 | 54,0 | [11,3; 96,6] | 0.4632 / 0.3005 |
| dev03 | Mehrwege-Re-Raise (B-5) und Mindest-Raise (B-6/B-8) zurückgesetzt | 58,1 | 56,8 | -1,3 | [-20,4; 17,7] | 0.4919 / 0.3029 |
| dev03 | Re-Raise-Modell aus (PAI_RERAISE=0), sonst eingefrorene Engine | 58,1 | 35,0 | -23,1 | [-78,0; 31,8] | 0.4803 / 0.2712 |
| dev03 | ML-Fold-Schätzung an (gbm-v6), eingefrorene Engine ohne Kalibrator | 58,1 | 127,3 | 69,2 | [17,3; 121,1] | 0.4911 / 0.3079 |
| dev03 | PAI 0.2.0 Standard (Referenz, mit ML und ohne Kalibrator) | 58,1 | 184,5 | 126,4 | [57,6; 195,3] | 0.4093 / 0.2833 |
| val03 | Gleichstandsaufteilung zurückgesetzt | 15,0 | 36,6 | 21,6 | [-36,8; 80,0] | 0.469 / 0.268 |
| val03 | Preflop-Rollen zurückgesetzt | 15,0 | 76,3 | 61,3 | [29,6; 93,0] | 0.4742 / 0.2889 |
| val03 | nicht übernommene Kalibratoren base/adaptive erzwungen (PAI_FORCECAL) | 15,0 | 150,9 | 136,0 | [102,0; 170,0] | 0.3152 / 0.278 |

Basis „alle folden“: dev03 0.4921 / 0.3031, val03 0.4786 / 0.2717.
