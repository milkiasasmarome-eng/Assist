// Modul 07 (visueller Zweig) – zeitliche, zustandsbasierte Rekonstruktion aus Einzelbild-Ergebnissen (recognize.js).
// Grundsätze: ein Einzelbild erzeugt nie ein Ereignis; ein Zustand gilt erst, wenn er in `stable` aufeinanderfolgenden Bildern
// gleich erkannt wurde. Nicht erkannte Angaben bleiben null. Aktionstypen werden NICHT erfunden: beobachtet werden nur
// Kartenwechsel, Potverlauf und Stack-Abnahmen (= sichtbare Einsätze) je Sitz und Straße.

export const RECON_DEFAULTS = Object.freeze({ stable: 2, maxGapMs: 5000 });
const STREET = (n) => (n === 0 ? 0 : n === 3 ? 1 : n === 4 ? 2 : n === 5 ? 3 : -1);

/** Beobachtung eines Bildes vereinfachen; undefined = in diesem Bild nicht zuverlässig. */
function observe(res) {
  if (res.layout !== 'passend') return null;
  const cards = (list) => {
    if (list.some((c) => c.state === 'unsicher')) return undefined;
    const out = [];
    let ended = false;
    for (const c of list) { if (c.state === 'leer') ended = true; else if (ended) return undefined; else out.push(c.card); }
    return out;
  };
  const hero = cards(res.hero);
  const board = cards(res.board);
  const num = (n) => (n == null ? null : n.state === 'erkannt' ? n.value : n.state === 'leer' ? null : undefined);
  // Sichtbare Aktionsbeschriftungen je Sitz (falls das Profil sie liest): nur sicher erkannte Wörter
  const acts = (res.actions || []).map((a) => (a && a.state === 'erkannt' ? a.label : a && a.state === 'leer' ? null : undefined));
  const tokens = res.tokens ? res.tokens.map((x) => x) : null;
  const names = (res.names || []).map((n) => (n && n.state === 'erkannt' ? n.name : n && n.state === 'leer' ? null : undefined));
  return { hero: hero && hero.length === 2 ? hero.join('') : hero && hero.length === 0 ? '' : undefined, board, pot: num(res.pot), stacks: res.stacks.map(num), acts, names, tokens, button: res.button ?? undefined };
}

/** Feldweise Stabilisierung über `stable` Bilder. */
function stabilizer(k) {
  const hist = new Map();
  return (field, value, t) => {
    const h = hist.get(field) || { v: Symbol('init'), n: 0, t0: t };
    const same = JSON.stringify(h.v) === JSON.stringify(value);
    const next = same ? { v: value, n: h.n + 1, t0: h.t0 } : { v: value, n: 1, t0: t };
    hist.set(field, next);
    return next.n >= k && value !== undefined ? { value, since: next.t0 } : null;
  };
}

/**
 * Bildfolge [{ t, res }] → Hände. Jede Hand: { start, end, hero, board, potPath, contributions, status, issues, frames }.
 * status: 'vollständig' (Start und Ende beobachtet, keine Lücke, keine Widersprüche), 'unvollständig', 'unsicher'.
 */
export function reconstruct(frames, opts = {}) {
  const o = { ...RECON_DEFAULTS, ...opts };
  const st = stabilizer(o.stable);
  const hands = [];
  let cur = null, lastT = null, uncertainFrames = 0, unmatched = 0;
  const lastFinal = {}; // Endstacks der Vorhand je Sitz (Startstacks, wenn die Blinds schon im ersten Bild stehen)
  const close = (endT, observedEnd) => {
    if (!cur) return;
    cur.end = endT;
    if (!observedEnd) cur.issues.push('Ende nicht beobachtet');
    // R5: Board (bzw. eigene Karten) zuletzt nur unsicher gesehen und danach nie wieder stabil ⇒ Karten nicht vollständig belegt
    if (cur.pendingHero) cur.issues.push('Karten unsicher: eigene Karten');
    // Über Pot/Board beendet und Board kürzer als 5: Handende nur belegt, wenn alle Sitze mit Stack bis auf einen sichtbar gefoldet haben
    if (cur.closedBy === 'Pot/Board' && cur.board.length < 5) {
      const active = Object.keys(cur.series).filter((k) => cur.series[k].length).map(Number);
      const folded = new Set(cur.actions.filter((a) => a.type === 'fold').map((a) => a.seat));
      // mindestens zwei beteiligte Sitze müssen gesehen sein (R6: nur ein Stack sicher gelesen ⇒ kein Beleg)
      if (active.length < 2 || active.filter((k) => !folded.has(k)).length > 1) cur.issues.push('Handende vor dem River nicht belegt');
    }
    delete cur.closedBy;
    if ((cur.boardUnsure || 0) >= 3) cur.issues.push('Karten unsicher: Board');
    if ((cur.heroUnsure || 0) >= 3 && !cur.observer) cur.issues.push('Karten unsicher: eigene Karten');
    delete cur.boardUnsure; delete cur.heroUnsure;
    cur.status = cur.issues.some((i) => i.startsWith('Widerspruch')) ? 'unsicher' : cur.issues.length ? 'unvollständig' : 'vollständig';
    // Vollständigkeit je Aspekt: „vollständig“ bezieht sich auf Karten (eigene + Board). Stacks/Aktionen eigens bewertet:
    // Aktionen gelten nur als vollständig, wenn jede Stack-Abnahme einer sichtbaren Aktion derselben Straße und desselben Sitzes
    // gegenübersteht und keine Lücke vorlag – sonst bleiben sie für Statistiken unbrauchbar.
    const unexplained = cur.contributions.filter((k) => !cur.actions.some((a) => a.seat === k.seat && a.street === k.street && ['call', 'bet', 'raise', 'allin', 'sb', 'bb'].includes(a.type)));
    cur.completeness = {
      cards: cur.status === 'vollständig',
      stacks: Object.keys(cur.stacks).length > 0 && !cur.issues.some((i) => i.startsWith('Lücke')),
      actions: cur.status === 'vollständig' && cur.actions.length > 0 && unexplained.length === 0,
    };
    Object.assign(cur, buildFacts(cur, o, lastFinal));
    for (const [seat, ser] of Object.entries(cur.series)) if (ser.length) lastFinal[seat] = ser[ser.length - 1].v;
    cur.derived = { contributions: cur.contributions, note: 'Stack-Abnahmen sind abgeleitete Einsätze ohne gesicherten Aktionstyp' };
    hands.push(cur); cur = null;
  };
  for (const { t, res } of frames) {
    if (lastT !== null && cur && t - lastT > o.maxGapMs) cur.issues.push(`Lücke ${Math.round((t - lastT) / 1000)} s`);
    lastT = t;
    const ob = observe(res);
    if (!ob) { unmatched++; continue; }
    if (ob.hero === undefined || ob.board === undefined) uncertainFrames++;
    const hero = st('hero', ob.hero, t), board = st('board', ob.board, t), pot = st('pot', ob.pot, t);
    const stacks = ob.stacks.map((v, i) => st(`stack${i}`, v, t));
    if (hero) {
      if (hero.value === '' && cur && !cur.observer) close(hero.since, true);                      // Karten weg ⇒ Hand beendet
      else if (hero.value && cur && cur.pendingHero) { if (hero.since >= cur.start) { cur.hero = hero.value; cur.pendingHero = false; } } // Hand schon über den Pot begonnen; alte Karten zählen nicht
      else if (hero.value && (!cur || cur.hero !== hero.value)) {                  // neue Startkarten ⇒ neue Hand
        if (cur) close(hero.since, true);
        cur = { start: hero.since, end: null, hero: hero.value, board: [], potPath: [], contributions: [], actions: [], stacks: {}, series: {}, names: {}, button: null, issues: [], frames: 0 };
      }
    }
    // Zuschauermodus (L-80): ohne eigene Karten beginnt eine Hand mit dem ersten stabilen Pot bzw. Board nach einem leeren Board
    // und endet, wenn das Board leer wird oder der Pot sinkt (neue Hand). Eigene Karten bleiben dann null.
    if (!cur && hero && hero.value === '' && ((pot && pot.value !== null) || (board && board.value && board.value.length))) {
      cur = { start: Math.min(pot ? pot.since : t, board ? board.since : t), end: null, hero: null, observer: true, board: [], potPath: [], contributions: [], actions: [], stacks: {}, series: {}, names: {}, button: null, issues: [], frames: 0 };
    }
    // Auch mit eigenem Platz (nach R5): leeres Board bzw. sinkender Pot beendet die Hand, falls die neuen eigenen Karten (noch) nicht
    // sicher erkannt sind; die neue Hand übernimmt die eigenen Karten, sobald sie stabil sind (pendingHero).
    if (cur) {
      const last = cur.potPath[cur.potPath.length - 1];
      const boardCleared = cur.observer && board && board.value && board.value.length === 0 && cur.board.length > 0; // mit eigenem Platz nur der Pot
      const potReset = pot && pot.value !== null && last && pot.value < last.pot;
      if (boardCleared || potReset) {
        const wasObserver = !!cur.observer;
        cur.closedBy = 'Pot/Board';
        close(boardCleared ? board.since : pot.since, true);
        if (potReset) cur = { start: pot.since, end: null, hero: null, observer: wasObserver, pendingHero: !wasObserver, board: [], potPath: [], contributions: [], actions: [], stacks: {}, series: {}, names: {}, button: null, issues: [], frames: 0 };
      }
    }
    if (!cur) continue;
    cur.frames++;
    // unsichere Bilder seit dem letzten stabilen Wert zählen (ein bis zwei Übergangsbilder beim Austeilen sind normal)
    if (ob.board === undefined) cur.boardUnsure = (cur.boardUnsure || 0) + 1; else if (board) cur.boardUnsure = 0;
    if (ob.hero === undefined) cur.heroUnsure = (cur.heroUnsure || 0) + 1; else if (hero) cur.heroUnsure = 0;
    if (board) {
      const b = board.value;
      const prefixOk = cur.board.every((c, i) => b[i] === c);
      if (b.length < cur.board.length || !prefixOk) {
        if (!cur.issues.includes('Widerspruch: Board')) cur.issues.push('Widerspruch: Board');
      } else if (STREET(b.length) < 0) {
        if (!cur.issues.includes('Widerspruch: Boardlänge')) cur.issues.push('Widerspruch: Boardlänge');
      } else cur.board = b.slice();
      const all = [...(cur.hero ? [cur.hero.slice(0, 2), cur.hero.slice(2)] : []), ...cur.board];
      if (new Set(all).size !== all.length && !cur.issues.includes('Widerspruch: doppelte Karte')) cur.issues.push('Widerspruch: doppelte Karte');
    }
    // Straße nur, solange das Board sicher ist (R5: bei unsicherem Board wurden Aktionen fälschlich der Vorflop-Runde zugeordnet)
    const street = cur.boardUnsure ? null : STREET(cur.board.length);
    if (pot && pot.value !== null && cur.potPath[cur.potPath.length - 1]?.pot !== pot.value) {
      const prev = cur.potPath[cur.potPath.length - 1];
      if (prev && pot.value < prev.pot && !cur.issues.includes('Widerspruch: Pot sinkt')) cur.issues.push('Widerspruch: Pot sinkt');
      cur.potPath.push({ t: pot.since, street, pot: pot.value });
    }
    // Sichtbare Aktionsbeschriftung (stabil): beobachtete Tatsache je Sitz und Straße; wechselt sie, ist es eine neue Aktion
    (ob.acts || []).forEach((label, seat) => {
      const a = st(`act${seat}`, label, t);
      if (!a || !a.value) return;
      if (street === null) return; // Beschriftung bleibt sichtbar: wird erfasst, sobald das Board wieder sicher ist
      const last = cur.actions.filter((x) => x.seat === seat).at(-1);
      if (!last || last.type !== a.value || last.street !== street) cur.actions.push({ t: a.since, seat, street, type: a.value, source: 'sichtbare Beschriftung' });
    });
    (ob.names || []).forEach((n, seat) => { const x = st(`name${seat}`, n, t); if (x && x.value) cur.names[seat] = x.value; });
    if (ob.tokens) ob.tokens.forEach((k, seat) => { const x = st(`tok${seat}`, k, t); if (x && (x.value === 'sb' || x.value === 'bb')) (cur.blindTokens ||= {})[seat] = x.value; });
    if (ob.button !== undefined) { const b = st('button', ob.button, t); if (b && b.value !== null && b.value !== undefined) cur.button = b.value; }
    stacks.forEach((s, seat) => {
      if (!s || s.value === null) return;
      const ser = (cur.series[seat] ||= []);
      if (!ser.length || ser[ser.length - 1].v !== s.value) ser.push({ t: s.since, v: s.value });
      const prev = cur.stacks[seat];
      if (prev !== undefined && s.value < prev) cur.contributions.push({ t: s.since, seat, street, amount: prev - s.value, method: 'model', note: 'Stack-Abnahme (sichtbarer Einsatz, Aktionstyp unbekannt)' });
      cur.stacks[seat] = s.value;
    });
  }
  close(lastT, false);
  return { hands, frames: frames.length, unmatchedFrames: unmatched, uncertainFrames, method: 'model' };
}

/**
 * Beobachtete Fakten für pai.hand/1 (Modul 07 → 04). Aktionstyp nur aus sichtbarer Beschriftung; Betrag = exakte Differenz zweier sicher
 * erkannter Stack-Werte zum Zeitpunkt der Beschriftung (Quelle „Stack-Differenz“). Passt eine Bilanz nicht, bleibt die Aktionsfolge
 * unvollständig (completeness.actions = false) – nichts wird ergänzt.
 */
function buildFacts(h, o, lastFinal) {
  const issues = [];
  const seats = [...new Set([...Object.keys(h.series), ...Object.keys(h.names)].map(Number))].sort((a, b) => a - b);
  const valAt = (seat, t, before) => { const ser = h.series[seat] || []; let v = null; for (const e of ser) { if (before ? e.t < t : e.t <= t + 1) v = e.v; } return v; };
  const actions = [], toBy = {}, afterOf = new Map();
  let street = -1;
  // Blinds aus sichtbaren Marken (PokerTH u. a.): Betrag = Endstack der Vorhand − erster Stack der Hand (nur wenn beides bekannt)
  const src = [...h.actions];
  const hasBlindLabels = src.some((a) => a.type === 'sb' || a.type === 'bb');
  if (!hasBlindLabels && h.blindTokens) {
    for (const [seat, kind] of Object.entries(h.blindTokens).sort((a, b) => (a[1] === 'sb' ? -1 : 1))) {
      src.push({ t: h.start - (kind === 'sb' ? 2 : 1), seat: Number(seat), street: 0, type: kind, source: 'sichtbare Blind-Marke' });
    }
  }
  const n = Math.max(2, seats.length ? Math.max(...seats) + 1 : 2);
  const order = (a) => (a.type === 'sb' ? -2 : a.type === 'bb' ? -1 : ((a.seat - (h.button ?? 0) - (a.street === 0 ? 3 : 1) + 2 * n) % n));
  for (const a of src.sort((x, y) => x.t - y.t || order(x) - order(y))) {
    if (a.street !== street) { street = a.street; for (const k of Object.keys(toBy)) toBy[k] = 0; }
    const blindTok = a.source === 'sichtbare Blind-Marke';
    const before = blindTok ? lastFinal[a.seat] ?? null : valAt(a.seat, a.t, true), after = blindTok ? (h.series[a.seat] || [])[0]?.v ?? null : valAt(a.seat, a.t, false);
    if (before == null || after == null) { issues.push(`Betrag unbekannt (Sitz ${a.seat + 1})`); continue; }
    const amount = before - after;
    if (['fold', 'check'].includes(a.type) ? amount !== 0 : amount <= 0) { issues.push(`Betrag passt nicht zur Beschriftung (Sitz ${a.seat + 1}, ${a.type})`); continue; }
    toBy[a.seat] = (toBy[a.seat] || 0) + amount;
    afterOf.set(a.seat, after); // Stack nach der letzten gewerteten Aktion (auch Blind-Marke ohne Beschriftung, R5)
    actions.push({ st: a.street, seat: a.seat, type: a.type, amount, to: toBy[a.seat], allIn: after === 0 && amount > 0, source: blindTok ? 'sichtbare Blind-Marke' : 'sichtbare Beschriftung', amountSource: amount ? 'Stack-Differenz' : null });
  }
  const startOf = (seat) => {
    const ser = h.series[seat] || []; const first = h.actions.filter((a) => a.seat === seat).sort((x, y) => x.t - y.t)[0];
    if (h.blindTokens && h.blindTokens[seat] && lastFinal[seat] != null) return lastFinal[seat]; // Blind schon vor dem ersten Bild gesetzt
    if (ser.length && (!first || ser[0].t < first.t)) return ser[0].v;
    return lastFinal[seat] ?? null;
  };
  const obsSeats = seats.map((seat) => ({ seat, name: h.names[seat] || null, stack: startOf(seat) }));
  const collected = {};
  for (const seat of seats) {
    const ser = h.series[seat] || []; const lastAct = actions.filter((a) => a.seat === seat).at(-1);
    const afterLast = lastAct ? afterOf.get(seat) ?? null : startOf(seat);
    const final = ser.length ? ser[ser.length - 1].v : null;
    collected[seat] = final != null && afterLast != null && final >= afterLast ? final - afterLast : null;
  }
  const sb = actions.find((a) => a.type === 'sb'), bb = actions.find((a) => a.type === 'bb');
  // Bilanz je Sitz: Start − Einsätze = Stack nach der letzten Aktion
  const balanced = obsSeats.every((s) => s.stack != null && collected[s.seat] != null);
  if (!balanced) issues.push('Start- oder Endstack unbekannt');
  const complete = issues.length === 0 && actions.length === src.length && !!sb && !!bb && h.button != null && obsSeats.every((s) => s.name);
  return {
    observed: {
      hero: h.hero, board: h.board, potPath: h.potPath, method: 'model',
      seats: obsSeats, button: h.button, blinds: sb && bb ? { sb: sb.amount, bb: bb.amount } : null, heroSeat: o.heroSeat ?? null,
      actions, result: balanced ? { collected: Object.fromEntries(Object.entries(collected).map(([k, v]) => [k, v])), rake: 0, showdown: !actions.some((a) => a.type === 'fold') } : null,
    },
    factIssues: issues,
    completeness: { ...h.completeness, actions: h.completeness.actions && complete },
  };
}
