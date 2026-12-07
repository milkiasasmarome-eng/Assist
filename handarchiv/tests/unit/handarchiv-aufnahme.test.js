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
// K2 (M7-a): Zeichenfläche mit Pixelzugriff; die Pixel hängen von der Bildgröße ab (zur Prüfung der Reihenfolge)
function fakeCtx(log) {
  return {
    drawImage: () => log.push('draw'),
    getImageData: (x, y, w, h) => { log.push('getImageData'); const d = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < d.length; i += 4) { d[i] = (i * 7) & 255; d[i + 1] = w & 255; d[i + 2] = h & 255; d[i + 3] = 255; } return { width: w, height: h, data: d }; },
  };
}
const ticks = (ms = 30) => new Promise((res) => setTimeout(res, ms));

function running(sink, log, { lossless = true } = {}) {
  const r = new ScreenRecorder({ sink, fps: 2 });
  Object.assign(r, { state: 'läuft', video: { videoWidth: 8, videoHeight: 4 }, canvas: fakeCanvas(log), ctx: fakeCtx(log), rec: { frames: { length: 0 } }, t0: performance.now(), lossless });
  return r;
}

test('HA-C1 Aufnahme: Pixel werden im selben Takt festgehalten und verlustfrei kodiert übergeben (kein toBlob, keine Leerlaufabhängigkeit)', async () => {
  const { decodePng } = await import('../../src/vision/png.js');
  const log = [], appended = [];
  const sink = { append: async (t, png, w, h) => { appended.push({ t, png, w, h }); return { ok: true, frames: appended.length, bytes: appended.length * png.length }; } };
  const r = running(sink, log);
  assert.equal(r.lossless, true);
  r.grab();
  // synchron im Takt: zeichnen und Pixel lesen; kodiert wird danach ohne toBlob/toDataURL (K2, M7-a)
  assert.deepEqual(log, ['draw', 'getImageData']);
  assert.equal(r.inflight, 1);
  await ticks();
  assert.equal(appended.length, 1);
  const img = decodePng(appended[0].png), ref = fakeCtx([]).getImageData(0, 0, 8, 4);
  assert.equal(appended[0].png[25], 2, 'RGB');
  assert.deepEqual([...img.data], [...ref.data], 'pixelgleich');
  assert.equal(appended[0].w, 8); assert.equal(appended[0].h, 4);
  assert.equal(r.inflight, 0); assert.equal(r.status().frames, 1); assert.equal(r.skipped, 0); assert.equal(r.status().fallbacks, 0);
  // Reihenfolge: ein großes Bild (langsame Kodierung) vor einem kleinen bleibt vorn – die Aufzeichnung verlangt steigende Zeiten
  r.video = { videoWidth: 640, videoHeight: 360 }; r.grab();
  await ticks(2);
  r.video = { videoWidth: 8, videoHeight: 4 }; r.grab();
  await ticks(200);
  assert.deepEqual(appended.slice(1).map((a) => a.w), [640, 8]);
  assert.ok(appended[1].t <= appended[2].t);
  // ohne verlustfreien Kodierer (alter Weg): weiterhin synchron mit toDataURL
  const log2 = [], app2 = [];
  const r2 = running({ append: async (t, png) => { app2.push(png); return { ok: true, frames: app2.length, bytes: 1 }; } }, log2, { lossless: false });
  r2.grab();
  assert.deepEqual(log2, ['draw', 'toDataURL image/png']);
  await ticks();
  assert.deepEqual([...app2[0]], [...PNG_1x1]);
});

test('HA-C2 Aufnahme: höchstens 2 Bilder unterwegs, weitere sichtbar als übersprungen gezählt; Kodierfehler ⇒ sichtbarer Rückfall bzw. Ende', async () => {
  const log = [], pending = [];
  const sink = { append: () => new Promise((res) => pending.push(res)), finish: async () => ({ ok: true }) };
  const r = running(sink, log);
  r.grab(); r.grab(); r.grab();
  assert.equal(r.inflight, 2); assert.equal(r.skipped, 1);
  await ticks();
  assert.equal(pending.length, 1, 'angehängt wird nacheinander');
  pending[0]({ ok: true, frames: 1, bytes: 10 });
  await ticks();
  assert.equal(pending.length, 2);
  pending[1]({ ok: false, stop: false, reason: 'Zeitstempel ungültig' });
  await ticks();
  assert.equal(r.inflight, 0); assert.equal(r.status().frames, 1); assert.equal(r.skipped, 2);
  // Kodierer scheitert ⇒ Rückfall auf toDataURL der festgehaltenen Pixel, sichtbar gezählt, Bild nicht verloren
  const app3 = [];
  const r3 = running({ append: async (t, png) => { app3.push(png); return { ok: true, frames: app3.length, bytes: 1 }; } }, []);
  r3.ctx.getImageData = (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(3) }); // ungültige Pixeldaten
  r3._canvasOf = () => fakeCanvas([]);
  r3.grab(); await ticks();
  assert.equal(app3.length, 1); assert.deepEqual([...app3[0]], [...PNG_1x1]); assert.equal(r3.status().fallbacks, 1);
  // leere Fläche im alten Weg: toDataURL liefert „data:,“ ⇒ Aufnahme endet mit Grund statt still Bilder zu verlieren
  const r2 = running({ append: async () => ({ ok: true }), finish: async () => ({ ok: true }) }, [], { lossless: false });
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
