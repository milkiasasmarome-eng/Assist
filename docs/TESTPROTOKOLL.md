# Testprotokoll

Erzeugt von `tools/report.js` am 2026-11-28 13:31 UTC aus den Ergebnisdateien in `tests/results/`. Nicht ausgeführte Tests erscheinen nicht und gelten als nicht geprüft.

## 1. Unit- und Integrationstests (`npm test`)

Ergebnis: **291 bestanden, 0 fehlgeschlagen** von 291 (Dauer 61.3 s).

Je Testdatei (2026-11-28T13:27:16.577Z, tools/test-files-reporter.mjs): `audit2.test.js` 13/13, `benchmark.test.js` 4/4, `bridge.test.js` 7/7, `coach.test.js` 9/9, `data.test.js` 15/15, `import.test.js` 4/4, `math.test.js` 11/11, `memory.test.js` 25/25, `ml.test.js` 15/15, `patterns.test.js` 5/5, `review3-ml.test.js` 6/6, `review3-strategy.test.js` 10/10, `review3.test.js` 5/5, `strategy.test.js` 17/17, `v03-audit.test.js` 3/3, `v03-import.test.js` 6/6, `v03-memory.test.js` 13/13, `v03-review-c.test.js` 8/8, `v03-review.test.js` 13/13, `v03-strategy.test.js` 12/12, `v04-chunks.test.js` 1/1, `v04-db.test.js` 16/16, `v04-final-pool.test.js` 4/4, `v04-integration.test.js` 7/7, `v04-memory.test.js` 9/9, `v04-ml.test.js` 9/9, `v04-noml.test.js` 2/2, `v04-oberflaeche.test.js` 7/7, `v04-pools.test.js` 1/1, `v04-review-a.test.js` 8/8, `v04-review-b.test.js` 4/4, `v04-review-c.test.js` 4/4, `v04-review-d.test.js` 3/3, `v04-review-e.test.js` 2/2, `v04-stats.test.js` 1/1, `v04-systemc.test.js` 12/12.

| Test | Ergebnis | Dauer |
|---|---|---|
| P2-H1a Zwei gleichzeitige Importe in eine Instanz: keine verlorenen Beobachtungen (Speicher und SQLite) | ✅ | 807 ms |
| P2-H1b Zwei Instanzen auf derselben SQLite-Datei, abwechselnd: dritte Instanz meldet verify().ok | ✅ | 259 ms |
| P2-H1c Zwei Prozesse importieren gleichzeitig in dieselbe SQLite-Datei | ✅ | 1.1 s |
| P2-M1 Auszahlung bei verdeckten Karten: unmögliche Aufteilungen abgelehnt, echter Split mit ungeradem Chip angenommen | ✅ | 1 ms |
| P2-M2 Einseitiger exakter Test: gültig bei ungleichen Gruppen; bei gleichen Gruppen = halber zweiseitiger Wert | ✅ | 1 ms |
| P2-M3 Wiederherstellung der Rohsicherung wächst linear | ✅ | 1.7 s |
| P2-M4 Schreibfehler in rebuildPlayer: Zustand heilt beim nächsten Import und nach Neustart | ✅ | 71 ms |
| P2-N6 Fehlgeschlagene Wiederherstellung behält die Speicherversion (keine Scheinmigration) | ✅ | 1 ms |
| P2-N4 Unterbrochene Löschung: nach Neustart kein Profil und kein Klarname mehr | ✅ | 20 ms |
| P2-N5 Rohsicherung mit aktueller Speicherversion wird ebenfalls geprüft | ✅ | 2 ms |
| P2-N8 erfc ohne Auslöschung im rechten Rand | ✅ | 0 ms |
| P2-N10 Reine Board-Straße ist kein Draw des Spielers (Simulator-Bots behalten das alte Verhalten) | ✅ | 0 ms |
| P2-N11 Namen wie constructor und __proto__ werden korrekt gezählt | ✅ | 2 ms |
| J1: Entscheidungsdatensatz besteht die Formatprüfung, Manipulation und Oracle-Leck werden erkannt | ✅ | 30 ms |
| J2-1 Versiegelter Entscheidungsteil ist gültig; später Bekanntes ändert das Siegel nicht | ✅ | 25 ms |
| J2-2 Manipulation und zukünftige Information im Entscheidungsteil werden erkannt | ✅ | 9 ms |
| J2-3 JSON Lines: Rundreise und gemeldete Fehlzeilen | ✅ | 10 ms |
| H1 Alle Entscheidungsereignisse des Trainers werden unabhängig nachgespielt; Pot, Call-Betrag und Raise-Grenzen stimmen überein | ✅ | 10 ms |
| H2 Empfehlungen für alle Ereignisse: legal und innerhalb von 2 s | ✅ | 6.6 s |
| H3 Unzulässige Felder (z. B. Gegnerkarten, Coach-Empfehlung) werden abgelehnt | ✅ | 1 ms |
| H4 Widersprüchliche Ereignisse werden abgelehnt (falscher Platz am Zug, falsche Boardlänge) | ✅ | 1 ms |
| H5 Abgeschlossene Hände: gültiges pai.hand/1, Übernahme ins Gedächtnis, Duplikate erkannt | ✅ | 111 ms |
| H6 Eigener Spieler wird als „self“ erkannt und nicht als Gegner geführt; Trainer-Sicherung derselben Hand ist Dublette | ✅ | 13 ms |
| H7 Widersprüchliche oder erweiterte Ereignisse werden abgelehnt (Prüfrunde 3, M-5/M-6/N-8) | ✅ | 1 ms |
| C1 Entscheidung ⇒ eigene Empfehlung angezeigt und gesprochen, Latenz gemessen (≤ 2 s) | ✅ | 49 ms |
| C2 Aktion vor Ende der Berechnung ⇒ Empfehlung veraltet, nicht gesprochen, trotzdem nachbewertet | ✅ | 22 ms |
| C3 Neue Entscheidung während der Berechnung ⇒ vorherige veraltet, Sprache abgebrochen | ✅ | 46 ms |
| C4 Nachbewertung: Empfohlene Aktion ⇒ kein Verlust; Zuordnung der Größe zur nächsten Option | ✅ | 20 ms |
| C5 Fehlerprofil und Latenzübersicht über eine Sitzung | ✅ | 610 ms |
| C6 Unbekannte Version/Typ und widersprüchliche Ereignisse werden verworfen | ✅ | 1 ms |
| C7 Abgeschlossene Hand wird an das Gedächtnis weitergereicht | ✅ | 0 ms |
| C8 Nachanalyse: Entscheidungspunkte aus gespeicherten Trainer-Händen werden nachgespielt und bewertet | ✅ | 586 ms |
| C9 Coach-Karte: nach der eigenen Aktion „gehandelt“, eine abgelehnte neue Entscheidung wird angezeigt (Prüfrunde 3, H-2) | ✅ | 7 ms |
| A2: Side Pots – drei All-ins mit unterschiedlichen Stacks (handgerechnet) | ✅ | 3 ms |
| A2: Nicht gecallter Einsatz wird zurückgegeben, Fold-Gewinn ohne Showdown | ✅ | 0 ms |
| A2: Split Pot – ungerader Chip an den ersten Gewinner links vom Button | ✅ | 0 ms |
| A1-Regeln: Mindest-Raise und Re-Raise-Höhe | ✅ | 1 ms |
| A1-Regeln: Unvollständiger All-in-Raise öffnet das Raisen nicht wieder | ✅ | 0 ms |
| A1-Regeln: Spieler, der noch nicht gehandelt hat, darf nach unvollständigem Raise erhöhen | ✅ | 0 ms |
| A1-Regeln: Heads-up – Button ist Small Blind, handelt preflop zuerst, postflop zuletzt | ✅ | 0 ms |
| A1-Regeln: Check bei offenem Einsatz und Call ohne Einsatz werden abgelehnt | ✅ | 0 ms |
| A3: PokerTrainer-Sicherung wird vollständig importiert und geprüft | ✅ | 29 ms |
| A4: Beschädigte Daten werden mit Fehlermeldung abgelehnt, nichts wird teilweise übernommen | ✅ | 57 ms |
| A1/A5: Simulator – 2.000 Hände ohne Regel- oder Chipfehler, reproduzierbar | ✅ | 505 ms |
| Prüfbefund H-1: Auszahlungen an Gefoldete und falsche Rückgaben werden erkannt | ✅ | 1 ms |
| Prüfbefund N-2: erzwungene Einsätze und to/allIn-Felder werden vollständig geprüft | ✅ | 0 ms |
| Prüfbefund M-1: kumulierte kurze All-ins ab einem vollen Raise öffnen das Raisen wieder (TDA 49-A) | ✅ | 0 ms |
| Prüfbefund N-1: Heads-up, BB all-in für weniger als den SB – keine Aktion mehr nötig | ✅ | 0 ms |
| I8-1 JSON Lines: Rundreise ohne Verlust, Herkunft ergänzt | ✅ | 40 ms |
| I8-2 Fehlerhafte, unvollständige und fremde Zeilen werden je Zeile gemeldet, gültige trotzdem übernommen | ✅ | 2 ms |
| I8-3 Pseudonymisierung: stabile Pseudonyme je Salz, keine Namen, gültig und importierbar | ✅ | 37 ms |
| I8-4 gzip: verlustfreie Rundreise, deutliche Verdichtung | ✅ | 42 ms |
| C1: 5-Karten-Vollenumeration ergibt die kombinatorischen Kategorienzahlen | ✅ | 69 ms |
| Bewertung stimmt mit der unabhängigen Referenzbewertung überein (200.000 zufällige 5–7-Karten-Hände) | ✅ | 2.5 s |
| Bewertung: Sonderfälle (Wheel, Steel Wheel, Kicker, Gleichstand) | ✅ | 1 ms |
| C7: Range-Parser und Kombinatorik | ✅ | 4 ms |
| C8: Odds-Formeln auf Referenzfällen | ✅ | 0 ms |
| Exakte Equity: Symmetrie, Summe 1, bekannte Werte | ✅ | 308 ms |
| Monte Carlo: Methode gekennzeichnet, reproduzierbar mit Seed, Intervall angegeben | ✅ | 31 ms |
| C6: Monte-Carlo-Kalibrierung – 95-%-Intervall überdeckt den exakten Wert in 93–97 % von 400 Läufen | ✅ | 665 ms |
| Monte Carlo mit Ranges berücksichtigt Card Removal (gegen exakten Wert) | ✅ | 52 ms |
| Board-Textur und Handmerkmale | ✅ | 1 ms |
| Statistik: Wilson, Beta-Posterior, BH, Belastbarkeit, Bruchpunkt | ✅ | 1 ms |
| D1: Szenario 1 – Open, Squeeze/3-Bet, Fold to 3-Bet, C-Bet, Check-Raise, Double Barrel | ✅ | 5 ms |
| D1: Szenario 2 – Limp, Overlimp, Iso, Limp-Call/-Fold, C-Bet, Fold to C-Bet, WTSD/W$SD | ✅ | 1 ms |
| D1: Szenario 3 – Steal, Blind Defense, 4-Bet, Fold to 4-Bet, 5-Bet | ✅ | 0 ms |
| D1: Szenario 4 – Walk: Big Blind ohne Entscheidung hat keine VPIP-Gelegenheit | ✅ | 0 ms |
| D1: Szenario 5 – Heads-up, Delayed C-Bet, Check-Raise am Turn, Blind Defense | ✅ | 0 ms |
| D10: Kennzahlen sind mit und ohne Oracle-Feld identisch | ✅ | 438 ms |
| D5: Dubletten verändern keine Kennzahl; Konflikte (gleiche ID, anderer Inhalt) werden gemeldet | ✅ | 123 ms |
| D3: Gleicher Name aus zwei Quellen ergibt zwei getrennte Profile | ✅ | 5 ms |
| Inkrementelle Profile = Neuberechnung aus Rohdaten, auch bei Lieferung außer der Reihe | ✅ | 1.2 s |
| D4: SQLite – Profil nach Prozessneustart identisch | ✅ | 243 ms |
| D4: IndexedDB – Profil nach Schließen und erneutem Öffnen identisch | ✅ | 184 ms |
| D6: Manipulierte Rohdaten werden erkannt | ✅ | 225 ms |
| D7: Sicherung und Wiederherstellung – Rundlauf gleich, Manipulation der Sicherung wird abgelehnt | ✅ | 257 ms |
| D8: Migration – unversionierter Speicher und neue Formatversion mit Sicherung davor | ✅ | 56 ms |
| D9: Gezielte Löschung – keine Spur des Spielers in Profilen, Rohdaten und Hypothesen | ✅ | 209 ms |
| Absturz mitten im Schreiben: Cache bleibt konsistent, beim nächsten Öffnen wird aus Rohdaten neu berechnet | ✅ | 240 ms |
| Prüfbefund H-2: Bayes-Glättung – n = 0 ergibt den Prior, Wert liegt im Glaubwürdigkeitsintervall | ✅ | 7 ms |
| Prüfbefund M-2: Raise-Gelegenheiten nur, wenn ein Raise erlaubt ist; Turn-C-Bet nur nach gecallter Flop-C-Bet | ✅ | 0 ms |
| Prüfbefund M-3: erneuter Import derselben PokerTrainer-Sicherung ergibt Dubletten, keine Konflikte | ✅ | 31 ms |
| Prüfbefund M-4: nach Schreibfehler heilt der nächste Import im selben Prozess | ✅ | 110 ms |
| Prüfbefund M-5: verify erkennt fehlende und in Nebenfeldern manipulierte Profile | ✅ | 93 ms |
| Prüfbefund M-6/H-3: Löschmodus "remove-hands" und physische Löschung in der SQLite-Datei | ✅ | 62 ms |
| Prüfbefund M-7/N-4: Sicherung vor Migration ist wiederherstellbar; fehlerhafte Wiederherstellung hinterlässt leeren Speicher | ✅ | 86 ms |
| Prüfbefund N-3: Spieler-IDs mit reserviertem Präfix werden beim Import abgelehnt | ✅ | 0 ms |
| Prüfbefund N-7: gleiche Zeitstempel – Ingest und Neuberechnung ergeben identische Profile | ✅ | 206 ms |
| F1: featurize – Merkmalsvektor, Maske, Situationsschlüssel; action/size werden nicht gelesen | ✅ | 2 ms |
| F2: Keine Leckage – Zeilen ändern sich nicht, wenn spätere Hände hinzukommen; Oracle wird nicht verwendet | ✅ | 280 ms |
| F2b: Keine Leckage aus der laufenden Hand – Profil zur Entscheidung = Profil aus strikt früheren Händen | ✅ | 717 ms |
| F3: ML-Profil chronologisch; Adapter für Profile aus src/memory/profile.js | ✅ | 101 ms |
| F4: Reproduzierbarer Datensatz-Hash, Splits nach Spieler disjunkt | ✅ | 90 ms |
| F5: Alle Modelle – nur legale Aktionen > 0, Summe 1, JSON-Rundreise ohne Abweichung, API = Zeilenvorhersage | ✅ | 1.0 s |
| F6: Reproduzierbares Training (gleicher Seed ⇒ identische Gewichte) | ✅ | 897 ms |
| F7: Gradient der maskierten Softmax (logistische Regression) gegen finite Differenzen; L-BFGS auf Rosenbrock | ✅ | 1 ms |
| F8: Logistische Regression gegen scikit-learn (unabhängige Referenz) | ✅ | 1.4 s |
| F9: Modellregister – Übernahme nur mit bestandenen Tests, Rollback, Prüfsumme, Rückfall des Predictors | ✅ | 26 ms |
| F10: Vorhersage-API – ohne Register, mit Gedächtnisprofil, Summen, Latenz < 1 ms | ✅ | 119 ms |
| F11: Kennzahlen auf handgerechnetem Beispiel; Bootstrap deterministisch | ✅ | 1 ms |
| F12: Verhaltensklassifizierung – Wahrscheinlichkeiten je Typ, Summe 1, besser als Gleichverteilung | ✅ | 66 ms |
| F13: Populations-Prior entspricht der Erzeugung (tools/ml/build-prior.js) | ✅ | 364 ms |
| F14: Dateispeicher – Register übersteht Neustart; ausgeliefertes Register models/ unbeschädigt und ladbar | ✅ | 85 ms |
| E1: Limp-Referenzszenario – Schritte 1 bis 8 | ✅ | 654 ms |
| E2: Selection Bias – 20 von 100 Limps aufgedeckt, 80 bleiben unbekannt | ✅ | 30 ms |
| E5: Hypothesen werden nur mit Daten nach ihrer Entstehung bestätigt | ✅ | 24 ms |
| Mustersuche: findet ein eingebautes Limp-Muster über aufgedeckte Hände ohne vorprogrammierte Regel | ✅ | 16 ms |
| Prüfbefunde K-1/M-8: Entscheidung fällt genau einmal auf dem geplanten Umfang und wird nicht neu berechnet | ✅ | 18 ms |
| R1 (F-1): mlContext.canRaise entspricht der Regel-Engine, wenn der Held heads-up all-in geht | ✅ | 1 ms |
| R2 (F-2): mlContext stimmt für den unmittelbar folgenden Gegner mit dem Trainingskontext (extract.js) überein | ✅ | 216 ms |
| R3 (F-3): zweiter Rollback reaktiviert nicht die zurückgenommene Version | ✅ | 9 ms |
| R4 (F-3): zurückgenommene Version ist ohne neue Annahmeprüfung nicht erneut übernehmbar | ✅ | 2 ms |
| R5 (F-4): Predictor liefert auch bei einem Modell mit NaN-Ausgabe legale Wahrscheinlichkeiten und zählt den Fehler | ✅ | 1 ms |
| R6 (Kontrolle): Rollback überspringt beschädigte Versionen | ✅ | 2 ms |
| S-H1 Call mit kurzem Stack: Pot Odds und Call-EV nur über den gewinnbaren Pot | ✅ | 23 ms |
| S-H2 Side Pot: Royal Flush auf dem Board ⇒ jeder Bet hat denselben EV wie Check | ✅ | 47 ms |
| S-H2b Side-Pot-Call (R18): TT gegen River-Bet in den Side Pot mit kurzem All-in-Gegner wird nicht gefoldet | ✅ | 29 ms |
| S-M1 All-in-Gegner kann nicht folden: P(alle folden) = 0 für jeden Raise | ✅ | 34 ms |
| S-H3 Spieler hinter dem Helden: Call mit QQ am BTN gegen UTG-Open ist nicht ≈ 0 BB | ✅ | 27 ms |
| C-M1 Fold, obwohl Check möglich war, wird bewertet (nicht null) | ✅ | 25 ms |
| C-M2 Nicht angebotene Größe weit weg von jeder Option wird nicht als "Gut" bewertet | ✅ | 37 ms |
| S-M2 ML ohne Profildaten: keine Anpassung mit der Begründung "über den ganzen Unsicherheitsbereich" | ✅ | 53 ms |
| V-M2 Kalibrierung: Ergebnis enthält die Fold-Vorhersage des tatsächlich verwendeten Modells | ✅ | 63 ms |
| V-M1 Test-Pool disjunkt zu dev/devshift; Strategiewechsel liegen innerhalb von R1 (1.000 Hände) | ✅ | 1 ms |
| R3-H1 Rohsicherung einer neueren Speicherversion wird abgelehnt; der Speicher bleibt nutzbar | ✅ | 24 ms |
| R3-M1 SQLite: Fehler am Ende eines Schreibabschnitts ⇒ Rollback und verworfener Cache; Folgeimport bleibt korrekt | ✅ | 269 ms |
| R3-M2 clearAll unter der Sperre: eine zweite Instanz übernimmt keine gelöschten Hände in Profile | ✅ | 44 ms |
| R3-N1 Zwei SQLite-Verbindungen im selben Prozess: kein Stillstand, keine verlorenen Aktualisierungen | ✅ | 232 ms |
| R3-N4 Große Lieferungen werden in Teilen geschrieben; verify während eines Imports meldet keine Scheinabweichungen | ✅ | 175 ms |
| G2-1 AA UTG ungeöffnet: Raise, kein Limp/Fold, kein All-in bei 100 BB | ✅ | 53 ms |
| G2-2 72o UTG ungeöffnet: Fold | ✅ | 39 ms |
| G2-3 Check möglich ⇒ Fold wird nicht angeboten | ✅ | 8 ms |
| G2-4 River mit den Nuts (Royal Flush) wird nicht gecheckt | ✅ | 27 ms |
| G2-5 Nut Flush gegen River-Bet: nie Fold | ✅ | 22 ms |
| G2-6 Alle angebotenen Beträge sind legal | ✅ | 11 ms |
| G2-7 Mehrwege: Equity gegen alle aktiven Gegner (5 Spieler am Flop ⇒ 4 Gegner) | ✅ | 16 ms |
| G2-8 Kurzer Stack (15 BB): All-in wird angeboten, mit AKo am Button gespielt | ✅ | 16 ms |
| G2-9 Ohne Gegnerdaten keine Anpassung (robust) | ✅ | 75 ms |
| G2-10 Eine einzelne Beobachtung genügt nicht für eine Anpassung | ✅ | 37 ms |
| G2-11 Determinismus: gleicher Seed ⇒ gleiche Empfehlung und gleiche EVs | ✅ | 13 ms |
| G2-12 Laufzeit: Mehrwege-Flop mit 1.500 Stichproben unter 2 s | ✅ | 17 ms |
| G2-13 Kennzeichnung: Methode "model", Hinweis "keine gelöste GTO-Strategie" | ✅ | 14 ms |
| G2-14 Verteidigungsanteil: monoton fallend in der Einsatzgröße, Standardgröße ⇒ 1 − f0 | ✅ | 0 ms |
| G2-15 Klassen-Equity-Tabelle: Plausibilität (AA vs. KK ≈ 82 %, Symmetrie) | ✅ | 1 ms |
| G2-16 Gegen einen All-in-Shove (4-Bet-Pot) callt 72o nicht | ✅ | 4 ms |
| G2-17 Unter MIN_N Beobachtungen bleibt das adaptive Modell beim Basiswert; mit Daten Beta-Posterior mit Intervall | ✅ | 1 ms |
| V3-A1 t-Quantil exakt (Vergleich mit scipy.stats.t.ppf) | ✅ | 6 ms |
| V3-A2 Cluster-Intervall über Tische aus den R2c-Rohwerten = Ergebnis des Prüfskripts (scipy) | ✅ | 67 ms |
| V3-A3 Audit-Befund reproduzierbar: Robustheitskosten (K5 in 0.2.0) nur mit Batch Means signifikant, über Tische nicht | ✅ | 1 ms |
| V3-I1 Ohne ausdrückliche Berechtigung kein Import | ✅ | 1 ms |
| V3-I2 Prüflauf schreibt nichts und meldet, was geschehen würde | ✅ | 143 ms |
| V3-I3 Herkunft: Prüfsumme der Datei, Dateiname und Zeitpunkt in den Händen, Protokolleintrag; gzip wird erkannt | ✅ | 171 ms |
| V3-I4 Dubletten und Konflikte: erneuter Import = Dubletten; geänderter Inhalt bei gleicher ID = Konflikt, nicht überschrieben | ✅ | 196 ms |
| V3-I5 Fehlerbehandlung: kaputte, zu lange, fremde Zeilen und Oracle werden einzeln gemeldet; gültige Zeilen trotzdem übernommen | ✅ | 5 ms |
| V3-I6 Pseudonymisierung: keine Original-IDs, Namen oder Dateinamen im Speicher; Salz nur als Fingerabdruck im Bericht | ✅ | 160 ms |
| V3-E1 E-Wert gegen numerische Integration (scipy.integrate.quad) | ✅ | 1 ms |
| V3-E2 E-Wert: Fehlerrate unter H0 bei fortlaufender Prüfung ≤ α (Simulation, p = p0) | ✅ | 301 ms |
| V3-E3 Beta-Binomial-Kern: Summe über alle x ergibt mit Binomialkoeffizient 1 | ✅ | 0 ms |
| V3-R1 Pausen-Vorwert: dokumentierte Formel, Untergrenze 0,2, streng fallend | ✅ | 0 ms |
| V3-R2 Ohne längere Pause ist die Relevanz-Sicht identisch mit recent (keine Regression der Strategie) | ✅ | 250 ms |
| V3-R3 Verträglichkeit: Posterior-Mittel gegen numerische Integration (scipy.integrate.quad), Monotonie, Randfälle | ✅ | 3 ms |
| V3-R4 Pause löscht nichts: lifetime, firstSeen und gezeigte Hände bleiben; Relevanz sinkt nur im Gewicht | ✅ | 67 ms |
| V3-R5 Gegnermodell nutzt nach Rückkehr mit neuem Verhalten die neue Rate schneller als 0.2.0 (recent) | ✅ | 175 ms |
| V3-T1 Gezielte Muster: unbekannte Karten zählen nie als Beleg; Oracle wird abgelehnt | ✅ | 149 ms |
| V3-T2 Gezielte Muster: Grenzen und Korrektur der Auswahlverzerrung | ✅ | 1 ms |
| V3-T3 Gelegenheiten: Limp/Check im ungeöffneten Pot passiv, Raise aggressiv; gegen einen Raise Call = flat | ✅ | 0 ms |
| V3-T4 Belastbare Schlussfolgerung erreicht das Range-Modell (Gewicht je Klasse), Hypothese allein nicht | ✅ | 1 ms |
| V3-R6 relevanceCounts: offene Pause (Sicht jetzt) eröffnet virtuell einen Abschnitt | ✅ | 0 ms |
| V3-C1 Spieler-ID-Zwischenspeicher: nach ROLLBACK und neuem Spieler keine geteilten IDs, Löschung trifft nur den Spieler | ✅ | 141 ms |
| V3-C1b Zwei Instanzen: nach Löschung in A liefert B keine fremden Hände für den gelöschten Spieler | ✅ | 24 ms |
| V3-C2 Löschung meldet die Verdichtung ehrlich: offener Leser ⇒ compacted false mit Warnung; ohne Leser true | ✅ | 4.1 s |
| V3-C7 PokerTrainer-Sicherung: Trainingshände werden nicht übernommen und gezählt | ✅ | 16 ms |
| V3-C9/C10 Beschädigte Hand: handsOf/Sicherung überspringen und melden; verifySample prüft every und meldet Versatz | ✅ | 49 ms |
| V3-C13 Neueres SQLite-Layout wird nicht geöffnet und nicht herabgestuft | ✅ | 7 ms |
| V3-C14 remove-hands: keine verwaisten Spieler-Schlüssel | ✅ | 18 ms |
| V3-C6 Gezielte Muster inkrementell = vollständige Neuberechnung (auch nach verspäteter Hand und Löschung) | ✅ | 1.6 s |
| V3-B1 Ohne Gegnerdaten keine Anpassung: adaptive EVs = Basis-EVs auch mit Kalibrator (v2 und ctx) | ✅ | 493 ms |
| V3-B1b Kalibrator je Gegner: ohne Profil Basis-Kalibrator, mit Profilparametern adaptiver Kalibrator | ✅ | 43 ms |
| V3-B3 Regel ctx passt nicht an, wenn der Vorteil unter beiden Grenzvarianten negativ ist | ✅ | 178 ms |
| V3-B4 Preflop-Rollen: kalte Spieler 4-betten selten; P(4-Bet) gegen eine 3-Bet = 1 − (1 − 0,12)(1 − 0,015)³ | ✅ | 55 ms |
| V3-B5 Mehrweg nach Re-Raise: tiefer Stack hinter dem Raiser gibt einen sicheren Split nicht auf (Royal Flush auf dem Board) | ✅ | 25 ms |
| V3-B6 Re-Raise nur mit vollständigem Mindest-Raise; V3-B8 kein Re-Raise gegen ein All-in des Helden | ✅ | 33 ms |
| V3-B7 Re-Raiser in Handlungsreihenfolge: nach UTG-Open re-raist zuerst HJ, dann CO, BTN, SB, BB | ✅ | 71 ms |
| V3-B9 Postflop gegen einen eigenen Raise: feste Re-Raise-Anteile (Setzer 0,06), nicht Raise gegen Bet | ✅ | 18 ms |
| V3-B10 TiltBot: Auslösung genau nach Händen mit Verlust ≥ tiltBB (auch mit Nachkauf), nie nach Gewinnen | ✅ | 309 ms |
| V3-B11 MimicBot passt sich an: aggressiver Tisch ⇒ foldet schwache Hände öfter, blufft seltener | ✅ | 1 ms |
| V3-A2 Unsicherheit nach Pause: lange Pause ohne Verhaltensänderung gilt nicht als „verändert“ | ✅ | 79 ms |
| V3-A4 Gezielte Muster: erzwungener All-in-Call ohne Raise-Möglichkeit ist keine Gelegenheit | ✅ | 1 ms |
| V3-K1 Kalibratoren (Nachtrag 2): isotone Blöcke mit mindestens 50 Reaktionen; nicht übernommene Modelle werden nicht verwendet | ✅ | 4 ms |
| V3-G0 Engine-Version 0.3.0, Kennzeichnung bleibt "model" (keine GTO-Behauptung) | ✅ | 54 ms |
| V3-RR1 Preflop-Open: P(mindestens ein Re-Raise) = 1 − (1 − 0,06)^5 (Basis-3-Bet-Anteil, fünf Gegner ohne Aktion) | ✅ | 64 ms |
| V3-RR2 Postflop Heads-up: Raise-Wahrscheinlichkeit = Basisanteil Raise gegen Bet (0,08), nach Check = Check-Raise (0,08) | ✅ | 43 ms |
| V3-RR3 Re-Raise-Modell aus ⇒ keine Re-Raises; mit den Nuts ist jede Bet mit Modell mindestens so viel wert und der Held callt den Re-Raise | ✅ | 38 ms |
| V3-RR4 Gesplitteter Pot (Royal Flush auf dem Board): Re-Raises ändern den EV nicht (Prüfrunde 3, S-H2, mit Re-Raise-Modell) | ✅ | 16 ms |
| V3-RR5 Heads-up: Fold-Wahrscheinlichkeit des Gegners = P(alle folden); Fold + Raise ≤ 1 | ✅ | 20 ms |
| V3-C1 Kalibrierungsschnittstelle: konstanter Kalibrator p = 0,3 ⇒ Fold-Wahrscheinlichkeit des Gegners ≈ 0,3 | ✅ | 42 ms |
| V3-RB1 Regel "ctx": wenige Beobachtungen ⇒ unsicher; stabile, gut beobachtete Gegner ⇒ stabil | ✅ | 0 ms |
| V3-RB2 Regel "ctx" liefert P(Vorteil > 0) und Sicherheitsforderung; Basismodus unverändert | ✅ | 47 ms |
| V3-F1 Neue Gegnerfamilien: keine Regelverstöße, Zustand bleibt über Hände erhalten (TiltBot, MimicBot) | ✅ | 227 ms |
| V3-P2 Bestätigungspool test4: neue Spieler-IDs, kein Typ-/Parametersatz aus einem anderen Pool (auch nicht test3) | ✅ | 2 ms |
| V3-P1 Pools: keine Spieler-ID in zwei Pools; test3 teilt keinen Typ-/Parametersatz mit Entwicklung oder Validierung | ✅ | 3 ms |
| V4-R1 Tischblöcke = durchgehender Lauf (Hand für Hand), Lücken und Überschneidungen ⇒ Abbruch | ✅ | 2.0 s |
| V4-D1 Zweite Instanz: Löschen und Neuanlage desselben Spielers in A ⇒ B liefert die neuen Hände (kein veralteter Spieler-ID-Zwischenspeicher außerhalb der Sperre) | ✅ | 73 ms |
| V4-D2 Zweite Instanz: Profil-Zwischenspeicher von B folgt Löschung und Neuanlage in A (kein gelöschtes Profil mit Klarnamen aus dem Speicher) | ✅ | 28 ms |
| V4-D3 Layout 2 ohne AUTOINCREMENT (Entwicklungsstand cae3b43): beim Öffnen mit geprüfter Sicherung repariert; danach keine Wiederverwendung freigegebener Spieler-IDs | ✅ | 53 ms |
| V4-D4 Fehlerinjektion an fünf Stellen eines Schreibabschnitts, dazwischen legt eine zweite Instanz neue Spieler an: eindeutige IDs, Ergebnis = Referenz ohne Fehler | ✅ | 575 ms |
| V4-D5 Speicher direkt (ohne Sperre) und zweite Instanz: handIdsOf liest nach Löschen und Neuanlage frisch; ROLLBACK im direkten Schreiben hinterlässt keine IDs | ✅ | 17 ms |
| V4-E1 canonicalPair: zeichengleich zu canonical(h) und dem Prüfsummentext von contentHash – simulierte Hände, Hände mit Import-Metadaten, Sonderfälle, 3.000 Zufallsobjekte | ✅ | 68 ms |
| V4-E2 sha256 (Node, synchron) = WebCrypto für Zufallstexte mit Unicode, einzelnen Ersatzzeichen und Länge 0 | ✅ | 38 ms |
| V4-E3 Gespeicherte Rohdaten nach dem beschleunigten Import: json = canonical(Hand), hash = contentHash(Hand) je Datensatz (unabhängig berechnet) | ✅ | 76 ms |
| V4-M1 Migration eines mit PAI 0.2.0 angelegten Speichers: geprüfte Sicherung davor (Datei und Rohsicherung), Rohdaten bytegleich, Lebenszeit-Kennzahlen gleich, Hypothese erhalten, Profile Format 2, verify ok | ✅ | 680 ms |
| V4-M2 Abbruch während der Sicherung vor der Migration: keine unvollständige .bak, nur .<pid>.tmp; nächstes Öffnen migriert mit neuer geprüfter Sicherung und meldet die Reste | ✅ | 579 ms |
| V4-M3 Zwei Prozesse öffnen gleichzeitig einen 0.2.0-Speicher: genau eine Migration, beide öffnen fehlerfrei, eine Sicherung | ✅ | 668 ms |
| V4-B1 Sicherung und Wiederherstellung (SQLite → Datei → SQLite): Prüfsumme und Rohdaten gleich, Profile gleich, zweite Sicherung inhaltsgleich; Manipulationen abgelehnt | ✅ | 202 ms |
| V4-L1 Gezielte Löschung (beide Modi): Klarname physisch entfernt, WAL leer, andere Spieler unverändert bzw. = Referenz, keine verwaisten Datensätze | ✅ | 108 ms |
| V4-S1 Öffnen/Schließen 60-mal mit kleinen Lieferungen: keine offenen Dateideskriptoren, keine liegengebliebenen Sperren, Datei wächst je Hand gleichmäßig, Ergebnis = Referenz | ✅ | 2.1 s |
| V4-P1 Profile hängen nicht von Neustarts ab: Fortschreiben nach JSON-Rundreise je Lieferung = Neuberechnung in einem Durchlauf; keine NaN/Infinity, keine Relevanz-Sicht für af | ✅ | 2.2 s |
| V4-P2 Migration Speicherformat 2 → 3: Sicherung davor, Rohdaten unverändert, Profile neu berechnet (ohne af-Relevanz) | ✅ | 791 ms |
| V4-P1 test5: 10 Besetzungen à 5 Gegner, 50 eindeutige neue Spieler-IDs mit eigenem Präfix | ✅ | 2 ms |
| V4-P1 test5: keine Signatur aus POOLS, POOLS03, POOLS04 oder den ML-Gruppen (roh und nach Standardwerten) | ✅ | 43 ms |
| V4-P1 test5: Zusammensetzung (alle Familien und ParamAgent-Typen mehrfach, veränderliche Gegner, tighte Besetzung) | ✅ | 1 ms |
| V4-P1 test5: je Besetzung 200 Hände im Simulator (Held = Simulator-Bot) ohne Regelverstöße und Chip-Fehler | ✅ | 303 ms |
| I1 Sicherung Version 3 aus PokerTrainer 2.3.0: alle Hände, Prüfsumme ok, keine Coach-/Lern-/Seed-Daten übernommen | ✅ | 7 ms |
| I2 Prüfsumme: Veränderung wird gemeldet (Hände weiter einzeln geprüft); fehlende Prüfsumme; Version 4 abgelehnt; Version 2 lesbar | ✅ | 24 ms |
| I3 Ereignisstrom 2.3.0: alle vollständigen Entscheidungen, Regel-Engine-Abgleich ohne Abweichung, Ereignis nur aus Positivliste | ✅ | 5 ms |
| I4 Kanaltrennung: Inhalt des Trainer-Kanals und Trainer-Gegnerwerte haben keinen Einfluss; nichts davon in der Ausgabe | ✅ | 88 ms |
| I5 Lecks und Widersprüche werden je Entscheidung mit Grund abgelehnt; Datei-Fehler verwerfen die Datei | ✅ | 80 ms |
| I6 Ereignisstrom und Sicherung derselben Hände ergeben dieselben Entscheidungsereignisse (zwei Exportwege) | ✅ | 8 ms |
| I7 Unabhängigkeit: PAI-Quellen importieren nur eigene Module und greifen nicht auf die Trainer-Laufzeit zu | ✅ | 4 ms |
| V4-M1a Eingefrorene Kopie 0.3.0 ist bis auf die Importpfade das Original (SHA-256 aus Commit 0ceda36) | ✅ | 1 ms |
| V4-M1b Verhalten unverändert: Fingerabdrücke 0.3.0 (vor der Änderung erzeugt) und Vergleich nach JEDER Hand mit 0.3.0 | ✅ | 1.3 s |
| V4-M2 ρmin = min(1, kleinste untere 97,5-%-Grenze der Auswahlkalibrierung), abgerundet; Grenze π0″ | ✅ | 1 ms |
| V4-M3 Obere Grenze: E steigt in q, Entscheidung ⇔ korrigierte Grenze < π0, geschlossene Form bei k = 0 | ✅ | 32 ms |
| V4-M4 Ausschluss-Status: 33 Fälle ohne Limp ⇒ ausgeschlossen, nicht haftend, bestehender Status unberührt | ✅ | 1 ms |
| V4-M5 Exakte Rechnung: dynamische Programmierung = vollständige Aufzählung mit dem Tracker; Ville-Grenzen | ✅ | 132 ms |
| V4-M6 Aufdeckregel „gewinner“ aus allen Showdown-Karten = generate({muckLoser: true}); Spiel identisch | ✅ | 230 ms |
| V4-M7 Pausen: gezielte Muster sind zeitunabhängig (365 Tage Pause ändern Status, E-Werte und Ausschluss nicht) | ✅ | 281 ms |
| V4-M8 Bericht: evidence je Muster, Fallzahlen konsistent mit der Beleglage, keine Karten ⇒ „unzureichende Daten“ | ✅ | 208 ms |
| V4-ML1: maskFeatures ist bitgleich zu featurize mit leerem, Gedächtnis- und kennzahlenlosem Profil | ✅ | 65 ms |
| V4-ML2: FrozenRowBuilder – Zeilen 1:1, ohne Einfrieren identisch, eingefrorenes Profil = erste k Hände (keine Leckage), k = 0 = leeres Profil | ✅ | 814 ms |
| V4-ML3: ECE mit Mindestblockgröße – handgerechnete Beispiele, Gewichte | ✅ | 1 ms |
| V4-ML4: Permutation innerhalb gleicher Maske; Modell ohne Merkmalsnutzung ⇒ Wichtigkeit exakt 0; genutztes Merkmal ⇒ > 0 | ✅ | 215 ms |
| V4-ML5: Trainings-Seed für gbm und forest – ohne Seed exakt wie bisher, verschiedene Seeds ⇒ verschiedene Modelle | ✅ | 277 ms |
| V4-ML5b: Abgeleitete Datensätze erben den Klassen-Zwischenspeicher (_bins) nicht – Baum-Training auf Teildaten korrekt | ✅ | 123 ms |
| V4-ML6: Modellregister unverändert (gbm-v6 aktiv, Gewichte unverändert), Rückkehr möglich, Kandidaten nicht übernehmbar; ensemble-v8 aus 0.2.0 ladbar | ✅ | 79 ms |
| V4-ML7: Gruppe fresh04 – Größe aus dem Code, Spieler disjunkt zu allen Gruppen des Modus v03, eigener Seed | ✅ | 5 ms |
| V4-ML8: Ergebnis analysis.json – alle Schritte, gleiche Werkzeugfassung, Prüfsummen wie 0.3.0, Register unverändert, kein Modell aktiviert | ✅ | 4 ms |
| V4-N1 Konfiguration: Rückfall ohne ML ist validiert, ohne ML-Modell und sonst gleich dem Standard | ✅ | 1 ms |
| V4-N2 Modell fehlt, beschädigt, ungültig, inkompatibel oder Register fehlt ⇒ Coach entscheidet mit FALLBACK (wie ganz ohne ML) | ✅ | 389 ms |
| V4-U1 Vergleichsdaten der Oberfläche entsprechen genau den vorhandenen Ergebnisdateien (node tools/ui-vergleich.js) | ✅ | 12 ms |
| V4-U2 Analysehistorie: gespeicherter Auszug enthält Strategie, ML-Modell und Rückfall je Entscheidung und behält frühere Sitzungen | ✅ | 85 ms |
| V4-U3 Moduldokumentation A–K: zehn Pflichtpunkte (Zweck … Offene Punkte) in jeder Moduldatei, mit Inhalt (tools/module-docs.js) | ✅ | 3 ms |
| V4-U4 Prüfbefund B4: Anzeige folgt result.config – geladenes, aber anderes ML-Modell ⇒ „Rückfall ohne ML (validiert …)“, nie „ML aktiv“ | ✅ | 19 ms |
| V4-U4b Worker meldet die Konfiguration der Engine (engine) mit jeder Antwort; die Oberfläche leitet die Strategie nicht aus dem Ladezustand ab | ✅ | 1 ms |
| V4-U5 Beleglage: Fälle seit der Schlussfolgerung und letzter bestätigender Fall; „unzureichende Daten“ getrennt von „ausgeschlossen“ | ✅ | 2 ms |
| V4-U6 Versionsübersicht: 0.1.0–0.3.0 nur aus Ergebnisdateien, 0.4.0 „ausstehend“ ohne Zahlen bis eine Ergebnisdatei test5 vorliegt | ✅ | 7 ms |
| V4-P0 val04: 30 neue Spieler-IDs, kein Typ-/Parametersatz aus einem bisherigen Pool | ✅ | 6 ms |
| V4-A1 entartete Reihen (SD 0): kein Abbruch, H1 belegt bei identischer Strategie, H2 nicht belegt bei identischem Rückfall | ✅ | 51 ms |
| V4-A2 vorab festgelegte Tischzahlen, Pools und Besetzungen werden erzwungen | ✅ | 135 ms |
| V4-A3 nicht endliche Werte in Rohreihen führen zum Abbruch (Vergleichs- und Ablationswerkzeug) | ✅ | 41 ms |
| V4-A4 Kalibrierungsmerkmale mit „=“ im Wert werden am ersten „=“ getrennt (Laufzeit und Anpassung gleich) | ✅ | 2 ms |
| V4-A5 fit.js überschreibt keine Berichte früherer Versionen und führt mit der Zieldatei zusammen | ✅ | 27 ms |
| V4-A7 Holm-angepasstes Intervall wird zum Niveau 1 − 2·Stufe ausgegeben; H1L über Besetzungen ist Freigabebedingung | ✅ | 42 ms |
| V4-A8 t-Quantil auch für extreme p genau (relative Abbruchschranke) | ✅ | 3 ms |
| V4-A9 gezielte Muster: belastbar und zugleich ausgeschlossen wird als „widersprüchlich“ berichtet | ✅ | 0 ms |
| V4-B1 Messwerkzeug und Coach verwenden für jede Konfiguration denselben Kalibrator | ✅ | 159 ms |
| V4-B2 Profil gleich den Basiswerten ⇒ keine Anpassung und gleiche Fold-Werte, auch mit einem Kalibrator nur für das Basismodell | ✅ | 138 ms |
| V4-B3 Coach: falsche ML-Version (z. B. bayes-v1 aktiv) oder Bayes-Rückfall ⇒ Rückfallkonfiguration ohne ML | ✅ | 55 ms |
| V4-B5 ML-Brücke: Vorhersagefehler zur Laufzeit ⇒ keine ML-Schätzung, Fehler gezählt | ✅ | 1 ms |
| V4-C1 H-1: ML-Profile nach „Neuladen“ (Aufbau aus gespeicherten Händen) = durchgehende Sitzung | ✅ | 219 ms |
| V4-C2 M-2: Dubletten (erneuter Import) zählen nicht doppelt | ✅ | 96 ms |
| V4-C3 M-1: Modelle, die nicht zum Merkmalscode passen, werden abgewiesen; Fingerabdruck der Merkmalsreihenfolge | ✅ | 25 ms |
| V4-C4 H-2: keine Platzhalter in den freigaberelevanten Dokumenten | ✅ | 0 ms |
| V4-D-H1 Rohform-Sicherung mit verdeckten Karten (oracle) wird abgelehnt – aktuelle und ältere Speicherversion; verify meldet oracle | ✅ | 25 ms |
| V4-D-M1 Löschung und Pseudonymisierung entfernen Klarnamen aus Zusatzfeldern und Dateinamen | ✅ | 22 ms |
| V4-D-M3 Migration ohne Rückruf: SQLite legt vorher eine Dateisicherung an; nicht flüchtiger Speicher ohne Sicherung verweigert | ✅ | 54 ms |
| V4-E1 H-1: Nachbewertung einer nicht angebotenen Größe ändert die angezeigte Empfehlung nicht | ✅ | 173 ms |
| V4-E2 M-1: Worker verarbeitet ein/aus/ein der ML-Schätzung nacheinander; Aufbau ersetzt Profile; frühe Hände gehen nicht verloren | ✅ | 282 ms |
| V4-S1 studentTUpperTail = scipy.stats.t.sf (relativ < 1e-9) | ✅ | 1 ms |
| V4-SC1 Unabhängigkeit: Validator-Dateien importieren nur einander (keine PAI-Module, keine Laufzeitabhängigkeit) | ✅ | 4 ms |
| V4-SC2 Handbewertung: 5-Karten-Vollenumeration = geschlossene Kombinatorik, 7.462 Klassen; Randfälle; Ordnung wie PAI | ✅ | 295 ms |
| V4-SC3 Exakte Equity als Bruch: von Hand gezählte Outs, Board-Split, Ablehnung zu großer Fälle | ✅ | 3 ms |
| V4-SC4 Side Pots: von Hand gerechnete Fälle, Chip-Erhaltung in Zufallshänden | ✅ | 17 ms |
| V4-SC5 Regeln: von Hand begründete Fälle (TDA-Wiedereröffnung, BB-Option, kurzer BB) und Proben unzulässiger Aktionen | ✅ | 8 ms |
| V4-SC6 Entscheidung gegen exakte Werte: EV je Alternative von Hand, EV-Verlust, Regelfehler, Rechenfehler | ✅ | 2 ms |
| V4-SC7 Format: pai.benchmark/2 abwärtskompatibel lesbar, Siegel nachgerechnet, Referenzfall /3 versiegelt, defekte Zeile gemeldet | ✅ | 52 ms |
| V4-SC8 Datensatzprüfung: PAI-Referenzdatensätze ohne Befund; Lecks (Text, Zahlen, Board, Schlüssel) werden erkannt | ✅ | 88 ms |
| V4-SC9 Statistik: t-Quantile (A&S-Reihen) gegen Tabellenwerte und PAI, Holm, Normalverteilung, Nichtunterlegenheit | ✅ | 8 ms |
| V4-SC10 Kalibrierung: Brier/Log Loss von Hand, ECE mit Mindestblockgröße, verzerrter Kontext wird erkannt | ✅ | 7 ms |
| V4-SC11 Reproduzierbarkeit: gleiche Seeds ⇒ gleiche Siegel; anderer Seed ⇒ andere Fälle | ✅ | 52 ms |
| V4-SC12 Fehlerklassen: Befund nur mit Nachweis, Schweregrad nach EV-Verlust, unvollständiger Lauf | ✅ | 0 ms |

## 2. Abgleich mit unabhängigen Referenzen (`npm run test:reference`)

Datum 2026-11-28 12:47, Dauer 27 s, Gesamt: ✅ bestanden.

| ID | Prüfung | Ergebnis | Detail |
|---|---|---|---|
| C9 | Statistische Funktionen gegen scipy (je 300 Zufallsfälle) | ✅ bestanden | betaInc 1.5e-13, betaQuantile 2.0e-14, normalQuantile 1.9e-14, normalCdf 1.9e-15, wilson 1.1e-16, binomialUpper 1.2e-13, binomialLower 8.2e-14 |
| C9b | Randbereiche: relativer Fehler gegen scipy | ✅ bestanden | binomialLower 1.1e-12, binomialUpper 2.9e-13, normalCdf 4.2e-15, normalQuantile 4.8e-11 |
| C4 | Exakte Heads-up-Equity gegen eval7-Enumeration (20 Matchups) | ✅ bestanden | größte Abweichung 1.11e-16, Fehler 0 |
| C5 | Exakte Multiway-Equity gegen Python-Enumeration (6 Matchups, inkl. 3-Wege-Preflop) | ✅ bestanden | größte Abweichung 0.00e+00 |
| C10 | Exakte Range-gegen-Range-Equity gegen Python-Enumeration (5 Fälle) | ✅ bestanden | größte Abweichung 5.55e-17 |
| C3a | Ordnung gegen phevaluator (1.000.000 Hände; ≙ alle Paarvergleiche) | ✅ bestanden | 0 Ordnungsverletzungen zwischen 4798 Rangklassen, 2.2 s |
| C3b | Ordnung gegen treys (200.000 Hände) | ✅ bestanden | 0 Ordnungsverletzungen zwischen 4715 Rangklassen |

## 3. Langläufer (`npm run test:long`)

### C2 – 7-Karten-Vollenumeration (133.784.560 Hände)

✅ bestanden · 2026-11-28T13:16:37.084Z · Node v22.23.5, linux/x64, Version 0.4.0-dev · Laufzeit 2.5 s

```json
{
 "counts": [
  23294460,
  58627800,
  31433400,
  6461620,
  6180020,
  4047644,
  3473184,
  224848,
  41584
 ],
 "expected": [
  23294460,
  58627800,
  31433400,
  6461620,
  6180020,
  4047644,
  3473184,
  224848,
  41584
 ],
 "total": 133784560,
 "seconds": 2.5
}
```

### C11 – Performance Equity

✅ bestanden · 2026-11-28T13:16:39.950Z · Node v22.23.5, linux/x64, Version 0.4.0-dev · Laufzeit 2.9 s

```json
{
 "exactHUPreflop": {
  "runs": 15,
  "medianMs": 157.9,
  "p95Ms": 204.6
 },
 "monteCarlo10k": {
  "runs": 40,
  "medianMs": 4,
  "p95Ms": 14.1
 },
 "monteCarlo10k3way": {
  "runs": 20,
  "medianMs": 6.2,
  "p95Ms": 10.2
 }
}
```

### A1 – Simulator-Invarianten (≥ 100.000 Hände, 6er und 9er mit Ante)

✅ bestanden · 2026-11-28T13:16:47.394Z · Node v22.23.5, linux/x64, Version 0.4.0-dev · Laufzeit 7.4 s

```json
{
 "hands": 120000,
 "invalid": 0,
 "violations": 0,
 "chipErrors": 0,
 "showdowns": 37429,
 "allIns": 6150,
 "errors": [],
 "seconds": 7.4
}
```

### D2 – Kennzahlen gegen Simulator-Wahrheit (20.000 gegen 200.000 Hände)

✅ bestanden · 2026-11-28T13:17:08.548Z · Node v22.23.5, linux/x64, Version 0.4.0-dev · Laufzeit 21.2 s

```json
{
 "pairs": 189,
 "covered": 183,
 "coverage": 0.9683,
 "misses": [
  "sim/d0 foldToCbetTurn: Stichprobe 0.210 [0.155, 0.277], Wahrheit 0.301",
  "sim/d4 fourBet: Stichprobe 0.116 [0.097, 0.139], Wahrheit 0.143",
  "sim/d4 fourBetOpener: Stichprobe 0.195 [0.163, 0.232], Wahrheit 0.237",
  "sim/d4 foldToCbetTurn: Stichprobe 0.074 [0.045, 0.121], Wahrheit 0.126",
  "sim/d5 donkFlop: Stichprobe 0.074 [0.062, 0.089], Wahrheit 0.060",
  "sim/d5 wtsd: Stichprobe 0.724 [0.712, 0.735], Wahrheit 0.704"
 ]
}
```

### D11 – Skalierung: 5.000 Profile, 100.000 Hände (SQLite)

✅ bestanden · 2026-11-28T13:19:22.484Z · Node v22.23.5, linux/x64, Version 0.4.0-dev · Laufzeit 133.9 s

```json
{
 "profiles": 5000,
 "hands": 100000,
 "generateSeconds": 5.2,
 "ingestSeconds": 108.4,
 "ingestPerHandMs": 1.084,
 "profileColdMs": {
  "median": 1.189,
  "p95": 1.627
 },
 "profileWarmMs": {
  "median": 0.821,
  "p95": 1.117
 },
 "handHistoryMs": {
  "median": 3.12,
  "p95": 17.84
 },
 "verifySeconds": 14.3,
 "verifyOk": true,
 "dbMB": 106.2
}
```

### E3 – Strategiewechsel-Erkennung (20 Wechsler, 200 stationär)

✅ bestanden · 2026-11-28T13:20:06.600Z · Node v22.23.5, linux/x64, Version 0.4.0-dev · Laufzeit 44.1 s

```json
{
 "shiftPlayers": 20,
 "detected": 19,
 "recall": 0.95,
 "stationaryPlayers": 200,
 "falseAlarms": 1,
 "falseAlarmRate": 0.005,
 "falseAlarmCI95": [
  0.0009,
  0.0278
 ],
 "handsPerPlayer": 3000,
 "details": [
  "Fehlalarm sim/stat155: wtsd (2LLR 22.03 > 21.47, Δ 0.148)",
  "nicht erkannt sim/chg16"
 ]
}
```

### E4 – Automatische Mustersuche (84 Musterspieler, 84 Zufallsspieler)

✅ bestanden · 2026-11-28T13:24:32.765Z · Node v22.23.5, linux/x64, Version 0.4.0-dev · Laufzeit 266.2 s

```json
{
 "strictUpperBoundMet": false,
 "randomFindingCI95": [
  0.0066,
  0.0827
 ],
 "handsPerTable": 20000,
 "patternPlayers": 84,
 "found": 84,
 "recall": 1,
 "randomPlayers": 84,
 "randomWithFinding": 2,
 "randomFindingRate": 0.023809523809523808,
 "testsTotal": 967211,
 "notes": [
  "sim/rnd92: In Situation Turn/gegen Bet mit pos=UTG & ip=true: raise 24 % statt 13 % (n = 303 gegen 2318) (q 2.47e-2)",
  "sim/rnd110: In Situation Preflop/nach Limp, Check möglich mit nOppB=3+: check 37 % statt 62 % (n = 81 gegen 1326) (q 1.30e-2)"
 ]
}
```

### G1 – Basismodell vs. adaptives Modell gegen bekannte Wahrheit

ℹ️ Auswertung · 2026-11-28T13:24:39.930Z · Node v22.23.5, linux/x64, Version 0.4.0-dev · Laufzeit 7.2 s

```json
{
 "kind": "Auswertung (kein Abnahmekriterium)",
 "method": "model",
 "withPattern": {
  "scenarios": 30,
  "decisionsDiffer": 0,
  "meanEvShiftCallBB": 0.084,
  "meanEvShiftIsoBB": -0.334,
  "lossBaseBB": 0,
  "lossAdaptiveBB": 0,
  "rows": [
   "2h2d 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "2h2d 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "2h2d 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "3h3d 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "3h3d 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "3h3d 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "4h4d 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "4h4d 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "4h4d 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "5h5d 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "5h5d 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "5h5d 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "6h6d 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "6h6d 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "6h6d 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "7h7d 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "7h7d 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "7h7d 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "8h8d 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "8h8d 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "8h8d 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "Ah5h 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "Ah5h 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "Ah5h 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "KhJd 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "KhJd 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "KhJd 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "Th9h 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "Th9h 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "Th9h 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)"
  ]
 },
 "patternGone": {
  "scenarios": 30,
  "decisionsDiffer": 0,
  "meanEvShiftCallBB": 0.084,
  "meanEvShiftIsoBB": -0.334,
  "lossBaseBB": 0,
  "lossAdaptiveBB": 0,
  "rows": [
   "2h2d 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "2h2d 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "2h2d 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "3h3d 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "3h3d 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "3h3d 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "4h4d 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "4h4d 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "4h4d 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "5h5d 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "5h5d 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "5h5d 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "6h6d 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "6h6d 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "6h6d 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "7h7d 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "7h7d 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "7h7d 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "8h8d 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "8h8d 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "8h8d 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "Ah5h 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "Ah5h 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "Ah5h 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "KhJd 20BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "KhJd 40BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adaptiv iso-raise (Verlust 0.00)",
   "KhJd 100BB: wahr iso-raise, Basis iso-raise (Verlust 0.00), adap
```

### E6 – Nullsimulation der Hypothesenprüfung (400 Läufe)

✅ bestanden · 2026-11-28T13:24:55.419Z · Node v22.23.5, linux/x64, Version 0.4.0-dev · Laufzeit 15.5 s

```json
{
 "runs": 400,
 "statusAtEnd": {
  "nicht bestätigt": 385,
  "gestützt": 7,
  "widerlegt": 8
 },
 "supportedRate": 0.0175,
 "supportedCI95": [
  0.0085,
  0.0357
 ],
 "everSupportedRate": 0.0175,
 "everSupportedCI95": [
  0.0085,
  0.0357
 ]
}
```

### AX – Regel-Querprüfung gegen die PokerTrainer-Engine (3.000 Hände)

✅ bestanden · 2026-11-28T13:24:56.718Z · Node v22.23.5, linux/x64, Version 0.4.0-dev · Laufzeit 1.3 s

```json
{
 "pokertrainer": {
  "hands": 3000,
  "errors": 0,
  "showdowns": 967,
  "sidePots": 49,
  "splitPots": 22,
  "allIns": 701
 },
 "imported": 3000,
 "rejected": 0,
 "firstErrors": []
}
```

## 4. Strategische Validierung (präregistriert, `docs/STRATEGIE_VALIDIERUNG.md`)

Laufplan und Kriterien: `docs/STRATEGIE_VALIDIERUNG.md` (mit Nachtrag 1); Bewertung je Kriterium: `docs/STRATEGIE_BERICHT.md`. R2 (Engine 0.2.0) wurde nach Prüfrunde 3 abgebrochen (Teilausgaben `strategy/R2*-abgebrochen.log`); R3 (1.000.000 Hände je Variante) nicht ausgeführt.

### R1 (Pool test, Engine 0.2.0, 10 × 1.000 Hände)

Pool `test`, 10 Tische × 1000 Hände, 600 Stichproben je Entscheidung, Blöcke à 250 Hände, Datum 2026-11-26T23:52:28.109Z.

| Variante | BB/100 | 95-%-KI | SD/Hand | Entscheidungen | ungültig | unzulässig | Chip-Fehler | angepasst | ms p95 / max | River-Fehlerrate | Fold-Vorhersage (vorhergesagt / beobachtet, Brier) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| tag | 57.0 | [26.6; 87.4] | 16.4 | 0 | 0 | 0 | 0 | 0 | – | – | – |
| pai-010 | 45.7 | [8.7; 82.7] | 22.7 | 2041 | 0 | 0 | 0 | 0 | 3.97 / 28.3 | – | – |
| pai-base | 124.2 | [75.6; 172.7] | 26.3 | 15683 | 0 | 0 | 0 | 0 | 5.29 / 23.8 | 22.2 % (293) | 0.397 / 0.2637, 0.2086 |
| pai-adaptive | 145.3 | [95.1; 195.4] | 24.8 | 14723 | 0 | 0 | 0 | 2990 | 16.23 / 47.2 | 17.5 % (245) | 0.4011 / 0.2815, 0.2134 |
| pai-robust | 168.8 | [119.5; 218.2] | 25.6 | 15415 | 0 | 0 | 0 | 667 | 16.2 / 56.6 | 17.0 % (294) | 0.4004 / 0.2712, 0.2113 |
| pai-robust-ml | 209.4 | [160.9; 257.9] | 25.6 | 15694 | 0 | 0 | 0 | 1879 | 16.33 / 84.6 | 17.1 % (299) | 0.3818 / 0.3007, 0.216 |

| Gepaarter Vergleich | Differenz BB/100 | 95-%-KI |
|---|---|---|
| pai-010 − tag | -11.3 | [-44.7; 22.1] |
| pai-base − tag | 67.2 | [21.6; 112.8] |
| pai-adaptive − tag | 88.3 | [34.0; 142.6] |
| pai-robust − tag | 111.9 | [62.1; 161.7] |
| pai-robust-ml − tag | 152.4 | [102.6; 202.2] |
| pai-robust − pai-base | 44.7 | [12.3; 77.1] |
| pai-adaptive − pai-base | 21.1 | [-29.6; 71.8] |
| pai-robust-ml − pai-robust | 40.5 | [1.4; 79.7] |

BB/100 je Tisch:

| Tisch | Gegner | tag | pai-010 | pai-base | pai-adaptive | pai-robust | pai-robust-ml |
|---|---|---|---|---|---|---|---|
| 0 | t1,t2,t3,t4,t5 | 13.8 | -16.3 | 208.6 | 211.3 | 208.1 | 325.8 |
| 1 | u1,u2,u3,u4,u5 | 81.2 | 88.1 | 153.4 | 158.6 | 234.4 | 264.6 |
| 2 | t1,t2,t3,t4,t5 | 68.2 | 190.7 | -72.3 | 86.5 | 35.1 | 49.9 |
| 3 | u1,u2,u3,u4,u5 | 49.6 | -9.4 | 196.7 | 166.2 | 170.7 | 287.8 |
| 4 | t1,t2,t3,t4,t5 | 81.3 | 18.5 | 183.0 | 197.4 | 262.8 | 280.9 |
| 5 | u1,u2,u3,u4,u5 | -38.3 | -81.8 | 69.0 | 103.0 | 84.7 | 133.0 |
| 6 | t1,t2,t3,t4,t5 | 104.3 | 126.9 | 154.0 | 159.9 | 152.4 | 130.1 |
| 7 | u1,u2,u3,u4,u5 | 119.6 | 38.4 | 162.0 | 201.6 | 207.8 | 301.4 |
| 8 | t1,t2,t3,t4,t5 | 65.5 | 66.4 | 21.3 | 34.4 | 113.1 | 74.6 |
| 9 | u1,u2,u3,u4,u5 | 24.5 | 35.1 | 165.9 | 133.6 | 219.3 | 245.7 |

### R1b (Pool test, Engine 0.2.1, 10 × 1.000 Hände)

Pool `test`, 10 Tische × 1000 Hände, 600 Stichproben je Entscheidung, Blöcke à 250 Hände, Datum 2026-11-27T00:48:50.051Z.

| Variante | BB/100 | 95-%-KI | SD/Hand | Entscheidungen | ungültig | unzulässig | Chip-Fehler | angepasst | ms p95 / max | River-Fehlerrate | Fold-Vorhersage (vorhergesagt / beobachtet, Brier) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| tag | 57.0 | [26.6; 87.4] | 16.4 | 0 | 0 | 0 | 0 | 0 | – | – | – |
| pai-010 | 45.7 | [8.7; 82.7] | 22.7 | 2041 | 0 | 0 | 0 | 0 | 6 / 44.1 | – | – |
| pai-base | 139.9 | [97.0; 182.8] | 25.7 | 15722 | 0 | 0 | 0 | 0 | 8.01 / 31.4 | 25.7 % (265) | 0.3975 / 0.2637, 0.2085 |
| pai-adaptive | 153.7 | [101.1; 206.3] | 24.7 | 14802 | 0 | 0 | 0 | 3009 | 25.32 / 82.5 | 19.9 % (216) | 0.4029 / 0.2804, 0.2117 |
| pai-robust | 179.2 | [133.9; 224.5] | 25.7 | 15475 | 0 | 0 | 0 | 666 | 24.65 / 87.4 | 20.8 % (264) | 0.4005 / 0.2714, 0.211 |
| pai-robust-ml | 207.8 | [160.9; 254.7] | 25.4 | 15679 | 0 | 0 | 0 | 1177 | 26.08 / 74.4 | 22.1 % (240) | 0.3923 / 0.2856, 0.2072 |

| Gepaarter Vergleich | Differenz BB/100 | 95-%-KI |
|---|---|---|
| pai-010 − tag | -11.3 | [-44.7; 22.1] |
| pai-base − tag | 83.0 | [39.0; 126.9] |
| pai-adaptive − tag | 96.7 | [42.7; 150.8] |
| pai-robust − tag | 122.2 | [76.5; 167.9] |
| pai-robust-ml − tag | 150.8 | [103.4; 198.2] |
| pai-robust − pai-base | 39.2 | [5.2; 73.3] |
| pai-adaptive − pai-base | 13.8 | [-30.2; 57.8] |
| pai-robust-ml − pai-robust | 28.6 | [-6.3; 63.5] |
| pai-robust − pai-adaptive | 25.5 | [-16.6; 67.5] |
| pai-robust − pai-010 | 133.5 | [76.3; 190.7] |

BB/100 je Tisch:

| Tisch | Gegner | tag | pai-010 | pai-base | pai-adaptive | pai-robust | pai-robust-ml |
|---|---|---|---|---|---|---|---|
| 0 | t1,t2,t3,t4,t5 | 13.8 | -16.3 | 250.1 | 259.8 | 208.7 | 276.2 |
| 1 | u1,u2,u3,u4,u5 | 81.2 | 88.1 | 160.3 | 155.4 | 244.1 | 270.5 |
| 2 | t1,t2,t3,t4,t5 | 68.2 | 190.7 | -46.5 | 107.6 | 60.4 | 159.4 |
| 3 | u1,u2,u3,u4,u5 | 49.6 | -9.4 | 188.0 | 119.7 | 188.7 | 201.9 |
| 4 | t1,t2,t3,t4,t5 | 81.3 | 18.5 | 148.9 | 215.0 | 248.1 | 261.9 |
| 5 | u1,u2,u3,u4,u5 | -38.3 | -81.8 | 104.7 | 89.6 | 94.4 | 138.3 |
| 6 | t1,t2,t3,t4,t5 | 104.3 | 126.9 | 205.1 | 186.3 | 178.1 | 145.0 |
| 7 | u1,u2,u3,u4,u5 | 119.6 | 38.4 | 162.0 | 197.0 | 207.8 | 291.5 |
| 8 | t1,t2,t3,t4,t5 | 65.5 | 66.4 | 38.0 | 44.2 | 139.5 | 85.7 |
| 9 | u1,u2,u3,u4,u5 | 24.5 | 35.1 | 188.8 | 162.5 | 222.2 | 247.6 |

### R1c (Pool test2, Engine 0.2.1, 10 × 1.000 Hände)

Pool `test2`, 10 Tische × 1000 Hände, 600 Stichproben je Entscheidung, Blöcke à 250 Hände, Datum 2026-11-27T00:48:50.057Z.

| Variante | BB/100 | 95-%-KI | SD/Hand | Entscheidungen | ungültig | unzulässig | Chip-Fehler | angepasst | ms p95 / max | River-Fehlerrate | Fold-Vorhersage (vorhergesagt / beobachtet, Brier) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| tag | 16.6 | [-7.2; 40.3] | 12.8 | 0 | 0 | 0 | 0 | 0 | – | – | – |
| pai-010 | 13.6 | [-12.4; 39.7] | 14.2 | 551 | 0 | 0 | 0 | 0 | 10.44 / 23.9 | – | – |
| pai-base | 56.0 | [12.1; 99.8] | 22.5 | 14591 | 0 | 0 | 0 | 0 | 7.5 / 38.1 | 25.7 % (214) | 0.4348 / 0.3616, 0.2282 |
| pai-adaptive | 85.0 | [38.7; 131.3] | 22.2 | 15233 | 0 | 0 | 0 | 3169 | 23.83 / 79.3 | 28.2 % (255) | 0.4365 / 0.3714, 0.2289 |
| pai-robust | 64.8 | [20.6; 109.1] | 21.7 | 14609 | 0 | 0 | 0 | 264 | 23.54 / 77 | 27.8 % (234) | 0.4368 / 0.367, 0.2286 |
| pai-robust-ml | 83.5 | [51.4; 115.6] | 20.4 | 14803 | 0 | 0 | 0 | 878 | 26.42 / 80.6 | 24.3 % (239) | 0.4396 / 0.3813, 0.2299 |

| Gepaarter Vergleich | Differenz BB/100 | 95-%-KI |
|---|---|---|
| pai-010 − tag | -2.9 | [-15.4; 9.5] |
| pai-base − tag | 39.4 | [-2.0; 80.7] |
| pai-adaptive − tag | 68.4 | [24.6; 112.2] |
| pai-robust − tag | 48.3 | [8.5; 88.0] |
| pai-robust-ml − tag | 67.0 | [32.5; 101.4] |
| pai-robust − pai-base | 8.9 | [-9.3; 27.1] |
| pai-adaptive − pai-base | 29.0 | [-10.7; 68.7] |
| pai-robust-ml − pai-robust | 18.7 | [-6.6; 44.0] |
| pai-robust − pai-adaptive | -20.1 | [-54.9; 14.6] |
| pai-robust − pai-010 | 51.2 | [9.5; 92.9] |

BB/100 je Tisch:

| Tisch | Gegner | tag | pai-010 | pai-base | pai-adaptive | pai-robust | pai-robust-ml |
|---|---|---|---|---|---|---|---|
| 0 | w1,w2,w3,w4,w5 | 26.3 | 24.8 | 117.9 | 140.4 | 121.4 | 106.8 |
| 1 | x1,x2,x3,x4,x5 | 77.3 | 92.8 | 160.0 | 189.3 | 172.8 | 157.1 |
| 2 | w1,w2,w3,w4,w5 | 20.1 | 23.3 | 7.6 | 48.9 | 10.3 | 26.9 |
| 3 | x1,x2,x3,x4,x5 | 37.5 | 9.1 | 197.4 | 127.6 | 192.9 | 189.7 |
| 4 | w1,w2,w3,w4,w5 | 98.7 | 65.9 | 108.9 | 44.3 | 100.5 | 112.4 |
| 5 | x1,x2,x3,x4,x5 | -28.5 | -30.4 | 65.4 | 73.8 | 25.9 | 79.5 |
| 6 | w1,w2,w3,w4,w5 | -35.2 | -35.0 | -19.6 | 101.7 | 19.0 | 39.0 |
| 7 | x1,x2,x3,x4,x5 | 8.4 | 20.1 | -23.0 | 75.8 | 29.7 | 40.1 |
| 8 | w1,w2,w3,w4,w5 | -13.8 | 0.5 | -40.9 | 10.8 | -40.9 | -7.3 |
| 9 | x1,x2,x3,x4,x5 | -25.1 | -34.8 | -14.3 | 37.4 | 16.9 | 91.1 |

### R2c (Pool test2, Engine 0.2.1, 10 × 10.000 Hände, aus drei Teilläufen zusammengeführt)

Pool `test2`, 10 Tische × 10000 Hände, 600 Stichproben je Entscheidung, Blöcke à 250 Hände, Datum 2026-11-27T01:04:55.252Z.

| Variante | BB/100 | 95-%-KI | SD/Hand | Entscheidungen | ungültig | unzulässig | Chip-Fehler | angepasst | ms p95 / max | River-Fehlerrate | Fold-Vorhersage (vorhergesagt / beobachtet, Brier) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| tag | 11.0 | [2.9; 19.2] | 13.0 | 0 | 0 | 0 | 0 | 0 | – | – | – |
| pai-010 | 7.4 | [-1.2; 15.9] | 13.4 | 4302 | 0 | 0 | 0 | 0 | 4.69 / 20.5 | – | – |
| pai-base | 39.3 | [25.2; 53.4] | 22.4 | 146423 | 0 | 0 | 0 | 0 | 7.82 / 72 | 27.2 % (2294) | 0.4351 / 0.3552, 0.229 |
| pai-adaptive | 79.2 | [65.3; 93.1] | 21.6 | 150385 | 0 | 0 | 0 | 33605 | 25.87 / 126 | 25.0 % (2505) | 0.4336 / 0.3806, 0.2313 |
| pai-robust | 67.8 | [54.0; 81.5] | 21.6 | 146874 | 0 | 0 | 0 | 4599 | 51.13 / 482.8 | 25.6 % (2492) | 0.4363 / 0.3642, 0.2299 |
| pai-robust-ml | 87.9 | [74.8; 100.9] | 20.5 | 147498 | 0 | 0 | 0 | 8460 | 53.52 / 1297.2 | 25.6 % (2390) | 0.4374 / 0.3768, 0.2311 |

| Gepaarter Vergleich | Differenz BB/100 | 95-%-KI |
|---|---|---|
| pai-robust − tag | 56.7 | [43.2; 70.3] |
| pai-base − tag | 28.2 | [14.6; 41.9] |
| pai-adaptive − tag | 68.2 | [54.2; 82.2] |
| pai-010 − tag | -3.7 | [-6.7; -0.6] |
| pai-robust-ml − tag | 76.8 | [64.0; 89.7] |
| pai-robust − pai-base | 28.5 | [21.5; 35.5] |
| pai-adaptive − pai-base | 39.9 | [28.3; 51.5] |
| pai-robust − pai-adaptive | -11.4 | [-22.2; -0.6] |
| pai-robust-ml − pai-robust | 20.1 | [12.8; 27.4] |
| pai-robust − pai-010 | 60.4 | [46.8; 74.0] |

BB/100 je Tisch:

| Tisch | Gegner | tag | pai-010 | pai-base | pai-adaptive | pai-robust | pai-robust-ml |
|---|---|---|---|---|---|---|---|
| 0 | w1,w2,w3,w4,w5 | 38.4 | 38.4 | 63.2 | 74.9 | 80.2 | 89.3 |
| 1 | x1,x2,x3,x4,x5 | 19.1 | 17.5 | 42.3 | 120.3 | 91.1 | 101.1 |
| 2 | w1,w2,w3,w4,w5 | 11.6 | 0.3 | 51.4 | 89.0 | 61.9 | 90.0 |
| 3 | x1,x2,x3,x4,x5 | 20.6 | 19.4 | 65.3 | 85.1 | 108.3 | 119.5 |
| 4 | w1,w2,w3,w4,w5 | 12.1 | -0.8 | 39.5 | 57.7 | 44.4 | 60.7 |
| 5 | x1,x2,x3,x4,x5 | 16.5 | 11.6 | 67.8 | 120.7 | 105.7 | 147.0 |
| 6 | w1,w2,w3,w4,w5 | -7.6 | -3.3 | 27.1 | 74.7 | 54.0 | 67.2 |
| 7 | x1,x2,x3,x4,x5 | -4.4 | -7.3 | -2.4 | 63.4 | 39.4 | 67.5 |
| 8 | w1,w2,w3,w4,w5 | 4.6 | 4.5 | 19.9 | 41.8 | 40.8 | 58.5 |
| 9 | x1,x2,x3,x4,x5 | -0.6 | -6.4 | 18.8 | 64.2 | 52.1 | 77.9 |

## 4b. Strategischer Abschlusstest 0.3.0 (Pool `test3`, präregistriert in `docs/STRATEGIE_VALIDIERUNG_0.3.md`)

Auswertung `tools/strategy-compare-03.js`, 2026-11-27T17:03:55.807Z. Primär: Intervall über Tische (t); sekundär: über Besetzungen bzw. Kategorien.

| Variante | BB/100 | 95-%-KI (Tische) | schlechtester Tisch | Entscheidungen | ungültig | unzulässig | Chip-Fehler | angepasst | ms Median / p95 | Fold vorhergesagt / beobachtet |
|---|---|---|---|---|---|---|---|---|---|---|
| tag | 46.3 | [34.3; 58.2] | -16.7 | 0 | 0 | 0 | 0 | 0 | – | – |
| pai-010 | 36.1 | [23.0; 49.1] | -38.1 | 5222 | 0 | 0 | 0 | 0 | 4.19 / 6.67 | – |
| pai-020 | 132.3 | [109.6; 155.0] | 7.3 | 151897 | 0 | 0 | 0 | 11283 | 24.09 / 88.45 | 0.417 / 0.3221 |
| pai-base | -93.0 | [-118.3; -67.7] | -283.3 | 156381 | 0 | 0 | 0 | 0 | 5.75 / 13.08 | 0.4951 / 0.2878 |
| pai-adaptive | 23.2 | [4.8; 41.5] | -76.4 | 152455 | 0 | 0 | 0 | 39182 | 20.17 / 48.08 | 0.4952 / 0.3364 |
| pai-robust | -14.6 | [-30.6; 1.3] | -128.2 | 148547 | 0 | 0 | 0 | 8611 | 28.12 / 69.21 | 0.4979 / 0.3293 |
| pai-ctx | 14.5 | [-4.4; 33.5] | -85.1 | 150089 | 0 | 0 | 0 | 24290 | 28.13 / 69.29 | 0.4989 / 0.3379 |
| pai-robust-ml | 89.8 | [71.0; 108.5] | -9.9 | 142466 | 0 | 0 | 0 | 18833 | 28.05 / 72.82 | 0.4932 / 0.3727 |
| pai-ctx-ml | 111.0 | [91.5; 130.3] | -3.0 | 138325 | 0 | 0 | 0 | 33356 | 28.78 / 73.65 | 0.476 / 0.3999 |

| Vergleich | Differenz BB/100 | 95-%-KI Tische | Urteil | 95-%-KI Besetzungen | je Besetzung/Kategorie |
|---|---|---|---|---|---|
| pai-010 − tag | -10.2 | [-18.5; -1.9] | schlechter | [-29.6; 9.3] nicht unterscheidbar | -4.9 / -67.5 / 0.0 / -5.0 / 0.0 / 0.0 / -4.1 / -0.1 |
| pai-020 − tag | 86.0 | [66.1; 106.0] | besser | [47.4; 124.7] besser | 68.5 / 42.2 / 31.2 / 136.5 / 97.8 / 54.7 / 163.2 / 94.2 |
| pai-base − tag | -139.2 | [-165.4; -113.1] | schlechter | [-197.9; -80.5] schlechter | -119.7 / -150.6 / -41.8 / -175.8 / -234.0 / -182.0 / -175.8 / -34.2 |
| pai-adaptive − tag | -23.1 | [-39.9; -6.3] | schlechter | [-45.1; -1.1] schlechter | -27.9 / -28.8 / -21.2 / -60.1 / -30.4 / -23.5 / 34.9 / -27.7 |
| pai-robust − tag | -60.9 | [-75.7; -46.1] | schlechter | [-81.3; -40.5] schlechter | -76.3 / -111.4 / -39.9 / -70.1 / -51.1 / -52.8 / -47.6 / -38.0 |
| pai-ctx − tag | -31.8 | [-49.4; -14.2] | schlechter | [-62.9; -0.6] schlechter | -48.6 / -64.1 / -0.2 / -78.0 / -18.6 / -54.1 / 35.9 / -26.2 |
| pai-robust-ml − tag | 43.5 | [26.2; 60.9] | besser | [11.4; 75.6] besser | 32.7 / 7.4 / 34.3 / 39.2 / 52.6 / 9.0 / 130.2 / 42.9 |
| pai-ctx-ml − tag | 64.7 | [46.8; 82.6] | besser | [30.6; 98.8] besser | 57.8 / 42.3 / 45.8 / 76.3 / 60.7 / 13.3 / 154.0 / 67.4 |
| pai-robust − pai-base | 78.3 | [53.9; 102.7] | besser | [21.7; 134.9] besser | 43.4 / 39.2 / 1.9 / 105.7 / 182.9 / 129.1 / 128.1 / -3.8 |
| pai-adaptive − pai-base | 116.1 | [87.8; 144.5] | besser | [52.8; 179.4] besser | 91.8 / 121.8 / 20.6 / 115.7 / 203.5 / 158.4 / 210.7 / 6.5 |
| pai-ctx − pai-base | 107.5 | [81.7; 133.3] | besser | [45.1; 169.9] besser | 71.1 / 86.5 / 41.6 / 97.8 / 215.4 / 127.8 / 211.6 / 8.0 |
| pai-ctx − pai-robust | 29.1 | [15.4; 42.9] | besser | [4.6; 53.6] besser | 27.6 / 47.3 / 39.7 / -7.9 / 32.5 / -1.3 / 83.5 / 11.8 |
| pai-ctx − pai-adaptive | -8.7 | [-21.8; 4.5] | nicht unterscheidbar | [-25.7; 8.4] nicht unterscheidbar | -20.7 / -35.3 / 21.0 / -17.9 / 11.8 / -30.6 / 1.0 / 1.5 |
| pai-robust − pai-adaptive | -37.8 | [-56.1; -19.5] | schlechter | [-63.0; -12.6] schlechter | -48.4 / -82.6 / -18.8 / -10.0 / -20.7 / -29.3 / -82.5 / -10.3 |
| pai-robust-ml − pai-robust | 104.4 | [86.3; 122.6] | besser | [74.6; 134.3] besser | 109.0 / 118.8 / 74.2 / 109.2 / 103.7 / 61.9 / 177.8 / 80.8 |
| pai-ctx-ml − pai-ctx | 96.4 | [80.3; 112.5] | besser | [68.7; 124.2] besser | 106.4 / 106.4 / 46.0 / 154.3 / 79.2 / 67.5 / 118.1 / 93.6 |
| pai-ctx-ml − pai-robust-ml | 21.1 | [10.8; 31.6] | besser | [11.0; 31.3] besser | 25.1 / 34.9 / 11.5 / 37.1 / 8.1 / 4.3 / 23.8 / 24.6 |
| pai-robust − pai-020 | -146.9 | [-168.0; -125.9] | schlechter | [-185.9; -108.0] schlechter | -144.7 / -153.6 / -71.1 / -206.6 / -148.9 / -107.6 / -210.9 / -132.2 |
| pai-robust − pai-010 | -50.7 | [-65.9; -35.5] | schlechter | [-60.8; -40.6] schlechter | -71.3 / -43.9 / -39.9 / -65.1 / -51.1 / -52.8 / -43.5 / -37.9 |
| pai-ctx − pai-020 | -117.8 | [-139.0; -96.6] | schlechter | [-159.2; -76.4] schlechter | -117.1 / -106.3 / -31.4 / -214.5 / -116.4 / -108.9 / -127.4 / -120.4 |
| pai-ctx − pai-010 | -21.6 | [-40.7; -2.5] | schlechter | [-51.7; 8.6] nicht unterscheidbar | -43.7 / 3.4 / -0.2 / -73.0 / -18.6 / -54.1 / 39.9 / -26.1 |
| pai-robust-ml − pai-020 | -42.5 | [-58.4; -26.7] | schlechter | [-65.7; -19.3] schlechter | -35.7 / -34.8 / 3.1 / -97.4 / -45.2 / -45.7 / -33.0 / -51.4 |
| pai-robust-ml − pai-010 | 53.7 | [35.0; 72.4] | besser | [22.5; 85.0] besser | 37.7 / 74.9 / 34.3 / 44.1 / 52.6 / 9.0 / 134.3 / 42.9 |
| pai-ctx-ml − pai-020 | -21.4 | [-37.8; -4.9] | schlechter | [-41.9; -0.9] schlechter | -10.7 / 0.1 / 14.5 / -60.3 / -37.2 / -41.4 / -9.3 / -26.8 |
| pai-ctx-ml − pai-010 | 74.9 | [54.9; 94.9] | besser | [38.6; 111.2] besser | 62.7 / 109.8 / 45.8 / 81.2 / 60.7 / 13.3 / 158.1 / 67.5 |
| pai-020 − pai-010 | 96.3 | [75.5; 117.0] | besser | [59.2; 133.3] besser | 73.4 / 109.7 / 31.2 / 141.5 / 97.8 / 54.7 / 167.3 / 94.3 |
| pai-base − pai-020 | -225.3 | [-259.7; -190.8] | schlechter | [-307.1; -143.5] schlechter | -188.1 / -192.8 / -73.0 / -312.3 / -331.8 / -236.7 / -339.0 / -128.4 |

Standard 0.3.0 nach den Regeln: **pai-ctx-ml** (Regel ctx, ML an).

| Kriterium | Ergebnis |
|---|---|
| K1 | {"passed":true} |
| K2 | {"passed":true,"p95":{"pai-010":6.67,"pai-020":88.45,"pai-base":13.08,"pai-adaptive":48.08,"pai-robust":69.21,"pai-ctx":69.29,"pai-robust-ml":72.82,"pai-ctx-ml":73.65}} |
| K6 | {"comparison":"pai-ctx − pai-robust","diff":29.14,"ci95":[15.37,42.92],"lineupCluster":{"ci95":[4.64,53.65],"verdict":"besser"},"decision":"lohnt – Regel ctx wird Standard"} |
| K8 | {"comparison":"pai-ctx-ml − pai-ctx","diff":96.44,"ci95":[80.35,112.53],"lineupCluster":{"ci95":[68.71,124.17],"verdict":"besser"},"decision":"lohnt – ML bleibt Standard"} |
| K3 | {"comparison":"pai-ctx-ml − tag","diff":64.69,"ci95":[46.79,82.59],"verdict":"besser","batch250":[50.62,78.75],"lineupCluster":{"ci95":[30.55,98.83],"verdict":"besser"}} |
| K4 | {"comparison":"pai-ctx-ml − pai-020","diff":-21.36,"ci95":[-37.83,-4.89],"verdict":"schlechter","batch250":[-35.05,-7.68],"lineupCluster":{"ci95":[-41.85,-0.87],"verdict":"schlechter"}} |
| K5 | {"comparison":"pai-robust − pai-base","diff":78.32,"ci95":[53.94,102.7],"verdict":"besser","batch250":[63.72,92.92],"lineupCluster":{"ci95":[21.73,134.91],"verdict":"besser"}} |
| K7 | {"pai-ctx − pai-adaptive":{"diff":-8.66,"ci95":[-21.83,4.51],"verdict":"nicht unterscheidbar","batch250":[-20.12,2.81],"lineupCluster":{"ci95":[-25.71,8.4],"verdict":"nicht unterscheidbar"}},"pai-robust − pai-adaptive":{"diff":-37.8,"ci95":[-56.1,-19.51],"verdict":"schlechter","batch250":[-52.47,-23.13],"lineupCluster":{"ci95":[-63.03,-12.57],"verdict":"schlechter"}}} |
| K9 | {"variant":"pai-ctx-ml","n":40434,"meanPredicted":0.476,"observed":0.3999,"brier":0.228,"raisePredicted":0.105,"raiseObserved":0.1098,"gap":0.0761,"calibrated":false,"ece":0.0848} |
| K10 | {"comparison":"pai-ctx-ml − pai-010","diff":74.88,"ci95":[54.87,94.89],"verdict":"besser","batch250":[60.01,89.75],"lineupCluster":{"ci95":[38.56,111.21],"verdict":"besser"}} |
| K11 | {"pai-010":null,"pai-020":{"decisions":2300,"errors":530,"errorRate":0.2304},"pai-base":{"decisions":2112,"errors":474,"errorRate":0.2244},"pai-adaptive":{"decisions":2124,"errors":495,"errorRate":0.2331},"pai-robust":{"decisions":1966,"errors":434,"errorRate":0.2208},"pai-ctx":{"decisions":2027,"errors":446,"errorRate":0.22},"pai-robust-ml":{"decisions":1885,"errors":421,"errorRate":0.2233},"pai-ctx-ml":{"decisions":1822,"errors":451,"errorRate":0.2475}} |
| K12 | {"byLineup":[57.8,42.3,45.75,76.27,60.67,13.33,153.97,67.41],"positiveLineups":8,"of":8,"lineupCluster":{"ci95":[30.55,98.83],"verdict":"besser"}} |

## 4c. Robustheitsstudie 0.3.0 (Pool `robstudy`, Arbeitspaket 6)

Auswertung `tools/strategy-compare-03.js`, 2026-11-27T17:38:12.074Z. Primär: Intervall über Tische (t); sekundär: über Besetzungen bzw. Kategorien.

| Variante | BB/100 | 95-%-KI (Tische) | schlechtester Tisch | Entscheidungen | ungültig | unzulässig | Chip-Fehler | angepasst | ms Median / p95 | Fold vorhergesagt / beobachtet |
|---|---|---|---|---|---|---|---|---|---|---|
| pai-base | -122.4 | [-158.0; -86.9] | -299.5 | 42033 | 0 | 0 | 0 | 0 | 5.29 / 11.52 | 0.4948 / 0.2975 |
| pai-adaptive | -33.3 | [-76.3; 9.8] | -161.7 | 42708 | 0 | 0 | 0 | 11244 | 20.13 / 48.93 | 0.4923 / 0.3339 |
| pai-robust | -70.2 | [-112.3; -28.0] | -185.3 | 40765 | 0 | 0 | 0 | 1928 | 19.2 / 45.11 | 0.4964 / 0.3225 |
| pai-ctx | -16.0 | [-57.3; 25.2] | -111.6 | 41790 | 0 | 0 | 0 | 6866 | 19.14 / 45.6 | 0.4969 / 0.3351 |
| pai-robust-ml | 54.4 | [21.1; 87.7] | -68.8 | 39769 | 0 | 0 | 0 | 5166 | 30.85 / 75.06 | 0.4951 / 0.3652 |
| pai-ctx-ml | 83.8 | [47.7; 120.0] | -15.6 | 38622 | 0 | 0 | 0 | 9470 | 33.07 / 79.39 | 0.4695 / 0.393 |

| Vergleich | Differenz BB/100 | 95-%-KI Tische | Urteil | 95-%-KI Besetzungen | je Besetzung/Kategorie |
|---|---|---|---|---|---|
| pai-robust − pai-base | 52.3 | [23.0; 81.5] | besser | [-2.1; 106.6] nicht unterscheidbar | 19.9 / 53.5 / 0.4 / 29.6 / 62.7 / 147.3 |
| pai-adaptive − pai-base | 89.2 | [48.9; 129.5] | besser | [14.6; 163.8] besser | 89.1 / 101.2 / -15.2 / 50.0 / 110.0 / 200.0 |
| pai-ctx − pai-base | 106.4 | [65.4; 147.4] | besser | [32.8; 180.1] besser | 122.0 / 140.6 / 10.8 / 40.5 / 120.6 / 204.0 |
| pai-ctx − pai-robust | 54.2 | [28.5; 79.8] | besser | [14.4; 94.0] besser | 102.1 / 87.1 / 10.4 / 10.8 / 57.9 / 56.6 |
| pai-ctx − pai-adaptive | 17.2 | [-1.4; 35.9] | nicht unterscheidbar | [-2.4; 36.9] nicht unterscheidbar | 32.9 / 39.5 / 26.0 / -9.6 / 10.6 / 4.0 |
| pai-robust − pai-adaptive | -36.9 | [-60.6; -13.2] | schlechter | [-68.6; -5.3] schlechter | -69.2 / -47.6 / 15.6 / -20.4 / -47.3 / -52.7 |
| pai-robust-ml − pai-robust | 124.6 | [96.3; 152.8] | besser | [89.9; 159.3] besser | 157.7 / 159.6 / 116.5 / 73.2 / 134.4 / 106.0 |
| pai-ctx-ml − pai-ctx | 99.9 | [74.1; 125.6] | besser | [73.1; 126.6] besser | 61.1 / 131.2 / 100.3 / 84.1 / 122.5 / 99.8 |
| pai-ctx-ml − pai-robust-ml | 29.4 | [3.4; 55.5] | besser | [1.9; 57.0] besser | 5.5 / 58.7 / -5.8 / 21.7 / 46.1 / 50.4 |

## 4d. Bestätigung 0.3.1 (Pool `test4`, präregistriert in `docs/STRATEGIE_VALIDIERUNG_0.3.1.md`)

Auswertung `tools/strategy-compare-03.js`, 2026-11-27T19:44:42.054Z. Primär: Intervall über Tische (t); sekundär: über Besetzungen bzw. Kategorien.

| Variante | BB/100 | 95-%-KI (Tische) | schlechtester Tisch | Entscheidungen | ungültig | unzulässig | Chip-Fehler | angepasst | ms Median / p95 | Fold vorhergesagt / beobachtet |
|---|---|---|---|---|---|---|---|---|---|---|
| tag | 46.0 | [31.8; 60.2] | -47.4 | 0 | 0 | 0 | 0 | 0 | – | – |
| pai-020 | 150.4 | [128.0; 172.8] | -16.4 | 151649 | 0 | 0 | 0 | 11085 | 24.73 / 59.49 | 0.4138 / 0.3108 |
| pai-ctx | 53.2 | [32.4; 74.0] | -119.9 | 147298 | 0 | 0 | 0 | 25767 | 18.15 / 34.27 | 0.4896 / 0.3275 |
| pai-030 | 124.3 | [106.8; 141.9] | -10.0 | 135353 | 0 | 0 | 0 | 34303 | 24.59 / 63.9 | 0.4607 / 0.3715 |
| pai-031 | 118.3 | [102.5; 134.1] | 29.9 | 133431 | 0 | 0 | 0 | 24307 | 24.47 / 63.99 | 0.3454 / 0.3707 |
| pai-031-noml | 111.8 | [95.4; 128.1] | 11.1 | 131178 | 0 | 0 | 0 | 17350 | 30.76 / 72.12 | 0.3307 / 0.343 |

| Vergleich | Differenz BB/100 | 95-%-KI Tische | Urteil | 95-%-KI Besetzungen | je Besetzung/Kategorie |
|---|---|---|---|---|---|
| pai-020 − tag | 104.4 | [85.7; 123.2] | besser | [74.9; 133.9] besser | 146.7 / 82.0 / 104.2 / 128.9 / 110.3 / 43.4 / 141.7 / 78.4 |
| pai-ctx − tag | 7.2 | [-9.5; 23.8] | nicht unterscheidbar | [-17.0; 31.4] nicht unterscheidbar | -19.1 / 34.0 / 18.9 / 32.6 / 24.3 / -50.3 / 2.2 / 14.7 |
| pai-030 − tag | 78.3 | [64.5; 92.1] | besser | [59.8; 96.9] besser | 90.3 / 77.5 / 82.3 / 92.8 / 89.5 / 34.7 / 102.6 / 56.9 |
| pai-031 − tag | 72.3 | [58.4; 86.2] | besser | [56.5; 88.1] besser | 78.5 / 72.1 / 71.9 / 84.7 / 79.7 / 45.3 / 100.7 / 45.3 |
| pai-031-noml − tag | 65.7 | [51.4; 80.1] | besser | [44.8; 86.6] besser | 86.3 / 29.9 / 62.8 / 52.5 / 106.4 / 45.4 / 84.6 / 58.2 |
| pai-ctx − pai-020 | -97.3 | [-114.2; -80.4] | schlechter | [-129.4; -65.2] schlechter | -165.8 / -47.9 / -85.2 / -96.2 / -86.0 / -93.7 / -139.6 / -63.7 |
| pai-031 − pai-030 | -6.0 | [-13.5; 1.4] | nicht unterscheidbar | [-12.3; 0.2] nicht unterscheidbar | -11.8 / -5.4 / -10.4 / -8.1 / -9.8 / 10.6 / -2.0 / -11.6 |
| pai-031 − pai-020 | -32.2 | [-47.2; -17.1] | schlechter | [-50.0; -14.3] schlechter | -68.3 / -9.8 / -32.2 / -44.1 / -30.6 / 1.9 / -41.1 / -33.0 |
| pai-030 − pai-020 | -26.1 | [-40.0; -12.3] | schlechter | [-40.3; -11.9] schlechter | -56.5 / -4.5 / -21.8 / -36.0 / -20.8 / -8.8 / -39.1 / -21.5 |
| pai-031-noml − pai-030 | -12.6 | [-23.2; -2.0] | schlechter | [-31.9; 6.8] nicht unterscheidbar | -4.0 / -47.6 / -19.5 / -40.3 / 16.9 / 10.7 / -18.1 / 1.3 |
| pai-031-noml − pai-020 | -38.7 | [-55.4; -22.0] | schlechter | [-62.4; -15.0] schlechter | -60.5 / -52.1 / -41.4 / -76.4 / -3.9 / 1.9 / -57.2 / -20.2 |
| pai-031-noml − pai-ctx | 58.6 | [40.4; 76.8] | besser | [26.1; 91.0] besser | 105.3 / -4.2 / 43.9 / 19.9 / 82.2 / 95.6 / 82.4 / 43.5 |

Standard nach Regel T3: **pai-030**.

| Kriterium | Ergebnis |
|---|---|
| T1 | {"passed":true} |
| T2 | {"passed":true,"p95":{"pai-020":59.49,"pai-ctx":34.27,"pai-030":63.9,"pai-031":63.99,"pai-031-noml":72.12}} |
| T3 | {"comparison":"pai-031 − pai-030","diff":-6.05,"ci95":[-13.53,1.43],"verdict":"nicht unterscheidbar","batch250":[-13.6,1.51],"lineupCluster":{"ci95":[-12.34,0.24],"verdict":"nicht unterscheidbar"},"decision":"nicht belegt – Standard bleibt 0.3.0"} |
| T4 | {"comparison":"pai-031 − pai-020","diff":-32.16,"ci95":[-47.2,-17.13],"verdict":"schlechter","batch250":[-45.36,-18.96],"lineupCluster":{"ci95":[-50,-14.32],"verdict":"schlechter"}} |
| T5 | {"comparison":"pai-030 − pai-020 (Wiederholung K4)","diff":-26.11,"ci95":[-39.97,-12.26],"verdict":"schlechter","batch250":[-39.44,-12.79],"lineupCluster":{"ci95":[-40.34,-11.89],"verdict":"schlechter"}} |
| T6 | {"comparison":"pai-031-noml − tag","diff":65.74,"ci95":[51.42,80.06],"verdict":"besser","batch250":[53.95,77.53],"lineupCluster":{"ci95":[44.84,86.64],"verdict":"besser"}} |
| T7 | {"comparison":"pai-030 − tag (Wiederholung K3)","diff":78.33,"ci95":[64.52,92.13],"verdict":"besser","batch250":[65.62,91.03],"lineupCluster":{"ci95":[59.76,96.89],"verdict":"besser"},"alsoCandidate":{"diff":72.28,"ci95":[58.38,86.18],"verdict":"besser","batch250":[59.99,84.57],"lineupCluster":{"ci95":[56.45,88.1],"verdict":"besser"}}} |
| T8 | {"variant":"pai-031","n":31643,"meanPredicted":0.3454,"observed":0.3707,"brier":0.2064,"raisePredicted":0.0998,"raiseObserved":0.0993,"gap":-0.0253,"calibrated":true,"ece":0.0337} |

## 5. Gegnergedächtnis über die Zeit (`tools/memory-scenarios.js`)

Lauf 2026-11-28T10:48:21.207Z, Version 0.3.0-dev. Definitionen 0.3.0 (`docs/GEDAECHTNIS_KRITERIEN_0.3.md`): 13/13; Definitionen 0.2.0: 7/9.

| Szenario (0.3.0) | Kriterium (vorab festgelegt) | Ergebnis | Messwerte |
|---|---|---|---|
| S7a | Wiedererkennung und Erhalt (SQLite, Neustart zwischen den Phasen) für jede Pause 1/5/30/90/365 Tage: genau ein Profil, 900 Hände, firstSeen unverändert, alle 600 Hände der ersten Phase abrufbar, lifetime-Zähler = Summe beider Phasen, rebuild() reproduziert das Profil exakt, Sitzungen ≥ 2, Abschnitt mit Pausenlänge ±0,01 Tage | ✅ bestanden | {"runs":[{"days":1,"profiles":1,"hands":900,"firstSeenOk":true,"phase1Retrievable":true,"lifetimeSum":true,"lifetimeSumAllStats":true,"rebuildIdentical":true,"sessions":6,"epoch":{"ts":1767403755000,"gapDays":1,"prior":0.9817,"mergedWeight":null},"newVpip":0.424},{"days":5,"profiles":1,"hands":900,"firstSeenOk":true,"phase1Retrievable":true,"lifetimeSum":true,"lifetimeSumAllStats":true,"rebuildIde |
| S7b | Relevanz-Vorwert bei Rückkehr (vor neuen Händen): Gewicht der älteren Beobachtungen = d(Pause) aus der dokumentierten Formel (|Δ| ≤ 1e-9), ≥ 0,2, streng fallend über die fünf Pausen; lifetime unverändert | ✅ bestanden | {"runs":[{"days":1,"priorWeightOld":0.9817279747473968,"expected":0.9817279747473968,"lifetimeUnchanged":true},{"days":5,"priorWeightOld":0.9127189745122715,"expected":0.9127189745122715,"lifetimeUnchanged":true},{"days":30,"priorWeightOld":0.6000000000000001,"expected":0.6000000000000001,"lifetimeUnchanged":true},{"days":90,"priorWeightOld":0.30000000000000004,"expected":0.30000000000000004,"life |
| S7c | gleiches Verhalten nach der Pause (Nit → Nit), 20 Seeds je Pause: nach 50 neuen Händen ist der mittlere absolute Fehler der Relevanz-VPIP gegen die wahre VPIP kleiner als der nur aus den neuen Händen – für jede Pause | ✅ bestanden | {"truthVpip":{"nit":0.1145,"fish":0.3952},"byPause":[{"days":1,"mae":{"rel":0.0104,"newOnly":0.0473,"life":0.0103,"recent":0.0104}},{"days":5,"mae":{"rel":0.0141,"newOnly":0.0333,"life":0.0111,"recent":0.0141}},{"days":30,"mae":{"rel":0.0113,"newOnly":0.0395,"life":0.0093,"recent":0.0111}},{"days":90,"mae":{"rel":0.0168,"newOnly":0.0488,"life":0.011,"recent":0.0105}},{"days":365,"mae":{"rel":0.013 |
| S7d | geändertes Verhalten nach der Pause (Nit → Fish), 20 Seeds je Pause: nach 300 neuen Händen ist der mittlere absolute Fehler der Relevanz-VPIP gegen die wahre VPIP des neuen Verhaltens kleiner als der der Gesamtrate – für jede Pause | ✅ bestanden | {"byPause":[{"days":1,"mae":{"rel":0.0287,"life":0.1864,"newOnly":0.0215,"recent":0.1192,"rel50":0.2003,"life50":0.2592}},{"days":5,"mae":{"rel":0.0333,"life":0.19,"newOnly":0.0218,"recent":0.1235,"rel50":0.1348,"life50":0.2614}},{"days":30,"mae":{"rel":0.0251,"life":0.1861,"newOnly":0.0212,"recent":0.1164,"rel50":0.0974,"life50":0.2602}},{"days":90,"mae":{"rel":0.0272,"life":0.1884,"newOnly":0.02 |
| S8a | Referenzszenario (Seed S8, Fish mit Premium-Limps 85 %, 6.000 Hände, Verlierer decken nicht auf): gezielte Suche bildet die Hypothese „limpt Premium-Hände“ in den ersten 3.000 Händen, belastbar allein aus späteren Händen (Familie K = 2, α = 0,05 je Spieler); das Range-Modell gewichtet AA nach Limp automatisch mit ≥ 0,5 | ✅ bestanden | {"status":"belastbar","hypothesisAtHand":2188,"concludedAtHand":2997,"formation":{"k":8,"n":12,"e":10.787007998390916,"lnE":2.378342446877296},"confirmation":{"k":5,"n":5,"e":79.65876779740242,"lnE":4.377752109361235},"nullBoundary":0.3139,"classWeights":{"AA":0.772,"KK":0.7077,"QQ":0.9044,"AKs":0.6317,"AKo":0.3967},"rangeWeightAA":0.772} |
| S8d | Beleglage getrennt: Bericht nennt Beobachtungen, bestätigte Showdowns, unbekannte Karten, Hypothese und Schlussfolgerung; Gelegenheiten = bekannte Premium-Fälle + bekannte Nicht-Premium-Fälle + unbekannte Karten; unbekannte Karten > 0 | ✅ bestanden | {"report":{"id":"limpPremium","label":"Limpt Premium-Hände (AA–QQ, AK) im ungeöffneten Pot","status":"belastbar","observations":{"opportunities":1933,"passive":1711},"confirmedShowdowns":{"premium":37,"passive":29,"nonPremium":573,"byClass":{"KK":[8,10],"AKo":[2,6],"AA":[7,8],"QQ":[10,10],"AKs":[2,3]}},"unknownCards":1323,"hypothesis":{"formation":{"k":8,"n":12,"e":10.787007998390916,"lnE":2.37834 |
| S8b | Trennschärfe: 20 neue Seeds desselben Szenarios ⇒ belastbar innerhalb von 6.000 Händen in ≥ 16/20 | ✅ bestanden | {"detected":20,"of":20,"statuses":["belastbar","belastbar","belastbar","belastbar","belastbar","belastbar","belastbar","belastbar","belastbar","belastbar","belastbar","belastbar","belastbar","belastbar","belastbar","belastbar","belastbar","belastbar","belastbar","belastbar"]} |
| S8c | Fehlschlüsse: 8 Nulltypen ohne Muster bzw. an der Grenze π0 = 0,15 (tag, nit, lag, fish, calling, maniac; fish und calling mit 15 % Premium-Limps) × 20 Seeds × 6.000 Hände, neue Tischbesetzung: falsche belastbare Schlussfolgerungen „limpt Premium“ ≤ 8/160 (5 %) und je Typ ≤ 2/20 | ✅ bestanden | {"byType":[{"type":"tag","falseConclusions":0,"of":20},{"type":"nit","falseConclusions":0,"of":20},{"type":"lag","falseConclusions":0,"of":20},{"type":"fish","falseConclusions":0,"of":20},{"type":"calling","falseConclusions":0,"of":20},{"type":"maniac","falseConclusions":0,"of":20},{"type":"fish (15 % Premium-Limps)","falseConclusions":0,"of":20},{"type":"calling (15 % Premium-Limps)","falseConclu |
| S8e |  | beschreibend | {"descriptive":true,"weakTraps":[{"prob":0.5,"detected":7,"of":20},{"prob":0.3,"detected":0,"of":20}]} |
| S10 | Identität: gleicher Anzeigename ⇒ getrennte Profile; Namenswechsel bei gleicher ID ⇒ ein Profil mit beiden Namen; gleiche ID in anderem Namensraum ⇒ getrenntes Profil | ✅ bestanden | {"sameName":{"a":400,"b":400},"renamed":{"hands":400,"names":{"Erik":200,"Erik2":200}},"otherNamespace":{"trainerA":100,"simA":400}} |
| S11 | Neustart: Profil und gezielte Muster (Beleglage, Schlussfolgerungen) nach Schließen und Öffnen der SQLite-Datei identisch | ✅ bestanden | {"targetedIdentical":true,"profileIdentical":true,"limpPremiumStatus":"belastbar"} |
| S12 | Mehrfache Pausen (4 × 90 Tage, je 150 Hände, gleiches Verhalten, 20 Seeds): lifetime = Summe aller Phasen, 4 Abschnitte; mittlerer absoluter Fehler der Relevanz-VPIP nach der letzten Phase kleiner als der nur aus der letzten Phase | ✅ bestanden | {"hands":1200,"lifetimeN":1161,"sumN":1161,"epochs":4,"mergedWeights":[null,0.3392,0.3497,0.3539],"seedsOk":20,"of":20,"maeRelevance":0.0159,"maeLastPhaseOnly":0.0207} |
| S13 | Keine Löschung durch Pause oder Pflege: nach 365 Tagen Pause, verify(), rebuild(), Sicherung und Wiederherstellung ist das Profil mit allen Händen vorhanden; erst deletePlayer() entfernt es | ✅ bestanden | {"verifyOk":true,"handsAfterRestore":400,"deletedOnlyByRequest":true} |
| S14 | Migration 0.2.0 → 0.3.0: ein mit dem Code von 0.2.0 angelegter SQLite-Speicher wird mit Sicherung davor auf Format 2 migriert; Rohdaten (Anzahl, Hashes) unverändert, lifetime-Zähler gleich, Profile haben die Relevanz-Sicht | ✅ bestanden | {"storeVersion":3,"backupHands":600,"rawHands":600,"oldRawHands":600,"hashesEqual":true,"lifetimeEqual":true,"newStatKeys":["raiseVsBet","raiseVsBet@BTN","raiseVsBet@BB","fourBetOpener","fourBetOpener@UTG","raiseVsBet@CO","fourBetOpener@CO","fourBetOpener@HJ","raiseVsBet@HJ","raiseVsBet@UTG","fourBetOpener@BTN"],"hasRelevance":true,"verifyOk":true} |

| Szenario (0.2.0) | Kriterium (vorab festgelegt) | Ergebnis | Messwerte |
|---|---|---|---|
| S1 | stabil: kein Wechselalarm in 9 Kennzahlen; |jüngst − gesamt| ≤ 0,05 für VPIP und PFR | ✅ bestanden | {"alarms":[],"diffVpip":0.007,"diffPfr":0.002} |
| S2 | abrupter Wechsel bei Hand 1.000: Alarm bei VPIP oder PFR, Bruchstelle innerhalb ±150 Händen; 600 Hände danach liegt die jüngste Rate näher am neuen Verhalten als die Gesamtrate | ✅ bestanden | {"alarms":["vpip@1000","pfr@993"],"vpipAfter":0.254,"recent":0.214,"lifetime":0.166} |
| S3 | allmählicher Wechsel über 2.000 Hände: am Ende liegt die jüngste PFR-Rate näher an der Rate des letzten Viertels als die Gesamtrate | ✅ bestanden | {"lastQuarterPfr":0.215,"recent":0.195,"lifetime":0.14,"alarms":["vpip","pfr","rfi","threeBet"]} |
| S4 | Zufallsspieler (2.000 Hände): kein Wechselalarm in 9 Kennzahlen | ✅ bestanden | {"alarms":[]} |
| S5 | sehr wenige Beobachtungen (10 Hände): alle Modellparameter bleiben beim Basiswert, keine Kennzahl „belastbar“ | ✅ bestanden | {"hands":10,"adaptedParams":0,"strong":[]} |
| S6 | widersprüchliche Historie (Nit 800 Hände, dann Maniac): Alarm bei PFR; jüngste PFR 400 Hände nach dem Wechsel > 2 × Gesamt-PFR der ersten Phase | ✅ bestanden | {"alarmPfr":true,"pfrPhase1":0.098,"recentPfr":0.229,"lifetimePfr":0.166} |
| S7 | Rückkehr nach 120 Tagen Pause mit neuem Verhalten: Sitzungszähler ≥ 2, zeitgewichtete Gelegenheiten vor der Rückkehr ≤ 5 % der Gesamtzahl; nach 300 neuen Händen liegt die zeitgewichtete VPIP näher am neuen Verhalten als die Gesamtrate | ❌ nicht bestanden | {"sessions":6,"timedShareBeforeReturn":0.0617,"newVpip":0.422,"timed":0.389,"lifetime":0.22} |
| S8 | erweitertes Limp-Szenario (Premium-Limps 85 %): Mustersuche findet „Limp ⇒ starke Hand“ (FDR 5 %), Hypothese im Holdout „gestützt“, Range-Modell gewichtet AA nach Limp mit ≥ 0,5 | ❌ nicht bestanden | {"tests":2718,"limpFindings":["c⇒strong: 0.110 gegen 0.286","c⇒medium: 0.553 gegen 0.325"],"finding":null,"holdoutStatus":null,"rangeWeightAA":0.85} |
| S9 | Selektionsverzerrung: Hypothese über Starthände nennt den Anteil bekannter Karten (< 1) und einen Hinweis | ✅ bestanden | {"knownShare":0.157,"selectionBias":"Nur 34 von 217 relevanten Fällen haben bekannte Karten; Aussagen über die übrigen 183 Fälle sind nicht belegt."} |


## 6. Skalierung (`tools/scale-test.js`)

**0.3.0 (SQLite-Layout 2)**

| Hände | Spieler | Import s | Hände/s | Profile | Profilabruf ms (Median/p95) | Handverlauf ms (Median) | Prüfung | Stichprobe | DB MB | Spitzen-RSS MB | Ergebnis |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 30000 | 5000 | 25.1 | 1194 | 4800 | 0.964 / 3.595 | 1.21 | vollständig ok (27.3 s) | 240/4800 ok | 43.4 | 1599 | ✅ bestanden |
| 100000 | 5000 | 170.3 | 587 | 4800 | 2.065 / 7.494 | 6.61 | vollständig ok (143.9 s) | 240/4800 ok | 107.7 | 2742 | ✅ bestanden |
| 1000000 | 5000 | 3363 | 297 | 4800 | 2.077 / 10.666 | 41.23 | Prüfsummen/Gültigkeit ok (265.5 s) | 240/4800 ok | 681.6 | 2446 | ✅ bestanden |

**0.2.0 (Layout 1, zum Vergleich)**

| Hände | Spieler | Import s | Hände/s | Profile | Profilabruf ms (Median/p95) | Handverlauf ms (Median) | Prüfung | Stichprobe | DB MB | Spitzen-RSS MB | Ergebnis |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 30000 | 5000 | 13.6 | 2214 | 4800 | 0.231 / 3.86 | 0.51 | vollständig ok (21.7 s) | – | 143.4 | 1082 | ✅ bestanden |
| 100000 | 5000 | 77.1 | 1297 | 4800 | 0.404 / 2.015 | 1.87 | vollständig ok (63 s) | – | 383.3 | 2665 | ✅ bestanden |
| 1000000 | 5000 | 1177.9 | 849 | 4800 | 0.837 / 1.597 | 125.44 | Prüfsummen/Gültigkeit ok (350.5 s) | – | 3148.6 | 3274 | ✅ bestanden |

## 7. Oberflächentest (`npm run test:e2e`)

60/60 bestanden, 2026-11-28T13:29:08.153Z.

| Prüfung | Ergebnis | Detail |
|---|---|---|
| Dashboard gerendert | ✅ |  |
| Beispielsituation berechnet | ✅ | {"status":"angezeigt","ms":93.80000000074506,"best":"Bet 5,5 BB"} |
| Latenz ≤ 2 s | ✅ | 94 ms |
| ML-Fold-Schätzung standardmäßig aktiv und geladen (konfiguriertes Modell, aus gespeicherten Händen aufgebaut) | ✅ | {"on":true,"info":"ensemble-v8 (active), 0 gespeicherte Hände eingelesen"} |
| Coach nutzt Standardkonfiguration 0.4.0 mit ML (kein Rückfall, kein Re-Raise-Modell, kein Kalibrator) | ✅ | {"strategy":"pai-040","label":"Standard 0.4.0 (Strategie 0.2.0 mit Relevanz-Sicht und gezielten Mustern, Regel v2, ML ensemble-v8 aus 0.2.0)","validated":"dev03 |
| Hände über die Schnittstelle im Gedächtnis | ✅ | 30 |
| Schnittstellen-Latenz p95 ≤ 2 s | ✅ | Median 35 ms, max 70 ms |
| Nach der Aktion keine „Empfehlung“ mehr für die alte Situation | ✅ | Vergangen – du hast gehandelt (Gut, EV-Verlust 0,00 BB) · Preflop · ge |
| Live-Region für Screenreader gefüllt | ✅ | Empfehlung: Fold |
| Eigener Spieler nicht als Gegner gezählt (5 Gegner) | ✅ | 5 Gegner |
| Nachbewertung nach „acted“ | ✅ | 12 |
| Veraltete Empfehlung wird nicht als aktuell angezeigt | ✅ |  |
| Ansicht dashboard (Kompakt) | ✅ | Dashboard Gegnergedächtnis 30 Hände · 5 Gegner  Speicher: In |
| Ansicht dashboard (Experte) | ✅ | Dashboard Gegnergedächtnis 30 Hände · 5 Gegner  Speicher: In |
| Ansicht coach (Kompakt) | ✅ | Coach  Sprachausgabe Modell  robust (Standard) nur Basismode |
| Ansicht coach (Experte) | ✅ | Coach  Sprachausgabe Tempo  Modell  robust (Standard) nur Ba |
| Ansicht analyse (Kompakt) | ✅ | Trainingsanalyse Bewertungen dieser Sitzung Fehler 3 Kleiner |
| Ansicht analyse (Experte) | ✅ | Trainingsanalyse Bewertungen dieser Sitzung Fehler 3 Kleiner |
| Ansicht memory (Kompakt) | ✅ | Gegnergedächtnis 5 Gegner Name	Hände	zuletzt Quirin	30	1.1.1 |
| Ansicht memory (Experte) | ✅ | Gegnergedächtnis 5 Gegner Name	Hände	zuletzt Quirin	30	1.1.1 |
| Ansicht ml (Kompakt) | ✅ | Modelle Aktive Strategie (Modul G, aus der Konfiguration)  S |
| Ansicht ml (Experte) | ✅ | Modelle Aktive Strategie (Modul G, aus der Konfiguration)  S |
| Ansicht versions (Kompakt) | ✅ | Versionen Vergleich früherer Strategie- und Modellversionen  |
| Ansicht versions (Experte) | ✅ | Versionen Vergleich früherer Strategie- und Modellversionen  |
| Ansicht data (Kompakt) | ✅ | Datenverwaltung Speicher  IndexedDB (dieser Browser)  30 Hän |
| Ansicht data (Experte) | ✅ | Datenverwaltung Speicher  IndexedDB (dieser Browser)  30 Hän |
| Ansicht system (Kompakt) | ✅ | Systemübersicht Versionen  PAI 0.4.0-dev (Entwicklungsfassun |
| Ansicht system (Experte) | ✅ | Systemübersicht Versionen  PAI 0.4.0-dev (Entwicklungsfassun |
| Gedächtnis: Relevanz, Verlauf und Beleglage sichtbar | ✅ | Langzeitgedächtnis: 30 Hände, 1 Sitzungen, nichts gelöscht |
| Systemübersicht: technische Diagnose | ✅ |  |
| Import Trainer-Sicherung | ✅ | 14:28:03 Import pokertrainer-sicherung.json: 15 neu, 0 Dubletten, 0 Konflikte (gleiche ID, anderer Inhalt – nicht übernommen), 0 abgelehnt |
| Import Handhistorie ohne Bestätigung abgelehnt | ✅ | Fehler: Bitte zuerst bestätigen, dass diese Handdaten analysiert werden dürfen. |
| Import Handhistorie pseudonymisiert | ✅ | Import (pseudonymisiert): 120 Zeilen, 120 gültig, 0 abgelehnt, 120 neu, 0 Dubletten, 0 Konflikte · Prüfsumme 6a1ba29a2ca1 |
| Integritätsprüfung | ✅ | In Ordnung: 165 Hände, Profile und Index stimmen mit den Rohdaten überein. |
| Stichprobenprüfung | ✅ | Stichprobe in Ordnung: 3 von 17 Profilen (Versatz 4) aus 180 Händen neu berechnet und gleich. |
| Nachanalyse | ✅ | 76 Zeilen |
| Nach Neustart: Gedächtnis und Fehlerprofil erhalten | ✅ | {"hands":165,"err":2} |
| Smartphone mit Inhalt: kein horizontaler Überlauf (alle Ansichten, beide Darstellungen) | ✅ | 0 px |
| Dashboard: aktive Strategie aus der Konfiguration (Kennung, Bezeichnung, Validierungsnachweis), kein Rückfall bei geladenem ML-Modell | ✅ | Strategie: pai-040 · ML-Modell ensemble-v8 geladen, noch keine Entscheidung |
| Kopfzeile: „ML aktiv“ erst, nachdem die Engine laut result.config ML verwendet hat (Prüfbefund B4) | ✅ | vorher: Strategie: pai-040 · ML-Modell ensemble-v8 geladen, noch keine Entscheidung / nachher: Strategie: pai-040 · ML aktiv (ensemble-v8) |
| Coach-Karte: Strategie und ML-Modell aus result.config | ✅ | {"strategy":"pai-040","mlModel":"ensemble-v8","fallback":false} |
| Coach-Karte: Unsicherheit in Alltagssprache (Intervall in Worten, Stichprobengröße, Datenbasis) | ✅ | Equity: wahrscheinlich zwischen 30 % und 35 % (Simulation mit 1500 Stichproben gegen 5 Gegner, 95 %). |
| Modelle: Standard und Rückfall nebeneinander, aktives ML-Modell mit Zustand, Version und Quelle | ✅ | Zustand	geladen |
| Modelle: angezeigtes Modell entspricht mlMatches (Version, Register, Prüfsumme); aktives Modell des Hauptregisters getrennt gekennzeichnet (Prüfbefund C M-4) | ✅ | ensemble-v8@0.2 (Register models/ref-0.2.0, Prüfsumme 34a429dd…) |
| Modellregister: Prüfsummen aller Versionen geprüft (gespeicherte Gewichte in Ordnung, nicht gespeicherte gemeldet) | ✅ | bayes-v1:ok sequence-v2:ok logreg-v3:ok tree-v4:ok forest-v5:nein gbm-v6:ok mlp-v7:ok ensemble-v8:nein |
| Modellregister: Rückkehr im Hauptregister zur validierten Vorversion (nur dieser Browser); Strategie und angezeigtes Modell folgen result.config | ✅ | gbm-v6 → logreg-v3; result.config: pai-040, mlModel ensemble-v8, fallback false |
| Modellregister: Rückkehr zum veröffentlichten Register; veröffentlichte Dateien unverändert | ✅ | aktiv dort gbm-v6 |
| Versionen: Vergleich aus vorhandenen Ergebnisdateien (je Lauf Varianten, Intervalle in Worten, Kriterien) | ✅ | 5 Läufe: tests/results/v04/test5/ergebnis.json, test4, robstudy, test3, test2 |
| Versionen: Überblick 0.1.0–0.4.0; 0.4.0 ohne Ergebnisdatei test5 „ausstehend“ und ohne Zahlen | ✅ | 0.1.0 0.1.0 – Entscheidungen nur in Limp-Situationen, sonst  / 0.2.0 0.2.0 – Engine pai-g-0.2.1, ML-Modell ensemble-v8 (Ref / 0.3.0 Standard 0.3.0 (Engine 0.3.0 |
| Gegnergedächtnis: Hypothesenstatus mit sechs Kategorien, Bruchpunkt-Test und Kennzahlen in Worten | ✅ | Bruchpunkt-Test für 9 Kennzahlen: 0 prüfbar (mindestens 60 Gelegenheiten), 0 mit nachhalti |
| Gegnergedächtnis: Beleglage je gezieltem Muster (vorhanden · ausgeschlossen · verändert · unzureichende Daten · widersprüchlich) mit Fällen seit der Schlussfolgerung und letztem bestätigenden Fall | ✅ | unzureichende Daten, unzureichende Daten / angezeigt: unzureichende Daten, unzureichende Daten |
| Trainingsanalyse: Analysehistorie mit Strategie und ML-Modell je Entscheidung | ✅ | Analysehistorie (15 Einträge) |
| Analysehistorie nach Neustart erhalten (gespeicherte Einträge mit Strategie) | ✅ | 13 Einträge |
| Datenverwaltung: Datenbankdiagnose (Formate, Zählwerte, Prüfstatus) | ✅ | Hände · Profile · gespeicherte Hypothesen	165 · 17 · 0 |
| Systemübersicht: Modulübersicht A–K vollständig | ✅ | ABCDEFGHIJK |
| Systemübersicht: Diagnose zeigt result.config vollständig (alle Felder der letzten Entscheidung) | ✅ | strategy, label, validated, fallback, mlModel, robustRule, reraise, features, calibration, targeted |
| Rückfall ohne ML aktiv und begründet, wenn das ML-Modell fehlt | ✅ | fehlt: Gewichte von ensemble-v8 fehlen (ensemble-v8.json) |
| Rückfall ohne ML aktiv und begründet, wenn das ML-Modell beschädigt ist | ✅ | beschädigt: Prüfsumme von ensemble-v8 weicht ab (beschädigt oder verändert) |
| Prüfbefund B4: anderes Modell geladen (Zustand „geladen“) ⇒ Engine ohne ML; Kopfzeile, Ansicht „Modelle“ und Coach-Karte zeigen „Rückfall ohne ML (validiert …)“ mit Grund, nie „ML aktiv“ | ✅ | geladen bayes-v1; result.config pai-040-noml/null; Kopfzeile: Strategie: pai-040-noml · Rückfall ohne ML |
| Keine Konsolenfehler | ✅ |  |

## 7a. Barrierefreiheit und Sprachausgabe (`npm run test:a11y`)

2026-11-28T13:31:18.137Z, axe-core 4.14.1, Regeln wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa, best-practice: 54 Prüfungen, 0 mit Verstößen, 0 Verstöße (0 Elemente).

- Manuell zu prüfen (nicht bestanden, nicht durchgefallen): color-contrast in 16 Prüfungen, 915 Elemente.

Sprachausgabe (Logik, Ersatzobjekt ohne Audio): 8/8 bestanden.

| Prüfung | Ergebnis | Detail |
|---|---|---|
| Tastatur: Pfeiltaste wechselt den Reiter und behält den Fokus | ✅ | {"view":"coach","focus":"coach"} |
| Sprachausgabe: Ansage auf Deutsch (de-DE, deutsche Stimme) | ✅ | {"t":"speak","text":"Empfehlung: Raise auf 8,8 BB","lang":"de-DE","voice":"de-DE","rate":1.05} |
| Sprachausgabe: deutscher Ansagetext mit Empfehlung (Fachbegriffe englisch, Dezimalkomma) | ✅ | Empfehlung: Raise auf 8,8 BB |
| Sprachausgabe: neue Entscheidung bricht die vorherige Ansage ab | ✅ | cancel,cancel,speak |
| Sprachausgabe: eigene Aktion bricht die Ansage ab | ✅ | cancel |
| Sprachausgabe: veraltete Empfehlung wird nicht gesprochen | ✅ | veraltet; cancel,cancel |
| Sprachausgabe: Abschalten bricht eine laufende Ansage ab | ✅ | cancel |
| Live-Region: Empfehlung als Text für Screenreader | ✅ | Empfehlung: Fold |

- Offen: Bedienung mit einem echten Screenreader (NVDA, JAWS, VoiceOver, TalkBack): nicht ausgeführt (in dieser Umgebung nicht verfügbar) – offen.
- Offen: Hörtest der deutschen Sprachausgabe (Verständlichkeit, Aussprache der Fachbegriffe, Tempo): nicht ausgeführt (kein Audio) – offen.
- Offen: axe-core prüft nur automatisch erkennbare Regeln; Verständlichkeit der Texte, sinnvolle Fokusreihenfolge über alle Abläufe und Bedienung per Sprachsteuerung sind damit nicht belegt.

## 7b. Gemeinsamer End-to-End-Test PokerTrainer ↔ PAI (`tests/e2e-integration.mjs`)

15/15 bestanden, 2026-11-28T11:47:37.117Z, Trainer {"dir":"/tmp/pruefer-e/pt-db0e80f","commit":null,"branch":null,"version":"2.1.0","bridge":true,"channel":"pai-events-v1".

| Prüfung | Ergebnis | Detail |
|---|---|---|
| Kopplung: Entscheidungen, Aktionen und Hände kommen in PAI an | ✅ | {"sent":{"dec":32,"acted":32,"hands":12},"pai":{"decisions":32,"graded":32,"hands":12,"lat":{"n":25,"median":91.80000000074506,"p95":239.70000000018626,"max":48 |
| Nachbewertung je eigener Aktion | ✅ | 32/32 |
| Keine abgelehnten Ereignisse | ✅ |  |
| Antwortzeit p95 ≤ 2 s | ✅ | Median 92 ms, p95 240 ms |
| Entscheidungsereignis: genau die beobachtbaren Felder | ✅ | actions,bb,board,button,decisionId,handId,heroCards,heroSeat,sb,seats,street,ts,type,v |
| Entscheidungsereignis: eigene Karten vorhanden, Aktionen vollständig nachspielbar | ✅ |  |
| Keine verbotenen Felder (Seeds, Bot-Stile, Coach-Daten, fremde Karten) in Ereignissen | ✅ | {} |
| Handereignis: nur öffentliche Form + eigene Karten | ✅ |  |
| PAI-Empfehlung aus eigener Engine (pai-g-0.3.0, Methode model) | ✅ | {"engine":"pai-g-0.3.0","method":"model","cfg":{"strategy":"pai-040","label":"Standard 0.4.0 (Strategie 0.2.0 mit Relevanz-Sicht und gezielten Mustern, Regel v2 |
| Beide unabhängigen Empfehlungen sichtbar (PAI-Coach und Trainer-Coach in getrennten Fenstern) | ✅ |  |
| Trainer läuft ohne PAI-Seite weiter (keine Fehler) | ✅ |  |
| Nach Wiederöffnen: Gedächtnis erhalten und neue Hände kommen an (verpasste Hände über Trainer-Sicherung nachholbar) | ✅ | 12 → 12 → 16 |
| Unbekannte Schnittstellenversion wird abgelehnt | ✅ | nicht angenommen |
| Trainer-Sicherung nachträglich: verpasste Hände ergänzt, bekannte als Dubletten, keine Konflikte | ✅ | {"version":3,"checksum":"ok","total":20,"added":4,"duplicates":16,"conflicts":0,"rejected":0,"errors":0} |
| Keine Konsolenfehler (Trainer und PAI) | ✅ |  |

## 7c. Referenzdatensatz für System C (`tools/benchmark-reference.js --verify`)

✅ reproduziert: 948 Datensätze, ungültig 0, Listen-Prüfsumme `f7d6fbababa3a9ff…` (2026-11-28T12:01:49.906Z).

## 8. Modul F (Machine Learning) und Modul B (Computer Vision, offline)

Modul F 0.2.0: Abschlusslauf 2026-11-26T23:44:45.954Z, Modus final; Bericht `tests/results/ml/REPORT.md`.

Modul F 0.3.0: Lauf 2026-11-27T11:18:16.711Z, Modus v03 (neue Gegnergruppen); aktives Modell laut Register `docs/MODELLREGISTER.md`; Bericht `tests/results/ml-v03/NEUE_GEGNER.md`.

Fold-Kalibrierung 0.3.0 (Bericht `docs/KALIBRIERUNG_BERICHT_0.3.md`):

| Modell | Methode | Log Loss roh → kalibriert | obere Grenze ΔLL Tisch×Block / Gegner | übernommen |
|---|---|---|---|---|
| base | logistisch-kontext | 0.6834 → 0.6248 | -0.0502 / 0.0012 | nein |
| adaptive | isoton-strasse | 0.6131 → 0.5820 | -0.0233 / 0.0111 | nein |
| adaptiveMl | isoton-strasse | 0.5644 → 0.5306 | -0.0284 / -0.0119 | ja |

Modul B: 37/37 Kriterien bestanden (2026-11-28T12:00:08+01:00); Bericht `tests/results/vision/REPORT.md`.

| Kriterium | Beschreibung | Schwelle | Wert | Ergebnis |
|---|---|---|---|---|
| K1 | Saubere Testbilder: vollständig richtig erkannte unverdeckte offene Karten | >= 0.99 | 1 | ✅ bestanden |
| K2 | Standard-Testsplit: vollständig richtig erkannte unverdeckte offene Karten | >= 0.97 | 0.98685 | ✅ bestanden |
| K3 | Standard-Testsplit: Fehlerrate akzeptierter Merkmale (Maximum aus Rang und Farbe) | <= 0.005 | 0.00077 | ✅ bestanden |
| K4 | Test + Robustheit: erfundene Karten (akzeptierte Angaben ohne Sollkarte oder auf Rückseiten) | <= 0 | 0 | ✅ bestanden |
| K5 | Test + Robustheit: akzeptierte Angaben zu vollständig verdeckten Karten | <= 0 | 0 | ✅ bestanden |
| K6 | Standard-Testsplit: ECE der Sicherheit (Maximum aus Rang und Farbe) | <= 0.03 | 0.0023 | ✅ bestanden |
| K7 | Robustheitssplit: Fehlerrate akzeptierter Merkmale je Bedingung (Maximum) | <= 0.02 | 0 | ✅ bestanden |
| K8 | Pot (Standard-Testsplit, unverdeckt): richtig gelesen | >= 0.95 | 0.96774 | ✅ bestanden |
| K9 | Pot (Test + Robustheit): Fehlerrate akzeptierter Pot-Werte | <= 0.005 | 0 | ✅ bestanden |
| K10 | Laufzeit je Bild (gewähltes Verfahren, Standard-Testsplit): Median in ms | <= 300 | 184.9 | ✅ bestanden |
| K11 | Laufzeit je Bild: 95-%-Quantil in ms | <= 1000 | 545 | ✅ bestanden |
| K12 | Speicher eines Erkennungsaufrufs (größtes Testbild, tracemalloc) in MB | <= 250 | 85.9 | ✅ bestanden |
| K13 | Reale Bildschirmfotos des eigenen Trainers: falsch akzeptierte Werte | <= 0 | 0 | ✅ bestanden |
| K14 | Prüfsummen: abweichende oder fehlende Bilder | <= 0 | 0 | ✅ bestanden |
| K15 | test2 (alle Bedingungen): Fehlerrate akzeptierter Pot-Werte | <= 0.005 | 0 | ✅ bestanden |
| K16 | test2, fremde Schriftarten (DejaVu, Carlito, DM Sans): falsch akzeptierte Pot-Werte | <= 0 | 0 | ✅ bestanden |
| K17 | test2: erfundene Karten und akzeptierte Angaben auf Rückseiten | <= 0 | 0 | ✅ bestanden |
| K18 | test2: Fehlerrate akzeptierter Kartenmerkmale (Maximum aus Rang und Farbe) | <= 0.005 | 0 | ✅ bestanden |
| K19 | test2b (alle Bedingungen): Fehlerrate akzeptierter Pot-Werte | <= 0.005 | 0 | ✅ bestanden |
| K20 | test2b, starke Skalierung: falsch akzeptierte Pot-Werte | <= 0 | 0 | ✅ bestanden |
| K21 | test2b, Standardbedingungen: Pot richtig gelesen (unverdeckt) | >= 0.9 | 1 | ✅ bestanden |
| K22 | test4s: Pot richtig gelesen (unverdeckt) – Nachfolger von K8 | >= 0.95 | 0.97674 | ✅ bestanden |
| K23 | test4s: Fehlerrate akzeptierter Pot-Werte – Nachfolger von K9 | <= 0.005 | 0 | ✅ bestanden |
| K24 | test4v (alle Bedingungen): Fehlerrate akzeptierter Pot-Werte – Nachfolger von K19 | <= 0.005 | 0 | ✅ bestanden |
| K25 | test4v, Prüfschriften (sys_*, os_kombiniert): falsch akzeptierte Pot-Werte – Nachfolger von K16 | <= 0 | 0 | ✅ bestanden |
| K26 | test4s: saubere Bilder, vollständig richtig erkannte unverdeckte offene Karten – Nachfolger von K1 | >= 0.99 | 1 | ✅ bestanden |
| K27 | test4s: vollständig richtig erkannte unverdeckte offene Karten – Nachfolger von K2 | >= 0.97 | 0.99057 | ✅ bestanden |
| K28 | test4s: Fehlerrate akzeptierter Kartenmerkmale (Maximum aus Rang und Farbe) – Nachfolger von K3 | <= 0.005 | 0 | ✅ bestanden |
| K29 | test4s + test4v: erfundene Karten und akzeptierte Angaben auf Rückseiten – Nachfolger von K4/K17 | <= 0 | 0 | ✅ bestanden |
| K30 | test4s + test4v: akzeptierte Angaben zu vollständig verdeckten Karten – Nachfolger von K5 | <= 0 | 0 | ✅ bestanden |
| K31 | test4s: ECE der Sicherheit (Maximum aus Rang und Farbe) – Nachfolger von K6 | <= 0.03 | 0.00249 | ✅ bestanden |
| K32 | test4v: Fehlerrate akzeptierter Kartenmerkmale (Maximum aus Rang und Farbe) – Nachfolger von K18 | <= 0.005 | 0.00044 | ✅ bestanden |
| K33 | test4s: CPU-Zeit je Bild (Analyse + Entscheidung), Median in ms – Nachfolger von K10 | <= 300 | 107.4 | ✅ bestanden |
| K34 | test4s: CPU-Zeit je Bild, 95-%-Quantil in ms – Nachfolger von K11 | <= 1000 | 264.2 | ✅ bestanden |
| K35 | Speicher eines Erkennungsaufrufs (größtes Bild aus test4s, tracemalloc) in MB – Nachfolger von K12 | <= 250 | 89.1 | ✅ bestanden |
| K36 | test4s + test4v: Prüfsummen abweichend oder fehlend – Nachfolger von K14 | <= 0 | 0 | ✅ bestanden |
| K37 | test4v, Bedingungen mit der Trainerschrift (standard_v, render_*, dpr_pruef, gamma_pruef): Pot richtig gelesen (unverdeckt) – Mindestabdeckung, damit K24 nicht allein durch Enthaltung erfüllt wird | >= 0.75 | 0.88947 | ✅ bestanden |
