# Testprotokoll

Erzeugt von `tools/report.js` am 2026-11-27 13:28 UTC aus den Ergebnisdateien in `tests/results/`. Nicht ausgeführte Tests erscheinen nicht und gelten als nicht geprüft.

## 1. Unit- und Integrationstests (`npm test`)

Ergebnis: **200 bestanden, 0 fehlgeschlagen** von 200 (Dauer 88.1 s).

| Test | Ergebnis | Dauer |
|---|---|---|
| P2-H1a Zwei gleichzeitige Importe in eine Instanz: keine verlorenen Beobachtungen (Speicher und SQLite) | ✅ | 2.4 s |
| P2-H1b Zwei Instanzen auf derselben SQLite-Datei, abwechselnd: dritte Instanz meldet verify().ok | ✅ | 838 ms |
| P2-H1c Zwei Prozesse importieren gleichzeitig in dieselbe SQLite-Datei | ✅ | 4.9 s |
| P2-M1 Auszahlung bei verdeckten Karten: unmögliche Aufteilungen abgelehnt, echter Split mit ungeradem Chip angenommen | ✅ | 2 ms |
| P2-M2 Einseitiger exakter Test: gültig bei ungleichen Gruppen; bei gleichen Gruppen = halber zweiseitiger Wert | ✅ | 1 ms |
| P2-M3 Wiederherstellung der Rohsicherung wächst linear | ✅ | 5.0 s |
| P2-M4 Schreibfehler in rebuildPlayer: Zustand heilt beim nächsten Import und nach Neustart | ✅ | 222 ms |
| P2-N6 Fehlgeschlagene Wiederherstellung behält die Speicherversion (keine Scheinmigration) | ✅ | 4 ms |
| P2-N4 Unterbrochene Löschung: nach Neustart kein Profil und kein Klarname mehr | ✅ | 80 ms |
| P2-N5 Rohsicherung mit aktueller Speicherversion wird ebenfalls geprüft | ✅ | 3 ms |
| P2-N8 erfc ohne Auslöschung im rechten Rand | ✅ | 1 ms |
| P2-N10 Reine Board-Straße ist kein Draw des Spielers (Simulator-Bots behalten das alte Verhalten) | ✅ | 1 ms |
| P2-N11 Namen wie constructor und __proto__ werden korrekt gezählt | ✅ | 6 ms |
| J1: Entscheidungsdatensatz besteht die Formatprüfung, Manipulation und Oracle-Leck werden erkannt | ✅ | 103 ms |
| J2-1 Versiegelter Entscheidungsteil ist gültig; später Bekanntes ändert das Siegel nicht | ✅ | 78 ms |
| J2-2 Manipulation und zukünftige Information im Entscheidungsteil werden erkannt | ✅ | 28 ms |
| J2-3 JSON Lines: Rundreise und gemeldete Fehlzeilen | ✅ | 57 ms |
| H1 Alle Entscheidungsereignisse des Trainers werden unabhängig nachgespielt; Pot, Call-Betrag und Raise-Grenzen stimmen überein | ✅ | 24 ms |
| H2 Empfehlungen für alle Ereignisse: legal und innerhalb von 2 s | ✅ | 10.6 s |
| H3 Unzulässige Felder (z. B. Gegnerkarten, Coach-Empfehlung) werden abgelehnt | ✅ | 1 ms |
| H4 Widersprüchliche Ereignisse werden abgelehnt (falscher Platz am Zug, falsche Boardlänge) | ✅ | 0 ms |
| H5 Abgeschlossene Hände: gültiges pai.hand/1, Übernahme ins Gedächtnis, Duplikate erkannt | ✅ | 214 ms |
| H6 Eigener Spieler wird als „self“ erkannt und nicht als Gegner geführt; Trainer-Sicherung derselben Hand ist Dublette | ✅ | 10 ms |
| H7 Widersprüchliche oder erweiterte Ereignisse werden abgelehnt (Prüfrunde 3, M-5/M-6/N-8) | ✅ | 1 ms |
| C1 Entscheidung ⇒ eigene Empfehlung angezeigt und gesprochen, Latenz gemessen (≤ 2 s) | ✅ | 56 ms |
| C2 Aktion vor Ende der Berechnung ⇒ Empfehlung veraltet, nicht gesprochen, trotzdem nachbewertet | ✅ | 60 ms |
| C3 Neue Entscheidung während der Berechnung ⇒ vorherige veraltet, Sprache abgebrochen | ✅ | 132 ms |
| C4 Nachbewertung: Empfohlene Aktion ⇒ kein Verlust; Zuordnung der Größe zur nächsten Option | ✅ | 55 ms |
| C5 Fehlerprofil und Latenzübersicht über eine Sitzung | ✅ | 1.1 s |
| C6 Unbekannte Version/Typ und widersprüchliche Ereignisse werden verworfen | ✅ | 0 ms |
| C7 Abgeschlossene Hand wird an das Gedächtnis weitergereicht | ✅ | 0 ms |
| C8 Nachanalyse: Entscheidungspunkte aus gespeicherten Trainer-Händen werden nachgespielt und bewertet | ✅ | 1.0 s |
| C9 Coach-Karte: nach der eigenen Aktion „gehandelt“, eine abgelehnte neue Entscheidung wird angezeigt (Prüfrunde 3, H-2) | ✅ | 11 ms |
| A2: Side Pots – drei All-ins mit unterschiedlichen Stacks (handgerechnet) | ✅ | 3 ms |
| A2: Nicht gecallter Einsatz wird zurückgegeben, Fold-Gewinn ohne Showdown | ✅ | 0 ms |
| A2: Split Pot – ungerader Chip an den ersten Gewinner links vom Button | ✅ | 1 ms |
| A1-Regeln: Mindest-Raise und Re-Raise-Höhe | ✅ | 1 ms |
| A1-Regeln: Unvollständiger All-in-Raise öffnet das Raisen nicht wieder | ✅ | 0 ms |
| A1-Regeln: Spieler, der noch nicht gehandelt hat, darf nach unvollständigem Raise erhöhen | ✅ | 0 ms |
| A1-Regeln: Heads-up – Button ist Small Blind, handelt preflop zuerst, postflop zuletzt | ✅ | 0 ms |
| A1-Regeln: Check bei offenem Einsatz und Call ohne Einsatz werden abgelehnt | ✅ | 0 ms |
| A3: PokerTrainer-Sicherung wird vollständig importiert und geprüft | ✅ | 28 ms |
| A4: Beschädigte Daten werden mit Fehlermeldung abgelehnt, nichts wird teilweise übernommen | ✅ | 95 ms |
| A1/A5: Simulator – 2.000 Hände ohne Regel- oder Chipfehler, reproduzierbar | ✅ | 1.3 s |
| Prüfbefund H-1: Auszahlungen an Gefoldete und falsche Rückgaben werden erkannt | ✅ | 1 ms |
| Prüfbefund N-2: erzwungene Einsätze und to/allIn-Felder werden vollständig geprüft | ✅ | 0 ms |
| Prüfbefund M-1: kumulierte kurze All-ins ab einem vollen Raise öffnen das Raisen wieder (TDA 49-A) | ✅ | 0 ms |
| Prüfbefund N-1: Heads-up, BB all-in für weniger als den SB – keine Aktion mehr nötig | ✅ | 0 ms |
| I8-1 JSON Lines: Rundreise ohne Verlust, Herkunft ergänzt | ✅ | 171 ms |
| I8-2 Fehlerhafte, unvollständige und fremde Zeilen werden je Zeile gemeldet, gültige trotzdem übernommen | ✅ | 4 ms |
| I8-3 Pseudonymisierung: stabile Pseudonyme je Salz, keine Namen, gültig und importierbar | ✅ | 317 ms |
| I8-4 gzip: verlustfreie Rundreise, deutliche Verdichtung | ✅ | 60 ms |
| C1: 5-Karten-Vollenumeration ergibt die kombinatorischen Kategorienzahlen | ✅ | 142 ms |
| Bewertung stimmt mit der unabhängigen Referenzbewertung überein (200.000 zufällige 5–7-Karten-Hände) | ✅ | 3.7 s |
| Bewertung: Sonderfälle (Wheel, Steel Wheel, Kicker, Gleichstand) | ✅ | 1 ms |
| C7: Range-Parser und Kombinatorik | ✅ | 11 ms |
| C8: Odds-Formeln auf Referenzfällen | ✅ | 0 ms |
| Exakte Equity: Symmetrie, Summe 1, bekannte Werte | ✅ | 606 ms |
| Monte Carlo: Methode gekennzeichnet, reproduzierbar mit Seed, Intervall angegeben | ✅ | 96 ms |
| C6: Monte-Carlo-Kalibrierung – 95-%-Intervall überdeckt den exakten Wert in 93–97 % von 400 Läufen | ✅ | 1.2 s |
| Monte Carlo mit Ranges berücksichtigt Card Removal (gegen exakten Wert) | ✅ | 83 ms |
| Board-Textur und Handmerkmale | ✅ | 2 ms |
| Statistik: Wilson, Beta-Posterior, BH, Belastbarkeit, Bruchpunkt | ✅ | 2 ms |
| D1: Szenario 1 – Open, Squeeze/3-Bet, Fold to 3-Bet, C-Bet, Check-Raise, Double Barrel | ✅ | 8 ms |
| D1: Szenario 2 – Limp, Overlimp, Iso, Limp-Call/-Fold, C-Bet, Fold to C-Bet, WTSD/W$SD | ✅ | 2 ms |
| D1: Szenario 3 – Steal, Blind Defense, 4-Bet, Fold to 4-Bet, 5-Bet | ✅ | 1 ms |
| D1: Szenario 4 – Walk: Big Blind ohne Entscheidung hat keine VPIP-Gelegenheit | ✅ | 0 ms |
| D1: Szenario 5 – Heads-up, Delayed C-Bet, Check-Raise am Turn, Blind Defense | ✅ | 1 ms |
| D10: Kennzahlen sind mit und ohne Oracle-Feld identisch | ✅ | 1.4 s |
| D5: Dubletten verändern keine Kennzahl; Konflikte (gleiche ID, anderer Inhalt) werden gemeldet | ✅ | 308 ms |
| D3: Gleicher Name aus zwei Quellen ergibt zwei getrennte Profile | ✅ | 4 ms |
| Inkrementelle Profile = Neuberechnung aus Rohdaten, auch bei Lieferung außer der Reihe | ✅ | 2.6 s |
| D4: SQLite – Profil nach Prozessneustart identisch | ✅ | 704 ms |
| D4: IndexedDB – Profil nach Schließen und erneutem Öffnen identisch | ✅ | 495 ms |
| D6: Manipulierte Rohdaten werden erkannt | ✅ | 273 ms |
| D7: Sicherung und Wiederherstellung – Rundlauf gleich, Manipulation der Sicherung wird abgelehnt | ✅ | 496 ms |
| D8: Migration – unversionierter Speicher und neue Formatversion mit Sicherung davor | ✅ | 184 ms |
| D9: Gezielte Löschung – keine Spur des Spielers in Profilen, Rohdaten und Hypothesen | ✅ | 405 ms |
| Absturz mitten im Schreiben: Cache bleibt konsistent, beim nächsten Öffnen wird aus Rohdaten neu berechnet | ✅ | 348 ms |
| Prüfbefund H-2: Bayes-Glättung – n = 0 ergibt den Prior, Wert liegt im Glaubwürdigkeitsintervall | ✅ | 14 ms |
| Prüfbefund M-2: Raise-Gelegenheiten nur, wenn ein Raise erlaubt ist; Turn-C-Bet nur nach gecallter Flop-C-Bet | ✅ | 5 ms |
| Prüfbefund M-3: erneuter Import derselben PokerTrainer-Sicherung ergibt Dubletten, keine Konflikte | ✅ | 52 ms |
| Prüfbefund M-4: nach Schreibfehler heilt der nächste Import im selben Prozess | ✅ | 161 ms |
| Prüfbefund M-5: verify erkennt fehlende und in Nebenfeldern manipulierte Profile | ✅ | 147 ms |
| Prüfbefund M-6/H-3: Löschmodus "remove-hands" und physische Löschung in der SQLite-Datei | ✅ | 135 ms |
| Prüfbefund M-7/N-4: Sicherung vor Migration ist wiederherstellbar; fehlerhafte Wiederherstellung hinterlässt leeren Speicher | ✅ | 174 ms |
| Prüfbefund N-3: Spieler-IDs mit reserviertem Präfix werden beim Import abgelehnt | ✅ | 1 ms |
| Prüfbefund N-7: gleiche Zeitstempel – Ingest und Neuberechnung ergeben identische Profile | ✅ | 324 ms |
| F1: featurize – Merkmalsvektor, Maske, Situationsschlüssel; action/size werden nicht gelesen | ✅ | 3 ms |
| F2: Keine Leckage – Zeilen ändern sich nicht, wenn spätere Hände hinzukommen; Oracle wird nicht verwendet | ✅ | 622 ms |
| F2b: Keine Leckage aus der laufenden Hand – Profil zur Entscheidung = Profil aus strikt früheren Händen | ✅ | 1.2 s |
| F3: ML-Profil chronologisch; Adapter für Profile aus src/memory/profile.js | ✅ | 191 ms |
| F4: Reproduzierbarer Datensatz-Hash, Splits nach Spieler disjunkt | ✅ | 192 ms |
| F5: Alle Modelle – nur legale Aktionen > 0, Summe 1, JSON-Rundreise ohne Abweichung, API = Zeilenvorhersage | ✅ | 3.8 s |
| F6: Reproduzierbares Training (gleicher Seed ⇒ identische Gewichte) | ✅ | 1.7 s |
| F7: Gradient der maskierten Softmax (logistische Regression) gegen finite Differenzen; L-BFGS auf Rosenbrock | ✅ | 1 ms |
| F8: Logistische Regression gegen scikit-learn (unabhängige Referenz) | ✅ | 1.1 s |
| F9: Modellregister – Übernahme nur mit bestandenen Tests, Rollback, Prüfsumme, Rückfall des Predictors | ✅ | 26 ms |
| F10: Vorhersage-API – ohne Register, mit Gedächtnisprofil, Summen, Latenz < 1 ms | ✅ | 194 ms |
| F11: Kennzahlen auf handgerechnetem Beispiel; Bootstrap deterministisch | ✅ | 1 ms |
| F12: Verhaltensklassifizierung – Wahrscheinlichkeiten je Typ, Summe 1, besser als Gleichverteilung | ✅ | 120 ms |
| F13: Populations-Prior entspricht der Erzeugung (tools/ml/build-prior.js) | ✅ | 861 ms |
| F14: Dateispeicher – Register übersteht Neustart; ausgeliefertes Register models/ unbeschädigt und ladbar | ✅ | 79 ms |
| E1: Limp-Referenzszenario – Schritte 1 bis 8 | ✅ | 1.4 s |
| E2: Selection Bias – 20 von 100 Limps aufgedeckt, 80 bleiben unbekannt | ✅ | 103 ms |
| E5: Hypothesen werden nur mit Daten nach ihrer Entstehung bestätigt | ✅ | 61 ms |
| Mustersuche: findet ein eingebautes Limp-Muster über aufgedeckte Hände ohne vorprogrammierte Regel | ✅ | 37 ms |
| Prüfbefunde K-1/M-8: Entscheidung fällt genau einmal auf dem geplanten Umfang und wird nicht neu berechnet | ✅ | 61 ms |
| R1 (F-1): mlContext.canRaise entspricht der Regel-Engine, wenn der Held heads-up all-in geht | ✅ | 3 ms |
| R2 (F-2): mlContext stimmt für den unmittelbar folgenden Gegner mit dem Trainingskontext (extract.js) überein | ✅ | 579 ms |
| R3 (F-3): zweiter Rollback reaktiviert nicht die zurückgenommene Version | ✅ | 19 ms |
| R4 (F-3): zurückgenommene Version ist ohne neue Annahmeprüfung nicht erneut übernehmbar | ✅ | 7 ms |
| R5 (F-4): Predictor liefert auch bei einem Modell mit NaN-Ausgabe legale Wahrscheinlichkeiten und zählt den Fehler | ✅ | 1 ms |
| R6 (Kontrolle): Rollback überspringt beschädigte Versionen | ✅ | 2 ms |
| S-H1 Call mit kurzem Stack: Pot Odds und Call-EV nur über den gewinnbaren Pot | ✅ | 45 ms |
| S-H2 Side Pot: Royal Flush auf dem Board ⇒ jeder Bet hat denselben EV wie Check | ✅ | 110 ms |
| S-H2b Side-Pot-Call (R18): TT gegen River-Bet in den Side Pot mit kurzem All-in-Gegner wird nicht gefoldet | ✅ | 103 ms |
| S-M1 All-in-Gegner kann nicht folden: P(alle folden) = 0 für jeden Raise | ✅ | 83 ms |
| S-H3 Spieler hinter dem Helden: Call mit QQ am BTN gegen UTG-Open ist nicht ≈ 0 BB | ✅ | 72 ms |
| C-M1 Fold, obwohl Check möglich war, wird bewertet (nicht null) | ✅ | 54 ms |
| C-M2 Nicht angebotene Größe weit weg von jeder Option wird nicht als "Gut" bewertet | ✅ | 78 ms |
| S-M2 ML ohne Profildaten: keine Anpassung mit der Begründung "über den ganzen Unsicherheitsbereich" | ✅ | 63 ms |
| V-M2 Kalibrierung: Ergebnis enthält die Fold-Vorhersage des tatsächlich verwendeten Modells | ✅ | 57 ms |
| V-M1 Test-Pool disjunkt zu dev/devshift; Strategiewechsel liegen innerhalb von R1 (1.000 Hände) | ✅ | 1 ms |
| R3-H1 Rohsicherung einer neueren Speicherversion wird abgelehnt; der Speicher bleibt nutzbar | ✅ | 59 ms |
| R3-M1 SQLite: Fehler am Ende eines Schreibabschnitts ⇒ Rollback und verworfener Cache; Folgeimport bleibt korrekt | ✅ | 634 ms |
| R3-M2 clearAll unter der Sperre: eine zweite Instanz übernimmt keine gelöschten Hände in Profile | ✅ | 186 ms |
| R3-N1 Zwei SQLite-Verbindungen im selben Prozess: kein Stillstand, keine verlorenen Aktualisierungen | ✅ | 639 ms |
| R3-N4 Große Lieferungen werden in Teilen geschrieben; verify während eines Imports meldet keine Scheinabweichungen | ✅ | 531 ms |
| G2-1 AA UTG ungeöffnet: Raise, kein Limp/Fold, kein All-in bei 100 BB | ✅ | 127 ms |
| G2-2 72o UTG ungeöffnet: Fold | ✅ | 111 ms |
| G2-3 Check möglich ⇒ Fold wird nicht angeboten | ✅ | 36 ms |
| G2-4 River mit den Nuts (Royal Flush) wird nicht gecheckt | ✅ | 68 ms |
| G2-5 Nut Flush gegen River-Bet: nie Fold | ✅ | 57 ms |
| G2-6 Alle angebotenen Beträge sind legal | ✅ | 24 ms |
| G2-7 Mehrwege: Equity gegen alle aktiven Gegner (5 Spieler am Flop ⇒ 4 Gegner) | ✅ | 31 ms |
| G2-8 Kurzer Stack (15 BB): All-in wird angeboten, mit AKo am Button gespielt | ✅ | 51 ms |
| G2-9 Ohne Gegnerdaten keine Anpassung (robust) | ✅ | 181 ms |
| G2-10 Eine einzelne Beobachtung genügt nicht für eine Anpassung | ✅ | 94 ms |
| G2-11 Determinismus: gleicher Seed ⇒ gleiche Empfehlung und gleiche EVs | ✅ | 19 ms |
| G2-12 Laufzeit: Mehrwege-Flop mit 1.500 Stichproben unter 2 s | ✅ | 15 ms |
| G2-13 Kennzeichnung: Methode "model", Hinweis "keine gelöste GTO-Strategie" | ✅ | 20 ms |
| G2-14 Verteidigungsanteil: monoton fallend in der Einsatzgröße, Standardgröße ⇒ 1 − f0 | ✅ | 0 ms |
| G2-15 Klassen-Equity-Tabelle: Plausibilität (AA vs. KK ≈ 82 %, Symmetrie) | ✅ | 4 ms |
| G2-16 Gegen einen All-in-Shove (4-Bet-Pot) callt 72o nicht | ✅ | 3 ms |
| G2-17 Unter MIN_N Beobachtungen bleibt das adaptive Modell beim Basiswert; mit Daten Beta-Posterior mit Intervall | ✅ | 1 ms |
| V3-A1 t-Quantil exakt (Vergleich mit scipy.stats.t.ppf) | ✅ | 8 ms |
| V3-A2 Cluster-Intervall über Tische aus den R2c-Rohwerten = Ergebnis des Prüfskripts (scipy) | ✅ | 84 ms |
| V3-A3 Audit-Befund reproduzierbar: Robustheitskosten (K5 in 0.2.0) nur mit Batch Means signifikant, über Tische nicht | ✅ | 1 ms |
| V3-I1 Ohne ausdrückliche Berechtigung kein Import | ✅ | 2 ms |
| V3-I2 Prüflauf schreibt nichts und meldet, was geschehen würde | ✅ | 368 ms |
| V3-I3 Herkunft: Prüfsumme der Datei, Dateiname und Zeitpunkt in den Händen, Protokolleintrag; gzip wird erkannt | ✅ | 400 ms |
| V3-I4 Dubletten und Konflikte: erneuter Import = Dubletten; geänderter Inhalt bei gleicher ID = Konflikt, nicht überschrieben | ✅ | 525 ms |
| V3-I5 Fehlerbehandlung: kaputte, zu lange, fremde Zeilen und Oracle werden einzeln gemeldet; gültige Zeilen trotzdem übernommen | ✅ | 6 ms |
| V3-I6 Pseudonymisierung: keine Original-IDs, Namen oder Dateinamen im Speicher; Salz nur als Fingerabdruck im Bericht | ✅ | 475 ms |
| V3-E1 E-Wert gegen numerische Integration (scipy.integrate.quad) | ✅ | 1 ms |
| V3-E2 E-Wert: Fehlerrate unter H0 bei fortlaufender Prüfung ≤ α (Simulation, p = p0) | ✅ | 408 ms |
| V3-E3 Beta-Binomial-Kern: Summe über alle x ergibt mit Binomialkoeffizient 1 | ✅ | 0 ms |
| V3-R1 Pausen-Vorwert: dokumentierte Formel, Untergrenze 0,2, streng fallend | ✅ | 0 ms |
| V3-R2 Ohne längere Pause ist die Relevanz-Sicht identisch mit recent (keine Regression der Strategie) | ✅ | 615 ms |
| V3-R3 Verträglichkeit: Posterior-Mittel gegen numerische Integration (scipy.integrate.quad), Monotonie, Randfälle | ✅ | 14 ms |
| V3-R4 Pause löscht nichts: lifetime, firstSeen und gezeigte Hände bleiben; Relevanz sinkt nur im Gewicht | ✅ | 191 ms |
| V3-R5 Gegnermodell nutzt nach Rückkehr mit neuem Verhalten die neue Rate schneller als 0.2.0 (recent) | ✅ | 429 ms |
| V3-T1 Gezielte Muster: unbekannte Karten zählen nie als Beleg; Oracle wird abgelehnt | ✅ | 353 ms |
| V3-T2 Gezielte Muster: Grenzen und Korrektur der Auswahlverzerrung | ✅ | 1 ms |
| V3-T3 Gelegenheiten: Limp/Check im ungeöffneten Pot passiv, Raise aggressiv; gegen einen Raise Call = flat | ✅ | 1 ms |
| V3-T4 Belastbare Schlussfolgerung erreicht das Range-Modell (Gewicht je Klasse), Hypothese allein nicht | ✅ | 1 ms |
| V3-R6 relevanceCounts: offene Pause (Sicht jetzt) eröffnet virtuell einen Abschnitt | ✅ | 5 ms |
| V3-C1 Spieler-ID-Zwischenspeicher: nach ROLLBACK und neuem Spieler keine geteilten IDs, Löschung trifft nur den Spieler | ✅ | 504 ms |
| V3-C1b Zwei Instanzen: nach Löschung in A liefert B keine fremden Hände für den gelöschten Spieler | ✅ | 155 ms |
| V3-C2 Löschung meldet die Verdichtung ehrlich: offener Leser ⇒ compacted false mit Warnung; ohne Leser true | ✅ | 4.2 s |
| V3-C7 PokerTrainer-Sicherung: Trainingshände werden nicht übernommen und gezählt | ✅ | 44 ms |
| V3-C9/C10 Beschädigte Hand: handsOf/Sicherung überspringen und melden; verifySample prüft every und meldet Versatz | ✅ | 292 ms |
| V3-C13 Neueres SQLite-Layout wird nicht geöffnet und nicht herabgestuft | ✅ | 117 ms |
| V3-C14 remove-hands: keine verwaisten Spieler-Schlüssel | ✅ | 269 ms |
| V3-C6 Gezielte Muster inkrementell = vollständige Neuberechnung (auch nach verspäteter Hand und Löschung) | ✅ | 4.4 s |
| V3-B1 Ohne Gegnerdaten keine Anpassung: adaptive EVs = Basis-EVs auch mit Kalibrator (v2 und ctx) | ✅ | 1.7 s |
| V3-B1b Kalibrator je Gegner: ohne Profil Basis-Kalibrator, mit Profilparametern adaptiver Kalibrator | ✅ | 126 ms |
| V3-B3 Regel ctx passt nicht an, wenn der Vorteil unter beiden Grenzvarianten negativ ist | ✅ | 412 ms |
| V3-B4 Preflop-Rollen: kalte Spieler 4-betten selten; P(4-Bet) gegen eine 3-Bet = 1 − (1 − 0,12)(1 − 0,015)³ | ✅ | 145 ms |
| V3-B5 Mehrweg nach Re-Raise: tiefer Stack hinter dem Raiser gibt einen sicheren Split nicht auf (Royal Flush auf dem Board) | ✅ | 88 ms |
| V3-B6 Re-Raise nur mit vollständigem Mindest-Raise; V3-B8 kein Re-Raise gegen ein All-in des Helden | ✅ | 97 ms |
| V3-B7 Re-Raiser in Handlungsreihenfolge: nach UTG-Open re-raist zuerst HJ, dann CO, BTN, SB, BB | ✅ | 96 ms |
| V3-B9 Postflop gegen einen eigenen Raise: feste Re-Raise-Anteile (Setzer 0,06), nicht Raise gegen Bet | ✅ | 23 ms |
| V3-B10 TiltBot: Auslösung genau nach Händen mit Verlust ≥ tiltBB (auch mit Nachkauf), nie nach Gewinnen | ✅ | 1.2 s |
| V3-B11 MimicBot passt sich an: aggressiver Tisch ⇒ foldet schwache Hände öfter, blufft seltener | ✅ | 1 ms |
| V3-A2 Unsicherheit nach Pause: lange Pause ohne Verhaltensänderung gilt nicht als „verändert“ | ✅ | 193 ms |
| V3-A4 Gezielte Muster: erzwungener All-in-Call ohne Raise-Möglichkeit ist keine Gelegenheit | ✅ | 9 ms |
| V3-K1 Kalibratoren (Nachtrag 2): isotone Blöcke mit mindestens 50 Reaktionen; nicht übernommene Modelle werden nicht verwendet | ✅ | 1 ms |
| V3-G0 Engine-Version 0.3.0, Kennzeichnung bleibt "model" (keine GTO-Behauptung) | ✅ | 186 ms |
| V3-RR1 Preflop-Open: P(mindestens ein Re-Raise) = 1 − (1 − 0,06)^5 (Basis-3-Bet-Anteil, fünf Gegner ohne Aktion) | ✅ | 175 ms |
| V3-RR2 Postflop Heads-up: Raise-Wahrscheinlichkeit = Basisanteil Raise gegen Bet (0,08), nach Check = Check-Raise (0,08) | ✅ | 149 ms |
| V3-RR3 Re-Raise-Modell aus ⇒ keine Re-Raises; mit den Nuts ist jede Bet mit Modell mindestens so viel wert und der Held callt den Re-Raise | ✅ | 82 ms |
| V3-RR4 Gesplitteter Pot (Royal Flush auf dem Board): Re-Raises ändern den EV nicht (Prüfrunde 3, S-H2, mit Re-Raise-Modell) | ✅ | 35 ms |
| V3-RR5 Heads-up: Fold-Wahrscheinlichkeit des Gegners = P(alle folden); Fold + Raise ≤ 1 | ✅ | 35 ms |
| V3-C1 Kalibrierungsschnittstelle: konstanter Kalibrator p = 0,3 ⇒ Fold-Wahrscheinlichkeit des Gegners ≈ 0,3 | ✅ | 304 ms |
| V3-RB1 Regel "ctx": wenige Beobachtungen ⇒ unsicher; stabile, gut beobachtete Gegner ⇒ stabil | ✅ | 4 ms |
| V3-RB2 Regel "ctx" liefert P(Vorteil > 0) und Sicherheitsforderung; Basismodus unverändert | ✅ | 3.1 s |
| V3-F1 Neue Gegnerfamilien: keine Regelverstöße, Zustand bleibt über Hände erhalten (TiltBot, MimicBot) | ✅ | 1.3 s |
| V3-P1 Pools: keine Spieler-ID in zwei Pools; test3 teilt keinen Typ-/Parametersatz mit Entwicklung oder Validierung | ✅ | 8 ms |

## 2. Abgleich mit unabhängigen Referenzen (`npm run test:reference`)

Datum 2026-11-27 06:44, Dauer 33 s, Gesamt: ✅ bestanden.

| ID | Prüfung | Ergebnis | Detail |
|---|---|---|---|
| C9 | Statistische Funktionen gegen scipy (je 300 Zufallsfälle) | ✅ bestanden | betaInc 1.5e-13, betaQuantile 2.0e-14, normalQuantile 1.9e-14, normalCdf 1.9e-15, wilson 1.1e-16, binomialUpper 1.2e-13, binomialLower 8.2e-14 |
| C9b | Randbereiche: relativer Fehler gegen scipy | ✅ bestanden | binomialLower 1.1e-12, binomialUpper 2.9e-13, normalCdf 4.2e-15, normalQuantile 4.8e-11 |
| C4 | Exakte Heads-up-Equity gegen eval7-Enumeration (20 Matchups) | ✅ bestanden | größte Abweichung 1.11e-16, Fehler 0 |
| C5 | Exakte Multiway-Equity gegen Python-Enumeration (6 Matchups, inkl. 3-Wege-Preflop) | ✅ bestanden | größte Abweichung 0.00e+00 |
| C10 | Exakte Range-gegen-Range-Equity gegen Python-Enumeration (5 Fälle) | ✅ bestanden | größte Abweichung 5.55e-17 |
| C3a | Ordnung gegen phevaluator (1.000.000 Hände; ≙ alle Paarvergleiche) | ✅ bestanden | 0 Ordnungsverletzungen zwischen 4798 Rangklassen, 2.4 s |
| C3b | Ordnung gegen treys (200.000 Hände) | ✅ bestanden | 0 Ordnungsverletzungen zwischen 4715 Rangklassen |

## 3. Langläufer (`npm run test:long`)

### C2 – 7-Karten-Vollenumeration (133.784.560 Hände)

✅ bestanden · 2026-11-27T05:45:26.315Z · Node v22.23.5, linux/x64, Version 0.2.0-dev · Laufzeit 3 s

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
 "seconds": 3
}
```

### C11 – Performance Equity

✅ bestanden · 2026-11-27T05:45:30.087Z · Node v22.23.5, linux/x64, Version 0.2.0-dev · Laufzeit 3.8 s

```json
{
 "exactHUPreflop": {
  "runs": 15,
  "medianMs": 204.5,
  "p95Ms": 342.7
 },
 "monteCarlo10k": {
  "runs": 40,
  "medianMs": 4.4,
  "p95Ms": 26.1
 },
 "monteCarlo10k3way": {
  "runs": 20,
  "medianMs": 7.7,
  "p95Ms": 21.1
 }
}
```

### A1 – Simulator-Invarianten (≥ 100.000 Hände, 6er und 9er mit Ante)

✅ bestanden · 2026-11-27T05:45:42.174Z · Node v22.23.5, linux/x64, Version 0.2.0-dev · Laufzeit 12.1 s

```json
{
 "hands": 120000,
 "invalid": 0,
 "violations": 0,
 "chipErrors": 0,
 "showdowns": 37429,
 "allIns": 6150,
 "errors": [],
 "seconds": 12.1
}
```

### D2 – Kennzahlen gegen Simulator-Wahrheit (20.000 gegen 200.000 Hände)

✅ bestanden · 2026-11-27T05:46:12.701Z · Node v22.23.5, linux/x64, Version 0.2.0-dev · Laufzeit 30.5 s

```json
{
 "pairs": 177,
 "covered": 172,
 "coverage": 0.9718,
 "misses": [
  "sim/d0 foldToCbetTurn: Stichprobe 0.210 [0.155, 0.277], Wahrheit 0.301",
  "sim/d4 fourBet: Stichprobe 0.116 [0.097, 0.139], Wahrheit 0.143",
  "sim/d4 foldToCbetTurn: Stichprobe 0.074 [0.045, 0.121], Wahrheit 0.126",
  "sim/d5 donkFlop: Stichprobe 0.074 [0.062, 0.089], Wahrheit 0.060",
  "sim/d5 wtsd: Stichprobe 0.724 [0.712, 0.735], Wahrheit 0.704"
 ]
}
```

### D11 – Skalierung: 5.000 Profile, 100.000 Hände (SQLite)

✅ bestanden · 2026-11-27T05:47:59.530Z · Node v22.23.5, linux/x64, Version 0.2.0-dev · Laufzeit 106.8 s

```json
{
 "profiles": 5000,
 "hands": 100000,
 "generateSeconds": 7.3,
 "ingestSeconds": 72,
 "ingestPerHandMs": 0.72,
 "profileColdMs": {
  "median": 0.358,
  "p95": 0.566
 },
 "profileWarmMs": {
  "median": 0.107,
  "p95": 0.212
 },
 "handHistoryMs": {
  "median": 1.57,
  "p95": 2.66
 },
 "verifySeconds": 22.5,
 "verifyOk": true,
 "dbMB": 370.5
}
```

### E3 – Strategiewechsel-Erkennung (20 Wechsler, 200 stationär)

✅ bestanden · 2026-11-27T05:49:01.301Z · Node v22.23.5, linux/x64, Version 0.2.0-dev · Laufzeit 61.8 s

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

✅ bestanden · 2026-11-27T05:55:42.222Z · Node v22.23.5, linux/x64, Version 0.2.0-dev · Laufzeit 400.9 s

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

ℹ️ Auswertung · 2026-11-27T05:55:54.048Z · Node v22.23.5, linux/x64, Version 0.2.0-dev · Laufzeit 11.8 s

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

✅ bestanden · 2026-11-27T05:56:21.938Z · Node v22.23.5, linux/x64, Version 0.2.0-dev · Laufzeit 27.9 s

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

✅ bestanden · 2026-11-27T05:56:43.838Z · Node v22.23.5, linux/x64, Version 0.2.0-dev · Laufzeit 2.4 s

```json
{
 "pokertrainer": {
  "hands": 3000,
  "errors": 0,
  "showdowns": 999,
  "sidePots": 53,
  "splitPots": 26,
  "allIns": 710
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

Nicht ausgeführt.

## 4c. Robustheitsstudie 0.3.0 (Pool `robstudy`, Arbeitspaket 6)

Nicht ausgeführt.

## 5. Gegnergedächtnis über die Zeit (`tools/memory-scenarios.js`)

Lauf 2026-11-27T13:05:11.146Z, Version 0.3.0-dev. Definitionen 0.3.0 (`docs/GEDAECHTNIS_KRITERIEN_0.3.md`): 13/13; Definitionen 0.2.0: 7/9.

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
| S12 | Mehrfache Pausen (4 × 90 Tage, je 150 Hände, gleiches Verhalten, 20 Seeds): lifetime = Summe aller Phasen, 4 Abschnitte; mittlerer absoluter Fehler der Relevanz-VPIP nach der letzten Phase kleiner als der nur aus der letzten Phase | ✅ bestanden | {"hands":1200,"lifetimeN":1161,"sumN":1161,"epochs":4,"mergedWeights":[null,0.3397,0.3463,0.3526],"seedsOk":20,"of":20,"maeRelevance":0.0159,"maeLastPhaseOnly":0.0207} |
| S13 | Keine Löschung durch Pause oder Pflege: nach 365 Tagen Pause, verify(), rebuild(), Sicherung und Wiederherstellung ist das Profil mit allen Händen vorhanden; erst deletePlayer() entfernt es | ✅ bestanden | {"verifyOk":true,"handsAfterRestore":400,"deletedOnlyByRequest":true} |
| S14 | Migration 0.2.0 → 0.3.0: ein mit dem Code von 0.2.0 angelegter SQLite-Speicher wird mit Sicherung davor auf Format 2 migriert; Rohdaten (Anzahl, Hashes) unverändert, lifetime-Zähler gleich, Profile haben die Relevanz-Sicht | ✅ bestanden | {"storeVersion":2,"backupHands":600,"rawHands":600,"oldRawHands":600,"hashesEqual":true,"lifetimeEqual":true,"newStatKeys":["raiseVsBet","raiseVsBet@BTN","raiseVsBet@BB","fourBetOpener","fourBetOpener@UTG","raiseVsBet@CO","fourBetOpener@CO","fourBetOpener@HJ","raiseVsBet@HJ","raiseVsBet@UTG","fourBetOpener@BTN"],"hasRelevance":true,"verifyOk":true} |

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
| 1000000 | 5000 | 2894.1 | 346 | 4800 | 1.678 / 10.317 | 46.11 | Prüfsummen/Gültigkeit ok (228.7 s) | 240/4800 ok | 681.4 | 3627 | ✅ bestanden |

**0.2.0 (Layout 1, zum Vergleich)**

| Hände | Spieler | Import s | Hände/s | Profile | Profilabruf ms (Median/p95) | Handverlauf ms (Median) | Prüfung | Stichprobe | DB MB | Spitzen-RSS MB | Ergebnis |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 30000 | 5000 | 13.6 | 2214 | 4800 | 0.231 / 3.86 | 0.51 | vollständig ok (21.7 s) | – | 143.4 | 1082 | ✅ bestanden |
| 100000 | 5000 | 77.1 | 1297 | 4800 | 0.404 / 2.015 | 1.87 | vollständig ok (63 s) | – | 383.3 | 2665 | ✅ bestanden |
| 1000000 | 5000 | 1177.9 | 849 | 4800 | 0.837 / 1.597 | 125.44 | Prüfsummen/Gültigkeit ok (350.5 s) | – | 3148.6 | 3274 | ✅ bestanden |

## 7. Oberflächentest (`npm run test:e2e`)

37/37 bestanden, 2026-11-27T13:20:47.655Z.

| Prüfung | Ergebnis | Detail |
|---|---|---|
| Dashboard gerendert | ✅ |  |
| Beispielsituation berechnet | ✅ | {"status":"angezeigt","ms":456.09999999962747,"best":"Fold"} |
| Latenz ≤ 2 s | ✅ | 456 ms |
| ML-Fold-Schätzung standardmäßig aktiv und geladen | ✅ | {"on":true,"info":"gbm-v6 (active)"} |
| Coach nutzt Standardkonfiguration 0.3.0 (Re-Raise-Modell, Kalibrierung) | ✅ | {"robustRule":"v2","reraise":true,"calibration":"foldcal-0.3.0-2026-11-27","targeted":0} |
| Hände über die Schnittstelle im Gedächtnis | ✅ | 30 |
| Schnittstellen-Latenz p95 ≤ 2 s | ✅ | Median 94 ms, max 189 ms |
| Nach der Aktion keine „Empfehlung“ mehr für die alte Situation | ✅ | Vergangen – du hast gehandelt (Gut, EV-Verlust 0,00 BB) · Preflop · ge |
| Live-Region für Screenreader gefüllt | ✅ | Empfehlung: Fold |
| Eigener Spieler nicht als Gegner gezählt (5 Gegner) | ✅ | 5 Gegner |
| Nachbewertung nach „acted“ | ✅ | 12 |
| Veraltete Empfehlung wird nicht als aktuell angezeigt | ✅ |  |
| Ansicht dashboard (Kompakt) | ✅ | Gegnergedächtnis 30 Hände · 5 Gegner Coach-Entscheidungen 14 |
| Ansicht dashboard (Experte) | ✅ | Gegnergedächtnis 30 Hände · 5 Gegner Coach-Entscheidungen 14 |
| Ansicht coach (Kompakt) | ✅ |  Sprachausgabe Modell  robust (Standard) nur Basismodell ada |
| Ansicht coach (Experte) | ✅ |  Sprachausgabe Tempo  Modell  robust (Standard) nur Basismod |
| Ansicht analyse (Kompakt) | ✅ | Bewertungen dieser Sitzung Fehler 2 Kleiner Fehler 3 Gut 8 P |
| Ansicht analyse (Experte) | ✅ | Bewertungen dieser Sitzung Fehler 2 Kleiner Fehler 3 Gut 8 P |
| Ansicht memory (Kompakt) | ✅ | 5 Gegner Name	Hände	zuletzt Quirin	30	1.1.1970, 01:00:00 Alm |
| Ansicht memory (Experte) | ✅ | 5 Gegner Name	Hände	zuletzt Quirin	30	1.1.1970, 01:00:00 Alm |
| Ansicht ml (Kompakt) | ✅ | Modellregister (Modul F) · aktiv: gbm-v6 Version	Modell	Stat |
| Ansicht ml (Experte) | ✅ | Modellregister (Modul F) · aktiv: gbm-v6 Version	Modell	Stat |
| Ansicht data (Kompakt) | ✅ | Speicher  IndexedDB (dieser Browser)  30 Hände · belegt 0,3  |
| Ansicht data (Experte) | ✅ | Speicher  IndexedDB (dieser Browser)  30 Hände · belegt 0,3  |
| Ansicht system (Kompakt) | ✅ | Versionen  PAI 0.3.0-dev (Entwicklungsfassung) · Engine pai- |
| Ansicht system (Experte) | ✅ | Versionen  PAI 0.3.0-dev (Entwicklungsfassung) · Engine pai- |
| Gedächtnis: Relevanz, Verlauf und Beleglage sichtbar | ✅ | Langzeitgedächtnis: 30 Hände, 1 Sitzungen, nichts gelöscht |
| Systemübersicht: technische Diagnose | ✅ |  |
| Import Trainer-Sicherung | ✅ | 14:20:25 Import pokertrainer-sicherung.json: 15 neu, 0 Dubletten, 0 Konflikte (gleiche ID, anderer Inhalt – nicht übernommen), 0 abgelehnt |
| Import Handhistorie ohne Bestätigung abgelehnt | ✅ | Fehler: Bitte zuerst bestätigen, dass diese Handdaten analysiert werden dürfen. |
| Import Handhistorie pseudonymisiert | ✅ | Import (pseudonymisiert): 120 Zeilen, 120 gültig, 0 abgelehnt, 120 neu, 0 Dubletten, 0 Konflikte · Prüfsumme 04a560361cc5 |
| Integritätsprüfung | ✅ | In Ordnung: 165 Hände, Profile und Index stimmen mit den Rohdaten überein. |
| Stichprobenprüfung | ✅ | Stichprobe in Ordnung: 4 von 17 Profilen (Versatz 0) aus 195 Händen neu berechnet und gleich. |
| Nachanalyse | ✅ | 76 Zeilen |
| Nach Neustart: Gedächtnis und Fehlerprofil erhalten | ✅ | {"hands":165,"err":2} |
| Smartphone mit Inhalt: kein horizontaler Überlauf (alle Ansichten, beide Darstellungen) | ✅ | 0 px |
| Keine Konsolenfehler | ✅ |  |

## 7b. Gemeinsamer End-to-End-Test PokerTrainer ↔ PAI (`tests/e2e-integration.mjs`)

15/15 bestanden, 2026-11-27T13:23:15.050Z, Trainer {"dir":"/home/claude/pokertrainer"}.

| Prüfung | Ergebnis | Detail |
|---|---|---|
| Kopplung: Entscheidungen, Aktionen und Hände kommen in PAI an | ✅ | {"sent":{"dec":34,"acted":34,"hands":12},"pai":{"decisions":34,"graded":34,"hands":12,"lat":{"n":26,"median":124.5,"p95":303.69999999925494,"max":1801.200000001 |
| Nachbewertung je eigener Aktion | ✅ | 34/34 |
| Keine abgelehnten Ereignisse | ✅ |  |
| Antwortzeit p95 ≤ 2 s | ✅ | Median 125 ms, p95 304 ms |
| Entscheidungsereignis: genau die beobachtbaren Felder | ✅ | actions,bb,board,button,decisionId,handId,heroCards,heroSeat,sb,seats,street,ts,type,v |
| Entscheidungsereignis: eigene Karten vorhanden, Aktionen vollständig nachspielbar | ✅ |  |
| Keine verbotenen Felder (Seeds, Bot-Stile, Coach-Daten, fremde Karten) in Ereignissen | ✅ | {} |
| Handereignis: nur öffentliche Form + eigene Karten | ✅ |  |
| PAI-Empfehlung aus eigener Engine (pai-g-0.3.0, Methode model) | ✅ | {"engine":"pai-g-0.3.0","method":"model","cfg":{"robustRule":"v2","reraise":true,"calibration":"foldcal-0.3.0-2026-11-27","targeted":0}} |
| Beide unabhängigen Empfehlungen sichtbar (PAI-Coach und Trainer-Coach in getrennten Fenstern) | ✅ |  |
| Trainer läuft ohne PAI-Seite weiter (keine Fehler) | ✅ |  |
| Nach Wiederöffnen: Gedächtnis erhalten und neue Hände kommen an (verpasste Hände über Trainer-Sicherung nachholbar) | ✅ | 12 → 12 → 16 |
| Unbekannte Schnittstellenversion wird abgelehnt | ✅ | nicht angenommen |
| Trainer-Sicherung nachträglich: verpasste Hände ergänzt, bekannte als Dubletten, keine Konflikte | ✅ | {"added":4,"duplicates":16,"conflicts":0,"rejected":0} |
| Keine Konsolenfehler (Trainer und PAI) | ✅ |  |

## 7c. Referenzdatensatz für System C (`tools/benchmark-reference.js --verify`)

✅ reproduziert: 948 Datensätze, ungültig 0, Listen-Prüfsumme `f7d6fbababa3a9ff…` (2026-11-27T13:17:32.583Z).

## 8. Modul F (Machine Learning) und Modul B (Computer Vision, offline)

Modul F 0.2.0: Abschlusslauf 2026-11-26T23:44:45.954Z, Modus final; Bericht `tests/results/ml/REPORT.md`.

Modul F 0.3.0: Lauf 2026-11-27T11:18:16.711Z, Modus v03 (neue Gegnergruppen); aktives Modell laut Register `docs/MODELLREGISTER.md`; Bericht `tests/results/ml-v03/NEUE_GEGNER.md`.

Fold-Kalibrierung 0.3.0 (Bericht `docs/KALIBRIERUNG_BERICHT_0.3.md`):

| Modell | Methode | Log Loss roh → kalibriert | obere Grenze ΔLL Tisch×Block / Gegner | übernommen |
|---|---|---|---|---|
| base | logistisch-kontext | 0.6834 → 0.6248 | -0.0502 / 0.0012 | nein |
| adaptive | isoton-strasse | 0.6131 → 0.5820 | -0.0233 / 0.0111 | nein |
| adaptiveMl | isoton-strasse | 0.5644 → 0.5306 | -0.0284 / -0.0119 | ja |

Modul B: 18/21 Kriterien bestanden (2026-11-27T13:23:42+01:00); Bericht `tests/results/vision/REPORT.md`.

| Kriterium | Beschreibung | Schwelle | Wert | Ergebnis |
|---|---|---|---|---|
| K1 | Saubere Testbilder: vollständig richtig erkannte unverdeckte offene Karten | >= 0.99 | 1 | ✅ bestanden |
| K2 | Standard-Testsplit: vollständig richtig erkannte unverdeckte offene Karten | >= 0.97 | 0.98685 | ✅ bestanden |
| K3 | Standard-Testsplit: Fehlerrate akzeptierter Merkmale (Maximum aus Rang und Farbe) | <= 0.005 | 0.00077 | ✅ bestanden |
| K4 | Test + Robustheit: erfundene Karten (akzeptierte Angaben ohne Sollkarte oder auf Rückseiten) | <= 0 | 0 | ✅ bestanden |
| K5 | Test + Robustheit: akzeptierte Angaben zu vollständig verdeckten Karten | <= 0 | 0 | ✅ bestanden |
| K6 | Standard-Testsplit: ECE der Sicherheit (Maximum aus Rang und Farbe) | <= 0.03 | 0.0023 | ✅ bestanden |
| K7 | Robustheitssplit: Fehlerrate akzeptierter Merkmale je Bedingung (Maximum) | <= 0.02 | 0 | ✅ bestanden |
| K8 | Pot (Standard-Testsplit, unverdeckt): richtig gelesen | >= 0.95 | 0.92627 | ❌ nicht bestanden |
| K9 | Pot (Test + Robustheit): Fehlerrate akzeptierter Pot-Werte | <= 0.005 | 0 | ✅ bestanden |
| K10 | Laufzeit je Bild (gewähltes Verfahren, Standard-Testsplit): Median in ms | <= 300 | 262.4 | ✅ bestanden |
| K11 | Laufzeit je Bild: 95-%-Quantil in ms | <= 1000 | 1120.2 | ❌ nicht bestanden |
| K12 | Speicher eines Erkennungsaufrufs (größtes Testbild, tracemalloc) in MB | <= 250 | 85.9 | ✅ bestanden |
| K13 | Reale Bildschirmfotos des eigenen Trainers: falsch akzeptierte Werte | <= 0 | 0 | ✅ bestanden |
| K14 | Prüfsummen: abweichende oder fehlende Bilder | <= 0 | 0 | ✅ bestanden |
| K15 | test2 (alle Bedingungen): Fehlerrate akzeptierter Pot-Werte | <= 0.005 | 0 | ✅ bestanden |
| K16 | test2, fremde Schriftarten (DejaVu, Carlito, DM Sans): falsch akzeptierte Pot-Werte | <= 0 | 0 | ✅ bestanden |
| K17 | test2: erfundene Karten und akzeptierte Angaben auf Rückseiten | <= 0 | 0 | ✅ bestanden |
| K18 | test2: Fehlerrate akzeptierter Kartenmerkmale (Maximum aus Rang und Farbe) | <= 0.005 | 0 | ✅ bestanden |
| K19 | test2b (alle Bedingungen): Fehlerrate akzeptierter Pot-Werte | <= 0.005 | 0.00662 | ❌ nicht bestanden |
| K20 | test2b, starke Skalierung: falsch akzeptierte Pot-Werte | <= 0 | 0 | ✅ bestanden |
| K21 | test2b, Standardbedingungen: Pot richtig gelesen (unverdeckt) | >= 0.9 | 0.92593 | ✅ bestanden |
