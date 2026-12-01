// 0.5.0 – Regression H0a: Die Stichprobenziehung darf bei verträglichen Lagen nicht abbrechen, bei unverträglichen Ranges
// muss sie die Lockerung ausdrücklich melden und darf das Ergebnis der Zurückweisungsstichprobe sonst nicht verändern.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { _sampleForTest as sample, _sampleSirForTest as sampleSir, SamplingError } from '../../src/strategy/engine.js';
import { Range } from '../../src/math/ranges.js';
import { parseCards } from '../../src/core/cards.js';
import { Rng } from '../../src/core/rng.js';

const view = (hole, board) => ({ hole: parseCards(hole), board: parseCards(board) });
const disjoint = (S, known) => S.every((s) => {
  const cs = [...known, ...s.vh.flatMap((c) => [c.a, c.b])];
  return new Set(cs).size === cs.length;
});

test('V5-S1 normale Lage: unverändert Zurückweisung, keine Lockerung', () => {
  const v = view('AhKh', 'Qs7d2c');
  const vill = [{ seat: 1 }, { seat: 2 }];
  const S = sample(v, vill, { 1: Range.parse('22+,A2s+,KTo+'), 2: Range.all() }, 300, new Rng(5));
  assert.equal(S.length, 300);
  assert.equal(S.diag.method, 'rejection');
  assert.deepEqual(S.diag.relaxed, []);
});

test('V5-S2 stark überlappende Ranges (4× nur AK, 2 AK möglich): kein Abbruch, SIR, exakt verträglich', () => {
  // Hero hält Ah, Board Ad Kc: übrig As, Ac, Kh, Kd, Ks ⇒ höchstens 2 disjunkte AK-Kombinationen, 4 Gegner unmöglich ⇒ Lockerung;
  // mit 2 Gegnern verträglich, Zurückweisung trifft aber selten
  const v = view('Ah2c', 'AdKc7s');
  const ak = Range.parse('AK');
  const vill2 = [{ seat: 1 }, { seat: 2 }];
  const S2 = sample(v, vill2, { 1: ak, 2: ak }, 200, new Rng(1));
  assert.equal(S2.length, 200);
  assert.ok(disjoint(S2, [...v.hole, ...v.board]));
  assert.deepEqual(S2.diag.relaxed, [], 'verträgliche Lage braucht keine Lockerung');
  for (const s of S2) for (const c of s.vh) assert.ok(ak.w[c.idx] > 0, 'nur Kombinationen aus der Range');
  const vill4 = [{ seat: 1 }, { seat: 2 }, { seat: 3 }, { seat: 4 }];
  const S4 = sample(v, vill4, { 1: ak, 2: ak, 3: ak, 4: ak }, 200, new Rng(1));
  assert.equal(S4.length, 200);
  assert.equal(S4.diag.method, 'sir');
  assert.ok(S4.diag.relaxed.length >= 2, 'Lockerung wird gemeldet');
  assert.ok(disjoint(S4, [...v.hole, ...v.board]));
});

test('V5-S3 Range durch bekannte Karten vollständig ausgeschlossen: Lockerung nur dieses Gegners', () => {
  const v = view('AhAs', 'AdAc5s'); // keine AA-Kombination mehr möglich
  const S = sample(v, [{ seat: 1 }, { seat: 2 }], { 1: Range.parse('AA'), 2: Range.parse('22+') }, 100, new Rng(3));
  assert.equal(S.length, 100);
  assert.deepEqual(S.diag.relaxed, [1]);
  assert.ok(disjoint(S, [...v.hole, ...v.board]));
});

test('V5-S4 SIR trifft die exakte Verteilung (2 Gegner, je AK)', () => {
  // Verträgliche Paare: aus As, Ac (A) und Kh, Kd, Ks (K): Gegner 1 nimmt A_i K_j, Gegner 2 das andere A und ein anderes K.
  // Exakt: alle 3·2·2 = 12 geordneten Paare (je 6 Kombinationen für G1) gleich wahrscheinlich ⇒ G1-Kombination gleichverteilt (1/6).
  const v = view('Ah2c', 'AdKc7s');
  const ak = Range.parse('AK');
  const S = sample(v, [{ seat: 1 }, { seat: 2 }], { 1: ak, 2: ak }, 6000, new Rng(11));
  const cnt = new Map();
  for (const s of S) cnt.set(s.vh[0].idx, (cnt.get(s.vh[0].idx) || 0) + 1);
  assert.equal(cnt.size, 6);
  for (const n of cnt.values()) assert.ok(Math.abs(n / 6000 - 1 / 6) < 0.03, `Anteil ${n / 6000}`);
});

test('V5-S6 SIR gewichtet richtig (asymmetrisch; Negativkontrolle: naive Sequenz ergäbe 1/2 statt 2/3)', () => {
  // G1 ∈ {AsKh, AcKh}, G2 ∈ {AsKd, AsKs, AcKd}. Exakt: G1 = AsKh ⇒ G2 nur AcKd (1); G1 = AcKh ⇒ G2 AsKd oder AsKs (2) ⇒ P(G1 = AcKh) = 2/3.
  const v = view('2c3d', '7h8h9s');
  const r1 = Range.parse('AsKh,AcKh'), r2 = Range.parse('AsKd,AsKs,AcKd');
  const known = [...v.hole, ...v.board];
  const S = sampleSir(v, [{ seat: 1 }, { seat: 2 }], { 1: r1, 2: r2 }, 6000, new Rng(4), known, 2);
  const acKh = Range.parse('AcKh').combos()[0].idx;
  const p = S.filter((s) => s.vh[0].idx === acKh).length / S.length;
  assert.ok(Math.abs(p - 2 / 3) < 0.03, `P = ${p}`);
  assert.ok(Math.abs(p - 1 / 2) > 0.1, 'Negativkontrolle: unterscheidet sich von der ungewichteten Sequenz');
  assert.ok(disjoint(S, known));
  assert.equal(S.diag.method, 'sir');
});

test('V5-S5 Fehlerklasse: SamplingError trägt Code, kein stilles Ergebnis', () => {
  const e = new SamplingError('x', {});
  assert.equal(e.code, 'SAMPLING_IMPOSSIBLE');
  assert.ok(e instanceof Error);
});

test('V5-S7 protokollierte H0a-Lage (test5, Tisch 79, Flop und Turn): Entscheidung statt Abbruch, minimale Lockerung', async () => {
  const { readFileSync } = await import('node:fs');
  const { decide } = await import('../../src/strategy/engine.js');
  const rev = (k, x) => (x && typeof x === 'object' && x.__map ? new Map(x.__map) : x && typeof x === 'object' && x.__set ? new Set(x.__set) : x);
  const lines = readFileSync(new URL('../fixtures/h0a-test5-tisch79.jsonl', import.meta.url), 'utf8').trim().split('\n').map((l) => JSON.parse(l, rev));
  assert.equal(lines.length, 2);
  for (const d of lines) {
    assert.match(d.err, /Keine gültigen Stichproben/, 'Fixture stammt aus dem Fehlerfall 0.4.0');
    for (const p of d.view.players) if (p.seat !== d.view.hero) assert.ok(!p.hole && !p.cards, 'keine verdeckten Gegnerkarten im Fixture');
    const r = decide(d.view, d.ctx);
    assert.ok(['check', 'bet', 'call', 'raise', 'fold'].includes(r.action.type));
    // nur die Variante „lo“ war unverträglich (3 Gegner nur mit Ass, 2 Asse übrig) – genau ein Gegner wird gelockert
    for (const vr of ['base', 'mean', 'hi']) assert.equal(r.sampling[vr].method, 'rejection');
    assert.equal(r.sampling.lo.method, 'sir');
    assert.equal(r.sampling.lo.relaxed.length, 1);
  }
});
