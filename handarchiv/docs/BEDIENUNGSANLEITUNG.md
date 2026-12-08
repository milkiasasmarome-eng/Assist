# Bedienungsanleitung Poker-Handarchiv

Das Poker-Handarchiv zeichnet **Poker-Trainingssitzungen** (eigene Trainingsprogramme, Bot-Simulationen, kein Echtgeld)
als Bildfolge auf, wertet sie **nach dem Ende der Aufnahme** offline aus und baut daraus ein dauerhaftes Hand- und Spielerarchiv mit
rückblickenden Trainingsberichten auf. Es arbeitet vollständig lokal, ohne Internetverbindung und ohne Konto.

Was das Programm **nicht** tut: Es gibt während einer Aufnahme keine Hinweise, Profile oder Empfehlungen, steuert kein Spiel, liest
keinen Arbeitsspeicher und keinen Netzverkehr fremder Programme und überträgt keine Bilder. Clients fremder Pokerplattformen sind
ausdrücklich ausgeschlossen.

**Ausgewertet wird nur, was nachweislich freigegeben ist** (seit 0.2.0, Abschnitt 2a). Aufnehmen lässt sich jedes Fenster; ob
eine Aufnahme ausgewertet wird, entscheidet die Freigabe der Trainingsquelle, nicht das erkannte Bild.

## 1. Start

1. ZIP-Datei `Poker-Handarchiv-<Version>-win32-x64.zip` in einen Ordner entpacken, in dem Sie Schreibrechte haben (z. B.
   `C:\Users\<Name>\Programme\Poker-Handarchiv`). Keine Installation, keine Administratorrechte.
2. `Poker-Handarchiv.exe` starten.
3. Windows zeigt beim ersten Start möglicherweise „Der Computer wurde durch Windows geschützt“ (SmartScreen), weil das Programm **nicht
   signiert** ist (keine kostenpflichtige Codesignierung). „Weitere Informationen“ → „Trotzdem ausführen“. Prüfen Sie vorher die
   Prüfsumme (Abschnitt 11).

**Datenordner**: standardmäßig `%APPDATA%\Poker-Handarchiv` (getrennt vom Programm). Liegt neben der `Poker-Handarchiv.exe` eine leere
Datei `portabel.txt`, verwendet das Programm stattdessen den Ordner `Daten` neben der Programmdatei (z. B. für einen USB-Stick). Ein
anderer Ordner lässt sich in Bereich 10 wählen. Im Datenordner liegen: `handarchiv.sqlite` (Archiv), `aufzeichnungen\` (Aufzeichnungen),
`Sicherungen\`, `auswertung-zwischenstand.sqlite` (Zwischenstände der Auswertung, jederzeit löschbar).

## 2. Die zehn Bereiche

| Nr. | Bereich | Zweck |
|---|---|---|
| 1 | Aufnahme | Aufnahme starten, pausieren, fortsetzen, beenden; Status |
| 2 | Aufnahmeverwaltung | Aufzeichnungen ansehen, prüfen, wiederherstellen, importieren, löschen |
| 3 | Offline-Auswertungsstatus | laufende und abgeschlossene Auswertungen, Abbruch |
| 4 | Layoutkalibrierung | Trainingsumgebungen, Kalibrierungsassistent für neue Trainingsprogramme |
| 5 | Handarchiv | Sitzungen, Hände (vollständig/teilweise/verworfen), Teilbeobachtungen |
| 6 | Spielerarchiv | Spieler je Trainingsumgebung, Zusammenführen nur auf Bestätigung, Löschen |
| 7 | Profile | Kennzahlen je Spieler mit Stichprobe, Intervall und Abdeckung |
| 8 | Trainingsanalyse | rückblickende Berichte abgeschlossener Sitzungen |
| 9 | Excel-Export | Arbeitsmappe mit neun Blättern, CSV |
| 10 | Einstellungen & Datensicherung | Datenordner, Festlegungen je Umgebung, Sicherung, Wiederherstellung, Änderungsprotokoll, Lizenzen |

Während einer Aufnahme sind die Bereiche 4–9 gesperrt (grau). Das ist Absicht: Aufnahme und Auswertung sind technisch getrennt.

## 2a. Freigabe der Trainingsquelle (Bereich 10, Tabelle „Trainingsumgebungen“)

Eine Trainingsumgebung wird nur ausgewertet, angezeigt und exportiert, wenn **alle** Bedingungen erfüllt sind:

1. **Zulässige Quelle nach den Projektregeln** (`AGENTS.md`). Zulässig ist das eigene Trainingsprogramm (PokerTrainer 2.1).
   PokerTH und andere fremde Programme sind nach Grundsatz 2 **nicht zulässig**. Selbst kalibrierte Profile gelten als „unbekannte
   Quelle“ und sind ebenfalls gesperrt. Die Spalte „Freigabe“ nennt den Grund.
2. **Nachweis**: „Programmdatei prüfen …“ → die Programmdatei wählen (beim PokerTrainer `PokerTrainer_2.1.html`). Das Programm
   berechnet die SHA-256-Prüfsumme und vergleicht sie mit dem mitgelieferten Profil. Danach bestätigen Sie: nur Computergegner,
   kein Echtgeld, nur eigenes Training. Eine falsche Datei oder ein Abbruch legt keinen Nachweis an. Der Nachweis gilt nur für diese
   Profilfassung. Ändert sich das Profil (neue Programmversion), ist ein neuer Nachweis nötig.
3. **Zuordnung zur Aufzeichnung**: Beim Start einer Aufnahme werden alle zu diesem Zeitpunkt freigegebenen Umgebungen zugeordnet
   (Bereich 1 zeigt „Auswertbar für: …“). Importierte oder ältere Aufzeichnungen ordnen Sie in Bereich 2 mit „Quellen zuordnen …“
   zu; erst danach werden sie ausgewertet.

„Widerrufen“ nimmt die Freigabe zurück. Die gespeicherten Daten bleiben unverändert (Rohdaten werden nie gelöscht), werden aber
nicht mehr angezeigt, ausgewertet oder exportiert. Nach einem neuen Nachweis sind sie wieder sichtbar.

**Eigener Spielername** („Festlegen …“): Unter diesem Namen spielen Sie selbst im Programm (beim PokerTrainer „Du“). Er wird über
alle Sitzungen als „eigener Spieler“ geführt und nie mit einem Gegner zusammengeführt.

**Archive aus 0.1.x** werden beim ersten Start auf das neue Format umgestellt. Vorher legt das Programm eine geprüfte Sicherung
`Sicherungen\Sicherung_Handarchiv_<Datum>_vor-Migration-2.sqlite` an. Danach sind alle Altdaten gesperrt, bis ein Nachweis
vorliegt. Altdaten aus PokerTH bleiben dauerhaft gesperrt.

## 3. Aufnahme (Bereich 1)

1. Trainingsprogramm öffnen und den Tisch so einstellen, wie er aufgenommen werden soll (feste Fenstergröße; für mitgelieferte Profile
   siehe `KOMPATIBILITAET.md`, z. B. PokerTH-Fenster 1280×800).
2. **Trainingsprogramm** eintragen (z. B. „PokerTH 1.1.2“) – nur zur Beschriftung, die Erkennung richtet sich nach dem Bild.
3. **Bilder je Sekunde**: 2 (empfohlen). **Ausschnitt in %**: leer = ganze gewählte Quelle; sonst x, y, Breite, Höhe in Prozent
   (z. B. `0, 6.6, 100, 86` schneidet Fensterleisten ab).
4. „Aufnahme starten“ → Windows-Auswahl: **ganzer Bildschirm** oder **ein Fenster**. Ohne Freigabe im Windows-Dialog wird nichts
   gespeichert. Darunter steht, für welche freigegebenen Trainingsumgebungen die Aufnahme ausgewertet wird (Abschnitt 2a).
5. Während der Aufnahme zeigt die rote Zeile Bildzahl, Dauer und Größe. „Pausieren“/„Fortsetzen“ unterbrechen die Bildübernahme.
   Erscheint „… Bilder übersprungen“ und wächst die Zahl stetig, kommt der Rechner mit dem Speichern nicht nach: Bildrate senken oder
   Ausschnitt verkleinern. Übersprungene Bilder fehlen der Auswertung (weniger vollständige Hände), es werden keine erfunden.
6. „Beenden“ schließt die Aufzeichnung ab. Ist „nach dem Ende automatisch auswerten“ angehakt, beginnt die Offline-Auswertung sofort.

Grenzen je Aufzeichnung: 20.000 Bilder, 4 Stunden, 12 GiB – **es gilt die erste erreichte Grenze**. Bei 2 Bildern/s ist das die
Bildzahl nach rund 2 h 46 min, nicht die Dauer von 4 h. Die rote Zeile zeigt während der Aufnahme, wie lange noch aufgenommen werden
kann. Es bleiben immer mindestens 2 GiB frei (sonst kontrolliertes Ende).

**Speicherbedarf** (seit 0.2.0 verlustfrei kompakter kodiert, jedes Bild pixelgleich): PokerTrainer (Seite 1280×1120, Ausschnitt 100 × 86 %, 2 Bilder/s) rund 1,9 GiB je Stunde, vorher 3,3 GiB (gemessen unter Linux; Windows offen). Damit begrenzt bei 2 Bildern/s die Bildzahl, nicht die Dateigröße. Unter Windows mit Anzeigeskalierung über 100 % nimmt die Aufnahme physische Pixel auf; der Bedarf kann dann deutlich höher sein (noch nicht gemessen) – die Restdauer in der Aufnahmezeile berücksichtigt den tatsächlichen Verbrauch. Ein kleinerer
Ausschnitt oder ein einzelnes Fenster statt des ganzen Bildschirms spart zusätzlich Platz.
Bricht das Programm während einer Aufnahme ab (Absturz, Stromausfall), bleiben alle vollständig geschriebenen Bilder erhalten:
Bereich 2 → „Wiederherstellen“.

## 4. Aufnahmeverwaltung (Bereich 2)

- **Prüfen**: Prüfkette über alle Bilder (erkennt veränderte, fehlende oder vertauschte Bilder).
- **Wiederherstellen**: abgebrochene Aufnahme abschließen (nur vollständige Bilder).
- **Importieren**: Aufzeichnungsdatei `<Kennung>.pai-rec.sqlite` (z. B. von einem anderen Rechner), Bilddateien oder ein Video.
  Dieselbe Aufzeichnung wird **nie doppelt** übernommen (gleiche Kennung oder gleiche Prüfkette ⇒ Hinweis, nichts geändert).
  Beschädigte oder fremde Dateien werden mit Begründung abgelehnt.
- **Löschen**: Aufzeichnungsdatei löschen. Die daraus gewonnenen Archivdaten bleiben, bis sie in Bereich 5/6 gelöscht werden. Ist die
  Aufzeichnung noch nicht ausgewertet oder nicht übernommen, warnt das Programm ausdrücklich: Dann gehen ihre Daten verloren.
- **Speicher und Aufbewahrung**: Die Zeile über der Tabelle zeigt Zahl und Größe der Aufzeichnungen und den freien Platz.
  „Ausgewertete Aufzeichnungen löschen nach … Tagen“ ist standardmäßig leer (**nie löschen**). Mit einer Frist schlägt das Programm
  nur Aufzeichnungen zum Löschen vor, deren Auswertung vollständig ins Archiv übernommen wurde und mindestens so viele Tage
  zurückliegt. Nie vorgeschlagen werden laufende, eingereihte, unterbrochene, fehlgeschlagene, gesperrte („Quelle nicht
  freigegeben“) oder nicht ausgewertete Aufzeichnungen. „Speicher freigeben …“ zeigt Anzahl und Größe und löscht erst nach Ihrer
  Bestätigung; automatisch wird nie gelöscht. Hände, Spieler und Berichte bleiben im Archiv, eine Neuauswertung ist danach aber nicht
  mehr möglich. Aufzeichnungen gehören nicht zur Archivsicherung: Wer sie behalten will, kopiert vorher den Ordner `aufzeichnungen\`.
- Beim Start entfernt das Programm Nebendateien (`-wal`, `-shm`) abgewiesener Importe ohne zugehörige Aufzeichnung.

## 5. Offline-Auswertung (Bereich 3)

Die Auswertung läuft im Hintergrund in einem eigenen Arbeitsthread, Bild für Bild: Tischlayout erkennen, Textprotokoll lesen, Hände
rekonstruieren, regelprüfen, Spieler zuordnen. Gemessene Dauer auf einem Linux-Testrechner (4 Kerne, 16 GB): PokerTH 0,20 s je Bild
(15 Minuten Aufnahme = 1.809 Bilder in rund 6 Minuten), PokerTrainer 1,08 s je Bild (1.209 Bilder in 22 Minuten, mit paralleler
Last); Werte unter Windows liegen noch nicht vor. Sie lässt sich abbrechen und setzt beim nächsten Start aus dem Zwischenstand fort. Startet eine Aufnahme, wird eine laufende Auswertung angehalten und danach fortgesetzt.
Wird eine Auswertung durch eine Aufnahme, das Programmende oder „Abbrechen“ angehalten, steht dieser Lauf als **„unterbrochen“**
in der Liste, ohne Fehlertext. Er zählt nicht als Fehlversuch und wird später aus dem Zwischenstand fortgesetzt; die Fortsetzung
erscheint als neuer Lauf. Nur echte Fehler heißen „Auswertung fehlgeschlagen“ (höchstens fünf Versuche je Programmstart).
Der Zwischenstand einer Aufzeichnung wird nach der Übernahme gelöscht. Beim Start bleibt nur der Zwischenstand noch auszuwertender
Aufzeichnungen erhalten.

Ergebnisse je Aufzeichnung:
- **vollständig**: Hand vollständig beobachtet und regelgeprüft (Spieler, Plätze, Button, Blinds, alle Aktionen mit Beträgen, Board,
  Auszahlungen).
- **teilweise** (Teilbeobachtung): verwertbare Aktionen bis zu einer Lücke; geht nur mit ihren tatsächlich beobachteten Gelegenheiten
  in die Statistik ein. Ist der gelesene Ablauf widersprüchlich (z. B. eine Aktion nach abgeschlossener Setzrunde, weil eine
  Straßenzeile fehlt), entsteht keine Teilbeobachtung; es wird nichts ergänzt.
- **verworfen**: mit Gründen (z. B. „Handende (Auszahlung) fehlt“, „Startstack unsicher“, „Teilbeobachtung nicht verwertbar: …“).
- **Kalibrierung erforderlich**: Kein bekanntes Tischlayout erkannt – es werden **keine** Daten übernommen. Dann Bereich 4.
- **Quelle nicht freigegeben**: Die Aufzeichnung zeigt nur nicht freigegebene Umgebungen (oder ist keiner zugeordnet). Keine Bild-
  und keine Texterkennung, keine Daten übernommen. Nach Nachweis und Zuordnung erneut auswertbar.
- **ohne Handübernahme**: Darstellung erkannt, aber ohne sichtbares Textprotokoll (oder ohne Texterkennung). Keine Hände.

Zu jeder Hand speichert die Auswertung, welche Spieler anwesend waren (Name in mindestens zwei Bildern gelesen) und in welcher
Situation Sie selbst waren (Fold preflop / im Pot / unbekannt). Daraus entsteht die **Abdeckung** je Spieler (Abschnitt 7).

## 6. Neues Trainingsprogramm einrichten (Bereich 4)

Ein Trainingsprogramm wird nur durch Daten beschrieben (Layoutprofil + Grammatik), nie durch Programmcode.
1. Eine kurze Aufnahme des neuen Programms machen (ohne automatische Auswertung).
2. „Bilder laden“, „Neues Profil“, dann den Assistenten Schritt für Schritt: Prüfpunkte (unveränderliche Bildstellen), Kartenfelder,
   Kartenvorderseite, Karten lernen, Zahlen (Stacks), Namen, Aktionen/Button, Protokollbereich und **Grammatik** des Textprotokolls
   (JSON-Datei, Beispiel: `src/layouts/pokertrainer-2.1/grammatik.json`), eigener Platz.
3. „Mehrere Bilder prüfen“: Anteil erkannt/unsicher/leer. Unsichere Werte werden nie geraten.
4. „Speichern“ als Trainingsumgebung. Ohne sichtbaren Handverlauf als Text werden keine Hände übernommen.

**Festlegungen** (Bereich 4 beim Speichern oder Bereich 10): „Spieleridentität: feste Namen über Sitzungen“ nur, wenn das Programm
benannte Bots mit gleichbleibenden Namen verwendet. Sie wirkt nur bei freigegebener Umgebung.

**Wichtig (seit 0.2.0):** Ein selbst kalibriertes Profil gilt als „unbekannte Quelle“ und wird nicht ausgewertet (Abschnitt 2a). Die
Kalibrierung ist damit derzeit nur zur Vorbereitung nutzbar. Ob und wie ein kalibriertes Profil des eigenen Programms nachgewiesen
werden kann, ist eine offene Entscheidung des Projekteigentümers.

## 7. Spieler und Profile (Bereiche 6 und 7)

- Ein Spieler gehört immer zu genau einer Trainingsumgebung: „Player 1“ in PokerTH und „Player 1“ in einem anderen Programm sind
  verschiedene Spieler.
- Generische Namen („Player 3“, „Player_1“, „Bot 7“, „Spieler 2“ …) werden nie automatisch über Sitzungen zusammengeführt.
  Vorschläge erscheinen in Bereich 6 und werden erst nach Ihrer Bestätigung übernommen. Generische Namen lassen sich nur mit einer
  Begründung (Nachweis, mindestens 10 Zeichen) zusammenführen, der eigene Spieler nie mit einem Gegner. Ketten und Kreise sind
  ausgeschlossen. Jede Zusammenführung lässt sich aufheben.
- Profile zeigen je Kennzahl (VPIP, PFR, 3-Bet, Aggression, Fold to C-Bet, WTSD …) **Anzahl, Gelegenheiten, Quote, 95-%-Intervall und
  eine Beurteilung**, getrennt nach Quelle (vollständige Hände / Teilbeobachtungen). Alle Werte sind Schätzungen (`method: model`).
- **Abdeckung**: Anteil der Hände, in denen der Spieler anwesend war und die auch übernommen wurden. **Selektiv fehlend** heißt: Es
  fehlen nicht zufällige Hände. Beim PokerTrainer gehen vor allem Hände nach Ihrem eigenen Fold mit langem Rest verloren, und gerade
  in ihnen spielen Gegner häufiger mit. Das Programm prüft das je Spieler (Fisher-Test bzw. mehr als 10 Prozentpunkte Unterschied
  zwischen den Situationen).
- **Beurteilung**: „belastbar“ nur bei einer Abdeckung von mindestens 90 %, ohne selektives Fehlen, mit mindestens 5 Treffern und
  5 Nicht-Treffern und ausreichender Genauigkeit. Sonst „unsicher“ (mit Grund) oder „schwache Tendenz“. Zählungen von Entscheidungen
  innerhalb einer Hand sind nicht unabhängig und heißen „beschreibend“. Für VPIP und PFR zeigen **Schranken**, wie hoch oder niedrig
  der Wert höchstens sein könnte, wenn alle fehlenden Hände Treffer bzw. Nicht-Treffer wären.
- Eine Stilkategorie und Verhaltensmuster erscheinen nur bei ausreichender, nicht selektiver Abdeckung; Muster werden für
  Mehrfachprüfung korrigiert (Bonferroni). Archive aus 0.1.x haben keine Anwesenheitsangaben: Abdeckung „unbekannt“, keine
  Stilkategorie.
- Ein Bruch im Verhalten genau an einer Sitzungsgrenze wird als **möglicher Identitätswechsel** gekennzeichnet (anderer
  Computerspieler unter demselben Namen), ein Bruch innerhalb einer Sitzung als Verhaltensänderung.

## 8. Trainingsanalyse (Bereich 8)

Für jede abgeschlossene Sitzung mit eigenem Platz entsteht automatisch ein rückblickender Bericht: je Entscheidung nur die
Informationen, die zu diesem Zeitpunkt sichtbar waren, getrennt in beobachtetes Ergebnis, mathematische Bewertung (Equity gegen
Bereiche, `method: monte-carlo` oder `exact`), hypothetische Alternative und Unsicherheit. Die Berichte enthalten **keine
Optimalitätsaussagen** und sind kein Solver-Ergebnis.

Seit 0.2.0 (Korrektur H2) zählt nur der **gewinnbare Pot**: Bei einem All-in für weniger als den Einsatz des Gegners wird der Teil,
den Sie nicht gewinnen können, getrennt ausgewiesen. Bei Seitentöpfen hat jeder Topf seine eigene Gegnerzahl und Equity; einen
einzelnen Break-even gibt es dann nicht. Ein Call/Fold-Vergleich entfällt, solange Gegner nach Ihnen noch handeln können oder Sie nur
gegen Blinds stehen. Die Equity gegen zufällige Hände ist keine Handlungsempfehlung und meist eine Obergrenze. Berichte weisen
außerdem aus, ob die bewerteten Hände für die Sitzung repräsentativ sind (Abdeckung). Berichte sind abgeleitete Daten: Nach einer Programmaktualisierung mit
geänderter Berichtsfassung werden vorhandene Berichte beim Start automatisch neu erstellt (Hände und Beobachtungen bleiben unverändert).

## 9. Export (Bereich 9)

„Excel-Datei erstellen …“: Arbeitsmappe mit neun Blättern in fester Reihenfolge (Trainingssitzungen, Spielerübersicht, Individuelle
Spielerstatistiken, Handhistorien, Beobachtete Spielhandlungen, Verhaltensmuster, Veränderungen im Zeitverlauf, Retrospektive
Trainingsberichte, Datenqualität und Abdeckung). „CSV-Dateien erstellen …“: dieselben Inhalte als neun CSV-Dateien (UTF-8, Semikolon).
Exportiert werden nur freigegebene Umgebungen. Hat ein Blatt mehr als 1.048.575 Datenzeilen, wird es auf mehrere Blätter aufgeteilt
(„Handhistorien (2)“ …). Zellen über 32.767 Zeichen werden gekürzt und mit „[gekürzt]“ markiert. Das Programm meldet beides nach
dem Export. Ist die Zieldatei in Excel geöffnet, erscheint eine Meldung; es bleiben keine Reste zurück.

## 10. Datensicherung (Bereich 10)

- **Sicherung erstellen**: geprüfte Kopie des Archivs nach `Sicherungen\Sicherung_Handarchiv_<Datum>_<Inhalt>.sqlite` (wird nie
  überschrieben; zwei Sicherungen gleicher Bezeichnung in derselben Sekunde erhalten `_2`, `_3` …). Aufzeichnungen sichern Sie bei Bedarf zusätzlich durch Kopieren des Ordners `aufzeichnungen\`.
- **Aus Sicherung wiederherstellen**: nur ohne laufende Aufnahme/Auswertung; der aktuelle Stand wird vorher automatisch als
  `…_vor-Wiederherstellung.sqlite` gesichert. Sicherungen aus 0.1.x werden angenommen und beim Wiederherstellen mit eigener
  Sicherung umgestellt. Vorübergehend gesperrte Dateien (Virenscanner, Indexdienst) werden mehrfach versucht; bleibt eine Datei
  gesperrt, bleibt das Archiv unverändert.
- **Archiv prüfen**: Integrität der Datenbank und Bezüge.
- **Kontrolliertes Löschen**: Daten einer Aufzeichnung (Bereich 5) oder eines Spielers (Bereich 6) – Statistiken werden danach
  vollständig neu berechnet. Das Änderungsprotokoll zeigt jede Löschung.

## 11. Prüfsumme kontrollieren (PowerShell)

```powershell
Get-FileHash .\Poker-Handarchiv-0.2.0-rc.4-win32-x64.zip -Algorithm SHA256
```

Der Wert muss mit der Zeile in `SHA256SUMS.txt` übereinstimmen.

## 12. Häufige Meldungen

| Meldung | Bedeutung / Abhilfe |
|---|---|
| „Kalibrierung erforderlich“ | Tischdarstellung unbekannt (andere Fenstergröße, anderes Design, anderes Programm). Gleiche Fenstergröße wie beim Kalibrieren verwenden oder Bereich 4 |
| „Handende (Auszahlung) fehlt“ | Hand endete außerhalb des sichtbaren Verlaufs; nur Teilbeobachtung |
| „Startstack … unsicher“ | Stack nicht in zwei Bildern übereinstimmend lesbar; Hand nicht vollständig übernommen |
| „Während einer Aufnahme gesperrt“ | Aufnahme beenden, dann erneut versuchen |
| „Gleiche Aufzeichnung bereits im Archiv“ | Doppelimport verhindert; nichts geändert |
| „Quelle nicht freigegeben“ | Keine freigegebene Umgebung zugeordnet: Nachweis anlegen (Abschnitt 2a), Aufzeichnung zuordnen (Bereich 2) |
| „Die gewählte Programmdatei gehört nicht zu diesem Profil (Prüfsumme unbekannt)“ | Falsche Datei oder andere Programmversion; kein Nachweis angelegt |
| „Für diese Umgebung ist kein Nachweis möglich: fremdes Programm …“ | Nach den Projektregeln nicht zulässig (z. B. PokerTH); Daten bleiben gesperrt |
| „unterbrochen“ (Bereich 3) | Auswertung angehalten (Aufnahme, Programmende, Abbruch); wird fortgesetzt, kein Fehler |
| „ohne Handübernahme“ | Kein sichtbares Textprotokoll; das Programm wird nicht unterstützt |
| „Die Datei … ist in einem anderen Programm geöffnet (z. B. Excel) oder gesperrt“ | Zieldatei dort schließen oder einen anderen Namen wählen; es bleiben keine Reste |
| „… von einem anderen Programm gesperrt“ (Sicherung, Wiederherstellung) | Virenscanner, Sicherungsprogramm oder Cloud-Synchronisation hält die Datei; später erneut versuchen, das Archiv bleibt unverändert |
