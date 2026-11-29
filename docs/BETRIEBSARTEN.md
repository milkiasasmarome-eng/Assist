# Betriebsarten, Datenquellen und Nutzungsgrenzen (Modul 11)

Stand 28.11.2026, Auftrag 5.0 (Statuszeile nachgeführt; Schutzbedingungen unverändert, `tools/deps.js` in `npm run check`). Änderungen an diesem Dokument erfordern eine eigene Architektur-, Sicherheits- und Abnahmeprüfung.

## Übersicht

| | A – Trainerunabhängige Offline-Analyse | B – Kontrolliertes Echtzeittraining |
|---|---|---|
| Zweck | Nachträgliche Auswertung **abgeschlossener** Aufzeichnungen und Handverläufe | Unmittelbare Trainingsempfehlungen |
| Zulässige Quellen | vom Nutzer importierte Handhistorien (Datei/Verzeichnis), abgeschlossene Bildaufzeichnungen autorisierter Trainer, eigene Simulationen | ausschließlich die Ereignis-Schnittstelle `pai-events-v1` des eigenen PokerTrainers (nur Wissen des Spielers, kein `oracle`) |
| Trainerbindung | keine; Layoutprofil je Trainer | eigener PokerTrainer (technisch abgegrenzt) |
| Empfehlungen | nur nach Abschluss der Aufzeichnung bzw. der Hand, nie während einer laufenden externen Aufnahme | ja, je Entscheidung, mit Veraltung |
| Verantwortliche Module | 06, 07, 08, 04, 05, 01, 02, 03, 10 | 07 (Ereignisprüfung), 01, 02, 03, 04, 05, 10 |
| Status (0.5.0-dev) | Import historischer Hände; Seite `app/offline.html`: sichtbare Aufnahme, Import von Aufzeichnung/Bildern/Video, Layoutprofile mit grafischer Kalibrierung (Karten, Zahlen, Namen, Aktionswörter, Marken), Rekonstruktion mit Zuschauermodus, geprüfte Gedächtnis-Übernahme; synthetisch Ende-zu-Ende 25/25. Textprotokoll des Trainers per OCR (offline, im Paket), Import regulärer Handprotokolle (PokerTH). Unabhängiger Trainer PokerTH (R7): 70 % der Hände vollständig übernommen, 0 Abweichungen; Präzision des Textprotokolls 0,970 (Ziel 0,98) | Browser-App und Desktop-Hülle (eigener Trainer unter `app://pai/trainer/`, AW-4): implementiert, nur bei eingeschalteter Betriebsart B |

## Schutzbedingungen (gelten unabhängig von der Konfiguration)

1. Keine Echtzeitempfehlungen für beliebige externe Poker-Clients, keine Echtgeldspiele, keine automatischen Spieleingaben, keine Umgehung von Schutzmaßnahmen. Die Anwendung zeigt nur an, sie handelt nie.
2. Betriebsart B nimmt Spielzustände **nur** über die Ereignis-Schnittstelle des eigenen Trainers entgegen, **nie** aus Bildschirmbildern. Modul 06 hat keine Verbindung zur Echtzeitausgabe: verbotene Kanten 06↔G/H in `tools/deps.js` (CI, Test V5-M4 mit Gegenprobe).
3. Während eine Bildschirmaufzeichnung läuft, gibt Modul 06 nur Rohbilder an den Aufzeichnungsspeicher; ausgewertet wird erst nach Abschluss (Zustand `abgeschlossen` + SHA-256, `assertOfflineAnalysis`). Die Aufnahme setzt einen Herzschlag; der Coach verarbeitet solange keine Ereignisse (`assertLiveRecommendation`, E2E-Gegenprobe). `src/capture/recorder.js` importiert keine Erkennungs-, Strategie- oder Coach-Module.
4. Fehlt oder ist die Betriebsartenkonfiguration beschädigt, gilt „keine Betriebsart aktiv“ (sicherer Zustand), nie automatisch B (`src/modes/modes.js`, Test V5-M1). Es ist immer höchstens eine Betriebsart aktiv (gemeinsamer Schlüssel `pai-modes`).
5. Keine verdeckten Informationen: `oracle`, Seeds, interne Gegnertypen, zukünftige Ereignisse werden an der Eingangsschnittstelle verworfen (`memory/ingest`, Test D10).
6. Desktop-Hülle: alle Netzanfragen außer `app://pai/` (und lokalen blob:/data:-Inhalten) werden abgewiesen; Kamera/Mikrofon verweigert; Bildschirmfreigabe ausschließlich für `app/offline.html` nach Quellwahl in einem sichtbaren Dialog (Rauchtest T5, T11).
7. Bildschirminhalte werden nie an externe Dienste übertragen; vollständige Aufnahmen werden nur nach ausdrücklicher Aktivierung gespeichert.

## Erforderliche Prüfungen bei Änderungen

Architekturprüfung (Abhängigkeiten, `tools/deps.js`), Sicherheitsprüfung (Prüfbereich D), Negativkontrollen der Schutzbedingungen 2–6, Eintrag in `ANFORDERUNGSABWEICHUNGEN.md`.
