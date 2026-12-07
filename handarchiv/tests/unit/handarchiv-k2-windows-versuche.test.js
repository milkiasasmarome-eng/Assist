// K2 (Windows M5/M6/M8, übernommen aus der Gegenprüfung) – Regressionstest (Linux-ausführbar, Electron-Attrappe, echter Archivdienst): Unterbrechungen der Auswertung durch Aufnahmen
// sind keine Fehlversuche und erzeugen keinen Fehlerstatus; während einer offenen Aufnahme startet nie ein Auswertungsthread; echte
// Fehler bleiben auf 5 Versuche begrenzt.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { loadMain, fake, PNG, sleep, until } from '../desktop-harness.mjs';
import { Archive } from '../../src/archive/archive.js';
import { freigebenSynthetisch } from '../helpers.js';

// H1: Ausgewertet wird nur mit freigegebener Quelle – Datenordner mit freigegebener synthetischer Umgebung vorbereiten (Aufnahmen werden
// ihr beim Start automatisch zugeordnet)
const userData = mkdtempSync(join(tmpdir(), 'ha-main-'));
{ const a = await Archive.open(join(userData, 'handarchiv.sqlite')); await freigebenSynthetisch(a, 'synth-w', []); await a.close(); }
const h = loadMain({ userData }); h.ready();
const st = () => h.app.haStatus();
await until(async () => (await h.call('archiv', 'umgebungen')).ok, 20000, 'Archivdienst');
async function record() {
  const c = await h.call('aufnahme', 'create', { trainer: 'Test', source: 'bildschirm' });
  assert.ok(c.ok, c.reason);
  const a = await h.call('aufnahme', 'append', { id: c.id, t: 0, png: Uint8Array.from([...PNG, ...Buffer.from(c.id)]), w: 1, h: 1 });
  assert.ok(a.ok, a.reason);
  return c.id;
}
const finish = (id, auswerten) => h.call('aufnahme', 'finish', { id, auswerten });
const starts = (id) => fake.created.filter((x) => x.id === id).length;
async function idle() { await h.call('system', 'auswertungAbbrechen'); await until(() => !st().analysis.job, 5000, 'kein Job'); }

test('W-V1 sechs Aufnahmen während einer Auswertung: jedes Mal fortgesetzt, kein Fehlversuch, kein Fehlertext', async () => {
  fake.mode = 'hang';
  const A = await record(); await finish(A, true);
  await until(() => starts(A) === 1, 10000, 'Start A');
  for (let k = 1; k <= 6; k++) {
    const r = await record(); await sleep(30); await finish(r, false);
    await until(() => starts(A) === k + 1, 5000, `Fortsetzung ${k}`);
  }
  assert.ok(!st().analysis.history.some((x) => x.id === A && /höchstens \d+ Versuche/.test(x.text)));
  const rows = (await h.call('archiv', 'auswertungen', { id: A })).result;
  for (const r of rows.filter((x) => x.status !== 'läuft')) { assert.equal(r.fehler, null, `#${r.nr} Fehlertext`); assert.ok(!['abgebrochen', 'fehlgeschlagen'].includes(r.status), `#${r.nr} ${r.status}`); }
  const auf = (await h.call('archiv', 'aufnahmen')).result.find((x) => x.id === A);
  assert.notEqual(auf.status, 'abgebrochen');
  await idle();
});

test('W-V2 Aufnahme beginnt während der Vorbereitung: kein Auswertungsthread bei offener Aufnahme, danach fortgesetzt', async () => {
  fake.mode = 'hang';
  const B = await record(); await finish(B, true);
  await until(() => st().analysis.job && st().analysis.job.id === B && st().analysis.job.phase === 'vorbereitung', 5000, 'Vorbereitung B');
  const R = await record();
  try {
    await sleep(1000);
    assert.ok(!fake.created.some((x) => x.id === B && x.recordingOpen), 'Auswertungsthread während offener Aufnahme gestartet');
  } finally { await finish(R, false); } // Gegenprüfung: Aufnahme auch bei Fehlschlag schließen (sonst scheitern Folgetests)
  await until(() => starts(B) === 1, 5000, 'B nach der Aufnahme gestartet');
  await idle();
});

test('W-V4 Nutzerabbruch in der Vorbereitung: kein Auswertungsthread, Lauf „abgebrochen“ (Gegenprüfung Windows)', async () => {
  fake.mode = 'hang';
  const D = await record(); await finish(D, true);
  await until(() => st().analysis.job && st().analysis.job.id === D && st().analysis.job.phase === 'vorbereitung', 5000, 'Vorbereitung D');
  await h.call('system', 'auswertungAbbrechen');
  await until(() => !st().analysis.job, 5000, 'Job beendet');
  await sleep(800);
  assert.equal(starts(D), 0, 'kein Thread nach Nutzerabbruch');
  const rows = (await h.call('archiv', 'auswertungen', { id: D })).result;
  assert.ok(rows.some((r) => r.status === 'abgebrochen'), JSON.stringify(rows.map((r) => r.status)));
});

test('W-V3 echter Fehler bleibt ein Fehler: Status „fehlgeschlagen“ mit Fehlertext, keine stille Wiederholung', async () => {
  fake.mode = 'error';
  const C = await record(); await finish(C, true);
  await until(async () => ((await h.call('archiv', 'auswertungen', { id: C })).result || []).some((r) => r.status === 'fehlgeschlagen'), 10000, 'fehlgeschlagen');
  await sleep(1000);
  assert.equal(starts(C), 1);
  const r = (await h.call('archiv', 'auswertungen', { id: C })).result.at(-1);
  assert.match(r.fehler, /simulierter Auswertungsfehler/);
});

// Programmende nachstellen (will-quit schließt den Archivdienst), damit der Testlauf ohne --test-force-exit endet
// Die Electron-Attrappe hält Zeitgeber des Hauptprozesses offen; process.exit() übernimmt den von node:test gesetzten exitCode (Fehler bleiben Fehler)
after(async () => { h.appEvents.emit('will-quit', { preventDefault() {} }); await sleep(1500); setTimeout(() => process.exit(), 100).unref(); });
