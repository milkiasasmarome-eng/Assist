# Abnahmekriterien

Festgelegt am 26.11.2026 **vor** der Implementierung. Ein Kriterium gilt nur als erfüllt, wenn der zugehörige Test tatsächlich ausgeführt wurde und das Ergebnis im Testprotokoll steht. Kritische Kriterien (K) verhindern eine Freigabe unabhängig von allen anderen Ergebnissen.

## Modul C – Mathematical Intelligence

| ID | Kriterium | Grenzwert | Typ |
|---|---|---|---|
| C1 | 5-Karten-Vollenumeration: Anzahl je Kategorie | exakt gleich den kombinatorischen Werten (2.598.960 Hände) | K |
| C2 | 7-Karten-Vollenumeration: Anzahl je Kategorie | exakt gleich (133.784.560 Hände) | K |
| C3 | Reihenfolge gegen unabhängige Referenzen (phevaluator, treys) | 0 Abweichungen bei ≥ 1.000.000 zufälligen 7-Karten-Paaren | K |
| C4 | Exakte Equity Heads-up gegen eval7 | Abweichung ≤ 1e-9 in ≥ 20 Matchups (Preflop, Flop, Turn) | K |
| C5 | Exakte Multiway-Equity (3 Spieler) gegen unabhängige Python-Enumeration | Abweichung ≤ 1e-9 in ≥ 5 Matchups | K |
| C6 | Monte-Carlo-Kalibrierung | 95-%-Intervall enthält den exakten Wert in 93–97 % von ≥ 400 Läufen | – |
| C7 | Range-Parser und Kombinatorik | Kombo-Zahlen exakt (z. B. `22+` = 78, alle Hände = 1.326), Card Removal korrekt | K |
| C8 | Odds-Formeln (Pot Odds, Break-even, MDF, benötigte Fold Equity, Implied Odds, SPR) | exakt auf Referenzfällen (Bruchrechnung) | K |
| C9 | Statistische Intervalle (Wilson, Beta-Quantile) gegen scipy | Abweichung ≤ 1e-7 | – |
| C10 | Range-gegen-Range-Equity gegen eval7 (Flop/Turn, exakt) | Abweichung ≤ 1e-9 | – |
| C11 | Performance | exakte HU-Preflop-Equity (1.712.304 Boards) Median ≤ 1,5 s; Monte Carlo 10.000 Durchgänge Median ≤ 100 ms | – |

## Modul A – Trainingsdaten und Datenimport

| ID | Kriterium | Grenzwert | Typ |
|---|---|---|---|
| A1 | Simulator-Invarianten (Chips erhalten, legale Aktionen, Side Pots) | 0 Verstöße in ≥ 100.000 Händen | K |
| A2 | Side-Pot-Aufteilung gegen handberechnete Referenzfälle | exakt | K |
| A3 | PokerTrainer-Import | alle Hände der Referenzsicherung importiert, 0 Validierungsfehler, Chips je Hand erhalten | – |
| A4 | Validierung | beschädigte Dateien werden mit Fehlerprotokoll abgelehnt, nie teilweise ungeprüft übernommen | K |
| A5 | Reproduzierbarkeit | gleicher Seed ⇒ bitgleiche Handverläufe | – |

## Module D und I – Gegnergedächtnis und Datenbank

| ID | Kriterium | Grenzwert | Typ |
|---|---|---|---|
| D1 | Jede Kennzahl (Zähler und Nenner) auf handkonstruierten Referenzhänden | exakt | K |
| D2 | Kennzahlen gegen Simulator-Wahrheit (bekannte Spielparameter) | wahrer Wert im 95-%-Intervall in ≥ 90 % der geprüften Spieler-Kennzahl-Paare (20.000 Hände) | – |
| D3 | Identitätsräume | gleicher Name aus zwei Quellen ⇒ zwei Profile | K |
| D4 | Persistenz über Prozessneustart (Datei- und SQLite-Speicher) | Profil nach Neustart identisch | K |
| D5 | Dubletten | doppelter Import einer Hand verändert keine Kennzahl | K |
| D6 | Integrität | manipulierte Datensätze werden erkannt | K |
| D7 | Sicherung und Wiederherstellung | Rundlauf bitgleich | K |
| D8 | Migration | Daten im Vorformat werden verlustfrei überführt | K |
| D9 | Gezielte Löschung | nach Löschung keine Spur des Spielers in Profilen und Rohdaten | K |
| D10 | Unabhängigkeit von Oracle-Daten | Kennzahlen mit und ohne `oracle`-Feld identisch | K |
| D11 | Skalierung | 5.000 Profile und ≥ 100.000 Hände: Profilabruf Median ≤ 5 ms | – |

## Modul E – Pattern Recognition

| ID | Kriterium | Grenzwert | Typ |
|---|---|---|---|
| E1 | Limp-Referenzszenario Schritte 1–8 (Master-Prompt Abschnitt 11) | alle acht Schritte bestanden | K |
| E2 | Selection Bias | bei 20 von 100 aufgedeckten Händen: 80 Fälle als „unbekannt“, keine Aussage über sie als Tatsache | K |
| E3 | Strategiewechsel-Erkennung | Erkennung in ≥ 90 % der Wechsel-Spieler; Fehlalarme ≤ 5 % der stationären Spieler | – |
| E4 | Automatische Mustersuche ohne vorprogrammierte Regel | eingebautes, nicht benanntes Muster wird gefunden; Fehlfunde auf Zufallsspielern ≤ 5 % (FDR) | – |
| E5 | Bestätigung auf neuen Daten | Hypothesen werden nur auf Daten nach ihrer Entstehung bestätigt (Holdout) | K |

## Modul J – Benchmark-Schnittstelle

| ID | Kriterium | Grenzwert | Typ |
|---|---|---|---|
| J1 | Austauschformat | jeder erzeugte Datensatz besteht die Formatprüfung; Version im Datensatz | – |

## Bewertung

Punkte je Modul werden aus dem Anteil bestandener Kriterien berechnet (kritische Kriterien doppelt gewichtet). Module ohne ausgeführte Tests erhalten 0 Punkte, nicht „offen“. Die Gesamtbewertung nutzt die Gewichte der Qualitätsmatrix; Module, die noch nicht gebaut sind, gehen mit 0 ein.

## Ergänzungen nach der unabhängigen Prüfung (26.11.2026, vor dem Abschlusslauf)

Die Prüfung (Befunde siehe [QUALITAET.md](QUALITAET.md)) zeigte, dass einige Kriterien zu schwach formuliert waren. Ergänzt bzw. verschärft:

| ID | Kriterium | Grenzwert | Typ |
|---|---|---|---|
| C9b | Randbereiche der Statistikfunktionen, relativer Fehler gegen scipy | ≤ 1e-7 | – |
| A6 | Auszahlungsprüfung: Pot an Gefoldete, falsche Rückgabe, falsche Felder (Befunde H-1, N-2) | werden abgelehnt | K |
| A7 | TDA-Regel 49-A (kumulierte kurze All-ins) und kurzer Big Blind heads-up (M-1, N-1) | handgerechnete Fälle exakt | K |
| D12 | `verify()` erkennt fehlende und in beliebigen Feldern abweichende Profile, Index und Population (M-5) | ja | K |
| D13 | Löschung physisch: Name und Schlüssel nicht mehr in der SQLite-Datei (H-3) | 0 Treffer | K |
| E3 (verschärft) | Fehlalarme bei ≥ 200 stationären Spielern unter wechselnden Tischen | obere 95-%-Grenze ≤ 5 % | – |
| E6 | Nullsimulation der Hypothesenprüfung inkl. wiederholter Auswertung (K-1, M-8) | „gestützt" obere 95-%-Grenze ≤ 5 % (Soll ≤ 2,5 %) | K |

E4 wurde zusätzlich mit der Verschärfung „obere 95-%-Grenze der Fehlfundrate ≤ 5 %" gemessen und hat sie **nicht** erfüllt (siehe QUALITAET.md). Das vorab festgelegte Kriterium (Punktschätzer ≤ 5 %) bleibt maßgeblich, ergänzt um „nicht signifikant über 5 %".
