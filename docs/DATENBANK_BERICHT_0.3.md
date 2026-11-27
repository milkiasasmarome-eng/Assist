# Datenbank und Arbeitsspeicher 0.3.0 – Bericht (Arbeitspaket 9)

Stand 27.11.2026. Werkzeug `tools/scale-test.js` (5.000 Spieler, Sitzungen à 25 Hände, blockweise Erzeugung, Import in Lieferungen
à 5.000 Hände, danach Abfragen, Prüfung, Stichprobe). Ergebnisse: `tests/results/v03/scale/scale-*.json` (0.3.0, endgültiger Code nach
der Prüfrunde) und `tests/results/scale-*.json` (0.2.0). **Alle Zeiten dieser Sitzung sind unter Parallellast gemessen** (zwei bis drei
rechenintensive Läufe auf 2 Kernen); der faire Zeitvergleich steht in Abschnitt 3.

## 1. Ausgangslage 0.2.0 und Ursachen

Bei 1 Mio. Händen belegte die SQLite-Datei 3,1 GB, der Prozess bis 3,3 GB Arbeitsspeicher. Ursachen (Messung und Codeanalyse):

| Ursache | Wirkung |
|---|---|
| Hände als unkomprimiertes JSON (≈ 3,1 KB je Hand) | Hauptteil der Datei |
| Zuordnungstabelle Spieler ↔ Hand mit Text-Schlüsseln (Spielerschlüssel und Hand-ID als Text) und zwei Indizes | großer Index, langsamer Handverlauf (125 ms Median bei 1 Mio.) |
| Hash als 64-Zeichen-Text | 64 statt 32 Byte je Hand |
| Profile mit allen aufgedeckten Händen | Profile wachsen mit der Zeit unbegrenzt |
| Profilprüfung bei 1 Mio. Händen nicht möglich (alle Profile gleichzeitig neu berechnet) | „vollständige Neuberechnung bei 1 Mio. nicht geprüft“ |

## 2. Maßnahmen

| Maßnahme | Umsetzung |
|---|---|
| Kompression | raw DEFLATE mit festem, versioniertem Wörterbuch (`dict-v1`, Kodierungsbyte im Datensatz) für Hände und Profile |
| Normalisierung | Tabelle `players(pid, key)`; Zuordnung `hand_players(pid, ts, rid)` als `WITHOUT ROWID` mit Primärschlüssel in Abfragereihenfolge |
| Hash binär | 32 Byte |
| Profile begrenzt | letzte 30 aufgedeckte Hände, letzte 20 Pausen im Profil; vollständig in den Rohdaten (`handsOf`) |
| Prüfung bei großen Speichern | gestreamte Prüfsummen-/Gültigkeitsprüfung (`iterHands`), **Stichprobe** `verifySample`: jedes k-te Profil (zufälliger Versatz) aus seinen Rohdaten neu berechnet und verglichen; nur Schlüssel geladen |
| Migration | Layout 1 → 2 automatisch beim Öffnen, vorher geprüfte Sicherung (`VACUUM INTO`, Zählprüfung), Umbau in einer Transaktion mit Zählprüfung |
| Sicherheit (Prüfrunde) | Kopie je Profil und Lieferung (keine halb fortgeschriebenen Profile für Leser), Spieler-IDs nie wiederverwendet, ehrliche Verdichtungsmeldung, Schutz vor neueren Layouts |

## 3. Ergebnisse

| Hände | Version | DB MB | Import s (Hände/s) | Profilabruf ms Median / p95 | Handverlauf ms Median | Prüfung | Spitzen-RSS MB |
|---|---|---|---|---|---|---|---|
| 30.000 | 0.2.0 | 143,4 | 13,6 (2.214) | 0,23 / 3,9 | 0,51 | vollständig ok (21,7 s) | 1.082 |
| 30.000 | **0.3.0** | **43,4** | 25,1 (1.194) | 0,96 / 3,6 | 1,21 | vollständig ok (27,3 s) | 1.599 |
| 100.000 | 0.2.0 | 383,3 | 77,1 (1.297) | 0,40 / 2,0 | 1,87 | vollständig ok (63 s) | 2.665 |
| 100.000 | **0.3.0** | **107,7** | 170,3 (587) | 2,07 / 7,5 | 6,61 | vollständig ok (144 s) | 2.742 |
| 1.000.000 | 0.2.0 | 3.148,6 | 1.177,9 (849) | 0,84 / 1,6 | 125,4 | Prüfsummen/Gültigkeit ok (351 s); Profile **nicht** geprüft | 3.274 |
| 1.000.000 | **0.3.0** | **681,6** | 3.363 (297) | 2,08 / 10,7 | **41,2** | Prüfsummen/Gültigkeit ok (266 s); **Stichprobe 240 von 4.800 Profilen aus 300.000 Händen neu berechnet: 0 Abweichungen** (155 s) | **2.446** |

Speicher 1 Mio. Hände nach Phase (0.3.0): Import 1.970 MB (Spitze 2.195), Abfragen 2.180, Prüfung 2.229, Stichprobe 2.446 MB.
Ein erster 0.3.0-Lauf (vor der Prüfrunde) erreichte in der Stichprobe 3.627 MB, weil `verifySample` alle Profile dekodierte, um die
Schlüssel zu bestimmen; behoben (nur Schlüssel laden).

**Fairer Zeitvergleich unter gleicher Last (30.000 Hände, beide Versionen gleichzeitig gemessen, `/tmp`-Läufe):** 0.2.0 Import 35,4 s,
0.3.0 Import 57,4 s (**≈ 1,6× langsamer**); Profilabruf 0,34 gegen 1,11 ms; Spitzen-RSS 1.047 gegen 1.880 MB (Spitze in der vollständigen
Prüfung: Dekompression aller Hände). Ursachen: Kompression und Dekompression je Datensatz, Kopie je Profil und Lieferung (Prüfbefund C-4),
zusätzliche Relevanz-Zähler.

**Platzverteilung bei 1 Mio. Händen (dbstat, MB):** Hände 281 (≈ 281 Byte je Hand statt ≈ 3,1 KB), Zuordnung 139, Index `hp_rid` 137,
Zeitindex 45, ID-Index 33, Profile 79. Die Indizes sind jetzt der größte Posten; `hp_rid` wird nur für Löschen/Ersetzen einzelner Hände
gebraucht.

## 4. Bewertung

- Ziel erreicht: Datei bei 1 Mio. Händen **4,6× kleiner**, Spitzen-Arbeitsspeicher **−25 %**, Handverlauf **3× schneller**, und erstmals
  eine Profilprüfung bei 1 Mio. Händen (Stichprobe ohne Abweichung).
- Preis: Import und Profilabruf langsamer (≈ 1,6× bzw. ≈ 3× bei 30.000 Händen unter gleicher Last). Für den Coach unkritisch (Profilabruf
  ≈ 1–2 ms je Gegner, Ziel 2 s je Empfehlung), für große Erstimporte spürbar.
- Die vollständige Profil-Neuberechnung bei 1 Mio. Händen ist weiterhin nur als Stichprobe (5 %) geprüft.

## 5. Offene Verbesserungen

Kompression je Stapel statt je Hand, Verzicht auf den Index `hp_rid` (Löschen über die Zuordnung), Spitzen-RSS der vollständigen
Prüfung senken (Dekompression in Blöcken), Zeitmessungen ohne Parallellast wiederholen ([SPAETER](SPAETER.md)).
