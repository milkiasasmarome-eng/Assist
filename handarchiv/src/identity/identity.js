// Modul 05 – Spieleridentifikation. Ein Spielerprofil gehört immer zu genau einer Trainingsumgebung (Layoutprofil bzw. Trainer):
// „Player 1“ in Trainer A ist nie derselbe Spieler wie „Player 1“ in Trainer B (Namensraum je Umgebung).
// Innerhalb einer Umgebung entscheidet die Identitätsregel der Umgebung, ob ein sichtbarer Name über Sitzungen hinweg als derselbe
// Computerspieler gilt:
//   'stabil'   – der Nutzer hat für diese autorisierte Umgebung festgelegt, dass Namen feste Bot-Identitäten sind (z. B. eigener Trainer
//                mit wiederkehrenden, benannten Gegnern). Gilt für alle Namen außer generischen (siehe unten), es sei denn ausdrücklich
//                auch für generische Namen bestätigt (generischStabil).
//   'sitzung'  – Standard: Namen gelten nur innerhalb einer Trainingssitzung (Aufnahme-Kontext) als dieselbe Identität. Über Sitzungen
//                hinweg wird nichts zusammengeführt; die Profile stehen zur Prüfung.
// Generische Namen („Player 3“, „Spieler 2“, „Bot 1“, „Computer 4“, „Seat 5“, „CPU“ …) werden ohne ausdrückliche Bestätigung nie über
// Sitzungen zusammengeführt, weil viele Trainer sie bei jeder Partie neu vergeben.
// Die Bot-Eigenschaft wird nie aus dem Bild abgeleitet: Sie folgt allein aus der Erklärung des Nutzers, dass die Umgebung eine
// autorisierte Bot-Trainingsumgebung ist (Umgebung.autorisiert).

const GENERIC = /^(?:player|spieler|joueur|jugador|giocatore|bot|cpu|computer|comp|ai|ki|opponent|gegner|villain|seat|sitz|platz|guest|gast|human player|mensch|you|du|hero)\s*[#-]?\s*\d{0,3}$/i;
/** Generischer (häufig wiederverwendeter) Anzeigename? */
export const isGenericName = (name) => GENERIC.test(String(name || '').trim()) || /^\d{1,3}$/.test(String(name || '').trim());

/** Namensraum einer Umgebung (Kennung aus [a-z0-9-], siehe environmentId). */
export const nsOf = (envId) => `env-${envId}`;
/** Umgebungskennung aus einem Anzeigenamen/Layoutprofil: klein, nur [a-z0-9-], höchstens 40 Zeichen. */
export function environmentId(raw) {
  const s = String(raw || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  if (!s) throw new Error('Umgebungskennung leer');
  return s;
}

/** FNV-1a 32 Bit (kurze, stabile Kennung je Sitzung/Name). */
function fnv32(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); }
/** Stabile interne Kennung je Anzeigename (wie src/data/identity.js: einfache Namen unverändert, sonst lesbarer Anfang + Prüfsumme). */
function nameId(name) {
  const n = String(name);
  if (/^[A-Za-z0-9-]{1,40}$/.test(n)) return n;
  return `u_${n.replace(/[^A-Za-z0-9-]/g, '').slice(0, 20) || 'x'}_${fnv32(n)}`;
}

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
  const stable = env.identitaet === 'stabil' && (!generic || env.generischStabil === true);
  if (stable) return { player: nameId(name), kind: 'stabil', generic, review: null };
  const sid = fnv32(String(sessionId)).slice(0, 6);
  const base = nameId(name);
  const player = `${base.slice(0, 50)}.s${sid}`;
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
