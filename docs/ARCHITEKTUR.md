# Architektur

Stand: Version 0.2.0 (Entwicklungsfassung, 27.11.2026). Beschrieben ist der **tatsächlich implementierte** Aufbau; geplante Teile sind als solche markiert.

## 1. Überblick

```mermaid
flowchart LR
  subgraph SA[System A – PokerTrainer, eigenes Repository]
    PTG[Spiel, Bots, eigener Coach]:::ext --> BR[PAI-Schnittstelle 2.1.0<br/>pai-bridge.js, freiwillig]:::impl
    PTS[Sicherung JSON]:::ext
  end
  subgraph SB[System B – PAI]
    subgraph A[A – Daten]
      AD[Adapter, JSON Lines,<br/>Pseudonymisierung]:::impl --> VAL[validateHand<br/>Regel-Engine state.js]:::impl
      SIM[Simulator src/sim]:::impl
    end
    subgraph DI[D + I – Gedächtnis und Speicher]
      ING[ingest<br/>Sperre, Prüfsumme, Dubletten]:::impl --> RAW[(Rohdaten<br/>unveränderlich)]:::impl
      ING --> PROF[(Profile<br/>abgeleitet)]:::impl
      RAW -. rebuild / verify .-> PROF
    end
    subgraph C[C – Mathematik]
      EVAL[Handbewertung, Equity,<br/>Odds, Statistik, EQ169]:::impl
    end
    subgraph E[E – Muster]
      MINE[Mustersuche, Hypothesen,<br/>Wechselerkennung]:::impl
    end
    F[F – ML: Modellvergleich,<br/>Register, Vorhersage]:::impl
    subgraph G[G – Strategie]
      ENG[Engine 0.2.0: Ranges, EV je Option,<br/>Basis / adaptiv / robust]:::impl
    end
    subgraph H[H – Coach und App]
      WK[Web Worker]:::impl --> UI[Oberfläche app/<br/>Anzeige, Sprache, Verlauf]:::impl
      SES[CoachSession<br/>Veraltung, Nachbewertung,<br/>Fehlerprofil]:::impl
    end
    J[J – Benchmark pai.benchmark/2]:::impl
  end
  B[B – Computer Vision Research<br/>offline, Python, getrennt]:::part
  PTS --> AD
  SIM --> AD
  VAL --> ING
  BR -- decision / acted / hand<br/>nur Wissen des Spielers --> SES
  SES --> WK
  WK --> ENG
  SES -- hand --> ING
  PROF --> ENG
  RAW --> MINE
  MINE -. Hypothesen .-> ENG
  F -. optional P(fold) .-> ENG
  EVAL --> ENG
  ENG --> J
  classDef impl fill:#d9f2d9,stroke:#2e7d32
  classDef part fill:#fff4cc,stroke:#b38f00
  classDef ext fill:#e8eefc,stroke:#3b5bdb
```

Grün = implementiert und getestet, gelb = implementiert, Kriterien nicht vollständig erfüllt (Modul B), blau = PokerTrainer (System A). Der Kanal ist einseitig: PAI sendet nichts an den Trainer. Modul B ist nicht an Coach, Engine oder Echtzeitausgabe gekoppelt.

## 2. Module und Status

| Modul | Aufgabe | Status | Dateien | Doku |
|---|---|---|---|---|
| A Trainingsdaten und Import | pai.hand/1, Regel-Engine, Prüfung, Adapter, JSON Lines, Pseudonymisierung, Simulator | implementiert | `src/data/*`, `src/sim/*` | [A](module/A_Trainingsdaten.md) |
| B Computer Vision Research | Offline-Forschung auf synthetischen Renderings der eigenen Oberfläche | implementiert, 12/14 Kriterien, nicht freigegeben | `vision/*` | [B](module/B_Computer_Vision_Research.md) |
| C Mathematical Intelligence | Handbewertung, Kombinatorik, Ranges, Equity, Odds, Statistik | implementiert | `src/math/*` | [C](module/C_Mathematical_Intelligence.md) |
| D Persistent Opponent Memory | Profile, Kennzahlen, zeitliche Sichten | implementiert | `src/memory/*` | [D+I](module/D_I_Gegnergedaechtnis_Datenbank.md) |
| E Pattern Recognition | Mustersuche, Hypothesen, Wechselerkennung | implementiert | `src/patterns/*` | [E](module/E_Pattern_Recognition.md) |
| F Machine Learning | Modellvergleich, Kalibrierung, Register mit Rücksetzung | implementiert | `src/ml/*`, `tools/ml/*`, `models/` | [F](module/F_Machine_Learning.md), [Register](MODELLREGISTER.md) |
| G Strategic Intelligence | Strategie-Engine 0.2.0 | implementiert (vereinfachtes Modell) | `src/strategy/*` | [G](module/G_Strategic_Intelligence.md) |
| H Training Coach | Schnittstelle, Coach-Sitzung, App, Sprache | implementiert | `src/coach/*`, `app/` | [H](module/H_Coach.md) |
| I Database Management | Speicher, Sperren, Sicherung, Migration, Integrität, Löschung | implementiert | `src/memory/backends/*`, `memory.js`, `migrate.js` | [D+I](module/D_I_Gegnergedaechtnis_Datenbank.md) |
| J Benchmark Interface | pai.benchmark/1 und /2 | implementiert | `src/benchmark/*` | [J](module/J_Benchmark.md) |
| K Quality Assurance | Unit-, Referenz-, Langzeit-, E2E-Tests, Validierung, Prüfungen | implementiert | `tests/*`, `tools/*` | [K](module/K_Quality_Assurance.md) |

## 3. Abhängigkeitsmatrix (aus dem Code erzeugt)

| importiert ↓ / von → | Basis | A | C | D/I | E | F | G | H | J |
|---|---|---|---|---|---|---|---|---|---|
| **Basis** | · |  |  |  |  |  |  |  |  |
| **A** | 11 | · | 5 |  |  |  |  |  |  |
| **C** | 4 |  | · |  |  |  |  |  |  |
| **D/I** | 3 | 2 | 3 | · |  |  |  |  |  |
| **E** |  |  | 4 | 3 | · |  |  |  |  |
| **F** | 9 | 4 |  | 2 | 2 | · |  |  |  |
| **G** | 7 | 3 | 12 | 3 |  | 3 | · |  |  |
| **H** |  |  |  |  |  |  | 2 | · |  |
| **J** | 4 |  |  |  |  |  |  |  | · |

Zeile = importierendes Modul, Spalte = verwendetes Modul, Zahl = Anzahl Importanweisungen. Erzeugt mit `node tools/deps.js` (61 Quelldateien).

Keine Zyklen zwischen Modulen.
Die Mathe-Engine (C) ist ohne Gegnerdaten, Hände und ML nutzbar; die Strategie (G) arbeitet ohne ML (F ist optional) und ohne neuronales Netz; das Gedächtnis (D) braucht kein ML. Der Coach (H) hängt nur von G (und darüber von den übrigen Modulen) ab.

## 4. Schnittstellen (Kurzfassung)

| Funktion | Eingabe | Ausgabe |
|---|---|---|
| `evaluate(cards)` | 5–7 Kartenzahlen | Ganzzahl (höher = besser) |
| `equity({players, board, dead, method, precision, seed})` | Hände/Ranges, Board | `{equity[], win[], tie[], ci95[], method, ms}` |
| `validateHand(hand)` | pai.hand/1 | `{ok, errors[]}` |
| `fromPokerTrainerBackup(json)`, `convertHand(rec)` | PokerTrainer-Sicherung / Handdatensatz | pai.hand/1 |
| `parseHandsJsonl(text)`, `handsToJsonl(hands)`, `pseudonymizeHand(h, salt)`, `gzipText` | JSON Lines | Hände, Fehler je Zeile |
| `OpponentMemory.open(backend)`; `ingest`, `profile`, `verify`, `rebuild`, `deletePlayer`, `exportBackup`, `importBackup` | Speicher, Hände | Berichte (alle Schreibvorgänge exklusiv) |
| `mine`, `evaluateHypothesis`, `detectChanges` | Hände eines Spielers | Funde, Status, Bruchpunkte |
| `createPredictor(registry).predict(ctx, mlProfile)` | Situation, ML-Profil | Wahrscheinlichkeiten je Aktion |
| `decide(view, {mode, profiles, samples, ml})` | Entscheidungssicht | EV je Option, Empfehlung, Anpassung, Erklärung |
| `fromTrainerDecision(event)` | Ereignis pai-events-v1 | Entscheidungssicht (eigene Regel-Engine) |
| `CoachSession.onEvent(event)` | decision / acted / hand | Verlauf, Bewertung, Fehlerprofil |
| `sealDecision`, `attachLaterKnown`, `validateRecord`, `toJsonl` | Entscheidung | pai.benchmark/2 |

### Ereignis-Schnittstelle pai-events-v1 (BroadcastChannel, gleiche Herkunft)

| Typ | Felder | Zweck |
|---|---|---|
| `decision` | `v, type, decisionId, handId, ts, heroSeat, heroCards, board, street, button, sb, bb, seats[{seat,id,name,start}], actions[{st,s,t,a}]` | Entscheidung des Spielers vor seiner Aktion |
| `acted` | `v, type, decisionId, handId, ts, action{t,a,ai}` | tatsächliche Aktion (Veraltung, Nachbewertung) |
| `hand` | `v, type, handId, ts, record{v,id,ts,no,button,sb,bb,n,seats,actions,board,shown,won,returned,rake,showdown}` | abgeschlossene Hand fürs Gedächtnis |

PAI lehnt jedes weitere Feld ab (`fromTrainerDecision`) und spielt die Aktionen mit der eigenen Regel-Engine nach; nur wenn der Held laut eigener Engine am Zug ist und die Board-Länge zur Straße passt, wird gerechnet.

## 5. Datenfluss

**Abgeschlossene Hand:** Quelle (Schnittstelle, Sicherung, JSON Lines, Simulator) → Adapter → `validateHand` (Regel-Engine, Auszahlung exakt) → `ingest` (exklusiv; Oracle entfernt, SHA-256, Dubletten/Konflikte) → `extractHand` → Profile (lifetime, recent, timed, session); Hände außer der Reihe ⇒ chronologische Neuberechnung.

**Coach-Entscheidung:** `decision` → CoachSession (Sprache der vorherigen Empfehlung abgebrochen) → Profile der Gegner aus dem Gedächtnis → Worker: `fromTrainerDecision` → `decide` → Anzeige/Sprache; `acted` vor dem Ergebnis ⇒ Status „veraltet", nur Nachbewertung; `acted` danach ⇒ Nachbewertung, Fehlerprofil.

## 6. Architekturentscheidungen

| Nr. | Entscheidung | Begründung | umkehrbar |
|---|---|---|---|
| E1 | Reines JavaScript (ES-Module, JSDoc), keine Laufzeitabhängigkeiten | läuft im Browser (GitHub Pages) und in Node; gleiche Basis wie der PokerTrainer; nichts zu installieren | ja |
| E2 | Ereignisbasiertes Gedächtnis: Rohdaten unveränderlich, Profile abgeleitet | Modell- und Formatwechsel ohne Datenverlust; Prüfung durch Neuberechnung | – (Grundsatz) |
| E3 | Speicher hinter Schnittstelle: Memory, SQLite (node:sqlite), IndexedDB | SQLite für große Datenmengen in Node, IndexedDB für die Browser-App; beide geprüft | ja |
| E4 | Chips als ganze Zahlen | keine Rundungsfehler bei Pots | – |
| E5 | Eine Regel-Engine (`state.js`) für Simulator und Import-Prüfung | eine Quelle der Wahrheit; zusätzlich gegen die unabhängige PokerTrainer-Engine geprüft (3.000 Hände) | – |
| E6 | Spielzustand für den Coach nur über direkte Schnittstellen; Modul B nur offline | siehe AGENTS.md, Grundsatz 1–2 | – (Grundsatz) |
| E7 | Kurzname PAI statt „API“ | „API“ ist als Fachbegriff (Programmierschnittstelle) missverständlich | ja |
| E8 | Integrität über SHA-256 statt Signatur | erkennt Beschädigung und einfache Manipulation; kein Schutz gegen gezielte Neuberechnung (dokumentiert) | ja |
| E9 | Strategie als vereinfachtes EV-Modell mit Monte Carlo statt Spielbaum-Solver | läuft im Browser in Millisekunden, erklärbar; Grenzen dokumentiert (Modul G, Punkt 11) | ja |
| E10 | Schnittstelle zum Trainer als einseitiger BroadcastChannel mit Positivliste der Felder | keine Server, gleiche Herkunft; PAI kann den Trainer nicht beeinflussen; System A und B bleiben unabhängig | ja |
| E11 | Schreibsperre im Speicher (Warteschlange, SQLite BEGIN IMMEDIATE, Web Locks) und Zähler `generation` | mehrere Tabs und Prozesse ohne verlorene Aktualisierungen (Prüfbefund P2-H1) | ja |
| E12 | Validierung mit getrenntem Entwicklungs- und Test-Pool und präregistrierten Kriterien | keine Anpassung an die Testdaten | – (Grundsatz) |
| E13 | Modul B in Python, außerhalb von `src/` | Bildverarbeitung offline; keine Kopplung an Coach oder Engine möglich | ja |

## 7. Technische Leistungsgrenzen (gemessen, siehe Testprotokoll)

- Exakte Heads-up-Equity preflop: Median ≈ 0,15 s; 3-Wege preflop exakt ≈ 0,1–0,2 s; Range gegen Range preflop nur Monte Carlo.
- Monte Carlo 10.000 Durchgänge: Median ≈ 4 ms.
- Aufnahme: ≈ 0,53 ms je Hand (SQLite, inkl. vollständiger Prüfung und Prüfsumme); Profilabruf aus SQLite ≈ 0,3 ms.
- Speicherbedarf: ≈ 3,7 MB je 1.000 Hände in SQLite (unkomprimiertes JSON) – für Millionen Hände ist Kompression vorgesehen ([Später](SPAETER.md)).
