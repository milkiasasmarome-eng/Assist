# Später (offene Aufgaben, priorisiert)

Stand 27.11.2026 (0.2.0, Entwicklungsfassung).

| Prio | Aufgabe | Modul | Hinweis |
|---|---|---|---|
| 1 | Fold-Raten der Strategie kalibrieren (K8 nicht erfüllt: vorhergesagt ≈ 0,40–0,44, beobachtet ≈ 0,26–0,37) – nur auf Entwicklungsdaten, danach neuer, unberührter Test-Pool | G | Präregistrierung erneut |
| 1 | Robustheitsregel nachschärfen: kostet in R2c −11,4 BB/100 [−22,2; −0,6] gegenüber ungeprüfter Anpassung (K5); Schwelle aus den Intervallbreiten auf Entwicklungsdaten ableiten, Schutz gegen Strategiewechsel mit eigener Präregistrierung messen | G | `test2` ist jetzt verbraucht – neuer Pool nötig |
| 1 | Gegner-Re-Raises im Bet-Zweig modellieren; Entscheidungsregel mit Unsicherheitsschwelle gegenüber Fold (marginale Opens) | G | |
| 1 | Freigabe: Abnahmetest durch den Nutzer, Release-Tag, GitHub Pages einschalten, PokerTrainer-Zweig `pai-schnittstelle` übernehmen | K, H | Nutzerhandlung |
| 2 | Modul B: Pot-Lesen (K8/K9), Kalibrierung mit fehlerhaltigen Daten, Windows/macOS-Aufnahmen der eigenen Oberfläche | B | weiterhin offline |
| 2 | Raise-Gelegenheiten ohne Raise-Recht bei `limpRaise`, `rfi`, `ats` (P2-N3) | D | neue Profilversion mit Migration |
| 2 | Zweite Prüfsumme über den vollständigen gespeicherten Datensatz (P2-N7) | I | Formatänderung mit Migration |
| 2 | Monte Carlo bei stark überlappenden Ranges (4 × AK, P2-N9); `betaQuantile` an den Rändern (P2-N8) | C | |
| 2 | Aktionszähler je Situation im Profil (für Modul F, 12 fehlende Merkmale) | D, F | Profilversion + Migration |
| 3 | Hand-History-Adapter TXT/CSV/XML für später berechtigte Daten | A | Format noch unbekannt |
| 3 | Kriterien zur Rückkehr nach Pausen aus der Halbwertszeit ableiten (S7), Mindeststichproben seltener Muster (S8) | D, E | |
| 3 | Mehrfach-Bruchpunkte (PELT), Korrektur des Selection Bias | E | |
| 3 | 1.000.000-Hände-Lauf der strategischen Validierung (R3) | K | ≈ 28 CPU-Stunden (zehnmal R2c); je Variante eigener Prozess (L-37) |
| 3 | Handverlauf eines Spielers bei 1 Mio. Händen 125 ms Median (Index nach Spieler und Zeit, Seitenweise Abfrage); vollständige Profil-Neuberechnung bei 1 Mio. nicht geprüft | I | |
