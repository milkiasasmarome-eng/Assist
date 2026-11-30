# CLAUDE.md – Kurzanleitung für Sitzungen

Maßgeblich: `AGENTS.md` (Grundsätze, nicht verhandelbar), `docs/BETRIEBSARTEN.md` (Modul 11), `docs/MODULARCHITEKTUR.md`,
`docs/ANFORDERUNGSABWEICHUNGEN.md`, `docs/LERNPROTOKOLL.md` (append-only), `docs/SPAETER.md`, `docs/PROJEKTSTAND.md` (append-only).

- Zweig: `entwicklung/0.4.0` (Arbeit an 0.6.0-dev). Referenzzweige `referenz/*` nie ändern. Keine Pages, keine Releases ohne Freigabe.
- Vor jedem Commit: `npm run check` (wie CI). Desktop: `npm run test:desktop` (Linux-Build + Rauchtest), `npm run build:windows`.
- Betriebsart A = Offline-Analyse abgeschlossener Aufzeichnungen; B = Echtzeit nur über die Schnittstelle des eigenen Trainers.
  Keine Live-Bildschirmauslesung fremder Clients mit Empfehlungen (abgelehnt, AW-1) – auch nicht unter anderem Namen.
- Kosten: 0,00 €. Kontingente sind in der Sitzung nicht auslesbar → keine erfundenen Prozentwerte.
- Messungen: Prüfungen vorher, eingefrorener Baum, Tischblöcke, präregistrierte Regeln; `test5` und `F23` sind verbraucht.
- Nächster Schritt: siehe `docs/PROJEKTSTAND.md`, letzter Abschnitt.
