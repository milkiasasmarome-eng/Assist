// Modul 06 (0.5.1): Vorverarbeitung des Protokollbereichs für die Texterkennung und Aufruf der OCR (tesseract.js, Apache-2.0, im Paket
// unter vendor/tesseract; ohne Netz). Unabhängig von Browser/Node: der Aufrufer übergibt den OCR-Arbeiter (createWorker) bzw. erhält
// die vorverarbeiteten Pixel. Vorverarbeitung (Machbarkeitsnachweis R5/R6): hellster Farbkanal (weiße und farbige Schrift gleich hell
// auf dunklem Grund), Kontrast gestreckt, invertiert, 3-fach vergrößert (bilinear).
import { toPixels } from './image.js';

export const LOG_SCALE = 3;

/** @returns {{width:number, height:number, data:Uint8ClampedArray}} RGBA */
export function prepLog(img, rect, { scale = LOG_SCALE, lo = 100, gain = 2.2 } = {}) {
  const p = toPixels(img, rect);
  const W = p.w * scale, H = p.h * scale, d = new Uint8ClampedArray(W * H * 4);
  const lum = (x, y) => { const k = ((p.y0 + y) * img.width + p.x0 + x) * 4; return Math.max(img.data[k], img.data[k + 1], img.data[k + 2]); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const fx = x / scale, fy = y / scale, x0 = Math.min(p.w - 2, Math.floor(fx)), y0 = Math.min(p.h - 2, Math.floor(fy)), ax = fx - x0, ay = fy - y0;
    const v = (1 - ay) * ((1 - ax) * lum(x0, y0) + ax * lum(x0 + 1, y0)) + ay * ((1 - ax) * lum(x0, y0 + 1) + ax * lum(x0 + 1, y0 + 1));
    const g = 255 - Math.max(0, Math.min(255, (v - lo) * gain)), k = (y * W + x) * 4;
    d[k] = d[k + 1] = d[k + 2] = g; d[k + 3] = 255;
  }
  return { width: W, height: H, data: d };
}

/**
 * Rohpixel (RGB) des Protokollbereichs – Vergleichsschlüssel: Ist der Ausschnitt eines Bildes byte-gleich mit dem des vorigen Bildes,
 * übernimmt die Auswertung dessen Texterkennung, statt sie erneut auszuführen (gleiche Eingabe ⇒ gleiche Zeilen, L-H14).
 * @returns {Uint8Array}
 */
export function logCrop(img, rect) {
  const p = toPixels(img, rect), out = new Uint8Array(p.w * p.h * 3);
  let o = 0;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) { const k = ((p.y0 + y) * img.width + p.x0 + x) * 4; out[o++] = img.data[k]; out[o++] = img.data[k + 1]; out[o++] = img.data[k + 2]; }
  return out;
}

/** Byte-Gleichheit zweier Ausschnitte. */
export function sameCrop(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** Unkomprimiertes 24-Bit-BMP (für tesseract.js in Node, das Rohpixel nicht direkt annimmt). */
export function toBmp(im) {
  const rowLen = im.width * 3, pad = (4 - (rowLen % 4)) % 4, size = 54 + (rowLen + pad) * im.height, b = new Uint8Array(size), v = new DataView(b.buffer);
  b[0] = 0x42; b[1] = 0x4d; v.setUint32(2, size, true); v.setUint32(10, 54, true); v.setUint32(14, 40, true); v.setInt32(18, im.width, true); v.setInt32(22, -im.height, true);
  v.setUint16(26, 1, true); v.setUint16(28, 24, true); v.setUint32(34, (rowLen + pad) * im.height, true);
  let o = 54;
  for (let y = 0; y < im.height; y++) { for (let x = 0; x < im.width; x++) { const k = (y * im.width + x) * 4; b[o++] = im.data[k + 2]; b[o++] = im.data[k + 1]; b[o++] = im.data[k]; } o += pad; }
  return b;
}

/** OCR-Parameter (Textblock, Leerzeichen erhalten); einmal je Arbeiter setzen. */
export const OCR_PARAMS = Object.freeze({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });

/** Zeilen eines Bildes: worker.recognize(input) → nicht leere, getrimmte Zeilen. */
export async function readLogLines(worker, input) {
  const { data } = await worker.recognize(input);
  return data.text.split('\n').map((l) => l.trim()).filter(Boolean);
}
