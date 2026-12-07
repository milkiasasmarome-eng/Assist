// Korrekturrahmen K2 (M7-a) – verlustfreie PNG-Kodierung beim Erfassen. Chromium liefert mit toDataURL('image/png') immer RGBA und
// komprimiert auf Geschwindigkeit eingestellt. Dieselben Pixel als RGB (wenn Alpha überall 255 ist), Filter 0 und Deflate brauchen
// rund 38–42 % weniger Platz (gemessen an den Entwicklungsaufnahmen p5 und D2b, jedes Bild pixelgleich, Auswertung identisch).
// Das Aufzeichnungsformat bleibt unverändert (pai.aufzeichnung/2 speichert PNG-Bytes; decodePng liest RGB und RGBA).
// Läuft im Renderer und in Node (CompressionStream, Response), ohne Abhängigkeiten. Keine Analyse, keine Bildveränderung.

const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function crc32(parts) {
  let c = 0xffffffff;
  for (const p of parts) for (let i = 0; i < p.length; i++) c = CRC[(c ^ p[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
const ascii = (s) => Uint8Array.from(s, (ch) => ch.charCodeAt(0));
const u32 = (v) => new Uint8Array([(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]);
function chunk(type, data) { const t = ascii(type); return [u32(data.length), t, data, u32(crc32([t, data]))]; }

/** zlib-Deflate (RFC 1950, wie im PNG-Datenblock verlangt) über die Streams-API. */
async function deflate(bytes) {
  const cs = new CompressionStream('deflate');
  const w = cs.writable.getWriter();
  w.write(bytes).catch(() => {}); w.close().catch(() => {});
  return new Uint8Array(await new Response(cs.readable).arrayBuffer());
}

/**
 * Bild (RGBA, z. B. ImageData) verlustfrei als PNG kodieren: RGB bei vollständig deckendem Bild, sonst RGBA; Filter 0; Deflate.
 * @param {{ width: number, height: number, data: Uint8Array|Uint8ClampedArray }} img
 * @returns {Promise<Uint8Array>}
 */
export async function encodePngLossless(img) {
  const { width: w, height: h, data } = img || {};
  if (!(Number.isInteger(w) && Number.isInteger(h) && w > 0 && h > 0) || !data || data.length !== w * h * 4) throw new Error('ungültige Bilddaten');
  let opaque = true;
  for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) { opaque = false; break; }
  const ch = opaque ? 3 : 4, stride = w * ch, raw = new Uint8Array((stride + 1) * h);
  if (opaque) {
    for (let y = 0, o = 0, p = 0; y < h; y++) { raw[o++] = 0; for (let x = 0; x < w; x++, p += 4) { raw[o++] = data[p]; raw[o++] = data[p + 1]; raw[o++] = data[p + 2]; } }
  } else for (let y = 0; y < h; y++) raw.set(data.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  const ihdr = new Uint8Array(13);
  ihdr.set(u32(w), 0); ihdr.set(u32(h), 4); ihdr[8] = 8; ihdr[9] = opaque ? 2 : 6; // 8 Bit, RGB bzw. RGBA, Kompression 0, Filter 0, ohne Interlace
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), ...chunk('IHDR', ihdr), ...chunk('IDAT', await deflate(raw)), ...chunk('IEND', new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/** true, wenn die Umgebung den Kodierer ausführen kann (sonst bleibt es bei toDataURL). */
export const losslessAvailable = () => typeof CompressionStream === 'function' && typeof Response === 'function';
