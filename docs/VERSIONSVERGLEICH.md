# Versionsvergleich PAI 0.1.0 – 0.4.0

Fachliche und technische Unterschiede der gesicherten Stände ([Referenzsicherung](REFERENZEN_0.4.md)). Codeumfang aus
`git diff --shortstat` zwischen den Referenzzweigen (nur `src/`): 0.1.0 → 0.2.0: 43 Dateien, +4.255/−54 Zeilen; 0.2.0 → 0.3.0:
24 Dateien, +1.397/−115 Zeilen. Strategische Ergebnisse stammen aus den präregistrierten Läufen der jeweiligen Berichte.

## Strategie (Modul G)

| Merkmal | 0.1.0 | 0.2.0 (`pai-g-0.2.1`) | 0.3.0 (`pai-g-0.3.0`) | Kandidat 0.3.1 | 0.4.0 |
|---|---|---|---|---|---|
| Entscheidungsmodell | nur Limp-Situationen (`vslimp.js`), sonst Referenz-Bot | EV je Option über modellierte Ranges (Monte Carlo), alle Straßen | wie 0.2.0 | wie 0.3.0 | V040_MODELL |
| Gleichstände an Quantilschwellen | – | alle gleich starken Hände auf der Verteidigungsseite (`ties = v021`) | exakter Anteil je Kombination (`ties = exact`, L-39) | wie 0.3.0 | V040_TIES |
| Preflop-Fold gegen 3-/4-Bets | – | `foldTo3Bet` für alle Gegner | feste Anteile je Rolle (`PRE_FOLD`, B-4) | wie 0.3.0 | V040_ROLES |
| Re-Raises der Gegner | – | nicht modelliert | Re-Raise-Modell mit Rollen, Mehrwege, Mindest-Raise | wie 0.3.0 | V040_RR |
| Profilsicht für Anpassung | – | hand-gewichtete `recent`-Sicht | Relevanz-Sicht nach Pausen (S7) | wie 0.3.0 | V040_REL |
| Gezielte Muster im Range-Modell | – | – | belastbare Schlussfolgerungen (S8) | wie 0.3.0 | V040_TGT |
| Robustheitsregel | – | `v2` | `ctx` | `ctx` | V040_RULE |
| Fold-Kalibrierung | – | – | nur „adaptiv mit ML“ | zusätzlich `base`/`adaptive` | V040_CAL |
| ML-Fold-Schätzung | – | `ensemble-v8` | `gbm-v6` | `gbm-v6` | V040_ML |
| Ohne ML-Modell | – | Robust ohne ML (nicht eigens validiert) | Warnung, Rückfall `pai-ctx` (unter Referenz-Bot) | – | V040_FALLBACK |

**Ergebnisse (Simulation, BB/100):** `test3` – 0.1.0 36,1; 0.2.0 132,3; 0.3.0 111,0 (−21,4 gegenüber 0.2.0). `test4` – 0.2.0 150,4;
0.3.0 124,3 (−26,1); Kandidat 0.3.1 118,3. 0.4.0: siehe [Strategie-Bericht 0.4.0](STRATEGIE_BERICHT_0.4.md).

## Übrige Module

| Bereich | 0.1.0 | 0.2.0 | 0.3.0 | 0.4.0 |
|---|---|---|---|---|
| Gegnergedächtnis (D/I) | Profile, Kennzahlen mit Intervallen | Sperren über Tabs/Prozesse, Szenarien 7/9 | Relevanz-Sicht, Szenarien 13/13, SQLite-Layout 2 (1 Mio. Hände 682 MB) | V040_MEM |
| Muster (E) | Hypothesen mit Holdout | Wechselerkennung | gezielte Muster mit E-Werten (S8) | V040_PAT |
| ML (F) | – | acht Modellfamilien, Register | Validierung gegen neue Gegnergruppen, aktiv `gbm-v6` | V040_MLF |
| Visuelle Offline-Forschung (B) | – | 12/14 Kriterien | 19/21 | V040_VIS |
| Coach/Oberfläche (H) | – | Schnittstelle `pai-events-v1`, sieben Bereiche | erweiterte Bereiche, Import, Warnung ohne ML | V040_UI |
| Benchmark (J) | `pai.benchmark/1` | `/2` mit versiegeltem Entscheidungsteil | Referenzdatensatz `pai-referenz-v1` | V040_J |
| Import (A) | PokerTrainer-Sicherung | JSON Lines, Pseudonymisierung | Importarchitektur mit Berechtigung und Herkunft | unverändert |
