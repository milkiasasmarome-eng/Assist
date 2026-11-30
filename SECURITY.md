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

Laufzeit: Electron und tesseract.js (Texterkennung) mit den gebündelten Bestandteilen laut `docs/LIZENZEN.md`. Testabhängigkeiten:
`fake-indexeddb`, `playwright-core`, `axe-core` (npm), `eval7`, `phevaluator`, `treys`, `scipy`, `numpy` (pip, nur Referenzabgleich).

## Desktop-Anwendung ab 0.6.0 (Prüfbefunde S1–S14)

- **Trainer getrennt:** eigener Ursprung `trainer://local/`, eigene Sitzung, Inhaltssicherheit (`connect-src 'none'`,
  `frame-ancestors 'none'`), kein Netz, keine Berechtigungen, keine neuen Fenster, keine eingebetteten Seiten, WebRTC ohne direkte
  UDP-Verbindungen. Er erreicht weder Speicher noch Datenbank noch Betriebsart von PAI (`tests/desktop/security.mjs`, 17 Prüfungen mit
  einem feindlichen Test-Trainer).
- **Herkunft statt Konstante:** Ereignisse gelten nur, wenn sie aus dem autorisierten Trainerfenster (Hauptrahmen, genaue Adresse) über
  den Hauptprozess kommen; Größe, Rate, Grundform, Kennungen und Betriebsart werden dort geprüft, im Coach zusätzlich Form und Rate.
- **Betriebsart im Hauptprozess**, geschlossenes Fehlerverhalten (unklarer Aufnahmezustand ⇒ B gesperrt), Einzelinstanz-Sperre je
  Nutzerdatenordner, Inhaltssicherheit und `X-Frame-Options: DENY` für alle PAI-Seiten, Bildschirmfreigabe nur für den Hauptrahmen der
  Offline-Seite bei angemeldeter Aufnahme in Betriebsart A.
- **Grenzen:** IPC-Werte (Einstellungen 4 MiB, Protokolleintrag 64 KiB, Profil 2 MiB), Sicherung gesamt 400 MiB, Schreibabschnitt 120 s,
  PokerTH-Datei 64 MiB und Zeilengrenzen, Lesen in eigenem Thread mit Speicher- (768 MiB) und Zeitgrenze (60 s); liegengebliebene
  temporäre Kopien werden beim Start entfernt.
- **Architekturprüfung** (`tools/deps.js`) über `src/`, `app/` und `desktop/`: Kern importiert keinen Traineradapter, Oberfläche nur
  über `src/data/adapters/registry.js`, Betriebsart-A-Seite ohne Coach/Strategie, Betriebsart-B-Seite ohne Bildverarbeitung.
- **Nicht signiert:** Das Paket ist nicht code-signiert; Windows warnt beim ersten Start (siehe `ANLEITUNG_DESKTOP.md`).

## Meldung von Problemen

Bitte als Issue im Repository melden.

## PAI-App und Schnittstelle (0.2.0; im Browser weiterhin so – nur Test- und Entwicklungsbetrieb)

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
