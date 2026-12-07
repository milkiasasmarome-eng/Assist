// PAI 0.5.0 – Wortvorlagen (nach PokerTH R5): Aktionswörter und Namen, deren Buchstaben sich berühren.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, calibrateSynthetic, STYLES } from '../vision/synth.js';
import { Rng } from '../../src/core/rng.js';
import { validateLayout, exportLayout } from '../../src/vision/layout.js';
import { learnAction, learnName, learnWord, recognizeAction, recognizeWord, segmentName } from '../../src/vision/recognize.js';

const WORDS = { Call: 'call', Check: 'check', Fold: 'fold', Raise: 'raise', Bet: 'bet' };
const actRects = (style) => { const S = STYLES[style]; return S.acts.map(([x, y, w, h]) => ({ x: x / S.W, y: y / S.H, w: w / S.W, h: h / S.H })); };
const st = (acts, jit, touch = true) => ({ hero: [], board: [], pot: null, stacks: [null, null], acts, actJit: jit, touch });

test('V5-W1 Berührende Buchstaben: Zeichentrennung scheitert, Wortvorlage erkennt Aktionswörter; unbekanntes Wort bleibt unsicher', () => {
  for (const style of ['A', 'B']) {
    const L = calibrateSynthetic(style, `w-${style}`);
    const A = actRects(style);
    const actR = (i) => A[i];
    const rng = new Rng(`w1-${style}`);
    const rect = actR(0);
    assert.ok(rect, 'Aktionsbereich im Stil');
    // Lernen: je Wort 2 Beispiele (Sitz 0), mit kleiner Verschiebung
    for (const [w, t] of Object.entries(WORDS)) for (let k = 0; k < 2; k++) {
      const img = render(style, st([w, null], [[k, k % 2], [0, 0]]), rng);
      const seg = segmentName(img, rect);
      if (w.length > 3) assert.notEqual(seg.glyphs.length, w.length, `${w}: Glyphen berühren sich`);
      learnAction(img, rect, w, t, L);
    }
    const Lc = validateLayout(JSON.parse(JSON.stringify(exportLayout(L))));
    assert.ok(Lc.words && Lc.words.Check.t.length === 2, 'Wortvorlagen im exportierten Profil');
    let ok = 0, rec = 0, n = 0;
    for (let i = 0; i < 60; i++) {
      const w = Object.keys(WORDS)[i % 5];
      const seat = i % 2;
      const acts = seat ? [null, w] : [w, null];
      const img = render(style, st(acts, [[rng.int(5) - 2, rng.int(3) - 1], [rng.int(5) - 2, rng.int(3) - 1]]), rng);
      const r = recognizeAction(img, actR(seat), Lc);
      n++; if (r.state === 'erkannt') { rec++; if (r.label === WORDS[w]) ok++; }
      assert.equal(recognizeAction(img, actR(1 - seat), Lc).state, 'leer');
    }
    assert.equal(ok, rec, `${style}: keine falsche Aktion`);
    assert.ok(rec >= 0.9 * n, `${style}: Abdeckung ${rec}/${n}`);
    // Gegenprobe: unbekanntes Wort ähnlicher Länge
    const img = render(style, st(['Muck', null], [[0, 0], [0, 0]]), rng);
    assert.notEqual(recognizeAction(img, rect, Lc).state, 'erkannt');
  }
});

test('V5-W2 Namen als ganzes Wort: ähnliche Namen unterscheidbar oder unsicher, nie vertauscht; ungültige Wörter abgelehnt', () => {
  const style = 'B', L = calibrateSynthetic(style, 'w2'), rect = actRects(style)[0], rng = new Rng('w2');
  const names = ['Player 1', 'Player 2', 'Anna', 'Bert'];
  for (const nm of names) for (let k = 0; k < 2; k++) {
    const img = render(style, st([nm, null], [[k, 0], [0, 0]]), rng);
    assert.throws(() => learnName(img, rect, nm, L), /Glyphen/);
    learnWord(img, rect, nm, L);
  }
  let wrong = 0, rec = 0;
  for (let i = 0; i < 40; i++) {
    const nm = names[i % 4];
    const img = render(style, st([nm, null], [[rng.int(5) - 2, rng.int(3) - 1], [0, 0]]), rng);
    const r = recognizeWord(img, rect, L, names);
    if (r.state === 'erkannt') { rec++; if (r.word !== nm) wrong++; }
  }
  assert.equal(wrong, 0); assert.ok(rec >= 30, `erkannt ${rec}/40`);
  assert.throws(() => learnWord(render(style, st(['Anna', null], [[0, 0], [0, 0]]), rng), rect, 'Anna<b>', L), /Ungültiges Wort/);
  assert.throws(() => validateLayout({ ...JSON.parse(JSON.stringify(exportLayout(L))), words: { 'x<y': { aspect: 1, t: [] } } }), /words/);
});
