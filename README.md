# Adaptive Poker Intelligence (PAI)

Analyse- und Forschungssystem für No-Limit Hold'em in **eigenen Trainings- und Forschungsumgebungen**: unabhängige Mathe-Engine, permanentes Gegnergedächtnis und statistische Mustererkennung. Erste Referenzumgebung ist der [PokerTrainer](https://github.com/milkiasasmarome-eng/pokertrainer).

> Grundsatz: keine Hilfe für fremde Pokerplattformen, keine Live-Bildschirmauslesung fremder Clients, keine Echtzeit-Empfehlungen außerhalb der eigenen Trainingsumgebung. Details: [AGENTS.md](AGENTS.md).

## Stand (Version 0.2.0, Entwicklungsfassung – nicht freigegeben)

| Modul | Status |
|---|---|
| A Trainingsdaten, Import, Simulator | ✅ implementiert; JSON Lines, Pseudonymisierung, gzip, Skalierungstests |
| B Computer Vision Research (offline) | 🟡 implementiert, 12/14 Kriterien (Pot-Lesen nicht bestanden), nicht an den Coach gekoppelt |
| C Mathematical Intelligence | ✅ gegen eval7, phevaluator, treys, scipy geprüft; Klassen-Equity-Tabelle 169×169 |
| D Gegnergedächtnis, I Datenbank | ✅ SQLite, IndexedDB; Schreibsperre über Tabs und Prozesse; Szenarien über die Zeit 7/9 |
| E Mustererkennung | ✅ Hypothesen mit zeitlich ausgerichtetem Holdout |
| F Machine Learning | ✅ Modellvergleich nach vorab festgelegten Kriterien, Register mit Rücksetzung, aktiv: Ensemble; im Coach als Fold-Schätzung Standard (abschaltbar) |
| G Strategie | ✅ Engine `pai-g-0.2.1` (vereinfachtes EV-Modell, Basis/adaptiv/robust, keine GTO-Lösung); präregistrierte Validierung mit 100.000 Händen je Variante gegen Simulator-Gegner: [Bericht](docs/STRATEGIE_BERICHT.md) |
| H Coach, Oberfläche, Sprache | ✅ App `app/`, Schnittstelle `pai-events-v1` zum PokerTrainer 2.1.0 (Zweig `pai-schnittstelle`) |
| J Benchmark-Format | ✅ `pai.benchmark/2` mit versiegeltem Entscheidungsteil |
| K Qualitätssicherung | ✅ Unit-, Referenz-, Langzeit-, Oberflächentests; zwei unabhängige Prüfungen und eine dritte Prüfrunde |

Ehrliche Gesamtbewertung: [docs/QUALITAET.md](docs/QUALITAET.md). Alle Zahlen: [docs/TESTPROTOKOLL.md](docs/TESTPROTOKOLL.md). Bedienung: [docs/ANLEITUNG.md](docs/ANLEITUNG.md). Kurz erklärt: [docs/EINFACH_ERKLAERT.md](docs/EINFACH_ERKLAERT.md).

## Schnellstart

Voraussetzung: Node.js 22. Keine Laufzeitabhängigkeiten.

```bash
npm ci                    # nur Testwerkzeuge (fake-indexeddb, playwright-core)
npm test                  # Unit- und Integrationstests
npm run test:e2e          # Oberflächentest in Chrome headless
python3 -m http.server 8000   # App: http://localhost:8000/app/
npm run test:long         # Langläufer (≈ 4 min)
pip install eval7 phevaluator treys scipy numpy && npm run test:reference   # Referenzabgleich
node tools/report.js      # Testprotokoll aus den Ergebnisdateien erzeugen
```

Beispiel:

```js
import { equity } from './src/math/equity.js';
import { OpponentMemory } from './src/memory/memory.js';
import { SqliteBackend } from './src/memory/backends/sqlite.js';
import { fromPokerTrainerBackup } from './src/data/adapters/pokertrainer.js';

equity({ players: ['AhKh', 'QQ+,AKs'], board: 'Kc7d2h' });          // exakt
const mem = await OpponentMemory.open(new SqliteBackend('pai.sqlite'));
const { hands, errors } = fromPokerTrainerBackup(JSON.parse(sicherung));
await mem.ingest(hands);
await mem.profile('pokertrainer/g070');                              // Kennzahlen mit Intervallen
```

## Projektstruktur

```
src/core        Karten, Zufall (seedbar), Hash, Version
src/math        Modul C: Bewertung, Equity, Ranges, Odds, Board, Statistik
src/data        Modul A: Regel-Engine, Handformat, Prüfung, Adapter
src/sim         Modul A: Simulator und synthetische Gegner
src/memory      Module D/I: Kennzahlen, Profile, Gedächtnis, Speicher-Backends, Migration
src/patterns    Modul E: Mustersuche, Hypothesen, Wechselerkennung
src/ml          Modul F: Merkmale, Modelle, Register, Vorhersage
src/strategy    Modul G: Strategie-Engine, Range- und Gegnermodell, Sichten, ML-Anbindung, Limp-Modell 0.1.0
src/coach       Modul H: Coach-Sitzung, Berechnung, Nachanalyse
src/benchmark   Modul J: Austauschformate /1 und /2
app             Oberfläche (Browser, deutsch), Web Worker
vision          Modul B: Offline-Forschung (Python), getrennt vom Rest
models          Modellregister und Gewichte (Modul F)
tests           Unit-, Referenz- und Langzeittests, Ergebnisse
tools           Vorberechnung, Validierung, Szenarien, Skalierung, Benchmark-Export, ML-Werkzeuge, Abhängigkeiten
docs            Architektur, Module, Datenbankschema, Testprotokoll, Lernprotokoll, Qualität, Später
```

## Für Nichtprogrammierer

PAI besteht aus voneinander unabhängigen Bausteinen. Der **Rechner** (Modul C) weiß, welche Hand gewinnt, und rechnet Gewinnchancen aus – geprüft gegen drei fremde Programme. Der **Dealer** (Modul A) spielt jede Hand regelgetreu nach und lehnt Fehlerhaftes ab. Das **Gedächtnis** (Module D/I) legt jede Hand unverändert ab und führt für jeden Gegner eine Karteikarte mit Kennzahlen, immer mit Stichprobengröße und Sicherheit; es übersteht Neustarts und lässt sich sichern. Der **Detektiv** (Modul E) sucht selbstständig nach Auffälligkeiten, prüft Vermutungen nur mit neuen Händen und bemerkt, wenn ein Gegner seine Spielweise ändert. Der **Stratege** (Modul G) rechnet für jede erlaubte Aktion aus, was sie im Schnitt bringt, und passt sich nur dann an einen Gegner an, wenn die Daten das sicher hergeben. Der **Coach** (Modul H) bekommt vom eigenen PokerTrainer nur das, was man am Tisch selbst sieht, und bewertet danach die eigenen Entscheidungen. Jede Aussage im Projekt ist durch einen ausgeführten Test belegt oder als offen gekennzeichnet.

## Dokumentation

[Anleitung](docs/ANLEITUNG.md) · [Einfach erklärt](docs/EINFACH_ERKLAERT.md) · [Architektur](docs/ARCHITEKTUR.md) · [Strategie-Validierung](docs/STRATEGIE_VALIDIERUNG.md) · [Strategie-Bericht](docs/STRATEGIE_BERICHT.md) · [Modellregister](docs/MODELLREGISTER.md) · [2. Prüfung](docs/AUDIT2.md) · [Abnahmekriterien](docs/ABNAHMEKRITERIEN.md) · [Abnahmetest](docs/ABNAHMETEST.md) · [Prüfrunde 3](docs/PRUEFRUNDE3.md) · [Module](docs/module/) · [Datenbankschema](docs/DATENBANKSCHEMA.md) · [Testprotokoll](docs/TESTPROTOKOLL.md) · [Qualität](docs/QUALITAET.md) · [Lernprotokoll](docs/LERNPROTOKOLL.md) · [Projektstand](docs/PROJEKTSTAND.md) · [Später](docs/SPAETER.md) · [Sicherheit](SECURITY.md) · [Änderungen](CHANGELOG.md)
