// PAI 0.6.0 – Aufzeichnungsformat pai.aufzeichnung/2 (AP5/B4): eigene SQLite-Datei je Aufnahme, PNG-Bytes, Prüfkette, Grenzen mit
// kontrolliertem Ende, Wiederherstellung nach echtem Prozessabbruch (SIGKILL), Manipulation erkannt, keine Auswertung während der Aufnahme.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { RecordingStore, REC_LIMITS } from '../../src/capture/rec-store.js';
import { encodePng } from '../../src/vision/png.js';

const png = (k = 0, w = 32, h = 20) => { const d = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < d.length; i += 4) { d[i] = (i + k * 7) & 255; d[i + 1] = k & 255; d[i + 2] = 99; d[i + 3] = 255; } return encodePng({ width: w, height: h, data: d }); };
const dir = () => mkdtempSync(join(tmpdir(), 'pai-rec-'));

test('V6-RF1 Schreiben, Abschließen, Lesen Bild für Bild, Prüfkette; Lesen während der Aufnahme verweigert', () => {
  const st = new RecordingStore(dir());
  const { id } = st.create({ trainer: 'Test' });
  for (let i = 0; i < 12; i++) assert.ok(st.append(id, { t: i * 500, png: png(i), w: 32, h: 20 }).ok);
  assert.throws(() => st.frame(id, 0), /läuft noch/);
  const info = st.finish(id);
  assert.equal(info.status, 'abgeschlossen'); assert.equal(info.frames, 12); assert.equal(info.format, 'pai.aufzeichnung/2');
  const v = st.verify(id);
  assert.ok(v.ok); assert.equal(v.frames, 12); assert.equal(v.chain, info.chain);
  assert.deepEqual(st.times(id), Array.from({ length: 12 }, (_, i) => i * 500));
  assert.deepEqual(st.frame(id, 3).png, Buffer.from(png(3)));
  assert.equal(st.frame(id, 12), null);
  st.closeReaders();
});

test('V6-RF2 Grenzen: kein PNG, Zeit rückwärts, Bildzahl, Dauer, Dateigröße, Speicherplatz ⇒ gemeldet, Ende kontrolliert', () => {
  const lim = { ...REC_LIMITS, frames: 3, durationMs: 10000, fileBytes: 10 * 1024 * 1024, reserveBytes: 1000 };
  let free = 1e12;
  const st = new RecordingStore(dir(), { limits: lim, freeBytes: () => free });
  const { id } = st.create({ trainer: 'Test' });
  assert.equal(st.append(id, { t: 0, png: new Uint8Array(100), w: 1, h: 1 }).reason, 'kein PNG-Bild');
  assert.ok(st.append(id, { t: 100, png: png(1), w: 32, h: 20 }).ok);
  assert.equal(st.append(id, { t: 50, png: png(2), w: 32, h: 20 }).reason, 'Zeitstempel ungültig');
  assert.match(st.append(id, { t: 20000, png: png(2), w: 32, h: 20 }).reason, /Höchstdauer/);
  free = 500;
  const r = st.append(id, { t: 200, png: png(2), w: 32, h: 20 });
  assert.equal(r.stop, true); assert.match(r.reason, /Speicherplatz knapp/);
  free = 1e12;
  assert.ok(st.append(id, { t: 300, png: png(3), w: 32, h: 20 }).ok);
  assert.ok(st.append(id, { t: 400, png: png(4), w: 32, h: 20 }).ok);
  assert.match(st.append(id, { t: 500, png: png(5), w: 32, h: 20 }).reason, /Höchstzahl/);
  assert.equal(st.finish(id).frames, 3);
  assert.throws(() => new RecordingStore(dir(), { freeBytes: () => 10 }).create({ trainer: 'x' }), /Speicherplatz/);
});

test('V6-RF3 Prozessabbruch (SIGKILL) während der Aufnahme ⇒ Wiederherstellung aller vollständigen Bilder, Prüfkette gültig', async () => {
  const d = dir();
  const script = join(d, 'schreiber.mjs');
  writeFileSync(script, `import { RecordingStore } from ${JSON.stringify(new URL('../../src/capture/rec-store.js', import.meta.url).href)};
import { encodePng } from ${JSON.stringify(new URL('../../src/vision/png.js', import.meta.url).href)};
const st = new RecordingStore(${JSON.stringify(d)});
const { id } = st.create({ trainer: 'Abbruch' });
process.stdout.write(id + '\\n');
let i = 0; const w = 64, h = 40;
setInterval(() => { const px = new Uint8ClampedArray(w * h * 4).map((_, j) => (j * 31 + i) & 255); st.append(id, { t: i * 100, png: encodePng({ width: w, height: h, data: px }), w, h }); i++; if (i % 10 === 0) process.stdout.write('n' + i + '\\n'); }, 5);`);
  const ch = spawn(process.execPath, [script], { stdio: ['ignore', 'pipe', 'inherit'] });
  let out = '';
  await new Promise((res) => ch.stdout.on('data', (b) => { out += b; if (/n40\n/.test(out)) res(); }));
  ch.kill('SIGKILL');
  await new Promise((res) => ch.on('exit', res));
  const id = out.split('\n')[0];
  const st = new RecordingStore(d);
  const before = st.info(id);
  assert.equal(before.status, 'läuft', 'nach Abbruch als unvollständig erkennbar');
  const r = st.recover(id);
  assert.equal(r.status, 'wiederhergestellt'); assert.ok(r.frames >= 40, `${r.frames} Bilder`);
  const v = st.verify(id);
  assert.ok(v.ok, v.reason); assert.equal(v.frames, r.frames);
  assert.equal(st.recover(id).changed, false, 'zweite Wiederherstellung ändert nichts');
});

test('V6-RF4 Manipulation eines Bildes oder der Reihenfolge wird erkannt', () => {
  const d = dir(), st = new RecordingStore(d);
  const { id } = st.create({ trainer: 'Test' });
  for (let i = 0; i < 5; i++) st.append(id, { t: i, png: png(i), w: 32, h: 20 });
  st.finish(id);
  const db = new DatabaseSync(st.path(id));
  const other = Buffer.from(png(9));
  db.prepare('UPDATE frames SET png = ? WHERE seq = 2').run(other);
  db.close();
  const v = st.verify(id);
  assert.equal(v.ok, false); assert.match(v.reason, /Prüfsumme Bild 2/);
  assert.throws(() => st.frame(id, 2), /Prüfsumme/);
  st.closeReaders();
});

test('V6-RF5 Aufnahme ohne Bildschirmfreigabe (Befund W-1): leere Aufzeichnung verworfen, Meldung verständlich, Zustand inaktiv', async () => {
  const { ScreenRecorder } = await import('../../src/capture/recorder.js');
  const orig = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const refuse = async () => { const e = new Error('Invalid capture constraints'); e.name = 'AbortError'; throw e; };
  Object.defineProperty(globalThis, 'navigator', { value: { mediaDevices: { getDisplayMedia: refuse } }, configurable: true, writable: true });
  try {
    const calls = [];
    const sink = { open: async () => { calls.push('open'); }, append: async () => ({ ok: true }), finish: async () => { calls.push('finish'); }, discard: async () => { calls.push('discard'); } };
    const r = new ScreenRecorder({ sink });
    await assert.rejects(() => r.start('Test'), (e) => /Bildschirmfreigabe nicht erteilt/.test(e.message) && /AbortError/.test(e.message) && e.cause && e.cause.name === 'AbortError');
    assert.deepEqual(calls, ['open', 'discard']); // Datei vor der Freigabe geöffnet (V-G1), ohne Freigabe wieder entfernt
    assert.equal(r.state, 'inaktiv');
    // Senke ohne „discard“ (z. B. älterer Aufrufer): abschließen statt verwerfen, weiterhin verständliche Meldung
    const calls2 = [];
    const r2 = new ScreenRecorder({ sink: { open: async () => { calls2.push('open'); }, append: async () => ({ ok: true }), finish: async () => { calls2.push('finish'); } } });
    await assert.rejects(() => r2.start('Test'), /Bildschirmfreigabe nicht erteilt/);
    assert.deepEqual(calls2, ['open', 'finish']);
    // scheitert schon das Öffnen der Datei, wird die Freigabe gar nicht angefragt
    let asked = false;
    globalThis.navigator.mediaDevices.getDisplayMedia = async () => { asked = true; throw new Error('nicht erwartet'); };
    const r3 = new ScreenRecorder({ sink: { open: async () => { throw new Error('Aufzeichnen nur in Betriebsart A'); }, finish: async () => {} } });
    await assert.rejects(() => r3.start('Test'), /Betriebsart A/);
    assert.equal(asked, false);
  } finally { if (orig) Object.defineProperty(globalThis, 'navigator', orig); else delete globalThis.navigator; }
});

test('V6-RF6 Bildgrenze der Aufnahme = Grenze des Aufzeichnungsformats (Befund W-6: nicht 3600 = 30 Minuten bei 2 Bildern/s)', async () => {
  const { ScreenRecorder } = await import('../../src/capture/recorder.js');
  const { MAX_FRAMES } = await import('../../src/vision/recording.js');
  assert.equal(new ScreenRecorder({}).maxFrames, MAX_FRAMES);
  assert.equal(MAX_FRAMES, REC_LIMITS.frames);
  assert.ok(MAX_FRAMES >= 4 * 3600, 'eine Stunde mit 4 Bildern je Sekunde muss möglich sein');
  assert.equal(new ScreenRecorder({ maxFrames: 10 }).maxFrames, 10);
  assert.equal(new ScreenRecorder({ maxFrames: 10 ** 9 }).maxFrames, MAX_FRAMES);
});
