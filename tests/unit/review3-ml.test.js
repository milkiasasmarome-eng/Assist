// Vorgeschlagene Regressionstests (Prüfbericht ml-vision, review3). Laufen gegen einen beliebigen Stand:
//   PAI_ROOT=/pfad/zum/repo node --test ml-review3.test.mjs
// Erwartung für Commit 760960d: R1, R2, R3, R4, R5 schlagen fehl (Befunde F-1 … F-4), R6 besteht (Kontrolle).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { readFileSync, readdirSync } from 'node:fs';
const W = process.env.PAI_ROOT || fileURLToPath(new URL('../../', import.meta.url)).replace(/\/$/, '');
const imp = (p) => import(pathToFileURL(`${W}/${p}`).href);
const { HandState } = await imp('src/data/state.js');
const { mlContext } = await imp('src/strategy/ml-bridge.js');
const { ModelRegistry, createMemoryStore } = await imp('src/ml/registry.js');
const { createPredictor } = await imp('src/ml/predictor.js');
const { generate } = await imp('src/sim/generate.js');
const { makeStrategyPool } = await imp('src/ml/dataset.js');
const { extractHand } = await imp('src/memory/extract.js');
const { publicView } = await imp('src/data/hand.js');
const { parseCards } = await imp('src/core/cards.js');

function viewOf(st, h) {
  return {
    hero: st.legal().seat, board: parseCards(h.board.slice(0, [0, 3, 4, 5][st.street]).join('')), street: st.street, bb: h.game.bb, button: h.button,
    actions: st.actions.map((x) => ({ st: x.st, seat: x.seat, type: x.type, amount: x.amount, to: x.to })),
    players: st.players.map((p) => ({ seat: p.seat, key: `sim/${h.seats.find((s) => s.seat === p.seat).player}`, pos: st.position.get(p.seat), stack: p.stack, commit: p.commit, total: p.total, folded: p.folded, allIn: p.allIn })),
  };
}

test('R1 (F-1): mlContext.canRaise entspricht der Regel-Engine, wenn der Held heads-up all-in geht', () => {
  // Heads-up, Held (Platz 0, BTN/SB) 40 BB, Gegner 100 BB: Held schiebt preflop all-in
  const st = new HandState({ seats: [{ seat: 0, stack: 4000 }, { seat: 1, stack: 10000 }], button: 0, sb: 50, bb: 100 });
  st.postForced();
  const h = { board: [], game: { bb: 100 }, button: 0, seats: [{ seat: 0, player: 'hero' }, { seat: 1, player: 'v' }] };
  const view = viewOf(st, h);
  const v = view.players.find((p) => p.seat === 1);
  const ctx = mlContext(view, v, 4000);
  st.apply({ seat: 0, type: 'raise', to: 4000 });
  assert.equal(ctx.canRaise, st.legal().canRaise, 'Gegner kann gegen ein All-in ohne weitere Spieler nicht erhöhen');
});

test('R2 (F-2): mlContext stimmt für den unmittelbar folgenden Gegner mit dem Trainingskontext (extract.js) überein', () => {
  const pool = makeStrategyPool({ seed: 'r2', prefix: 'r', perType: 2 });
  const hands = generate({ seed: 'r2', players: [...pool, { id: 'rf', type: 'maniac' }], hands: 600, rotate: true }).hands;
  let pairs = 0; const bad = [];
  for (const h0 of hands) {
    const h = publicView(h0), ex = extractHand(h);
    const st = new HandState({ seats: h.seats.map((s) => ({ seat: s.seat, stack: s.stack })), button: h.button, sb: h.game.sb, bb: h.game.bb, ante: h.game.ante || 0 });
    st.postForced();
    const cnt = new Map([...ex.keys()].map((s) => [s, 0]));
    const acts = h.actions;
    for (let i = st.actions.length; i < acts.length; i++) {
      const a = acts[i];
      while (a.st > st.street) st.nextStreet();
      const n = acts[i + 1];
      if ((a.type === 'bet' || a.type === 'raise') && n && n.st === a.st && n.seat !== a.seat) {
        const view = viewOf(st, h);
        const ctx = mlContext(view, view.players.find((p) => p.seat === n.seat), a.to);
        const o = ex.get(n.seat), j = cnt.get(n.seat);
        const { action, size, ...truth } = o.events[j];
        truth.prev = j > 0 ? o.events[j - 1].action : 'none';
        pairs++;
        for (const f of ['st', 'facing', 'canCheck', 'canRaise', 'pos', 'stack', 'nOpp', 'prev', ...(truth.st === 0 ? ['limpers'] : ['isPFA', 'ip', 'tex', 'suit'])]) {
          if (JSON.stringify(ctx[f]) !== JSON.stringify(truth[f]) && bad.length < 5) bad.push({ hand: h.id, f, bridge: ctx[f], truth: truth[f] });
        }
      }
      cnt.set(a.seat, cnt.get(a.seat) + 1);
      st.apply({ seat: a.seat, type: a.type, to: a.to });
    }
  }
  assert.ok(pairs > 500);
  assert.deepEqual(bad, [], `${bad.length} Abweichungen, z. B. ${JSON.stringify(bad[0])}`);
});

const shipped = () => Object.fromEntries(readdirSync(`${W}/models`).filter((f) => f.endsWith('.json')).map((f) => [f, readFileSync(`${W}/models/${f}`, 'utf8')]));

test('R3 (F-3): zweiter Rollback reaktiviert nicht die zurückgenommene Version', async () => {
  const reg = await ModelRegistry.open(createMemoryStore(shipped()));
  const first = await reg.rollback();
  let second = null;
  try { second = await reg.rollback(); } catch { /* kein weiterer Rollback möglich ist zulässig */ }
  assert.ok(!second || second.to !== first.from, `zweiter Rollback ging zurück auf ${second && second.to}`);
});

test('R4 (F-3): zurückgenommene Version ist ohne neue Annahmeprüfung nicht erneut übernehmbar', async () => {
  const reg = await ModelRegistry.open(createMemoryStore(shipped()));
  const r = await reg.rollback();
  await assert.rejects(reg.promote(r.from));
});

test('R5 (F-4): Predictor liefert auch bei einem Modell mit NaN-Ausgabe legale Wahrscheinlichkeiten und zählt den Fehler', () => {
  const nanModel = { kind: 'nan', spec: undefined, predictInto: (f, o) => { o.fill(NaN); return o; } };
  const pr = createPredictor(null, { model: nanModel });
  const p = pr.predict({ st: 1, facing: 'bet', canCheck: false, canRaise: true, pos: 'BTN', stack: '80–150', nOpp: 1, isPFA: false, ip: true, tex: 'dry', suit: 'rainbow' }, null);
  const s = p.fold + p.check + p.call + p.bet + p.raise;
  assert.ok(Math.abs(s - 1) < 1e-12 && p.check === 0 && p.bet === 0 && p.fold > 0, JSON.stringify(p));
  assert.equal(pr.stats.errors, 1);
});

test('R6 (Kontrolle): Rollback überspringt beschädigte Versionen', async () => {
  const files = shipped();
  const reg = await ModelRegistry.open(createMemoryStore(files));
  const f = reg.get('logreg-v3').file;
  await reg.store.write(f, (await reg.store.read(f)).replace('"T":', '"T":1.5,"_x":'));
  const r = await reg.rollback();
  assert.equal(r.to, 'sequence-v2');
  assert.equal(r.skipped[0].id, 'logreg-v3');
});
