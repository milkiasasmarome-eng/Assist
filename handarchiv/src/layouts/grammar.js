// Modul 03 – Austauschbare Layoutprofile: deklarative Grammatik des sichtbaren Textprotokolls eines Trainers (Format pai.grammatik/1).
// Eine Grammatik ist reine Daten (JSON) und gehört zum Layoutprofil eines Trainers. Neue Trainer lassen sich so ohne Änderung des
// Programmcodes einrichten; das Entfernen eines Trainers ist das Löschen seiner Profildatei. Der Kern (src/vision/textlog.js) erhält
// das übersetzte Objekt mit derselben Form wie die frühere Code-Grammatik des PokerTH-Adapters (Ausgangsprojekt 0.6.0).
//
// Neutrale Aktionsarten: sb, bb, fold, check, call, put (gesetzte Chips dieser Aktion), to (Bet/Raise „auf“ einen Gesamteinsatz dieser
// Straße; src/vision/textlog.js rechnet daraus die gesetzten Chips), win, show, ignore; Zeilenarten hand, act, info.
// Zahlen: zahl = { tausender, dezimal, faktor } – faktor = 10^Nachkommastellen der Anzeige (z. B. 100 bei „0,50“); Chips werden intern
// als ganze Zahlen in der kleinsten Einheit geführt (0,50 ⇒ 50). Mehr Nachkommastellen als der Faktor erlaubt ⇒ Zahl nicht lesbar.
// Sicherheit: Profile können von Nutzern stammen. Deshalb nur Positivliste von Feldern, Musterlänge ≤ 300 Zeichen, höchstens 40
// Regeln, nur das Kennzeichen „i“, Gruppennummern 1–9, Zeilen werden vor der Prüfung auf 240 Zeichen gekürzt (Laufzeitbegrenzung bei
// ungünstigen Mustern). Ungültige Grammatiken werden mit Grund abgelehnt, nie teilweise übernommen.

export const GRAMMAR_FORMAT = 'pai.grammatik/1';
const ACTS = new Set(['sb', 'bb', 'fold', 'check', 'call', 'put', 'to', 'win', 'show', 'ignore']);
const KINDS = new Set(['hand', 'act', 'info']);
const MAX_RULES = 40, MAX_PATTERN = 300, MAX_LINE = 240;

/** Muster als Text oder { muster, grossKlein: false } (= Kennzeichen „i“, Groß-/Kleinschreibung egal). */
function rx(spec, what) {
  const src = spec && typeof spec === 'object' ? spec.muster : spec;
  const flags = spec && typeof spec === 'object' && spec.grossKlein === false ? 'i' : '';
  if (typeof src !== 'string' || !src.length || src.length > MAX_PATTERN) throw new Error(`${what}: Muster fehlt oder ist länger als ${MAX_PATTERN} Zeichen`);
  try { return new RegExp(src, flags); } catch (e) { throw new Error(`${what}: Muster ungültig (${e.message})`); }
}
const group = (g, what) => {
  if (g === undefined) return undefined;
  if (!Number.isInteger(g) || g < 1 || g > 9) throw new Error(`${what}: Gruppennummer 1–9 erwartet`);
  return g;
};

/** Zahl aus dem Protokoll: Tausendertrennzeichen entfernen, Dezimaltrennzeichen auswerten; Ergebnis ganze Chips (× faktor). */
export function numberParser({ tausender = ',', dezimal = '.', faktor = 1 } = {}) {
  if (typeof tausender !== 'string' || tausender.length > 1 || typeof dezimal !== 'string' || dezimal.length !== 1 || tausender === dezimal) throw new Error('Zahlformat ungültig');
  const places = [1, 10, 100, 1000].indexOf(faktor);
  if (places < 0) throw new Error('Zahlformat: faktor 1, 10, 100 oder 1000 erwartet');
  return (s) => {
    let t = String(s).trim();
    if (tausender) t = t.split(tausender).join('');
    const parts = t.split(dezimal);
    if (parts.length > 2 || !/^\d+$/.test(parts[0]) || (parts.length === 2 && !/^\d+$/.test(parts[1]))) return NaN;
    const frac = parts.length === 2 ? parts[1] : '';
    if (frac.length > places) return NaN; // mehr Nachkommastellen als die kleinste Einheit ⇒ nicht lesbar (nie runden)
    const v = Number(parts[0] + frac.padEnd(places, '0'));
    return Number.isSafeInteger(v) ? v : NaN;
  };
}

/** Aktionsart einer Regel: fest („act“), über Wortliste („werte“) oder über den Anfangsbuchstaben („anfang“/„sonst“). */
function actResolver(r, i) {
  if (typeof r.act === 'string') { if (!ACTS.has(r.act)) throw new Error(`Regel ${i + 1}: Aktionsart ${r.act} unbekannt`); return () => r.act; }
  const a = r.aktion;
  if (!a || typeof a !== 'object') throw new Error(`Regel ${i + 1}: Aktionsart fehlt`);
  const g = group(a.gruppe, `Regel ${i + 1}`);
  if (a.werte) {
    for (const v of Object.values(a.werte)) if (!ACTS.has(v)) throw new Error(`Regel ${i + 1}: Aktionsart ${v} unbekannt`);
    return (m) => a.werte[m[g]] ?? null;
  }
  if (a.anfang) {
    for (const v of [...Object.values(a.anfang), a.sonst]) if (!ACTS.has(v)) throw new Error(`Regel ${i + 1}: Aktionsart ${v} unbekannt`);
    return (m) => a.anfang[String(m[g] || '')[0]] ?? a.sonst;
  }
  throw new Error(`Regel ${i + 1}: Aktionsart nicht bestimmbar`);
}

/**
 * Übersetzt eine Grammatik (JSON, pai.grammatik/1) in das Laufzeitobjekt für src/vision/textlog.js.
 * @returns {object} { id, label, street, streetOf, streetFallback?, notStreet?, actionWords, rules:[[RegExp, fn]], timing }
 */
export function compileGrammar(g) {
  if (!g || typeof g !== 'object' || g.format !== GRAMMAR_FORMAT) throw new Error(`Grammatik: Format ${GRAMMAR_FORMAT} erwartet`);
  if (typeof g.id !== 'string' || !/^[a-z0-9.-]{1,40}$/.test(g.id)) throw new Error('Grammatik: Kennung ungültig');
  const num = numberParser(g.zahl);
  const st = g.strasse;
  if (!st || typeof st !== 'object') throw new Error('Grammatik: Straßenzeile fehlt');
  const street = rx(st.muster, 'Straßenzeile');
  const sg = group(st.gruppe ?? 1, 'Straßenzeile');
  const map = st.zuordnung;
  if (!map || typeof map !== 'object' || !Object.values(map).every((v) => [1, 2, 3].includes(v))) throw new Error('Grammatik: Straßenzuordnung ungültig (Werte 1–3)');
  const keyLen = Math.max(...Object.keys(map).map((k) => k.length));
  const streetOf = (word) => { for (let n = Math.min(keyLen, word.length); n >= 1; n--) { const v = map[word.slice(0, n)]; if (v) return v; } return undefined; };
  if (!Array.isArray(g.regeln) || !g.regeln.length || g.regeln.length > MAX_RULES) throw new Error(`Grammatik: 1–${MAX_RULES} Regeln erwartet`);
  const rules = g.regeln.map((r, i) => {
    if (!r || !KINDS.has(r.art)) throw new Error(`Regel ${i + 1}: Art hand|act|info erwartet`);
    const re = rx(r.muster, `Regel ${i + 1}`);
    if (r.art === 'hand') {
      const gs = group(r.spiel, `Regel ${i + 1}`), gh = group(r.hand, `Regel ${i + 1}`), gb = group(r.button, `Regel ${i + 1}`);
      if (!gh) throw new Error(`Regel ${i + 1}: Gruppe der Handnummer fehlt`);
      const plain = numberParser({ tausender: '', dezimal: '.' });
      return [re, (m) => ({ kind: 'hand', game: gs ? plain(m[gs]) : 0, hand: plain(m[gh]), ...(gb && m[gb] ? { button: m[gb] } : {}) })];
    }
    const gn = group(r.name, `Regel ${i + 1}`);
    if (!gn) throw new Error(`Regel ${i + 1}: Gruppe des Namens fehlt`);
    if (r.art === 'info') return [re, (m) => ({ kind: 'info', name: m[gn] })];
    const actOf = actResolver(r, i), gb = group(r.betrag, `Regel ${i + 1}`), ga = group(r.text, `Regel ${i + 1}`);
    const label = typeof r.bezeichnung === 'string' ? r.bezeichnung.slice(0, 40) : null;
    return [re, (m) => {
      const act = actOf(m);
      if (!act) return null;
      const out = { kind: 'act', name: m[gn], action: label ?? (ga ? m[ga] : act), act };
      if (gb) { const v = num(m[gb]); if (!Number.isFinite(v)) return null; out.amount = v; }
      return out;
    }];
  });
  // Handarchiv (L-H07): tisch.nachkaufZwischenHaenden = true – der Trainer verändert Stacks zwischen Händen ohne Protokollzeile
  // (z. B. automatischer Nachkauf); dann keine Fortschreibung der Endstacks, Startstacks nur aus dem Bild
  // L-H11: tisch.eigenerName – Name, unter dem der Trainer den eigenen Spieler im Protokoll nennt (fester eigener Platz laut Layoutprofil)
  const T = g.tisch;
  if (T !== undefined && (!T || typeof T !== 'object' || Object.keys(T).some((k) => !['nachkaufZwischenHaenden', 'eigenerName'].includes(k))
    || (T.nachkaufZwischenHaenden !== undefined && typeof T.nachkaufZwischenHaenden !== 'boolean')
    || (T.eigenerName !== undefined && !(typeof T.eigenerName === 'string' && T.eigenerName.trim() === T.eigenerName && T.eigenerName.length >= 1 && T.eigenerName.length <= 40)))) {
    throw new Error('Grammatik: Angabe „tisch“ ungültig (nachkaufZwischenHaenden: true|false, eigenerName: Text 1–40 Zeichen)');
  }
  const table = Object.freeze({ carry: !(T && T.nachkaufZwischenHaenden === true), selfName: T && T.eigenerName ? T.eigenerName : null });
  const t = g.zeitfenster || {};
  // L-H13: startstacks – 'vorHandkopf' (Standard: letztes Bild vor dem Handkopf) oder 'ersteHandbilder' (Trainer zeigen Nachkauf und
  // Gegnertausch erst mit dem neuen Handkopf: Startstack = angezeigter Stack + bis zu diesem Bild protokollierte Einsätze − Auszahlungen,
  // mindestens zwei übereinstimmende Bilder unter den ersten dealerFrames Bildern der Hand)
  const timing = { stackWindowMs: Number(t.stackWindowMs ?? 3000), dealerFrames: Number(t.dealerFrames ?? 6), stacks: t.startstacks ?? 'vorHandkopf' };
  if (!(timing.stackWindowMs >= 0 && timing.stackWindowMs <= 30000) || !(Number.isInteger(timing.dealerFrames) && timing.dealerFrames >= 1 && timing.dealerFrames <= 50)
    || !['vorHandkopf', 'ersteHandbilder'].includes(timing.stacks)) throw new Error('Grammatik: Zeitfenster ungültig');
  const out = {
    id: g.id, label: String(g.label || g.id).slice(0, 80), street, streetOf: (w) => streetOf(String(w)),
    actionWords: rx(g.aktionswoerter, 'Aktionswörter'), rules: Object.freeze(rules), timing: Object.freeze(timing), table,
  };
  // L-H15: protokoll.zeilennummer – Muster mit einer Gruppe für die laufende Nummer jeder Protokollzeile (unabhängige Lückenprüfung:
  // Nummern einer Hand müssen lückenlos aufeinander folgen); protokoll.neuJeHand – der Trainer beginnt den Verlauf mit jeder Hand neu
  // bei Nummer 1 (ein Fenster, das mit „1. Handkopf“ beginnt, ist dann eine Handgrenze und keine Lücke). neuJeHand verlangt zeilennummer.
  const P = g.protokoll;
  if (P !== undefined) {
    const bad = !P || typeof P !== 'object' || Object.keys(P).some((k) => !['zeilennummer', 'neuJeHand'].includes(k))
      || (P.neuJeHand !== undefined && typeof P.neuJeHand !== 'boolean') || (P.neuJeHand === true && P.zeilennummer === undefined);
    if (bad) throw new Error('Grammatik: Angabe „protokoll“ ungültig (zeilennummer: Muster mit einer Gruppe, neuJeHand: true|false; neuJeHand verlangt zeilennummer)');
    if (P.zeilennummer !== undefined) {
      const re = rx(P.zeilennummer, 'Zeilennummer');
      if (new RegExp(`${re.source}|`).exec('').length < 2) throw new Error('Zeilennummer: Muster braucht eine Gruppe für die Nummer');
      out.lineNo = re;
    }
    out.perHand = P.neuJeHand === true;
  }
  if (g.strasseErsatz) out.streetFallback = rx(g.strasseErsatz, 'Straßenzeile (Ersatz)');
  // Handarchiv (L-H09): Zeilen, die im Protokollbereich stehen können, aber nicht zum Protokoll gehören (z. B. Fußzeile unter einem
  // noch kurzen Verlauf), werden vor dem Zusammenführen entfernt
  if (g.ausblenden) out.drop = rx(g.ausblenden, 'Ausblenden');
  if (g.keineStrasse) out.notStreet = rx(g.keineStrasse, 'Ausschluss Straßenzeile');
  // Längenbegrenzung der Zeilen für alle Muster (siehe Kopf)
  for (const k of ['street', 'actionWords', 'streetFallback', 'notStreet', 'drop', 'lineNo']) if (out[k]) out[k] = limited(out[k]);
  out.rules = Object.freeze(out.rules.map(([re, f]) => [limited(re), (m) => f(m)]));
  return Object.freeze(out);
}

/** RegExp-Hülle, die nur die ersten MAX_LINE Zeichen prüft (exec/test/Symbol.match wie gewohnt nutzbar). */
function limited(re) {
  const cut = (s) => String(s).slice(0, MAX_LINE);
  return {
    source: re.source,
    exec: (s) => re.exec(cut(s)),
    test: (s) => re.test(cut(s)),
    [Symbol.match]: (s) => cut(s).match(re),
  };
}
