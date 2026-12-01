// Modul 07 (visueller Zweig) → Modul 04: geprüfte Übernahme visuell rekonstruierter Hände ins Gegnergedächtnis.
// Übernommen wird nur, was als pai.hand/1 vollständig und regelkonform ist (validateHand); alles andere wird mit Grund abgelehnt.
// Identitäten erhalten den Namensraum der Quelle (visuell-<trainer>): gleichnamige Spieler verschiedener Trainer werden nie
// zusammengeführt. Abgeleitete Angaben (Stack-Abnahmen ohne sichtbaren Aktionstyp) werden nie als Aktion übernommen.
import { validateHand } from '../data/hand.js';
import { playerIdFor } from '../data/identity.js';

const REQUIRED = [
  ['seats', 'Spieleridentität und Startstack je Sitz'],
  ['button', 'Dealer-Button'],
  ['blinds', 'Blinds'],
  ['actions', 'vollständige Aktionsfolge mit Beträgen (nur sichtbare Aktionen)'],
  ['result', 'Ergebnis (Auszahlung)'],
];

export const sourceNs = (trainer) => `visuell-${String(trainer).toLowerCase().replace(/[^a-z0-9._-]+/g, '-').slice(0, 40)}`;

/**
 * hand.observed muss die Fakten enthalten: seats [{seat, name, stack}], button, blinds {sb, bb}, actions [{st, seat, type, amount,
 * to, allIn, source}], result {collected, showdown}, optional shown, heroSeat/heroCards, board. Gibt { ok, hand | reasons } zurück.
 */
export function toPaiHand(h, { trainer, recording, index }) {
  const o = h.observed || {};
  const reasons = [];
  if (h.status !== 'vollständig') reasons.push(`Kartenverlauf ${h.status}`);
  for (const [k, label] of REQUIRED) if (o[k] == null || (Array.isArray(o[k]) && !o[k].length)) reasons.push(`fehlt: ${label}`);
  if (Array.isArray(o.actions) && o.actions.some((a) => !['sichtbare Beschriftung', 'sichtbare Blind-Marke', 'Blind'].includes(a.source))) reasons.push('Aktion ohne sichtbare Grundlage');
  if (Array.isArray(o.seats) && o.seats.some((s) => !s.name || !Number.isInteger(s.stack))) reasons.push('Sitz ohne sicheren Namen oder Stack');
  if (h.completeness && !h.completeness.actions) reasons.push('Aktionsfolge nicht vollständig belegt');
  if (reasons.length) return { ok: false, reasons };
  const ns = sourceNs(trainer);
  const hand = {
    schema: 'pai.hand/1', id: `${ns}:${recording.slice(0, 12)}-${index}`,
    source: { ns, handId: `${recording.slice(0, 12)}-${index}`, origin: 'import', via: 'bildauswertung', method: 'model' },
    ts: Math.round(h.start), game: { sb: o.blinds.sb, bb: o.blinds.bb, ante: o.blinds.ante || 0 }, button: o.button,
    seats: o.seats.map((s) => ({ seat: s.seat, player: playerIdFor(s.name), name: s.name, stack: s.stack })), // Prüfbefund G5: gleiche Kennungen wie das Textprotokoll
    hero: o.heroSeat ?? null, heroCards: o.heroSeat != null && h.hero ? h.hero : null,
    actions: o.actions.map(({ st, seat, type, amount, to, allIn }) => ({ st, seat, type, amount, to, allIn })),
    board: o.board || h.board || [], shown: o.shown || [], result: o.result,
  };
  const v = validateHand(hand);
  return v.ok ? { ok: true, hand } : { ok: false, reasons: v.errors.map((e) => `Regelprüfung: ${e}`) };
}

/** Alle Hände einer Auswertung prüfen. */
export function memoryCandidates(result, { trainer }) {
  const accepted = [], rejected = [];
  result.hands.forEach((h, i) => {
    const r = toPaiHand(h, { trainer, recording: result.recording || 'ohne-pruefsumme', index: i });
    if (r.ok) accepted.push(r.hand); else rejected.push({ index: i, reasons: r.reasons });
  });
  return { accepted, rejected, ns: sourceNs(trainer) };
}
