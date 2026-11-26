// Verhaltenshypothesen mit Beleglage. Eine Hypothese wird aus Daten bis zum Entstehungszeitpunkt gebildet
// ("Formation"); bestätigt oder widerlegt wird sie nur mit Daten DANACH ("Holdout") – so wird
// Datenbaggerei vermieden. Alle Beobachtungen bleiben erhalten; ältere verlieren über die Holdout-Logik
// und die Statusregeln an Einfluss, ohne gelöscht zu werden.

import { extractHand } from '../memory/extract.js';
import { wilson, betaPosterior } from '../math/statistics.js';
import { strengthBucket, situationOf } from './miner.js';

export const HYP_DEFAULTS = { minHoldout: 10 };
let counter = 0;

/**
 * @param {object} o
 * @param {string} o.player
 * @param {'action-in-context'|'holding-given-line'|'line-given-holding'} o.kind
 * @param {object} o.spec
 * @param {string} o.description
 * @param {number} o.createdAt  Zeitstempel: Daten bis einschließlich hierhin bilden die Hypothese
 * @param {number} o.base       Vergleichswert (z. B. Rate außerhalb des Kontexts)
 * @param {'greater'|'less'} [o.direction]
 */
export function createHypothesis(o) {
  return {
    id: o.id || `hyp-${o.player}-${o.kind}-${Date.now().toString(36)}-${(counter++).toString(36)}`,
    player: o.player, kind: o.kind, spec: o.spec, description: o.description,
    createdAt: o.createdAt, base: o.base, direction: o.direction || 'greater',
    status: 'offen', lastChecked: null, formation: null, holdout: null, unknown: 0, relevant: 0, history: [],
    note: 'Statistische Korrelation aus Beobachtungen, kein Kausalnachweis.',
  };
}

/** Ordnet eine Hand der Hypothese zu: Liste von {outcome: 1|0|null} (null = unbekannt). */
function outcomesForHand(hyp, h) {
  const o = [...extractHand(h).values()].find((x) => x.key === hyp.player);
  if (!o) return [];
  const preLine = o.line.split('/')[0];
  const s = hyp.spec;
  if (hyp.kind === 'line-given-holding') {
    // Relevant sind nur Hände, deren Karten bekannt wurden und in der Klassenliste liegen
    if (!o.shown) return [{ outcome: null }];
    if (!s.classes.includes(o.shown.cls)) return [];
    return [{ outcome: lineMatches(preLine, s.line) ? 1 : 0 }];
  }
  if (hyp.kind === 'holding-given-line') {
    if (!lineMatches(preLine, s.line)) return [];
    if (!o.shown) return [{ outcome: null }];
    const hit = s.classes ? s.classes.includes(o.shown.cls) : strengthBucket(o.shown.cls) === s.bucket;
    return [{ outcome: hit ? 1 : 0 }];
  }
  if (hyp.kind === 'action-in-context') {
    const out = [];
    const conds = s.context.split(' & ').map((c) => c.split('='));
    for (const e of o.events) {
      if (situationOf(e) !== s.sit) continue;
      const ev = { ...e, nOppB: e.nOpp >= 3 ? '3+' : String(e.nOpp), limpersB: e.st === 0 ? (e.limpers >= 2 ? '2+' : String(e.limpers)) : undefined, isPFA: e.st > 0 ? String(e.isPFA) : undefined, ip: e.st > 0 ? String(e.ip) : undefined };
      if (!conds.every(([f, v]) => String(ev[f]) === v)) continue;
      out.push({ outcome: e.action === s.action ? 1 : 0 });
    }
    return out;
  }
  throw new Error(`Unbekannte Hypothesenart ${hyp.kind}`);
}

function lineMatches(preLine, spec) {
  // spec "c" = erste freiwillige Preflop-Aktion war Call (Limp); "c*" = beginnt mit c; exakte Linie sonst
  if (spec.endsWith('*')) return preLine.startsWith(spec.slice(0, -1));
  if (spec === 'limp') return preLine.startsWith('c');
  return preLine === spec;
}

/**
 * Bewertet eine Hypothese neu anhand aller Hände des Spielers (chronologisch).
 * @returns {object} aktualisierte Hypothese (neues Objekt)
 */
export function evaluateHypothesis(hyp, hands, { now = Date.now(), cfg = HYP_DEFAULTS } = {}) {
  const h = structuredClone(hyp);
  const F = { k: 0, n: 0 }, H = { k: 0, n: 0 };
  let unknown = 0, relevant = 0;
  const seqHoldout = [];
  for (const hand of hands) {
    for (const x of outcomesForHand(h, hand)) {
      relevant++;
      if (x.outcome === null) { unknown++; continue; }
      const T = hand.ts <= h.createdAt ? F : H;
      T.n++; T.k += x.outcome;
      if (T === H) seqHoldout.push(x.outcome);
    }
  }
  const summarize = (T) => (T.n ? { k: T.k, n: T.n, rate: T.k / T.n, ci95: wilson(T.k, T.n), posterior: pickPost(betaPosterior(T.k, T.n, 0.5, 2)) } : { k: 0, n: 0, rate: null, ci95: null });
  h.formation = summarize(F);
  h.holdout = summarize(H);
  h.unknown = unknown;
  h.relevant = relevant;
  h.knownShare = relevant ? (relevant - unknown) / relevant : 0;
  h.selectionBias = unknown > 0 ? `Nur ${relevant - unknown} von ${relevant} relevanten Fällen haben bekannte Karten; Aussagen über die übrigen ${unknown} Fälle sind nicht belegt.` : null;
  // Status
  const ho = h.holdout, fo = h.formation;
  let status = 'offen';
  if (ho.n >= cfg.minHoldout) {
    const g = h.direction === 'greater';
    if (g ? ho.ci95.lo > h.base : ho.ci95.hi < h.base) status = 'gestützt';
    else if (g ? ho.ci95.hi < h.base : ho.ci95.lo > h.base) status = 'widerlegt';
    else status = 'unklar';
    if (fo.n >= cfg.minHoldout && (ho.ci95.hi < fo.ci95.lo || ho.ci95.lo > fo.ci95.hi)) status = status === 'widerlegt' ? 'widerlegt (verändert)' : 'verändert';
  }
  h.status = status;
  h.lastChecked = now;
  h.history.push({ ts: now, formation: { k: fo.k, n: fo.n }, holdout: { k: ho.k, n: ho.n }, unknown, status });
  return h;
}

const pickPost = (p) => ({ mean: p.mean, lo: p.lo, hi: p.hi });

/** Hypothese aus einem Fund der Mustersuche. */
export function hypothesisFromFinding(player, f, createdAt) {
  return createHypothesis({ player, kind: f.kind, spec: f.spec, description: f.description, createdAt, base: f.base, direction: f.rate >= f.base ? 'greater' : 'less' });
}
