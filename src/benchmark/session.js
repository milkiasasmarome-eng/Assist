// Modul J 0.2.0 – Austauschformat "pai.benchmark/2" für den späteren Vergleich PokerTrainer ↔ PAI ↔ Benchmark-Engine.
//
// Grundsatz: Jeder Entscheidungsdatensatz hat zwei streng getrennte Teile.
//  decisionTime – ausschließlich, was zum Entscheidungszeitpunkt bekannt war (eigene Karten, öffentlicher Zustand,
//                 verwendete Gegnerprofile, Ergebnis der Berechnung). Wird beim Erzeugen VERSIEGELT (SHA-256).
//  laterKnown   – erst danach bekannt Gewordenes (tatsächliche Aktion, weitere Karten, Showdown, Ergebnis; in der
//                 Simulation zusätzlich die verdeckten Karten als "oracle"). Darf nachträglich angehängt werden,
//                 ohne das Siegel zu verändern.
// Eine Prüfung erkennt Änderungen am versiegelten Teil, zukünftige Information im versiegelten Teil (Felder, Board-Länge,
// Aktionen nach der Entscheidung) und fehlende Kennzeichnungen. Sitzungen werden als JSON Lines gespeichert.

import { canonical, sha256 } from '../core/hash.js';
import { VERSION } from '../core/version.js';

export const BENCHMARK_FORMAT = 'pai.benchmark/2';
const METHODS = new Set(['exact', 'monte-carlo', 'model', 'reference-bot', 'human']);
const FUTURE_KEYS = new Set(['oracle', 'holes', 'laterKnown', 'outcome', 'showdown', 'shown', 'runout', 'actualAction', 'result_net', 'winners']);
const BOARD_LEN = [0, 3, 4, 5];

/**
 * Entscheidungsteil aus einer Strategie-Sicht (view.js) und einem Engine-Ergebnis (engine.decide) bilden.
 * @param {object} view  Entscheidungssicht
 * @param {object} res   Ergebnis von decide()
 * @param {{system?:string, profiles?:object[]}} [o]
 */
export function decisionTimeFrom(view, res, o = {}) {
  return {
    system: o.system || 'pai',
    state: {
      street: view.street, board: view.board.slice(), button: view.button, sb: view.sb, bb: view.bb,
      pot: view.legal.pot, toCall: view.legal.toCall, minTo: view.legal.canRaise ? view.legal.minTo : null, maxTo: view.legal.canRaise ? view.legal.maxTo : null,
      players: view.players.map((p) => ({ seat: p.seat, key: p.key, pos: p.pos, stack: p.stack, commit: p.commit, folded: p.folded })),
      actions: view.actions.map((a) => ({ st: a.st, seat: a.seat, type: a.type, to: a.to ?? null, amount: a.amount })),
    },
    hero: { seat: view.hero, cards: view.hole.slice() },
    profiles: o.profiles || res.opponents.map((x) => ({ key: x.key, params: x.params })),
    result: {
      method: res.method, engine: res.engine, mode: res.mode, note: res.note,
      recommendation: res.best, alternatives: res.options.map((x) => ({ label: x.label, type: x.type, to: x.to, ev: x.evBase, se: x.seBase, evAdaptive: x.evAdaptive, foldProb: x.foldProb, method: res.method })),
      equity: res.equity, potOdds: res.potOdds, adaptation: { applied: res.adaptation.applied, reason: res.adaptation.reason, benefit: res.adaptation.benefit ?? 0 },
      computeMs: res.ms,
    },
  };
}

/** Versiegelt den Entscheidungsteil. */
export async function sealDecision(ids, decisionTime, meta = {}) {
  const rec = {
    format: BENCHMARK_FORMAT, software: { name: 'poker-adaptive-intelligence', version: VERSION, ...meta },
    ids: { session: String(ids.session), hand: String(ids.hand), decision: String(ids.decision) }, ts: ids.ts,
    decisionTime,
  };
  rec.seal = await sha256(canonical({ ids: rec.ids, ts: rec.ts, decisionTime }));
  rec.laterKnown = null;
  return rec;
}

/** Hängt später Bekanntes an (verändert das Siegel nicht). */
export function attachLaterKnown(rec, later) {
  return { ...rec, laterKnown: { ...later, _hinweis: 'Erst nach der Entscheidung bekannt; nie Eingabe einer Entscheidung.' } };
}

function findFutureKeys(o, path = '') {
  const out = [];
  if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (FUTURE_KEYS.has(k)) out.push(path + k); out.push(...findFutureKeys(v, `${path}${k}.`)); }
  return out;
}

/** Prüft einen Datensatz. @returns {Promise<{ok:boolean, errors:string[]}>} */
export async function validateRecord(r) {
  const e = [];
  if (!r || r.format !== BENCHMARK_FORMAT) return { ok: false, errors: ['falsches oder fehlendes Format'] };
  for (const k of ['session', 'hand', 'decision']) if (!r.ids || typeof r.ids[k] !== 'string' || !r.ids[k]) e.push(`ids.${k} fehlt`);
  if (typeof r.ts !== 'number') e.push('ts fehlt');
  const d = r.decisionTime;
  if (!d || typeof d !== 'object') return { ok: false, errors: [...e, 'decisionTime fehlt'] };
  const fut = findFutureKeys(d);
  if (fut.length) e.push(`Spätere Information im Entscheidungsteil: ${fut.join(', ')}`);
  const st = d.state || {};
  if (![0, 1, 2, 3].includes(st.street)) e.push('state.street ungültig');
  else if (!Array.isArray(st.board) || st.board.length !== BOARD_LEN[st.street]) e.push('Board-Länge passt nicht zur Straße (zukünftige Karten?)');
  if (Array.isArray(st.actions) && st.actions.some((a) => a.st > st.street)) e.push('Aktionen nach der Entscheidung im Entscheidungsteil');
  if (!d.hero || !Array.isArray(d.hero.cards) || d.hero.cards.length !== 2) e.push('eigene Karten fehlen');
  const res = d.result;
  if (!res || !Array.isArray(res.alternatives) || !res.alternatives.length) e.push('Alternativen fehlen');
  else {
    for (const a of res.alternatives) if (typeof a.label !== 'string' || typeof a.ev !== 'number' || !METHODS.has(a.method)) e.push(`Alternative ungültig: ${String(a && a.label).slice(0, 40)}`);
    if (!res.alternatives.some((a) => a.type === res.recommendation.type && (a.to ?? null) === (res.recommendation.to ?? null))) e.push('Empfehlung ist keine der Alternativen');
    if (typeof res.computeMs !== 'number' || res.computeMs < 0) e.push('computeMs fehlt');
  }
  if (r.seal !== (await sha256(canonical({ ids: r.ids, ts: r.ts, decisionTime: d })))) e.push('Siegel des Entscheidungsteils stimmt nicht (nachträglich verändert?)');
  if (r.laterKnown != null && typeof r.laterKnown !== 'object') e.push('laterKnown ungültig');
  return { ok: e.length === 0, errors: e };
}

/** JSON Lines: ein Datensatz je Zeile, erste Zeile Kopf {format, kind:"header", ...}. */
export function toJsonl(records, header = {}) {
  return [JSON.stringify({ format: BENCHMARK_FORMAT, kind: 'header', software: { name: 'poker-adaptive-intelligence', version: VERSION }, created: new Date().toISOString(), ...header }),
    ...records.map((r) => JSON.stringify(r))].join('\n') + '\n';
}

/** Liest JSON Lines; fehlerhafte Zeilen werden mit Zeilennummer gemeldet, nicht verschluckt. */
export function fromJsonl(text) {
  const lines = text.split('\n').filter((l) => l.trim());
  const out = { header: null, records: [], errors: [] };
  lines.forEach((l, i) => {
    let o;
    try { o = JSON.parse(l); } catch (err) { out.errors.push({ line: i + 1, error: `kein JSON: ${err.message}` }); return; }
    if (i === 0 && o.kind === 'header') { out.header = o; return; }
    out.records.push(o);
  });
  if (!out.header) out.errors.push({ line: 1, error: 'Kopfzeile fehlt' });
  return out;
}
