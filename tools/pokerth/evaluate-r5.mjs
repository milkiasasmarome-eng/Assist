// Auswertung der PokerTH-Bewertungsaufnahme R5 nach docs/VISION_KRITERIEN_POKERTH_R5.md (Grundlage: tools/pokerth/evaluate.mjs). Das PokerTH-Protokoll dient nur als Referenz
// (Beschriftung der Kalibrierungsbilder wie durch einen Nutzer, Sollwerte der Bewertung) – die Erkennung selbst sieht nur Bilder.
// Aufruf: node tools/pokerth/evaluate.mjs <aufzeichnung> [ausgabe.json] [--dev]
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { decodePng } from '../../tests/vision/png.js';
import { pokerthLayout, CHECKS } from './profile.mjs';
import { layoutStatus, validateLayout, exportLayout } from '../../src/vision/layout.js';
import { recognizeFrame, recognizeCard, recognizeNumber, learnCard, learnFace, learnCheck, learnNumber, learnName, learnWord, learnAction, learnToken, cardPresent } from '../../src/vision/recognize.js';
import { memoryCandidates } from '../../src/vision/to-memory.js';
import { reconstruct } from '../../src/vision/reconstruct.js';
import { calibrateSynthetic } from '../../tests/vision/synth.js';

const dir = process.argv[2], out = process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : null;
// Manuell abgelesene Stack-Werte (Entwickler in der Rolle des Nutzers): { calibration: [{file, seat, value|null}], p4: [...] }
const LABELS = { calibration: [], p4: [], actions: [], tokens: [], ...(existsSync(join(dir, 'labels.json')) ? JSON.parse(readFileSync(join(dir, 'labels.json'), 'utf8')) : {}) };
const INFO_ONLY = process.argv.includes('--calib-info');
const R = '23456789TJQKA', SU = 'dhsc';
const card = (n) => (n == null ? null : R[n % 13] + SU[Math.floor(n / 13)]);

// ---------- Referenz aus dem Protokoll
const pdb = join(dir, 'home/.pokerth/log-files', readdirSync(join(dir, 'home/.pokerth/log-files')).find((f) => f.endsWith('.pdb')));
const db = new DatabaseSync(pdb, { readOnly: true });
const truth = new Map();
const NAMES = Object.fromEntries(db.prepare('select Seat, Player from Player').all().map((r) => [r.Seat, r.Player]));
const ACT = { folds: ['fold'], checks: ['check'], calls: ['call'], bets: ['bet', 'raise'], 'is all in with': ['call', 'bet', 'raise'] };
for (const h of db.prepare('select * from Hand order by HandID').all()) {
  const acts = db.prepare('select * from Action where HandID = ? and UniqueGameID = ? order by ActionID').all(h.HandID, h.UniqueGameID);
  const maxRound = Math.max(0, ...acts.filter((a) => !/wins|shows|has|sits out|starts as dealer/.test(a.Action)).map((a) => a.BeRo));
  const showdown = [1, 2, 3, 4, 5, 6].filter((s) => h[`Seat_${s}_Hand_text`]).length >= 2;
  const board = [1, 2, 3, 4, 5].map((i) => card(h[`BoardCard_${i}`]));
  const visible = showdown ? 5 : [0, 3, 4, 5][maxRound] ?? 0;
  const cash = {}, constant = new Set();
  for (let s = 1; s <= 6; s++) {
    cash[s] = h[`Seat_${s}_Cash`];
    const mine = acts.filter((a) => a.Player === s && !/starts as dealer/.test(a.Action));
    if (cash[s] != null && s !== h.Sb_Seat && s !== h.Bb_Seat && mine.every((a) => /folds|checks/.test(a.Action)) && !mine.some((a) => /wins/.test(a.Action))) constant.add(s);
  }
  const vol = acts.filter((a) => ACT[a.Action]).map((a) => ({ seat: a.Player - 1, street: a.BeRo, types: ACT[a.Action] }));
  truth.set(h.HandID, { id: h.HandID, board: board.slice(0, visible), fullBoard: board, hero: h.Seat_1_Card_1 != null ? card(h.Seat_1_Card_1) + card(h.Seat_1_Card_2) : null, cash, constant, vol, sb: h.Sb_Seat - 1, bb: h.Bb_Seat - 1, active: [1, 2, 3, 4, 5, 6].filter((k) => cash[k] != null).map((k) => k - 1) });
}

// ---------- Bilder und Zuordnung (Zählerstand c ⇒ Hand c + 1; Grenzbilder ±2 s ausgenommen)
const files = readdirSync(join(dir, 'frames')).filter((f) => f.endsWith('.png')).sort((a, b) => Number(a.slice(0, -4)) - Number(b.slice(0, -4)));
const states = readFileSync(join(dir, 'logstate.txt'), 'utf8').trim().split('\n').map((l) => l.split(' ').map(Number));
const changes = states.filter((s, i) => i > 0 && s[1] !== states[i - 1][1]).map((s) => s[0]);
const countAt = (t) => { let c = 0; for (const s of states) if (s[0] <= t) c = s[1]; return c; };
// Korrektur nach R2 (L-79): PokerTH schreibt die Hand beim Handende; Board und Showdown-Anzeige (abgedunkelte Karten) bleiben danach
// sichtbar. Nach einem Zählerwechsel gehören Bilder zur alten Hand, bis Board-Platz 0 wieder der leere Platzhalter ist. Hilfskriterium
// nur des Testgerüsts: Streuung der Helligkeit in Platz 0 < 6 (Platzhalter ≈ 2, abgedunkelte Karte ≈ 13, Vorderseite ≈ 70; an R3 gemessen).
const slotSd = (f) => { const im = decodePng(readFileSync(join(dir, 'frames', f))); let s1 = 0, s2 = 0, n = 0; for (let y = 180; y < 248; y++) for (let x = 396; x < 438; x++) { const k = (y * im.width + x) * 4; const g = (im.data[k] + im.data[k + 1] + im.data[k + 2]) / 3; s1 += g; s2 += g * g; n++; } const m = s1 / n; return Math.sqrt(Math.max(0, s2 / n - m * m)); };
const fname = (t) => files.find((f) => Number(f.slice(0, -4)) === t);
const times = files.map((f) => Number(f.slice(0, -4))).sort((a, b) => a - b);
const clears = changes.map((tc) => { const tClear = times.filter((t) => t >= tc).find((t) => slotSd(fname(t)) < 6); return { tc, tClear: tClear ?? tc }; });
const handAt = (t) => { const c = countAt(t); const ch = clears.filter((x) => x.tc <= t).at(-1); return ch && t < ch.tClear ? c : c + 1; };
const frames = files.map((f) => { const t = Number(f.slice(0, -4)); return { t, file: f, hand: handAt(t), boundary: clears.some((c) => Math.abs(c.tc - t) <= 2000 || Math.abs(c.tClear - t) <= 2000) }; })
  .filter((f) => truth.has(f.hand)); // nach der letzten protokollierten Hand: keine Referenz
if (process.argv.includes('--frames-of')) { const h = Number(process.argv[process.argv.indexOf('--frames-of') + 1]); console.log(frames.filter((f) => f.hand === h && !f.boundary).map((f) => f.file).join(' ')); process.exit(0); }
const img = (f) => decodePng(readFileSync(join(dir, 'frames', f.file)));

// ---------- Kalibrierung (Hände 1–4, ggf. weitere bis vollständig)
const L = pokerthLayout();
let calHands = 0;
const seenRank = new Map(); // Rang → Menge (Hand:Platz) gelernter Boardkarten
const calErrors = [];
const byHand = new Map(); for (const f of frames) { if (!byHand.has(f.hand)) byHand.set(f.hand, []); byHand.get(f.hand).push(f); }
const handIds = [...byHand.keys()].sort((a, b) => a - b);
const cnt = (k, x) => (L.templates[k][x] || []).length;
const cardsDone = () => !layoutStatus(L).missing.some((x) => /^(Rang|Farbe|Karten)/.test(x));
for (const hid of process.env.PROFILE ? [] : handIds) { // mit vorgegebenem Profil (PROFILE) keine Kalibrierung in dieser Aufnahme
  // CAL_MIN (0.5.1, nach R6): Kalibrierung bis jeder Rang und jede Farbe mindestens CAL_MIN Beispiele hat (Standard 1 = wie R5/R6)
  const calMin = Number(process.env.CAL_MIN || 1);
  // verschiedene Karten (Hand, Platz) je Rang zählen, nicht Bilder derselben Karte
  const enough = () => [...'23456789TJQKA'].every((r) => (seenRank.get(r) || new Set()).size >= calMin) && [...'cdhs'].every((x) => cnt('suit', x) >= calMin);
  if (process.env.CAL_DEBUG) console.error(hid, [...'23456789TJQKA'].map((r) => r + cnt('rank', r)).join(' '), [...'cdhs'].map((x) => x + cnt('suit', x)).join(' '));
  if (calHands >= 4 && (INFO_ONLY && !LABELS.calibration.length ? cardsDone() : layoutStatus(L).calibrated) && enough()) break;
  calHands++;
  const T = truth.get(hid);
  for (const f of byHand.get(hid)) {
    if (f.boundary) continue;
    const im = img(f);
    if (!L.checks.length) for (const r of CHECKS) learnCheck(im, r, L);
    if (!L.card.face) { // Vorderseite an einem Board-Platz lernen, sobald dort sichtbar hell (Hilfskriterium nur für die Beschriftung)
      const i = (Math.round((177 + 20) * im.height / 600) * im.width + Math.round(560 * im.width / 1024)) * 4; // rechts oben in Platz 0
      const px = (x, y) => { const k = (y * im.width + x) * 4; return im.data[k] + im.data[k + 1] + im.data[k + 2]; };
      if (px(430, 182) > 650) learnFace(im, L.regions.board[0], L); else continue;
    }
    T.board.forEach((c, i) => {
      if (!cardPresent(im, L.regions.board[i], L).present) return;
      const inst = `${hid}:${i}`, set = seenRank.get(c[0]) || new Set(), calMinN = Number(process.env.CAL_MIN || 1);
      const firstOfInst = !set.has(inst);
      if (calMinN > 1 ? firstOfInst && set.size < calMinN : cnt('rank', c[0]) < 3 || cnt('suit', c[1]) < 3) { learnCard(im, L.regions.board[i], c, L); set.add(inst); seenRank.set(c[0], set); }
    });
    if (T.hero) [T.hero.slice(0, 2), T.hero.slice(2)].forEach((c, i) => { if (cardPresent(im, L.regions.hero[i], L).present && (cnt('rank', c[0]) < 3 || cnt('suit', c[1]) < 3)) learnCard(im, L.regions.hero[i], c, L); });
    for (const i of T.active) { const nm = NAMES[i + 1]; if (nm && !(L.learnedNames ||= new Set()).has(nm)) { try { learnName(im, L.regions.seats[i].name, nm, L); L.learnedNames.add(nm); } catch (e) { calErrors.push([f.file, i + 1, e.message]); if (/Glyphen/.test(e.message) && (L.words?.[nm]?.t.length || 0) < 3) learnWord(im, L.regions.seats[i].name, nm, L); } } }
    for (const lb of LABELS.actions.filter((x) => x.file === f.file)) { try { learnAction(im, L.regions.seats[lb.seat - 1].action, lb.word, lb.type, L); } catch (e) { calErrors.push([f.file, lb.seat, e.message]); } }
    for (const lb of LABELS.tokens.filter((x) => x.file === f.file)) learnToken(im, L.regions.seats[lb.seat - 1].token, lb.kind, L);
    for (const lb of LABELS.calibration.filter((x) => x.file === f.file && x.value != null)) {
      const v = String(lb.value);
      if ([...v].some((d) => cnt('digit', d) < 3)) { try { learnNumber(im, L.regions.seats[lb.seat - 1].stack, Number(v).toLocaleString('en-US'), L); } catch (e) { calErrors.push([f.file, lb.seat, e.message]); } }
    }
  }
}
// CAL_P4=1 (nur Profilbau aus Entwicklungsaufnahmen): zusätzlich alle abgelesenen P4-Stacks als Ziffernbeispiele (u. a. fünfstellig)
if (process.env.CAL_P4) for (const lb of LABELS.p4.filter((x) => x.value != null)) { const f = frames.find((x) => x.file === lb.file); if (!f) continue; try { learnNumber(img(f), L.regions.seats[lb.seat - 1].stack, Number(lb.value).toLocaleString('en-US'), L); } catch (e) { calErrors.push([lb.file, lb.seat, e.message]); } }
const status = layoutStatus(L);
// PROFILE=<datei>: vorhandenes Profil (z. B. aus anderen Aufnahmen kalibriert) verwenden; dann wird keine Hand dieser Aufnahme zur
// Kalibrierung verbraucht (Ablauf für R7: Profil auf Entwicklungsaufnahmen, Auswertung der ganzen neuen Aufnahme)
const EXT = process.env.PROFILE ? JSON.parse(readFileSync(process.env.PROFILE, 'utf8')) : null;
const calibratedThrough = EXT ? 0 : handIds[calHands - 1];
if (INFO_ONLY) {
  // Für die Auswahl der Ablesebilder: Kalibrierungsbilder (Mitte jeder Kalibrierungshand) und P4-Stichprobe (Startwert p4-R2)
  const { Rng } = await import('../../src/core/rng.js');
  const calPick = handIds.slice(0, calHands + 4).map((h) => { const fs = byHand.get(h).filter((f) => !f.boundary); return fs[Math.floor(fs.length / 2)]?.file; }).filter(Boolean);
  const pool = frames.filter((f) => !f.boundary && f.hand > calibratedThrough + 4).map((f) => f.file);
  const rng = new Rng(process.env.P4_SEED || 'p4-R5'); const p4 = []; while (p4.length < 20 && pool.length) p4.push(pool.splice(rng.int(pool.length), 1)[0]);
  console.log(JSON.stringify({ cardsCalibratedThrough: calibratedThrough, missing: status.missing, calibrationFrames: calPick, p4Frames: p4.sort() }));
  process.exit(0);
}
delete L.learnedNames;
const Lc = EXT ? validateLayout(EXT) : validateLayout(JSON.parse(JSON.stringify({ ...exportLayout(L), actionWords: L.actionWords, tokenColors: L.tokenColors, heroSeat: 0 })));

if (process.argv.includes('--selftest')) {
  // Diagnose nur auf Kalibrierungsbildern (Trainingsdaten): erkennt das Profil seine eigenen Lernhände?
  let ok = 0, n = 0; const bad = [];
  for (const f of frames.filter((x) => x.hand <= calibratedThrough && !x.boundary)) {
    const im = img(f), T = truth.get(f.hand);
    L.regions.board.forEach((r, i) => { const x = recognizeCard(im, r, Lc); if (x.state === 'erkannt') { n++; if (x.card === T.fullBoard[i]) ok++; else bad.push([f.file, f.hand, i, x.card, T.fullBoard[i]]); } });
  }
  console.log(JSON.stringify({ selftest: { ok, n, bad: bad.slice(0, 8) }, calibration: { through: calibratedThrough, missing: status.missing } }));
  process.exit(0);
}
// ---------- Auswertung
// --dev: Entwicklungsprüfung NUR an Kalibrierungshänden 6 … calibratedThrough (Aktionsbeschriftungen stammen aus Händen 1–5)
const DEV = process.argv.includes('--dev');
const evalFrames = frames.filter((f) => (DEV ? f.hand > 5 && f.hand <= calibratedThrough : f.hand > calibratedThrough));
const results = [];
const m = { cardOk: 0, cardRec: 0, cardWrong: [], stackOk: 0, stackRec: 0, stackVis: 0, stackWrong: [] };
for (const f of evalFrames) {
  const im = img(f);
  const res = recognizeFrame(im, Lc);
  results.push({ t: f.t, res });
  if (f.boundary || res.layout !== 'passend') continue;
  const T = truth.get(f.hand);
  res.board.forEach((r, i) => { if (r.state === 'erkannt') { m.cardRec++; if (r.card === T.fullBoard[i]) m.cardOk++; else m.cardWrong.push([f.file, `board${i}`, r.card, T.fullBoard[i]]); } });
  if (T.hero) res.hero.forEach((r, i) => { if (r.state === 'erkannt') { m.cardRec++; if (r.card === T.hero.slice(2 * i, 2 * i + 2)) m.cardOk++; else m.cardWrong.push([f.file, `hero${i}`, r.card, T.hero]); } });
  for (let i = 0; i < 6; i++) {
    const exp = T.active.includes(i) ? NAMES[i + 1] : null, r = res.names[i];
    if (exp) { m.nameVis = (m.nameVis || 0) + 1; if (r && r.state === 'erkannt') { m.nameRec = (m.nameRec || 0) + 1; if (r.name === exp) m.nameOk = (m.nameOk || 0) + 1; else (m.nameWrong ||= []).push([f.file, i + 1, r.name, exp]); } }
    else if (r && r.state === 'erkannt') { m.nameRec = (m.nameRec || 0) + 1; (m.nameWrong ||= []).push([f.file, i + 1, r.name, null]); }
  }
  for (const lb of LABELS.p4.filter((x) => x.file === f.file)) {
    const r = res.stacks[lb.seat - 1];
    if (lb.value == null) { if (r && r.state === 'erkannt') { m.stackRec++; m.stackWrong.push([f.file, lb.seat, r.value, null]); } continue; }
    m.stackVis++; if (r && r.state === "erkannt") { m.stackRec++; if (r.value === lb.value) m.stackOk++; else m.stackWrong.push([f.file, lb.seat, r.value, lb.value]); } else (m.stackMissed ||= []).push([f.file, lb.seat, lb.value, r?.state, r?.text ?? null]);
  }
}
// --dump-frames <datei>: erkannte Stacks/Board/Pot je Bild (alle Bilder nach der Kalibrierung; für die Handbildung aus dem Textprotokoll)
// --export-layout <datei>: kalibriertes Profil (pai.layout/1) mit Protokollbereich und Grammatik für die Anwendung
if (process.argv.includes('--export-layout')) {
  const out = JSON.parse(JSON.stringify({ ...exportLayout(Lc), id: 'pokerth-1.1.2', name: 'PokerTH 1.1.2 (lokale Bot-Partie)', trainer: 'PokerTH 1.1.2', logGrammar: 'pokerth-1.1' }));
  out.regions.log = { x: 768 / 1024, y: 434 / 600, w: 236 / 1024, h: 134 / 600 };
  validateLayout(out);
  writeFileSync(process.argv[process.argv.indexOf('--export-layout') + 1], JSON.stringify(out)); process.exit(0);
}
if (process.argv.includes('--card-candidates')) { // Entwicklungsdiagnose: Genauigkeit der Kandidaten unsicherer Boardkarten je Wertebereich
  const { recognizeCard: rc } = await import('../../src/vision/recognize.js');
  const bins = {};
  for (const f of frames.filter((x) => x.hand > calibratedThrough && !x.boundary)) {
    const im = img(f); const T = truth.get(f.hand);
    L.regions.board.forEach((r, i) => { const c = rc(im, r, Lc); if (c.state !== 'unsicher' || !c.candidate || c.candidate.includes('?') || !T.fullBoard[i] || i >= T.board.length) return; const which = (c.rankScore < 0.72 || c.rankMargin < 0.06 ? 'R' : '') + (c.suitScore < 0.72 || c.suitMargin < 0.06 ? 'F' : ''); const b = which + ':' + (Math.floor(c.confidence * 20) / 20).toFixed(2); (bins[b] ||= [0, 0]); bins[b][1]++; if (c.candidate === T.fullBoard[i]) bins[b][0]++; });
  }
  console.log(JSON.stringify(Object.fromEntries(Object.entries(bins).sort()))); process.exit(0);
}
if (process.argv.includes('--card-debug')) { // unsichere Boardkarten: Kandidat, Werte (Entwicklungsdiagnose)
  const { recognizeCard: rc } = await import('../../src/vision/recognize.js');
  for (const fn of process.argv[process.argv.indexOf('--card-debug') + 1].split(',')) { const f = frames.find((x) => x.file === fn); const im = img(f); console.log(fn, L.regions.board.map((r) => { const c = rc(im, r, Lc); return c.state === 'erkannt' ? c.card : `${c.state}:${c.candidate || ''}:${(c.confidence ?? 0).toFixed(3)}${c.reason ? ':' + c.reason : ''}`; }).join(' | ')); }
  process.exit(0);
}
if (process.argv.includes('--dump-frames')) {
  const out = []; for (const f of frames) { const r = results.find((x) => x.t === f.t)?.res || recognizeFrame(img(f), Lc); out.push({ file: f.file, t: f.t, res: { layout: r.layout, button: r.button ?? null, stacks: r.stacks.map((x) => (x ? { state: x.state, value: x.value ?? null } : null)), board: r.board.map((b) => ({ state: b.state, card: b.card ?? null })) } }); }
  writeFileSync(process.argv[process.argv.indexOf('--dump-frames') + 1], JSON.stringify({ calibratedThrough, frames: out })); process.exit(0);
}
if (process.argv.includes('--debug-hand')) { const hd = Number(process.argv[process.argv.indexOf('--debug-hand') + 1]); for (const f of evalFrames.filter((x) => x.hand === hd)) { const r = results.find((x) => x.t === f.t).res; console.log(f.file, f.boundary ? 'G' : ' ', r.layout, 'board', r.board.map((b) => (b.state === 'erkannt' ? b.card : b.state[0])).join(','), 'pot', r.pot?.value ?? r.pot?.state, 'st', r.stacks.map((x) => (x?.state === 'erkannt' ? x.value : '-')).join(','), 'nm', r.names.map((x) => (x?.state === 'erkannt' ? 'N' : x?.state?.[0] ?? '-')).join(''), 'act', (r.actions || []).map((x) => (x?.state === 'erkannt' ? x.type : x?.state?.[0] ?? '-')).join(',')); } process.exit(0); }
const rec = reconstruct(results, { heroSeat: 0 });
const evalHands = handIds.filter((h) => (DEV ? h > 5 && h <= calibratedThrough : h > calibratedThrough));
const hands = rec.hands.map((h) => {
  const ids = evalFrames.filter((f) => f.t >= h.start && f.t <= h.end).map((f) => f.hand);
  const hid = ids.sort((a, b) => ids.filter((x) => x === b).length - ids.filter((x) => x === a).length)[0];
  const T = truth.get(hid);
  const boardOk = T && JSON.stringify(h.board) === JSON.stringify(T.board);
  const heroOk = T && (T.hero ? h.hero === T.hero : null);
  return { hand: hid, h, status: h.status, hero: h.hero, heroTruth: T?.hero ?? null, board: h.board.join(' '), boardTruth: T?.board.join(' '), boardOk, heroOk, issues: h.issues };
});
const complete = hands.filter((h) => h.status === 'vollständig');
const right = complete.filter((h) => h.boardOk && h.heroOk !== false);
// R5-A: sichtbare Aktionen je zugeordneter Hand
let aObs = 0, aOk = 0, aLog = 0, aCov = 0; const aWrong = [];
for (const x of hands) { const T = truth.get(x.hand); if (!T) continue; const obs = x.h.actions || []; aObs += obs.length; aOk += obs.filter((o) => T.vol.some((v) => v.seat === o.seat && v.street === o.street && v.types.includes(o.type))).length; for (const o of obs) if (!T.vol.some((v) => v.seat === o.seat && v.street === o.street && v.types.includes(o.type))) aWrong.push([x.hand, o.seat + 1, o.street, o.type, new Date(o.t).toISOString().slice(14, 19), T.vol.filter((v) => v.seat === o.seat).map((v) => `${v.street}:${v.types[0]}`).join(' ')]); aLog += T.vol.length; aCov += T.vol.filter((v) => obs.some((o) => v.seat === o.seat && v.street === o.street && v.types.includes(o.type))).length; }
// R5-M/R5-Z: Gedächtnis-Übernahme gegen Protokoll (Namen, Typen, Chip-Bilanz bis zum Stack der Folgehand)
const cand = memoryCandidates({ hands: rec.hands, recording: 'r5' }, { trainer: 'PokerTH 1.1.2' });
let mWrong = 0, zWrong = 0; const mDetail = [];
for (const ph of cand.accepted) {
  const x = hands.find((y) => Math.round(y.h.start) === ph.ts); const T = x && truth.get(x.hand), Tn = T && truth.get(T.id + 1);
  let bad = !T;
  for (const s of ph.seats) { if (NAMES[s.seat + 1] !== s.name) { zWrong++; bad = true; } }
  for (const a of ph.actions) if (!['sb', 'bb'].includes(a.type) && !T?.vol.some((v) => v.seat === a.seat && v.street === a.st && v.types.includes(a.type))) bad = true;
  if (Tn) for (const s of ph.seats) { const put = ph.actions.filter((a) => a.seat === s.seat).reduce((q, a) => q + a.amount, 0); if (s.stack - put + (ph.result.collected[s.seat] || 0) !== Tn.cash[s.seat + 1]) bad = true; }
  if (bad) { mWrong++; mDetail.push(ph.id); }
}
const wrong = complete.filter((h) => !h.boardOk || h.heroOk === false);
const counted = new Set(right.map((h) => h.hand));
// P5: Profil des synthetischen Stils A auf PokerTH-Bildern
const synthA = validateLayout(JSON.parse(JSON.stringify(exportLayout(calibrateSynthetic('A', 'kal-A')))));
const p5 = evalFrames.filter((_, i) => i % 10 === 0).map((f) => recognizeFrame(img(f), synthA).layout);
const report = {
  criteria: 'docs/VISION_KRITERIEN_POKERTH_R5.md',
  recording: dir, frames: frames.length, calibration: { hands: calHands, through: calibratedThrough, complete: status.calibrated, missing: status.missing, errors: calErrors.slice(0, 10) },
  evaluatedHands: evalHands.length, heroTruthHands: evalHands.filter((h) => truth.get(h).hero).length,
  P1: { value: counted.size / evalHands.length, right: counted.size, of: evalHands.length, limit: 0.8 },
  P2: { value: wrong.length, limit: 0, hands: wrong },
  P3: { value: m.cardOk / m.cardRec, recognized: m.cardRec, wrong: m.cardWrong.slice(0, 10), limit: 0.995 },
  P4missed: m.stackMissed || [],
  P4: { accuracy: m.stackOk / m.stackRec, coverage: m.stackRec / m.stackVis, n: m.stackVis, wrong: m.stackWrong.slice(0, 10), limits: [0.99, 0.9] },
  P5: { unpassend: p5.filter((x) => x === 'unpassend').length, of: p5.length },
  'R5-N': { accuracy: m.nameOk / m.nameRec, coverage: m.nameRec / m.nameVis, n: m.nameVis, wrong: (m.nameWrong || []).slice(0, 8), limits: [0.99, 0.9] },
  'R5-A': { wrong: aWrong.slice(0, 30), precision: aOk / aObs, coverage: aCov / aLog, observed: aObs, logged: aLog, limits: [0.99, 0.5] },
  'R5-M': { accepted: cand.accepted.length, of: evalHands.length, rate: cand.accepted.length / evalHands.length, wrong: mWrong, wrongIds: mDetail.slice(0, 5), topReasons: [...cand.rejected.flatMap((r) => r.reasons).reduce((mm, r) => mm.set(r, (mm.get(r) || 0) + 1), new Map())].sort((a, b) => b[1] - a[1]).slice(0, 4), limits: [0, 0.3] },
  'R5-Z': { wrongNames: zWrong, limit: 0 },
  reconstruction: { unmatchedFrames: rec.unmatchedFrames, uncertainFrames: rec.uncertainFrames }, hands,
};
console.log(JSON.stringify({ ...report, hands: undefined }, null, 1));
if (out) writeFileSync(out, JSON.stringify({ ...report, hands: report.hands.map(({ h, ...r }) => r) }, null, 1));
