# Adaptive Poker Intelligence (PAI)

Analyse- und Forschungssystem für No-Limit Hold'em in **eigenen Trainings- und Forschungsumgebungen**: unabhängige Mathe-Engine, permanentes Gegnergedächtnis und statistische Mustererkennung. Erste Referenzumgebung ist der [PokerTrainer](https://github.com/milkiasasmarome-eng/pokertrainer).

> Grundsatz: keine Hilfe für fremde Pokerplattformen, keine Live-Bildschirmauslesung fremder Clients, keine Echtzeit-Empfehlungen außerhalb der eigenen Trainingsumgebung. Details: [AGENTS.md](AGENTS.md).

## Stand (Version 0.4.0, Entwicklungsfassung – nicht freigegeben)

| Modul | Status |
|---|---|
| A Trainingsdaten, Import, Simulator | ✅ Import mit Berechtigung, Pseudonymisierung (nur bekannte Felder), Dubletten, Herkunft; neue Testgruppe `test5` |
| B Computer Vision Research (offline) | ✅ 37/37 Kriterien auf neuen, vorab festgelegten Splits (Pot richtig 0,977, 0 falsch akzeptierte Pots); fremde Schriften überwiegend Enthaltung; nicht an den Coach gekoppelt |
| C Mathematical Intelligence | ✅ gegen eval7, phevaluator, treys, scipy geprüft; Statistik der Abschlusstests (Nichtunterlegenheit, Holm, Trennschärfe) |
| D Gegnergedächtnis, I Datenbank | ✅ Speicherformat 3, 9 Korrekturen, Abbruchversuche 33/33, Szenarien 13/13; 1 Mio. Hände mit Format 3 offen |
| E Mustererkennung | ✅ Teststärkestudie 350 Läufe (P1–P7 bestanden); veraltete Schlussfolgerung nach Musterende offen |
| F Machine Learning | ✅ Vergleich auf unberührter Gruppe; im Coach `ensemble-v8@0.2` (Register `models/ref-0.2.0`, Prüfsumme), ML-Profile aus gespeicherten Händen |
| G Strategie | 🟡 `pai-040` = Strategie 0.2.0 + Relevanz-Sicht + gezielte Muster; auf `test5` **Hand für Hand identisch mit 0.2.0** (Nichtunterlegenheit belegt), +22,8 gegenüber 0.3.0; validierter Rückfall ohne ML +49,4 gegen Referenz-Bot; **H0a nicht bestanden** (2 ungültige Entscheidungen in 295.659, auch in 0.2.0): [Bericht](docs/STRATEGIE_BERICHT_0.4.md) |
| H Coach, Oberfläche, Sprache | ✅ zeigt die tatsächlich verwendete Konfiguration; E2E 60/60, axe ohne Verstoß; Hör- und Screenreader-Test offen |
| J Benchmark-Format, System C | ✅ Referenzdatensatz `pai-referenz-v1` reproduzierbar; [Spezifikation System C](docs/SYSTEM_C_SPEZIFIKATION.md) mit Prototyp |
| K Qualitätssicherung | ✅ fünf unabhängige Prüfungen, Regressionstests, Präregistrierung, CI auf GitHub |

Ehrliche Gesamtbewertung: [docs/QUALITAET.md](docs/QUALITAET.md). Alle Zahlen: [docs/TESTPROTOKOLL.md](docs/TESTPROTOKOLL.md). Bedienung: [docs/ANLEITUNG.md](docs/ANLEITUNG.md). Kurz erklärt: [docs/EINFACH_ERKLAERT.md](docs/EINFACH_ERKLAERT.md).

## Schnellstart

Voraussetzung: Node.js 22. Keine Laufzeitabhängigkeiten.

```bash
npm ci                    # nur Testwerkzeuge (fake-indexeddb, playwright-core, axe-core)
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

[Anleitung](docs/ANLEITUNG.md) · [Einfach erklärt](docs/EINFACH_ERKLAERT.md) · [Architektur](docs/ARCHITEKTUR.md) · [Strategie-Validierung 0.3](docs/STRATEGIE_VALIDIERUNG_0.3.md) · [Bestätigung 0.3.1](docs/STRATEGIE_VALIDIERUNG_0.3.1.md) · [Strategie-Bericht 0.3](docs/STRATEGIE_BERICHT_0.3.md) · [Kalibrierung](docs/KALIBRIERUNG_BERICHT_0.3.md) · [Datenbankbericht](docs/DATENBANK_BERICHT_0.3.md) · [Prüfrunde 0.3](docs/PRUEFRUNDE_0.3.md) · [Audit 0.2.0](docs/AUDIT_0.2.0.md) · [Strategie-Bericht 0.2](docs/STRATEGIE_BERICHT.md) · [Modellregister](docs/MODELLREGISTER.md) · [2. Prüfung](docs/AUDIT2.md) · [Abnahmekriterien](docs/ABNAHMEKRITERIEN.md) · [Abnahmetest](docs/ABNAHMETEST.md) · [Prüfrunde 3](docs/PRUEFRUNDE3.md) · [Module](docs/module/) · [Datenbankschema](docs/DATENBANKSCHEMA.md) · [Testprotokoll](docs/TESTPROTOKOLL.md) · [Qualität](docs/QUALITAET.md) · [Lernprotokoll](docs/LERNPROTOKOLL.md) · [Projektstand](docs/PROJEKTSTAND.md) · [Später](docs/SPAETER.md) · [Sicherheit](SECURITY.md) · [Änderungen](CHANGELOG.md)
