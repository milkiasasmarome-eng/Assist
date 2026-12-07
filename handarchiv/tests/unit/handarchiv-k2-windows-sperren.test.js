// K2 (Windows M5/M6/M8, übernommen aus der Gegenprüfung) – Regressionstest (Linux-ausführbar): vorübergehende Windows-Dateisperren bei Sicherung, Wiederherstellung und Excel-Export.
// Fehlereinspritzung in node:fs (syncBuiltinESMExports) VOR dem Laden der Module. Erwartung nach der Korrektur: 1–3 vorübergehende
// EBUSY/EPERM/EACCES werden wiederholt (renameRetry/RM_RETRY), dauerhafte Sperre ⇒ verständliche deutsche Meldung, keine .tmp-Reste.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { mkdtempSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const rules = [];
const err = (code, syscall, p) => Object.assign(new Error(`${code}: simuliert, ${syscall} '${p}'`), { code, syscall, path: p });
const wrap = (op, orig) => function (p, ...r) { const x = rules.find((q) => q.op === op && q.times > 0 && q.match(String(p))); if (x) { x.times--; throw err(x.code, op, String(p)); } return orig.call(this, p, ...r); };
fs.renameSync = wrap('rename', fs.renameSync); fs.rmSync = wrap('rm', fs.rmSync); fs.copyFileSync = wrap('copyfile', fs.copyFileSync);
syncBuiltinESMExports();
const { Archive, restoreArchive, checkCopy } = await import(new URL('../../src/archive/archive.js', import.meta.url));
const { exportXlsx } = await import(new URL('../../src/export/workbook.js', import.meta.url));
const tmp = () => mkdtempSync(join(tmpdir(), 'ha-sperre-'));
const noTmp = (d) => assert.deepEqual(readdirSync(d).filter((f) => f.endsWith('.tmp')), [], 'keine .tmp-Reste');

test('W-S1 Sicherung: Umbenennen der frisch geschriebenen Datei 3× gesperrt ⇒ Sicherung gelingt', async () => {
  const d = tmp(); const a = await Archive.open(join(d, 'h.sqlite'));
  for (const code of ['EBUSY', 'EPERM', 'EACCES']) rules.push({ op: 'rename', match: (p) => p.includes('Sicherung_Handarchiv_') && p.endsWith('.tmp'), code, times: 1 });
  try { const b = await a.backup(join(d, 'S'), 'T'); assert.ok(fs.existsSync(b.file)); noTmp(join(d, 'S')); } finally { rules.length = 0; await a.close(); }
});
test('W-S2 Wiederherstellung: Ersetzen der Archivdatei und Entfernen der Nebendateien vorübergehend gesperrt ⇒ gelingt', async () => {
  const d = tmp(); const f = join(d, 'h.sqlite'); let a = await Archive.open(f); const b = await a.backup(join(d, 'S'), 'T'); await a.close();
  await new Promise((r) => setTimeout(r, 1100));
  rules.push({ op: 'rename', match: (p) => p.endsWith('.wiederherstellung.tmp'), code: 'EBUSY', times: 2 });
  rules.push({ op: 'copyfile', match: (p) => p === b.file, code: 'EBUSY', times: 1 });
  try { const r = await restoreArchive(b.file, f, join(d, 'S')); assert.ok(r.ok); noTmp(d); } finally { rules.length = 0; }
});
test('W-S3 Wiederherstellung: dauerhafte Sperre ⇒ Archiv unverändert, keine .tmp-Reste, deutsche Meldung', async () => {
  const d = tmp(); const f = join(d, 'h.sqlite'); let a = await Archive.open(f); const b = await a.backup(join(d, 'S'), 'T'); await a.close();
  await new Promise((r) => setTimeout(r, 1100));
  const inhalt = () => { const c = checkCopy(f); delete c.ha_protokoll; return c; }; // Protokoll erhält den Vermerk der Sicherung vor der Wiederherstellung
  const vorher = inhalt();
  rules.push({ op: 'rename', match: (p) => p.endsWith('.wiederherstellung.tmp'), code: 'EPERM', times: 1e9 });
  try { await assert.rejects(restoreArchive(b.file, f, join(d, 'S')), /gesperrt|geöffnet|anderen Programm/); noTmp(d); } finally { rules.length = 0; }
  // Gegenprüfung: „Archiv unverändert“ tatsächlich prüfen (Zeilen je Tabelle gleich, Archiv öffnet und besteht die Prüfung)
  assert.deepEqual(inhalt(), vorher);
  a = await Archive.open(f); try { assert.ok((await a.verify()).ok); } finally { await a.close(); }
});
test('W-S4 Excel-Export: Ziel kurz gesperrt ⇒ gelingt; Ziel in Excel geöffnet ⇒ deutsche Meldung, keine .tmp-Reste', async () => {
  const d = tmp(); const a = await Archive.open(join(d, 'h.sqlite')); const x = join(d, 'E.xlsx');
  try {
    rules.push({ op: 'rename', match: (p) => p.includes('.xlsx.') && p.endsWith('.tmp'), code: 'EBUSY', times: 2 });
    await exportXlsx(a, x); assert.ok(fs.existsSync(x)); noTmp(d); rules.length = 0;
    rules.push({ op: 'rename', match: (p) => p.includes('.xlsx.') && p.endsWith('.tmp'), code: 'EPERM', times: 1e9 });
    await assert.rejects(exportXlsx(a, x), /geöffnet|anderen Programm|Excel/); noTmp(d);
  } finally { rules.length = 0; await a.close(); }
});
