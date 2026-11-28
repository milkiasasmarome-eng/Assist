# Später (offene Aufgaben, priorisiert)

Stand 27.11.2026 (0.3.0, Entwicklungsfassung). Erledigte Punkte aus 0.2.0 sind entfernt (Kalibrierung untersucht, Robustheitsregel
neu, Re-Raise-Modell, S7/S8, Handverlauf bei 1 Mio. Händen, Profil-Stichprobe bei 1 Mio.).

| Prio | Aufgabe | Modul | Hinweis |
|---|---|---|---|
| 1 | Freigabe: Abnahmetest durch den Nutzer (inkl. Hör- und Screenreader-Test), Release-Tag, Pages, PokerTrainer-PR #1 übernehmen | K, H | Nutzerhandlung |
| 1 | **Ungültige Entscheidungen (H0a, test5):** `sample` bricht ab, wenn sich Ranges und bekannte Karten ausschließen („Keine gültigen Stichproben“, 2 von 295.659 Entscheidungen, auch in 0.2.0) – Range des betroffenen Gegners lockern und neu ziehen statt abbrechen; Regressionstest mit der Lage aus `STRATEGIE_BERICHT_0.4.md` §4; Ende-zu-Ende auf dev03/val04 gegen 0.4.0, dann neue unberührte Gruppe (`test5` verbraucht) | G | blockiert die Freigabeempfehlung |
| 1 | Fold-Überschätzung in der Engine (vorhergesagt „alle folden“ 0,43 gegen beobachtet 0,35 auch mit ML) – Ursache zwischen Gegnerprognose und Nutzung in der Engine klären (Abhängigkeit innerhalb der Hand, Selektion, Skalierung auf Einsatzgrößen) | G, F | ML-Bericht 0.4.0 §12 |
| 2 | Veraltete Schlussfolgerungen gezielter Muster nach Musterende (T9: 0/16 „verändert“ in 12.000 Händen): Bruchpunkt-Neustart oder E-Prozess mit Vergessen, präregistriertes Kriterium „Zeit bis verändert“ | E | Gedächtnisbericht 0.4.0 |
| 2 | Variante ohne Robustheitsprüfung (`pai-040-adaptive`, test5 beschreibend +21,1 [−13,4; 55,7] gegen 0.2.0) unter falschen Modellannahmen prüfen, ggf. als Hypothese präregistrieren | G | nur beschreibend |
| 2 | Übernahmeregeln vollständig präregistrieren (Prognosemaß, Datensätze, Mehrfachkorrektur, Verhältnis zu `promote`); ML-Wahl über das Register statt nur über die Konfiguration | F | L-64 |
| 3 | 1-Mio.-Skalierung mit Speicherformat 3 und Profilabruf ≤ 5 ms ohne Last wiederholen; Speicherbedarf beim Import (≈ 2,7 GB bei 100.000 Händen) | I | DB-Bericht 0.4.0 |
| 3 | Kalibrator ohne ML (`fold-calibration-0.4.0-noml.js`) mit unverfälschter Messung (B2 behoben) neu bewerten | G | nicht übernommen |
| 1 | Fold-Kalibrierung für Basis- und adaptives Modell: Validierungsdaten mit ≥ 30 verschiedenen Gegnern erheben (val03 hat 10; die Gegner-Cluster-Regel war deshalb nicht erfüllbar), Kalibrierung je Gegnertyp statt Population prüfen | G | neue Präregistrierung |
| 1 | Kalibrierungsdaten unabhängig von der gewählten Option erheben (alle Optionen bewerten, Reaktion nur für die gespielte beobachtbar ⇒ Auswahlgewichtung) | G | methodisch |
| 2 | Modul B: führende Ziffer (C-8), Ziffernverwechslung in fremden Schriften (K19), Pot-Lesequote (K8), neuer unabhängiger Split | B | weiterhin offline |
| 2 | Relevanzgewicht je Kennzahl beim letzten Beobachtungszeitpunkt festschreiben (A-6) | D | Profilversion + Migration |
| 2 | `flatPremium` mit mehr Trennschärfe (z. B. getrennte Linien Call vs. Cold-Call), untere Auswahlgrenze ρmin für „verändert“ (M-2/M-3); Auswahlkalibrierung nach A-4 neu berechnen | E | neue Kriterien vorab |
| 2 | Import beschleunigen (Kompression je Stapel, weniger Kopien) und Spitzen-RSS der vollständigen Prüfung senken | I | Messung unter Ruhe |
| 2 | Raise-Gelegenheiten ohne Raise-Recht bei `limpRaise`, `rfi`, `ats` (P2-N3) | D | neue Profilversion mit Migration |
| 2 | Zweite Prüfsumme über den vollständigen gespeicherten Datensatz (P2-N7) | I | Formatänderung mit Migration |
| 2 | Monte Carlo bei stark überlappenden Ranges (4 × AK, P2-N9); `betaQuantile` an den Rändern (P2-N8) | C | |
| 2 | Spielbaum für spätere Straßen statt Equity Realization; variable Re-Raise-Größen | G | größere Arbeit |
| 3 | Hand-History-Adapter TXT/CSV/XML für später berechtigte Daten | A | Format noch unbekannt |
| 3 | Strategische Validierung mit 1 Mio. Händen je Variante | K | ≈ 60 CPU-Stunden; nur mit mehr Rechenkernen sinnvoll |
| 3 | Mehrfach-Bruchpunkte (PELT) | E | |
