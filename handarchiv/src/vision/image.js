// Modul 06 – Bildfunktionen auf ImageData-ähnlichen Objekten { width, height, data: Uint8ClampedArray (RGBA) }.
// Läuft in Node und im Browser ohne Abhängigkeiten. Rechtecke relativ (0..1) zum Bild, damit Profile unabhängig von Auflösung,
// Fenstergröße und Windows-Skalierung sind.

/** Relatives Rechteck {x,y,w,h} (0..1) → ganzzahlige Pixelgrenzen innerhalb des Bildes. */
export function toPixels(img, r) {
  // Toleranz gegen Gleitkommafehler (0,5075 · 800 = 405,99999 darf nicht zu Pixel 405 werden)
  const E = 1e-6;
  const x0 = Math.max(0, Math.floor(r.x * img.width + E)), y0 = Math.max(0, Math.floor(r.y * img.height + E));
  const x1 = Math.min(img.width, Math.ceil((r.x + r.w) * img.width - E)), y1 = Math.min(img.height, Math.ceil((r.y + r.h) * img.height - E));
  return { x0, y0, x1, y1, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) };
}

/** Graustufen-Ausschnitt (Float32, 0..1) eines relativen Rechtecks. */
export function grayCrop(img, r) {
  const p = toPixels(img, r);
  const out = new Float32Array(p.w * p.h);
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const i = ((p.y0 + y) * img.width + p.x0 + x) * 4;
    out[y * p.w + x] = (0.299 * img.data[i] + 0.587 * img.data[i + 1] + 0.114 * img.data[i + 2]) / 255;
  }
  return { w: p.w, h: p.h, v: out };
}

/** Mittlere Farbe (RGB 0..255) eines relativen Rechtecks. */
export function meanColor(img, r) {
  const p = toPixels(img, r);
  let s0 = 0, s1 = 0, s2 = 0, n = 0;
  for (let y = p.y0; y < p.y1; y++) for (let x = p.x0; x < p.x1; x++) { const i = (y * img.width + x) * 4; s0 += img.data[i]; s1 += img.data[i + 1]; s2 += img.data[i + 2]; n++; }
  return n ? [s0 / n, s1 / n, s2 / n] : [0, 0, 0];
}

/** Bilineare Skalierung eines Graustufenausschnitts (oder Teilbereichs davon) auf w×h. */
export function resize(g, w, h, sub = { x0: 0, y0: 0, x1: g.w, y1: g.h }) {
  const out = new Float32Array(w * h);
  const sw = sub.x1 - sub.x0, sh = sub.y1 - sub.y0;
  if (sw <= 0 || sh <= 0) return out;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const fx = sub.x0 + ((x + 0.5) * sw) / w - 0.5, fy = sub.y0 + ((y + 0.5) * sh) / h - 0.5;
    const xa = Math.max(0, Math.min(g.w - 1, Math.floor(fx))), ya = Math.max(0, Math.min(g.h - 1, Math.floor(fy)));
    const xb = Math.min(g.w - 1, xa + 1), yb = Math.min(g.h - 1, ya + 1);
    const ax = Math.min(1, Math.max(0, fx - xa)), ay = Math.min(1, Math.max(0, fy - ya));
    const v = (1 - ay) * ((1 - ax) * g.v[ya * g.w + xa] + ax * g.v[ya * g.w + xb]) + ay * ((1 - ax) * g.v[yb * g.w + xa] + ax * g.v[yb * g.w + xb]);
    out[y * w + x] = v;
  }
  return out;
}

/** Otsu-Schwelle (0..1) eines Graustufenvektors. */
export function otsu(v) {
  const hist = new Float64Array(64);
  for (const x of v) hist[Math.min(63, Math.max(0, Math.floor(x * 64)))]++;
  const n = v.length;
  let sum = 0; for (let i = 0; i < 64; i++) sum += i * hist[i];
  let sB = 0, wB = 0, best = 0, th = 32;
  for (let i = 0; i < 64; i++) {
    wB += hist[i]; if (!wB) continue;
    const wF = n - wB; if (!wF) break;
    sB += i * hist[i];
    const mB = sB / wB, mF = (sum - sB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > best) { best = between; th = i; }
  }
  return (th + 1) / 64;
}

/** Begrenzungsrahmen der Vordergrundpixel (dunkler bzw. heller als die Schwelle, je nach Polarität). */
export function inkBox(g, th, darkInk) {
  let x0 = g.w, y0 = g.h, x1 = -1, y1 = -1, n = 0;
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    const ink = darkInk ? g.v[y * g.w + x] < th : g.v[y * g.w + x] > th;
    if (ink) { n++; if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  }
  return n ? { x0, y0, x1: x1 + 1, y1: y1 + 1, n } : null;
}

/** Mittelwertfreier, normierter Vektor (für normierte Kreuzkorrelation); null bei konstantem Bild. */
export function normalize(v) {
  let m = 0; for (const x of v) m += x; m /= v.length;
  let s = 0; for (const x of v) s += (x - m) ** 2;
  s = Math.sqrt(s);
  if (s < 1e-6) return null;
  const out = new Float32Array(v.length);
  for (let i = 0; i < v.length; i++) out[i] = (v[i] - m) / s;
  return out;
}

/** Normierte Kreuzkorrelation zweier normierter Vektoren (−1..1). */
export function ncc(a, b) {
  let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

/** Standardabweichung der Helligkeit (Struktur vorhanden?). */
export function stdev(v) {
  let m = 0; for (const x of v) m += x; m /= v.length || 1;
  let s = 0; for (const x of v) s += (x - m) ** 2;
  return Math.sqrt(s / (v.length || 1));
}
