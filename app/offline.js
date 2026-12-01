// Betriebsart A – Offline-Analyse (Modul 06 + 11). Lädt bewusst weder Coach noch Strategie-Engine (Trennung der Betriebsarten).
import { VERSION } from '../src/core/version.js';
import { loadModeConfig, assertOfflineAnalysis, MODE_A, MODES_FORMAT } from '../src/modes/modes.js';
import { ScreenRecorder, HEARTBEAT_KEY } from '../src/capture/recorder.js';
import { newRecording, addFrame, finishRecording, verifyRecording } from '../src/vision/recording.js';
import { newLayout, validateLayout, exportLayout, layoutStatus } from '../src/vision/layout.js';
import { recognizeFrame } from '../src/vision/recognize.js';
import { createWizard } from './calibrate-ui.js';
import { reconstruct } from '../src/vision/reconstruct.js';
import { memoryCandidates } from '../src/vision/to-memory.js';
import { prepLog, OCR_PARAMS, readLogLines } from '../src/vision/ocr-log.js';
import { handsFromTextlog } from '../src/vision/textlog-run.js';
import { handsToJsonl } from '../src/data/jsonl.js';
// 0.6.0 (AP3): Protokollgrammatiken kommen von Adaptern; fehlt einer, ist seine Grammatik nicht wählbar
import { loadTextlogGrammars } from '../src/data/adapters/registry.js';
const grammarsReady = loadTextlogGrammars().then((gs) => {
  const sel = document.getElementById('calLogGrammar');
  if (sel) for (const g of gs) { const o = document.createElement('option'); o.value = g.id; o.textContent = g.label; sel.append(o); }
  return gs;
}).catch(() => []);

const $ = (id) => document.getElementById(id);
const MODES_KEY = 'pai-modes', LAYOUT_KEY = 'pai-layout-aktuell';
const S = { rec: null, verified: false, layout: null, recorder: null, pending: null, frameCache: new Map(), result: null };
$('ver').textContent = VERSION;

// ---------------------------------------------------------------- Betriebsart
// 0.6.0 (AP2): In der Desktop-Anwendung verwaltet der Hauptprozess die Betriebsart verbindlich (paiDesktop.modes); die Seite zeigt nur
// dessen Zustand. Im Browser (Test-/Entwicklungsbetrieb) wie bisher über localStorage. Fehler ⇒ keine Betriebsart.
const DESK = globalThis.paiDesktop && globalThis.paiDesktop.modes ? globalThis.paiDesktop : null;
// 0.6.0 (AP5): Desktop – Aufzeichnungen als SQLite-Datei im Nutzerdatenordner (Hauptprozess), Bild für Bild geschrieben und gelesen
const RECF = DESK && DESK.rec ? DESK.rec : null;
const LEGACY_MAX_BYTES = 400 * 1048576; // Altformat (JSON mit Base64-Bildern): darüber nicht sicher lesbar (Textgrenze)
async function recCall(op, a) { const r = await RECF.call(op, a); if (!r || !r.ok) throw new Error((r && r.reason) || 'Aufzeichnungsdatei: Fehler'); return r; }
function sqliteSink() {
  let id = null;
  return {
    open: async (meta) => { id = (await recCall('create', meta)).id; },
    append: (t, png, w, h) => RECF.call('append', { id, t, png, w, h }),
    finish: async () => ({ kind: 'sqlite', id, info: (await recCall('finish', { id })).info }),
    // Befund W-1: Aufnahme kam nicht zustande (keine Freigabe) – die leere Datei nicht in der Liste zurücklassen
    discard: async () => { if (!id) return; await recCall('finish', { id }); await recCall('remove', { id }); },
  };
}
async function useSqliteRecording(id) {
  const v = await recCall('verify', { id }), info = (await recCall('info', { id })).info, times = (await recCall('times', { id })).times;
  const closed = ['abgeschlossen', 'wiederhergestellt'].includes(info.status);
  S.rec = { kind: 'sqlite', id, trainer: info.trainer, created: info.created, frames: times.map((t) => ({ t })), status: v.ok && closed ? 'abgeschlossen' : info.status, checksum: v.chain, recovered: info.status === 'wiederhergestellt', bytes: info.bytes };
  S.verified = v.ok && closed; S.frameCache.clear(); S.result = null; S.pending = S.rec;
  $('recInfo').textContent = S.verified ? `Aufzeichnung „${info.trainer}“: ${times.length} Bilder, ${Math.round(info.bytes / 1048576)} MB, ${info.status}, Prüfkette bestätigt (${v.chain.slice(0, 12)}…). Gespeichert im Nutzerdatenordner (aufzeichnungen).` : `Aufzeichnung nicht auswertbar: ${v.reason || info.status}`;
  $('bRecSave').disabled = false; $('bRecDiscard').disabled = false;
  frameUi(); listRecordings();
}
async function listRecordings() {
  if (!RECF) return;
  const el = $('recList'); el.textContent = '';
  const r = await RECF.call('list').catch(() => null);
  if (!r || !r.ok || !r.list.length) return;
  const h = document.createElement('p'); h.textContent = 'Gespeicherte Aufzeichnungen:'; el.append(h);
  for (const x of r.list.slice(-20)) {
    const row = document.createElement('div');
    const lbl = document.createElement('span');
    lbl.textContent = `${x.created ? x.created.slice(0, 16).replace('T', ' ') : '?'} · ${x.trainer || '?'} · ${x.frames ?? '?'} Bilder · ${x.status}${x.status === 'läuft' && !x.open ? ' (unvollständig – nach Abbruch)' : ''} `;
    row.append(lbl);
    const btn = (txt, fn) => { const b = document.createElement('button'); b.textContent = txt; b.onclick = fn; row.append(b, ' '); };
    if (x.status === 'läuft' && !x.open) btn('wiederherstellen', async () => { const rr = await RECF.call('recover', { id: x.id }); $('recInfo').textContent = rr.ok ? `Wiederhergestellt: ${rr.frames} vollständige Bilder.` : `Wiederherstellung fehlgeschlagen: ${rr.reason}`; listRecordings(); });
    if (['abgeschlossen', 'wiederhergestellt'].includes(x.status)) btn('laden', () => useSqliteRecording(x.id).catch((e) => { $('recInfo').textContent = e.message; }));
    if (!x.open) btn('löschen', async () => { if (!confirm('Aufzeichnung endgültig löschen?')) return; const rr = await RECF.call('remove', { id: x.id }); if (!rr.ok) { $('recInfo').textContent = `Löschen fehlgeschlagen: ${rr.reason}`; return; } if (S.rec && S.rec.id === x.id) { S.rec = null; S.verified = false; frameUi(); } listRecordings(); });
    el.append(row);
  }
}
listRecordings();
let deskStatus = { active: null, recording: 'keine' };
const modes = () => (DESK ? loadModeConfig({ format: MODES_FORMAT, active: deskStatus.active === 'A' ? MODE_A : deskStatus.active === 'B' ? 'echtzeit-eigener-trainer' : null })
  : (() => { try { return loadModeConfig(localStorage.getItem(MODES_KEY)); } catch { return loadModeConfig(null); } })());
if (DESK) { DESK.modes.onStatus((st) => { deskStatus = st || deskStatus; showMode(); }); DESK.modes.get().then((r) => { if (r && r.status) deskStatus = r.status; showMode(); }).catch(() => {}); }
function showMode() {
  const m = modes();
  $('modeStatus').textContent = m.active === MODE_A ? 'Betriebsart A aktiv (Offline-Analyse)' : m.active ? `Betriebsart ${m.active} aktiv – Auswertung gesperrt` : 'Keine Betriebsart aktiv – Auswertung gesperrt';
  $('bModeA').setAttribute('aria-pressed', String(m.active === MODE_A));
  $('bModeA').textContent = m.active === MODE_A ? 'Betriebsart A: an' : 'Betriebsart A einschalten';
}
$('bModeA').onclick = async () => {
  if (DESK) {
    const r = await DESK.modes.set(modes().active === MODE_A ? null : 'A').catch((e) => ({ ok: false, reason: e.message }));
    if (r && r.status) deskStatus = r.status;
    if (r && !r.ok) $('modeStatus').textContent = `Betriebsart nicht geändert: ${r.reason}`;
    else showMode();
    return;
  }
  try { if (modes().active === MODE_A) localStorage.removeItem(MODES_KEY); else localStorage.setItem(MODES_KEY, JSON.stringify({ format: MODES_FORMAT, active: MODE_A })); } catch { /* ohne Speicher keine Betriebsart */ }
  showMode();
};
showMode();

// ---------------------------------------------------------------- Aufnahme
const parseRegion = (txt) => {
  if (!txt.trim()) return null;
  const v = txt.split(/[,;\s]+/).map(Number);
  if (v.length !== 4 || v.some((x) => !(x >= 0 && x <= 100)) || v[2] <= 0 || v[3] <= 0 || v[0] + v[2] > 100 || v[1] + v[3] > 100) throw new Error('Ausschnitt: vier Prozentwerte x,y,b,h');
  return { x: v[0] / 100, y: v[1] / 100, w: v[2] / 100, h: v[3] / 100 };
};
function recUi(st) {
  const on = st.state !== 'inaktiv';
  const ind = $('recIndicator');
  ind.hidden = !on;
  ind.textContent = on ? `● Aufnahme ${st.state === 'pausiert' ? 'pausiert' : 'läuft'} – ${st.frames} Bilder, ${st.seconds} s, ${st.megabytes || 0} MB${st.skipped ? `, ${st.skipped} Bilder übersprungen (Schreiben zu langsam)` : ''}. Keine Auswertung und keine Empfehlungen während der Aufnahme.` : '';
  if (!on && st.result) finishRecordingUi(st.result); // durch eine Grenze beendet: Ergebnis wie beim Beenden übernehmen
  $('bRecStart').disabled = on; $('bRecStop').disabled = !on;
  $('bRecPause').disabled = st.state !== 'läuft'; $('bRecResume').disabled = st.state !== 'pausiert';
  $('bAnalyze').disabled = on;
  for (const id of ['fRec', 'fImgs', 'fVideo']) $(id).disabled = on;
  if (!on && st.reason) $('recInfo').textContent = `Aufnahme beendet (${st.reason}).`;
}
$('bRecStart').onclick = async () => {
  try {
    const trainer = $('recTrainer').value.trim();
    if (!trainer) throw new Error('Bitte den Trainer bzw. die Quelle angeben');
    if (modes().active !== MODE_A) throw new Error('Aufnahme nur in Betriebsart A');
    // Desktop: Aufnahme beim Hauptprozess anmelden (sperrt Betriebsart B; nur dann erteilt er die Bildschirmfreigabe)
    const hooks = DESK ? { beat: () => DESK.recording.beat().catch(() => {}), stop: () => DESK.recording.stop().catch(() => {}) } : {};
    if (DESK) { const r = await DESK.recording.start(); if (!r || !r.ok) throw new Error((r && r.reason) || 'vom Hauptprozess abgelehnt'); }
    S.recorder = new ScreenRecorder({ fps: Number($('recFps').value), region: parseRegion($('recRegion').value), onState: recUi, hooks, sink: RECF ? sqliteSink() : null });
    try { await S.recorder.start(trainer); } catch (e) { if (DESK) await DESK.recording.stop().catch(() => {}); throw e; }
  } catch (e) { $('recInfo').textContent = `Aufnahme nicht gestartet: ${e.message}`; S.recorder = null; }
};
$('bRecPause').onclick = () => S.recorder && S.recorder.pause();
$('bRecResume').onclick = () => S.recorder && S.recorder.resume();
async function finishRecordingUi(rec) {
  if (!rec || S.finished === rec) return;
  S.finished = rec;
  if (rec.kind === 'sqlite') { await useSqliteRecording(rec.id); return; }
  S.pending = rec; $('bRecSave').disabled = false; $('bRecDiscard').disabled = false; await useRecording(rec);
}
$('bRecStop').onclick = async () => {
  try { await finishRecordingUi(S.recorder && await S.recorder.stop('vom Nutzer beendet')); }
  catch (e) { $('recInfo').textContent = `Beenden fehlgeschlagen: ${e.message} – die Aufzeichnung bleibt als unvollständig erhalten und lässt sich wiederherstellen.`; listRecordings(); }
};
$('bRecSave').onclick = () => {
  if (!S.pending) return;
  if (S.pending.kind === 'sqlite') { $('recInfo').textContent = 'Die Aufzeichnung liegt bereits als Datei im Nutzerdatenordner (aufzeichnungen) und bleibt erhalten.'; return; }
  download(`aufzeichnung-${S.pending.started.slice(0, 19).replace(/[:T]/g, '-')}.json`, S.pending);
};
$('bRecDiscard').onclick = () => { if (S.pending && S.pending.kind === 'sqlite' && confirm('Aufzeichnung endgültig löschen?')) RECF.call('remove', { id: S.pending.id }).then((r) => { if (!r.ok) $('recInfo').textContent = `Löschen fehlgeschlagen: ${r.reason}`; listRecordings(); }); S.pending = null; S.rec = null; S.verified = false; S.frameCache.clear(); $('bRecSave').disabled = true; $('bRecDiscard').disabled = true; $('recInfo').textContent = 'Aufzeichnung verworfen.'; frameUi(); };
window.addEventListener('beforeunload', () => { try { localStorage.removeItem(HEARTBEAT_KEY); } catch { /* egal */ } });

function download(name, obj) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(obj)], { type: 'application/json' }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// ---------------------------------------------------------------- Laden und Importieren
async function useRecording(rec) {
  const v = await verifyRecording(JSON.parse(JSON.stringify(rec)));
  S.rec = v.ok ? v.recording : null; S.verified = v.ok; S.frameCache.clear(); S.result = null;
  $('recInfo').textContent = v.ok ? `Aufzeichnung „${S.rec.trainer}“: ${S.rec.frames.length} Bilder, abgeschlossen, Prüfsumme bestätigt (${S.rec.checksum.slice(0, 12)}…).` : `Aufzeichnung abgelehnt: ${v.error}`;
  frameUi();
}
$('fRec').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; if (f.size > LEGACY_MAX_BYTES) { $('recInfo').textContent = `Aufzeichnung im Altformat zu groß (${Math.round(f.size / 1048576)} MB; höchstens ${LEGACY_MAX_BYTES / 1048576} MB) – bitte als Bilddateien importieren`; return; } try { await useRecording(JSON.parse(await f.text())); } catch (err) { $('recInfo').textContent = `Datei nicht lesbar: ${err.message}`; } };
const toDataUrl = (src, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(src, 0, 0); return c.toDataURL('image/png'); };
// 0.6.0 (AP5/R1): Bild- und Videoimport ohne Sammeln im Arbeitsspeicher (Desktop: Bild für Bild in eine Aufzeichnungsdatei; Browser-
// Testbetrieb: höchstens 300 MB) – jede Grenze wird gemeldet
const toPng = (src, w, h) => new Promise((res, rej) => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(src, 0, 0); c.toBlob((b) => (b ? b.arrayBuffer().then((x) => res(new Uint8Array(x)), rej) : rej(new Error('PNG nicht erzeugt'))), 'image/png'); });
async function importFrames(meta, frames) {
  if (modes().active !== MODE_A) throw new Error('Import nur in Betriebsart A');
  if (RECF) {
    const sink = sqliteSink(); await sink.open(meta);
    let n = 0, skipped = 0;
    for await (const { t, src, w, h } of frames) {
      const r = await sink.append(t, await toPng(src, w, h), w, h);
      if (!r.ok) { if (r.stop) { $('recInfo').textContent = `Import beendet: ${r.reason}`; break; } skipped++; continue; }
      if (++n % 20 === 0) $('recInfo').textContent = `Import: ${n} Bilder, ${Math.round(r.bytes / 1048576)} MB`;
    }
    const done = await sink.finish(); await useSqliteRecording(done.id); if (skipped) $('recInfo').textContent += ` · ${skipped} Bilder nicht übernommen (kein PNG/ungültig)`; return;
  }
  const rec = newRecording(meta); let bytes = 0;
  for await (const { t, src, w, h } of frames) { const u = toDataUrl(src, w, h); bytes += u.length; if (bytes > 300 * 1048576) { $('recInfo').textContent = 'Import beendet: Speichergrenze im Browser-Testbetrieb (300 MB)'; break; } addFrame(rec, t, u); }
  await useRecording(await finishRecording(rec));
}
$('fImgs').onchange = async (e) => {
  const files = [...e.target.files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })); // Zahlen numerisch (L-89: „1000.png“ nach „999.png“)
  async function* gen() { let t = 0; for (const f of files) { const bmp = await createImageBitmap(f); yield { t: t += 500, src: bmp, w: bmp.width, h: bmp.height }; } }
  try { await importFrames({ trainer: $('recTrainer').value.trim() || 'Bildimport', source: 'bilddateien' }, gen()); } catch (err) { $('recInfo').textContent = `Import fehlgeschlagen: ${err.message}`; }
};
$('fVideo').onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(f);
  await new Promise((r, j) => { v.onloadedmetadata = r; v.onerror = () => j(new Error('Video nicht lesbar')); });
  async function* gen() {
    for (let s = 0, n = 0; s < v.duration && n < 3600; s += 0.5, n++) {
      v.currentTime = s; await new Promise((r) => { v.onseeked = r; });
      $('recInfo').textContent = `Video wird eingelesen: ${n + 1} Bilder`;
      yield { t: Math.round(s * 1000) + 1, src: v, w: v.videoWidth, h: v.videoHeight };
    }
  }
  try { await importFrames({ trainer: $('recTrainer').value.trim() || 'Videoimport', source: 'video' }, gen()); }
  catch (err) { $('recInfo').textContent = `Import fehlgeschlagen: ${err.message}`; }
  finally { URL.revokeObjectURL(v.src); }
};

async function frameImage(i) {
  if (S.frameCache.has(i)) return S.frameCache.get(i);
  let img;
  if (S.rec.kind === 'sqlite') { const r = await recCall('frame', { id: S.rec.id, seq: i }); img = await createImageBitmap(new Blob([r.frame.png], { type: 'image/png' })); img.naturalWidth = img.width; img.naturalHeight = img.height; }
  else { img = new Image(); img.src = S.rec.frames[i].image; await img.decode(); }
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, c.width, c.height);
  if (S.frameCache.size > 40) S.frameCache.delete(S.frameCache.keys().next().value);
  S.frameCache.set(i, data);
  return data;
}

// ---------------------------------------------------------------- Layout und Kalibrierung (Assistent, Expertenansicht)
const editable = (L) => ({ board: L.regions.board, hero: L.regions.hero, pot: L.regions.pot, seats: L.regions.seats, card: { rank: L.card.rank, suit: L.card.suit }, checks: L.pendingChecks || L.checks.map((c) => c.rect) });
const wizard = createWizard({
  $,
  getLayout: () => S.layout,
  setLayout: (L) => setLayout(L),
  hasFrames: () => !!(S.rec && S.rec.frames.length),
  frameImage: (i) => frameImage(i),
  frameIndex: () => +$('frameIdx').value,
  frameCount: () => (S.rec ? S.rec.frames.length : 0),
  setFrame: (i) => { $('frameIdx').value = String(i); frameUi(); $('preview').focus(); },
  redraw: () => frameUi(),
});
function saveLayout(L) {
  try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(exportLayout(L))); return true; } catch { return false; }
}
function setLayout(L) {
  S.layout = L;
  saveLayout(L);
  if (document.activeElement !== $('lRegions')) $('lRegions').value = JSON.stringify(editable(L), null, 1);
  const st = layoutStatus(L);
  $('layoutInfo').textContent = `Profil ${L.id} (${L.trainer}): ${st.calibrated ? 'vollständig kalibriert' : `nicht vollständig kalibriert – es fehlen: ${st.missing.slice(0, 20).join(', ')}${st.missing.length > 20 ? ' …' : ''}`}. Nicht kalibrierte Layouts gelten als nicht unterstützt.`;
  frameUi();
}
try { const raw = localStorage.getItem(LAYOUT_KEY); if (raw) setLayout(validateLayout(JSON.parse(raw))); } catch { /* beschädigtes Profil wird ignoriert */ }
$('bLNew').onclick = () => { try { setLayout(newLayout({ id: $('lId').value.trim(), trainer: $('lTrainer').value.trim(), seats: Number($('lSeats').value) || 0 })); } catch (e) { $('layoutInfo').textContent = e.message; } };
$('fLayout').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { setLayout(validateLayout(JSON.parse(await f.text()))); } catch (err) { $('layoutInfo').textContent = `Profil abgelehnt: ${err.message}`; } };
$('bLSave').onclick = () => { if (S.layout) $('layoutInfo').textContent = saveLayout(S.layout) ? `Profil ${S.layout.id} im Browser gespeichert.` : 'Speichern im Browser nicht möglich – bitte exportieren.'; };
$('bLExport').onclick = () => S.layout && download(`layout-${S.layout.id}.json`, exportLayout(S.layout));
$('bLApply').onclick = () => {
  if (!S.layout) return;
  try {
    const e = JSON.parse($('lRegions').value);
    const x = exportLayout(S.layout);
    x.regions = { board: e.board || [], hero: e.hero || [], pot: e.pot || null, seats: e.seats || [] };
    x.card = { ...x.card, rank: e.card && e.card.rank, suit: e.card && e.card.suit };
    const oldChecks = new Map(S.layout.checks.map((c) => [JSON.stringify(c.rect), c]));
    x.checks = (e.checks || []).filter((r) => oldChecks.has(JSON.stringify(r))).map((r) => oldChecks.get(JSON.stringify(r)));
    const L = validateLayout(x); L.pendingChecks = e.checks || []; if (S.layout.suitRed) L.suitRed = S.layout.suitRed;
    $('lRegions').blur();
    setLayout(L);
  } catch (err) { $('layoutInfo').textContent = `Bereiche abgelehnt: ${err.message}`; }
};

let frameToken = 0;
async function frameUi() {
  const n = S.rec ? S.rec.frames.length : 0;
  $('frameIdx').max = String(Math.max(0, n - 1));
  if (+$('frameIdx').value > n - 1) $('frameIdx').value = '0';
  if (!n) { $('frameLbl').textContent = ''; $('frameResult').textContent = ''; wizard.showFrame(null, null); return; }
  const i = +$('frameIdx').value, token = ++frameToken;
  $('frameLbl').textContent = `Bild ${i + 1} von ${n}`;
  const img = await frameImage(i);
  if (token !== frameToken) return; // inzwischen anderes Bild gewählt
  let res = null;
  if (S.layout && layoutStatus(S.layout).calibrated) {
    res = recognizeFrame(img, S.layout);
    const c = (x) => (x.state === 'erkannt' ? x.card : x.state === 'leer' ? '–' : '?');
    const v = (x) => (x ? x.value ?? x.name ?? x.state : '–');
    $('frameResult').textContent = res.layout !== 'passend' ? 'Layout passt nicht zu diesem Bild' : `Eigene Karten: ${res.hero.map(c).join(' ')} · Board: ${res.board.map(c).join(' ')} · Pot: ${res.pot ? (res.pot.value ?? res.pot.state) : '–'} · Stacks: ${res.stacks.map(v).join(', ')}${res.names.some(Boolean) ? ` · Namen: ${res.names.map(v).join(', ')}` : ''}`;
  } else $('frameResult').textContent = '';
  wizard.showFrame(img, wizard.step === 'control' ? res : null);
}
$('frameIdx').oninput = () => frameUi();

// ---------------------------------------------------------------- Auswertung
$('bAnaStop').onclick = () => { S.abort = true; $('anaInfo').textContent = 'Auswertung wird abgebrochen …'; };
$('bAnalyze').onclick = async () => {
  S.abort = false; $('bAnaStop').disabled = false; $('bAnalyze').disabled = true;
  try {
    if (S.recorder && S.recorder.state !== 'inaktiv') throw new Error('Während einer Aufnahme ist keine Auswertung möglich');
    assertOfflineAnalysis({ config: modes(), recording: S.rec, verified: S.verified });
    if (!S.layout || !layoutStatus(S.layout).calibrated) throw new Error('Layoutprofil nicht vollständig kalibriert');
    const frames = [];
    for (let i = 0; i < S.rec.frames.length; i++) {
      if (S.abort) throw new Error('Auswertung vom Nutzer abgebrochen');
      frames.push({ t: S.rec.frames[i].t, res: recognizeFrame(await frameImage(i), S.layout) });
      if (i % 10 === 0) { $('anaInfo').textContent = `Bild ${i + 1} von ${S.rec.frames.length} …`; await new Promise((r) => setTimeout(r)); }
    }
    // 0.5.1: sichtbares Textprotokoll (falls im Profil eingerahmt): OCR offline (tesseract.js im Paket) in jedem Bild – mehr Lesarten je
    // Zeile (R7: jedes 2. Bild verlor Straßenzeilen)
    let textlog = null;
    if (S.layout.regions.log && S.layout.logGrammar) {
      const gs = await grammarsReady;
      if (!gs.some((g) => g.id === S.layout.logGrammar)) throw new Error(`Protokollgrammatik „${S.layout.logGrammar}“ nicht verfügbar (Adapter fehlt) – Profil ohne Textprotokoll auswerten oder Adapter installieren`);
      const reader = await logReader();
      try {
        for (let i = 0; i < frames.length; i++) {
          if (S.abort) throw new Error('Auswertung vom Nutzer abgebrochen');
          if (frames[i].res.layout !== 'passend') continue;
          frames[i].lines = await reader.read(await frameImage(i), S.layout.regions.log);
          if (i % 20 === 0) { $('anaInfo').textContent = `Textprotokoll: Bild ${i + 1} von ${frames.length} …`; await new Promise((r) => setTimeout(r)); }
        }
      } finally { await reader.close(); }
      textlog = handsFromTextlog(frames, { trainer: S.rec.trainer, recording: S.rec.checksum, grammar: S.layout.logGrammar, heroSeat: S.layout.heroSeat ?? null, recordingStart: Date.parse(S.rec.created || S.rec.started || '') || 0 });
    }
    const out = reconstruct(frames, { heroSeat: S.layout.heroSeat });
    S.result = { format: 'pai.visuell-haende/1', method: 'model', created: new Date().toISOString(), trainer: S.rec.trainer, layout: S.layout.id, recording: S.rec.checksum, software: VERSION, ...out };
    const cnt = (s) => out.hands.filter((h) => h.status === s).length;
    $('anaInfo').textContent = `${out.frames} Bilder, Layout unpassend: ${out.unmatchedFrames}, unsicher: ${out.uncertainFrames}. Hände: ${out.hands.length} (vollständig ${cnt('vollständig')}, unvollständig ${cnt('unvollständig')}, unsicher ${cnt('unsicher')}).`;
    const t = $('anaTable'); t.innerHTML = '';
    const tr = (cells, tag = 'td') => { const r = document.createElement('tr'); for (const c of cells) { const e = document.createElement(tag); e.textContent = c; r.append(e); } t.append(r); };
    // Tatsachen (sichtbar) und Ableitungen getrennt; Aktionen nur aus sichtbaren Beschriftungen
    tr(['Nr.', 'Status (Karten)', 'Eigene Karten', 'Board', 'Pot (letzter)', 'Sichtbare Aktionen', 'Abgeleitete Einsätze (ohne Aktionstyp)', 'Für Statistik vollständig', 'Hinweise'], 'th');
    out.hands.forEach((h, i) => tr([i + 1, h.status, h.hero || '–', h.board.join(' ') || '–', h.potPath.at(-1)?.pot ?? '–',
      h.actions.map((a) => `S${a.seat + 1}:${a.type}`).join(' ') || '–', h.contributions.length,
      Object.entries(h.completeness || {}).filter(([, v]) => v).map(([k]) => ({ cards: 'Karten', stacks: 'Stacks', actions: 'Aktionen' })[k]).join(', ') || '–', h.issues.join('; ') || '–']));
    S.memory = memoryCandidates(S.result, { trainer: S.rec.trainer });
    // Mit Textprotokoll: nur dessen Hände übernehmen (die Bildrekonstruktion derselben Hände würde sonst doppelt zählen)
    if (textlog) S.memory = { accepted: textlog.accepted, rejected: textlog.rejected.map((r) => ({ index: r.hand, reasons: r.reasons })), ns: S.memory.ns, textlog: { lines: textlog.lines, gaps: textlog.gaps, hands: textlog.handsInLog } };
    $('memInfo').textContent = (S.memory.textlog ? `Textprotokoll: ${S.memory.textlog.hands} Hände, ${S.memory.textlog.lines} Zeilen, ${S.memory.textlog.gaps} Lücken. ` : '') + `Gegnergedächtnis: ${S.memory.accepted.length} Hände vollständig und regelkonform (Namensraum ${S.memory.ns}); ${S.memory.rejected.length} nicht übernehmbar` +
      (S.memory.rejected.length ? ` – häufigster Grund: ${mostCommon(S.memory.rejected.flatMap((r) => r.reasons))}` : '') + '.';
    $('bExportMemory').disabled = !S.memory.accepted.length;
    $('bExportHands').disabled = false;
  } catch (e) { $('anaInfo').textContent = `Auswertung nicht möglich: ${e.message}`; }
  finally { $('bAnaStop').disabled = true; $('bAnalyze').disabled = !!(S.recorder && S.recorder.state !== 'inaktiv'); }
};
// OCR des Protokollbereichs: tesseract.js aus dem Paket (vendor/tesseract), sonst aus node_modules (Browser-Entwicklung); nie aus dem Netz
async function logReader() {
  const bases = ['../vendor/tesseract/', '../node_modules/'];
  let base = null;
  for (const b of bases) { try { const r = await fetch(`${b === '../vendor/tesseract/' ? b : `${b}tesseract.js/dist/`}tesseract.min.js`, { method: 'HEAD' }); if (r.ok) { base = b; break; } } catch { /* nächster Ort */ } }
  if (!base) throw new Error('Texterkennung (tesseract.js) nicht im Paket gefunden');
  const vendor = base === '../vendor/tesseract/';
  const P = vendor ? { lib: `${base}tesseract.min.js`, worker: `${base}worker.min.js`, core: `${base}core`, lang: `${base}lang` }
    : { lib: `${base}tesseract.js/dist/tesseract.min.js`, worker: `${base}tesseract.js/dist/worker.min.js`, core: `${base}tesseract.js-core`, lang: `${base}@tesseract.js-data/eng/4.0.0` };
  if (!globalThis.Tesseract) await new Promise((ok, fail) => { const el = document.createElement('script'); el.src = P.lib; el.onload = ok; el.onerror = () => fail(new Error('tesseract.js nicht ladbar')); document.head.append(el); });
  const abs = (u) => new URL(u, location.href).href;
  const worker = await globalThis.Tesseract.createWorker('eng', 1, { workerPath: abs(P.worker), corePath: abs(P.core), langPath: abs(P.lang), workerBlobURL: false, gzip: true, cacheMethod: 'none' });
  await worker.setParameters(OCR_PARAMS);
  const cv = document.createElement('canvas'), ctx = cv.getContext('2d');
  return {
    async read(img, rect) { const p = prepLog(img, rect); cv.width = p.width; cv.height = p.height; ctx.putImageData(new ImageData(p.data, p.width, p.height), 0, 0); return readLogLines(worker, cv); },
    close: () => worker.terminate(),
  };
}
$('bExportHands').onclick = () => S.result && download(`haende-${S.result.recording.slice(0, 12)}.json`, S.result);
const mostCommon = (list) => { const c = new Map(); for (const x of list) c.set(x, (c.get(x) || 0) + 1); return [...c].sort((a, b) => b[1] - a[1])[0]?.[0] || '–'; };
// Übernahme ins Gegnergedächtnis über den vorhandenen, geprüften Import (Datenverwaltung → Import): nur pai.hand/1, regelgeprüft
$('bExportMemory').onclick = () => {
  if (!S.memory || !S.memory.accepted.length) return;
  const blob = new Blob([handsToJsonl(S.memory.accepted, { source: S.memory.ns, method: 'model', via: 'bildauswertung' })], { type: 'application/x-ndjson' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `gedaechtnis-${S.memory.ns}.jsonl`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
