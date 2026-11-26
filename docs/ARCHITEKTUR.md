# Architektur

Stand: Version 0.1.0 (26.11.2026). Beschrieben ist der **tatsächlich implementierte** Aufbau; geplante Teile sind als solche markiert.

## 1. Überblick

```mermaid
flowchart LR
  subgraph Quellen
    PT[PokerTrainer-Sicherung<br/>JSON]:::impl
    SIM[Synthetischer Simulator<br/>src/sim]:::impl
    HH[Hand-History-Dateien<br/>TXT/CSV/XML]:::plan
    EV[Ereignis-Schnittstelle<br/>Trainer → Coach]:::plan
  end
  subgraph A[Modul A – Daten]
    AD[Adapter]:::impl --> VAL[Prüfung validateHand<br/>Regel-Engine state.js]:::impl
  end
  subgraph DI[Module D + I – Gedächtnis und Speicher]
    ING[ingest: Oracle entfernen,<br/>Dubletten, Prüfsumme]:::impl --> RAW[(Rohdaten<br/>unveränderlich)]:::impl
    ING --> EXT[extract.js<br/>Kennzahlen x/n]:::impl --> PROF[(Profile<br/>abgeleitet)]:::impl
    RAW -. rebuild / verify .-> PROF
  end
  subgraph C[Modul C – Mathematik]
    EVAL[Handbewertung]:::impl --- EQ[Equity exakt / MC]:::impl --- ODDS[Odds, EV, Intervalle]:::impl
  end
  subgraph E[Modul E – Muster]
    MINE[Mustersuche<br/>Fisher + BH]:::impl --> HYP[(Hypothesen<br/>Formation/Holdout)]:::impl
    CHG[Wechselerkennung GLR]:::impl
  end
  subgraph G[Modul G – Strategie]
    VS[Limp-Modell<br/>Basis vs. adaptiv]:::part
  end
  J[Modul J – Benchmark-Format]:::impl
  H[Modul H – Coach, Sprache]:::plan
  F[Modul F – ML]:::plan
  B[Modul B – CV Research offline]:::plan
  PT --> AD
  SIM --> AD
  HH -.-> AD
  VAL --> ING
  RAW --> MINE
  RAW --> CHG
  PROF --> VS
  HYP --> VS
  EQ --> VS
  VS --> J
  EV -.-> H
  VS -.-> H
  classDef impl fill:#d9f2d9,stroke:#2e7d32
  classDef part fill:#fff4cc,stroke:#b38f00
  classDef plan fill:#eeeeee,stroke:#999999,stroke-dasharray: 4 3
```

Grün = implementiert und getestet, gelb = teilweise, grau gestrichelt = geplant.

## 2. Module und Status

| Modul | Aufgabe | Status | Dateien | Doku |
|---|---|---|---|---|
| A Trainingsdaten und Import | Format pai.hand/1, Regel-Engine, Prüfung, PokerTrainer-Adapter, Simulator | implementiert | `src/data/*`, `src/sim/*` | [A](module/A_Trainingsdaten.md) |
| B Computer Vision Research | Offline-Forschung an aufgezeichneten Bildern der eigenen Oberfläche | nicht begonnen | – | [Später](SPAETER.md) |
| C Mathematical Intelligence | Handbewertung, Kombinatorik, Ranges, Equity, Odds, Intervalle | implementiert | `src/math/*` | [C](module/C_Mathematical_Intelligence.md) |
| D Persistent Opponent Memory | Profile, Kennzahlen, zeitliche Sichten, Identitätsräume | implementiert | `src/memory/*` | [D+I](module/D_I_Gegnergedaechtnis_Datenbank.md) |
| E Pattern Recognition | Mustersuche, Hypothesen, Wechselerkennung, Selection Bias | implementiert | `src/patterns/*` | [E](module/E_Pattern_Recognition.md) |
| F Machine Learning | Modellvergleich, Kalibrierung, Versionierung | nicht begonnen | – | [Später](SPAETER.md) |
| G Strategic Intelligence | Basis- vs. adaptives Modell | teilweise (Limp-Szenario) | `src/strategy/vslimp.js` | [G](module/G_Strategic_Intelligence.md) |
| H Training Coach | Empfehlungen im Trainer, Sprache | nicht begonnen | – | [Später](SPAETER.md) |
| I Database Management | Speicher-Backends, Backup, Migration, Integrität, Löschung | implementiert | `src/memory/backends/*`, `memory.js`, `migrate.js` | [D+I](module/D_I_Gegnergedaechtnis_Datenbank.md) |
| J Benchmark Interface | Austauschformat pai.benchmark/1 | implementiert (Format) | `src/benchmark/format.js` | [J](module/J_Benchmark.md) |
| K Quality Assurance | Unit-, Referenz-, Langzeittests, Protokolle | implementiert | `tests/*`, `tools/report.js` | [K](module/K_Quality_Assurance.md) |

## 3. Abhängigkeitsmatrix

Zeile nutzt Spalte (● direkt). Es gibt keine Zyklen; `core` hängt von nichts ab.

| ↓ nutzt → | core | math (C) | data (A) | sim (A) | memory (D/I) | patterns (E) | strategy (G) | benchmark (J) |
|---|---|---|---|---|---|---|---|---|
| core | – | | | | | | | |
| math (C) | ● | – | | | | | | |
| data (A) | ● | ● (Bewertung im Showdown-Check) | – | | | | | |
| sim (A) | ● | ● | ● | – | | | | |
| memory (D/I) | ● | ● (Intervalle, Board) | ● (Prüfung, walk) | | – | | | |
| patterns (E) | ● | ● | | | ● (extract) | – | | |
| strategy (G) | ● | ● | | | | | – | |
| benchmark (J) | ● | | | | | | | – |

Die Mathe-Engine (C) ist ohne Gegnerdaten, ohne historische Hände und ohne ML nutzbar. Das Gegnergedächtnis (D) braucht kein neuronales Netz.

## 4. Schnittstellen (Kurzfassung)

| Funktion | Eingabe | Ausgabe |
|---|---|---|
| `evaluate(cards)` | 5–7 Kartenzahlen | Ganzzahl (höher = besser) |
| `equity({players, board, dead, method, precision, seed})` | Hände/Ranges, Board | `{equity[], win[], tie[], ci95[], method, ms}` |
| `Range.parse(text)` | Notation (`22+,A2s+,AKo:0.5`) | Range mit 1.326 Gewichten |
| `validateHand(hand)` | pai.hand/1 | `{ok, errors[]}` |
| `fromPokerTrainerBackup(json)` | PokerTrainer-Sicherung v2 | `{hands[], errors[], meta}` |
| `generate({seed, players, hands, …})` | Spielerpool | `{hands[], stats}` |
| `OpponentMemory.open(backend)` | Speicher | Gedächtnis-Objekt |
| `memory.ingest(hands)` | Hände | `{added, duplicates, conflicts, rejected, rebuilt}` |
| `memory.profile(key, {detail})` | `ns/spielerId` | Raten, Intervalle, Belastbarkeit, Sichten |
| `memory.verify() / rebuild() / deletePlayer(key) / exportBackup() / importBackup(json)` | – | Berichte |
| `mine(hands, key)` | Hände eines Spielers | Funde mit p, q, Beschreibung |
| `evaluateHypothesis(h, hands)` | Hypothese, Hände | Formation, Holdout, Status, Selection-Bias-Hinweis |
| `detectChanges(outcomeSequences(hands, key))` | Hände | Bruchpunkte je Kennzahl |
| `evaluateVsLimp({hero, range, effBB})` | Hand, Gegner-Range, Stack | EV je Aktion, Robustheit, Annahmen |
| `makeDecisionRecord(o)` / `validateDecisionRecord(r)` | Entscheidung | pai.benchmark/1 |

Vollständige Parameter stehen als JSDoc in den Quelldateien.

## 5. Datenfluss einer Hand

1. Quelle liefert eine abgeschlossene Hand (PokerTrainer-Sicherung oder Simulator).
2. Adapter wandelt in pai.hand/1; `validateHand` spielt sie mit der Regel-Engine nach (Reihenfolge, Beträge, Mindest-Raise, Pots, Auszahlung; bei bekannten Karten Gegenprobe der Gewinner).
3. `ingest` entfernt das Oracle-Feld, berechnet SHA-256 über kanonisches JSON, erkennt Dubletten (gleiche ID und Prüfsumme) und Konflikte (gleiche ID, anderer Inhalt).
4. `extractHand` zählt je Spieler Gelegenheiten und Treffer aller Kennzahlen (auch je Position), Einsatzgrößen, Aktionslinien, Entscheidungsereignisse und aufgedeckte Hände.
5. Profile werden fortgeschrieben (lifetime, recent, timed, session). Kommt eine ältere Hand nach neueren, wird das Profil aus Rohdaten chronologisch neu berechnet.
6. Mustersuche, Hypothesen und Wechselerkennung lesen die Rohdaten eines Spielers bei Bedarf.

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

## 7. Technische Leistungsgrenzen (gemessen, siehe Testprotokoll)

- Exakte Heads-up-Equity preflop: Median ≈ 0,15 s; 3-Wege preflop exakt ≈ 0,1–0,2 s; Range gegen Range preflop nur Monte Carlo.
- Monte Carlo 10.000 Durchgänge: Median ≈ 4 ms.
- Aufnahme: ≈ 0,53 ms je Hand (SQLite, inkl. vollständiger Prüfung und Prüfsumme); Profilabruf aus SQLite ≈ 0,3 ms.
- Speicherbedarf: ≈ 3,7 MB je 1.000 Hände in SQLite (unkomprimiertes JSON) – für Millionen Hände ist Kompression vorgesehen ([Später](SPAETER.md)).
