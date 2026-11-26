# Projektstand

Stand 26.11.2026, Version 0.1.0 (Entwicklungsfassung, **nicht freigegeben** – Freigabe erst nach Abnahmetest und ausdrücklicher Zustimmung des Nutzers).

## Auftrag und Rahmen

- Ursprünglicher Master-Prompt 2.0 („RTA") am 26.11.2026 in diesem Umfang abgelehnt: allgemeine Live-Bildschirmauslesung beliebiger Poker-Clients mit Echtzeit-Empfehlungen ist Real-Time Assistance und wird nicht gebaut.
- Folgeauftrag „Adaptive Poker Intelligence" vom selben Tag: modulare Architektur A–K, Modul B nur als Offline-Forschung, Zustand für den Coach über direkte Schnittstellen. Dieser Auftrag wird umgesetzt.
- Repository: `milkiasasmarome-eng/Assist` (vom Nutzer angelegt; Projektname im Code bleibt `poker-adaptive-intelligence`).

## Entscheidungen (Kurzfassung, Details in ARCHITEKTUR.md Abschnitt 6)

E1 reines JavaScript ohne Laufzeitabhängigkeiten · E2 Rohdaten unveränderlich, Profile abgeleitet · E3 Speicher-Backends Memory/SQLite/IndexedDB · E4 Chips als ganze Zahlen · E5 eine Regel-Engine für Simulator und Import · E6 Coach nur über direkte Schnittstellen · E7 Kurzname PAI · E8 SHA-256-Integrität.

## Erledigt in diesem Durchgang

1. Abnahmekriterien vor der Implementierung (docs/ABNAHMEKRITERIEN.md).
2. Module A, C, D, E, I, J, K implementiert und getestet; Modul G teilweise.
3. Referenzabgleich mit eval7, phevaluator, treys, scipy; Querprüfung der Regeln gegen die PokerTrainer-Engine (3.000 Hände).
4. Lasttest 5.000 Profile / 100.000 Hände.
5. Unabhängige Prüfung durch einen getrennten Prüfagenten; alle Befunde bearbeitet (QUALITAET.md).
7. Gewichtete Qualitätsmatrix ≈ 5,4/10 (fehlende Module), keine Freigabe.
6. Dokumentation je Modul (20 Punkte), Architektur, Datenbankschema, Testprotokoll, Lernprotokoll.

## Entwicklungszyklen

| Zyklus | Inhalt | Ergebnis |
|---|---|---|
| 1 | Bau und Erstprüfung je Modul | 7 Fehler gefunden und behoben (L-01 bis L-06, L-08, L-09) |
| 2 | Langläufer und Nullmodelle | L-07 (Mehrfachtests) gefunden und behoben; G1 ohne Entscheidungsvorteil (L-10) |
| 3 | Unabhängige Prüfung (20 Befunde), Korrekturen mit Regressionstests, Kriterien ergänzt, vollständiger Neulauf aller Tests | alle 20 Befunde bearbeitet; L-11 bis L-18; Schlusslauf: 57 Unit-Tests, 7 Referenzprüfungen, 10 Langläufer bestanden bzw. ausgewertet |

## Offene Punkte

Siehe [SPAETER.md](SPAETER.md). Zwingend vom Nutzer: keine Handlung nötig, außer der späteren Freigabeentscheidung.
