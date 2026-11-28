// Gegnergedächtnis 0.4.0, Arbeitspaket 7: Teststärke, Fehlerraten und Erkennungszeiten des seltenen Musters
// „limpt Premium-Hände“ (gezielte Muster, src/patterns/targeted.js) – Simulation UND exakte Rechnung.
// Kriterien vorab festgelegt in docs/GEDAECHTNIS_BERICHT_0.4.md (Abschnitt 3, vor dem ersten Hauptlauf).
//
// Aufruf (jeder Teil ist ein eigener Prozess mit eigener Ergebnisdatei, damit ein Abbruch höchstens einen Teil kostet, L-37):
//   node tools/memory-power-04.js --golden                Fingerabdrücke 0.3.0 → tests/fixtures/targeted-golden-0.3.0.json
//                                                         (einmalig VOR der Änderung an targeted.js erzeugt; Test V4-M1b)
//   node tools/memory-power-04.js --teil <name> [--bereich a-b]   Teilrechnung → tests/results/v04/memory/teile/<name>[_a-b].json
//   node tools/memory-power-04.js --exakt                 exakte Rechnung (dynamische Programmierung) → …/exakt.json
//   node tools/memory-power-04.js --zusammenfassen        Teile + exakte Rechnung + Kriterien → …/power-04.json
//   node tools/memory-power-04.js --probe                 kurzer Probelauf (eigene Seeds v4probe-*, nur /tmp)
// Teile: raster-0.15 raster-0.3 raster-0.5 raster-0.7 raster-0.85 grenze null beginn-0.85 beginn-0.5 ende
//
// Seeds (reproduzierbar, alle neu, keine Überschneidung mit S8a–S8e oder der Auswahlkalibrierung selcal-*):
//   Raster v4pw-<Effekt>-<i> (i < 40), Grenze v4gr-<Typ>-<i> (i < 14), Nulltypen v4nu-<Typ>-<i> (i < 10),
//   Beginn v4on-<Effekt>-<i> (i < 16), Ende v4off-<i> (i < 16), Fingerabdrücke v4g-*, Probe v4probe-*.
// Oracle-Karten dienen ausschließlich der Messung der wahren Rate und der Aufdeckwahrscheinlichkeiten; der Tracker sieht nur
// die öffentliche Sicht (publicView) nach Anwendung der Aufdeckregel.
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { generate } from '../src/sim/generate.js';
import { publicView } from '../src/data/hand.js';
import { TargetedTracker, opportunities, PREMIUM, FAMILY, TARGETED_CFG, LEGACY_CFG, shiftedNull, correctShare, selectionBound } from '../src/patterns/targeted.js';
import { TargetedTracker as Tracker030 } from '../tests/fixtures/targeted-0.3.0.js';
import { classOf, parseCards } from '../src/core/cards.js';
import { canonical } from '../src/core/hash.js';
import { lnEValueBernoulliGreater, wilson } from '../src/math/statistics.js';
import { newProfile, applyObservation, viewProfile } from '../src/memory/profile.js';
import { extractHand } from '../src/memory/extract.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const OUT = join(ROOT, 'tests/results/v04/memory');
export const KEY = 'sim/x';
export const HANDS = 20000;
export const CHECKPOINTS = [1000, 3000, 6000, 12000, 20000];
export const EFFECTS = [0.15, 0.3, 0.5, 0.7, 0.85];
/** Seeds je Zelle; Wahl begründet im Bericht: Probelauf ≈ 0,38 ms CPU je Hand (Simulation + 3 Aufdeckregeln × Tracker 0.4.0 und 0.3.0),
 *  350 Läufe × 20.000 Hände ≈ 44 CPU-Minuten (Vorgabe ≲ 45). */
export const SEEDS = { raster: 40, grenze: 14, null: 10, beginn: 16, ende: 16 };
export const LINEUP_T = ['tag', 'tag', 'lag', 'fish', 'nit']; // Tisch von S8a/S8b
export const LINEUP_C = ['lag', 'calling', 'nit', 'maniac', 'tag']; // neue Tischbesetzung wie S8c
export const POLICIES = ['gewinner', 'alle', 'keine'];
export const ONSET_AT = 10000, OFFSET_AT = 8000, PAUSE_DAYS = 365;
const PAUSE_MS = PAUSE_DAYS * 86400000;
const range = (n) => [...Array(n).keys()];
const trap = (prob) => ({ limpStrong: { prob, classes: [...PREMIUM] } });

// ---------------------------------------------------------------------------------------------------------------
// Aufdeckregeln (aus EINER Simulation mit allen Showdown-Karten abgeleitet; das Spiel selbst ist für alle Regeln identisch,
// weil generate() die Aufdeckentscheidung erst nach der Abrechnung trifft):
//  - gewinner: Verlierer am Showdown decken nicht auf, Gewinner und All-in-Beteiligte schon (= muckLoser: true, Standard S8)
//  - alle:     alle Showdown-Hände werden aufgedeckt
//  - keine:    keine Karte wird je aufgedeckt
/** Regel „gewinner“ aus einer Hand mit allen Showdown-Karten; identisch mit generate({muckLoser: true}) (Test V4-M6). */
export function winnersOnly(hand) {
  if (!hand.shown.length) return hand;
  const total = new Map(), allIn = new Set();
  for (const a of hand.actions) { total.set(a.seat, (total.get(a.seat) || 0) + (a.amount || 0)); if (a.allIn) allIn.add(a.seat); }
  const t = [...total.entries()].sort((a, b) => b[1] - a[1]);
  const ret = t.length > 1 && t[0][1] > t[1][1] ? { seat: t[0][0], amount: t[0][1] - t[1][1] } : null; // nicht gecallter Einsatz (wie settle)
  const won = (s) => (hand.result.collected[s] || 0) > (ret && ret.seat === s ? ret.amount : 0);
  return { ...hand, shown: hand.shown.filter((x) => won(x.seat) || allIn.has(x.seat)) };
}
export const POLICY_FN = { gewinner: winnersOnly, alle: (h) => h, keine: (h) => (h.shown.length ? { ...h, shown: [] } : h) };

// ---------------------------------------------------------------------------------------------------------------
// Vergleich mit 0.3.0: Sicht, die vor 0.4.0 existierte (Zustandsfelder von 0.3.0, conclusions(), report() ohne evidence)
export const OLD_STATE_KEYS = ['id', 'label', 'pi0', 'rhoMax', 'rhoHat', 'nullShifted', 'opportunities', 'passiveOpportunities', 'unknown', 'knownNonPremium', 'formation', 'hypothesisAt', 'confirmation', 'concludedAt', 'monitor', 'changedAt', 'byClass', 'status'];
export function legacyView(t) {
  return {
    states: Object.fromEntries(Object.entries(t.states).map(([id, S]) => [id, Object.fromEntries(OLD_STATE_KEYS.map((k) => [k, S[k]]))])),
    conclusions: t.conclusions(),
    report: t.report().map((r) => { const { evidence, ...rest } = r; return rest; }),
  };
}
/** Schneller Vergleich je Hand (Status, ln E aller Stufen, Zeitpunkte, Zähler, Schlussfolgerungen). */
export function sameStep(a, b) {
  for (const id of Object.keys(b.states)) {
    const x = a.states[id], y = b.states[id];
    if (x.status !== y.status || x.formation.lnE !== y.formation.lnE || x.confirmation.lnE !== y.confirmation.lnE || x.monitor.lnE !== y.monitor.lnE) return false;
    if (x.hypothesisAt !== y.hypothesisAt || x.concludedAt !== y.concludedAt || x.changedAt !== y.changedAt) return false;
    if (x.opportunities !== y.opportunities || x.unknown !== y.unknown || x.knownNonPremium !== y.knownNonPremium || x.passiveOpportunities !== y.passiveOpportunities) return false;
  }
  return canonical(a.conclusions()) === canonical(b.conclusions());
}
/** Fingerabdruck der Sicht 0.3.0 über eine Handfolge (alle `every` Hände und am Ende). */
export function fingerprint(hands, Tracker, key = KEY, every = 500) {
  const t = new Tracker(key);
  const h = createHash('sha256');
  hands.forEach((x, i) => { t.observe(x); if ((i + 1) % every === 0 || i === hands.length - 1) h.update(`${canonical(legacyView(t))}\n`); });
  return { sha256: h.digest('hex'), final: legacyView(t).states.limpPremium.status, flat: legacyView(t).states.flatPremium.status };
}
/** Feste Konfigurationen für die Fingerabdrücke (Unit-Test V4-M1b; je Konfiguration eigene Generator-Optionen). */
export const GOLDEN_CONFIGS = [
  { name: 'S8-Referenz (fish, 85 %, 4 Klassen, gewinner)', seed: 'S8', target: { id: 'x', type: 'fish', params: { limpStrong: { prob: 0.85, classes: ['AA', 'KK', 'QQ', 'AKs'] } } }, lineup: LINEUP_T, prefix: 'o', hands: 6000, gen: { muckLoser: true } },
  { name: 'tag 50 % (alle Showdowns)', seed: 'v4g-2', target: { id: 'x', type: 'tag', params: trap(0.5) }, lineup: LINEUP_T, prefix: 'o', hands: 5000, gen: {} },
  { name: 'fish ohne Muster (Verlierer zu 50 %)', seed: 'v4g-3', target: { id: 'x', type: 'fish' }, lineup: LINEUP_C, prefix: 'c', hands: 4000, gen: { muckLoser: 0.5 } },
  { name: 'tag 85 % bis Hand 2.500, danach ohne Muster (gewinner)', seed: 'v4g-4', target: { id: 'x', type: 'tag', params: trap(0.85), shiftAt: 2500, shiftTo: { type: 'tag', params: {} } }, lineup: LINEUP_T, prefix: 'o', hands: 6000, gen: { muckLoser: true } },
];
export const playersOf = (c) => [c.target, ...c.lineup.map((type, i) => ({ id: `${c.prefix}${i}`, type }))];
export function goldenHands(c) { const p = playersOf(c); return generate({ seed: c.seed, players: p, hands: c.hands, fixedTable: p.map((x) => x.id), ...c.gen }).hands.map(publicView); }

// ---------------------------------------------------------------------------------------------------------------
// Studienteile
const spec = (o) => ({ prefix: o.lineup === LINEUP_C ? 'c' : 'o', ...o });
export const PARTS = {
  ...Object.fromEntries(EFFECTS.map((p) => [`raster-${p}`, () => range(SEEDS.raster).map((i) => spec({ group: 'raster', type: 'tag', effect: p, seed: `v4pw-${p}-${i}`, target: { id: 'x', type: 'tag', params: trap(p) }, lineup: LINEUP_T }))])),
  grenze: () => ['tag', 'nit', 'lag'].flatMap((type) => range(SEEDS.grenze).map((i) => spec({ group: 'grenze', type, effect: 0.15, seed: `v4gr-${type}-${i}`, target: { id: 'x', type, params: trap(0.15) }, lineup: LINEUP_C }))),
  null: () => ['tag', 'nit', 'lag', 'fish', 'calling', 'maniac'].flatMap((type) => range(SEEDS.null).map((i) => spec({ group: 'null', type, effect: 0, seed: `v4nu-${type}-${i}`, target: { id: 'x', type }, lineup: LINEUP_C }))),
  'beginn-0.85': () => range(SEEDS.beginn).map((i) => spec({ group: 'beginn', type: 'tag', effect: 0.85, shiftAt: ONSET_AT, seed: `v4on-0.85-${i}`, target: { id: 'x', type: 'tag', shiftAt: ONSET_AT, shiftTo: { type: 'tag', params: trap(0.85) } }, lineup: LINEUP_T })),
  'beginn-0.5': () => range(SEEDS.beginn).map((i) => spec({ group: 'beginn', type: 'tag', effect: 0.5, shiftAt: ONSET_AT, seed: `v4on-0.5-${i}`, target: { id: 'x', type: 'tag', shiftAt: ONSET_AT, shiftTo: { type: 'tag', params: trap(0.5) } }, lineup: LINEUP_T })),
  ende: () => range(SEEDS.ende).map((i) => spec({ group: 'ende', type: 'tag', effect: 0.85, shiftAt: OFFSET_AT, pauseAt: OFFSET_AT, seed: `v4off-${i}`, target: { id: 'x', type: 'tag', params: trap(0.85), shiftAt: OFFSET_AT, shiftTo: { type: 'tag', params: {} } }, lineup: LINEUP_T })),
};

const knownOf = (L) => L.formation.n + L.confirmation.n + L.monitor.n;
const REL_KEYS = ['openLimp', 'pfr', 'vpip'];
function relView(p, now) {
  const v = viewProfile(p, {}, now ? { now } : {}).stats;
  return Object.fromEntries(REL_KEYS.map((k) => [k, { lifetime: v[k].rate, relevance: v[k].relevance?.rate ?? null, weightOld: v[k].relevance?.weightOld ?? null, priorWeightOld: v[k].relevance?.priorWeightOld ?? null, recent: v[k].recent?.rate ?? null }]));
}

/** Ein Lauf: eine Simulation, je Aufdeckregel ein Tracker 0.4.0 und die eingefrorene Kopie 0.3.0 (Vergleich nach jeder Hand). */
export function runOne(s, opt = {}) {
  const hands = opt.hands ?? HANDS;
  // zusätzliche Prüfpunkte am Wechselzeitpunkt und 2.000 Hände danach (Teile „beginn“ und „ende“)
  const cps = [...new Set([...(opt.checkpoints ?? CHECKPOINTS), ...(s.shiftAt ? [s.shiftAt, s.shiftAt + 2000] : [])])].filter((c) => c <= hands).sort((a, b) => a - b);
  const players = playersOf(s);
  const streams = POLICIES.map((policy) => ({ policy, map: POLICY_FN[policy], t: new TargetedTracker(KEY, LEGACY_CFG), old: new Tracker030(KEY), cps: [], st: [], ev: [], lastSt: 'beobachtet', lastEv: null, mismatch: 0, firstMismatch: null, cpMismatch: 0, shown: { p: [0, 0], a: [0, 0] } }));
  // Pause (nur Teil „ende“): dieselben Hände, ab pauseAt um 365 Tage verschoben – gezielte Muster sind zeitunabhängig (B8)
  if (s.pauseAt) streams.push({ policy: 'gewinner+pause', map: POLICY_FN.gewinner, shift: true, t: new TargetedTracker(KEY, LEGACY_CFG), old: null, cps: [], st: [], ev: [], lastSt: 'beobachtet', lastEv: null, mismatch: 0, firstMismatch: null, cpMismatch: 0 });
  const phases = s.shiftAt ? [{ upTo: s.shiftAt, prem: 0, passive: 0 }, { upTo: Infinity, prem: 0, passive: 0 }] : [{ upTo: Infinity, prem: 0, passive: 0 }];
  const prof = s.pauseAt ? { plain: newProfile(KEY, 'sim', 'x'), paused: newProfile(KEY, 'sim', 'x'), at: [s.pauseAt + 200, s.pauseAt + 2000], out: {}, newOpenLimp: [0, 0] } : null;
  let n = 0;
  const cpu0 = process.cpuUsage();
  generate({ seed: s.seed, players, hands, fixedTable: players.map((p) => p.id), onHand: (h) => {
    n++;
    const seat = h.seats.find((x) => x.player === 'x').seat;
    const pub = publicView(h);
    const cs = parseCards(h.oracle.holes[seat]);
    let premOpp = null;
    if (PREMIUM.includes(classOf(cs[0], cs[1]))) { // nur Messung (Oracle)
      const full = { ...pub, shown: [...pub.shown.filter((x) => x.seat !== seat), { seat, cards: h.oracle.holes[seat] }] };
      premOpp = opportunities(full, seat).find((o) => o.pattern === 'limpPremium') || null;
      if (premOpp) { const ph = phases.find((p) => n <= p.upTo); ph.prem++; ph.passive += premOpp.passive; }
    }
    for (const S of streams) {
      let hp = S.map(pub);
      if (S.shift && n > s.pauseAt) hp = { ...hp, ts: hp.ts + PAUSE_MS };
      if (premOpp && S.shown) { const b = S.shown[premOpp.passive ? 'p' : 'a']; b[1]++; if (hp.shown.some((x) => x.seat === seat)) b[0]++; }
      S.t.observe(hp);
      if (S.old) { S.old.observe(hp); if (!sameStep(S.t, S.old)) { S.mismatch++; if (S.firstMismatch === null) S.firstMismatch = n; } }
      const L = S.t.states.limpPremium;
      if (L.status !== S.lastSt) { S.st.push([n, L.status, knownOf(L)]); S.lastSt = L.status; }
      const ev = S.t.evidenceState('limpPremium');
      if (ev !== S.lastEv) { S.ev.push([n, ev, knownOf(L)]); S.lastEv = ev; }
      if (cps.includes(n)) {
        const r = S.t.report().find((x) => x.id === 'limpPremium');
        if (S.old && canonical(legacyView(S.t)) !== canonical(legacyView(S.old))) S.cpMismatch++;
        S.cps.push({ h: n, status: r.status, evidence: r.evidence.state, known: r.confirmedShowdowns.premium, passive: r.confirmedShowdowns.passive, opp: r.observations.opportunities, unknown: r.unknownCards, nonPremium: r.confirmedShowdowns.nonPremium,
          lnEExcl: +r.evidence.exclusion.lnE.toFixed(4), upper: r.evidence.upper975 ? r.evidence.upper975.corrected : null, flat: S.t.states.flatPremium.status, flatEvidence: S.t.evidenceState('flatPremium') });
      }
    }
    if (prof && n <= prof.at[prof.at.length - 1]) {
      const o = [...extractHand(pub).values()].find((x) => x.key === KEY);
      if (o) {
        applyObservation(prof.plain, o, pub);
        applyObservation(prof.paused, o, n > s.pauseAt ? { ...pub, ts: pub.ts + PAUSE_MS } : pub);
        if (n > s.pauseAt && o.stats.openLimp) { prof.newOpenLimp[0] += o.stats.openLimp[0]; prof.newOpenLimp[1] += o.stats.openLimp[1]; }
      }
      if (prof.at.includes(n)) prof.out[n - s.pauseAt] = { ohnePause: relView(prof.plain), mitPause: relView(prof.paused), openLimpNeu: prof.newOpenLimp[1] ? prof.newOpenLimp[0] / prof.newOpenLimp[1] : null };
    }
  } });
  const cpu = process.cpuUsage(cpu0);
  const out = {
    seed: s.seed, group: s.group, type: s.type, effect: s.effect, shiftAt: s.shiftAt ?? null, hands: n, cpuSeconds: +((cpu.user + cpu.system) / 1e6).toFixed(2),
    oracle: { phases: phases.map((p) => ({ upTo: Number.isFinite(p.upTo) ? p.upTo : n, premiumOpportunities: p.prem, passive: p.passive })) },
    streams: Object.fromEntries(streams.map((S) => [S.policy, { checkpoints: S.cps, status: S.st, evidence: S.ev, shownPremium: S.shown || null, legacy: S.old ? { mismatchHands: S.mismatch, firstMismatch: S.firstMismatch, checkpointMismatches: S.cpMismatch } : null }])),
  };
  if (prof) out.relevance = prof.out;
  return out;
}

function partFile(name, rangeArg) { return join(OUT, 'teile', `${name}${rangeArg ? `_${rangeArg}` : ''}.json`); }
function runPart(name, rangeArg) {
  if (!PARTS[name]) throw new Error(`Unbekannter Teil ${name}; bekannt: ${Object.keys(PARTS).join(', ')}`);
  const all = PARTS[name]();
  let sel = all;
  if (rangeArg) { const [a, b] = rangeArg.split('-').map(Number); sel = all.slice(a, b + 1); }
  mkdirSync(join(OUT, 'teile'), { recursive: true });
  const file = partFile(name, rangeArg);
  // Mehrere Warteschlangen: fertige Teile und Teile mit lebender Sperre (anderer Prozess) werden übersprungen
  const lock = `${file}.lock`;
  if (existsSync(file) && JSON.parse(readFileSync(file, 'utf8')).complete) return { part: name, runs: [], cpuSeconds: 0, skipped: 'bereits vollständig' };
  if (existsSync(lock)) { const pid = Number(readFileSync(lock, 'utf8')); let alive = false; try { process.kill(pid, 0); alive = true; } catch { alive = false; } if (alive) return { part: name, runs: [], cpuSeconds: 0, skipped: `läuft in Prozess ${pid}` }; }
  writeFileSync(lock, String(process.pid));
  const cpu0 = process.cpuUsage(), w0 = Date.now();
  const res = { tool: 'tools/memory-power-04.js', part: name, range: rangeArg || null, node: process.version, date: new Date().toISOString(), hands: HANDS, checkpoints: CHECKPOINTS, policies: POLICIES, expectedRuns: sel.length, complete: false, runs: [] };
  for (const s of sel) {
    res.runs.push(runOne(s));
    const c = process.cpuUsage(cpu0);
    res.cpuSeconds = +((c.user + c.system) / 1e6).toFixed(1); res.wallSeconds = Math.round((Date.now() - w0) / 1000);
    writeFileSync(file, JSON.stringify(res)); // Teilausgabe nach jedem Lauf (L-37)
    process.stderr.write(`${name}: ${res.runs.length}/${sel.length} (${res.cpuSeconds} CPU-s)\n`);
  }
  res.complete = true;
  writeFileSync(file, JSON.stringify(res));
  rmSync(lock, { force: true });
  return res;
}

// ---------------------------------------------------------------------------------------------------------------
// Exakte Rechnung: bekannte Premium-Fälle als unabhängige Bernoulli-Versuche mit Anteil s (beobachtete Skala, nach Auswahl)
const LN_SCREEN = Math.log(1 / TARGETED_CFG.screenAlpha), LN_CONF = Math.log(FAMILY.length / TARGETED_CFG.alpha);
/** kleinstes k mit ln E(k, n; p0) ≥ thr (E steigt in k), sonst n + 1 */
function kUpper(n, p0, thr) { let lo = 0, hi = n + 1; while (lo < hi) { const m = (lo + hi) >> 1; if (lnEValueBernoulliGreater(m, n, p0) >= thr) hi = m; else lo = m + 1; } return lo; }
/** größtes k mit ln E(n − k, n; 1 − q0) ≥ thr (Ausschluss; E fällt in k), sonst −1 */
function kLower(n, q0, thr) { let lo = -1, hi = n; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (lnEValueBernoulliGreater(n - m, n, 1 - q0) >= thr) lo = m; else hi = m - 1; } return lo; }
const critCache = new Map();
function crit(kind, M, p0, thr) {
  const key = `${kind}|${p0}|${thr}`;
  let c = critCache.get(key);
  if (!c || c.length < M + 1) { c = new Int32Array(M + 1); for (let n = 1; n <= M; n++) c[n] = kind === 'up' ? kUpper(n, p0, thr) : kLower(n, p0, thr); critCache.set(key, c); }
  return c;
}
/** Erstdurchgang: f[n] = P(Stopp genau beim n-ten Fall), n = 1..M */
export function firstPassage(s, M, p0, thr, kind = 'up') {
  const c = crit(kind, M, p0, thr);
  let d = new Float64Array(M + 2), e = new Float64Array(M + 2);
  d[0] = 1;
  const f = new Float64Array(M + 1);
  for (let n = 1; n <= M; n++) {
    e.fill(0, 0, n + 1);
    for (let k = 0; k < n; k++) { const v = d[k]; if (v === 0) continue; e[k] += v * (1 - s); e[k + 1] += v * s; }
    let a = 0;
    if (kind === 'up') { for (let k = c[n]; k <= n; k++) { a += e[k]; e[k] = 0; } } else { for (let k = 0; k <= c[n]; k++) { a += e[k]; e[k] = 0; } }
    f[n] = a;
    [d, e] = [e, d];
  }
  return f;
}
const cum = (f) => { const F = new Float64Array(f.length); let a = 0; for (let i = 0; i < f.length; i++) { a += f[i]; F[i] = a; } return F; };
/** P(„belastbar“ spätestens nach m bekannten Fällen), m = 0..M: Formation (E ≥ 10), danach frische Bestätigung (E ≥ 40) */
export function detectionCdf(s, M, p0 = selectionNull()) {
  const f1 = firstPassage(s, M, p0, LN_SCREEN, 'up'), F2 = cum(firstPassage(s, M, p0, LN_CONF, 'up'));
  const F = new Float64Array(M + 1);
  for (let m = 1; m <= M; m++) { let a = 0; for (let n1 = 1; n1 < m; n1++) a += f1[n1] * F2[m - n1]; F[m] = a; }
  return F;
}
/** Ausschluss: P(jemals „ausgeschlossen“ bis m) und P(„ausgeschlossen“ genau bei m) */
export function exclusionCurves(s, M, q0) {
  const ever = cum(firstPassage(s, M, q0, LN_CONF, 'down'));
  const c = crit('down', M, q0, LN_CONF);
  const now = new Float64Array(M + 1);
  // Binomialverteilung je m (lnΓ über Rekursion der Logarithmen)
  for (let m = 1; m <= M; m++) {
    let a = 0;
    for (let k = 0; k <= c[m]; k++) a += Math.exp(lnChoose(m, k) + (k ? k * Math.log(s) : 0) + ((m - k) ? (m - k) * Math.log(1 - s) : 0));
    now[m] = s <= 0 ? (c[m] >= 0 ? 1 : 0) : s >= 1 ? 0 : a;
  }
  return { ever, now };
}
const LNF = [0];
function lnFact(n) { for (let i = LNF.length; i <= n; i++) LNF[i] = LNF[i - 1] + Math.log(i); return LNF[n]; }
const lnChoose = (n, k) => lnFact(n) - lnFact(k) - lnFact(n - k);
export const selectionNull = (id = 'limpPremium') => shiftedNull(FAMILY.find((p) => p.id === id).pi0, selectionBound(id).rhoMax);
const firstAtLeast = (F, q) => { for (let m = 0; m < F.length; m++) if (F[m] >= q) return m; return null; };

function exact() {
  const t = new TargetedTracker(KEY, LEGACY_CFG);
  const L = t.states.limpPremium;
  const p0 = L.nullShifted, q0 = L.exclusionBoundary, rho = { eins: 1, rhoHat: L.rhoHat, rhoMax: L.rhoMax };
  const MV = 4000;
  const conf = cum(firstPassage(p0, MV, p0, LN_CONF, 'up'));
  const det = detectionCdf(p0, MV, p0);
  const exc = cum(firstPassage(q0, MV, q0, LN_CONF, 'down'));
  const ville = { horizonCases: MV, belastbarAnDerGrenze: { s: p0, value: det[MV], bound: TARGETED_CFG.screenAlpha * TARGETED_CFG.alpha / FAMILY.length }, bestaetigungAllein: { s: p0, value: conf[MV], bound: TARGETED_CFG.alpha / FAMILY.length }, ausschlussAnDerGrenze: { s: q0, value: exc[MV], bound: TARGETED_CFG.alpha / FAMILY.length } };
  const M = 800, Q = [0.5, 0.8, 0.9, 0.95];
  const sGrid = range(101).map((i) => +(i / 100).toFixed(2));
  const detGrid = sGrid.map((s) => { const F = detectionCdf(s, M, p0); return { s, ...Object.fromEntries(Q.map((q) => [`n${q * 100}`, firstAtLeast(F, q)])), at: Object.fromEntries([10, 20, 40, 60, 80, 100, 150, 200, 300, 400, 600, 800].map((m) => [m, +F[m].toFixed(5)])) }; });
  const excGrid = sGrid.filter((s) => s <= 0.2).map((s) => { const { ever, now } = exclusionCurves(s, M, q0); return { s, ...Object.fromEntries(Q.map((q) => [`n${q * 100}`, firstAtLeast(now, q)])), everN50: firstAtLeast(ever, 0.5), at: Object.fromEntries([10, 20, 30, 40, 60, 80, 100, 150, 200, 300, 400].map((m) => [m, +now[m].toFixed(5)])), everAt: Object.fromEntries([40, 100, 400, 800].map((m) => [m, +ever[m].toFixed(5)])) }; });
  const effects = [0.15, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.85].map((p) => ({ p, byRho: Object.fromEntries(Object.entries(rho).map(([k, r]) => { const s = shiftedNull(p, r); const F = detectionCdf(s, M, p0); return [k, { rho: r, s: +s.toFixed(4), ...Object.fromEntries(Q.map((q) => [`n${q * 100}`, firstAtLeast(F, q)])) }]; })) }));
  const res = { tool: 'tools/memory-power-04.js --exakt', date: new Date().toISOString(), modell: 'bekannte Premium-Fälle unabhängig Bernoulli(s); s = beobachteter Anteil passiver Fälle (nach Auswahl am Showdown)', nullBoundaryObserved: p0, exclusionBoundaryObserved: q0, rhoMin: L.rhoMin, thresholds: { screen: Math.exp(LN_SCREEN), confirm: Math.exp(LN_CONF), exclude: Math.exp(LN_CONF) }, ville, detection: detGrid, exclusion: excGrid, effects };
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, 'exakt.json'), JSON.stringify(res, null, 1));
  return res;
}

// ---------------------------------------------------------------------------------------------------------------
// Zusammenfassung und vorab festgelegte Kriterien (Wortlaut identisch mit dem Bericht, Abschnitt 3)
export const CRITERIA_04 = {
  P1: 'Unverändertes Verhalten: In allen Läufen der Studie (alle Teile, alle Aufdeckregeln) stimmen nach jeder Hand Status, ln E von Formation, Bestätigung und Überwachung, Zeitpunkte, Zähler und conclusions() sowie an jedem Prüfpunkt die vollständige Sicht 0.3.0 (Zustandsfelder, conclusions(), report() ohne evidence) mit der eingefrorenen Kopie 0.3.0 überein: 0 Abweichungen',
  P2: 'Exakte Fehlergrenzen (dynamische Programmierung, Horizont 4.000 bekannte Fälle): P(belastbar) bei s = π0′ ≤ 1/400 (zwei Stufen), Bestätigungsstufe allein ≤ 1/40; P(jemals ausgeschlossen) bei s = π0″ ≤ 1/40',
  P3: 'Fehler 1. Art an der Nullgrenze (Regel „gewinner“): Läufe mit nomineller Rate 0,15 (Raster tag 0,15: 40 Läufe; Grenztypen tag/nit/lag mit 0,15: 42 Läufe) ⇒ falsche belastbare Schlüsse bis Hand 20.000 ≤ 1/82',
  P4: 'Nulltypen ohne Muster (tag, nit, lag, fish, calling, maniac × 10 Seeds, neue Tischbesetzung): falsche belastbare Schlüsse ≤ 1/60 je Aufdeckregel „gewinner“ und „alle“, 0 bei „keine“',
  P5: 'Falscher Ausschluss: Läufe mit nomineller Rate ≥ π0 = 0,15 (Raster 0,15–0,85: 200 Läufe; Grenztypen: 42 Läufe) ⇒ jemals „ausgeschlossen“ (bis Hand 20.000) in ≤ 2,5 % (≤ 6/242) je Aufdeckregel „gewinner“ und „alle“',
  P6: 'Keine Information ⇒ kein Ausschluss: Regel „keine“ ⇒ in allen Läufen an allen Prüfpunkten Status „beobachtet“ und Angabe „unzureichende Daten“',
  P7: 'Simulation und exakte Rechnung stimmen überein (Regel „gewinner“, Raster 5 Effekte × 5 Handzahlen): vorhergesagte Teststärke (exakte Rechnung mit der Fallzahl jedes Laufs und dem gepoolten Anteil s der Zelle) liegt in ≥ 22 von 25 Zellen im Wilson-95-%-Intervall der beobachteten Rate',
};
const at = (run, policy, h) => run.streams[policy].checkpoints.find((c) => c.h === h);
const detectedBy = (run, policy, h) => run.streams[policy].status.some(([n, st]) => (st === 'belastbar' || st === 'verändert') && n <= h);
const firstStatus = (run, policy, st) => run.streams[policy].status.find((x) => x[1] === st) || null;
const everExcludedBy = (run, policy, h) => run.streams[policy].evidence.some(([n, ev]) => ev === 'ausgeschlossen' && n <= h);
const ci = (x, n) => { const w = wilson(x, n); return { x, n, rate: n ? +(x / n).toFixed(4) : null, lo: +w.lo.toFixed(4), hi: +w.hi.toFixed(4) }; };
function lnBinomCdf(k, n) { let a = 0; for (let i = 0; i <= k; i++) a += Math.exp(lnChoose(n, i) - n * Math.LN2); return a; }
/** Median mit verteilungsfreiem 95-%-Intervall (Ordnungsstatistiken; zensierte Werte = ∞) */
function medianCi(values) {
  const v = [...values].sort((a, b) => a - b), N = v.length;
  if (!N) return null;
  let l = 0; while (l + 1 <= N && lnBinomCdf(l, N) <= 0.025) l++; // P(B ≤ l − 1) ≤ 0,025
  const q = (p) => { const i = Math.ceil(p * N) - 1; return Number.isFinite(v[i]) ? v[i] : null; };
  return { n: N, median: q(0.5), q1: q(0.25), q3: q(0.75), ci95: l >= 1 ? [Number.isFinite(v[l - 1]) ? v[l - 1] : null, Number.isFinite(v[N - l]) ? v[N - l] : null] : null };
}
const pooledShare = (runs, policy, h = HANDS) => { let k = 0, n = 0; for (const r of runs) { const c = at(r, policy, h); if (c) { k += c.passive; n += c.known; } } return n ? k / n : null; };
const trueRate = (runs, phase = 0) => { let k = 0, n = 0; for (const r of runs) { const p = r.oracle.phases[phase]; k += p.passive; n += p.premiumOpportunities; } return ci(k, n); };
function rhoOf(runs, policy) {
  const P = [0, 0], A = [0, 0];
  for (const r of runs) { const s = r.streams[policy].shownPremium; if (!s) continue; P[0] += s.p[0]; P[1] += s.p[1]; A[0] += s.a[0]; A[1] += s.a[1]; }
  if (!(P[0] > 0 && A[0] > 0)) return { passive: P, aggressive: A, rho: null };
  const sp = P[0] / P[1], sa = A[0] / A[1], lr = Math.log(sp / sa), se = Math.sqrt((1 - sp) / (P[1] * sp) + (1 - sa) / (A[1] * sa));
  return { passive: P, aggressive: A, rho: +Math.exp(lr).toFixed(4), lo: +Math.exp(lr - 1.96 * se).toFixed(4), hi: +Math.exp(lr + 1.96 * se).toFixed(4) };
}
function loadParts() {
  const dir = join(OUT, 'teile');
  const byPart = {};
  for (const f of existsSync(dir) ? readdirSync(dir).filter((x) => x.endsWith('.json')).sort() : []) {
    const d = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    (byPart[d.part] || (byPart[d.part] = { files: [], runs: [], cpuSeconds: 0, complete: true })).files.push(f);
    byPart[d.part].runs.push(...d.runs); byPart[d.part].cpuSeconds += d.cpuSeconds || 0; byPart[d.part].complete &&= d.complete;
  }
  for (const [name, p] of Object.entries(byPart)) {
    const exp = PARTS[name]().map((s) => s.seed);
    const got = p.runs.map((r) => r.seed);
    p.missing = exp.filter((s) => !got.includes(s)); p.duplicates = got.length - new Set(got).size;
    p.complete = p.missing.length === 0 && p.duplicates === 0; // Teildateien mit Bereichen ergänzen sich
  }
  return byPart;
}

function summarize() {
  const parts = loadParts();
  const ex = existsSync(join(OUT, 'exakt.json')) ? JSON.parse(readFileSync(join(OUT, 'exakt.json'), 'utf8')) : exact();
  const runsOf = (prefix) => Object.entries(parts).filter(([k]) => k.startsWith(prefix)).flatMap(([, v]) => v.runs);
  const all = Object.values(parts).flatMap((p) => p.runs);
  const p0 = ex.nullBoundaryObserved;
  const S = { tool: 'tools/memory-power-04.js --zusammenfassen', date: new Date().toISOString(), node: process.version,
    settings: { hands: HANDS, checkpoints: CHECKPOINTS, effects: EFFECTS, seeds: SEEDS, policies: POLICIES, lineupT: LINEUP_T, lineupC: LINEUP_C, onsetAt: ONSET_AT, offsetAt: OFFSET_AT, pauseDays: PAUSE_DAYS },
    parts: Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, { files: v.files, runs: v.runs.length, complete: v.complete, missing: v.missing, duplicates: v.duplicates, cpuSeconds: +v.cpuSeconds.toFixed(1) }])),
    notRun: Object.keys(PARTS).filter((k) => !parts[k]), plannedRuns: Object.values(PARTS).reduce((a, f) => a + f().length, 0), executedRuns: Object.values(parts).reduce((a, v) => a + v.runs.length, 0),
    cpuSecondsTotal: +Object.values(parts).reduce((a, v) => a + v.cpuSeconds, 0).toFixed(1), criteria: CRITERIA_04 };
  // Raster
  const grid = {};
  const maxKnown = Math.max(1, ...all.flatMap((r) => Object.values(r.streams).flatMap((s) => s.checkpoints.map((c) => c.known))));
  const dpCache = new Map();
  const det = (s) => { const k = s.toFixed(6); if (!dpCache.has(k)) dpCache.set(k, detectionCdf(s, maxKnown, p0)); return dpCache.get(k); };
  for (const policy of POLICIES) {
    grid[policy] = EFFECTS.map((e) => {
      const runs = runsOf(`raster-${e}`);
      if (!runs.length) return { effect: e, runs: 0 };
      const sObs = pooledShare(runs, policy);
      const F = sObs !== null ? det(sObs) : null;
      const times = runs.map((r) => { const x = firstStatus(r, policy, 'belastbar'); return x ? x[0] : Infinity; });
      const casesAt = runs.map((r) => { const x = firstStatus(r, policy, 'belastbar'); return x ? x[2] : Infinity; });
      const hyp = runs.map((r) => { const x = firstStatus(r, policy, 'Hypothese'); return x ? x[0] : Infinity; });
      return { effect: e, runs: runs.length, trueRate: trueRate(runs), rho: rhoOf(runs, policy), observedShare: sObs === null ? null : +sObs.toFixed(4),
        byHands: CHECKPOINTS.map((h) => {
          const cs = runs.map((r) => at(r, policy, h));
          const d = runs.filter((r) => detectedBy(r, policy, h)).length;
          const pred = F ? cs.reduce((a, c) => a + F[c.known], 0) / cs.length : null;
          const w = ci(d, runs.length);
          return { hands: h, power: w, predicted: pred === null ? null : +pred.toFixed(4), predictedInCi: pred === null ? null : pred >= w.lo && pred <= w.hi,
            knownMean: +(cs.reduce((a, c) => a + c.known, 0) / cs.length).toFixed(2), excludedNow: ci(cs.filter((c) => c.evidence === 'ausgeschlossen').length, runs.length),
            everExcluded: ci(runs.filter((r) => everExcludedBy(r, policy, h)).length, runs.length), insufficient: ci(cs.filter((c) => c.evidence === 'unzureichende Daten').length, runs.length) };
        }),
        timeToBelastbar: { hands: medianCi(times), knownCases: medianCi(casesAt), hypothesisHands: medianCi(hyp) } };
    });
  }
  S.grid = grid;
  // Bekannte Fälle je 1.000 Hände (λ) je Aufdeckregel
  // λ = bekannte Premium-Fälle je 1.000 Hände (Raster: Zieltyp tag, Tisch T); je Typ siehe boundary/nullTypes (knownMean)
  S.knownPer1000 = Object.fromEntries(POLICIES.map((p) => { const rs = runsOf('raster'); const k = rs.reduce((a, r) => a + at(r, p, HANDS).known, 0); return [p, rs.length ? +(1000 * k / (rs.length * HANDS)).toFixed(3) : null]; }));
  S.opportunitiesPer1000 = +(1000 * runsOf('raster').reduce((a, r) => a + at(r, 'gewinner', HANDS).opp, 0) / (runsOf('raster').length * HANDS)).toFixed(2);
  // Grenze und Nulltypen
  const typeTable = (prefix) => { const rs = runsOf(prefix); const types = [...new Set(rs.map((r) => r.type))]; return Object.fromEntries(POLICIES.map((policy) => [policy, types.map((type) => { const t = rs.filter((r) => r.type === type); return { type, runs: t.length, trueRate: trueRate(t), rho: rhoOf(t, policy), observedShare: pooledShare(t, policy) === null ? null : +pooledShare(t, policy).toFixed(4), falseBelastbar: ci(t.filter((r) => detectedBy(r, policy, HANDS)).length, t.length), hypothesis: ci(t.filter((r) => firstStatus(r, policy, 'Hypothese')).length, t.length), everExcluded: ci(t.filter((r) => everExcludedBy(r, policy, HANDS)).length, t.length), excludedByHands: CHECKPOINTS.map((h) => ({ hands: h, excludedNow: ci(t.filter((r) => at(r, policy, h).evidence === 'ausgeschlossen').length, t.length), knownMean: +(t.reduce((a, r) => a + at(r, policy, h).known, 0) / t.length).toFixed(2) })), timeToExclusion: medianCi(t.map((r) => { const x = r.streams[policy].evidence.find((e) => e[1] === 'ausgeschlossen'); return x ? x[0] : Infinity; })), flatPremiumBelastbar: t.filter((r) => ['belastbar', 'verändert'].includes(at(r, policy, HANDS).flat)).length }; })])); };
  S.boundary = typeTable('grenze');
  S.nullTypes = typeTable('null');
  // Beginn mitten im Lauf
  S.onset = Object.fromEntries(['0.85', '0.5'].map((e) => {
    const rs = runsOf(`beginn-${e}`);
    if (!rs.length) return [e, null];
    return [e, Object.fromEntries(POLICIES.filter((p) => p !== 'keine').map((policy) => [policy, {
      runs: rs.length, trueRateBefore: trueRate(rs, 0), trueRateAfter: trueRate(rs, 1),
      excludedAtOnset: ci(rs.filter((r) => at(r, policy, ONSET_AT).evidence === 'ausgeschlossen').length, rs.length),
      staleExclusionHands: medianCi(rs.filter((r) => at(r, policy, ONSET_AT).evidence === 'ausgeschlossen').map((r) => { const x = r.streams[policy].evidence.find((y) => y[0] > ONSET_AT && y[1] !== 'ausgeschlossen'); return x ? x[0] - ONSET_AT : Infinity; })),
      falseBeforeOnset: rs.filter((r) => detectedBy(r, policy, ONSET_AT)).length,
      detectedBy: CHECKPOINTS.filter((h) => h > ONSET_AT).map((h) => ({ hands: h, afterOnset: h - ONSET_AT, power: ci(rs.filter((r) => detectedBy(r, policy, h)).length, rs.length) })),
      delayAfterOnset: medianCi(rs.map((r) => { const x = firstStatus(r, policy, 'belastbar'); return x && x[0] > ONSET_AT ? x[0] - ONSET_AT : Infinity; })),
      knownBeforeOnset: medianCi(rs.map((r) => at(r, policy, ONSET_AT).known)),
      evidenceAtOnset: Object.fromEntries(['vorhanden', 'ausgeschlossen', 'verändert', 'unzureichende Daten'].map((k) => [k, rs.filter((r) => at(r, policy, ONSET_AT).evidence === k).length])),
      fromStartComparison: (() => { const g = runsOf(`raster-${e}`); return g.length ? { runs: g.length, detectedWithin10000: ci(g.filter((r) => detectedBy(r, policy, 10000)).length, g.length) } : null; })(),
    }]))];
  }));
  // Ende mitten im Lauf und Pause
  {
    const rs = runsOf('ende');
    if (rs.length) {
      S.offset = Object.fromEntries(POLICIES.filter((p) => p !== 'keine').map((policy) => [policy, {
        runs: rs.length, trueRateBefore: trueRate(rs, 0), trueRateAfter: trueRate(rs, 1),
        belastbarBeforeEnd: ci(rs.filter((r) => detectedBy(r, policy, OFFSET_AT)).length, rs.length),
        changedBy20000: ci(rs.filter((r) => firstStatus(r, policy, 'verändert')).length, rs.length),
        changedAfterEnd: medianCi(rs.filter((r) => detectedBy(r, policy, OFFSET_AT)).map((r) => { const x = firstStatus(r, policy, 'verändert'); return x && x[0] > OFFSET_AT ? x[0] - OFFSET_AT : Infinity; })),
        staleConclusionHands: medianCi(rs.filter((r) => detectedBy(r, policy, OFFSET_AT)).map((r) => { const x = firstStatus(r, policy, 'verändert'); return x ? Math.max(0, x[0] - OFFSET_AT) : Infinity; })),
        monitorCasesBeforeEnd: medianCi(rs.filter((r) => detectedBy(r, policy, OFFSET_AT)).map((r) => { const b = firstStatus(r, policy, 'belastbar'); return at(r, policy, OFFSET_AT).known - b[2]; })),
        evidenceAt20000: Object.fromEntries(['vorhanden', 'verändert', 'ausgeschlossen', 'unzureichende Daten'].map((k) => [k, rs.filter((r) => at(r, policy, HANDS).evidence === k).length])),
      }]));
      const inv = rs.map((r) => { const a = r.streams.gewinner, b = r.streams['gewinner+pause']; return canonical(a.status.map((x) => [x[0], x[1], x[2]])) === canonical(b.status.map((x) => [x[0], x[1], x[2]])) && canonical(a.evidence) === canonical(b.evidence) && canonical(a.checkpoints) === canonical(b.checkpoints); });
      const rel = (off, key, view, f) => { const v = rs.map((r) => r.relevance?.[off]?.[view]?.[key]?.[f]).filter((x) => typeof x === 'number'); return v.length ? +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(4) : null; };
      S.pause = { pauseDays: PAUSE_DAYS, pauseAtHand: OFFSET_AT, invariantRuns: inv.filter(Boolean).length, of: rs.length,
        relevance: Object.fromEntries(['200', '2000'].map((off) => [off, Object.fromEntries(REL_KEYS.map((k) => [k, Object.fromEntries(['ohnePause', 'mitPause'].map((view) => [view, { lifetime: rel(off, k, view, 'lifetime'), relevance: rel(off, k, view, 'relevance'), weightOld: rel(off, k, view, 'weightOld'), priorWeightOld: rel(off, k, view, 'priorWeightOld') }]))]))])),
        openLimpNewPhase: (() => { const v = rs.map((r) => r.relevance?.['2000']?.openLimpNeu).filter((x) => typeof x === 'number'); return v.length ? +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(4) : null; })() };
    }
  }
  // Kriterien
  const legacy = all.flatMap((r) => Object.values(r.streams).map((s) => s.legacy).filter(Boolean));
  const ev = {};
  ev.P1 = { streams: legacy.length, mismatchHands: legacy.reduce((a, l) => a + l.mismatchHands, 0), checkpointMismatches: legacy.reduce((a, l) => a + l.checkpointMismatches, 0) };
  ev.P1.passed = legacy.length > 0 && ev.P1.mismatchHands === 0 && ev.P1.checkpointMismatches === 0;
  ev.P2 = { ...ex.ville, passed: ex.ville.belastbarAnDerGrenze.value <= 1 / 400 && ex.ville.bestaetigungAllein.value <= 1 / 40 && ex.ville.ausschlussAnDerGrenze.value <= 1 / 40 };
  const bRuns = [...runsOf('raster-0.15'), ...runsOf('grenze')];
  ev.P3 = { ...ci(bRuns.filter((r) => detectedBy(r, 'gewinner', HANDS)).length, bRuns.length), passed: bRuns.length === 82 ? bRuns.filter((r) => detectedBy(r, 'gewinner', HANDS)).length <= 1 : null };
  const nRuns = runsOf('null');
  ev.P4 = Object.fromEntries(POLICIES.map((p) => [p, ci(nRuns.filter((r) => detectedBy(r, p, HANDS)).length, nRuns.length)]));
  ev.P4.passed = nRuns.length === 60 ? ev.P4.gewinner.x <= 1 && ev.P4.alle.x <= 1 && ev.P4.keine.x === 0 : null;
  const hRuns = [...runsOf('raster'), ...runsOf('grenze')];
  ev.P5 = Object.fromEntries(['gewinner', 'alle'].map((p) => [p, ci(hRuns.filter((r) => everExcludedBy(r, p, HANDS)).length, hRuns.length)]));
  ev.P5.passed = hRuns.length === 242 ? ev.P5.gewinner.x <= 6 && ev.P5.alle.x <= 6 : null;
  const kc = all.flatMap((r) => r.streams.keine ? r.streams.keine.checkpoints : []);
  ev.P6 = { checkpoints: kc.length, ok: kc.filter((c) => c.status === 'beobachtet' && c.evidence === 'unzureichende Daten').length };
  ev.P6.passed = kc.length > 0 && ev.P6.ok === kc.length;
  const cells = grid.gewinner.flatMap((g) => g.byHands || []);
  ev.P7 = { cells: cells.length, inCi: cells.filter((c) => c.predictedInCi).length };
  ev.P7.passed = cells.length === 25 ? ev.P7.inCi >= 22 : null;
  S.evaluation = ev;
  S.exactRef = { file: 'tests/results/v04/memory/exakt.json', ville: ex.ville, nullBoundaryObserved: ex.nullBoundaryObserved, exclusionBoundaryObserved: ex.exclusionBoundaryObserved, rhoMin: ex.rhoMin, effects: ex.effects };
  writeFileSync(join(OUT, 'power-04.json'), JSON.stringify(S, null, 1));
  return S;
}

// ---------------------------------------------------------------------------------------------------------------
// Markdown-Tabellen für den Bericht (aus power-04.json erzeugt, nicht von Hand: L-55)
const fmt = (x, d = 3) => (x === null || x === undefined ? '–' : Number.isFinite(x) ? x.toFixed(d).replace('.', ',') : '∞');
const fint = (x) => (x === null || x === undefined ? '–' : Number.isFinite(x) ? Math.round(x).toLocaleString('de-DE') : '> Horizont');
const fci = (c, d = 2) => `${fmt(c.rate, d)} [${fmt(c.lo, d)}; ${fmt(c.hi, d)}] (${c.x}/${c.n})`;
// Median/Quartile: null = nicht erreicht (zensiert, „n. e.“); KI = verteilungsfreies 95-%-Intervall des Medians
const fcen = (x) => (x === null || x === undefined ? 'n. e.' : fint(x));
const fmed = (m) => (m ? `${fcen(m.median)} (Q1 ${fcen(m.q1)}, Q3 ${fcen(m.q3)}; KI ${m.ci95 ? `${fcen(m.ci95[0])} bis ${fcen(m.ci95[1])}` : '–'}; n = ${m.n})` : '–');
export function tables(S) {
  const L = [];
  L.push(`<!-- Erzeugt mit node tools/memory-power-04.js --tabellen aus tests/results/v04/memory/power-04.json (${S.date}); nicht von Hand ändern -->`, '');
  L.push('### T1 Kriterien P1–P7', '', '| Nr. | Ergebnis | bewertet |', '|---|---|---|');
  const E = S.evaluation;
  L.push(`| P1 | ${E.P1.streams} Vergleichsströme, ${E.P1.mismatchHands} abweichende Hände, ${E.P1.checkpointMismatches} abweichende Prüfpunkte | ${E.P1.passed ? 'bestanden' : 'nicht bestanden'} |`);
  L.push(`| P2 | belastbar an der Grenze ${fmt(E.P2.belastbarAnDerGrenze.value, 5)} (≤ ${fmt(E.P2.belastbarAnDerGrenze.bound, 4)}), Bestätigung allein ${fmt(E.P2.bestaetigungAllein.value, 5)} (≤ ${fmt(E.P2.bestaetigungAllein.bound, 3)}), Ausschluss ${fmt(E.P2.ausschlussAnDerGrenze.value, 5)} (≤ ${fmt(E.P2.ausschlussAnDerGrenze.bound, 3)}) | ${E.P2.passed ? 'bestanden' : 'nicht bestanden'} |`);
  L.push(`| P3 | falsche belastbare Schlüsse ${E.P3.x}/${E.P3.n}, Wilson ${fmt(E.P3.lo, 3)}–${fmt(E.P3.hi, 3)} | ${E.P3.passed === null ? 'offen' : E.P3.passed ? 'bestanden' : 'nicht bestanden'} |`);
  L.push(`| P4 | gewinner ${E.P4.gewinner.x}/${E.P4.gewinner.n}, alle ${E.P4.alle.x}/${E.P4.alle.n}, keine ${E.P4.keine.x}/${E.P4.keine.n} | ${E.P4.passed === null ? 'offen' : E.P4.passed ? 'bestanden' : 'nicht bestanden'} |`);
  L.push(`| P5 | jemals ausgeschlossen: gewinner ${E.P5.gewinner.x}/${E.P5.gewinner.n} (Wilson bis ${fmt(E.P5.gewinner.hi, 3)}), alle ${E.P5.alle.x}/${E.P5.alle.n} (bis ${fmt(E.P5.alle.hi, 3)}) | ${E.P5.passed === null ? 'offen' : E.P5.passed ? 'bestanden' : 'nicht bestanden'} |`);
  L.push(`| P6 | ${E.P6.ok}/${E.P6.checkpoints} Prüfpunkte „beobachtet“ + „unzureichende Daten“ | ${E.P6.passed ? 'bestanden' : 'nicht bestanden'} |`);
  L.push(`| P7 | ${E.P7.inCi}/${E.P7.cells} Zellen: Vorhersage im Wilson-Intervall | ${E.P7.passed === null ? 'offen' : E.P7.passed ? 'bestanden' : 'nicht bestanden'} |`, '');
  for (const policy of ['gewinner', 'alle']) {
    L.push(`### T2-${policy} Teststärke „belastbar“ (Regel „${policy}“): Anteil der Läufe [Wilson-95-%-Intervall] (erkannt/Läufe); in Klammern exakte Vorhersage`, '');
    L.push(`| Effekt (gemessen) | ρ gemessen [95 %] | s beobachtet | ${CHECKPOINTS.map((h) => `${h.toLocaleString('de-DE')} Hände`).join(' | ')} |`, `|---|---|---|${CHECKPOINTS.map(() => '---').join('|')}|`);
    for (const g of S.grid[policy]) if (g.byHands) L.push(`| ${fmt(g.effect, 2)} (${fmt(g.trueRate.rate, 3)}) | ${g.rho.rho === null ? '–' : `${fmt(g.rho.rho, 2)} [${fmt(g.rho.lo, 2)}; ${fmt(g.rho.hi, 2)}]`} | ${fmt(g.observedShare, 3)} | ${g.byHands.map((c) => `${fmt(c.power.rate, 2)} [${fmt(c.power.lo, 2)}; ${fmt(c.power.hi, 2)}] (${c.power.x}/${c.power.n}) · ${fmt(c.predicted, 2)}${c.predictedInCi ? '' : ' ⚠'}`).join(' | ')} |`);
    L.push('', `Mittlere Zahl bekannter Premium-Fälle: ${S.grid[policy].filter((g) => g.byHands).map((g) => `p = ${fmt(g.effect, 2)}: ${g.byHands.map((c) => fmt(c.knownMean, 1)).join(' / ')}`).join('; ')} (je Prüfpunkt).`, '');
    L.push(`### T3-${policy} Zeit bis „belastbar“ (Regel „${policy}“): Median (Quartile; 95-%-KI des Medians), nicht erkannt = zensiert`, '', '| Effekt | Hände | bekannte Fälle | Hypothese nach Händen |', '|---|---|---|---|');
    for (const g of S.grid[policy]) if (g.byHands) L.push(`| ${fmt(g.effect, 2)} | ${fmed(g.timeToBelastbar.hands)} | ${fmed(g.timeToBelastbar.knownCases)} | ${fmed(g.timeToBelastbar.hypothesisHands)} |`);
    L.push('');
  }
  L.push(`### T4 Bekannte Premium-Fälle je 1.000 Hände (λ, Raster) und Gelegenheiten`, '', `| Regel | λ |`, '|---|---|', ...POLICIES.map((p) => `| ${p} | ${fmt(S.knownPer1000[p], 2)} |`), '', `Gelegenheiten „limpPremium“ (alle Klassen) je 1.000 Hände: ${fmt(S.opportunitiesPer1000, 1)}.`, '');
  L.push('### T5 Exakt benötigte bekannte Fälle für 50/80/90/95 % Teststärke „belastbar“ (exakt.json)', '', '| wahre Rate p | ρ = 1 | ρ̂ = 1,6052 | ρmax = 2,5923 |', '|---|---|---|---|');
  for (const e of S.exactRef.effects) L.push(`| ${fmt(e.p, 2)} | ${['eins', 'rhoHat', 'rhoMax'].map((k) => { const v = e.byRho[k]; return `s = ${fmt(v.s, 3)}: ${[v.n50, v.n80, v.n90, v.n95].map((x) => (x === null ? '> 800' : x)).join(' / ')}`; }).join(' | ')} |`);
  L.push('');
  for (const [label, key] of [['T6 Grenztypen (nominelle Rate 0,15)', 'boundary'], ['T7 Nulltypen ohne Muster', 'nullTypes']]) {
    L.push(`### ${label}`, '', '| Regel | Typ | wahre Rate | ρ gemessen | s beob. | falsch belastbar | Hypothese | jemals ausgeschlossen | ausgeschlossen bei 6.000 / 12.000 / 20.000 | Zeit bis Ausschluss (Hände) | bek. Fälle bei 20.000 |', '|---|---|---|---|---|---|---|---|---|---|---|');
    for (const policy of POLICIES) for (const t of S[key][policy]) L.push(`| ${policy} | ${t.type} | ${fmt(t.trueRate.rate, 3)} | ${t.rho.rho === null ? '–' : fmt(t.rho.rho, 2)} | ${fmt(t.observedShare, 3)} | ${t.falseBelastbar.x}/${t.falseBelastbar.n} | ${t.hypothesis.x}/${t.hypothesis.n} | ${t.everExcluded.x}/${t.everExcluded.n} | ${t.excludedByHands.filter((c) => c.hands >= 6000).map((c) => `${c.excludedNow.x}/${c.excludedNow.n}`).join(' / ')} | ${fmed(t.timeToExclusion)} | ${fmt(t.excludedByHands[t.excludedByHands.length - 1].knownMean, 1)} |`);
    L.push('');
  }
  if (S.onset) {
    L.push(`### T8 Muster beginnt bei Hand ${ONSET_AT.toLocaleString('de-DE')}`, '', '| Effekt | Regel | wahre Rate vor / nach | Angabe bei Beginn | veraltete Ausschlüsse: Dauer (Hände) | erkannt nach 2.000 / 10.000 Händen | Verzögerung bis „belastbar“ (Hände nach Beginn) | Vergleich: von Beginn an, erkannt bis 10.000 |', '|---|---|---|---|---|---|---|---|');
    for (const [e, v] of Object.entries(S.onset)) if (v) for (const [policy, o] of Object.entries(v)) {
      const d = o.detectedBy.find((x) => x.afterOnset === 10000);
      L.push(`| ${e} | ${policy} | ${fmt(o.trueRateBefore.rate, 3)} / ${fmt(o.trueRateAfter.rate, 3)} | ${Object.entries(o.evidenceAtOnset).filter(([, n]) => n).map(([k, n]) => `${k} ${n}`).join(', ')} | ${fmed(o.staleExclusionHands)} | ${o.detectedBy.filter((x) => x.afterOnset === 2000 || x.afterOnset === 10000).map((x) => fci(x.power)).join(' · ') || (d ? fci(d.power) : '–')} | ${fmed(o.delayAfterOnset)} | ${o.fromStartComparison ? fci(o.fromStartComparison.detectedWithin10000) : '–'} |`);
    }
    L.push('');
  }
  if (S.offset) {
    L.push(`### T9 Muster endet bei Hand ${OFFSET_AT.toLocaleString('de-DE')}`, '', '| Regel | wahre Rate vor / nach | belastbar vor dem Ende | „verändert“ bis 20.000 | Hände bis „verändert“ nach dem Ende | Überwachungsfälle vor dem Ende | Angabe bei 20.000 |', '|---|---|---|---|---|---|---|');
    for (const [policy, o] of Object.entries(S.offset)) L.push(`| ${policy} | ${fmt(o.trueRateBefore.rate, 3)} / ${fmt(o.trueRateAfter.rate, 3)} | ${fci(o.belastbarBeforeEnd)} | ${fci(o.changedBy20000)} | ${fmed(o.changedAfterEnd)} | ${fmed(o.monitorCasesBeforeEnd)} | ${Object.entries(o.evidenceAt20000).filter(([, n]) => n).map(([k, n]) => `${k} ${n}`).join(', ')} |`);
    L.push('');
  }
  if (S.pause) {
    const P = S.pause;
    L.push(`### T10 Pause von ${P.pauseDays} Tagen nach Hand ${P.pauseAtHand.toLocaleString('de-DE')} (Muster endet dort)`, '', `Gezielte Muster mit und ohne Pause identisch (Status, Angabe, Prüfpunkte): ${P.invariantRuns}/${P.of} Läufe.`, '');
    L.push('| Kennzahl | Hände nach der Pause | ohne Pause: lifetime / Relevanz | mit Pause: Relevanz | Gewicht älterer Beobachtungen (Vorwert → Posterior) |', '|---|---|---|---|---|');
    for (const off of ['200', '2000']) for (const k of REL_KEYS) { const a = P.relevance[off][k].ohnePause, b = P.relevance[off][k].mitPause; L.push(`| ${k} | ${off} | ${fmt(a.lifetime, 4)} / ${fmt(a.relevance, 4)} | ${fmt(b.relevance, 4)} | ${fmt(b.priorWeightOld, 3)} → ${fmt(b.weightOld, 3)} |`); }
    L.push('', `openLimp nach dem Ende des Musters (neue Phase, 2.000 Hände): ${fmt(P.openLimpNewPhase, 4)}.`, '');
  }
  L.push('### T11 Umfang und Rechenzeit', '', `Ausgeführt ${S.executedRuns} von ${S.plannedRuns} geplanten Läufen; nicht ausgeführt: ${S.notRun.length ? S.notRun.join(', ') : '–'}.`, '', '| Teil | Läufe | CPU-s | vollständig |', '|---|---|---|---|', ...Object.entries(S.parts).map(([k, v]) => `| ${k} | ${v.runs} | ${fmt(v.cpuSeconds, 0)} | ${v.complete ? 'ja' : `nein (fehlend ${v.missing.length}, doppelt ${v.duplicates})`} |`), `| gesamt | ${Object.values(S.parts).reduce((a, v) => a + v.runs, 0)} | ${fmt(S.cpuSecondsTotal, 0)} (${fmt(S.cpuSecondsTotal / 60, 1)} min) | |`, '');
  return L.join('\n');
}

function golden() {
  const out = { tool: 'tools/memory-power-04.js --golden', date: new Date().toISOString(), note: 'Erzeugt mit src/patterns/targeted.js 0.3.0 (SHA-256 c020114a…), VOR der Ergänzung des Ausschluss-Status; Sicht = legacyView', every: 500, configs: [] };
  for (const c of GOLDEN_CONFIGS) out.configs.push({ name: c.name, seed: c.seed, ...fingerprint(goldenHands(c), TargetedTracker) });
  writeFileSync(join(ROOT, 'tests/fixtures/targeted-golden-0.3.0.json'), JSON.stringify(out, null, 1));
  return out;
}

function probe() {
  // kurzer Probelauf der Werkzeugkette mit eigenen Seeds (nicht Teil der Auswertung)
  const r = [];
  for (const [i, s] of [spec({ group: 'probe', type: 'tag', effect: 0.85, seed: 'v4probe-0', target: { id: 'x', type: 'tag', params: trap(0.85) }, lineup: LINEUP_T }),
    spec({ group: 'probe', type: 'tag', effect: 0.85, shiftAt: 1500, pauseAt: 1500, seed: 'v4probe-1', target: { id: 'x', type: 'tag', params: trap(0.85), shiftAt: 1500, shiftTo: { type: 'tag', params: {} } }, lineup: LINEUP_T })].entries()) {
    r.push(runOne(s, { hands: 4000, checkpoints: [1000, 3000, 4000] })); process.stderr.write(`Probe ${i}\n`);
  }
  writeFileSync('/tmp/memory-power-04-probe.json', JSON.stringify(r, null, 1));
  return r;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2);
  const arg = (k) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : null; };
  if (a.includes('--golden')) console.log(JSON.stringify(golden(), null, 1));
  else if (a.includes('--teil')) { const r = runPart(arg('--teil'), arg('--bereich')); console.log(r.skipped ? `${r.part}: übersprungen (${r.skipped})` : `${r.part}: ${r.runs.length} Läufe, ${r.cpuSeconds} CPU-s`); }
  else if (a.includes('--exakt')) { const r = exact(); console.log(JSON.stringify(r.ville, null, 1)); }
  else if (a.includes('--zusammenfassen')) { const r = summarize(); console.log(JSON.stringify(r.evaluation, null, 1)); }
  else if (a.includes('--tabellen')) { const S = JSON.parse(readFileSync(join(OUT, 'power-04.json'), 'utf8')); const md = tables(S); writeFileSync(join(ROOT, 'docs/GEDAECHTNIS_BERICHT_0.4.tabellen.md'), `${md}\n`); console.log(md); }
  else if (a.includes('--probe')) { const r = probe(); console.log(JSON.stringify(r.map((x) => ({ seed: x.seed, cpu: x.cpuSeconds, legacy: Object.values(x.streams).map((s) => s.legacy), st: x.streams.gewinner.status, ev: x.streams.gewinner.evidence })), null, 1)); }
  else console.log('Aufruf: --golden | --teil <name> [--bereich a-b] | --exakt | --zusammenfassen | --probe');
}
