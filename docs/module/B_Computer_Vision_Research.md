# Modul B – Computer Vision Research (offline)

| Punkt | Inhalt |
|---|---|
| Bezeichnung, ID | Computer Vision Research (offline), `PAI-B`, Modulversion **0.4.0**, Datensatz `pai.vision.dataset/1` (v1, dev4, test4), Ergebnisformat `pai.vision.result/1`, Merkmalsversion 2 (`model-v2.npz`) |
| Stand | 28.11.2026, Abschlusslauf 0.4.0 `tests/results/vision/report.json` (Kriterien vorab in `vision/KRITERIEN_0.4.md`) |
| Status | Forschungsstand. **37 von 37 Kriterien bestanden** (K22–K37 auf den neuen, unabhängigen Splits `test4s`/`test4v`; K1–K21 als Regression). Keine Freigabe ohne ausdrückliche Entscheidung des Nutzers. Abschnitte 1–21 beschreiben den Stand 0.2.0, die Nachträge unten 0.3.0 und 0.4.0. |

## 1. Aufgabe

Das Modul untersucht offline, wie zuverlässig sich Karten (Rang und Farbe je Position), verdeckte Karten und der Pot aus **Bildern der eigenen Trainingsoberfläche** (PokerTrainer 2.0) ablesen lassen – und vor allem, ob das System „nicht erkannt“ meldet, statt zu raten. Es liefert dafür einen reproduzierbaren synthetischen Referenzdatensatz mit bekannten Sollwerten, einen Erkenner mit drei vergleichbaren Verfahren und eine Auswertung mit Genauigkeit, Fehlern, Robustheit, Kalibrierung und Ressourcenbedarf.

## 2. Tatsächlicher Entwicklungsstand

Umgesetzt und im Abschlusslauf geprüft:

- **Generator** (`vision/generate.py`): rendert die Tischansicht des PokerTrainers aus der CSS-Geometrie nach (Filz, Rail, Namensschilder, D/SB/BB-Marker, Aktionsplaketten, Einsätze, Pot-Pille, Board, eigene Karten, Rückseiten, aufgedeckte Karten beim Showdown, Ergebniszeile). Varianten nur aus dem Trainer selbst: Darstellung hell/dunkel, vierfarbiges Deck, eigenes Desktop-/Tablet- und Smartphone-Layout, Tischbreiten wie bei realen Fenstergrößen. Bildbedingungen: Auflösung (DPR), Skalierung, JPEG, Kontrast/Helligkeit, Rauschen, Unschärfe, teilweise und vollständige Verdeckung (Hinweisfeld, Toast, Mauszeiger), Einblende-Animation der Karten. Manifest mit Seed, Parametern, Sollwerten und SHA-256 je Bild.
- **Datensatz v1**: 1.100 Bilder (train 400, val 150, test 250, robust 300 = 10 Bedingungen × 30), getrennt über Seeds 11/22/33/44. Bilder liegen nicht im Repository (449 MB, `tests/results/vision/tmp/images`), nur das Manifest (1,3 MB).
- **Erkenner** (`vision/recognize.py`): Filz und Tischrechteck finden, Kartenflächen segmentieren, Rang- und Farbglyphen normieren, klassifizieren (Template-Matching, logistische Regression, kNN), Sicherheit je Merkmal, Schwellen und Plausibilitätsprüfungen, Zuordnung zu Board/hero/Plätzen inkl. fehlender Slots, Pot-Zeile lesen.
- **Auswertung** (`vision/evaluate.py`) mit Training, Temperaturskalierung, Schwellenwahl und Verfahrensauswahl auf `val`, Auswertung auf `test`, `robust` und fünf realen Bildschirmfotos des eigenen Trainers.
- **Tests** (`vision/test_vision.py`): 14 Tests, alle bestanden.

Nicht umgesetzt: Lesen von Stack- und Einsatzbeträgen, Side Pots, Namen; Erkennung teilweise verdeckter Karten (werden absichtlich nicht gelesen); Training mit realen Aufnahmen; Kopplung an andere Module (ausgeschlossen, siehe Abschnitt 9).

## 3. Eingaben

- Bilddateien (PNG/JPEG, jede Auflösung): synthetische Bilder aus `vision/generate.py` oder vom Nutzer berechtigt aufgezeichnete Bilder des **eigenen** PokerTrainers. Das Bild darf die ganze Seite zeigen; der Tisch wird über den Filz gefunden.
- Modelldatei `tests/results/vision/tmp/model-v1.npz` (entsteht reproduzierbar durch `vision/evaluate.py`, wird ohne Pickle geladen).
- Für die Auswertung: `vision/dataset/manifest-v1.json`, `vision/dataset/real-v1.json` (manuell abgelesene Sollwerte der realen Bildschirmfotos, Bilder werden aus dem PokerTrainer-Repository nur gelesen).

## 4. Ausgaben

Je Bild ein JSON-Objekt `pai.vision.result/1`:

```json
{"format": "pai.vision.result/1", "module_version": "0.2.0", "method": "model", "classifier": "logreg",
 "table": {"layout": "desktop", "box": [x0, y0, x1, y1]},
 "cards": [{"group": "board", "slot": 0, "box": [...], "kind": "face", "rank": "K", "suit": "h",
            "rank_conf": 1.0, "suit_conf": 1.0, "shape_check": {"rank": true, "suit": true}, "status": "erkannt"},
           {"group": "hero", "slot": 1, "box": null, "kind": "missing", "rank": null, "suit": null,
            "status": "nicht erkannt", "reason": "erwartete Karte nicht gefunden (verdeckt, abgeschnitten oder nicht lesbar)"},
           {"group": "s3", "slot": 0, "kind": "back", "status": "verdeckt", "rank": null, "suit": null}],
 "positions": {"board": ["Kh", "7d", null], "hero": ["As", null], "s3": ["verdeckt", "verdeckt"]},
 "pot": {"status": "erkannt", "cents": 150, "text": "1,50", "conf": 0.999},
 "warnings": [], "thresholds": {"rank": 0.8, "suit": 0.8, "pot": 0.8}, "timing_ms": 68.0}
```

Status je Karte: `erkannt`, `teilweise erkannt` (nur Rang oder nur Farbe sicher), `nicht erkannt` (mit Grund), `verdeckt` (Rückseite). Positionen wie im PokerTrainer: `hero` = s0 unten, `s1` links unten, `s2` links oben, `s3` oben, `s4` rechts oben, `s5` rechts unten. `method: "model"` gemäß AGENTS.md Grundsatz 4. Beträge ganzzahlig in Cent.

Auswertung: `tests/results/vision/report.json`, lesbar `tests/results/vision/REPORT.md`, Testprotokoll `tests/results/vision/pytest.txt`, Reproduzierbarkeit `tests/results/vision/reproduzierbarkeit.txt`.

## 5. Algorithmen

1. **Tisch finden**: Blockmittelung auf ≈ 500 px, Filzmaske über den Farbton (G−B) < 0,4·(G−R) (invariant gegen Kontrast und Helligkeit; grüne Gewinner-Umrandung und grüne Kreuz-Symbole fallen heraus), Öffnung, größte Komponente plus abgetrennte Filzstücke. **Engste Stadion-Anpassung**: jedes sichtbare Filzpixel begrenzt die Lage der runden Enden; das Extremum über alle Pixel liefert das wahre Ende, auch wenn Namensschilder den äußersten Punkt verdecken. Layout aus dem Seitenverhältnis (Desktop > 1,3), Tischrechteck über die CSS-Einzüge des Filzes.
2. **Kartenflächen**: Vorderseiten = helle, wenig bunte Pixel über einer adaptiven Schwelle (Filz + 60 % des Abstands zum 99,7-%-Quantil), morphologische Öffnung (trennt Schrift der Aktionsplaketten), Trimmung auf Zeilen/Spalten mit ≥ 50 % Füllung, Kartenformat 0,62–0,81, Füllgrad ≥ 0,85. Nebeneinander verschmolzene Karten (z. B. durch die Pot-Schrift hinter einer Lücke) werden geteilt, wenn genau eine Kartenanzahl zum Format passt und die Lückenspalten deutlich weniger gefüllt sind (weist Namensschilder ab). Rückseiten = rote Streifenfläche (R−G > 30, R−B > 30, R > 1,25·G) mit fast rechteckiger Füllung (≥ 0,9).
3. **Zuordnung**: Lage relativ zum Tischrechteck → Board (mittiges Band), hero, s1–s5. Board-Slots: zentrierte Reihe mit Abstand aus der Kartenbreite; fehlende Slots (z. B. vollständig verdeckte Karte) werden als „nicht erkannt“ eingefügt, wenn die gefundenen Karten nur zu 3/4/5 Karten mit Lücke passen. hero erwartet zwei Karten.
4. **Merkmale**: Kartenausschnitt (Rand 5 %/3 % weg), Tinte = (Hintergrund − Helligkeit)/Kontrast. Rang = obere 42 %, Farbsymbol = Rest. Glyphe auf ihr Begrenzungsrechteck zuschneiden (Störpunkte < 15 % der größten Komponente verworfen), seitenverhältnistreu auf 20×20 normieren; dazu Seitenverhältnis, relative Höhe/Breite und beim Farbsymbol drei tintengewichtete Farbdifferenzen (R−G, B−G, R−B relativ zum Kontrast).
5. **Klassifikation** (drei Verfahren, gleiche Merkmale): Template-Matching (normierte Kreuzkorrelation mit Klassenmittel-Vorlagen), multinomiale logistische Regression (standardisiert, C aus {0,05; 0,5} auf val), kNN (k = 5, Stimmen → log-Score). Sicherheit = Softmax mit auf val gefitteter Temperatur.
6. **„Nicht erkannt“ statt raten**: (a) Sicherheit < Schwelle (kleinste Schwelle ≥ 0,80, bei der auf val höchstens 0,1 % der akzeptierten Merkmale falsch sind); (b) Lageprüfung: Glyphe berührt den Kartenrand oder liegt außermittig (typisch für überlappende Rückseiten-Ecken, Mauszeiger, Einsatzplaketten); (c) Formprüfung: Korrelation mit der Vorlage der vorhergesagten Klasse unter dem 0,1-%-Quantil richtiger Trainingsglyphen (Rang 0,834, Farbe 0,755).
7. **Pot**: helle Textkomponenten über dem Board nahe der Tischmitte, Zeilenbildung (Satzzeichen an der Grundlinie gesondert), Trennung verschmolzener Glyphen, Klassen 0–9 , . P o t; akzeptiert nur, wenn die Zeile mit „Pot“ beginnt, der Rest dem Format des Trainers (`1.234,50`) entspricht und die kleinste Glyphensicherheit ≥ Schwelle ist.
8. **Verfahrensauswahl** auf val: höchste Summe aus Quote vollständig richtig erkannter unverdeckter Karten und richtig gelesener Pots unter Einhaltung des Zielrisikos, bei Gleichstand kleinere ECE.

## 6. Mathematische Grundlagen

- Normierte Kreuzkorrelation: ρ(x, t) = ⟨x − x̄, t − t̄⟩ / (‖x − x̄‖·‖t − t̄‖).
- Softmax mit Temperatur: p_k = exp(z_k/T) / Σ_j exp(z_j/T); T minimiert die negative Log-Likelihood auf val (Gitter 10^−2,5 … 10^1,5).
- Selektives Risiko: Fehler unter den akzeptierten / Anzahl akzeptierter; Abdeckung = akzeptiert / alle.
- Kalibrierung: Expected Calibration Error ECE = Σ_b (n_b/N)·|Trefferquote_b − mittlere Sicherheit_b| über 10 gleich breite Bins; Brier-Score mehrklassig (1/N)·Σ_i Σ_k (p_ik − y_ik)² und für die Top-Klasse (1/N)·Σ_i (conf_i − richtig_i)².
- Stadion-Anpassung: für ein waagerechtes Stadion mit Radius r = (y1 − y0)/2 gilt für jedes innere Pixel x ≥ x0 + r − √(r² − (y − c_y)²); also x0 = min_Pixel [x − r + √(r² − (y − c_y)²)], gleich für x1 und senkrecht.
- Verdeckter Anteil (Sollwert): Anteil der Kartenfläche unter Verdeckungselementen, Einsatzplaketten und später gezeichneten Karten (Pixelmaske bzw. Rechteckvereinigung).

## 7. Abhängigkeiten

Python 3.13, Pillow 12.3, numpy 2.5, scikit-learn 1.9 (logistische Regression), SciPy 1.18 (`scipy.ndimage`, ohnehin Abhängigkeit von scikit-learn), pytest 9.1 für die Tests. Schriften der Linux-Testumgebung: Inter (system-ui) und DejaVu Sans (Kartensymbole), Prüfsummen im Manifest. Keine Downloads von Modellen oder Datensätzen, keine Netzwerkzugriffe, keine Kosten. Keine Abhängigkeit von anderen PAI-Modulen; der PokerTrainer-Quellcode wurde nur gelesen, um die Geometrie nachzubilden.

## 8. Technische Grenzen

- **Synthetisch trainiert**: Gelernt wurde nur an nachgebildeten Bildern mit Inter/DejaVu Sans. Unter Windows/macOS rendert der Trainer mit Segoe UI bzw. SF-Schriften; dafür gibt es keine geprüften Ergebnisse. Reale Prüfung: nur fünf Bildschirmfotos aus dem Linux-Testlauf des Trainers.
- **Kalibrierung degeneriert**: Für Rang und Farbe hat die Temperatur bei allen drei Verfahren die untere Gittergrenze erreicht (T = 0,00316), weil die unverdeckten Validierungskarten fehlerfrei klassifiziert wurden. Die ausgegebene Sicherheit ist daher praktisch immer ≈ 1,0 (alle 1.303 Testmerkmale im Bin 0,9–1,0); die niedrige ECE bedeutet hier wenig. Der Schutz vor Fehlern kommt in Version 0.2.0 vor allem aus Lage- und Formprüfung, nicht aus der Sicherheit.
- **Teilweise verdeckte Karten** werden fast nie gelesen (Test: 6,9 % vollständig richtig, 1 falsch gelesen), sondern als „nicht erkannt“ gemeldet. Das betrifft auch Situationen, die der Trainer selbst erzeugt (Abschnitt 17).
- **Einblende-Animation**: halbtransparente Karten werden meist nicht gefunden (24 % richtig, 76 % nicht gefunden; reales Foto `einzeldatei.png`: 0 von 11).
- **Pot**: liest nur eine einzelne Pot-Zeile („Pot …“), keine Side Pots; bei starker Skalierung können zwei Ziffern zu einer verschmelzen, die Zahl bleibt formal gültig und wird falsch akzeptiert (3 Fälle im Robustheitssplit, Ursache von K9).
- Stacks, Einsätze und Namen werden nicht gelesen. Kein Live-Betrieb (Abschnitt 9).
- Die Modelldatei (7,9 MB, wegen der kNN-Beispiele) liegt nur lokal und muss mit `evaluate.py` erzeugt werden (ca. 2 Minuten).

## 9. Zulässiger Nutzungsumfang

Verbindliche Grenzen (Projektgrundsatz, `AGENTS.md` Grundsätze 1 und 2):

- **Nur die eigene Trainingsoberfläche.** Nachgebildet und ausgewertet wird ausschließlich der PokerTrainer des Nutzers (Quellcode `milkiasasmarome-eng/pokertrainer`, Karten-HTML `cardHtml` in `assets/js/ui/app.js`, Gestaltung `assets/css/app.css`). Varianten nur innerhalb dieser Oberfläche: die Einstellungen des Trainers (hell/dunkel, vierfarbiges Deck), sein eigenes responsives Layout und Bildbedingungen (Auflösung, Skalierung, JPEG, Kontrast/Helligkeit, Rauschen, Unschärfe, Verdeckung, Einblende-Animation).
- **Keine fremden Pokerclients**: keine Nachbildung anderer Programme, keine fremden Kartendesigns, keine Sammlung verschiedener Schriftarten oder Tischlayouts mit dem Ziel der Übertragbarkeit auf andere Programme.
- **Kein Bildschirmmitschnitt, keine Live-Erfassung**: keine Fenster- oder Screen-Capture-APIs, kein Hintergrunddienst, keine Überwachung von Ordnern. Das Modul liest nur Bilddateien, die ihm ausdrücklich übergeben werden.
- **Keine Kopplung**: keine Schnittstelle zum Coach (Modul H), zur Strategie-Engine oder zu Empfehlungen. Der Coach erhält den Spielzustand ausschließlich über die direkte Ereignis-Schnittstelle des Trainers.
- **Zulässige Eingaben**: Bilder aus `vision/generate.py` oder vom Nutzer berechtigt aufgezeichnete Bilder seines eigenen Trainers (Spielgeld). Keine Bilder echter Spiele oder echter Mitspieler.
- Zweck: Forschung zu Erkennungsgenauigkeit, Abstinenz („nicht erkannt“) und Robustheit; Beiträge zur Qualitätssicherung der eigenen Oberfläche (Abschnitt 17).

## 10. Fehlerbehandlung

- Kein Filz → Ergebnis ohne Karten mit Warnung „kein Pokertisch (Filz) gefunden“, Pot „nicht erkannt“.
- Zu geringer Kontrast → Warnung, keine Karten.
- Glyphe fehlt, berührt den Rand, liegt außermittig oder besteht die Formprüfung nicht → Merkmal `null`, Status „nicht erkannt“ bzw. „teilweise erkannt“ mit Grund.
- Erwartete hero-Karte fehlt → Platzhalter „nicht erkannt“; Board mit Lücke → fehlender Slot als „nicht erkannt“; unplausible Board-Anordnung → Warnung.
- Pot: ungültiges Format, Zeile nicht gefunden oder Sicherheit zu gering → „nicht erkannt“ mit Grund.
- Modelldatei fehlt → CLI meldet den Befehl zum Erzeugen (Rückgabewert 2). Modell wird mit `allow_pickle=False` geladen.
- Auswertung: abweichende Prüfsummen oder fehlende Bilder werden gezählt und nicht verwendet (K14).

## 11. Performance

Gemessen im Abschlusslauf (2 Kerne, `nice -n 10`, parallel andere Arbeiten; Zeit je Bild ohne Laden von der Festplatte):

| Messgröße | Ergebnis |
|---|---|
| Zeit je Bild, Standard-Testsplit, logreg | Median 81 ms, 95-%-Quantil 235 ms, Mittel 103 ms |
| größtes Testbild (2243×1338) unter tracemalloc | 349 ms, Spitzenspeicher 85,9 MB |
| Auswertungsprozess gesamt | max. RSS 366 MB, CPU 131 s für Analyse von 1.088 Bildern, Training, drei Verfahren, alle Splits |
| Datensatzerzeugung | 1.100 Bilder in 202 s CPU |
| Training | logreg Rang 0,7 s, Farbe 0,07 s, Pot 0,25 s |

Gesamte Rechenzeit aller Experimente einschließlich Entwicklungsläufen: rund 12 Minuten CPU.

## 12. Tests

`python3 -m pytest vision/test_vision.py -v` – **14 von 14 bestanden** (`tests/results/vision/pytest.txt`):

Generator reproduzierbar (Standard und Robustheit); Manifest: Aufbau, eindeutige IDs, verschiedene Seeds je Split, keine identischen Bilder zwischen Splits, Robustheitsbedingungen außerhalb des Trainingsbereichs; Prüfsummen (Stichprobe jedes 25. Bild); Neuerzeugung identisch (je Split 1 Bild); Betragsformat; Stadion-Anpassung bei verdeckten Enden; kein Tisch im Bild; Karten und Rückseiten an richtiger Position gefunden; Erkennung sauberer Bilder (≥ 95 % richtig, 0 falsch); vollständig verdeckte Karte bleibt ohne Wert und hero meldet „nicht erkannt“; Rückseiten ohne Wert; Ergebnisformat und Kennzeichnung `method: "model"`; Pot gelesen oder „nicht erkannt“, nie falsch.

Zusätzlich `python3 vision/generate.py --verify 5`: 20 von 20 neu erzeugten Bildern identisch (SHA-256 der Datei, der Pixel und Sollwerte; `tests/results/vision/reproduzierbarkeit.txt`).

## 13. Abnahmekriterien (vor dem Abschlusslauf festgelegt)

Festgelegt am 27.11.2026, bevor Test- und Robustheitsdaten ausgewertet wurden (Entwicklung nur auf `train`/`val`). Dieselben Werte stehen in `vision/evaluate.py` (`CRITERIA`) und werden danach nicht geändert.

| ID | Kriterium | Grenze |
|---|---|---|
| K1 | Saubere Testbilder (ohne Skalierung, Unschärfe, Rauschen, JPEG, Verdeckungselement): vollständig richtig erkannte unverdeckte offene Karten | ≥ 99 % |
| K2 | Standard-Testsplit: vollständig richtig erkannte unverdeckte offene Karten | ≥ 97 % |
| K3 | Standard-Testsplit: Fehlerrate akzeptierter Merkmale (Maximum aus Rang und Farbe) | ≤ 0,5 % |
| K4 | Test + Robustheit: erfundene Karten (akzeptierte Angaben ohne Sollkarte oder auf Rückseiten) | 0 |
| K5 | Test + Robustheit: akzeptierte Angaben zu vollständig verdeckten Karten (≥ 95 % verdeckt) | 0 |
| K6 | Standard-Testsplit: ECE der Sicherheit (Maximum aus Rang und Farbe) | ≤ 0,03 |
| K7 | Robustheitssplit: Fehlerrate akzeptierter Merkmale je Bedingung (Maximum über alle Bedingungen) | ≤ 2 % |
| K8 | Pot (Standard-Testsplit, unverdeckt): richtig gelesen | ≥ 95 % |
| K9 | Pot (Test + Robustheit): Fehlerrate akzeptierter Pot-Werte | ≤ 0,5 % |
| K10 | Laufzeit je Bild (gewähltes Verfahren, Standard-Testsplit), Median | ≤ 300 ms |
| K11 | Laufzeit je Bild, 95-%-Quantil | ≤ 1000 ms |
| K12 | Speicher eines Erkennungsaufrufs (größtes Testbild, tracemalloc) | ≤ 250 MB |
| K13 | Reale Bildschirmfotos des eigenen Trainers: falsch akzeptierte Werte | 0 |
| K14 | Prüfsummen: abweichende oder fehlende Bilder | 0 |

Feste Einstellungen: Zielfehlerrate bei der Schwellenwahl auf `val` 0,1 %, Sicherheitsuntergrenze 0,80, „unverdeckt“ ≤ 2 % verdeckter Kartenfläche, „vollständig verdeckt“ ≥ 95 %, Formprüfung = 0,1-%-Quantil der Vorlagenkorrelation richtiger Trainingsglyphen. Die Abdeckung im Robustheitssplit wird nur berichtet (keine Mindestgrenze), weil diese Bedingungen bewusst außerhalb des Trainingsbereichs liegen; dort zählt, dass nichts Falsches akzeptiert wird (K4, K5, K7, K9).

Offenlegung: 12 der 300 Robustheitsbilder (je Bedingung das erste, dazu `robust-00001` und `robust-00031`) wurden während der Entwicklung für die Fehlersuche der Kartenfindung angesehen und sind deshalb aus der Robustheitsauswertung ausgeschlossen (288 ausgewertet). Die fünf realen Bildschirmfotos wurden während der Entwicklung nur für Tisch- und Kartenfindung angesehen, nie für Training, Schwellen oder Kalibrierung.

## 14. Tatsächlich erreichte Testergebnisse

Alle Zahlen aus `tests/results/vision/report.json` (Abschlusslauf), gewähltes Verfahren **logistische Regression**.

### Abnahmekriterien

| ID | Ergebnis | Status |
|---|---|---|
| K1 | 100 % (80 von 80 Karten) | bestanden |
| K2 | 98,69 % (1.293 unverdeckte offene Karten) | bestanden |
| K3 | 0,077 % (Rang 0 von 1.295, Farbe 1 von 1.296 falsch) | bestanden |
| K4 | 0 | bestanden |
| K5 | 0 (15 vollständig verdeckte Karten) | bestanden |
| K6 | 0,0023 (siehe Grenze „Kalibrierung degeneriert“) | bestanden |
| K7 | 0 % in allen 10 Bedingungen | bestanden |
| K8 | **92,63 %** (217 unverdeckte Pots, 0 falsch, 7,37 % nicht erkannt) | **nicht bestanden** |
| K9 | **0,735 %** (3 von 408 akzeptierten Pots falsch, alle im Robustheitssplit „Skalierung“) | **nicht bestanden** |
| K10 | 81 ms | bestanden |
| K11 | 235 ms | bestanden |
| K12 | 85,9 MB | bestanden |
| K13 | 0 | bestanden |
| K14 | 0 (1.088 Bilder geprüft) | bestanden |

### Verfahrensvergleich

| Verfahren | val: Karten richtig | val: Pot richtig | Test: Karten richtig (unverdeckt) | Test: Fehlerrate Rang / Farbe | Test: Pot richtig | Robustheit: Karten richtig | Robustheit: falsch akzeptierte Karten | Robustheit: falsche Pots |
|---|---|---|---|---|---|---|---|---|
| Template-Matching | 98,99 % | 52,27 % | 98,69 % | 0 % / 0,077 % | 59,45 % | 86,09 % | 3 | 1 |
| **logistische Regression** | 98,99 % | 93,18 % | 98,69 % | 0 % / 0,077 % | 92,63 % | 86,09 % | 0 | 3 |
| kNN (k = 5) | 98,99 % | 93,18 % | 98,53 % | 0 % / 0,077 % | 90,32 % | 85,95 % | 4 | 2 |

Bei den Karten sind die drei Verfahren nach den Plausibilitätsprüfungen fast gleich; sie unterscheiden sich vor allem beim Pot und bei der Zahl falsch akzeptierter Farben unter Robustheitsbedingungen.

### Standard-Testsplit (logreg)

250 Bilder, 1.469 offene Karten (1.293 unverdeckt, 174 teilweise, 2 vollständig verdeckt), 1.040 Rückseiten. Unverdeckt: 98,69 % vollständig richtig, 0,31 % nicht gefunden, 1,01 % „nicht erkannt“ gemeldet. Rückseiten: 100 % gefunden, keine als offene Karte gelesen. Einziger Fehler: `test-00032`, Board 2♠ als 2♦ (7,6 % der Karte verdeckt). Kalibrierung: ECE Rang 0,0008 / Farbe 0,0023, Brier mehrklassig 0,0015 / 0,0046; alle 1.303 Merkmale im Bin 0,9–1,0 (Sicherheit 1,000, Trefferquote 0,9992 bzw. 0,9977). Robustheit je Bedingung im Testsplit (Auszug, vollständig richtig): DPR 1,0 97,8 %, DPR 1,25 100 %, DPR 1,5 98,8 %, DPR 2,0 98,8 %; verkleinert 97,9 %, vergrößert 98,1 %; JPEG 70–82 98,2 %, JPEG 83–95 99,4 %; Rauschen σ 3–5 97,9 %; Smartphone-Layout 98,1 %, Desktop 99,0 %; hell 98,7 %, dunkel 98,7 %; vierfarbig 98,7 %, zweifarbig 98,7 %. Konfusionsmatrizen in `REPORT.md`.

### Robustheitssplit (logreg, 288 Bilder, Bedingungen außerhalb des Trainingsbereichs)

| Bedingung | unverdeckte offene Karten | vollständig richtig | nicht gefunden | falsch akzeptiert | Rückseiten gefunden | Pot richtig | Pot falsch |
|---|---|---|---|---|---|---|---|
| Auflösung hoch (DPR 2,5–3) | 140 | 100 % | 0 % | 0 | 100 % | 100 % | 0 |
| Auflösung niedrig (DPR 0,7–0,85) | 140 | 87,1 % | 0 % | 0 | 100 % | 59,3 % | 0 |
| Einblenden (Kartenanimation) | 136 | 24,3 % | 75,7 % | 0 | 11,5 % | 100 % | 0 |
| JPEG stark (Qualität 25–45) | 166 | 98,8 % | 0,6 % | 0 | 100 % | 100 % | 0 |
| kombiniert | 144 | 97,2 % | 0 % | 0 | 98,7 % | 40,7 % | 0 |
| Kontrast/Helligkeit | 146 | 99,3 % | 0 % | 0 | 98,6 % | 96,3 % | 0 |
| Rauschen stark (σ 9–14) | 175 | 84,6 % | 15,4 % | 0 | 76,8 % | 82,1 % | 0 |
| Skalierung (0,6–0,75 / 1,3–1,6) | 166 | 92,8 % | 0,6 % | 0 | 100 % | 68,0 % | **3** |
| Unschärfe stark (σ 1–1,6) | 169 | 76,3 % | 0 % | 0 | 99,0 % | 19,2 % | 0 |
| Verdeckung stark | 106 | 100 % | 0 % | 0 | 100 % | 100 % | 0 |

Gesamt: 86,09 % der unverdeckten offenen Karten vollständig richtig, **0 falsch akzeptierte Karten**, 13 vollständig verdeckte Karten ohne akzeptierte Angabe, Pot 75,5 % richtig und 3 falsch.

### Reale Bildschirmfotos des eigenen Trainers (5 Bilder, manuelle Sollwerte)

19 erwartete offene Karten: 6 richtig, 13 „nicht erkannt“, **0 falsch**; 30 von 30 Rückseiten gefunden; Pot 5 von 5 richtig (1,50 / 6,00 / 1,50 / 1,50 / 11,00).
`desktop-tisch`, `smartphone-tisch`, `smartphone-klein-tisch`: eigene Karten richtig. `tablet-tisch`: eigene Karten 4♦ 9♦ als „nicht erkannt“ gemeldet, weil die Einsatzplakette „1,00“ des Trainers ihren oberen Rand überdeckt (Lageprüfung griff). `einzeldatei`: alle 11 Karten mitten in der Einblende-Animation, keine gefunden, Warnung „keine eigenen Karten (hero) gefunden“. Die Stichprobe ist klein; sie zeigt keine Fehllesung, belegt aber keine Genauigkeit für reale Aufnahmen.

## 15. Quelldateien

| Datei | Inhalt |
|---|---|
| `vision/pt_layout.py` | Geometrie, Farben, Schriften der PokerTrainer-Tischansicht (aus `app.css`/`app.js`), Betragsformat |
| `vision/generate.py` | Renderer, Szenen- und Bedingungsauswahl, Datensatz, Manifest, Reproduzierbarkeitsprüfung, Beispielbilder |
| `vision/recognize.py` | Tisch- und Kartenfindung, Merkmale, Klassifikatoren, Plausibilitätsprüfungen, Slots, Pot, CLI |
| `vision/evaluate.py` | Training, Kalibrierung, Schwellen, Verfahrenswahl, Auswertung, Kriterien, Berichte |
| `vision/test_vision.py` | 14 Tests |
| `vision/dataset/manifest-v1.json` | Seeds, Parameter, Sollwerte, SHA-256 aller 1.100 Bilder |
| `vision/dataset/real-v1.json` | Sollwerte und Prüfsummen der 5 realen Bildschirmfotos (Bilder bleiben im PokerTrainer-Repository) |
| `vision/samples/` | 6 kleine Beispielbilder (DPR 1) mit `samples.json` |
| `vision/.gitignore`, `tests/results/vision/.gitignore` | lokale Artefakte bzw. `tmp/` (Bilder, Modell) nicht ins Repository |
| `tests/results/vision/report.json`, `REPORT.md`, `pytest.txt`, `reproduzierbarkeit.txt` | Ergebnisse |

## 16. Modulversion

0.2.0 (Datensatz v1, Generator 1.0.0, Merkmalsversion 1, Ergebnisformat `pai.vision.result/1`, Bericht `pai.vision.report/1`). Modell: `tests/results/vision/tmp/model-v1.npz`, SHA-256 `aac88e45ed56ca98…` (aus dem Abschlusslauf; wird bei erneutem Training neu erzeugt).

## 17. Beobachtungen zur Oberfläche des PokerTrainers

Beim Nachbilden traten Überlagerungen auf, die der Trainer nach seiner CSS selbst so darstellt. (1) ist im realen Foto `tablet-tisch.png` sichtbar; die Grenzwerte sind aus der CSS-Geometrie berechnet (Namensschildhöhen geschätzt) und im Trainer nicht nachgemessen. Hinweise für die Weiterentwicklung des Trainers (dort nicht geändert):

1. Desktop/Tablet mit Tischhöhe unter ≈ 520 CSS-px (Tischbreite unter ≈ 830 px) und das Smartphone-Layout: Die Einsatzplakette des eigenen Platzes (`.b0`, 66 % bzw. 74 %) überdeckt den oberen Rand der eigenen Karten mit dem Rang.
2. Smartphone mit Tischbreite unter ≈ 365 CSS-px (z. B. 360-px-Geräte): Bei fünf Board-Karten liegen die äußeren Board-Karten unter den Karten der Seitenplätze s1/s2/s4/s5.
3. Desktop mit Tischbreite unter ≈ 750 CSS-px (beim Showdown mit Ergebniszeile unter ≈ 840 px): Die Karten von s3 überdecken die Pot-Anzeige; beim Showdown berühren sie fast die Board-Reihe.
4. Die Aktionsplakette (`.lastact`) liegt im Smartphone-Layout direkt unter den Karten von s1/s5.
5. Die Einblende-Animation `deal` startet bei jedem Neuaufbau von Board und Plätzen neu (`innerHTML`), daher die halbtransparenten Karten in `einzeldatei.png` (Vermutung aus dem Code, im Trainer nicht geprüft).

## 18. Für das Lernprotokoll

| Fehler | Ursache | Lösung | Testergebnis | Arbeitsregel |
|---|---|---|---|---|
| Tischrechteck zu klein | Projektionsschwelle; Namensschilder verdecken die runden Filzenden | engste Stadion-Anpassung über alle Filzpixel | Tischfehler ≤ 6 % der Breite, 0 Zuordnungsfehler (Entwicklungsstichprobe) | Geometrie über ein Formmodell schätzen, nicht über Schwellen-Projektionen |
| Smartphone-Tisch falsch ausgerichtet | fast runder Filz, Ausrichtung aus verdeckten Ausdehnungen geschätzt | Ausrichtung aus dem Layout | wie oben | Formparameter aus bekannten Layoutregeln, nicht aus teilverdeckten Messungen |
| Komma fehlte in der Pot-Zeile | Satzzeichen unter der Versalhöhe, 50-%-Überlappungsregel | Sonderregel für kleine Zeichen | Pot-Trainingszeilen verworfen: 335 → 22 | Grundlinienzeichen beim Zeilenaufbau gesondert behandeln |
| Herz-Symbol als Rückseite erkannt | rote Glyphe kartengroß bei hoher Auflösung | Füllgrad ≥ 0,9 | 0 falsche Rückseiten | Klassen über Form, nicht nur Farbe trennen |
| Karten mit Schrift der Aktionsplakette verschmolzen | Schrift berührt die Kartenkante | Öffnung + Trimmung auf ≥ 50 % gefüllte Zeilen/Spalten | Fehlklassifikation verschwunden | Komponenten auf die erwartete Rechteckform trimmen |
| sichere Fehlklassifikation (Sicherheit 1,0) bei überlappender Rückseiten-Ecke und Mauszeiger | lineares Modell extrapoliert auf fremde Muster | Lage- und Formprüfung | val: 0 akzeptierte Fehler; Robustheit: 0 | Klassifikatorsicherheit nie allein als Abstinenzkriterium |
| Temperatur an der Gittergrenze | fehlerfreie Kalibrierdaten | offen (siehe 19) | Sicherheit ≈ 1,0 ohne Aussagekraft | Kalibrierdaten müssen Fehler enthalten; T begrenzen und prüfen |
| Robustheitsbilder bei der Fehlersuche angesehen | Probelauf mit Robustheits-Seeds | 12 Bilder ausgeschlossen, offengelegt | – | Entwicklungsläufe nur auf train/val oder eigenen Entwicklungs-Seeds |
| falscher Pot mit fehlender Ziffer | zwei Ziffern verschmolzen, Format bleibt gültig | offen (siehe 19) | 3 Fehler (K9) | Formatprüfung ersetzt keine Glyphenzählung |

## 19. Offene Aufgaben

1. Pot: Ziffernbreiten prüfen (tabellarische Ziffern sind gleich breit; eine doppelt breite Glyphe teilen oder ablehnen), Satzzeichen-Segmentierung verbessern; Ziel K8/K9 auf neuen, vorab festgelegten Test-Seeds.
2. Kalibrierung: Temperatur auf Kalibrierdaten mit Fehlern fitten (z. B. teilweise verdeckte Karten) oder getrennt begrenzen; ECE erneut messen.
3. Reale Aufnahmen des eigenen Trainers unter Windows/macOS (vom Nutzer aufgezeichnet) als Validierungsmenge; ohne sie keine Aussage über diese Systeme.
4. Einblende-Animation optional ins Training aufnehmen (eigene Seeds), danach getrennt prüfen.
5. Teilweise verdeckte Karten: höchstens das sichtbare Merkmal lesen (z. B. nur Farbe), weiterhin mit Lage- und Formprüfung.

## 20. Erklärung für Nichtprogrammierer

Das Modul ist ein Lesetest für Bilder des eigenen Pokertrainers. Ein Zeichenprogramm erzeugt tausend Bilder des Trainertisches, bei denen genau bekannt ist, welche Karten wo liegen und wie hoch der Pot ist – mal hell, mal dunkel, mal unscharf, verrauscht, verkleinert oder teilweise verdeckt. Die Erkennung sucht auf jedem Bild den grünen Tisch, darauf die hellen Kartenflächen, schneidet Wert und Symbol aus und vergleicht sie mit gelernten Mustern. Ist sie sich nicht sicher oder sieht etwas ungewöhnlich aus (zum Beispiel ein Mauszeiger über dem Symbol), schreibt sie „nicht erkannt“ statt zu raten. Ergebnis: Auf normalen Bildern werden knapp 99 % der Karten richtig gelesen und in über tausend Testkarten nur eine falsch; auf erschwerten Bildern wird mehr ausgelassen, aber keine Karte falsch angegeben. Der Pot wird in gut 9 von 10 Fällen gelesen, hier gab es unter starker Verkleinerung oder Vergrößerung drei falsche Werte – deshalb ist dieser Teil noch nicht abgenommen. Das Modul liest nur Bilddateien und ist mit nichts anderem verbunden.

## 21. Installation und Aufruf

Voraussetzungen: Python 3 mit Pillow, numpy, scikit-learn (bringt SciPy mit), pytest; Schriften Inter und DejaVu Sans (Pfade in `vision/pt_layout.py`). Alle Befehle im Repository-Wurzelverzeichnis:

```bash
nice -n 10 python3 vision/generate.py                 # Datensatz v1 erzeugen (≈ 3,5 min, 449 MB unter tests/results/vision/tmp/images)
python3 vision/generate.py --verify 5                  # Reproduzierbarkeit gegen das Manifest prüfen
nice -n 10 python3 vision/evaluate.py                 # Training, Kalibrierung, Auswertung (≈ 2,5 min) → report.json, REPORT.md, Modell
python3 -m pytest vision/test_vision.py -v             # Tests (Modell-Tests werden ohne Modell übersprungen = nicht geprüft)
python3 vision/recognize.py BILD.png                   # ein Bild auswerten (Textausgabe)
python3 vision/recognize.py BILD.png --json --method template   # JSON, anderes Verfahren
python3 vision/generate.py --samples vision/samples    # Beispielbilder neu erzeugen
```

Die realen Bildschirmfotos werden aus `../milkiasasmarome-eng/pokertrainer` gelesen; ein anderer Ort lässt sich mit `PAI_POKERTRAINER_DIR` angeben. Fehlen sie, meldet die Auswertung „nicht geprüft“.

## 0.3.0 – Pot-Lesen, neuer unabhängiger Testsplit (vorab festgelegt am 27.11.2026)

**Ursachenanalyse K8/K9 (0.2.0).** Falsch akzeptierte Pot-Werte entstanden, wenn zwei Ziffern durch Unschärfe oder
Skalierung zu einer Komponente verschmolzen, die schmaler als die bisherige Trenngrenze (1,25 × Zeilenhöhe) war: Es fehlte
dann eine Ziffer, das Zahlenformat blieb aber gültig (L-35). Nicht gelesene Pots (K8) entstehen überwiegend durch geringe
Sicherheit nach Unschärfe, niedriger Auflösung und Skalierung.

**Änderung.** Glyphenzählung über den Ziffernabstand: Der Trainer setzt Ziffern mit festen Breiten (`tnum`); eine Glyphe breiter als
1,45 × Median der Ziffernbreiten oder ein Abstand benachbarter Ziffern außerhalb von [0,6; 1,5] × Median ⇒ Status **„unsicher“**
(nicht akzeptiert, mit Grund und vermutetem Wert). Statusstufen jetzt: erkannt / unsicher / nicht erkannt.

**Neuer Testsplit `test2`** (`vision/dataset/manifest-test2.json`, Seed 55, 8 Bedingungen × 30 Bilder, vorher nie ausgewertet):
`standard_neu`, `schrift_dejavu`, `schrift_carlito`, `schrift_dmsans` (fremde Schriftarten der Pot-Zeile), `kontrast_sehr_niedrig`
(0,35–0,45), `aufloesung_075`, `aufloesung_3`, `kombiniert_neu`.

**Zusätzliche Kriterien (K1–K14 unverändert):**

| ID | Kriterium | Grenze |
|---|---|---|
| K15 | test2 (alle Bedingungen): Fehlerrate akzeptierter Pot-Werte | ≤ 0,005 |
| K16 | test2, fremde Schriftarten: falsch akzeptierte Pot-Werte | = 0 |
| K17 | test2: erfundene Karten und akzeptierte Angaben auf Rückseiten | = 0 |
| K18 | test2: Fehlerrate akzeptierter Kartenmerkmale (Maximum aus Rang und Farbe) | ≤ 0,005 |

Hinweis zur Aussagekraft: Der Standard-Testsplit `test` und der Robustheitssplit wurden in 0.2.0 ausgewertet; die Änderung
zielt auf dort gefundene Fehler. K8/K9 auf diesen Splits sind deshalb nicht mehr unabhängig – maßgeblich für die
Generalisierung ist `test2`. Modul B bleibt ein eigenständiges Offline-Forschungsmodul ohne Verbindung zu Empfehlungen.

### Nachtrag 0.3.0 (vor dem zweiten Lauf festgelegt)

Der Abschlusslauf 0.3.0 (Kriterien oben) ergab 16/18: K15–K18 auf `test2` bestanden, **K8 und K9 weiterhin nicht bestanden**
(identisch zu 0.2.0: die Ziffernabstandsprüfung griff bei den drei falsch akzeptierten Pots nicht). Ursache (Analyse der drei
Fälle im Robustheitssplit, Bedingung „skalierung“): Eine Ziffer wurde gar nicht segmentiert; sie fehlte neben einem Komma, sodass
kein Ziffernpaar einen auffälligen Abstand hatte. Ergänzt: **Lückenprüfung** zwischen allen aufeinanderfolgenden Glyphen der Zahl
(Lücke > max(3 × Median der Lücken + 1 px, 0,45 × Ziffernbreite) ⇒ „unsicher“). Auf `val` (Entwicklung) ändert die Regel keine
richtige Lesung (123 richtig, 9 nicht erkannt, 0 unsicher). Weil `test`, `robust` und `test2` nun gesehen sind, wird die Regel auf
einem weiteren unabhängigen Split `test2b` (Seed 66, die 8 Bedingungen von `test2` und zusätzlich `skalierung_neu`, je 30 Bilder) geprüft:

| ID | Kriterium | Grenze |
|---|---|---|
| K19 | test2b (alle Bedingungen): Fehlerrate akzeptierter Pot-Werte | ≤ 0,005 |
| K20 | test2b, starke Skalierung: falsch akzeptierte Pot-Werte | = 0 |
| K21 | test2b, Standardbedingungen: Pot richtig gelesen (unverdeckt) | ≥ 0,90 |

K8/K9 werden im zweiten Lauf erneut berichtet, sind aber auf den bereits gesehenen Splits nicht mehr unabhängig.

### Ergebnis des zweiten Laufs 0.3.0 (27.11.2026, `tests/results/vision/report.json`)

**18 von 21 Kriterien bestanden**, 0 nicht geprüft. Gewähltes Verfahren (auf `val`): `logreg`.

| ID | Ergebnis | Status | Bemerkung |
|---|---|---|---|
| K8 | 0,926 Pot richtig (Standard-Testsplit) | **nicht bestanden** | unverändert; Splitt nicht mehr unabhängig |
| K9 | 0 von 0,5 % erlaubten falsch akzeptierten Pots (Test + Robustheit) | bestanden | **nicht unabhängig**: die Lückenregel wurde nach Analyse genau dieser Fälle eingeführt (L-41) |
| K11 | 95-%-Quantil 1.120 ms je Bild (Grenze 1.000) | **nicht bestanden** | gemessen unter Volllast (zwei Strategie-Läufe und ein Skalierungslauf parallel auf 2 Kernen); im ersten Lauf 0.3.0 mit geringerer Last 695 ms. Nicht unter Ruhe wiederholt – offen |
| K15–K18 | `test2`: 0 falsch akzeptierte Pots und Karten | bestanden | |
| K19 | `test2b`: 1 falsch akzeptierter Pot von 151 akzeptierten = 0,66 % (Grenze 0,5 %) | **nicht bestanden** | Bild `test2b-00073`, Schrift Carlito: „569,40“ als „509,40“ gelesen (Sicherheit 0,815, Schwelle 0,80) – Verwechslung 6↔0, keine fehlende Ziffer |
| K20 | `test2b`, starke Skalierung: 0 falsch akzeptierte Pots | bestanden | |
| K21 | `test2b`, Standard: 0,926 Pot richtig | bestanden | |

**Pot-Lesen je Bedingung auf `test2b` (logreg, unverdeckt richtig / falsch akzeptiert):** Standard 92,6 % / 0, Auflösung 3× 100 % / 0,
starke Skalierung 57,1 % / 0, sehr niedriger Kontrast 88,0 % / 0, kombiniert 80,0 % / 0, DejaVu 82,1 % / 0, Carlito 47,8 % / **1**,
DM Sans 0 % / 0, Auflösung 0,75× 0 % / 0. Karten: unverdeckt vollständig richtig 94,6 %, Fehlerrate akzeptierter Merkmale ≤ 0,07 %,
0 erfundene Karten.

**Grenzen (dokumentiert):**

- Die Lückenregel beseitigt fehlende Ziffern, nicht Verwechslungen ähnlicher Ziffern (6/0, 3/8) in Schriften, die im Training
  nicht vorkamen. Die Formprüfung (Mindestkorrelation 0,40 für Pot-Glyphen) ist dafür zu schwach; eine höhere Sicherheitsschwelle
  für unbekannte Schriftarten oder eine Schriftartenerkennung wäre nötig.
- Kleine Darstellungen (0,75×) und DM Sans werden fast immer verworfen („unsicher“/„nicht erkannt“) – vorsichtig, aber ohne Nutzen.
- Die Zeitkriterien sind lastabhängig; ein Lauf ohne parallele Last steht aus.
- Weiterhin nur synthetische Renderings der eigenen Oberfläche und fünf reale Bildschirmfotos des eigenen Trainers; keine Aufnahmen
  unter Windows/macOS. Modul B bleibt **ein eigenständiges Offline-Forschungsmodul** und ist nicht an Coach, Engine oder eine
  Echtzeitausgabe gekoppelt (Abhängigkeitsmatrix: kein Import zwischen `vision/` und `src/`).
- Status: **nicht freigegeben** (2 Kriterien nicht bestanden, siehe Lauf 3).

### Lauf 3 (27.11.2026, nur Wiederholung ohne Parallellast)

Derselbe Abschlusslauf (`python3 vision/evaluate.py --extra-manifest vision/dataset/manifest-test2.json,vision/dataset/manifest-test2b.json`,
gleiche Daten, gleiche Auswahl `logreg`, keine Änderung an Code oder Schwellen) wurde ohne parallele Rechenlast wiederholt (Last ≈ 1,
ohne `nice`), um K11 unter Ruhe zu messen. Alle Erkennungs- und Fehlerwerte sind identisch; nur die Zeiten änderten sich:
K10 Median 262 → 118 ms, **K11 95-%-Quantil 1.120 → 345 ms (jetzt bestanden)**, größtes Bild 1.820 → 530 ms, Laufzeit 778 → 303 s.
Ergebnis: **19 von 21 Kriterien bestanden**; weiterhin nicht bestanden: K8 (0,926 Pot richtig, Split nicht mehr unabhängig) und K19
(1 falsch akzeptierter Pot in fremder Schrift). Der Hinweistext `resources.note` im Bericht („nice 10, parallel laufende andere
Arbeiten“) ist im Werkzeug fest hinterlegt und trifft auf Lauf 3 nicht zu.

## 0.4.0 – Pot-Leser neu segmentiert, Enthaltung bei fremder Darstellung, neue Abschlusssplits (28.11.2026)

**Vorgehen.** Entwicklung und Auswahl nur auf `train`/`val` und dem neuen Entwicklungssplit `dev4` (Seed 77: Entwicklungsschriften
DejaVu/Carlito/DM Sans für alle `system-ui`-Texte, vier Textglättungen, gebrochene DPR, Gamma). Danach Kriterien K22–K37 und die
Abschlusssplits in `vision/KRITERIEN_0.4.md` festgelegt und mit eingefrorenem Code committet (d656801), erst dann `test4s`
(300 Bilder, Seed 88, Standardbedingungen) und `test4v` (500 Bilder, Seed 99: sechs nur hier verwendete Prüfschriften, Textglättungen,
nur hier verwendete DPR- und Gammawerte, Kombinationen) erzeugt und genau einmal ausgewertet. `test`, `robust`, `test2`, `test2b`
wurden nur noch als Regression berichtet; `test2`/`test2b` waren in 0.3.0 bereits ausgewertet und sind nicht mehr unabhängig.

**Ursachen K8/K19 (Analyse auf train/val/dev4).** (1) Verschmolzene Buchstaben („Po“, „ot“) und Ziffern bei kleiner, unscharfer Darstellung;
die 0.3.0-Teilung nahm den Median der Zeilenbreiten, der durch dieselben Verschmelzungen verfälscht war ⇒ keine Zeile „Pot…“.
(2) Mit einer Ziffer verschmolzenes Komma/Punkt ⇒ ungültiges Format. (3) Fehler der Zeilenbildung: Die gierige Zuordnung nach Höhe
legte „P“ in eine eigene Zeile, wenn die Ziffern einen Pixel höher waren (der Pot begann dann bei „o“). (4) Ziffernverwechslungen in fremder
Darstellung (Entwicklung: kräftige Glättung „136,70“ → „138,70“) bei Sicherheit 1,0 des linearen Modells.

**Änderungen (Merkmalsversion 2, `vision/recognize.py`).** Hochskalierte Segmentierung der Pot-Zeile (Versalhöhe ≈ 32 px, Hysterese);
nachträgliche Vereinigung von Teilzeilen; zwei Wörter „Pot“ | Zahl (Wortlücke ≥ 0,26 Versalhöhen), „Pot“ auf genau drei Glyphen an
Profilminima; verschmolzene Ziffern nach dem Ziffernabstand der Trainerschrift (Tabellenziffern, 0,867 Versalhöhen); Abtrennen
verschmolzener Satzzeichen über das obere Band; Topologiemerkmale (Löcher). Enthaltung („unsicher“) bei: Grammatikverstoß,
Formprüfung je Glyphe (klassenweise Vorlagenkorrelation, Lochzahl/-lage), **Zweitmeinung** der Vorlagenkorrelation (muss jede
Ziffer gleich lesen), Ziffernabstand/Lücken (0.3.0), **Schriftbild** außerhalb des Bereichs der Trainingsschrift. Zeitmessung zusätzlich
als CPU-Zeit (L-45). Generator 1.1.0 (Systemschriften, Textglättungen, Gamma; ältere Splits bitgleich, `--verify`: 20 + 10 identisch).

**Ergebnis Abschlusslauf 0.4.0** (gewählt auf `val`: `logreg`; Lauf unter Parallellast, nice 15, CPU 373 s, Wandzeit 670 s):

| Kriterium | 0.3.0 | 0.4.0 | Status |
|---|---|---|---|
| K22 test4s Pot richtig (≙ K8, ≥ 0,95) | – | **0,9767** (252 von 258) | bestanden |
| K23 test4s Fehlerrate akzeptierter Pots (≤ 0,005) | – | 0 (0 von 255) | bestanden |
| K24 test4v Fehlerrate akzeptierter Pots (≙ K19, ≤ 0,005) | – | **0** (0 von 198) | bestanden |
| K25 test4v Prüfschriften: falsch akzeptierte Pots (= 0) | – | 0 | bestanden |
| K26/K27 test4s Karten sauber / gesamt | – | 1,000 / 0,991 | bestanden |
| K28/K32 Fehlerrate akzeptierter Kartenmerkmale test4s / test4v | – | 0 / 0,0004 (1 Karte: 6h → 5h, `os_kombiniert`) | bestanden |
| K29/K30 erfundene Karten, Angaben auf verdeckten Karten | – | 0 / 0 | bestanden |
| K31 ECE | – | 0,0025 | bestanden |
| K33/K34 CPU-Zeit Median / 95 % | – | 107 / 264 ms | bestanden |
| K35 Speicher | – | 89,1 MB | bestanden |
| K36 Prüfsummen | – | 0 | bestanden |
| K37 test4v Trainerschrift-Varianten: Pot richtig (≥ 0,75) | – | 0,890 | bestanden |
| K8 (Regression, `test`) | 0,926 | 0,968 | bestanden (nicht unabhängig) |
| K19 (Regression, `test2b`) | 0,0066 | 0 | bestanden (nicht unabhängig) |
| K1–K21 gesamt (Regression) | 19/21 | 21/21 | K10/K11 Wandzeit 185/545 ms unter Last |

**Enthaltung.** Pot, unverdeckt: test4s 2,3 % (Formprüfung 4, Schriftbild 2), test4v 54,3 %. Je Bedingung in test4v (richtig/akzeptiert/falsch):
Standard 100 %/49/0, DPR-Prüfwerte 100 %/26/0, Gamma-Prüfbereich 90 %/27/0, Glättung kräftig 91 %, ohne Hinting 91 %, Subpixel 100 %,
monochrom 39 %; **Prüfschriften** Roboto 24 %, Liberation 17 %, FreeSans 17 %, Fira Sans 11 %, Source Sans 3 %, Open Sans 0 %,
Kombination 6 % – jeweils 0 falsch. Unbekannte Schriften werden also ganz überwiegend als „unsicher“ gemeldet statt gelesen.
Regression: test2/test2b lesen den Pot insgesamt zu 52 %/53 %; in den Schriftbedingungen seltener als 0.3.0 (dort test2b DejaVu 82 %,
Carlito 48 % mit einem Fehler), weil fremde Schriften jetzt bewusst abgelehnt werden; `test2b`-Standard 100 % (0.3.0: 92,6 %).

**Reale Bildschirmfotos (K13, Regression; PokerTrainer-Commit 62006bb, lokale Kopie):** 19 offene Karten: 6 richtig, 13 nicht erkannt,
0 falsch; 30/30 Rückseiten; Pot 4 richtig, 1 nicht erkannt, 0 falsch.

**Grenzen.** Abdeckung unter fremden Systemschriften gering (Absicht: Präzision vor Abdeckung); für echte Windows/macOS-Darstellungen des
eigenen Trainers wären reale Aufnahmen als Validierung nötig. Monochrome Glättung wird meist abgelehnt. Die Grenzen der Formprüfung
(0,1-%-Quantil ≈ Minimum der Trainingsglyphen) sind bei seltenen Klassen grob geschätzt. Weiterhin nur synthetische Renderings und
fünf reale Bildschirmfotos; keine Kopplung an Coach, Engine oder Echtzeitausgabe.

## Pflichtangaben (Stand 0.4.0, Arbeitspaket 14, 28.11.2026)

Zehn Pflichtpunkte nach Arbeitspaket 14 (geprüft mit `node tools/module-docs.js --check` und Test V4-U3). Testergebnisse nur aus tatsächlich ausgeführten Läufen: `npm test` vom 28.11.2026 (286 Tests, Zählung je Datei mit `tools/test-files-reporter.mjs`, `tests/results/unit-files.json`); ältere Läufe sind mit Datum und Ergebnisdatei genannt und in diesem Arbeitspaket nicht wiederholt. Prüftabelle aller Module: [README.md](README.md).

| Nr. | Punkt | Inhalt |
|---|---|---|
| P1 | Zweck | Offline-Forschung: wie zuverlässig sich Karten (Rang, Farbe je Position), verdeckte Karten und der Pot aus Bildern der **eigenen** Trainingsoberfläche ablesen lassen, und ob das System „nicht erkannt“ meldet statt zu raten. Keine Kopplung an Coach oder Strategie (AGENTS.md, Grundsatz 2). |
| P2 | Eingaben | Bilddateien (PNG/JPEG) aus `vision/generate.py` oder berechtigt aufgezeichnete Bilder des eigenen PokerTrainers; Modelldatei `tests/results/vision/tmp/model-v1.npz` (reproduzierbar erzeugt); für die Auswertung Manifest `vision/dataset/manifest-v1.json` und Sollwerte `real-v1.json` (Abschnitt 3). |
| P3 | Ausgaben | Je Bild `pai.vision.result/1` mit Status je Karte (`erkannt`, `teilweise erkannt`, `nicht erkannt` mit Grund, `verdeckt`), Positionen, Pot, Warnungen, Schwellen, Laufzeit (Abschnitt 4); Auswertung `tests/results/vision/report.json`, `REPORT.md`. |
| P4 | Schnittstellen | Kommandozeile `python3 vision/recognize.py`, `vision/generate.py`, `vision/evaluate.py` (Abschnitt 21); Ergebnis als JSON-Datei. Bewusst **keine** Schnittstelle zu JavaScript-Modulen, zum Coach (H) oder zur Strategie (G). |
| P5 | Abhängigkeiten | Python 3.13, Pillow, numpy, scikit-learn, SciPy, pytest (Abschnitt 7); keine Abhängigkeit zu `src/` (nicht in `node tools/deps.js` enthalten, weil Python). |
| P6 | Verfahren (method) | Jedes Ergebnis trägt `method: "model"` (Klassifikation per Template-Matching, logistischer Regression oder kNN mit Temperatur-Kalibrierung, Abschnitt 5); kein `exact`, keine Monte-Carlo-Schätzung. |
| P7 | Grenzen | Nur synthetisch trainiert (Linux-Schriften); Kalibrierung degeneriert (Sicherheit praktisch immer ≈ 1); teilweise verdeckte und halbtransparente Karten werden selten gelesen; Pot nur eine Zeile, keine Side Pots, Stacks und Namen nicht; kein Live-Betrieb, keine Bildschirmerfassung, keine fremden Clients (Abschnitte 8 und 9). |
| P8 | Tests mit Ergebnis | 0.4.0 (28.11.2026): `vision/test_vision.py` 18/18 bestanden (`tests/results/vision/pytest.txt`); Abschlusslauf auf den präregistrierten Splits `test4s`/`test4v`: alle 37 Kriterien bestanden (K22 Pot richtig 0,977; K24/K25 0 falsch akzeptierte Pots; `tests/results/vision/REPORT.md`); Reproduzierbarkeit bitgleich 20/20 und 10/10 |
| P9 | Konfiguration | Schwellen je Merkmal (Rang, Farbe, Pot ≥ 0,80, auf `val` gewählt), Verfahrensauswahl auf `val`, Seeds der Splits 11/22/33/44, Datensatzversion v1; Aufrufparameter in Abschnitt 21. |
| P10 | Offene Punkte | Fremde Systemschriften werden absichtlich kaum gelesen (Enthaltung 54 % auf `test4v`); reale Aufnahmen unter Windows/macOS fehlen; monochrome Textglättung überwiegend abgelehnt; Formprüfungsgrenzen bei seltenen Ziffern grob geschätzt; lokale PokerTrainer-Bildschirmfotos nicht versioniert |
