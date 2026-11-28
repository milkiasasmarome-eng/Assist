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
  // Raise-Recht wie in der Regel-Engine (Prüfrunde 3, F-1): eigener Stack über dem Einsatz, mindestens ein weiterer
  // handlungsfähiger Spieler nach der Aktion des Helden, voller Raise oder noch nicht gehandelt
  const heroAllIn = hero.stack - (to - hero.commit) <= 0;
  const others = live.filter((p) => p.seat !== v.seat && !(p.seat === view.hero ? heroAllIn : p.allIn || p.stack === 0)).length;
  const fullRaise = view.legal ? to >= view.legal.minTo : true;
  const actedThisStreet = view.actions.some((a) => a.st === st && a.seat === v.seat && !['sb', 'bb', 'ante'].includes(a.type));
  const canRaise = v.stack > cost && others > 0 && (fullRaise || !actedThisStreet);
  // effektiver Stack und Limper wie in extract.js (F-2): gegen den tiefsten anderen aktiven Spieler, Limper vor dem ersten Raise
  const otherMax = Math.max(...live.filter((p) => p.seat !== v.seat).map((p) => p.stack + p.commit));
  const firstRaise = pre.findIndex((a) => a.type === 'raise');
  const limpers = (firstRaise < 0 ? pre : pre.slice(0, firstRaise)).filter((a) => a.type === 'call').length;
  const ctx = {
    st, facing, canCheck: false, canRaise,
    pos: v.pos, stack: stackBucket(Math.min(v.stack + v.commit, otherMax) / view.bb),
    nOpp: live.length - 1, limpers: st === 0 ? limpers : 0,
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
 * subdir (0.4.0): Register in einem Unterverzeichnis von models/ (z. B. 'ref-0.2.0' für das ML-Modell von 0.2.0, Konfiguration
 * `mlRegistry` in src/strategy/config.js); gilt für den Standardpfad in Node und für einen übergebenen store.
 * @returns {Promise<{predictFold:Function, observe:Function, version:string, source:string, checksum:string|null}>}
 */
export async function createMlFold({ registryDir = null, store = null, predictor = null, subdir = null } = {}) {
  let reg = null, loadError = null;
  if (subdir && !/^[\w.-]+$/.test(subdir)) throw new Error(`Ungültiges Registerverzeichnis ${subdir}`);
  if (!predictor) try {
    if (!store) {
      // Dateipfad korrekt aus der URL (Leerzeichen, Windows; Prüfrunde 3, F-5) – nur in Node
      const { fileURLToPath } = await import('node:url');
      registryDir = registryDir || fileURLToPath(new URL(`../../models/${subdir ? `${subdir}/` : ''}`, import.meta.url));
    } else if (subdir) {
      const base = store;
      store = { ...base, read: (name) => base.read(`${subdir}/${name}`), list: async () => [] };
    }
    reg = await ModelRegistry.open(store || createFileStore(registryDir));
    await reg.loadActive();
    if (reg.loadError) loadError = reg.loadError;
  } catch (e) { reg = null; loadError = e.message; }
  const pred = predictor || createPredictor(reg); // predictor: nur für Tests (Fehlerinjektion, Prüfbefund B5)
  const profiles = new Map();
  let runtimeErrors = 0;
  // Prüfsumme des tatsächlich geladenen Modells (0.4.0): die Konfiguration nennt Version UND Prüfsumme, damit eine gleichnamige
  // Version aus einem anderen Register nicht als konfiguriertes Modell gilt
  const checksum = reg && reg.activeModel && reg.activeEntry() ? reg.activeEntry().checksum || null : null;
  const seen = new Set();
  return {
    version: pred.version, source: pred.source, method: 'model', loadError, reason: pred.reason, checksum,
    /** P(fold) des Gegners v gegen den Einsatz auf to (Standardgrößen-Rate, Skalierung übernimmt die Engine). */
    predictFold(v, { view, to }) {
      const p = profiles.get(v.key) || newMLProfile();
      const e0 = pred.stats ? pred.stats.errors : 0;
      const r = pred.predict(mlContext(view, v, to), p);
      // Prüfbefund B5 (0.4.0): scheitert das Modell bei dieser Vorhersage, fällt der Prädiktor still auf Bayes zurück – dann keine
      // ML-Schätzung verwenden (die Engine rechnet für diesen Gegner mit dem Gegnermodell), und den Fehler zählen.
      if (pred.stats && pred.stats.errors > e0) { runtimeErrors++; return null; }
      return Number.isFinite(r.fold) ? r.fold : null;
    },
    /**
     * Abgeschlossene Hand (öffentliche Sicht) in die ML-Profile übernehmen. Prüfbefund C M-2 (0.4.0): jede Hand-ID zählt nur einmal
     * (erneuter Import, Dubletten); Hände müssen chronologisch kommen – für Stapel observeMany (sortiert nach Zeit).
     * @returns {boolean} übernommen?
     */
    observe(hand, selfKey = null) {
      if (hand && hand.id != null) { if (seen.has(hand.id)) return false; seen.add(hand.id); }
      for (const o of extractHand(publicView(hand)).values()) {
        if (o.key === selfKey) continue;
        let p = profiles.get(o.key);
        if (!p) profiles.set(o.key, (p = newMLProfile()));
        updateMLProfile(p, o);
      }
      return true;
    },
    /** Mehrere Hände in zeitlicher Reihenfolge übernehmen (stabile Sortierung nach ts; ohne ts in gegebener Reihenfolge). */
    observeMany(hands, selfKey = null) {
      const list = hands.map((h, i) => [h, i]).sort((a, b) => ((a[0].ts ?? 0) - (b[0].ts ?? 0)) || a[1] - b[1]);
      let n = 0; for (const [h] of list) if (this.observe(h, selfKey)) n++;
      return n;
    },
    get observedHands() { return seen.size; },
    profiles,
    get runtimeErrors() { return runtimeErrors; },
  };
}
