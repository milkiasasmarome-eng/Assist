// Regressionstests zu Prüfbericht E (0.4.0: Coach).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { computeDecision } from '../../src/coach/compute.js';
import { CoachSession } from '../../src/coach/session.js';

const fx = JSON.parse(readFileSync(new URL('../fixtures/pt-events.json', import.meta.url), 'utf8'));

test('V4-E1 H-1: Nachbewertung einer nicht angebotenen Größe ändert die angezeigte Empfehlung nicht', async () => {
  let found = 0;
  for (const d of fx.decisions.slice(0, 120)) {
    const ev = d.event;
    let base; try { base = computeDecision(ev, { ns: 'pokertrainer', samples: 300, mode: 'robust' }); } catch { continue; }
    const L = base.view.legal; if (!L.canRaise) continue;
    const offered = new Set(base.result.options.map((o) => o.to));
    for (let k = 1; k < 8 && !found; k++) {
      const a = Math.round(L.minTo + (L.maxTo - L.minTo) * k / 8);
      if (offered.has(a)) continue;
      const re = computeDecision(ev, { ns: 'pokertrainer', samples: 300, mode: 'robust', extraTo: [a] });
      if (re.result.best.label === base.result.best.label) continue;
      const spoken = [];
      const s = new CoachSession({ compute: async (e, o = {}) => computeDecision(e, { ns: 'pokertrainer', samples: 300, mode: 'robust', extraTo: o.extraTo }), speak: (t) => spoken.push(t) });
      await s.onEvent(ev);
      const before = s.history[0].result.best.label, cfg = JSON.stringify(s.history[0].result.config);
      await s.onEvent({ v: 1, type: 'acted', decisionId: ev.decisionId, action: { t: L.type, a } });
      await new Promise((r) => setTimeout(r, 50));
      const h = s.history[0];
      assert.equal(h.result.best.label, before);
      assert.equal(JSON.stringify(h.result.config), cfg);
      assert.ok(h.grade); assert.equal(h.grade.recommended, before);
      assert.equal(s.snapshot().history.at(-1).rec, before);
      found++;
    }
    if (found) break;
  }
  assert.ok(found >= 1, 'kein Fall gefunden, in dem die Zusatzgröße die beste wäre');
});

test('V4-E2 M-1: Worker verarbeitet ein/aus/ein der ML-Schätzung nacheinander; Aufbau ersetzt Profile; frühe Hände gehen nicht verloren', async () => {
  const { readFile } = await import('node:fs/promises');
  const { fileURLToPath } = await import('node:url');
  const replies = new Map(); const waiters = new Map();
  globalThis.self = { postMessage: (m) => { if (m.progress != null) return; replies.set(m.id, m); const w = waiters.get(m.id); if (w) w(m); } };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u) => { try { const t = await readFile(fileURLToPath(u), 'utf8'); return { ok: true, text: async () => t }; } catch { return { ok: false, status: 404 }; } };
  try {
    await import('../../app/coach-worker.js');
    const { bridgeHandToPai } = await import('../../src/data/adapters/pokertrainer.js'); // 0.6.0: Live-Handformat im Adapter
    const hands = fx.hands.map((h) => bridgeHandToPai(h.record || h));
    let id = 0;
    const send = (m) => new Promise((res) => { const i = ++id; waiters.set(i, res); self.onmessage({ data: { id: i, ...m } }); });
    const r = await Promise.all([
      send({ cmd: 'ml', on: true, hands, selfKey: 'pokertrainer/hero' }),
      send({ cmd: 'ml', on: false }),
      send({ cmd: 'ml', on: true, hands: hands.slice(0, 50), selfKey: 'pokertrainer/hero' }),
    ]);
    assert.match(r[0].ml, new RegExp(`${hands.length} gespeicherte Hände`));
    assert.equal(r[1].ml, 'aus');
    assert.match(r[2].ml, /50 gespeicherte Hände eingelesen/);
    assert.equal(r[2].engine.fallback, false);
    // Hand vor dem Aufbau: wird gepuffert und beim Aufbau übernommen
    await send({ cmd: 'ml', on: false });
    const early = send({ cmd: 'observe', hands: hands.slice(60, 61), selfKey: 'pokertrainer/hero' });
    const built = await send({ cmd: 'ml', on: true, hands: hands.slice(0, 10), selfKey: 'pokertrainer/hero' });
    await early;
    assert.match(built.ml, /11 gespeicherte Hände eingelesen/);
  } finally { globalThis.fetch = realFetch; delete globalThis.self; }
});
