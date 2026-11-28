// Modul 06 (JavaScript) – synthetische Erkennungs- und Rekonstruktionstests nach docs/VISION_KRITERIEN_0.5.md (vorab festgelegt).
// Synthetische Stile ersetzen keinen unabhängigen Trainer (AW-3).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, regionsOf, handSequence, calibrateSynthetic } from '../vision/synth.js';
import { Rng } from '../../src/core/rng.js';
import { newLayout, validateLayout, exportLayout, layoutStatus } from '../../src/vision/layout.js';
import { recognizeFrame, learnNumber } from '../../src/vision/recognize.js';
import { reconstruct } from '../../src/vision/reconstruct.js';

const KAL = (s) => `kal-${s}`, TEST = (s) => `test3-${s}`; // test-* und test2-* verbraucht (siehe Kriterien, Verlauf)

const layouts = {};
const getLayout = (s) => (layouts[s] ||= validateLayout(JSON.parse(JSON.stringify(exportLayout(calibrateSynthetic(s, KAL(s))))))); // Rundreise Export/Import

for (const style of ['A', 'B']) {
  test(`V5-CV ${style}: Kalibrierung vollständig, Seeds getrennt, Profil übersteht Export/Import`, () => {
    const L = getLayout(style);
    assert.deepEqual(layoutStatus(L), { calibrated: true, missing: [] });
    assert.notEqual(KAL(style), TEST(style));
  });

  test(`V5-CV ${style}: Karten und Zahlen (V1–V5)`, () => {
    const L = getLayout(style);
    const rng = new Rng(`${TEST(style)}-noise`);
    const { states } = handSequence(TEST(style), 40);
    const m = { cardOk: 0, cardRec: 0, cardVisible: 0, emptyFalse: 0, animFalse: 0, numOk: 0, numRec: 0, numVisible: 0 };
    for (const st of states) {
      const res = recognizeFrame(render(style, st, rng), L);
      assert.equal(res.layout, 'passend');
      const cards = [...st.board.map((c, i) => [c, res.board[i], st.animation === i]), ...[0, 1].map((i) => [st.hero[i], res.hero[i], false])];
      for (const [truth, r, anim] of cards) {
        if (!truth) { if (r.state === 'erkannt') m.emptyFalse++; continue; }
        if (anim) { if (r.state === 'erkannt') m.animFalse++; continue; }
        m.cardVisible++;
        if (r.state === 'erkannt') { m.cardRec++; if (r.card === truth) m.cardOk++; }
      }
      for (let i = st.board.length; i < 5; i++) if (res.board[i].state === 'erkannt') m.emptyFalse++;
      const nums = [[st.pot, res.pot], ...st.stacks.map((v, i) => [v, res.stacks[i]])];
      for (const [truth, r] of nums) { if (truth == null) continue; m.numVisible++; if (r.state === 'erkannt') { m.numRec++; if (r.value === truth) m.numOk++; } }
    }
    const acc = m.cardOk / m.cardRec, cov = m.cardRec / m.cardVisible, nacc = m.numOk / m.numRec, ncov = m.numRec / m.numVisible;
    console.log(`# ${style}: Karten Genauigkeit ${acc.toFixed(4)} Abdeckung ${cov.toFixed(4)} (n=${m.cardVisible}); leer falsch ${m.emptyFalse}; Animation falsch ${m.animFalse}; Zahlen ${nacc.toFixed(4)} / ${ncov.toFixed(4)} (n=${m.numVisible})`);
    assert.ok(acc >= 0.995, 'V1'); assert.ok(cov >= 0.95, 'V2'); assert.equal(m.emptyFalse, 0, 'V3'); assert.equal(m.animFalse, 0, 'V4');
    assert.ok(nacc >= 0.99 && ncov >= 0.95, 'V5');
  });

  test(`V5-CV ${style}: Rekonstruktion von Händen (V6, V7, V9)`, () => {
    const L = getLayout(style);
    const rng = new Rng(`${TEST(style)}-recon`);
    const { states, truth } = handSequence(`${TEST(style)}-hands`, 30);
    const frames = states.map((st) => ({ t: st.t, res: recognizeFrame(render(style, st, rng), L) }));
    const out = reconstruct(frames);
    let good = 0, wrongComplete = 0;
    out.hands.forEach((h, i) => {
      const tr = truth[i];
      const right = tr && h.hero === tr.hero && JSON.stringify(h.board) === JSON.stringify(tr.board);
      if (h.status === 'vollständig') { if (right) good++; else wrongComplete++; }
    });
    console.log(`# ${style}: Hände ${out.hands.length}/${truth.length}, vollständig und richtig ${good}, vollständig aber falsch ${wrongComplete}`);
    assert.ok(good / truth.length >= 0.9, 'V6');
    assert.equal(wrongComplete, 0, 'V7');
    const c = handSequence(`${TEST(style)}-conflict`, 4, { conflictHand: 2 });
    const rc = reconstruct(c.states.map((st) => ({ t: st.t, res: recognizeFrame(render(style, st, rng), L) })));
    const hc = rc.hands.find((h) => h.hero === c.truth[2].hero);
    assert.ok(hc, 'Konflikthand gefunden');
    assert.equal(hc.status, 'unsicher', 'V9');
    // nichts erfunden: Beiträge nur als Stack-Abnahmen ohne Aktionstyp
    for (const h of out.hands) for (const k of h.contributions) assert.ok(!('type' in k) && k.amount > 0);
  });
}

test('V5-CV V8: Profil eines Stils passt nicht zu Bildern des anderen', () => {
  const rng = new Rng('v8');
  const { states } = handSequence('v8', 5);
  for (const [a, b] of [['A', 'B'], ['B', 'A']]) {
    for (const st of states) {
      const res = recognizeFrame(render(b, st, rng), getLayout(a));
      assert.equal(res.layout, 'unpassend');
      assert.equal(res.board.length + res.hero.length, 0, 'keine Spielinformation bei unpassendem Layout');
    }
  }
});

test('V5-CV Import manipulierter Profile wird abgelehnt', () => {
  const ok = exportLayout(getLayout('A'));
  const bad = [
    { ...ok, format: 'x' },
    { ...ok, regions: { ...ok.regions, board: [{ x: 0.9, y: 0.9, w: 0.5, h: 0.5 }] } },
    { ...ok, templates: { ...ok.templates, rank: { Z: [] } } },
    { ...ok, templates: { ...ok.templates, digit: { 1: [[...Array(140)].map(() => 9)] } } },
    { ...ok, regions: { ...ok.regions, seats: Array(9).fill({}) } },
  ];
  for (const b of bad) assert.throws(() => validateLayout(JSON.parse(JSON.stringify(b))));
  assert.doesNotThrow(() => validateLayout(JSON.parse(JSON.stringify(ok))));
});

test('V5-CV Kalibrierung lehnt unpassende Zahlbeschriftung ab', () => {
  const L = newLayout({ id: 'x', trainer: 'x' });
  const img = render('A', { hero: [], board: [], pot: 1250, stacks: [] }, new Rng(1));
  assert.throws(() => learnNumber(img, regionsOf('A').pot, '125', L), /passen nicht/);
});

test('V5-CV L-80 Zuschauermodus: Hände ohne eigenen Platz über Board/Pot abgegrenzt, eigene Karten null', () => {
  for (const style of ['A', 'B']) {
    const L = getLayout(style);
    const rng = new Rng(`obs-${style}`);
    const { states, truth } = handSequence(`obs-${style}`, 20, { observer: true });
    const out = reconstruct(states.map((st) => ({ t: st.t, res: recognizeFrame(render(style, st, rng), L) })));
    // Nach R5: Ohne sichtbare Folds ist ein Handende vor dem River nicht belegt ⇒ nur Hände mit vollem Board können „vollständig“ sein
    const full = truth.filter((t) => t.board.length === 5);
    const right = out.hands.filter((h) => h.status === 'vollständig' && h.hero === null && full.some((t) => JSON.stringify(t.board) === JSON.stringify(h.board)));
    assert.ok(out.hands.every((h) => h.hero === null), 'keine erfundenen eigenen Karten');
    assert.ok(full.length >= 3 && right.length >= 0.9 * full.length, `${style}: ${right.length}/${full.length} Hände mit vollem Board rekonstruiert`);
    const short = out.hands.filter((h) => h.status === 'vollständig' && h.board.length < 5);
    assert.equal(short.length, 0, 'kein „vollständig“ ohne belegtes Handende');
  }
});

test('V5-CV R5 Board nie sicher erkannt ⇒ Hand nicht „vollständig“ (Zuschauermodus), Übergangsbilder bleiben erlaubt', () => {
  const card = (c) => ({ state: 'erkannt', card: c }), leer = { state: 'leer' }, uns = { state: 'unsicher' };
  const frame = (t, board, pot) => ({ t, res: { layout: 'passend', hero: [leer, leer], board, pot: { state: 'erkannt', value: pot }, stacks: [] } });
  const fr = [];
  let t = 0;
  for (let i = 0; i < 3; i++) fr.push(frame((t += 1000), [leer, leer, leer, leer, leer], 100));
  for (let i = 0; i < 6; i++) fr.push(frame((t += 1000), [uns, card('5d'), card('Jh'), leer, leer], 300)); // Platz 0 dauerhaft unsicher
  for (let i = 0; i < 3; i++) fr.push(frame((t += 1000), [leer, leer, leer, leer, leer], 60)); // Pot sinkt ⇒ neue Hand
  const r = reconstruct(fr);
  assert.equal(r.hands[0].status, 'unvollständig');
  assert.ok(r.hands[0].issues.includes('Karten unsicher: Board'));
  // ein einzelnes unsicheres Übergangsbild vor einem stabilen Flop macht die Hand nicht unvollständig
  const g = [];
  t = 0;
  for (let i = 0; i < 3; i++) g.push(frame((t += 1000), [leer, leer, leer, leer, leer], 100));
  g.push(frame((t += 1000), [uns, card('5d'), leer, leer, leer], 300));
  for (let i = 0; i < 3; i++) g.push(frame((t += 1000), [card('Tc'), card('5d'), card('Jh'), leer, leer], 300));
  for (let i = 0; i < 3; i++) g.push(frame((t += 1000), [leer, leer, leer, leer, leer], 60));
  const q = reconstruct(g);
  assert.ok(!q.hands[0].issues.includes('Karten unsicher: Board'));
  assert.deepEqual(q.hands[0].board, ['Tc', '5d', 'Jh']);
});

test('V5-CV R6 Handende vor dem River ohne zwei gesehene Sitze ist nicht belegt', () => {
  const leer = { state: 'leer' };
  const num = (v) => (v == null ? { state: 'unsicher' } : { state: 'erkannt', value: v });
  const frame = (t, pot, stacks) => ({ t, res: { layout: 'passend', hero: [leer, leer], board: [leer, leer, leer, leer, leer], pot: num(pot), stacks: stacks.map(num) } });
  const fr = []; let t = 0;
  for (let i = 0; i < 4; i++) fr.push(frame((t += 1000), 300, [null, 5000, null]));   // nur ein Stack sicher
  for (let i = 0; i < 3; i++) fr.push(frame((t += 1000), 60, [null, 4900, null]));    // Pot sinkt ⇒ Ende
  const r = reconstruct(fr);
  assert.equal(r.hands[0].status, 'unvollständig');
  assert.ok(r.hands[0].issues.includes('Handende vor dem River nicht belegt'));
});
