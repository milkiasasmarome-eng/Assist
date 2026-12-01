# Hinweise für KI-Assistenten und Mitwirkende

Adaptive Poker Intelligence (PAI) ist ein Analyse- und Forschungssystem für No-Limit Hold'em in eigenen Trainings- und Forschungsumgebungen (zuerst der PokerTrainer, außerdem synthetische Simulationen).

## Grundsätze (nicht verhandelbar)

1. **Keine Hilfe für fremde Pokerplattformen.** Keine Overlays, keine Live-Bildschirmauslesung fremder Clients, keine Echtzeit-Empfehlungen für Hände außerhalb der eigenen Trainingsumgebung, keine Daten echter Mitspieler ohne Berechtigung.
2. **Spielzustand nur über direkte Schnittstellen.** Der Coach (Modul H) erhält den Zustand vom Trainer selbst (Ereignis-Schnittstelle), nicht per Bilderkennung. Modul B (Computer Vision Research) arbeitet nur offline auf aufgezeichneten Bildern der eigenen Oberfläche oder synthetischer Renderings und wird nicht an den Coach gekoppelt.
3. **Keine verdeckten Informationen.** Gegnergedächtnis und Analyse verwenden nur öffentliche Informationen und aufgedeckte Karten. Das Feld `oracle` synthetischer Hände (alle Karten) ist ausschließlich für Referenztests; `memory/ingest` entfernt es, ein Test prüft das.
4. **Ehrliche Kennzeichnung.** Jedes Ergebnis trägt `method: "exact" | "monte-carlo" | "model"`. Vereinfachte Modelle heißen nie „GTO“ oder „Solver-Ergebnis“.
5. **Rohdaten sind unveränderlich.** Beobachtungen werden angehängt, nie überschrieben. Statistiken, Profile und Hypothesen sind abgeleitet und jederzeit neu berechenbar.
6. **Datenformate nur mit Migration ändern** (`src/memory/migrate.js`), vorher Sicherung.
7. **Oberfläche und Doku auf Deutsch**, Poker-Fachbegriffe englisch.

## Betriebsarten (Auftrag 5.0)

A: trainerunabhängige Offline-Analyse **abgeschlossener** Aufzeichnungen und Handverläufe; B: Echtzeittraining ausschließlich über die
Schnittstelle des eigenen Trainers. Einzelheiten und Schutzbedingungen: `docs/BETRIEBSARTEN.md`. Die Grundsätze oben bleiben unverändert.

## Technik

- Reines JavaScript (ES-Module, JSDoc), keine Laufzeitabhängigkeiten, läuft in Node 22 und im Browser.
- Chips sind ganze Zahlen (kleinste Einheit), keine Gleitkommabeträge.
- Zufall nur über `src/core/rng.js` (seedbar, reproduzierbar).

## Arbeitsweise

```bash
npm test                 # Unit- und Integrationstests (node:test)
npm run test:reference   # Abgleich mit unabhängigen Python-Referenzen (eval7, treys, phevaluator, scipy)
npm run test:long        # Langläufer: 7-Karten-Vollenumeration, große Simulationen, Datenbank-Last
```

- Neue Fehler: reproduzierbaren Test ergänzen und im Lernprotokoll (`docs/LERNPROTOKOLL.md`) festhalten.
- Nicht ausgeführte Tests gelten als nicht geprüft.
