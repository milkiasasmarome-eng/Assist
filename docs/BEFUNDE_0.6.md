# Befundliste 0.6.0 (Ausgang: unabhängige Bestandsklärung 0.5.1-dev)

Ausgangsstand 0f87a70 (Paket 1be60a8), gesichert als `Sicherung_PAI_2026-11-29_Bestand-0.5.1`
(`docs/sicherungen/`, Prüfung: 1599/1599 Dateien, 454/454 test6-Blöcke). Status: **offen** · **behoben** (mit Test) ·
**nicht anwendbar** (mit Begründung) · **teilweise**. Jede Zeile nennt den Nachweis; ohne Nachweis gilt ein Befund als offen.

## Sicherheit (S)

| Nr. | Befund (0.5.1) | Status | Nachweis |
|---|---|---|---|
| S1 | Trainer-HTML im selben Ursprung wie PAI: Betriebsarten, Herzschlag, Speicher, Locks, Salz zugänglich | offen | |
| S2 | Quellprüfung der Ereignisse gegen eine Konstante statt gegen die Herkunft | offen | |
| S3 | `acted` und decisionId ungeprüft bzw. unbegrenzt | offen | |
| S4 | keine Ratenbegrenzung der Ereignisse | offen | |
| S5 | Bildschirmfreigabe nur über Frame-URL; Einbettung per iframe möglich | offen | |
| S6 | Demo umgeht die Betriebsartenprüfung | offen | |
| S7 | Aufnahme-Herzschlag schlägt offen fehl | offen | |
| S8 | Namensraum `pokertrainer` fest im Coach | offen | |
| S9 | IPC: setMeta/appendLog/putProfiles ohne Grenze, Sicherung gesamt unbegrenzt, kein Schreibabschnitt-Timeout | offen | |
| S10 | PokerTH-Datei synchron im Hauptprozess gelesen | offen | |
| S11 | keine CSP auf der Trainerseite | offen | |
| S12 | keine Einzelinstanz-Sperre | offen | |
| S13 | Architekturprüfung nur über `src/` | offen | |
| S14 | Web-Fassung: Trainer und PAI im selben Ursprung | offen | |

## Blocker (B)

| Nr. | Befund | Status | Nachweis |
|---|---|---|---|
| B1 | Windows-FAT nicht durchgeführt | offen (nur Nutzer) | |
| B2 | Lizenzhinweise der gebündelten tesseract-Dateien fehlen im Paket | offen | |
| B3 | Messwerkzeug liest anders als das Produkt | offen | |
| B4 | Aufzeichnung über ≈ 650 Bilder nicht speicherbar, Fehler verschluckt | offen | |
| B5 | Trainer-Ursprung (S1, S2, S7) | offen | |
| B6 | Dubletten über Quellen, fehlende Ich-Kennung | offen | |

## Daten, Ressourcen, Architektur, Doku (D, R, A, Q)

| Nr. | Befund | Status | Nachweis |
|---|---|---|---|
| D1 | `validateHand` nimmt unentscheidbare Seitentopf-Verteilung an (`hand.js:190`) | offen | |
| D2 | Spielerschlüssel durch Ersetzen/Kürzen kollisionsanfällig (`pokerth-log.js:64`) | offen | |
| D3 | Zeit: relative Aufnahmezeit bzw. Index als `ts` | offen | |
| D4 | keine Kennzeichnung beobachtet/abgeleitet/unbekannt je Feld | offen | |
| D5 | Sicherung vor Migration in der Browser-Oberfläche nur als Download | offen | |
| R1 | Offline-Import ohne Größenprüfung, doppelte Kopie | offen | |
| R2 | JSONL 512 MiB über der String-Grenze; gzip-Entpackgröße unbegrenzt | offen | |
| R3 | Sicherungs-Importe ohne Größengrenze | offen | |
| R4 | PokerTH-Grenze nicht im Handler; Temp-Datei bleibt nach Absturz | offen | |
| A1 | Bilderkennung baut PokerTH-Tabellenzeilen nach (`textlog.js:166-183`) | offen | |
| A2 | Trainerspezifische Vorgaben im Kern (Grammatik, Namensraum, Kartencode) | offen | |
| A3 | Coach importiert den PokerTrainer-Adapter statisch | offen | |
| Q1 | QUALITAET.md mit veralteten Werten (Spitzen-RSS 5,1 GB) | offen | |
| Q2 | Qualitätsnoten ohne Pflichtkriterien, Sicherheitsbefunde nicht eingepreist | offen | |
| L1 | LIZENZEN.md: falsche Aussage zu npm-Laufzeit, veraltete Version, fehlende Versionen | offen | |
