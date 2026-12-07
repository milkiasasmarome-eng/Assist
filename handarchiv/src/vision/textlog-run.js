// Modul 06/07 (0.5.1): Hände einer abgeschlossenen Aufzeichnung aus Textprotokoll (OCR-Zeilen je Bild) und Bildangaben bilden.
// Eingabe je Bild: { t, res (recognizeFrame), lines (OCR des Protokollbereichs) }. Bildangaben je Hand: Startstacks aus dem letzten
// passenden Bild vor dem Handkopf (≤ 3 s) oder – Grammatik zeitfenster.startstacks 'ersteHandbilder', L-H13 – aus den ersten Bildern
// der Hand, Dealer-Marke aus den ersten Bildern der Hand (die Marke rückt mit dem Handkopf weiter),
// Board je Platz als häufigste sicher erkannte Karte der Hand. Platz je Name gilt für die ganze Partie und wird in jeder Hand gegen
// Button- und Blind-Reihenfolge geprüft; Startstacks fehlen im Bild ⇒ Fortschreibung aus der Vorhand (Bilanz des Protokolls).
import { mergeWindows, segmentHands, handFromTextlog, endStacks, resolveGrammar } from './textlog.js';

const stackOf = (x) => (x && x.state === 'erkannt' ? x.value : x && x.state === 'leer' ? 0 : -1);
const cardOf = (b) => (b && b.state === 'erkannt' ? b.card : b && b.state === 'leer' ? null : '?');

export function imageFactsFor(seg, next, frames, timing) {
  if (!timing) throw new Error('Zeitfenster der Grammatik fehlen');
  const before = frames.filter((f) => f.t < seg.startFrame && f.t >= seg.startFrame - timing.stackWindowMs && f.res && f.res.layout === 'passend');
  const at = before.length ? before[before.length - 1] : null;
  const during = frames.filter((f) => f.t >= seg.startFrame && (!next || f.t < next.startFrame) && f.res && f.res.layout === 'passend');
  const board = [];
  for (let i = 0; i < 5; i++) {
    const c = new Map();
    for (const f of during) { const x = cardOf(f.res.board[i]); if (x && x !== '?') c.set(x, (c.get(x) || 0) + 1); }
    const best = [...c].sort((a, b) => b[1] - a[1])[0];
    if (!best) break;
    board.push(best[0]);
  }
  const btn = during.slice(0, timing.dealerFrames).find((f) => f.res.button != null);
  // Handarchiv: eigene Karten (Bereich „hero“ des Layoutprofils) nur, wenn mindestens zwei Bilder dieselben beiden Karten sicher zeigen
  // und mindestens 80 % aller sicheren Lesungen der Hand übereinstimmen; sonst unbekannt
  const heroReads = new Map();
  for (const f of during) {
    const h = f.res.hero || [];
    if (h.length === 2 && h.every((x) => x && x.state === 'erkannt')) { const k = h[0].card + h[1].card; heroReads.set(k, (heroReads.get(k) || 0) + 1); }
  }
  const hr = [...heroReads].sort((a, b) => b[1] - a[1]), total = hr.reduce((q, x) => q + x[1], 0);
  const heroCards = hr.length && hr[0][1] >= 2 && hr[0][1] >= 0.8 * total ? hr[0][0] : null;
  const n = at ? at.res.stacks.length : (during[0]?.res.stacks.length || 6);
  if (timing.stacks === 'ersteHandbilder') { // L-H13: Startstacks aus den ersten Bildern der Hand (Rückrechnung in handFromTextlog)
    const first = during.slice(0, timing.dealerFrames);
    return { stacks: first.length ? first[0].res.stacks.map(stackOf) : Array(n).fill(-1), stackFrames: first.map((f) => ({ t: f.t, stacks: f.res.stacks.map(stackOf) })), button: btn ? btn.res.button : null, board, heroCards };
  }
  return { stacks: at ? at.res.stacks.map(stackOf) : Array(n).fill(-1), button: btn ? btn.res.button : null, board, heroCards };
}

/**
 * @param {{t:number, res:object, lines:string[]}[]} frames zeitlich geordnet
 * @param {{trainer:string, recording:string, grammar:object|string, heroSeat?:number|null, recordingStart?:number, skipHand?:(h:number)=>boolean}} o
 *        grammar: vom Adapter (Pflicht); recordingStart: Beginn der Aufnahme (ms seit 1970, sofern bekannt) – Ordnungsschlüssel über mehrere
 *        Aufnahmen (Prüfbefund M3); skipHand: Hände nur lernen, nicht werten
 */
export function handsFromTextlog(frames, { trainer, recording, grammar, heroSeat = null, recordingStart = 0, skipHand = () => false }) {
  grammar = resolveGrammar(grammar);
  const ordered = [...frames].sort((a, b) => a.t - b.t);
  const merged = mergeWindows(ordered.map((f) => ({ frame: f.t, lines: f.lines || [] })), { grammar });
  const segs = segmentHands(merged, { grammar });
  const accepted = [], rejected = [], seatMap = new Map(), segments = [];
  let carry = null, carryFor = null;
  let game = null, level = null, pending = new Map();
  // Handarchiv (L-H07): Profile, deren Trainer Stacks zwischen Händen ohne Protokollzeile ändert (automatischer Nachkauf), schalten die
  // Fortschreibung ab – Startstacks dann nur aus dem Bild
  const allowCarry = !(grammar.table && grammar.table.carry === false);
  segs.forEach((seg, i) => {
    // Prüfbefund M8: neue Partie ⇒ neue Sitzordnung, keine Fortschreibung über die Partiegrenze
    if (seg.game !== game) { seatMap.clear(); pending = new Map(); carry = null; carryFor = null; level = null; game = seg.game; }
    const learnOnly = skipHand(seg.hand);
    const img = imageFactsFor(seg, segs[i + 1], ordered, grammar.timing);
    const r = handFromTextlog(seg, img, { trainer, recording, carry: allowCarry && carryFor === seg.hand ? carry : null, seatMap, pendingSeats: pending, heroSeat, selfName: grammar.table ? grammar.table.selfName : null, recordingStart, blindLevel: level });
    if (r.level) level = r.level;
    // unbestätigter Spielerwechsel: nur für die unmittelbar folgende Hand vormerken
    pending = new Map((r.seatCandidates || []).map((c) => [c.seat, c.name]));
    // bestätigter Wechsel: bisherigen Namen des Platzes aus der Sitzordnung nehmen
    for (const c of r.seatChange || []) if (seatMap.get(c.from) === c.seat) seatMap.delete(c.from);
    if (r.seatMap) for (const [k, v] of r.seatMap) seatMap.set(k, v);
    if (!r.ok) { if (!learnOnly) { rejected.push({ game: seg.game, hand: seg.hand, reasons: r.reasons }); segments.push({ seg, ok: false, reasons: r.reasons, img }); } carry = r.end || null; carryFor = r.end ? seg.hand + 1 : null; return; }
    carry = endStacks(r.hand); carryFor = seg.hand + 1;
    if (!learnOnly) { accepted.push(r.hand); segments.push({ seg, ok: true, handId: r.hand.id, img }); }
  });
  // Handarchiv: segments = jede Hand des Protokolls mit Ergebnis (für Teilbeobachtungen und Datenqualität)
  return { accepted, rejected, segments, lines: merged.lines.length, gaps: merged.gaps.length, handsInLog: segs.length };
}
