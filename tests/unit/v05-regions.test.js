// Modul 06 – reine Funktionen des grafischen Kalibrierungsassistenten (src/vision/regions.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeRect, rectFromPoints, toPixelRect, fromPixelRect, subToParent, parentToSub, hitTest, moveRect, resizeRect, nudge, centeredRect,
  regionTypes, getRegion, setRegion, addSeat, listRegions, nextFreeType, STEPS, stepStatus, progress, frameReport, summarizeReports, sampleFrames, kindOf, MIN_SIZE,
} from '../../src/vision/regions.js';
import { newLayout, validateLayout, exportLayout } from '../../src/vision/layout.js';
import { calibrateSynthetic, calibrateNames, render, handSequence } from '../vision/synth.js';
import { recognizeFrame } from '../../src/vision/recognize.js';
import { Rng } from '../../src/core/rng.js';

const near = (a, b, e = 1e-4) => ['x', 'y', 'w', 'h'].every((k) => Math.abs(a[k] - b[k]) <= e);

test('Regionen: Normalisierung auf 0..1, Mindestgröße, negative Breite', () => {
  assert.deepEqual(normalizeRect({ x: 0.2, y: 0.3, w: 0.1, h: 0.2 }), { x: 0.2, y: 0.3, w: 0.1, h: 0.2 });
  assert.ok(near(normalizeRect({ x: 0.5, y: 0.5, w: -0.2, h: -0.1 }), { x: 0.3, y: 0.4, w: 0.2, h: 0.1 }));
  const big = normalizeRect({ x: -0.5, y: 0.9, w: 2, h: 0.5 });
  assert.ok(big.x >= 0 && big.y >= 0 && big.x + big.w <= 1 && big.y + big.h <= 1);
  assert.equal(normalizeRect({ x: 0.1, y: 0.1, w: 0, h: 0 }).w, MIN_SIZE);
  assert.throws(() => normalizeRect({ x: NaN, y: 0, w: 1, h: 1 }));
  assert.throws(() => normalizeRect(null));
  // Ergebnis besteht immer die strenge Profilprüfung
  for (const r of [{ x: 0.99999, y: 0.99999, w: 0.5, h: 0.5 }, { x: 0, y: 0, w: 1, h: 1 }, { x: 0.33333333, y: 0.6666666, w: 0.33333334, h: 0.3333334 }]) {
    const n = normalizeRect(r);
    assert.ok(n.x + n.w <= 1.0001 && n.y + n.h <= 1.0001 && n.w > 0 && n.h > 0, JSON.stringify(n));
  }
});

test('Regionen: Rechteck aus zwei Punkten (jede Zugrichtung), Pixelumrechnung, Teilrechtecke', () => {
  const a = rectFromPoints({ x: 100, y: 50 }, { x: 300, y: 150 }, 800, 500);
  const b = rectFromPoints({ x: 300, y: 150 }, { x: 100, y: 50 }, 800, 500);
  assert.deepEqual(a, b);
  assert.ok(near(a, { x: 0.125, y: 0.1, w: 0.25, h: 0.2 }));
  assert.equal(rectFromPoints({ x: 10, y: 10 }, { x: 11, y: 40 }, 800, 500), null, 'zu klein');
  const c = rectFromPoints({ x: -50, y: -50 }, { x: 900, y: 600 }, 800, 500);
  assert.deepEqual(c, { x: 0, y: 0, w: 1, h: 1 });
  assert.ok(near(fromPixelRect(toPixelRect(a, 800, 500), 800, 500), a));
  const outer = { x: 0.2, y: 0.4, w: 0.1, h: 0.2 }, inner = { x: 0.1, y: 0.5, w: 0.4, h: 0.25 };
  assert.ok(near(parentToSub(outer, subToParent(outer, inner)), inner));
});

test('Regionen: Treffer-Test bevorzugt Griffe des gewählten und das kleinste Rechteck', () => {
  const items = [{ key: 'big', rect: { x: 0, y: 0, w: 0.5, h: 0.5 } }, { key: 'small', rect: { x: 0.1, y: 0.1, w: 0.1, h: 0.1 } }];
  assert.deepEqual(hitTest(items, 120, 70, 800, 500), { key: 'small', handle: 'move' });
  assert.deepEqual(hitTest(items, 300, 200, 800, 500), { key: 'big', handle: 'move' });
  assert.equal(hitTest(items, 700, 400, 800, 500), null);
  // Ecke unten rechts des gewählten großen Rechtecks (400, 250)
  assert.deepEqual(hitTest(items, 402, 248, 800, 500, { selected: 'big' }), { key: 'big', handle: 'se' });
  assert.deepEqual(hitTest(items, 200, 1, 800, 500, { selected: 'big' }), { key: 'big', handle: 'n' });
  assert.deepEqual(hitTest(items, 80, 90, 800, 500, { selected: 'small' }), { key: 'small', handle: 'w' });
  // ohne Auswahl keine Griffe
  assert.deepEqual(hitTest(items, 402, 248, 800, 500), null);
});

test('Regionen: Verschieben und Größe ändern bleiben im Rahmen', () => {
  const r = { x: 0.8, y: 0.8, w: 0.1, h: 0.1 };
  assert.ok(near(moveRect(r, 0.5, 0.5), { x: 0.9, y: 0.9, w: 0.1, h: 0.1 }));
  assert.ok(near(moveRect(r, -2, -2), { x: 0, y: 0, w: 0.1, h: 0.1 }));
  assert.ok(near(resizeRect(r, 'se', 0.5, 0.5), { x: 0.8, y: 0.8, w: 0.2, h: 0.2 }));
  assert.ok(near(resizeRect(r, 'nw', -0.1, -0.2), { x: 0.7, y: 0.6, w: 0.2, h: 0.3 }));
  const tiny = resizeRect(r, 'e', -1, 0);
  assert.ok(tiny.w >= MIN_SIZE && Math.abs(tiny.x - 0.8) < 1e-9, 'gegenüberliegende Kante bleibt');
  assert.ok(near(resizeRect(r, 'n', 0, 0.05), { x: 0.8, y: 0.85, w: 0.1, h: 0.05 }));
});

test('Regionen: Tastatur – Pfeile verschieben, mit Strg Größe ändern, Schrittweite in Pixeln', () => {
  const r = { x: 0.5, y: 0.5, w: 0.1, h: 0.1 };
  assert.ok(near(nudge(r, 'ArrowRight', { W: 800, H: 500 }), { x: 0.5 + 1 / 800, y: 0.5, w: 0.1, h: 0.1 }));
  assert.ok(near(nudge(r, 'ArrowUp', { step: 10, W: 800, H: 500 }), { x: 0.5, y: 0.48, w: 0.1, h: 0.1 }));
  assert.ok(near(nudge(r, 'ArrowRight', { resize: true, step: 8, W: 800, H: 500 }), { x: 0.5, y: 0.5, w: 0.11, h: 0.1 }));
  assert.ok(near(nudge(r, 'ArrowUp', { resize: true, step: 5, W: 800, H: 500 }), { x: 0.5, y: 0.5, w: 0.1, h: 0.09 }));
  assert.equal(nudge(r, 'Enter'), null);
  const c = centeredRect(0.2, 0.1);
  assert.ok(near(c, { x: 0.4, y: 0.45, w: 0.2, h: 0.1 }));
});

test('Regionen: Bereichstypen, Setzen und Löschen im Profil, Profil bleibt gültig', () => {
  const L = newLayout({ id: 'p', trainer: 't', seats: 2 });
  const keys = regionTypes(L).map((t) => t.key);
  for (const k of ['check:0', 'hero:0', 'hero:1', 'board:0', 'board:4', 'pot', 'seat:0:stack', 'seat:0:name', 'seat:1:name', 'card.rank', 'card.suit']) assert.ok(keys.includes(k), k);
  assert.equal(kindOf('seat:1:name'), 'name'); assert.equal(kindOf('seat:1:stack'), 'number'); assert.equal(kindOf('board:2'), 'card');
  // Board lückenlos: board:3 auf leerem Board landet auf board:0
  assert.equal(setRegion(L, 'board:3', { x: 0.1, y: 0.1, w: 0.05, h: 0.1 }), 'board:0');
  setRegion(L, 'board:1', { x: 0.2, y: 0.1, w: 0.05, h: 0.1 });
  setRegion(L, 'hero:0', { x: 0.4, y: 0.7, w: 0.05, h: 0.1 });
  setRegion(L, 'pot', { x: 0.4, y: 0.3, w: 0.2, h: 0.05 });
  setRegion(L, 'seat:1:name', { x: 0.7, y: 0.05, w: 0.2, h: 0.05 });
  setRegion(L, 'check:0', { x: 0, y: 0.9, w: 0.05, h: 0.05 });
  assert.equal(listRegions(L).length, 6);
  assert.deepEqual(listRegions(L, ['name']).map((r) => r.key), ['seat:1:name']);
  setRegion(L, 'board:0', null);
  assert.equal(L.regions.board.length, 1);
  assert.ok(near(getRegion(L, 'board:0'), { x: 0.2, y: 0.1, w: 0.05, h: 0.1 }), 'nachgerückt');
  // Prüfpunkt geändert → gelernte Farbe verfällt
  L.checks = [{ rect: getRegion(L, 'check:0'), color: [1, 2, 3], tol: 40 }];
  setRegion(L, 'check:0', { x: 0.01, y: 0.9, w: 0.05, h: 0.05 });
  assert.equal(L.checks.length, 0);
  assert.throws(() => setRegion(L, 'seat:5:name', { x: 0, y: 0, w: 0.1, h: 0.1 }), /Sitz 6/);
  assert.throws(() => setRegion(L, 'card.rank', null));
  assert.equal(addSeat(L), 2);
  setRegion(L, 'card.rank', { x: 0, y: 0, w: 0.5, h: 0.4 });
  assert.doesNotThrow(() => validateLayout(JSON.parse(JSON.stringify(exportLayout(L)))));
  assert.equal(nextFreeType(L, ['card']), 'hero:1');
  assert.equal(nextFreeType(L, ['card'], 'hero:1'), 'board:1');
});

test('Regionen: Schrittstand des Assistenten und Kontrollbericht (synthetisch, Stil A)', () => {
  const E = newLayout({ id: 'p', trainer: 't', seats: 2 });
  assert.equal(STEPS.length, 8);
  assert.deepEqual(STEPS.map((s) => s.id), ['checks', 'cards', 'face', 'learn', 'numbers', 'names', 'actions', 'control']);
  assert.equal(stepStatus(E, 'checks').done, false);
  assert.equal(stepStatus(E, 'names').done, true, 'ohne Namensfelder optional erledigt');
  assert.equal(progress(E), 3); // Zahlen, Namen, Aktionen (optional, keine Bereiche)
  const L = calibrateSynthetic('A', 'kal-A');
  for (const s of STEPS) assert.equal(stepStatus(L, s.id).done, true, s.id);
  L.regions.seats[0].name = { x: 0.05, y: 0.06, w: 0.2, h: 0.05 };
  assert.deepEqual(stepStatus(L, 'names').missing, ['Namenszeichen']);
  assert.equal(stepStatus(L, 'control').done, false);
  calibrateNames(L, 'A', 'kaln-A', { per: 1 });
  assert.equal(stepStatus(L, 'names').done, true);
  const rng = new Rng('regions-report');
  const st = handSequence('regions-report', 1, { names: true }).states[3];
  const rep = frameReport(recognizeFrame(render('A', st, rng), L), L);
  assert.ok(rep.some((e) => e.key === 'hero:0') && rep.some((e) => e.key === 'seat:0:name') && rep.some((e) => e.key === 'pot'));
  assert.ok(rep.every((e) => ['erkannt', 'unsicher', 'leer'].includes(e.state)));
  const un = frameReport({ layout: 'unpassend', board: [], hero: [], pot: null, stacks: [], names: [] }, L);
  assert.equal(un[0].state, 'unpassend');
  const sum = summarizeReports([rep, un]);
  assert.equal(sum.unpassend, 1); assert.equal(sum.erkannt + sum.unsicher + sum.leer, rep.length);
  assert.deepEqual(sampleFrames(0), []); assert.deepEqual(sampleFrames(3), [0, 1, 2]); assert.deepEqual(sampleFrames(101, 5), [0, 25, 50, 75, 100]);
});
