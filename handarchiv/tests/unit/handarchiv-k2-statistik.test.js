// Korrekturrahmen K2 – Statistik: selektiv fehlende Beobachtungen (H3), Beurteilung mit Abdeckung (M2), echte Gelegenheiten (M3),
// Mehrfachprüfung und abhängige Entscheidungen (N1), Bericht nicht repräsentativ (H3-b).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Archive } from '../../src/archive/archive.js';
import { playerProfile, beurteilung, coverageIndex, coverageOf, styleOf } from '../../src/stats/profiles.js';
import { sessionReport } from '../../src/review/retro.js';
import { buildSheets } from '../../src/export/workbook.js';
import { assignIdentities, nsOf } from '../../src/identity/identity.js';
import { scriptHand, freigebenSynthetisch } from '../helpers.js';

const ENV = { id: 'stat', identitaet: 'stabil', freigegeben: true };
const t0 = Date.UTC(2026, 11, 7, 12);
const HEROS = ['AsAd', 'KsKc', '7s7d', '5s5d', '6s6d', '4c4d', '3c3d', '8s8h', 'TsTc', 'AcKh'];
function hand(i, sessionId) {
  // Du (Platz 0, Button) callt, Vera (SB) foldet, Kalle (BB) checkt – jede Hand mit anderen eigenen Karten (keine Dubletten)
  const h = scriptHand({ players: ['Du', 'Vera', 'Kalle'], ns: nsOf(ENV.id), id: `${sessionId}-h${i}`, ts: t0 + i * 60000, button: 0,
    script: [['call'], ['fold'], ['check'], ['next'], ['check'], ['check'], ['next'], ['check'], ['check'], ['next'], ['check'], ['check']],
    board: ['Qh', '9d', '8c', 'Jh', 'Th'], cards: { 0: HEROS[i % HEROS.length], 2: '2h2d' }, stacks: [10000 + i, 10000, 10000] }); // eigener Startstack je Hand: inhaltlich verschiedene Hände
  h.hero = 0; h.heroCards = HEROS[i % HEROS.length];
  h.source = { ...h.source, game: 1, hand: i, session: sessionId, time: { recordingStart: new Date(t0).toISOString() } };
  return h;
}

test('HA-ST1 H3/M2: selektiv fehlende Hände (nach eigenem Fold verloren) ⇒ Abdeckung 50 %, selektiv, keine Belastbarkeit, kein Stil, keine Muster, Schranken', async () => {
  const a = await Archive.open(join(mkdtempSync(join(tmpdir(), 'ha-st-')), 'h.sqlite'));
  await freigebenSynthetisch(a, ENV.id, ['rec'], { identitaet: 'stabil' });
  const sessionId = 'a'.repeat(16) + '-k1', players = new Map();
  const hands = Array.from({ length: 60 }, (_, i) => hand(i + 1, sessionId));
  for (const h of hands) for (const r of assignIdentities(h, ENV, sessionId)) players.set(r.key, { ...r, self: r.name === 'Du' });
  const keys = [...players.keys()];
  // 60 vollständige Hände (eigener Spieler im Pot) + 60 verworfene Hände nach eigenem Fold preflop (Spieler sicher anwesend)
  const rejected = Array.from({ length: 60 }, (_, i) => ({ game: 1, hand: 100 + i, tMs: 0, absMs: t0 + (100 + i) * 60000, anwesend: keys, situation: 'fold-preflop', reasons: ['Lücke im Textprotokoll'] }));
  const b = await a.beginAnalysis({ id: 'rec', chain: 'a'.repeat(64) }, 't');
  await a.ingestAnalysis({ recording: 'rec', chain: 'a'.repeat(64), frames: 10, unmatchedFrames: 0, status: 'ausgewertet', contexts: [{ index: 1, sessionId, env: ENV.id, startMs: 0, endMs: 1, absStart: t0, frames: 10,
    hands: hands.map((h) => ({ game: 1, hand: h, tMs: h.ts - t0, absMs: h.ts, anwesend: keys, situation: 'im-pot' })), partials: [], rejected, players: [...players.values()], quality: {}, notes: [], seatChanges: [] }] }, b.nr);
  const kalle = `${nsOf(ENV.id)}/Kalle`;
  const p = await playerProfile(a, kalle);
  assert.equal(p.coverage.anwesend, 120);
  assert.equal(p.coverage.beobachtet, 60);
  assert.equal(p.coverage.anteil, 0.5);
  assert.equal(p.coverage.selektion.selektiv, true);
  assert.match(p.coverage.selektion.grund, /nach eigenem Fold preflop 0 %, sonst 100 %/);
  assert.match(p.basic.vpip.reliability, /unsicher/);
  assert.equal(p.style.category, null);
  assert.match(p.style.text, /keine Einordnung/);
  assert.deepEqual(p.patterns, []);
  // Schranken: 60 nicht beobachtete anwesende Hände könnten Treffer oder Nicht-Treffer sein
  assert.deepEqual([p.basic.vpip.schranken.fehlend, p.basic.vpip.schranken.lo, p.basic.vpip.schranken.hi], [60, 0, 0.5]);
  // echte Gelegenheiten (M3): BB-Check preflop ist eine Entscheidung ohne offenen Einsatz; kein „bet“ gegen einen Einsatz
  assert.equal(p.basic.streets[0].ohneEinsatz, 60);
  assert.equal(p.basic.streets[0].check.x, 60);
  assert.match(p.basic.streets[1].check.reliability, /beschreibend/);
  // Bericht (H3-b): nur vollständige Hände ⇒ Vorbehalt
  const r = await sessionReport(a, sessionId);
  assert.equal(r.datengrundlage.repraesentativ, false);
  assert.equal(r.datengrundlage.abdeckung.nichtUebernommenNachSituation['fold-preflop'], 60);
  assert.match(r.beobachtet.vorbehalt, /nicht repräsentativ/);
  assert.ok(!/Untergrenze/.test(JSON.stringify(r)));
  // Export: Abdeckung und Selektion je Spieler, verlorene Hände nach Situation
  const sh = Object.fromEntries((await buildSheets(a)).map((s) => [s.name, s.rows]));
  const row = sh['Spielerübersicht'].find((x) => x.spieler === kalle);
  assert.equal(row.abdeckung, 0.5); assert.match(row.abdeckungHinweis, /Fisher/);
  assert.equal(sh['Datenqualität und Abdeckung'][0].verlorenNachFold, 60);
  await a.close();
});

test('HA-ST2 M2/N1: Beurteilung – 0/35 ist nie „belastbar“, Abdeckung und Selektion begrenzen, Entscheidungen nur beschreibend', () => {
  const ok = { bekannt: true, anteil: 1, selektiv: false };
  assert.notEqual(beurteilung(0, 35, ok), 'belastbar');
  assert.match(beurteilung(0, 35, ok), /seltenes Ereignis/);
  assert.equal(beurteilung(150, 300, ok), 'belastbar');
  assert.match(beurteilung(150, 300, { ...ok, anteil: 0.85 }), /unsicher \(Abdeckung 85 %\)/);
  assert.match(beurteilung(150, 300, { ...ok, selektiv: true }), /selektiv/);
  assert.match(beurteilung(150, 300, null), /Abdeckung unbekannt/);
  assert.match(beurteilung(150, 300, ok, { abhaengig: true }), /beschreibend/);
  // Gegenprüfung: Selektion nicht prüfbar und etwas fehlt ⇒ nie „belastbar“; vollständige Abdeckung ⇒ keine Selektion möglich
  assert.match(beurteilung(150, 300, { bekannt: true, anteil: 0.95, selektiv: null }), /Selektion nicht prüfbar/);
  assert.equal(beurteilung(150, 300, { bekannt: true, anteil: 1, selektiv: null }), 'belastbar');
  // Stil nur mit ausreichender, nicht selektiver Abdeckung
  assert.equal(styleOf([10, 100], [8, 100], { bekannt: true, anteil: 0.6, selektiv: false }).category, null);
  // Abdeckungsindex ohne Angaben (Daten vor Format /2) ⇒ unbekannt
  const idx = new Map(); idx.ohneAngabe = 5;
  assert.equal(coverageOf(idx, ['x']).bekannt, false);
  assert.equal(typeof coverageIndex, 'function');
});

test('HA-ST3 N2: Bruch an der Sitzungsgrenze ⇒ möglicher Identitätswechsel, Bruch innerhalb einer Sitzung ⇒ Verhaltensänderung', async () => {
  const { playerProfile: prof } = await import('../../src/stats/profiles.js');
  const { Rng } = await import('../../src/core/rng.js');
  const E = { id: 'n2', identitaet: 'stabil', freigegeben: true };
  const FOLD = [['raise', 300], ['fold'], ['fold']];
  const CALL = [['raise', 300], ['fold'], ['call'], ['next'], ['check'], ['check'], ['next'], ['check'], ['check'], ['next'], ['check'], ['check']];
  async function run(plan) {
    const a = await Archive.open(join(mkdtempSync(join(tmpdir(), 'ha-n2-')), 'h.sqlite'));
    await freigebenSynthetisch(a, E.id, plan.map((_, r) => `rec${r}`), { identitaet: 'stabil' });
    const rng = new Rng(7); let t = Date.UTC(2026, 11, 1, 12);
    for (const [r, sess] of plan.entries()) {
      const sid = `${String(r + 1).repeat(16)}-k1`, chain = String(r + 1).repeat(64), hands = [];
      for (let i = 1; i <= sess.n; i++) {
        t += 60000;
        const h = scriptHand({ players: ['Du', 'Nils', 'Kalle'], ns: nsOf(E.id), id: `${sid}-h${i}`, ts: t, button: 0, script: rng.float() < sess.p(i) ? CALL : FOLD, board: ['Ah', 'Kd', '7c', '2s', '9h'], cards: { 0: 'QsQd', 2: 'JcTc' } });
        h.hero = 0; h.source = { ...h.source, game: 1, hand: i, session: sid, time: { recordingStart: new Date(t - 1000).toISOString() } };
        hands.push(h);
      }
      const seen = new Map(); for (const h of hands) for (const x of assignIdentities(h, E, sid)) seen.set(x.key, { ...x, self: x.name === 'Du' });
      const b = await a.beginAnalysis({ id: `rec${r}`, chain }, 't');
      await a.ingestAnalysis({ recording: `rec${r}`, chain, frames: 1, unmatchedFrames: 0, status: 'ausgewertet', contexts: [{ index: 1, sessionId: sid, env: E.id, startMs: 0, endMs: 1, absStart: hands[0].ts - 1000, frames: 1,
        hands: hands.map((h) => ({ game: 1, hand: h, tMs: 0, absMs: h.ts })), partials: [], rejected: [], players: [...seen.values()], quality: {}, notes: [], seatChanges: [] }] }, b.nr);
      t += 86400000;
    }
    const p = await prof(a, `${nsOf(E.id)}/Kalle`);
    await a.close();
    return { v: p.changes.results.find((x) => x.stat === 'vpip'), p };
  }
  const f1 = await run([{ n: 80, p: () => 0.1 }, { n: 80, p: () => 0.7 }]);
  assert.equal(f1.v.changed, true);
  assert.match(f1.v.art, /Sitzungsgrenze – möglicher Identitätswechsel/);
  assert.match(f1.p.pruefung, /anderer Computerspieler/);
  const f2 = await run([{ n: 160, p: (i) => (i <= 80 ? 0.1 : 0.7) }]);
  assert.equal(f2.v.changed, true);
  assert.equal(f2.v.art, 'Verhaltensänderung innerhalb einer Sitzung');
});

test('HA-ST4 Gegenprüfung: Situation in verworfenen Händen – Blind allein ist keine Entscheidung (Fold in der Lücke ⇒ unbekannt)', async () => {
  const { situationOf } = await import('../../src/pipeline/analyze.js');
  const du = new Set(['Du']);
  assert.equal(situationOf([{ name: 'Du', act: 'bb', street: 0 }, { name: 'Vera', act: 'call', street: 0 }], du), 'unbekannt', 'früher „im-pot“');
  assert.equal(situationOf([{ name: 'Du', act: 'sb', street: 0 }, { name: 'Du', act: 'fold', street: 0 }], du), 'fold-preflop');
  assert.equal(situationOf([{ name: 'Du', act: 'call', street: 0 }, { name: 'Du', act: 'fold', street: 1 }], du), 'im-pot');
  assert.equal(situationOf([{ name: 'Vera', act: 'put', street: 0 }], du), 'unbekannt');
});
