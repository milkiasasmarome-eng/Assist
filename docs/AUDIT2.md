# Zweite unabhängige Prüfung: PAI 0.1.0 (Commit 1b0c4da)

Geprüft: eingefrorener Stand `/home/claude/audit-0.1.0` (git worktree, Commit `1b0c4da49b4e2de9fe99daa5348eb7fd49e35f79`, Worktree nach der Prüfung unverändert, `git status --porcelain` leer). SHA-256 aller geprüften Quell- und Testdateien: `repro/SHA256SUMS_audit-0.1.0.txt`. Den Code habe ich nicht geschrieben.

Reproduktionen: `repro/s*.mjs`, `repro/s*.py`, `repro/s24_gitignore.sh`; die an den eingefrorenen Pfad angepassten Skripte der ersten Prüfung liegen in `repro/prev/`. Aufruf jeweils `node --no-warnings repro/<skript>.mjs` bzw. `python3 -I repro/<skript>.py`. Alle Ausgaben unten stammen aus tatsächlichen Läufen auf diesem Rechner (Node 22.23.5, scipy 1.18.1, eval7, phevaluator).

Nicht ausgeführt (Auftrag): `tests/long.js`, `tests/reference/cross_check.py`. Einzelne Langläufer-Abschnitte (E3, E6) habe ich über `repro/s5_rerun_long.mjs` direkt aus `tests/long-data.js` aufgerufen; das schreibt keine Ergebnisdatei.

## Zusammenfassung

| Schweregrad | Anzahl | Befunde |
|---|---|---|
| kritisch | 0 | – |
| hoch | 1 | P2-H1 |
| mittel | 4 | P2-M1 bis P2-M4 |
| niedrig | 14 | P2-N1 bis P2-N14 |

Die drei wichtigsten:

1. **P2-H1**: Zwei gleichzeitige `ingest()`-Aufrufe oder zwei Instanzen auf derselben Datenbank verlieren still die Hälfte der Beobachtungen in Profilen und Population. Der Fehler bleibt dauerhaft, nichts heilt ihn.
2. **P2-M2** (Rest von K-1): Die Holdout-Fenster für „im Kontext“ und „außerhalb“ sind gleich groß, aber zeitlich nicht ausgerichtet. Ändert der Spieler sein Verhalten insgesamt, wird eine falsche Kontext-Hypothese in 7 bis 22 % der Fälle als „gestützt“ angezeigt (Soll ≤ 2,5 %).
3. **P2-M1** (Rest von H-1): Bei einem Showdown mit verdeckten Karten prüft `validateHand` nur Einzelgrenzen je Spieler. Unmögliche Aufteilungen (300/700 in einem einzigen Pot) und nicht zerlegbare Side-Pot-Auszahlungen werden angenommen.

Von den 20 Befunden der ersten Prüfung sind 14 vollständig behoben. Bei K-1, H-1, M-2, M-4, M-7 und N-5 bleibt ein Rest (siehe Abschnitt 3). Bei M-1 war die Reproduktion der ersten Prüfung selbst ungültig, der Regelfehler war trotzdem echt und ist jetzt behoben (Abschnitt 4).

---

## 1. Testlauf

| Prüfung | Ergebnis |
|---|---|
| `node --no-warnings --test tests/unit/*.test.js` | 57/57 bestanden, 8,9 s |
| E6 erneut gerechnet (`s5_rerun_long.mjs E6`) | identisch mit `tests/results/long.json`: gestützt 7/400 = 1,75 % [0,85 %; 3,57 %] |
| E3 erneut gerechnet (`s5_rerun_long.mjs E3`) | identisch mit `long.json`: 19/20 erkannt, 1/200 Fehlalarme [0,09 %; 2,78 %] (`sim/stat155: wtsd (2LLR 22.03 > 21.47, Δ 0.148)`) |

Die Ergebnisdatei passt also zum eingefrorenen Code, obwohl ihr Zeitstempel (21:28 bis 21:35) vor dem Commit (22:38) liegt.

---

## 2. Befunde

### P2-H1 (hoch): Verlorene Aktualisierungen bei gleichzeitigem oder mehrfachem Zugriff auf das Gedächtnis

- **Datei:Zeile**: `src/memory/memory.js:68` (`pop = structuredClone(this.population)` zu Beginn), `:90–96` (Profil aus dem prozesseigenen Cache), `:105–117` (alles wird am Ende überschrieben, Cache und Population ersetzt). Es gibt weder Sperre noch Warteschlange noch Versionsprüfung. `docs/DATENBANKSCHEMA.md:33` sagt „Schreibvorgänge in Transaktionen“, das gilt aber nur je Backend-Aufruf.
- **Beschreibung**: `ingest` liest Population und Profile, wartet zwischendurch (`await` bei `hasHand`, `getProfile`, `sha256`) und schreibt am Ende ganze Profile und die ganze Population zurück. Zwei überlappende Aufrufe überschreiben sich gegenseitig. Dasselbe passiert ohne echte Gleichzeitigkeit bei zwei `OpponentMemory`-Instanzen auf einer Datei, also zwei Prozessen oder zwei Browser-Tabs mit IndexedDB. Die Rohdaten bleiben vollständig, Profile und Population sind dauerhaft falsch. `verify()` erkennt das, ein späterer `ingest` heilt aber nichts, weil weder `needsRebuild` noch `dirty` gesetzt ist. Das betrifft die Kernfunktion „permanentes Gegnergedächtnis“ und den geplanten laufenden Ereignisstrom.
- **Reproduktion** (`repro/s8_concurrent.mjs`, `Promise.all([m.ingest(A), m.ingest(B)])` mit je 200 disjunkten Händen):
  ```
  memory: added 200+200, gespeicherte Hände 400, Profil sim/c0 hands 200 (richtig 400), Population vpip n 1178, verify.ok false, Abweichungen ["sim/c0","sim/c1","sim/c2","sim/c3","sim/c4","sim/c5"] populationMismatch true
    nach weiterem ingest([]): verify.ok false
  sqlite: added 200+200, gespeicherte Hände 400, Profil sim/c0 hands 200 (richtig 400), Population vpip n 1179, verify.ok false, Abweichungen ["sim/c0","sim/c1","sim/c2","sim/c3","sim/c4","sim/c5"] populationMismatch true
    nach weiterem ingest([]): verify.ok false
  ```
  `repro/s8b_two_instances.mjs`, zwei Instanzen auf einer SQLite-Datei, Importe nacheinander:
  ```
  Hände 300, Profil sim/t0 hands 200 (richtig 300), verify.ok false, Profilabweichungen 6, populationMismatch true
  ```
- **Vorschlag**: Innerhalb einer Instanz alle schreibenden Methoden (`ingest`, `rebuild`, `rebuildPlayer`, `deletePlayer`, `importBackup`) über eine interne Promise-Warteschlange serialisieren. Für mehrere Instanzen Profile und Population nicht aus dem Cache fortschreiben, sondern innerhalb einer Backend-Transaktion lesen und schreiben (SQLite `BEGIN IMMEDIATE`, IndexedDB eine `readwrite`-Transaktion über `hands`, `profiles` und `meta`). Alternativ eine Versionsnummer in `meta` führen und bei einem Konflikt neu berechnen. Im Browser zusätzlich die Web Locks API nutzen.
- **Regressionstest**: (a) `Promise.all` mit zwei Importen, danach `verify().ok === true`. (b) Zwei Instanzen auf derselben SQLite-Datei importieren abwechselnd, danach muss eine dritte Instanz `verify().ok === true` melden.

### P2-M1 (mittel): Auszahlungsprüfung bei Showdown mit verdeckten Karten nur über Einzelgrenzen (Rest von H-1)

- **Datei:Zeile**: `src/data/hand.js:119–128`. Je Spieler wird nur `own ≤ c ≤ own + Summe der berechtigten Pots` geprüft. Bei Rake prüft `:138–144` nur, dass Nicht-Gewinner nichts erhalten. Der Kommentar in `:110–111` und `docs/LERNPROTOKOLL.md` (L-14) sprechen von „Pot-Zerlegung“.
- **Beschreibung**: Nicht geprüft wird, (1) ob sich die Auszahlung überhaupt auf die Pots aufteilen lässt (bei geschachtelten Berechtigungen gilt eine kumulative Flussbedingung je Stufe), und (2) ob jeder Pot an eine Gewinnermenge mit gleichen Anteilen geht (Split nur bei Gleichstand, ungerader Chip nach Regel). Betroffen sind importierte Hände mit verdeckten Karten oder mit Rake. Folgefehler entstehen bei W$SD, `net` und `shown.net`. Kriterium A4 ist berührt („beschädigte Dateien werden … abgelehnt“).
- **Reproduktion** (`repro/s7_payout.mjs`):
  ```
  (a) Original: {"0":1000,"1":0} true
  (a) Manipuliert 300/700 (keine mögliche Gewinnerverteilung eines einzigen Pots): {"ok":true,"errors":[]}
      Folge: Kennzahlen {"test/p0":{"wsd":[1,1],"net":-200},"test/p1":{"wsd":[1,1],"net":200}}
  (b) Original: {"0":900,"1":0,"2":0,"3":0} true Pot 900
  (b) Manipuliert D 400 (ganzer Hauptpot) + C 500 (Haupt- und 1. Nebenpot zusammen nur 700): {"ok":true,"errors":[]}
      Zerlegung unmöglich: C + D = 900 > Hauptpot 400 + Nebenpot 300 = 700; der zweite Nebenpot (200) ginge an niemanden Berechtigten.
  ```
- **Vorschlag**: Prüfen, ob es eine Rangfolge der lebenden Spieler mit Gleichständen gibt, für die `st.settle(scores)` genau die gemeldete Auszahlung liefert. Bei höchstens 9 Spielern geht das als Suche über die Gewinnermengen je Pot, vom kleinsten Berechtigtenkreis abwärts. Mindestens sollten die Flussbedingung je Stufe und gleiche Anteile je Pot (±1 Chip) geprüft werden. Bei Rake die Toleranz je Pot.
- **Regressionstest**: Beide Manipulationen aus `s7_payout.mjs` müssen abgelehnt werden. Zusätzlich muss ein echter Split mit ungeradem Chip und verdeckten Karten weiter angenommen werden.

### P2-M2 (mittel): Hypothesen, Holdout-Fenster zeitlich nicht ausgerichtet; unter Drift falsche „gestützt“ (Rest von K-1, Teil „Drift“)

- **Datei:Zeile**: `src/patterns/hypotheses.js:115–137`. Entschieden wird über die ersten `n` Holdout-Fälle im Kontext (`:118`) und die ersten `n` außerhalb (`:128`), unabhängig davon, welche Zeiträume beide Fenster abdecken.
- **Beschreibung**: Kontexte sind meist seltener als ihr Komplement. Das Fenster „im Kontext“ reicht deshalb zeitlich weiter als das Fenster „außerhalb“. Ändert der Spieler nach `createdAt` sein Verhalten insgesamt, misst der Vergleich die Zeit und nicht den Kontext. Genau dieses Szenario hatte K-1 Punkt 2 beschrieben. E6 kann es nicht aufdecken, weil dort BTN und SB jede zweite Hand abwechseln (gleiche Häufigkeit, keine Drift). Bei leichter Drift bleibt die Fehlerrate nominal. Bei deutlicher Drift wird der Status zum Entscheidungszeitpunkt häufig „gestützt“ und erst später „verändert“. Die Entscheidung selbst (`decision.status`) bleibt danach dauerhaft „gestützt“.
- **Reproduktion** (`repro/s6b_hyp_drift_seq.mjs`, Original-`evaluateHypothesis`, 400 Läufe je Szenario). Nullmodell: BTN und SB raisen zu jedem Zeitpunkt gleich oft; BTN-Fälle in jeder vierten Hand, SB-Fälle in den übrigen; Hypothese „BTN raist häufiger“ vorab festgelegt; Auswertung nach jeder Sitzung zu 25 Händen.
  ```
  ohne Drift (Kontrolle):
    decision.status "gestützt" 5/400 = 1.3 % [0.5; 2.9]
    angezeigt direkt nach der Entscheidung "gestützt" 5/400 = 1.3 % [0.5; 2.9]
    angezeigt jemals "gestützt" 5/400 = 1.3 % [0.5; 2.9]
  sanfte Drift 0,20→0,35 über 200 Holdout-Hände:
    decision.status "gestützt" 9/400 = 2.3 % [1.2; 4.2]
    ...
  lineare Drift 0,15→0,45 über 120 Holdout-Hände:
    decision.status "gestützt" 32/400 = 8.0 % [5.7; 11.1]
    angezeigt direkt nach der Entscheidung "gestützt" 28/400 = 7.0 % [4.9; 9.9]
    angezeigt jemals "gestützt" 29/400 = 7.2 % [5.1; 10.2]
  Sprung 0,15→0,45 bei Holdout-Hand 40:
    decision.status "gestützt" 123/400 = 30.8 % [26.4; 35.4]
    angezeigt direkt nach der Entscheidung "gestützt" 87/400 = 21.8 % [18.0; 26.1]
    angezeigt jemals "gestützt" 97/400 = 24.3 % [20.3; 28.7]
  ```
- **Vorschlag**: Beide Gruppen über dasselbe Zeitfenster vergleichen. Der Entscheidungszeitpunkt T ist der erste Zeitpunkt, an dem beide Gruppen mindestens `n` Fälle haben. Verwendet werden alle Fälle beider Gruppen in (createdAt, T]. Alternativ ein nach Zeitblöcken geschichteter exakter Test (Cochran-Mantel-Haenszel). Achtung: Bei ungleichen Gruppengrößen ist der halbe zweiseitige Fisher-Wert (`:132–134`) nicht mehr gültig (siehe Abschnitt 4, `s16`). Dann den exakten einseitigen hypergeometrischen Rand verwenden.
- **Regressionstest**: E6 um die drei Driftszenarien aus `s6b` mit ungleich häufigem Kontext erweitern. Kriterium wie E6: „gestützt“ mit oberer 95-%-Grenze ≤ 5 %.

### P2-M3 (mittel): Wiederherstellung der Sicherung vor Migration ist quadratisch (Rest von M-7)

- **Datei:Zeile**: `src/memory/memory.js:308` ruft für jede Hand `x_hash(entries, hand.id)` auf. `:348` durchsucht dabei linear alle Einträge und führt für jeden `JSON.parse(x.json)` aus.
- **Beschreibung**: Bei N Händen sind das etwa N²/2 JSON-Parsevorgänge. Die Rohsicherung ist laut `_migrate` der vorgeschriebene Rückweg vor jeder Migration. Bei der getesteten Größe (D11: 100.000 Hände) ist sie praktisch nicht wiederherstellbar.
- **Reproduktion** (`repro/s11_raw_restore_perf.mjs`, Speicher-Backend):
  ```
  N=1000: Rohsicherung 1.72 s, normale Sicherung 0.31 s
  N=2000: Rohsicherung 6.45 s, normale Sicherung 0.65 s
  N=4000: Rohsicherung 25.29 s, normale Sicherung 1.25 s
  N=8000: Rohsicherung 98.58 s, normale Sicherung 2.54 s
  ```
  Jede Verdopplung vervierfacht die Zeit. Hochgerechnet auf 100.000 Hände: 98,6 s · (100.000/8.000)² ≈ 15.400 s, also etwa 4,3 h.
- **Vorschlag**: Einmal `const hashById = new Map(prepared.map(...))` aufbauen, dann ist der Aufwand linear.
- **Regressionstest**: Rohsicherung mit 20.000 Händen höchstens 5-mal so langsam wie die normale Sicherung, oder: die Laufzeit wächst zwischen 4.000 und 8.000 Händen höchstens um den Faktor 2,5.

### P2-M4 (mittel): Schreibfehler in `rebuildPlayer` hinterlässt dauerhaft veraltete Profile (Rest von M-4)

- **Datei:Zeile**: `src/memory/memory.js:119`. Die Schleife `rebuildPlayer` für Hände, die außer der Reihe geliefert wurden, liegt außerhalb des `try` in `:106–115`, deshalb wird `this.dirty` nicht gesetzt. `needsRebuild` steht dann bereits auf `false` (`:111`).
- **Beschreibung**: Kommt eine ältere Hand nach neueren und scheitert die anschließende Neuberechnung, sind die Hände gespeichert, das Profil enthält sie aber nicht. Weder der nächste `ingest` noch ein Neustart heilt den Zustand. Ein erneuter Import zählt nur als Dublette. Es ist dieselbe Fehlerklasse wie M-4, nur über den zweiten Schreibpfad.
- **Reproduktion** (`repro/s9_rebuildplayer_fail.mjs`, `putProfiles` scheitert beim zweiten Aufruf):
  ```
  ingest wirft: Schreibfehler in rebuildPlayer | dirty = undefined | needsRebuild = false
  nach weiterem ingest: Hände gespeichert 51, sim/r0 hands im Profil 50 (richtig 51), verify.ok false ["sim/r0","sim/r1","sim/r2"]
  nach Neustart: sim/r0 hands 50, verify.ok false
  erneuter Import der älteren Hand: {"added":0,"duplicates":1} | verify.ok false
  ```
- **Vorschlag**: `needsRebuild` erst nach der `rebuildPlayer`-Schleife auf `false` setzen und bei einem Fehler dort `this.dirty = true` setzen. Oder die betroffenen Spieler schon vor dem Schreiben im Speicher neu berechnen und im selben Block schreiben.
- **Regressionstest**: Wie „Prüfbefund M-4“, aber mit einer Hand außer der Reihe und einem Fehler im zweiten `putProfiles`-Aufruf. Danach muss `verify().ok === true` gelten, nach dem nächsten `ingest` und nach einem Neustart.

### P2-N1 (niedrig): Monte Carlo ist mit gleichem Seed nicht reproduzierbar, sobald die Zeitgrenze greift

- **Datei:Zeile**: `src/math/equity.js:286–289` (Abbruch bei `now() - t0 > maxMs`, Standard 1.500 ms), `:304`.
- **Beschreibung**: Ob und wann die Zeitgrenze greift, hängt von Rechner und Last ab. Mit gleichem Seed entstehen dann unterschiedliche Durchgangszahlen und Ergebnisse. Der Unit-Test „reproduzierbar mit Seed“ arbeitet mit festem Umfang und erfasst das nicht. Für die Benchmark-Schnittstelle (wissenschaftlich nachvollziehbarer Vergleich) ist das relevant, denn `pai.benchmark/1` speichert weder Seed noch `samples` noch `stoppedBy`.
- **Reproduktion** (`repro/s3_mc_stop.mjs`, Teil b; Ausgabe `samples/stoppedBy/equity/ms`):
  ```
  9 Spieler, gleicher Seed 7, Standardoptionen: 135168/time/0.25478/1515ms  136192/time/0.25489/1509ms  136192/time/0.25489/1505ms  128000/time/0.25462/1506ms  133120/time/0.25484/1504ms
  HU, gleicher Seed 7, maxMs 3: 8192/time/0.33942  9216/time/0.33713  9216/time/0.33713  8192/time/0.33942  9216/time/0.33713
  ```
- **Vorschlag**: Einen deterministischen Modus anbieten (ohne Zeitgrenze, oder die Zeitgrenze in Durchgänge umrechnen). Seed, `samples` und `stoppedBy` in den Benchmark-Datensatz aufnehmen.
- **Regressionstest**: Zwei Aufrufe mit gleichem Seed und `deterministic: true` sind bitgleich, auch wenn `maxMs` sehr klein ist.

### P2-N2 (niedrig): Die adaptive Stoppregel verzerrt das MC-Ergebnis leicht; die Standard-Stoppregel ist nicht getestet

- **Datei:Zeile**: `src/math/equity.js:286–289`. Gestoppt wird, sobald die geschätzte Halbbreite ≤ `precision` ist. Die Schätzung hängt von der Varianz und damit vom Mittelwert ab. Der Unit-Test C6 (`tests/unit/math.test.js:137–147`) prüft nur festen Umfang (`precision: 0`, `minSims = maxSims`).
- **Beschreibung**: Läufe mit extremerem Zwischenwert stoppen früher, Läufe näher an 0,5 rechnen weiter und werden zur Mitte gezogen. Das ergibt eine kleine systematische Verzerrung nach außen. Theoretisch, für das Beispiel: Stopp bei 3.072 Durchgängen genau dann, wenn p̂(1−p̂) ≤ (0,012/1,96)²·3.072, also p̂ ≳ 0,867. Daraus folgt eine Verzerrung von etwa 2 bis 3·10⁻⁴. Das sind rund 2 % der angegebenen Halbbreite; die Überdeckung bleibt bei 95 %. Die Aussage „Unverzerrtheit des Monte Carlo“ in `docs/QUALITAET.md:31` gilt nur bei festem Umfang.
- **Reproduktion** (`repro/s3_mc_stop.mjs`, Teil a; AhAd gegen 7c2s, 3.000 Läufe, `precision 0.012`; zweiter Lauf mit Seeds ab 50.000):
  ```
  exakt AhAd vs 7c2s: 0.874224
  adaptiv: Mittel 0.874525 Abw. 3.00e-4 (z = 2.89), mittlere Durchgänge 3154, Überdeckung 95-%-Intervall 95.0 %
  fest 3072: Mittel 0.874299 Abw. 7.43e-5 (z = 0.68)
  Verteilung der Stoppzeitpunkte: {"3072":2759,"4096":241}
  --- zweiter Lauf ---
  adaptiv: Mittel 0.874481 Abw. 2.56e-4 (z = 2.51), mittlere Durchgänge 3160, Überdeckung 95-%-Intervall 95.2 %
  fest 3072: Mittel 0.874272 Abw. 4.80e-5 (z = 0.43)
  ```
- **Vorschlag**: Den Umfang aus einem Pilotlauf bestimmen und danach mit frischen Zufallszahlen in festem Umfang rechnen, oder die Verzerrung dokumentieren. C6 um einen Lauf mit der Standard-Stoppregel ergänzen.
- **Regressionstest**: ≥ 5.000 Läufe mit `precision > 0`; |Mittel − exakt| < 3 SE und Überdeckung 93 bis 97 %.

### P2-N3 (niedrig): Weitere Raise-Kennzahlen zählen Gelegenheiten ohne Raise-Recht (Rest von M-2)

- **Datei:Zeile**: `src/memory/extract.js:111–115` (`rfi`, `ats`) und `:117–122` (`limpRaise`) ohne `L.canRaise`. Die erste Prüfung hatte `limpRaise` ausdrücklich genannt.
- **Reproduktion** (`repro/s12_extract_canraise.mjs`):
  ```
  (1) limpRaise: {"valid":true,"legal":["1:fold canRaise=true","2:fold canRaise=true","3:fold canRaise=false"],"st":{"btn":{},"sb":{},"bb":{},"utg":{"limpRaise":[0,1],"limpFold":[1,1],"limpCall":[0,1]}}}
  (2) rfi/openLimp (UTG mit 80 Chips, BB 100): {"valid":true,"legal":["3:call canRaise=false","0:fold canRaise=true","1:fold canRaise=true"],"st":{"btn":{"pfr":[0,1]},"sb":{"pfr":[0,1]},"bb":{},"utg":{"rfi":[0,1],"openLimp":[1,1],"pfr":[0,1]}}}
  ```
- **Vorschlag**: Die Gelegenheiten für `rfi`, `ats` und `limpRaise` nur bei `L.canRaise` zählen. Bei `limpCall` und `limpFold` entscheiden, ob die drei Kennzahlen weiter eine gemeinsame Gelegenheit teilen sollen, und das in `STAT_DEFS` dokumentieren.
- **Regressionstest**: Beide Hände aus `s12` ergeben `limpRaise`, `rfi` und `ats` als `undefined`.

### P2-N4 (niedrig): `deletePlayer` ist nicht fehler- und absturzsicher; das Profil mit Klarnamen bleibt stehen

- **Datei:Zeile**: `src/memory/memory.js:243–262`. Erst werden die Hände ersetzt (`:247–255`), dann wird das Profil gelöscht (`:257`). Es gibt kein `needsRebuild` und keinen gespeicherten Löschauftrag.
- **Beschreibung**: Scheitert der Ablauf nach dem Ersetzen, sind die Hände pseudonymisiert, das Profil mit Namen und allen Kennzahlen bleibt aber bestehen. Nach einem Neustart fällt das nicht auf; nur `verify()` meldet es. Ein erneuter Aufruf von `deletePlayer` würde den Zustand beheben.
- **Reproduktion** (`repro/s10_delete_fail.mjs`):
  ```
  deletePlayer wirft: Schreibfehler beim Löschen
  nach Neustart: Profil sim/q1 vorhanden true, Namen {"Klarname1":50}, hands 50, handIdsOf 0, needsRebuild false
  players(): ["sim/q0","sim/q1","sim/q2"]
  verify.ok false profileMismatches ["sim/q1"]
  nach weiterem ingest: Profil sim/q1 vorhanden true
  ```
- **Vorschlag**: Zuerst Profil und Hypothesen löschen und einen Löschauftrag (`meta.pendingDelete`) speichern. Danach die Hände ersetzen. `open()` schließt offene Aufträge ab.
- **Regressionstest**: Fehler in `deleteProfile` beziehungsweise in `replaceHand` beim n-ten Aufruf; nach einem Neustart gibt es kein Profil und keinen Namen des Spielers mehr.

### P2-N5 (niedrig): Rohformat in `importBackup` umgeht `validateHand`, auch bei aktueller Speicherversion

- **Datei:Zeile**: `src/memory/memory.js:299–302`. Geprüft wird nur, wenn `!x.json`.
- **Beschreibung**: Ein Eintrag `{id, ts, hash, json}` wird ungeprüft geschrieben. Wer die Sicherung bewusst verändert und die Prüfsummen neu berechnet (nach E8 kein Schutzziel), umgeht die Handprüfung, indem er nur das Eintragsformat wechselt. Die Profile übernehmen dann ungültige Daten.
- **Reproduktion** (`repro/s15_raw_restore_novalidate.mjs`):
  ```
  importBackup (Rohformat): {"hands":1,"reopenRequired":false}
  Profil test/p0 net: 150 | verify: [{"id":"test:t1712721509","error":"Auszahlung an Platz 0 widerspricht dem Verlauf (erwartet 0)"}]
  gleiche Hand im Normalformat: Hand test:t1712721509 ungültig: Auszahlung an Platz 0 widerspricht dem Verlauf (erwartet 0)
  ```
- **Vorschlag**: Ist `payload.storeVersion === SCHEMA.store`, auch Rohhände mit `validateHand` prüfen. Andernfalls nach der Migration in `open()` prüfen und ungültige Hände melden.
- **Regressionstest**: Die Rohsicherung aus `s15` wird abgelehnt.

### P2-N6 (niedrig): Fehlgeschlagene Wiederherstellung löscht `storeVersion`; danach folgt eine Scheinmigration

- **Datei:Zeile**: `src/memory/memory.js:323` (`this.b.clear()`); `clear()` leert auch `meta` (`backends/sqlite.js:82`, `backends/memory.js:6`).
- **Reproduktion** (`repro/s18_clear_meta.mjs`, beschädigte Rohhand, Fehler erst in `rebuild()`):
  ```
  storeVersion vorher: 1
  importBackup wirft: 2 bis 9 Spieler erwartet
  storeVersion nach Fehlschlag: undefined | Hände: 0
  erneutes Öffnen: onBeforeMigration 1 x; Migrationseinträge im Log: [{"ts":1795735880155,"kind":"migration","to":1}]
  ```
  Die Fehlermeldung („2 bis 9 Spieler erwartet“) nennt außerdem die betroffene Hand nicht.
- **Vorschlag**: Nach `clear()` wieder `setMeta('storeVersion', SCHEMA.store)` setzen und die Hand-ID in die Fehlermeldung aufnehmen.
- **Regressionstest**: Nach fehlgeschlagener Wiederherstellung gilt `storeVersion === SCHEMA.store`, und beim nächsten `open()` wird `onBeforeMigration` nicht aufgerufen.

### P2-N7 (niedrig): Import-Metadaten sind weder durch die Prüfsumme noch durch `verify()` geschützt

- **Datei:Zeile**: `src/memory/memory.js:342–345` (`contentHash` ohne `source.file`, `importedAt`, `app`), `:205` (der Vergleich `canonical(h) !== r.json` prüft nur das Format, nicht den Inhalt).
- **Reproduktion** (`repro/s14_verify_meta.mjs`):
  ```
  Rohdaten manipuliert (source.file/importedAt/app): true | verify.ok true
  ```
- **Vorschlag**: Neben dem Inhalts-Hash, der für die Dublettenerkennung gebraucht wird, eine zweite Prüfsumme über den vollständigen gespeicherten Datensatz führen.
- **Regressionstest**: Wird `source.file` einer gespeicherten Hand geändert, meldet `verify()` einen `hashErrors`-Eintrag.

### P2-N8 (niedrig): `erfc` und `betaQuantile` sind in den Randbereichen ungenau (Rest von N-5)

- **Datei:Zeile**: `src/math/statistics.js:89–92` (`erfc = 1 − P(½, x²)`, dieselbe Auslöschung, die für `normalCdf` behoben wurde), `:51–61` (`betaQuantile`, Bisektion mit absolutem Abbruch `1e-15`).
- **Beschreibung**: Im Produktionscode wird `erfc` nicht verwendet. `betaQuantile` erzeugt die `credible95` im Profil; bei a = 0,1 und b = 9,9 (Prior 0,01, Stärke 10, n = 0) liefert es 4,4e-16 statt 6,1e-18. Der absolute Fehler ist für die Anzeige bedeutungslos. C9b prüft beide Funktionen nicht.
- **Reproduktion** (`node repro/s1_stats.mjs > /tmp/s1.json && python3 -I repro/s1_stats.py /tmp/s1.json`):
  ```
  erfc(5,): JS 1.5374368445009168e-12 scipy 1.5374597944280347e-12 rel 1.49e-05
  erfc(6,): JS 0 scipy 2.1519736712498913e-17 rel 1.00e+00
  erfc(7,): JS 0 scipy 4.183825607779414e-23 rel 1.00e+00
  betaQuantile(0.5, 0.001, 1): JS 4.440892098500626e-16 scipy 9.332636185032827e-302 rel 4.76e+285
  betaQuantile(1e-10, 1, 1): JS 9.999956418482725e-11 scipy 1e-10 rel 4.36e-06
  betaQuantile(0.025, 0.1, 9.9): JS 4.440892098500626e-16 scipy 6.125969082943638e-18 rel 7.15e+01
  größter relativer Fehler je Funktion: {'erfc': '1.0e+00', 'normalCdf': '1.1e-13', 'normalQuantile': '1.0e-09', 'betaQuantile': '4.8e+285', 'betaInc': '6.1e-10', 'binomialLower': '8.6e-12', 'binomialUpper': '6.8e-13', 'lnGamma': '4.2e-14', 'gammaP': '3.6e-15', 'gammaQ': '3.6e-15'}
  ```
- **Vorschlag**: `erfc(x ≥ 0) = gammaQ(½, x²)`. `betaQuantile` mit relativem Abbruch rechnen (Bisektion auf der Log-Skala oder Newton auf `betaInc`).
- **Regressionstest**: C9b um `erfc(5…10)` und `betaQuantile` mit p ≤ 1e-6 beziehungsweise a ≤ 0,1 ergänzen, Kriterium relativer Fehler ≤ 1e-7.

### P2-N9 (niedrig): Monte Carlo bricht bei gültigen, stark überlappenden Ranges ab

- **Datei:Zeile**: `src/math/equity.js:261` (Abbruch, sobald mehr als 50-mal so viele Ziehungen verworfen wie angenommen wurden).
- **Reproduktion** (`repro/s21_mc_reject.mjs`):
  ```
  AK vs AK vs AK vs AK → Fehler: Ranges schließen sich (fast) gegenseitig aus
  AK vs AK vs AK → monte-carlo 0.3336/0.3339/0.3325 zurückgewiesen 125839 Durchgänge 20480
  Anteil gültiger Zuordnungen 4×AK: 0.88 %
  ```
  Es gibt 576 gültige Zuordnungen; das Problem ist lösbar.
- **Vorschlag**: Bei hoher Verwerfungsrate die zulässigen Zuordnungen aufzählen, wenn es wenige sind, und daraus gewichtet ziehen. Sonst sequenziell mit Importance-Gewichten ziehen. Die Fehlermeldung von der tatsächlichen Unlösbarkeit trennen.
- **Regressionstest**: `equity({players: ['AK','AK','AK','AK']})` liefert ein Ergebnis mit Summe 1.

### P2-N10 (niedrig): `handFeatures` zählt reine Board-Straßen als Draw des Spielers

- **Datei:Zeile**: `src/math/board.js:83–94`. Der Kommentar in `:90` („Draws nur zählen, wenn eine Hole Card beteiligt ist“) wird nur für den Flush umgesetzt. Die Funktion wird von den Simulator-Bots verwendet (`src/sim/players.js:120`), nicht von der Analyse.
- **Reproduktion** (`repro/s23_handfeatures.mjs`):
  ```
  AhKd 5c6d7h8s {"category":0,"straightDraw":"open-ended","outs":{"flush":0,"straight":8}}
  AhKd 5c6d7h {"category":0,"straightDraw":"none","outs":{"flush":0,"straight":0}}
  ```
- **Vorschlag**: Ein Straßen-Out zählt nur, wenn das Board zusammen mit dieser Karte allein noch keine Straße bildet.
- **Regressionstest**: AhKd auf 5c6d7h8s ergibt `straightDraw: 'none'`.

### P2-N11 (niedrig): Spielernamen wie `constructor` oder `__proto__` verfälschen beziehungsweise verlieren `names`

- **Datei:Zeile**: `src/memory/profile.js:39` (`p.names[obs.name] = (p.names[obs.name] || 0) + 1` auf einem normalen Objekt). `validateHand` erlaubt beliebige Namen bis 40 Zeichen (`src/data/hand.js:51`).
- **Reproduktion** (`repro/s19_names_proto.mjs`):
  ```
  {"added":2,"rejected":0}
  test/a names = {"constructor":"function Object() { [native code] }11"}
  test/b names = {}
  test/c names = {"Carl":2}
  ```
- **Vorschlag**: `Object.hasOwn(p.names, n) ? p.names[n] + 1 : 1` verwenden, oder `Object.create(null)` beziehungsweise eine Map, mit Serialisierung.
- **Regressionstest**: Die Namen `constructor`, `__proto__` und `toString` werden je zweimal gezählt und ergeben `{…: 2}`.

### P2-N12 (niedrig): `.gitignore` deckt SQLite-Nebendateien nicht ab; Python-Cache eingecheckt

- **Datei:Zeile**: `.gitignore:2–3` (nur `*.sqlite` und `*.sqlite-journal`). Das Backend läuft im WAL-Modus (`backends/sqlite.js:23`). Die Datei `-wal` enthält Rohhände mit Namen und bleibt nach einem Absturz liegen. Projektanweisung §15: private Daten dürfen nicht in öffentliche Repositorys gelangen.
- **Reproduktion** (`sh repro/s24_gitignore.sh`):
  ```
  pai.sqlite: ignoriert
  pai.sqlite-wal: NICHT ignoriert
  pai.sqlite-shm: NICHT ignoriert
  tests/reference/__pycache__/cross_check.cpython-313.pyc
  ```
- **Vorschlag**: `*.sqlite-wal`, `*.sqlite-shm`, `*.db` und `__pycache__/` ergänzen, die `.pyc`-Datei aus dem Repository entfernen.
- **Regressionstest**: Ein CI-Schritt meldet einen Fehler, wenn `git check-ignore x.sqlite-wal` nicht greift.

### P2-N13 (niedrig): Testmethodik und Qualitätsbewertung; zirkuläre oder überhöhte Aussagen

Alles direkt im Code oder in der Doku belegt:

1. **D2 ist zirkulär.** `tests/long-data.js:36–65`: Die „Wahrheit“ ist die Häufigkeit aus einer 10-mal größeren Simulation, gezählt mit demselben `extractHand`. `docs/ABNAHMEKRITERIEN.md:36` verspricht „bekannte Spielparameter“. D2 prüft damit nur die Überdeckung der Wilson-Intervalle, nicht die Richtigkeit der Kennzahldefinitionen. Ein Fehler wie M-2 oder P2-N3 steckt in Stichprobe und „Wahrheit“ gleichermaßen. Vorschlag: Der Simulator protokolliert je Entscheidung die tatsächliche Wahrscheinlichkeit der gezählten Aktion, und der Vergleich erfolgt gegen deren Mittel über die Gelegenheiten, die der Bot selbst meldet.
2. **Alternativwert 6,5 passt nicht zur eigenen Regel.** `docs/QUALITAET.md:67`: „10 Punkte für jede Kategorie mit vollständig bestandenen Kriterien, 0 für Kategorien ohne Kriterien“. Kategorien mit 100 % sind Situationsrekonstruktion 10, Mathematik 15, Gedächtnis 15, Muster 10, Performance 5 und Datenbank 5, zusammen 60 %, also **6,0**. 6,5 ergibt sich nur, wenn die Qualitätssicherung (Kriterien „–“) mitgezählt wird. Den Hauptwert habe ich nachgerechnet: 0 + 0,5 + 1,35 + 1,35 + 0,85 + 0,2 + 0 + 0,25 + 0,45 + 0 + 0,425 = 5,375 ≈ 5,4. Er stimmt.
3. **Abweichung vom vorab festgelegten Bewertungsverfahren.** `docs/ABNAHMEKRITERIEN.md:65` sieht den Anteil bestandener Kriterien vor, kritische doppelt gewichtet. `QUALITAET.md` verwendet geschätzte Abdeckungsprozente. Das ist offen benannt, sollte aber als Kriterienänderung mit Datum dokumentiert werden (eigene Arbeitsregel L-18).
4. **„alles gegen unabhängige Referenzen geprüft“** (`QUALITAET.md:56`) stimmt nicht vollständig. Monte Carlo mit Standard-Stoppregel, gewichtete Ranges, Multiway mit Ranges, `erfc`, `betaQuantile`-Ränder, `handFeatures` und `equityVsCombos` haben keinen externen Abgleich. Gewichtete Ranges, Multiway mit Ranges und tote Karten habe ich nachgeholt, sie stimmen (Abschnitt 4).
5. **„Kritische Fehler … Datenintegrität: keine bekannt“** (`QUALITAET.md:46`) ist durch P2-H1 überholt. README Z. 67 („Der Dealer … lehnt Fehlerhaftes ab“) gilt nicht für P2-M1.
6. **E6 deckt nur ein Szenario ab** (gleich häufige Kontexte, keine Drift; `tests/long-data.js:224–227`). Die Entscheidung fällt bereits bei der ersten Auswertung (Holdout 100 Hände, je 50 Fälle ≥ 30). Die „wiederholte Auswertung“ prüft deshalb nur, dass die Entscheidung stabil bleibt. Siehe P2-M2.
7. **D11 „verifyOk“** läuft mit `verify({ profiles: false })` (`tests/long-data.js:91`) und prüft bei 100.000 Händen weder Profile noch Index noch Population. Das Testprotokoll sagt das nicht.
8. **G1** vergleicht Basis- und adaptives Modell gegen eine „Wahrheit“, die mit demselben vereinfachten EV-Modell bewertet wird. Gekennzeichnet ist es als Auswertung ohne Kriterium, eine Aussage über den realen EV ist es nicht.
9. **C6** (`tests/unit/math.test.js:137–147`) prüft nur festen Umfang, siehe P2-N2.

- **Regressionstest**: Für Punkt 1 einen neuen D2-Test gegen protokollierte Bot-Wahrscheinlichkeiten; für Punkt 2 und 7 Korrekturen in der Doku; Punkt 6 siehe P2-M2.

### P2-N14 (niedrig): Doku stimmt in Einzelheiten nicht mit dem Code überein

- `docs/ARCHITEKTUR.md:43–46`: Durchgezogene Pfeile `PROF --> VS`, `HYP --> VS` und `VS --> J` sind als „implementiert“ gefärbt. `src/strategy/vslimp.js` importiert aber nur `core` und `math`, und es gibt keinen Code, der Profile oder Hypothesen an das Limp-Modell oder dessen Ergebnis an `pai.benchmark/1` übergibt. G1 und J1 übergeben handgeschriebene Werte.
- `docs/ARCHITEKTUR.md:83`: `patterns (E)` „nutzt core ●“. Tatsächlich importiert es nur `math` und `memory` (Abgleich der `import`-Anweisungen).
- Testzahlen in `docs/module/*`: A „11 Tests“ (tatsächlich 15), D/I „15 Tests“ (25), E „4 Tests“ (5, E6 nicht genannt), C nennt C9b nicht.
- `src/patterns/change.js:3` nennt Schwellen „≈ 14–20“, die Formel `:15` liefert 16 bis 21,5. `src/patterns/hypotheses.js:13` nennt eine Fehlalarmrate „≈ 0,5 % je Prüfung“, gemessen sind 0,04 bis 0,08 % (Abschnitt 4).
- `docs/DATENBANKSCHEMA.md:33` „Schreibvorgänge in Transaktionen“: Das gilt je Backend-Aufruf, nicht für einen `ingest` als Ganzes (siehe P2-H1).
- **Regressionstest**: Ein kleiner Doku-Test vergleicht die Testanzahl je Datei mit den Modul-Dokumenten.

---

## 3. Stand der 20 Befunde der ersten Prüfung

Ausgaben aus `repro/prev/*.mjs` (angepasst an `/home/claude/audit-0.1.0`) und den eigenen Skripten.

| Befund | Urteil | Beleg (tatsächliche Ausgabe) |
|---|---|---|
| K-1 | Selektionsverzerrung behoben; der Drift-Teil ist nicht behoben | E6 nachgerechnet 7/400; Drift siehe **P2-M2** |
| H-1 | Die drei Originalfälle werden abgelehnt; Rest bei verdeckten Karten | `r_hand`: „Auszahlung an Platz 0 widerspricht dem Verlauf“, „Gefoldeter Platz 1 erhält 250 Chips“; Rest siehe **P2-M1** |
| H-2 | behoben | `r_profile`: `smoothed = 0.2273` = Beta-Mittel; n = 0 ergibt 0,2000 |
| H-3 | behoben für SQLite in beiden Löschmodi | `s17`: Name, Schlüssel und Spieler-ID 0-mal in `.sqlite`, `-wal` und `-shm`; IndexedDB nicht prüfbar (dokumentiert) |
| H-4 | behoben | E3 nachgerechnet 1/200; `s13` (120 stationäre Spieler mit je 9.000 Händen, wechselnde Tische): `1/120 = 0.8 % [0.1; 4.6]` |
| M-1 | behoben | `s20`: UTG `canRaise true minTo 720`, BTN (nur 120 seit eigener Aktion) `canRaise false`; siehe Abschnitt 4 zur alten Reproduktion |
| M-2 | 3-Bet, 4-Bet, Check-Raise und Turn-C-Bet behoben; `limpRaise`, `rfi` und `ats` nicht | `r_extract` X1: `threeBet: undefined`, X3: `checkRaise: undefined`, X4: `cbetTurn: undefined`; Rest siehe **P2-N3** |
| M-3 | behoben | `r_adapter`: `{"added":0,"duplicates":15,"conflicts":0}` |
| M-4 | behoben für den Pfad über `putProfiles` | `r_memory2` M2b: `a.hands im Profil 40 (richtig 40)`, `verify.ok true`; Rest siehe **P2-M4** |
| M-5 | behoben | `r_memory` M3/M4: `verify.ok false` bei fehlendem und bei manipuliertem Profil; Metadaten siehe **P2-N7** |
| M-6 | Aussage korrigiert, Modus `remove-hands` funktioniert | Unit-Test; `r_memory2` M9 zeigt weiter Verknüpfbarkeit (dokumentiert) |
| M-7 | funktional behoben | `r_memory` M6: „Wiederherstellung OK“; Laufzeit siehe **P2-M3** |
| M-8 | behoben (Entscheidung genau einmal) | Unit-Test K-1/M-8; Wechselmonitor siehe Abschnitt 4 |
| N-1 | behoben | `r_state` S2: `am Zug: null` |
| N-2 | behoben | `r_hand` H4: „Erzwungener Einsatz sb von Platz 1 fehlt oder weicht ab“ |
| N-3 | behoben | `r_memory` M5: „Spieler-ID mit reserviertem Präfix "deleted-"“ |
| N-4 | behoben | `r_memory` M7: `Hände im Zielspeicher danach: 0`; Nebenwirkung siehe **P2-N6** |
| N-5 | behoben für `normalCdf`, `binomialLower` und `normalQuantile` | `s1`: `normalCdf` rel. 1,1e-13, `binomialLower` 8,6e-12; Rest siehe **P2-N8** |
| N-6 | behoben | `r_stats`: `wilson(7, 3)` wirft `RangeError` |
| N-7 | behoben | `r_memory3` M11: `recent.pfr` inkrementell = nach rebuild |

---

## 4. Geprüft und korrekt

**Regel-Engine (`state.js`)**
- TDA 49-A in einem gültigen Mehrspieler-Szenario (`s20`): Wer kumuliert einem vollen Raise gegenübersteht, darf erhöhen. Wer seit der eigenen Aktion nur 120 < 200 gesehen hat, darf nicht. Der Mindest-Raise bleibt der letzte volle Raise.
- **Hinweis zur ersten Prüfung**: Die Reproduktion von M-1 dort (`r_state` S1, `r_state2`) war ungültig. Weil der BB foldet, sind alle Gegner von UTG all-in, und ein Raise ist nach jeder Regel unmöglich (`others > 0`, `state.js:118/124`). Diese Bedingung stand schon im Vorgängercommit `cb928c1` (Z. 113/117). Dass UTG dort nicht erhöhen darf, ist korrekt. Die Regellücke selbst bestand trotzdem; der neue Unit-Test (BB callt) belegt die Korrektur.
- N-1: Ein kurzer BB, also nur ein Spieler mit Einsatzvorsprung, braucht keine weitere Aktion. Durchgesehen habe ich auch die Fälle mit Ante-All-in, SB komplettiert und Postflop mit nur einem handlungsfähigen Spieler, ohne Fehler zu finden.

**Mathematik**
- Exakte Equity mit gewichteten Ranges, drei Spielern mit Ranges und toten Karten, gegen eine eigene Python-Enumeration mit eval7 (`s2_equity.py`): `größte Abweichung 2.80e-14`.
- 5- und 6-Karten-Bewertung gegen phevaluator (C3 prüft nur 7 Karten; `s22_eval56.py`): jeweils 100.000 Hände, `Ordnungsverletzungen 0`.
- Einseitiger Test in `evaluateHypothesis` als halber zweiseitiger Fisher-Wert (`s16`): Bei gleichen Gruppengrößen, wie verwendet, ist er exakt (`n1=n2=30`: in 0 von 465 Tafeln kleiner als der exakte einseitige Wert). Bei ungleichen Gruppen wäre er bis Faktor 2 zu klein (`n1=30, n2=90`: 1.342 von 1.395 Tafeln). Für P2-M2 ist das wichtig.
- Statistikfunktionen gegen scipy (`s1`): `normalCdf` bis x = −38, `normalQuantile` bis 1e-300, `betaInc`, Binomialränder, `lnGamma`, `gammaP` und `gammaQ` haben einen relativen Fehler ≤ 1e-9. Ausnahmen siehe P2-N8.
- Evaluator per Code-Durchsicht: Kategorien und Kicker-Kodierung stimmen. Die Annahme „Flush und Full House schließen sich in 7 Karten aus“ ist kombinatorisch richtig.
- `odds.js`: Formeln für Implied Odds, EV von Call und Bet, MDF und benötigte Fold Equity nachgerechnet. Sie stimmen mit der im Kopf dokumentierten Konvention überein.
- `vslimp.js`: EV-Buchhaltung aller Zweige von Hand nachgerechnet (Overlimp, Iso, 4-Bet, C-Bet). Sie ist unter den dokumentierten Annahmen richtig.
- Monte Carlo mit Zurückweisung bei Kartenkonflikten ergibt die bedingte Verteilung. Die Überdeckung bleibt auch mit adaptiver Stoppregel bei 95,0 und 95,2 % (`s3`).

**Wechselerkennung, Kalibrierung**
- Schwelle `changeThreshold(n)` unter H0 (unabhängig Bernoulli-verteilt) mit 5.000 bis 20.000 Wiederholungen je Zelle (`s4`, `s4b`): Die Überschreitungsrate liegt in allen Zellen ≤ 0,1 %, nämlich 0,000 bis 0,080 % für p = 0,01 bis 0,5, n = 60 bis 30.000 und minSegment 30 (`detectChanges`) bzw. 20 (`evaluateHypothesis`). Die Abhängigkeit von p und minSegment ist damit unkritisch, die Schwelle ist eher konservativ.
- Das Kalibrierwerkzeug selbst (`tools/calibrate-change.js`) schätzt das 99,9-%-Quantil aus nur 4.000 Läufen, also aus etwa 5 Überschreitungen. Entsprechend verrauscht ist die Ausgabe (n = 400: 19,1–20,3; n = 800: 17,1–18,9; nicht monoton). Die Formel liegt als Hüllkurve darüber; die Messung oben bestätigt das Ergebnis.
- Stationäre Spieler mit wechselnden Tischen und längerer Historie (`s13`, 9.000 Hände je Spieler): `1/120 = 0.8 %`. Das Gegnermix-Problem von H-4 tritt ohne `afq` nicht mehr auf.

**Gedächtnis und Datenbank**
- Physische Löschung in SQLite in beiden Modi inklusive Hypothese des Spielers (`s17`): 0 Treffer vor und nach `close()`.
- `verify()` erkennt fehlende Profile, Manipulationen in Nebenfeldern und Indexfehler. Bei P2-H1, P2-M4 und P2-N4 hat es den Fehler jeweils zuverlässig gemeldet.
- Migration 0 → 1 ist idempotent; vor der Migration wird gesichert, danach neu berechnet (Code-Durchsicht und D8).
- SQLite-Transaktionen je Aufruf mit `ROLLBACK`, WAL und `synchronous = NORMAL`: Ein Stromausfall kann nur ein konsistentes Präfix hinterlassen, und `needsRebuild` fängt das ab.

**Referenzprüfung**
- `tests/reference/cross_check.py` ist unabhängig. Die Enumeration läuft über `itertools` in Python, bewertet wird mit eval7, Ranges parst `eval7.HandRange`, die Statistik kommt aus scipy. Es wird keine Logik aus der JS-Engine übernommen. `engine-cli.mjs` erzwingt `method: 'exact'`. Zirkulär ist dagegen D2 (P2-N13).

**Architektur**
- Die tatsächlichen Abhängigkeiten (aus den `import`-Anweisungen) sind zyklenfrei, und `core` hängt von nichts ab. Bis auf die Punkte in P2-N14 stimmt die Matrix.

---

## 5. Kurzfazit

0 kritisch, 1 hoch, 4 mittel, 14 niedrig. Die Korrekturen der ersten Prüfung sind überwiegend sauber und mit Tests abgesichert. Die Restfälle betreffen jeweils einen zweiten Pfad, den die Korrektur nicht mit abdeckt: Drift statt Selektion (K-1), verdeckte Karten statt Fold (H-1), `rebuildPlayer` statt `putProfiles` (M-4), Laufzeit statt Format (M-7). Am dringendsten ist P2-H1. Sobald der geplante Ereignisstrom oder die Browser-App `ingest` parallel oder aus zwei Tabs aufruft, werden die Profile still falsch.

---

## 6. Behebung in 0.2.0 (Entwicklungsfassung, 27.11.2026)

Regressionstests: `tests/unit/audit2.test.js` (je Befund ein Test, Namen `P2-…`). Die Reproduktionsskripte der Prüfung
wurden zusätzlich gegen den neuen Stand ausgeführt (Ausgaben im Testprotokoll).

| Befund | Stand | Änderung |
|---|---|---|
| P2-H1 | behoben | Schreibende Methoden über `_write`: Warteschlange je Instanz, Sperre je Speicher (`withWriteLock`: Speicher-Objekt; SQLite `BEGIN IMMEDIATE` über den ganzen Abschnitt, `busy_timeout`; Browser Web Locks API), Zähler `generation` in `meta` verwirft veraltete Caches. Tests: gleichzeitige Importe, zwei Instanzen, zwei Prozesse. |
| P2-M1 | behoben | `validateHand` sucht eine mit einer Rangfolge verträgliche Gewinnerkette über die Pots und prüft die Auszahlung exakt (`st.settle`), mit Rake: Abweichung genau gleich Rake. |
| P2-M2 | behoben | Holdout-Fenster zeitlich ausgerichtet (Entscheidungszeitpunkt T, alle Fälle beider Gruppen bis T), einseitiger exakter hypergeometrischer Test (`fisherOneSided`). Drift-Reproduktion: alle Szenarien ≤ 1,0 % „gestützt“ (obere Grenze ≤ 2,5 %). |
| P2-M3 | behoben | Prüfsummen über eine Map (linear). |
| P2-M4 | behoben | `needsRebuild` erst nach der Neuberechnung außer der Reihe gelieferter Hände zurückgesetzt, Fehler setzt `dirty`. |
| P2-N4 | behoben | Löschauftrag `pendingDelete` zuerst, Profil und Hypothesen zuerst entfernt; `open()` schließt offene Aufträge ab. |
| P2-N5 | behoben | Rohform wird bei aktueller Speicherversion ebenfalls mit `validateHand` geprüft. |
| P2-N6 | behoben | Speicherversion bleibt nach fehlgeschlagener Wiederherstellung erhalten. |
| P2-N8 | teilweise | `erfc` über `gammaQ` (rel. Fehler < 1e-7 bis x = 7). `betaQuantile` an den Rändern unverändert (nur Anzeige betroffen) → `SPAETER.md`. |
| P2-N10 | behoben | Reine Board-Straßen zählen nicht mehr als Draw. Die Simulator-Bots behalten das alte Verhalten bewusst (Option `legacyBoardStraights`), damit Simulationen und Modell-Trainingsdaten reproduzierbar bleiben. |
| P2-N11 | behoben | Zähler ohne Prototyp-Fallen (`Object.hasOwn`, `defineProperty`). |
| P2-N12 | behoben | `.gitignore` ergänzt (`*.sqlite-wal`, `*.sqlite-shm`, `*.db`, `__pycache__/`, `*.pyc`), `.pyc` entfernt. |
| P2-N1, N2 | offen, dokumentiert | Monte Carlo mit Zeitgrenze ist nicht reproduzierbar (nur feste Durchgänge sind es); Stoppregel-Verzerrung ≈ 3e-4. |
| P2-N3 | offen | Raise-Gelegenheiten ohne Raise-Recht bei `limpRaise`, `rfi`, `ats`: braucht neue Profilversion mit Migration → `SPAETER.md`. |
| P2-N7 | offen | Zweite Prüfsumme über den vollständigen Datensatz braucht Formatänderung mit Migration → `SPAETER.md`. |
| P2-N9 | offen | Monte Carlo bei 4 × AK → `SPAETER.md`. |
| P2-N13, N14 | berücksichtigt | Neue Qualitätsbewertung (`docs/QUALITAET.md`) nach geänderter Matrix mit Datum und Begründung; D2-Zirkularität und G1-Einordnung im Testprotokoll offen benannt. |
