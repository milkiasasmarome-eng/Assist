// PNG-Kodierung/-Dekodierung (RGBA, 8 Bit, nicht interlaced) – Node (zlib). Im Handarchiv auch Laufzeitbaustein: Bilder der Aufzeichnungsdatei
// (pai.aufzeichnung/2, PNG aus Chromium) werden in der Offline-Auswertung damit dekodiert. Ursprung: tests/vision/png.js (Ausgangsprojekt).
import { deflateSync } from 'node:zlib';
const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
export function encodePng(img) {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(img.width, 0); ihdr.writeUInt32BE(img.height, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((img.width * 4 + 1) * img.height);
  for (let y = 0; y < img.height; y++) { raw[y * (img.width * 4 + 1)] = 0; Buffer.from(img.data.buffer, img.data.byteOffset + y * img.width * 4, img.width * 4).copy(raw, y * (img.width * 4 + 1) + 1); }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/** Minimaler PNG-Decoder (8 Bit, RGB/RGBA/Graustufen, nicht interlaced) → { width, height, data: RGBA }. Laufzeitbaustein der
 * Offline-Auswertung: Eingaben stammen aus eigenen Aufzeichnungen oder Importen, daher Größen- und Längenprüfung (MAX_PIXELS). */
import { inflateSync } from 'node:zlib';
export const MAX_PIXELS = 7680 * 4320;
export function decodePng(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input.buffer, input.byteOffset, input.byteLength);
  if (buf.length < 33 || buf.readUInt32BE(0) !== 0x89504e47) throw new Error('kein PNG');
  let off = 8, w = 0, h = 0, depth = 0, ctype = 0, inter = 0; const idat = []; let pal = null;
  while (off < buf.length) {
    if (off + 12 > buf.length) throw new Error('PNG unvollständig');
    const len = buf.readUInt32BE(off), type = buf.toString('ascii', off + 4, off + 8);
    if (off + 12 + len > buf.length) throw new Error('PNG unvollständig');
    const d = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); depth = d[8]; ctype = d[9]; inter = d[12]; }
    else if (type === 'PLTE') pal = d;
    else if (type === 'IDAT') idat.push(d);
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  if (depth !== 8 || inter) throw new Error(`PNG-Format nicht unterstützt (Tiefe ${depth}, interlaced ${inter})`);
  if (!(w > 0 && h > 0 && w * h <= MAX_PIXELS)) throw new Error('PNG-Größe ungültig oder zu groß');
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ctype];
  if (!ch || (ctype === 3 && !pal)) throw new Error('PNG-Farbtyp nicht unterstützt');
  const stride = w * ch;
  const raw = inflateSync(Buffer.concat(idat), { maxOutputLength: (stride + 1) * h });
  if (raw.length < (stride + 1) * h) throw new Error('PNG-Bilddaten unvollständig');
  const out = new Uint8ClampedArray(w * h * 4);
  let prev = new Uint8Array(stride), cur = new Uint8Array(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i++) {
      const a = i >= ch ? cur[i - ch] : 0, b = prev[i], c = i >= ch ? prev[i - ch] : 0;
      let v = line[i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      cur[i] = v & 255;
    }
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4, i = x * ch;
      if (ctype === 2 || ctype === 6) { out[o] = cur[i]; out[o + 1] = cur[i + 1]; out[o + 2] = cur[i + 2]; out[o + 3] = ctype === 6 ? cur[i + 3] : 255; }
      else if (ctype === 3) { const p = cur[i] * 3; out[o] = pal[p]; out[o + 1] = pal[p + 1]; out[o + 2] = pal[p + 2]; out[o + 3] = 255; }
      else { out[o] = out[o + 1] = out[o + 2] = cur[i]; out[o + 3] = ctype === 4 ? cur[i + 1] : 255; }
    }
    [prev, cur] = [cur, prev];
  }
  return { width: w, height: h, data: out };
}
