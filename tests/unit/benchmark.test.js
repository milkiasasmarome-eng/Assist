// Modul J – Austauschformat.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeDecisionRecord, validateDecisionRecord } from '../../src/benchmark/format.js';
import { evaluateVsLimp, baseLimpRange } from '../../src/strategy/vslimp.js';

test('J1: Entscheidungsdatensatz besteht die Formatprüfung, Manipulation und Oracle-Leck werden erkannt', async () => {
  const t0 = performance.now();
  const r = evaluateVsLimp({ hero: '5h5d', range: baseLimpRange(0.1, 0.25), effBB: 100, sims: 5000 });
  const rec = await makeDecisionRecord({
    handId: 'sim:x-1', decisionId: 'sim:x-1#4', ts: Date.UTC(2026, 10, 26),
    state: { street: 0, pot: 250, toCall: 100, board: [], actions: ['UTG call'] },
    available: { heroCards: '5h5d', shownCards: [], profiles: ['sim/ref'] },
    profiles: [{ key: 'sim/ref', hands: 140, lastSeen: 0, statsUsed: { openLimp: [119, 220] } }],
    alternatives: r.options.map((o) => ({ ...o, method: r.method })), recommendation: r.best,
    uncertainty: { robust: r.robust }, computeMs: performance.now() - t0,
    reference: { villainCards: 'AhAd' },
  });
  assert.equal(rec.format, 'pai.benchmark/1');
  assert.deepEqual(await validateDecisionRecord(rec), { ok: true, errors: [] });
  const bad = structuredClone(rec); bad.alternatives[0].ev += 1;
  assert.match((await validateDecisionRecord(bad)).errors.join(), /Prüfsumme/);
  const leak = structuredClone(rec); leak.available.oracle = { holes: {} };
  assert.match((await validateDecisionRecord(leak)).errors.join(), /Oracle/);
});

// ---- pai.benchmark/2: Trennung Entscheidungszeit / später bekannt (Arbeitspaket 9)
import { decisionTimeFrom, sealDecision, attachLaterKnown, validateRecord, toJsonl, fromJsonl } from '../../src/benchmark/session.js';
import { fromTrainerDecision } from '../../src/strategy/view.js';
import { decide } from '../../src/strategy/engine.js';
import { readFileSync } from 'node:fs';

async function sampleRecord() {
  const fx = JSON.parse(readFileSync(new URL('../fixtures/pt-events.json', import.meta.url)));
  const ev = fx.decisions.find((d) => d.event.street === 1).event;
  const view = fromTrainerDecision(ev, 'pokertrainer');
  const res = decide(view, { mode: 'base', samples: 400, seed: 1 });
  return { rec: await sealDecision({ session: 's1', hand: ev.handId, decision: ev.decisionId, ts: 1 }, decisionTimeFrom(view, res)), view };
}

test('J2-1 Versiegelter Entscheidungsteil ist gültig; später Bekanntes ändert das Siegel nicht', async () => {
  const { rec } = await sampleRecord();
  assert.deepEqual(await validateRecord(rec), { ok: true, errors: [] });
  const later = attachLaterKnown(rec, { actualAction: { type: 'check' }, finalBoard: ['Ah', 'Kd', '2c', '7s', '9h'], oracle: { holes: { 1: 'QsQd' } } });
  assert.equal((await validateRecord(later)).ok, true);
});

test('J2-2 Manipulation und zukünftige Information im Entscheidungsteil werden erkannt', async () => {
  const { rec } = await sampleRecord();
  const t1 = structuredClone(rec); t1.decisionTime.result.recommendation.label = 'Fold';
  assert.match((await validateRecord(t1)).errors.join(), /Siegel/);
  const t2 = structuredClone(rec); t2.decisionTime.oracle = { holes: {} };
  assert.match((await validateRecord(t2)).errors.join(), /Spätere Information/);
  const t3 = structuredClone(rec); t3.decisionTime.state.board = [...t3.decisionTime.state.board, 9];
  assert.match((await validateRecord(t3)).errors.join(), /Board-Länge/);
  const t4 = structuredClone(rec); t4.decisionTime.state.actions.push({ st: 3, seat: 0, type: 'bet', to: 500, amount: 500 });
  assert.match((await validateRecord(t4)).errors.join(), /Aktionen nach der Entscheidung/);
});

test('J2-3 JSON Lines: Rundreise und gemeldete Fehlzeilen', async () => {
  const { rec } = await sampleRecord();
  const text = toJsonl([rec, rec], { session: 's1' });
  const back = fromJsonl(text);
  assert.equal(back.records.length, 2);
  assert.equal(back.header.session, 's1');
  assert.equal((await validateRecord(back.records[0])).ok, true);
  const broken = fromJsonl(text + '{kaputt\n');
  assert.equal(broken.errors.length, 1);
  assert.equal(broken.errors[0].line, 4);
});
