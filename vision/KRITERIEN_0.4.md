# Modul B 0.4.0 – Abnahmekriterien und Datensätze (vorab festgelegt)

Festgelegt am 28.11.2026 **vor** der Erzeugung und Auswertung der Abschlussdaten. Dieser Stand (Code des Erkenners,
Generators und der Auswertung sowie diese Datei) wird committet, bevor `test4s`/`test4v` erzeugt werden. Danach werden
weder Code noch Schwellen noch Kriterien geändert; die Abschlussdaten werden genau einmal ausgewertet.

Modul B bleibt eigenständige Offline-Forschung auf synthetischen Renderings und Bildschirmfotos der **eigenen**
PokerTrainer-Oberfläche: keine Live-Erfassung, keine Kopplung an Coach oder Empfehlungen, nichts für fremde Plattformen.

## 1. Ausgangslage (0.3.0, `tests/results/vision/REPORT.md` vom 27.11.2026)

19 von 21 Kriterien bestanden. Nicht bestanden: **K8** Pot richtig gelesen im Standard-Testsplit 0,9263 (Grenze ≥ 0,95)
und **K19** Fehlerrate akzeptierter Pot-Werte in `test2b` 0,0066 (Grenze ≤ 0,005; ein in Carlito gesetzter Pot „569,40“
als „509,40“ gelesen).

## 2. Datentrennung

| Daten | Herkunft | Rolle in 0.4.0 |
|---|---|---|
| `train` (400), `val` (150) | `manifest-v1.json`, Seeds 11/22 | Training (nur `train`), Kalibrierung/Schwellen/Verfahrenswahl (`val`), Entwicklung |
| `dev4` (330) | `manifest-dev4.json`, Seed 77, Entwicklungsschriften DejaVu/Carlito/DM Sans, vier Textglättungen, DPR 0,9/1,1/1,75/2,25, Gamma 0,6–1,5 | Entwicklung und Auswahl der Regeln (nie Training) |
| `test`, `robust`, `test2`, `test2b` | Seeds 33/44/55/66 | **nur Regression** (K1–K21). In 0.2.0/0.3.0 ausgewertet und analysiert ⇒ nicht unabhängig; in 0.4.0 nicht zur Entwicklung oder Auswahl verwendet |
| `test4s` (300) | neu, Seed 88, Profil `standard` | Abschlussprüfung (Nachfolger von `test`) |
| `test4v` (500) | neu, Seed 99, Profil `v4` | Abschlussprüfung (Nachfolger von `test2`/`test2b`) |

Regel: Gerät ein Abschlusssplit vor dem Abschlusslauf in die Entwicklung, ist er verbraucht (L-41). Der im Entwurf
vorgesehene Split `test3v` wurde nie erzeugt und ist durch `test4v` ersetzt.

Erzeugung: `vision/generate.py` Version 1.1.0, Seed-Regel `random.Random('pai-vision-v1|<split>|<seed>|<index>')`,
Manifest `vision/dataset/manifest-test4.json` (Prüfsummen je Bild; Bilder nicht im Repository).

### test4s

300 Bilder mit den Standard-Bildbedingungen (DPR 1/1,25/1,5/2, Skalierung 0,85–1,15, Unschärfe bis 0,7, Rauschen,
JPEG 70–95, Kontrast/Helligkeit, Verdeckungselemente), Schrift wie im Trainer unter Linux (Inter).

### test4v (Plan, 500 Bilder)

| Bedingung | Bilder | Neu gegenüber Entwicklung? |
|---|---|---|
| `standard_v` | 60 | neuer Seed |
| `sys_roboto`, `sys_opensans`, `sys_firasans`, `sys_liberation`, `sys_sourcesans`, `sys_freesans` | je 40 | **Prüfschriften**, nur hier verwendet (alle `system-ui`-Texte: Pot, Kartenwerte, Beschriftungen) |
| `render_ohne_hinting`, `render_subpixel`, `render_monochrom`, `render_kraeftig` | je 25 | Darstellungsart aus `dev4` bekannt, neuer Seed |
| `dpr_pruef` (DPR 1,2/1,33/1,6/2,5) | 30 | **nur hier** |
| `gamma_pruef` (Gamma 0,5–0,6 oder 1,5–1,8, Kontrast 0,55–0,8) | 30 | **nur hier** |
| `os_kombiniert` (Prüfschrift × Textglättung × DPR 1–1,75 × JPEG 75–90) | 40 | **nur hier** |

Prüfschriften (Stellvertreter für andere Systemschriften, unter denen der eigene Trainer dargestellt wird; Segoe UI und
SF Pro sind nicht installiert):

| Familie | Datei | SHA-256 |
|---|---|---|
| roboto | `/usr/share/fonts/truetype/google-fonts/ofl/roboto/Roboto[wdth,wght].ttf` | `d7598e12c5dbef09…` |
| opensans | `/usr/share/fonts/truetype/google-fonts/ofl/opensans/OpenSans[wdth,wght].ttf` | `36643644f318a812…` |
| firasans | `…/firasans/FiraSans-{Regular,Medium,SemiBold,Bold,ExtraBold}.ttf` | `c29556a2…`, `cbc1842c…`, `db0321f8…`, `a4d8e149…`, `0a26cff9…` |
| liberation | `/usr/share/fonts/truetype/liberation/LiberationSans-{Regular,Bold}.ttf` | `4659bc0c…`, `3973aa50…` |
| sourcesans | `/usr/share/fonts/truetype/google-fonts/ofl/sourcesans3/SourceSans3[wght].ttf` | `042fe2cc0b933e32…` |
| freesans | `/usr/share/fonts/truetype/freefont/FreeSans{,Bold}.ttf` | `350badd6…`, `e0a07c1e…` |

Vollständige Prüfsummen stehen im Manifestkopf (`v4.font_families`).

## 3. Eingefrorenes Verfahren

Merkmalsversion 2, Modell `tests/results/vision/tmp/model-v2.npz` (Training nur auf `train`, Temperatur, Schwellen und
Verfahrenswahl auf `val` nach unveränderter Regel; `model-v1.npz` bleibt unverändert). Unveränderte Einstellungen:
Zielfehlerrate 0,1 %, Sicherheitsuntergrenze 0,80, unverdeckt ≤ 2 %, vollständig verdeckt ≥ 95 %, Formprüfung Karten
0,1-%-Quantil. Neu für den Pot (auf train/val/dev4 entwickelt):

1. Zeilenbildung: nachträgliches Vereinigen von Teilzeilen (eine Glyphe landete in einer eigenen Zeile, wenn sie vor
   ihren Nachbarn an die Reihe kam; „P“ fehlte dann).
2. Hochskalierte Segmentierung in zwei Wörter: „Pot“ wird an Profilminima auf genau drei Glyphen geteilt, verschmolzene
   Ziffern nach dem bekannten Ziffernabstand der Trainerschrift (Tabellenziffern, 0,867 Versalhöhen), mit Ziffern
   verschmolzene Satzzeichen werden über das obere Band abgetrennt.
3. Grammatik nach „Pot“ (nur Ziffern und Satzzeichen), Formprüfung je Glyphe (klassenweise Vorlagenkorrelation,
   Lochzahl/-lage), Zweitmeinung der Vorlagenkorrelation (muss jede Ziffer gleich lesen), Ziffernabstands- und
   Lückenprüfung (0.3.0), Schriftbildprüfung (Ziffernbreite, Strichstärke, Ziffernabstand, x-Höhe im Bereich der
   Trainingsschrift). Jede verletzte Prüfung ⇒ „unsicher“ (nicht akzeptiert).

Erwartung aus Entwicklungsdaten (Entwicklungslauf `evaluate.py --dev`, nicht unabhängig): `val` Pot richtig 0,985,
`dev4`-Standard 0,971, Varianten mit Trainerschrift 0,919, Entwicklungsschriften fast vollständig enthalten (2 von 75
gelesen), 0 falsch akzeptierte Pots und 0 falsche Karten.

## 4. Kriterien

Grenzen wie in 0.3.0, nicht gesenkt. K1–K21 werden unverändert weiter berechnet und als **Regression** berichtet.

| ID | Kriterium | Grenze | Nachfolger von |
|---|---|---|---|
| K22 | test4s: Pot richtig gelesen (unverdeckt) | ≥ 0,95 | K8 |
| K23 | test4s: Fehlerrate akzeptierter Pot-Werte | ≤ 0,005 | K9 |
| K24 | test4v (alle Bedingungen): Fehlerrate akzeptierter Pot-Werte | ≤ 0,005 | K19 |
| K25 | test4v, Prüfschriften (`sys_*`, `os_kombiniert`): falsch akzeptierte Pot-Werte | = 0 | K16 |
| K26 | test4s, saubere Bilder: vollständig richtig erkannte unverdeckte offene Karten | ≥ 0,99 | K1 |
| K27 | test4s: vollständig richtig erkannte unverdeckte offene Karten | ≥ 0,97 | K2 |
| K28 | test4s: Fehlerrate akzeptierter Kartenmerkmale (Maximum Rang/Farbe) | ≤ 0,005 | K3 |
| K29 | test4s + test4v: erfundene Karten und akzeptierte Angaben auf Rückseiten | = 0 | K4/K17 |
| K30 | test4s + test4v: akzeptierte Angaben zu vollständig verdeckten Karten | = 0 | K5 |
| K31 | test4s: ECE der Sicherheit (Maximum Rang/Farbe) | ≤ 0,03 | K6 |
| K32 | test4v: Fehlerrate akzeptierter Kartenmerkmale (Maximum Rang/Farbe) | ≤ 0,005 | K18 |
| K33 | test4s: CPU-Zeit je Bild (Analyse + Entscheidung), Median | ≤ 300 ms | K10 |
| K34 | test4s: CPU-Zeit je Bild, 95-%-Quantil | ≤ 1000 ms | K11 |
| K35 | Speicher eines Erkennungsaufrufs (größtes Bild aus test4s, tracemalloc) | ≤ 250 MB | K12 |
| K36 | test4s + test4v: Prüfsummen abweichend oder fehlend | = 0 | K14 |
| K37 | test4v, Bedingungen mit Trainerschrift (`standard_v`, `render_*`, `dpr_pruef`, `gamma_pruef`): Pot richtig gelesen (unverdeckt) | ≥ 0,75 | neu |

Begründungen: K33/K34 messen CPU-Zeit statt Wandzeit, weil während des Laufs lange Simulationen auf beiden Kernen laufen
(L-45); die Wandzeit wird zusätzlich berichtet. K37 ist neu, damit K24 nicht allein durch Enthaltung erfüllt werden kann;
die Grenze liegt deutlich unter dem Entwicklungswert 0,919, weil `dpr_pruef` und `gamma_pruef` außerhalb des
Entwicklungsbereichs liegen. Für die Prüfschriften gibt es bewusst **keine Mindestabdeckung**: dort gilt „lieber nicht
erkannt als falsch“; die Abdeckung wird berichtet. Enthaltungsquoten (unsicher + nicht erkannt) werden je Split und
Bedingung berichtet.

## 5. Ablauf

```bash
nice -n 15 python3 vision/generate.py --splits test4s,test4v --manifest vision/dataset/manifest-test4.json
PAI_POKERTRAINER_DIR=vision/_dev/pt-62006bb nice -n 15 python3 vision/evaluate.py   # einziger Abschlusslauf
```

Die realen Bildschirmfotos (K13, Regression) stammen aus dem PokerTrainer-Commit 62006bb (lokale, nicht versionierte
Kopie; Prüfsummen in `real-v1.json`). Bricht der Abschlusslauf ab, bevor Ergebnisse geschrieben sind, darf er ohne
jede Änderung wiederholt werden. Ein nicht bestandenes Kriterium ist ein zulässiges Ergebnis und wird so berichtet;
spätere Korrekturen brauchen einen neuen Split.
