// Variantenbeschreibung 0.4.0 für tools/strategy-eval-03.js: "x:<schlüssel>=<wert>,…" (Ablationen und Kandidaten).
//  f=021|030          Merkmalsgrundlage (engine.js FEATURES_021 = Verhalten 0.2.1, FEATURES_030 = 0.3.0)
//  ties=v021|exact    Gleichstände an Quantilschwellen            roles=0|1  Preflop-Rollen-Fold-Anteile (B-4)
//  rel=0|1            Relevanz-Sicht (S7) statt recent              rr=0|1     Re-Raise-Modell
//  rule=v2|ctx        Robustheitsregel                              mode=robust|adaptive|base
//  tgt=0|1            gezielte Muster (S8) im Range-Modell          ml=none|gbm|ens8|<Modell-ID im Register>
//  cal=0|act|cand     Kalibrator: keiner | aktiv (0.3.0) | Kandidat 0.3.1
// Beispiel: x:f=021,rr=0,rule=v2,tgt=0,ml=ens8,cal=0 entspricht exakt pai-020 (geprüft mit tools/repro-04.js).
export const PRESETS = {
  'v021-ens8': 'f=021,rr=0,rule=v2,tgt=0,ml=ens8,cal=0',
  'v021-gbm': 'f=021,rr=0,rule=v2,tgt=0,ml=gbm,cal=0',
  'v021-noml': 'f=021,rr=0,rule=v2,tgt=0,ml=none,cal=0',
  'v030-full': 'f=030,rr=1,rule=ctx,tgt=1,ml=gbm,cal=act',
};
export function parseVariant(name) {
  if (!name.startsWith('x:')) return null;
  let body = name.slice(2);
  if (PRESETS[body]) body = PRESETS[body];
  // end: Musterende der gezielten Muster; ohne Angabe 'kum' (= Verhalten aller Varianten bis pai-g-0.5.0, reproduzierbar)
  const o = { f: '030', rr: '1', rule: 'v2', mode: 'robust', tgt: '1', ml: 'none', cal: '0', end: 'kum' };
  for (const kv of body.split(',').filter(Boolean)) {
    const [k, v] = kv.split('=');
    if (PRESETS[k] && v === undefined) { Object.assign(o, parseVariant(`x:${PRESETS[k]}`).raw); continue; }
    if (!['f', 'ties', 'roles', 'rel', 'rr', 'rule', 'mode', 'tgt', 'ml', 'cal', 'end'].includes(k)) throw new Error(`Unbekannter Schlüssel ${k} in ${name}`);
    o[k] = v;
  }
  return { raw: o };
}
export async function buildVariant(name, { seed, samples, calibrator }) {
  const spec = parseVariant(name);
  if (!spec) return null;
  const o = spec.raw;
  const E = await import('../src/strategy/engine.js');
  const { PaiAgent } = await import('../src/strategy/agent.js');
  const features = { ...(o.f === '021' ? E.FEATURES_021 : E.FEATURES_030) };
  if (o.ties) features.ties = o.ties;
  if (o.roles !== undefined) features.preRoles = o.roles === '1';
  if (o.rel !== undefined) features.relevance = o.rel === '1';
  let ml = null;
  if (o.ml !== 'none') {
    const { createMlFold } = await import('../src/strategy/ml-bridge.js');
    const dir = o.ml === 'ens8' ? new URL('../models/ref-0.2.0/', import.meta.url).pathname : null;
    ml = await createMlFold(dir ? { registryDir: dir } : {});
    if (ml.source !== 'active') throw new Error(`ML-Modell nicht geladen (${ml.version}, ${ml.loadError || ml.reason})`);
    const want = o.ml === 'gbm' ? 'gbm-v6' : o.ml === 'ens8' ? 'ensemble-v8' : o.ml;
    if (ml.version !== want) throw new Error(`ML-Modell ${ml.version} statt ${want}`);
  }
  let foldCalibration = null;
  if (calibrator !== undefined) foldCalibration = calibrator; // aus der Konfiguration (calibratorFor), Prüfbefund B1
  else if (o.cal !== '0') {
    const cal = await import('../src/strategy/calibration.js');
    if (o.cal === 'act') foldCalibration = cal.activeCalibrator();
    else if (o.cal === 'cand') foldCalibration = cal.makeCalibrator((await import('../src/strategy/data/fold-calibration-0.3.1-kandidat.js')).default);
    else foldCalibration = cal.makeCalibrator((await import(new URL(`../src/strategy/data/${o.cal}.js`, import.meta.url))).default);
  }
  const agent = new PaiAgent({ mode: o.mode, robustRule: o.rule, selfId: 'hero', samples, seed, log: true, ml, reraise: o.rr === '1', foldCalibration, features, targeted: o.tgt === '1', targetedEnd: o.end === 'ecusum' ? 'ecusum' : 'kumulativ' });
  const info = { engine: E.ENGINE_VERSION, spec: o, features, mode: o.mode, robustRule: o.rule, ml: ml ? ml.version : null, mlChecksum: ml ? ml.checksum : null, reraise: o.rr === '1', targeted: o.tgt === '1', targetedEnd: o.end === 'ecusum' ? 'ecusum' : 'kumulativ', calibration: foldCalibration ? foldCalibration.version : null };
  return { agent, info };
}

/**
 * Varianten aus der Konfiguration (src/strategy/config.js): pai-040 = STANDARD (mit ML), pai-040-noml = FALLBACK (ohne ML),
 * pai-040-base = FALLBACK im Basismodus (mathematische Basisstrategie ohne Anpassung), pai-040-adaptive = STANDARD ohne
 * Robustheitsprüfung. Kalibrator: calibrationFile der Konfiguration (Datei unter src/strategy/data/) bzw. keiner.
 */
export async function configVariant(name, { seed, samples }) {
  const C = await import('../src/strategy/config.js');
  // 0.5.0: pai-050 = Kandidat aus der Konfiguration (CANDIDATE_050), gleiche Auswahlfunktion wie im Produkt (L-59)
  // 0.5.1: pai-040-k = Standard mit Musterende wie bis pai-g-0.5.0 (kumulativ) – nur für kontrollierte Vergleiche
  const legacyEnd = name === 'pai-040-k';
  if (legacyEnd) name = 'pai-040';
  const base = name === 'pai-040' || name === 'pai-040-adaptive' ? C.STANDARD : name === 'pai-040-noml' || name === 'pai-040-base' ? C.FALLBACK : name === 'pai-050' ? C.CANDIDATE_050 : null;
  if (!base) throw new Error(`Unbekannte Variante ${name}`);
  const mode = name === 'pai-040-base' ? 'base' : name === 'pai-040-adaptive' ? 'adaptive' : base.mode;
  const spec = [`f=${base.features.ties === 'v021' && !base.features.preRoles && !base.features.relevance ? '021' : '030'}`,
    `ties=${base.features.ties}`, `roles=${base.features.preRoles ? 1 : 0}`, `rel=${base.features.relevance ? 1 : 0}`, `rr=${base.reraise ? 1 : 0}`,
    `rule=${base.robustRule}`, `mode=${mode}`, `tgt=${base.targeted ? 1 : 0}`,
    `ml=${base.ml ? (base.mlModel === 'gbm-v6' ? 'gbm' : base.mlModel === 'ensemble-v8' ? 'ens8' : base.mlModel) : 'none'}`,
    `cal=${base.foldCalibration ? base.calibrationFile || 'act' : '0'}`, `end=${!legacyEnd && base.targetedEnd === 'ecusum' ? 'ecusum' : 'kum'}`].join(',');
  // Kalibrator über dieselbe Funktion wie im Coach (src/strategy/calibrators.js), nicht über die Textbeschreibung (Prüfbefund B1)
  const { calibratorFor } = await import('../src/strategy/calibrators.js');
  const b = await buildVariant(`x:${spec}`, { seed, samples, calibrator: calibratorFor(base) });
  // gleiches Modell wie im Coach: Version und Prüfsumme der Konfiguration (src/strategy/config.js mlMatches)
  if (base.ml && base.mlChecksum && b.info.mlChecksum !== base.mlChecksum) throw new Error(`ML-Prüfsumme ${b.info.mlChecksum} statt ${base.mlChecksum}`);
  if (base.ml && base.mlRegistry !== (b.info.ml === 'ensemble-v8' ? 'ref-0.2.0' : null)) throw new Error(`ML-Register der Konfiguration (${base.mlRegistry}) passt nicht zum geladenen Modell`);
  b.info = { ...b.info, config: base.id, variant: legacyEnd ? 'pai-040-k' : name, spec };
  return b;
}
