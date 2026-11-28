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
  return { hero: hero && hero.length === 2 ? hero.join('') : hero && hero.length === 0 ? '' : undefined, board, pot: num(res.pot), stacks: res.stacks.map(num) };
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
  const close = (endT, observedEnd) => {
    if (!cur) return;
    cur.end = endT;
    if (!observedEnd) cur.issues.push('Ende nicht beobachtet');
    cur.status = cur.issues.some((i) => i.startsWith('Widerspruch')) ? 'unsicher' : cur.issues.length ? 'unvollständig' : 'vollständig';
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
      if (hero.value === '' && cur) close(hero.since, true);                      // Karten weg ⇒ Hand beendet
      else if (hero.value && (!cur || cur.hero !== hero.value)) {                  // neue Startkarten ⇒ neue Hand
        if (cur) close(hero.since, true);
        cur = { start: hero.since, end: null, hero: hero.value, board: [], potPath: [], contributions: [], stacks: {}, issues: [], frames: 0 };
      }
    }
    if (!cur) continue;
    cur.frames++;
    if (board) {
      const b = board.value;
      const prefixOk = cur.board.every((c, i) => b[i] === c);
      if (b.length < cur.board.length || !prefixOk) {
        if (!cur.issues.includes('Widerspruch: Board')) cur.issues.push('Widerspruch: Board');
      } else if (STREET(b.length) < 0) {
        if (!cur.issues.includes('Widerspruch: Boardlänge')) cur.issues.push('Widerspruch: Boardlänge');
      } else cur.board = b.slice();
      const all = [cur.hero.slice(0, 2), cur.hero.slice(2), ...cur.board];
      if (new Set(all).size !== all.length && !cur.issues.includes('Widerspruch: doppelte Karte')) cur.issues.push('Widerspruch: doppelte Karte');
    }
    const street = STREET(cur.board.length);
    if (pot && pot.value !== null && cur.potPath[cur.potPath.length - 1]?.pot !== pot.value) {
      const prev = cur.potPath[cur.potPath.length - 1];
      if (prev && pot.value < prev.pot && !cur.issues.includes('Widerspruch: Pot sinkt')) cur.issues.push('Widerspruch: Pot sinkt');
      cur.potPath.push({ t: pot.since, street, pot: pot.value });
    }
    stacks.forEach((s, seat) => {
      if (!s || s.value === null) return;
      const prev = cur.stacks[seat];
      if (prev !== undefined && s.value < prev) cur.contributions.push({ t: s.since, seat, street, amount: prev - s.value, method: 'model', note: 'Stack-Abnahme (sichtbarer Einsatz, Aktionstyp unbekannt)' });
      cur.stacks[seat] = s.value;
    });
  }
  close(lastT, false);
  return { hands, frames: frames.length, unmatchedFrames: unmatched, uncertainFrames, method: 'model' };
}
