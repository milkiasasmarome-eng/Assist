// Seedbarer Zufallsgenerator xoshiro128** (Blackman/Vigna), initialisiert über splitmix32.
// Gleicher Seed ⇒ gleiche Folge auf jeder Plattform (nur 32-Bit-Ganzzahlarithmetik).

function splitmix32(a) {
  return function () {
    a |= 0;
    a = (a + 0x9e3779b9) | 0;
    let t = a ^ (a >>> 16);
    t = Math.imul(t, 0x21f0aaad);
    t = t ^ (t >>> 15);
    t = Math.imul(t, 0x735a2d97);
    return (t ^ (t >>> 15)) >>> 0;
  };
}

/** FNV-1a über einen Text, für Seeds aus Namen ("sim", "player-3", ...). */
export function hashString(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export class Rng {
  /** @param {number|string} seed */
  constructor(seed = 1) {
    const sm = splitmix32(typeof seed === 'string' ? hashString(seed) : seed >>> 0);
    this.s0 = sm(); this.s1 = sm(); this.s2 = sm(); this.s3 = sm();
    if ((this.s0 | this.s1 | this.s2 | this.s3) === 0) this.s0 = 1;
  }

  /** Nächste vorzeichenlose 32-Bit-Zahl. */
  next() {
    const r = Math.imul(rotl(Math.imul(this.s1, 5), 7), 9) >>> 0;
    const t = this.s1 << 9;
    this.s2 ^= this.s0;
    this.s3 ^= this.s1;
    this.s1 ^= this.s2;
    this.s0 ^= this.s3;
    this.s2 ^= t;
    this.s3 = rotl(this.s3, 11);
    return r;
  }

  /** Gleichverteilte Zahl in [0, 1) mit 53 Bit Auflösung. */
  float() {
    return ((this.next() >>> 5) * 67108864 + (this.next() >>> 6)) / 9007199254740992;
  }

  /** Gleichverteilte ganze Zahl in [0, n), ohne Modulo-Verzerrung. */
  int(n) {
    if (!(n > 0) || n > 0x100000000) throw new Error('int(n): n außerhalb des Bereichs');
    const limit = 0x100000000 - (0x100000000 % n);
    let x;
    do x = this.next(); while (x >= limit);
    return x % n;
  }

  /** Fisher-Yates in place. */
  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  /** Unabhängiger Teilstrom, z. B. rng.fork('deal', 17). */
  fork(...parts) {
    return new Rng(hashString(`${this.s0}:${this.s1}:${parts.join(':')}`));
  }
}

function rotl(x, k) {
  return ((x << k) | (x >>> (32 - k))) >>> 0;
}

/** Eigenständiger Strom aus Basis-Seed und Namen (unabhängig von vorherigem Verbrauch). */
export function stream(seed, ...parts) {
  return new Rng(hashString(`${seed >>> 0}:${parts.join(':')}`));
}
