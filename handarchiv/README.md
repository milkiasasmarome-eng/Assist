# Poker-Handarchiv

Programmunabhängiges Poker-Handarchiv mit rückblickender Trainingsanalyse für **autorisierte Poker-Trainingssitzungen** (eigene
Trainingsprogramme, Bot-Simulationen, kein Echtgeld). Portable Windows-Anwendung (Electron), vollständig lokal, ohne Netz und ohne
Konto. Version und Kennung: `src/core/version.js` (`de.pai.handarchiv`).

Ablauf: **Aufnehmen** (Bildschirm, Fenster oder Bereich – während der Aufnahme nur lokale Bildspeicherung) → **nach dem Ende
automatisch offline auswerten** (Layout, Karten, Stacks, sichtbarer Handverlauf; Rekonstruktion, Regelprüfung, Teilbeobachtungen) →
**Archiv** (SQLite, Sicherung/Wiederherstellung) → **Spielerprofile** mit Stichprobe, Gelegenheiten, Abdeckung und Unsicherheit →
**Trainingsberichte** nur mit Wissen zum Entscheidungszeitpunkt → **Export** (Excel mit neun Blättern, CSV).

Nicht enthalten: Echtzeit-Coach, Live-Empfehlungen, gegnerbezogene Hinweise während des Spiels, Spielsteuerung, Auslesen von
Arbeitsspeicher oder Netzverkehr fremder Programme, Clients fremder Pokerplattformen. Grundsätze: `../AGENTS.md`.

## Dokumentation

| Datei | Inhalt |
|---|---|
| `docs/BEDIENUNGSANLEITUNG.md` | Bedienung (Deutsch), Datenordner, Sicherung, häufige Meldungen |
| `docs/BUILD-ANLEITUNG.md` | Windows-Build mit PowerShell, Prüfsummen, Reproduzierbarkeit |
| `docs/ARCHITEKTUR.md` | Module 01–11, Prozesse, Datenformate und Schnittstellen |
| `docs/KOMPATIBILITAET.md` | unterstützte Trainingsprogramme, Einrichtung, Grenzen |
| `docs/ABNAHMEKRITERIEN.md` | vorab festgelegte Kriterien K1–K15 und Abnahmefälle 1–16 |
| `docs/TESTERGEBNISSE.md` | Messergebnisse der Bewertungsaufnahmen und aller Prüfungen |
| `docs/FAT.md` | Abnahmetest (Status, Prüffälle mit Ergebnis) |
| `docs/ABSCHLUSSBERICHT.md` | Funktionsumfang, Grenzen, Ressourcen, Sicherungen, offene Punkte |
| `docs/LERNPROTOKOLL.md` | Fehler, Ursachen, Korrekturen, Arbeitsregeln |
| `docs/UEBERNAHME.md`, `HERKUNFT.json` | Ausgangscommit, übernommene/angepasste/entfernte Komponenten |
| `docs/LIZENZEN.md` | Lizenzübersicht |

## Entwicklung

```bash
npm ci
```

```bash
npm run check
```

```bash
npm run auswerten -- <aufzeichnungsordner> <aufzeichnungs-id> [--profil <ordner>] [--ausgabe <datei.json>]
```

`npm run check` = Architekturprüfung (`tools/deps.mjs`), Herkunftsprüfung (`tools/herkunft.mjs --pruefen`) und alle Unit-Tests.
Reines JavaScript (ES-Module, JSDoc), Laufzeitabhängigkeit nur `tesseract.js` (Texterkennung, offline). Trainer sind ausschließlich
Daten (`src/layouts/<ordner>/profil.json`, `grammatik.json`); der Kern enthält keinen Trainernamen.
