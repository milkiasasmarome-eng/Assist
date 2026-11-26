// Kanonisches JSON (sortierte Schlüssel) und SHA-256 über WebCrypto (Node 22 und Browser).
// Zweck: Integritätsprüfung (versehentliche Beschädigung, einfache Manipulation). Kein Schutz gegen
// jemanden, der Daten UND Prüfsumme gezielt neu berechnet – dafür wäre eine Signatur nötig.

export function canonical(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  const keys = Object.keys(v).filter((k) => v[k] !== undefined).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
}

export async function sha256(text) {
  const data = new TextEncoder().encode(text);
  const buf = await globalThis.crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const hashObject = (o) => sha256(canonical(o));
