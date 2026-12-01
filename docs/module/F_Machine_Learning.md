# Modul F – Machine Learning

| Nr. | Punkt | Inhalt |
|---|---|---|
| 1 | Bezeichnung, ID | Machine Learning, `PAI-F`, Version **0.3.0** (Entwicklungsfassung) (Formate `pai.mlspec/1`, `pai.mlprofile/1`, `pai.mldataset/1`, `pai.mlmodel/1`, `pai.mlregistry/1`, `pai.mlcompare/1`) |
| 2 | Aufgabe | Wahrscheinlichkeit der nächsten Aktion eines Gegners (fold/check/call/bet/raise) zur Entscheidungszeit schätzen – nur aus öffentlichen Informationen und seinem Profil aus früheren Händen; Modelle vergleichen, kalibrieren, versionieren und nur bei nachgewiesenem Vorteil übernehmen. Zusätzlich: Spielertyp aus Profilkennzahlen (Verhaltensklassifizierung). |
| 3 | Stand | Implementiert und getestet: Datensatz, Merkmalsvektor, 8 Modellarten, Bewertung, Modellregister mit Rollback, Vorhersage-API, Verhaltensklassifizierung. Seit 0.2.0 über `src/strategy/ml-bridge.js` an die Strategie-Engine (Modul G) angebunden; im Coach (Modul H) Standard laut `src/strategy/config.js`, ohne nutzbares Modell gilt der Rückfall ohne ML. Aktuelle Pflichtangaben: Abschnitt 17. |
| 4 | Nutzungsumfang | **Nur Simulation und eigene Trainingsdaten.** Trainiert und geprüft ausschließlich auf synthetischen Händen des eigenen Simulators (`src/sim`). Keine Daten echter Mitspieler, keine Anwendung auf fremde Plattformen (AGENTS.md, Grundsatz 1). Ausgaben sind Modellschätzungen (`method: "model"`), keine Solver- oder GTO-Ergebnisse. |
| 5 | Laufzeitabhängigkeiten | keine (reines JavaScript, ES-Module, läuft in Node 22 und im Browser). Python/scikit-learn nur als unabhängige Referenz im Test F8 (`tools/ml/sklearn_ref.py`). |

## 0. Architektur und Abhängigkeiten

```mermaid
flowchart LR
  SIM[src/sim generate<br/>synthetische Hände] --> RB[dataset.js RowBuilder<br/>publicView ⇒ ohne Oracle]
  RB -->|extractHand je Hand| EV[Ereignisse je Entscheidung]
  EV --> FZ[features.js featurize<br/>ctx + Profil früherer Hände]
  PP[population-prior.js<br/>eigene Simulation] --> FZ
  RB -->|nach der Hand| MP[profile-stats.js<br/>ML-Profil fortschreiben]
  MP --> FZ
  FZ --> DS[(Datensatz train/val/test<br/>getrennt nach Spieler)]
  DS --> TR[models/* Training<br/>Raster auf val, Temperatur]
  TR --> CMP[tools/ml/compare.js<br/>Kriterien vorab festgelegt]
  CMP --> REG[(registry.js<br/>models/*.json, SHA-256)]
  REG --> PR[predictor.js<br/>createPredictor]
  G[Modul G Strategie-Engine] -. ctx, Profil .-> PR
  PR -. Wahrscheinlichkeiten .-> G
```

Genutzte Module: `src/memory/extract.js` (Ereignisse, Kennzahlen), `src/data/hand.js` (`publicView`), `src/patterns/miner.js` (`situationOf`, eine Quelle der Wahrheit für Situationen), `src/core/rng.js` (Zufall), `src/core/hash.js` (kanonisches JSON); nur für die Datenerzeugung `src/sim/*`. Modul F wird von keinem anderen Modul importiert; die Strategie-Engine soll ausschließlich `predictor.js` (und für Profile `profile-stats.js`) nutzen.

## 1. Eingaben

**Entscheidungssituation `ctx`** – Felder wie die Ereignisse von `src/memory/extract.js`:

| Feld | Bedeutung | Werte |
|---|---|---|
| `st` | Straße | 0 Preflop, 1 Flop, 2 Turn, 3 River |
| `facing` | offener Einsatz | preflop `unopened`, `limped`, `raise`, `3bet`, `4bet+`; postflop `none`, `bet`, `raise` |
| `canCheck`, `canRaise` | erlaubte Aktionen | boolesch |
| `pos` | Position | BTN, SB, BB, UTG, UTG1, UTG2, LJ, HJ, CO |
| `stack` | effektiver Stack in BB (Klasse) | `<20`, `20–40`, `40–80`, `80–150`, `≥150` |
| `nOpp` | Gegner noch in der Hand | Zahl |
| `isPFA`, `ip` | Preflop-Aggressor, in Position (nur postflop) | boolesch |
| `tex`, `suit` | Board-Textur (`dry`/`semi-wet`/`wet`, optional `+paired`), Farbstruktur | wie `boardTexture` |
| `limpers` | Limper vor dem Spieler (preflop) | Zahl |
| `prev` | eigene Voraktion in dieser Hand (optional) | `none`, `check`, `call`, `bet`, `raise` |

`action` und `size` (Ergebnis der Entscheidung) werden **nie gelesen** (Test F1). Ungültige Situationen (Straße, `facing` passt nicht zu `canCheck`) ⇒ `TypeError`.

**Profil `profileStats`** aus früheren Händen: bevorzugt `pai.mlprofile/1` (`src/ml/profile-stats.js`: Kennzahlen wie im Gegnergedächtnis plus Aktionszähler je Situation, gesamt und exponentiell vergessen mit Halbwertszeit 100 bzw. 400 Entscheidungen). Erzeugung: `mlProfileFromHands(hands, key)` aus Rohdaten oder fortlaufend `updateMLProfile(p, beobachtung)` nach jeder abgeschlossenen Hand. Ein Profil bzw. eine Profilsicht aus `src/memory/profile.js` wird ebenfalls angenommen – dann **ohne** Situationszähler (die Situationsmerkmale fallen auf den Populations-Prior zurück; Test F3).

## 2. Ausgaben

`createPredictor(registry).predict(ctx, profileStats)` → `{fold, check, call, bet, raise}`: illegale Aktionen exakt 0, legale > 0 (Untergrenze 10⁻⁶ vor der Normierung), Summe 1, synchron. `predictDetailed` liefert zusätzlich `method: "model"`, Version und Quelle (`active`, `fallback`). `classifyBehavior(model, profil)` → Wahrscheinlichkeit je Grundtyp (tag, nit, lag, fish, maniac, calling).

**Legale Aktionen (Maske):** Check möglich ⇒ check und – falls Raise erlaubt – bet (postflop) bzw. raise (Option des Big Blind preflop). Einsatz offen ⇒ fold, call und – falls erlaubt – raise. Fold bei möglichem Check ist regelkonform, aber dominiert und gehört nicht zur Maske; solche Beobachtungen werden im Datensatz gezählt und verworfen (im Simulator 0).

## 3. Merkmalsvektor (`featurize`, 78 Merkmale)

| Gruppe | Merkmale | Anzahl |
|---|---|---|
| Situation | Straße (one-hot), `facing` (8 one-hot), canCheck, canRaise | 14 |
| Kontext | Position (9), Stack-Klasse (5), Gegnerzahl (1, 2, 3+ und nOpp/8), PFA, in Position, Textur (3) + paired, Farbstruktur (5), Limper/4, eigene Voraktion (5) | 35 |
| Profil | ln(1 + Hände); 16 Kennzahlen (VPIP, PFR, RFI, Open Limp, Overlimp, 3-Bet, Fold to 3-Bet, Limp-Call, Blind Defense, Flop C-Bet, Fold to Flop C-Bet, Check-Raise, Donk Flop, Double Barrel, WTSD, AFq), geglättet (x + 10·m)/(n + 10) mit Populationsrate m | 17 |
| Situationshistorie | ln p̂(a) je Aktion aus den früheren Aktionen des Spielers in genau dieser Situation, geglättet (c_a + 5·π_a)/(N + 5) mit Populationsverteilung π; ln(1 + N); dasselbe mit vergessenen Zählern (Halbwertszeit 100 Entscheidungen) | 12 |

Die Namen in Vektorreihenfolge stehen in `FEATURE_NAMES`. Der **Populations-Prior** (`src/ml/population-prior.js`) wird von `tools/ml/build-prior.js` aus einer eigenen Simulation (Seed `ml-prior`, 3.000 Hände, 24 eigene Spieler) erzeugt, die mit keinem Trainings- oder Testspieler überlappt. Deshalb verändern spätere Hände die Merkmale früherer Zeilen nicht (Test F2); Test F13 prüft, dass die Datei der Erzeugung entspricht.

## 4. Datensatz und strikte Trennung

- Eine Zeile je Gegner-Entscheidung: Merkmale, Maske, beobachtete Aktion, Spieler, Straße, Anzahl früherer Hände, Phase (vor/nach Strategiewechsel). Profile werden **erst nach jeder Hand** fortgeschrieben (Test F2b vergleicht jede Stichprobe mit einem unabhängig aus strikt früheren Händen berechneten Profil; eine Mutationsprobe mit Leckage der laufenden Hand wird in 50/50 Stichproben erkannt). Das Oracle-Feld wird vor der Verarbeitung entfernt (`publicView`); verändertes oder fehlendes Oracle ergibt denselben Datensatz-Hash (Test F2).
- Zeilen mit nur einer legalen Aktion werden nicht verwendet (gezählt als `forced`).
- **Trennung nach Spieler-ID**, nicht nach Zeile; die Pipeline bricht ab, wenn ein Spieler in zwei Datensätzen vorkommt.
- Trainingsverteilung: die sechs Grundtypen des Simulators, je Spieler alle Wahrscheinlichkeitsparameter log-normal gestört (σ = 0,25).
- Prüfsumme SHA-256 über alle Spalten je Datensatz und über alle Datensätze; Seeds fest.

**Testsets (vorab festgelegt, `tools/ml/config.js`, Modus `final`, Seed `ml-final-1`):**

| Satz | Herkunft | Spieler | Zweck |
|---|---|---|---|
| `train` | Hauptsimulation, 9.000 Hände | 36 (6 je Grundtyp) | Training |
| `val` | Hauptsimulation | 12 (2 je Grundtyp) | Hyperparameter, frühes Stoppen, Temperatur |
| `testKnown` | Hauptsimulation | 18 (3 je Grundtyp) | bekannte Strategietypen, neue Spieler |
| `testUnseen` | eigene Simulation, 4.200 Hände | 24 (6 Strategien × 4) | Strategietypen, die im Training nicht vorkommen (`tools/ml/unseen-strategies.js`, nur für Tests) |
| `testShift` | eigene Simulation, 3.200 Hände | 16 (8 Wechselpaare × 2), Wechsel nach 400 eigenen Händen | Strategiewechsel; ausgewertet gesamt, vor, nach und in den ersten 150 Händen nach dem Wechsel |
| Verhalten | eigene Simulation, 9.200 Hände | 120 (je Typ 12/4/4) | Verhaltensklassifizierung |

Füllspieler machen die Poolgrößen teilerfremd zu 6, damit die reihum besetzten 6er-Tische wechseln; ihre Zeilen werden nicht verwendet.

## 5. Modelle (alle reines JavaScript, `src/ml/models/`)

Alle Ausgaben werden über die legalen Aktionen normiert (maskierte Softmax bzw. Renormierung der Blattverteilungen) und anschließend mit einer **Temperatur** T kalibriert: p_T ∝ p^(1/T), T minimiert den Log Loss auf den Validierungsspielern (goldener Schnitt über ln T ∈ [ln 0,25; ln 4]).

| Modell | Datei | Verfahren | Trainingsparameter (Raster, Auswahl auf `val`) |
|---|---|---|---|
| Bayes-Basismodell | `bayes.js` | Dirichlet-Multinomial je Situation und Spieler: p(a) = (n_a + α·π_a(s))/(N + α), π aus den Trainingszeilen (Dirichlet(1)) | α ∈ {1, 2, 5, 10, 20, 50} |
| Sequenzmodell | `sequence.js` | Markov-Kette 1. Ordnung über die eigene Voraktion in der Hand mit Back-off auf die Situation (Stärke β), multipliziert mit einem Spielerfaktor aus exponentiell vergessenen Zählern (Stärke α, Halbwertszeit H) | β ∈ {2, 10, 50}, α ∈ {5, 20, 50}, H ∈ {100, 400, ∞} Entscheidungen |
| Logistische Regression | `logreg.js` | multinomial, maskierte Softmax, L2 (Achsenabschnitte unbestraft), standardisierte Merkmale, L-BFGS (m = 10, Armijo) mit Warmstart | λ ∈ {10⁻³, 10⁻⁴, 10⁻⁵}, ≤ 300 Iterationen, Abbruch bei relativer Zielwertänderung < 10⁻⁹ |
| Entscheidungsbaum | `tree.js` | histogrammbasiert (≤ 32 Klassen je Merkmal), Entropie-Gewinn, Blätter (c + 2·p_Eltern)/(N + 2) | (Tiefe, Mindestblatt) ∈ {(6, 100), (10, 50), (14, 25)} |
| Random Forest | `forest.js` | 30 Bäume auf 50-%-Teilstichproben ohne Zurücklegen, mtry = √78 ≈ 9 je Knoten, Mittel der Blattverteilungen | (Tiefe, Mindestblatt) ∈ {(12, 40), (16, 20)} |
| Gradient Boosting | `gbm.js` | Softmax, je Runde und Klasse ein Regressionsbaum (Tiefe 3) auf g = p − y, h = p(1 − p), Gewinn G²/(H + λ), Blatt −G/(H + λ)·η | η = 0,1, λ = 1, min. Hesse-Summe 2, Zeilen 50 %, Spalten 50 % je Baum, ≤ 400 Runden, frühes Stoppen (alle 10 Runden, Geduld 50) |
| Neuronales Netz | `mlp.js` | MLP mit ReLU, maskierte Softmax, He-Initialisierung (seedbar), Adam (β₁ 0,9, β₂ 0,999) mit entkoppeltem Weight Decay, Mini-Batches | Architektur 78-64-32-5 oder 78-32-5; Lernrate 2·10⁻³, Batch 128, ≤ 15 Epochen, Geduld 3, Weight Decay 10⁻⁴ |
| Ensemble | `ensemble.js` | gleichgewichtetes Mittel der temperatur-kalibrierten logistischen Regression, des Forests, des Boostings und des Netzes; danach eigene Temperatur | – |
| Verhaltensklassifizierung | `../behavior.js` | multinomiale logistische Regression auf dem Profilteil der Merkmale, Temperatur | λ ∈ {10⁻¹, 10⁻², 10⁻³} |

Ohne aktives Modell (oder wenn es nicht ladbar ist) arbeitet die Vorhersage-API mit dem **Bayes-Basismodell auf dem Populations-Prior** (α = 10, ohne Training); scheitert ein Modell unerwartet, wird für diesen Aufruf zurückgefallen, im äußersten Fall auf die Gleichverteilung über die legalen Aktionen.

## 6. Mathematische Grundlagen der Bewertung

- **Log Loss** −(1/n) Σ ln p(y) (Untergrenze 10⁻¹⁵), **Brier** (1/n) Σ_i Σ_k (p_ik − 1[k = y_i])², **Genauigkeit** argmax = y.
- **ECE** (Top-Label, Guo et al. 2017): 15 gleich breite Klassen der Konfidenz, Σ (n_b/n)·|Trefferquote_b − Konfidenz_b|. **Reliability-Bins** klassenweise über alle Paare (Zeile, legale Aktion), 10 Klassen, dazu klassenweise ECE.
- **Gepaarter Bootstrap über Spieler**: Δ = (Σ LL_A − Σ LL_B)/Σ n über eine mit Zurücklegen gezogene Stichprobe von Spielern (2.000 Wiederholungen, Seed fest), 95-%-Perzentilintervall. Spieler sind die unabhängigen Einheiten; Entscheidungen desselben Spielers sind abhängig.
- **Verhaltensklassifizierung**: zusätzlich die ECE, die bei perfekter Kalibrierung mit derselben Stichprobengröße zu erwarten wäre (Etiketten aus den eigenen Vorhersagen gezogen, 500 Simulationen) – ECE ist bei kleinem n nach oben verzerrt.

## 7. Bewertungskriterien (vorab festgelegt)

Festgelegt am **27.11.2026, 00:40 MEZ, vor dem Abschlusslauf**, in `tools/ml/criteria.js` (SHA-256 `d4b5593bd141869691c859a6cca77c7839db51732a28879c39c2cefa8c2db82c`; Konfiguration `tools/ml/config.js` `fbe775b78e3944aaa09d3eb2b675b394d6995852e3992d78cc6f3215babe00c7`; unbekannte Strategien `381dd991a99aa671b202510df3cbc1058eb583b0f0c53c9f14fa9eafd04dc655`). Die Prüfsummen werden im Ergebnis protokolliert; sie müssen mit diesen Werten übereinstimmen. Nach dem Abschlusslauf werden Kriterien und Testsets nicht geändert (Lernprotokoll L-18).

1. **Reihenfolge nach Komplexität:** Bayes → Sequenz → logistische Regression → Baum → Forest → Boosting → neuronales Netz → Ensemble. Jedes Modell wird genau einmal gegen das bis dahin gewählte (einfachere) Modell geprüft und ersetzt es nur, wenn **alle** Bedingungen erfüllt sind:
2. bekannte Strategietypen (`testKnown`): obere 95-%-Grenze von ΔLL < 0 **und** ΔLL ≤ −0,003 nats (praktische Relevanz);
3. unbekannte Strategien (`testUnseen`): obere 95-%-Grenze von ΔLL < 0,03 nats (nicht wesentlich schlechter);
4. Strategiewechsel (`testShift`): obere 95-%-Grenze von ΔLL < 0,03 nats;
5. ECE auf `testKnown` ≤ 0,03;
6. Median der Vorhersagezeit über die Vorhersage-API ≤ 1 ms;
7. Gewichte ≤ 5 MB JSON (Einsatz im Browser).

Hyperparameter, frühes Stoppen und Temperatur werden **nur** auf den Validierungsspielern bestimmt; die Testsets werden im Abschlusslauf genau einmal ausgewertet. Das neuronale Netz wird zusätzlich gegen jedes einfachere Verfahren verglichen (nicht entscheidungsrelevant, im Bericht).

**Entwicklung vor dem Abschlusslauf** (eigene Seeds `ml-tiny-1`, `ml-dev-1`, eigene Spieler-IDs, keine Abschlussdaten): Fehler und Anpassungen siehe Abschnitt 12. Geändert wurden dabei nur Größe der Testsets, Toleranz für unbekannte Strategien und Wechsel (0,02 → 0,03, weil der Mini-Lauf mit 12 Spielern zeigte, dass schon ein gleich gutes Modell an 0,02 scheitern würde), Forest-Raster (Größe), Größenkriterium, Abbruchkriterium der logistischen Regression und der eigene Datensatz der Verhaltensklassifizierung.

## 8. Modellregister (`src/ml/registry.js`, Dateien unter `models/`)

- `models/registry.json` (`pai.mlregistry/1`): je Version ID, laufende Nummer, Modellart, Hyperparameter, Temperatur, Datensatz-Hash, Hash der Merkmals-Spezifikation, Kennzahlen, Annahmeprüfung (bestanden, Referenzversion, Einzelprüfungen, Δ mit Intervallen, Prüfsumme der Kriterien), Status `candidate`/`active`/`archived`, `validated`, SHA-256 der Gewichte, Verlauf; dazu `activeHistory` und ein Ereignisprotokoll.
- `models/<id>.json` (`pai.mlmodel/1`): Gewichte samt Merkmals-Spezifikation (Populations-Prior), damit Training und Vorhersage dieselben Merkmale verwenden.
- **Übernahme** (`promote`) nur mit `acceptance.passed === true` **und** wenn sich der Vergleich auf das derzeit aktive Modell bezog; Ausnahme: Basismodell ohne Vorgänger. Vor jeder Übernahme und jedem Rollback wird die Prüfsumme geprüft.
- **Rollback** kehrt zur zuletzt aktiven, validierten, unbeschädigten Version zurück und überspringt beschädigte (Test F9).
- Große Kandidaten ohne bestandene Annahme (> 2 MB) werden nur als Eintrag ohne Gewichte geführt und sind nicht übernehmbar.
- Speicher über `{read, write, list}`: `createMemoryStore()` (Browser, Tests) oder `createFileStore(dir)` (Node, atomares Schreiben).

Nutzung:

```js
import { ModelRegistry, createFileStore } from './src/ml/registry.js';
import { createPredictor } from './src/ml/predictor.js';
import { mlProfileFromHands } from './src/ml/profile-stats.js';
const reg = await ModelRegistry.open(createFileStore('models'));
await reg.loadActive();                       // prüft die Prüfsumme; bei Fehler Rückfall
const pr = createPredictor(reg);              // pr.version, pr.source
const p = pr.predict(ctx, mlProfileFromHands(rohdatenHände, 'sim/k7'));
```

## 9. Fehlerbehandlung

| Fall | Verhalten |
|---|---|
| kein aktives Modell, Gewichte fehlen, Prüfsumme weicht ab | Predictor nutzt das Bayes-Basismodell auf dem Populations-Prior (`source: "fallback"`, Grund in `reason`) |
| Modell wirft oder liefert NaN | Rückfall für diesen Aufruf (gezählt in `stats.errors`); NaN ⇒ Gleichverteilung über die legalen Aktionen |
| ungültige Situation | `TypeError` (wird nicht verschleiert) |
| unbekannte Kategorie (z. B. neue Position) | betreffende one-hot-Gruppe bleibt 0 |
| unbekannte Situation | Prior der Spezifikation, sonst Gleichverteilung |
| Übernahme ohne bestandene Tests, gegen veraltete Referenz, ohne Gewichte | Ausnahme, Register unverändert |
| Prior veraltet | `compare.js` bricht ab; Test F13 schlägt fehl |
| leerer Datensatz, Spieler in zwei Splits, Simulationsfehler | Abbruch der Pipeline |

## 9a. Performance

Anforderung: Median der Vorhersagezeit über `createPredictor().predict` ≤ 1 ms (Kriterium 6, gemessen über 3 × 2.000 Entscheidungen mit echten Profilen aus dem Testset, einschließlich `featurize`). Gemessene Werte je Modell, Trainingszeiten, Parameterzahl und Größe der Gewichte stehen im Ergebnisblock (Abschnitt 11) und im Bericht (Abschnitt 4); die Vorhersage über die API ist bitgleich mit der Vorhersage auf den Datensatzzeilen (Abweichung 0, ebenfalls dort). Rechenaufwand des Abschlusslaufs (Simulation, Training aller Modelle, Bewertung): siehe Kopf des Ergebnisblocks.

## 9b. Tests

`tests/unit/ml.test.js` (Teil von `npm test`, 15 Tests):

| Test | Prüft |
|---|---|
| F1 | Merkmalsvektor (Länge, Namen, Stellen), Masken aller Situationsarten, `action`/`size` ohne Einfluss, ungültige Eingaben |
| F2 | keine Leckage aus späteren Händen (Zeilen identisch, wenn Hände hinzukommen); Oracle verändert/entfernt ⇒ gleicher Hash; erste Entscheidung = leeres Profil |
| F2b | keine Leckage aus der laufenden Hand (Profil = unabhängig aus strikt früheren Händen berechnet) |
| F3 | ML-Profil aus Rohdaten = fortgeschriebenes Profil; Adapter für `src/memory/profile.js` |
| F4 | reproduzierbarer Datensatz-Hash, Trennung nach Spieler |
| F5 | alle 8 Modelle: illegale Aktionen 0, legale > 0, Summe 1, besser als Gleichverteilung, JSON-Rundreise bitgleich, Vorhersage-API = Zeilenvorhersage |
| F6 | reproduzierbares Training (Baum, Forest, Boosting, Netz, logistische Regression) |
| F7 | Gradient der maskierten Softmax gegen finite Differenzen; L-BFGS auf Rosenbrock |
| F8 | logistische Regression gegen scikit-learn (unabhängige Referenz; übersprungen und dann **nicht geprüft**, wenn Python/scikit-learn fehlen) |
| F9 | Register: Übernahme nur mit bestandenen Tests und richtiger Referenz, Rollback, beschädigte Versionen übersprungen, Persistenz, Rückfall des Predictors, Kandidat ohne Gewichte nicht übernehmbar |
| F10 | Vorhersage-API ohne Register und mit Gedächtnisprofil, Summen, ungültige Eingabe, Latenz < 1 ms mit Ensemble |
| F11 | Log Loss, Brier, Genauigkeit, ECE auf handgerechnetem Beispiel; deterministischer Bootstrap |
| F12 | Verhaltensklassifizierung: Summe 1, besser als Gleichverteilung |
| F13 | Populations-Prior entspricht der Erzeugung |
| F14 | Dateispeicher und Neustart; ausgeliefertes Register `models/` unbeschädigt, aktives Modell ladbar |

Der Modellvergleich selbst ist kein Unit-Test, sondern ein einmaliger Lauf (`tools/ml/compare.js --mode final`) mit gespeichertem Ergebnis.

## 10. Aufrufe

```bash
node tools/ml/build-prior.js [--check]            # Populations-Prior erzeugen bzw. prüfen
nice -n 10 node tools/ml/compare.js --mode final --replace   # Abschlussvergleich ⇒ tests/results/ml/, models/
node tools/ml/compare.js --mode dev               # Entwicklungslauf (eigene Seeds, temporäres Verzeichnis)
node tools/ml/report.js                           # REPORT.md und Ergebnisblock unten aus compare.json neu erzeugen
node --test tests/unit/ml.test.js                 # Unit-Tests F1–F14 (Teil von npm test)
```

## 11. Tatsächliche Ergebnisse

Der folgende Block wird von `tools/ml/report.js` aus `tests/results/ml/compare.json` erzeugt (keine handgeschriebenen Zahlen). Vollständiger Bericht: [tests/results/ml/REPORT.md](../../tests/results/ml/REPORT.md).

<!-- ERGEBNISSE:START -->
Abschlusslauf 2026-11-26T23:44:45.954Z (Modus final, Node v22.23.5, 2 Kerne): Laufzeit 64.8 s, CPU 63.3 s. Prüfsumme der Kriterien im Lauf: `d4b5593bd141869691c859a6cca77c7839db51732a28879c39c2cefa8c2db82c`.

**Trainingsdatenmenge:** train 48628 Entscheidungen von 36 Spielern; val 17174 Entscheidungen von 12 Spielern; testKnown 24650 Entscheidungen von 18 Spielern; testUnseen 33204 Entscheidungen von 24 Spielern; testShift 27206 Entscheidungen von 16 Spielern. Verhaltensklassifizierung: 360/120/120 Momentaufnahmen (Training/Validierung/Test).

**Aktives Modell: Ensemble (Mittel kalibrierter Modelle)** (`ensemble-v8`), Verlauf bayes-v1 → sequence-v2 → logreg-v3 → ensemble-v8.

| Modell | LL bekannt | LL unbekannt | LL Wechsel | ECE bekannt | Genauigkeit bekannt | Latenz Median | Parameter | JSON | Auswahl |
|---|---|---|---|---|---|---|---|---|---|
| bayes | 0.6721 | 0.6931 | 0.7132 | 0.0069 | 69.4 % | 2.9 µs | 111 | 3 KB | Basis |
| sequence | 0.6521 | 0.6879 | 0.6651 | 0.0100 | 71.0 % | 2.7 µs | 448 | 5 KB | angenommen gegen bayes |
| logreg | 0.6405 | 0.6939 | 0.6629 | 0.0089 | 71.9 % | 2.8 µs | 395 | 9 KB | angenommen gegen sequence |
| tree | 0.6507 | 0.7233 | 0.6867 | 0.0122 | 71.5 % | 2.6 µs | 390 | 6 KB | abgelehnt gegen logreg |
| forest | 0.6399 | 0.6943 | 0.6691 | 0.0081 | 72.2 % | 7.4 µs | 167450 | 2051 KB | abgelehnt gegen logreg |
| gbm | 0.6379 | 0.6939 | 0.6609 | 0.0099 | 71.9 % | 11.9 µs | 7277 | 86 KB | abgelehnt gegen logreg |
| mlp | 0.6397 | 0.6998 | 0.6711 | 0.0095 | 71.7 % | 10.4 µs | 7301 | 89 KB | abgelehnt gegen logreg |
| ensemble **(aktiv)** | 0.6337 | 0.6890 | 0.6595 | 0.0051 | 72.1 % | 25.5 µs | 182427 | 2236 KB | angenommen gegen logreg |

Begründung der Auswahl (ΔLL gegen das jeweils gewählte Modell, 95-%-Bootstrap-Intervall über Spieler):

- sequence gegen bayes: bekannt -0.0200 [-0.0251; -0.0151], unbekannt -0.0052 [-0.0102; -0.0006], Wechsel -0.0481 [-0.0594; -0.0373] ⇒ **angenommen**
- logreg gegen sequence: bekannt -0.0116 [-0.0157; -0.0075], unbekannt 0.0060 [-0.0043; 0.0169], Wechsel -0.0021 [-0.0080; 0.0031] ⇒ **angenommen**
- tree gegen logreg: bekannt 0.0103 [0.0064; 0.0139], unbekannt 0.0294 [0.0220; 0.0384], Wechsel 0.0237 [0.0146; 0.0339] ⇒ abgelehnt (bekannte Typen: obere 95-%-Grenze ΔLL < 0; bekannte Typen: ΔLL ≤ −0,003; unbekannte Strategien: obere Grenze ΔLL < 0.03; Strategiewechsel: obere Grenze ΔLL < 0.03)
- forest gegen logreg: bekannt -0.0005 [-0.0030; 0.0019], unbekannt 0.0004 [-0.0042; 0.0050], Wechsel 0.0062 [0.0009; 0.0120] ⇒ abgelehnt (bekannte Typen: obere 95-%-Grenze ΔLL < 0; bekannte Typen: ΔLL ≤ −0,003)
- gbm gegen logreg: bekannt -0.0026 [-0.0049; -0.0005], unbekannt 0.0000 [-0.0044; 0.0057], Wechsel -0.0020 [-0.0046; 0.0003] ⇒ abgelehnt (bekannte Typen: ΔLL ≤ −0,003)
- mlp gegen logreg: bekannt -0.0008 [-0.0036; 0.0019], unbekannt 0.0059 [0.0025; 0.0090], Wechsel 0.0082 [0.0020; 0.0150] ⇒ abgelehnt (bekannte Typen: obere 95-%-Grenze ΔLL < 0; bekannte Typen: ΔLL ≤ −0,003)
- ensemble gegen logreg: bekannt -0.0068 [-0.0086; -0.0052], unbekannt -0.0049 [-0.0072; -0.0026], Wechsel -0.0034 [-0.0057; -0.0011] ⇒ **angenommen**

Neuronales Netz gegen einfachere Verfahren (ΔLL bekannt): bayes -0.0324 [-0.0389; -0.0264]; sequence -0.0124 [-0.0172; -0.0080]; logreg -0.0008 [-0.0036; 0.0019]; tree -0.0110 [-0.0144; -0.0077]; forest -0.0002 [-0.0027; 0.0021]; gbm 0.0018 [-0.0006; 0.0044].

**Verhaltensklassifizierung** (Testspieler des Verhaltensdatensatzes): LL 0.5114 (Gleichverteilung 1.7918), Genauigkeit 70.0 %, ECE 0.0920 (bei perfekter Kalibrierung erwartet 0.0675, 95-%-Quantil 0.1051); nach Handzahl: 25 Hände 54 %, 50 Hände 58 %, 100 Hände 75 %, 200 Hände 79 %, 400 Hände 83 %.

**Register:** 8 Versionen, 7 mit gespeicherten und geprüften Gewichten; Vorhersage-API meldet `ensemble-v8` (active). Gleichheit Vorhersage-API gegen Zeilenvorhersage: größte Abweichung 0.0e+0.
<!-- ERGEBNISSE:END -->

## 12. Fehler und Erkenntnisse während der Entwicklung

| Nr. | Fehler | Ursache | Lösung | Prüfung | Arbeitsregel |
|---|---|---|---|---|---|
| F-L1 | Baum, Forest und Boosting lieferten nach dem Speichern gleichverteilte Vorhersagen | `Int32Array.slice()` bleibt typisiert; `JSON.stringify` schreibt typisierte Arrays als Objekt, die Rundreise ergab leere Bäume | `Array.from` in der Serialisierung; jedes Modell wird vor der Bewertung über JSON neu geladen | Test F5 (Rundreise bitgenau) | Bewerten, was gespeichert wird: Modelle immer nach der JSON-Rundreise prüfen. |
| F-L2 | MLP-Training veränderte die Gewichte des Modells nicht | Konstruktor kopierte die Gewichtsfelder, das Training aktualisierte die Originale | Training arbeitet auf den Feldern des Modells | Rauchtest, Test F5/F6 | Nach Kopier-Konstruktoren prüfen, welches Objekt verändert wird. |
| F-L3 | Validierungs- und Testsätze leer im Mini-Lauf | reihum besetzte Tische in fester Poolreihenfolge erreichten bei wenigen Händen nur die ersten Spieler | Poolreihenfolge seedbar gemischt; leere Sätze brechen ab | Pipeline-Prüfung | Abdeckung jedes Splits explizit prüfen (vgl. L-08). |
| F-L4 | Annahmekriterium „unbekannte Strategien" ohne Trennschärfe | 12 Spieler ⇒ Bootstrap-Intervall ±0,025; Toleranz 0,02 hätte auch ein gleich gutes Modell abgelehnt | vor dem Abschlusslauf 24 Spieler und Toleranz 0,03 | Entwicklungslauf | Bei Nicht-Unterlegenheitsprüfungen die erreichbare Intervallbreite vorab abschätzen. |
| F-L5 | Leckage der laufenden Hand wäre vom ersten Leckagetest nicht erkannt worden | Test verglich nur mit späteren Händen | zusätzlicher Test F2b gegen unabhängig berechnetes Profil; Mutationsprobe | 50/50 Mutationen erkannt | Leckagetests für jede Zeitrichtung schreiben und mit einer absichtlich fehlerhaften Variante prüfen. |
| F-L6 | Verhaltensklassifizierung mit 6 Spielern je Typ schlecht kalibriert | Kalibrierung auf 59 Momentaufnahmen | eigener Datensatz mit 120 Spielern; ECE-Referenz bei perfekter Kalibrierung | Entwicklungslauf | Klassifikation über Spieler braucht viele Spieler, nicht viele Hände. |

## 13. Grenzen

- **Synthetische Gegner:** Die Agenten entscheiden nach festen Parametern und verdeckten Karten; ein Großteil der Unsicherheit ist durch die Karten bedingt und für jedes Modell unvermeidbar. Ergebnisse gelten für diesen Simulator, nicht für Menschen.
- Unbekannte Strategien sind Kombinationen und Muster aus demselben Agentenbaukasten; wirklich andere Spielweisen (z. B. GTO-nahe gemischte Strategien) sind nicht geprüft.
- Profile aus `src/memory/profile.js` enthalten keine Situationszähler; mit ihnen fehlen die Situationsmerkmale (Empfehlung: Situationszähler im Gegnergedächtnis ergänzen oder `mlProfileFromHands` aus den Rohdaten nutzen).
- Einsatzgrößen werden nicht vorhergesagt (nur Aktionsart).
- Die Verhaltensklassifizierung kennt nur die sechs Grundtypen und nutzt Lebenszeit-Kennzahlen; nach einem Strategiewechsel reagiert sie verzögert.
- Bootstrap über 18–24 Spieler: Intervalle sind entsprechend breit; kleine Unterschiede bleiben unentschieden.
- Temperatur, Hyperparameter und frühes Stoppen nutzen dieselben 12 Validierungsspieler.
- Netz und Boosting erreichen ihr bestes Validierungsergebnis früh (wenige Epochen bzw. Runden, Bericht Abschnitt 10); mehr Daten oder stärkere Regularisierung sind nicht untersucht.
- Die logistische Regression stoppt bei 300 Iterationen teils ohne formales Konvergenzkriterium; im Entwicklungslauf änderte sich der Zielwert danach nur noch in der 7. Nachkommastelle (Zielwert und Gradientennorm stehen im Bericht).
- Das aktive Ensemble enthält den Random Forest und ist deshalb deutlich größer als die Einzelmodelle (Größe im Ergebnisblock); im Browser muss die Datei einmal geladen werden.
- Die Halbwertszeiten der vergessenden Zähler (100, 400 Entscheidungen) sind fest im Profilformat; andere Werte erfordern ein neues Profilformat.

## 14. Quelldateien

`src/ml/features.js` (Merkmale, Maske, Spezifikation), `profile-stats.js` (ML-Profil), `dataset.js` (Datensatz, Strategiepool), `population-prior.js` (erzeugt), `metrics.js`, `registry.js`, `predictor.js`, `behavior.js`, `util.js`; `src/ml/models/` `bayes.js`, `sequence.js`, `logreg.js`, `lbfgs.js`, `tree.js`, `forest.js`, `gbm.js`, `mlp.js`, `ensemble.js`, `common.js`, `index.js`; `tools/ml/` `compare.js`, `report.js`, `criteria.js`, `config.js`, `unseen-strategies.js` (nur Tests), `build-prior.js`, `sklearn_ref.py`; `tests/unit/ml.test.js`; Ergebnisse `tests/results/ml/compare.json`, `REPORT.md`; Modelle `models/`.

## 15. Für Nichtprogrammierer

Dieses Modul lernt aus vielen simulierten Händen, wie wahrscheinlich ein Gegner in einer bestimmten Lage foldet, callt oder erhöht. Es sieht dabei nur, was am Tisch jeder sieht, und das, was der Gegner in **früheren** Händen getan hat – nie seine verdeckten Karten und nie die Zukunft. Mehrere Verfahren treten gegeneinander an, vom einfachen Zählen („in dieser Lage hat er bisher 7 von 10 Mal gefoldet") bis zum neuronalen Netz. Gewertet wird an Spielern, die das System vorher nie gesehen hat, auch an ganz neuen Spielweisen und an Spielern, die mitten drin ihren Stil wechseln. Ein aufwendigeres Verfahren wird nur übernommen, wenn es nachweisbar besser ist; die Regeln dafür wurden vor dem entscheidenden Test aufgeschrieben. Jede Modellversion wird mit Prüfsumme abgelegt; geht etwas schief, kehrt das System zur letzten geprüften Version zurück, und ohne Modell arbeitet es mit einfachen Häufigkeiten weiter.

## 16. Änderungen und Ergebnisse 0.3.0 (Arbeitspaket 7, 27.11.2026)

**Fragestellung:** Funktionieren die Modelle auch gegen Gegnergruppen, die nie für Training, Auswahl oder Kalibrierung verwendet
wurden, und ist das neuronale Netz besser als einfachere Verfahren?

**Datentrennung (Modus `v03`, Seed `ml-v03-1`, `tools/ml/config.js`):**

| Gruppe | Spieler | Verwendung |
|---|---|---|
| train | gestörte Grundtypen (6 Typen × 6) | Anpassung der Gewichte |
| val | gestörte Grundtypen (6 × 2) | Hyperparameter, frühes Stoppen, Übernahmeprüfung „bekannt“ |
| testKnown / unseen / shift | wie 0.2.0 | Übernahmeprüfung nach den Kriterien 0.2.0 (unverändert, `tools/ml/criteria.js`) |
| calib | Familien `eq`, `polar` (Kalibrierungsparameter) + stark gestörte Grundtypen (25) | **nur** Temperatur-Kalibrierung |
| testNew | Familien `spr`, `mimic`, `tilt` (je 6, nie in Modul F verwendet) und `eq`/`polar` mit neuen Parametern (je 4); 26 Spieler, 50.583 Entscheidungen | **nur berichtet**, genau einmal ausgewertet |

`test2` aus 0.2.0 wird nicht wieder als unberührter Test verwendet (Befund A0-3).

**Ergebnisse auf `testNew`** (Log Loss, gepaarte Differenz zum Bayes-Basismodell mit 95-%-Intervall über Spieler; vollständig in
`tests/results/ml-v03/NEUE_GEGNER.md`, Rohdaten `compare.json`):

| Modell | LL neu | ΔLL gegen Bayes |
|---|---|---|
| bayes | 0,6720 | – |
| sequence | 0,6596 | −0,0124 [−0,0170; −0,0079] |
| logreg | 0,6567 | −0,0153 [−0,0233; −0,0070] |
| tree | 0,6758 | +0,0038 [−0,0066; +0,0147] |
| forest | 0,6610 | −0,0110 [−0,0201; −0,0017] |
| **gbm (aktiv)** | 0,6560 | −0,0160 [−0,0260; −0,0059] |
| mlp (neuronales Netz) | 0,6695 | −0,0024 [−0,0178; +0,0140] |
| ensemble | 0,6530 | −0,0190 [−0,0289; −0,0092] |

**Neuronales Netz:** auf neuen Gegnern signifikant schlechter als logistische Regression (+0,0128 [0,0047; 0,0212]), Gradient
Boosting (+0,0135 [0,0069; 0,0210]) und Ensemble (+0,0166 [0,0101; 0,0236]); gegen Bayes nicht unterscheidbar. **Das neuronale Netz
bietet keinen Vorteil** gegenüber einfacheren Verfahren und wird nicht verwendet. Auch die Übernahmeprüfung (bekannte Typen) bestand
es nicht.

**Aktives Modell:** `gbm-v6` (Übernahme gegen `logreg-v3` nach den unveränderten Kriterien). Das Ensemble wäre auf `testNew`
leicht besser, erfüllt aber die vorab festgelegte Mindestverbesserung gegen `gbm-v6` auf bekannten Typen nicht (ΔLL −0,0027 statt
≤ −0,003) und wird ohne Gewichte registriert (nicht übernehmbar). Die Auswahl wurde nicht nachträglich anhand von `testNew` geändert.
Register: [MODELLREGISTER.md](../MODELLREGISTER.md).

**Kalibrierung in der Strategie:** Die Fold-Vorhersagen des adaptiven Modells mit ML werden mit dem auf `dev03` gewählten und auf
`val03` validierten Kalibrator `adaptiveMl` (isoton je Straße) korrigiert: Log Loss 0,6148 → 0,5808, ECE 0,091 → 0,035
([Kalibrierungsbericht](../KALIBRIERUNG_BERICHT_0.3.md)).

**Strategischer Nutzen:** wird im präregistrierten Abschlusstest `test3` über Kriterium K8 geprüft (ML bleibt nur bei unterer
Grenze > 0 im Standard) – Ergebnis im [Strategie-Bericht 0.3.0](../STRATEGIE_BERICHT_0.3.md).

**Grenzen:** 26 Spieler ergeben breite Intervalle; mit 27 Spielern (inkl. Füllspieler) wiederholen sich die Tischbesetzungen öfter als in den übrigen Gruppen (der Code-Kommentar in `tools/ml/config.js` nennt fälschlich „31 Spieler, teilerfremd zu 6“; er bleibt unverändert, weil die Prüfsumme der Datei im Ergebnis `compare.json` steht). Alle Gruppen sind Programme des eigenen Simulators; die „neuen Familien“ wurden vom selben Entwickler entworfen
und sind daher nicht völlig unabhängig. Die Modellnummern behalten in `models/registry.json` das Feld `moduleVersion: 0.2.0` (Format der
Einträge unverändert); maßgeblich ist das Erzeugungsdatum.

## 17. 0.4.0 – Bewertung der Prognoseseite (Arbeitspaket 5, 28.11.2026)

Vergleich des unveränderten aktiven Modells `gbm-v6` mit einfacheren Verfahren, dem Netz `mlp-v7` und dem aktiven Modell von 0.2.0
(`ensemble-v8` aus `models/ref-0.2.0`) auf `testKnown`, `testUnseen` (bitgleich zu 0.3.0), `testNew` (mit korrigiertem TiltBot neu
erzeugt, nicht mehr unberührt) und der neuen Gruppe `fresh04`: [ML-Bericht 0.4](../ML_BERICHT_0.4.md), Werkzeug
`tools/ml/analysis-04.js` (Schritte mit Zwischenspeicher), Ergebnisse `tests/results/ml-v04/`, Tests `tests/unit/v04-ml.test.js`
(V4-ML1 … V4-ML8). Kein Modell wurde trainiert, registriert oder aktiviert; das Register ist unverändert.

Neu in `src/ml/models/gbm.js` und `forest.js`: optionaler Trainings-Seed `hyper.seed` für spätere Stabilitätsanalysen. Ohne Seed ist
das Training bitgleich zum bisherigen Code (geprüft gegen den Stand vor der Änderung und in Test V4-ML5); `models/gbm-v6.json` ist
unverändert.

Wichtigste Befunde und offene Punkte: siehe Bericht, Abschnitte 9 und 10.

## Pflichtangaben (Stand 0.4.0, Arbeitspaket 14, 28.11.2026)

Zehn Pflichtpunkte nach Arbeitspaket 14 (geprüft mit `node tools/module-docs.js --check` und Test V4-U3). Testergebnisse nur aus tatsächlich ausgeführten Läufen: `npm test` vom 28.11.2026 (286 Tests, Zählung je Datei mit `tools/test-files-reporter.mjs`, `tests/results/unit-files.json`); ältere Läufe sind mit Datum und Ergebnisdatei genannt und in diesem Arbeitspaket nicht wiederholt. Prüftabelle aller Module: [README.md](README.md).

| Nr. | Punkt | Inhalt |
|---|---|---|
| P1 | Zweck | Wahrscheinlichkeit der nächsten Gegneraktion (fold/check/call/bet/raise) zur Entscheidungszeit; die Strategie nutzt daraus P(fold) (Brücke `src/strategy/ml-bridge.js`, Modul G). Modellregister mit Prüfsummen, Übernahme nur nach vorab festgelegten Kriterien, Rückkehr zu validierten Versionen; Verhaltensklassifizierung (nur berichtet). |
| P2 | Eingaben | Entscheidungskontext `ctx` (Abschnitt 1) und ML-Profil `pai.mlprofile/1` aus abgeschlossenen Händen (nur öffentliche Sicht, eigener Spieler ausgenommen); Trainingsdaten nur aus Simulation (Abschnitt 4); Modelldateien und `models/registry.json`. |
| P3 | Ausgaben | Wahrscheinlichkeiten je Aktion (Summe 1, illegale 0) mit `method: "model"`, Version und Quelle (`active` oder `fallback` mit Grund); Prüfberichte des Registers (`verify`), Ergebnis einer Rückkehr (`rollback`); in der Oberfläche Zustand geladen / wird vorbereitet / fehlt / beschädigt / nicht verfügbar / aus, das Modell wie in `mlMatches` geprüft („ensemble-v8@0.2 (Register models/ref-0.2.0, Prüfsumme 34a429dd…)“), ob die Engine es verwendet, und Vorhersagefehler zur Laufzeit (`runtimeErrors`). |
| P4 | Schnittstellen | `ModelRegistry.open/loadActive/verify/rollback`, `createFileStore`, `createMemoryStore` (`registry.js`); `createPredictor`, `loadPredictor` (`predictor.js`); `featurize`, `FEATURE_NAMES` (`features.js`); `train`/`fromJSON` je Modellart (`models/*`); `classifyBehavior` (`behavior.js`). Brücke zu G: `createMlFold({subdir})`, `observeMany` (`src/strategy/ml-bridge.js`, Zähler `runtimeErrors`). Oberfläche: Ansicht „Modelle“ (Worker-Befehle `ml`, `ml-verify`, `ml-rollback`). |
| P5 | Abhängigkeiten | Laut `node tools/deps.js` (28.11.2026): Basis (9 Importe), A (4), D/I (2), E (2); F wird nur von G importiert (`ml-bridge.js`) und von der App (`app/coach-worker.js`: Register, Rückkehr). Python/scikit-learn nur als unabhängige Referenz im Test F8. |
| P6 | Verfahren (method) | Alle Ausgaben sind Modellschätzungen mit `method: "model"` (`predictor.js`, `behavior.js`, `ml-bridge.js`); kein `exact`, keine Monte-Carlo-Kennzeichnung. |
| P7 | Grenzen | Nur Simulator-Gegner, keine Einsatzgrößen, breite Intervalle bei wenigen Spielern; Ensemble ohne gespeicherte Gewichte nicht übernehmbar (Abschnitt 13). Der Coach nutzt ML nur mit genau dem konfigurierten Modell (0.4.0: `ensemble-v8` aus `models/ref-0.2.0`, Version und Prüfsumme über `mlMatches`, Prüfbefund B3) und erst, wenn die ML-Profile aus allen gespeicherten Händen aufgebaut sind (Prüfbefund C H-1); das aktive Modell des Hauptregisters (`gbm-v6`) wird von der Strategie 0.4.0 nicht verwendet, eine Rückkehr dort ändert die Empfehlungen nicht. Keine echten Mitspieler, keine fremden Plattformen. |
| P8 | Tests mit Ergebnis | `npm test` 28.11.2026: `ml.test.js` 15/15, `review3-ml.test.js` 6/6, `v04-review-b.test.js` 4/4 (V4-B3 falsche Version ⇒ Rückfall, V4-B5 Vorhersagefehler ⇒ keine ML-Schätzung), `v04-ml.test.js` 9/9, `v04-review-c.test.js` 4/4 (V4-C1 Aufbau der ML-Profile aus gespeicherten Händen, V4-C2 Dubletten), `v04-noml.test.js` 2/2, V4-U4 (Anzeige folgt der Engine) – alle bestanden. Oberfläche: E2E „Modellregister: Prüfsummen …“, „Rückkehr zur validierten Vorversion …“, „Rückfall ohne ML … fehlt/beschädigt“ (Ergebnis in Modul H). Modellvergleiche (`tools/ml/compare.js`, 0.3.0: `tests/results/ml-v03/`) hier nicht erneut ausgeführt. |
| P9 | Konfiguration | `tools/ml/config.js` (Trainings- und Vergleichseinstellungen, in AP14 unverändert), Kriterien `tools/ml/criteria.js`, Modell der Strategie aus `src/strategy/config.js` (`mlModel`, `mlRegistry`, `mlChecksum`; Auswahl nach Übernahmeregel 3), Hauptregister `models/registry.json` (aktiv `gbm-v6`, Verlauf `activeHistory`) und Register `models/ref-0.2.0`, in der App die Einstellung „ML-Fold-Schätzung verwenden“ und eine lokale Rückkehr (nur dieser Browser, `localStorage`). |
| P10 | Offene Punkte | Einsatzgrößen im Modell; Prüfung gegen weitere Gegnerfamilien; Modul F wird in 0.4.0 parallel bearbeitet (Zweig `agent/ml`) – nach dem Zusammenführen Pflichtpunkte und Zahlen erneut abgleichen. |
