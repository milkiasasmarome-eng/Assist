// Fold-Kalibrierung (0.3.0, Arbeitspaket 4). Bildet die Fold-Wahrscheinlichkeit je Gegner aus den Stichproben der Engine
// (p_roh) auf eine kalibrierte Wahrscheinlichkeit ab. Verfahren und Parameter stammen aus tools/calibration/fit.js
// (Anpassung nur auf Entwicklungsdaten dev03, Übernahme nur nach Validierung auf val03) und stehen in
// src/strategy/data/fold-calibration.js. Ohne übernommenen Kalibrator liefert activeCalibrator() null.
import DATA from './data/fold-calibration.js';

const logit = (p) => Math.log(p / (1 - p));
const sigm = (z) => 1 / (1 + Math.exp(-z));
const clampP = (p) => Math.min(1 - 1e-4, Math.max(1e-4, p));

/** Merkmalsvektor der kontextabhängigen logistischen Kalibrierung (Reihenfolge = DATA.features). */
export function featureVector(pRaw, ctx, features) {
  // Prüfbefund A4 (0.4.0): Trennung am ersten „=“ ('size=s>=1.2'); gleich wie tools/calibration/fit.js. Bestehende Kalibratoren haben
  // für dieses Merkmal Gewicht 0 (es war beim Anpassen nie aktiv), ihre Vorhersagen bleiben daher unverändert.
  return features.map((f) => { if (f === 'bias') return 1; if (f === 'logit') return logit(clampP(pRaw)); const i = f.indexOf('='); return ctx[f.slice(0, i)] === f.slice(i + 1) ? 1 : 0; });
}

/** Isotone Abbildung: Stützstellen x (aufsteigend) mit Werten y, stückweise konstant (Blockgrenzen). */
function isoPredict(model, p) {
  const { x, y } = model;
  let lo = 0, hi = x.length - 1;
  if (p <= x[0]) return y[0];
  if (p >= x[hi]) return y[hi];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (x[m] <= p) lo = m; else hi = m; }
  // lineare Interpolation zwischen Blockmitten
  const t = (p - x[lo]) / (x[hi] - x[lo]);
  return y[lo] + t * (y[hi] - y[lo]);
}

export function makeCalibrator(data) {
  if (!data || !data.adopted) return null;
  const pred = (pRaw, ctx, which) => {
    // Nur Modelle, für die die Validierung bestanden wurde. Prüfbefund B2 (0.4.0): Enthält die Datei ein Basis-Modell, aber kein
    // Modell für die adaptive Variante, gilt das Basis-Modell für alle Varianten – sonst vergliche die Robustheitsregel ein
    // kalibriertes Basis- mit einem unkalibrierten adaptiven Modell (Scheinanpassung wie B-1 in 0.3.0). Dateien ohne Basis-Modell
    // (0.3.0: nur adaptiveMl) verhalten sich unverändert.
    const m = data.models[which] || (which !== 'base' && data.models.base && !data.models.adaptive && !data.models.adaptiveMl ? data.models.base : null);
    if (!m) return null;
    if (m.method === 'logistic') { const w = m.weights; const v = featureVector(pRaw, ctx, m.features); let z = 0; for (let i = 0; i < w.length; i++) z += w[i] * v[i]; return sigm(z); }
    if (m.method === 'isotonic') return isoPredict(m, pRaw);
    if (m.method === 'isotonic-street') return isoPredict(m.byStreet[ctx.street] || m.all, pRaw);
    return null;
  };
  return { version: data.version, method: data.method, predict: pred };
}

export function activeCalibrator() { return makeCalibrator(DATA); }
export { DATA as CALIBRATION_DATA };
