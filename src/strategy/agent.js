// Modul G – PAI als Spieler in der eigenen Simulation (für die strategische Validierung).
// Der Agent sieht nur seine Simulator-Sicht (eigene Karten + öffentliche Informationen) und lernt Gegner
// ausschließlich aus abgeschlossenen Händen (öffentliche Sicht ohne Oracle), synchron im Arbeitsspeicher.

import { decide } from './engine.js';
import { fromSimView } from './view.js';
import { extractHand } from '../memory/extract.js';
import { newProfile, applyObservation } from '../memory/profile.js';
import { publicView } from '../data/hand.js';
import { TargetedTracker, TARGETED_CFG, LEGACY_CFG } from '../patterns/targeted.js';

export class PaiAgent {
  /**
   * @param {{mode?:'base'|'adaptive'|'robust', samples?:number, seed?:number|string, ns?:string, selfId?:string, ml?:object}} o
   */
  constructor(o = {}) {
    this.mode = o.mode || 'robust';
    this.samples = o.samples ?? 800;
    this.seed = o.seed ?? 1;
    this.ns = o.ns || 'sim';
    this.selfId = o.selfId || null;
    this.ml = o.ml || null;
    this.robustRule = o.robustRule || 'v2';
    this.reraise = o.reraise !== false;
    this.foldCalibration = o.foldCalibration || null;
    this.features = o.features || null; // Modellmerkmale (engine.js FEATURES_030/FEATURES_021)
    this.profiles = new Map();
    // Gezielte Muster (0.3.0): nur belastbare Schlussfolgerungen gehen an die Engine (abschaltbar mit targeted: false)
    this.targetedOn = o.targeted !== false;
    // 0.5.1: Musterende-Verfahren ausdrücklich je Konfiguration ('ecusum' Standard, 'kumulativ' = Verhalten bis pai-g-0.5.0)
    if (o.targetedEnd != null && !['ecusum', 'kumulativ'].includes(o.targetedEnd)) throw new Error(`targetedEnd: ${o.targetedEnd}`);
    this.targetedEnd = o.targetedEnd || TARGETED_CFG.endDetector;
    this.targetedCfg = this.targetedEnd === 'kumulativ' ? LEGACY_CFG : TARGETED_CFG;
    this.trackers = new Map();
    this.hypotheses = new Map();
    this.decisions = 0;
    this.invalid = 0;
    this.ms = [];
    this.adapted = 0;
    this.log = o.log ? [] : null;
    this.onDecision = o.onDecision || null; // (view, result, simView) – z. B. Benchmark-Export (Modul J)
  }

  act(v) {
    this.decisions++;
    const view = fromSimView(v, this.ns);
    let r;
    try {
      r = decide(view, { mode: this.mode, profiles: this.profiles, hypotheses: this.hypotheses, samples: this.samples, seed: `${this.seed}:${v.ts}:${v.actions.length}`, ml: this.ml, now: v.ts, robustRule: this.robustRule, reraise: this.reraise, foldCalibration: this.foldCalibration, features: this.features });
    } catch (e) {
      this.invalid++;
      return v.legal.canCheck ? { type: 'check' } : { type: 'fold' };
    }
    this.ms.push(r.ms);
    if (this.onDecision) this.onDecision(view, r, v);
    if (r.adaptation && r.adaptation.applied) this.adapted++;
    const chosen = r.options.find((o) => o.type === r.action.type && (o.to ?? null) === (r.action.to ?? null));
    if (this.log) this.log.push({ ts: v.ts, idx: v.actions.length, street: v.street, action: r.action.type, label: r.best.label, toCall: v.legal.toCall, pot: v.legal.pot,
      // Fold-Vorhersage des Modells, das entschieden hat (Prüfrunde 3, V-M2)
      foldProb: chosen ? (r.adaptation && r.adaptation.applied && chosen.foldProbAdaptive != null ? chosen.foldProbAdaptive : chosen.foldProb) ?? null : null,
      live: v.players.filter((p) => !p.folded && p.seat !== v.seat).map((p) => p.seat), adapted: r.adaptation.applied, benefit: r.adaptation.benefit,
      // Re-Raise-Vorhersage ebenfalls aus dem Modell, das entschieden hat (Prüfbefund B-13)
      raiseProb: chosen ? (r.adaptation && r.adaptation.applied && chosen.raiseProbAdaptive != null ? chosen.raiseProbAdaptive : chosen.raiseProb) ?? null : null, reaction: r.reaction || null });
    return { type: r.action.type, to: r.action.to ?? undefined };
  }

  /** Lernt aus einer abgeschlossenen Hand (nur öffentliche Sicht). */
  observe(hand) {
    if (this.ml && this.ml.observe) this.ml.observe(hand, this.selfId ? `${this.ns}/${this.selfId}` : null);
    const h = publicView(hand);
    for (const o of extractHand(h).values()) {
      if (this.selfId && o.key === `${this.ns}/${this.selfId}`) continue;
      let p = this.profiles.get(o.key);
      if (!p) this.profiles.set(o.key, (p = newProfile(o.key, this.ns, o.key.slice(this.ns.length + 1))));
      applyObservation(p, o, h);
      if (this.targetedOn) {
        let t = this.trackers.get(o.key);
        if (!t) this.trackers.set(o.key, (t = new TargetedTracker(o.key, this.targetedCfg)));
        t.observe(h);
        const c = t.conclusions();
        if (Object.keys(c).length) this.hypotheses.set(o.key, c); else this.hypotheses.delete(o.key);
      }
    }
  }
}
