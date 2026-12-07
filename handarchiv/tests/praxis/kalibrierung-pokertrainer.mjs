// Testgerüst (nicht Teil der Anwendung, wird nicht verpackt): erzeugt das mitgelieferte Layoutprofil „PokerTrainer 2.1“ aus einer
// ENTWICKLUNGSaufnahme (nie aus Bewertungsaufnahmen) mit denselben Kalibrierfunktionen, die der Kalibrierassistent der Oberfläche
// verwendet (setRegion, learnCheck, learnFace, learnCard, learnNumber). Die Beschriftungen (welche Karte, welcher Stack) stammen aus
// der Sicherung des Trainers zu dieser Entwicklungsaufnahme – das entspricht dem Eintippen der sichtbaren Werte im Assistenten und ist
// hier nur reproduzierbar. Bereiche (Pixel im Aufnahmebild) stehen in der Geometriedatei. Keine Dealer-/Blind-Marken: Der Button wird
// in der Auswertung aus Protokoll und eigenem Platz abgeleitet (Grammatik tisch.eigenerName, L-H11).
// Bildzuordnung (L-H12): nicht über Uhrzeiten (Sicherung und Bildzeiten weichen um 2–3 s ab), sondern über die Handanfänge im Bild
// (Handverlauf beginnt neu: Zeile „handwechsel.zeile“ unter dem Verlauf zeigt Seitenhintergrund); die Folge der Handanfänge wird der
// Folge der Hände der Sicherung zugeordnet, die Streuung des Zeitversatzes ist die Plausibilitätsprüfung (≤ 1,5 s, sonst Abbruch).
// Am Ende prüft das Skript das Profil auf denselben Bildern (Erkennungsquote, Abweichungen gegen die Beschriftung) und schreibt einen
// Bericht. Die Sicherung ist nie Eingabe der Auswertung; Bewertungsaufnahmen werden mit dem fertigen Profil unverändert gemessen.
// Aufruf: node tests/praxis/kalibrierung-pokertrainer.mjs --aufnahmen <ordner> --aufnahme <id> --referenz <sicherung.json>
//         --geometrie <geo.json> --ausgabe <profil.json> [--bericht <bericht.json>]
import { readFileSync, writeFileSync } from 'node:fs';
import { RecordingStore } from '../../src/capture/rec-store.js';
import { decodePng } from '../../src/vision/png.js';
import { newLayout, validateLayout, exportLayout, layoutStatus } from '../../src/vision/layout.js';
import { setRegion } from '../../src/vision/regions.js';
import { learnCheck, learnFace, learnCard, learnNumber, recognizeFrame, cardPresent, layoutMatches } from '../../src/vision/recognize.js';

const arg = (k, d = null) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 ? process.argv[i + 1] : d; };
const geo = JSON.parse(readFileSync(arg('geometrie'), 'utf8'));
const backup = JSON.parse(readFileSync(arg('referenz'), 'utf8'));
const hands = ((backup.payload || backup).hands || []).slice().sort((a, b) => a.ts - b.ts);
const store = new RecordingStore(arg('aufnahmen'));
const id = arg('aufnahme');
const info = store.info(id), times = store.times(id), t0 = Date.parse(info.start || info.created);
const frame = (seq) => decodePng(store.frame(id, seq).png);
const W = geo.W, H = geo.H;
const R = ([x, y, w, h]) => ({ x: x / W, y: y / H, w: w / W, h: h / H });
const card2 = (s) => (s.replace(/10/g, 'T').match(/[2-9TJQKA][cdhs]/g) || []);
const money = (u) => `${Math.floor(u / 100)},${String(u % 100).padStart(2, '0')}`;

// Handanfänge im Bild
const hw = geo.handwechsel;
const shortLog = (img) => { let bg = 0, n = 0; for (let x = hw.x0; x < hw.x1; x += 3) { const i = (hw.zeile * img.width + x) * 4; n++; if ([0, 1, 2].every((k) => Math.abs(img.data[i + k] - hw.farbe[k]) <= hw.toleranz)) bg++; } return bg >= hw.anteil * n; };
const starts = []; let prevShort = null;
for (let s = 0; s < times.length; s++) { const sh = shortLog(frame(s)); if (sh && prevShort === false) starts.push(s); prevShort = sh; }
if (!starts.length) throw new Error('keine Handanfänge im Bild gefunden – Geometrie „handwechsel“ prüfen');
// Zuordnung: erste Hand k so, dass die Streuung des Versatzes (Sicherung − Bild) über alle Handanfänge minimal ist
let best = null;
for (let k = 0; k + starts.length <= hands.length; k++) {
  const d = starts.map((s, i) => hands[k + i].ts - (t0 + times[s]));
  const spread = Math.max(...d) - Math.min(...d);
  if (!best || spread < best.spread) best = { k, spread, min: Math.min(...d), max: Math.max(...d) };
}
if (!best || best.spread > 1500) throw new Error(`Handanfänge im Bild passen nicht zur Sicherung (Streuung ${best && best.spread} ms)`);
const startOf = new Map(starts.map((s, i) => [hands[best.k + i], s]));
const handAt = (seq) => { let h = null; for (const [hh, s] of startOf) if (s <= seq) h = hh; return h; }; // Hand, deren Anfang zuletzt vor seq lag
// letzte Bilder einer Hand (vor dem nächsten Handanfang): zeigen Board und eigene Karten der Hand vollständig, so weit ausgeteilt
const endFrames = (h) => { const i = hands.indexOf(h), next = startOf.get(hands[i + 1]); return next == null ? [] : [next - 3, next - 2, next - 1].filter((q) => q > startOf.get(h)); };
// Stack-Beschriftung (L-H13): Der Trainer zeigt Nachkauf und Gegnertausch erst mit dem neuen Handkopf, und Hände ohne den eigenen
// Spieler spielt er ohne sichtbare Zwischenschritte zu Ende (Bild vor dem Handkopf zeigt dann keinen Endstand). Eindeutig ist das erste
// Bild einer Hand (und das folgende): angezeigt = Startstack − Blind, für jeden Platz, dessen erste freiwillige Aktion Fold oder Check
// ist (eine frühere Fold-/Check-Zeile ändert die Anzeige nicht); Plätze mit Call/Raise vor dem Fold werden nicht beschriftet.
const startLabels = (h) => h.seats.filter((st) => st.start > 0).flatMap((st) => {
  const own = (h.actions || []).filter((a) => a.s === st.seat);
  const blind = own.filter((a) => a.t === 'sb' || a.t === 'bb').reduce((q, a) => q + (a.add || 0), 0);
  const first = own.find((a) => a.t !== 'sb' && a.t !== 'bb');
  return !first || first.t === 'fold' || first.t === 'check' ? [{ seat: st.seat, shown: st.start - blind }] : [];
});
const firstFrames = (h) => { const s = startOf.get(h), i = hands.indexOf(h), next = startOf.get(hands[i + 1]); return [s, s + 1].filter((q) => q != null && q < times.length && (next == null || q < next)); };

const L = newLayout({ id: 'pokertrainer-2.1', trainer: 'PokerTrainer 2.1', name: geo.name, seats: 0 });
for (let i = 0; i < geo.seats.length; i++) L.regions.seats.push({ name: null, stack: null });
geo.board.forEach((r, i) => setRegion(L, `board:${i}`, R(r)));
geo.hero.forEach((r, i) => setRegion(L, `hero:${i}`, R(r)));
geo.seats.forEach((s, i) => { setRegion(L, `seat:${i}:stack`, R(s.stack)); if (s.token) setRegion(L, `seat:${i}:token`, R(s.token)); });
setRegion(L, 'log', R(geo.log));
L.card.rank = geo.card.rank; L.card.suit = geo.card.suit; if (geo.card.faceStrip) L.card.faceStrip = geo.card.faceStrip;
L.heroSeat = 0; L.logGrammar = 'pokertrainer-2.1';
Object.assign(L.thresholds, geo.thresholds || {});
const log = { schritte: [{ schritt: 'Handanfänge im Bild', anzahl: starts.length, ersteHand: hands[best.k].no, letzteHand: hands[best.k + starts.length - 1].no, versatzMs: [best.min, best.max] }], fehler: [] };

// 1. Prüfpunkte und Kartenvorderseite an einem Bild mit vollständigem Board
const sample = Number(geo.musterbild);
const img0 = frame(sample);
for (const c of geo.checks) learnCheck(img0, R(c), L, geo.checkTol || 40);
delete L.pendingChecks;
learnFace(img0, R(geo.board[0]), L);
log.schritte.push({ schritt: 'Prüfpunkte, Vorderseite', bild: sample, checks: L.checks.length, face: L.card.face });

// 2. Karten und Stacks aus beschrifteten Bildern
const counts = { karten: 0, stacks: 0 };
for (const h of startOf.keys()) for (const s of endFrames(h)) {
  const img = frame(s);
  if (!layoutMatches(img, L).ok) continue;
  const board = (h.board || []).map((c) => card2(c)[0]);
  L.regions.board.forEach((r, i) => {
    if (!board[i] || !cardPresent(img, r, L).present) return;
    try { if (learnCard(img, r, board[i], L)) counts.karten++; } catch (e) { log.fehler.push(`Bild ${s} Board ${i + 1}: ${e.message}`); }
  });
  const hero = card2(h.hero || '');
  L.regions.hero.forEach((r, i) => {
    if (hero.length !== 2 || !cardPresent(img, r, L).present) return;
    try { if (learnCard(img, r, hero[i], L)) counts.karten++; } catch (e) { log.fehler.push(`Bild ${s} eigene Karte ${i + 1}: ${e.message}`); }
  });
}
// Stacks: erstes Bild einer Hand
for (const h of startOf.keys()) {
  const s = startOf.get(h);
  const img = frame(s);
  if (!layoutMatches(img, L).ok) continue;
  for (const st of startLabels(h)) {
    if (Object.values(L.templates.digit).reduce((q, l) => q + l.length, 0) >= 10 * 12) break;
    try { learnNumber(img, L.regions.seats[st.seat].stack, money(st.shown), L); counts.stacks++; } catch (e) { log.fehler.push(`Bild ${s} Stack Sitz ${st.seat + 1} (${money(st.shown)}): ${e.message}`); }
  }
}
log.schritte.push({ schritt: 'Beschriftete Beispiele', ...counts });

// 3. Profil prüfen (Rundreise Export/Import) und auf denselben Bildern nachmessen
const P = validateLayout(JSON.parse(JSON.stringify(exportLayout(L))));
const status = layoutStatus(P);
const check = { bilder: 0, passend: 0, karten: { erkannt: 0, falsch: 0, unsicher: 0, beispiele: [] }, stacks: { erkannt: 0, falsch: 0, unsicher: 0, beispiele: [] } };
for (let s = 0; s < times.length; s += 2) {
  const h = handAt(s);
  check.bilder++;
  const img = frame(s);
  const res = recognizeFrame(img, P);
  if (res.layout !== 'passend') continue;
  check.passend++;
  if (!h) continue;
  const tally = (c, want, wo) => { if (c.state === 'erkannt') { if (c.card === want) check.karten.erkannt++; else { check.karten.falsch++; if (check.karten.beispiele.length < 10) check.karten.beispiele.push({ bild: s, hand: h.no, wo, erkannt: c.card, referenz: want ?? null }); } } else if (c.state === 'unsicher') check.karten.unsicher++; };
  const board = (h.board || []).map((c) => card2(c)[0]);
  res.board.forEach((c, i) => tally(c, board[i], `Board ${i + 1}`));
  const hero = card2(h.hero || '');
  res.hero.forEach((c, i) => tally(c, hero[i], `eigene Karte ${i + 1}`));
}
for (const h of startOf.keys()) for (const s of firstFrames(h)) {
  const res = recognizeFrame(frame(s), P);
  if (res.layout !== 'passend') continue;
  for (const st of startLabels(h)) {
    const r = res.stacks[st.seat];
    if (!r || r.state === 'leer') continue;
    if (r.state === 'erkannt') { if (r.value === st.shown) check.stacks.erkannt++; else { check.stacks.falsch++; if (check.stacks.beispiele.length < 10) check.stacks.beispiele.push({ hand: h.no, sitz: st.seat, bild: s, erkannt: r.value, referenz: st.shown }); } } else check.stacks.unsicher++;
  }
}
writeFileSync(arg('ausgabe'), `${JSON.stringify({ ...exportLayout(P), created: info.created }, null, 1)}\n`);
const bericht = { aufnahme: id, haende: hands.length, status, ...log, pruefung: check };
if (arg('bericht')) writeFileSync(arg('bericht'), JSON.stringify(bericht, null, 1));
console.log(JSON.stringify({ status, ...log, fehler: log.fehler.slice(0, 15), fehlerAnzahl: log.fehler.length, pruefung: check }, null, 1));
