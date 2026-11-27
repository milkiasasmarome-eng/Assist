// System C (Prototyp) – Lesen und Prüfen von Austauschdatensätzen pai.benchmark/1, /2 und /3 (eigene Implementierung nach der
// Formatbeschreibung, Spezifikation Abschnitt 3; JSON-Schema docs/schemas/pai.benchmark-3.schema.json).
// Enthält: kanonisches JSON und SHA-256 (WebCrypto), Versionserkennung, Strukturprüfung (E-FORMAT), Siegelprüfung (E-FORMAT),
// Leckprüfung des Entscheidungsteils (E-LECK) und das Erzeugen versiegelter Referenzfälle (kind "reference-case").

import { finding } from './classify.js';
import { cardText, toCards } from './cards.js';

export const FORMAT_V3 = 'pai.benchmark/3';
export const READABLE = ['pai.benchmark/1', 'pai.benchmark/2', 'pai.benchmark/3'];
export const METHODS = ['exact', 'monte-carlo', 'model', 'reference-bot', 'human'];
export const KINDS = ['header', 'decision', 'reference-case', 'validation-result'];
export const CATEGORIES = ['hand-ranking', 'showdown', 'side-pot', 'equity', 'pot-odds', 'mdf', 'legality', 'decision'];
const BOARD_LEN = [0, 3, 4, 5];
// Schlüssel, die im Entscheidungsteil nie vorkommen dürfen (erst später bekannt)
const LATER_KEYS = new Set(['oracle', 'holes', 'laterKnown', 'outcome', 'showdown', 'shown', 'runout', 'actualAction', 'result_net', 'winners', 'finalBoard', 'collected']);

/** Kanonisches JSON: Schlüssel nach UTF-16-Codeeinheiten sortiert, ohne Leerraum, Schlüssel mit undefined entfallen. */
export function canonicalJson(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  if (Array.isArray(v)) return '[' + v.map((x) => (x === undefined ? 'null' : canonicalJson(x))).join(',') + ']';
  return '{' + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + canonicalJson(v[k])).join(',') + '}';
}

export async function sha256Hex(text) {
  const buf = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Formatversion 1, 2 oder 3 (null = unbekannt). */
export function formatVersion(r) {
  const i = r && typeof r.format === 'string' ? READABLE.indexOf(r.format) : -1;
  return i < 0 ? null : i + 1;
}

/** Art eines Datensatzes; /1 und /2 sowie /3 ohne kind sind Entscheidungen. */
export const kindOf = (r) => (r && r.kind) || 'decision';

const isInt = (x) => Number.isSafeInteger(x);
const isCard = (x) => isInt(x) && x >= 0 && x <= 51;
const isHex64 = (x) => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x);

/** Strukturprüfung (Pflichtfelder). @returns {object[]} Befunde E-FORMAT */
export function checkStructure(r, where = '') {
  const out = [];
  const bad = (path, message) => out.push(finding('E-FORMAT', { path: where + path, message, proof: { check: 'Strukturprüfung pai.benchmark', path: where + path } }));
  const v = formatVersion(r);
  if (!v) { bad('format', `unbekanntes Format ${r && r.format}`); return out; }
  const kind = kindOf(r);
  if (!KINDS.includes(kind)) { bad('kind', `unbekannte Art ${kind}`); return out; }
  if (v < 3 && kind !== 'decision' && kind !== 'header') bad('kind', `Art ${kind} erst ab pai.benchmark/3`);
  if (kind === 'header') return out;
  if (kind === 'decision' && v === 1) {
    for (const k of ['handId', 'decisionId']) if (typeof r[k] !== 'string' || !r[k]) bad(k, `${k} fehlt`);
    if (!Array.isArray(r.alternatives) || !r.alternatives.length) bad('alternatives', 'Alternativen fehlen');
    else r.alternatives.forEach((a, i) => { if (typeof a.action !== 'string' || typeof a.ev !== 'number' || !METHODS.includes(a.method)) bad(`alternatives[${i}]`, 'Alternative ungültig'); });
    if (typeof r.checksum !== 'string') bad('checksum', 'Prüfsumme fehlt');
    return out;
  }
  if (kind === 'decision') {
    if (!r.ids || !['session', 'hand', 'decision'].every((k) => typeof r.ids[k] === 'string' && r.ids[k])) bad('ids', 'ids.session/hand/decision fehlen');
    if (typeof r.ts !== 'number') bad('ts', 'ts fehlt');
    if (!isHex64(r.seal)) bad('seal', 'Siegel fehlt oder ist kein SHA-256-Hexwert');
    const d = r.decisionTime;
    if (!d || typeof d !== 'object') { bad('decisionTime', 'decisionTime fehlt'); return out; }
    const s = d.state || {};
    if (![0, 1, 2, 3].includes(s.street)) bad('decisionTime.state.street', 'Straße ungültig');
    if (!Array.isArray(s.board) || !s.board.every(isCard)) bad('decisionTime.state.board', 'Board ungültig');
    for (const k of ['pot', 'toCall', 'sb', 'bb', 'button']) if (!isInt(s[k]) || s[k] < 0) bad(`decisionTime.state.${k}`, `${k} fehlt oder ist keine ganze Zahl`);
    if (!Array.isArray(s.players) || s.players.length < 2) bad('decisionTime.state.players', 'Spieler fehlen');
    if (!Array.isArray(s.actions)) bad('decisionTime.state.actions', 'Aktionen fehlen');
    if (!d.hero || !isInt(d.hero.seat) || !Array.isArray(d.hero.cards) || d.hero.cards.length !== 2 || !d.hero.cards.every(isCard) || d.hero.cards[0] === d.hero.cards[1]) bad('decisionTime.hero', 'eigene Karten/Platz ungültig');
    const res = d.result;
    if (!res || !Array.isArray(res.alternatives) || !res.alternatives.length) bad('decisionTime.result.alternatives', 'Alternativen fehlen');
    else res.alternatives.forEach((a, i) => { if (typeof a.type !== 'string' || typeof a.label !== 'string' || typeof a.ev !== 'number' || !METHODS.includes(a.method)) bad(`decisionTime.result.alternatives[${i}]`, 'Alternative ungültig'); });
    if (!res || !res.recommendation || typeof res.recommendation.type !== 'string') bad('decisionTime.result.recommendation', 'Empfehlung fehlt');
    if (res && !(isInt(res.computeMs) || (typeof res.computeMs === 'number' && res.computeMs >= 0))) bad('decisionTime.result.computeMs', 'Rechenzeit fehlt');
    return out;
  }
  if (kind === 'reference-case') {
    if (typeof r.caseId !== 'string' || !r.caseId) bad('caseId', 'caseId fehlt');
    if (!CATEGORIES.includes(r.category)) bad('category', `unbekannte Kategorie ${r.category}`);
    for (const k of ['input', 'expected', 'proof', 'generator']) if (!r[k] || typeof r[k] !== 'object') bad(k, `${k} fehlt`);
    if (r.proof && typeof r.proof.method !== 'string') bad('proof.method', 'Nachweisverfahren fehlt');
    if (!isHex64(r.seal)) bad('seal', 'Siegel fehlt');
    return out;
  }
  if (kind === 'validation-result') {
    if (!r.target || typeof r.target.system !== 'string') bad('target.system', 'geprüftes System fehlt');
    if (!Array.isArray(r.checks)) bad('checks', 'Prüfungen fehlen');
    return out;
  }
  return out;
}

/** Siegel bzw. Prüfsumme nachrechnen. @returns {Promise<object[]>} Befunde E-FORMAT */
export async function checkSeal(r) {
  const v = formatVersion(r), kind = kindOf(r);
  let expected, field;
  if (kind === 'decision' && v === 1) { field = 'checksum'; expected = await sha256Hex(canonicalJson({ ...r, checksum: undefined })); }
  else if (kind === 'decision') { field = 'seal'; expected = await sha256Hex(canonicalJson({ ids: r.ids, ts: r.ts, decisionTime: r.decisionTime })); }
  else if (kind === 'reference-case') { field = 'seal'; expected = await sha256Hex(canonicalJson(sealedPartOfCase(r))); }
  else return [];
  if (r[field] === expected) return [];
  return [finding('E-FORMAT', { path: field, message: `${field} stimmt nicht (nachträglich verändert?)`, expected, observed: r[field], proof: { check: 'SHA-256 über kanonisches JSON', scope: kind === 'decision' && v > 1 ? '{ids, ts, decisionTime}' : kind } })];
}

function scanCards(o, path, visit) {
  if (Array.isArray(o)) {
    if (o.length >= 2 && o.every(isCard)) visit(path, o, null);
    o.forEach((x, i) => scanCards(x, `${path}[${i}]`, visit));
  } else if (o && typeof o === 'object') for (const [k, x] of Object.entries(o)) scanCards(x, path ? `${path}.${k}` : k, visit);
  else if (typeof o === 'string') visit(path, null, o);
}

function keyPaths(o, path, out) {
  if (o && typeof o === 'object') for (const [k, x] of Object.entries(o)) { const p = path ? `${path}.${k}` : k; if (LATER_KEYS.has(k)) out.push(p); keyPaths(x, p, out); }
  return out;
}

// Kartennotation in Texten: zusammenhängende Folgen wie "Ah", "4c7h" oder "AhKd", nicht Teil eines Wortes ("Ahnung")
const tokenRe = /(?<![A-Za-z0-9])((?:[2-9TJQKA][cdhs])+)(?![A-Za-z0-9])/g;
const tokensOf = (s) => new Set([...s.matchAll(tokenRe)].flatMap((m) => m[1].match(/../g)));

/**
 * Leckprüfung eines Entscheidungsdatensatzes (/2, /3): spätere Schlüssel, Board-Länge, Aktionen späterer Straßen und –
 * falls laterKnown die verdeckten Karten enthält – Vorkommen verdeckter Karten anderer Spieler oder späterer Board-Karten
 * irgendwo im Entscheidungsteil (Zahlenfelder als Paar im selben Feld, Text als Kartennotation).
 * @returns {object[]} Befunde E-LECK
 */
export function checkLeaks(r) {
  const out = [];
  const leak = (path, message, proof) => out.push(finding('E-LECK', { path, message, proof }));
  const d = r && r.decisionTime;
  if (!d) return out;
  for (const p of keyPaths(d, 'decisionTime', [])) leak(p, `Schlüssel „${p.split('.').pop()}“ ist erst nach der Entscheidung bekannt`, { rule: 'Schlüsselliste später bekannter Felder', path: p });
  const st = d.state || {};
  if ([0, 1, 2, 3].includes(st.street) && Array.isArray(st.board) && st.board.length !== BOARD_LEN[st.street]) leak('decisionTime.state.board', `Board mit ${st.board.length} Karten auf Straße ${st.street}`, { rule: 'Board-Länge je Straße 0/3/4/5', street: st.street });
  if (Array.isArray(st.actions)) st.actions.forEach((a, i) => { if (a && a.st > st.street) leak(`decisionTime.state.actions[${i}]`, `Aktion der Straße ${a.st} im Entscheidungsteil der Straße ${st.street}`, { rule: 'Aktionen nur bis zur aktuellen Straße' }); });
  const lk = r.laterKnown;
  const holes = lk && lk.oracle && lk.oracle.holes;
  const heroSeat = d.hero && d.hero.seat;
  const hidden = [];
  const asCards = (x) => { try { const cs = toCards(x); return cs.every(isCard) ? cs : null; } catch { return null; } };
  if (holes && typeof holes === 'object') for (const [seat, raw] of Object.entries(holes)) { const cs = asCards(raw); if (Number(seat) !== heroSeat && cs && cs.length === 2) hidden.push({ seat: Number(seat), cards: cs }); }
  const fb = lk && lk.finalBoard ? asCards(lk.finalBoard) : null;
  const future = fb && Array.isArray(st.board) ? fb.slice(st.board.length) : [];
  if (hidden.length || future.length) {
    scanCards(d, 'decisionTime', (path, arr, str) => {
      for (const h of hidden) {
        const hit = arr ? arr.includes(h.cards[0]) && arr.includes(h.cards[1]) : tokensOf(str).has(cardText(h.cards[0])) && tokensOf(str).has(cardText(h.cards[1]));
        if (hit) leak(path, `verdeckte Karten von Platz ${h.seat} im Entscheidungsteil`, { rule: 'verdeckte Karten anderer Spieler sind vor dem Showdown nicht öffentlich', seat: h.seat, cards: h.cards.map(cardText) });
      }
      if (arr && future.length && Array.isArray(st.board) && st.board.length && arr.length > st.board.length && st.board.every((c) => arr.includes(c)) && future.some((c) => arr.includes(c))) leak(path, 'spätere Board-Karte im Entscheidungsteil', { rule: 'Board nur bis zur aktuellen Straße', future: future.map(cardText) });
    });
  }
  return out;
}

/** Teil eines Referenzfalls, über den das Siegel gebildet wird. */
export function sealedPartOfCase(r) {
  return { caseId: r.caseId, category: r.category, generator: r.generator, input: r.input, expected: r.expected, proof: r.proof };
}

/** Versiegelter Referenzfall pai.benchmark/3. */
export async function makeReferenceCase({ caseId, category, generator, input, expected, proof }) {
  const rec = { format: FORMAT_V3, kind: 'reference-case', caseId, category, generator, input, expected, proof };
  rec.seal = await sha256Hex(canonicalJson(sealedPartOfCase(rec)));
  return rec;
}

/** JSON Lines mit Kopfzeile (pai.benchmark/3). */
export function toJsonLines(records, header) {
  return [JSON.stringify({ format: FORMAT_V3, kind: 'header', ...header }), ...records.map((r) => JSON.stringify(r))].join('\n') + '\n';
}

/** Liest JSON Lines (/2 oder /3); defekte Zeilen werden mit Zeilennummer als E-FORMAT gemeldet. */
export function fromJsonLines(text) {
  const out = { header: null, records: [], findings: [] };
  text.split('\n').forEach((line, i) => {
    if (!line.trim()) return;
    let o;
    try { o = JSON.parse(line); } catch (e) { out.findings.push(finding('E-FORMAT', { path: `Zeile ${i + 1}`, message: `kein JSON: ${e.message}`, proof: { check: 'JSON.parse', line: i + 1 } })); return; }
    if (o && o.kind === 'header' && !out.header) out.header = o; else out.records.push(o);
  });
  if (!out.header) out.findings.push(finding('E-FORMAT', { path: 'Zeile 1', message: 'Kopfzeile fehlt', proof: { check: 'Kopfzeile kind=header' } }));
  return out;
}
