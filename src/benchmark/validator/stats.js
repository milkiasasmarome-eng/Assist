// System C (Prototyp) – Statistik für die Vergleichsmethodik (Spezifikation, Abschnitt 6), eigenständig implementiert.
//  - Student-t-Verteilung für ganzzahlige Freiheitsgrade über die endlichen Reihen nach Abramowitz/Stegun 26.7.3/26.7.4
//    (θ = arctan(t/√ν); keine Gammafunktion nötig) – bewusst ein anderes Verfahren als PAI (unvollständige Betafunktion).
//  - Quantile per Bisektion, gepaarte und geclusterte t-Intervalle, Holm-Korrektur, Nichtunterlegenheit.
//  - Normalverteilung über erf-Reihe (|x| ≤ 2,5) bzw. Kettenbruch für erfc (Lentz), für Kalibrierungstests.

/** P(|T| ≤ t) für T ~ t(ν), ν ganzzahlig ≥ 1. */
export function tAbsCdf(t, nu) {
  if (!(Number.isInteger(nu) && nu >= 1)) throw new Error('System C: Freiheitsgrade müssen ganzzahlig ≥ 1 sein');
  const x = Math.abs(t);
  if (x === Infinity) return 1;
  const th = Math.atan(x / Math.sqrt(nu));
  const s = Math.sin(th), c = Math.cos(th), c2 = c * c;
  if (nu === 1) return (2 * th) / Math.PI;
  if (nu % 2 === 1) {
    let term = c, sum = c;
    for (let j = 1; j < (nu - 1) / 2; j++) { term *= c2 * (2 * j) / (2 * j + 1); sum += term; if (term < 1e-18 * sum) break; }
    return (2 / Math.PI) * (th + s * sum);
  }
  let term = 1, sum = 1;
  for (let j = 1; j < nu / 2; j++) { term *= c2 * (2 * j - 1) / (2 * j); sum += term; if (term < 1e-18 * sum) break; }
  return s * sum;
}

/** Verteilungsfunktion der t-Verteilung. */
export const tCdf = (t, nu) => (t >= 0 ? 0.5 + 0.5 * tAbsCdf(t, nu) : 0.5 - 0.5 * tAbsCdf(t, nu));

/** Quantil der t-Verteilung (Bisektion, relative Genauigkeit ≈ 1e-14). */
export function tQuantile(p, nu) {
  if (!(p > 0 && p < 1)) throw new Error('System C: p muss in (0, 1) liegen');
  if (p === 0.5) return 0;
  if (p < 0.5) return -tQuantile(1 - p, nu);
  const target = 2 * p - 1; // P(|T| ≤ q) = 2p − 1
  let lo = 0, hi = 1;
  while (tAbsCdf(hi, nu) < target) { lo = hi; hi *= 2; if (hi > 1e12) break; }
  for (let i = 0; i < 200 && hi - lo > 1e-15 * hi; i++) {
    const mid = 0.5 * (lo + hi);
    if (tAbsCdf(mid, nu) < target) lo = mid; else hi = mid;
  }
  return 0.5 * (lo + hi);
}

/** erf/erfc und Normalverteilung. */
export function erfc(x) {
  if (x < 0) return 2 - erfc(-x);
  if (x <= 2.5) {
    let term = x, sum = x;
    for (let n = 1; n < 200; n++) { term *= (-x * x) / n; const add = term / (2 * n + 1); sum += add; if (Math.abs(add) < 1e-17 * Math.abs(sum)) break; }
    return 1 - (2 / Math.sqrt(Math.PI)) * sum;
  }
  // erfc(x) = exp(−x²)/(√π · f), f = x + (1/2)/(x + 1/(x + (3/2)/(x + …))) (modifizierter Lentz-Algorithmus)
  const tiny = 1e-300;
  let f = x, C = x, D = 0;
  for (let k = 1; k < 500; k++) {
    const a = k / 2;
    D = x + a * D; if (Math.abs(D) < tiny) D = tiny; D = 1 / D;
    C = x + a / C; if (Math.abs(C) < tiny) C = tiny;
    const delta = C * D;
    f *= delta;
    if (Math.abs(delta - 1) < 1e-16) break;
  }
  return Math.exp(-x * x) / (Math.sqrt(Math.PI) * f);
}
export const normCdf = (z) => 0.5 * erfc(-z / Math.SQRT2);

export function meanSd(xs) {
  const n = xs.length;
  if (n < 2) throw new Error('System C: mindestens zwei Werte nötig');
  let m = 0;
  for (const x of xs) m += x;
  m /= n;
  let ss = 0;
  for (const x of xs) ss += (x - m) ** 2;
  return { n, mean: m, sd: Math.sqrt(ss / (n - 1)) };
}

/** Zweiseitiges t-Intervall für den Mittelwert (z. B. gepaarte Differenzen je Duplicate-Seed). */
export function tInterval(xs, level = 0.95) {
  const { n, mean, sd } = meanSd(xs);
  const df = n - 1, se = sd / Math.sqrt(n), q = tQuantile(0.5 + level / 2, df);
  return { n, df, mean, sd, se, t: q, lo: mean - q * se, hi: mean + q * se, level };
}

/** t-Intervall über Cluster: erst Mittelwert je Cluster (z. B. Tisch × Besetzung), dann t über die Clustermittel (df = k − 1). */
export function clusterTInterval(values, clusters, level = 0.95) {
  const by = new Map();
  values.forEach((v, i) => { const k = String(clusters[i]); const e = by.get(k) || { s: 0, n: 0 }; e.s += v; e.n++; by.set(k, e); });
  const means = [...by.values()].map((e) => e.s / e.n);
  return { ...tInterval(means, level), clusters: means.length, observations: values.length };
}

/** Holm-Korrektur. @returns {{adjusted:number[], reject:boolean[]}} */
export function holm(pvals, alpha = 0.05) {
  const m = pvals.length;
  const order = pvals.map((p, i) => [p, i]).sort((a, b) => a[0] - b[0]);
  const adjusted = new Array(m);
  let run = 0;
  order.forEach(([p, i], k) => { run = Math.max(run, Math.min(1, (m - k) * p)); adjusted[i] = run; });
  return { adjusted, reject: adjusted.map((q) => q <= alpha) };
}

/** Zweiseitiger p-Wert eines t-Werts. */
export const tTwoSidedP = (t, df) => Math.max(0, 1 - tAbsCdf(t, df));

/**
 * Nichtunterlegenheit von Variante B gegenüber A anhand gepaarter Differenzen d = B − A (höher = besser).
 * Hypothese H0: μ ≤ −margin; nicht unterlegen, wenn die einseitige untere (1 − α)-Grenze > −margin.
 */
export function nonInferiority(diffs, margin, alpha = 0.025, clusters = null) {
  if (!(margin > 0)) throw new Error('System C: Nichtunterlegenheitsgrenze muss vorab > 0 festgelegt sein');
  const s = clusters ? clusterTInterval(diffs, clusters) : tInterval(diffs);
  const q = tQuantile(1 - alpha, s.df);
  const lower = s.mean - q * s.se;
  const tStat = (s.mean + margin) / s.se;
  const p = 1 - tCdf(tStat, s.df);
  return { ...s, margin, alpha, lower, p, nonInferior: lower > -margin };
}
