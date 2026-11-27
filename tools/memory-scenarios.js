// Arbeitspaket 4 – Verhalten des Gegnergedächtnisses über die Zeit (Szenarien S1–S9).
// Kriterien sind in CRITERIA vor dem ersten Lauf festgelegt (27.11.2026) und werden nicht nachträglich geändert.
// Aufruf: node tools/memory-scenarios.js [ausgabe.json]
import { writeFileSync } from 'node:fs';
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
const out = { date: new Date().toISOString(), criteria: CRITERIA, results: R, passed: Object.values(R).filter((x) => x.passed).length, total: Object.keys(R).length };
writeFileSync(process.argv[2] || 'tests/results/memory-scenarios.json', JSON.stringify(out, null, 1));
for (const [k, v] of Object.entries(R)) console.log(`${v.passed ? 'BESTANDEN' : 'FEHLER   '} ${k}: ${CRITERIA[k]}\n          ${JSON.stringify({ ...v, passed: undefined })}`);
console.log(`${out.passed}/${out.total} bestanden`);
