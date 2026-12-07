# Build-Anleitung (Windows, PowerShell)

Erzeugt das portable Paket `Poker-Handarchiv-<Version>-win32-x64.zip` mit `Poker-Handarchiv.exe`, `SHA256SUMS.txt` und `BUILD.json`.
Kosten: keine (Electron MIT, @electron/packager BSD-2-Clause, tesseract.js Apache-2.0; keine Codesignierung). Keine
Administratorrechte, keine Änderung der PowerShell-Ausführungsrichtlinie nötig (es werden nur `node`, `npm` und `git` aufgerufen).

## Voraussetzungen

- Windows 10 (ab 1803) oder 11, x64; `tar.exe` ist dort enthalten (wird für das ZIP verwendet).
- Node.js 22 LTS (mit npm) – Installation für den eigenen Benutzer genügt.
- Git for Windows.
- Internetverbindung **nur für den Build** (npm-Pakete und die Electron-Laufzeit 45.2.3, ca. 130 MB); das fertige Programm braucht kein
  Netz.

## Schritte

```powershell
git clone <Repository-URL> Assist
```

```powershell
cd Assist
```

```powershell
git checkout <Build-Commit oder Zweig>
```

```powershell
cd handarchiv
```

```powershell
npm ci
```

```powershell
npm run check
```

```powershell
npm run build:windows
```

`npm ci` installiert genau die in `package-lock.json` festgelegten Laufzeitabhängigkeiten (`tesseract.js` 7.0.0,
`@tesseract.js-data/eng` 1.0.0). `npm run check` führt Architekturprüfung, Herkunftsprüfung und Tests aus (dauert einige Minuten).
`npm run build:windows` bricht ab, wenn in `app/`, `src/`, `desktop/`, `docs/` oder `package.json` nicht eingecheckte Änderungen
liegen (eindeutiger Build-Commit).

## Ergebnis (`handarchiv\dist\`)

| Datei | Inhalt |
|---|---|
| `Poker-Handarchiv-win32-x64\Poker-Handarchiv.exe` | Programm (portabel, ohne Installation) |
| `Poker-Handarchiv-win32-x64\resources\app\` | Programmdateien, Profile, Texterkennung, `LIZENZEN\`, `Dokumentation\` (Bedienung, Kompatibilität, Lizenzen, Architektur, Build; die Prüfberichte stehen im Quellstand), `BUILD.json` |
| `Poker-Handarchiv-<Version>-win32-x64.zip` | der Programmordner als ZIP |
| `SHA256SUMS.txt` | SHA-256 von ZIP, EXE und `BUILD.json` |
| `BUILD.json` | Produkt, Kennung `de.pai.handarchiv`, Version, Formatversionen, Build-Commit, Ausgangscommit, Electron-/Packager-Version, Node-Version, Zeitpunkt, `signed: false`, Modulzahl, Abhängigkeiten mit Lizenzen, ausgeschlossene Pakete |

Prüfsummen kontrollieren:

```powershell
Get-FileHash .\dist\Poker-Handarchiv-0.1.0-rc.1-win32-x64.zip -Algorithm SHA256
```

```powershell
Get-Content .\dist\SHA256SUMS.txt
```

## Reproduzierbarkeit

- Electron 45.2.3 und @electron/packager 20.3.0 sind im Build-Skript fest eingetragen; npm-Pakete über `package-lock.json`.
- Ins Paket kommen nur die von den Einstiegspunkten erreichten Module (gleiche Regel wie die Architekturprüfung R7), die mitgelieferten
  Profile, die Texterkennung im Node-Pfad (ohne Netzbibliotheken und Browser-Bündel), Lizenztexte und Dokumentation. Tests,
  Werkzeuge, Aufzeichnungen und Nutzerdaten werden nie verpackt.
- Zeitstempel und ZIP-Metadaten unterscheiden sich zwischen zwei Builds; der Inhalt (Dateiliste, Programmdateien) ist gleich.

## Linux (nur Rauchtest, ersetzt den Windows-Lauf nicht)

```bash
npm run build:linux
```

## Startwarnung

Das Paket ist nicht signiert. Windows SmartScreen kann beim ersten Start warnen („Weitere Informationen“ → „Trotzdem ausführen“).
Vorher die Prüfsumme gegen `SHA256SUMS.txt` prüfen.
