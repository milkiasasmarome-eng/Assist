// Modul 07 – Statistiken, Spielerprofile, Verhaltensmuster und Veränderungen (abgeleitet, jederzeit aus dem Archiv neu berechenbar).
// Grundsätze:
//  - Jede Kennzahl als [Treffer, Gelegenheiten] mit 95-%-Intervall (Wilson) und Belastbarkeit; keine Rate ohne Nenner.
//  - Basiskennzahlen (VPIP, PFR, Aktionshäufigkeiten je Straße, Aggression, Einsatzgrößen, Reaktion auf Einsatzgrößen) aus allen
//    verlässlichen Beobachtungen: vollständige Hände + nicht ersetzte Teilbeobachtungen. Jede Hand zählt höchstens einmal (eine
//    Teilbeobachtung, deren Hand später vollständig übernommen wurde, ist ersetzt und zählt nicht mehr).
//  - Kennzahlen, deren Gelegenheit Positionen, Stacks oder die ganze Hand voraussetzt (3-Bet, C-Bet, Steal, Showdown, Positionen …),
//    nur aus vollständigen Hände (Gegnergedächtnis, Definitionen in src/memory/extract.js).
//  - Stilkategorien (TAG, LAG …) nur mit ausreichender Datenmenge und nur, wenn das Intervall eindeutig in einem Bereich liegt;
//    Kennzeichnung method: 'model' (heuristische Einordnung, keine Wahrheit über die Strategie des Bots).
//  - Veränderungen über die Zeit: Bernoulli-GLR mit simulierten Schwellen (src/patterns/change.js), nur vollständige Hände.
//    e-CUSUM (src/patterns/targeted.js) wird hier nicht verwendet: Es prüft gezielte Hypothesen über aufgedeckte Karten, die im
//    Bildprotokoll nicht zuverlässig lesbar sind (siehe docs).
import { wilson, fisherOneSided } from '../math/statistics.js';
import { STAT_DEFS } from '../memory/extract.js';
import { outcomeSequences, detectChanges } from '../patterns/change.js';
import { analyzeRows } from '../observations/partial.js';

export const STATS_VERSION = 'ha-statistik/2'; // K2: Einsatzgrößen (MN-c/MN-d), Abdeckung und Beurteilung (H3, M2, M3, N1)
export const STYLE_MIN_HANDS = 50; // Gelegenheiten für VPIP, ab denen eine Stilkategorie überhaupt geprüft wird
const STREETS = ['Preflop', 'Flop', 'Turn', 'River'];
const TYPES = ['fold', 'check', 'call', 'bet', 'raise'];
export const SIZE_BUCKETS = [
  { id: 'klein', label: '≤ 1/3 Pot', max: 1 / 3 }, // Zuordnung mit ≤ (genau 1/3 Pot ist „klein“), Beschriftung angepasst
  { id: 'mittel', label: '> 1/3 bis 2/3 Pot', max: 2 / 3 },
  { id: 'gross', label: '> 2/3 bis 1 Pot', max: 1 },
  { id: 'ueberpot', label: '> 1 Pot', max: Infinity },
];
const bucketOf = (f) => SIZE_BUCKETS.find((b) => f <= b.max).id;

// ---------------------------------------------------------------------------------------------------------------- Abdeckung (K2, H3)
// Fehlende Beobachtungen sind keine Zufallsstichprobe: Trainer zeigen z. B. nach dem eigenen Fold die übrigen Aktionen so schnell, dass
// lange Hände verloren gehen. Je Spieler wird deshalb gezählt, in wie vielen erkannten Händen er sicher anwesend war (Name ≥ 2× gelesen)
// und wie viele davon beobachtet wurden – getrennt nach der Situation des eigenen Spielers. Weicht die Abdeckung je Situation deutlich ab,
// gilt das Fehlen als selektiv; Belastbarkeit, Stil und Muster werden dann nicht vergeben.
const SIT = ['fold-preflop', 'im-pot', 'unbekannt'];
/** Index Spielerschlüssel → Anwesenheit/Beobachtung je Situation (aus ha_haende der freigegebenen Umgebungen). */
export function coverageIndex(archive) {
  const idx = new Map(); let ohne = 0;
  for (const r of archive.handStatus()) {
    if (!Array.isArray(r.anwesend)) { ohne++; continue; }
    const obs = ['vollständig', 'Dublette', 'teilweise'].includes(r.status), full = r.status === 'vollständig' || r.status === 'Dublette';
    const sit = SIT.includes(r.situation) ? r.situation : 'unbekannt';
    for (const k of r.anwesend) {
      if (!idx.has(k)) idx.set(k, Object.fromEntries(SIT.map((x) => [x, { anw: 0, beob: 0, voll: 0 }])));
      const c = idx.get(k)[sit]; c.anw++; if (obs) c.beob++; if (full) c.voll++;
    }
  }
  idx.ohneAngabe = ohne;
  return idx;
}
const share = (a, b) => (b ? a / b : null);
/** Abdeckung einer Spielergruppe (Schlüssel einer Zusammenführung). */
export function coverageOf(idx, keys) {
  const sum = Object.fromEntries(SIT.map((x) => [x, { anw: 0, beob: 0, voll: 0 }]));
  for (const k of keys) { const c = idx.get(k); if (c) for (const x of SIT) for (const f of ['anw', 'beob', 'voll']) sum[x][f] += c[x][f]; }
  const tot = SIT.reduce((q, x) => ({ anw: q.anw + sum[x].anw, beob: q.beob + sum[x].beob, voll: q.voll + sum[x].voll }), { anw: 0, beob: 0, voll: 0 });
  const sel = (f) => {
    const fp = sum['fold-preflop'], ip = sum['im-pot'];
    if (fp.anw < 10 || ip.anw < 10) return { selektiv: null, grund: 'nicht prüfbar (je Situation < 10 anwesende Hände)' };
    const a = fp[f] / fp.anw, b = ip[f] / ip.anw;
    const p = Math.min(fisherOneSided(fp[f], fp.anw, ip[f], ip.anw, false), fisherOneSided(fp[f], fp.anw, ip[f], ip.anw, true));
    return { selektiv: Math.abs(a - b) > 0.1 || p < 0.05, grund: `Abdeckung nach eigenem Fold preflop ${Math.round(a * 100)} %, sonst ${Math.round(b * 100)} % (Fisher p = ${p.toFixed(3)})` };
  };
  const bekannt = tot.anw > 0;
  return {
    bekannt, anwesend: tot.anw, beobachtet: tot.beob, vollstaendig: tot.voll, anteil: share(tot.beob, tot.anw), anteilVollstaendig: share(tot.voll, tot.anw),
    nachSituation: Object.fromEntries(SIT.map((x) => [x, { ...sum[x], anteil: share(sum[x].beob, sum[x].anw) }])),
    selektion: bekannt ? sel('beob') : { selektiv: null, grund: 'keine Anwesenheitsangaben (Daten vor Format /2)' },
    selektionVollstaendig: bekannt ? sel('voll') : { selektiv: null, grund: 'keine Anwesenheitsangaben (Daten vor Format /2)' },
  };
}
const pctTxt = (v) => `${Math.round(v * 100)} %`;
/**
 * Beurteilung einer Rate aus Stichprobe, Abdeckung und Selektion (K2, M2/N1). „belastbar“ nur bei Abdeckung ≥ 90 %, ohne selektives Fehlen,
 * mit mindestens 5 Treffern und 5 Nicht-Treffern und relativer Genauigkeit (halbe Intervallbreite ≤ 25 % des kleineren Anteils).
 * cov: {bekannt, anteil, selektiv}; abhaengig: Zählung über Entscheidungen (mehrere je Hand) ⇒ nur beschreibend.
 */
export function beurteilung(x, n, cov, { abhaengig = false } = {}) {
  if (!n) return 'keine Daten';
  if (abhaengig) return 'beschreibend (Entscheidungen, nicht unabhängig)';
  if (!cov || !cov.bekannt || cov.anteil == null) return 'unsicher (Abdeckung unbekannt)';
  if (cov.selektiv) return 'unsicher (selektiv fehlend)';
  if (cov.anteil < 0.9) return `unsicher (Abdeckung ${pctTxt(cov.anteil)})`;
  // Gegenprüfung K2: Fehlt etwas und lässt sich die Selektion nicht prüfen, ist eine Verzerrung nicht ausgeschlossen (§ 8)
  if (cov.selektiv == null && cov.anteil < 1) return 'unsicher (Selektion nicht prüfbar)';
  if (x < 5 || n - x < 5) return 'schwache Tendenz (seltenes Ereignis – Intervall beachten)';
  const w = wilson(x, n), p = x / n, rel = (w.hi - w.lo) / 2 / Math.min(p, 1 - p);
  return rel <= 0.25 ? 'belastbar' : rel <= 0.5 ? 'mittel' : 'schwache Tendenz';
}
/** Kennzahl mit Intervall und Beurteilung (ohne cov: Abdeckung unbekannt ⇒ höchstens „unsicher“). */
export function rate(x, n, cov = null, o = {}) {
  if (!n) return { x, n: 0, rate: null, ci95: null, reliability: 'keine Daten' };
  const w = wilson(x, n);
  return { x, n, rate: x / n, ci95: { lo: w.lo, hi: w.hi }, reliability: beurteilung(x, n, cov, o) };
}
/** Schranken bei fehlenden anwesenden Händen (jede könnte Treffer oder Nicht-Treffer sein); nur VPIP/PFR, jede anwesende Hand ist Gelegenheit. */
const bounds = (x, n, cov) => (cov && cov.bekannt && cov.anwesend > cov.beobachtet ? { lo: x / (n + cov.anwesend - cov.beobachtet), hi: (x + cov.anwesend - cov.beobachtet) / (n + cov.anwesend - cov.beobachtet), fehlend: cov.anwesend - cov.beobachtet } : null);

/**
 * Einheitlicher Aktionsstrom: [{street, who, type, amount}] → mit potBefore, toCall, to (Gesamteinsatz der Straße danach) und der Größe
 * des Einsatzes, dem die Aktion gegenübersteht. Zwangseinsätze (sb/bb/ante) zählen zum Pot, sind aber keine Entscheidungen.
 * Einsatzgröße (K2, MN-d), einheitlich für Bets und Raises: Zuwachs über den bisher höchsten Einsatz geteilt durch den Pot, nachdem der
 * Setzende gecallt hätte: (to − level) / (potBefore + (level − mine)). Für einen Bet B in den Pot P ergibt das B/P; ein Raise auf 3× über
 * einen 1/3-Pot-Bet ergibt 0,40 (nicht 0,75 wie früher mit amount/potBefore).
 */
export function walk(actions) {
  const out = []; let street = -1, pot = 0, level = 0, facing = null; const commit = new Map();
  for (const a of actions) {
    if (a.street !== street) { street = a.street; commit.clear(); level = 0; facing = null; }
    // Gegenprüfung K2: Ante = totes Geld im Pot, kein Einsatz der Setzrunde (sonst „Raise auf 3 BB“ als 3,1 BB bei Ante 10)
    if (a.type === 'ante') { pot += a.amount || 0; continue; }
    const mine = commit.get(a.who) || 0, toCall = Math.max(0, level - mine), potBefore = pot;
    const amount = a.amount || 0, to = mine + amount;
    const aggressive = (a.type === 'bet' || a.type === 'raise') && to > level;
    const size = aggressive && !a.unchecked && potBefore + toCall > 0 ? (to - level) / (potBefore + toCall) : null;
    if (!['sb', 'bb', 'ante'].includes(a.type)) out.push({ street, who: a.who, type: a.type, amount, to, potBefore, toCall, size, facing: toCall > 0 ? facing : null, ...(a.unchecked ? { unchecked: true } : {}) });
    commit.set(a.who, to); pot += amount;
    if (to > level) {
      level = to;
      if (aggressive) facing = size;
      else if (a.type === 'bb') facing = null; // Preflop: Big Blind ist kein freiwilliger Einsatz
    }
  }
  return out;
}

/** Aktionsstrom einer vollständigen Hand (pai.hand/1); who = Spielerschlüssel. */
export function streamOfHand(h, keyOf) {
  const k = new Map(h.seats.map((s) => [s.seat, keyOf(s)]));
  return walk(h.actions.map((a) => ({ street: a.st, who: k.get(a.seat), type: a.type, amount: a.amount || 0 })));
}
/** Aktionsstrom einer Teilbeobachtung (Zeilen aus ha_teilhaende); null bei Unstimmigkeit. */
export function streamOfPartial(p) {
  const a = analyzeRows(p.zeilen.map((z) => ({ ...z, name: z.player || `?${z.name}` })));
  if (!a.ok) return null;
  return walk(a.actions.map((x) => ({ street: x.street, who: x.name, type: x.type, amount: x.amount, unchecked: x.unchecked })));
}

function emptyAgg() {
  return { hands: 0, vpip: [0, 0], pfr: [0, 0], streets: [0, 1, 2, 3].map(() => ({ fold: 0, check: 0, call: 0, bet: 0, raise: 0 })), af: [0, 0], afq: [0, 0],
    sizes: [[], [], [], []], preRaiseBB: [], reaction: Object.fromEntries(SIZE_BUCKETS.map((b) => [b.id, { fold: 0, call: 0, raise: 0, n: 0 }])),
    opp: [0, 1, 2, 3].map(() => ({ offen: 0, gegen: 0, checkOffen: 0, betOffen: 0, fold: 0, call: 0, raiseGegen: 0 })) };
}

/** Beobachtungen eines Spielers aus einem Aktionsstrom zu den Zählern addieren. streets: beobachtete Straßen (Teilhand 'preflop' ⇒ [0]). */
function addStream(agg, stream, who, { streets = [0, 1, 2, 3], bb = null, sizes = true }) {
  const mine = stream.filter((x) => x.who === who && streets.includes(x.street));
  if (!mine.length) return false;
  agg.hands++;
  const pre = mine.filter((x) => x.street === 0);
  if (pre.length) {
    agg.vpip[1]++; agg.pfr[1]++;
    if (pre.some((x) => ['call', 'bet', 'raise'].includes(x.type))) agg.vpip[0]++;
    if (pre.some((x) => ['bet', 'raise'].includes(x.type))) agg.pfr[0]++;
  }
  for (const x of mine) {
    if (!TYPES.includes(x.type)) continue;
    agg.streets[x.street][x.type]++;
    // echte Gelegenheiten (M3): check/bet nur ohne offenen Einsatz, fold/call/raise nur gegen einen Einsatz
    const o = agg.opp[x.street];
    if (x.toCall > 0) { o.gegen++; if (x.type === 'raise') o.raiseGegen++; else if (x.type === 'fold' || x.type === 'call') o[x.type]++; } else { o.offen++; if (x.type === 'check') o.checkOffen++; else if (x.type === 'bet' || x.type === 'raise') o.betOffen++; }
    if (x.street > 0) {
      if (x.type === 'bet' || x.type === 'raise') { agg.af[0]++; agg.afq[0]++; agg.afq[1]++; }
      else if (x.type === 'call') { agg.af[1]++; agg.afq[1]++; }
      else if (x.type === 'fold') agg.afq[1]++;
    }
    if (!sizes || x.unchecked) continue; // Beträge ohne Prüfsumme (Teilhand nur Preflop, nicht gecallter Rest) ⇒ nur Aktionsart
    if ((x.type === 'bet' || x.type === 'raise') && x.size != null) agg.sizes[x.street].push(x.size);
    if (x.street === 0 && x.type === 'raise' && bb) agg.preRaiseBB.push(x.to / bb); // MN-c: „Raise auf … BB“ (Gesamteinsatz), nicht die zugesetzten Chips
    if (x.street > 0 && x.facing != null && ['fold', 'call', 'raise'].includes(x.type)) { const r = agg.reaction[bucketOf(x.facing)]; r[x.type]++; r.n++; }
  }
  return true;
}

const quant = (xs) => {
  if (!xs.length) return { n: 0, median: null, q1: null, q3: null };
  const s = [...xs].sort((a, b) => a - b), q = (p) => { const i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); };
  const r3 = (v) => Math.round(v * 1000) / 1000;
  return { n: s.length, median: r3(q(0.5)), q1: r3(q(0.25)), q3: r3(q(0.75)) };
};

/** Stilkategorie aus VPIP und PFR-Anteil (heuristisch, nur mit eindeutigem Intervall). */
export function styleOf(vpip, pfr, cov = null) {
  const base = { method: 'model', basis: `VPIP ${vpip[0]}/${vpip[1]}, PFR ${pfr[0]}/${pfr[1]}` };
  if (vpip[1] < STYLE_MIN_HANDS) return { ...base, category: null, text: `keine Einordnung (zu wenige Daten: ${vpip[1]} von mindestens ${STYLE_MIN_HANDS} Gelegenheiten)` };
  // K2 (H3/M2): keine Einordnung, solange Beobachtungen in unbekanntem Umfang oder selektiv fehlen
  if (cov && (!cov.bekannt || cov.anteil == null)) return { ...base, category: null, text: 'keine Einordnung (Abdeckung unbekannt)' };
  if (cov && cov.selektiv) return { ...base, category: null, text: 'keine Einordnung (Beobachtungen fehlen selektiv)' };
  if (cov && cov.anteil < 0.9) return { ...base, category: null, text: `keine Einordnung (Abdeckung ${pctTxt(cov.anteil)})` };
  const v = wilson(vpip[0], vpip[1]);
  const tight = v.hi < 0.22 ? 'tight' : v.lo > 0.30 ? 'loose' : v.lo >= 0.22 && v.hi <= 0.30 ? 'mittel' : null;
  if (!vpip[0]) return { ...base, category: tight === 'tight' ? 'tight-passiv' : null, text: tight === 'tight' ? 'tight-passiv (kein freiwilliger Einsatz beobachtet)' : 'keine Einordnung' };
  const a = wilson(pfr[0], vpip[0]); // Anteil der freiwilligen Hände mit Raise
  const aggr = a.lo >= 0.5 ? 'aggressiv' : a.hi <= 0.5 ? 'passiv' : null;
  if (!tight || !aggr) return { ...base, category: null, text: 'keine eindeutige Einordnung (Intervall im Grenzbereich)' };
  const names = { 'tight-aggressiv': 'TAG (tight-aggressiv)', 'loose-aggressiv': 'LAG (loose-aggressiv)', 'tight-passiv': 'tight-passiv', 'loose-passiv': 'loose-passiv', 'mittel-aggressiv': 'mittel-aggressiv', 'mittel-passiv': 'mittel-passiv' };
  const id = `${tight}-${aggr}`;
  return { ...base, category: id, text: names[id] };
}

/** Verhaltensmuster mit Belegen (nur eindeutige Intervalle). */
function patternsOf(view, covBasic = null, covFull = null) {
  const out = [];
  const ok = (c) => c && c.bekannt && c.anteil != null && !c.selektiv && c.anteil >= 0.9;
  // K2 (N1): Mehrfachprüfung je Spieler ⇒ Bonferroni-Intervalle (Familienniveau 95 %) statt einzelner 95-%-Intervalle
  const consider = [['VPIP', view.basic.vpip, covBasic], ['PFR', view.basic.pfr, covBasic], ...Object.entries(view.advanced).map(([, s]) => [s.label, s, covFull])]
    .filter(([, s]) => s && s.n >= 20 && s.x != null);
  const tests = consider.length * 2 + SIZE_BUCKETS.length * 2;
  const level = 1 - 0.05 / Math.max(1, tests);
  for (const [label, s, c] of consider) {
    if (!ok(c)) continue;
    const w = wilson(s.x, s.n, level);
    const beleg = `${s.x}/${s.n}, Intervall (Bonferroni, ${tests} Prüfungen): ${pct(w.lo)}–${pct(w.hi)}`;
    if (w.lo > 0.65) out.push({ art: 'Neigung', text: `${label} häufig`, beleg, method: 'model' });
    else if (w.hi < 0.2) out.push({ art: 'Neigung', text: `${label} selten`, beleg, method: 'model' });
  }
  if (!ok(covBasic)) return out;
  view.basic.sizes.forEach((q, st) => {
    if (st > 0 && q.n >= 10 && q.q1 > 0 && q.q3 / q.q1 <= 1.5) out.push({ art: 'Einsatzgröße', text: `${STREETS[st]}: einheitliche Einsatzgröße um ${pct(q.median)} des Pots`, beleg: `${q.n} Einsätze, mittlere Hälfte ${pct(q.q1)}–${pct(q.q3)}`, method: 'model' });
  });
  for (const b of SIZE_BUCKETS) {
    const r = view.basic.reaction[b.id];
    if (r.n < 10) continue;
    const fw = wilson(r.fold, r.n, level), f = { ci95: { lo: fw.lo, hi: fw.hi } };
    if (f.ci95.lo > 0.6) out.push({ art: 'Reaktion', text: `foldet häufig gegen Einsätze ${b.label}`, beleg: `${r.fold}/${r.n} Folds`, method: 'model' });
    else if (f.ci95.hi < 0.25) out.push({ art: 'Reaktion', text: `foldet selten gegen Einsätze ${b.label}`, beleg: `${r.fold}/${r.n} Folds`, method: 'model' });
  }
  return out;
}
const pct = (v) => `${Math.round(v * 100)} %`;

/**
 * Profil eines Spielers (bzw. einer bestätigten Gruppe zusammengeführter Spieler) aus dem Archiv.
 * @param {import('../archive/archive.js').Archive} archive
 * @param {string} key Spielerschlüssel (bei Zusammenführung der Zielschlüssel)
 */
export async function playerProfile(archive, key, { changes = true, coverageIdx = null } = {}) {
  const merged = archive.merges();
  const group = [...new Set([key, ...[...merged].filter(([, z]) => z === key).map(([k]) => k)])];
  const rows = group.map((k) => archive.get('SELECT * FROM ha_spieler WHERE key = ?', k)).filter(Boolean);
  const keys = new Set(group);
  const complete = emptyAgg(), partial = emptyAgg();
  const raw = { stats: {}, hands: 0 }; let lastSeen = null, firstSeen = null; const handsAll = [];
  for (const k of group) {
    const p = await archive.memory.rawProfile(k);
    if (p) {
      raw.hands += p.hands;
      for (const [s, [x, n]] of Object.entries(p.stats)) { const t = raw.stats[s] || (raw.stats[s] = [0, 0]); t[0] += x; t[1] += n; }
      lastSeen = Math.max(lastSeen ?? 0, p.lastSeen || 0); firstSeen = Math.min(firstSeen ?? Infinity, p.firstSeen || Infinity);
    }
    for (const h of await archive.memory.handsOf(k)) {
      handsAll.push({ h, k });
      addStream(complete, streamOfHand(h, (s) => `${h.source.ns}/${s.player}`), k, { bb: h.game && h.game.bb });
    }
  }
  for (const p of archive.partials()) {
    const z = p.zeilen.find((x) => keys.has(x.player));
    if (!z) continue;
    const st = streamOfPartial(p);
    if (!st) continue;
    const bb = (p.zeilen.find((x) => x.act === 'bb') || {}).amount || null;
    addStream(partial, st, z.player, { streets: p.qualitaet === 'aktionen' ? [0, 1, 2, 3].filter((s) => s <= p.max_strasse) : [0], bb, sizes: p.qualitaet === 'aktionen' });
  }
  const sum = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const total = {
    vpip: sum(complete.vpip, partial.vpip), pfr: sum(complete.pfr, partial.pfr), af: sum(complete.af, partial.af), afq: sum(complete.afq, partial.afq),
    streets: complete.streets.map((s, i) => Object.fromEntries(TYPES.map((t) => [t, s[t] + partial.streets[i][t]]))),
    sizes: complete.sizes.map((s, i) => [...s, ...partial.sizes[i]]), preRaiseBB: [...complete.preRaiseBB, ...partial.preRaiseBB],
    reaction: Object.fromEntries(SIZE_BUCKETS.map((b) => [b.id, Object.fromEntries(['fold', 'call', 'raise', 'n'].map((t) => [t, complete.reaction[b.id][t] + partial.reaction[b.id][t]]))])),
  };
  // Abdeckung (H3): anwesende gegen beobachtete Hände, je Situation des eigenen Spielers
  const cov = coverageOf(coverageIdx || coverageIndex(archive), group);
  const covBasic = { bekannt: cov.bekannt, anteil: cov.anteil, selektiv: cov.selektion.selektiv };
  const covFull = { bekannt: cov.bekannt, anteil: cov.anteilVollstaendig, selektiv: cov.selektionVollstaendig.selektiv };
  const advanced = {};
  for (const d of STAT_DEFS) {
    if (['vpip', 'pfr'].includes(d.key)) continue;
    const [x, n] = raw.stats[d.key] || [0, 0];
    advanced[d.key] = d.kind === 'ratio' ? { key: d.key, label: d.label, kind: 'ratio', x, n, value: n > 0 ? x / n : null, reliability: null } : { key: d.key, label: d.label, kind: 'rate', ...rate(x, n, covFull) };
  }
  const byPosition = {};
  for (const [k, [x, n]] of Object.entries(raw.stats)) { const [b, pos] = k.split('@'); if (pos && ['vpip', 'pfr', 'threeBet', 'cbetFlop', 'wtsd'].includes(b)) (byPosition[pos] || (byPosition[pos] = {}))[b] = rate(x, n, covFull); }
  const opp = complete.opp.map((o, i) => Object.fromEntries(Object.keys(o).map((k) => [k, o[k] + partial.opp[i][k]])));
  const view = {
    key, keys: group, version: STATS_VERSION, method: 'model',
    names: [...new Set(rows.map((r) => r.name))], eigener: rows.some((r) => r.eigener), umgebung: rows[0] ? rows[0].umgebung : null, art: rows[0] ? rows[0].art : null, generisch: rows.some((r) => r.generisch),
    pruefung: rows.map((r) => r.pruefung).filter(Boolean)[0] || null,
    sessions: group.flatMap((k) => archive.playerSessions(k)).length,
    hands: { complete: complete.hands, partial: partial.hands, total: complete.hands + partial.hands },
    coverage: { partialShare: complete.hands + partial.hands ? partial.hands / (complete.hands + partial.hands) : null, ...cov },
    firstSeen: rows.reduce((m, r) => (r.erstmals != null && (m == null || r.erstmals < m) ? r.erstmals : m), Number.isFinite(firstSeen) ? firstSeen : null),
    lastSeen: rows.reduce((m, r) => (r.zuletzt != null && (m == null || r.zuletzt > m) ? r.zuletzt : m), lastSeen),
    basic: {
      vpip: { label: 'VPIP', ...rate(...total.vpip, covBasic), schranken: bounds(...total.vpip, cov), quellen: { vollstaendig: complete.vpip, teilweise: partial.vpip } },
      pfr: { label: 'PFR', ...rate(...total.pfr, covBasic), schranken: bounds(...total.pfr, cov), quellen: { vollstaendig: complete.pfr, teilweise: partial.pfr } },
      af: { label: 'Aggression Factor (postflop)', bets: total.af[0], calls: total.af[1], value: total.af[1] ? total.af[0] / total.af[1] : total.af[0] ? Infinity : null },
      afq: { label: 'Aggression Frequency (postflop)', ...rate(...total.afq, covBasic, { abhaengig: true }) },
      // Aktionshäufigkeiten mit echten Gelegenheiten (M3): check/bet ohne offenen Einsatz, fold/call/raise gegen einen Einsatz
      streets: total.streets.map((s, i) => { const o = opp[i], A = { abhaengig: true };
        return { street: STREETS[i], decisions: TYPES.reduce((q, t) => q + s[t], 0), ohneEinsatz: o.offen, gegenEinsatz: o.gegen,
          check: rate(o.checkOffen, o.offen, covBasic, A), bet: rate(o.betOffen, o.offen, covBasic, A), fold: rate(o.fold, o.gegen, covBasic, A), call: rate(o.call, o.gegen, covBasic, A), raise: rate(o.raiseGegen, o.gegen, covBasic, A) }; }),
      sizes: total.sizes.map(quant), preflopRaiseBB: quant(total.preRaiseBB),
      reaction: total.reaction,
    },
    advanced, byPosition,
  };
  view.style = styleOf(total.vpip, total.pfr, covBasic);
  if (changes) {
    const all = handsAll.sort((a, b) => a.h.ts - b.h.ts || String(a.h.id).localeCompare(String(b.h.id)));
    const seqs = {};
    for (const { h, k } of all) for (const [s, q] of Object.entries(outcomeSequences([h], k))) (seqs[s] || (seqs[s] = [])).push(...q);
    // N2 (K2): Ein Bruch an einer Sitzungsgrenze kann ein anderer Computerspieler unter demselben Namen sein (Identitätswechsel) – er wird
    // so gekennzeichnet und nicht als Verhaltensänderung ausgegeben. Maßgeblich: Sitzungswechsel innerhalb von ±5 Gelegenheiten um den Bruch.
    const sessOf = new Map(all.map(({ h }) => [h.id, h.source && h.source.session]));
    const results = detectChanges(seqs).map((r) => {
      if (!r.changed || !r.changeAt) return r;
      const seq = seqs[r.stat] || [], i = r.changeAt.index;
      const win = seq.slice(Math.max(0, i - 5), Math.min(seq.length, i + 6)).map((q) => sessOf.get(q.hand));
      const grenze = new Set(win.filter(Boolean)).size > 1;
      return { ...r, art: grenze ? 'Sitzungsgrenze – möglicher Identitätswechsel (anderer Computerspieler unter demselben Namen)' : 'Verhaltensänderung innerhalb einer Sitzung' };
    });
    view.changes = { method: 'model', verfahren: 'Bernoulli-GLR (simulierte Schwellen, Mindesteffekt 8 Prozentpunkte, je Abschnitt ≥ 30 Gelegenheiten)', basis: 'nur vollständige Hände', results };
    if (results.some((r) => r.changed && /Identitätswechsel/.test(r.art || ''))) view.pruefung = view.pruefung || 'Bruch an einer Sitzungsgrenze: prüfen, ob unter diesem Namen ein anderer Computerspieler saß (ggf. Identität ab dieser Sitzung trennen)';
  }
  view.patterns = patternsOf(view, covBasic, covFull);
  return view;
}

/** Übersicht aller Spieler (Zusammenführungen aufgelöst: zusammengeführte Schlüssel erscheinen nur unter ihrem Ziel). */
export async function allProfiles(archive, o = {}) {
  const merged = archive.merges();
  const out = [];
  const coverageIdx = coverageIndex(archive); // einmal für alle Profile
  for (const p of archive.players()) if (!merged.has(p.key)) out.push(await playerProfile(archive, p.key, { ...o, coverageIdx }));
  return out;
}

/** Kennzahlen eines Spielers je Trainingssitzung (für „Veränderungen im Zeitverlauf“): VPIP/PFR/AF je Sitzung mit Nenner. */
export async function perSessionStats(archive, key) {
  const merged = archive.merges();
  const group = [...new Set([key, ...[...merged].filter(([, z]) => z === key).map(([k]) => k)])];
  const bySession = new Map();
  const get = (s) => { if (!bySession.has(s)) bySession.set(s, emptyAgg()); return bySession.get(s); };
  for (const k of group) {
    for (const h of await archive.memory.handsOf(k)) addStream(get(h.source.session || '?'), streamOfHand(h, (s) => `${h.source.ns}/${s.player}`), k, { bb: h.game && h.game.bb });
    for (const p of archive.partials({ key: k })) { const st = streamOfPartial(p); if (st) addStream(get(p.sitzung), st, k, { streets: p.qualitaet === 'aktionen' ? [0, 1, 2, 3].filter((s) => s <= p.max_strasse) : [0] }); }
  }
  const sess = new Map(archive.sessions().map((s) => [s.id, s]));
  return [...bySession].map(([id, a]) => ({ sitzung: id, start: sess.get(id)?.start_abs ?? null, hands: a.hands, vpip: rate(...a.vpip), pfr: rate(...a.pfr), af: { bets: a.af[0], calls: a.af[1] } }))
    .sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
}
