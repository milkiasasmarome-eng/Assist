# Qualitätsbewertung

Stand 27.11.2026, Version 0.3.0 (Entwicklungsfassung, Engine `pai-g-0.3.0`). Grundlage sind ausschließlich ausgeführte Tests
([Testprotokoll](TESTPROTOKOLL.md), [Strategie-Bericht 0.3.0](STRATEGIE_BERICHT_0.3.md), [Kalibrierungsbericht](KALIBRIERUNG_BERICHT_0.3.md),
[Datenbankbericht](DATENBANK_BERICHT_0.3.md)) und die unabhängigen Prüfungen ([Audit 0.2.0](AUDIT_0.2.0.md), [Prüfrunde 0.3](PRUEFRUNDE_0.3.md)).
Nicht implementierte oder nicht ausreichend geprüfte Teile erhalten keine Punkte. Die Matrix ist **gegenüber 0.2.0 unverändert**
(Vorgabe des Entwicklungsauftrags 0.3.0).

## 1. Ergebnis in einem Satz

Nach der unveränderten Matrix erreicht 0.3.0 **≈ 8,0 von 10** (0.2.0: ≈ 7,5). Das Ziel 9,0 ist **nicht erreicht**. Gedächtnis,
Muster, ML, Datenbank und Qualitätssicherung sind deutlich besser; die Strategie ist **schwächer als 0.2.0** (auf zwei unberührten Pools
−21,4 und −26,1 BB/100) und zieht die Gesamtnote herunter. Kritische Fehler sind keine bekannt. **Keine Freigabe** – sie setzt den
Abnahmetest und die ausdrückliche Zustimmung des Nutzers voraus.

## 2. Matrix (unverändert seit 0.2.0)

Mathematik 15 %, Strategie 20 %, Gegnergedächtnis 10 %, Mustererkennung 10 %, Machine Learning 10 %, visuelle Offline-Forschung 10 %,
Coach und Oberfläche 10 %, Datenbank und Sicherheit 5 %, Performance 5 %, Qualitätssicherung und Dokumentation 5 %.
Jede Kategorie erhält 0–10 Punkte: Anteil der Anforderungen, die implementiert **und** durch ausgeführte Tests bzw. Prüfungen belegt
sind, abzüglich offener Befunde. Die Punkte sind begründete Einschätzungen, keine Messung.

## 3. Bewertung 0.3.0

| Kategorie | Gewicht | 0.2.0 | 0.3.0 | Begründung (Belege) |
|---|---|---|---|---|
| Mathematik | 15 % | 9,0 | 9,0 | Neue Statistikfunktionen gegen Referenzen geprüft: t-Quantil gegen scipy (relativ < 1e-9, V3-A1), Cluster-Intervall gleich dem Prüfskript (V3-A2), E-Werte relativ < 1e-7 (V3-E1); Verträglichkeitsgewicht gegen numerische Integration (≤ 1,5·10⁻³); Referenzabgleich 7/7. Offen wie in 0.2.0: `betaQuantile`-Ränder, Monte Carlo bei 4 × AK. |
| Strategie | 20 % | 7,0 | 6,5 | Erreicht: Re-Raise-Modell mit kalibrierter Vorhersage (0,105 / 0,110), Regel `ctx` besser als `v2` und ohne messbare Robustheitskosten (K6, K7, Studie mit 6 Kategorien), ML mit großem Nutzen (K8), K1/K2 bzw. T1/T2 in rund 1,7 Mio. Entscheidungen (test3 und test4) bestanden, Ergebnisse auf zwei unberührten Pools repliziert (K3/T7: +64,7 bzw. +78,3 gegen `tag`). Dagegen: **Standard schwächer als 0.2.0** (K4 −21,4, T5 −26,1, beide über Tische und Besetzungen), ohne ML höchstens auf `tag`-Niveau (test3 darunter), Fold-Kalibrierung des Standards nicht erreicht (K9 0,476 / 0,400); der kalibrierte Kandidat brachte keinen Gewinn (T3); Korrekturen ohne Ende-zu-Ende-Messung eingefroren (L-56). Nur Simulator-Gegner, keine GTO-Lösung. |
| Gegnergedächtnis | 10 % | 8,0 | 9,0 | S7 und S8 gelöst: Relevanz-Sicht nach Pausen ohne Datenverlust (S7a–d für 1/5/30/90/365 Tage), Szenarien 13/13 nach vorab festgelegten Definitionen; nach den alten Definitionen 7/9 (S7/S8 in der alten Form waren schlecht kalibriert bzw. nicht erfüllbar – dokumentiert, nicht abgeschwächt: S8 verlangt jetzt Bildung, unabhängige Bestätigung, Trennschärfe 20/20 und 0/160 Fehlschlüsse). 1 Mio. Hände: 681,6 MB statt 3.148,6 MB, Spitze 2.446 MB statt 3.274 MB, Handverlauf 41 statt 125 ms, Profil-Stichprobe 240/4.800 ohne Abweichung. Offen: Relevanzgewicht je Abfrage neu (A-6). |
| Mustererkennung | 10 % | 7,5 | 8,5 | Gezielte Muster mit E-Werten, Familie vorab benannt (Mehrfachtests), Auswahlkorrektur am Showdown, Bestätigung nur aus späteren Händen; Beobachtungen, bestätigte Showdowns, unbekannte Karten, Hypothese und Schlussfolgerung getrennt (S8d); Prüfbefunde A-4/A-9 behoben. Schwach: seltene Muster mit 30–50 % Häufigkeit (0/20 bzw. 7/20, beschreibend), `flatPremium` ohne Trennschärfe. |
| Machine Learning | 10 % | 7,5 | 8,5 | Neue Gegnergruppen nie zuvor verwendet, getrennte Gruppen für Training, Validierung, Kalibrierung und Abschluss; `test2` nicht wiederverwendet; neuronales Netz geprüft und ohne Vorteil (nicht verwendet); aktiv `gbm-v6` nach unveränderten Kriterien; strategischer Nutzen auf unberührtem Pool groß (K8: +96,4 BB/100 [80,3; 112,5], über Besetzungen [68,7; 124,2]). Grenzen: 26 Testspieler, Familien vom selben Entwickler, nur synthetische Daten. |
| Visuelle Offline-Forschung | 10 % | 5,5 | 7,0 | Pot-Lesen mit Statusstufen erkannt/unsicher/nicht erkannt, neue Schriften, Auflösungen und Kontraste, zwei neue unabhängige Splits; 19/21 Kriterien, auf `test2` 0 falsch akzeptierte Pots und Karten, Laufzeit p95 345 ms ohne Parallellast (K11). Nicht bestanden: K8 (Pot richtig 0,926), K19 (1 falsch akzeptierter Pot in fremder Schrift, 0,66 %); kleine Darstellungen und manche Schriften werden fast immer verworfen; keine Windows/macOS-Aufnahmen. Bleibt offline und ungekoppelt. |
| Coach und Oberfläche | 10 % | 7,0 | 7,5 | Neue Bereiche (Langzeit/Relevanz, Zeitverlauf, Hypothesenstatus, Unsicherheit, Modellvergleich, Analysehistorie, Trainingsauswertung, Modulübersicht, Datenbankverwaltung, Diagnose, Import), Kompakt- und Expertenansicht, Warnung ohne ML-Schätzung; E2E 37/37 lokal und in GitHub Actions; PokerTrainer-Schnittstelle auf aktuellem `main`, gemeinsamer E2E 15/15, Entwurfs-PR. Nicht geprüft: Hörtest der Sprachausgabe, Screenreader; Pages nicht eingeschaltet. |
| Datenbank und Sicherheit | 5 % | 7,5 | 8,5 | SQLite-Layout 2 mit geprüfter Migration (Sicherung per `VACUUM INTO` mit Zählprüfung, Layoutschutz), Löschung mit ehrlicher Verdichtungsmeldung, beschädigte Datensätze isoliert, Importarchitektur (Berechtigung, Größenlimits, Herkunft, Pseudonymisierung, Dubletten, Prüflauf); Prüfbefunde C-1–C-16 bis auf C-8 (Modul B) behoben. Offen: zweite Prüfsumme (P2-N7), gemeinsame Herkunft auf GitHub Pages. |
| Performance | 5 % | 8,5 | 8,5 | Entscheidung p95 ≤ 89 ms unter Volllast (K2); Speicher und Abfragen bei 1 Mio. Händen deutlich besser (siehe Gedächtnis). Dagegen: Import bei gleicher Last 1,6× langsamer als 0.2.0; alle Zeiten dieser Sitzung unter Parallellast. |
| Qualitätssicherung und Doku | 5 % | 8,5 | 9,0 | Präregistrierungen mit Nachträgen **vor** den Läufen, Prüfrunde mit drei unabhängigen Agenten (5 hohe, 14 mittlere Befunde, Regressionstests), alle betroffenen Messungen wiederholt, erzeugte Tabellen statt handgeschriebener Zahlen, nachträgliche Analysen klar getrennt, CI auf GitHub grün. Dagegen: Prüfung lief anfangs parallel zur Abschlussmessung (L-54), Ende-zu-Ende-Messung vor dem Einfrieren fehlte (L-56), Langläufer erst am Ende ausgeführt (9/9 bestanden). |
| **Gewichtet** | 100 % | **≈ 7,5** | **≈ 8,0** | 0,15·9 + 0,20·6,5 + 0,10·9 + 0,10·8,5 + 0,10·8,5 + 0,10·7 + 0,10·7,5 + 0,05·8,5 + 0,05·8,5 + 0,05·9 = 8,00 |

## 4. Zielerreichung

| Ziel | Stand |
|---|---|
| 0.3.0 ≥ 9,0 | **nicht erreicht** (≈ 8,0); größter Abstand in Strategie (6,5) und visueller Forschung (7,0) |
| Matrix von 0.2.0 unverändert | eingehalten |
| Langfristig ≥ 9,5 | nicht erreicht |

Begründung, warum nicht höher bewertet wird: Die Strategie ist mit 20 % die schwerste Kategorie, und das zentrale Ziel des Auftrags für sie
(Verbesserung gegenüber 0.2.0 auf einem unberührten Pool) ist zweimal unabhängig verfehlt. Teilerfolge der Arbeitspakete 4–7 werden
angerechnet, wiegen den Rückstand aber nicht auf. Mit den Punkten von 0.2.0 für die Strategie (7,0) läge 0.3.0 bei ≈ 8,1.

## 5. Weg zu 9,5

Größte Hebel nach Gewicht: **Strategie (20 %)** – Fold-Wahrscheinlichkeit des Basismodells aus Entwicklungsdaten schätzen statt
fester Annahmen (`PRE_FOLD`), Kalibrierungsdaten mit ≥ 30 Gegnern erheben, Ende-zu-Ende-Messung gegen die Vorversion vor jedem
Einfrieren, Spielbaum für spätere Straßen; **visuelle Forschung (10 %)** – Ziffernverwechslung in fremden Schriften, Laufzeit ohne Last;
**Coach (10 %)** – Hör- und Screenreader-Test, Veröffentlichung. Eine 9,5 ist mit vereinfachten Modellen gegen synthetische Gegner nur
eingeschränkt aussagekräftig; der Nutzer sollte festlegen, welche Nachweise dafür gelten.
