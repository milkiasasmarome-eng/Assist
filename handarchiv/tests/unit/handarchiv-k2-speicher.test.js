// Korrekturrahmen K2 – Speicher (M7): verlustfreie Kodierung beim Erfassen (M7-a), Nebendateien abgewiesener Importe (M7-g).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { encodePngLossless } from '../../src/capture/png-rgb.js';
import { decodePng, encodePng } from '../../src/vision/png.js';
import { RecordingStore } from '../../src/capture/rec-store.js';
import { Rng } from '../../src/core/rng.js';

const hash = (d) => createHash('sha256').update(d).digest('hex');
function bild(w, h, { seed = 1, alpha = false } = {}) {
  // Tischähnlich: Flächen, Text-artige Kanten, etwas Rauschen (deterministisch über rng.js)
  const r = new Rng(seed), d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4, feld = ((x >> 4) + (y >> 4)) % 3;
    d[o] = feld === 0 ? 20 : feld === 1 ? 200 : (x * 7) & 255; d[o + 1] = feld === 1 ? 90 : (y * 3) & 255; d[o + 2] = r.float() < 0.05 ? Math.floor(r.float() * 256) : 40;
    d[o + 3] = alpha && x % 9 === 0 ? 128 : 255;
  }
  return { width: w, height: h, data: d };
}

test('HA-SP1 M7-a: verlustfreie Kodierung – deckend ⇒ RGB, teiltransparent ⇒ RGBA, Pixel byte-gleich, kleiner als RGBA-PNG', async () => {
  for (const [w, h] of [[1, 1], [3, 2], [97, 41], [640, 360]]) {
    const img = bild(w, h, { seed: w });
    const png = await encodePngLossless(img);
    assert.equal(png[25], 2, 'Farbtyp RGB');
    const back = decodePng(png);
    assert.deepEqual([back.width, back.height], [w, h]);
    assert.equal(hash(back.data), hash(img.data), `${w}×${h} pixelgleich`);
    if (w >= 97) assert.ok(png.length < encodePng(img).length, 'kleiner als RGBA mit Filter 0');
  }
  const t = bild(50, 30, { alpha: true });
  const pt = await encodePngLossless(t);
  assert.equal(pt[25], 6, 'Farbtyp RGBA bei Transparenz');
  assert.equal(hash(decodePng(pt).data), hash(t.data));
  await assert.rejects(encodePngLossless({ width: 2, height: 2, data: new Uint8Array(15) }), /ungültige Bilddaten/);
});

test('HA-SP2 M7-a: RGB-PNG wird von der Aufzeichnung angenommen und unverändert zurückgegeben (Prüfkette gültig)', async () => {
  const st = new RecordingStore(mkdtempSync(join(tmpdir(), 'ha-sp-')));
  const { id } = st.create({ trainer: 'Test' });
  const pngs = [];
  for (let i = 0; i < 4; i++) { const p = await encodePngLossless(bild(64, 40, { seed: i + 3 })); pngs.push(p); assert.ok(st.append(id, { t: i * 500, png: p, w: 64, h: 40 }).ok); }
  st.finish(id);
  assert.ok(st.verify(id).ok);
  for (let i = 0; i < 4; i++) assert.deepEqual(new Uint8Array(st.frame(id, i).png), pngs[i]);
  st.closeReaders();
});

test('HA-SP3 M7-g: abgewiesener Import hinterlässt keine Nebendateien; verwaiste -wal/-shm werden beim Start entfernt', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ha-sp-'));
  const st = new RecordingStore(dir);
  const { id } = st.create({ trainer: 'Test' });
  assert.ok(st.append(id, { t: 0, png: encodePng(bild(8, 8)), w: 8, h: 8 }).ok);
  st.finish(id);
  // Importpfad: Datei kopieren, lesen (legt -wal/-shm an), abweisen ⇒ remove entfernt alle drei Dateien
  const fremd = '0123abcd-0000-4000-8000-000000000001';
  writeFileSync(st.path(fremd), 'keine Aufzeichnung');
  assert.throws(() => st.info(fremd));
  st.remove(fremd);
  assert.deepEqual(readdirSync(dir).filter((f) => f.startsWith(fremd)), []);
  // Reste älterer Stände: Nebendateien ohne Hauptdatei
  const alt = '0123abcd-0000-4000-8000-000000000002';
  writeFileSync(`${st.path(alt)}-wal`, ''); writeFileSync(`${st.path(alt)}-shm`, 'x');
  writeFileSync(join(dir, 'fremde-datei.txt'), 'bleibt');
  assert.equal(st.removeOrphanSidecars(), 2);
  assert.ok(existsSync(st.path(id)) && existsSync(join(dir, 'fremde-datei.txt')), 'Aufzeichnung und fremde Dateien bleiben');
  assert.equal(st.removeOrphanSidecars(), 0);
  st.closeReaders();
});

test('HA-SP4 M7-h: Aufbewahrung – Vorgabe nie; nur vollständig übernommene, ältere, freie Aufzeichnungen werden vorgeschlagen', async () => {
  const { loeschKandidaten, normalizeTage, AUFBEWAHRUNG_STANDARD } = await import('../../src/archive/retention.js');
  const T = Date.UTC(2026, 11, 7), tag = 86400000, iso = (d) => new Date(T - d * tag).toISOString();
  const f = (id, status = 'abgeschlossen', extra = {}) => ({ id, chain: `k-${id}`, status, fileBytes: 1000, trainer: 'PokerTrainer 2.1', ...extra });
  const dateien = [f('alt'), f('neu'), f('gesperrt'), f('teilgesperrt'), f('kal'), f('fehl'), f('unterbrochen'), f('offen', 'abgeschlossen', { open: true }), f('kaputt', 'läuft'), f('wart'), f('ohne-archiv'), f('wh', 'wiederhergestellt'), f('ohne')];
  const archiv = [
    { chain: 'k-alt', status: 'übernommen', ergebnis: 'ausgewertet', uebernommen: iso(40) }, { chain: 'k-neu', status: 'übernommen', ergebnis: 'ausgewertet', uebernommen: iso(5) },
    { chain: 'k-gesperrt', status: 'Quelle nicht freigegeben', uebernommen: null }, { chain: 'k-teilgesperrt', status: 'übernommen', ergebnis: 'ausgewertet', uebernommen: iso(40), gesperrt: 1 },
    { chain: 'k-kal', status: 'übernommen', ergebnis: 'kalibrierung-erforderlich', uebernommen: iso(40) }, // so im Archiv (Gegenprüfung K2) { chain: 'k-fehl', status: 'Auswertung fehlgeschlagen', uebernommen: null },
    { chain: 'k-unterbrochen', status: 'unterbrochen', uebernommen: null }, { chain: 'k-offen', status: 'übernommen', ergebnis: 'ausgewertet', uebernommen: iso(40) },
    { chain: 'k-kaputt', status: 'übernommen', ergebnis: 'ausgewertet', uebernommen: iso(40) }, { chain: 'k-wart', status: 'übernommen', ergebnis: 'ausgewertet', uebernommen: iso(40) },
    { chain: 'k-wh', status: 'übernommen', ergebnis: 'ausgewertet', uebernommen: iso(30) }, { chain: 'k-ohne', status: 'übernommen', ergebnis: 'ohne-handuebernahme', uebernommen: iso(40) },
  ];
  assert.equal(AUFBEWAHRUNG_STANDARD, null);
  assert.deepEqual(loeschKandidaten(dateien, archiv, { tage: null, jetzt: T }), [], 'Vorgabe: nichts vorschlagen');
  const k = loeschKandidaten(dateien, archiv, { tage: 30, jetzt: T, belegt: new Set(['wart']) });
  assert.deepEqual(k.map((x) => x.id), ['alt', 'wh']);
  assert.deepEqual(loeschKandidaten(dateien, archiv, { tage: 31, jetzt: T }).map((x) => x.id).sort(), ['alt', 'wart']);
  for (const bad of [0, -1, 1.5, 'x', 4000]) assert.throws(() => normalizeTage(bad), /ganze Tage/);
  assert.equal(normalizeTage(''), null); assert.equal(normalizeTage('14'), 14);
  // Archiv: Frist dauerhaft gespeichert und protokolliert; gesperrte Kontexte im Stand sichtbar
  const { Archive } = await import('../../src/archive/archive.js');
  const a = await Archive.open(join(mkdtempSync(join(tmpdir(), 'ha-sp-')), 'h.sqlite'));
  assert.equal(a.aufbewahrung(), null);
  assert.equal(await a.setAufbewahrung('30'), 30);
  assert.equal(a.aufbewahrung(), 30);
  await assert.rejects(a.setAufbewahrung(0), /ganze Tage/);
  assert.equal(a.aufbewahrung(), 30);
  assert.ok(a.log(5).some((r) => r.art === 'aufbewahrung'));
  assert.equal(await a.setAufbewahrung(null), null);
  // Gegenprüfung: „Kalibrierung erforderlich“ steht im Archiv als „übernommen“ – der Stand nennt das Ergebnis, die Aufzeichnung wird nie vorgeschlagen
  const b = await a.beginAnalysis({ id: 'kal', chain: 'c'.repeat(64) }, 't');
  await a.ingestAnalysis({ recording: 'kal', chain: 'c'.repeat(64), frames: 3, unmatchedFrames: 3, status: 'kalibrierung-erforderlich', contexts: [] }, b.nr);
  const stand = a.aufbewahrungsStand().find((x) => x.id === 'kal');
  assert.deepEqual([stand.status, stand.ergebnis], ['übernommen', 'kalibrierung-erforderlich']);
  assert.equal(a.recordings().find((x) => x.id === 'kal').ergebnis_status, 'kalibrierung-erforderlich');
  a.db.prepare('UPDATE ha_aufnahmen SET uebernommen = ? WHERE id = ?').run(iso(400), 'kal');
  assert.deepEqual(loeschKandidaten([{ id: 'kal', chain: 'c'.repeat(64), status: 'abgeschlossen', fileBytes: 5 }], a.aufbewahrungsStand(), { tage: 1, jetzt: T }), []);
  await a.dateiGeloescht({ datei: 'x', kette: 'k', bytes: 1, grund: 'Test' });
  assert.ok(a.log(5).some((r) => r.art === 'aufzeichnung-datei-geloescht'));
  await a.close();
});

test('HA-SP5 Speicher NEU-1: wirksame Grenze ist die erste erreichte (2 Bilder/s ⇒ Bildzahl nach ≈ 2 h 46 min); Grenzen an einer Stelle', async () => {
  const { AUFNAHME_GRENZEN, restSekunden } = await import('../../src/capture/grenzen.js');
  const { REC_LIMITS } = await import('../../src/capture/rec-store.js');
  const { LIMITS } = await import('../../src/pipeline/analyze.js');
  assert.deepEqual([REC_LIMITS.frames, REC_LIMITS.durationMs, REC_LIMITS.fileBytes], [AUFNAHME_GRENZEN.frames, AUFNAHME_GRENZEN.durationMs, AUFNAHME_GRENZEN.fileBytes]);
  assert.equal(LIMITS.maxFrames, AUFNAHME_GRENZEN.frames, 'Auswertung nimmt jede vollständige Aufzeichnung an');
  assert.equal(restSekunden({ frames: 0, seconds: 0, bytes: 0, fps: 2 }), 10000);
  assert.equal(restSekunden({ frames: 0, seconds: 0, bytes: 0, fps: 1 }), 14400, 'bei 1 Bild/s begrenzt die Dauer');
  // gemessene Rate ≈ 7,26 GiB/h (PokerTH in 0.1.x) ⇒ Dateigrenze nach ≈ 1,65 h
  const rate = 7.256 * 1024 ** 3 / 3600;
  const r = restSekunden({ frames: 120, seconds: 60, bytes: rate * 60, fps: 2 });
  assert.ok(Math.abs(r - (12 / 7.256 * 3600 - 60)) < 2, `${r}`);
});
