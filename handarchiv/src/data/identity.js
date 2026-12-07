// Spieleridentität (0.6.0, Befund D2): stabile interne Kennung je Anzeigename innerhalb eines Namensraums.
// Früher: Sonderzeichen → „_“ und Kürzung auf 40 Zeichen – „A B“ und „A_B“ (oder zwei lange Namen mit gleichem Anfang) wurden zu
// einem Spieler. Jetzt injektiv bis auf eine 64-Bit-Prüfsumme: Namen nur aus [A-Za-z0-9-] (ohne „_“ und „.“) bis 40 Zeichen bleiben
// unverändert; alle anderen erhalten „u_<lesbarer Anfang>_<FNV-1a-64 des exakten Namens>“. Da einfache Namen nie „_“ enthalten,
// können beide Formen nicht zusammenfallen. Anzeigenamen bleiben unverändert im Feld `name`.
// Namensräume trennen Quellen: dieselbe Kennung in zwei Namensräumen ist nie derselbe Spieler (Zusammenführung nur ausdrücklich).

const PLAIN = /^[A-Za-z0-9-]{1,40}$/; // Kennungen erfüllen damit auch die Schnittstellenregel [A-Za-z0-9_-]{1,40}

/** FNV-1a 64 Bit als 16 Hex-Zeichen (über die UTF-16-Codeeinheiten; deterministisch, plattformunabhängig). */
export function fnv1a64(s) {
  let h = 0xcbf29ce484222325n;
  const P = 0x100000001b3n, M = 0xffffffffffffffffn;
  for (let i = 0; i < s.length; i++) { h ^= BigInt(s.charCodeAt(i)); h = (h * P) & M; }
  return h.toString(16).padStart(16, '0');
}

/** Interne Spielerkennung zu einem Anzeigenamen (exakter Text; keine Groß-/Kleinschreibungs- oder Leerzeichen-Normalisierung). */
export function playerIdFor(name) {
  const s = String(name);
  if (PLAIN.test(s)) return s;
  const head = s.normalize('NFKD').replace(/[^A-Za-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 20) || 'x';
  return `u_${head}_${fnv1a64(s)}`;
}

/** Früheres Schema bis 0.5.1 (nur zum Erkennen betroffener Altdaten, nie für neue Hände). */
export const legacyPlayerId = (name) => String(name).replace(/[^A-Za-z0-9_.-]+/g, '_').slice(0, 40);
