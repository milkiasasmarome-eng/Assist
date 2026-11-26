// Hilfsfunktionen für Modul F: maskierte Wahrscheinlichkeiten, kompakte Zahlen, Prüfsummen über Bytes,
// normalverteilte Zufallszahlen aus dem seedbaren Generator. Keine Laufzeitabhängigkeiten.

import { canonical } from '../core/hash.js';

/** Aktionen in fester Reihenfolge (Index = Klasse). */
export const ACTIONS = ['fold', 'check', 'call', 'bet', 'raise'];
export const K = ACTIONS.length;
export const ACTION_INDEX = Object.fromEntries(ACTIONS.map((a, i) => [a, i]));

/** Untergrenze für legale Wahrscheinlichkeiten (garantiert p > 0 für jede legale Aktion). */
export const P_FLOOR = 1e-6;

/** Anzahl gesetzter Bits einer Aktionsmaske. */
export const popcount = (m) => { let c = 0; for (let k = 0; k < K; k++) if (m & (1 << k)) c++; return c; };

/**
 * Normiert eine Wahrscheinlichkeitszeile auf die legalen Aktionen: illegale Aktionen 0, legale ≥ P_FLOOR, Summe 1.
 * Optional Temperatur T (p ∝ p^(1/T)). Nicht-endliche Werte führen zur Gleichverteilung über die legalen Aktionen.
 * @param {Float64Array|number[]} p  Länge 5, wird überschrieben
 * @param {number} mask  Bitmaske der legalen Aktionen
 * @param {number} [T]
 */
export function finalize(p, mask, T = 1) {
  let s = 0, ok = true;
  for (let k = 0; k < K; k++) {
    if (!(mask & (1 << k))) { p[k] = 0; continue; }
    let v = p[k];
    if (!(v >= 0) || !Number.isFinite(v)) { ok = false; break; }
    if (T !== 1) v = v > 0 ? Math.pow(v, 1 / T) : 0;
    p[k] = v; s += v;
  }
  if (!ok || !(s > 0)) {
    const c = popcount(mask);
    for (let k = 0; k < K; k++) p[k] = mask & (1 << k) ? 1 / c : 0;
    return p;
  }
  let s2 = 0;
  for (let k = 0; k < K; k++) if (mask & (1 << k)) { p[k] = Math.max(P_FLOOR, p[k] / s); s2 += p[k]; }
  for (let k = 0; k < K; k++) p[k] /= s2;
  return p;
}

/** Maskierte Softmax über Logits z (in place in out). */
export function maskedSoftmax(z, mask, out = z) {
  let m = -Infinity;
  for (let k = 0; k < z.length; k++) if (mask & (1 << k) && z[k] > m) m = z[k];
  let s = 0;
  for (let k = 0; k < z.length; k++) {
    if (mask & (1 << k)) { const e = Math.exp(z[k] - m); out[k] = e; s += e; } else out[k] = 0;
  }
  for (let k = 0; k < z.length; k++) out[k] /= s;
  return out;
}

/** Zahl auf sig signifikante Stellen (kompakte, deterministische JSON-Serialisierung). */
export const num = (x, sig = 7) => (x === 0 || !Number.isFinite(x) ? x : Number(x.toPrecision(sig)));
export const nums = (arr, sig = 7) => Array.from(arr, (x) => num(x, sig));

/** SHA-256 (hex) über Bytes, WebCrypto (Node 22 und Browser). */
export async function sha256Bytes(bytes) {
  const buf = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** SHA-256 über mehrere typisierte Arrays und Texte (in fester Reihenfolge). */
export async function sha256Parts(parts) {
  const enc = new TextEncoder();
  const chunks = parts.map((p) => (typeof p === 'string' ? enc.encode(p) : new Uint8Array(p.buffer, p.byteOffset, p.byteLength)));
  const total = chunks.reduce((a, c) => a + c.length + 8, 0);
  const all = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) {
    // Längenpräfix (8 Byte) verhindert Mehrdeutigkeit beim Aneinanderhängen
    const len = c.length;
    for (let b = 0; b < 8; b++) all[o + b] = Math.floor(len / 2 ** (8 * b)) & 255;
    o += 8;
    all.set(c, o); o += c.length;
  }
  return sha256Bytes(all);
}

/** SHA-256 über kanonisches JSON (sortierte Schlüssel). */
export const hashJSON = (o) => sha256Bytes(new TextEncoder().encode(canonical(o)));

/** Standardnormalverteilte Zufallszahl (Box-Muller) aus einem Rng (src/core/rng.js). */
export function gauss(rng) {
  let u = 0;
  while (u === 0) u = rng.float();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng.float());
}

/** Wachsender Float64-Puffer (spaltenweise Datensätze ohne große JS-Arrays). */
export class GrowF64 {
  constructor(cap = 1024) { this.a = new Float64Array(cap); this.n = 0; }
  push(v) { if (this.n === this.a.length) this._grow(1); this.a[this.n++] = v; }
  pushArr(arr) {
    if (this.n + arr.length > this.a.length) this._grow(arr.length);
    this.a.set(arr, this.n); this.n += arr.length;
  }
  _grow(min) { const b = new Float64Array(Math.max(this.a.length * 2, this.n + min)); b.set(this.a.subarray(0, this.n)); this.a = b; }
  done() { return this.a.slice(0, this.n); }
}

/** Median und p95 einer Zahlenliste. */
export function quantiles(xs) {
  const s = [...xs].sort((a, b) => a - b);
  const q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
  return { median: q(0.5), p95: q(0.95), max: s[s.length - 1] };
}
