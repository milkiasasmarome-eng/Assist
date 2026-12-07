// Handarchiv – Aufnahme: PNG-Kodierung ohne Abhängigkeit von Leerlaufphasen der Seite (L-H20). Ersatz-Canvas/-Video, kein Bildschirm.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ScreenRecorder, pngBytes } from '../../src/capture/recorder.js';

// kleinstes gültiges PNG (1×1, grau) als Kodierergebnis des Ersatz-Canvas
const PNG_1x1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNoAAAAggCBd81ytgAAAABJRU5ErkJggg==', 'base64');

function fakeCanvas(log) {
  return {
    width: 0, height: 0,
    getContext: () => ({ drawImage: () => log.push('draw') }),
    toDataURL: (type) => { log.push(`toDataURL ${type}`); return `data:image/png;base64,${PNG_1x1.toString('base64')}`; },
    toBlob: () => { throw new Error('toBlob darf nicht benutzt werden (L-H20)'); },
  };
}

function running(sink, log) {
  const r = new ScreenRecorder({ sink, fps: 2 });
  Object.assign(r, { state: 'läuft', video: { videoWidth: 8, videoHeight: 4 }, canvas: fakeCanvas(log), rec: { frames: { length: 0 } }, t0: performance.now() });
  return r;
}

test('HA-C1 Aufnahme: jedes Bild wird im selben Takt kodiert und übergeben (kein toBlob, keine Leerlaufabhängigkeit)', async () => {
  const log = [], appended = [];
  const sink = { append: async (t, png, w, h) => { appended.push({ t, png, w, h }); return { ok: true, frames: appended.length, bytes: appended.length * png.length }; } };
  const r = running(sink, log);
  r.grab();
  // synchron: die Senke hat das Bild erhalten, bevor grab() zurückkehrt – ohne auf eine Leerlaufphase zu warten
  assert.equal(appended.length, 1);
  assert.deepEqual([...appended[0].png], [...PNG_1x1]);
  assert.equal(appended[0].w, 8); assert.equal(appended[0].h, 4);
  assert.deepEqual(log, ['draw', 'toDataURL image/png']);
  await new Promise((res) => setImmediate(res));
  assert.equal(r.inflight, 0); assert.equal(r.status().frames, 1); assert.equal(r.skipped, 0);
});

test('HA-C2 Aufnahme: höchstens 2 Bilder unterwegs, weitere sichtbar als übersprungen gezählt; Kodierfehler beendet sichtbar', async () => {
  const log = [], pending = [];
  const sink = { append: () => new Promise((res) => pending.push(res)), finish: async () => ({ ok: true }) };
  const r = running(sink, log);
  r.grab(); r.grab(); r.grab();
  assert.equal(pending.length, 2); assert.equal(r.inflight, 2); assert.equal(r.skipped, 1);
  pending[0]({ ok: true, frames: 1, bytes: 10 }); pending[1]({ ok: false, stop: false, reason: 'Zeitstempel ungültig' });
  await new Promise((res) => setImmediate(res));
  assert.equal(r.inflight, 0); assert.equal(r.status().frames, 1); assert.equal(r.skipped, 2);
  // leere Fläche: toDataURL liefert „data:,“ ⇒ Aufnahme endet mit Grund statt still Bilder zu verlieren
  const r2 = running({ append: async () => ({ ok: true }), finish: async () => ({ ok: true }) }, []);
  r2.canvas.toDataURL = () => 'data:,';
  let reason = null; r2.stop = async (why) => { reason = why; r2.state = 'inaktiv'; return null; };
  r2.grab();
  assert.match(String(reason), /kein PNG-Bild/);
});

test('HA-C3 pngBytes: Base64-Weg mit und ohne Uint8Array.fromBase64 liefert dieselben Bytes', () => {
  const c = fakeCanvas([]);
  const a = pngBytes(c);
  assert.ok(a instanceof Uint8Array); assert.deepEqual([...a], [...PNG_1x1]);
  const had = Object.getOwnPropertyDescriptor(Uint8Array, 'fromBase64');
  Object.defineProperty(Uint8Array, 'fromBase64', { value: (s) => new Uint8Array(Buffer.from(s, 'base64')), configurable: true, writable: true });
  try { assert.deepEqual([...pngBytes(c)], [...PNG_1x1]); } finally { if (had) Object.defineProperty(Uint8Array, 'fromBase64', had); else delete Uint8Array.fromBase64; }
});
