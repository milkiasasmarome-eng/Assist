# Gegnergedächtnis 0.3.0 – vorab festgelegte Kriterien (S7, S8, S10–S14)

Festgelegt am 27.11.2026 **vor** dem ersten Lauf von `tools/memory-scenarios.js` in der Fassung dieses Commits.
Die Kriterien werden nach dem Lauf nicht geändert (L-18). Erwartungswerte aus Parametern sind unten nachgerechnet (L-24).

## Anlass

Der Entwicklungsauftrag 0.3.0 definiert S7 und S8 neu (ausdrückliche Projektentscheidung, ersetzt die Definition aus 0.2.0):
S7 = Wiedererkennung nach 1, 5, 30, 90 und 365 Tagen, Erhalt der Historie, Trennung von Langzeitgedächtnis und aktueller
Relevanz, keine Löschung durch Pausen. S8 = seltene Muster mit Trennung von Beobachtung, Showdown, unbekannten Karten,
Hypothese und belastbarer Schlussfolgerung, unter Berücksichtigung von Selection Bias, Mehrfachtests und unabhängigen
Bestätigungsdaten. Die Definitionen aus 0.2.0 (S1–S9) laufen unverändert weiter und werden getrennt berichtet.

## Ursachen der Fehlschläge in 0.2.0

| Szenario | Ursache (Analyse des Codes und der Ergebnisdatei) |
|---|---|
| S7 (0.2.0) | Kriterium „zeitgewichteter Anteil ≤ 5 %“ war mit der dokumentierten Halbwertszeit von 30 Tagen nach 120 Tagen gar nicht erreichbar (1/16 = 6,25 %, L-24). Inhaltlich: Die Strategie nutzte nur die nach Händen gewichtete Sicht – eine Pause hatte keinerlei Einfluss auf die Relevanz; die zeitgewichtete Sicht verliert ältere Daten dagegen vollständig (365 Tage ⇒ 0,02 %), auch wenn sich der Spieler nicht verändert hat. Es fehlte eine Trennung „Langzeitgedächtnis“ ↔ „aktuelle Relevanz“. |
| S8 (0.2.0) | (1) Linie „c“ mischt Open-Limps, Overlimps und Calls gegen Raises; (2) falscher Kontrast P(Klasse \| Linie) gegen andere Linien, in denen Premium-Hände ebenfalls häufig sind; (3) 2.718 Tests in einer BH-Familie; (4) Auswahlverzerrung nur ausgewiesen; (5) eine bestätigte Hypothese erreichte das Range-Modell nicht automatisch. |

## Lösung (Kurzfassung)

- **Relevanz-Sicht** (`src/memory/profile.js`): wie `recent` nach Händen gewichtet; nach einer Pause ≥ 12 h beginnt ein neuer
  Abschnitt. Ältere Beobachtungen bleiben mit Gewicht w erhalten; Vorwert d(Pause) = 0,2 + 0,8 · 0,5^(Tage/30); w wird aus der
  Verträglichkeit neuer und alter Beobachtungen aktualisiert (Beta-Binomial-Randwahrscheinlichkeit, Prior Beta(2d, 2(1−d)),
  Gitter mit 40 Punkten). Ohne Pause identisch mit `recent` (Test V3-R2). Das Gegnermodell der Strategie nutzt diese Sicht.
- **Gezielte Muster** (`src/patterns/targeted.js`): Familie K = 2 (limpPremium π0 = 0,15; flatPremium π0 = 0,35),
  Premium = AA, KK, QQ, AKs, AKo (übliche Definition, nicht aus dem Szenario abgeleitet), E-Werte (gültig bei fortlaufender
  Prüfung), Hypothese ab E ≥ 10 in den Formationsdaten, belastbar ab E ≥ K/α = 40 nur aus späteren Fällen; Nullgrenze wegen
  Auswahl am Showdown verschoben mit ρmax aus Entwicklungsdaten (`tools/selection-calibration.js`, Seeds `selcal-*`).

## Nachgerechnete Erwartungswerte

| Größe | Formel | Wert |
|---|---|---|
| d(1 Tag) | 0,2 + 0,8 · 0,5^(1/30) | 0,981728 |
| d(5 Tage) | 0,2 + 0,8 · 0,5^(5/30) | 0,912719 |
| d(30 Tage) | 0,2 + 0,8 · 0,5 | 0,600000 |
| d(90 Tage) | 0,2 + 0,8 · 0,125 | 0,300000 |
| d(365 Tage) | 0,2 + 0,8 · 0,5^(365/30) | 0,200174 |
| ρ̂ / ρmax limpPremium | Median / größte obere 97,5-%-Grenze aus 24 Konfigurationen | 1,6052 / 2,5923 |
| Nullgrenze limpPremium | π0·ρmax/(π0·ρmax + 1 − π0) | 0,3139 |
| Mindestfälle für „belastbar“ | kleinstes n mit E(n von n) ≥ 40 bei 0,3139 | 5 bekannte Fälle nach der Hypothese |
| Mindestfälle für „Hypothese“ | kleinstes n mit E(n von n) ≥ 10 | 3 |
| Fehlerrate je Spieler | Ville: P(E ≥ 40) ≤ 1/40 je Muster, K = 2 | ≤ 0,05 |

## Kriterien

Die Kriterien stehen wörtlich in `CRITERIA_03` in `tools/memory-scenarios.js`:

| Nr. | Kriterium |
|---|---|
| S7a | Wiedererkennung und Erhalt (SQLite, Neustart zwischen den Phasen) für jede Pause 1/5/30/90/365 Tage: genau ein Profil, 900 Hände, firstSeen unverändert, alle 600 Hände der ersten Phase abrufbar, lifetime-Zähler = Summe beider Phasen, rebuild() reproduziert das Profil exakt, Sitzungen ≥ 2, Abschnitt mit Pausenlänge ±0,01 Tage |
| S7b | Relevanz-Vorwert bei Rückkehr (vor neuen Händen) = d(Pause) (\|Δ\| ≤ 1e-9), ≥ 0,2, streng fallend über die fünf Pausen; lifetime unverändert |
| S7c | gleiches Verhalten (Nit → Nit), 20 Seeds je Pause: nach 50 neuen Händen mittlerer absoluter Fehler der Relevanz-VPIP < Fehler der VPIP nur aus den neuen Händen – für jede Pause |
| S7d | geändertes Verhalten (Nit → Fish), 20 Seeds je Pause: nach 300 neuen Händen Fehler der Relevanz-VPIP < Fehler der Gesamtrate – für jede Pause |
| S8a | Referenzszenario (Seed S8 wie 0.2.0): Hypothese in den ersten 3.000 Händen, belastbar allein aus späteren Händen (bis 6.000), AA nach Limp automatisch mit Gewicht ≥ 0,5 |
| S8b | 20 neue Seeds: belastbar in ≥ 16/20 |
| S8c | 8 Nulltypen (6 Standardtypen, 2 Typen genau an der Grenze 15 %) × 20 Seeds, neue Tischbesetzung: falsche Schlussfolgerungen ≤ 8/160 und je Typ ≤ 2/20 |
| S8d | Beleglage getrennt ausgewiesen; Gelegenheiten = bekannte Premium- + bekannte Nicht-Premium-Fälle + unbekannte Karten; unbekannte Karten > 0 |
| S8e | beschreibend (ohne Schwelle): schwächere Fallen (50 %, 30 %), Entdeckungsrate |
| S10 | Identität (gleicher Anzeigename, Namenswechsel, anderer Namensraum) |
| S11 | Neustart: Profil und gezielte Muster identisch |
| S12 | 4 × 90 Tage Pause, gleiches Verhalten: lifetime = Summe, 4 Abschnitte, Relevanz-Fehler < Fehler nur der letzten Phase |
| S13 | Keine Löschung durch Pause, verify, rebuild, Sicherung/Wiederherstellung; nur deletePlayer löscht |
| S14 | Migration eines echten 0.2.0-Speichers (Code des Referenzzweigs) auf Format 2 mit Sicherung, Rohdaten unverändert |

## Grenzen

- Alle Szenarien sind synthetisch (Simulator-Gegner); die Kalibrierung von ρ stammt aus Standardtypen des Simulators.
  Für reale Gegner ist ρ ≤ ρmax eine Annahme.
- Die Verträglichkeitsprüfung kann „unverändert“ nur langsam belegen (Occam-Faktor); nach langen Pausen zählt das alte
  Verhalten deshalb zunächst nur teilweise, bis genug neue Hände vorliegen. Das ist beabsichtigt (vorsichtig).
- Die Schätzung je Klasse für das Range-Modell nutzt ρ̂ (Punktschätzer), die Prüfung ρmax (vorsichtig).

## Nachtrag (27.11.2026, nach Prüfrunde 0.3.0, vor dem dritten Lauf)

Prüfbericht A fand drei Fehler, die die Gedächtnisszenarien betreffen; die Kriterien oben bleiben **unverändert**, Verfahren und
Prüfcode wurden korrigiert und alle Szenarien neu ausgeführt:

- **A-1:** Das 40-Punkte-Gitter verfälschte den Beta-Prior für d nahe 1 (Pausen unter ≈ 5 Tagen): Gewicht alter Daten ≈ 0,88 statt
  ≈ 0,98. Jetzt 64 Zellen mit exakter Prior-Masse (Differenz der Beta-Verteilungsfunktion) und bedingtem Zellmittel; Abweichung zu
  numerischer Integration (scipy) ≤ 1,5·10⁻³ (Test V3-R3). Eingesetzt wird das Posterior-Mittel E[w] (keine Modellmittelung der Raten).
- **A-4:** Erzwungene Calls ohne Raise-Möglichkeit zählten als Gelegenheit für „flat“/„limpt“. Jetzt nur Entscheidungen mit
  Raise-Recht (Regel-Engine). Die Auswahlkalibrierung (ρ̂, ρmax, `tools/selection-calibration.js`) wurde nicht neu berechnet: Im
  Simulator kamen solche Fälle in den Nullläufen nicht vor (Prüfer A); Restrisiko dokumentiert.
- **A-5/A-8:** Prüfcode an den Wortlaut angepasst: S14 vergleicht die Liste (ID, Hash) vor und nach der Migration; S7a prüft
  „lifetime = Summe“ für alle Kennzahlen und die Profilanzahl je Spieler über alle Namensräume; S7b rechnet den Erwartungswert direkt
  aus der Formel; S12 prüft jeden Seed. Hinweis zu S8c (A-8): Der Nulltyp „fish (15 % Premium-Limps)“ hat wegen der Fish-Grundstrategie
  einen wahren Anteil von ≈ 0,19 (> π0); seine „Fehlschlüsse“ sind daher teils richtige Funde – das Kriterium bleibt dadurch strenger.
- **A-9:** E-Werte numerisch stabil über ln E (Entscheidungen bei E ≥ 10 bzw. 40 waren nicht betroffen).
