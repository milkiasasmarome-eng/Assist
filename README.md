# Adaptive Poker Intelligence (PAI)

Analyse- und Forschungssystem für No-Limit Hold'em in **eigenen Trainings- und Forschungsumgebungen**: unabhängige Mathe-Engine, permanentes Gegnergedächtnis und statistische Mustererkennung. Erste Referenzumgebung ist der [PokerTrainer](https://github.com/milkiasasmarome-eng/pokertrainer).

> Grundsatz: keine Hilfe für fremde Pokerplattformen, keine Live-Bildschirmauslesung fremder Clients, keine Echtzeit-Empfehlungen außerhalb der eigenen Trainingsumgebung. Details: [AGENTS.md](AGENTS.md).

## Stand (Version 0.1.0)

| Modul | Status |
|---|---|
| A Trainingsdaten, Import, Simulator | ✅ implementiert und getestet |
| C Mathematical Intelligence | ✅ implementiert, gegen eval7, phevaluator, treys, scipy geprüft |
| D Gegnergedächtnis, I Datenbank | ✅ implementiert (SQLite, IndexedDB), 5.000 Profile / 100.000 Hände getestet |
| E Mustererkennung | ✅ implementiert, Limp-Referenzszenario bestanden |
| G Strategie | 🟡 Teil: Basis- vs. adaptives Modell im Limp-Szenario |
| J Benchmark-Format | ✅ Format `pai.benchmark/1` |
| K Qualitätssicherung | ✅ 57 Unit-Tests, 7 Referenzprüfungen, 10 Langläufer; unabhängige Prüfung mit 20 Befunden, alle bearbeitet (zwei mit dokumentierter Restgrenze) |
| B Computer Vision Research, F Machine Learning, H Coach und Sprache, Oberfläche | ⏳ nicht begonnen |

Ehrliche Gesamtbewertung nach der Qualitätsmatrix: siehe [docs/QUALITAET.md](docs/QUALITAET.md). Alle Zahlen: [docs/TESTPROTOKOLL.md](docs/TESTPROTOKOLL.md).

## Schnellstart

Voraussetzung: Node.js 22. Keine Laufzeitabhängigkeiten.

```bash
npm ci                    # nur Testabhängigkeit fake-indexeddb
npm test                  # Unit- und Integrationstests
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
src/strategy    Modul G: Limp-Modell (Basis vs. adaptiv)
src/benchmark   Modul J: Austauschformat
tests           Unit-, Referenz- und Langzeittests, Ergebnisse
tools           Vorberechnung, Testprotokoll, Querprüfung PokerTrainer
docs            Architektur, Module, Datenbankschema, Testprotokoll, Lernprotokoll, Qualität, Später
```

## Für Nichtprogrammierer

PAI besteht aus voneinander unabhängigen Bausteinen. Der **Rechner** (Modul C) weiß, welche Hand gewinnt, und rechnet Gewinnchancen aus – geprüft gegen drei fremde Programme. Der **Dealer** (Modul A) spielt jede Hand regelgetreu nach und lehnt Fehlerhaftes ab. Das **Gedächtnis** (Module D/I) legt jede Hand unverändert ab und führt für jeden Gegner eine Karteikarte mit Kennzahlen, immer mit Stichprobengröße und Sicherheit; es übersteht Neustarts und lässt sich sichern. Der **Detektiv** (Modul E) sucht selbstständig nach Auffälligkeiten, prüft Vermutungen nur mit neuen Händen und bemerkt, wenn ein Gegner seine Spielweise ändert. Jede Aussage im Projekt ist durch einen ausgeführten Test belegt oder als offen gekennzeichnet.

## Dokumentation

[Architektur](docs/ARCHITEKTUR.md) · [Abnahmekriterien](docs/ABNAHMEKRITERIEN.md) · [Module](docs/module/) · [Datenbankschema](docs/DATENBANKSCHEMA.md) · [Testprotokoll](docs/TESTPROTOKOLL.md) · [Qualität](docs/QUALITAET.md) · [Lernprotokoll](docs/LERNPROTOKOLL.md) · [Projektstand](docs/PROJEKTSTAND.md) · [Später](docs/SPAETER.md) · [Sicherheit](SECURITY.md) · [Änderungen](CHANGELOG.md)
