// Modul 09 – Excel- und CSV-Export des Archivs (abgeleitet, jederzeit neu erzeugbar). Neun Blätter in fester Reihenfolge; dieselben
// Tabellen als CSV-Dateien (Semikolon, UTF-8 mit BOM). Rohdaten werden nur gelesen. Raten werden immer mit Treffern und Gelegenheiten
// ausgegeben; jede abgeleitete Angabe trägt ihre Methode (exact | monte-carlo | model).
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { basename } from 'node:path';
import { renameRetry, RM_RETRY } from '../memory/backends/fs-retry.js';
import { lockError } from '../archive/archive.js';
import { join } from 'node:path';
import { buildXlsx } from './xlsx.js';
import { toCsv } from './csv.js';
import { allProfiles, perSessionStats, walk } from '../stats/profiles.js';
import { sessionReport } from '../review/retro.js';
import { analyzeRows } from '../observations/partial.js';

export const SHEETS = ['Trainingssitzungen', 'Spielerübersicht', 'Individuelle Spielerstatistiken', 'Handhistorien', 'Beobachtete Spielhandlungen',
  'Verhaltensmuster', 'Veränderungen im Zeitverlauf', 'Retrospektive Trainingsberichte', 'Datenqualität und Abdeckung'];
// Excel erlaubt höchstens 31 Zeichen je Blattname; der vollständige Name steht im CSV-Dateinamen
export const FULL_NAMES = { 'Datenqualität und Abdeckung': 'Datenqualität und Beobachtungsabdeckung' };
const STREET = ['Preflop', 'Flop', 'Turn', 'River', 'Showdown'];
const d = (ms) => (ms == null || !Number.isFinite(ms) ? null : new Date(ms));
const r4 = (v) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10000) / 10000);

/** Alle Blätter aus dem Archiv. */
export async function buildSheets(archive, { now = Date.now, reports = true } = {}) {
  const sessions = archive.sessions();
  const envName = new Map(archive.environments().map((e) => [e.id, e.name]));
  const status = archive.handStatus();
  const profiles = await allProfiles(archive);
  const handsById = new Map();
  for (const r of status) if (r.hand_id && ['vollständig', 'Dublette', 'zur Prüfung'].includes(r.status) && !handsById.has(r.hand_id)) {
    const x = await archive.memory.b.getHand(r.hand_id); if (x) handsById.set(r.hand_id, JSON.parse(x.json));
  }
  const partials = new Map(archive.partials({ includeReplaced: true }).map((p) => [p.id, p]));
  const nameOfKey = new Map(archive.players().map((p) => [p.key, p.name]));

  // 1. Trainingssitzungen
  const s1 = sessions.map((s) => {
    const st = status.filter((r) => r.sitzung === s.id), c = (k) => st.filter((r) => r.status === k).length;
    return { sitzung: s.id, aufzeichnung: s.aufnahme, umgebung: envName.get(s.umgebung) || s.umgebung, beginn: d(s.start_abs), ende: d(s.ende_abs),
      dauer: s.ende_ms != null ? r4((s.ende_ms - s.start_ms) / 60000) : null, bilder: s.bilder, haendeProtokoll: s.qualitaet?.handsInLog ?? null,
      vollstaendig: c('vollständig'), teilweise: c('teilweise'), verworfen: c('verworfen'), dubletten: c('Dublette'), pruefung: c('zur Prüfung'),
      spieler: archive.all('SELECT COUNT(*) AS n FROM ha_spieler_sitzungen WHERE sitzung = ?', s.id)[0].n, hinweise: (s.hinweise || []).join(' | ') || null };
  });
  // 2. Spielerübersicht
  const s2 = profiles.map((p) => ({ spieler: p.key, eigener: p.eigener ? 'ja' : 'nein', namen: p.names.join(', '), umgebung: envName.get(p.umgebung) || p.umgebung, identitaet: p.art === 'stabil' ? 'feste Bot-Identität (Umgebung)' : 'je Sitzung',
    generisch: p.generisch ? 'ja' : 'nein', pruefung: p.pruefung, zusammengefuehrt: p.keys.length > 1 ? p.keys.slice(1).join(', ') : null, sitzungen: p.sessions,
    haende: p.hands.total, vollstaendig: p.hands.complete, teilweise: p.hands.partial, vpip: r4(p.basic.vpip.rate), vpipN: p.basic.vpip.n, pfr: r4(p.basic.pfr.rate), pfrN: p.basic.pfr.n,
    af: p.basic.af.value === Infinity ? null : r4(p.basic.af.value), afBasis: `${p.basic.af.bets}/${p.basic.af.calls}`, stil: p.style.text, erstmals: d(p.firstSeen), zuletzt: d(p.lastSeen),
    // K2 (H3/M3): Abdeckung = beobachtete von sicher anwesenden Händen; Selektion je Situation des eigenen Spielers
    anwesend: p.coverage.bekannt ? p.coverage.anwesend : null, abdeckung: p.coverage.bekannt ? r4(p.coverage.anteil) : null,
    abdeckungHinweis: p.coverage.bekannt ? p.coverage.selektion.grund : 'Abdeckung unbekannt (Daten vor Format /2)', vpipBeurteilung: p.basic.vpip.reliability }));
  // 3. Individuelle Spielerstatistiken (Langform)
  const s3 = [];
  for (const p of profiles) {
    const add = (gruppe, kennzahl, s, basis) => s3.push({ spieler: p.key, name: p.names.join(', '), gruppe, kennzahl, treffer: s.x ?? null, gelegenheiten: s.n ?? null, rate: r4(s.rate ?? s.value),
      lo: r4(s.ci95?.lo), hi: r4(s.ci95?.hi), belastbarkeit: s.reliability || null, basis, methode: 'model',
      schranken: s.schranken ? `${r4(s.schranken.lo)}–${r4(s.schranken.hi)} (${s.schranken.fehlend} anwesende Hände nicht beobachtet)` : null });
    add('Basis', 'VPIP', p.basic.vpip, 'vollständige + Teilbeobachtungen'); add('Basis', 'PFR', p.basic.pfr, 'vollständige + Teilbeobachtungen');
    add('Basis', 'Aggression Frequency (postflop)', p.basic.afq, 'vollständige + Teilbeobachtungen');
    s3.push({ spieler: p.key, name: p.names.join(', '), gruppe: 'Basis', kennzahl: 'Aggression Factor (postflop)', treffer: p.basic.af.bets, gelegenheiten: p.basic.af.calls, rate: p.basic.af.value === Infinity ? null : r4(p.basic.af.value), lo: null, hi: null, belastbarkeit: null, basis: 'Bets+Raises / Calls', methode: 'model' });
    for (const st of p.basic.streets) for (const t of ['fold', 'check', 'call', 'bet', 'raise']) add(`Aktionen ${st.street}`, t, st[t], 'vollständige + Teilbeobachtungen');
    p.basic.sizes.forEach((q, i) => { if (q.n) s3.push({ spieler: p.key, name: p.names.join(', '), gruppe: 'Einsatzgröße', kennzahl: `${STREET[i]}: Median Bet/Raise in Pot-Anteilen`, treffer: null, gelegenheiten: q.n, rate: q.median, lo: q.q1, hi: q.q3, belastbarkeit: null, basis: 'Spanne = mittlere Hälfte (Quartile)', methode: 'model' }); });
    if (p.basic.preflopRaiseBB.n) s3.push({ spieler: p.key, name: p.names.join(', '), gruppe: 'Einsatzgröße', kennzahl: 'Preflop: Median Raise auf … BB (Gesamteinsatz)', treffer: null, gelegenheiten: p.basic.preflopRaiseBB.n, rate: p.basic.preflopRaiseBB.median, lo: p.basic.preflopRaiseBB.q1, hi: p.basic.preflopRaiseBB.q3, belastbarkeit: null, basis: 'Spanne = Quartile', methode: 'model' });
    for (const [b, r] of Object.entries(p.basic.reaction)) if (r.n) for (const t of ['fold', 'call', 'raise']) s3.push({ spieler: p.key, name: p.names.join(', '), gruppe: `Reaktion auf Einsatz (${b})`, kennzahl: t, treffer: r[t], gelegenheiten: r.n, rate: r4(r[t] / r.n), lo: null, hi: null, belastbarkeit: null, basis: 'postflop, vollständige + geprüfte Teilbeobachtungen', methode: 'model' });
    for (const s of Object.values(p.advanced)) if (s.n) add('Erweitert (nur vollständige Hände)', s.label, s, 'nur vollständige Hände');
    for (const [pos, o] of Object.entries(p.byPosition)) for (const [k, s] of Object.entries(o)) if (s.n) add(`Position ${pos}`, k, s, 'nur vollständige Hände');
  }
  // 4. Handhistorien (jede erkannte Hand mit Status)
  const s4 = status.map((r) => {
    const h = r.hand_id ? handsById.get(r.hand_id) : null, p = r.hand_id ? partials.get(r.hand_id) : null;
    return { hand: r.hand_id || `${r.aufnahme.slice(0, 8)}-g${r.spiel}-h${r.hand}`, sitzung: r.sitzung, umgebung: envName.get(r.umgebung) || r.umgebung, spiel: r.spiel, nummer: r.hand, zeit: d(r.abs_ms),
      status: r.status, qualitaet: p ? p.qualitaet : h ? 'vollständig' : null, gruende: (r.gruende || []).join(' | ') || null,
      spieler: h ? h.seats.map((s) => `${s.seat + 1}:${s.name}`).join(', ') : p ? [...new Set(p.zeilen.map((z) => z.name))].join(', ') : null,
      button: h ? h.button + 1 : null, blinds: h ? `${h.game.sb}/${h.game.bb}` : null, board: h ? h.board.join(' ') || null : null,
      pot: h ? h.actions.reduce((q, a) => q + (a.amount || 0), 0) : null, gewinner: h ? Object.entries(h.result.collected || {}).map(([s, v]) => `${h.seats.find((x) => x.seat === Number(s))?.name}: ${v}`).join(', ') : null,
      eigeneKarten: h ? h.heroCards : null, ersetztDurch: p ? p.ersetzt_durch : null, methode: h ? h.source.method || 'model' : 'model' };
  });
  // 5. Beobachtete Spielhandlungen
  const s5 = [];
  for (const [id, h] of handsById) {
    const st = walk(h.actions.map((a) => ({ street: a.st, who: a.seat, type: a.type, amount: a.amount || 0 })));
    let k = 0, nr = 0;
    for (const a of h.actions) {
      const name = h.seats.find((s) => s.seat === a.seat)?.name;
      const w = ['ante', 'sb', 'bb'].includes(a.type) ? null : st[k++];
      s5.push({ hand: id, quelle: 'vollständig', strasse: STREET[a.st], nr: ++nr, spieler: `${h.source.ns}/${h.seats.find((s) => s.seat === a.seat)?.player}`, name, aktion: a.type, betrag: a.amount || 0, auf: a.to ?? null, potVorher: w ? w.potBefore : null, zuZahlen: w ? w.toCall : null, geprueft: 'ja (Regelprüfung)' });
    }
  }
  for (const p of partials.values()) {
    if (p.ersetzt_durch) continue;
    const a = analyzeRows(p.zeilen);
    if (!a.ok) continue;
    a.actions.forEach((x, i) => {
      const z = p.zeilen.filter((y) => ['sb', 'bb', 'fold', 'check', 'call', 'put'].includes(y.act))[i] || {};
      s5.push({ hand: p.id, quelle: `teilweise (${p.qualitaet})`, strasse: STREET[x.street], nr: i + 1, spieler: z.player || null, name: x.name, aktion: x.type, betrag: x.amount, auf: x.to, potVorher: x.potBefore, zuZahlen: x.toCall,
        geprueft: p.qualitaet === 'aktionen' ? (z.unchecked ? 'Betrag ungeprüft (nicht gecallt)' : 'ja (Prüfsumme)') : 'nur Aktionsart' });
    });
  }
  // 6. Verhaltensmuster
  const s6 = profiles.flatMap((p) => p.patterns.map((m) => ({ spieler: p.key, name: p.names.join(', '), art: m.art, muster: m.text, beleg: m.beleg, methode: m.method })));
  // 7. Veränderungen im Zeitverlauf
  const s7 = [];
  for (const p of profiles) {
    for (const c of p.changes.results) if (c.n) s7.push({ spieler: p.key, name: p.names.join(', '), art: 'Bruchpunkttest (GLR)', kennzahl: c.stat, gelegenheiten: c.n, veraendert: c.changed ? 'ja' : 'nein',
      vorher: c.before ? r4(c.before.rate) : null, vorherN: c.before ? c.before.n : null, nachher: c.after ? r4(c.after.rate) : null, nachherN: c.after ? c.after.n : null,
      zeitpunkt: c.changeAt ? d(c.changeAt.ts) : null, pruefgroesse: c.llr2 ?? null, schwelle: c.threshold ?? null, methode: 'model' });
    for (const s of await perSessionStats(archive, p.key)) s7.push({ spieler: p.key, name: p.names.join(', '), art: 'je Sitzung', kennzahl: `Sitzung ${s.sitzung}`, gelegenheiten: s.hands, veraendert: null,
      vorher: r4(s.vpip.rate), vorherN: s.vpip.n, nachher: r4(s.pfr.rate), nachherN: s.pfr.n, zeitpunkt: d(s.start), pruefgroesse: null, schwelle: null, methode: 'model' });
  }
  // 8. Retrospektive Trainingsberichte (je eigene Entscheidung)
  const s8 = [];
  if (reports) for (const s of sessions) {
    const rep = archive.reports(s.id)[0] || await sessionReport(archive, s.id, { now });
    for (const h of rep.haende) for (const x of h.decisions) {
      const m = x.mathematisch;
      s8.push({ sitzung: s.id, hand: h.handId, strasse: x.street, position: x.position, board: x.board, eigeneKarten: h.heroCards, aktion: x.beobachtet.aktion, betrag: x.beobachtet.betrag,
        pot: m.pot, zuZahlen: m.zuZahlen, gewinnbar: m.gewinnbarerPot ?? null, breakEven: m.potOdds ? r4(m.potOdds.breakEven) : null, spr: m.spr, equityZufall: m.equityZufall ? m.equityZufall.wert : null,
        equityPlusMinus: m.equityZufall ? m.equityZufall.ci95 : null, equityMethode: m.equityZufall ? m.equityZufall.method : null, equityVorwissen: m.equityVorwissen ? m.equityVorwissen.wert : null,
        hypothese: x.hypothetisch ? `${x.hypothetisch.vergleich}: ${x.hypothetisch.rechnung} – ${x.hypothetisch.hinweis}` : null, annahmen: x.annahmen.join(' | ') || null,
        ergebnisHandBB: h.ergebnis.nettoBB, methode: 'model' });
    }
  }
  // 9. Datenqualität und Beobachtungsabdeckung
  const s9 = sessions.map((s) => {
    const q = s.qualitaet || {}, st = status.filter((r) => r.sitzung === s.id);
    const reasons = new Map(); for (const r of st) for (const g of r.gruende || []) { const k = g.replace(/\d+/g, '#').slice(0, 80); reasons.set(k, (reasons.get(k) || 0) + 1); }
    const used = st.filter((r) => ['vollständig', 'teilweise', 'Dublette'].includes(r.status)).length;
    return { sitzung: s.id, umgebung: envName.get(s.umgebung) || s.umgebung, bilder: q.frames ?? s.bilder, kartenErkannt: q.cardCoverage ?? null, stacksErkannt: q.stackCoverage ?? null, dealerMarke: q.buttonCoverage ?? null,
      protokollzeilen: q.logLines ?? null, protokollluecken: q.logGaps ?? null, haendeImProtokoll: q.handsInLog ?? st.length, vollstaendig: st.filter((r) => r.status === 'vollständig').length,
      teilweise: st.filter((r) => r.status === 'teilweise').length, verworfen: st.filter((r) => r.status === 'verworfen').length,
      // K2 (H3): nicht übernommene Hände nach Situation des eigenen Spielers (selektives Fehlen sichtbar machen)
      verlorenNachFold: st.filter((r) => r.status === 'verworfen' && r.situation === 'fold-preflop').length, verlorenSonst: st.filter((r) => r.status === 'verworfen' && r.situation === 'im-pot').length,
      verlorenUnbekannt: st.filter((r) => r.status === 'verworfen' && !['fold-preflop', 'im-pot'].includes(r.situation)).length,
      abdeckungVollstaendig: st.length ? r4(st.filter((r) => ['vollständig', 'Dublette'].includes(r.status)).length / st.length) : null, abdeckungVerwertbar: st.length ? r4(used / st.length) : null,
      haeufigsteGruende: [...reasons].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} (${v})`).join(' | ') || null };
  });
  for (const a of archive.recordings()) {
    const e = archive.recordingByChain(a.chain)?.ergebnis;
    if (e && e.unmatchedFrames) s9.push({ sitzung: `Aufzeichnung ${a.id}`, umgebung: 'unbekannte Darstellung', bilder: e.unmatchedFrames, haeufigsteGruende: 'Bilder ohne passendes Layoutprofil: keine Daten übernommen (Kalibrierung erforderlich)' });
  }

  const col = (key, header, type, width) => ({ key, header, ...(type ? { type } : {}), ...(width ? { width } : {}) });
  return [
    { name: SHEETS[0], columns: [col('sitzung', 'Sitzung', 'text', 28), col('aufzeichnung', 'Aufzeichnung', 'text', 38), col('umgebung', 'Trainer/Umgebung'), col('beginn', 'Beginn (UTC)', 'date'), col('ende', 'Ende (UTC)', 'date'), col('dauer', 'Dauer (min)', 'number'), col('bilder', 'Bilder', 'int'), col('haendeProtokoll', 'Hände im Protokoll', 'int'), col('vollstaendig', 'vollständig', 'int'), col('teilweise', 'teilweise', 'int'), col('verworfen', 'verworfen', 'int'), col('dubletten', 'Dubletten', 'int'), col('pruefung', 'zur Prüfung', 'int'), col('spieler', 'Spieler', 'int'), col('hinweise', 'Hinweise', 'text', 60)], rows: s1 },
    { name: SHEETS[1], columns: [col('spieler', 'Spielerkennung', 'text', 40), col('eigener', 'eigener Spieler'), col('namen', 'Sichtbare Namen'), col('umgebung', 'Trainer/Umgebung'), col('identitaet', 'Identitätsregel'), col('generisch', 'generischer Name'), col('pruefung', 'Prüfhinweis', 'text', 50), col('zusammengefuehrt', 'zusammengeführt (bestätigt)'), col('sitzungen', 'Sitzungen', 'int'), col('haende', 'Hände gesamt', 'int'), col('vollstaendig', 'vollständige Hände', 'int'), col('teilweise', 'Teilbeobachtungen', 'int'), col('vpip', 'VPIP', 'percent'), col('vpipN', 'VPIP Gelegenheiten', 'int'), col('pfr', 'PFR', 'percent'), col('pfrN', 'PFR Gelegenheiten', 'int'), col('af', 'AF', 'number'), col('afBasis', 'AF Basis (B+R/C)'), col('stil', 'Stilkategorie (Modell)', 'text', 40), col('erstmals', 'erstmals (UTC)', 'date'), col('zuletzt', 'zuletzt (UTC)', 'date'),
      col('anwesend', 'anwesend (Hände)', 'int'), col('abdeckung', 'Abdeckung (beobachtet/anwesend)', 'percent'), col('abdeckungHinweis', 'Selektion (eigener Fold)', 'text', 60), col('vpipBeurteilung', 'Beurteilung VPIP', 'text', 30)], rows: s2 },
    { name: SHEETS[2], columns: [col('spieler', 'Spielerkennung', 'text', 40), col('name', 'Name'), col('gruppe', 'Gruppe', 'text', 30), col('kennzahl', 'Kennzahl', 'text', 40), col('treffer', 'Treffer', 'int'), col('gelegenheiten', 'Gelegenheiten', 'int'), col('rate', 'Wert', 'number'), col('lo', '95 % unten / Q1', 'number'), col('hi', '95 % oben / Q3', 'number'), col('belastbarkeit', 'Belastbarkeit'), col('basis', 'Datengrundlage', 'text', 40), col('schranken', 'Schranken bei fehlenden Händen', 'text', 50), col('methode', 'Methode')], rows: s3 },
    { name: SHEETS[3], columns: [col('hand', 'Hand', 'text', 40), col('sitzung', 'Sitzung', 'text', 28), col('umgebung', 'Trainer/Umgebung'), col('spiel', 'Spiel', 'int'), col('nummer', 'Handnummer', 'int'), col('zeit', 'Zeit (UTC)', 'date'), col('status', 'Status'), col('qualitaet', 'Qualität'), col('gruende', 'Gründe', 'text', 60), col('spieler', 'Spieler (Platz:Name)', 'text', 50), col('button', 'Button (Platz)', 'int'), col('blinds', 'Blinds'), col('board', 'Board'), col('pot', 'Pot', 'int'), col('gewinner', 'Auszahlung'), col('eigeneKarten', 'eigene Karten'), col('ersetztDurch', 'ersetzt durch'), col('methode', 'Methode')], rows: s4 },
    { name: SHEETS[4], columns: [col('hand', 'Hand', 'text', 40), col('quelle', 'Quelle'), col('strasse', 'Straße'), col('nr', 'Nr.', 'int'), col('spieler', 'Spielerkennung', 'text', 40), col('name', 'Name'), col('aktion', 'Aktion'), col('betrag', 'Betrag (Chips)', 'int'), col('auf', 'Gesamteinsatz Straße', 'int'), col('potVorher', 'Pot vorher', 'int'), col('zuZahlen', 'zu zahlen', 'int'), col('geprueft', 'Prüfung')], rows: s5 },
    { name: SHEETS[5], columns: [col('spieler', 'Spielerkennung', 'text', 40), col('name', 'Name'), col('art', 'Art'), col('muster', 'Muster', 'text', 50), col('beleg', 'Beleg', 'text', 40), col('methode', 'Methode')], rows: s6 },
    { name: SHEETS[6], columns: [col('spieler', 'Spielerkennung', 'text', 40), col('name', 'Name'), col('art', 'Art'), col('kennzahl', 'Kennzahl / Sitzung', 'text', 30), col('gelegenheiten', 'Gelegenheiten/Hände', 'int'), col('veraendert', 'Veränderung'), col('vorher', 'vorher / VPIP', 'percent'), col('vorherN', 'n vorher / VPIP n', 'int'), col('nachher', 'nachher / PFR', 'percent'), col('nachherN', 'n nachher / PFR n', 'int'), col('zeitpunkt', 'Zeitpunkt (UTC)', 'date'), col('pruefgroesse', '2·LLR', 'number'), col('schwelle', 'Schwelle', 'number'), col('methode', 'Methode')], rows: s7 },
    { name: SHEETS[7], columns: [col('sitzung', 'Sitzung', 'text', 28), col('hand', 'Hand', 'text', 40), col('strasse', 'Straße'), col('position', 'Position'), col('board', 'Board (sichtbar)'), col('eigeneKarten', 'eigene Karten'), col('aktion', 'beobachtete Aktion'), col('betrag', 'Betrag', 'int'), col('pot', 'Pot vorher', 'int'), col('zuZahlen', 'zu zahlen', 'int'), col('gewinnbar', 'gewinnbarer Pot inkl. Call', 'int'), col('breakEven', 'Break-even-Equity (ein Topf)', 'percent'), col('spr', 'SPR (Beginn der Straße)', 'number'), col('equityZufall', 'Equity vs. zufällige Hände', 'percent'), col('equityPlusMinus', '± (95 %)', 'percent'), col('equityMethode', 'Equity-Methode'), col('equityVorwissen', 'Equity mit Vorwissen (Modell)', 'percent'), col('hypothese', 'Hypothetische Alternative', 'text', 60), col('annahmen', 'Annahmen/Unsicherheit', 'text', 60), col('ergebnisHandBB', 'Ergebnis der Hand (BB, beobachtet)', 'number'), col('methode', 'Methode')], rows: s8 },
    { name: SHEETS[8], columns: [col('sitzung', 'Sitzung', 'text', 30), col('umgebung', 'Trainer/Umgebung'), col('bilder', 'Bilder', 'int'), col('kartenErkannt', 'Karten sicher erkannt', 'percent'), col('stacksErkannt', 'Stacks sicher erkannt', 'percent'), col('dealerMarke', 'Dealer-Marke erkannt', 'percent'), col('protokollzeilen', 'Protokollzeilen', 'int'), col('protokollluecken', 'Protokolllücken', 'int'), col('haendeImProtokoll', 'Hände im Protokoll', 'int'), col('vollstaendig', 'vollständig', 'int'), col('teilweise', 'teilweise', 'int'), col('verworfen', 'verworfen', 'int'), col('abdeckungVollstaendig', 'Abdeckung vollständig', 'percent'), col('abdeckungVerwertbar', 'Abdeckung verwertbar', 'percent'), col('verlorenNachFold', 'verworfen nach eigenem Fold', 'int'), col('verlorenSonst', 'verworfen, eigener Spieler im Pot', 'int'), col('verlorenUnbekannt', 'verworfen, Situation unbekannt', 'int'), col('haeufigsteGruende', 'Häufigste Gründe', 'text', 70)], rows: s9 },
  ];
}

/** Excel-Datei schreiben (atomar: temporäre Datei, dann umbenennen). */
/**
 * Excel-Grenzen (K2, M11-g): Blätter mit mehr als 1.048.575 Datenzeilen werden in Folgeblätter „… (2)“, „… (3)“ aufgeteilt (direkt nach dem
 * Hauptblatt, Reihenfolge der neun Hauptblätter bleibt); Zellen über 32.767 Zeichen werden gekürzt und gekennzeichnet statt den Export
 * abzubrechen. Ergebnis enthält Hinweise.
 */
export const XLSX_MAX_DATA_ROWS = 1048575, XLSX_MAX_CELL = 32767;
export function fitToExcel(sheets, { maxRows = XLSX_MAX_DATA_ROWS, maxCell = XLSX_MAX_CELL } = {}) {
  const out = [], hinweise = [];
  for (const sh of sheets) {
    let gekuerzt = 0;
    const rows = sh.rows.map((r) => {
      let c = null;
      for (const [k, v] of Object.entries(r)) if (typeof v === 'string' && v.length > maxCell) { c = c || { ...r }; c[k] = `${v.slice(0, maxCell - 12)} [gekürzt]`; gekuerzt++; }
      return c || r;
    });
    if (gekuerzt) hinweise.push(`Blatt „${sh.name}“: ${gekuerzt} Zellen über ${maxCell.toLocaleString('de-DE')} Zeichen gekürzt (vollständig im CSV-Export)`);
    if (rows.length <= maxRows) { out.push({ ...sh, rows }); continue; }
    const teile = Math.ceil(rows.length / maxRows);
    for (let t = 0; t < teile; t++) out.push({ ...sh, name: t ? `${sh.name.slice(0, 31 - ` (${t + 1})`.length)} (${t + 1})` : sh.name, rows: rows.slice(t * maxRows, (t + 1) * maxRows) });
    hinweise.push(`Blatt „${sh.name}“: ${rows.length.toLocaleString('de-DE')} Zeilen auf ${teile} Blätter verteilt (Excel-Grenze ${(maxRows + 1).toLocaleString('de-DE')} Zeilen je Blatt)`);
  }
  return { sheets: out, hinweise };
}
export async function exportXlsx(archive, file, o = {}) {
  const fitted = fitToExcel(await buildSheets(archive, o));
  const sheets = fitted.sheets;
  const bytes = buildXlsx(sheets, { creator: 'Poker-Handarchiv', created: new Date((o.now || Date.now)()) });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, bytes);
  try { renameRetry(tmp, file); }
  catch (e) { try { rmSync(tmp, RM_RETRY); } catch { /* Rest */ } throw lockError(e, `Die Datei ${basename(file)} ist in einem anderen Programm geöffnet (z. B. Excel) oder gesperrt – dort schließen oder einen anderen Namen wählen`); }
  return { file, bytes: bytes.length, sheets: sheets.map((s) => ({ name: s.name, rows: s.rows.length })), hinweise: fitted.hinweise };
}

/** CSV-Dateien (eine je Blatt) in einen Ordner schreiben. */
export async function exportCsv(archive, dir, o = {}) {
  mkdirSync(dir, { recursive: true });
  const sheets = await buildSheets(archive, o);
  const files = [];
  for (const [i, s] of sheets.entries()) {
    const name = `${String(i + 1).padStart(2, '0')}_${(FULL_NAMES[s.name] || s.name).replace(/[^A-Za-z0-9ÄÖÜäöüß]+/g, '_')}.csv`;
    writeFileSync(join(dir, name), toCsv(s.columns, s.rows));
    files.push({ name, rows: s.rows.length });
  }
  // Excel öffnet CSV-Dateien nur bis 1.048.576 Zeilen: Hinweis statt stiller Kürzung beim Öffnen
  const hinweise = files.filter((f) => f.rows + 1 > XLSX_MAX_DATA_ROWS + 1).map((f) => `${f.name}: ${f.rows.toLocaleString('de-DE')} Zeilen – Excel zeigt höchstens 1.048.576 Zeilen an (Datei vollständig; z. B. mit LibreOffice oder in Teilen öffnen)`);
  return { dir, files, hinweise };
}
