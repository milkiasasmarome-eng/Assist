// PAI 0.6.0 – Datenintegrität (AP4): quellenübergreifender Dublettenschutz mit Prüfliste, eigener Spieler nicht in der Population,
// keine künstliche Chronologie, Migration 3→4 mit Sicherung und nicht zerstörendem Bericht. Echte Daten: eigene PokerTH-Bot-Partie (R6).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readPokerThLog } from '../../src/data/adapters/pokerth-reader.js';
import { fromPokerThLog } from '../../src/data/adapters/pokerth-log.js';
import { validateHand } from '../../src/data/hand.js';
import { OpponentMemory } from '../../src/memory/memory.js';
import { MemoryBackend } from '../../src/memory/backends/memory.js';
import { familyOf } from '../../src/memory/dedup.js';
import { timeKindOf } from '../../src/memory/profile.js';
import { SCHEMA } from '../../src/core/version.js';

const rows = readPokerThLog(new Uint8Array(readFileSync(new URL('../fixtures/pokerth/r6-lokale-botpartie.pdb', import.meta.url))));
const pdb = (o = {}) => fromPokerThLog(rows, { fileSha256: rows.fileSha256, baseTs: Date.UTC(2026, 10, 28), ...o }).accepted;
/** Dieselben Hände so, wie die Bildauswertung des Textprotokolls sie liefert (anderer Namensraum, Aufnahme-ID, keine Karten). */
const visual = (hands, rec = 'aufnahme0001') => hands.map((h) => {
  const v = structuredClone(h);
  v.source = { ns: 'visuell-pokerth-1.1.2', handId: `${rec}-g${h.source.game}-h${h.source.hand}`, origin: 'import', via: 'bildauswertung-textprotokoll', method: 'model', recording: rec, game: h.source.game, hand: h.source.hand, time: { kind: 'recording-relative', offsetMs: 1000 } };
  v.id = `${v.source.ns}:${v.source.handId}`; v.shown = [];
  return v;
}).filter((v) => validateHand(v).ok);

test('V6-IN1 Handprotokoll und Bildauswertung derselben Partie: keine doppelte Zählung; zweite Aufzeichnung ebenso', async () => {
  const m = await OpponentMemory.open(new MemoryBackend());
  const a = pdb();
  assert.equal((await m.ingest(a)).added, a.length);
  const before = JSON.stringify(await m.players());
  const v = visual(a);
  assert.ok(v.length >= 30);
  const r = await m.ingest(v);
  assert.equal(r.added, 0); assert.equal(r.crossDuplicates.length, v.length); assert.ok(r.crossDuplicates.every((x) => x.rule === 'R1'));
  assert.equal(JSON.stringify(await m.players()), before, 'Profile unverändert');
  // gleiche Partie, zweite Aufzeichnung (andere Aufnahme-ID, gleicher Namensraum) – erst ohne Protokoll in einem neuen Speicher
  const m2 = await OpponentMemory.open(new MemoryBackend());
  assert.equal((await m2.ingest(v)).added, v.length);
  const r2 = await m2.ingest(visual(a, 'aufnahme0002'));
  assert.equal(r2.added, 0); assert.ok(r2.crossDuplicates.length === v.length && r2.crossDuplicates.every((x) => x.rule === 'R3'));
  // gleiche Hand in einer Lieferung doppelt (Protokoll + Bild) ⇒ nur einmal
  const m3 = await OpponentMemory.open(new MemoryBackend());
  const r3 = await m3.ingest([...a.slice(0, 5), ...visual(a.slice(0, 5))]);
  assert.equal(r3.added, 5); assert.equal(r3.crossDuplicates.length, 5);
  assert.equal((await m3.verify()).ok, true);
});

test('V6-IN2 Widersprüchliche oder unklare Übereinstimmung ⇒ Prüfliste, nicht gespeichert; Entscheidung durch den Nutzer', async () => {
  const m = await OpponentMemory.open(new MemoryBackend());
  const a = pdb();
  await m.ingest(a);
  // gleiche Partie und Ausgangslage, anderes Board (Lesefehler) ⇒ R2
  const sd = visual(a).find((h) => h.board.length === 5);
  const used = new Set([...sd.board, ...a.find((x) => x.source.hand === sd.source.hand).shown.flatMap((s) => [s.cards.slice(0, 2), s.cards.slice(2)])]);
  sd.board[4] = ['2c', '3d', '4h', '5s', '6c', '7d'].find((c) => !used.has(c));
  assert.ok(validateHand(sd).ok);
  const r = await m.ingest([sd]);
  assert.equal(r.added, 0); assert.equal(r.review.length, 1); assert.equal(r.review[0].rule, 'R2');
  // gleiche vollständige Hand aus einer anderen Familie ⇒ R4
  const other = structuredClone(a[3]); other.source = { ...other.source, ns: 'tischlein', handId: 'x1', game: undefined, hand: undefined }; other.id = 'tischlein:x1';
  delete other.source.game; delete other.source.hand;
  const r4 = await m.ingest([other]);
  assert.equal(r4.review.length, 1); assert.equal(r4.review[0].rule, 'R4');
  const list = await m.reviewList();
  assert.deepEqual(list.map((x) => x.rule).sort(), ['R2', 'R4']);
  assert.equal((await m.verify()).hands, a.length, 'Prüfliste nicht im Bestand');
  assert.equal((await m.resolveReview(other.id, 'discard')).action, 'discard');
  assert.equal((await m.resolveReview(sd.id, 'accept')).added, 1, 'ausdrückliche Übernahme als eigene Hand');
  assert.deepEqual(await m.reviewList(), []);
  assert.equal((await m.verify()).ok, true);
});

test('V6-IN3 Eigener Spieler: als self gekennzeichnet, nie in den Populationswerten; ohne Angabe kein eigener Spieler', async () => {
  const self = 'Human Player';
  assert.ok(rows.players.some((p) => p.Player === self));
  const withSelf = pdb({ selfName: self });
  assert.ok(withSelf.every((h) => h.hero === null || h.seats.find((s) => s.seat === h.hero).name === self));
  const m = await OpponentMemory.open(new MemoryBackend());
  await m.ingest(withSelf);
  const ps = await m.players();
  const me = ps.find((p) => p.names && Object.keys(p.names).includes(self));
  assert.ok(me && me.self, 'eigenes Profil gekennzeichnet');
  const popN = m.population.vpip ? m.population.vpip[1] : null;
  const sumOthers = (await Promise.all(ps.filter((p) => !p.self).map((p) => m.rawProfile(p.key)))).reduce((s, p) => s + (p.stats.vpip ? p.stats.vpip[1] : 0), 0);
  assert.equal(popN, sumOthers, 'Population nur aus Gegnern');
  assert.equal((await m.verify()).ok, true, 'Prüfung rechnet dieselbe Regel nach');
  assert.ok(pdb().every((h) => h.hero === null));
});

test('V6-IN4 Zeitachse: keine erfundenen Zeitpunkte; ohne tatsächlichen Zeitpunkt keine Sitzungen/Abschnitte aus Abständen', async () => {
  const a = pdb();
  assert.ok(a.every((h) => h.source.time.kind === 'sequence' && h.source.time.sessionStartLocal));
  assert.equal(timeKindOf(a[0]), 'sequence');
  assert.equal(timeKindOf({ source: { ns: 'visuell-x', via: 'bildauswertung' } }), 'recording-relative', 'Altdaten der Bildauswertung');
  assert.equal(timeKindOf({ source: { ns: 'x', via: 'handprotokoll' } }), 'sequence');
  assert.equal(timeKindOf({ source: { ns: 'pokertrainer' } }), 'absolute');
  assert.notEqual(familyOf('visuell-trainer-a'), familyOf('visuell-trainer-b'));
  // künstliche große Abstände (Stunden) dürfen keine neuen Sitzungen oder Abschnitte erzeugen
  const spread = visual(a).map((h, i) => ({ ...h, ts: i * 6 * 3600 * 1000 }));
  const m = await OpponentMemory.open(new MemoryBackend());
  await m.ingest(spread);
  for (const p of await m.players()) {
    const raw = await m.rawProfile(p.key);
    assert.equal(raw.sessions, 1, p.key); assert.equal(raw.epochs.length, 0); assert.equal(raw.timeKind, 'ordnung');
  }
  assert.equal(familyOf('visuell-pokerth-1.1.2'), familyOf('pokerth-log'));
});

test('V6-IN5 Migration 3→4 mit echten Altdatensätzen (0.5.1-Form): Sicherung, Umschlüsselung, Dublettenindex, Bericht; danach keine Doppelzählung', async () => {
  const { canonical } = await import('../../src/core/hash.js');
  const { contentHash } = await import('../../src/memory/memory.js');
  const b = new MemoryBackend();
  await OpponentMemory.open(b); // leeres Format 4 anlegen
  const a = pdb().slice(0, 10);
  // wie 0.5.1 gespeichert: Kennung durch Ersetzen gebildet, keine Zeitart, Index nur mit Spielerschlüsseln (keine #-Schlüssel)
  const legacy = a.map((h) => { const x = structuredClone(h); delete x.source.time; x.seats = x.seats.map((st) => ({ ...st, player: st.name.replace(/[^A-Za-z0-9_.-]+/g, '_').slice(0, 40) })); return x; });
  legacy[1].seats[0] = { ...legacy[1].seats[0], name: legacy[1].seats[0].player }; // „Player_X“ und „Player X“ ⇒ früher ein Schlüssel
  await b.putHands(await Promise.all(legacy.map(async (h) => ({ id: h.id, ts: h.ts, hash: await contentHash(h), json: canonical(h), players: h.seats.map((st) => `${h.source.ns}/${st.player}`) }))));
  await b.setMeta('storeVersion', SCHEMA.store - 1); await b.setMeta('needsRebuild', true);
  let backup = null;
  const m = await OpponentMemory.open(b, { onBeforeMigration: (bk) => { backup = bk; } });
  assert.ok(backup && backup.payload.hands.length === 10, 'Sicherung vor der Umstellung');
  const rep = await b.getMeta('migration4Report');
  assert.equal(rep.hands, 10); assert.equal(rep.indexed, 10); assert.ok(rep.renamedKeys >= 1 && rep.rewrittenHands === 10); assert.ok(rep.nameCollisionCount >= 1); assert.equal(rep.timeKinds.sequence, 10);
  const v = await m.verify();
  assert.ok(v.ok, JSON.stringify({ d: v.dedupIndexErrors.length, i: v.indexErrors.length })); assert.equal(v.dedupIndexChecked, 10);
  // derselbe Import nach dem Update: Dubletten statt Konflikte; Bildhände derselben Partie: Dubletten aus anderer Quelle
  // (Hand 1 trägt absichtlich einen anderen Anzeigenamen als das Protokoll ⇒ dort bleibt es ein Konflikt, nicht still gleichgesetzt)
  const same = a.filter((_, i) => i !== 1);
  const again = await m.ingest(same);
  assert.equal(again.duplicates, 9); assert.equal(again.conflicts.length, 0);
  assert.equal((await m.ingest([a[1]])).conflicts.length, 1);
  const vis = await m.ingest(visual(same));
  assert.equal(vis.added, 0); assert.equal(vis.crossDuplicates.length, visual(same).length);
  assert.ok((await m.players()).every((p) => !/\/(Player_\d|Human_Player)$/.test(p.key)), 'keine Schlüssel nach altem Schema');
});

test('V6-IN6 Prüfbefunde M1/G4: abweichende Partie-Koordinaten ⇒ keine Dublette; Pseudonymisierung behält Eingangsweg und Zeitart', async () => {
  const m = await OpponentMemory.open(new MemoryBackend());
  const h = pdb()[0];
  const other = structuredClone(h); other.source = { ...other.source, game: 7, handId: 'x-g7' }; other.id = `${other.source.ns}:x-g7`;
  const vis = visual([other])[0];
  vis.source.game = 7; vis.id = `${vis.source.ns}:other-g7`; vis.source.handId = 'other-g7';
  await m.ingest([h]);
  const r = await m.ingest([visual([h])[0], vis]);
  assert.equal(r.crossDuplicates.length, 1, 'gleiche Koordinaten ⇒ Dublette'); assert.equal(r.added, 1, 'andere Partie ⇒ eigene Hand');
  const { pseudonymizeHand } = await import('../../src/data/jsonl.js');
  const p = await pseudonymizeHand(visual([h])[0], 'salz-mit-sechzehn-zeichen');
  assert.equal(p.source.via, 'bildauswertung-textprotokoll'); assert.equal(p.source.time.kind, 'recording-relative'); assert.equal(p.source.recording, undefined);
});

test('V6-IN7 R8-Fall (L-100): Small Blind all-in unter der Stufe – Dublette trotz abweichender Blindstufe; Bildauswertung ohne sichtbare Stufe lehnt ab', async () => {
  const { scriptHand } = await import('../helpers.js');
  const { mergeWindows, segmentHands, handFromTextlog, registerGrammar } = await import('../../src/vision/textlog.js');
  const { GRAMMAR } = await import('../../src/data/adapters/pokerth-textlog.js');
  // 3 Spieler, Small Blind mit 30 Chips (Stufe 50/100) all-in, Button callt, Big Blind checkt bis zum Showdown (wie Hand 65 in R8)
  const X = [['next'], ['check'], ['check']];
  const base = scriptHand({ id: 'r8', players: ['A', 'B', 'C'], stacks: [5000, 30, 5000], button: 0, sb: 50, bb: 100, script: [['call'], ['check'], ...X, ...X, ...X],
    board: ['2c', '7d', '9h', 'Js', 'Kd'], cards: { 0: 'KcKh', 1: 'AhAd', 2: 'QcQd' } });
  assert.ok(validateHand(base).ok, JSON.stringify(validateHand(base).errors));
  const proto = { ...structuredClone(base), id: 'pokerth-log:f-g1-h65', source: { ns: 'pokerth-log', handId: 'f-g1-h65', origin: 'import', via: 'handprotokoll', method: 'exact', game: 1, hand: 65 } };
  const bild = { ...structuredClone(base), id: 'visuell-pokerth-1.1.2:r-g1-h65', source: { ns: 'visuell-pokerth-1.1.2', handId: 'r-g1-h65', origin: 'import', via: 'bildauswertung-textprotokoll', method: 'model', game: 1, hand: 65 }, shown: [] };
  bild.game = { ...bild.game, sb: 30 }; // Bildauswertung bis R8: gesetzter Betrag als Stufe
  assert.ok(validateHand(bild).ok);
  const m = await OpponentMemory.open(new MemoryBackend());
  await m.ingest([bild]);
  const r = await m.ingest([proto]);
  assert.equal(r.added, 0); assert.equal(r.crossDuplicates.length, 1, 'gleiche gesetzte Blinds und Aktionen ⇒ Dublette');
  // Bildauswertung: Stufe nicht sichtbar ⇒ ohne bekannte Stufe der Partie abgelehnt, mit Stufe der Vorhand übernommen (abgeleitet)
  const G = registerGrammar(GRAMMAR);
  const lines = ['## Game: 1 | Hand: 65 ##', 'B posts small blind ($30)', 'C posts big blind ($100)', 'A calls $100.', 'C checks.',
    '--- Flop --- [2c,7d,9h]', 'C checks.', 'A checks.', '--- Turn --- [2c,7d,9h,Js]', 'C checks.', 'A checks.', '--- River --- [2c,7d,9h,Js,Kd]', 'C checks.', 'A checks.',
    'A shows [Kc,Kh] - "Three of a Kind"', 'B shows [Ah,Ad] - "One Pair"', 'C shows [Qc,Qd] - "One Pair"', 'A wins $230', '## Game: 1 | Hand: 66 ##'];
  const win = []; for (let e = 3; e <= lines.length; e += 2) win.push({ frame: 1000 * e, lines: lines.slice(Math.max(0, e - 6), e) });
  const [seg] = segmentHands(mergeWindows(win, { grammar: G }), { grammar: G });
  const img = { stacks: [5000, 30, 5000], button: 0, board: ['2c', '7d', '9h', 'Js', 'Kd'] };
  const no = handFromTextlog(seg, img, { trainer: 'PokerTH 1.1.2', recording: 'r' });
  assert.ok(!no.ok); assert.match(no.reasons[0], /Blindstufe unsicher/);
  const yes = handFromTextlog(seg, img, { trainer: 'PokerTH 1.1.2', recording: 'r', blindLevel: { sb: 50, bb: 100 } });
  assert.ok(yes.ok, JSON.stringify(yes.reasons)); assert.equal(yes.hand.game.sb, 50); assert.ok(yes.hand.source.fields.derived.includes('game.sb'));
});
