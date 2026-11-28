// 0.5.0 – einheitliche Versionsverwaltung: eine Programmversion, Engine-Kennung in der Konfiguration, Paketversionen gleich.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VERSION } from '../../src/core/version.js';
import { ENGINE_VERSION } from '../../src/strategy/engine.js';
import { STANDARD, FALLBACK } from '../../src/strategy/config.js';

const json = (p) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'));

test('V5-V1 Programmversion: Kern = package.json = Desktop-Paket', () => {
  assert.match(VERSION, /^\d+\.\d+\.\d+(-dev)?$/);
  assert.equal(json('package.json').version, VERSION);
  assert.equal(json('desktop/package.json').version, VERSION);
});

test('V5-V2 Standard und Rückfall nennen die laufende Engine-Kennung', () => {
  assert.equal(STANDARD.engine, ENGINE_VERSION);
  assert.equal(FALLBACK.engine, ENGINE_VERSION);
});

test('V5-V3 Versionsverlauf dokumentiert jede Engine-Kennung', () => {
  const doc = readFileSync(new URL('../../docs/VERSIONEN.md', import.meta.url), 'utf8');
  assert.ok(doc.includes(ENGINE_VERSION), `docs/VERSIONEN.md nennt ${ENGINE_VERSION}`);
  assert.ok(doc.includes(VERSION), `docs/VERSIONEN.md nennt ${VERSION}`);
});
