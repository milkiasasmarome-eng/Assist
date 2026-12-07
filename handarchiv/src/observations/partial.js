// Modul 04/07 – Verwertbare Teilinformationen aus nicht vollständig rekonstruierten Händen (Teilbeobachtungen) und dieselbe
// Auswertungsform für vollständige Hände. Grundsatz: Eine Kennzahl wird nur fortgeschrieben, wenn sowohl die beobachtete Aktion als auch
// die dafür nötige Gelegenheit sicher bekannt sind. Teilbeobachtungen werden getrennt von vollständigen Händen gespeichert
// (Archivtabelle ha_teilhaende) und nie doppelt gezählt: Wird dieselbe Hand später vollständig übernommen, ersetzt sie die Teilbeobachtung.
//
// Sicherheitsstufen einer Teilhand (aus dem Textprotokoll, ohne Bildangaben wie Button oder Board):
//   'aktionen'  – alle Aktionen der Hand lückenlos gelesen (keine Lücke, keine unlesbare Aktionszeile, Blinds und Handende vorhanden)
//                 UND Prüfsumme stimmt (Summe der Einsätze = Summe der Auszahlungen, ggf. abzüglich nicht gecallter Rest)
//   'preflop'   – nur die Preflop-Setzrunde lückenlos gelesen und abgeschlossen (Flop-Zeile oder Handende folgt); ohne Prüfsumme
//                 werden nur Aktionsarten verwertet (VPIP, PFR, Häufigkeiten), keine Beträge
//   null        – keine verwertbare Teilbeobachtung
// Ohne Button sind Positionen unbekannt; ohne Stacks ist nicht bekannt, ob ein Raise erlaubt gewesen wäre. Deshalb liefern Teilhände nur
// Kennzahlen, deren Gelegenheit davon nicht abhängt: VPIP, PFR, Aktionshäufigkeiten je Straße, Aggression (Bets/Raises gegen Calls),
// Einsatzgrößen relativ zum Pot und beobachtete Showdowns (ohne Karten).

const VOLUNTARY = new Set(['fold', 'check', 'call', 'bet', 'raise']);

/**
 * Aktionen aus Protokollzeilen nachrechnen (Einsatzstand je Straße). Unstimmigkeiten (Check gegen offenen Einsatz, Call über den
 * offenen Betrag) ⇒ ok:false. Ein Call unter dem offenen Betrag gilt als All-in-Call.
 * @param {{name:string, act:string, amount:number|null, street:number}[]} rows
 * @returns {{ok:true, actions:object[]}|{ok:false, reason:string}}
 */
export function analyzeRows(rows) {
  const actions = []; let street = 0, cur = 0, pot = 0; const commit = new Map();
  // Setzrunde (L-H26): Wer noch in der Hand ist, wer seit dem letzten Einsatz gehandelt hat, wer sicher all-in ist (Call unter dem
  // offenen Betrag). Eine Aktion nach abgeschlossener Setzrunde derselben Straße ist unmöglich – dann fehlt eine Straßenzeile oder sie
  // wurde falsch gelesen, und die Straßenzuordnung der folgenden Aktionen wäre erfunden. Unsicherheit (z. B. unbekanntes All-in nach
  // einem Raise) lässt eine Runde nur länger offen erscheinen; sie führt nie dazu, dass eine gültige Folge abgelehnt wird.
  const inHand = new Set(), allIn = new Set(); let acted = new Set(), voluntary = false;
  const roundClosed = () => {
    if (!voluntary) return false;
    if (inHand.size <= 1) return true; // alle anderen haben gefoldet: Hand beendet
    const open = [...inHand].filter((n) => !allIn.has(n));
    return open.length > 0 && open.every((n) => acted.has(n) && (commit.get(n) || 0) === cur);
  };
  const folded = new Set();
  for (const r of rows) {
    if (!['sb', 'bb', 'fold', 'check', 'call', 'put'].includes(r.act)) continue;
    if (r.street < street) return { ok: false, reason: 'Straßen in falscher Reihenfolge' };
    if (r.street > street) { street = r.street; commit.clear(); cur = 0; acted = new Set(); }
    if (r.act !== 'sb' && r.act !== 'bb') {
      if (folded.has(r.name)) return { ok: false, reason: `Aktion von ${r.name} nach Fold` };
      if (allIn.has(r.name)) return { ok: false, reason: `Aktion von ${r.name} nach All-in-Call (Betrag unter dem offenen Einsatz – falsch gelesen?)` };
      if (roundClosed()) return { ok: false, reason: `Aktion von ${r.name} nach abgeschlossener Setzrunde (Straßenzeile fehlt oder unlesbar)` };
    }
    inHand.add(r.name);
    const mine = commit.get(r.name) || 0, toCall = Math.max(0, cur - mine), potBefore = pot;
    let type = r.act, amount = r.amount ?? 0;
    if (r.act === 'sb' || r.act === 'bb') {
      if (street !== 0 || !(amount > 0)) return { ok: false, reason: 'Blind außerhalb von Preflop' };
    } else if (r.act === 'fold') amount = 0;
    else if (r.act === 'check') { if (toCall > 0) return { ok: false, reason: `Check von ${r.name} gegen offenen Einsatz` }; amount = 0; }
    else if (r.act === 'call') {
      if (!(amount > 0) || amount > toCall) return { ok: false, reason: `Call-Betrag von ${r.name} passt nicht` };
    } else if (r.act === 'put') {
      if (!(amount > 0)) return { ok: false, reason: 'Einsatz ohne Betrag' };
      type = mine + amount <= cur ? 'call' : cur === 0 ? 'bet' : 'raise';
    }
    commit.set(r.name, mine + amount); pot += amount;
    if (r.act === 'fold') { folded.add(r.name); inHand.delete(r.name); }
    if (r.act !== 'sb' && r.act !== 'bb') {
      voluntary = true; acted.add(r.name);
      if (type === 'call' && mine + amount < cur) allIn.add(r.name); // Call unter dem offenen Betrag: All-in
      if (mine + amount > cur) acted = new Set([r.name]); // Bet/Raise: alle anderen müssen erneut handeln
    }
    if (mine + amount > cur) cur = mine + amount;
    actions.push({ street, name: r.name, type, amount, to: mine + amount, potBefore, toCall, ...(r.unchecked ? { unchecked: true } : {}) });
  }
  return { ok: true, actions };
}

/**
 * Sicherheitsstufe und Rohdatensatz einer nicht vollständig übernommenen Hand (Segment aus segmentHands).
 * @param {string[]} [why] nimmt den Grund auf, wenn eine sonst verwertbare Teilhand an der Aktionsprüfung scheitert
 * @returns {null | {quality:'aktionen'|'preflop', rows:object[], maxStreet:number, reasons:string[]}}
 */
export function partialFromSegment(seg, why = []) {
  const rows = seg.rows || [];
  const sb = rows.find((r) => r.act === 'sb'), bb = rows.find((r) => r.act === 'bb');
  if (!sb || !bb) return null;
  // Namen gelten nur als sicher, wenn jede Zeile des Namens in dieser Hand mindestens zweimal gelesen wurde (wie bei vollständigen Händen)
  const names = [...new Set(rows.filter((r) => r.act !== 'ignore').map((r) => r.name))];
  if (!names.every((n) => rows.some((r) => r.name === n && r.readings >= 2))) return null;
  const hasEnd = rows.some((r) => r.act === 'win');
  const bad = new Set([...(seg.gapStreets || []), ...(seg.unparsedStreets || [])]);
  if (seg.gap && !(seg.gapStreets || []).length) return null; // Lücke ohne Straßenangabe (älteres Segment) ⇒ nichts verwerten
  const maxStreet = Math.max(seg.maxStreet || 0, ...rows.filter((r) => r.street <= 3).map((r) => r.street));
  let quality = null, note = null;
  if (!seg.gap && !seg.unparsed && hasEnd) {
    // Prüfsumme (Befund dev1, Hand 1: All-in 4980 als 4880 gelesen): Summe aller Einsätze = Summe der Auszahlungen, oder
    // Auszahlungen = Einsätze − nicht gecallter Rest des letzten Aggressors (Trainer zeigen den Pot mit oder ohne Rückgabe an)
    const sum = checksum(rows);
    if (sum.ok) { quality = 'aktionen'; if (sum.uncheckedRow != null) note = 'Betrag des nicht gecallten letzten Einsatzes ungeprüft'; } else note = sum.reason;
  }
  if (!quality && !bad.has(0) && (maxStreet >= 1 || hasEnd)) quality = 'preflop';
  if (!quality) return null;
  const use = quality === 'aktionen' ? rows : rows.filter((r) => r.street === 0);
  const a = analyzeRows(use);
  if (!a.ok) { why.push(`Teilbeobachtung nicht verwertbar: ${a.reason}`); return null; }
  const unchecked = quality === 'aktionen' ? checksum(rows).uncheckedRow : null;
  return { quality, rows: use.map((r) => ({ name: r.name, act: r.act, amount: r.amount ?? null, street: r.street, ...(r === unchecked ? { unchecked: true } : {}) })), allRows: rows.map((r) => ({ name: r.name, act: r.act, street: r.street })), maxStreet, ...(note ? { note } : {}) };
}

/** Einsätze gegen Auszahlungen prüfen (ganze Chips, ohne Rake). */
export function checksum(rows) {
  const a = analyzeRows(rows);
  if (!a.ok) return { ok: false, reason: a.reason };
  const put = a.actions.reduce((q, x) => q + (x.amount || 0), 0);
  const won = rows.filter((r) => r.act === 'win').reduce((q, r) => q + (r.amount || 0), 0);
  if (won === put) return { ok: true };
  // nicht gecallter Rest: höchster minus zweithöchster Gesamteinsatz der letzten Setzrunde
  const last = Math.max(...a.actions.map((x) => x.street));
  const tot = new Map();
  for (const x of a.actions.filter((y) => y.street === last)) tot.set(x.name, (tot.get(x.name) || 0) + (x.amount || 0));
  const v = [...tot].sort((p, q) => q[1] - p[1]);
  const back = v.length ? v[0][1] - (v[1] ? v[1][1] : 0) : 0;
  // Gilt die Summe nur mit Abzug des Rests, ist der Betrag des letzten Einsatzes selbst nicht überprüfbar (er hebt sich auf)
  if (back > 0 && won === put - back) {
    const bettor = v[0][0];
    const row = [...rows].reverse().find((r) => r.name === bettor && r.street === last && ['put', 'call'].includes(r.act));
    return { ok: true, uncheckedRow: row || null };
  }
  return { ok: false, reason: `Prüfsumme: Einsätze ${put}, Auszahlungen ${won}` };
}

const emptyStreets = () => [0, 1, 2, 3].map(() => ({ fold: 0, check: 0, call: 0, bet: 0, raise: 0 }));

/**
 * Auswertungszeilen je Spieler aus einer Teilhand. players: Name → Spielerschlüssel.
 * @returns {object[]} {player, name, source:'teilweise', quality, preflop, streets, streetsKnown, aggr, sizes, showdown}
 */
export function rowsToObservations(rec, players) {
  const a = analyzeRows(rec.rows);
  if (!a.ok) return [];
  const known = rec.quality === 'aktionen' ? [0, 1, 2, 3].filter((s) => s <= rec.maxStreet) : [0];
  const bbAmt = (rec.rows.find((r) => r.act === 'bb') || {}).amount || null;
  const out = new Map();
  const get = (name) => {
    if (!out.has(name)) out.set(name, { player: players.get(name), name, source: 'teilweise', quality: rec.quality, preflop: null, streets: emptyStreets(), streetsKnown: known, aggr: [0, 0], sizes: [], showdown: null });
    return out.get(name);
  };
  for (const x of a.actions) {
    const o = get(x.name);
    if (x.type === 'sb' || x.type === 'bb') continue;
    o.streets[x.street][x.type]++;
    if (x.street > 0) { if (x.type === 'bet' || x.type === 'raise') o.aggr[0]++; else if (x.type === 'call') o.aggr[1]++; }
    if (x.type === 'bet' || x.type === 'raise') o.sizes.push({ street: x.street, type: x.type, amount: x.amount, to: x.to, potBefore: x.potBefore, bb: bbAmt });
  }
  // VPIP/PFR: Gelegenheit = mindestens eine freiwillige Preflop-Aktion (Walk im BB zählt nicht)
  for (const name of new Set(rec.rows.map((r) => r.name))) {
    const pre = a.actions.filter((x) => x.name === name && x.street === 0 && VOLUNTARY.has(x.type));
    if (!pre.length) continue;
    const o = get(name);
    o.preflop = { opp: 1, vpip: pre.some((x) => x.type === 'call' || x.type === 'raise' || x.type === 'bet') ? 1 : 0, pfr: pre.some((x) => x.type === 'raise' || x.type === 'bet') ? 1 : 0 };
  }
  // Showdown nur bei vollständig gelesenen Aktionen: aufgedeckt (Zeile „show“) – ohne Karten
  if (rec.quality === 'aktionen') for (const r of rec.allRows || []) if (r.act === 'show' && out.has(r.name)) out.get(r.name).showdown = true;
  return [...out.values()].filter((o) => o.player);
}

/** Dieselbe Auswertungsform aus einer vollständigen, regelgeprüften Hand (pai.hand/1). key(seat) → Spielerschlüssel. */
export function handToObservations(h, keyOf) {
  const out = new Map();
  const last = h.actions.length ? Math.max(...h.actions.map((a) => a.st)) : 0;
  for (const s of h.seats) out.set(s.seat, { player: keyOf(s), name: s.name, source: 'vollständig', quality: 'vollständig', preflop: null, streets: emptyStreets(), streetsKnown: [0, 1, 2, 3].filter((x) => x <= last), aggr: [0, 0], sizes: [], showdown: null });
  let street = -1, pot = 0; const commit = new Map();
  for (const a of h.actions) {
    if (a.st !== street) { street = a.st; commit.clear(); }
    const o = out.get(a.seat), potBefore = pot;
    pot += a.amount || 0; commit.set(a.seat, (commit.get(a.seat) || 0) + (a.amount || 0));
    if (!o || ['ante', 'sb', 'bb'].includes(a.type)) continue;
    o.streets[a.st][a.type]++;
    if (a.st > 0) { if (a.type === 'bet' || a.type === 'raise') o.aggr[0]++; else if (a.type === 'call') o.aggr[1]++; }
    if (a.type === 'bet' || a.type === 'raise') o.sizes.push({ street: a.st, type: a.type, amount: a.amount, to: a.to, potBefore, bb: h.game.bb });
  }
  for (const [seat, o] of out) {
    const pre = h.actions.filter((a) => a.seat === seat && a.st === 0 && ['fold', 'check', 'call', 'bet', 'raise'].includes(a.type));
    if (pre.length) o.preflop = { opp: 1, vpip: pre.some((a) => a.type === 'call' || a.type === 'raise' || a.type === 'bet') ? 1 : 0, pfr: pre.some((a) => a.type === 'raise' || a.type === 'bet') ? 1 : 0 };
    const folded = h.actions.some((a) => a.seat === seat && a.type === 'fold');
    o.showdown = h.result && h.result.showdown ? !folded : false;
  }
  return [...out.values()];
}
