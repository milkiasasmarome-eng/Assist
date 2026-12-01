// 0.5.0 – End-to-End der Offline-Kette (Betriebsart A, synthetisch): abgeschlossene Aufzeichnung → Erkennung → Rekonstruktion →
// Regelprüfung → Spielerzuordnung → SQLite → Neustart → Gegnerprofil → Statistik, Vergleich mit Referenz (Simulator-Hände) und
// unabhängiger Zählung. Synthetisch: Nachweis der Kette, kein Nachweis an einem fremden Trainer (dafür PokerTH, VISION_KRITERIEN_*).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { render, regionsOf, calibrateSynthetic, STYLES } from '../vision/synth.js';
import { handFrames, WORDS } from '../vision/synth-hand.js';
import { Rng } from '../../src/core/rng.js';
import { validateLayout, exportLayout } from '../../src/vision/layout.js';
import { recognizeFrame, learnName, learnAction, learnButton } from '../../src/vision/recognize.js';
import { reconstruct } from '../../src/vision/reconstruct.js';
import { memoryCandidates, sourceNs } from '../../src/vision/to-memory.js';
import { newRecording, addFrame, finishRecording, verifyRecording } from '../../src/vision/recording.js';
import { OpponentMemory } from '../../src/memory/memory.js';
import { SqliteBackend } from '../../src/memory/backends/sqlite.js';
import { MemoryBackend } from '../../src/memory/backends/memory.js';

const STYLE = 'A', TRAINER = 'Synthetisch A';
function profile() {
  const L = calibrateSynthetic(STYLE, 'kal-A');
  const S = STYLES[STYLE], rel = (x, y, w, h) => ({ x: x / S.W, y: y / S.H, w: w / S.W, h: h / S.H });
  L.regions.seats = L.regions.seats.map((s, i) => ({ ...s, name: rel(...S.names[i]), action: rel(...S.acts[i]), button: rel(...S.btn[i]) }));
  L.heroSeat = 0;
  // Kalibrierung wie durch einen Nutzer an getrennten Händen: Namen, Aktionswörter, Button
  const { states } = handFrames('kal-e2e', 12);
  const rng = new Rng('kal-e2e');
  const seen = new Set();
  for (const st of states) {
    const img = render(STYLE, st, rng);
    st.names.forEach((n, i) => { if (!seen.has(`n${n}`)) { learnName(img, L.regions.seats[i].name, n, L); seen.add(`n${n}`); } });
    (st.acts || []).forEach((w, i) => { if (w && !seen.has(`a${w}`)) { learnAction(img, L.regions.seats[i].action, w, Object.keys(WORDS).find((k) => WORDS[k] === w), L); seen.add(`a${w}`); } });
    if (st.button === 0 && !L.buttonColor) learnButton(img, L.regions.seats[0].button, L);
  }
  const R = { ...exportLayout(L), actionWords: L.actionWords, heroSeat: 0, buttonColor: L.buttonColor };
  return validateLayout(JSON.parse(JSON.stringify(R)));
}

test('V5-E2E Aufzeichnung → Gedächtnis → Profil: Hände exakt wie Referenz, Neustart ohne Verlust und ohne Dubletten', async () => {
  const L = profile();
  const { states, truth } = handFrames('e2e-test', 25);
  const rng = new Rng('e2e-test');
  // abgeschlossene Aufzeichnung (Bilder als Zustandsindex – die Erkennung erhält gerenderte Bilder)
  const rec = newRecording({ trainer: TRAINER, source: 'synthetisch' });
  states.forEach((st, i) => addFrame(rec, st.t + 1, `zustand:${i}`));
  await finishRecording(rec);
  assert.equal((await verifyRecording(JSON.parse(JSON.stringify(rec)))).ok, true);
  const frames = states.map((st) => ({ t: st.t + 1, res: recognizeFrame(render(STYLE, st, rng), L) }));
  const out = reconstruct(frames, { heroSeat: 0 });
  const result = { ...out, recording: rec.checksum };
  const cand = memoryCandidates(result, { trainer: TRAINER });
  // Kriterien (Regression): ≥ 90 % übernommen, jede übernommene Hand gleich der Referenz
  const byKey = new Map(truth.map((x) => [`${x.heroCards}|${x.board.join('')}|${x.hand.actions.length}`, x]));
  let equal = 0;
  for (const h of cand.accepted) {
    const tr = byKey.get(`${h.heroCards}|${h.board.join('')}|${h.actions.length}`);
    assert.ok(tr, 'übernommene Hand ohne Referenz');
    assert.deepEqual(h.actions, tr.hand.actions, 'Aktionen');
    assert.deepEqual(h.seats.map((s) => [s.seat, s.name, s.stack]), tr.hand.seats.map((s) => [s.seat, s.name, s.stack]), 'Sitze');
    assert.equal(h.button, tr.hand.button);
    assert.deepEqual(Object.entries(h.result.collected).filter(([, v]) => v), Object.entries(tr.hand.result.collected).map(([k, v]) => [k, v]).filter(([, v]) => v));
    equal++;
  }
  console.log(`# übernommen ${cand.accepted.length}/${truth.length}, gleich Referenz ${equal}; abgelehnt: ${[...new Set(cand.rejected.flatMap((r) => r.reasons))].slice(0, 3).join(' | ')}`);
  assert.ok(cand.accepted.length >= 0.9 * truth.length, `${cand.accepted.length}/${truth.length}`);
  // SQLite, Neustart, Dubletten
  const file = join(mkdtempSync(join(tmpdir(), 'pai-e2e-')), 'g.sqlite');
  let m = await OpponentMemory.open(new SqliteBackend(file));
  const r1 = await m.ingest(cand.accepted);
  assert.equal(r1.added, cand.accepted.length);
  await m.close();
  m = await OpponentMemory.open(new SqliteBackend(file));
  const r2 = await m.ingest(cand.accepted);
  assert.equal(r2.added, 0, 'keine Dubletten bei erneuter Übernahme'); assert.equal(r2.duplicates, cand.accepted.length);
  const key = `${sourceNs(TRAINER)}/Bert`;
  const p = await m.profile(key);
  assert.equal(p.hands, cand.accepted.length);
  // Referenz: dieselben Hände aus dem Simulator (gleiche IDs/Namensraum) in eigenem Gedächtnis
  const refHands = cand.accepted.map((h) => { const tr = byKey.get(`${h.heroCards}|${h.board.join('')}|${h.actions.length}`).hand; return { ...h, actions: tr.actions, seats: tr.seats, result: tr.result }; });
  const ref = await OpponentMemory.open(new MemoryBackend()); await ref.ingest(refHands);
  const q = await ref.profile(key);
  for (const k of ['vpip', 'pfr']) assert.deepEqual([p.stats[k].x, p.stats[k].n], [q.stats[k].x, q.stats[k].n], k);
  // unabhängige Zählung VPIP (freiwillig Chips preflop: call/bet/raise)
  const vol = refHands.filter((h) => h.actions.some((a) => a.st === 0 && h.seats.find((s) => s.seat === a.seat).name === 'Bert' && ['call', 'bet', 'raise'].includes(a.type))).length;
  assert.equal(p.stats.vpip.x, vol, 'VPIP-Zähler = unabhängige Zählung');
  console.log(`# Bert: VPIP ${p.stats.vpip.x}/${p.stats.vpip.n}, PFR ${p.stats.pfr.x}/${p.stats.pfr.n} (Referenz gleich, unabhängige Zählung ${vol})`);
  await m.close();
});
