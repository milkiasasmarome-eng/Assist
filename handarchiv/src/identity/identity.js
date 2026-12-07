// Modul 05 – Spieleridentifikation. Ein Spielerprofil gehört immer zu genau einer Trainingsumgebung (Layoutprofil bzw. Trainer):
// „Player 1“ in Trainer A ist nie derselbe Spieler wie „Player 1“ in Trainer B (Namensraum je Umgebung).
// Innerhalb einer Umgebung entscheidet die Identitätsregel der Umgebung, ob ein sichtbarer Name über Sitzungen hinweg als derselbe
// Computerspieler gilt:
//   'stabil'   – der Nutzer hat für diese FREIGEGEBENE Umgebung festgelegt, dass Namen feste Bot-Identitäten sind (z. B. eigener Trainer
//                mit wiederkehrenden, benannten Gegnern). Gilt für alle Namen außer generischen (siehe unten), es sei denn ausdrücklich
//                auch für generische Namen bestätigt (generischStabil).
//   'sitzung'  – Standard: Namen gelten nur innerhalb einer Trainingssitzung (Aufnahme-Kontext) als dieselbe Identität. Über Sitzungen
//                hinweg wird nichts zusammengeführt; die Profile stehen zur Prüfung.
// Generische Namen („Player 3“, „Spieler 2“, „Bot 1“, „Computer 4“, „Seat 5“, „CPU“ …) werden ohne ausdrückliche Bestätigung nie über
// Sitzungen zusammengeführt, weil viele Trainer sie bei jeder Partie neu vergeben.
// Die Bot-Eigenschaft wird nie aus dem Bild abgeleitet: 'stabil' gilt nur in einer FREIGEGEBENEN Umgebung (env.freigegeben, gesetzt vom
// Archiv nach Nachweisprüfung, src/policy/quelle.js; H1-d). Ohne Freigabe gilt immer 'sitzung'.
// Eigener Spieler (K2, M3): Ist für die Umgebung ein eigener Spielername ausdrücklich bestätigt (env.eigenerName), erhält dieser Name den
// festen Schlüssel '_eigener' (kind 'eigener') – über alle Sitzungen derselben Umgebung, nie zusammen mit einem Gegner. '_eigener' kann mit
// keiner Namenskennung zusammenfallen (einfache Namen enthalten kein '_', die übrigen beginnen mit 'u_').
// Sitzungskennung im Schlüssel (K2, M1): 64 Bit (FNV-1a-64 der vollständigen Sitzungskennung) statt früher 24 Bit. Ältere Schlüssel
// ('.s' + 6 Hex-Zeichen) bleiben gültig; sie können wegen der anderen Länge nie mit neuen zusammenfallen.

import { fnv1a64, playerIdFor } from '../data/identity.js';

const WORDS = 'player|spieler|joueur|jugador|giocatore|bot|cpu|computer|comp|ai|ki|opponent|gegner|villain|seat|sitz|platz|guest|gast|human player|human|mensch|you|du|ich|me|hero|npc|dealer';
const NUMWORDS = 'one|two|three|four|five|six|seven|eight|nine|ten|eins|zwei|drei|vier|fünf|funf|sechs|sieben|acht|neun|zehn';
const GENERIC = new RegExp(`^(?:${WORDS})(?:[\\s_#.:-]*(?:\\(?\\d{1,4}\\)?|${NUMWORDS}))?(?:\\s*\\((?:bot|cpu|ki|ai|computer)\\))?$`, 'i');
/** Generischer (häufig wiederverwendeter) Anzeigename? (K2, M2-b: auch „Player_1“, „Bot 1000“, „Player (1)“, „P1“, „Player One“ …) */
export const isGenericName = (name) => {
  const n = String(name || '').trim();
  return GENERIC.test(n) || /^\d{1,4}$/.test(n) || /^[psb]\d{1,2}$/i.test(n) || /^(?:player|spieler|bot)\s*\d{1,4}\s*\((?:bot|cpu|ki|ai|computer)\)$/i.test(n);
};
export const EIGENER = '_eigener';

/** Namensraum einer Umgebung (Kennung aus [a-z0-9-], siehe environmentId). */
export const nsOf = (envId) => `env-${envId}`;
/** Umgebungskennung aus einem Anzeigenamen/Layoutprofil: klein, nur [a-z0-9-], höchstens 40 Zeichen. */
export function environmentId(raw) {
  const s = String(raw || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  if (!s) throw new Error('Umgebungskennung leer');
  return s;
}

/** Stabile interne Kennung je Anzeigename: dasselbe Verfahren wie das Gegnergedächtnis (src/data/identity.js, 64 Bit; K2, NEU-3). */
const nameId = (name) => playerIdFor(name);

/**
 * Identität eines sichtbaren Namens in einer Umgebung und Sitzung.
 * @param {{id:string, identitaet?:'stabil'|'sitzung', generischStabil?:boolean}} env
 * @param {string} name sichtbarer Name
 * @param {string} sessionId Kennung der Trainingssitzung (Aufnahme + Kontext)
 * @returns {{player:string, kind:'stabil'|'sitzung', generic:boolean, review:string|null}}
 *          player = Kennung innerhalb des Namensraums der Umgebung (Feld seats[].player der Hand); review = Grund zur Prüfung
 */
export function identify(env, name, sessionId) {
  const generic = isGenericName(name);
  if (env.eigenerName && String(name) === env.eigenerName) return { player: EIGENER, kind: 'eigener', generic, review: null };
  const stable = env.freigegeben === true && env.identitaet === 'stabil' && (!generic || env.generischStabil === true);
  if (stable) return { player: nameId(name), kind: 'stabil', generic, review: null };
  const sid = fnv1a64(String(sessionId));
  const base = nameId(name);
  const player = `${base.slice(0, 45)}.s${sid}`;
  const review = generic
    ? 'Generischer Name: über Sitzungen nicht zusammengeführt (Bestätigung der Umgebung nötig)'
    : 'Umgebung ohne Festlegung „Namen sind feste Bot-Identitäten“: je Sitzung getrennt';
  return { player, kind: 'sitzung', generic, review };
}

/** Ordnet allen Plätzen einer Hand die Identität zu (ersetzt seats[].player, Namensraum der Umgebung). Gibt Zuordnungen zurück. */
export function assignIdentities(hand, env, sessionId) {
  const ns = nsOf(env.id), ids = [];
  for (const s of hand.seats) {
    const r = identify(env, s.name, sessionId);
    s.player = r.player;
    ids.push({ key: `${ns}/${r.player}`, name: s.name, ...r });
  }
  return ids;
}
