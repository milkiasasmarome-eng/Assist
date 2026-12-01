# Kontrollierter Vergleich pai-g-0.5.0 → pai-g-0.5.1 (vor der Messung festgelegt)

Stand 29.11.2026, festgelegt und eingecheckt vor dem ersten Lauf.

## Frage

Zwischen dem eingefrorenen Teststand 36436c5 (test6) und dem Produkt hat sich nur ein entscheidungsrelevanter Teil geändert:
das Musterende der gezielten Muster (`src/patterns/targeted.js`, e-CUSUM statt kumulativ), über `src/strategy/agent.js` an die Engine
weitergegeben. `src/strategy/*` (Engine, Konfigurationen, Kalibratoren), ML-Modelle und Pools sind unverändert (git diff 36436c5..HEAD).
Weitere Änderungen ohne Einfluss auf Entscheidungen: Profil-Zwischenspeicher mit Obergrenze (Ergebnisse gleich, V5-R1), SQLite/IPC,
Bilderkennung (Betriebsart A, keine Verbindung zur Strategie, deps-Prüfung).

Welche zusätzlichen Prüfungen braucht `pai-040@pai-g-0.5.1`, und gilt test6 (`pai-040@pai-g-0.5.0`) für sie?

## Prüfungen

| Nr. | Prüfung | Regel |
|---|---|---|
| V1 | Gleichheit: `pai-040-k` (aktueller Code, Musterende kumulativ) gegen `pai-040` im eingefrorenen Arbeitsbaum, Pool dev03, 2 Tische × 500 Hände, gleiche Seeds | alle Rohergebnisse je Tisch identisch, sonst Implementierungsfehler (vor jedem weiteren Schritt beheben) |
| V2 | Stationäre Gegner: `pai-040` gegen `pai-040-k`, Pool dev03, 8 Tische × 2.000 Hände, gleiche Seeds | alle 8 Tische identisch ⇒ test6 gilt für stationäre Gegner auch für 0.5.1 (Unterschiede nur möglich, wenn ein Muster belastbar wird und das e-CUSUM endet); sonst Unterschiede berichten und eine eigene Vergleichsmessung auf neuer Gruppe planen |
| V3 | Musterende (beschreibend): `pai-040` gegen `pai-040-k`, Pool muend05 (ein Gegner beendet sein Muster bei seiner 3.000. Hand), 4 Tische × 12.000 Hände | Differenz BB/100 mit Konfidenzintervall nur berichtet; keine Übernahmeentscheidung hängt daran (Übernahme beruht auf MUSTERENDE_KRITERIEN_0.5.md) |

Seeds wie im Werkzeug (`tools/strategy-eval-03.js`, Startwert je Tisch), Rechenlast: nur ein Prozess neben test6.

## Folgerung (vorab)

- V1 und V2 bestanden ⇒ keine vollständige Wiederholung von test6 für 0.5.1; die Übertragbarkeit gilt nur für Gegner ohne beendetes
  Muster und wird so in VERSIONEN.md vermerkt.
- V2 nicht bestanden ⇒ test6 gilt nicht für 0.5.1; eigene Messung `pai-040@pai-g-0.5.1` gegen `pai-040@pai-g-0.5.0` auf neuer Gruppe.

## Ergebnisse (angehängt nach der Messung, 29.11.2026)

Code 3e565d3 (Kennung pai-g-0.5.1), eingefrorener Arbeitsbaum 36436c5. Zusammenfassungen und Prüfsummen der Rohdaten (je Hand) unter
`tests/results/v05/vergleich-0.5.1/`.

| Nr. | Ergebnis | Regel | Bewertung |
|---|---|---|---|
| V1 | `pai-040-k` (aktuell) und `pai-040` (36436c5): 1.000/1.000 Hände inhaltsgleich (ohne Zeitangaben) | identisch | bestanden |
| V2 | `pai-040` und `pai-040-k`: 16.000/16.000 Hände inhaltsgleich, Fold-Daten gleich, BB/100 gleich (169,6) | 8/8 Tische identisch | bestanden |
| V3 | siehe Nachtrag | beschreibend | – |

Folgerung nach der vorab festgelegten Regel: keine vollständige Wiederholung von test6 für 0.5.1. test6 (`pai-040@pai-g-0.5.0`) gilt für
`pai-040@pai-g-0.5.1` bei Gegnern ohne beendetes gezieltes Muster; nach einem Musterende entscheidet 0.5.1 anders (beabsichtigt, V3).
Einschränkung: V2 zeigt Gleichheit auf dev03 mit 2.000 Händen je Tisch; bei sehr langen Sitzungen gegen Spieler mit belastbarem Muster
kann das e-CUSUM auch ohne echtes Musterende auslösen (Fehlalarm ≤ 2,5 % je Muster, MUSTERENDE_KRITERIEN_0.5.md).

### Nachtrag V3 (29.11.2026)

`pai-040` (e-CUSUM) gegen `pai-040-k` (kumulativ), Pool muend05, 4 Tische × 12.000 Hände: **48.000/48.000 Hände inhaltsgleich**,
BB/100 identisch (83,4). Beschreibend, keine Entscheidung hängt daran. Deutung: In diesem Szenario hat das Musterende-Verfahren keinen
beobachtbaren Einfluss auf Entscheidungen. Einschränkung: Das Werkzeug zeichnet nicht auf, ob die Schlussfolgerung „limpt Premium“ im
Agenten belastbar wurde und wann das e-CUSUM auslöste; die Gleichheit kann also auch daher rühren, dass die Schlussfolgerung bei der
Aufdeckregel des Simulators nicht oder spät entstand. Der Nutzen des Verfahrens ist auf Musterebene belegt (MUSTERENDE_KRITERIEN_0.5.md),
ein strategischer Nutzen ist **nicht** belegt.
