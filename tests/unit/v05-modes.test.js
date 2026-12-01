// Modul 11 und Aufzeichnungsformat (Modul 06): sicherer Standard, Trennung der Betriebsarten, Negativkontrollen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadModeConfig, assertLiveRecommendation, assertOfflineAnalysis, MODE_A, MODE_B, MODES_FORMAT, LIVE_SOURCE } from '../../src/modes/modes.js';
import { newRecording, addFrame, finishRecording, verifyRecording } from '../../src/vision/recording.js';

test('V5-M1 fehlende oder beschädigte Konfiguration ⇒ keine Betriebsart (nie automatisch B)', () => {
  for (const raw of [undefined, null, '', '{kaputt', '{}', { format: MODES_FORMAT, active: 'alles' }, { format: 'x', active: MODE_B }]) {
    assert.equal(loadModeConfig(raw).active, null, JSON.stringify(raw));
  }
  assert.equal(loadModeConfig({ format: MODES_FORMAT, active: MODE_B }).active, MODE_B); // Positivkontrolle
});

test('V5-M2 Echtzeitempfehlung nur in B, nur aus der Trainer-Schnittstelle, nicht während einer Aufzeichnung', () => {
  const B = loadModeConfig({ format: MODES_FORMAT, active: MODE_B }), A = loadModeConfig({ format: MODES_FORMAT, active: MODE_A });
  assert.equal(assertLiveRecommendation({ config: B, source: LIVE_SOURCE, recordingActive: false }), true);
  assert.throws(() => assertLiveRecommendation({ config: A, source: LIVE_SOURCE }), { code: 'MODE_NOT_B' });
  assert.throws(() => assertLiveRecommendation({ config: B, source: 'bildschirm' }), { code: 'SOURCE_NOT_ALLOWED' });
  assert.throws(() => assertLiveRecommendation({ config: B, source: 'pai.aufzeichnung/1' }), { code: 'SOURCE_NOT_ALLOWED' });
  assert.throws(() => assertLiveRecommendation({ config: B, source: LIVE_SOURCE, recordingActive: true }), { code: 'RECORDING_ACTIVE' });
  assert.throws(() => assertLiveRecommendation({ config: loadModeConfig('{kaputt'), source: LIVE_SOURCE }), { code: 'MODE_NOT_B' });
});

test('V5-M3 Offline-Auswertung nur in A und nur für abgeschlossene, geprüfte Aufzeichnungen; Manipulation erkannt', async () => {
  const A = loadModeConfig({ format: MODES_FORMAT, active: MODE_A }), B = loadModeConfig({ format: MODES_FORMAT, active: MODE_B });
  const rec = newRecording({ trainer: 'Test' });
  addFrame(rec, 1, 'data:image/png;base64,AAAA'); addFrame(rec, 2, 'data:image/png;base64,BBBB');
  assert.throws(() => assertOfflineAnalysis({ config: A, recording: rec, verified: false }), { code: 'RECORDING_OPEN' });
  assert.throws(() => addFrame(rec, 2, 'x'), /streng steigen/);
  await finishRecording(rec);
  assert.throws(() => addFrame(rec, 3, 'x'), /nicht aktiv/);
  const v = await verifyRecording(JSON.parse(JSON.stringify(rec)));
  assert.equal(v.ok, true);
  assert.equal(assertOfflineAnalysis({ config: A, recording: v.recording, verified: v.ok }), true);
  assert.throws(() => assertOfflineAnalysis({ config: B, recording: v.recording, verified: true }), { code: 'MODE_NOT_A' });
  const tampered = JSON.parse(JSON.stringify(rec)); tampered.frames[1].image = 'data:image/png;base64,CCCC';
  const vt = await verifyRecording(tampered);
  assert.equal(vt.ok, false); assert.match(vt.error, /Prüfsumme/);
  assert.equal((await verifyRecording({ ...rec, status: 'laufend' })).ok, false);
});

test('V5-M4 Modul 06 hat keine Verbindung zu Coach oder Echtzeit-Strategie (Abhängigkeitsregel, mit Gegenprobe)', async () => {
  const { forbiddenEdges } = await import('../../tools/deps.js');
  assert.deepEqual(forbiddenEdges(), []);
  // Gegenprobe: eine erfundene Kante vision→coach muss gemeldet werden
  assert.equal(forbiddenEdges(new Map([['06→H', 1]])).length, 1);
});
