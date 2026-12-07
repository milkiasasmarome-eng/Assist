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
import { potOdds, spr, effectiveStack } from '../math/odds.js';
import { positions } from '../data/hand.js';
import { topPercent } from '../math/ranges.js';
import { wilson } from '../math/statistics.js';

// Version des Berichtsteils. Jede Änderung an Inhalt oder Texten eines Berichts erhöht sie; gespeicherte Berichte älterer Version
// sind abgeleitete Daten und werden von refreshReports neu erstellt. /2: Hinweistext ohne Optimalitätsbegriff (L-H24).
export const REVIEW_VERSION = 'ha-rueckblick/2';
const STREET = ['Preflop', 'Flop', 'Turn', 'River'];
const BOARD_N = [0, 3, 4, 5];
const EQ_OPTS = { maxMs: 250, maxSims: 30000, minSims: 2000, precision: 0.01 };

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
  const stack = new Map(h.seats.map((s) => [s.seat, s.stack]));
  const folded = new Set();
  let street = -1, pot = 0, level = 0; const commit = new Map();
  const decisions = [];
  for (const [i, a] of h.actions.entries()) {
    if (a.st !== street) { street = a.st; commit.clear(); level = 0; }
    const mine = commit.get(a.seat) || 0, toCall = Math.max(0, Math.min(level - mine, stack.get(a.seat)));
    if (a.seat === h.hero && !['ante', 'sb', 'bb'].includes(a.type)) {
      const live = h.seats.filter((s) => s.seat !== h.hero && !folded.has(s.seat));
      const board = h.board.slice(0, BOARD_N[street]);
      const eff = effectiveStack(stack.get(h.hero), live.map((s) => stack.get(s.seat)));
      const d = {
        nr: i, street: STREET[street], position: posOf(h.hero), board: board.join(' ') || null, opponents: live.length,
        beobachtet: { aktion: a.type, betrag: a.amount || 0, auf: a.to ?? null },
        mathematisch: { method: 'exact', pot, zuZahlen: toCall, potOdds: toCall > 0 ? potOdds(pot, toCall) : null, spr: pot > 0 ? round(spr(eff, pot), 2) : null, effektiverStack: eff },
        hypothetisch: null, annahmen: [],
      };
      if (h.heroCards && live.length >= 1 && live.length <= 8) {
        const eq = equityRandom(h.heroCards, board, live.length, `${seed}-${i}`);
        d.mathematisch.equityZufall = eq;
        d.annahmen.push('Equity gegen zufällige Gegnerhände: Die Gegner spielen tatsächlich nicht zufällig; nach Einsätzen ist ihre Range meist stärker.');
        // Vorwissen über Gegner (nur frühere Sitzungen): Range der lockersten VPIP-Hände als grobe Annahme
        const pr = live.map((s) => prior.get(s.seat)).filter((p) => p && p.vpip[1] >= 30);
        if (pr.length === live.length && live.length <= 3) {
          const ranges = pr.map((p) => topPercent(Math.max(0.05, Math.min(1, p.vpip[0] / p.vpip[1]))));
          try {
            const r = equity({ players: [h.heroCards, ...ranges], board, seed: `${seed}-${i}-r`, ...EQ_OPTS });
            d.mathematisch.equityVorwissen = { wert: round(r.equity[0], 4), ci95: round(r.ci95[0], 4), method: r.method === 'exact' ? 'exact' : 'monte-carlo', annahme: 'Gegner-Range = stärkste Hände gemäß VPIP aus früheren Sitzungen' };
            d.annahmen.push('Range-Annahme aus früheren Sitzungen ist ein vereinfachtes Modell (VPIP-Anteil der stärksten Hände), keine beobachtete Range.');
          } catch { /* keine zulässige Kombination ⇒ ohne Vorwissen */ }
        }
        // Hypothetische Alternative gegen einen Einsatz: Call vs. Fold nur auf dieser Straße
        if (toCall > 0 && ['call', 'fold'].includes(a.type) && eq) {
          const be = toCall / (pot + toCall);
          const evCallRaw = eq.wert * (pot + toCall) - toCall; // Showdown ohne weitere Einsätze, Equity gegen zufällige Hände
          d.hypothetisch = {
            vergleich: a.type === 'fold' ? 'Call statt Fold' : 'Fold statt Call',
            rechnung: `Equity ${pct(eq.wert)} gegen Break-even ${pct(be)}; EV(Call) ≈ ${Math.round(evCallRaw)} Chips gegenüber Fold (0), nur diese Straße`,
            hinweis: Math.abs(eq.wert - be) < Math.max(0.05, eq.ci95 || 0) ? 'Grenzfall: Unterschied innerhalb der Unsicherheit' : eq.wert > be ? 'Rechnerisch spräche gegen zufällige Hände mehr für Call' : 'Rechnerisch spräche gegen zufällige Hände mehr für Fold',
            method: 'model',
          };
          d.annahmen.push('Der Vergleich berücksichtigt keine späteren Einsätze (Implied Odds), keine Fold Equity und keine Range des Gegners.');
        }
      } else if (!h.heroCards) d.annahmen.push('Eigene Karten nicht sicher erkannt: keine Equity-Rechnung möglich.');
      decisions.push(d);
    }
    if (a.type === 'fold') folded.add(a.seat);
    commit.set(a.seat, mine + (a.amount || 0)); pot += a.amount || 0;
    stack.set(a.seat, stack.get(a.seat) - (a.amount || 0));
    if (mine + (a.amount || 0) > level) level = mine + (a.amount || 0);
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
    return { wert: round(r.equity[0], 4), ci95: round(r.ci95[0], 4), method: r.method === 'exact' ? 'exact' : 'monte-carlo', gegner: n };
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
  const below = facing.filter((d) => d.beobachtet.aktion === 'call' && d.mathematisch.equityZufall.wert + (d.mathematisch.equityZufall.ci95 || 0) < d.mathematisch.potOdds.breakEven);
  const pre = reviewed.map((r) => r.decisions.filter((d) => d.street === 'Preflop'));
  const vp = pre.filter((d) => d.length).map((d) => (d.some((x) => ['call', 'bet', 'raise'].includes(x.beobachtet.aktion)) ? 1 : 0));
  const pf = pre.filter((d) => d.length).map((d) => (d.some((x) => ['bet', 'raise'].includes(x.beobachtet.aktion)) ? 1 : 0));
  const sum = (xs) => xs.reduce((q, x) => q + x, 0);
  const rate = (x, n) => (n ? { x, n, rate: round(x / n, 4), ci95: (({ lo, hi }) => ({ lo: round(lo, 4), hi: round(hi, 4) }))(wilson(x, n)) } : { x, n, rate: null, ci95: null });
  return {
    id: `bericht-${sessionId}`, sitzung: sessionId, version: REVIEW_VERSION, erstellt: new Date(now()).toISOString(), method: 'model',
    umgebung: sess.umgebung, umgebungName: sess.umgebung_name, start: sess.start_abs, ende: sess.ende_abs,
    datengrundlage: { haendeErkannt: status.length, vollstaendig: count('vollständig'), teilweise: count('teilweise'), verworfen: count('verworfen'), dubletten: count('Dublette'), mitEigenemPlatz: reviewed.length, mitEigenenKarten: reviewed.filter((r) => r.heroCards).length },
    beobachtet: { nettoChips: net, nettoBB: round(sum(reviewed.map((r) => r.ergebnis.nettoBB)), 2), vpip: rate(sum(vp), vp.length), pfr: rate(sum(pf), pf.length), entscheidungen: dec.length },
    mathematisch: { entscheidungenGegenEinsatz: facing.length, callsUnterBreakEvenGegenZufall: below.length,
      hinweis: 'Equity gegen zufällige Hände ist eine Untergrenze der Information: Gegen tatsächliche Ranges nach Einsätzen ist die Equity meist geringer.' },
    hinweise: [
      'Bewertet werden nur vollständige, regelgeprüfte Hände mit sicher bekanntem eigenem Platz; Teilbeobachtungen fließen nicht ein.',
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
