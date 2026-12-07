// Modul 06 (JavaScript) – Spielernamen nach docs/VISION_KRITERIEN_NAMEN_0.5.md (vorab festgelegt, N1–N6).
// Synthetische Stile ersetzen keinen unabhängigen Trainer (AW-3).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { render, regionsOf, handSequence, calibrateSynthetic, calibrateNames } from '../vision/synth.js';
import { Rng } from '../../src/core/rng.js';
import { newLayout, validateLayout, exportLayout, layoutStatus, NAME_CHARS, GLYPH } from '../../src/vision/layout.js';
import { recognizeFrame, recognizeName, learnName, isValidName } from '../../src/vision/recognize.js';

const KAL = (s) => `kaln-${s}`, TEST = (s) => `testn2-${s}`; // testn1-* verbraucht (Kriterien, Verlauf); Diagnose nur auf dev-*
const EXCLUDE_TEST = 'RFq7_O'; // N4, vorab festgelegt (Diagnose: 'Eb3-')

const layouts = {};
/** Vollständiges Profil: Karten/Zahlen (kal-*) und Namen (kaln-*), Rundreise Export/Import. */
const getLayout = (s) => (layouts[s] ||= (() => {
  const L = calibrateSynthetic(s, `kal-${s}`);
  const c = calibrateNames(L, s, KAL(s));
  assert.ok(c.complete, 'alle Zeichen kalibriert');
  return validateLayout(JSON.parse(JSON.stringify(exportLayout(L))));
})());

test('Namen: Seeds getrennt, Kriterienmengen wie vorab festgelegt', () => {
  for (const s of ['A', 'B']) {
    assert.notEqual(KAL(s), TEST(s));
    assert.ok(!TEST(s).startsWith('dev') && !KAL(s).startsWith('dev'));
  }
  assert.equal(EXCLUDE_TEST, 'RFq7_O');
  assert.ok([...EXCLUDE_TEST].every((c) => NAME_CHARS.includes(c)));
});

for (const style of ['A', 'B']) {
  test(`Namen ${style}: Genauigkeit, Abdeckung, leere Sitze, Spielerwechsel (N1–N3, N5)`, () => {
    const L = getLayout(style);
    assert.deepEqual(layoutStatus(L), { calibrated: true, missing: [] });
    const rng = new Rng(`${TEST(style)}-noise`);
    const { states, truth } = handSequence(TEST(style), 40, { hold: 2, names: true });
    const m = { vis: 0, rec: 0, ok: 0, empty: 0, emptyFalse: 0 };
    const perHand = new Map(); // `${hand}:${seat}` → { truth, right, wrong }
    for (const st of states) {
      const res = recognizeFrame(render(style, st, rng), L);
      assert.equal(res.layout, 'passend');
      assert.equal(res.names.length, 2);
      st.names.forEach((n, i) => {
        const r = res.names[i];
        if (!n) { m.empty++; if (r.state === 'erkannt') m.emptyFalse++; return; }
        m.vis++;
        const k = `${st.hand}:${i}`;
        const e = perHand.get(k) || { truth: n, right: 0, wrong: 0 };
        if (r.state === 'erkannt') { m.rec++; if (r.name === n) { m.ok++; e.right++; } else e.wrong++; }
        perHand.set(k, e);
      });
    }
    const acc = m.ok / m.rec, cov = m.rec / m.vis;
    const pairs = [...perHand.values()];
    const n5 = pairs.filter((e) => e.right > 0 && e.wrong === 0).length / pairs.length;
    const changes = truth.slice(1).reduce((a, t, h) => a + t.names.filter((n, i) => n !== truth[h].names[i]).length, 0);
    console.log(`# Namen ${style}: Genauigkeit ${acc.toFixed(4)} Abdeckung ${cov.toFixed(4)} (n=${m.vis}); leer ${m.empty}, davon als Name erkannt ${m.emptyFalse}; Spielerwechsel ${changes}; N5 ${n5.toFixed(4)} (${pairs.length} Hand-Sitz-Paare)`);
    assert.ok(changes >= 10, 'Folge enthält Spielerwechsel');
    assert.ok(acc >= 0.99, 'N1'); assert.ok(cov >= 0.95, 'N2'); assert.equal(m.emptyFalse, 0, 'N3'); assert.ok(n5 >= 0.95, 'N5');
  });

  test(`Namen ${style}: nicht kalibrierte Zeichen werden nie geraten (N4)`, () => {
    const L = calibrateSynthetic(style, `kal-${style}`);
    const c = calibrateNames(L, style, `${KAL(style)}-x`, { exclude: EXCLUDE_TEST });
    assert.ok(c.complete);
    for (const ch of EXCLUDE_TEST) assert.equal((L.templates.name[ch] || []).length, 0, `Zeichen ${ch} nicht gelernt`);
    const R = regionsOf(style);
    const rng = new Rng(`${TEST(style)}-x-noise`);
    const { states } = handSequence(`${TEST(style)}-x`, 60, { hold: 1, names: true });
    const m = { withX: 0, withXrec: 0, other: 0, otherOk: 0 };
    for (const st of states) {
      if (!st.names.some((n) => n && [...n].some((ch) => EXCLUDE_TEST.includes(ch)))) continue;
      const img = render(style, st, rng);
      st.names.forEach((n, i) => {
        if (!n) return;
        const r = recognizeName(img, R.names[i], L);
        if ([...n].some((ch) => EXCLUDE_TEST.includes(ch))) { m.withX++; if (r.state === 'erkannt') m.withXrec++; } else { m.other++; if (r.state === 'erkannt' && r.name === n) m.otherOk++; }
      });
    }
    console.log(`# Namen ${style} N4: ${m.withX} Namen mit nicht kalibrierten Zeichen, davon als Name erkannt ${m.withXrec}; übrige Namen richtig ${m.otherOk}/${m.other}`);
    assert.ok(m.withX >= 50, 'genug Prüffälle');
    assert.equal(m.withXrec, 0, 'N4');
  });
}

test('Namen N6: Profil eines Stils gibt auf Bildern des anderen keine Namen aus', () => {
  const rng = new Rng('n6');
  const { states } = handSequence('n6', 4, { names: true });
  for (const [a, b] of [['A', 'B'], ['B', 'A']]) for (const st of states) {
    const res = recognizeFrame(render(b, st, rng), getLayout(a));
    assert.equal(res.layout, 'unpassend');
    assert.deepEqual(res.names, []);
  }
});

test('Namen: Profilprüfung (Whitelist, Längen, Grenzen)', () => {
  const ok = exportLayout(getLayout('A'));
  const len = GLYPH.name[0] * GLYPH.name[1];
  const bad = [
    { ...ok, templates: { ...ok.templates, name: { '#': [Array(len).fill(0)] } } },
    { ...ok, templates: { ...ok.templates, name: { ab: [Array(len).fill(0)] } } },
    { ...ok, templates: { ...ok.templates, name: { a: [Array(len - 1).fill(0)] } } },
    { ...ok, templates: { ...ok.templates, name: { a: Array(13).fill(Array(len).fill(0)) } } },
    { ...ok, templates: { ...ok.templates, name: [] } },
    { ...ok, nameFrame: { h: 2 } },
    { ...ok, nameFrame: { h: 0.05, base: -1 } },
    { ...ok, regions: { ...ok.regions, seats: [{ name: { x: 0.9, y: 0, w: 0.2, h: 0.1 } }] } },
  ];
  for (const b of bad) assert.throws(() => validateLayout(JSON.parse(JSON.stringify(b))));
  const back = validateLayout(JSON.parse(JSON.stringify(ok)));
  assert.equal(Object.keys(back.templates.name).length, NAME_CHARS.length);
  assert.deepEqual(back.nameFrame, ok.nameFrame);
  // Namensfelder ohne gelernte Zeichen: Profil nicht vollständig kalibriert
  const L = validateLayout(JSON.parse(JSON.stringify({ ...ok, templates: { ...ok.templates, name: {} } })));
  assert.ok(layoutStatus(L).missing.includes('Namenszeichen'));
});

test('Namen: Beschriftung wird geprüft, ohne Vorlagen „unsicher“, leeres Feld „leer“', () => {
  assert.ok(isValidName('Spieler_7.b-x') && isValidName('Player 1') && !isValidName('a  b') && !isValidName(' a') && !isValidName('a ') && !isValidName('') && !isValidName('ä') && !isValidName('x'.repeat(25))); // 0.5.0: einzelne Leerzeichen erlaubt
  const R = regionsOf('A');
  const st = { hero: [], board: [], pot: null, stacks: [], names: ['Abc', null], nameJit: [[0, 0], [0, 0]] };
  const img = render('A', st, new Rng(3));
  const L = newLayout({ id: 'x', trainer: 'x', seats: 2 });
  assert.equal(recognizeName(img, R.names[0], L).state, 'unsicher');
  assert.equal(recognizeName(img, R.names[1], L).state, 'leer');
  assert.throws(() => learnName(img, R.names[0], 'Abcd', L), /passen nicht/);
  assert.throws(() => learnName(img, R.names[0], 'A  c', L), /Ungültiger Name/);
  learnName(img, R.names[0], 'Abc', L);
  const r = recognizeName(img, R.names[0], L);
  assert.equal(r.state, 'erkannt'); assert.equal(r.name, 'Abc');
  // nicht gelerntes Zeichen in einem sonst bekannten Namen
  const img2 = render('A', { ...st, names: ['Abd', null] }, new Rng(4));
  assert.equal(recognizeName(img2, R.names[0], L).state, 'unsicher');
});

test('V5-N7 Namen mit Leerzeichen (z. B. „Player 1“): Lücke gelernt, erkannt; ohne Leerzeichen-Beschriftung keine Leerzeichen', async () => {
  const { render, regionsOf, calibrateSynthetic } = await import('../vision/synth.js');
  const { Rng } = await import('../../src/core/rng.js');
  const { learnName: ln, recognizeName: rn } = await import('../../src/vision/recognize.js');
  for (const style of ['A', 'B']) {
    const L = calibrateSynthetic(style, `kal-${style}`), R = regionsOf(style), rng = new Rng(`sp-${style}`);
    const img = (names) => render(style, { hero: [], board: [], pot: null, stacks: [], names, nameJit: [[0, 0], [0, 0]] }, rng);
    ln(img(['Player 1', 'Human Player']), R.names[0], 'Player 1', L);
    ln(img(['Player 1', 'Human Player']), R.names[1], 'Human Player', L);
    for (const n of ['Player 1', 'Human Player', 'Play 1']) {
      const r = rn(img([n, null]), R.names[0], L);
      if ([...n.replace(/ /g, '')].every((c) => 'PlayerHumn1 '.includes(c))) assert.equal(r.name, n, `${style}: ${n} → ${r.name ?? r.state}`);
    }
  }
});
