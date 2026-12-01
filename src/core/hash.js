// Kanonisches JSON (sortierte Schlüssel) und SHA-256 über WebCrypto (Node 22 und Browser).
// Zweck: Integritätsprüfung (versehentliche Beschädigung, einfache Manipulation). Kein Schutz gegen
// jemanden, der Daten UND Prüfsumme gezielt neu berechnet – dafür wäre eine Signatur nötig.

export function canonical(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  const keys = Object.keys(v).filter((k) => v[k] !== undefined).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
}

// Node (ab 22.3): synchrones node:crypto über process.getBuiltinModule – gleiche Bytes (TextEncoder), gleiches Ergebnis, ohne
// den Aufwand eines WebCrypto-Auftrags je Hand (0.4.0, Arbeitspaket 9; Test V4-E2). Im Browser und in älterem Node: WebCrypto.
const NODE_CRYPTO = globalThis.process?.getBuiltinModule?.('node:crypto') ?? null;
const ENC = new TextEncoder();

export async function sha256(text) {
  const data = ENC.encode(text);
  if (NODE_CRYPTO) return NODE_CRYPTO.createHash('sha256').update(data).digest('hex');
  const buf = await globalThis.crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Immer über WebCrypto (Referenz für den Gleichheitstest V4-E2). */
export async function sha256WebCrypto(text) {
  const buf = await globalThis.crypto.subtle.digest('SHA-256', ENC.encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const hashObject = (o) => sha256(canonical(o));
