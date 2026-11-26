// Modul G ↔ F: Fold-Wahrscheinlichkeit eines Gegners aus dem aktiven ML-Modell (Modul F) für die Strategie-Engine.
//
// Das Modell sagt die Aktion eines Gegners in einer Situation vorher (fold/check/call/bet/raise), nicht abhängig von
// der Einsatzgröße. Die Engine nutzt P(fold) als Fold-Rate bei Standardgröße (f0) und skaliert sie wie den
// Modellparameter über das MDF-Verhältnis. Ohne geladenes Modell: Bayes-Rückfall von Modul F.
// Eingaben: nur öffentliche Informationen der Entscheidungssicht und PAI-eigene ML-Profile aus abgeschlossenen Händen.

import { ModelRegistry, createFileStore } from '../ml/registry.js';
import { createPredictor } from '../ml/predictor.js';
import { newMLProfile, updateMLProfile } from '../ml/profile-stats.js';
import { extractHand } from '../memory/extract.js';
import { publicView } from '../data/hand.js';
import { boardTexture } from '../math/board.js';

const stackBucket = (bbs) => (bbs < 20 ? '<20' : bbs < 40 ? '20–40' : bbs < 80 ? '40–80' : bbs < 150 ? '80–150' : '≥150');

/** Kontext (Format von Modul F) für Gegner v, der dem Einsatz des Helden auf "to" gegenübersteht. */
export function mlContext(view, v, to) {
  const st = view.street;
  const hero = view.players.find((p) => p.seat === view.hero);
  const live = view.players.filter((p) => !p.folded);
  const pre = view.actions.filter((a) => a.st === 0);
  const raisesPre = pre.filter((a) => a.type === 'raise').length;
  let facing;
  if (st === 0) { const r = raisesPre + 1; facing = r === 1 ? 'raise' : r === 2 ? '3bet' : '4bet+'; }
  else facing = view.actions.some((a) => a.st === st && (a.type === 'bet' || a.type === 'raise')) ? 'raise' : 'bet';
  const cost = Math.min(to - v.commit, v.stack);
  const lastRaise = [...pre].reverse().find((a) => a.type === 'raise');
  const mine = view.actions.filter((a) => a.seat === v.seat && !['sb', 'bb', 'ante'].includes(a.type));
  const ctx = {
    st, facing, canCheck: false, canRaise: v.stack > cost,
    pos: v.pos, stack: stackBucket(Math.min(v.stack + v.commit, hero.stack + hero.commit) / view.bb),
    nOpp: live.length - 1, limpers: st === 0 && raisesPre === 0 ? pre.filter((a) => a.type === 'call').length : 0,
    prev: mine.length ? mine[mine.length - 1].type : 'none',
  };
  if (st > 0) {
    const tex = boardTexture(view.board);
    ctx.isPFA = !!lastRaise && lastRaise.seat === v.seat;
    ctx.ip = isLastToAct(view, v.seat);
    ctx.tex = tex.bucket + (tex.paired ? '+paired' : '');
    ctx.suit = tex.suitClass;
  }
  return ctx;
}

function isLastToAct(view, seat) {
  const seats = view.players.map((p) => p.seat).sort((a, b) => a - b);
  const bi = seats.indexOf(view.button);
  let last = null;
  for (let k = 1; k <= seats.length; k++) { const s = seats[(bi + k) % seats.length]; if (!view.players.find((p) => p.seat === s).folded) last = s; }
  return last === seat;
}

/**
 * Erzeugt die Brücke. registryDir: Verzeichnis mit registry.json (Node); im Browser: store mit read(name).
 * @returns {Promise<{predictFold:Function, observe:Function, version:string, source:string}>}
 */
export async function createMlFold({ registryDir = new URL('../../models/', import.meta.url).pathname, store = null } = {}) {
  let reg = null;
  try {
    reg = await ModelRegistry.open(store || createFileStore(registryDir));
    await reg.loadActive();
  } catch { reg = null; }
  const pred = createPredictor(reg);
  const profiles = new Map();
  return {
    version: pred.version, source: pred.source, method: 'model',
    /** P(fold) des Gegners v gegen den Einsatz auf to (Standardgrößen-Rate, Skalierung übernimmt die Engine). */
    predictFold(v, { view, to }) {
      const p = profiles.get(v.key) || newMLProfile();
      const r = pred.predict(mlContext(view, v, to), p);
      return Number.isFinite(r.fold) ? r.fold : null;
    },
    /** Abgeschlossene Hand (öffentliche Sicht) in die ML-Profile übernehmen. */
    observe(hand, selfKey = null) {
      for (const o of extractHand(publicView(hand)).values()) {
        if (o.key === selfKey) continue;
        let p = profiles.get(o.key);
        if (!p) profiles.set(o.key, (p = newMLProfile()));
        updateMLProfile(p, o);
      }
    },
    profiles,
  };
}
