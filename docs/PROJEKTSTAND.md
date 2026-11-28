# Projektstand

Stand 28.11.2026, Version 0.4.0 (Entwicklungsfassung `0.4.0-dev` auf Zweig `entwicklung/0.4.0`, **nicht freigegeben**). Gesicherte
Referenzen auf GitHub: `referenz/v0.1.0` (1b0c4da), `referenz/v0.2.0` (8f64825), `referenz/v0.3.0` und `referenz/v0.3.1-kandidat`
(9ba0f89); `main` enthält 0.1.0.

## Auftrag und Rahmen

- Master-Prompt 2.0 („RTA“) in diesem Umfang abgelehnt: keine allgemeine Live-Bildschirmauslesung fremder Clients, keine
  Echtzeit-Empfehlungen für fremde Plattformen. Umgesetzt wird „Adaptive Poker Intelligence“ (Module A–K) für die eigene
  Trainingsumgebung (AGENTS.md).
- **Entwicklungsauftrag 0.4.0** (28.11.2026): Rückschritt von 0.3.0 aufklären, Strategie auf 0.2.0-Basis neu aufbauen, validierter
  Rückfall ohne ML, neue unabhängige Testgruppe, Nichtunterlegenheit gegenüber 0.2.0, fünf Prüfagenten, Zwischenziel ≥ 9,0.

## Arbeitspakete 0.4.0

| AP | Ergebnis | Beleg |
|---|---|---|
| 1 Sicherung | Referenzzweige 0.1.0–0.3.1, Manifest mit 162 Dateien, Reproduktion 20/20 Hand für Hand | `docs/REFERENZEN_0.4.md`, `tests/results/v04/repro.json` |
| 2 Ursachen | Re-Raise-Modell −53,2 (auch in 0.3.0: Entfernen +31,8), exakte Gleichstände −25,9, zusammen −63,9; Passivität | `docs/STRATEGIE_ANALYSE_0.4.md` |
| 3 Wiederaufbau | Strategie 0.2.0 + Relevanz-Sicht + gezielte Muster, Regel `v2`, `ensemble-v8@0.2`; übrige Komponenten nach Regeln nicht übernommen | `docs/STRATEGIE_WIEDERAUFBAU_0.4.md` |
| 4 Rückfall ohne ML | `pai-040-noml`, tatsächlich verwendet (V4-N1/N2); test5 +49,4 gegen Referenz-Bot | `src/strategy/config.js` |
| 5 ML | Vergleich auf `fresh04`, Prognose vs. Nutzen getrennt, NN ohne Vorteil, Kompatibilitätsprüfung | `docs/ML_BERICHT_0.4.md` |
| 6 Regeln | `ctx` und Rollen auf val04 nicht belegt; `v2` bleibt; Beleglage der Muster | Wiederaufbau, Gedächtnisbericht |
| 7 Gedächtnis | 13/13 Szenarien, Teststärkestudie 350 Läufe (P1–P7) | `docs/GEDAECHTNIS_BERICHT_0.4.md` |
| 8 Modul B | 37/37 auf neuen Splits | `tests/results/vision/REPORT.md` |
| 9 Datenbank | Speicherformat 3, 9 Korrekturen, 33/33 Abbruchversuche, 30.000/100.000 (1 Mio. offen) | `docs/DATENBANK_BERICHT_0.4.md` |
| 10/11 Testgruppe und Abschlusstest | `test5` getrennt erzeugt; präregistriert; H1, H1L, H2 belegt, **H0a nicht bestanden** | `docs/STRATEGIE_VALIDIERUNG_0.4.md`, `docs/STRATEGIE_BERICHT_0.4.md` |
| 12 System C | Spezifikation, Format, exakt prüfbare Fälle, Prototyp | `docs/SYSTEM_C_SPEZIFIKATION.md` |
| 13 PokerTrainer | Integration 15/15 und Kompatibilität 14 + 4 n. a. mit Commit `db0e80f`; CI auf festen Commit | `docs/INTEGRATION_BERICHT_0.4.md` |
| 14 Oberfläche, Doku | Transparenz der verwendeten Konfiguration, Moduldoku A–K mit 10 Pflichtpunkten | `docs/module/` |
| 15 Prüfungen | Prüfberichte A–E, alle bestätigten Befunde mit Regressionstest behoben (V4-A*, B*, C*, D-*, E*) | Lernprotokoll L-58–L-72 |

## Wichtige Entscheidungen

- Strategie nach vorab festgelegten Übernahmeregeln (dev03 → val04); Regel 3 (ML-Modell) mit ausdrücklich gekennzeichneter Auslegung
  (primäres Prognosemaß Log Loss); Abweichung von `promote` und der Praxisschwelle des Moduls F dokumentiert.
- Testplan auf 100 Tische für H1 erhöht (gemessene Streuung, Prüfbericht A); H1L über Besetzungen als Pflichtbedingung.
- Abschlusstest in einem eingefrorenen Arbeitsbaum in Tischblöcken; Prüfungen vor dem Start abgeschlossen (L-54).

## Offene Punkte

Siehe [SPAETER.md](SPAETER.md): Fehler der Stichprobenziehung (H0a), Fold-Überschätzung in der Engine, Musterende, 1 Mio. Hände mit
Format 3, Hör- und Screenreader-Test, Release und Pages.

## Zwingend vom Nutzer

1. Abnahmetest nach [ABNAHMETEST.md](ABNAHMETEST.md) (Hör- und Screenreader-Test, Kontrast, N2–N10 im eigenen Browser) und
   Freigabeentscheidung. Empfehlung: **keine Freigabe von 0.4.0**, solange H0a nicht bestanden ist; nach Korrektur neuer Abschlusstest
   auf einer neuen, unberührten Gruppe.
2. Nach einer Freigabe: PokerTrainer-Pull-Request #1 (Zweig `pai-schnittstelle-2.1`; Portierung auf 2.3.0 siehe Integrationsbericht)
   übernehmen; Tag setzen; Settings → Pages → Source „GitHub Actions“.

---

## Nachtrag 28.11.2026 – Auftrag 5.0 (Arbeit an 0.5.0, nicht freigegeben)

**Rahmen:** Auftrag 5.0 übernommen mit zwei Betriebsarten ([BETRIEBSARTEN.md](BETRIEBSARTEN.md)): A Offline-Analyse abgeschlossener
Aufzeichnungen und Handverläufe (trainerunabhängig), B Echtzeit nur über die Schnittstelle des eigenen Trainers. Live-Auslesung fremder
Clients mit Empfehlungen (Aufträge 2.0/4.0) bleibt abgelehnt ([ANFORDERUNGSABWEICHUNGEN.md](ANFORDERUNGSABWEICHUNGEN.md), AW-1).
Modulzuordnung 01–12 ↔ A–K: [MODULARCHITEKTUR.md](MODULARCHITEKTUR.md). Pages-Workflow entfernt (keine Veröffentlichung).

**Erledigt (aus ausgeführten Tests):**
- H0a reproduziert (test5 nur gelesen/nachgerechnet, Tisch 79, Hand 26): in der Grenzvariante `lo` drei Gegner nur mit Ass-Händen bei
  zwei verbleibenden Assen – gemeinsam unmöglich. Korrektur: SIR-Rückfall, minimale gemeldete Lockerung, `SamplingError` (L-73).
  V5-S1–S7 bestanden; Tisch 70 Hand für Hand identisch, Tisch 79 erste Abweichung genau Hand 26 (0 statt 2 ungültige Entscheidungen);
  Referenzdaten bitgleich (948); `npm run check` 297 bestanden, 1 übersprungen (scikit-learn fehlt), 0 fehlgeschlagen.
- Windows-Desktop-Hülle (Electron 45.2.3, `desktop/main.cjs`, `npm run build:windows`): portabler Ordner mit
  `Poker-Trainingsanalyse.exe` und ZIP gebaut (lokal `dist/desktop/`, nicht im Repository). Offline-Sperre, Sandbox, Daten im
  Nutzerprofil. Rauchtest am Linux-Build desselben Codes 11/11 (`npm run test:desktop`). **Auf Windows nicht gestartet.**
- Erste externe Recherche (Electron, PokerKit, PHH-Datensatz, Bildschirmaufnahme, Tesseract.js) – Tabelle in MODULARCHITEKTUR.md.

**Sicherung:** Referenzzweige `referenz/v0.1.0` … `referenz/v0.3.1-kandidat` und `entwicklung/0.4.0` @ 37ef67a unverändert auf GitHub;
zusätzlich Git-Bündel aller Zweige `Sicherung_Assist_2026-11-28_alle-Zweige.bundle` (nur im Sitzungs-Container, flüchtig).
Wiederherstellung: `git checkout 37ef67a` bzw. `git clone <bündel>`.

**Nächster konkreter Schritt:** Fold-Überschätzung (ML-Bericht 0.4.0 §12) auf `dev03`/`val04` diagnostizieren; danach Modul 06
(sichtbare Aufnahme in Datei, Analyse erst nach Abschluss) und Anbindung von Betriebsart B in der Desktop-Hülle.

**Zwingend vom Nutzer:**
1. Windows-Test der ZIP (FAT W1–W6 in [FAT_0.5.md](FAT_0.5.md)).
2. Zweiter, unabhängiger autorisierter Trainer oder eigene Aufzeichnungen davon für Modul 06 (sonst bleibt Kompatibilität offen).
3. Angabe, ob PokerTrainer 2.3.0 die Schnittstelle `pai-bridge` enthält (sonst Portierung von PR #1 nötig).
