// Modul 06/07 (0.5.1): Auswertung des sichtbaren Textprotokolls eines Trainers in abgeschlossenen Bildaufzeichnungen (Betriebsart A).
// Viele Trainer zeigen neben dem Tisch ein laufendes Protokoll („Log“) mit Handnummer, Aktionen, Namen und Beträgen. Es steht in den
// Aufzeichnungen vollständig, auch wenn die Beschriftungen an den Plätzen nur kurz sichtbar sind (Ursachenanalyse R5/R6,
// docs/BILDERKENNUNG_URSACHEN_0.5.md). Die Texterkennung selbst (OCR) liefert der Aufrufer je Bild als Zeilenliste; dieses Modul
// ist davon unabhängig und rein (Tests ohne OCR).
//
// Ablauf: Fenster je Bild → zusammengeführte Zeilenfolge (unscharfe Ausrichtung) → Zeilen nach Grammatik → Hände an den Handköpfen
// → Sitze über Button (Marke im Bild) und Reihenfolge der Blinds/ersten Aktionen → Hand über den neutralen Baustein
// src/data/build-hand.js (Regel-Engine). 0.6.0 (Befund A1/A2): trainerneutral – die Grammatik (Kopfzeile, Aktionswörter, Zuordnung zu
// neutralen Aktionsarten, Zeitfenster) kommt als Datenobjekt aus dem Profil der Trainingsumgebung (pai.grammatik/1, übersetzt durch
// src/layouts/grammar.js); dieses Modul kennt keine Trainernamen und keine Tabellenformate.
// Unsichere oder fehlende Angaben bleiben unbekannt: Eine Hand wird nur gebildet, wenn Kopf, Blinds, alle Aktionen bis zum Ende,
// Startstacks aller beteiligten Sitze, sicher gelesene Namen und das Board der erreichten Straße vorliegen. Herkunft: visuell-<trainer>,
// via 'bildauswertung-textprotokoll'.
import { buildHand } from '../data/build-hand.js';
import { sourceNs } from './to-memory.js';

const lev = (a, b) => {
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } }
  return d[b.length];
};

/** Registrierte Grammatiken (von Adaptern eingetragen; dieses Modul enthält keine). */
const GRAMMARS = new Map();
const REQUIRED_KEYS = ['id', 'label', 'street', 'streetOf', 'rules', 'actionWords', 'timing'];
export function registerGrammar(g) {
  for (const k of REQUIRED_KEYS) if (!(k in g)) throw new Error(`Grammatik ohne ${k}`);
  if (!/^[a-z0-9.-]{1,40}$/.test(g.id)) throw new Error('Grammatik-Kennung ungültig');
  GRAMMARS.set(g.id, g);
  return g;
}
export const registeredGrammars = () => [...GRAMMARS.values()].map((g) => ({ id: g.id, label: g.label }));
/** Grammatik als Objekt oder registrierte Kennung; ohne Angabe Fehler (keine trainerspezifische Vorgabe im Kern). */
export function resolveGrammar(g) {
  if (g && typeof g === 'object') return g;
  if (typeof g === 'string' && GRAMMARS.has(g)) return GRAMMARS.get(g);
  throw new Error(g ? `Protokollgrammatik „${g}“ nicht verfügbar (Adapter nicht geladen oder entfernt)` : 'Protokollgrammatik fehlt');
}

export function parseLine(line, grammar) {
  const G = resolveGrammar(grammar);
  const s = G.street.exec(line);
  if (s) return { kind: 'street', street: G.streetOf(s[1]) };
  for (const [rx, f] of G.rules) { const m = line.match(rx); if (m) return f(m); }
  if (G.streetFallback && G.streetFallback.test(line) && !(G.notStreet && G.notStreet.test(line))) return { kind: 'street', street: null };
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
export function mergeWindows(perFrame, { grammar } = {}) {
  grammar = resolveGrammar(grammar);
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

/** Zeilenfolge → Hände (an den Handköpfen getrennt), mit Bild des Kopfes, Lückenkennzeichen und Lesungen je Zeile. */
export function segmentHands(merged, { grammar } = {}) {
  const G = resolveGrammar(grammar);
  const hands = []; let cur = null, street = 0;
  merged.lines.forEach((l, idx) => {
    const p = parseLine(l.text, G);
    // Handarchiv: Straße jeder Lücke bzw. nicht lesbaren Zeile vermerken (Teilbeobachtungen nutzen nur lückenlose Straßen). Eine Lücke
    // liegt vor dieser Zeile; sie kann die laufende und – bei einer Straßenzeile – die neue Straße betreffen.
    if (merged.gaps.includes(idx) && cur) { cur.gap = true; cur.gapStreets.push(street); if (p && p.kind === 'street') cur.gapStreets.push(p.street ?? Math.min(3, street + 1)); }
    // nicht lesbar zählt nur, wenn die Zeile ein Aktionswort enthält (Showdown-Beschreibungen, umbrochene Zeilen u. Ä. sind ohne Belang)
    if (!p) { if (cur && G.actionWords.test(l.text)) { cur.unparsed++; cur.unparsedStreets.push(street); } return; }
    if (p.kind === 'hand') { cur = { game: p.game, hand: p.hand, startFrame: l.frame, endFrame: l.frame, rows: [], unparsed: 0, gap: false, gapStreets: [], unparsedStreets: [], maxStreet: 0, ...(p.button ? { button: p.button } : {}) }; hands.push(cur); street = 0; return; }
    if (!cur) return;
    cur.endFrame = l.frame;
    if (p.kind === 'street') { street = p.street ?? Math.min(3, street + 1); cur.maxStreet = Math.max(cur.maxStreet, street); return; }
    if (p.kind === 'info') return;
    let act = p.act, amount = p.amount ?? null;
    if (act === 'to') {
      // Handarchiv: Bet/Raise „auf“ Gesamteinsatz der Straße ⇒ gesetzte Chips = Gesamteinsatz − bisheriger Einsatz dieser Straße
      const before = cur.rows.filter((r) => r.name === p.name && r.street === street && PUT.has(r.act)).reduce((q, r) => q + (r.amount || 0), 0);
      if (!(amount > before)) { cur.unparsed++; cur.unparsedStreets.push(street); return; }
      act = 'put'; amount -= before;
    }
    cur.rows.push({ name: p.name, action: p.action, act, amount, street: ['win', 'show'].includes(act) ? 4 : street, readings: l.readings ?? 1 });
  });
  return hands;
}

const PRE_EXCLUDED = new Set(['show', 'win', 'ignore']);
const PUT = new Set(['sb', 'bb', 'call', 'put']);
const namesInOrder = (seg) => { const out = []; for (const r of seg.rows) if (r.street === 0 && !PRE_EXCLUDED.has(r.act) && !out.includes(r.name)) out.push(r.name); return out; };
const balance = (seg, nm) => seg.rows.filter((x) => x.name === nm && PUT.has(x.act)).reduce((q, x) => q + (x.amount || 0), 0);
const winnings = (seg, nm) => seg.rows.filter((x) => x.name === nm && x.act === 'win').reduce((q, x) => q + (x.amount || 0), 0);

/**
 * Hand aus Protokollzeilen und Bildangaben bilden.
 * @param {object} seg   aus segmentHands
 * @param {{stacks:(number|null)[], button:number|null, board:string[]}} img  Startstacks (Bild vor dem Handkopf), Button-Sitz
 *        (Dealer-Marke), Board der Hand (letztes sichere Board vor dem nächsten Handkopf)
 * @param {{trainer:string, recording:string, carry?:Map<string,number>, seatMap?:Map<string,number>, heroSeat?:number|null,
 *          recordingStart?:number|null}} o
 *        carry: Endstacks der Vorhand je Name (Fortschreibung); seatMap: Platz je Name innerhalb der Partie (Spieler behalten ihren Platz;
 *        jede Hand wird dagegen geprüft); heroSeat: Platz des eigenen Spielers laut Layoutprofil
 * @returns {{ok:true, hand}|{ok:false, reasons:string[]}}
 */
export function handFromTextlog(seg, img, { trainer, recording, carry = null, seatMap = null, heroSeat = null, recordingStart = 0, blindLevel = null }) {
  const out = handFromTextlogInner(seg, img, { trainer, recording, carry, seatMap, heroSeat, recordingStart, blindLevel });
  // Fortschreibung auch für abgelehnte Hände: Endstack je Name = Start (Bild oder Vorhand) − Einsätze + Auszahlung, sofern das
  // Protokoll der Hand vollständig ist (keine Lücke, keine unlesbare Aktionszeile) und alle Startwerte bekannt sind –
  // nur wenn allein Bildangaben fehlten (Dealer-Marke, Button-Platz, Board), nicht bei Regelverstoß oder Widerspruch (Lesefehler, R7)
  const imageSide = !out.ok && out.reasons.every((x) => /Dealer-Marke|Button-Platz|Board/.test(x));
  if (!out.end && imageSide && !seg.gap && !seg.unparsed && carry && seg.rows.some((r) => r.act === 'win')) {
    const names = namesInOrder(seg);
    if (names.length && names.every((n) => carry.has(n))) {
      const end = new Map();
      for (const n of names) end.set(n, carry.get(n) - balance(seg, n) + winnings(seg, n));
      for (const [n, v] of carry) if (!end.has(n)) end.set(n, v); // nicht beteiligte Spieler unverändert
      out.end = end;
    }
  }
  return out;
}

function handFromTextlogInner(seg, img, { trainer, recording, carry = null, seatMap = null, heroSeat = null, recordingStart = 0, blindLevel = null }) {
  const reasons = [];
  if (seg.gap) reasons.push('Lücke im Textprotokoll');
  if (seg.unparsed) reasons.push(`${seg.unparsed} Protokollzeile(n) nicht lesbar`);
  if (img.button == null) reasons.push('Dealer-Marke nicht sicher erkannt');
  const sb = seg.rows.find((r) => r.act === 'sb'), bb = seg.rows.find((r) => r.act === 'bb');
  if (!sb || !bb) reasons.push('Blinds im Textprotokoll fehlen');
  if (!seg.rows.some((r) => r.act === 'win')) reasons.push('Handende (Auszahlung) fehlt');
  if (reasons.length) return { ok: false, reasons };
  // Sitze in Uhrzeigerreihenfolge ab Button: Beteiligte Plätze = bekannte Plätze der Namen (Partie, seatMap) oder – ohne sie – Plätze
  // mit erkanntem Stack (> 0). Unsichere Felder (-1) gelten nicht als belegt (leere Plätze werden im Bild oft unsicher gelesen, R6).
  const n = img.stacks.length, active = [];
  const firstPre = namesInOrder(seg);
  const known = seatMap && firstPre.every((nm) => seatMap.has(nm)) ? new Set(firstPre.map((nm) => seatMap.get(nm))) : null;
  for (let k = 1; k <= n; k++) { const s = (img.button + k) % n; if (known ? known.has(s) : img.stacks[s] > 0) active.push(s); }
  if (!active.includes(img.button)) return { ok: false, reasons: ['Button-Platz nicht beteiligt (totes Button oder Marke falsch)'] };
  const order = active.length === 2 ? [img.button, active.find((s) => s !== img.button)] : active; // Heads-up: Button = Small Blind
  if (firstPre.length !== order.length) return { ok: false, reasons: [`Sitzzuordnung unsicher (${firstPre.length} Namen, ${order.length} Plätze mit Stack)`] };
  const seatOf = new Map(firstPre.map((nm, i) => [nm, order[i]]));
  // Handarchiv: nennt der Handkopf den Button (z. B. „Button: Name“), muss er zur Dealer-Marke passen
  if (seg.button && [...seatOf].find(([, st]) => st === img.button)?.[0] !== seg.button) return { ok: false, reasons: [`Button laut Protokoll („${seg.button}“) passt nicht zur Dealer-Marke`] };
  if (seatMap) {
    for (const [nm, st] of seatOf) if (seatMap.has(nm) && seatMap.get(nm) !== st) return { ok: false, reasons: [`Platz von ${nm} widerspricht der Partie (${seatMap.get(nm) + 1} statt ${st + 1})`] };
    // 0.6.0 (OCR-Namensunsicherheit): ein anderer Name auf einem in der Partie bereits belegten Platz ist unsicher (Fehllesung oder
    // Platzwechsel) – nicht raten, Hand zurückstellen
    for (const [nm, st] of seatOf) for (const [old, s2] of seatMap) if (s2 === st && old !== nm) return { ok: false, reasons: [`Name auf Platz ${st + 1} unsicher („${nm}“, in der Partie „${old}“)`] };
  }
  // Ein Name, dessen Zeilen in dieser Hand nur je einmal gelesen wurden, gilt als unsicher (kein zweites Bild bestätigt die Lesart)
  for (const nm of seatOf.keys()) if (!seg.rows.some((r) => r.name === nm && r.readings >= 2)) return { ok: false, reasons: [`Name „${nm}“ unsicher gelesen (nur eine Lesung)`] };
  // Startstack je Sitz: Bildwert, sonst Fortschreibung aus der Vorhand (Start − Einsätze + Auszahlung); beide vorhanden ⇒ müssen gleich sein
  const seats = [];
  for (const [nm, s] of seatOf) {
    const v = img.stacks[s] > 0 ? img.stacks[s] : null, c = carry ? carry.get(nm) ?? null : null;
    if (v != null && c != null && v !== c) return { ok: false, reasons: [`Startstack ${nm}: Bild ${v} ≠ Fortschreibung ${c}`] };
    const stack = v ?? c;
    if (stack == null) return { ok: false, reasons: ['Startstack unsicher (weder Bild noch Fortschreibung)'] };
    seats.push({ seat: s, name: nm, stack, stackFrom: v != null ? 'beobachtet' : 'abgeleitet' });
  }
  for (const r of seg.rows) if (!seatOf.has(r.name)) return { ok: false, reasons: [`unbekannter Name „${r.name}“`] };
  // Blindstufe (R8, L-100): Das Protokoll zeigt nur den gesetzten Betrag. Setzt ein Blind all-in weniger als die Stufe, ist die Stufe
  // nicht sichtbar ⇒ aus der Vorhand derselben Partie mit gleicher anderer Blindhöhe übernehmen (abgeleitet), sonst ablehnen.
  const stackOf = (nm) => seats.find((x) => x.name === nm).stack;
  const sbAllIn = sb.amount >= stackOf(sb.name), bbAllIn = bb.amount >= stackOf(bb.name);
  let level = { sb: sb.amount, bb: bb.amount }, levelDerived = null;
  if (sbAllIn || bbAllIn) {
    const ok = blindLevel && (sbAllIn ? !bbAllIn && blindLevel.bb === bb.amount && blindLevel.sb >= sb.amount : !sbAllIn && blindLevel.sb === sb.amount && blindLevel.bb >= bb.amount);
    if (!ok) return { ok: false, reasons: ['Blindstufe unsicher (Blind all-in, Stufe nicht sichtbar)'] };
    level = { sb: blindLevel.sb, bb: blindLevel.bb }; levelDerived = sbAllIn ? 'game.sb' : 'game.bb';
  }
  const neutral = {
    seats, button: img.button, blinds: { sb: level.sb, bb: level.bb, ante: 0 },
    forced: [{ type: 'sb', seat: seatOf.get(sb.name), amount: sb.amount }, { type: 'bb', seat: seatOf.get(bb.name), amount: bb.amount }],
    actions: seg.rows.filter((r) => ['fold', 'check', 'call', 'put'].includes(r.act)).map((r) => ({ street: r.street, seat: seatOf.get(r.name), kind: r.act, amount: r.amount ?? undefined })),
    board: img.board.slice(0, 5), shows: seg.rows.filter((r) => r.act === 'show').map((r) => ({ seat: seatOf.get(r.name), cards: null })),
    wins: seg.rows.filter((r) => r.act === 'win').map((r) => ({ seat: seatOf.get(r.name), amount: r.amount })),
    runout: seg.rows.some((r) => r.street === 4), hero: Number.isInteger(heroSeat) ? heroSeat : null,
    heroCards: Number.isInteger(heroSeat) && typeof img.heroCards === 'string' ? img.heroCards : null,
  };
  const ns = sourceNs(trainer), seatsUsed = new Map(seatOf), handId = `${String(recording).slice(0, 12)}-g${seg.game}-h${seg.hand}`;
  // Zeit (0.6.0, D3): nur relative Aufnahmezeit und Reihenfolge in der Partie sind bekannt – kein erfundener absoluter Zeitpunkt
  // ts = Aufnahmebeginn + Abstand dient nur als Ordnungsschlüssel (Zeitart bleibt relativ; ohne bekannten Beginn 0)
  const time = { kind: 'recording-relative', offsetMs: seg.startFrame, game: seg.game, hand: seg.hand, ...(recordingStart ? { recordingStart: new Date(recordingStart).toISOString() } : {}) };
  const derived = seats.filter((s) => s.stackFrom === 'abgeleitet').map((s) => `seats.${s.seat}.stack`);
  const r = buildHand(neutral, { ns, handId, via: 'bildauswertung-textprotokoll', method: 'model', ts: (Number.isFinite(recordingStart) ? recordingStart : 0) + seg.startFrame,
    extra: { recording, game: seg.game, hand: seg.hand, time, fields: { observed: ['actions', 'result', ...(levelDerived ? [] : ['blinds']), ...(neutral.heroCards ? ['heroCards'] : [])], derived: ['button', ...derived, ...(levelDerived ? [levelDerived] : [])], unknown: [...(neutral.heroCards ? [] : ['heroCards']), 'shownCards'] } } });
  // Endstacks aus der Bilanz des vollständigen Protokolls (unabhängig vom Board), für die Fortschreibung in die Folgehand
  const end = new Map();
  for (const s of seats) end.set(s.name, s.stack - balance(seg, s.name) + winnings(seg, s.name));
  // nach R7: abgelehnte Hände geben Endstacks nur weiter, wenn allein Bildangaben fehlten (Board), nicht bei Regelverstoß (Lesefehler)
  const imageOnly = !r.ok && r.reasons.every((x) => /Board/.test(x));
  const lv = sbAllIn || bbAllIn ? null : level; // nur sicher gesehene Stufen weitergeben
  return r.ok ? { ...r, seatMap: seatsUsed, end, level: lv } : { ...r, seatMap: seatsUsed, level: lv, ...(imageOnly ? { end } : {}) };
}

/** Endstacks einer gebildeten Hand je Name (Start − Einsätze + Auszahlung) – Startwerte der Folgehand (Fortschreibung). */
export function endStacks(hand) {
  const m = new Map();
  for (const s of hand.seats) m.set(s.name, s.stack - hand.actions.filter((a) => a.seat === s.seat).reduce((q, a) => q + a.amount, 0) + (hand.result.collected[s.seat] || 0));
  return m;
}
