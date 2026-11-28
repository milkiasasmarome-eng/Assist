# Modul 06 (JavaScript) – Spielernamen: vorab festgelegte Kriterien 0.5.0

Festgelegt am 28.11.2026 **vor** dem ersten Auswertungslauf (L-71: Kriterien und Seeds vor der Auswertung committen). Betriebsart A
(Offline-Analyse abgeschlossener Aufzeichnungen autorisierter Trainingssimulationen); keine Verbindung zu Coach oder Strategie
(`tools/deps.js`). Gilt für die Namenstests in `tests/unit/v05-vision.test.js` auf **synthetischen** Bildern (`tests/vision/synth.js`,
Stil A 800×500 und Stil B 1000×625 mit je eigenem Namens-Glyphensatz). Synthetische Stile ersetzen keinen unabhängigen Trainer (AW-3).

## Verfahren (ohne neue Laufzeitabhängigkeit)

- Bereichstyp `seats[i].name` (Rechteck relativ 0..1), Zeichenklassen `[A-Za-z0-9_.-]`, Namen 1–24 Zeichen.
- Kalibrierung durch Beschriften eines sichtbaren Namens (`learnName`): Glyphen per Spaltenprojektion trennen; stimmt die Glyphenzahl
  nicht mit der Beschriftung überein, wird abgelehnt. Je Zeichen höchstens 40 Vorlagen (`templates.name`).
- Erkennung (`recognizeName`): jede Glyphe wird mit allen gelernten Zeichen verglichen (normierte Kreuzkorrelation, Lage und Breite
  der Glyphe innerhalb der Feldhöhe bleiben erhalten). Ergebnis „erkannt“ nur, wenn **jede** Glyphe über den Schwellen des Profils liegt,
  sonst „unsicher“ (Wert null); ohne Kontrast „leer“. Nicht gelernte Zeichen dürfen nie zu einem anderen Zeichen geraten werden.

## Seeds (getrennt, im Test geprüft)

| Zweck | Seeds |
|---|---|
| Kalibrierung | `kaln-A`, `kaln-B` |
| Diagnose und Einstellung der Verfahrensparameter | ausschließlich `dev-*` (z. B. `dev-names-A`) |
| Auswertung | `testn1-*` (unberührt bis zum ersten Lauf) |

## Kriterien (je Stil)

| Nr. | Kriterium | Grenze |
|---|---|---|
| N1 | Genauigkeit Namen (exakt richtig / als Name erkannt) | ≥ 0,99 |
| N2 | Abdeckung Namen (erkannt / sichtbare Namen; alle Zeichen kalibriert) | ≥ 0,95 |
| N3 | Leere Namensfelder (freier Sitz) als Name erkannt | 0 |
| N4 | Namen mit mindestens einem **nicht kalibrierten** Zeichen als Name erkannt | 0 (müssen „unsicher“ sein) |
| N5 | Spielerwechsel zwischen Händen: Anteil (Hand, Sitz) mit mindestens einer richtigen und keiner falschen Erkennung | ≥ 0,95 |
| N6 | Profil des einen Stils auf Bildern des anderen: Layout „unpassend“, keine Namen ausgegeben | 100 % |

Genauigkeit und Abdeckung werden immer gemeinsam berichtet (hohe Genauigkeit durch Verwerfen ist kein Nachweis, §26).

Für N4 werden vorab festgelegte Zeichen bei der Kalibrierung weggelassen (alle Namen mit diesen Zeichen werden nicht beschriftet):
Diagnose (`dev-*`): `E b 3 -`; Auswertung (`testn1-*`): `R F q 7 _ O` (absichtlich mit ähnlichen gelernten Zeichen wie P/B, E, g/p, 1,
o/0/Q). Die Auswertungsmenge wird während der Diagnose nicht verwendet.

Testumfang je Stil: 40 Hände mit Spielerwechseln (je Sitz und Hand Wechsel mit Wahrscheinlichkeit 0,35, freier Sitz 0,1), zwei Sitze
mit Namen; N4 auf einer eigenen Folge mit 60 Händen.

## Verlauf (append-only)

- 28.11.2026: Kriterien und Seeds festgelegt, noch kein Auswertungslauf.
