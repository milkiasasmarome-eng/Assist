// Verhalten des Gegnergedächtnisses über die Zeit.
// 0.2.0: Szenarien S1–S9 (CRITERIA, festgelegt am 27.11.2026, unverändert; S7 und S8 in der Definition von 0.2.0
//        werden zum Vergleich weiter ausgeführt).
// 0.3.0: neue Definitionen S7 (Rückkehr nach 1, 5, 30, 90, 365 Tagen), S8 (gezielte Muster) und Szenarien S10–S14
//        (CRITERIA_03, festgelegt vor dem ersten Lauf in docs/GEDAECHTNIS_KRITERIEN_0.3.md).
// Aufruf: node tools/memory-scenarios.js [ausgabe.json] [--nur-03]
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { OpponentMemory } from '../src/memory/memory.js';
import { SqliteBackend } from '../src/memory/backends/sqlite.js';
import { MemoryBackend } from '../src/memory/backends/memory.js';
import { pauseDiscount, DEFAULTS as PDEF } from '../src/memory/profile.js';
import { trackPlayer, targetedFor, PREMIUM } from '../src/patterns/targeted.js';
import { canonical } from '../src/core/hash.js';
import { SCHEMA } from '../src/core/version.js';
import { generate } from '../src/sim/generate.js';
import { ParamAgent, makeParams } from '../src/sim/players.js';
import { publicView } from '../src/data/hand.js';
import { newProfile, applyObservation, viewProfile } from '../src/memory/profile.js';
import { extractHand } from '../src/memory/extract.js';
import { outcomeSequences, detectChanges } from '../src/patterns/change.js';
import { mine } from '../src/patterns/miner.js';
import { hypothesisFromFinding, evaluateHypothesis } from '../src/patterns/hypotheses.js';
import { opponentParams } from '../src/strategy/opponent-model.js';
import { preflopRange, preflopLine } from '../src/strategy/range-model.js';
import { comboIndex, combosOfClass } from '../src/core/cards.js';

export const CRITERIA = {
  S1: 'stabil: kein Wechselalarm in 9 Kennzahlen; |jüngst − gesamt| ≤ 0,05 für VPIP und PFR',
  S2: 'abrupter Wechsel bei Hand 1.000: Alarm bei VPIP oder PFR, Bruchstelle innerhalb ±150 Händen; 600 Hände danach liegt die jüngste Rate näher am neuen Verhalten als die Gesamtrate',
  S3: 'allmählicher Wechsel über 2.000 Hände: am Ende liegt die jüngste PFR-Rate näher an der Rate des letzten Viertels als die Gesamtrate',
  S4: 'Zufallsspieler (2.000 Hände): kein Wechselalarm in 9 Kennzahlen',
  S5: 'sehr wenige Beobachtungen (10 Hände): alle Modellparameter bleiben beim Basiswert, keine Kennzahl „belastbar“',
  S6: 'widersprüchliche Historie (Nit 800 Hände, dann Maniac): Alarm bei PFR; jüngste PFR 400 Hände nach dem Wechsel > 2 × Gesamt-PFR der ersten Phase',
  S7: 'Rückkehr nach 120 Tagen Pause mit neuem Verhalten: Sitzungszähler ≥ 2, zeitgewichtete Gelegenheiten vor der Rückkehr ≤ 5 % der Gesamtzahl; nach 300 neuen Händen liegt die zeitgewichtete VPIP näher am neuen Verhalten als die Gesamtrate',
  S8: 'erweitertes Limp-Szenario (Premium-Limps 85 %): Mustersuche findet „Limp ⇒ starke Hand“ (FDR 5 %), Hypothese im Holdout „gestützt“, Range-Modell gewichtet AA nach Limp mit ≥ 0,5',
  S9: 'Selektionsverzerrung: Hypothese über Starthände nennt den Anteil bekannter Karten (< 1) und einen Hinweis',
};

const T = ['tag', 'tag', 'lag', 'fish', 'nit'];
const table = (target, extra = {}) => [target, ...T.map((type, i) => ({ id: `o${i}`, type }))].map((p) => ({ ...p, ...extra }));
const KEY = 'sim/x';

function profileOf(hands, key = KEY) {
  const p = newProfile(key, 'sim', key.slice(4));
  for (const h of hands) { const o = [...extractHand(h).values()].find((x) => x.key === key); if (o) applyObservation(p, o, h); }
  return p;
}
const rateOf = (hands, stat, key = KEY) => { let x = 0, n = 0; for (const h of hands) { const o = [...extractHand(h).values()].find((y) => y.key === key); if (o && o.stats[stat]) { x += o.stats[stat][0]; n += o.stats[stat][1]; } } return n ? x / n : null; };
const run = (seed, players, hands, o = {}) => generate({ seed, players, hands, fixedTable: players.map((p) => p.id), ...o }).hands.map(publicView);
const alarms = (hands) => detectChanges(outcomeSequences(hands, KEY)).filter((c) => c.changed);

const R = {};
// S1 stabil
{
  const hs = run('S1', table({ id: 'x', type: 'tag' }), 3000);
  const v = viewProfile(profileOf(hs));
  const a = alarms(hs);
  const dv = Math.abs(v.stats.vpip.recent.rate - v.stats.vpip.rate), dp = Math.abs(v.stats.pfr.recent.rate - v.stats.pfr.rate);
  R.S1 = { alarms: a.map((c) => c.stat), diffVpip: +dv.toFixed(3), diffPfr: +dp.toFixed(3), passed: a.length === 0 && dv <= 0.05 && dp <= 0.05 };
}
// S2 abrupt
{
  const hs = run('S2', table({ id: 'x', type: 'nit', shiftAt: 1000, shiftTo: { type: 'lag' } }), 1600);
  const a = alarms(hs).filter((c) => c.stat === 'vpip' || c.stat === 'pfr');
  const pos = a.map((c) => hs.findIndex((h) => h.id === c.changeAt.hand));
  const v = viewProfile(profileOf(hs));
  const after = rateOf(hs.slice(1000), 'vpip');
  R.S2 = { alarms: a.map((c) => `${c.stat}@${hs.findIndex((h) => h.id === c.changeAt.hand)}`), vpipAfter: +after.toFixed(3), recent: +v.stats.vpip.recent.rate.toFixed(3), lifetime: +v.stats.vpip.rate.toFixed(3),
    passed: a.length > 0 && pos.some((p) => Math.abs(p - 1000) <= 150) && Math.abs(v.stats.vpip.recent.rate - after) < Math.abs(v.stats.vpip.rate - after) };
}
// S3 allmählich: Parameter von nit zu lag über 2.000 Hände interpoliert
{
  const a = makeParams('nit'), b = makeParams('lag');
  const mix = (t) => { const o = structuredClone(a); for (const k of ['threeBet', 'callOpen', 'defend', 'iso', 'fourBet']) o[k] = a[k] + (b[k] - a[k]) * t; for (const pos of Object.keys(a.open)) o.open[pos] = a.open[pos] + (b.open[pos] - a.open[pos]) * t; for (const k of Object.keys(a.post)) if (typeof a.post[k] === 'number') o.post[k] = a.post[k] + (b.post[k] - a.post[k]) * t; return o; };
  const hs = run('S3', table({ id: 'x', agent: (rs, played) => new ParamAgent(mix(Math.min(1, played / 2000)), rs) }), 2000);
  const v = viewProfile(profileOf(hs));
  const last = rateOf(hs.slice(1500), 'pfr');
  R.S3 = { lastQuarterPfr: +last.toFixed(3), recent: +v.stats.pfr.recent.rate.toFixed(3), lifetime: +v.stats.pfr.rate.toFixed(3), alarms: alarms(hs).map((c) => c.stat),
    passed: Math.abs(v.stats.pfr.recent.rate - last) < Math.abs(v.stats.pfr.rate - last) };
}
// S4 Zufall
{
  const hs = run('S4', table({ id: 'x', type: 'random' }), 2000);
  const a = alarms(hs);
  R.S4 = { alarms: a.map((c) => c.stat), passed: a.length === 0 };
}
// S5 wenige Beobachtungen
{
  const hs = run('S5', table({ id: 'x', type: 'maniac' }), 10);
  const p = profileOf(hs);
  const prm = opponentParams(p, 'adaptive');
  const sources = Object.entries(prm).filter(([k]) => k !== 'rfi').map(([, v]) => v.source);
  const v = viewProfile(p);
  const strong = Object.values(v.stats).filter((s) => s.reliability === 'belastbar').map((s) => s.key);
  R.S5 = { hands: p.hands, adaptedParams: sources.filter((s) => s === 'profil' || s.startsWith('profil (')).length, strong, passed: sources.every((s) => !s.startsWith('profil')) && strong.length === 0 };
}
// S6 widersprüchliche Historie
{
  const hs = run('S6', table({ id: 'x', type: 'nit', shiftAt: 800, shiftTo: { type: 'maniac' } }), 1200);
  const a = alarms(hs).filter((c) => c.stat === 'pfr');
  const v = viewProfile(profileOf(hs));
  const pfr1 = rateOf(hs.slice(0, 800), 'pfr');
  R.S6 = { alarmPfr: a.length > 0, pfrPhase1: +pfr1.toFixed(3), recentPfr: +v.stats.pfr.recent.rate.toFixed(3), lifetimePfr: +v.stats.pfr.rate.toFixed(3), passed: a.length > 0 && v.stats.pfr.recent.rate > 2 * pfr1 };
}
// S7 Rückkehr nach Pause
{
  const t0 = Date.UTC(2026, 0, 1);
  const h1 = run('S7a', table({ id: 'x', type: 'nit' }), 600, { startTs: t0 });
  const back = h1[h1.length - 1].ts + 120 * 86400000;
  const h2 = run('S7b', table({ id: 'x', type: 'fish' }), 300, { startTs: back });
  const pBefore = profileOf(h1);
  const vBefore = viewProfile(pBefore, {}, { now: back });
  const all = [...h1, ...h2];
  const p = profileOf(all);
  const v = viewProfile(p);
  const newVpip = rateOf(h2, 'vpip');
  const effShare = vBefore.stats.vpip.timed.effN / vBefore.stats.vpip.n;
  R.S7 = { sessions: p.sessions, timedShareBeforeReturn: +effShare.toFixed(4), newVpip: +newVpip.toFixed(3), timed: +v.stats.vpip.timed.rate.toFixed(3), lifetime: +v.stats.vpip.rate.toFixed(3),
    passed: p.sessions >= 2 && effShare <= 0.05 && Math.abs(v.stats.vpip.timed.rate - newVpip) < Math.abs(v.stats.vpip.rate - newVpip) };
}
// S8 erweitertes Limp-Szenario und S9 Selektionsverzerrung
{
  const premium = ['AA', 'KK', 'QQ', 'AKs'];
  const hs = run('S8', table({ id: 'x', type: 'fish', params: { limpStrong: { prob: 0.85, classes: premium } } }), 6000, { muckLoser: true });
  const form = hs.slice(0, 3000), hold = hs;
  const createdAt = form[form.length - 1].ts;
  const { findings, tests } = mine(form, KEY);
  // Kriterium: „Limp ⇒ starke Hand“ = Linie beginnt mit Limp (c…), Stärkeklasse premium oder strong, häufiger als außerhalb
  const f = findings.find((x) => x.kind === 'holding-given-line' && /^c/.test(x.spec.line) && ['premium', 'strong'].includes(x.spec.bucket) && x.rate > x.base);
  const limpFindings = findings.filter((x) => x.kind === 'holding-given-line' && /^c/.test(x.spec.line)).map((x) => `${x.spec.line}⇒${x.spec.bucket}: ${x.rate.toFixed(3)} gegen ${x.base.toFixed(3)}`);
  let hyp = null, status = null;
  if (f) { hyp = evaluateHypothesis(hypothesisFromFinding(KEY, f, createdAt, 30), hold); status = hyp.status; }
  // S9 braucht irgendeine Hypothese über Starthände (unabhängig vom Ergebnis von S8)
  const anyHolding = findings.find((x) => x.kind === 'holding-given-line');
  const hyp9 = anyHolding ? evaluateHypothesis(hypothesisFromFinding(KEY, anyHolding, createdAt, 30), hold) : null;
  const line = preflopLine([{ st: 0, seat: 3, type: 'call', amount: 100, to: 100 }], 3, new Map([[3, 'UTG']]));
  const r = preflopRange(line, { rfi: { UTG: 0.06 }, openLimp: 0.3, threeBet: 0.02, callOpen: 0.3, foldTo3Bet: 0.5 }, { limpPremium: { classes: premium, p: 0.85 } });
  const wAA = Math.min(...combosOfClass('AA').map(([a, b]) => r.w[comboIndex(a, b)]));
  R.S8 = { tests, limpFindings, finding: f ? { line: f.spec.line, bucket: f.spec.bucket, rate: +f.rate.toFixed(3), base: +f.base.toFixed(3), q: f.q } : null, holdoutStatus: status, rangeWeightAA: wAA,
    passed: !!f && status === 'gestützt' && wAA >= 0.5 };
  R.S9 = { knownShare: hyp9 ? +hyp9.knownShare.toFixed(3) : null, selectionBias: hyp9 ? hyp9.selectionBias : null, passed: !!hyp9 && hyp9.knownShare < 1 && !!hyp9.selectionBias };
}

// ---------------------------------------------------------------------------------------------------------------
// 0.3.0 – neue Definitionen (Kriterien vor dem ersten Lauf festgelegt: docs/GEDAECHTNIS_KRITERIEN_0.3.md)
export const CRITERIA_03 = {
  S7a: 'Wiedererkennung und Erhalt (SQLite, Neustart zwischen den Phasen) für jede Pause 1/5/30/90/365 Tage: genau ein Profil, 900 Hände, firstSeen unverändert, alle 600 Hände der ersten Phase abrufbar, lifetime-Zähler = Summe beider Phasen, rebuild() reproduziert das Profil exakt, Sitzungen ≥ 2, Abschnitt mit Pausenlänge ±0,01 Tage',
  S7b: 'Relevanz-Vorwert bei Rückkehr (vor neuen Händen): Gewicht der älteren Beobachtungen = d(Pause) aus der dokumentierten Formel (|Δ| ≤ 1e-9), ≥ 0,2, streng fallend über die fünf Pausen; lifetime unverändert',
  S7c: 'gleiches Verhalten nach der Pause (Nit → Nit), 20 Seeds je Pause: nach 50 neuen Händen ist der mittlere absolute Fehler der Relevanz-VPIP gegen die wahre VPIP kleiner als der nur aus den neuen Händen – für jede Pause',
  S7d: 'geändertes Verhalten nach der Pause (Nit → Fish), 20 Seeds je Pause: nach 300 neuen Händen ist der mittlere absolute Fehler der Relevanz-VPIP gegen die wahre VPIP des neuen Verhaltens kleiner als der der Gesamtrate – für jede Pause',
  S8a: 'Referenzszenario (Seed S8, Fish mit Premium-Limps 85 %, 6.000 Hände, Verlierer decken nicht auf): gezielte Suche bildet die Hypothese „limpt Premium-Hände“ in den ersten 3.000 Händen, belastbar allein aus späteren Händen (Familie K = 2, α = 0,05 je Spieler); das Range-Modell gewichtet AA nach Limp automatisch mit ≥ 0,5',
  S8b: 'Trennschärfe: 20 neue Seeds desselben Szenarios ⇒ belastbar innerhalb von 6.000 Händen in ≥ 16/20',
  S8c: 'Fehlschlüsse: 8 Nulltypen ohne Muster bzw. an der Grenze π0 = 0,15 (tag, nit, lag, fish, calling, maniac; fish und calling mit 15 % Premium-Limps) × 20 Seeds × 6.000 Hände, neue Tischbesetzung: falsche belastbare Schlussfolgerungen „limpt Premium“ ≤ 8/160 (5 %) und je Typ ≤ 2/20',
  S8d: 'Beleglage getrennt: Bericht nennt Beobachtungen, bestätigte Showdowns, unbekannte Karten, Hypothese und Schlussfolgerung; Gelegenheiten = bekannte Premium-Fälle + bekannte Nicht-Premium-Fälle + unbekannte Karten; unbekannte Karten > 0',
  S10: 'Identität: gleicher Anzeigename ⇒ getrennte Profile; Namenswechsel bei gleicher ID ⇒ ein Profil mit beiden Namen; gleiche ID in anderem Namensraum ⇒ getrenntes Profil',
  S11: 'Neustart: Profil und gezielte Muster (Beleglage, Schlussfolgerungen) nach Schließen und Öffnen der SQLite-Datei identisch',
  S12: 'Mehrfache Pausen (4 × 90 Tage, je 150 Hände, gleiches Verhalten, 20 Seeds): lifetime = Summe aller Phasen, 4 Abschnitte; mittlerer absoluter Fehler der Relevanz-VPIP nach der letzten Phase kleiner als der nur aus der letzten Phase',
  S13: 'Keine Löschung durch Pause oder Pflege: nach 365 Tagen Pause, verify(), rebuild(), Sicherung und Wiederherstellung ist das Profil mit allen Händen vorhanden; erst deletePlayer() entfernt es',
  S14: 'Migration 0.2.0 → aktuelles Speicherformat (0.4.0: Format 3): ein mit dem Code von 0.2.0 angelegter SQLite-Speicher wird mit Sicherung davor migriert; Rohdaten (Anzahl, Hashes) unverändert, lifetime-Zähler gleich, Profile haben die Relevanz-Sicht',
};
const only03 = process.argv.includes('--nur-03');
const R3 = {};
const DAY = 86400000;
const PAUSES = [1, 5, 30, 90, 365];
const SEEDS = 20;
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const sim = (seed, spec, hands, o = {}) => run(seed, table(spec, {}), hands, o);
// wahre VPIP der Typen am Tisch (lange Referenzläufe, nur Messung)
const truth = {};
for (const t of ['nit', 'fish']) truth[t] = rateOf(sim(`S7truth-${t}`, { id: 'x', type: t }, 20000), 'vpip');
const t0 = Date.UTC(2026, 0, 1);
const vpipViews = (hands) => { const v = viewProfile(profileOf(hands)).stats.vpip; return { rel: v.relevance.rate, life: v.rate, recent: v.recent.rate }; };
{
  // S7a/S7b: Speicherebene mit Neustart
  const a = [], b = [];
  for (const days of PAUSES) {
    const dir = mkdtempSync(join(tmpdir(), 'pai-s7-'));
    const file = join(dir, 'm.db');
    const h1 = sim(`S7n-0-${days}-a`, { id: 'x', type: 'nit' }, 600, { startTs: t0 });
    const back = h1[h1.length - 1].ts + days * DAY;
    const h2 = sim(`S7n-0-${days}-b`, { id: 'x', type: 'fish' }, 300, { startTs: back });
    let m = await OpponentMemory.open(new SqliteBackend(file));
    await m.ingest(h1);
    const life1All = structuredClone((await m.rawProfile(KEY)).stats);
    const life1 = life1All.vpip.slice();
    await m.close();
    m = await OpponentMemory.open(new SqliteBackend(file)); // Neustart
    const atReturn = await m.profile(KEY, { now: back });
    const w = atReturn.stats.vpip.relevance.priorWeightOld;
    // Erwartung direkt aus der dokumentierten Formel d = 0,2 + 0,8 · 0,5^(Tage/30), nicht aus der geprüften Funktion (A-8)
    const gapDays = (back - h1[h1.length - 1].ts) / DAY;
    b.push({ days, priorWeightOld: w, expected: 0.2 + 0.8 * Math.pow(0.5, gapDays / 30), lifetimeUnchanged: canonical(atReturn.stats.vpip.x) === canonical(life1[0]) && atReturn.stats.vpip.n === life1[1] });
    await m.ingest(h2);
    const p = await m.rawProfile(KEY);
    const ids = new Set((await m.handsOf(KEY)).map((h) => h.id));
    const life2 = rateOf(h2, 'vpip');
    const sumX = life1[0] + h2.reduce((acc, h) => { const o = [...extractHand(h).values()].find((y) => y.key === KEY); return acc + (o && o.stats.vpip ? o.stats.vpip[0] : 0); }, 0);
    // lifetime = Summe beider Phasen für ALLE Kennzahlen (A-8), Phase 2 unabhängig aus den erzeugten Händen gezählt
    const sum2 = {};
    for (const h of h2) { const o = [...extractHand(h).values()].find((y) => y.key === KEY); if (!o) continue; for (const [k, v] of Object.entries(o.stats)) { const t = sum2[k] || (sum2[k] = [0, 0]); t[0] += v[0]; t[1] += v[1]; } }
    const keysAll = new Set([...Object.keys(life1All), ...Object.keys(sum2)]);
    const before = canonical(p);
    await m.rebuild();
    const after = canonical(await m.rawProfile(KEY));
    const ep = p.epochs.find((e) => Math.abs(e.gapDays - days) <= 0.01);
    // genau ein Profil für Spieler x (über alle Namensräume; A-8: der frühere Filter auf den vollen Schlüssel war inhaltsleer)
    const profiles = (await m.players()).filter((x) => x.key.slice(x.key.indexOf('/') + 1) === 'x').length;
    const allSum = [...keysAll].every((k) => { const e = [(life1All[k]?.[0] ?? 0) + (sum2[k]?.[0] ?? 0), (life1All[k]?.[1] ?? 0) + (sum2[k]?.[1] ?? 0)]; return canonical(p.stats[k] ?? [0, 0]) === canonical(e); });
    a.push({ days, profiles, hands: p.hands, firstSeenOk: p.firstSeen === h1[0].ts, phase1Retrievable: h1.every((h) => ids.has(h.id)), lifetimeSum: p.stats.vpip[0] === sumX && allSum, lifetimeSumAllStats: allSum, rebuildIdentical: before === after, sessions: p.sessions, epoch: ep || null, newVpip: +life2.toFixed(3) });
    await m.close();
    rmSync(dir, { recursive: true, force: true });
  }
  R3.S7a = { runs: a, passed: a.every((x) => x.profiles === 1 && x.hands === 900 && x.firstSeenOk && x.phase1Retrievable && x.lifetimeSum && x.rebuildIdentical && x.sessions >= 2 && x.epoch) };
  R3.S7b = { runs: b, passed: b.every((x) => Math.abs(x.priorWeightOld - x.expected) <= 1e-9 && x.priorWeightOld >= 0.2 && x.lifetimeUnchanged) && b.every((x, i) => i === 0 || x.priorWeightOld < b[i - 1].priorWeightOld) };
}
{
  // S7c/S7d: Schätzgüte über 20 Seeds je Pause
  const c = [], d = [];
  for (const days of PAUSES) {
    const same = { rel: [], newOnly: [], life: [], recent: [] }, chg = { rel: [], life: [], newOnly: [], recent: [], rel50: [], life50: [] };
    for (let s = 1; s <= SEEDS; s++) {
      const h1 = sim(`S7n-${s}-${days}-a`, { id: 'x', type: 'nit' }, 600, { startTs: t0 });
      const back = h1[h1.length - 1].ts + days * DAY;
      const hs = sim(`S7n-${s}-${days}-same`, { id: 'x', type: 'nit' }, 50, { startTs: back });
      const vs = vpipViews([...h1, ...hs]);
      same.rel.push(Math.abs(vs.rel - truth.nit)); same.life.push(Math.abs(vs.life - truth.nit)); same.recent.push(Math.abs(vs.recent - truth.nit));
      same.newOnly.push(Math.abs(rateOf(hs, 'vpip') - truth.nit));
      const hc = sim(`S7n-${s}-${days}-chg`, { id: 'x', type: 'fish' }, 300, { startTs: back });
      const vc = vpipViews([...h1, ...hc]), vc50 = vpipViews([...h1, ...hc.slice(0, 50)]);
      chg.rel.push(Math.abs(vc.rel - truth.fish)); chg.life.push(Math.abs(vc.life - truth.fish)); chg.recent.push(Math.abs(vc.recent - truth.fish));
      chg.newOnly.push(Math.abs(rateOf(hc, 'vpip') - truth.fish));
      chg.rel50.push(Math.abs(vc50.rel - truth.fish)); chg.life50.push(Math.abs(vc50.life - truth.fish));
    }
    const m3 = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, +mean(v).toFixed(4)]));
    c.push({ days, mae: m3(same) }); d.push({ days, mae: m3(chg) });
  }
  R3.S7c = { truthVpip: { nit: +truth.nit.toFixed(4), fish: +truth.fish.toFixed(4) }, byPause: c, passed: c.every((x) => x.mae.rel < x.mae.newOnly) };
  R3.S7d = { byPause: d, passed: d.every((x) => x.mae.rel < x.mae.life) };
}
{
  // S8: gezielte Muster
  const trap = { limpStrong: { prob: 0.85, classes: ['AA', 'KK', 'QQ', 'AKs'] } };
  const hs = run('S8', table({ id: 'x', type: 'fish', params: trap }), 6000, { muckLoser: true });
  const tr = trackPlayer(hs, KEY);
  const L = tr.states.limpPremium;
  const conc = tr.conclusions();
  const line = preflopLine([{ st: 0, seat: 3, type: 'call', amount: 100, to: 100 }], 3, new Map([[3, 'UTG']]));
  const r = preflopRange(line, { rfi: { UTG: 0.06 }, openLimp: 0.3, threeBet: 0.02, callOpen: 0.3, foldTo3Bet: 0.5 }, conc);
  const wAA = Math.min(...combosOfClass('AA').map(([x, y]) => r.w[comboIndex(x, y)]));
  const hypIdx = L.hypothesisAt === null ? null : hs.findIndex((h) => h.ts >= L.hypothesisAt);
  const concIdx = L.concludedAt === null ? null : hs.findIndex((h) => h.ts >= L.concludedAt);
  R3.S8a = { status: L.status, hypothesisAtHand: hypIdx, concludedAtHand: concIdx, formation: L.formation, confirmation: L.confirmation, nullBoundary: +L.nullShifted.toFixed(4), classWeights: conc.limpPremium ? conc.limpPremium.classWeights : null, rangeWeightAA: wAA,
    passed: hypIdx !== null && hypIdx < 3000 && L.status === 'belastbar' && concIdx !== null && wAA >= 0.5 };
  const rep = tr.report().find((x) => x.id === 'limpPremium');
  const sum = rep.confirmedShowdowns.premium + rep.confirmedShowdowns.nonPremium + rep.unknownCards;
  R3.S8d = { report: rep, consistency: { opportunities: rep.observations.opportunities, knownPremium: rep.confirmedShowdowns.premium, knownNonPremium: rep.confirmedShowdowns.nonPremium, unknown: rep.unknownCards },
    passed: ['observations', 'confirmedShowdowns', 'unknownCards', 'hypothesis', 'conclusion'].every((k) => k in rep) && sum === rep.observations.opportunities && rep.unknownCards > 0 };
  let hits = 0; const det = [];
  for (let i = 0; i < SEEDS; i++) {
    const t = trackPlayer(run(`S8b-${i}`, table({ id: 'x', type: 'fish', params: trap }), 6000, { muckLoser: true }), KEY).states.limpPremium;
    if (t.status === 'belastbar' || t.status === 'verändert') hits++;
    det.push(t.status);
  }
  R3.S8b = { detected: hits, of: SEEDS, statuses: det, passed: hits >= 16 };
  const C = ['lag', 'calling', 'nit', 'maniac', 'tag'];
  const tableC = (target) => [target, ...C.map((type, i) => ({ id: `c${i}`, type }))];
  const nulls = [['tag', {}], ['nit', {}], ['lag', {}], ['fish', {}], ['calling', {}], ['maniac', {}],
    ['fish', { limpStrong: { prob: 0.15, classes: [...PREMIUM] } }], ['calling', { limpStrong: { prob: 0.15, classes: [...PREMIUM] } }]];
  const fp = [], flat = [];
  for (const [type, params] of nulls) {
    let f = 0, fl = 0;
    for (let i = 0; i < SEEDS; i++) {
      const players = tableC({ id: 'x', type, params });
      const t = trackPlayer(run(`S8c-${type}-${params.limpStrong ? 'g' : 'n'}-${i}`, players, 6000, { muckLoser: true }), KEY);
      if (['belastbar', 'verändert'].includes(t.states.limpPremium.status)) f++;
      if (['belastbar', 'verändert'].includes(t.states.flatPremium.status)) fl++;
    }
    fp.push({ type: params.limpStrong ? `${type} (15 % Premium-Limps)` : type, falseConclusions: f, of: SEEDS });
    flat.push({ type: params.limpStrong ? `${type} (15 %)` : type, flatPremiumConclusions: fl, of: SEEDS });
  }
  const tot = fp.reduce((a, x) => a + x.falseConclusions, 0);
  R3.S8c = { byType: fp, total: tot, of: nulls.length * SEEDS, flatPremiumDescriptive: flat, passed: tot <= 8 && fp.every((x) => x.falseConclusions <= 2) };
  const weak = [];
  for (const prob of [0.5, 0.3]) {
    let k = 0;
    for (let i = 0; i < SEEDS; i++) { const t = trackPlayer(run(`S8e-${prob}-${i}`, table({ id: 'x', type: 'fish', params: { limpStrong: { prob, classes: ['AA', 'KK', 'QQ', 'AKs'] } } }), 6000, { muckLoser: true }), KEY).states.limpPremium; if (['belastbar', 'verändert'].includes(t.status)) k++; }
    weak.push({ prob, detected: k, of: SEEDS });
  }
  R3.S8e = { descriptive: true, weakTraps: weak, passed: null };
}
{
  // S10 Identität
  const players = [{ id: 'a', name: 'Max', type: 'tag' }, { id: 'b', name: 'Max', type: 'fish' }, { id: 'c', name: 'Erik', type: 'nit' }, ...['o1', 'o2', 'o3'].map((id) => ({ id, type: 'tag' }))];
  const h1 = generate({ seed: 'S10a', players, hands: 200, fixedTable: players.map((p) => p.id) }).hands.map(publicView);
  const players2 = players.map((p) => (p.id === 'c' ? { ...p, name: 'Erik2' } : p));
  const h2 = generate({ seed: 'S10b', players: players2, hands: 200, fixedTable: players.map((p) => p.id), startTs: h1[h1.length - 1].ts + 5 * DAY }).hands.map(publicView);
  const h3 = generate({ seed: 'S10c', players, hands: 100, fixedTable: players.map((p) => p.id), ns: 'trainer', startTs: h2[h2.length - 1].ts + DAY }).hands.map(publicView);
  const m = await OpponentMemory.open(new MemoryBackend());
  await m.ingest([...h1, ...h2, ...h3]);
  const pa = await m.rawProfile('sim/a'), pb = await m.rawProfile('sim/b'), pc = await m.rawProfile('sim/c'), ta = await m.rawProfile('trainer/a');
  R3.S10 = { sameName: { a: pa.hands, b: pb.hands }, renamed: { hands: pc.hands, names: pc.names }, otherNamespace: { trainerA: ta.hands, simA: pa.hands },
    passed: pa.hands === 400 && pb.hands === 400 && pc.hands === 400 && Object.keys(pc.names).sort().join(',') === 'Erik,Erik2' && ta.hands === 100 && pa.hands === 400 };
}
{
  // S11 Neustart: Profil und gezielte Muster identisch
  const dir = mkdtempSync(join(tmpdir(), 'pai-s11-'));
  const file = join(dir, 'm.db');
  const hs = run('S8', table({ id: 'x', type: 'fish', params: { limpStrong: { prob: 0.85, classes: ['AA', 'KK', 'QQ', 'AKs'] } } }), 6000, { muckLoser: true });
  let m = await OpponentMemory.open(new SqliteBackend(file));
  await m.ingest(hs);
  const t1 = canonical(await targetedFor(m, KEY)), p1 = canonical(await m.rawProfile(KEY));
  await m.close();
  m = await OpponentMemory.open(new SqliteBackend(file));
  const t2 = canonical(await targetedFor(m, KEY)), p2 = canonical(await m.rawProfile(KEY));
  const st = (await targetedFor(m, KEY)).report.find((x) => x.id === 'limpPremium').status;
  await m.close();
  rmSync(dir, { recursive: true, force: true });
  R3.S11 = { targetedIdentical: t1 === t2, profileIdentical: p1 === p2, limpPremiumStatus: st, passed: t1 === t2 && p1 === p2 };
}
{
  // S12 Mehrfache Pausen
  const relE = [], lastE = [], allSeeds = [];
  let checks = null;
  for (let s = 1; s <= SEEDS; s++) {
    let hs = sim(`S12-${s}-0`, { id: 'x', type: 'nit' }, 600, { startTs: t0 });
    let last = null;
    for (let k = 1; k <= 4; k++) { last = sim(`S12-${s}-${k}`, { id: 'x', type: 'nit' }, 150, { startTs: hs[hs.length - 1].ts + 90 * DAY }); hs = [...hs, ...last]; }
    const p = profileOf(hs);
    const v = viewProfile(p).stats.vpip;
    relE.push(Math.abs(v.relevance.rate - truth.nit)); lastE.push(Math.abs(rateOf(last, 'vpip') - truth.nit));
    // Prüfung für jeden Seed (A-8: vorher nur Seed 1)
    const c = { hands: p.hands, lifetimeN: p.stats.vpip[1], sumN: hs.reduce((a, h) => { const o = [...extractHand(h).values()].find((y) => y.key === KEY); return a + (o && o.stats.vpip ? o.stats.vpip[1] : 0); }, 0), epochs: p.epochs.filter((e) => e.gapDays >= 89).length, mergedWeights: p.epochs.filter((e) => e.gapDays >= 89).map((e) => e.mergedWeight) };
    if (s === 1) checks = c;
    allSeeds.push(c.lifetimeN === c.sumN && c.epochs === 4);
  }
  R3.S12 = { ...checks, seedsOk: allSeeds.filter(Boolean).length, of: SEEDS, maeRelevance: +mean(relE).toFixed(4), maeLastPhaseOnly: +mean(lastE).toFixed(4), passed: allSeeds.every(Boolean) && mean(relE) < mean(lastE) };
}
{
  // S13 Keine Löschung durch Pause oder Pflege
  const h1 = sim('S13a', { id: 'x', type: 'nit' }, 300, { startTs: t0 });
  const h2 = sim('S13b', { id: 'x', type: 'nit' }, 100, { startTs: h1[h1.length - 1].ts + 365 * DAY });
  const m = await OpponentMemory.open(new MemoryBackend());
  await m.ingest(h1); await m.ingest(h2);
  const ver = await m.verify(); await m.rebuild();
  const backup = await m.exportBackup();
  const m2 = await OpponentMemory.open(new MemoryBackend());
  await m2.importBackup(backup);
  const present = (await m2.rawProfile(KEY))?.hands;
  await m2.deletePlayer(KEY);
  const gone = await m2.rawProfile(KEY);
  R3.S13 = { verifyOk: ver.ok, handsAfterRestore: present, deletedOnlyByRequest: gone === null || gone === undefined, passed: ver.ok && present === 400 && (gone === null || gone === undefined) };
}
{
  // S14 Migration 0.2.0 → 0.3.0 (Code von 0.2.0 aus einem Arbeitsbaum des Referenzzweigs)
  const root = process.env.PAI_020_ROOT || '/home/claude/pai-0.2.0';
  let res;
  try {
    const old = await import(join(root, 'src/memory/memory.js'));
    const oldSql = await import(join(root, 'src/memory/backends/sqlite.js'));
    const dir = mkdtempSync(join(tmpdir(), 'pai-s14-'));
    const file = join(dir, 'm.db');
    const hs = sim('S14', { id: 'x', type: 'nit' }, 600, { startTs: t0 });
    const mo = await old.OpponentMemory.open(new oldSql.SqliteBackend(file));
    await mo.ingest(hs);
    const oldRaw = (await mo.rawProfile(KEY)).stats;
    // Rohdaten-Hashes vor der Migration (A-5: das Kriterium verlangt Anzahl UND Hashes unverändert)
    const oldIds = await mo.b.allHandIds();
    const oldHashList = []; for (const id of oldIds) oldHashList.push([id, (await mo.b.getHand(id)).hash]);
    const oldHashes = oldIds.length;
    await mo.close();
    let backup = null;
    const m = await OpponentMemory.open(new SqliteBackend(file), { onBeforeMigration: (b) => { backup = b; } });
    const p = await m.rawProfile(KEY);
    const sv = await m.b.getMeta('storeVersion');
    const v = await m.verify();
    // Vergleich über die Kennzahlen von 0.2.0 (0.3.0 ergänzt raiseVsBet; L-42: Prüfcode nach dem ersten Lauf präzisiert)
    const same = Object.keys(oldRaw).every((k) => canonical(oldRaw[k]) === canonical(p.stats[k]));
    const added = Object.keys(p.stats).filter((k) => !(k in oldRaw));
    const newIds = await m.b.allHandIds();
    const newHashList = []; for (const id of newIds) newHashList.push([id, (await m.b.getHand(id)).hash]);
    const hashesEqual = canonical(oldHashList) === canonical(newHashList);
    res = { storeVersion: sv, backupHands: backup ? backup.payload.hands.length : 0, rawHands: newIds.length, oldRawHands: oldHashes, hashesEqual, lifetimeEqual: same, newStatKeys: added, hasRelevance: !!(p.rel && p.rel.vpip), verifyOk: v.ok };
    await m.close();
    rmSync(dir, { recursive: true, force: true });
    res.passed = res.storeVersion === SCHEMA.store && res.backupHands === res.oldRawHands && res.rawHands === res.oldRawHands && res.hashesEqual && res.lifetimeEqual && res.hasRelevance && res.verifyOk;
  } catch (e) { res = { error: e.message, passed: false }; }
  R3.S14 = res;
}
const passedOf = (o) => Object.values(o).filter((x) => x.passed === true).length;
const rated = (o) => Object.values(o).filter((x) => x.passed !== null).length;
const out = { date: new Date().toISOString(), version: (await import('../src/core/version.js')).VERSION,
  definition020: { criteria: CRITERIA, results: R, passed: passedOf(R), total: Object.keys(R).length },
  definition030: { criteria: CRITERIA_03, results: R3, passed: passedOf(R3), total: rated(R3), descriptive: Object.keys(R3).filter((k) => R3[k].passed === null) } };
writeFileSync(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'tests/results/memory-scenarios.json', JSON.stringify(out, null, 1));
for (const [k, v] of Object.entries(R)) console.log(`${v.passed ? 'BESTANDEN' : 'FEHLER   '} [0.2.0] ${k}: ${CRITERIA[k]}`);
for (const [k, v] of Object.entries(R3)) console.log(`${v.passed === null ? 'BESCHREIB' : v.passed ? 'BESTANDEN' : 'FEHLER   '} [0.3.0] ${k}: ${CRITERIA_03[k]}\n          ${JSON.stringify({ ...v, passed: undefined }).slice(0, 600)}`);
console.log(`0.2.0-Definitionen: ${out.definition020.passed}/${out.definition020.total}; 0.3.0-Definitionen: ${out.definition030.passed}/${out.definition030.total} (+ beschreibend: ${out.definition030.descriptive.join(', ')})`);
