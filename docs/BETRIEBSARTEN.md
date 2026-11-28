# Betriebsarten, Datenquellen und Nutzungsgrenzen (Modul 11)

Stand 28.11.2026, Auftrag 5.0. Änderungen an diesem Dokument erfordern eine eigene Architektur-, Sicherheits- und Abnahmeprüfung.

## Übersicht

| | A – Trainerunabhängige Offline-Analyse | B – Kontrolliertes Echtzeittraining |
|---|---|---|
| Zweck | Nachträgliche Auswertung **abgeschlossener** Aufzeichnungen und Handverläufe | Unmittelbare Trainingsempfehlungen |
| Zulässige Quellen | vom Nutzer importierte Handhistorien (Datei/Verzeichnis), abgeschlossene Bildaufzeichnungen autorisierter Trainer, eigene Simulationen | ausschließlich die Ereignis-Schnittstelle `pai-events-v1` des eigenen PokerTrainers (nur Wissen des Spielers, kein `oracle`) |
| Trainerbindung | keine; Layoutprofil je Trainer | eigener PokerTrainer (technisch abgegrenzt) |
| Empfehlungen | nur nach Abschluss der Aufzeichnung bzw. der Hand, nie während einer laufenden externen Aufnahme | ja, je Entscheidung, mit Veraltung |
| Verantwortliche Module | 06, 07, 08, 04, 05, 01, 02, 03, 10 | 07 (Ereignisprüfung), 01, 02, 03, 04, 05, 10 |
| Status | Import historischer Hände: implementiert; Bilderkennung: nur eigene Oberfläche, offline (Modul B 0.4.0); Bildschirmaufnahme: **nicht implementiert** | implementiert (Browser-App 0.4.0); in der Desktop-Hülle **noch nicht angebunden** |

## Schutzbedingungen (gelten unabhängig von der Konfiguration)

1. Keine Echtzeitempfehlungen für beliebige externe Poker-Clients, keine Echtgeldspiele, keine automatischen Spieleingaben, keine Umgehung von Schutzmaßnahmen. Die Anwendung zeigt nur an, sie handelt nie.
2. Betriebsart B nimmt Spielzustände **nur** über die Ereignis-Schnittstelle des eigenen Trainers entgegen, **nie** aus Bildschirmbildern. Modul 06 hat keine Verbindung zur Echtzeitausgabe (Architekturregel, geprüft durch `tools/deps.js`).
3. Während eine Bildschirmaufzeichnung läuft, gibt Modul 06 nur Rohbilder an einen Aufzeichnungsspeicher; Analyse und Strategie lesen Aufzeichnungen erst nach deren Abschluss (Zustand `abgeschlossen` mit Prüfsumme). [OFFEN: technische Umsetzung mit Modul 06]
4. Fehlt oder ist die Betriebsartenkonfiguration beschädigt, gilt „keine Betriebsart aktiv“ (sicherer Zustand), nie automatisch B.
5. Keine verdeckten Informationen: `oracle`, Seeds, interne Gegnertypen, zukünftige Ereignisse werden an der Eingangsschnittstelle verworfen (`memory/ingest`, Test D10).
6. Desktop-Hülle: alle Netzanfragen außer `app://pai/` werden abgewiesen; Berechtigungen (Bildschirm, Kamera, Mikrofon) pauschal verweigert, bis Modul 06 eine sichtbare Freigabe implementiert (Rauchtest T5, `desktop/main.cjs`).
7. Bildschirminhalte werden nie an externe Dienste übertragen; vollständige Aufnahmen werden nur nach ausdrücklicher Aktivierung gespeichert.

## Erforderliche Prüfungen bei Änderungen

Architekturprüfung (Abhängigkeiten, `tools/deps.js`), Sicherheitsprüfung (Prüfbereich D), Negativkontrollen der Schutzbedingungen 2–6, Eintrag in `ANFORDERUNGSABWEICHUNGEN.md`.
