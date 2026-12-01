# Installation und Benutzung

PAI läuft vollständig im Browser oder lokal mit Node.js. Es gibt keine Server, keine Konten, keine laufenden Kosten.

## 1. PAI im Browser (Coach für den eigenen PokerTrainer)

Voraussetzung: PokerTrainer ab Version 2.1.0 (enthält die PAI-Schnittstelle). Beide Seiten müssen von **derselben Website** kommen (z. B. beide unter `https://milkiasasmarome-eng.github.io/`), sonst kann der Browser die Ereignisse nicht übertragen.

1. PAI öffnen: `https://milkiasasmarome-eng.github.io/Assist/` (verfügbar, sobald eine Version freigegeben und GitHub Pages eingeschaltet ist; siehe Abschnitt 5) oder lokal (Abschnitt 2).
2. PokerTrainer im selben Browser öffnen: `https://milkiasasmarome-eng.github.io/pokertrainer/`.
3. Im PokerTrainer: Einstellungen → „PAI-Schnittstelle“ einschalten.
4. Spielen. In PAI unter „Coach“ erscheint zu jeder eigenen Entscheidung eine Empfehlung (optional gesprochen). Oben rechts zeigt „Schnittstelle: aktiv“, dass Ereignisse ankommen.

Ohne Trainer zum Ausprobieren: „Coach“ → „Beispielsituation analysieren“.

### Bereiche

| Bereich | Inhalt |
|---|---|
| Dashboard | Hände und Gegner im Gedächtnis, Entscheidungen, mittlerer EV-Verlust, Antwortzeit, aktive Strategie mit ML-Nutzung laut Engine („ML aktiv“ erst nach einer Entscheidung mit ML; sonst „Rückfall ohne ML (validiert: …)“ bzw. „ML wird vorbereitet (Rückfall ohne ML)“ mit Grund), Gedächtnisstatus, größte Schwächen |
| Coach | aktuelle Empfehlung mit EV-Tabelle (Basis/adaptiv), Equity, Pot Odds, Anpassungsgrund, verwendete Strategie und ML-Modell, Unsicherheit in Worten („wahrscheinlich zwischen … und …“, Stichprobengröße, Datenbasis je Gegner), Verlauf mit Nachbewertung; Sprachausgabe, Modellwahl |
| Trainingsanalyse | Bewertungsverteilung, persönliches Fehlerprofil, Analysehistorie (auch frühere Sitzungen, je Entscheidung Strategie, ML-Modell, Rückfall), Nachanalyse einer PokerTrainer-Sicherung |
| Gegnergedächtnis | Gegner nach Händen, Kennzahlen mit Gelegenheiten, beobachteter Rate, 95-%-Intervall, geglättetem Wert, Belastbarkeit, Kennzahlen in Worten; Beleglage gezielter Muster (vorhanden · ausgeschlossen · verändert · unzureichende Daten · widersprüchlich, mit Fällen seit der Schlussfolgerung und letztem bestätigendem Fall); Hypothesenstatus (beobachtet, geschätzt, unbestätigt, belastbar gestützt, widersprüchlich, nachhaltige Veränderung) mit Legende; gezielte Muster; Löschen eines Spielers |
| Modelle | aktive Strategie: Standard und Rückfall ohne ML nebeneinander mit Validierungsnachweis; ML-Modell der Strategie wie in der Konfiguration geprüft (Version, Register, Prüfsumme; Zustand, Verwendung durch die Engine, Vorhersagefehler); Hauptregister getrennt mit Prüfsummen und Rückkehr zur validierten Vorversion (nur in diesem Browser, rückgängig zu machen); Schalter für die ML-Fold-Schätzung |
| Versionen | Überblick 0.1.0–0.4.0 (0.4.0 „ausstehend“ bis zum Abschlusstest test5) und Vergleich der Strategie- und Modellversionen aus den vorhandenen Messläufen (BB/100 mit Intervall in Worten, vorab festgelegte Kriterien und Entscheidungen) |
| Datenverwaltung | Import (PokerTrainer-Sicherung, PAI-Sicherung, Handhistorie), Sicherung herunterladen, Integrität prüfen, Datenbankdiagnose, alles löschen |
| Systemübersicht | Versionen, Browserfähigkeiten, technische Diagnose, verwendete Konfiguration (result.config vollständig), Datenfluss, Modulübersicht A–K |

„Expertenansicht“ oben rechts schaltet zusätzliche Spalten und ausführliche Begründungen ein. Bedienung per Tastatur: Tab, in der Registerleiste Pfeiltasten sowie Pos1/Ende; „Zum Inhalt springen“ als erster Link. Breite Tabellen lassen sich mit dem Tastaturfokus waagerecht scrollen.

## 2. Lokal starten

```bash
git clone https://github.com/milkiasasmarome-eng/Assist.git
cd Assist
npm ci                      # nur Entwicklungswerkzeuge (Tests); zur Laufzeit keine Abhängigkeiten
python3 -m http.server 8000 # beliebiger statischer Server im Repository-Verzeichnis
# Browser: http://localhost:8000/app/
```

Hinweis: Lokal kommt PAI von `localhost`, der veröffentlichte PokerTrainer von `github.io` – das ist nicht dieselbe Herkunft, die Schnittstelle funktioniert dann nur, wenn auch der PokerTrainer lokal unter demselben Server läuft (z. B. beide Repositories als Unterordner desselben Servers).

## 3. Tests und Werkzeuge

```bash
npm test                    # Unit- und Integrationstests (node:test)
npm run test:e2e            # Oberflächentest in Chrome headless (CHROME=/pfad überschreibt den Browser)
npm run test:reference      # Abgleich mit Python-Referenzen (eval7, treys, phevaluator, scipy)
npm run test:long           # Langläufer (Vollenumeration, große Simulationen, Datenbanklast)
node tools/strategy-eval.js dev 2000 4 tag,pai-base,pai-robust      # Strategievergleich im Entwicklungspool
node tools/memory-scenarios.js                                     # Gedächtnis über die Zeit (S1–S9)
node tools/scale-test.js 30000                                     # Skalierung (SQLite, Export)
node tools/benchmark-export.js dev 200 sitzung.jsonl               # Benchmark-Datei pai.benchmark/2
node tools/deps.js                                                 # Abhängigkeitsmatrix
npm run ml:compare          # Modellvergleich Modul F (vorab festgelegte Kriterien)
python3 vision/generate.py && python3 vision/evaluate.py           # Modul B (offline, Python 3 mit numpy, scipy, Pillow)
```

## 4. Daten und Datenschutz

- Alle Daten liegen im jeweiligen Browserprofil (IndexedDB) bzw. lokal in einer SQLite-Datei. Nichts wird übertragen.
- Sicherungen (`Datenverwaltung → Sicherung herunterladen`) enthalten Rohdaten; sie bei Bedarf gesondert löschen.
- Löschen eines Spielers: Profil und Hypothesen werden entfernt, in den Rohdaten wird der Spieler pseudonymisiert (keine Anonymisierung, siehe Modul D/I).
- Keine Daten echter Mitspieler, keine fremden Plattformen (AGENTS.md).

## 5. Veröffentlichung (Freigabe)

Die App wird nur für freigegebene Versionen veröffentlicht:

1. Freigabe durch den Nutzer nach bestandenem Abnahmetest.
2. Einmalig: Repository → Settings → Pages → Source „GitHub Actions“.
3. Release-Tag setzen (z. B. `v0.2.0`) – der Workflow `.github/workflows/pages.yml` testet und veröffentlicht `app/`, `src/`, `models/`.
4. PokerTrainer: Zweig `pai-schnittstelle` (Version 2.1.0) nach Prüfung in `main` übernehmen, damit die Schnittstelle in der veröffentlichten Version vorhanden ist.
