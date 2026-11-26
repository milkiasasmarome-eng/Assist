// Modul J – versioniertes Austauschformat für die spätere Benchmark-Engine (System C).
// Ein Datensatz beschreibt EINE Entscheidung: beobachteter Zustand, verfügbare Informationen,
// verwendete Gegnerprofile, Rechenergebnisse, Alternativen mit EV, Unsicherheit, Dauer, Versionen.
// Verdeckte Informationen (Oracle) dürfen nur im Feld "reference" stehen und sind als solche markiert.

import { SCHEMA, VERSION } from '../core/version.js';
import { canonical, sha256 } from '../core/hash.js';

const METHODS = new Set(['exact', 'monte-carlo', 'model']);

/**
 * @param {object} o
 * @param {string} o.handId @param {string} o.decisionId @param {number} o.ts
 * @param {object} o.state       öffentlicher Zustand {street, board, pot, toCall, positions, stacks, actions}
 * @param {object} o.available   was dem System bekannt war {heroCards, shownCards, profiles:[key]}
 * @param {{key:string, hands:number, lastSeen:number, statsUsed:Object}[]} [o.profiles]
 * @param {object} [o.math]      z. B. {equity, method, ci95, potOdds}
 * @param {{action:string, ev:number, se?:number, method:string}[]} o.alternatives
 * @param {string} o.recommendation
 * @param {object} [o.uncertainty] z. B. {robust:boolean, sensitivity:{...}}
 * @param {number} o.computeMs
 * @param {string} [o.modelVersion]
 * @param {object} [o.reference]  nur Testumgebung: wahre Karten/Strategie (für nachträgliche Prüfung)
 * @param {object} [o.observationQuality]  z. B. {source:"event-stream", confidence:1}
 */
export async function makeDecisionRecord(o) {
  const rec = {
    format: SCHEMA.benchmark,
    software: { name: 'poker-adaptive-intelligence', version: VERSION },
    modelVersion: o.modelVersion || 'vslimp-1',
    handId: o.handId, decisionId: o.decisionId, ts: o.ts,
    state: o.state, available: o.available, observationQuality: o.observationQuality || { source: 'event-stream', confidence: 1 },
    profiles: o.profiles || [], math: o.math || null,
    alternatives: o.alternatives, recommendation: o.recommendation, uncertainty: o.uncertainty || null,
    computeMs: o.computeMs,
    reference: o.reference ? { ...o.reference, _hinweis: 'Nur für nachträgliche Prüfung; war bei der Entscheidung NICHT bekannt.' } : null,
  };
  rec.checksum = await sha256(canonical({ ...rec, checksum: undefined }));
  return rec;
}

/** Prüft einen Datensatz. @returns {{ok:boolean, errors:string[]}} */
export async function validateDecisionRecord(r) {
  const e = [];
  if (!r || r.format !== SCHEMA.benchmark) e.push('falsches oder fehlendes Format');
  for (const k of ['handId', 'decisionId']) if (typeof r?.[k] !== 'string' || !r[k]) e.push(`${k} fehlt`);
  if (typeof r?.ts !== 'number') e.push('ts fehlt');
  if (!r?.state || typeof r.state !== 'object') e.push('state fehlt');
  if (!r?.available || typeof r.available !== 'object') e.push('available fehlt');
  if (!Array.isArray(r?.alternatives) || !r.alternatives.length) e.push('alternatives fehlen');
  else for (const a of r.alternatives) {
    if (typeof a.action !== 'string' || typeof a.ev !== 'number' || !METHODS.has(a.method)) e.push(`Alternative ungültig: ${JSON.stringify(a).slice(0, 80)}`);
  }
  if (r?.alternatives && !r.alternatives.some((a) => a.action === r.recommendation)) e.push('Empfehlung ist keine der Alternativen');
  if (typeof r?.computeMs !== 'number' || r.computeMs < 0) e.push('computeMs fehlt');
  if (r?.available && JSON.stringify(r.available).includes('oracle')) e.push('Oracle-Daten in "available"');
  if (r && r.checksum !== (await sha256(canonical({ ...r, checksum: undefined })))) e.push('Prüfsumme falsch');
  return { ok: e.length === 0, errors: e };
}
