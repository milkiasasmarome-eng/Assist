// Adapter: Ereignisstrom des PokerTrainers (format "PokerTrainer-Ereignisse", Schema 1, ab PokerTrainer 2.2; Export
// „Export Ereignisse (PAI)“ in der Handhistorie) → Entscheidungsereignisse "pai-events-v1" für die eigene Nachanalyse.
//
// Grundsätze (Integration 0.4.0, Arbeitspaket 13):
// - Gelesen wird je Entscheidung nur der zum Entscheidungszeitpunkt beobachtbare Zustand (observed.publicView: eigene Karten,
//   Board der laufenden Straße, öffentliche Aktionen, Plätze mit Startstacks). Daraus wird ein frisches Ereignis aufgebaut
//   (Positivliste); nichts anderes aus der Datei gelangt in die Berechnung.
// - NIE gelesen werden: der Empfehlungskanal des Trainer-Coaches (recommendations["pokertrainer-coach"]), die Gegnerwerte
//   des Trainers (observed.opponents, abgeleitete Analyse des Trainers), afterHand und handRecord. Der Kanal "pai" muss leer sein
//   (der Trainer füllt ihn nie); PAI schreibt seine Empfehlungen in eine eigene Ausgabe, nicht in die Datei des Trainers.
// - Abgelehnt (je Entscheidung, mit Grund, nie geraten): verdeckte Karten anderer Spieler, Feld `oracle`, unbekannte Felder,
//   mehr Aktionen als bis zur Entscheidung, Boardkarten späterer Straßen, widersprüchliche Doppelangaben.
// - handRecord ist für das Gegnergedächtnis NICHT geeignet (ohne Zeitstempel, nicht sprechende ID ⇒ Doppelzählung mit derselben
//   Hand aus einer Sicherung); Hände ins Gedächtnis nur über die Sicherung (`fromPokerTrainerBackup`) oder die Live-Schnittstelle.
// Die Prüfung gegen die eigene Regel-Engine (Pot, Call-Betrag, Raise-Grenzen) übernimmt `decisionEventsFromTrainerEvents`
// in src/coach/replay.js (Modul H), damit dieses Datenmodul nicht von der Strategie-Engine abhängt.

import { hashString } from '../../core/rng.js';
import { fromTrainerDecision } from '../../strategy/view.js';

export const EVENTS_FORMAT = 'PokerTrainer-Ereignisse';
export const EVENTS_SCHEMAS = Object.freeze([1]);
const STREETS = ['preflop', 'flop', 'turn', 'river'];
const BOARD_LEN = [0, 3, 4, 5];
const TYPES = new Set(['sb', 'bb', 'fold', 'check', 'call', 'bet', 'raise']);
// Positivlisten (Stand PokerTrainer 2.2.0 und 2.3.0, docs/PAI_INTEGRATION.md des Trainers)
const TOP_KEYS = new Set(['format', 'schemaVersion', 'software', 'channels', 'separation', 'hands', 'events', 'contentHash', 'payload']);
const HAND_KEYS = new Set(['handId', 'events', 'afterHand', 'handRecord']);
const EVENT_KEYS = new Set(['type', 'decisionId', 'actionIndex', 'complete', 'observed', 'recommendations', 'chosen']);
const OBS_KEYS = new Set(['street', 'heroSeat', 'position', 'holeCards', 'board', 'button', 'blinds', 'potTotal', 'toCall', 'stacks', 'actions', 'legal', 'opponents', 'publicView']);
const PV_KEYS = new Set(['seat', 'street', 'board', 'button', 'bb', 'sb', 'n', 'no', 'cards', 'pot', 'cur', 'raises', 'pfa', 'opener', 'limpers', 'callsSince', 'lastFull', 'legal', 'players', 'actions']);
const PV_PLAYER_KEYS = new Set(['seat', 'id', 'name', 'pos', 'stack', 'bet', 'total', 'folded', 'allIn', 'hero', 'start']);
const PV_ACTION_KEYS = new Set(['st', 's', 't', 'a', 'ai', 'tc', 'pot', 'cur', 'cr']);
const CHANNELS = new Set(['pokertrainer-coach', 'pai']);
const CARD = /^[2-9TJQKA][cdhs]$/;
const ID = /^[A-Za-z0-9_\-]{1,80}$/;
const SAFE_NAME = (s) => String(s ?? '').replace(/[^\p{L}\p{N} .'\-]/gu, '').slice(0, 40);
const safe = (x, lo, hi) => Number.isSafeInteger(x) && x >= lo && x <= hi;

/** FNV-1a (32 Bit, hexadezimal, 8 Stellen) über JSON.stringify(payload) – Prüfsumme des Trainer-Exports, unabhängig nachgebildet. */
export const fnv1aHex = (s) => hashString(s).toString(16).padStart(8, '0');

/** Erkennt einen Ereignisstrom des PokerTrainers. */
export function isPokerTrainerEvents(json) {
  return !!json && typeof json === 'object' && json.format === EVENTS_FORMAT && Array.isArray(json.payload);
}

function unknownKey(o, allowed) { for (const k of Object.keys(o)) if (!allowed.has(k)) return k; return null; }

/**
 * Ein Entscheidungseintrag → Ereignis "pai-events-v1" (nur beobachtbarer Zustand). Wirft mit Grund bei Lecks oder Widersprüchen.
 * @returns {{event:object, actual:{t:string,a:number}|null, trainerState:object}}
 */
export function convertDecision(e, handId) {
  if (!e || typeof e !== 'object' || Array.isArray(e)) throw new Error('Ereignis ist kein Objekt');
  let k = unknownKey(e, EVENT_KEYS);
  if (k) throw new Error(`Unbekanntes Feld im Ereignis: ${k}`);
  if (e.type !== 'decision') throw new Error(`Unbekannter Ereignistyp ${String(e.type).slice(0, 20)}`);
  if (typeof e.decisionId !== 'string' || !ID.test(e.decisionId)) throw new Error('Ungültige Entscheidungs-ID');
  if (!e.recommendations || typeof e.recommendations !== 'object') throw new Error('Empfehlungskanäle fehlen');
  // Kanäle nur auf Form prüfen (kein Inhalt wird gelesen): bekannte Namen, "pai" leer
  for (const c of Object.keys(e.recommendations)) if (!CHANNELS.has(c)) throw new Error(`Unbekannter Empfehlungskanal ${c.slice(0, 30)}`);
  if (e.recommendations.pai !== null && e.recommendations.pai !== undefined) throw new Error('Kanal „pai“ ist nicht leer (wird nur von PAI selbst geschrieben, nie in der Trainer-Datei)');
  const o = e.observed;
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('Beobachteter Zustand fehlt');
  if ((k = unknownKey(o, OBS_KEYS))) throw new Error(`Unbekanntes Feld im beobachteten Zustand: ${k}`);
  const pv = o.publicView;
  if (!pv || typeof pv !== 'object' || Array.isArray(pv)) throw new Error('Spielzustand (publicView) fehlt');
  if ((k = unknownKey(pv, PV_KEYS))) throw new Error(`Unbekanntes Feld im Spielzustand: ${k}`);
  if (!Array.isArray(pv.players) || pv.players.length < 2 || pv.players.length > 9) throw new Error('Ungültige Plätze');
  for (const p of pv.players) {
    if (!p || typeof p !== 'object') throw new Error('Ungültiger Platz');
    // verdeckte Karten anderer Spieler (unter welchem Namen auch immer) ⇒ Ablehnung
    if ((k = unknownKey(p, PV_PLAYER_KEYS))) throw new Error(k === 'cards' ? 'Verdeckte Karten eines Spielers im beobachteten Zustand' : `Unbekanntes Feld bei Platz ${p.seat}: ${k}`);
    if (!safe(p.seat, 0, 8) || !safe(p.start, 0, 1e12) || typeof p.id !== 'string' || !/^[A-Za-z0-9_\-]{1,40}$/.test(p.id)) throw new Error('Ungültige Platzangaben');
  }
  if (!Array.isArray(pv.actions) || pv.actions.length > 400) throw new Error('Ungültige Aktionen');
  for (const a of pv.actions) {
    if (!a || typeof a !== 'object' || (k = unknownKey(a, PV_ACTION_KEYS))) throw new Error(`Unbekanntes Feld in Aktionen: ${k}`);
    if (!TYPES.has(a.t) || !safe(a.st, 0, 3) || !safe(a.s, 0, 8) || !safe(a.a ?? 0, 0, 1e12)) throw new Error('Ungültige Aktionswerte');
  }
  const street = STREETS.indexOf(o.street);
  if (street < 0 || pv.street !== street) throw new Error('Straße unbekannt oder widersprüchlich');
  if (!Array.isArray(o.holeCards) || o.holeCards.length !== 2 || !o.holeCards.every((c) => CARD.test(c))) throw new Error('Genau zwei eigene Karten erforderlich');
  if (!Array.isArray(o.board) || !o.board.every((c) => CARD.test(c))) throw new Error('Ungültiges Board');
  if (o.board.length !== BOARD_LEN[street]) throw new Error('Boardkarten passen nicht zur Straße (spätere Karten?)');
  if (!Array.isArray(pv.board) || pv.board.length !== o.board.length || !Array.isArray(pv.cards) || pv.cards.length !== 2) throw new Error('Spielzustand: Board oder eigene Karten widersprüchlich');
  if (!safe(e.actionIndex, 0, 400) || pv.actions.length !== e.actionIndex || !Array.isArray(o.actions) || o.actions.length !== e.actionIndex) throw new Error('Mehr oder weniger Aktionen als bis zur Entscheidung');
  for (let i = 0; i < pv.actions.length; i++) {
    const a = pv.actions[i], b = o.actions[i];
    if (!b || b.seat !== a.s || b.type !== a.t || STREETS.indexOf(b.street) !== a.st || (b.amount ?? 0) !== (a.a ?? 0)) throw new Error(`Aktion ${i + 1}: Doppelangabe widersprüchlich`);
  }
  if (!safe(o.heroSeat, 0, 8) || pv.seat !== o.heroSeat || !pv.players.some((p) => p.seat === o.heroSeat)) throw new Error('Platz des Spielers widersprüchlich');
  if (!o.blinds || !safe(o.blinds.sb, 1, 1e12) || !safe(o.blinds.bb, o.blinds.sb, 1e12) || pv.sb !== o.blinds.sb || pv.bb !== o.blinds.bb) throw new Error('Blinds widersprüchlich');
  if (!safe(o.button, 0, 8) || pv.button !== o.button) throw new Error('Button widersprüchlich');
  const all = [...o.holeCards, ...o.board];
  if (new Set(all).size !== all.length) throw new Error('Karten doppelt');
  const event = {
    v: 1, type: 'decision', decisionId: e.decisionId, handId: String(handId),
    heroSeat: o.heroSeat, heroCards: o.holeCards.join(''), board: o.board.slice(), street,
    button: o.button, sb: o.blinds.sb, bb: o.blinds.bb,
    seats: pv.players.map((p) => ({ seat: p.seat, id: p.id, name: SAFE_NAME(p.name), start: p.start })),
    actions: pv.actions.map((a) => ({ st: a.st, s: a.s, t: a.t, a: a.a ?? 0 })),
  };
  // Vom Trainer berechnete Kennwerte des öffentlichen Zustands, nur zum Abgleich mit der eigenen Regel-Engine (keine Analyse)
  const L = o.legal || {};
  const trainerState = { pot: o.potTotal, toCall: o.toCall, callAmount: L.callAmount, canRaise: !!L.raise, minTo: L.minTo, maxTo: L.maxTo };
  const ch = e.chosen;
  const actual = ch && TYPES.has(ch.type) ? { t: ch.type, a: Number.isSafeInteger(ch.amount) ? ch.amount : 0 } : null;
  return { event, actual, trainerState };
}

/**
 * Liest einen Ereignisstrom. Unvollständige Entscheidungen (complete = false) werden gezählt, nicht umgewandelt.
 * @returns {{decisions:{event:object, actual:object|null, trainerState:object}[], errors:{hand:string|null, decisionId:string|null, error:string}[], meta:object}}
 */
export function fromPokerTrainerEvents(json, { verifyHash = true } = {}) {
  if (!isPokerTrainerEvents(json)) throw new Error(`Kein Ereignisstrom des PokerTrainers (format "${EVENTS_FORMAT}" erwartet)`);
  if (!EVENTS_SCHEMAS.includes(json.schemaVersion)) throw new Error(`Nicht unterstützte Schema-Version ${String(json.schemaVersion).slice(0, 10)} (unterstützt: ${EVENTS_SCHEMAS.join(', ')})`);
  const extra = unknownKey(json, TOP_KEYS);
  if (extra) throw new Error(`Unbekanntes Feld im Ereignisstrom: ${extra}`);
  if (JSON.stringify(json).includes('"oracle":')) throw new Error('Ereignisstrom enthält verdeckte Referenzinformation (oracle) – nicht zulässig');
  const hashOk = fnv1aHex(JSON.stringify(json.payload)) === json.contentHash;
  if (verifyHash && !hashOk) throw new Error('Prüfsumme stimmt nicht – Datei verändert oder beschädigt');
  const decisions = [], errors = [];
  let incomplete = 0;
  const seen = new Set();
  json.payload.forEach((h) => {
    const hid = h && typeof h.handId === 'string' && ID.test(h.handId) ? h.handId : null;
    if (!h || typeof h !== 'object' || !hid || !Array.isArray(h.events) || unknownKey(h, HAND_KEYS)) { errors.push({ hand: hid, decisionId: null, error: 'Ungültiger Handeintrag' }); return; }
    for (const e of h.events) {
      if (e && e.complete === false) { incomplete++; continue; }
      try {
        const d = convertDecision(e, hid);
        if (seen.has(d.event.decisionId)) throw new Error('Entscheidungs-ID doppelt');
        seen.add(d.event.decisionId);
        decisions.push(d);
      } catch (err) {
        errors.push({ hand: hid, decisionId: e && typeof e.decisionId === 'string' ? e.decisionId.slice(0, 80) : null, error: err.message });
      }
    }
  });
  const sw = json.software && typeof json.software === 'object' ? { name: String(json.software.name ?? '').slice(0, 40), version: String(json.software.version ?? '').slice(0, 20) } : null;
  return { decisions, errors, meta: { format: json.format, schemaVersion: json.schemaVersion, software: sw, hands: json.payload.length, incomplete, contentHash: json.contentHash, hashOk } };
}

// 0.6.0 aus src/coach/replay.js hierher verlegt (Befund A3)
/**
 * Entscheidungen aus einem Ereignisstrom des PokerTrainers (Schema 1). Jede Entscheidung wird mit der eigenen Regel-Engine
 * nachgespielt; Pot, Call-Betrag und Raise-Grenzen müssen mit den Angaben des Trainers übereinstimmen, sonst wird sie mit Grund
 * abgelehnt (nicht geraten). Die Empfehlungen des Trainer-Coaches werden weder gelesen noch zurückgegeben.
 * @returns {{decisions:{event:object, actual:object|null}[], errors:object[], meta:object}}
 */
export function decisionEventsFromTrainerEvents(json, o = {}) {
  const r = fromPokerTrainerEvents(json, o);
  const ns = o.ns || 'pokertrainer';
  const decisions = [], errors = r.errors.slice();
  for (const d of r.decisions) {
    try {
      const v = fromTrainerDecision(d.event, ns);
      const L = v.legal, T = d.trainerState;
      const diff = [];
      if (L.pot !== T.pot) diff.push(`Pot ${L.pot} ≠ ${T.pot}`);
      if (L.toCall !== T.callAmount) diff.push(`Call-Betrag ${L.toCall} ≠ ${T.callAmount}`);
      if (L.canRaise !== T.canRaise) diff.push('Raise-Recht');
      else if (L.canRaise && (L.minTo !== T.minTo || L.maxTo !== T.maxTo)) diff.push(`Raise-Grenzen ${L.minTo}–${L.maxTo} ≠ ${T.minTo}–${T.maxTo}`);
      if (diff.length) throw new Error(`Zustand widerspricht der eigenen Regel-Engine: ${diff.join(', ')}`);
      decisions.push({ event: d.event, actual: d.actual });
    } catch (e) {
      errors.push({ hand: d.event.handId, decisionId: d.event.decisionId, error: e.message });
    }
  }
  return { decisions, errors, meta: { ...r.meta, checked: r.decisions.length } };
}

