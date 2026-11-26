// Modul E – Limp-Referenzszenario (Master-Prompt Abschnitt 11), Selection Bias, Holdout, Mustersuche.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scriptHand } from '../helpers.js';
import { Rng } from '../../src/core/rng.js';
import { combosOfClass, cardsStr, deckWithout, cardStr } from '../../src/core/cards.js';
import { OpponentMemory } from '../../src/memory/memory.js';
import { SqliteBackend } from '../../src/memory/backends/sqlite.js';
import { MemoryBackend } from '../../src/memory/backends/memory.js';
import { createHypothesis, evaluateHypothesis } from '../../src/patterns/hypotheses.js';
import { outcomeSequences, detectChanges } from '../../src/patterns/change.js';
import { mine } from '../../src/patterns/miner.js';
import { baseLimpRange, adaptiveLimpRange, evaluateVsLimp } from '../../src/strategy/vslimp.js';
import { equity } from '../../src/math/equity.js';

const STRONG = ['AA', 'KK', 'QQ', 'AKs'];
const DAY = 86400000;
const T0 = Date.UTC(2026, 10, 2, 18, 0);
const PLAYERS = ['b0', 'b1', 'bbx', 'ref', 'b4', 'b5']; // Button 0, SB 1, BB 2, UTG 3 = Referenzgegner

/**
 * Eine Testhand: ref (UTG) hält eine starke Hand und limpt oder raist; der BB spielt mit, Check bis zum River.
 * showdown=false: der BB setzt am Flop, ref foldet (Karten bleiben verdeckt).
 */
function refHand(i, { limp, ts, showdown = true, rng }) {
  const cls = STRONG[i % STRONG.length];
  const combos = combosOfClass(cls);
  const ref = combos[i % combos.length];
  const rest = rng.shuffle(deckWithout(ref));
  const bb = [rest[0], rest[1]], board = rest.slice(2, 7);
  const pre = limp ? [['call'], ['fold'], ['fold'], ['fold'], ['fold'], ['check']] : [['raise', 300], ['fold'], ['fold'], ['fold'], ['fold'], ['call']];
  const post = showdown
    ? [['next'], ['check'], ['check'], ['next'], ['check'], ['check'], ['next'], ['check'], ['check']]
    : [['next'], ['bet', 150], ['fold']];
  return scriptHand({ ns: 'sim', id: `ref-${ts}`, ts, players: PLAYERS, script: [...pre, ...post], board: board.map(cardStr), cards: { 3: cardsStr(ref), 2: cardsStr(bb) } });
}

function schedule(n, k, seed) {
  const s = [...Array(n)].map((_, i) => i < k);
  return new Rng(seed).shuffle(s);
}

test('E1: Limp-Referenzszenario – Schritte 1 bis 8', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pai-e1-'));
  const file = join(dir, 'e1.sqlite');
  const rng = new Rng('E1');
  try {
    // 100 vollständig bekannte Fälle: 85 Limps mit starker Hand
    const sched = schedule(100, 85, 1);
    const batch1 = sched.map((limp, i) => refHand(i, { limp, ts: T0 + i * 60000, rng }));
    let m = await OpponentMemory.open(new SqliteBackend(file));
    const ing = await m.ingest(batch1);
    assert.equal(ing.added, 100);

    // 1. Aktionen korrekt dokumentiert
    let v = await m.profile('sim/ref');
    assert.deepEqual([v.stats.openLimp.x, v.stats.openLimp.n], [85, 100]);
    assert.deepEqual([v.stats.rfi.x, v.stats.rfi.n], [15, 100]);
    assert.deepEqual([v.stats.vpip.x, v.stats.vpip.n], [100, 100]);
    assert.equal(v.lines.find((l) => l.line === 'c/x/x/x').count, 85);
    assert.equal(v.lines.find((l) => l.line === 'r/x/x/x').count, 15);
    assert.equal(v.shownCount, 100);

    // 2. Eindeutig identifiziert
    const keys = (await m.players()).map((p) => p.key);
    assert.equal(keys.filter((k) => k === 'sim/ref').length, 1);
    assert.equal(v.hands, 100);

    // 3. Beobachtete Häufigkeit P(Limp | starke Hand) mathematisch korrekt
    const createdAt = batch1.at(-1).ts;
    let hyp = createHypothesis({ id: 'ref-limp-strong', player: 'sim/ref', kind: 'line-given-holding', spec: { classes: STRONG, line: 'limp' },
      description: 'Limpt mit AA, KK, QQ, AKs', createdAt, base: 0.05, direction: 'greater' });
    hyp = evaluateHypothesis(hyp, await m.handsOf('sim/ref'), { now: createdAt });
    assert.equal(hyp.formation.k, 85);
    assert.equal(hyp.formation.n, 100);
    assert.equal(hyp.formation.rate, 0.85);
    assert.ok(hyp.formation.ci95.lo > 0.76 && hyp.formation.ci95.hi < 0.91);
    assert.match(hyp.status, /^offen \(0\/30\)$/); // noch keine Daten nach der Entstehung
    await m.b.putHypotheses([hyp]);

    // 4. Dauerhaft gespeichert (Neustart)
    await m.close();
    m = await OpponentMemory.open(new SqliteBackend(file));
    v = await m.profile('sim/ref');
    assert.deepEqual([v.stats.openLimp.x, v.stats.openLimp.n], [85, 100]);
    assert.equal((await m.b.hypothesesOf('sim/ref'))[0].formation.k, 85);

    // 5. Nach fünf Tagen erneut identifiziert
    const sched2 = schedule(40, 34, 2);
    const t5 = T0 + 5 * DAY;
    const batch2 = sched2.map((limp, i) => refHand(100 + i, { limp, ts: t5 + i * 60000, rng }));
    await m.ingest(batch2);
    v = await m.profile('sim/ref');
    assert.equal(v.hands, 140);
    assert.equal(v.firstSeen, batch1[0].ts);
    assert.equal(v.sessions, 2);
    assert.deepEqual([v.stats.openLimp.session.rate, v.stats.openLimp.session.n], [34 / 40, 40]);

    // 6. Neue Beobachtungen werden mit dem gespeicherten Muster verglichen (nur Daten nach der Entstehung)
    hyp = evaluateHypothesis((await m.b.hypothesesOf('sim/ref'))[0], await m.handsOf('sim/ref'), { now: t5 + DAY });
    assert.deepEqual([hyp.formation.k, hyp.formation.n], [85, 100]);
    assert.deepEqual([hyp.holdout.k, hyp.holdout.n], [34, 40]);
    assert.equal(hyp.status, 'gestützt');
    assert.equal(hyp.decision.n, 30); // genau einmal entschieden, auf dem vorab festgelegten Umfang
    assert.ok(hyp.decision.pSupport < 0.025);
    await m.b.putHypotheses([hyp]);

    // 7. Korrektur bei widersprechenden Beobachtungen: ab Tag 10 raist der Gegner jede starke Hand
    const t10 = T0 + 10 * DAY;
    const batch3 = [...Array(80)].map((_, i) => refHand(140 + i, { limp: false, ts: t10 + i * 60000, rng }));
    await m.ingest(batch3);
    hyp = evaluateHypothesis((await m.b.hypothesesOf('sim/ref'))[0], await m.handsOf('sim/ref'), { now: t10 + DAY });
    assert.deepEqual([hyp.holdout.k, hyp.holdout.n], [34, 120]);
    assert.equal(hyp.status, 'verändert');
    assert.equal(hyp.history.length, 3);
    v = await m.profile('sim/ref');
    assert.deepEqual([v.stats.openLimp.x, v.stats.openLimp.n], [119, 220]); // Ursprungsbeobachtungen bleiben erhalten
    assert.ok(v.stats.openLimp.recent.rate < v.stats.openLimp.rate); // zeitgewichtete Sicht folgt dem Wechsel
    assert.equal(v.stats.openLimp.session.rate, 0);
    const ch = detectChanges(outcomeSequences(await m.handsOf('sim/ref'), 'sim/ref', ['openLimp']));
    assert.equal(ch[0].changed, true);
    assert.ok(Math.abs(ch[0].changeAt.index - 140) <= 3, `Bruchpunkt bei ${ch[0].changeAt.index}`);
    await m.close();

    // 8. Das Muster fließt in die Bewertung synthetischer Entscheidungen ein (Basismodell vs. adaptiv)
    const evidence = { classes: STRONG, k: 85, n: 100 };
    const base = baseLimpRange(0.1, 0.25);
    const adapt = adaptiveLimpRange(0.1, 0.25, evidence).range;
    assert.equal(base.count(), Range_count(base));
    const ad = adaptiveLimpRange(0.1, 0.25, evidence);
    assert.ok(ad.pLimp.mean > 0.8 && ad.pLimp.lo > 0.7);
    // Equity von 55 sinkt gegen die adaptive Range (Overpairs enthalten), auf mehreren Boardstrukturen
    for (const board of ['', 'Kc7d2h', 'Jh9h8c', '5c8dQs']) {
      const eB = equity({ players: ['5h5d', base], board, seed: 3, precision: 0.003 }).equity[0];
      const eA = equity({ players: ['5h5d', adapt], board, seed: 3, precision: 0.003 }).equity[0];
      if (board === '5c8dQs') assert.ok(eA < eB + 0.02); // Set: beide hoch
      else assert.ok(eA < eB, `Board ${board || 'preflop'}: ${eA} ≥ ${eB}`);
    }
    // Entscheidungen: Set-Mining wird gegen Premium-Limps wertvoller, Iso-Raise schlechter – abhängig vom Stack
    const r100B = evaluateVsLimp({ hero: '5h5d', range: base, effBB: 100, seed: 1 });
    const r100A = evaluateVsLimp({ hero: '5h5d', range: adapt, effBB: 100, seed: 1 });
    const ev = (r, a) => r.options.find((x) => x.action === a).ev;
    assert.ok(ev(r100A, 'call') > ev(r100B, 'call'));
    assert.ok(ev(r100A, 'iso-raise') < ev(r100B, 'iso-raise'));
    const r20A = evaluateVsLimp({ hero: '5h5d', range: adapt, effBB: 20, seed: 1 });
    assert.ok(ev(r20A, 'call') < ev(r100A, 'call')); // weniger Implied Odds bei kleinem Stack
    assert.equal(r100A.method, 'model');
    assert.ok(r100A.assumptions.length >= 3);
    assert.ok(Math.abs(r100A.potOdds.breakEven - 1 / 3.5) < 1e-12);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

function Range_count(r) { let s = 0; for (let i = 0; i < 1326; i++) s += r.w[i]; return s; }

test('E2: Selection Bias – 20 von 100 Limps aufgedeckt, 80 bleiben unbekannt', async () => {
  const rng = new Rng('E2');
  const shownIdx = new Set(new Rng(5).shuffle([...Array(100).keys()]).slice(0, 20));
  const hands = [...Array(100)].map((_, i) => refHand(i, { limp: true, ts: T0 + i * 60000, showdown: shownIdx.has(i), rng }));
  const m = await OpponentMemory.open(new MemoryBackend());
  await m.ingest(hands);
  const v = await m.profile('sim/ref');
  assert.deepEqual([v.stats.openLimp.x, v.stats.openLimp.n], [100, 100]);
  assert.equal(v.shownCount, 20);
  let hyp = createHypothesis({ player: 'sim/ref', kind: 'holding-given-line', spec: { line: 'limp', classes: STRONG }, description: 'Limp ⇒ starke Hand', createdAt: T0 + 1000 * 60000, base: 0.03 });
  hyp = evaluateHypothesis(hyp, await m.handsOf('sim/ref'));
  assert.equal(hyp.relevant, 100);
  assert.equal(hyp.unknown, 80);
  assert.equal(hyp.formation.n, 20);
  assert.equal(hyp.formation.k, 20);
  assert.equal(hyp.knownShare, 0.2);
  assert.match(hyp.selectionBias, /Nur 20 von 100 .* übrigen 80 Fälle sind nicht belegt/);
});

test('E5: Hypothesen werden nur mit Daten nach ihrer Entstehung bestätigt', async () => {
  const rng = new Rng('E5');
  const hands = [...Array(60)].map((_, i) => refHand(i, { limp: true, ts: T0 + i * 60000, rng }));
  const m = await OpponentMemory.open(new MemoryBackend());
  await m.ingest(hands);
  const mk = (createdAt) => evaluateHypothesis(createHypothesis({ player: 'sim/ref', kind: 'line-given-holding', spec: { classes: STRONG, line: 'limp' }, description: '', createdAt, base: 0.05 }), hands);
  const atEnd = mk(hands.at(-1).ts);
  assert.equal(atEnd.holdout.n, 0);
  assert.match(atEnd.status, /^offen/);
  const mid = mk(hands[29].ts);
  assert.deepEqual([mid.formation.n, mid.holdout.n], [30, 30]);
  assert.equal(mid.status, 'gestützt');
});

test('Mustersuche: findet ein eingebautes Limp-Muster über aufgedeckte Hände ohne vorprogrammierte Regel', async () => {
  const rng = new Rng('mine');
  // 60 Limps mit starken Händen, 60 Raises mit … ebenfalls starken Händen wären kein Kontrast; daher
  // Kontrast: Raises mit schwachen Händen (Bluff-Raises) – der Miner soll "c ⇒ premium" finden.
  const hands = [];
  for (let i = 0; i < 120; i++) {
    const limp = i % 2 === 0;
    if (limp) hands.push(refHand(i, { limp: true, ts: T0 + i * 60000, rng }));
    else {
      const weak = [[20, 1], [24, 9], [28, 5], [16, 2]][i % 4]; // 7c2d, 8c4d, 9c3d, 6c2h (schwach)
      const rest = rng.shuffle(deckWithout(weak));
      hands.push(scriptHand({ ns: 'sim', id: `w-${i}`, ts: T0 + i * 60000, players: PLAYERS,
        script: [['raise', 300], ['fold'], ['fold'], ['fold'], ['fold'], ['call'], ['next'], ['check'], ['check'], ['next'], ['check'], ['check'], ['next'], ['check'], ['check']],
        board: rest.slice(2, 7).map(cardStr), cards: { 3: cardsStr(weak), 2: cardsStr([rest[0], rest[1]]) } }));
    }
  }
  const r = mine(hands, 'sim/ref');
  const f = r.findings.find((x) => x.kind === 'holding-given-line' && x.spec.line === 'c' && x.spec.bucket === 'premium');
  assert.ok(f, `nicht gefunden; Funde: ${r.findings.map((x) => x.description).join(' | ')}`);
  assert.ok(f.q < 0.01);
  assert.match(f.description, /Selection Bias möglich/);
});

test('Prüfbefunde K-1/M-8: Entscheidung fällt genau einmal auf dem geplanten Umfang und wird nicht neu berechnet', async () => {
  const rng = new Rng('freeze');
  const sched = schedule(120, 102, 9);
  const hands = sched.map((limp, i) => refHand(i, { limp, ts: T0 + i * 60000, rng }));
  let hyp = createHypothesis({ player: 'sim/ref', kind: 'line-given-holding', spec: { classes: STRONG, line: 'limp' }, description: '', createdAt: hands[39].ts, base: 0.05, planN: 30 });
  hyp = evaluateHypothesis(hyp, hands.slice(0, 60)); // 20 Holdout-Fälle
  assert.match(hyp.status, /^offen \(20\/30\)$/);
  assert.equal(hyp.decision, null);
  hyp = evaluateHypothesis(hyp, hands.slice(0, 80));
  const d = hyp.decision;
  assert.equal(d.n, 30);
  hyp = evaluateHypothesis(hyp, hands);
  assert.deepEqual(hyp.decision, d); // eingefroren
  assert.throws(() => createHypothesis({ player: 'x', kind: 'line-given-holding', spec: { classes: STRONG, line: 'limp' }, description: '', createdAt: 0 }), /vorab festgelegten Wert/);
});
