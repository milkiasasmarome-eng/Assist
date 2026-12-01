// PAI 0.6.0 – Programmunabhängigkeit (AP3): neutrale Handbildung, Textprotokoll mit der Grammatik eines erfundenen Trainers (ohne
// PokerTH-Adapter), Adapterverzeichnis meldet fehlende Adapter kontrolliert, Spieleridentität kollisionsfrei, Kern ohne Trainernamen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { buildHand } from '../../src/data/build-hand.js';
import { mergeWindows, segmentHands, handFromTextlog, resolveGrammar } from '../../src/vision/textlog.js';
import { handsFromTextlog } from '../../src/vision/textlog-run.js';
import { playerIdFor, legacyPlayerId } from '../../src/data/identity.js';
import { validateHand } from '../../src/data/hand.js';
import { loadAdapter, ADAPTERS } from '../../src/data/adapters/registry.js';

// Erfundener Trainer „Tischlein 3“ mit deutschem Protokoll – keinerlei Bezug zu PokerTH
const TISCHLEIN = Object.freeze({
  id: 'tischlein-3', label: 'Tischlein 3',
  street: /^\*\*\* (FLOP|TURN|RIVER) \*\*\*/, streetOf: (w) => ({ FLOP: 1, TURN: 2, RIVER: 3 })[w],
  notStreet: /€/, actionWords: /\b(setzt|zahlt|passt|schiebt|gewinnt|erhöht)\b/,
  rules: [
    [/^=== Partie (\d+) Spiel (\d+) ===$/, (m) => ({ kind: 'hand', game: +m[1], hand: +m[2] })],
    [/^(.+?): kleiner Blind (\d+)€$/, (m) => ({ kind: 'act', name: m[1], action: 'kleiner Blind', act: 'sb', amount: +m[2] })],
    [/^(.+?): großer Blind (\d+)€$/, (m) => ({ kind: 'act', name: m[1], action: 'großer Blind', act: 'bb', amount: +m[2] })],
    [/^(.+?): passt$/, (m) => ({ kind: 'act', name: m[1], action: 'passt', act: 'fold' })],
    [/^(.+?): schiebt$/, (m) => ({ kind: 'act', name: m[1], action: 'schiebt', act: 'check' })],
    [/^(.+?): zahlt (\d+)€$/, (m) => ({ kind: 'act', name: m[1], action: 'zahlt', act: 'call', amount: +m[2] })],
    [/^(.+?): setzt (\d+)€$/, (m) => ({ kind: 'act', name: m[1], action: 'setzt', act: 'put', amount: +m[2] })],
    [/^(.+?): gewinnt (\d+)€$/, (m) => ({ kind: 'act', name: m[1], action: 'gewinnt', act: 'win', amount: +m[2] })],
  ],
  timing: { stackWindowMs: 3000, dealerFrames: 6 },
});
const LOG = ['=== Partie 2 Spiel 5 ===', 'Anna Ö.: kleiner Blind 5€', 'Bernd: großer Blind 10€', 'Cem: zahlt 10€', 'Anna Ö.: zahlt 5€', 'Bernd: schiebt',
  '*** FLOP *** [Ah 7c 2d]', 'Anna Ö.: schiebt', 'Bernd: setzt 20€', 'Cem: passt', 'Anna Ö.: passt', 'Bernd: gewinnt 50€', '=== Partie 2 Spiel 6 ==='];
const frames = (lines) => { const out = []; for (let end = 3, f = 0; end <= lines.length; end += 2, f++) out.push({ frame: 1000 * (f + 1), lines: lines.slice(Math.max(0, end - 8), end) }); return out; };

test('V6-AD1 Textprotokoll eines anderen Trainers ohne PokerTH-Adapter: Hand regelgeprüft, Herkunft, Zeit relativ, eigener Spieler', () => {
  const [seg] = segmentHands(mergeWindows(frames(LOG), { grammar: TISCHLEIN }), { grammar: TISCHLEIN });
  assert.equal(seg.unparsed, 0);
  const r = handFromTextlog(seg, { stacks: [1000, 1000, 1000], button: 2, board: ['Ah', '7c', '2d'] }, { trainer: 'Tischlein 3', recording: 'abcdef0123456789', heroSeat: 2 });
  assert.ok(r.ok, JSON.stringify(r.reasons));
  assert.ok(validateHand(r.hand).ok);
  assert.equal(r.hand.source.ns, 'visuell-tischlein-3');
  assert.equal(r.hand.source.time.kind, 'recording-relative', 'kein erfundener absoluter Zeitpunkt');
  assert.equal(r.hand.hero, 2, 'eigener Platz laut Layoutprofil');
  assert.deepEqual(r.hand.seats.map((s) => s.name), ['Anna Ö.', 'Bernd', 'Cem']);
  assert.notEqual(r.hand.seats[0].player, 'Anna__', 'Sonderzeichen ohne Kollisionsform');
  // gleiche Kette über den Gesamtablauf (Bildangaben je Hand)
  const fr = frames(LOG).map((w) => ({ t: w.frame, lines: w.lines, res: { layout: 'passend', stacks: [{ state: 'erkannt', value: 1000 }, { state: 'erkannt', value: 1000 }, { state: 'erkannt', value: 1000 }], button: 2, board: [{ state: 'erkannt', card: 'Ah' }, { state: 'erkannt', card: '7c' }, { state: 'erkannt', card: '2d' }, { state: 'leer' }, { state: 'leer' }] } }));
  fr.unshift({ t: 500, lines: [], res: fr[0].res });
  const run = handsFromTextlog(fr, { trainer: 'Tischlein 3', recording: 'abcdef0123456789', grammar: TISCHLEIN, heroSeat: 2 });
  assert.equal(run.accepted.length, 1, JSON.stringify(run.rejected));
});

test('V6-AD2 Ohne Grammatik keine stille Vorgabe; nur einmal gelesener Name gilt als unsicher', () => {
  assert.throws(() => resolveGrammar(undefined), /Protokollgrammatik fehlt/);
  assert.throws(() => resolveGrammar('gibt-es-nicht'), /nicht verfügbar/);
  const once = [{ frame: 1000, lines: LOG.slice(0, 12) }]; // ein einziges Bild ⇒ jede Zeile nur einmal gelesen
  const [seg] = segmentHands(mergeWindows(once, { grammar: TISCHLEIN }), { grammar: TISCHLEIN });
  const r = handFromTextlog(seg, { stacks: [1000, 1000, 1000], button: 2, board: ['Ah', '7c', '2d'] }, { trainer: 'T', recording: 'abc' });
  assert.ok(!r.ok); assert.match(r.reasons[0], /unsicher gelesen/);
  // anderer Name auf einem in der Partie belegten Platz ⇒ zurückgestellt, nicht geraten
  const [seg2] = segmentHands(mergeWindows(frames(LOG), { grammar: TISCHLEIN }), { grammar: TISCHLEIN });
  const r2 = handFromTextlog(seg2, { stacks: [1000, 1000, 1000], button: 2, board: ['Ah', '7c', '2d'] }, { trainer: 'T', recording: 'abc', seatMap: new Map([['Bemd', 1]]) });
  assert.ok(!r2.ok); assert.match(r2.reasons[0], /Name auf Platz 2 unsicher/);
});

test('V6-AD3 Neutraler Baustein: Regelverstoß und falscher Blind abgelehnt; Board nur bis zur erreichten Straße', () => {
  const base = { seats: [{ seat: 0, name: 'a', stack: 500 }, { seat: 1, name: 'b', stack: 500 }], button: 0, blinds: { sb: 5, bb: 10 },
    forced: [{ type: 'sb', seat: 0, amount: 5 }, { type: 'bb', seat: 1, amount: 10 }], actions: [{ street: 0, seat: 0, kind: 'fold' }],
    board: ['Ah', 'Kd', 'Qc', 'Js', 'Th'], shows: [], wins: [{ seat: 1, amount: 15 }] };
  const meta = { ns: 'test', handId: 'n1', via: 'test', method: 'exact', ts: 1 };
  const r = buildHand(base, meta);
  assert.ok(r.ok, JSON.stringify(r.reasons)); assert.deepEqual(r.hand.board, [], 'Vorflop-Hand: kein Board');
  assert.ok(!buildHand({ ...base, forced: [{ type: 'sb', seat: 1, amount: 5 }] }, meta).ok);
  assert.ok(!buildHand({ ...base, actions: [{ street: 0, seat: 1, kind: 'fold' }] }, meta).ok, 'Platz nicht am Zug');
  assert.ok(!buildHand({ ...base, wins: [{ seat: 1, amount: 16 }] }, meta).ok, 'Chips nicht erhalten');
});

test('V6-AD4 Spieleridentität: keine Kollision durch Sonderzeichen oder Kürzung; einfache Namen unverändert', () => {
  const names = ['A B', 'A_B', 'A-B', 'A.B', 'Ä B', 'x'.repeat(41), 'x'.repeat(42), 'Player 3', 'Player_3'];
  const ids = names.map(playerIdFor);
  assert.equal(new Set(ids).size, names.length);
  assert.equal(legacyPlayerId('A B'), legacyPlayerId('A_B'), 'altes Schema kollidierte');
  assert.equal(playerIdFor('Bernd'), 'Bernd'); assert.equal(playerIdFor('Player-7'), 'Player-7');
  for (const id of ids) assert.match(id, /^[A-Za-z0-9_-]{1,40}$/);
});

test('V6-AD5 Adapterverzeichnis: unbekannter Adapter kontrolliert „nicht verfügbar“; Kern ohne Trainernamen und ohne Adapterimport', async () => {
  const r = await loadAdapter('gibt-es-nicht');
  assert.equal(r.available, false); assert.match(r.reason, /nicht bekannt/);
  assert.ok(ADAPTERS.every((a) => /^[a-z0-9-]+\.js$/.test(a.file)));
  const ROOT = new URL('../../', import.meta.url).pathname;
  const files = [];
  const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) { if (!p.endsWith('adapters')) walk(p); } else if (p.endsWith('.js')) files.push(p); } };
  walk(join(ROOT, 'src'));
  const offenders = [];
  for (const f of files) {
    const code = readFileSync(f, 'utf8').split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).map((l) => l.replace(/\/\/.*$/, '')).join('\n');
    if (/pokertrainer|pokerth/i.test(code)) offenders.push(f.slice(ROOT.length));
    if (/adapters\//.test(code)) offenders.push(`${f.slice(ROOT.length)} (Adapterimport)`);
  }
  assert.deepEqual(offenders, [], 'Kern (src/ außer src/data/adapters) ohne Trainernamen im Code');
});
