// L-BFGS (Nocedal & Wright, Algorithmus 7.4/7.5) mit Backtracking-Liniensuche (Armijo-Bedingung).
// Für glatte, konvexe Ziele (logistische Regression mit L2). Deterministisch.

/**
 * @param {(x:Float64Array, g:Float64Array)=>number} fg  Zielfunktion; schreibt den Gradienten nach g
 * @param {Float64Array} x0
 * @param {{m?:number, maxIter?:number, gtol?:number, ftol?:number}} [o]
 * @returns {{x:Float64Array, f:number, iters:number, evals:number, converged:boolean, gnorm:number}}
 */
export function lbfgs(fg, x0, o = {}) {
  const m = o.m ?? 10, maxIter = o.maxIter ?? 200, gtol = o.gtol ?? 1e-6, ftol = o.ftol ?? 1e-12;
  const n = x0.length;
  let x = Float64Array.from(x0);
  let g = new Float64Array(n);
  let f = fg(x, g);
  let evals = 1;
  const S = [], Y = [], R = [];
  const dot = (a, b) => { let s = 0; for (let i = 0; i < n; i++) s += a[i] * b[i]; return s; };
  const norm = (a) => Math.sqrt(dot(a, a));
  const d = new Float64Array(n), alpha = new Float64Array(m);
  let iters = 0, converged = false;
  const g0 = Math.max(1, norm(g));
  while (iters < maxIter) {
    const gn = norm(g);
    if (gn <= gtol * g0) { converged = true; break; }
    // Zwei-Schleifen-Rekursion: d = -H g
    for (let i = 0; i < n; i++) d[i] = -g[i];
    for (let j = S.length - 1; j >= 0; j--) { alpha[j] = R[j] * dot(S[j], d); for (let i = 0; i < n; i++) d[i] -= alpha[j] * Y[j][i]; }
    const gamma = S.length ? dot(S[S.length - 1], Y[S.length - 1]) / dot(Y[S.length - 1], Y[S.length - 1]) : 1 / gn;
    for (let i = 0; i < n; i++) d[i] *= gamma;
    for (let j = 0; j < S.length; j++) { const b = R[j] * dot(Y[j], d); for (let i = 0; i < n; i++) d[i] += S[j][i] * (alpha[j] - b); }
    let gd = dot(g, d);
    if (gd >= 0) { for (let i = 0; i < n; i++) d[i] = -g[i] / gn; gd = dot(g, d); S.length = Y.length = R.length = 0; }
    // Backtracking
    let step = 1;
    const xn = new Float64Array(n), gnw = new Float64Array(n);
    let fn;
    for (let t = 0; t < 40; t++) {
      for (let i = 0; i < n; i++) xn[i] = x[i] + step * d[i];
      fn = fg(xn, gnw); evals++;
      if (fn <= f + 1e-4 * step * gd) break;
      step *= 0.5;
    }
    if (!(fn <= f + 1e-4 * step * gd)) break; // keine Verbesserung mehr möglich
    const s = new Float64Array(n), y = new Float64Array(n);
    for (let i = 0; i < n; i++) { s[i] = xn[i] - x[i]; y[i] = gnw[i] - g[i]; }
    const sy = dot(s, y);
    if (sy > 1e-12) {
      S.push(s); Y.push(y); R.push(1 / sy);
      if (S.length > m) { S.shift(); Y.shift(); R.shift(); }
    }
    const df = f - fn;
    x = xn; g = gnw; f = fn; iters++;
    if (df >= 0 && df <= ftol * Math.max(1, Math.abs(f))) { converged = true; break; }
  }
  return { x, f, iters, evals, converged, gnorm: norm(g) };
}
