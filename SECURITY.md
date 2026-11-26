# Sicherheit und Datenschutz

## Zweckbindung

PAI ist für eigene Trainings- und Forschungsumgebungen gebaut. Es enthält keine Bildschirmauslesung, keine Overlays und keine Schnittstelle zu fremden Pokerplattformen; Modul B (Computer Vision) ist als reine Offline-Forschung an Bildern der eigenen Oberfläche vorgesehen und wird nicht an Empfehlungen gekoppelt. Siehe [AGENTS.md](AGENTS.md).

## Daten

- Alles bleibt lokal (SQLite-Datei oder IndexedDB im Browser). Keine Server, keine Telemetrie, keine Laufzeit-APIs.
- Spieler werden über Identitätsräume (`quelle/spielerId`) geführt; gleiche Namen aus verschiedenen Quellen werden nicht zusammengelegt.
- Gezielte Löschung (`deletePlayer`) entfernt Profil, Hypothesen und Index und ersetzt den Spieler in den Rohdaten je Hand durch ein zufälliges, nicht verknüpfbares Kennzeichen.
- Synthetische Oracle-Daten (alle Karten) werden beim Speichern entfernt; ein Test stellt sicher, dass Kennzahlen davon unabhängig sind.
- Datenbanken, Sicherungen und nicht freigegebene Hand-Histories gehören nicht ins Repository (`.gitignore`: `*.sqlite`). Die Testdatei `tests/fixtures/pokertrainer-sicherung.json` enthält nur Spielgeld-Hände gegen Computergegner.

## Integrität

- Jede Rohhand trägt eine SHA-256-Prüfsumme über kanonisches JSON; `verify()` erkennt Beschädigung und einfache Manipulation und vergleicht Profile mit einer Neuberechnung.
- Grenze: Wer Daten **und** Prüfsumme gezielt neu berechnet, wird nicht erkannt. Dafür wäre eine Signatur mit geheimem Schlüssel nötig (nicht umgesetzt).
- Importe werden vollständig geprüft; ungültige Datensätze werden abgelehnt und protokolliert, nie teilweise übernommen.

## Abhängigkeiten

Keine Laufzeitabhängigkeiten. Testabhängigkeiten: `fake-indexeddb` (npm), `eval7`, `phevaluator`, `treys`, `scipy`, `numpy` (pip, nur Referenzabgleich).

## Meldung von Problemen

Bitte als Issue im Repository melden.
