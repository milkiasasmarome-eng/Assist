# Sicherheit und Datenschutz

## Zweckbindung

PAI ist für eigene Trainings- und Forschungsumgebungen gebaut. Es enthält keine Bildschirmauslesung, keine Overlays und keine Schnittstelle zu fremden Pokerplattformen; Modul B (Computer Vision) ist als reine Offline-Forschung an Bildern der eigenen Oberfläche vorgesehen und wird nicht an Empfehlungen gekoppelt. Siehe [AGENTS.md](AGENTS.md).

## Daten

- Alles bleibt lokal (SQLite-Datei oder IndexedDB im Browser). Keine Server, keine Telemetrie, keine Laufzeit-APIs.
- Spieler werden über Identitätsräume (`quelle/spielerId`) geführt; gleiche Namen aus verschiedenen Quellen werden nicht zusammengelegt.
- Gezielte Löschung (`deletePlayer`) entfernt Profil, Hypothesen und Index. Modus `pseudonymize` ersetzt den Spieler je Hand durch ein zufälliges Kennzeichen; über Platz, Stack-Verlauf und Zeit sind diese Hände wieder verknüpfbar (Pseudonymisierung, keine Anonymisierung). Modus `remove-hands` löscht alle Hände mit dem Spieler. Danach wird die SQLite-Datei physisch verdichtet (`secure_delete`, `VACUUM`). Ältere Sicherungsdateien und Browser-Speicher (IndexedDB) werden davon nicht erfasst.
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

## PAI-App und Schnittstelle (0.2.0)

- Die App läuft ohne Server; Daten liegen im Browserprofil (IndexedDB `pai-memory`, Einstellungen `pai-settings`).
- Die Ereignis-Schnittstelle `pai-events-v1` nutzt `BroadcastChannel` derselben Herkunft. Auf GitHub Pages teilen sich alle
  Repositorys unter `milkiasasmarome-eng.github.io` eine Herkunft: Jede Seite dieser Herkunft könnte Ereignisse senden.
  PAI prüft jedes Ereignis (Positivliste aller Felder, Werte, Karten, Nachspielen mit der eigenen Regel-Engine) und
  übernimmt nur regelkonforme Hände; eine erfundene, regelkonforme Hand kann so trotzdem ins Gedächtnis gelangen.
  Deshalb dort keine fremden Inhalte veröffentlichen. Hände über die Schnittstelle sind in der Herkunft als
  `pokertrainer-bridge` gekennzeichnet.
- Die Schnittstelle ist einseitig: PAI sendet nichts an den Trainer. Ereignisse enthalten nur Wissen des Spielers.
- Sicherungen (`pai-sicherung-*.json`) enthalten Rohdaten; sie sind von `.gitignore` erfasst und dürfen nicht in öffentliche
  Repositorys gelangen.
