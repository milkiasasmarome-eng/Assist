# Qualitätsbewertung

Stand 28.11.2026, Version 0.4.0 (Entwicklungsfassung `0.4.0-dev`, Strategie `pai-040`). Grundlage sind ausschließlich ausgeführte
Tests und Prüfungen: [Testprotokoll](TESTPROTOKOLL.md), [Strategie-Bericht 0.4.0](STRATEGIE_BERICHT_0.4.md),
[Ursachenanalyse](STRATEGIE_ANALYSE_0.4.md), [Wiederaufbau](STRATEGIE_WIEDERAUFBAU_0.4.md), [ML-Bericht](ML_BERICHT_0.4.md),
[Gedächtnisbericht](GEDAECHTNIS_BERICHT_0.4.md), [Datenbankbericht](DATENBANK_BERICHT_0.4.md),
[Integrationsbericht](INTEGRATION_BERICHT_0.4.md), [Modul B](../tests/results/vision/REPORT.md) sowie fünf unabhängige Prüfberichte
(A Mathematik/Statistik, B Strategie-Engine, C ML/Leckage, D Gedächtnis/Datenbank, E Oberfläche/Vision/Integration). Nicht geprüfte
Teile erhalten keine Punkte. Die Matrix ist **gegenüber 0.2.0 und 0.3.0 unverändert** (Vorgabe §18).

## 1. Ergebnis in einem Satz

Nach der unveränderten Matrix erreicht 0.4.0 **≈ 8,3 von 10** (0.3.0: ≈ 8,0; 0.2.0: ≈ 7,5). Das Zwischenziel 9,0 ist **nicht
erreicht**. Der strategische Rückschritt von 0.3.0 ist behoben – 0.4.0 spielt auf einer neuen, unberührten Gruppe **Hand für Hand wie
0.2.0** –, eine Verbesserung gegenüber 0.2.0 ist aber nicht gezeigt, und der Abschlusstest ist am harten Kriterium H0a gescheitert
(2 ungültige Entscheidungen in 295.659, Fehler schon in 0.2.0). Kritische Fehler sind keine offen; **keine Freigabeempfehlung**.

## 2. Matrix (unverändert seit 0.2.0)

Mathematik 15 %, Strategie 20 %, Gegnergedächtnis 10 %, Mustererkennung 10 %, Machine Learning 10 %, visuelle Offline-Forschung 10 %,
Coach und Oberfläche 10 %, Datenbank und Sicherheit 5 %, Performance 5 %, Qualitätssicherung und Dokumentation 5 %. Jede Kategorie
0–10 Punkte: Anteil der Anforderungen, die implementiert **und** durch ausgeführte Tests belegt sind, abzüglich offener Befunde.
Begründete Einschätzungen, keine Messung.

## 3. Bewertung 0.4.0

| Kategorie | Gewicht | 0.3.0 | 0.4.0 | Begründung (Belege) |
|---|---|---|---|---|
| Mathematik | 15 % | 9,0 | 9,0 | Referenzabgleich 7/7; neue Statistik (einseitiger t-Test mit entartetem Fall, Holm-Intervalle, Trennschärfe mit nichtzentraler t-Verteilung) gegen scipy geprüft; Prüfbefunde A1–A9 behoben (u. a. Abbruch bei SD 0, Merkmalszerlegung, t-Quantil an den Rändern). |
| Strategie | 20 % | 6,5 | 7,0 | Ursache des Rückschritts nachgewiesen (Re-Raise-Modell −53,2, auch innerhalb 0.3.0 +31,8 beim Entfernen; exakte Gleichstände −25,9). Wiederaufbau nach vorab festgelegten Regeln; test5: H1 entartet belegt (identisch mit 0.2.0), H2 belegt (Rückfall +49,4 gegen Referenz-Bot), H3 +22,8 gegen 0.3.0. Dagegen: keine Verbesserung gegenüber 0.2.0, **H0a nicht bestanden**, Fold-Überschätzung 0,43 gegen 0,35, Regel 3 nicht vollständig präregistriert (L-64). Nur Simulator-Gegner, keine GTO-Lösung. |
| Gegnergedächtnis | 10 % | 9,0 | 9,0 | 13/13 Szenarien mit Speicherformat 3; 9 Datenbankfehler behoben (u. a. Profile nach Neustart, Mehrinstanz-Zwischenspeicher), Prüfbefunde D (oracle über Rohform-Sicherung, Klarnamen in Zusatzfeldern, Pflichtsicherung vor Migration) behoben. Offen: 1 Mio. Hände mit Format 3, Profilabruf 11,7 ms > 5 ms (unter Last). |
| Mustererkennung | 10 % | 8,5 | 8,5 | Teststärkestudie 350/350 Läufe, P1–P7 bestanden, exakte Rechnung bestätigt; Beleglage mit „unzureichende Daten“ und „widersprüchlich“. Dagegen: veraltete Schlussfolgerung nach Musterende (0/16 „verändert“ in 12.000 Händen), seltene Muster unter p ≈ 0,4 kaum erkennbar. |
| Machine Learning | 10 % | 8,5 | 8,5 | Neue unberührte Gruppe `fresh04`, Kalibrierung, Merkmalswichtigkeit, fehlende Daten; Kompatibilitätsprüfung beim Laden; Coach baut ML-Profile aus gespeicherten Händen (vorher nach jedem Neuladen leer). Dagegen: Modellwahl nur knapp und mit nachträglich ausgelegter Regel; Prognose und Nutzung in der Engine messen verschiedene Größen. |
| Visuelle Offline-Forschung | 10 % | 7,0 | 8,0 | 37/37 Kriterien auf neuen, vorab festgelegten Splits (Pot richtig 0,977; 0 falsch akzeptierte Pots), K8/K19 behoben ohne Grenzen zu senken. Dagegen: fremde Schriften überwiegend Enthaltung (54 %), K24 nur mit 0/198 (obere Grenze über 0,5 %), keine echten Windows-/macOS-Aufnahmen. |
| Coach und Oberfläche | 10 % | 7,5 | 8,0 | Anzeige der tatsächlich verwendeten Konfiguration (B4, C M-4), validierter Rückfall sichtbar, Nachbewertung ändert Empfehlung nicht mehr (E H-1), Worker ohne Wettlauf (E M-1); E2E 60/60, axe 54 Prüfungen ohne Verstoß, Integration 15/15 und 14 + 4 n. a. Offen: Hör- und Screenreader-Test, 915 Elemente Kontrast manuell. |
| Datenbank und Sicherheit | 5 % | 8,5 | 8,5 | Abbruchversuche 33/33 (SIGKILL), atomare Sicherungen, Migration nur mit Sicherung, `.gitignore` für Nebendateien. Dagegen: 1-Mio.-Lauf offen, Teil der Abbruchversuche mit Code vor DB-Fix 9. |
| Performance | 5 % | 8,5 | 8,0 | Entscheidung p95 ≤ 44 ms (test5, zwei Prozesse auf zwei Kernen); Import 16 % weniger CPU. Dagegen: Profilabruf bei 100.000 Händen 11,7 ms (Kriterium 5 ms verfehlt, unter Last), Speicher beim Import ≈ 2,7 GB. |
| Qualitätssicherung und Doku | 5 % | 9,0 | 9,5 | Fünf unabhängige Prüfungen vor bzw. getrennt von der Abschlussmessung (L-54 beachtet), Regressionstests für jeden bestätigten Befund, Präregistrierung mit nachgerechneter Trennschärfe, eingefrorener Arbeitsbaum, Tischblöcke, Reproduktion 20/20 Hand für Hand; CI grün. Dagegen: Regel 3 unvollständig präregistriert. |
| **Gewichtet** | 100 % | **≈ 8,0** | **≈ 8,3** | 0,15·9 + 0,20·7 + 0,10·9 + 0,10·8,5 + 0,10·8,5 + 0,10·8 + 0,10·8 + 0,05·8,5 + 0,05·8 + 0,05·9,5 = 8,25 |

## 4. Zielerreichung

| Ziel | Stand |
|---|---|
| Zwischenziel ≥ 9,0 | **nicht erreicht** (≈ 8,3); größter Abstand in Strategie (7,0) |
| Nichtunterlegenheit gegenüber 0.2.0 auf neuer Gruppe | **erreicht** (H1, entartet: identisch) |
| validierter Rückfall ohne ML | **erreicht** (H2; tatsächlich verwendet, V4-N1/N2) |
| keine kritischen Fehler, harte Kriterien | **nicht erreicht**: H0a (2 ungültige Entscheidungen) |
| Matrix unverändert | eingehalten |
| Langfristig ≥ 9,5 | nicht erreicht |

Eine hohe Gesamtpunktzahl verdeckt hier nichts: Die Strategie ist nur wieder auf dem Stand von 0.2.0, nicht besser.

## 5. Weg zu 9,5

Strategie (20 %): Fehler der Stichprobenziehung beheben (H0a), Fold-Überschätzung in der Engine aufklären, Verbesserungen gegenüber
0.2.0 einzeln Ende-zu-Ende nachweisen (z. B. die beschreibend starke Variante ohne Robustheitsprüfung unter falschen Annahmen prüfen),
neue unberührte Gruppe. Coach (10 %): Hör- und Screenreader-Test durch den Nutzer. Vision (10 %): echte Aufnahmen der eigenen
Oberfläche unter Windows/macOS. Gedächtnis/Muster: Erkennen des Musterendes. Eine 9,5 bleibt mit vereinfachten Modellen gegen
synthetische Gegner nur eingeschränkt aussagekräftig.

## 0.5.0-dev (28.11.2026, Matrix unverändert)

| Kategorie | Gewicht | 0.4.0 | 0.5.0-dev | Begründung (Belege) |
|---|---|---|---|---|
| Mathematik | 15 % | 9,0 | 9,5 | H0a behoben; Stichprobe gegen exakte Enumeration mit eval7 (TV ≤ 0,007, Negativkontrolle), alle Python-Referenzen und F8 ausgeführt. |
| Strategie | 20 % | 7,0 | 7,5 | Keine ungültige Entscheidung mehr (Reproduktion), Fold-Überschätzung im Basismodell diagnostiziert, Kandidat `pai-050` dev03/val04 bestanden. Dagegen: Mehrwert gegenüber 0.2.0 **nicht** gezeigt (test6 läuft), Kandidat dämpft die Anpassung (W1), val04 mehrfach genutzt (W4). |
| Gegnergedächtnis | 10 % | 9,0 | 9,0 | Geprüfte Übernahme visueller Hände (nur vollständig und regelkonform, Namensraum je Trainer). Musterende weiter offen. |
| Mustererkennung | 10 % | 8,5 | 8,5 | unverändert; Musterende (0/16) offen, Verfahren recherchiert (e-CUSUM). |
| Machine Learning | 10 % | 8,5 | 8,5 | Register- und Validierungsprüfung (ML_PRUEFUNG_0.5); Modellwahl Ensemble/GBM weiterhin ohne vorab festgelegtes Maß. |
| Visuelle Analyse | 10 % | 8,0 | 8,5 | JS-Erkennung im Paket, Assistent, Namen; synthetisch V1–V9/N1–N6; unabhängiger Trainer PokerTH: Karten 1,000, Stacks 1,000/0,975, fremdes Profil 100 % abgelehnt. Dagegen: Handrekonstruktion am echten Trainer nicht belegt (R4 P1 0/11, L-80), R2 durch Testgerüstfehler verbraucht (L-79). |
| Coach und Oberfläche | 10 % | 8,0 | 8,5 | Desktop-Anwendung, Betriebsart B mit eigenem Trainer (5/5), Betriebsarten sichtbar, a11y 0 Verstöße, Assistent 15/15. Windows ungetestet. |
| Datenbank und Sicherheit | 5 % | 8,5 | 9,0 | 1 Mio. Hände bestanden; Betriebsarten technisch durchgesetzt (Gegenproben), Netzsperre, Bildschirmfreigabe nur Offline-Seite. |
| Performance | 5 % | 8,0 | 8,5 | Profilabruf 1,66 ms (100k) / 2,07 ms (1 Mio.). Dagegen: Spitzen-RSS 5,1 GB bei 1 Mio. (Stand 0.5.0; nach dem begrenzten Profil-Zwischenspeicher 1,45 GB, DATENBANK_BERICHT_0.5.md – Korrektur 0.6.0, Befund Q1), Abschlusstest langsamer als geplant. |
| Qualitätssicherung und Doku | 5 % | 9,5 | 9,5 | Kriterien vor jeder Auswertung committet, Fehlschläge append-only, vier unabhängige Prüfagenten; Prüfung vor test6 fand W1–W4 rechtzeitig (L-54 wirksam). |
| **Gewichtet** | 100 % | **≈ 8,3** | **≈ 8,6** | 0,15·9,5 + 0,20·7,5 + 0,10·9 + 0,10·8,5 + 0,10·8,5 + 0,10·8,5 + 0,10·8,5 + 0,05·9 + 0,05·8,5 + 0,05·9,5 = 8,58 |

Zwischenziel ≥ 9,0: **nicht erreicht**. Harte Kriterien: H0a jetzt erfüllt (Reproduktion); Mehrwert gegenüber 0.2.0 offen (test6);
Windows-Test und Handrekonstruktion am unabhängigen Trainer offen.

## 0.5.0-dev, Nachtrag (28.11.2026, Matrix unverändert)

Nur Zeilen mit neuen Belegen; alle übrigen wie oben.

| Kategorie | Gewicht | vorher | jetzt | Begründung (Belege) |
|---|---|---|---|---|
| Mustererkennung | 10 % | 8,5 | 9,0 | Musterende mit e-CUSUM, Kriterien vor der Messung: Fehlalarm 0,12 % (Schranke 2,5 %), erkannt 15/16 statt 0/16, Verzögerung 33 statt 121–510 Fälle; Musterbeginn 15/16 statt 0/16 (optional). Dagegen: kleine Änderungen (0,20) spät, Wiederkehr nach „verändert“ nicht erkannt. |
| Visuelle Analyse | 10 % | 8,5 | 8,5 | Neu: Aktionswörter/Marken kalibrierbar, Wortvorlagen, synthetische Kette 25/25. Dagegen: am unabhängigen Trainer Namen 0,13, Aktionen 0,82/0,13, Rekonstruktion 2/33 und 3 falsch-vollständige Hände (R6); zwei Produktfehler erst dort gefunden (L-85, L-87). |
| **Gewichtet** | 100 % | ≈ 8,6 | **≈ 8,6** | 0,15·9,5 + 0,20·7,5 + 0,10·9 + 0,10·9 + 0,10·8,5 + 0,10·8,5 + 0,10·8,5 + 0,05·9 + 0,05·8,5 + 0,05·9,5 = 8,63 |

Zwischenziel ≥ 9,0: **nicht erreicht**. Offen: Mehrwert gegenüber 0.2.0 (test6 läuft, 58/120 Blöcke), Windows-Test, Handrekonstruktion
und Gedächtnis-Übernahme am unabhängigen Trainer.

## 0.5.1-dev (29.11.2026, Matrix unverändert)

| Kategorie | Gewicht | vorher | jetzt | Begründung (Belege) |
|---|---|---|---|---|
| Strategie | 20 % | 7,5 | 7,5 | test6 nach Plan: Kandidat +12,6 BB/100 über Tische, aber nicht über Besetzungen gesichert ⇒ nicht übernommen; Mehrwert gegenüber 0.2.0 weiter nicht gezeigt. Kennung pai-g-0.5.1 mit kontrolliertem Vergleich (V1/V2 je Hand identisch). |
| Visuelle Analyse | 10 % | 8,5 | 9,0 | Unabhängiger Trainer R7 (vorab festgelegt): Karten und Stacks 1,000, 70 % der Hände vollständig übernommen, 0 Abweichungen, Profile gleich der Referenz; Textprotokoll-OCR offline im Paket. Dagegen: Präzision 0,970 < 0,98, Anwendungslauf 2/14 (korrigiert, nicht neu bewertet). |
| Gegnergedächtnis | 10 % | 9,0 | 9,0 | Import regulärer PokerTH-Protokolle (175/181 Hände, Folgehand-Abgleich ohne Abweichung), Herkunft je Hand. |
| **Gewichtet** | 100 % | ≈ 8,6 | **≈ 8,7** | 0,15·9,5 + 0,20·7,5 + 0,10·9 + 0,10·9 + 0,10·8,5 + 0,10·9 + 0,10·8,5 + 0,05·9 + 0,05·8,5 + 0,05·9,5 = 8,68 |

Zwischenziel ≥ 9,0: **nicht erreicht** (Strategie 7,5 begrenzt). Windows-Ausführung weiterhin ungeprüft.

## 0.6.0-dev (30.11.2026) – Bewertungsregeln mit Pflichtkriterien

**Zwingende Abnahmekriterien** (ein nicht bestandenes Kriterium verhindert die Freigabe unabhängig von der Note; „Linux“ = am
Linux-Build desselben Codes nachgewiesen, ersetzt keinen Windows-Nachweis):

| Nr. | Pflichtkriterium | Nachweis | 0.5.1 | 0.6.0 |
|---|---|---|---|---|
| P1 | Datenintegrität (keine Doppelzählung, kein Fehlschlüssel, nur gültige Hände, Altdaten migriert) | V6-HV/IN, Migration, R8-DUP | nicht erfüllt (B6, D1–D3) | erfüllt (Linux) |
| P2 | Technisch wirksame Sicherheits- und Betriebsartentrennung | security.mjs 17/17, mode-b 5/5, V6-S | nicht erfüllt (S1–S14) | erfüllt (Linux); Windows offen |
| P3 | Austauschbarkeit der Datenquellen | adapter-removal (3 Szenarien) | nicht erfüllt (A1–A3) | erfüllt (Code); zweite Umgebung praktisch offen |
| P4 | Zuverlässige Aufzeichnung und Wiederherstellung | V6-RF, 10/30/60 min, SIGKILL | nicht erfüllt (B4) | erfüllt (Linux) |
| P5 | Ressourcenstabilität | Grenzen, Messungen | teilweise | erfüllt (Linux); 8-GB-Windows offen |
| P6 | Strategische Mindestqualität ohne unbeabsichtigte Regression | Regression je Hand, Live-Regression | erfüllt | erfüllt |
| P7 | Unabhängige Offline-Funktionsprüfung | R8 | nicht erfüllt (R7-P, R7-D) | siehe R8 unten |
| P8 | Windows-Funktionsfähigkeit | FAT_0.6 W-Fälle | offen | **offen (nur Nutzer)** |
| P9 | Vollständige Lizenzhinweise | `LIZENZEN/`, Build-Prüfung | nicht erfüllt (B2) | erfüllt |

**Kriterien je Kategorie** (Note = höchste Stufe, deren Bedingungen alle belegt sind; Selbstbewertung):
- *Mathematik:* 9 = unabhängige Referenzen für Bewertung/Equity; 9,5 = zusätzlich keine bekannte Annahme ungeprüfter Fälle.
- *Strategie:* 7,5 = regelkonform, kontrollierte Messungen nach Plan; ≥ 8,5 erst mit belegtem Mehrwert über Besetzungen hinweg.
- *Gegnergedächtnis:* 7,5 = je Quelle korrekt; 9 = quellenübergreifend ohne Doppelzählung, stabile Identität, eigener Spieler getrennt,
  Zeitachse ehrlich; 9,5 = zusätzlich zweite Umgebung und Windows.
- *Mustererkennung, ML:* unverändert (keine neuen Nachweise).
- *Visuelle Analyse:* 8 = Kette nutzbar, Kriterien teilweise verfehlt; 9 = unabhängige Prüfung (R8) aller Kriterien bestanden.
- *Coach/Oberfläche:* 8,5 = Linux geprüft, Windows offen.
- *Datenbank/Sicherheit:* 6,5 = bekannte Lücken in Trennung/Herkunft; 9 = Lücken geschlossen und am Build nachgewiesen.
- *Performance:* 7,5 = harte Grenze bei Aufnahmen; 8,5 = 60 min stabil, 8-GB-Windows offen.
- *Qualitätssicherung/Doku:* 8 = Werkzeug ≠ Produkt, Lizenzlücken; 9 = einheitlich, unabhängige Vorprüfung umgesetzt.

**Bewertung nach diesen Regeln** (0.5.1 rückwirkend mit denselben Regeln; Belege in `BEFUNDE_0.6.md`, `VISION_KRITERIEN_POKERTH_R8.md`):

| Kategorie | Gewicht | 0.5.1 (gleiche Regeln) | 0.6.0 | Begründung 0.6.0 |
|---|---|---|---|---|
| Mathematik | 15 % | 9,0 | 9,5 | dreiwertige Handprüfung, keine Annahme unentschiedener Fälle (D1) |
| Strategie | 20 % | 7,5 | 7,5 | unverändert; Regression je Hand und im Live-Pfad identisch; Mehrwert weiter nicht belegt |
| Gegnergedächtnis | 10 % | 7,5 | 8,5 | Dubletten über Quellen, Identität, eigener Spieler, Zeitart umgesetzt; R8-DUP 46/47 verfehlt (nach R8 korrigiert, nicht unabhängig bestätigt) |
| Mustererkennung | 10 % | 9,0 | 9,0 | unverändert |
| Machine Learning | 10 % | 8,5 | 8,5 | unverändert |
| Visuelle Analyse | 10 % | 8,0 | 8,5 | R8: K/S/P/H/H0/M bestanden, Anwendung volle Länge 47/47 richtig; DUP/D (X7) nicht |
| Coach und Oberfläche | 10 % | 8,5 | 8,5 | getrennter Trainer, Betriebsart über Hauptprozess, echter Trainer 5/5; Windows offen |
| Datenbank und Sicherheit | 5 % | 6,5 | 9,0 | S1–S14 behoben bzw. begründet, feindlicher Trainer 17/17, Vorprüfung H1 behoben |
| Performance | 5 % | 7,5 | 8,5 | Aufnahme 60 min stabil (RSS ≤ 225 MB), Grenzen; 8-GB-Windows offen |
| Qualitätssicherung und Doku | 5 % | 8,0 | 9,0 | Werkzeug = Produkt, unabhängige Vorprüfung umgesetzt, Lizenzen vollständig |
| **Gewichtet** | 100 % | **≈ 8,1** | **≈ 8,6** (8,55) | |

Zwischenziel 9,0 **nicht erreicht** (Strategie 7,5 begrenzt). Pflichtkriterien: P7 nicht erfüllt (R8-DUP), P8 offen (Windows) ⇒
**keine Freigabe**, unabhängig von der Note. Die frühere Angabe ≈ 8,7 für 0.5.1 war eine Selbsteinschätzung ohne Pflichtkriterien.
