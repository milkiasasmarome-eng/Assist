// Erzeugt docs/DATENBANK_BERICHT_0.4.md ausschließlich aus Ergebnisdateien (L-55): Skalierung (tests/results/v04/scale,
// Vergleich tests/results/v03/scale), Abbruchversuche und Langzeit (tests/results/v04/db/crash-test-*.json), Effizienz
// (tests/results/v04/db/effizienz.json), Unit-Tests (tests/results/v04/db/npm-test.txt). Fehlende Dateien ⇒ „offen“.
// Aufruf: node tools/db-report-04.js [ausgabe=docs/DATENBANK_BERICHT_0.4.md]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const outFile = process.argv[2] || 'docs/DATENBANK_BERICHT_0.4.md';
const R = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null);
const de = (x, d = 0) => (x === null || x === undefined || Number.isNaN(x) ? '–' : Number(x).toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d }));
const yes = (b) => (b === true ? 'ja' : b === false ? '**nein**' : '–');
const L = [];
const p = (...x) => L.push(...x);

p('# Datenbank und Langzeitstabilität 0.4.0 – Bericht (Arbeitspaket 9)', '',
  `Erzeugt mit \`node tools/db-report-04.js\` am ${new Date().toISOString().slice(0, 10)} aus den Ergebnisdateien unter \`tests/results/v04/\`; `
  + 'alle Zahlen stammen aus diesen Dateien. Nicht ausgeführte oder nicht abgeschlossene Prüfungen sind als **offen** gekennzeichnet.', '');

// ---------------------------------------------------------------- Lastbedingungen
p('## 1. Lastbedingungen (L-45)', '',
  'Alle Läufe dieser Sitzung liefen mit niedrigster Priorität (`nice 15`, Autogruppe 15) neben den Strategie-Simulationen des Hauptagenten '
  + '(2 Kerne). Die Wandzeiten sind deshalb **nicht** mit 0.3.0 vergleichbar. Maßgeblich für Vergleiche ist die **CPU-Zeit des Prozesses**; '
  + '`CPU-Anteil` = CPU-Zeit / Wandzeit (1,0 = ein voller Kern) zeigt, wie viel Rechenzeit ein Lauf tatsächlich bekam. Auch die CPU-Zeit '
  + 'ist unter Last durch geteilte Caches etwas erhöht; Vergleiche alt/neu wurden deshalb abwechselnd unter gleichen Bedingungen gemessen (Abschnitt 4).', '');

// ---------------------------------------------------------------- Fehler
p('## 2. Gefundene und behobene Fehler', '',
  '| Nr. | Befund | Ursache | Behebung | Regressionstest |', '|---|---|---|---|---|',
  '| DB4-1 | Zweite Instanz liefert nach Löschen und Neuanlage desselben Spielers in einer anderen Instanz **keine** Hände (0 statt 7) | Spieler-ID-Zwischenspeicher wurde auch außerhalb der Schreibsperre gefüllt und benutzt (`handIdsOf` beim Lesen); nach Löschung und Neuanlage zeigte die alte ID ins Leere | Zwischenspeicher nur innerhalb eines Schreibabschnitts; außerhalb immer frisch lesen | V4-D1, V4-D5 |',
  '| DB4-2 | Zweite Instanz liefert das Profil eines in einer anderen Instanz **gelöschten** Spielers (mit Klarnamen) weiter aus; nach Neuanlage veraltete Zähler | `rawProfile`/`profile` prüften den Zähler `generation` nicht vor dem Zwischenspeicher | `rawProfile` gleicht vor dem Zwischenspeicher ab (`_sync`) | V4-D2 |',
  '| DB4-3 | Dateien aus dem veröffentlichten Entwicklungsstand `cae3b43` (Layout 2, Tabelle `players` **ohne** AUTOINCREMENT) behalten das Problem C-1: freigegebene Spieler-IDs werden neu vergeben; eine zweite Instanz las unter dem gelöschten Spieler die 5 Hände eines neuen Spielers | `CREATE TABLE IF NOT EXISTS` lässt das alte Schema stehen | Beim Öffnen geprüfte Sicherung (`.players-autoinc.bak`) und Umbau auf AUTOINCREMENT mit unveränderten IDs (Layout bleibt 2, 0.3.0 öffnet die Datei weiter) | V4-D3 |',
  '| DB4-4 | Zwei Prozesse öffnen gleichzeitig eine Datei im Rollback-Modus (z. B. eine Sicherung): „database is locked“ | `busy_timeout` wurde erst nach dem Wechsel in den WAL-Modus gesetzt | `busy_timeout` zuerst | V4-M3 |',
  '| DB4-5 | Zwei Prozesse öffnen gleichzeitig einen 0.2.0-Speicher: „disk I/O error“ (beide schrieben ihre Sicherung in dieselbe Datei); ohne erneute Prüfung unter der Sperre hätte der zweite Prozess die Migration auf Layout 2 noch einmal versucht | Sicherung und Prüfung „Layout 1?“ vor der Sperre | Sperre (`BEGIN IMMEDIATE`) zuerst, erneute Prüfung, Sicherung über eine zweite lesende Verbindung in eine prozesseigene temporäre Datei | V4-M3 |',
  '| DB4-6 | Ein Abbruch während der Sicherung vor einer Migration hinterließ eine unvollständige Datei mit dem endgültigen Namen `.layout1.bak` (sah wie eine gültige Sicherung aus) | `VACUUM INTO` direkt in den Zielnamen | Sicherung atomar: temporäre Datei, quick_check und Zeilenzahl **jeder** Tabelle, fsync, Umbenennen; Reste (`.bak.<pid>.tmp`) werden bei der Löschwarnung mitgemeldet und vor einer neuen Sicherung entfernt | V4-M2, Abbruchversuche Migration |',
  '| DB4-7 | Ein Sperr-Eintrag je jemals geöffneter Datei blieb im Prozess (kleines Leck bei langen Prozessen mit vielen Dateien) | Eintrag wurde nie entfernt | Entfernen, sobald kein Abschnitt mehr wartet | V4-S1 |',
  '| DB4-8 | `verify()` erkannte verwaiste Zuordnungen (Zuordnung ohne Hand) und Spieler ohne Zuordnung nicht (die Abfrage verbindet über die Hand und blendet sie aus) | keine physische Prüfung | `integrity()` (quick_check, verwaiste Zuordnungen, Zeitstempel-Abweichungen, unbekannte und verwaiste Spieler, AUTOINCREMENT); `verify()` meldet sie unter `storage` | V4-L1, alle Abbruchversuche |', '');

// ---------------------------------------------------------------- Schnelle Tests
const spec = existsSync('tests/results/v04/db/npm-test.txt') ? readFileSync('tests/results/v04/db/npm-test.txt', 'utf8') : null;
p('## 3. Schnelle Tests (`tests/unit/v04-db.test.js`) und Gesamtlauf `npm test`', '');
if (spec) {
  const rows = [...spec.matchAll(/^\s*(✔|✖) (V4-[A-Z]\d.*?)(?: \([\d.]+m?s\))?$/gm)].map((m) => [m[1], m[2]]);
  const tot = Object.fromEntries([...spec.matchAll(/^ℹ (tests|pass|fail|cancelled|skipped|duration_ms) ([\d.]+)$/gm)].map((m) => [m[1], Number(m[2])]));
  p('| Ergebnis | Test |', '|---|---|', ...rows.map(([r, t]) => `| ${r === '✔' ? 'bestanden' : '**nicht bestanden**'} | ${t.replace(/\|/g, '\\|')} |`), '',
    `V4-DB: ${rows.filter((x) => x[0] === '✔').length} von ${rows.length} bestanden. Gesamtlauf \`npm test\` (Ausgabe \`tests/results/v04/db/npm-test.txt\`, unter Last): `
    + `${de(tot.pass)} von ${de(tot.tests)} bestanden, ${de(tot.fail)} nicht bestanden, Dauer ${de((tot.duration_ms || 0) / 1000)} s.`, '');
} else p('**offen** (keine Ergebnisdatei).', '');

// ---------------------------------------------------------------- Effizienz
const ef = R('tests/results/v04/db/effizienz.json');
p('## 4. Effizienz ohne Qualitätsverlust', '',
  'Änderungen: (1) Import und Prüfung bilden den kanonischen Text einer Hand und den Text der Inhalts-Prüfsumme in **einem** Durchlauf '
  + '(`canonicalPair`, zeichengleich zu `canonical` und `contentHash`: V4-E1 mit 3.250 Fällen, V4-E3); (2) SHA-256 in Node synchron über '
  + '`node:crypto` statt eines WebCrypto-Auftrags je Hand (gleiche Bytes über `TextEncoder`; V4-E2 gegen WebCrypto und FIPS-180-2-Testvektor; '
  + 'im Browser unverändert WebCrypto). Datenformat unverändert.', '');
if (ef && ef.median) {
  p(`Messung \`tools/db-bench.js\`: ${de(ef.hands)} Hände, ${de(ef.players)} Spieler, Lieferungen à ${de(ef.deliveries)}, Reihenfolge ${ef.order.join(' → ')}, `
    + `Vergleichsstand ${ef.base.commit} (Beginn 0.4.0), aktuell ${ef.current.commit}${ef.current.uncommittedChanges ? ' (mit nicht eingecheckten Änderungen)' : ''}; Lastmittel zu Beginn ${de(ef.load.start[0], 1)}, am Ende ${de(ef.load.end?.[0], 1)}.`, '',
    '| Stand | Import CPU s (Median) | Import Wand s | Prüfung CPU s | Prüfung Wand s | verify ok | Spitzen-RSS MB |', '|---|---|---|---|---|---|---|',
    ...['Vergleich', 'aktuell'].map((k) => { const x = ef.median[k]; return `| ${k} | ${de(x.ingestCpuS, 2)} | ${de(x.ingestWallS, 1)} | ${de(x.verifyCpuS, 2)} | ${de(x.verifyWallS, 1)} | ${yes(x.verifyOk)} | ${de(x.peakRssMB)} |`; }), '',
    `Verhältnis aktuell/Vergleich (CPU): Import **${de(ef.ratio.ingestCpu, 3)}**, Prüfung **${de(ef.ratio.verifyCpu, 3)}**.`, '',
    `Zeilenvergleich der Dateien (Hände mit gespeicherten Bytes, Spieler, Zuordnungen, Profile, Metadaten, Hypothesen): **${ef.comparison.allIdentical ? 'identisch' : 'NICHT identisch'}** `
    + `(${Object.entries(ef.comparison.tables).map(([t, x]) => `${t} ${de(x.rows)} Zeilen ${x.identical ? '=' : '≠'}`).join(', ')}).`, '');
} else p('Messung **offen**' + (ef && ef.error ? ` (Fehler: ${ef.error.split('\n')[0]})` : '') + '.', '');
p('Geprüft und verworfen: größerer SQLite-Seitencache und Verzicht auf den Index `hp_rid` – der reine SQLite-Anteil des Imports lag in einer '
  + 'Erkundungsmessung bei ≈ 2 % der Import-CPU-Zeit; der Index-Verzicht hätte eine Formatänderung (Migration, Sicherung) für ≈ 20 % Dateigröße '
  + 'bei 1 Mio. Händen bedeutet und das Löschen von der Übereinstimmung zwischen Rohdaten und Zuordnung abhängig gemacht (Abschnitt 8).', '');

// ---------------------------------------------------------------- Abbruchversuche
const ca = R('tests/results/v04/db/crash-test-a.json'), cb = R('tests/results/v04/db/crash-test-b.json');
p('## 5. Konsistenz nach echten Prozessabbrüchen (SIGKILL)', '',
  '`tools/db-crash-test.js`: Ein Kindprozess schreibt in eine SQLite-Datei und wird mit SIGKILL beendet – an genau bestimmten Stellen (der Prozess '
  + 'sendet sich selbst SIGKILL; für die Datei gleichwertig mit `kill -9`) oder zu zufälligen Zeitpunkten durch den Elternprozess. Danach: '
  + '`quick_check`, Öffnen (Wiederanlauf), `verify()` vollständig einschließlich verwaister Datensätze, Prüfung auf Teil-Lieferungen, '
  + 'Fortsetzen der unterbrochenen Arbeit; das Endergebnis muss einem Lauf ohne Abbruch gleichen (Prüfsummen über Rohdaten, Profile, Populationswerte).', '');
const trialsTable = (sc, cols) => {
  if (!sc) return ['**offen** (keine Ergebnisdatei).', ''];
  if (sc.skipped) return [`**offen**: ${sc.skipped}`, ''];
  return [sc.description, '', `| # | ${cols.map((c) => c[0]).join(' | ')} | bestanden |`, `|---|${cols.map(() => '---').join('|')}|---|`,
    ...sc.trials.map((t, i) => `| ${i + 1} | ${cols.map((c) => c[1](t)).join(' | ')} | ${yes(t.passed)} |`), ''];
};
const vk = (v) => (v ? `${yes(v.ok)}${v.storage && !v.storage.ok ? ' (Speicher!)' : ''}` : '–');
for (const [title, file, key, cols] of [
  ['5.1 Großer Import in Lieferungen', ca, 'ingest', [['Abbruch', (t) => (t.kill.point ? `fest: ${t.kill.point}, Lieferung ${t.kill.delivery}` : `zufällig: Lieferung ${t.kill.delivery}, ${de(t.kill.ms)} ms`)], ['quick_check', (t) => t.rawAfterKill.quickCheck], ['verify', (t) => vk(t.verifyAfterKill)], ['gespeicherte Lieferungen (erwartet)', (t) => `${t.committedDeliveries ?? '**Teil**'}${t.expectedCommitted !== null ? ` (${t.expectedCommitted})` : ''}`], ['Fortsetzung: Dubletten/neu', (t) => `${de(t.resume.duplicates)}/${de(t.resume.added)}`], ['Ende = Referenz', (t) => yes(t.resume.finalEqualsReference)]]],
  ['5.2 Import einer großen JSON-Lines-Datei', ca, 'import', [['Abbruch', (t) => (t.finishedBeforeKill ? 'nach Ende' : `${de(t.kill.ms)} ms (Anteil ${de(t.kill.fractionOfEstimatedDuration, 2)})`)], ['quick_check', (t) => t.rawAfterKill.quickCheck], ['verify', (t) => vk(t.verifyAfterKill)], ['neue Hände gespeichert', (t) => de(t.storedNewHands)], ['nur ganze Teile', (t) => yes(t.wholeParts)], ['Fortsetzung neu/Dubletten', (t) => `${de(t.resume.added)}/${de(t.resume.duplicates)}`], ['Ende = Referenz', (t) => yes(t.resume.finalEqualsReference)]]],
  ['5.3 Gezielte Löschung', cb, 'delete', [['Modus', (t) => t.mode], ['Abbruch', (t) => `${t.kill.point}${t.kill.delayMs !== undefined ? ` (+${t.kill.delayMs} ms)` : ''}${t.finishedBeforeKill ? ', nach Ende' : ''}`], ['quick_check', (t) => t.rawAfterKill.quickCheck], ['verify', (t) => vk(t.verifyAfterKill)], ['Zustand (erwartet)', (t) => `${t.state} (${t.expected})`], ['Klarname in Datei', (t) => (t.state.startsWith('vollständig') ? yes(t.nameInFileAfterReopenClose) : t.repeated ? `nach Wiederholung ${yes(t.repeated.nameInFile)}` : '–')]]],
  ['5.4 Layout-Migration einer 0.2.0-Datei', cb, 'migrate', [['Abbruch in Phase', (t) => `${t.killDuring}${t.delayMs !== null ? ` (+${t.delayMs} ms)` : ''}${t.finishedBeforeKill ? ', nach Ende' : ''}`], ['quick_check', (t) => t.rawAfterKill.quickCheck], ['Datei danach', (t) => (t.rawAfterKill.layout1 ? 'Layout 1 (unverändert)' : 'Layout 2')], ['Sicherungen vollständig/unvollständig/.tmp', (t) => `${t.backupsAfterKill.complete}/${t.backupsAfterKill.incomplete}/${t.backupsAfterKill.tmpLeftovers}`], ['verify nach Öffnen', (t) => vk(t.verifyAfterReopen)], ['Rohdaten unverändert', (t) => yes(t.rawDataUnchanged)]]],
  ['5.5 Wiederherstellung einer Sicherung', cb, 'restore', [['Abbruch', (t) => (t.finishedBeforeKill ? 'nach Ende' : `${de(t.kill.ms)} ms`)], ['Hände danach', (t) => de(t.handsAfterKill)], ['verify', (t) => vk(t.verifyAfterKill)], ['Ende = Quelle', (t) => yes(t.finalEqualsSource)]]],
]) {
  p(`### ${title}`, '');
  p(...trialsTable(file && file.scenarios ? file.scenarios[key] : null, cols));
}
const allTrials = [ca, cb].filter(Boolean).flatMap((x) => Object.values(x.scenarios).flatMap((s) => s.trials || []));
p(`Gesamt: ${allTrials.filter((t) => t.passed).length} von ${allTrials.length} Abbruchversuchen bestanden, davon ${allTrials.filter((t) => t.signal === 'SIGKILL').length} mit tatsächlichem SIGKILL. `
  + [ca, cb].filter(Boolean).map((x) => `${x === ca ? 'Teil A' : 'Teil B'}: ${de(x.seconds)} s Wandzeit, Lastmittel ${de(x.load.start[0], 1)} → ${de(x.load.end?.[0], 1)}${x.error ? `, **Fehler**: ${x.error.split('\n')[0]}` : ''}`).join('; ') + '.', '');

// ---------------------------------------------------------------- Langzeit
const lt = cb && cb.scenarios && cb.scenarios.longterm;
p('## 6. Langzeitstabilität', '');
if (lt) {
  p(lt.description, '', '| Sitzung | Hände | Heap nach GC MB | RSS MB | Datei MB | offene Deskriptoren (Differenz) | Stichprobe ok |', '|---|---|---|---|---|---|---|',
    ...lt.series.map((x) => `| ${x.session} | ${de(x.hands)} | ${de(x.heapMB, 1)} | ${de(x.rssMB)} | ${de(x.fileMB, 2)} | ${x.fds} | ${yes(x.sampleOk)} |`), '',
    `Endprüfung verify: ${yes(lt.verify.ok)}; Endstand = Referenz ohne Schließen (alle Profile zeichengleich): ${yes(lt.equalsReference)}; `
    + `Dateiwachstum je 1.000 Hände erste/zweite Hälfte: ${lt.growth ? `${de(lt.growth.firstHalfMBPerKHand, 3)} / ${de(lt.growth.secondHalfMBPerKHand, 3)} MB` : '–'}; `
    + `Heap letzte/frühe Messpunkte: ${de(lt.heapTrendLastToEarly, 3)} (Kriterium ≤ 1,1); gelöschte Spieler: ${lt.deleted.length}. Bestanden: ${yes(lt.passed)} (${de(lt.seconds)} s).`, '');
} else p('**offen** (keine Ergebnisdatei).', '');

// ---------------------------------------------------------------- Skalierung
p('## 7. Skalierung 30.000 / 100.000 / 1.000.000 Hände', '',
  '`tools/scale-test.js` (5.000 Spieler, Sitzungen à 25 Hände, Lieferungen à 5.000 Hände). 0.3.0: `tests/results/v03/scale/`, unter anderer Parallellast '
  + '(dort nur Wandzeiten). 0.4.0: `tests/results/v04/scale/` mit CPU-Zeiten und Lastangaben. Ein Lauf mit `partial` ist **nicht abgeschlossen** (offen).', '',
  '| Hände | Version | Status | DB MB | Import Wand s | Import CPU s (Hände je CPU-s) | CPU-Anteil Import | Lastmittel (Mittel/Max) | Profilabruf ms Median/p95 | Handverlauf ms Median | Prüfung | Integrität | Stichprobe | Spitzen-RSS MB |',
  '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const n of [30000, 100000, 1000000]) {
  const o = R(`tests/results/v03/scale/scale-${n}.json`), v = R(`tests/results/v04/scale/scale-${n}.json`);
  if (o) p(`| ${de(n)} | 0.3.0 | abgeschlossen | ${de(o.dbMB, 1)} | ${de(o.ingestSeconds, 1)} | – | – | – (unter Last) | ${de(o.profileMs.median, 2)} / ${de(o.profileMs.p95, 1)} | ${de(o.handHistoryMs.median, 2)} | ${o.verify.full ? 'vollständig' : 'Prüfsummen/Gültigkeit'} ${yes(o.verify.ok)} (${de(o.verify.seconds)} s) | – | ${o.verifySample.sampled}/${o.verifySample.of}, ${o.verifySample.mismatches} Abw. | ${de(o.peakRssMB)} |`);
  if (!v) { p(`| ${de(n)} | 0.4.0 | **offen** (nicht ausgeführt) | | | | | | | | | | | |`); continue; }
  const blocks = v.ingestBlocks || [];
  const cpu = v.ingestCpuSeconds ?? blocks.reduce((a, b) => a + b.cpuS, 0), wall = v.ingestSeconds ?? blocks.reduce((a, b) => a + b.wallS, 0);
  const done = v.added ?? (blocks.at(-1)?.upTo || 0);
  const imp = v.memoryByPhase?.import;
  const ls = v.load ? `${de(v.load.mean, 1)} / ${de(v.load.max, 1)}` : (blocks.length ? `${de(blocks.reduce((a, b) => a + b.loadavg1, 0) / blocks.length, 1)} / ${de(Math.max(...blocks.map((b) => b.loadavg1)), 1)}` : '–');
  const status = v.partial ? `**offen**: ${de(blocks.at(-1)?.upTo || 0)} von ${de(n)} importiert (Stand „${v.stage}“, ${v.sessions?.length ?? 1} Sitzung(en))` : (v.passed ? 'abgeschlossen, bestanden' : `abgeschlossen, **nicht bestanden**${v.error ? ` (${v.error.split('\n')[0]})` : ''}`);
  p(`| ${de(n)} | 0.4.0 | ${status} | ${de(v.dbMB, 1)} | ${de(wall, 1)} | ${de(cpu, 1)} (${de(done / cpu)}) | ${imp ? de(imp.cpuShare, 2) : de(cpu / wall, 2)} | ${ls} | ${v.profileMs ? `${de(v.profileMs.median, 2)} / ${de(v.profileMs.p95, 1)}` : '–'} | ${v.handHistoryMs ? de(v.handHistoryMs.median, 2) : '–'} | ${v.verify ? `${v.verify.full ? 'vollständig' : 'Prüfsummen/Gültigkeit'} ${yes(v.verify.ok)} (${de(v.verify.seconds)} s)` : '–'} | ${v.integrity ? `${yes(v.integrity.ok)} (${de(v.integrity.seconds)} s)` : '–'} | ${v.verifySample ? `${v.verifySample.sampled}/${v.verifySample.of}, ${v.verifySample.mismatches} Abw.` : '–'} | ${de(v.peakRssMB)} |`);
}
p('');
for (const n of [30000, 100000, 1000000]) {
  const v = R(`tests/results/v04/scale/scale-${n}.json`);
  if (!v || !v.ingestBlocks || v.ingestBlocks.length < 2) continue;
  p(`Importblöcke ${de(n)} (je 20.000 Hände; CPU s je Block, Lastmittel): ${v.ingestBlocks.map((b) => `${de(b.upTo / 1000)}k: ${de(b.cpuS, 1)} s (${de(b.loadavg1, 1)})${b.resumedAfterAbort ? ' fortgesetzt' : ''}`).join('; ')}.`, '');
}
p('Speicher je Phase (0.4.0, RSS / Heap MB): ' + [30000, 100000, 1000000].map((n) => { const v = R(`tests/results/v04/scale/scale-${n}.json`); return v && v.memoryByPhase ? `${de(n)}: ${Object.entries(v.memoryByPhase).map(([k, x]) => `${k} ${de(x.rssMB)}/${de(x.heapMB)}`).join(', ')}` : null; }).filter(Boolean).join('; ') + '.', '');

// ---------------------------------------------------------------- Offen
p('## 8. Offene Punkte', '',
  '- Alle Zeitmessungen dieser Sitzung unter starker Parallellast; eine Wiederholung ohne Parallellast steht aus ([SPAETER](SPAETER.md)).',
  '- 1.000.000 Hände: siehe Tabelle in Abschnitt 7; ein nicht abgeschlossener Lauf lässt sich mit `node tools/scale-test.js 1000000 5000 tests/results/v04/scale/scale-1000000.json --work=<verzeichnis>` fortsetzen (Arbeitsverzeichnis mit Datenbank und Zwischenstand, nicht im Repository).',
  '- Verzicht auf den Index `hp_rid` (≈ 20 % der Datei bei 1 Mio. Händen, Messung 0.3.0) und Kompression je Stapel: Formatänderungen, nicht umgesetzt.',
  '- Der Profil-Zwischenspeicher einer Instanz ist nicht begrenzt (≈ 64 MB JSON bzw. ≈ 250 MB Heap bei 4.800 Profilen nach 20.000 Händen); für den Trainer mit wenigen Gegnern unkritisch, bei sehr vielen Spielern begrenzen.',
  '- Abbruchversuche prüfen Prozessabbrüche, keine Stromausfälle (synchronous = NORMAL: nach einem Betriebssystemabsturz können die letzten bestätigten Schreibabschnitte fehlen, die Datei bleibt konsistent).', '');
writeFileSync(outFile, L.join('\n'));
console.log(`${outFile}: ${L.length} Zeilen`);
