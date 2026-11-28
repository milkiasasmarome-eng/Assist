# Versionsvergleich PAI 0.1.0 – 0.4.0

Fachliche und technische Unterschiede der gesicherten Stände ([Referenzsicherung](REFERENZEN_0.4.md)). Codeumfang aus
`git diff --shortstat` zwischen den Referenzzweigen (nur `src/`): 0.1.0 → 0.2.0: 43 Dateien, +4.255/−54 Zeilen; 0.2.0 → 0.3.0:
24 Dateien, +1.397/−115 Zeilen. Strategische Ergebnisse stammen aus den präregistrierten Läufen der jeweiligen Berichte.

## Strategie (Modul G)

| Merkmal | 0.1.0 | 0.2.0 (`pai-g-0.2.1`) | 0.3.0 (`pai-g-0.3.0`) | Kandidat 0.3.1 | 0.4.0 |
|---|---|---|---|---|---|
| Entscheidungsmodell | nur Limp-Situationen (`vslimp.js`), sonst Referenz-Bot | EV je Option über modellierte Ranges (Monte Carlo), alle Straßen | wie 0.2.0 | wie 0.3.0 | wie 0.2.0 |
| Gleichstände an Quantilschwellen | – | alle gleich starken Hände auf der Verteidigungsseite (`ties = v021`) | exakter Anteil je Kombination (`ties = exact`, L-39) | wie 0.3.0 | wie 0.2.0 (`v021`; exakt −25,9 auf dev03) |
| Preflop-Fold gegen 3-/4-Bets | – | `foldTo3Bet` für alle Gegner | feste Anteile je Rolle (`PRE_FOLD`, B-4) | wie 0.3.0 | wie 0.2.0 (Rollen auf val04 nicht belegt) |
| Re-Raises der Gegner | – | nicht modelliert | Re-Raise-Modell mit Rollen, Mehrwege, Mindest-Raise | wie 0.3.0 | **nicht modelliert** (−53,2 auf dev03, Hauptursache des Rückschritts) |
| Profilsicht für Anpassung | – | hand-gewichtete `recent`-Sicht | Relevanz-Sicht nach Pausen (S7) | wie 0.3.0 | Relevanz-Sicht (S7, in Simulationen ohne Wirkung) |
| Gezielte Muster im Range-Modell | – | – | belastbare Schlussfolgerungen (S8) | wie 0.3.0 | gezielte Muster (S8, in Simulationen ohne Wirkung) |
| Robustheitsregel | – | `v2` | `ctx` | `ctx` | `v2` (`ctx` auf val04 nicht belegt) |
| Fold-Kalibrierung | – | – | nur „adaptiv mit ML“ | zusätzlich `base`/`adaptive` | keine (Kalibrator nicht übernommen, B2) |
| ML-Fold-Schätzung | – | `ensemble-v8` | `gbm-v6` | `gbm-v6` | `ensemble-v8@0.2` (Regel 3, Prognose besser) |
| Ohne ML-Modell | – | Robust ohne ML (nicht eigens validiert) | Warnung, Rückfall `pai-ctx` (unter Referenz-Bot) | – | validierter Rückfall `pai-040-noml` (test5: +49,4 [30,8; 68,0] gegen Referenz-Bot), tatsächlich verwendet |

**Ergebnisse (Simulation, BB/100):** `test3` – 0.1.0 36,1; 0.2.0 132,3; 0.3.0 111,0 (−21,4 gegenüber 0.2.0). `test4` – 0.2.0 150,4;
0.3.0 124,3 (−26,1); Kandidat 0.3.1 118,3. 0.4.0 auf `test5` (neue, getrennt erzeugte Gruppe, 100 Tische × 2.000 Hände): 119,0 BB/100, **Hand für Hand identisch mit 0.2.0**; 0.3.0 auf `test5` −22,8 [−39,8; −5,7] gegenüber 0.2.0 (dritte unabhängige Bestätigung des Rückschritts); [Strategie-Bericht 0.4.0](STRATEGIE_BERICHT_0.4.md).

## Übrige Module

| Bereich | 0.1.0 | 0.2.0 | 0.3.0 | 0.4.0 |
|---|---|---|---|---|
| Gegnergedächtnis (D/I) | Profile, Kennzahlen mit Intervallen | Sperren über Tabs/Prozesse, Szenarien 7/9 | Relevanz-Sicht, Szenarien 13/13, SQLite-Layout 2 (1 Mio. Hände 682 MB) | Speicherformat 3, 9 DB-Korrekturen, Szenarien 13/13, Teststärkestudie 350 Läufe |
| Muster (E) | Hypothesen mit Holdout | Wechselerkennung | gezielte Muster mit E-Werten (S8) | Beleglage (vorhanden/ausgeschlossen/verändert/unzureichende Daten/widersprüchlich) |
| ML (F) | – | acht Modellfamilien, Register | Validierung gegen neue Gegnergruppen, aktiv `gbm-v6` | `ensemble-v8@0.2` (Regel 3, Prognose besser)F |
| Visuelle Offline-Forschung (B) | – | 12/14 Kriterien | 19/21 | 37/37 (K8, K19 behoben; neue Splits test4s/test4v) |
| Coach/Oberfläche (H) | – | Schnittstelle `pai-events-v1`, sieben Bereiche | erweiterte Bereiche, Import, Warnung ohne ML | Transparenz der tatsächlich verwendeten Konfiguration, ML-Profile aus gespeicherten Händen |
| Benchmark (J) | `pai.benchmark/1` | `/2` mit versiegeltem Entscheidungsteil | Referenzdatensatz `pai-referenz-v1` | System-C-Spezifikation, Prototyp |
| Import (A) | PokerTrainer-Sicherung | JSON Lines, Pseudonymisierung | Importarchitektur mit Berechtigung und Herkunft | unverändert |
