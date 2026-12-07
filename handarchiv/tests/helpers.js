// Hilfen für Tests: handkonstruierte Hände im Format pai.hand/1 aus einem Ablaufskript.
import { HandState } from '../src/data/state.js';
import { parseCards } from '../src/core/cards.js';
import { evaluate } from '../src/math/evaluator.js';
import { SCHEMA } from '../src/core/version.js';

/**
 * @param {object} o
 * @param {string[]} o.players   Spieler-IDs je Platz (Platz = Index)
 * @param {number} [o.button]
 * @param {number[]|number} [o.stacks]
 * @param {Array<[string, number?]>} o.script  Aktionen in Zugreihenfolge, z. B. ['raise', 250], ['call'], ['next'] für neue Straße
 * @param {string[]} [o.board]
 * @param {Object<number,string>} [o.cards]   Karten je Platz (für Showdown/Aufdecken)
 * @param {number[]} [o.show]  aufgedeckte Plätze (Standard: alle mit Karten am Showdown)
 */
export function scriptHand(o) {
  const n = o.players.length;
  const stacks = Array.isArray(o.stacks) ? o.stacks : new Array(n).fill(o.stacks ?? 10000);
  const sb = o.sb ?? 50, bb = o.bb ?? 100;
  const st = new HandState({ seats: o.players.map((_, i) => ({ seat: i, stack: stacks[i] })), button: o.button ?? 0, sb, bb });
  st.postForced();
  for (const [type, to] of o.script) {
    if (type === 'next') { st.nextStreet(); continue; }
    st.apply({ type, to });
  }
  while (!st.handOver && st.roundComplete && st.street < 3) st.nextStreet();
  const live = st.players.filter((p) => !p.folded).map((p) => p.seat);
  const showdown = live.length > 1;
  const board = o.board || [];
  let scores = new Map();
  if (showdown) {
    const b = parseCards(board);
    for (const s of live) scores.set(s, evaluate([...parseCards(o.cards[s]), ...b]));
  }
  const res = st.settle(scores);
  const showSeats = o.show ?? (showdown ? live : []);
  const id = o.id || `t${Math.abs(hashStr(JSON.stringify(o.script) + (o.ts || 0) + o.players.join()))}`;
  return {
    schema: SCHEMA.hand, id: `${o.ns || 'test'}:${id}`, source: { ns: o.ns || 'test', handId: id, origin: 'simulation' },
    ts: o.ts ?? Date.UTC(2026, 10, 1), game: { sb, bb, ante: 0 }, button: o.button ?? 0,
    seats: o.players.map((p, i) => ({ seat: i, player: p, name: o.names ? o.names[i] : p, stack: stacks[i] })),
    hero: null, heroCards: null,
    actions: st.actions.map((a) => ({ st: a.st, seat: a.seat, type: a.type, amount: a.amount, to: a.to, allIn: a.allIn })),
    board: showdown ? board : board.slice(0, [0, 3, 4, 5][st.street]),
    shown: showSeats.map((s) => ({ seat: s, cards: o.cards[s] })),
    result: { collected: res.collected, rake: 0, showdown },
  };
}

function hashStr(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; return h; }

/**
 * Synthetische Testumgebung im Archiv anlegen und freigeben (Quellklasse „synthetisch“, Nachweisart „synthetisch“, K2/H1) und die
 * angegebenen Aufzeichnungen zuordnen. Ohne diesen Schritt übernimmt das Archiv keine Daten.
 * @returns {Promise<object>} die Umgebung (buildEnvironment, freigegeben)
 */
export async function freigebenSynthetisch(archive, envId, aufnahmen = [], { identitaet = 'sitzung', generischStabil = false, layout = null, grammar = null } = {}) {
  const { buildEnvironment } = await import('../src/layouts/profiles.js');
  // gültiges Layout als Grundlage (Inhalt für diese Tests ohne Bedeutung), nur Kennung und Name synthetisch
  const base = JSON.parse((await import('node:fs')).readFileSync(new URL('../src/layouts/pokertrainer-2.1/profil.json', import.meta.url), 'utf8'));
  const L = layout || { ...base, id: envId, trainer: `Synthetisch ${envId}`, logGrammar: undefined };
  const env = buildEnvironment(L, grammar, { identitaet, generischStabil },
    { format: 'pai.quelle/1', quellklasse: 'synthetisch', programm: 'Testgerüst', computergegner: true, echtgeld: false, nachweis: { art: 'synthetisch', werte: [] } });
  await archive.saveEnvironment(env, { mitgeliefert: true });
  await archive.nachweisAnlegen(env.id, { art: 'synthetisch', bestaetigt: true });
  for (const a of aufnahmen) await archive.quellenZuordnen(a, [env.id], 'aufnahmestart');
  return { ...env, freigegeben: true };
}
