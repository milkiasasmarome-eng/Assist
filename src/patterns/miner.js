// Automatische Mustersuche ohne vorprogrammierte Regeln: prüft für jede Entscheidungssituation
// (Straße × offener Einsatz) alle Kontextmerkmale und Merkmalspaare darauf, ob eine Aktion im Kontext
// häufiger/seltener ist als außerhalb (exakter Fisher-Test), und für aufgedeckte Hände, ob eine
// Preflop-Linie mit einer Stärkeklasse zusammenhängt. Mehrfachtests: Benjamini-Hochberg.
// Ergebnis sind statistische Korrelationen, keine Kausalnachweise.

import { extractHand } from '../memory/extract.js';
import { lnGamma, benjaminiHochberg } from '../math/statistics.js';
import { classPercentile } from '../math/ranges.js';

export const MINER_DEFAULTS = { minSupport: 20, minDiff: 0.1, fdr: 0.05, pairs: true };
const FEATURES = ['pos', 'stack', 'nOppB', 'isPFA', 'ip', 'tex', 'suit', 'limpersB'];
const ACTIONS = ['fold', 'check', 'call', 'bet', 'raise'];

/** Stärkeklasse einer Startklasse über den Equity-Rang gegen eine zufällige Hand. */
export function strengthBucket(cls) {
  const q = classPercentile(cls);
  return q <= 0.03 ? 'premium' : q <= 0.1 ? 'strong' : q <= 0.3 ? 'medium' : 'weak';
}

/**
 * Entscheidungssituation = Straße × offener Einsatz × erlaubte Aktionen (Checken, Raisen möglich?). Die Situation legt die
 * erlaubten Aktionen fest; Kontexte werden nur INNERHALB einer Situation verglichen, sonst entstehen
 * Scheinmuster (z. B. "der BB checkt nach Limps, der SB nie" – der SB kann gar nicht checken).
 */
export const situationOf = (e) => `${e.st}:${e.facing}:${e.canCheck ? 'x' : 'c'}${e.canRaise ? 'r' : ''}`;

/** Ereignisse (Entscheidungen) und aufgedeckte Hände eines Spielers. */
export function playerEvents(hands, key) {
  const events = [], shown = [];
  for (const h of hands) {
    const o = [...extractHand(h).values()].find((x) => x.key === key);
    if (!o) continue;
    const preLine = o.line.split('/')[0];
    for (const e of o.events) {
      events.push({ ...e, ts: h.ts, hand: h.id, sit: situationOf(e),
        nOppB: e.nOpp >= 3 ? '3+' : String(e.nOpp), limpersB: e.st === 0 ? (e.limpers >= 2 ? '2+' : String(e.limpers)) : undefined,
        isPFA: e.st > 0 ? String(e.isPFA) : undefined, ip: e.st > 0 ? String(e.ip) : undefined });
    }
    shown.push({ ts: h.ts, hand: h.id, preLine, cls: o.shown ? o.shown.cls : null });
  }
  return { events, hands: shown };
}

/** Exakter Fisher-Test (zweiseitig) für die Tafel [[a, b], [c, d]]. */
export function fisherExact(a, b, c, d) {
  const r1 = a + b, r2 = c + d, c1 = a + c, n = r1 + r2;
  const lnC = (x, y) => lnGamma(x + 1) - lnGamma(y + 1) - lnGamma(x - y + 1);
  const lnP = (x) => lnC(r1, x) + lnC(r2, c1 - x) - lnC(n, c1);
  const lo = Math.max(0, c1 - r2), hi = Math.min(r1, c1);
  const p0 = lnP(a);
  let p = 0;
  for (let x = lo; x <= hi; x++) {
    const lp = lnP(x);
    if (lp <= p0 + 1e-7) p += Math.exp(lp);
  }
  return Math.min(1, p);
}

/**
 * Sucht Muster für einen Spieler.
 * @returns {{tests:number, findings:object[]}}
 */
export function mine(hands, key, o = {}) {
  const cfg = { ...MINER_DEFAULTS, ...o };
  const { events, hands: hs } = playerEvents(hands, key);
  const candidates = [];
  // 1) Aktion im Kontext
  const bySit = new Map();
  for (const e of events) { const a = bySit.get(e.sit) || []; a.push(e); bySit.set(e.sit, a); }
  for (const [sit, evs] of bySit) {
    if (evs.length < 2 * cfg.minSupport) continue;
    const contexts = new Map();
    const addCtx = (label, pred) => contexts.set(label, pred);
    const values = {};
    for (const f of FEATURES) values[f] = [...new Set(evs.map((e) => e[f]).filter((v) => v !== undefined))];
    for (const f of FEATURES) for (const v of values[f]) addCtx(`${f}=${v}`, (e) => e[f] === v);
    if (cfg.pairs) {
      for (let i = 0; i < FEATURES.length; i++) for (let j = i + 1; j < FEATURES.length; j++) {
        const f = FEATURES[i], g = FEATURES[j];
        for (const v of values[f]) for (const w of values[g]) addCtx(`${f}=${v} & ${g}=${w}`, (e) => e[f] === v && e[g] === w);
      }
    }
    const totalAct = Object.fromEntries(ACTIONS.map((a) => [a, 0]));
    for (const e of evs) totalAct[e.action]++;
    for (const [label, pred] of contexts) {
      let m = 0;
      const inAct = Object.fromEntries(ACTIONS.map((a) => [a, 0]));
      for (const e of evs) if (pred(e)) { m++; inAct[e.action]++; }
      const m2 = evs.length - m;
      if (m < cfg.minSupport || m2 < cfg.minSupport) continue;
      for (const act of ACTIONS) {
        const k = inAct[act], k2 = totalAct[act] - k;
        if (k + k2 === 0) continue;
        const r = k / m, r2 = k2 / m2;
        candidates.push({ kind: 'action-in-context', spec: { sit, context: label, action: act }, k, m, rate: r, base: r2, baseN: m2,
          p: fisherExact(k, m - k, k2, m2 - k2),
          description: `In Situation ${describeSit(sit)} mit ${label}: ${act} ${pct(r)} statt ${pct(r2)} (n = ${m} gegen ${m2})` });
      }
    }
  }
  // 2) Aufgedeckte Stärke nach Preflop-Linie (nur aufgedeckte Hände ⇒ Selection Bias)
  const shown = hs.filter((x) => x.cls);
  const lines = [...new Set(shown.map((x) => x.preLine))];
  for (const L of lines) {
    const inL = shown.filter((x) => x.preLine === L), outL = shown.filter((x) => x.preLine !== L);
    if (inL.length < cfg.minSupport / 2 || outL.length < cfg.minSupport / 2) continue;
    for (const B of ['premium', 'strong', 'medium', 'weak']) {
      const k = inL.filter((x) => strengthBucket(x.cls) === B).length, k2 = outL.filter((x) => strengthBucket(x.cls) === B).length;
      const r = k / inL.length, r2 = k2 / outL.length;
      const total = hs.filter((x) => x.preLine === L).length;
      candidates.push({ kind: 'holding-given-line', spec: { line: L, bucket: B }, k, m: inL.length, rate: r, base: r2, baseN: outL.length,
        p: fisherExact(k, inL.length - k, k2, outL.length - k2), shownShare: inL.length / total,
        description: `Aufgedeckte Hände nach Preflop-Linie "${L}": ${B} ${pct(r)} statt ${pct(r2)} (aufgedeckt ${inL.length} von ${total}; Selection Bias möglich)` });
    }
  }
  // BH über ALLE durchgeführten Tests (Familie = jede Prüfung mit ausreichender Stichprobe). Die
  // Mindest-Effektgröße wird erst NACH der Korrektur angewandt – eine Vorauswahl nach beobachtetem Effekt
  // würde die Familie künstlich verkleinern und die Fehlfundrate erhöhen (siehe Lernprotokoll L-07).
  const q = benjaminiHochberg(candidates.map((c) => c.p));
  candidates.forEach((c, i) => { c.q = q[i]; });
  return { tests: candidates.length, findings: candidates.filter((c) => c.q <= cfg.fdr && Math.abs(c.rate - c.base) >= cfg.minDiff).sort((a, b) => a.q - b.q) };
}

const pct = (x) => `${(x * 100).toFixed(0)} %`;
function describeSit(sit) {
  const [st, f, x] = sit.split(':');
  return `${['Preflop', 'Flop', 'Turn', 'River'][st]}/${{ unopened: 'ungeöffnet', limped: 'nach Limp', raise: 'gegen Raise', '3bet': 'gegen 3-Bet', '4bet+': 'gegen 4-Bet+', none: 'ohne Einsatz', bet: 'gegen Bet' }[f] || f}${x.startsWith('x') ? ', Check möglich' : ''}${x.endsWith('r') ? '' : ', Raise nicht möglich'}`;
}
