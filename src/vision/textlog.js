// Modul 06/07 (0.5.1): Auswertung des sichtbaren Textprotokolls eines Trainers in abgeschlossenen Bildaufzeichnungen (Betriebsart A).
// Viele Trainer zeigen neben dem Tisch ein laufendes Protokoll („Log“) mit Handnummer, Aktionen, Namen und Beträgen. Es steht in den
// Aufzeichnungen vollständig, auch wenn die Beschriftungen an den Plätzen nur kurz sichtbar sind (Ursachenanalyse R5/R6,
// docs/BILDERKENNUNG_URSACHEN_0.5.md). Die Texterkennung selbst (OCR) liefert der Aufrufer je Bild als Zeilenliste; dieses Modul
// ist davon unabhängig und rein (Tests ohne OCR).
//
// Ablauf: Fenster je Bild → zusammengeführte Zeilenfolge (unscharfe Ausrichtung) → Zeilen nach Grammatik → Hände an den Handköpfen
// → Sitze über Button (Marke im Bild) und Reihenfolge der Blinds/ersten Aktionen → Hand über die Regel-Engine (handFromRows).
// Unsichere oder fehlende Angaben bleiben unbekannt: Eine Hand wird nur gebildet, wenn Kopf, Blinds, alle Aktionen bis zum Ende,
// Startstacks aller beteiligten Sitze und das Board der erreichten Straße sicher vorliegen. Herkunft: visuell-<trainer>, via
// 'bildauswertung-textprotokoll'.
import { handFromRows } from '../data/adapters/pokerth-log.js';
import { sourceNs } from './to-memory.js';

const lev = (a, b) => {
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } }
  return d[b.length];
};

/** Grammatiken je Trainer (vorab festgelegt; Zeilen, die keiner Regel entsprechen, werden nicht verwendet). */
export const GRAMMARS = Object.freeze({
  'pokerth-1.1': Object.freeze({
    street: /^(?:[^A-Za-z#]|\b\w{1,2}\b)*\s*(Flop|Turn|Tur|Tun|Tum|River|Rive)\b[^$]*\[/,
    streetFallback: /^[^\[]{0,14}\[[^\]$]{2,}\]?\s*$/,
    rules: [
      [/^## Game: (\d+) \| Hand: (\d+) ##$/, (m) => ({ kind: 'hand', game: +m[1], hand: +m[2] })],
      // „small“/„big“ tolerant (OCR liest „big“ oft als „hig“); entschieden über den Anfangsbuchstaben, Betrag streng
      [/^(.+?) posts (s\w{3,4}|[bhk][il1]g) blind \(\$([\d,]+)\)$/, (m) => ({ kind: 'act', name: m[1], action: m[2][0] === 's' ? 'posts small blind' : 'posts big blind', amount: num(m[3]) })],
      [/^(.+?) (checks|folds)\.$/, (m) => ({ kind: 'act', name: m[1], action: m[2] })],
      [/^(.+?) (calls|bets) \$([\d,]+)\.$/, (m) => ({ kind: 'act', name: m[1], action: m[2], amount: num(m[3]) })],
      [/^(.+?) is all in with \$([\d,]+)\.$/, (m) => ({ kind: 'act', name: m[1], action: 'is all in with', amount: num(m[2]) })],
      [/^(.+?) wins \$([\d,]+)( \(side pot\))?$/, (m) => ({ kind: 'act', name: m[1], action: m[3] ? 'wins (side pot)' : 'wins', amount: num(m[2]) })],
      [/^(.+?) shows /, (m) => ({ kind: 'act', name: m[1], action: 'shows' })],
      [/^(.+?) sits out/, (m) => ({ kind: 'act', name: m[1], action: 'sits out' })],
      [/^(.+?) has \[/, (m) => ({ kind: 'info', name: m[1] })],
    ],
  }),
});
const num = (s) => Number(String(s).replace(/,/g, ''));

export function parseLine(line, grammar = 'pokerth-1.1') {
  const G = GRAMMARS[grammar];
  if (!G) throw new Error(`Unbekannte Protokollgrammatik ${grammar}`);
  const s = G.street.exec(line);
  if (s) return { kind: 'street', street: { F: 1, T: 2, R: 3 }[s[1][0]] };
  for (const [rx, f] of G.rules) { const m = line.match(rx); if (m) return f(m); }
  // nach R7: Straßenzeile mit verlesenem Namen („Turm“, „Rivero“): Zeile mit Kartenklammer, ohne Betrag und ohne Aktionswort ⇒ nächste Straße
  if (G.streetFallback && G.streetFallback.test(line) && !/\$|\b(shows|has|wins|posts|calls|bets|checks|folds)\b/i.test(line)) return { kind: 'street', street: null };
  return null;
}

/** Vergleichsform einer Zeile: Straßenzeilen nur über den Straßennamen, sonst Buchstaben, Ziffern und $. */
// Vergleichsform: bekannte Straßen über ihre Nummer, tolerant erkannte Straßenzeilen (Nummer unbekannt) wie normaler Text
function canon(l, grammar) { const p = parseLine(l, grammar); return p && p.kind === 'street' && p.street != null ? `STRASSE:${p.street}` : l.replace(/[^A-Za-z0-9$]/g, ''); }
const same = (a, b, g) => { const x = canon(a, g), y = canon(b, g); if (x === y) return true; if (x.startsWith('STRASSE') || y.startsWith('STRASSE')) return false; return lev(x, y) <= Math.max(1, Math.floor(0.15 * Math.max(x.length, y.length))); };

/**
 * Fenster je Bild ([{frame, lines}], zeitlich geordnet) zu einer Zeilenfolge zusammenführen. Jedes Fenster ist ein zusammenhängender
 * Ausschnitt des wachsenden Protokolls; Ausrichtung mit der größten Überlappung, bei der ≥ 75 % der Zeilen unscharf gleich sind.
 * Ohne Ausrichtung (z. B. nach einer Lücke zwischen zwei Bildern) wird eine Lücke vermerkt; die Hand mit Lücke ist unvollständig.
 * @returns {{lines:{text:string, frame:number}[], gaps:number[]}}
 */
export function mergeWindows(perFrame, { grammar = 'pokerth-1.1' } = {}) {
  const seq = [], gaps = [];
  for (const { frame, lines } of perFrame) {
    if (!lines.length) continue;
    if (!seq.length) { for (const l of lines) seq.push({ text: l, frame, variants: [l] }); continue; }
    let best = null;
    for (let s0 = 0; s0 < Math.min(3, lines.length); s0++) {
      for (let j = Math.max(0, seq.length - 16); j < seq.length; j++) {
        const k = Math.min(seq.length - j, lines.length - s0);
        if (k < 2) continue;
        let m = 0; for (let i = 0; i < k; i++) if (same(lines[s0 + i], seq[j + i].text, grammar)) m++;
        if (m / k >= 0.75 && (!best || k > best.k || (k === best.k && m > best.m))) best = { k, m, s0 };
      }
    }
    if (!best) { gaps.push(seq.length); for (const l of lines) seq.push({ text: l, frame, variants: [l] }); continue; }
    const j0 = seq.length - best.k;
    for (let i = 0; i < best.k; i++) if (same(lines[best.s0 + i], seq[j0 + i].text, grammar)) seq[j0 + i].variants.push(lines[best.s0 + i]);
    for (const l of lines.slice(best.s0 + best.k)) seq.push({ text: l, frame, variants: [l] });
  }
  // Lesart je Zeile: häufigste Variante, die der Grammatik entspricht (sonst häufigste überhaupt); die oberste Zeile eines Fensters ist
  // oft halb verdeckt, dieselbe Zeile steht in anderen Bildern vollständig
  for (const l of seq) {
    const count = new Map(); for (const v of l.variants || [l.text]) count.set(v, (count.get(v) || 0) + 1);
    const ranked = [...count].sort((a, b) => b[1] - a[1]);
    const parsed = ranked.find(([v]) => parseLine(v, grammar));
    l.text = (parsed || ranked[0])[0]; l.readings = l.variants ? l.variants.length : 1; delete l.variants;
  }
  return { lines: seq, gaps };
}

/** Zeilenfolge → Hände (an den Handköpfen getrennt), mit Bild des Kopfes und Lückenkennzeichen. */
export function segmentHands(merged, { grammar = 'pokerth-1.1' } = {}) {
  const hands = []; let cur = null, street = 0;
  merged.lines.forEach((l, idx) => {
    const p = parseLine(l.text, grammar);
    if (merged.gaps.includes(idx) && cur) cur.gap = true;
    // nicht lesbar zählt nur, wenn die Zeile ein Aktionswort enthält (Showdown-Beschreibungen, umbrochene Zeilen u. Ä. sind ohne Belang)
    if (!p) { if (cur && /\b(posts|calls|bets|checks|folds|all in|wins|raises)\b/i.test(l.text)) cur.unparsed++; return; }
    if (p.kind === 'hand') { cur = { game: p.game, hand: p.hand, startFrame: l.frame, endFrame: l.frame, rows: [], unparsed: 0, gap: false }; hands.push(cur); street = 0; return; }
    if (!cur) return;
    cur.endFrame = l.frame;
    if (p.kind === 'street') { street = p.street ?? Math.min(3, street + 1); return; }
    if (p.kind === 'info') return;
    cur.rows.push({ name: p.name, action: p.action, amount: p.amount ?? null, street: ['wins', 'wins (side pot)', 'shows'].includes(p.action) ? 4 : street });
  });
  return hands;
}

const R = '23456789TJQKA', SU = 'dhsc';
const code = (c) => (typeof c === 'string' && c.length === 2 && R.includes(c[0]) && SU.includes(c[1]) ? SU.indexOf(c[1]) * 13 + R.indexOf(c[0]) : null);

/**
 * Hand aus Protokollzeilen und Bildangaben bilden.
 * @param {object} seg   aus segmentHands
 * @param {{stacks:(number|null)[], button:number|null, board:string[]}} img  Startstacks (Bild vor dem Handkopf), Button-Sitz
 *        (Dealer-Marke), Board der Hand (letztes sichere Board vor dem nächsten Handkopf)
 * @param {{trainer:string, recording:string, carry?:Map<string,number>, seatMap?:Map<string,number>}} o  carry: Endstacks der Vorhand je
 *        Name (Fortschreibung); seatMap: Platz je Name innerhalb der Partie (Spieler behalten ihren Platz; jede Hand wird dagegen geprüft)
 * @returns {{ok:true, hand}|{ok:false, reasons:string[]}}
 */
export function handFromTextlog(seg, img, { trainer, recording, carry = null, seatMap = null }) {
  const out = handFromTextlogInner(seg, img, { trainer, recording, carry, seatMap });
  // Fortschreibung auch für abgelehnte Hände: Endstack je Name = Start (Bild oder Vorhand) − Einsätze + Auszahlung, sofern das
  // Protokoll der Hand vollständig ist (keine Lücke, keine unlesbare Aktionszeile) und alle Startwerte bekannt sind
  // nur wenn allein Bildangaben fehlten (Dealer-Marke, Button-Platz) – nicht bei Regelverstoß oder Widerspruch (Lesefehler, R7)
  const imageSide = !out.ok && out.reasons.every((x) => /Dealer-Marke|Button-Platz|Board/.test(x));
  if (!out.end && imageSide && !seg.gap && !seg.unparsed && carry && seg.rows.some((r) => /^wins/.test(r.action))) {
    const names = [...new Set(seg.rows.filter((r) => r.street === 0 && !['shows', 'wins', 'wins (side pot)', 'sits out'].includes(r.action)).map((r) => r.name))];
    if (names.length && names.every((n) => carry.has(n))) {
      const end = new Map();
      for (const n of names) end.set(n, carry.get(n) - seg.rows.filter((x) => x.name === n && /^(posts|calls|bets|is all in)/.test(x.action)).reduce((q, x) => q + (x.amount || 0), 0) + seg.rows.filter((x) => x.name === n && /^wins/.test(x.action)).reduce((q, x) => q + (x.amount || 0), 0));
      for (const [n, v] of carry) if (!end.has(n)) end.set(n, v); // nicht beteiligte Spieler unverändert
      out.end = end;
    }
  }
  return out;
}

function handFromTextlogInner(seg, img, { trainer, recording, carry = null, seatMap = null }) {
  const reasons = [];
  if (seg.gap) reasons.push('Lücke im Textprotokoll');
  if (seg.unparsed) reasons.push(`${seg.unparsed} Protokollzeile(n) nicht lesbar`);
  if (img.button == null) reasons.push('Dealer-Marke nicht sicher erkannt');

  const sb = seg.rows.find((r) => r.action === 'posts small blind'), bb = seg.rows.find((r) => r.action === 'posts big blind');
  if (!sb || !bb) reasons.push('Blinds im Textprotokoll fehlen');
  if (!seg.rows.some((r) => r.action === 'wins' || r.action === 'wins (side pot)')) reasons.push('Handende (Auszahlung) fehlt');
  if (reasons.length) return { ok: false, reasons };
  // Sitze in Uhrzeigerreihenfolge ab Button: aktive Sitze = Startstack > 0; Namen über die Reihenfolge der ersten Vorflop-Handlung
  // Beteiligte Plätze: bekannte Plätze der Namen (Partie, seatMap) oder – ohne sie – Plätze mit erkanntem Stack (> 0). Unsichere Felder
  // (-1) gelten nicht als belegt (leere Plätze werden im Bild oft unsicher statt leer gelesen, R6).
  const n = img.stacks.length, active = [];
  const namesHere = []; for (const r of seg.rows) if (r.street === 0 && !['shows', 'wins', 'wins (side pot)', 'sits out'].includes(r.action) && !namesHere.includes(r.name)) namesHere.push(r.name);
  const known = seatMap && namesHere.every((nm) => seatMap.has(nm)) ? new Set(namesHere.map((nm) => seatMap.get(nm))) : null;
  for (let k = 1; k <= n; k++) { const s = (img.button + k) % n; if (known ? known.has(s) : img.stacks[s] > 0) active.push(s); }
  if (!active.includes(img.button)) return { ok: false, reasons: ['Button-Platz nicht beteiligt (totes Button oder Marke falsch)'] };
  const order = active.length === 2 ? [img.button, active.find((s) => s !== img.button)] : active; // Heads-up: Button = Small Blind
  const firstPre = [];
  for (const r of seg.rows) if (r.street === 0 && !['shows', 'wins', 'wins (side pot)', 'sits out'].includes(r.action) && !firstPre.includes(r.name)) firstPre.push(r.name);
  if (firstPre.length !== order.length) return { ok: false, reasons: [`Sitzzuordnung unsicher (${firstPre.length} Namen, ${order.length} Plätze mit Stack)`] };
  const seatOf = new Map(firstPre.map((nm, i) => [nm, order[i]]));
  if (seatMap) for (const [nm, st] of seatOf) { if (seatMap.has(nm) && seatMap.get(nm) !== st) return { ok: false, reasons: [`Platz von ${nm} widerspricht der Partie (${seatMap.get(nm) + 1} statt ${st + 1})`] }; }
  const names = new Map(), handRow = { HandID: seg.hand, UniqueGameID: seg.game, Dealer_Seat: img.button + 1, Sb_Amount: sb.amount, Bb_Amount: bb.amount };
  // Startstack je Sitz: Bildwert, sonst Fortschreibung aus der Vorhand (Start − Einsätze + Auszahlung); beide vorhanden ⇒ müssen gleich sein
  for (const [nm, s] of seatOf) {
    names.set(`${seg.game}/${s + 1}`, nm);
    const v = img.stacks[s] > 0 ? img.stacks[s] : null, c = carry ? carry.get(nm) ?? null : null;
    if (v != null && c != null && v !== c) return { ok: false, reasons: [`Startstack ${nm}: Bild ${v} ≠ Fortschreibung ${c}`] };
    const stack = v ?? c;
    if (stack == null) return { ok: false, reasons: ['Startstack unsicher (weder Bild noch Fortschreibung)'] };
    handRow[`Seat_${s + 1}_Cash`] = stack;
  }
  img.board.slice(0, 5).forEach((c, i) => { handRow[`BoardCard_${i + 1}`] = code(c); });
  const rows = [];
  for (const [i, r] of seg.rows.entries()) {
    if (!seatOf.has(r.name)) return { ok: false, reasons: [`unbekannter Name „${r.name}“`] };
    rows.push({ ActionID: i + 1, HandID: seg.hand, UniqueGameID: seg.game, BeRo: r.street, Player: seatOf.get(r.name) + 1, Action: r.action, Amount: r.amount });
  }
  const ns = sourceNs(trainer), seatsUsed = new Map(seatOf), handId = `${String(recording).slice(0, 12)}-g${seg.game}-h${seg.hand}`;
  const r = handFromRows(handRow, rows, names, { ns, handId, via: 'bildauswertung-textprotokoll', method: 'model', ts: seg.startFrame, extra: { recording, game: seg.game, hand: seg.hand } });
  // Endstacks aus der Bilanz des vollständigen Protokolls (unabhängig vom Board), für die Fortschreibung in die Folgehand
  const end = new Map();
  for (const [nm, st] of seatOf) {
    const put = seg.rows.filter((x) => x.name === nm && /^(posts|calls|bets|is all in)/.test(x.action)).reduce((q, x) => q + (x.amount || 0), 0);
    const won = seg.rows.filter((x) => x.name === nm && /^wins/.test(x.action)).reduce((q, x) => q + (x.amount || 0), 0);
    end.set(nm, handRow[`Seat_${st + 1}_Cash`] - put + won);
  }
  // nach R7: abgelehnte Hände geben Endstacks nur weiter, wenn allein Bildangaben fehlten (Board), nicht bei Regelverstoß (Lesefehler)
  const imageOnly = !r.ok && r.reasons.every((x) => /Board/.test(x));
  return r.ok ? { ...r, seatMap: seatsUsed, end } : { ...r, seatMap: seatsUsed, ...(imageOnly ? { end } : {}) };
}

/** Endstacks einer gebildeten Hand je Name (Start − Einsätze + Auszahlung) – Startwerte der Folgehand (Fortschreibung). */
export function endStacks(hand) {
  const m = new Map();
  for (const s of hand.seats) m.set(s.name, s.stack - hand.actions.filter((a) => a.seat === s.seat).reduce((q, a) => q + a.amount, 0) + (hand.result.collected[s.seat] || 0));
  return m;
}
