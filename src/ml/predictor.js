// Vorhersage-API für die Strategie-Engine (Modul G): Wahrscheinlichkeiten der Gegneraktion zur Entscheidungszeit.
//   const reg = await ModelRegistry.open(store); await reg.loadActive();
//   const pr = createPredictor(reg);
//   pr.predict(ctx, profileStats) → {fold, check, call, bet, raise}   (illegal = 0, legal > 0, Summe 1; synchron)
// Rückfallebenen: aktives Modell → Bayes-Basismodell mit Populations-Prior (ohne Training) → Gleichverteilung über
// die legalen Aktionen (falls ein Modell unerwartet scheitert). Ergebnisse sind Modellschätzungen (method: "model").

import { featurize, DEFAULT_SPEC, legalMask } from './features.js';
import { fallbackBayes } from './models/bayes.js';
import { ACTIONS, K, popcount } from './util.js';

/**
 * @param {import('./registry.js').ModelRegistry|null} registry  mit bereits geladenem aktiven Modell (loadActive)
 * @param {{model?:object}} [o]  model: direkt ein Modell verwenden (Tests, Vergleich)
 */
export function createPredictor(registry, o = {}) {
  const entry = registry ? registry.activeEntry() : null;
  let model = o.model || (registry ? registry.activeModel : null);
  let source = o.model ? 'direct' : model ? 'active' : 'fallback';
  const reason = o.model ? null : model ? null : !entry ? 'kein aktives Modell' : `aktives Modell nicht ladbar: ${registry.loadError || 'nicht geladen (loadActive fehlt)'}`;
  const fallback = fallbackBayes(DEFAULT_SPEC);
  if (!model) model = fallback;
  const version = source === 'active' ? entry.id : source === 'direct' ? `${model.kind}-direkt` : 'bayes-fallback';
  const out = new Float64Array(K);
  const stats = { calls: 0, errors: 0, lastError: null };

  function probs(ctx, profileStats) {
    stats.calls++;
    try {
      const f = featurize(ctx, profileStats, model.spec || DEFAULT_SPEC);
      model.predictInto(f, out);
      // Ausgabe prüfen (Prüfrunde 3, F-4): endlich, nicht negativ, Summe 1, nur legale Aktionen
      let sum = 0;
      for (let k = 0; k < K; k++) { if (!Number.isFinite(out[k]) || out[k] < 0 || (out[k] > 0 && !(f.mask & (1 << k)))) throw new Error('ungültige Modellausgabe'); sum += out[k]; }
      if (Math.abs(sum - 1) > 1e-6) throw new Error('ungültige Modellausgabe (Summe ≠ 1)');
    } catch (err) {
      if (err instanceof TypeError && /featurize/.test(err.message)) throw err; // ungültige Eingabe: nicht verschleiern
      stats.errors++; stats.lastError = err.message;
      try {
        fallback.predictInto(featurize(ctx, profileStats, DEFAULT_SPEC), out);
      } catch {
        const m = legalMask(ctx), c = popcount(m);
        for (let k = 0; k < K; k++) out[k] = m & (1 << k) ? 1 / c : 0;
      }
    }
    return out;
  }

  return {
    version, kind: model.kind, source, reason, method: 'model', stats,
    /** Wahrscheinlichkeiten je Aktion (nur legale > 0, Summe 1). */
    predict(ctx, profileStats) {
      const p = probs(ctx, profileStats);
      const r = {};
      for (let k = 0; k < K; k++) r[ACTIONS[k]] = p[k];
      return r;
    },
    /** Wie predict, zusätzlich Kennzeichnung (method, version, source). */
    predictDetailed(ctx, profileStats) {
      return { probs: this.predict(ctx, profileStats), method: 'model', version, source };
    },
  };
}

/** Bequemlichkeit: Register öffnen ist Sache des Aufrufers; lädt das aktive Modell und erzeugt den Predictor. */
export async function loadPredictor(registry) {
  if (registry) await registry.loadActive();
  return createPredictor(registry);
}
