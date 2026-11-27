# Später (offene Aufgaben, priorisiert)

Stand 27.11.2026 (0.3.0, Entwicklungsfassung). Erledigte Punkte aus 0.2.0 sind entfernt (Kalibrierung untersucht, Robustheitsregel
neu, Re-Raise-Modell, S7/S8, Handverlauf bei 1 Mio. Händen, Profil-Stichprobe bei 1 Mio.).

| Prio | Aufgabe | Modul | Hinweis |
|---|---|---|---|
| 1 | Freigabe: Abnahmetest durch den Nutzer (inkl. Hör- und Screenreader-Test), Release-Tag, Pages, PokerTrainer-PR #1 übernehmen | K, H | Nutzerhandlung |
| 1 | **Strategie mindestens auf das Niveau von 0.2.0 bringen** (0.3.0: −21,4 auf `test3`, −26,1 auf `test4`): Rollen-Fold-Anteile `PRE_FOLD` aus Entwicklungsdaten schätzen, Antwort des Helden auf Re-Raises getrennt prüfen, Gleichstandsbehandlung im Zusammenspiel; jede Teiländerung Ende-zu-Ende gegen 0.2.0 auf `dev03`/`val03` (L-56, L-57), danach neuer unberührter Pool (`test3`, `test4` verbraucht) | G | wichtigster Punkt |
| 1 | Kalibratoren `base`/`adaptive` für den Coach ohne geladene ML-Schätzung übernehmen (auf `test4` +58,6 gegenüber `pai-ctx`, beschreibend) – vorher präregistrierte Übernahmeentscheidung auf neuem Pool | G, H | Datei `fold-calibration-0.3.1-kandidat.js` liegt vor |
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
