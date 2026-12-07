// Korrekturrahmen K2 – Lernprotokoll L-H27: Neue Aufträge der Oberfläche müssen in BEIDEN Zulassungslisten stehen (Preload und Hauptprozess).
// Fehlte ein Auftrag im Preload, war die Funktion im gebauten Paket nicht erreichbar, obwohl alle Unit-Tests grün waren (Paketprüfung A1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const ui = readdirSync(new URL('../../app/', import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => read(`app/${f}`)).join('\n');
const used = new Set([...ui.matchAll(/\b(?:api|call)\(\s*'(aufnahme|archiv|system)',\s*'([A-Za-z]+)'/g)].map((m) => `${m[1]}/${m[2]}`));

function preloadOps() {
  const src = read('desktop/preload.cjs');
  const body = src.slice(src.indexOf('Object.freeze({') + 15, src.indexOf('});', src.indexOf('Object.freeze({')));
  const out = new Set();
  for (const m of body.matchAll(/(\w+):\s*\[([^\]]*)\]/g)) for (const op of m[2].matchAll(/'([A-Za-z]+)'/g)) out.add(`${m[1]}/${op[1]}`);
  return out;
}
function mainOps() {
  const src = read('desktop/main.cjs'), out = new Set();
  const sys = src.slice(src.indexOf('const SYSTEM_OPS = new Set(['), src.indexOf(']);', src.indexOf('const SYSTEM_OPS = new Set([')));
  for (const m of sys.matchAll(/'([A-Za-z]+)'/g)) out.add(`system/${m[1]}`);
  const a0 = src.indexOf('const ARCHIVE_OPS = new Map(Object.entries({'), arc = src.slice(a0, src.indexOf('}));', a0));
  for (const m of arc.matchAll(/\b([A-Za-z]+):\s*(?:true|false)/g)) out.add(`archiv/${m[1]}`);
  return out;
}

test('HA-K2-OP1: jeder von der Oberfläche benutzte Auftrag ist im Preload und im Hauptprozess zugelassen', () => {
  assert.ok(used.size > 20, `Aufträge der Oberfläche gefunden: ${used.size}`);
  const pre = preloadOps(), main = mainOps();
  for (const k of ['system/quelleNachweisen', 'system/nachweisWiderrufen', 'system/quellenZuordnen', 'archiv/eigenerSpieler']) assert.ok(used.has(k), `Oberfläche benutzt ${k}`);
  const fehlenPreload = [...used].filter((k) => !pre.has(k));
  assert.deepEqual(fehlenPreload, [], 'im Preload nicht zugelassen');
  const fehlenMain = [...used].filter((k) => !k.startsWith('aufnahme/') && !main.has(k));
  assert.deepEqual(fehlenMain, [], 'im Hauptprozess nicht zugelassen');
  // umgekehrt: der Preload lässt nichts zu, was der Hauptprozess nicht kennt (keine toten Einträge)
  const tot = [...pre].filter((k) => !k.startsWith('aufnahme/') && !main.has(k));
  assert.deepEqual(tot, [], 'im Preload zugelassen, im Hauptprozess unbekannt');
});
