// Merkmalsvektor für die Aktionsvorhersage (Modul F). Wird beim Training UND zur Entscheidungszeit von der
// Strategie-Engine aufgerufen (eine Quelle der Wahrheit). Verwendet nur Informationen, die zum
// Entscheidungszeitpunkt öffentlich bekannt sind:
//   - ctx: Entscheidungssituation wie in den Ereignissen von src/memory/extract.js (st, facing, canCheck, canRaise,
//          pos, stack, nOpp, isPFA, ip, tex, suit, limpers) plus optional prev (eigene Voraktion in dieser Hand).
//          Die Felder action und size (Ergebnis der Entscheidung) werden NIE gelesen.
//   - profileStats: Profil des Spielers aus FRÜHEREN Händen (pai.mlprofile/1, siehe profile-stats.js, oder ein
//          Profil bzw. eine Profilsicht aus src/memory/profile.js – dann ohne Situationszähler).
// Glättung mit einem festen Populations-Prior (population-prior.js, aus einer eigenen Simulation mit eigenen
// Spielern erzeugt), damit spätere Hände die Merkmale früherer Zeilen nicht verändern.

import { ACTIONS, K, ACTION_INDEX } from './util.js';
import { situationOf } from '../patterns/miner.js';
import { POPULATION_PRIOR } from './population-prior.js';
import { asMLProfile, decayedCounts, HALF_LIVES, TRACKED_STATS } from './profile-stats.js';

export { situationOf };

/** Profilkennzahlen (Raten aus extract.js), die als Merkmale dienen. */
export const PROFILE_STATS = TRACKED_STATS;

const FACING = ['pre:unopened', 'pre:limped', 'pre:raise', 'pre:3bet', 'pre:4bet+', 'post:none', 'post:bet', 'post:raise'];
const POS = ['BTN', 'SB', 'BB', 'UTG', 'UTG1', 'UTG2', 'LJ', 'HJ', 'CO'];
const STACK = ['<20', '20–40', '40–80', '80–150', '≥150'];
const TEX = ['dry', 'semi-wet', 'wet'];
const SUIT = ['rainbow', 'two-tone', 'monotone', 'flush-draw', 'flush-possible'];
const PREV = ['none', 'check', 'call', 'bet', 'raise'];

/** Namen aller Merkmale in Vektorreihenfolge (Dokumentation und Prüfung). */
export const FEATURE_NAMES = [
  ...[0, 1, 2, 3].map((s) => `st=${s}`),
  ...FACING.map((f) => `facing=${f}`),
  'canCheck', 'canRaise',
  ...POS.map((p) => `pos=${p}`),
  ...STACK.map((s) => `stack=${s}`),
  'nOpp=1', 'nOpp=2', 'nOpp=3+', 'nOpp/8',
  'isPFA', 'ip',
  ...TEX.map((t) => `tex=${t}`), 'paired',
  ...SUIT.map((s) => `suit=${s}`),
  'limpers/4',
  ...PREV.map((p) => `prev=${p}`),
  'ln(1+Hände)',
  ...PROFILE_STATS.map((k) => `profil:${k}`),
  ...ACTIONS.map((a) => `sit:ln p(${a})`), 'sit:ln(1+n)',
  ...ACTIONS.map((a) => `sitRecent:ln p(${a})`), 'sitRecent:ln(1+n)',
];
export const D = FEATURE_NAMES.length;
export const CONTEXT_FEATURES = FEATURE_NAMES.indexOf('ln(1+Hände)');
export const PROFILE_FEATURES = 1 + PROFILE_STATS.length;

/** Halbwertszeit (Entscheidungen) der Merkmale sitRecent. */
export const FEATURE_HALF_LIFE = 100;

/**
 * Legale Aktionen als Bitmaske (Bit k = ACTIONS[k]).
 * Check möglich: check und – falls Raise erlaubt – bet (postflop) bzw. raise (preflop, Option des Big Blind).
 * Einsatz offen: fold, call und – falls erlaubt – raise. Fold bei möglichem Check ist regelkonform, aber dominiert;
 * er gehört nicht zur Maske (solche Beobachtungen werden im Datensatz gezählt und verworfen).
 */
export function legalMask(ctx) {
  const b = (a) => 1 << ACTION_INDEX[a];
  if (ctx.canCheck) return b('check') | (ctx.canRaise ? b(ctx.st === 0 ? 'raise' : 'bet') : 0);
  return b('fold') | b('call') | (ctx.canRaise ? b('raise') : 0);
}

/**
 * Merkmals-Spezifikation: Populations-Prior und Glättungsstärken. Teil jedes gespeicherten Modells.
 * @param {object|null} prior  {stats:{k:rate}, sit:{sitKey:number[5]}, meta}
 */
export function makeSpec(prior = POPULATION_PRIOR, o = {}) {
  return {
    format: 'pai.mlspec/1',
    features: FEATURE_NAMES.length,
    statStrength: o.statStrength ?? 10,
    sitStrength: o.sitStrength ?? 5,
    halfLife: FEATURE_HALF_LIFE,
    statPrior: Object.fromEntries(PROFILE_STATS.map((k) => [k, prior?.stats?.[k] ?? 0.5])),
    sitPrior: prior?.sit ? structuredClone(prior.sit) : {},
    priorMeta: prior?.meta ?? null,
  };
}
export const DEFAULT_SPEC = makeSpec();

function checkCtx(ctx) {
  if (!ctx || typeof ctx !== 'object') throw new TypeError('featurize: ctx fehlt');
  if (![0, 1, 2, 3].includes(ctx.st)) throw new TypeError(`featurize: ungültige Straße ${ctx.st}`);
  if (typeof ctx.canCheck !== 'boolean' || typeof ctx.canRaise !== 'boolean') throw new TypeError('featurize: canCheck/canRaise müssen boolesch sein');
  const fk = `${ctx.st === 0 ? 'pre' : 'post'}:${ctx.facing}`;
  if (!FACING.includes(fk)) throw new TypeError(`featurize: ungültiges facing ${ctx.facing} auf Straße ${ctx.st}`);
  const bad = ctx.st === 0 ? ctx.canCheck && ctx.facing !== 'limped' : ctx.canCheck !== (ctx.facing === 'none');
  if (bad) throw new TypeError(`featurize: canCheck=${ctx.canCheck} passt nicht zu facing=${ctx.facing}`);
}

/** Populationsverteilung einer Situation (über legale Aktionen normiert; unbekannt ⇒ gleichverteilt). */
export function sitPriorOf(spec, sit, mask) {
  const pr = spec.sitPrior[sit];
  const out = new Float64Array(K);
  let s = 0;
  for (let k = 0; k < K; k++) if (mask & (1 << k)) { out[k] = pr ? pr[k] : 1; s += out[k]; }
  for (let k = 0; k < K; k++) out[k] = s > 0 ? out[k] / s : 0;
  return out;
}

/** Profilteil des Merkmalsvektors (auch für die Verhaltensklassifizierung): [ln(1+Hände), geglättete Raten]. */
export function profileFeatures(profileStats, spec = DEFAULT_SPEC, out = new Float64Array(PROFILE_FEATURES), o = 0) {
  const P = asMLProfile(profileStats);
  out[o] = Math.log1p(P.hands);
  for (let i = 0; i < PROFILE_STATS.length; i++) {
    const k = PROFILE_STATS[i];
    const [x, n] = P.stats[k] || [0, 0];
    const m = spec.statPrior[k];
    out[o + 1 + i] = (x + m * spec.statStrength) / (n + spec.statStrength);
  }
  return out;
}

/**
 * Merkmale einer Entscheidung.
 * @param {object} ctx  Entscheidungssituation (siehe Dateikopf)
 * @param {object} [profileStats]  Profil aus früheren Händen; fehlt es, gilt ein leeres Profil (nur Prior)
 * @param {object} [spec]  Merkmals-Spezifikation (Standard: DEFAULT_SPEC; Modelle bringen ihre eigene mit)
 * @returns {{x:Float64Array, mask:number, sit:string, prev:number, cLife:Float64Array, cRec:Float64Array[]}}
 *   x: Merkmalsvektor (FEATURE_NAMES); mask: legale Aktionen; sit: Situationsschlüssel; prev: Index in PREV;
 *   cLife: Aktionszähler des Spielers in dieser Situation (alle früheren Hände);
 *   cRec[i]: exponentiell vergessene Zähler mit Halbwertszeit HALF_LIVES[i] Entscheidungen.
 */
export function featurize(ctx, profileStats, spec = DEFAULT_SPEC) {
  checkCtx(ctx);
  const P = asMLProfile(profileStats);
  const x = new Float64Array(D);
  const post = ctx.st > 0;
  let o = 0;
  const one = (list, v) => { const i = list.indexOf(v); if (i >= 0) x[o + i] = 1; o += list.length; };
  x[o + ctx.st] = 1; o += 4;
  one(FACING, `${post ? 'post' : 'pre'}:${ctx.facing}`);
  x[o++] = ctx.canCheck ? 1 : 0;
  x[o++] = ctx.canRaise ? 1 : 0;
  one(POS, ctx.pos);
  one(STACK, ctx.stack);
  const nOpp = Number.isFinite(ctx.nOpp) ? ctx.nOpp : 1;
  x[o + (nOpp >= 3 ? 2 : nOpp === 2 ? 1 : 0)] = 1; o += 3;
  x[o++] = Math.min(nOpp, 8) / 8;
  x[o++] = post && ctx.isPFA ? 1 : 0;
  x[o++] = post && ctx.ip ? 1 : 0;
  const tex = post && typeof ctx.tex === 'string' ? ctx.tex : '';
  one(TEX, post ? tex.replace('+paired', '') : null);
  x[o++] = tex.endsWith('+paired') ? 1 : 0;
  one(SUIT, post ? ctx.suit : null);
  x[o++] = post ? 0 : Math.min(ctx.limpers || 0, 4) / 4;
  const prevName = PREV.includes(ctx.prev) ? ctx.prev : 'none';
  one(PREV, prevName);
  profileFeatures(P, spec, x, o); o += PROFILE_FEATURES;
  const mask = legalMask(ctx);
  const sit = situationOf(ctx);
  const prior = sitPriorOf(spec, sit, mask);
  const cLife = new Float64Array(K);
  const sc = P.sit[sit];
  if (sc) for (let k = 0; k < K; k++) cLife[k] = sc[k];
  const cRec = HALF_LIVES.map((H) => decayedCounts(P, H, sit));
  const block = (c) => {
    let n = 0;
    for (let k = 0; k < K; k++) if (mask & (1 << k)) n += c[k];
    for (let k = 0; k < K; k++) x[o + k] = mask & (1 << k) ? Math.log((c[k] + spec.sitStrength * prior[k]) / (n + spec.sitStrength)) : 0;
    x[o + K] = Math.log1p(n);
    o += K + 1;
  };
  block(cLife);
  block(cRec[HALF_LIVES.indexOf(FEATURE_HALF_LIFE)]);
  if (o !== D) throw new Error(`featurize: interner Fehler, ${o} statt ${D} Merkmale`);
  return { x, mask, sit, prev: PREV.indexOf(prevName), cLife, cRec };
}

export { PREV, HALF_LIVES };
