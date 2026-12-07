// Modul 08 – Retrospektive Trainingsanalyse einer abgeschlossenen, ausgewerteten Trainingssitzung (nie während einer Aufnahme).
// Bewertet werden die eigenen Entscheidungen (Platz des Nutzers laut Layoutprofil) in vollständigen, regelgeprüften Händen.
// Je Entscheidung werden getrennt ausgewiesen:
//   beobachtet   – was tatsächlich geschah (Aktion, Betrag; Ergebnis der Hand),
//   mathematisch – Kennzahlen aus dem Wissen zum Entscheidungszeitpunkt (eigene Karten, sichtbares Board, Pot, zu zahlender Betrag,
//                  Stacks): Pot Odds, Break-even-Equity, SPR, Equity gegen zufällige Hände (Monte Carlo/exakt, mit Intervall),
//   hypothetisch – rechnerischer Vergleich einer Alternative (nur Call/Fold gegen einen Einsatz, nur diese Straße, ohne spätere Einsätze),
//   Annahmen     – was die Rechnung voraussetzt und warum sie unsicher ist.
// Keine Optimalitäts- oder Gewinnaussagen, keine Bezeichnung als „GTO“ oder Solver-Ergebnis. Information aus späteren Straßen, aufgedeckte
// Gegnerkarten und das Handergebnis gehen nie in die Bewertung einer früheren Entscheidung ein.
import { equity } from '../math/equity.js';
import { spr, winnablePots } from '../math/odds.js';
import { positions } from '../data/hand.js';
import { topPercent } from '../math/ranges.js';
import { wilson } from '../math/statistics.js';

// Version des Berichtsteils. Jede Änderung an Inhalt oder Texten eines Berichts erhöht sie; gespeicherte Berichte älterer Version
// sind abgeleitete Daten und werden von refreshReports neu erstellt. /2: Hinweistext ohne Optimalitätsbegriff (L-H24).
// /3 (K2): gewinnbarer Pot und Seitentöpfe (H2), effektiver Stack/SPR (H2-c), kein Call/Fold-Vergleich bei noch handelnden Gegnern oder nur
// gegen Blinds (MN-a), keine Handlungsrichtung aus Zufallsequity (MN-b), Vorwissen nur bei freiwilligem Einsatz (MN-e), kurzer BB (NEU-1),
// Abdeckung der Sitzung (H3-b).
export const REVIEW_VERSION = 'ha-rueckblick/4';
const STREET = ['Preflop', 'Flop', 'Turn', 'River'];
const BOARD_N = [0, 3, 4, 5];
// Gegenprüfung K2: kein Abbruch nach Rechenzeit (sonst hinge das Ergebnis vom Rechner ab); nur nach Durchgängen oder Genauigkeit,
// gleicher Seed ⇒ gleiches Ergebnis (AGENTS.md: Zufall seedbar und reproduzierbar)
const EQ_OPTS = { maxMs: Infinity, maxSims: 30000, minSims: 2000, precision: 0.01 };

/** Gegnerinformation, die vor Beginn der Sitzung bekannt war (nur vollständige Hände früherer Sitzungen). */
export async function priorInfo(archive, key, beforeTs) {
  const hands = (await archive.memory.handsOf(key)).filter((h) => h.ts < beforeTs);
  let x = 0, n = 0;
  for (const h of hands) {
    const s = h.seats.find((q) => `${h.source.ns}/${q.player}` === key);
    if (!s) continue;
    const pre = h.actions.filter((a) => a.seat === s.seat && a.st === 0 && ['fold', 'check', 'call', 'bet', 'raise'].includes(a.type));
    if (!pre.length) continue;
    n++; if (pre.some((a) => ['call', 'bet', 'raise'].includes(a.type))) x++;
  }
  return { hands: hands.length, vpip: [x, n] };
}

/**
 * Bewertung einer vollständigen Hand aus Sicht des Nutzers. prior: Map Platz → {vpip:[x,n]} (Vorwissen, optional).
 * @returns {null | object} null, wenn der Nutzer nicht beteiligt ist
 */
export function reviewHand(h, { prior = new Map(), seed = h.id } = {}) {
  if (h.hero == null || !h.seats.some((s) => s.seat === h.hero)) return null;
  const pos = positions(h);
  const posOf = (seat) => (pos instanceof Map ? pos.get(seat) : pos[seat]) || null;
  const bb = (h.game && h.game.bb) || 0;
  const stack = new Map(h.seats.map((s) => [s.seat, s.stack]));   // Reststack
  const contrib = new Map(h.seats.map((s) => [s.seat, 0]));        // Gesamteinsatz in der Hand (alle Straßen)
  const folded = new Set();
  const voluntary = new Set();                                      // Plätze mit freiwilligem Einsatz preflop in dieser Hand (Vorwissen-Ranges)
  let street = -1, pot = 0, level = 0; const commit = new Map();
  let acted = new Set(), aggressor = null;                          // seit dem letzten Einsatz gehandelt; freiwilliger Setzer dieser Straße
  let streetStart = { pot: 0, stack: new Map(stack) };
  const decisions = [];
  for (const [i, a] of h.actions.entries()) {
    if (a.st !== street) { street = a.st; commit.clear(); level = 0; acted = new Set(); aggressor = null; streetStart = { pot, stack: new Map(stack) }; }
    const mine = commit.get(a.seat) || 0;
    // NEU-1: preflop gilt mindestens der reguläre Big Blind als offener Einsatz (auch wenn der BB kurz all-in ist)
    const levelEff = street === 0 && bb ? Math.max(level, bb) : level;
    const toCall = Math.max(0, Math.min(levelEff - mine, stack.get(a.seat)));
    if (a.seat === h.hero && !['ante', 'sb', 'bb'].includes(a.type)) {
      const live = h.seats.filter((s) => s.seat !== h.hero && !folded.has(s.seat));
      const liveSet = new Set(live.map((s) => s.seat));
      const board = h.board.slice(0, BOARD_N[street]);
      // H2-c: effektiver Stack = höchstens noch verlierbarer Betrag (Gegner-Rest + Einsatz dieser Straße − eigener Einsatz)
      const eff = live.length ? Math.min(stack.get(h.hero), Math.max(...live.map((s) => stack.get(s.seat) + (commit.get(s.seat) || 0) - mine))) : 0;
      // SPR wie üblich zu Beginn der Straße (nur nach dem Flop): effektiver Stack / Pot
      const effStart = live.length ? Math.min(streetStart.stack.get(h.hero), Math.max(...live.map((s) => streetStart.stack.get(s.seat)))) : 0;
      const sprStart = street > 0 && streetStart.pot > 0 ? round(spr(effStart, streetStart.pot), 2) : null;
      // H2: nur der gewinnbare Teil des Pots (Seitentöpfe; Gegnereinsätze über dem eigenen Gesamteinsatz sind nicht gewinnbar)
      const wp = toCall > 0 ? winnablePots(contrib, h.hero, toCall, liveSet) : null;
      const single = wp && wp.schichten.length === 1;
      const d = {
        nr: i, street: STREET[street], position: posOf(h.hero), board: board.join(' ') || null, opponents: live.length,
        beobachtet: { aktion: a.type, betrag: a.amount || 0, auf: a.to ?? null },
        mathematisch: {
          method: 'exact', pot, zuZahlen: toCall,
          gewinnbarerPot: wp ? wp.gewinnbar : null, nichtGewinnbar: wp ? wp.nichtGewinnbar : null, toepfe: wp ? wp.schichten : null,
          // Break-even nur bei einem einzigen Topf; bei Seitentöpfen keine einzelne Schwelle (siehe hypothetisch)
          zurueck: wp ? wp.zurueck : null, wirksamerCall: wp ? wp.callEff : null,
          potOdds: wp && single && wp.callEff > 0 ? { ratio: (wp.gewinnbar - wp.callEff) / wp.callEff, breakEven: wp.callEff / wp.gewinnbar } : null,
          spr: sprStart, sprBasis: sprStart == null ? null : 'Beginn der Straße', effektiverStack: eff,
        },
        hypothetisch: null, annahmen: [],
      };
      if (wp && wp.zurueck > 0) d.annahmen.push(`${wp.zurueck} Chips des Calls kommen ungecallt zurück (kein Gegner hat so viel gesetzt); gerechnet wird mit dem wirksamen Call ${wp.callEff}.`);
      if (wp && wp.nichtGewinnbar > 0) d.annahmen.push(`${wp.nichtGewinnbar} Chips im Pot sind mit diesem Call nicht gewinnbar (Einsatz über dem eigenen Stack bzw. Seitentopf).`);
      if (h.heroCards && live.length >= 1 && live.length <= 8) {
        const eq = equityRandom(h.heroCards, board, live.length, `${seed}-${i}`);
        if (eq) eq.rolle = 'Referenzwert gegen zufällige Hände aller lebenden Gegner – keine Entscheidungsgrundlage';
        d.mathematisch.equityZufall = eq;
        d.annahmen.push('Equity gegen zufällige Gegnerhände: Die Gegner spielen tatsächlich nicht zufällig; nach Einsätzen ist ihre Range meist stärker.');
        // MN-e: Vorwissen-Range nur für Gegner mit freiwilligem Einsatz in DIESER Hand (sonst keine Range-Annahme)
        const pr = live.map((s) => (voluntary.has(s.seat) ? prior.get(s.seat) : null)).filter((p) => p && p.vpip[1] >= 30);
        if (pr.length === live.length && live.length <= 3) {
          const ranges = pr.map((p) => topPercent(Math.max(0.05, Math.min(1, p.vpip[0] / p.vpip[1]))));
          try {
            const r = equity({ players: [h.heroCards, ...ranges], board, seed: `${seed}-${i}-r`, ...EQ_OPTS });
            d.mathematisch.equityVorwissen = { wert: round(r.equity[0], 4), ci95: round(r.ci95[0], 4), method: r.method === 'exact' ? 'exact' : 'monte-carlo', annahme: `Gegner-Range = stärkste Hände gemäß VPIP aus früheren Sitzungen (${STREET[street]}, ohne Eingrenzung durch spätere Einsätze)` };
            d.annahmen.push('Range-Annahme aus früheren Sitzungen ist ein vereinfachtes Modell (VPIP-Anteil der stärksten Hände), keine beobachtete Range.');
          } catch { /* keine zulässige Kombination ⇒ ohne Vorwissen */ }
        }
        // Rechnerischer Vergleich Call/Fold nur, wenn das Modell zur Lage passt (MN-a): gegen einen freiwilligen Einsatz eines Gegners
        // (nicht nur die Blinds) und ohne Gegner, die in dieser Setzrunde noch handeln können (sonst fehlt deren Geld im Pot).
        const pending = live.filter((s) => stack.get(s.seat) > 0 && !acted.has(s.seat));
        if (toCall > 0 && ['call', 'fold'].includes(a.type) && eq && aggressor != null && aggressor !== h.hero && !pending.length) {
          const schichten = [];
          for (const t of wp.schichten) {
            const e = t.gegner === 0 ? { wert: 1, ci95: 0 } : t.gegner === live.length ? eq : equityRandom(h.heroCards, board, t.gegner, `${seed}-${i}-s${t.gegner}`);
            if (!e) { schichten.length = 0; break; }
            schichten.push({ betrag: t.betrag, gegner: t.gegner, equity: e.wert, ci95: e.ci95 || 0 });
          }
          if (schichten.length) {
            const ev = schichten.reduce((q, t) => q + t.equity * t.betrag, 0) - wp.callEff;
            const be = single ? wp.callEff / wp.gewinnbar : null;
            const e1 = schichten[0];
            d.hypothetisch = {
              vergleich: a.type === 'fold' ? 'Call statt Fold' : 'Fold statt Call',
              modell: 'Gegnerhände zufällig, keine späteren Einsätze, nur diese Straße; gewinnbarer Pot mit Seitentöpfen',
              gewinnbarerPot: wp.gewinnbar, schichten, breakEven: be == null ? null : round(be, 6), evCall: Math.round(ev),
              rechnung: single
                ? `Equity ${pct(e1.equity)} (gegen zufällige Hände) gegen Break-even ${pct(be)} (Call ${wp.callEff}${wp.zurueck ? ` wirksam, ${wp.zurueck} zurück` : ''} in gewinnbaren Pot ${wp.gewinnbar}); EV(Call) ≈ ${Math.round(ev)} Chips gegenüber Fold (0), nur diese Straße`
                : `${schichten.length} Töpfe: ${schichten.map((t) => `${t.betrag} gegen ${t.gegner} Gegner (Equity ${pct(t.equity)})`).join(', ')}; EV(Call) ≈ ${Math.round(ev)} Chips gegenüber Fold (0), nur diese Straße`,
              // keine Handlungsrichtung aus Zufallsequity (MN-b): nur die robuste Aussage „selbst gegen zufällige Hände unter Break-even“
              hinweis: single && e1.equity + e1.ci95 < be ? 'Auch gegen zufällige Hände unter Break-even (Modell ohne spätere Einsätze)'
                : single && e1.equity - e1.ci95 > be ? 'Gegen zufällige Hände über Break-even; gegen tatsächliche Ranges nach einem Einsatz ist die Equity meist geringer – keine Aussage über die richtige Entscheidung'
                : single ? 'Grenzfall innerhalb der Unsicherheit' : 'mehrere Töpfe – keine einzelne Break-even-Schwelle; keine Aussage über die richtige Entscheidung',
              method: 'model',
            };
            d.annahmen.push('Der Vergleich berücksichtigt keine späteren Einsätze (Implied Odds), keine Fold Equity und keine Range des Gegners.');
          }
        } else if (toCall > 0 && ['call', 'fold'].includes(a.type)) {
          d.annahmen.push(aggressor == null || aggressor === h.hero ? 'Kein freiwilliger Einsatz eines Gegners auf dieser Straße (nur Blinds): kein Call/Fold-Vergleich.'
            : pending.length ? `${pending.length} Gegner können in dieser Setzrunde noch handeln: Pot und Gegnerzahl stehen nicht fest, kein Call/Fold-Vergleich.` : 'Kein Call/Fold-Vergleich möglich.');
        }
      } else if (!h.heroCards) d.annahmen.push('Eigene Karten nicht sicher erkannt: keine Equity-Rechnung möglich.');
      decisions.push(d);
    }
    if (a.type === 'fold') folded.add(a.seat);
    const amt = a.amount || 0;
    // VPIP-Bezug: nur freiwilliges Geld PREFLOP macht die Range „stärkste Hände gemäß VPIP“ plausibel (MN-e)
    if (!['ante', 'sb', 'bb'].includes(a.type)) { acted.add(a.seat); if (street === 0 && ['call', 'bet', 'raise'].includes(a.type)) voluntary.add(a.seat); }
    if (mine + amt > levelEff && !['ante', 'sb', 'bb'].includes(a.type)) { acted = new Set([a.seat]); aggressor = a.seat; }
    // Gegenprüfung K2: Antes sind totes Geld im Pot (Regelwerk state.js), sie zählen nicht zum Einsatz der Setzrunde
    if (a.type !== 'ante') commit.set(a.seat, mine + amt);
    pot += amt; contrib.set(a.seat, (contrib.get(a.seat) || 0) + amt);
    stack.set(a.seat, stack.get(a.seat) - amt);
    if (a.type !== 'ante' && mine + amt > level) level = mine + amt;
  }
  const heroStart = h.seats.find((s) => s.seat === h.hero).stack;
  const invested = h.actions.filter((a) => a.seat === h.hero).reduce((q, a) => q + (a.amount || 0), 0);
  const won = (h.result.collected && h.result.collected[h.hero]) || 0;
  return {
    handId: h.id, hand: h.source.hand ?? null, ts: h.ts, position: posOf(h.hero), heroCards: h.heroCards || null, bb: h.game.bb,
    ergebnis: { beobachtet: true, netto: won - invested, nettoBB: round((won - invested) / h.game.bb, 2), showdown: !!h.result.showdown, start: heroStart },
    decisions,
  };
}

function equityRandom(cards, board, n, seed) {
  try {
    const r = equity({ players: [cards, ...Array.from({ length: n }, () => 'random')].map((p) => (p === 'random' ? randomRange() : p)), board, seed, ...EQ_OPTS });
    return { wert: round(r.equity[0], 4), ci95: round(r.ci95[0], 4), method: r.method === 'exact' ? 'exact' : 'monte-carlo', gegner: n, ...(r.method === 'exact' ? {} : { durchgaenge: r.samples, abbruch: r.stoppedBy }) };
  } catch { return null; }
}
let ALL = null;
const randomRange = () => (ALL || (ALL = topPercent(1)));

/**
 * Bericht einer Trainingssitzung aus dem Archiv.
 * @param {import('../archive/archive.js').Archive} archive
 */
export async function sessionReport(archive, sessionId, { now = Date.now, shouldAbort = () => false } = {}) {
  const sess = archive.sessions().find((s) => s.id === sessionId);
  if (!sess) throw new Error('Sitzung unbekannt');
  const ids = archive.handStatus({ sitzung: sessionId }).filter((r) => r.status === 'vollständig' && r.hand_id).map((r) => r.hand_id);
  const hands = [];
  for (const id of ids) { const r = await archive.memory.b.getHand(id); if (r) hands.push(JSON.parse(r.json)); }
  hands.sort((a, b) => a.ts - b.ts);
  const start = sess.start_abs ?? (hands[0] ? hands[0].ts : 0);
  // Vorwissen je Gegner (nur Hände vor Sitzungsbeginn)
  const priorByKey = new Map();
  for (const h of hands) for (const s of h.seats) { const key = `${h.source.ns}/${s.player}`; if (!priorByKey.has(key)) priorByKey.set(key, await priorInfo(archive, key, start)); }
  const reviewed = [];
  for (const h of hands) {
    // Aufnahme gestartet ⇒ sofort abbrechen (während einer Aufnahme keine Rechnungen); der Bericht wird danach neu erstellt
    if (shouldAbort()) throw new Error('Berichtserstellung unterbrochen (Aufnahme läuft)');
    const prior = new Map(h.seats.map((s) => [s.seat, priorByKey.get(`${h.source.ns}/${s.player}`)]));
    const r = reviewHand(h, { prior });
    if (r) reviewed.push(r);
  }
  const status = archive.handStatus({ sitzung: sessionId });
  const count = (st) => status.filter((r) => r.status === st).length;
  const net = reviewed.reduce((q, r) => q + r.ergebnis.netto, 0);
  const dec = reviewed.flatMap((r) => r.decisions.map((d) => ({ ...d, handId: r.handId, hand: r.hand })));
  const facing = dec.filter((d) => d.mathematisch.zuZahlen > 0 && d.mathematisch.equityZufall);
  // nur Entscheidungen, auf die das Modell passt (Vergleich gebildet, ein Topf): Call, obwohl selbst gegen zufällige Hände unter Break-even
  const below = dec.filter((d) => d.hypothetisch && d.beobachtet.aktion === 'call' && d.hypothetisch.breakEven != null && d.hypothetisch.schichten.length === 1
    && d.hypothetisch.schichten[0].equity + d.hypothetisch.schichten[0].ci95 < d.hypothetisch.breakEven);
  // H3-b: Abdeckung – Bilanz und Kennzahlen stammen nur aus vollständigen Händen; nicht übernommene Hände fehlen oft selektiv
  const sit = (st) => status.filter((r) => r.status !== 'vollständig' && r.status !== 'Dublette' && r.situation === st).length;
  const abdeckung = { erkannt: status.length, vollstaendig: count('vollständig'), anteil: status.length ? round(count('vollständig') / status.length, 4) : null,
    nichtUebernommenNachSituation: { 'fold-preflop': sit('fold-preflop'), 'im-pot': sit('im-pot'), unbekannt: status.filter((r) => r.status !== 'vollständig' && r.status !== 'Dublette' && !['fold-preflop', 'im-pot'].includes(r.situation)).length } };
  const repraesentativ = abdeckung.erkannt > 0 && abdeckung.vollstaendig === abdeckung.erkannt;
  const pre = reviewed.map((r) => r.decisions.filter((d) => d.street === 'Preflop'));
  const vp = pre.filter((d) => d.length).map((d) => (d.some((x) => ['call', 'bet', 'raise'].includes(x.beobachtet.aktion)) ? 1 : 0));
  const pf = pre.filter((d) => d.length).map((d) => (d.some((x) => ['bet', 'raise'].includes(x.beobachtet.aktion)) ? 1 : 0));
  const sum = (xs) => xs.reduce((q, x) => q + x, 0);
  const rate = (x, n) => (n ? { x, n, rate: round(x / n, 4), ci95: (({ lo, hi }) => ({ lo: round(lo, 4), hi: round(hi, 4) }))(wilson(x, n)) } : { x, n, rate: null, ci95: null });
  return {
    id: `bericht-${sessionId}`, sitzung: sessionId, version: REVIEW_VERSION, erstellt: new Date(now()).toISOString(), method: 'model',
    umgebung: sess.umgebung, umgebungName: sess.umgebung_name, start: sess.start_abs, ende: sess.ende_abs,
    datengrundlage: { haendeErkannt: status.length, vollstaendig: count('vollständig'), teilweise: count('teilweise'), verworfen: count('verworfen'), dubletten: count('Dublette'), mitEigenemPlatz: reviewed.length, mitEigenenKarten: reviewed.filter((r) => r.heroCards).length, abdeckung, repraesentativ },
    beobachtet: { nettoChips: net, nettoBB: round(sum(reviewed.map((r) => r.ergebnis.nettoBB)), 2), vpip: rate(sum(vp), vp.length), pfr: rate(sum(pf), pf.length), entscheidungen: dec.length,
      basis: `nur vollständige Hände (${abdeckung.vollstaendig} von ${abdeckung.erkannt} erkannten)`, ...(repraesentativ ? {} : { vorbehalt: 'nicht repräsentativ für die Sitzung: nicht übernommene Hände fehlen oft selektiv (z. B. nach eigenem Fold oder bei großen Pots)' }) },
    mathematisch: { entscheidungenGegenEinsatz: facing.length, vergleicheGebildet: dec.filter((d) => d.hypothetisch).length, callsUnterBreakEvenGegenZufall: below.length,
      hinweis: 'Equity gegen zufällige Hände ist meist eine Obergrenze: Gegen tatsächliche Ranges nach Einsätzen ist die Equity meist geringer. Gezählt werden nur Calls ohne nachfolgende Gegner in einem einzigen Topf, deren Equity selbst gegen zufällige Hände unter dem Break-even lag.' },
    hinweise: [
      'Bewertet werden nur vollständige, regelgeprüfte Hände mit sicher bekanntem eigenem Platz; Teilbeobachtungen fließen nicht ein.',
      ...(repraesentativ ? [] : [`Bilanz und Kennzahlen beruhen auf ${abdeckung.vollstaendig} von ${abdeckung.erkannt} erkannten Händen und sind nicht repräsentativ für die ganze Sitzung.`]),
      'Alle Rechnungen verwenden ausschließlich Informationen, die zum Entscheidungszeitpunkt sichtbar waren.',
      'Die Auswertung beschreibt Entscheidungen mit vereinfachten Modellen; sie belegt keine Spielstärke und sagt keine Gewinne voraus. Kurzfristergebnisse sind stark vom Zufall geprägt.',
    ],
    haende: reviewed,
  };
}

const round = (v, d) => (v == null || !Number.isFinite(v) ? v : Math.round(v * 10 ** d) / 10 ** d);
const pct = (v) => `${Math.round(v * 1000) / 10} %`;

/**
 * Fehlende und veraltete Trainingsberichte (andere Version als REVIEW_VERSION) neu erstellen. Berichte sind abgeleitete Daten: ein
 * veralteter Bericht wird ersetzt, Hände und Beobachtungen bleiben unberührt. Sitzungen ohne eigenen Platz erhalten keinen neuen
 * Bericht; ein veralteter Bericht einer solchen Sitzung wird trotzdem ersetzt, damit kein Text einer älteren Fassung stehen bleibt.
 * @param {object} archive  Archiv (sessions, all, saveReport)
 * @param {{shouldAbort?:()=>boolean}} [o]  bricht zwischen zwei Berichten ab (Aufnahmebeginn)
 * @returns {Promise<{erstellt:number, erneuert:number, ohneEigenenPlatz:number, unterbrochen?:boolean}>}
 */
export async function refreshReports(archive, { shouldAbort = () => false } = {}) {
  const have = new Map(archive.all('SELECT sitzung, version FROM ha_berichte').map((r) => [r.sitzung, r.version]));
  const todo = archive.sessions().filter((s) => have.get(s.id) !== REVIEW_VERSION);
  let erstellt = 0, erneuert = 0, ohneEigenenPlatz = 0;
  for (const s of todo) {
    if (shouldAbort()) return { erstellt, erneuert, ohneEigenenPlatz, unterbrochen: true };
    let r;
    try { r = await sessionReport(archive, s.id, { shouldAbort }); } catch (e) { if (shouldAbort()) return { erstellt, erneuert, ohneEigenenPlatz, unterbrochen: true }; throw e; }
    const old = have.has(s.id);
    if (!old && !r.haende.length && !r.datengrundlage.vollstaendig) { ohneEigenenPlatz++; continue; }
    await archive.saveReport(r);
    if (old) erneuert++; else erstellt++;
  }
  return { erstellt, erneuert, ohneEigenenPlatz };
}
