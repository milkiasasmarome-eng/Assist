# Modul G – Strategic Intelligence (Teilstand)

| Nr. | Punkt | Inhalt |
|---|---|---|
| 1 | Bezeichnung, ID | Strategic Intelligence, `PAI-G`, Teilstand 0.1.0 (Limp-Szenario) |
| 2 | Aufgabenbereich | Alternativen anhand modellabhängiger Erwartungswerte vergleichen; Basismodell gegen adaptives Gegnermodell. |
| 3 | Implementierte Funktionen | `baseLimpRange`, `adaptiveLimpRange` (mit Glaubwürdigkeitsgrenzen für Sensitivität), `evaluateVsLimp` (Fold, Call/Set-Mining, Iso-Raise). |
| 4 | Eingabedaten | Hero-Hand, Gegner-Range, effektiver Stack in BB, Iso-Größe, Call-Grenze des Gegners. |
| 5 | Ausgabedaten | EV je Aktion in BB mit Standardfehler, beste Aktion, Robustheit (Abstand > 2 Standardfehler), Pot Odds, Trefferwahrscheinlichkeit, benötigte Implied Odds, Liste der Annahmen, Methode `model`. |
| 6 | Algorithmen | Monte-Carlo-Simulation eines vereinfachten Spielbaums (siehe Annahmen in `src/strategy/vslimp.js`). |
| 7 | Mathematische Grundlagen | Bayes: Range-Gewicht ∝ Prior × P(Limp | Klasse); Beta-Posterior für P(Limp | starke Hand); Pot Odds und Implied Odds aus Modul C. |
| 8 | Abhängigkeiten | Modul C. |
| 9 | Technologien | JavaScript. |
| 10 | Leistungsfähigkeit | 60.000 Durchgänge ≈ 0,1 s. |
| 11 | Bekannte Schwachstellen | Stark vereinfacht: keine Mehrwege-Pots, keine späteren Bluffs, Ausstieg ohne Treffer. Im kontrollierten Vergleich G1 verschiebt das adaptive Modell die EVs messbar (Call +0,08 BB, Iso −0,33 BB im Mittel), ändert aber in 30 Preflop-Szenarien keine Entscheidung ⇒ **kein messbarer Entscheidungsvorteil** in diesem Szenario-Set. |
| 12 | Nutzungsgrenzen | Nur Trainings- und Forschungssituationen; nie als GTO oder Solver-Ergebnis bezeichnen. |
| 13 | Fehlerbehandlung | Leere Range ⇒ Ausnahme. |
| 14 | Datenschutz | Nutzt nur Profildaten. |
| 15 | Erweiterungen | Postflop-Entscheidungen (dort wirkt das Limp-Muster stärker, z. B. Top Pair gegen Premium-Limps), Statusprüfung der Hypothese vor Anwendung, allgemeiner Entscheidungsbaum. |
| 16 | Automatisierte Tests | E1 Schritt 8 in `tests/unit/patterns.test.js`; `tests/long.js G1`. |
| 17 | Erreichte Ergebnisse | Richtung der Anpassung bestätigt (E1/8); G1 siehe Punkt 11. |
| 18 | Version | 0.1.0 |
| 19 | Quellcode | `src/strategy/vslimp.js` |
| 20 | Für Nichtprogrammierer | Hier wird gerechnet, was eine Entscheidung im Schnitt bringt – einmal mit allgemeinen Annahmen über den Gegner und einmal mit dem, was über genau diesen Gegner bekannt ist. Bisher zeigt der Test: Das Wissen verändert die Zahlen in die richtige Richtung, reicht in den geprüften Vorflop-Situationen aber noch nicht, um eine andere Entscheidung zu empfehlen. |
