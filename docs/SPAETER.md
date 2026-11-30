# Später (offene Aufgaben, priorisiert)

Stand 28.11.2026 (Arbeit an 0.5.0). Frühere Fassung: 27.11.2026 (0.3.0). Erledigte Punkte aus 0.2.0 sind entfernt (Kalibrierung untersucht, Robustheitsregel
neu, Re-Raise-Modell, S7/S8, Handverlauf bei 1 Mio. Händen, Profil-Stichprobe bei 1 Mio.).

| Prio | Aufgabe | Modul | Hinweis |
|---|---|---|---|
| 1 | Freigabe: Abnahmetest (inkl. Windows-FAT W1–W6, Hör-/Screenreader-Test), PokerTrainer-PR #1 übernehmen; **keine Pages** (Auftrag 5.0) | K, H | Nutzerhandlung |
| 1 | H0a-Korrektur (L-73) auf `dev03`/`val04` Ende-zu-Ende gegen 0.4.0 bestätigen, dann neue unberührte Testgruppe; Häufigkeit des SIR-Rückfalls und der Lockerung berichten | G | Korrektur erledigt |
| 1 | Modul 06 mit einem **unabhängigen Trainer** prüfen (Kandidat PokerTH 2.1.11, lokale Bot-Partien; Nutzerentscheidung zur Installation), Kriterien vorab wie VISION_KRITERIEN_0.5 | 06 | AW-3 |
| 1 | Aufnahme unter Windows prüfen (Quellwahl-Dialog, Entzug der Freigabe, DPI 125 %/150 %, verschobenes Fenster) | 06, 10 | FAT A2 |
| 2 | Spielernamen aus Bildern: Zeichen- und Wortvorlagen umgesetzt (tesseract.js verworfen); am echten Trainer Abdeckung gering (R5 0,076) – Abdeckung erhöhen (mehr Vorlagen, Unterscheidung ähnlicher Namen) | 06, 04 | AW-13 |
| 2 | Desktop: SQLite im Hauptprozess (node:sqlite, IPC) statt IndexedDB prüfen – 100k: Speicher 80 statt 450 MB, Handverlauf 17 statt 175 ms; Migration mit Sicherung | 05, 10 | tests/results/v05/db |
| 2 | ML: Wahl Ensemble vs. gbm-v6 mit vorab festgelegtem Maß über `promote`; eindeutige Modellkennungen (`ML_MODULE_VERSION`), Hash-Arten in MODELLREGISTER.md kennzeichnen | 03 | ML_PRUEFUNG_0.5 |
| 2 | ~~Veränderungserkennung „Musterende“ mit e-CUSUM~~ – **erledigt 0.5.0** (MUSTERENDE_KRITERIEN_0.5.md); offen: Wiederkehr eines Musters nach „verändert“ (neue Formation mit Fehleraufteilung), Beginn-Option nach Strategieprüfung | 03 | AW-15 |
| 2 | Fold-Kalibrierung mit IPS/Doubly-Robust-Gewichten (Auswahlverzerrung) | 02, 03 | Recherche |
| 1 | Betriebsart B in der Desktop-Hülle (eigener Trainer unter `app://pai/`) | H | AW-4 |
| 2 | PHH-Adapter und ≤ 5.000 Hände aus dem PHH-Datensatz (Datenlizenz vorher prüfen), getrennt von Gegnerprofilen | A, D | |
| 2 | Sitzungen mit wenigen akzeptierten Stichproben (< 10 % des Ziels) zählen und bewerten | G | nur Diagnose ergänzt |
| 1 | Fold-Überschätzung in der Engine (vorhergesagt „alle folden“ 0,43 gegen beobachtet 0,35 auch mit ML) – Ursache zwischen Gegnerprognose und Nutzung in der Engine klären (Abhängigkeit innerhalb der Hand, Selektion, Skalierung auf Einsatzgrößen) | G, F | ML-Bericht 0.4.0 §12 |
| 2 | ~~Veraltete Schlussfolgerungen nach Musterende~~ – **erledigt 0.5.0**: e-CUSUM-Überwachung Standard, T9-Wiederholung 15/16 „verändert“ | E | AW-15 |
| 2 | Variante ohne Robustheitsprüfung (`pai-040-adaptive`, test5 beschreibend +21,1 [−13,4; 55,7] gegen 0.2.0) unter falschen Modellannahmen prüfen, ggf. als Hypothese präregistrieren | G | nur beschreibend |
| 2 | Übernahmeregeln vollständig präregistrieren (Prognosemaß, Datensätze, Mehrfachkorrektur, Verhältnis zu `promote`); ML-Wahl über das Register statt nur über die Konfiguration | F | L-64 |
| 3 | 1-Mio.-Skalierung mit Speicherformat 3 und Profilabruf ≤ 5 ms ohne Last wiederholen; Speicherbedarf beim Import (≈ 2,7 GB bei 100.000 Händen) | I | DB-Bericht 0.4.0 |
| 3 | Kalibrator ohne ML (`fold-calibration-0.4.0-noml.js`) mit unverfälschter Messung (B2 behoben) neu bewerten | G | nicht übernommen |
| 1 | Fold-Kalibrierung für Basis- und adaptives Modell: Validierungsdaten mit ≥ 30 verschiedenen Gegnern erheben (val03 hat 10; die Gegner-Cluster-Regel war deshalb nicht erfüllbar), Kalibrierung je Gegnertyp statt Population prüfen | G | neue Präregistrierung |
| 1 | Kalibrierungsdaten unabhängig von der gewählten Option erheben (alle Optionen bewerten, Reaktion nur für die gespielte beobachtbar ⇒ Auswahlgewichtung) | G | methodisch |
| 2 | Modul B: führende Ziffer (C-8), Ziffernverwechslung in fremden Schriften (K19), Pot-Lesequote (K8), neuer unabhängiger Split | B | weiterhin offline |
| 2 | Relevanzgewicht je Kennzahl beim letzten Beobachtungszeitpunkt festschreiben (A-6) | D | Profilversion + Migration |
| 2 | `flatPremium` mit mehr Trennschärfe (z. B. getrennte Linien Call vs. Cold-Call), untere Auswahlgrenze ρmin für „verändert“ (M-2/M-3); Auswahlkalibrierung nach A-4 neu berechnen | E | neue Kriterien vorab |
| 2 | Import beschleunigen (Kompression je Stapel, weniger Kopien) und Spitzen-RSS der vollständigen Prüfung senken | I | Messung unter Ruhe; Import-RSS bei 1 Mio. gesenkt (L-78, DATENBANK_BERICHT_0.5.md) |
| 2 | Desktop: Übernahme großer IndexedDB-Bestände (≥ 100.000 Hände) messen (je Hand ein IPC-Aufruf, Sicherung im Renderer) und auf Windows prüfen | I, 10 | DATENBANK_BERICHT_0.5.md Abschnitt 5 |
| 2 | Raise-Gelegenheiten ohne Raise-Recht bei `limpRaise`, `rfi`, `ats` (P2-N3) | D | neue Profilversion mit Migration |
| 2 | Zweite Prüfsumme über den vollständigen gespeicherten Datensatz (P2-N7) | I | Formatänderung mit Migration |
| 2 | Monte Carlo bei stark überlappenden Ranges (4 × AK, P2-N9); `betaQuantile` an den Rändern (P2-N8) | C | |
| 2 | Spielbaum für spätere Straßen statt Equity Realization; variable Re-Raise-Größen | G | größere Arbeit |
| 3 | Hand-History-Adapter TXT/CSV/XML für später berechtigte Daten | A | Format noch unbekannt |
| 3 | Strategische Validierung mit 1 Mio. Händen je Variante | K | ≈ 60 CPU-Stunden; nur mit mehr Rechenkernen sinnvoll |
| 3 | Mehrfach-Bruchpunkte (PELT) | E | |
| 1 | Aufzeichnungsformat skalieren: Bilder als PNG-Text in einer JSON-Datei (10 min ≈ 500 MB bei 1 Bild/s) – Bilder getrennt bzw. blockweise speichern, nur den Protokoll- und Tischausschnitt sichern | 06 | R7-Vorbereitung (0.5.1) |
| 2 | Platz-Zuordnung bei Aufnahmen, die mitten in einer Partie beginnen: zusätzlich über Namensfelder (Wortvorlagen) | 07 | Desktop-Test R6-Ausschnitt |
| 2 | Weitere Protokollgrammatiken (andere Trainer) und Rang-Erkennung des Boards aus dem Textprotokoll als zweite Quelle | 06, 07 | Ursachenanalyse 0.5.1 |
| – | (0.6.0) Aufzeichnungsformat skalieren – **erledigt** mit `pai.aufzeichnung/2` (SQLite je Aufnahme, blockweise); Zuschnitt auf Regionen bleibt optional | 06 | `tests/results/v06/aufzeichnung-leistung.json` |
| 1 | Zweite unabhängige Trainingsumgebung praktisch prüfen: Kandidat PyPokerEngine (MIT, PyPI) über den Handhistorien-Weg (Adapter → `build-hand.js`), Abgleich der Endstacks; Installation eines neuen Pakets braucht die Freigabe des Nutzers | 08, 07 | 0.6.0: Installation von der Sitzungsprüfung abgelehnt |
| 2 | Partie-Koordinate mit Sitzungs-/Dateikennung (Prüfbefund V-M2), damit Spielnummern verschiedener Sitzungen nie zusammenfallen und abweichend gelesene Stacks trotzdem als mögliche Dublette auffallen | 04 | `src/memory/dedup.js` |
| 2 | Bei Dubletten die genauere Fassung bevorzugen (Protokoll `exact` vor Bildauswertung `model`, V-G6) | 04 | |
| 2 | Feldkennzeichnung beobachtet/abgeleitet/unbekannt für alle Quellen (D4; bisher nur Textprotokoll) | 07 | |
| 2 | PokerKit (MIT) als unabhängige Referenz für Seitentöpfe und Auszahlungen in `tests/reference/` | 01 | Installation braucht Freigabe |
| 3 | Code-Signatur des Windows-Pakets (kostenpflichtig, Entscheidung des Nutzers) | 10 | |
| 2 | Strategie: `pai-050` an einer neuen, unberührten Validierungsgruppe mit ≥ 30 Besetzungen prüfen (H1L scheiterte an 10 Besetzungen, L-94); Hypothese: Kalibrator nach Gegnertyp schichten | 02 | KALIBRIERUNG_0.5.md |
| 3 | Strategie: Nutzen von e-CUSUM-Musterende mit nicht stationären Gegnern über mehr Tische zeigen (V3 bisher ohne Unterschied) | 03 | STRATEGIE_VERGLEICH_0.5.1.md |
- Wählbarer Datenordner (Befund W-4): Nutzerdaten und Aufzeichnungen auf ein anderes Laufwerk legen; mit Migration und Sicherung.
