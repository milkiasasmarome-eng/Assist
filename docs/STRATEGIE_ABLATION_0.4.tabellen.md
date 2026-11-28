<!-- erzeugt von tools/strategy-ablation-04.js – nicht von Hand ändern -->

### Ablationen auf `dev03` ausgehend von 0.2.0 (je eine Komponente von 0.3.0 hinzugefügt)

Basis `a-v021-ens8`: 164,0 BB/100 (12 Tische × 2000 Hände, gepaart je Tisch).

| Variante | Änderung gegenüber der Basis | BB/100 | Differenz | 95-%-KI über Tische | 95-%-KI über Besetzungen | Urteil | eigene Bets/Raises je Entscheidung | „alle folden“ vorhergesagt / beobachtet | Re-Raise vorhergesagt / beobachtet |
|---|---|---|---|---|---|---|---|---|---|
| `a-v021-ens8` (`x:v021-ens8`) | Basis: schaltbare Engine mit Verhalten 0.2.1 und ensemble-v8 (≡ 0.2.0, Hand für Hand geprüft) | 164,0 | – | – | – | – | 0,390 | 0.4093 / 0.2808 | 0 / 0.1072 |
| `j-v030-full` (`x:v030-full`) | alle Komponenten 0.3.0 (≡ Standard 0.3.0 `pai-ctx-ml`) | 117,2 | -46,8 | [-67,1; -26,5] | [-72,7; -20,9] | schlechter | 0,263 | 0.4537 / 0.3445 | 0.1015 / 0.0907 |
| `b-v021-gbm` (`x:v021-gbm`) | ML-Modell gbm-v6 statt ensemble-v8 | 160,0 | -4,0 | [-17,9; 10,0] | [-29,4; 21,5] | nicht unterscheidbar | 0,389 | 0.4096 / 0.2741 | 0 / 0.1038 |
| `c-v021-noml` (`x:v021-noml`) | ohne ML | 124,2 | -39,8 | [-58,5; -21,0] | [-58,1; -21,5] | schlechter | 0,404 | 0.4115 / 0.2714 | 0 / 0.1034 |
| `d-rr` (`x:v021-ens8,rr=1`) | + Re-Raise-Modell | 110,7 | -53,2 | [-77,0; -29,5] | [-74,6; -31,8] | schlechter | 0,243 | 0.4182 / 0.3309 | 0.1388 / 0.0813 |
| `e-roles` (`x:v021-ens8,roles=1`) | + Preflop-Rollen-Fold-Anteile (B-4) | 177,9 | 14,0 | [-15,7; 43,7] | [-22,6; 50,5] | nicht unterscheidbar | 0,486 | 0.4378 / 0.2815 | 0 / 0.1124 |
| `f-ties` (`x:v021-ens8,ties=exact`) | + exakte Gleichstandsaufteilung | 138,1 | -25,9 | [-44,2; -7,6] | [-67,5; 15,8] | schlechter | 0,429 | 0.4478 / 0.2757 | 0 / 0.1095 |
| `g-rel` (`x:v021-ens8,rel=1`) | + Relevanz-Sicht (S7) | 164,0 | 0,0 | [0,0; 0,0] | – | identisch (Hand für Hand) | 0,390 | 0.4093 / 0.2808 | 0 / 0.1072 |
| `h-tgt` (`x:v021-ens8,tgt=1`) | + gezielte Muster im Range-Modell (S8) | 164,0 | 0,0 | [0,0; 0,0] | – | identisch (Hand für Hand) | 0,390 | 0.4093 / 0.2808 | 0 / 0.1072 |
| `i-ctx` (`x:v021-ens8,rule=ctx`) | + Robustheitsregel ctx | 181,5 | 17,5 | [-21,2; 56,3] | [-61,0; 96,1] | nicht unterscheidbar | 0,442 | 0.4271 / 0.3258 | 0 / 0.1122 |
| `q-rr-ties` | + Re-Raise-Modell und exakte Gleichstände zusammen (Prüfbefund B6) | nicht ausgeführt | | | | | | | |
| `p-v030-ohne-rr` (`x:v030-full,rr=0`) | alle Komponenten 0.3.0 außer dem Re-Raise-Modell (Prüfbefund B6) | 149,0 | -15,0 | [-42,0; 12,0] | [-74,3; 44,2] | nicht unterscheidbar | 0,373 | 0.4634 / 0.3293 | 0 / 0.1042 |

10 Vergleiche gegen die Basis, unkorrigierte 95-%-Intervalle (beschreibend; bei 10 Vergleichen ist im Mittel etwa 0,5 „besser“/„schlechter“ allein durch Zufall zu erwarten). Intervall über Besetzungen: Mittel je Besetzung, 3 Besetzungen.

### Ohne ML auf `dev03` (Rückfall, Arbeitspaket 4)

Basis `c-v021-noml`: 124,2 BB/100 (12 Tische × 2000 Hände, gepaart je Tisch).

| Variante | Änderung gegenüber der Basis | BB/100 | Differenz | 95-%-KI über Tische | 95-%-KI über Besetzungen | Urteil | eigene Bets/Raises je Entscheidung | „alle folden“ vorhergesagt / beobachtet | Re-Raise vorhergesagt / beobachtet |
|---|---|---|---|---|---|---|---|---|---|
| `c-v021-noml` (`x:v021-noml`) | Basis: 0.2.0 ohne ML (Regel v2) | 124,2 | – | – | – | – | 0,404 | 0.4115 / 0.2714 | 0 / 0.1034 |
| `k-noml-ctx` (`x:v021-noml,rule=ctx`) | Regel ctx | 137,2 | 13,0 | [-17,3; 43,4] | [-11,4; 37,5] | nicht unterscheidbar | 0,379 | 0.4066 / 0.2897 | 0 / 0.103 |
| `l-noml-base` (`x:v021-noml,mode=base`) | mathematisches Basismodell (keine Anpassung) | 85,4 | -38,8 | [-64,0; -13,6] | [-71,5; -6,1] | schlechter | 0,438 | 0.4136 / 0.2544 | 0 / 0.1022 |
| `m-noml-adaptive` (`x:v021-noml,mode=adaptive`) | adaptiv ohne Robustheitsprüfung | 138,4 | 14,3 | [-7,6; 36,1] | [-10,4; 38,9] | nicht unterscheidbar | 0,372 | 0.4027 / 0.2962 | 0 / 0.1013 |
| `n-noml-cal` (`x:v021-noml,cal=fold-calibration-0.4.0-noml`) | mit Kalibrator 0.4.0 (angepasst auf dev03); verfälscht durch Prüfbefund B2 (Scheinanpassung), nicht verwertbar | 164,4 | 40,3 | [15,7; 64,8] | [0,1; 80,4] | besser | 0,337 | 0.306 / 0.3183 | 0 / 0.0898 |

4 Vergleiche gegen die Basis, unkorrigierte 95-%-Intervalle (beschreibend; bei 4 Vergleichen ist im Mittel etwa 0,2 „besser“/„schlechter“ allein durch Zufall zu erwarten). Intervall über Besetzungen: Mittel je Besetzung, 3 Besetzungen.

### Validierung auf `val04` (6 Besetzungen, nie zur Entwicklung verwendet)

Basis `v021-ens8`: 164,1 BB/100 (12 Tische × 2000 Hände, gepaart je Tisch).

| Variante | Änderung gegenüber der Basis | BB/100 | Differenz | 95-%-KI über Tische | 95-%-KI über Besetzungen | Urteil | eigene Bets/Raises je Entscheidung | „alle folden“ vorhergesagt / beobachtet | Re-Raise vorhergesagt / beobachtet |
|---|---|---|---|---|---|---|---|---|---|
| `c1-reltgt` (`x:v021-ens8,rel=1,tgt=1`) | c1-reltgt | 164,1 | 0,0 | [0,0; 0,0] | – | identisch (Hand für Hand) | 0,396 | 0.403 / 0.3004 | 0 / 0.1143 |
| `c2-ctx` (`x:v021-ens8,rel=1,tgt=1,rule=ctx`) | c2-ctx | 170,3 | 6,2 | [-20,6; 32,9] | [-24,8; 37,1] | nicht unterscheidbar | 0,427 | 0.4144 / 0.3289 | 0 / 0.119 |
| `c3-roles` (`x:v021-ens8,rel=1,tgt=1,roles=1`) | c3-roles | 174,3 | 10,2 | [-13,9; 34,3] | [-26,4; 46,8] | nicht unterscheidbar | 0,484 | 0.4237 / 0.2792 | 0 / 0.1186 |
| `g-gbm` (`x:v021-gbm,rel=1,tgt=1`) | g-gbm | 162,7 | -1,4 | [-21,1; 18,2] | [-30,1; 27,2] | nicht unterscheidbar | 0,392 | 0.405 / 0.2964 | 0 / 0.109 |
| `noml-base` (`x:v021-noml,mode=base`) | noml-base | 124,1 | -40,0 | [-73,2; -6,8] | [-73,0; -7,0] | schlechter | 0,440 | 0.4067 / 0.2731 | 0 / 0.108 |
| `noml-cal` (`x:v021-noml,cal=fold-calibration-0.4.0-noml`) | noml-cal | 146,0 | -18,1 | [-43,0; 6,7] | [-51,6; 15,3] | nicht unterscheidbar | 0,341 | 0.2986 / 0.3035 | 0 / 0.1 |
| `noml-ctx` (`x:v021-noml,rule=ctx`) | noml-ctx | 142,9 | -21,2 | [-41,5; -0,8] | [-45,4; 3,1] | schlechter | 0,387 | 0.4102 / 0.3025 | 0 / 0.1102 |
| `tag` (`tag`) | tag | 52,8 | -111,3 | [-148,7; -74,0] | [-161,5; -61,2] | schlechter | – | – / – | – / – |
| `v021-ens8` (`x:v021-ens8`) | v021-ens8 | 164,1 | – | – | – | – | 0,396 | 0.403 / 0.3004 | 0 / 0.1143 |
| `v021-noml` (`x:v021-noml`) | v021-noml | 145,0 | -19,1 | [-37,4; -0,8] | [-33,9; -4,3] | schlechter | 0,416 | 0.4078 / 0.2844 | 0 / 0.109 |
| `v030-full` (`x:v030-full`) | v030-full | 127,3 | -36,8 | [-73,4; -0,3] | [-60,6; -13,0] | schlechter | 0,261 | 0.4453 / 0.3417 | 0.1016 / 0.1013 |

10 Vergleiche gegen die Basis, unkorrigierte 95-%-Intervalle (beschreibend; bei 10 Vergleichen ist im Mittel etwa 0,5 „besser“/„schlechter“ allein durch Zufall zu erwarten). Intervall über Besetzungen: Mittel je Besetzung, 6 Besetzungen.

