// 0.5.0: abschließende Testgruppe test6 (tools/pools-0.5-final.js, getrennt verwaltet). Prüft Trennung von allen bisherigen
// Pools (einschließlich test5) und den ML-Gruppen von Modul F, Abstand zu bisherigen Gegnern (keine nahen Duplikate), die
// Zusammensetzung, neue Instanzen je Tisch und die Regelkonformität im Simulator.
// Verwendet keine Strategie-Engine von PAI und erzeugt keine PAI-Ergebnisse auf test6 (Held ist der Simulator-Bot).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POOLS } from '../../tools/strategy-pools.js';
import { POOLS03, LINEUPS03 } from '../../tools/pools-0.3.js';
import { POOLS04, LINEUPS04 } from '../../tools/pools-0.4.js';
import { TEST5, TEST5_LINEUPS } from '../../tools/pools-0.4-final.js';
import { TEST6, TEST6_LINEUPS } from '../../tools/pools-0.5-final.js';
import { datasetConfig } from '../../tools/ml/config.js';
import { fresh04Players } from '../../tools/ml/analysis-04.js';
import { EquityBot, PolarBot, TiltBot, SprBot, MimicBot, FAMILIES } from '../../src/sim/families.js';
import { makeParams, PLAYER_TYPES } from '../../src/sim/players.js';
import { generate } from '../../src/sim/generate.js';

const take = (pool, n) => [...Array(n)].flatMap((_, t) => pool(t));
const NEW = take(TEST6, TEST6_LINEUPS);

// Alle bisherigen Spieler: POOLS (dev 1, devshift 1, test 2, test2 2 Besetzungen), POOLS03/POOLS04 laut LINEUPS03/LINEUPS04,
// test5, ML-Spielerlisten aller Modi von tools/ml/config.js (main, unseen, behavior, shift, calib, testNew) und fresh04
const OLD = {
  dev: take(POOLS.dev, 1), devshift: take(POOLS.devshift, 1), test: take(POOLS.test, 2), test2: take(POOLS.test2, 2),
  ...Object.fromEntries(Object.entries(LINEUPS03).map(([k, n]) => [k, take(POOLS03[k], n)])),
  ...Object.fromEntries(Object.entries(LINEUPS04).map(([k, n]) => [k, take(POOLS04[k], n)])),
  test5: take(TEST5, TEST5_LINEUPS),
  'ml-fresh04': fresh04Players(),
};
for (const mode of ['final', 'dev', 'tiny', 'v03']) {
  for (const [g, v] of Object.entries(datasetConfig(mode))) if (v && Array.isArray(v.players)) OLD[`ml-${mode}-${g}`] = v.players;
}
const OLD_ALL = Object.values(OLD).flat();

/** Kanonisches JSON (Schlüssel sortiert): Signaturen unabhängig von der Schreibreihenfolge. */
const canon = (x) => (Array.isArray(x) ? `[${x.map(canon).join(',')}]` : x && typeof x === 'object' ? `{${Object.keys(x).sort().map((k) => `${JSON.stringify(k)}:${canon(x[k])}`).join(',')}}` : JSON.stringify(x ?? null));
/** Rohsignatur {type|family, params, shiftTo, shiftAt}. */
const sig = (p) => canon({ t: p.type || p.family || null, p: p.params || {}, s: p.shiftTo || null, a: p.shiftAt || null });
/** Wirksame Parameter nach Auflösung der Standardwerte; null für eigene Fabriken (drift/flipFlop), die nicht auflösbar sind. */
const CTOR = { eq: EquityBot, polar: PolarBot, tilt: TiltBot, spr: SprBot, mimic: MimicBot };
function resolved(p) {
  if (p.family) return { kind: p.family, v: new CTOR[p.family](p.params || {}, null).p };
  if (p.type === 'random') return { kind: 'random', v: p.probs || null };
  if (!p.type && p.agent) return null;
  const v = { base: makeParams(p.type || 'tag', p.params || {}) };
  if (p.shiftTo) { v.shiftAt = p.shiftAt; v.shifted = makeParams(p.shiftTo.type || p.type || 'tag', p.shiftTo.params || {}); }
  return { kind: `param:${p.type || 'tag'}${p.shiftTo ? `>${p.shiftTo.type || p.type || 'tag'}` : ''}`, v };
}
/** Wirksame Signatur (verhaltensgleiche Spieler haben dieselbe Signatur). */
const eff = (p) => { const r = resolved(p); return r && `${r.kind}:${canon(r.v)}`; };
/** Zahlenwerte flach (Pfad → Zahl) und alle übrigen Werte als kanonische Zeichenkette. */
function flat(x, path = '', num = {}, rest = []) {
  if (typeof x === 'number') num[path] = x;
  else if (x && typeof x === 'object' && !Array.isArray(x)) for (const k of Object.keys(x).sort()) flat(x[k], `${path}.${k}`, num, rest);
  else rest.push(`${path}=${canon(x)}`);
  return { num, rest: rest.join('|') };
}
/** Größter relativer Unterschied zweier Spieler derselben Art (Infinity bei anderer Art oder anderen Nicht-Zahlenwerten). */
function distance(a, b) {
  const A = resolved(a), B = resolved(b);
  if (!A || !B || A.kind !== B.kind) return Infinity;
  const fa = flat(A.v), fb = flat(B.v);
  if (fa.rest !== fb.rest || canon(Object.keys(fa.num)) !== canon(Object.keys(fb.num))) return Infinity;
  let d = 0;
  for (const k of Object.keys(fa.num)) { const x = fa.num[k], y = fb.num[k]; d = Math.max(d, Math.abs(x - y) / Math.max(Math.abs(x), Math.abs(y), 0.1)); }
  return d;
}
const NEAR = 0.1; // mindestens ein wirksamer Parameter weicht um ≥ 10 % (relativ, Bezugsgröße mindestens 0,1) ab
const prefixOf = (xs) => xs.reduce((a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return a.slice(0, i); });

test('V5-P1 test6: 10 Besetzungen à 5 Gegner, 50 eindeutige neue Spieler-IDs mit eigenem Präfix', () => {
  assert.equal(TEST6_LINEUPS, 10);
  for (let t = 0; t < TEST6_LINEUPS; t++) assert.equal(TEST6(t).length, 5, `Besetzung ${t}`);
  const ids = NEW.map((p) => p.id);
  assert.equal(ids.length, 50);
  assert.equal(new Set(ids).size, 50);
  assert.ok(!ids.includes('hero'));
  const old = new Set(OLD_ALL.map((p) => p.id));
  assert.ok(old.size > 400, `bisherige Spieler: ${old.size}`);
  for (const id of ids) assert.ok(!old.has(id), id);
  const pre = prefixOf(ids);
  assert.ok(pre.length >= 2, 'gemeinsames Präfix');
  for (const id of old) assert.ok(!id.startsWith(pre), `Präfix bereits verwendet: ${id}`);
  assert.deepEqual(TEST6(13).map((p) => p.id), TEST6(3).map((p) => p.id));
});

test('V5-P1 test6: keine Signatur aus POOLS, POOLS03, POOLS04, test5 oder den ML-Gruppen (roh und nach Standardwerten)', () => {
  const rawOld = new Set(OLD_ALL.map(sig));
  const effOld = new Set(OLD_ALL.map(eff).filter(Boolean));
  for (const p of NEW) {
    assert.ok(!rawOld.has(sig(p)), `Rohsignatur ${p.id}`);
    const e = eff(p);
    assert.ok(e, p.id);
    assert.ok(!effOld.has(e), `wirksame Signatur ${p.id}`);
  }
  // auch innerhalb von test6 kein Spieler doppelt
  assert.equal(new Set(NEW.map(eff)).size, 50);
});

test('V5-P1 test6: keine nahen Duplikate bisheriger Gegner oder untereinander (wirksame Parameter)', () => {
  for (const p of NEW) {
    for (const q of OLD_ALL) { const d = distance(p, q); assert.ok(d >= NEAR, `${p.id} ≈ ${q.id} (Abstand ${d.toFixed(3)})`); }
    for (const q of NEW) if (q !== p) { const d = distance(p, q); assert.ok(d >= NEAR, `${p.id} ≈ ${q.id} (Abstand ${d.toFixed(3)})`); }
  }
});

test('V5-P1 test6: Zusammensetzung (alle Familien und ParamAgent-Typen mehrfach, veränderliche Gegner, tighte Besetzung)', () => {
  const fam = Object.fromEntries(FAMILIES.map((f) => [f, NEW.filter((p) => p.family === f).length]));
  for (const f of FAMILIES) assert.ok(fam[f] >= 2, `Familie ${f}: ${fam[f]}`);
  const types = Object.keys(PLAYER_TYPES);
  for (const ty of types) { const n = NEW.filter((p) => !p.family && p.type === ty).length; assert.ok(n >= 2, `Typ ${ty}: ${n}`); }
  assert.equal(NEW.filter((p) => !p.family).every((p) => types.includes(p.type)), true);
  assert.ok(NEW.filter((p) => p.shiftTo && p.shiftAt > 0 && p.shiftAt <= 1500).length >= 2, 'Strategiewechsel');
  for (const p of NEW.filter((x) => x.shiftTo)) assert.notEqual(eff({ ...p, shiftTo: null }), eff(p), p.id);
  const tight = (p) => (p.family ? (p.family === 'eq' ? (p.params.open ?? 0.22) <= 0.2 : ['nit', 'tag'].includes(p.params.type)) : ['nit', 'tag'].includes(p.type));
  assert.ok([...Array(TEST6_LINEUPS)].some((_, t) => TEST6(t).filter(tight).length >= 4), 'Besetzung mit überwiegend tighten Gegnern');
  for (let t = 0; t < TEST6_LINEUPS; t++) {
    const L = TEST6(t);
    assert.ok(L.some((p) => p.family) && L.some((p) => !p.family), `Besetzung ${t}`);
    assert.ok(new Set(L.map((p) => p.family || p.type)).size >= 4, `Besetzung ${t}`);
  }
});

test('V5-P1 test6: zustandsbehaftete Gegner beginnen an jedem Tisch neu', () => {
  for (let t = 0; t < TEST6_LINEUPS; t++) {
    const a = TEST6(t), b = TEST6(t + TEST6_LINEUPS);
    for (let i = 0; i < 5; i++) assert.notEqual(a[i], b[i]);
    for (let i = 0; i < 5; i++) {
      if (!a[i].family) continue;
      const x = a[i].agent(null);
      assert.equal(a[i].agent(null), x, `${a[i].id}: Instanz bleibt innerhalb eines Tisches erhalten`);
      if (a[i].family === 'tilt') { x.handEnd({ net: -1000 * 100, bb: 100 }); assert.equal(x.tilted, true); }
      const y = b[i].agent(null);
      assert.notEqual(y, x, `${a[i].id}: neue Instanz je Tisch`);
      if (a[i].family === 'tilt') assert.equal(y.tilted, false, `${a[i].id}: kein Tilt-Zustand vom anderen Tisch`);
      if (a[i].family === 'mimic') assert.deepEqual([y.agg, y.tot, y.seen.size], [1, 4, 0]);
    }
  }
});

test('V5-P1 test6: je Besetzung 200 Hände im Simulator (Held = Simulator-Bot) ohne Regelverstöße und Chip-Fehler', () => {
  for (let t = 0; t < TEST6_LINEUPS; t++) {
    const players = [{ id: 'hero', type: 'tag' }, ...TEST6(t)];
    const ids = players.map((p) => p.id);
    const r = generate({ seed: `v05-final-regel-${t}`, players, hands: 200, fixedTable: ids });
    assert.equal(r.stats.hands, 200, `Besetzung ${t}`);
    assert.equal(r.stats.violations, 0, `Regelverstöße Besetzung ${t}`);
    assert.equal(r.stats.chipErrors, 0, `Chip-Fehler Besetzung ${t}`);
    assert.equal(r.hands.length, 200);
    const acted = new Set();
    for (const h of r.hands) {
      assert.deepEqual(h.seats.map((s) => s.player).sort(), [...ids].sort());
      for (const s of h.seats) assert.ok(Number.isInteger(s.stack) && s.stack > 0);
      let paid = 0;
      for (const a of h.actions) {
        assert.ok(Number.isInteger(a.amount) && a.amount >= 0, `Betrag ${h.id}`);
        paid += a.amount;
        if (!['sb', 'bb', 'ante'].includes(a.type)) acted.add(h.seats.find((s) => s.seat === a.seat).player);
      }
      const won = Object.values(h.result.collected).reduce((x, y) => x + y, 0);
      assert.equal(won, paid, `Chips erhalten ${h.id}`);
    }
    for (const id of ids) assert.ok(acted.has(id), `${id} handelt`);
  }
});
