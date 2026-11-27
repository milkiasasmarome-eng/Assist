// System C (Prototyp) – eigener seedbarer Zufallsgenerator (sfc32, „Small Fast Chaotic“, C. Doty-Humphrey; Seed über
// cyrb128-Mischung des Textes). Bewusst ein anderes Verfahren als PAI (src/core/rng.js: xoshiro128** mit splitmix32/FNV-1a),
// damit Referenzsituationen und Monte-Carlo-Gegenproben nicht vom Zufallsstrom von System B abhängen.
// Nur 32-Bit-Ganzzahlarithmetik ⇒ gleiche Folge in Node und Browser.

function cyrb128(str) {
  let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
  for (let i = 0; i < str.length; i++) {
    const k = str.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4; h2 ^= h1; h3 ^= h1; h4 ^= h1;
  return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
}

export class SeedRng {
  /** @param {string|number} seed */
  constructor(seed) {
    [this.a, this.b, this.c, this.d] = cyrb128(`systemc:${String(seed)}`);
    for (let i = 0; i < 15; i++) this.u32();
  }

  /** Nächste vorzeichenlose 32-Bit-Zahl. */
  u32() {
    let { a, b, c, d } = this;
    let t = (a + b) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    d = (d + 1) | 0;
    t = (t + d) | 0;
    c = (c + t) | 0;
    this.a = a; this.b = b; this.c = c; this.d = d;
    return t >>> 0;
  }

  /** Gleichverteilt in [0, 1) mit 53 Bit. */
  float() { return ((this.u32() >>> 5) * 67108864 + (this.u32() >>> 6)) / 9007199254740992; }

  /** Gleichverteilte ganze Zahl in [0, n) ohne Modulo-Verzerrung (Zurückweisung). */
  below(n) {
    if (!(Number.isInteger(n) && n > 0 && n <= 0x100000000)) throw new Error('System C: below(n) außerhalb des Bereichs');
    const lim = 0x100000000 - (0x100000000 % n);
    let x;
    do x = this.u32(); while (x >= lim);
    return x % n;
  }

  /** Ganze Zahl in [lo, hi]. */
  range(lo, hi) { return lo + this.below(hi - lo + 1); }

  /** Fisher-Yates auf einer Kopie. */
  shuffled(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = this.below(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  /** k verschiedene Elemente (Teil-Fisher-Yates). */
  sample(arr, k) {
    const a = arr.slice();
    for (let i = 0; i < k; i++) { const j = i + this.below(a.length - i); [a[i], a[j]] = [a[j], a[i]]; }
    return a.slice(0, k);
  }
}
