# Modul F 0.3.0 – Validierung gegen neue Gegner (automatisch erzeugt)

Lauf 2026-11-27T11:18:16.711Z, Seed ml-v03-1. Training/Validierung: gestörte Grundtypen; Kalibrierung (Temperatur): Gruppe „calib“ (eq, polar, stark gestörte Grundtypen); abschließender Test: Gruppe „testNew“ (spr, mimic, tilt, eq/polar mit neuen Parametern) – nicht für Auswahl oder Kalibrierung verwendet.

| Modell | LL bekannt | LL calib | LL neu | Brier neu | Genauigkeit neu | ECE neu | ΔLL neu gegen Bayes [95 %] |
|---|---|---|---|---|---|---|---|
| bayes | 0.6614 | 0.6568 | 0.6720 | 0.4189 | 69.3 % | 0.0078 | – |
| sequence | 0.6417 | 0.6454 | 0.6596 | 0.4088 | 70.6 % | 0.0088 | -0.0124 [-0.0170; -0.0079] |
| logreg | 0.6308 | 0.6420 | 0.6567 | 0.4083 | 70.2 % | 0.0073 | -0.0153 [-0.0233; -0.0070] |
| tree | 0.6420 | 0.6588 | 0.6758 | 0.4175 | 70.0 % | 0.0204 | 0.0038 [-0.0066; 0.0147] |
| forest | 0.6320 | 0.6458 | 0.6610 | 0.4101 | 70.6 % | 0.0112 | -0.0110 [-0.0201; -0.0017] |
| gbm **(gewählt)** | 0.6260 | 0.6423 | 0.6560 | 0.4077 | 70.8 % | 0.0125 | -0.0160 [-0.0260; -0.0059] |
| mlp | 0.6312 | 0.6548 | 0.6695 | 0.4169 | 69.5 % | 0.0107 | -0.0024 [-0.0178; 0.0140] |
| ensemble | 0.6233 | 0.6387 | 0.6530 | 0.4058 | 70.7 % | 0.0110 | -0.0190 [-0.0289; -0.0092] |

## Neuronales Netz (mlp) gegen die anderen Modelle auf der neuen Testgruppe

| Vergleich | ΔLL [95 %] | Spieler besser |
|---|---|---|
| mlp − bayes | -0.0024 [-0.0178; 0.0140] | 17/26 |
| mlp − sequence | 0.0100 [-0.0035; 0.0235] | 14/26 |
| mlp − logreg | 0.0128 [0.0047; 0.0212] | 7/26 |
| mlp − tree | -0.0062 [-0.0157; 0.0052] | 21/26 |
| mlp − forest | 0.0086 [-0.0007; 0.0193] | 13/26 |
| mlp − gbm | 0.0135 [0.0069; 0.0210] | 4/26 |
| mlp − ensemble | 0.0166 [0.0101; 0.0236] | 2/26 |
