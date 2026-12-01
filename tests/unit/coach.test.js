// Modul H – Coach-Sitzung: Anzeige, Abbruch veralteter Empfehlungen, Nachbewertung, Fehlerprofil, Latenz.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CoachSession, gradeLoss, matchOption, gradeDecision } from '../../src/coach/session.js';
import { computeDecision } from '../../src/coach/compute.js';

const fx = JSON.parse(readFileSync(new URL('../fixtures/pt-events.json', import.meta.url)));
const decs = fx.decisions.map((d) => d.event);

function mk(extra = {}) {
  const spoken = [], cancels = [], hands = [];
  const s = new CoachSession({
    compute: async (ev) => computeDecision(ev, { ns: 'pokertrainer', samples: 600 }),
    speak: (t) => spoken.push(t), cancelSpeech: () => cancels.push(1), onHand: async (h) => hands.push(h), ...extra,
  });
  return { s, spoken, cancels, hands };
}

test('C1 Entscheidung ⇒ eigene Empfehlung angezeigt und gesprochen, Latenz gemessen (≤ 2 s)', async () => {
  const { s, spoken } = mk();
  await s.onEvent(decs[0]);
  const e = s.history[0];
  assert.equal(e.status, 'angezeigt');
  assert.equal(spoken.length, 1);
  assert.ok(e.latencyMs >= 0 && e.latencyMs < 2000, `${e.latencyMs}`);
  assert.equal(e.result.method, 'model');
});

test('C2 Aktion vor Ende der Berechnung ⇒ Empfehlung veraltet, nicht gesprochen, trotzdem nachbewertet', async () => {
  let release;
  const gate = new Promise((r) => { release = r; });
  const { s, spoken } = mk({ compute: async (ev) => { await gate; return computeDecision(ev, { ns: 'pokertrainer', samples: 400 }); } });
  const p = s.onEvent(decs[1]);
  await s.onEvent({ v: 1, type: 'acted', decisionId: decs[1].decisionId, handId: decs[1].handId, ts: 1, action: { t: 'fold', a: 0 } });
  release();
  await p;
  const e = s.history[0];
  assert.equal(e.status, 'veraltet');
  assert.equal(spoken.length, 0);
  assert.ok(e.grade, 'nachbewertet');
});

test('C3 Neue Entscheidung während der Berechnung ⇒ vorherige veraltet, Sprache abgebrochen', async () => {
  let release;
  const gate = new Promise((r) => { release = r; });
  let first = true;
  const { s, spoken, cancels } = mk({ compute: async (ev) => { if (first) { first = false; await gate; } return computeDecision(ev, { ns: 'pokertrainer', samples: 400 }); } });
  const p1 = s.onEvent(decs[2]);
  await s.onEvent(decs[3]);
  release(); await p1;
  assert.equal(s.history[0].status, 'veraltet');
  assert.equal(s.history[1].status, 'angezeigt');
  assert.equal(spoken.length, 1);
  assert.ok(cancels.length >= 2);
});

test('C4 Nachbewertung: Empfohlene Aktion ⇒ kein Verlust; Zuordnung der Größe zur nächsten Option', async () => {
  const out = computeDecision(decs[4], { ns: 'pokertrainer', samples: 600 });
  const best = out.result.best;
  const g = gradeDecision(out.result, { t: best.type, a: best.to ?? 0 });
  assert.equal(g.lossBB, 0);
  assert.equal(g.grade, 'Gut');
  const opts = [{ type: 'raise', to: 250 }, { type: 'raise', to: 600 }];
  assert.equal(matchOption(opts, { t: 'raise', a: 500 }).option.to, 600);
  assert.equal(matchOption(opts, { t: 'raise', a: 500 }).exact, false);
  assert.equal(gradeLoss(0.3).grade, 'Kleiner Fehler');
  assert.equal(gradeLoss(0.3, 0.2).grade, 'Gut', 'innerhalb der Unsicherheit');
  assert.equal(gradeLoss(5).grade, 'Großer Fehler');
});

test('C5 Fehlerprofil und Latenzübersicht über eine Sitzung', async () => {
  const { s } = mk();
  for (const ev of decs.slice(0, 40)) {
    await s.onEvent(ev);
    await s.onEvent({ v: 1, type: 'acted', decisionId: ev.decisionId, handId: ev.handId, ts: 1, action: { t: 'fold', a: 0 } });
  }
  const prof = s.errorProfile();
  assert.ok(prof.length >= 1);
  assert.equal(prof.reduce((a, e) => a + e.n, 0), s.history.filter((h) => h.grade).length);
  const lat = s.latency();
  assert.ok(lat.n === 40 && lat.p95 < 2000, JSON.stringify(lat));
  const snap = JSON.parse(JSON.stringify(s.snapshot()));
  const s2 = mk().s; s2.restore(snap);
  assert.equal(s2.errorProfile().length, prof.length);
});

test('C6 Unbekannte Version/Typ und widersprüchliche Ereignisse werden verworfen', async () => {
  const { s } = mk();
  await s.onEvent({ v: 2, type: 'decision' });
  await s.onEvent({ v: 1, type: 'coach-tipp' });
  await s.onEvent({ ...decs[0], heroSeat: (decs[0].heroSeat + 1) % 6, decisionId: 'x' });
  assert.equal(s.stats.rejected, 3);
  assert.equal(s.history.at(-1).status, 'abgelehnt');
});

test('C7 Abgeschlossene Hand wird an das Gedächtnis weitergereicht', async () => {
  const { s, hands } = mk();
  await s.onEvent(fx.hands[0]);
  assert.equal(hands.length, 1);
  assert.equal(hands[0].id, fx.hands[0].record.id);
});

test('C8 Nachanalyse: Entscheidungspunkte aus gespeicherten Trainer-Händen werden nachgespielt und bewertet', async () => {
  const { decisionEventsFromHand } = await import('../../src/coach/replay.js');
  const { fromPokerTrainerBackup } = await import('../../src/data/adapters/pokertrainer.js');
  const backup = JSON.parse(readFileSync(new URL('../fixtures/pokertrainer-sicherung.json', import.meta.url)));
  const { hands } = fromPokerTrainerBackup(backup, 'sicherung.json');
  let n = 0;
  for (const h of hands) {
    for (const { event, actual } of decisionEventsFromHand(h)) {
      const out = computeDecision(event, { ns: 'pokertrainer', samples: 300 });
      assert.equal(out.view.hero, h.hero);
      assert.equal(event.board.length, [0, 3, 4, 5][out.view.street]);
      const g = gradeDecision(out.result, actual);
      assert.ok(g && g.lossBB >= 0);
      n++;
    }
  }
  assert.ok(n >= 15, `${n} Entscheidungen`);
});

test('C9 Coach-Karte: nach der eigenen Aktion „gehandelt“, eine abgelehnte neue Entscheidung wird angezeigt (Prüfrunde 3, H-2)', async () => {
  const { s } = mk();
  await s.onEvent(decs[0]);
  assert.equal(s.displayEntry().status, 'angezeigt');
  await s.onEvent({ v: 1, type: 'acted', decisionId: decs[0].decisionId, handId: decs[0].handId, ts: 1, action: { t: 'fold', a: 0 } });
  assert.equal(s.displayEntry().status, 'gehandelt');
  await s.onEvent({ ...decs[1], decisionId: 'kaputt', heroSeat: (decs[1].heroSeat + 1) % 6 });
  assert.equal(s.displayEntry().status, 'abgelehnt');
  assert.equal(s.displayEntry().id, 'kaputt');
});
