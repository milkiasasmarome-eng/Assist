// K2 (Windows M5/M6/M8, übernommen aus der Gegenprüfung) – Regressionstest: Ausschnitt der Aufnahme bleibt für jede Stromgröße (physische Pixel, beliebige Windows-Skalierung) und jeden
// Prozentbereich innerhalb des Bildes; ohne Bereich wird das ganze Bild übernommen. Ruft den echten ScreenRecorder.grab() auf.
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { ScreenRecorder } = await import(new URL('../../src/capture/recorder.js', import.meta.url));
function grab(W, H, region) {
  const calls = [];
  const r = new ScreenRecorder({ region, sink: { append: async () => ({ ok: true, frames: 1, bytes: 1 }) } });
  Object.assign(r, { state: 'läuft', t0: performance.now(), rec: { frames: { length: 0 } }, onState: () => {}, video: { videoWidth: W, videoHeight: H },
    canvas: { toDataURL: () => 'data:image/png;base64,iVBORw0KGgo=' },
    ctx: { drawImage: (...a) => calls.push(a), getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4).fill(255) }) } });
  r.grab();
  const [, sx, sy, sw, sh] = calls[0];
  return { sx, sy, sw, sh };
}
test('W-B1 Bereich nie außerhalb des Bildes (ganzzahlige und gebrochene Prozente, ungerade Größen)', () => {
  const sizes = [[1366, 768], [1283, 1023], [1366, 741], [1600, 1000], [1920, 1200], [2240, 1400], [3840, 2160], [7, 5]];
  const pct = [0, 0.5, 1, 12.5, 25, 33.3, 49.5, 50, 66.7, 74.5, 75, 99, 99.5];
  for (const [W, H] of sizes) for (const x of pct) for (const w of [0.5, 1, 25, 50, 50.5, 75, 99.5, 100]) {
    if (x + w > 100) continue;
    const g = grab(W, H, { x: x / 100, y: x / 100, w: w / 100, h: w / 100 });
    assert.ok(g.sx >= 0 && g.sw >= 1 && g.sx + g.sw <= W, `${W}×${H} x=${x} w=${w}: ${g.sx}+${g.sw}`);
    assert.ok(g.sy >= 0 && g.sh >= 1 && g.sy + g.sh <= H, `${W}×${H} y=${x} h=${w}: ${g.sy}+${g.sh}`);
  }
  assert.deepEqual(grab(1366, 768, null), { sx: 0, sy: 0, sw: 1366, sh: 768 });
  assert.deepEqual(grab(1366, 768, { x: 0.25, y: 0, w: 0.75, h: 1 }), { sx: 342, sy: 0, sw: 1024, sh: 768 }); // vorher sw 1025 (L-Befund)
});
