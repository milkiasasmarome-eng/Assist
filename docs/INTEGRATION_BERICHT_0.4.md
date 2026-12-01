# Integrationsbericht 0.4.0 – PAI ↔ PokerTrainer (Arbeitspaket 13)

> **Gültigkeit (Prüfbericht E, M-4):** Die Matrix unten entstand mit dem Code-Stand 0ceda36 (0.3.0-dev, ML `gbm-v6`). Nach dem Einfrieren
> von 0.4.0 wurden am 28.11.2026 mit dem Stand `entwicklung/0.4.0` (Strategie `pai-040`, ML `ensemble-v8@0.2`, ML-Profile aus
> gespeicherten Händen) gegen den PokerTrainer-Commit `db0e80f` (Zweig `pai-schnittstelle-2.1`) erneut ausgeführt:
> `tests/compat-pokertrainer.mjs` 14 bestanden, 4 nicht anwendbar, 1 beschreibend, 0 fehlgeschlagen
> (`tests/results/integration-0.4/compat-schnittstelle-db0e80f.json`; U3-Positivliste um die Ablehnungen in `src/memory/memory.js` und
> den Benchmark-Validator ergänzt) und der gemeinsame Test `tests/e2e-integration.mjs` 15/15 bestanden.


Stand 27.11.2026, Entwicklungsfassung (keine Freigabe). PAI: Zweig `agent/integration`, Basis `0ceda36` (Version `0.3.0-dev`, Engine
`pai-g-0.3.0`), Änderungen dieses Arbeitspakets im Commit „Integration 0.4.0 …“. Der PokerTrainer (System A) wurde nicht verändert:
alle Prüfungen liefen in eigenen, losgelösten Git-Arbeitsbäumen des Klons; Vorschläge für den Trainer liegen nur als Patch-Dateien
unter `docs/patches/`.

**Last während der Messungen:** Lastmittel 9–21 auf 2 Kernen (parallele Strategie-Simulationen), eigene Prozesse mit `nice 15`.
Alle Zeitangaben sind „unter Last“ und kein Leistungsnachweis (L-45).

## 1. Geprüfte Versionsstände

| Kurzname | Zweig | Commit | `PT.VERSION` | Commit-Zeit | Status laut Auftrag |
|---|---|---|---|---|---|
| S21 | `pai-schnittstelle-2.1` | `db0e80f476d07d78435df3cbb5b571e519b2ea81` | 2.1.0 | 27.11. 13:01 | Entwurfs-PR #1 |
| M | `main` | `270ed7e1b8684bf4e6b960159c312505bdcfb547` | 2.1.0 | 27.11. 11:00 | veröffentlicht (gh-pages `7aee95e`) |
| E22 | `entwicklung-2.2` | `0dbb8595a9416e73a3e0bbb237dab06f5aa81c8e` | 2.2.0 | 27.11. 16:21 | nicht freigegeben |
| E23 | `entwicklung-2.3` | `3cb136d27d491a2f207036252fcad77d705909df` | 2.3.0 | 27.11. 20:36 | in Arbeit (Kandidat) |
| E23P | – (nur lokal) | `3cb136d` + `docs/patches/pokertrainer-2.3.0-pai-schnittstelle.patch` | 2.3.0 | – | Vorschlag, nicht im Repository |

Historie: `main` → `entwicklung-2.2` (9 Commits) → `entwicklung-2.3` (24 Commits ab `main`), linear. `pai-schnittstelle-2.1` zweigt von
`main` ab und ist in 2.2/2.3 **nicht** enthalten.

| Merkmal | S21 | M | E22 | E23 |
|---|---|---|---|---|
| Echtzeit-Schnittstelle `pai-events-v1` (`assets/js/engine/pai-bridge.js`, `PT.paiBridge`) | ja (Version 1) | nein | nein | nein |
| Sicherung „PokerTrainer-Backup“ (Version, die `src/data/adapters/pokertrainer.js` importiert) | 3 | 3 | 3 | 3 |
| Datenbankformat (`DB_VERSION`) | 3 | 3 | 3 | 3 |
| Handdatensatz (`v`) | 1 | 1 | 1 | 1 |
| Neue Felder in der Sicherung | – | – | `learning.pp` (Vorher-Nachher-Test) | wie E22 |
| Ereignisstrom „PokerTrainer-Ereignisse“ (`PT.events`, Export „Export Ereignisse (PAI)“) | nein | nein | Schema 1 | Schema 1 |
| Trainer-eigener PAI-Test `tests/pai-integration.mjs` | nein | nein | ja (6 Bereiche) | ja (+ Prüfungen 7–10) |

Ergebnis: Das Sicherungs- und Handformat ist über alle Stände unverändert; PAI liest es ohne Anpassung. Neu ab 2.2 ist der
Ereignisstrom, für den PAI bisher keinen Adapter hatte (jetzt ergänzt, Abschnitt 6).

## 2. Vorgehen und Werkzeuge

| Prüfung | Werkzeug | Ausgabe |
|---|---|---|
| Kompatibilität je Stand (Sicherung, Ereignisstrom, Lecks, Kanaltrennung, Regel-Engine, eigene Empfehlungen, Engine-Vergleich, Unabhängigkeit) | `tests/compat-pokertrainer.mjs`; Beispieldaten erzeugt der Generator `tests/compat/pt-generate.cjs` **in einem eigenen Prozess** mit den Werkzeugen des jeweiligen Trainer-Stands (`tests/load.js`, `tests/app-sim.js`: 40 Hände, Seed 22022, Entscheidungen genau wie die Oberfläche; `PT.stats.backupExport`; `PT.events.build`/`validate`) | `tests/results/integration-0.4/compat-<Stand>.json` |
| Gemeinsamer Echtzeit-Test im Browser (eigene Spielgeldumgebung, Chrome headless, lokaler Server, gleiche Herkunft) | `tests/e2e-integration.mjs` (15 Prüfungen; ohne Schnittstelle laufen nur die davon unabhängigen) | `tests/results/e2e-integration.json` (S21), `tests/results/integration-0.4/e2e-<Stand>.json` |
| Vorher-Nachher-Test des Trainers stört nicht (nur Portierungsvorschlag) | `tests/compat/pt-prepost-silence.mjs` | `tests/results/integration-0.4/prepost-<Stand>.json` |
| Trainer-eigene Prüfungen | `node tests/run.js --quick`, `tools/check-version.js`, `tools/check-build.js` (E23P; Gegenprobe der 6 Fehlschläge mit gefilterter Kopie von `tests/run.js` auf E23 und E23P); `tests/pai-integration.mjs` (E23) | `tests/results/integration-0.4/trainer-*.json` |
| Regressionstests PAI ohne Trainer-Code | `tests/unit/v04-integration.test.js` (I1–I7), Fixtures aus E23 | `npm test` |

Aufrufe: `PT_DIR=<Arbeitsbaum> PT_LABEL=<Stand> node tests/compat-pokertrainer.mjs` bzw. `… node tests/e2e-integration.mjs`.

## 3. Kompatibilitätsmatrix

Legende: ✔ bestanden · ✘ fehlgeschlagen · n. a. nicht anwendbar (Funktion im Stand nicht vorhanden; zählt **nicht** als bestanden) ·
offen = nicht ausgeführt · B = beschreibend (kein Bestehenskriterium).

| Prüfung | S21 db0e80f | M 270ed7e | E22 0dbb859 | E23 3cb136d | E23P (Vorschlag) |
|---|---|---|---|---|---|
| K1 Sicherung v3 vom PAI-Adapter gelesen, Prüfsumme ok | ✔ | ✔ | ✔ | ✔ | (wie E23) |
| K2 alle Hände übernommen, eigene Prüfung gültig (40/40) | ✔ | ✔ | ✔ | ✔ | |
| K3 Datenintegrität (Aktionen, Board, eigene Karten, Platz) | ✔ | ✔ | ✔ | ✔ | |
| K4 keine verdeckten Karten, kein `oracle`, keine Coach-/Lern-/Seed-Daten in PAI | ✔ | ✔ | ✔ | ✔ | |
| K5 Gedächtnis: Import, erneuter Import nur Dubletten | ✔ | ✔ | ✔ | ✔ | |
| K6 Nachspielen mit eigener Regel-Engine = Trainer (Pot, Call, Raise-Grenzen) | ✔ 125/125 | ✔ 125/125 | ✔ 126/126 | ✔ 126/126 | |
| K7 Ereignisstrom: Trainer-Prüfung + PAI-Adapter mit Regel-Engine-Abgleich | n. a. | n. a. | ✔ 126/126 | ✔ 126/126 | |
| K8 Ereignisstrom und Sicherung ergeben dieselben Entscheidungen | n. a. | n. a. | ✔ 126/126 | ✔ 126/126 | |
| K9 Kanaltrennung (Trainer-Kanal verfälscht ⇒ PAI-Eingabe gleich; Kanal `pai` leer) | n. a. | n. a. | ✔ | ✔ | |
| K10 Leckprüfung des Adapters (9 Mutationen abgelehnt) | n. a. | n. a. | ✔ 9/9 | ✔ 9/9 | |
| C1 PAI-Empfehlungen aus eigener Engine (pai-g-0.3.0, `model`, ML gbm-v6) | ✔ 125/125 | ✔ 125/125 | ✔ 126/126 | ✔ 126/126 | |
| E1 Equity an 11 festen Situationen | ✔ | ✔ | ✔ | ✔ | |
| E2 Handbewertung, 20.000 Hände | ✔ 0 Abw. | ✔ 0 Abw. | ✔ 0 Abw. | ✔ 0 Abw. | |
| E3 Pot Odds PAI = Trainer-Coach | ✔ 48/48 | ✔ 48/48 | ✔ 49/49 | ✔ 49/49 | |
| E4 VPIP/PFR je Gegner | ✔ 12/12 | ✔ 12/12 | ✔ 12/12 | ✔ 12/12 | |
| C2 Empfehlungen Trainer-Coach ↔ PAI (gleiche Aktionsklasse) | B 67 % | B 68 % | B 68 % | B 68 % | |
| U1 Laufzeittrennung (kein Trainer-Code im PAI-Prozess) | ✔ | ✔ | ✔ | ✔ | |
| U2 statische Unabhängigkeit (Importe, Verweise) | ✔ | ✔ | ✔ | ✔ | |
| U3 `oracle` nur in Simulator/Referenz/Ablehnung | ✔ | ✔ | ✔ | ✔ | |
| **Browser:** gemeinsamer Echtzeit-Test `tests/e2e-integration.mjs` | ✔ 15/15 | 4 ✔, 11 n. a. | 4 ✔, 11 n. a. | 4 ✔, 11 n. a. | ✔ 15/15 |
| Browser: Vorher-Nachher-Test sendet nichts an PAI | n. a. | n. a. | n. a. | n. a. | ✔ 5/5 |
| Trainer-Suite `tests/run.js --quick`, `check-version`, `check-build` | offen | offen | offen | offen | 125/131; die 6 ✘ sind Zeit-/Reproduzierbarkeitstests und scheitern unter Last ebenso auf unverändertem E23 (Gegenprobe); `check-version`, `check-build` ✔ |
| Trainer-Test `tests/pai-integration.mjs` | n. a. | n. a. | offen | 13/15 (✘ 7 unter Last, A-1; ✘ 10 veraltet, A-2) | offen |

## 4. Ergebnisse

### 4.1 Sicherungen und Handverläufe

- Alle Stände schreiben „PokerTrainer-Backup“ **Version 3** mit Handdatensätzen **v 1**; der PAI-Adapter (unterstützt 2 und 3, seit
  0.3.0) liest sie vollständig (je 40/40 Hände, 0 Fehler). Die Rundreise mit dem eigenen Import des Trainers ist gültig.
- 2.2 ergänzt `learning.pp`; die Beispielsicherungen von E22/E23 enthalten das Feld (Generator legt einen Vorher-Nachher-Test an).
  PAI liest Lerndaten nicht; kein Einfluss.
- Die Prüfsumme der Sicherung (FNV-1a über `payload`) rechnet PAI jetzt unabhängig nach und meldet sie (`meta.checksum`). Für alle
  Stände „ok“.
- Datenintegrität, keine verdeckten Karten (fremde Karten nur aus `shown`), keine Coach-Bewertungen, Lerndaten, Seeds oder
  Gegnerwerte des Trainers in den PAI-Händen; erneuter Import ergibt nur Dubletten.
- Nachspielen aller Entscheidungen mit der **eigenen** Regel-Engine: Pot, Call-Betrag, Raise-Recht und -Grenzen stimmen in allen
  Fällen mit dem Trainer überein (S21/M 125, E22 126, E23 126 Entscheidungen).

### 4.2 Ereignisstrom „PokerTrainer-Ereignisse“ (ab 2.2)

- Der Trainer prüft den Strom selbst (`PT.events.validate`: ok). Der neue PAI-Adapter liest alle vollständigen Entscheidungen
  (E22 126/126, E23 126/126), Prüfsumme ok, und jede Entscheidung besteht den Abgleich mit der eigenen Regel-Engine.
- Beide Exportwege (Ereignisstrom und Sicherung) ergeben für dieselben Hände **identische** Entscheidungsereignisse (Karten, Board,
  Straße, Plätze, Aktionen, gewählte Aktion).
- Der Handdatensatz im Strom (`handRecord`) trägt bewusst keinen Zeitstempel und eine nicht sprechende ID (Trainer-Dokument
  `docs/PAI_INTEGRATION.md`); PAI übernimmt ihn **nicht** ins Gedächtnis (sonst Doppelzählung mit der Sicherung).

### 4.3 Echtzeit-Schnittstelle und gemeinsamer Echtzeit-Test

- Nur S21 enthält `pai-events-v1`. Dort: **15/15 nach allen Änderungen (Median 170 ms, p95 348 ms, unter Last)** (Basislauf vor den Änderungen: 15/15, Median 147 ms, p95 301 ms,
  unter Last).
- M, E22, E23: Die Schnittstelle fehlt; die 11 davon abhängigen Prüfungen sind „nicht anwendbar“. Davon unabhängig geprüft (Trainer
  spielt neben geöffnetem PAI im selben Browser, Sicherung danach in PAI importiert, Versionsprüfung, Konsolenfehler):
  M 4 bestanden, 11 nicht anwendbar, 0 fehlgeschlagen, E22 ebenso, E23 ebenso (jeweils 20/20 gespielte Hände über die Sicherung in PAI, Version 3, Prüfsumme ok, keine Konsolenfehler).
- E23P (Portierungsvorschlag): 15/15 (Median 175 ms, p95 453 ms, unter Last); Vorher-Nachher-Test (`pt-prepost-silence.mjs`) 5/5: 36 eigene Entscheidungen im Vorher-Test, 0 Ereignisse an PAI, vorher und nachher wird gesendet. Trainer-Schnellsuite 125/131 (6 lastbedingte Zeit-/Reproduzierbarkeitstests, die unter derselben Last auch auf unverändertem 3cb136d scheitern), `tools/check-version.js` und `tools/check-build.js` bestanden.

### 4.4 Getrennte Analyseergebnisse (Trainer-Coach ↔ PAI-Empfehlung)

- PAI berechnet jede Empfehlung selbst aus dem beobachtbaren Zustand (Ereignis bzw. nachgespielte Sicherung); der Kanal
  `pokertrainer-coach`, die Gegnerwerte des Trainers und alle Coach-Felder der Sicherung werden nicht gelesen. Nachweis: Verfälschen
  des Trainer-Kanals und der Trainer-Gegnerwerte ändert die PAI-Eingabe byteweise nicht (K9, Unit-Test I4 einschließlich gleicher
  PAI-EVs). Der Kanal `pai` in der Trainer-Datei ist immer leer; PAI schreibt nicht in Trainer-Dateien.
- Datenleck: Der Adapter lehnt je Entscheidung mit Grund ab: verdeckte Karten (`cards` oder unbekannte Felder bei einem Platz),
  spätere Boardkarten, spätere Aktionen, gefüllten Kanal `pai`, unbekannten Kanal, Widerspruch zur Regel-Engine; ganze Datei: `oracle`,
  falsche Prüfsumme, unbekannte Schema-Version (K10 9/9, I5; Mutationsprobe: Abschalten der Platz- bzw. Kanalprüfung lässt I5
  fehlschlagen).
- `oracle` kommt in PAI nur im Simulator (Erzeugung), in Benchmark-/Referenzprüfungen und in Ablehnungen vor, nicht in Coach,
  Strategie oder ML (U3).
- Beschreibender Vergleich der Empfehlungen (kein Kriterium „richtig“, zwei verschiedene Modelle; Trainer-Coach abwechselnd Modus
  `exploit`/`gto`, PAI Standardkonfiguration ohne Gegnerprofile): gleiche Aktionsklasse (Fold / Check-Call / Bet-Raise) in 67–68 %,
  gleiche Aktion und Größe in etwa 50 %. Mittlere |Equity PAI − Trainer| 0,06 (beide gegen ihr eigenes Range-Modell).

### 4.5 Unabhängigkeit der mathematischen Engines

- Statisch: Alle 71 PAI-Quelldateien importieren nur eigene Module (keine Laufzeitabhängigkeiten, kein Zugriff auf `globalThis.PT`).
  Der Trainer-Code (23 bzw. 22 Dateien) verweist nicht auf PAI; `export.js` (ab 2.2) erwähnt den PAI-Adapter nur im Kommentar.
- Laufzeit: Der PAI-Prozess lädt nie Trainer-Code (Generator als Kindprozess; `globalThis.PT` bleibt undefiniert).
- Vergleich an festen Situationen (je Stand identisch, Trainer `equity.js`/`evaluator.js` seit `main` unverändert):

| Situation | PAI | Trainer | Differenz |
|---|---|---|---|
| E1 Preflop AhKh gegen QsQd | 0,4621 (exakt) | 0,4621 (exakt) | 0,0000 |
| E2 Preflop AsAd gegen KcKh | 0,8126 (exakt) | 0,8126 (exakt) | 0,0000 |
| E3 Preflop 2c2d gegen AhKs | 0,5304 (exakt) | 0,5304 (exakt) | 0,0000 |
| E4 Flop JhTh gegen AcAd auf Qh 9h 2c | 0,5626 (exakt) | 0,5626 (exakt) | 0,0000 |
| E5 Flop 7c8c gegen AhKd auf As 9c 2d | 0,1040 (exakt) | 0,1040 (exakt) | 0,0000 |
| E6 Flop AhKd gegen AcKs auf Qh Jd 2s (Split) | 0,5000 (exakt) | 0,5000 (exakt) | 0,0000 |
| E7 Flop AhQd gegen zufällige Hand auf Ks 7c 2h | 0,5454 (exakt) | 0,5454 (exakt) | 0,0000 |
| E8 Turn 9s8s gegen zufällige Hand auf Ts 7d 2c 5h | 0,3395 (exakt) | 0,3395 (exakt) | 0,0000 |
| E9 River KdQd gegen zufällige Hand auf Jd Tc 4d 3s 2h | 0,2712 (exakt) | 0,2712 (exakt) | 0,0000 |
| E10 Preflop AhKh gegen zufällige Hand | 0,6705 (Monte Carlo) | 0,6697 (Monte Carlo) | +0,0008 |
| E11 Preflop Dreiweg AhAd / KsKc / QhQc | 0,6687 (exakt) | 0,6697 (Monte Carlo) | −0,0011 |

  Exakt gegen exakt: Abweichung 0 (bis auf Gleitkommarundung ≤ 1e-9). Monte Carlo: innerhalb 4 σ.
- Handbewertung: 20.000 zufällige 7-Karten-Hände, Kategorie und Rangfolge (19.999 Paarvergleiche) ohne Abweichung.
- Pot Odds (benötigte Equity über den gewinnbaren Pot, Side-Pot-genau): in allen vergleichbaren Fällen gleich (Rundung des Trainers
  auf 3 Stellen). Im ungeöffneten Pot preflop meldet der Trainer absichtlich keine Pot Odds, PAI schon (22 Fälle je Stand).
- VPIP/PFR je Gegner: unabhängige Zählung beider Systeme identisch.

## 5. Abweichungen

| Nr. | Befund | Bewertung |
|---|---|---|
| A-1 | Trainer-Coach unter Last nicht reproduzierbar: M und S21 (gleicher Engine-Code, gleicher Seed, identische Hände und Zustände in 125/125 Entscheidungen) unterscheiden sich in 6/125 Empfehlungen und 16/125 Equity-Werten (bis 0,293). Ursache: Zeitgrenze der Live-Analyse (`coach.analyze`, `min(L0.ms, 1400)` ms) – die Stichprobenzahl hängt von der Rechenlast ab. PAI ist bei gleicher Eingabe vollständig reproduzierbar (0/125 Abweichungen zwischen den Läufen). | Eigenschaft des Trainers, kein Integrationsfehler. Folgen: Vergleiche Trainer ↔ PAI sind bei Last verrauscht; die Trainer-Prüfung (7) „gleiche Seeds ⇒ gleicher Ereignisstrom“ kann unter Last fehlschlagen, weil der Strom die Coach-Empfehlungen enthält. |
| A-2 | Trainer-Test `tests/pai-integration.mjs` (E23) Prüfung (10) sucht in PAI die alte Zeile `if (json.version !== 2) …`, die seit PAI 0.3.0 nicht mehr existiert ⇒ „Stelle … nicht gefunden“. Das Trainer-Dokument `docs/PAI_INTEGRATION.md` nennt PAI noch „nicht kompatibel“. | Veraltet, Vorschlag `docs/patches/pokertrainer-2.3.0-pai-integrationstest.patch`. Ergebnis des Laufs: 13/15 bestanden; (10) wie erwartet „Stelle … nicht gefunden“, außerdem (7) „gleiche Seeds ⇒ gleicher Ereignisstrom“ unter Last ✘ (A-1). Die übrigen 13 Prüfungen des Trainers (Strom nur Beobachtbares, Kanaltrennung, PAI liest Format 3, 60/60 Hände, VPIP/PFR, Equity ≤ 0,0059, Fehlerbehandlung, Integrität, keine Leckage) bestehen gegen den PAI-Arbeitsstand. Der Testvorschlag selbst wurde nicht ausgeführt (offen). |
| A-3 | Größte Equity-Abweichung zwischen den Modellen (beschreibend): River, Held 7h Kd auf 6d 7d Ts Jh Jc (Two Pair, Board gepaart), Gegner setzt nach Check-Call und Check 300 in 524; PAI 0,95 gegen sein Range-Modell, Trainer-Coach 0,40, gegen eine zufällige Hand 0,73. | Hinweis für Modul G (River-Bet-Ranges nach passiver Linie prüfen); keine Änderung in diesem Arbeitspaket (Strategie-Dateien gesperrt). |
| A-4 | Die Schnittstelle `pai-events-v1` lässt sich nicht unverändert auf 2.2/2.3 anwenden (Versionskennungen in `index.html`, `sw.js`, `tests/load.js`, geänderte Zeile in `app.js`). | Mechanische Konflikte, im Portierungsvorschlag gelöst. |
| A-5 | Pot Odds im ungeöffneten Pot preflop: Trainer `null` (Limp-Preis keine benötigte Equity), PAI berechnet einen Wert. | Definitionsunterschied, dokumentiert. |

## 6. PAI-seitige Anpassungen (dieser Commit)

- `src/data/adapters/pokertrainer-events.js` (neu, Modul A): `fromPokerTrainerEvents`, `convertDecision`, `isPokerTrainerEvents`,
  `fnv1aHex`. Positivlisten für alle gelesenen Ebenen; liest nur `observed.publicView` (+ Doppelangaben zum Abgleich).
- `src/coach/replay.js`: `decisionEventsFromTrainerEvents` – Abgleich jeder Entscheidung mit der eigenen Regel-Engine.
- `src/data/adapters/pokertrainer.js`: `meta.checksum` (ok/abweichend/fehlt), Kopfkommentar zu 2.1–2.3.
- Tests: `tests/unit/v04-integration.test.js` (I1–I7) mit Fixtures `tests/fixtures/pokertrainer-2.3.0-sicherung-v3.json` und
  `tests/fixtures/pokertrainer-2.3.0-ereignisse.json` (erzeugt mit den Trainer-Werkzeugen aus E23, 6 Hände, Seed 22022);
  `tests/compat-pokertrainer.mjs`, `tests/compat/pt-generate.cjs`, `tests/compat/pt-prepost-silence.mjs`.
- `tests/e2e-integration.mjs`: hält Commit/Version/Schnittstelle fest; ohne Schnittstelle „nicht anwendbar“ statt Scheinerfolg
  (vorher hätte z. B. „genau die beobachtbaren Felder“ bei 0 Ereignissen bestanden); `PT_LABEL` für getrennte Ergebnisdateien.
- Keine Änderung an Strategie, Engine-Konfiguration, ML, Modellen, Oberfläche (`app/main.js`). Eine Importmöglichkeit des
  Ereignisstroms in der Oberfläche fehlt deshalb noch (Vorschlag unten).

## 7. Vorschläge für den PokerTrainer (nur Patch-Dateien, nicht angewandt)

1. `docs/patches/pokertrainer-2.3.0-pai-schnittstelle.patch` – Portierung von `pai-events-v1` auf 2.3.0 (gilt sauber auf `3cb136d`;
   danach `node tools/build.js`). Gegenüber `pai-schnittstelle-2.1` zusätzlich: **keine Ereignisse während des Vorher-Nachher-Tests**
   (`S.testSaved`), weil der Trainer dort bewusst ohne Tipps misst und eine offene PAI-Seite sonst Empfehlungen zeigen würde.
   Versionsnummer unverändert, Eintrag unter „Unveröffentlicht“ (L-40).
2. `docs/patches/pokertrainer-2.3.0-pai-integrationstest.patch` – Prüfung (10) erkennt die bereits umgesetzte Änderung in PAI;
   `docs/PAI_INTEGRATION.md` und `docs/PAI_AENDERUNGSAUFTRAG.md` auf den Stand PAI 0.3.0/0.4.0.
3. Ohne Patch: Reproduzierbarkeitsprüfungen des Coaches ohne Zeitgrenze rechnen (nur Budget), oder Ergebnis mit Last kennzeichnen (A-1).

## 8. Risiken

| Nr. | Risiko | Folge | Gegenmaßnahme |
|---|---|---|---|
| R-1 | 2.2/2.3 werden ohne Schnittstelle veröffentlicht | Echtzeit-Coach funktioniert mit dem veröffentlichten Trainer nicht; PAI-Oberfläche verweist auf die Einstellung „PAI-Schnittstelle“, die dort fehlt | Portierungsvorschlag übernehmen oder Hinweis in PAI anpassen (Oberfläche gesperrt, durch Hauptagent/Nutzer) |
| R-2 | Schnittstelle unverändert in 2.3 übernommen | PAI-Empfehlungen während des Vorher-Nachher-Tests verfälschen dessen Messung | Unterdrückung über `S.testSaved` (Vorschlag 1), Test `pt-prepost-silence.mjs` |
| R-3 | Neue Felder im Ereignisstrom (Schema 1 ohne Versionssprung) | PAI lehnt betroffene Entscheidungen ab (Positivliste) | gewollt (nichts raten); bei Formatänderung Schema-Version erhöhen und Adapter erweitern |
| R-4 | Trainer-Coach-Ergebnisse lastabhängig (A-1) | Vergleiche und Trainer-Reproduzierbarkeitstests unter Last instabil | Messungen ohne parallele Läufe, Zeitgrenze in Tests ausschalten |
| R-5 | `handRecord` des Stroms versehentlich ins Gedächtnis | Doppelzählung, Zeitfolge falsch (ts = 0) | Adapter gibt `handRecord` nicht zurück; Gedächtnis nur über Sicherung/Live |
| R-6 | Prüfsumme der Sicherung abweichend | Datei verändert | PAI meldet `meta.checksum`, prüft jede Hand selbst; Oberfläche zeigt die Meldung noch nicht an |

## 9. Abschlussprüfungen PAI (nach allen Änderungen)

- `npm test`: 209 Tests, 208 bestanden, 1 fehlgeschlagen: **H2** (`tests/unit/bridge.test.js`, „legal und innerhalb von 2 s“) –
  die Legalitätsprüfungen aller Ereignisse liefen durch, überschritten wurde nur die Zeitgrenze von 2 s je Empfehlung (Testdauer
  378 s, Lastmittel 11–14 auf 2 Kernen, `nice 15`). **Unter Last**, nicht als Leistungsbefund zu werten (L-45); Test unverändert.
  Neue Tests I1–I7 bestanden.
- `node tools/deps.js`: keine Zyklen zwischen Modulen.
- `PT_DIR=<pai-schnittstelle-2.1> npm run test:integration`: 15/15.

## 10. Offen (nicht ausgeführt oder nicht nachgewiesen)

- Trainer-Suiten auf S21, M, E22, E23 selbst: nicht ausgeführt (nicht Gegenstand; Stände unverändert).
- Trainer-Test `tests/pai-integration.mjs` auf E22: nicht ausgeführt (E23 enthält dessen Prüfungen 1–6); mit Testvorschlag (E23 + Patch 2): nicht ausgeführt.
- Echtzeit-Test für E22 und E23 mit Schnittstelle: nicht möglich (fehlt); für E23 nur über den Portierungsvorschlag.
- Barrierefreiheit (`tests/e2e.js --nur=a11y`) des Portierungsvorschlags: nicht ausgeführt.
- Import des Ereignisstroms in der PAI-Oberfläche: nicht vorhanden (Oberfläche in diesem Arbeitspaket gesperrt).
- Zeitgrenzen ohne Last: nicht gemessen.

## 11. Nötige Nutzerhandlungen

1. Entscheiden, ob die Schnittstelle in 2.3.0 übernommen wird (Patch prüfen, im Trainer-Projekt anwenden, Tests dort, Freigabe).
2. Entscheiden, ob der Testvorschlag für `tests/pai-integration.mjs` übernommen wird.
3. Entwurfs-PR #1 (`pai-schnittstelle-2.1`) ist durch 2.2/2.3 überholt; schließen oder auf 2.3 neu aufsetzen (nach 1).
