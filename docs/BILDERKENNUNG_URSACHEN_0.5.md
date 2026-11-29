# Offline-Bilderkennung am unabhängigen Trainer – Ursachenanalyse und Neuausrichtung (0.5.1)

Stand 29.11.2026. Grundlage: PokerTH-Aufnahmen R5 und R6 (lokale Bot-Partien, Spielgeld; als Bewertungsaufnahmen verbraucht, hier nur
Entwicklungsdaten) und das reguläre Handprotokoll von PokerTH (*.pdb) als Referenz. Alle Zahlen sind gemessen; Werkzeuge unter
`tools/pokerth/` und `tools/ocr/`, Rohdaten unter `tests/results/v05/textprotokoll/`.

## 1 Ausgangslage (R6, vorab festgelegte Kriterien)

Karten 1,000 · Stacks 1,000 bei Abdeckung 0,62 · Namen Abdeckung 0,13 · Aktionen Präzision 0,82 / Abdeckung 0,13 · vollständige
Hände 2/33 · fälschlich vollständig 3 · Gedächtnisübernahmen 0.

## 2 Ursachen nach Kategorie

| Kategorie | Befund | Beleg | Anteil am Ausfall |
|---|---|---|---|
| Fehlende Informationen in den Aufzeichnungen | **Nein** für Aktionen, Namen, Beträge und Handgrenzen: PokerTH zeigt ein laufendes Textprotokoll („Log“) mit Handkopf, Blinds, jeder Aktion mit Name und Betrag, Straßen und Auszahlungen. Jede Zeile bleibt viele Sekunden sichtbar (≈ 0,3 neue Zeilen je Bild, Fenster ≈ 10 Zeilen). Verdeckte Gegnerkarten fehlen erwartungsgemäß. | Protokoll-OCR über ganze Aufnahmen: alle 39 (R6) bzw. 38 (R5) Handköpfe gelesen; jedes 2. oder 3. Bild genügt | – |
| Aufnahmequalität | Bildrate ≈ 1/s reicht für das Protokoll; für die **kurzlebigen Beschriftungen an den Plätzen** zu gering (Aktionsabdeckung 0,13). Auflösung ausreichend. | Unterabtastung jedes 2./3. Bild ohne Verlust, jedes 4. mit Verlust | mittel (nur Platzbeschriftungen) |
| Fehlerhafte Kalibrierung | **Hauptursache bei Karten und Stacks.** (a) Kalibrierung endete, sobald je Rang irgendein Beispiel vorlag – oft dieselbe Karte in vielen Bildern; Ränge mit wenigen verschiedenen Beispielen blieben „unsicher“ (Board-Abdeckung 0,65). Mit 5 verschiedenen Karten je Rang 0,98, Genauigkeit weiter 1,000. (b) Die Ziffer „1“ war nur aus „5,110“ gelernt; fünfstellige Stacks scheiterten an der ersten Ziffer (Abdeckung 0,62). Mit abgelesenen fünfstelligen Beispielen 1,000. | `--card-candidates`, CAL_MIN, CAL_P4; R5 mit R6-Profil: Stacks 1,000/1,000 | hoch |
| Ungeeignetes Erkennungsverfahren | Zeichentrennung für fette Schrift mit Kontur (Namen, Aktionswörter an den Plätzen) ungeeignet: Buchstaben berühren sich. Wortvorlagen helfen nur teilweise. Für das Textprotokoll ist eine Standard-OCR geeignet. | Namen 0,13; Protokoll-OCR Präzision 0,99 / Abdeckung 0,96 | hoch (Namen, Aktionen) |
| Fehlerhafte Rekonstruktion | (a) **Testgerüst:** Bilddateien wurden als Text sortiert („1000457.png“ vor „100045.png“) – ab 16:40 min liefen Bilder in falscher Reihenfolge in die Rekonstruktion; gleicher Fehler beim Bildimport der Oberfläche (L-89). (b) Handgrenzen über Pot/Board unzuverlässig; Straße bei unsicherem Board falsch (behoben nach R5). | 76 → 1 Lücke nach Korrektur | hoch (R5/R6-Werte dadurch zusätzlich verschlechtert) |
| Zu strenge oder fehlerhafte Vollständigkeitsprüfung | Zu **lax** war sie (R5: 18 falsch-vollständige Hände; behoben). Zu streng ist sie nicht: Abgelehnte Hände fehlen tatsächlich Angaben (Board, Dealer-Marke, Startstack). | Kette: 0 falsche Übernahmen in allen Läufen | – |

Hinweis zu R5/R6-Werten: Wegen der falschen Bildreihenfolge sind die R5/R6-Ergebnisse für Rekonstruktion und Aktionen zu schlecht
ausgefallen. Sie bleiben unverändert dokumentiert; neu bewertet wird nur an R7.

## 3 Geprüfte Komponenten (kostenlos, offline)

| Komponente | Lizenz | Ergebnis | Entscheidung |
|---|---|---|---|
| Eigene Glyphen-/Wortvorlagen | – | Karten 1,000; Ziffern 1,000; Namen/Aktionswörter an Plätzen Abdeckung ≤ 0,13 | beibehalten für Karten/Ziffern |
| tesseract.js 7.0.0 + eng 4.0.0 (WASM) | Apache-2.0 | Textprotokoll: Präzision 0,99 / Abdeckung 0,96 (R5 0,989/0,963), 0,6–0,7 s je Bild; in 0.5.0 an Pixelschrift-Namen 5–12 % (ungeeignete Vorlage) | **übernommen** für das Textprotokoll (im Paket, ≈ 23 MB) |
| PaddleOCR / EasyOCR | Apache-2.0 | nur Python/PyTorch bzw. große ONNX-Modelle, nicht ohne große Laufzeit in die Desktop-Anwendung zu bringen | nicht weiter verfolgt (kein Bedarf nach dem Ergebnis von tesseract.js) |
| Reguläres Handprotokoll des Trainers (*.pdb) | Datei des Nutzers | 134/141 Hände regelgeprüft übernommen; Endstacks = Folgehand 129/129 | **übernommen** als eigene Datenquelle (Herkunft `pokerth-log`) |

## 4 Neues Verfahren (Machbarkeitsnachweis)

Abgeschlossene Aufzeichnung → Bilderkennung (Karten, Stacks, Dealer-Marke) + OCR des Textprotokolls (jedes 2. Bild) → Zeilen
zusammenführen (beste Lesart je Zeile) → Hände an den Handköpfen → Plätze über Dealer-Marke und Blind-Reihenfolge, Platz je Name für
die Partie → Startstacks aus dem Bild oder fortgeschrieben → Regelprüfung (eigene Engine) → pai.hand/1 → SQLite → Profil.
Unsicheres bleibt unbekannt: Eine Hand wird nur übernommen, wenn Kopf, Blinds, alle Aktionen, Auszahlung, Startstacks und das Board
der erreichten Straße sicher vorliegen.

| Lauf (Entwicklungsdaten) | Profil | ausgewertet | übernommen | richtig | falsch |
|---|---|---|---|---|---|
| R6, Kalibrierung in derselben Aufnahme (bis Hand 26) | R6 | 13 | 10 | 10 | 0 |
| R5, Kalibrierung in derselben Aufnahme (bis Hand 28) | R5 | 10 | 6 | 6 | 0 |
| **R5 vollständig, Profil nur aus R6** | R6 (v2) | **38** | **28** | **28** | **0** |
| Gebaute Desktop-Anwendung, R6-Ausschnitt (406 Bilder) | R6 | 11 | 4 | 4 | 0 |

„Richtig“ = Plätze, Namen, Startstacks, Button, alle Aktionen mit Beträgen, Board und Auszahlung gleich dem PokerTH-Protokoll.
Verbleibende Ablehnungen: Board-Karte unsicher, Dealer-Marke nicht erkannt, Handkopf am Aufnahmeende, eine Aktionszeile in falscher
Reihenfolge erkannt.

Folgerung: Machbarkeit belegt; R7 wird mit einem vorab gebauten Profil (aus R5/R6) und vorab festgelegten Kriterien bewertet.
