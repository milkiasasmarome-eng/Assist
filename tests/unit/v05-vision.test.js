// Modul 06 (JavaScript) – synthetische Erkennungs- und Rekonstruktionstests nach docs/VISION_KRITERIEN_0.5.md (vorab festgelegt).
// Synthetische Stile ersetzen keinen unabhängigen Trainer (AW-3).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, regionsOf, handSequence } from '../vision/synth.js';
import { Rng } from '../../src/core/rng.js';
import { newLayout, validateLayout, exportLayout, layoutStatus } from '../../src/vision/layout.js';
import { recognizeFrame, learnCard, learnFace, learnCheck, learnNumber, layoutMatches } from '../../src/vision/recognize.js';
import { reconstruct } from '../../src/vision/reconstruct.js';

const KAL = (s) => `kal-${s}`, TEST = (s) => `test2-${s}`; // test-* verbraucht (1. Lauf V1/V6 verfehlt, siehe Kriterien)

/** Kalibrierung wie durch einen Nutzer: Bereiche festlegen, an beschrifteten Bildern lernen (je Klasse höchstens 3 Vorlagen). */
function calibrate(style) {
  const R = regionsOf(style);
  const L = newLayout({ id: `synth-${style}`, trainer: `Synthetisch ${style}`, seats: 2 });
  L.regions.board = R.board; L.regions.hero = R.hero; L.regions.pot = R.pot; L.regions.seats = R.seats;
  L.card.rank = R.cardRank; L.card.suit = R.cardSuit;
  const rng = new Rng(KAL(style));
  const { states } = handSequence(KAL(style), 40, { hold: 1 });
  let first = true;
  const count = (kind, k) => (L.templates[kind][k] || []).length;
  for (const st of states) {
    if (st.animation != null || !st.hero.length) continue;
    const img = render(style, st, rng);
    if (first) { for (const c of R.checks) learnCheck(img, c, L); learnFace(img, R.hero[0], L); first = false; }
    st.hero.forEach((c, i) => { if (count('rank', c[0]) < 3 || count('suit', c[1]) < 3) learnCard(img, R.hero[i], c, L); });
    st.board.forEach((c, i) => { if (count('rank', c[0]) < 3 || count('suit', c[1]) < 3) learnCard(img, R.board[i], c, L); });
    if (st.pot != null && [...String(st.pot)].some((d) => count('digit', d) < 3)) learnNumber(img, R.pot, st.pot.toLocaleString('en-US'), L);
  }
  return L;
}

const layouts = {};
const getLayout = (s) => (layouts[s] ||= validateLayout(JSON.parse(JSON.stringify(exportLayout(calibrate(s)))))); // Rundreise Export/Import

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
