// Modul H – Anzeige der tatsächlich verwendeten Strategie und der ML-Nutzung (Prüfbefund B4, 0.4.0).
// Maßgeblich ist ausschließlich result.config einer berechneten Entscheidung (src/coach/compute.js) bzw. vor der ersten
// Entscheidung engineConfig() derselben Datei, die der Rechen-Worker mit dem tatsächlich geladenen ML-Objekt auswertet.
// Der Ladezustand des Modells allein sagt nicht, ob die Engine ML verwendet: ein geladenes, aber anderes Modell (z. B. nach einer
// Rückkehr zu einer früheren Version) führt zum Rückfall ohne ML (Prüfbefund B3). Reine Funktionen ohne DOM (Unit-Test V4-U4).

/** Hat die Engine mit dieser Konfiguration ML verwendet? Nur laut result.config (fallback = false und ein Modell angegeben). */
export const usedMl = (cfg) => !!(cfg && cfg.fallback === false && typeof cfg.mlModel === 'string' && cfg.mlModel.length > 0);

/** Validierungsnachweis in Klammern: „validiert: …“ bzw. „nicht validiert“. */
export const validatedText = (cfg) => (cfg && cfg.validated ? `validiert: ${cfg.validated}` : 'nicht validiert');

/** Kurztext zur ML-Nutzung einer verwendeten Konfiguration (result.config). */
export function mlLabel(cfg) {
  if (!cfg) return 'noch keine Entscheidung';
  if (usedMl(cfg)) return `ML aktiv (${cfg.mlModel})`;
  if (cfg.fallback) return `Rückfall ohne ML (${validatedText(cfg)})`;
  return 'ohne ML-Modell';
}

/**
 * Warum die Engine ohne ML entscheidet (leer, wenn sie ML verwendet).
 * @param {object|null} cfg  result.config bzw. engineConfig().config
 * @param {{state:string, version?:string|null, reason?:string|null}|null} ml  Zustand des ML-Modells laut Worker
 * @param {boolean} useMl  Einstellung „ML-Fold-Schätzung verwenden“
 * @param {string|null} validatedModel  ML-Modell, mit dem der Standard validiert ist (STANDARD.mlModel)
 */
export function fallbackReason(cfg, ml, useMl, validatedModel) {
  if (!cfg || usedMl(cfg)) return '';
  if (!useMl) return 'Die ML-Fold-Schätzung ist in den Einstellungen abgeschaltet.';
  const st = ml && ml.state;
  if (st === 'wird vorbereitet') return 'Das ML-Modell ist geladen und wird aus den gespeicherten Händen vorbereitet (ML-Profile aller Gegner, Prüfbefund C H-1); bis dahin entscheidet die Engine mit dem validierten Rückfall ohne ML.';
  if (!st || st === 'lädt' || st === 'aus') return 'Das ML-Modell war noch nicht geladen.';
  if (st === 'geladen') {
    if (validatedModel && ml.version && ml.version !== validatedModel) return `Geladen ist ${ml.version}; der Standard ist nur mit ${validatedModel} validiert. Die Engine verwendet ein anderes Modell nicht und entscheidet ohne ML.`;
    return 'Das geladene ML-Modell wurde von der Engine nicht als nutzbar erkannt.';
  }
  const what = st === 'fehlt' ? 'fehlt' : st === 'beschädigt' ? 'ist beschädigt' : 'ist nicht verfügbar';
  return `Das ML-Modell ${what}: ${(ml && ml.reason) || 'ohne Angabe'}.`;
}

const same = (a, b) => a.strategy === b.strategy && a.mlModel === b.mlModel && a.fallback === b.fallback;

/**
 * Strategie-Status für Kopfzeile, Dashboard und Diagnose.
 * @param {{last?:object|null, next?:object|null, ml?:object|null}} o  last: result.config der jüngsten Entscheidung; next: engineConfig().config
 *   für die nächste Entscheidung (vom Worker gemeldet, null solange unbekannt); ml: Zustand des ML-Modells (nur für den Text
 *   „ML wird vorbereitet (Rückfall ohne ML)“)
 * @returns {{pending:boolean, cfg:object|null, last:object|null, next:object|null, mlActive:boolean, fallback:boolean, changed:boolean, mlText:string, text:string}}
 *   mlActive ist nur wahr, wenn die jüngste Entscheidung ML verwendet hat und die nächste mit derselben Konfiguration rechnet.
 */
export function strategyStatus({ last = null, next = null, ml = null } = {}) {
  const cfg = next || last;
  if (!cfg) return { pending: true, cfg: null, last, next, mlActive: false, fallback: false, changed: false, mlText: 'wird ermittelt', text: 'Strategie: wird ermittelt' };
  const changed = !!(last && next && !same(last, next));
  const mlActive = !!last && !changed && usedMl(last);
  let mlText;
  if (cfg.fallback && ml && ml.state === 'wird vorbereitet') mlText = 'ML wird vorbereitet (Rückfall ohne ML)';
  else if (cfg.fallback) mlText = changed ? 'Rückfall ohne ML (ab der nächsten Entscheidung)' : 'Rückfall ohne ML';
  else if (mlActive) mlText = `ML aktiv (${last.mlModel})`;
  else if (!cfg.mlModel) mlText = 'ohne ML-Modell';
  else mlText = last ? `ML-Modell ${cfg.mlModel} ab der nächsten Entscheidung` : `ML-Modell ${cfg.mlModel} geladen, noch keine Entscheidung`;
  return { pending: false, cfg, last, next, mlActive, fallback: !!cfg.fallback, changed, mlText, text: `Strategie: ${cfg.strategy} · ${mlText}` };
}
