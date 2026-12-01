// PAI 0.6.0 – Sicherheitsarchitektur und Betriebsarten (AP2): verbindliche Betriebsartenverwaltung im Hauptprozess, geschlossenes
// Fehlerverhalten, Ausschluss Aufnahme/Betriebsart B, Prüfung der Trainer-Ereignisse (Absender, Größe, Rate, Form), IPC-Grenzen,
// Prüfung der Handlungsereignisse im Coach. Die Wirksamkeit der Kontexttrennung prüft tests/desktop/security.mjs an der gebauten App.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createModeAuthority, LIVE_LIMITS } from '../../src/modes/authority.js';
import { checkCall, LIMITS } from '../../src/memory/backends/ipc-api.js';
import { CoachSession } from '../../src/coach/session.js';

const clock = () => { let t = 1000; return { now: () => t, add: (ms) => { t += ms; } }; };
const dec = (id = 'd1') => ({ v: 1, type: 'decision', decisionId: id, handId: 'h1' });

test('V6-S1 Betriebsarten: Start ohne Betriebsart; genau eine; Aufnahme nur in A; B während Aufnahme gesperrt; Herzschlag fehlt ⇒ gesperrt', () => {
  const c = clock(), a = createModeAuthority({ now: c.now });
  assert.equal(a.status().active, null); assert.equal(a.status().liveAllowed, false);
  assert.equal(a.setMode('X').ok, false);
  assert.ok(a.setMode('B').ok); assert.equal(a.status().liveAllowed, true);
  assert.equal(a.recordingStart(7).ok, false, 'keine Aufnahme in B');
  assert.ok(a.setMode('A').ok); assert.ok(a.recordingStart(7).ok);
  assert.equal(a.captureAllowed(7), true); assert.equal(a.captureAllowed(8), false, 'nur das anmeldende Fenster');
  assert.equal(a.setMode('B').ok, false); assert.equal(a.setMode(null).ok, false, 'Betriebsart A bleibt bis zum Ende der Aufnahme');
  c.add(LIVE_LIMITS.heartbeatMs + 1);
  assert.equal(a.status().recording, 'unklar');
  assert.equal(a.setMode('B').ok, false, 'unklarer Aufnahmezustand sperrt B (früher fail open)');
  assert.ok(a.recordingBeat(7).ok); assert.equal(a.status().recording, 'läuft');
  a.ownerGone(7); // Fenster abgestürzt/geschlossen ⇒ Freigabe endete mit ihm
  assert.equal(a.status().recording, 'keine');
  assert.ok(a.setMode('B').ok);
});

test('V6-S2 Trainer-Ereignisse: nur autorisierter Absender, Größe, Form, Kennung, Rate, Betriebsart, Aufnahme; tiefe Kopie', () => {
  const c = clock(), a = createModeAuthority({ now: c.now });
  assert.equal(a.admitLive(5, dec()).reason, 'Absender nicht das autorisierte Trainerfenster');
  a.setTrainer(5);
  assert.equal(a.admitLive(6, dec()).ok, false, 'anderes Fenster');
  assert.equal(a.admitLive(5, dec()).reason, 'Betriebsart B nicht aktiv');
  a.setMode('B');
  const ev = dec('x#1'); const r = a.admitLive(5, ev);
  assert.ok(r.ok); assert.notEqual(r.event, ev); assert.deepEqual(r.event, ev);
  assert.equal(a.admitLive(5, { ...dec(), pad: 'x'.repeat(LIVE_LIMITS.maxBytes) }).reason, 'zu groß');
  assert.equal(a.admitLive(5, { v: 2, type: 'decision' }).reason, 'unbekanntes Format');
  assert.equal(a.admitLive(5, { v: 1, type: 'befehl' }).reason, 'unbekanntes Format');
  assert.equal(a.admitLive(5, dec('x'.repeat(121))).reason, 'ungültige decisionId');
  assert.equal(a.admitLive(5, dec('a b')).reason, 'ungültige decisionId');
  const cyc = {}; cyc.self = cyc;
  assert.equal(a.admitLive(5, cyc).reason, 'nicht serialisierbar');
  let dropped = 0; for (let i = 0; i < 100; i++) if (!a.admitLive(5, { v: 1, type: 'acted', decisionId: `a${i}`, action: { t: 'fold', a: 0 } }).ok) dropped++;
  assert.ok(dropped >= 100 - LIVE_LIMITS.burst, `Rate begrenzt (${dropped} verworfen)`);
  assert.ok(a.status().drops['Rate überschritten'] > 0);
  c.add(5000);
  a.setMode('A'); a.recordingStart(9); a.setMode('B');
  assert.equal(a.status().active, 'A', 'B während Aufnahme nicht einschaltbar');
  a.ownerGone(5);
  assert.equal(a.admitLive(5, dec()).ok, false, 'Trainerfenster beendet ⇒ keine Rolle mehr');
});

test('V6-S3 IPC-Grenzen (S9): Einstellungswert, Protokolleintrag, Profilgröße; Sicherung gesamt und Schreibabschnitt begrenzt', () => {
  assert.doesNotThrow(() => checkCall('setMeta', ['k', { a: 1 }]));
  assert.throws(() => checkCall('setMeta', ['k', 'x'.repeat(LIMITS.metaBytes + 1)]), /ungültig/);
  assert.throws(() => checkCall('appendLog', [{ m: 'x'.repeat(LIMITS.logBytes) }]), /ungültig/);
  assert.throws(() => checkCall('putProfiles', [[{ key: 'p', blob: 'x'.repeat(LIMITS.profileBytes) }]]), /ungültig/);
  assert.ok(LIMITS.backupTotal <= 512 * 1048576, 'Sicherung bleibt unter der Textgrenze von V8');
  assert.ok(LIMITS.lockMs > 0 && LIMITS.lockMs <= 300000);
});

test('V6-S4 Coach: Handlung mit unzulässiger Form oder Kennung verworfen; Flut von Entscheidungen begrenzt', async () => {
  let t = 0;
  const s = new CoachSession({ compute: async () => { throw new Error('nicht nötig'); }, speak: () => {}, cancelSpeech: () => {}, onHand: async () => {}, onUpdate: () => {}, now: () => t });
  await s.onEvent({ v: 1, type: 'acted', decisionId: 'd1', action: { t: 'fold', a: 0, coach: 'x' } });
  await s.onEvent({ v: 1, type: 'acted', decisionId: 'd1', action: { t: 'zaubern', a: 0 } });
  await s.onEvent({ v: 1, type: 'acted', decisionId: 'd'.repeat(500), action: { t: 'fold', a: 0 } });
  assert.equal(s.stats.rejected, 3); assert.equal(s.stats.acted, 0);
  await s.onEvent({ v: 1, type: 'acted', decisionId: 'd1', action: { t: 'call', a: 100 } });
  assert.equal(s.stats.acted, 1);
  for (let i = 0; i < 70; i++) await s.onEvent({ v: 1, type: 'decision', decisionId: `f${i}`, handId: 'h' });
  assert.ok(s.stats.rejected >= 3 + 20, 'mehr als 50 Entscheidungen je Sekunde werden verworfen');
  t += 2000;
  await s.onEvent({ v: 1, type: 'acted', decisionId: 'neu', action: { t: 'check', a: 0 } });
  assert.ok(s.stats.acted > 1);
});

test('V6-S5 Ressourcen (R2/R3/R4): gzip-Entpackgröße begrenzt, Importgrenze unter der Textgrenze, PokerTH-Zeilengrenzen', async () => {
  const { gzipSync } = await import('node:zlib');
  const { gunzipText } = await import('../../src/data/jsonl.js');
  const { IMPORT_LIMITS } = await import('../../src/memory/import-history.js');
  const { MAX_ROWS } = await import('../../src/data/adapters/pokerth-reader.js');
  const bomb = gzipSync(Buffer.alloc(3 * 1048576, 32)); // 3 MB Leerzeichen ⇒ wenige KB komprimiert
  assert.ok(bomb.length < 20000);
  await assert.rejects(gunzipText(new Uint8Array(bomb), 1048576), /größer als 1 MB/);
  assert.equal((await gunzipText(new Uint8Array(gzipSync(Buffer.from('ok'))), 1048576)), 'ok');
  assert.ok(IMPORT_LIMITS.maxBytes <= 400 * 1048576);
  assert.ok(MAX_ROWS.actions > 0 && MAX_ROWS.hands > 0);
});

test('V6-S6 Prüfbefund H1: Schreibabschnitt nach Leerlaufgrenze verworfen; danach keine Schreibaufrufe dieses Fensters bis zum Abschluss', async () => {
  const { mkdtempSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const { createDbService } = await import('../../src/memory/backends/ipc-server.js');
  const svc = createDbService({ dir: mkdtempSync(join(tmpdir(), 'pai-lock-')), lockMs: 60 });
  const tok = await svc.handle(1, 'lockBegin', []);
  assert.ok(tok.ok);
  assert.ok((await svc.handle(1, 'setMeta', ['a', 1])).ok, 'Schreiben im Abschnitt');
  await new Promise((r) => setTimeout(r, 150));
  const late = await svc.handle(1, 'setMeta', ['b', 2]);
  assert.equal(late.ok, false); assert.match(late.error.message, /Zeitgrenze/);
  const end = await svc.handle(1, 'lockEnd', [tok.value, true]);
  assert.equal(end.ok, false); assert.match(end.error.message, /Zeitgrenze/);
  assert.equal((await svc.handle(1, 'getMeta', ['b'])).value, null, 'nichts nach Ablauf gespeichert');
  assert.equal((await svc.handle(2, 'getMeta', ['a'])).value, null, 'Inhalt des verworfenen Abschnitts zurückgerollt');
  assert.ok((await svc.handle(1, 'setMeta', ['c', 3])).ok, 'nach Abschluss wieder möglich');
  await svc.close();
});

test('V6-S7 Umbenennen mit Wiederholung bei vorübergehend gesperrter Datei (Befund W-5): nur EBUSY/EPERM/EACCES, begrenzt', async () => {
  const { renameRetry, RM_RETRY } = await import('../../src/memory/backends/fs-retry.js');
  const err = (code) => Object.assign(new Error(code), { code });
  const waits = [];
  let n = 0;
  renameRetry('a', 'b', { rename: () => { if (++n < 3) throw err(n === 1 ? 'EPERM' : 'EBUSY'); }, wait: (ms) => waits.push(ms) });
  assert.equal(n, 3); assert.deepEqual(waits, [50, 100]);
  n = 0;
  assert.throws(() => renameRetry('a', 'b', { rename: () => { n++; throw err('ENOENT'); }, wait: () => {} }), /ENOENT/);
  assert.equal(n, 1); // anderer Fehler: kein zweiter Versuch
  n = 0;
  assert.throws(() => renameRetry('a', 'b', { tries: 4, rename: () => { n++; throw err('EACCES'); }, wait: () => {} }), /EACCES/);
  assert.equal(n, 4); // begrenzt, letzter Fehler unverändert
  assert.equal(RM_RETRY.force, true); assert.ok(RM_RETRY.maxRetries >= 3);
  // echter Lauf: Datei ersetzen
  const { mkdtempSync, writeFileSync, readFileSync } = await import('node:fs');
  const { join } = await import('node:path'); const { tmpdir } = await import('node:os');
  const d = mkdtempSync(join(tmpdir(), 'pai-ren-')); writeFileSync(join(d, 'x.tmp'), 'neu'); writeFileSync(join(d, 'x'), 'alt');
  renameRetry(join(d, 'x.tmp'), join(d, 'x'));
  assert.equal(readFileSync(join(d, 'x'), 'utf8'), 'neu');
});
