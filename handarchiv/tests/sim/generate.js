// Erzeugt synthetische Datensätze: Spielerpool, Sitzungen, Tischwechsel, Strategiewechsel, Zeitstempel.

import { Rng, stream } from '../../src/core/rng.js';
import { playHand } from './table.js';
import { ParamAgent, RandomAgent, makeParams } from './players.js';

/**
 * @typedef {{id:string, name?:string, type?:string, params?:object, shiftAt?:number, shiftTo?:{type?:string, params?:object}}} PlayerSpec
 * @param {object} o
 * @param {number|string} o.seed
 * @param {PlayerSpec[]} o.players
 * @param {number} o.hands            Anzahl Hände insgesamt
 * @param {number} [o.tableSize]      Spieler je Tisch (2–9), Standard 6
 * @param {number} [o.sessionHands]   Hände je Sitzung, danach neue Tischzusammensetzung (Standard 150)
 * @param {number} [o.bb] @param {number} [o.sb] @param {number} [o.ante] @param {number} [o.stackBB]
 * @param {number} [o.startTs] @param {number} [o.handMs] @param {number} [o.sessionGapMs]
 * @param {number} [o.muckLoser]      Wahrscheinlichkeit, dass ein Verlierer am Showdown nicht aufdeckt (Selection Bias)
 * @param {string} [o.ns]
 * @param {(hand:object)=>void} [o.onHand]  Rückruf je Hand (statt Sammeln, für große Läufe)
 * @param {string[]} [o.fixedTable]   feste Spieler-IDs (alle Hände an einem Tisch)
 * @param {boolean} [o.rotate]        Tischbesetzung reihum statt zufällig (jeder Spieler kommt vor)
 */
export function generate(o) {
  const ns = o.ns || 'sim';
  const tableSize = o.tableSize || 6;
  const sessionHands = o.sessionHands || 150;
  const bb = o.bb || 100, sb = o.sb || Math.floor(bb / 2), ante = o.ante || 0;
  const stackBB = o.stackBB || 100;
  const handMs = o.handMs || 45000;
  const gap = o.sessionGapMs || 6 * 3600 * 1000;
  let ts = o.startTs ?? Date.UTC(2026, 0, 1);
  const master = new Rng(o.seed);
  const pool = o.players.map((p) => ({
    spec: p,
    name: p.name || p.id,
    played: 0,
    params: p.type === 'random' ? null : makeParams(p.type || 'tag', p.params || {}),
    shifted: p.shiftTo ? makeParams(p.shiftTo.type || p.type || 'tag', p.shiftTo.params || {}) : null,
    stack: stackBB * bb,
  }));
  const byId = new Map(pool.map((x) => [x.spec.id, x]));
  const out = [];
  const stats = { hands: 0, violations: 0, chipErrors: 0 };
  let handNo = 0, sessionNo = 0;
  while (handNo < o.hands) {
    // Tisch zusammenstellen
    let ids;
    if (o.fixedTable) ids = o.fixedTable;
    else if (o.rotate) { // reihum: jede Sitzung nimmt die nächsten tableSize Spieler (deckt den ganzen Pool ab)
      const k = Math.min(tableSize, pool.length);
      ids = [...Array(k)].map((_, i) => pool[(sessionNo * k + i) % pool.length].spec.id);
    } else ids = master.shuffle(pool.map((x) => x.spec.id)).slice(0, Math.min(tableSize, pool.length));
    sessionNo++;
    const table = ids.map((id) => byId.get(id));
    const seats = table.map((x, i) => ({ seat: i, x }));
    let button = master.int(seats.length);
    for (let h = 0; h < sessionHands && handNo < o.hands; h++, handNo++) {
      for (const s of seats) {
        if (s.x.stack < 40 * bb || s.x.stack > 300 * bb) s.x.stack = stackBB * bb; // Nachkauf / Reset
      }
      const handId = `${o.seed}-${handNo}`;
      const deal = stream(hashSeed(o.seed), 'deal', handNo);
      const config = {
        seats: seats.map((s) => {
          const px = s.x;
          const active = px.shifted && px.played >= px.spec.shiftAt ? px.shifted : px.params;
          const rs = stream(hashSeed(o.seed), 'bot', px.spec.id, handNo);
          const agent = px.spec.type === 'random' ? new RandomAgent(rs, px.spec.probs) : px.spec.agent ? px.spec.agent(rs, px.played) : new ParamAgent(active, rs);
          return { seat: s.seat, player: px.spec.id, name: px.name, stack: px.stack, agent };
        }),
        button: seats[button].seat, sb, bb, ante, rng: deal, ts, handId, ns,
        reveal: o.muckLoser ? (seat, won, allIn) => won || allIn || deal.float() >= o.muckLoser : undefined,
      };
      const before = seats.reduce((a, s) => a + s.x.stack, 0);
      const { hand, finalStacks, violations } = playHand(config);
      stats.violations += violations.length;
      let after = 0;
      for (const s of seats) {
        const net = finalStacks.get(s.seat) - s.x.stack;
        s.x.stack = finalStacks.get(s.seat); s.x.played++; after += s.x.stack;
        // Handende an zustandsbehaftete Agenten melden (0.3.0, Prüfbefund B-10): Ergebnis der Hand vor Nachkauf/Reset
        const ag = config.seats.find((c) => c.seat === s.seat).agent;
        if (ag && typeof ag.handEnd === 'function') ag.handEnd({ net, bb });
      }
      if (after !== before) stats.chipErrors++;
      stats.hands++;
      if (o.onHand) o.onHand(hand); else out.push(hand);
      button = (button + 1) % seats.length;
      ts += handMs;
    }
    ts += gap;
  }
  return { hands: out, stats, endTs: ts };
}

function hashSeed(seed) {
  return typeof seed === 'number' ? seed >>> 0 : [...String(seed)].reduce((h, c) => (Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0), 2166136261);
}
