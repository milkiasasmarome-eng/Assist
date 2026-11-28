// Statistische Grundfunktionen: Intervalle, Beta-Verteilung, Tests, FDR-Korrektur.
// Alle Funktionen sind deterministisch und gegen scipy geprüft (tests/reference/cross_check.py).

/**
 * Natürlicher Logarithmus der Gammafunktion für x > 0: Verschiebung auf x ≥ 15 über
 * lnΓ(x) = lnΓ(x + n) − ln(x·(x+1)·…·(x+n−1)), dann Stirling-Reihe mit 7 Bernoulli-Termen
 * (Fehler < 1e-15 relativ). Für x < 0,5 Spiegelungsformel.
 */
export function lnGamma(x) {
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lnGamma(1 - x);
  let shift = 0;
  while (x < 15) { shift += Math.log(x); x += 1; }
  const z2 = 1 / (x * x);
  const series = (1 / x) * (1 / 12 + z2 * (-1 / 360 + z2 * (1 / 1260 + z2 * (-1 / 1680 + z2 * (1 / 1188 + z2 * (-691 / 360360 + z2 * (1 / 156)))))));
  return (x - 0.5) * Math.log(x) - x + 0.5 * Math.log(2 * Math.PI) + series - shift;
}

/** Regularisierte unvollständige Betafunktion I_x(a, b) (Kettenbruch nach Lentz). */
export function betaInc(x, a, b) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const lnBt = lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log(1 - x);
  if (x < (a + 1) / (a + b + 2)) return Math.exp(lnBt) * betaCf(x, a, b) / a;
  return 1 - Math.exp(lnBt) * betaCf(1 - x, b, a) / b;
}

function betaCf(x, a, b) {
  const FPMIN = 1e-300, EPS = 1e-15;
  let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= 10000; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d; h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}

/** Quantil der Beta(a, b)-Verteilung (Bisektion, Genauigkeit ~1e-14). */
export function betaQuantile(p, a, b) {
  if (p <= 0) return 0;
  if (p >= 1) return 1;
  let lo = 0, hi = 1;
  // Relative Abbruchschranke (Prüfbefund A8, 0.4.0): sehr kleine Quantile (extreme p) werden nicht bei absolut 1e-15 abgeschnitten.
  for (let i = 0; i < 2000; i++) {
    const mid = (lo + hi) / 2;
    if (betaInc(mid, a, b) < p) lo = mid; else hi = mid;
    if (hi - lo <= 1e-15 * hi || hi - lo < 1e-300) break;
  }
  return (lo + hi) / 2;
}

/** Quantil der Standardnormalverteilung (Acklam, mit einem Halley-Schritt). */
export function normalQuantile(p) {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  let q, r, x;
  if (p < pl) {
    q = Math.sqrt(-2 * Math.log(p));
    x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else if (p <= 1 - pl) {
    q = p - 0.5; r = q * q;
    x = ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  } else {
    q = Math.sqrt(-2 * Math.log(1 - p));
    x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  const e = normalCdf(x) - p;
  const u = e * Math.sqrt(2 * Math.PI) * Math.exp((x * x) / 2);
  return x - u / (1 + (x * u) / 2);
}

/** Komplementäre Fehlerfunktion: erfc(x ≥ 0) = Q(1/2, x²) ohne Auslöschung (Prüfbefund P2-N8), erfc(−x) = 2 − erfc(x). */
export function erfc(x) {
  return x >= 0 ? gammaQ(0.5, x * x) : 2 - gammaQ(0.5, x * x);
}

/** Verteilungsfunktion der Standardnormalverteilung; linker Rand direkt über Q(1/2, x²/2) ohne Auslöschung. */
export function normalCdf(x) {
  const q = gammaQ(0.5, (x * x) / 2);
  return x >= 0 ? 1 - 0.5 * q : 0.5 * q;
}

/** Regularisierte obere unvollständige Gammafunktion Q(a, x) = 1 − P(a, x), für große x ohne Auslöschung. */
export function gammaQ(a, x) {
  if (x <= 0) return 1;
  if (x < a + 1) return 1 - gammaP(a, x);
  const gln = lnGamma(a);
  let b = x + 1 - a, c = 1 / 1e-300, d = 1 / b, h = d;
  for (let i = 1; i < 10000; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300;
    c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-16) break;
  }
  return Math.exp(-x + a * Math.log(x) - gln) * h;
}

/** Regularisierte untere unvollständige Gammafunktion P(a, x). */
export function gammaP(a, x) {
  if (x <= 0) return 0;
  const gln = lnGamma(a);
  if (x < a + 1) {
    let ap = a, sum = 1 / a, del = sum;
    for (let n = 0; n < 10000; n++) { ap += 1; del *= x / ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-16) break; }
    return sum * Math.exp(-x + a * Math.log(x) - gln);
  }
  let b = x + 1 - a, c = 1 / 1e-300, d = 1 / b, h = d;
  for (let i = 1; i < 10000; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300;
    c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-16) break;
  }
  return 1 - Math.exp(-x + a * Math.log(x) - gln) * h;
}

/** Wilson-Intervall für einen Anteil x/n. */
export function wilson(x, n, level = 0.95) {
  if (n <= 0) return { lo: 0, hi: 1, center: NaN };
  if (!(x >= 0 && x <= n)) throw new RangeError(`wilson: 0 ≤ x ≤ n verletzt (x = ${x}, n = ${n})`);
  const z = normalQuantile(1 - (1 - level) / 2);
  const p = x / n, z2 = z * z;
  const den = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / den;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / den;
  // Randfälle exakt: bei x = 0 ist die untere, bei x = n die obere Grenze genau 0 bzw. 1 (sonst Rundungsrest)
  return { lo: x === 0 ? 0 : Math.max(0, center - half), hi: x === n ? 1 : Math.min(1, center + half), center };
}

/** Bayes-Glättung mit Beta-Prior (Mittel m, Stärke s Pseudo-Gelegenheiten). */
export function betaPosterior(x, n, priorMean = 0.5, priorStrength = 2, level = 0.95) {
  if (!(x >= 0 && x <= n)) throw new RangeError(`betaPosterior: 0 ≤ x ≤ n verletzt (x = ${x}, n = ${n})`);
  if (!(priorMean > 0 && priorMean < 1) || !(priorStrength > 0)) throw new RangeError('betaPosterior: 0 < Prior-Mittel < 1 und Prior-Stärke > 0 erforderlich');
  const a = priorMean * priorStrength + x;
  const b = (1 - priorMean) * priorStrength + (n - x);
  const tail = (1 - level) / 2;
  return { mean: a / (a + b), lo: betaQuantile(tail, a, b), hi: betaQuantile(1 - tail, a, b), a, b };
}

/** Einseitiger exakter Binomialtest P(X ≥ x | n, p). */
export function binomialUpper(x, n, p) {
  if (x <= 0) return 1;
  if (x > n) return 0;
  return betaInc(p, x, n - x + 1);
}

/** Einseitiger exakter Binomialtest P(X ≤ x | n, p) = I_{1−p}(n − x, x + 1) (Symmetrie statt Differenz). */
export function binomialLower(x, n, p) {
  if (x >= n) return 1;
  if (x < 0) return 0;
  return betaInc(1 - p, n - x, x + 1);
}

/** Zweiseitiger exakter Binomialtest (Verdopplung des kleineren Rands, begrenzt auf 1). */
export function binomialTwoSided(x, n, p) {
  return Math.min(1, 2 * Math.min(binomialUpper(x, n, p), binomialLower(x, n, p)));
}

/** Benjamini-Hochberg: q-Werte zu p-Werten (gleiche Reihenfolge). */
/**
 * Einseitiger exakter Test (hypergeometrischer Rand, Fisher einseitig): Gruppe A hat k Erfolge unter n,
 * Gruppe B k2 unter n2. upper = true: P(X ≥ k), sonst P(X ≤ k), X ~ Hypergeom(N = n + n2, K = k + k2, n).
 * Gültig auch bei ungleichen Gruppengrößen (anders als der halbe zweiseitige Fisher-Wert).
 */
export function fisherOneSided(k, n, k2, n2, upper = true) {
  const N = n + n2, K = k + k2;
  const lnC = (a, b) => lnGamma(a + 1) - lnGamma(b + 1) - lnGamma(a - b + 1);
  const lo = Math.max(0, K - n2), hi = Math.min(K, n);
  const denom = lnC(N, n);
  let p = 0;
  for (let x = lo; x <= hi; x++) {
    if (upper ? x < k : x > k) continue;
    p += Math.exp(lnC(K, x) + lnC(N - K, n - x) - denom);
  }
  return Math.min(1, p);
}

export function benjaminiHochberg(pvals) {
  const m = pvals.length;
  const order = pvals.map((p, i) => [p, i]).sort((a, b) => a[0] - b[0]);
  const q = new Array(m);
  let prev = 1;
  for (let k = m - 1; k >= 0; k--) {
    const [p, i] = order[k];
    prev = Math.min(prev, (p * m) / (k + 1));
    q[i] = prev;
  }
  return q;
}

/**
 * Belastbarkeit eines Anteils (feste, dokumentierte Schwellen):
 * - "keine Daten": n = 0
 * - "schwache Tendenz": halbe Breite des Wilson-Intervalls > 0,10
 * - "mittel": halbe Breite 0,05–0,10
 * - "belastbar": halbe Breite ≤ 0,05
 */
export function reliability(x, n) {
  if (n <= 0) return { level: 'keine Daten', halfWidth: 0.5 };
  const w = wilson(x, n);
  const half = (w.hi - w.lo) / 2;
  const level = half <= 0.05 ? 'belastbar' : half <= 0.1 ? 'mittel' : 'schwache Tendenz';
  return { level, halfWidth: half };
}

/**
 * Größter Log-Likelihood-Quotient für einen Bruchpunkt in einer 0/1-Folge (Bernoulli-GLR).
 * Gibt den besten Bruchpunkt k (erste Position des zweiten Abschnitts) und 2·LLR zurück.
 */
export function bernoulliChangePoint(seq, minSegment = 20) {
  const n = seq.length;
  if (n < 2 * minSegment) return null;
  const pre = new Int32Array(n + 1);
  for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + (seq[i] ? 1 : 0);
  const ll = (x, m) => (x > 0 ? x * Math.log(x / m) : 0) + (m - x > 0 ? (m - x) * Math.log((m - x) / m) : 0);
  const total = ll(pre[n], n);
  let best = { k: -1, stat: 0 };
  for (let k = minSegment; k <= n - minSegment; k++) {
    const x1 = pre[k], x2 = pre[n] - pre[k];
    const stat = 2 * (ll(x1, k) + ll(x2, n - k) - total);
    if (stat > best.stat) best = { k, stat, p1: x1 / k, p2: x2 / (n - k) };
  }
  return best;
}

/** ln B(a, b) (Betafunktion). */
export function lnBeta(a, b) { return lnGamma(a) + lnGamma(b) - lnGamma(a + b); }

/**
 * Log-Randwahrscheinlichkeit von x Erfolgen in n Versuchen unter Beta(a, b) (Beta-Binomial, ohne Binomialkoeffizient,
 * der bei Vergleichen verschiedener a, b für dieselben Daten wegfällt). Reelle x, n zulässig (gewichtete Zähler).
 */
export function lnBetaBinomialKernel(x, n, a, b) { return lnBeta(a + x, b + n - x) - lnBeta(a, b); }

/**
 * E-Wert (Mischungs-Likelihoodquotient) für H0: p ≤ p0 gegen H1: p > p0 bei k Erfolgen in n Bernoulli-Versuchen.
 * Mischung: Gleichverteilung auf (p0, 1]. Der Prozess E_n ist unter jedem p ≤ p0 ein nichtnegatives Supermartingal
 * (jeder Faktor p1/p0 bzw. (1−p1)/(1−p0) mit p1 > p0 hat Erwartung ≤ 1); nach Villes Ungleichung gilt
 * P(sup_n E_n ≥ 1/α) ≤ α – auch bei fortlaufender Prüfung nach jeder Hand (kein "optional stopping").
 * E = ∫_{p0}^{1} p^k (1−p)^{n−k} dp / ((1 − p0) · p0^k (1 − p0)^{n−k})
 */
export function eValueBernoulliGreater(k, n, p0) { return Math.exp(lnEValueBernoulliGreater(k, n, p0)); }

/**
 * ln E (siehe eValueBernoulliGreater), numerisch stabil (Prüfbefund A-9): der obere Tail 1 − I_{p0}(a, b) wird ohne
 * Auslöschung berechnet. Im Bereich p0 ≥ (a+1)/(a+b+2) kürzen sich Betafunktion und Nenner exakt:
 * ln E = ln p0 + ln(K(1 − p0; b, a) / b) mit dem Kettenbruch K; sonst ln E = ln B(a,b) + ln(1 − I_{p0}(a,b)) − ln Nenner.
 */
export function lnEValueBernoulliGreater(k, n, p0) {
  if (!(p0 > 0 && p0 < 1)) throw new Error('p0 muss in (0, 1) liegen');
  if (n === 0) return 0;
  const a = k + 1, b = n - k + 1;
  if (p0 >= (a + 1) / (a + b + 2)) return Math.log(p0) + Math.log(betaCf(1 - p0, b, a) / b);
  const upper = 1 - betaInc(p0, a, b); // hier ist I_{p0}(a, b) klein genug, keine Auslöschung
  const lnDen = Math.log(1 - p0) + k * Math.log(p0) + (n - k) * Math.log(1 - p0);
  return lnBeta(a, b) + Math.log(upper) - lnDen;
}

/**
 * Quantil der Student-t-Verteilung (p > 0,5), exakt über die unvollständige Betafunktion:
 * P(|T| > t) = I_{df/(df+t²)}(df/2, 1/2)  ⇒  x = I⁻¹(2(1−p), df/2, 1/2), t = √(df (1/x − 1)).
 */
export function studentTQuantile(p, df) {
  if (!(p > 0.5 && p < 1) || !(df > 0)) throw new RangeError('studentTQuantile: 0,5 < p < 1, df > 0');
  const x = betaQuantile(2 * (1 - p), df / 2, 0.5);
  return Math.sqrt(df * (1 / x - 1));
}

/** Obere Schwanzwahrscheinlichkeit P(T > t) der Student-t-Verteilung (einseitiger p-Wert), exakt über betaInc. */
export function studentTUpperTail(t, df) {
  if (!(df > 0) || !Number.isFinite(t)) throw new RangeError('studentTUpperTail: df > 0, t endlich');
  const half = 0.5 * betaInc(df / (df + t * t), df / 2, 0.5);
  return t >= 0 ? half : 1 - half;
}

/**
 * Einseitiger t-Test von H0: μ ≤ shift gegen μ > shift (z. B. Nichtunterlegenheit mit shift = −Grenze).
 * Prüfbefund A1 (0.4.0): Bei SD 0 (identische oder konstant verschobene Reihen) gibt es keinen Abbruch, sondern den entarteten Fall
 * t = ±∞ bzw. 0 mit p = 0 (Mittelwert > shift) oder 1; er wird mit degenerate: true gekennzeichnet.
 */
export function oneSidedTTest(xs, shift = 0) {
  const n = xs.length;
  if (n < 2) throw new RangeError('oneSidedTTest: mindestens zwei Werte');
  if (!xs.every(Number.isFinite)) throw new RangeError('oneSidedTTest: nur endliche Werte');
  const m = xs.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1));
  if (!(sd > 0)) return { n, mean: m, sd: 0, t: m > shift ? Infinity : m < shift ? -Infinity : 0, df: n - 1, p: m > shift ? 0 : 1, degenerate: true };
  const t = (m - shift) / (sd / Math.sqrt(n));
  return { n, mean: m, sd, t, df: n - 1, p: studentTUpperTail(t, n - 1), degenerate: false };
}

/** Zweiseitiges t-Intervall; bei SD 0 das Punktintervall [m, m] statt eines Abbruchs (Prüfbefund A1). */
export function safeTInterval(xs, level = 0.95) {
  const n = xs.length;
  const m = xs.reduce((a, b) => a + b, 0) / n;
  const sd = n > 1 ? Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)) : 0;
  if (!(sd > 0)) return { n, mean: m, ci95: [m, m], sd: 0, degenerate: true };
  return tInterval(xs, level);
}

/** Zweiseitiges t-Intervall für den Mittelwert unabhängiger Werte (z. B. ein Wert je Tisch = Cluster). */
export function tInterval(xs, level = 0.95) {
  const n = xs.length;
  if (n < 2) throw new RangeError('tInterval: mindestens zwei Werte');
  const m = xs.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1));
  const h = studentTQuantile(1 - (1 - level) / 2, n - 1) * sd / Math.sqrt(n);
  return { n, mean: m, ci95: [m - h, m + h], sd };
}
