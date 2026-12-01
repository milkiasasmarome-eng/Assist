// PAI – Analyseoberfläche (Modul H/UI). Läuft vollständig im Browser; Daten bleiben in diesem Browserprofil (IndexedDB).
// Der Coach erhält Spielsituationen ausschließlich über die Ereignis-Schnittstelle des PokerTrainers ("pai-events-v1").
import { OpponentMemory } from '../src/memory/memory.js';
import { IndexedDbBackend } from '../src/memory/backends/indexeddb.js';
import { IpcProxyBackend } from '../src/memory/backends/ipc-proxy.js';
import { migrateFromIndexedDb } from '../src/memory/idb-migration.js';
import { MemoryBackend } from '../src/memory/backends/memory.js';
// 0.6.0 (AP3): Traineradapter nur dynamisch über das Adapterverzeichnis; fehlt ein Adapter, sind seine Funktionen „nicht verfügbar“
import { loadAdapter } from '../src/data/adapters/registry.js';
import { CoachSession, CHANNEL, TARGET_MS, situationKey } from '../src/coach/session.js';
import { opponentKeys } from '../src/coach/compute.js';
import { ENGINE_VERSION, MODEL_NOTE } from '../src/strategy/engine.js';
import { VERSION, SCHEMA } from '../src/core/version.js';
import { cardStr } from '../src/core/cards.js';
import { extractHand } from '../src/memory/extract.js';
import { PROFILE_VERSION } from '../src/memory/profile.js';
import { STANDARD, FALLBACK, configFor } from '../src/strategy/config.js';
import { CALIBRATION_DATA } from '../src/strategy/calibration.js';
import { targetedIncremental, TARGETED_CFG, EVIDENCE_LABEL } from '../src/patterns/targeted.js';
import { outcomeSequences, detectChanges, CHANGE_DEFAULTS, DEFAULT_CHANGE_STATS } from '../src/patterns/change.js';
import { importHistory } from '../src/memory/import-history.js';
import { strategyStatus, usedMl, mlLabel, fallbackReason as engineFallbackReason } from '../src/coach/status.js';
import { loadModeConfig, assertLiveRecommendation, MODE_B, MODES_FORMAT, LIVE_SOURCE } from '../src/modes/modes.js';

// Modul 11: Betriebsart B (Echtzeit mit eigenem Trainer) muss ausdrücklich eingeschaltet sein; fehlt oder ist die Einstellung
// beschädigt, werden Ereignisse nicht verarbeitet. Läuft auf der Offline-Seite eine Bildschirmaufzeichnung (Herzschlag in
// localStorage), gibt es keine Echtzeitempfehlungen.
const MODES_KEY = 'pai-modes', REC_KEY = 'pai-aufnahme-aktiv';
// 0.6.0 (AP2): Desktop – verbindliche Betriebsart und Aufnahmezustand vom Hauptprozess (paiDesktop.modes); Trainer-Ereignisse nur
// über paiDesktop.live (dort geprüft). Browser – nur Test-/Entwicklungsbetrieb über localStorage/BroadcastChannel (gleicher Ursprung,
// keine Herkunftsprüfung möglich; so gekennzeichnet). Fehler ⇒ B aus bzw. Aufnahme „unklar“ (S7: geschlossenes Fehlerverhalten).
const DESK = globalThis.paiDesktop && globalThis.paiDesktop.modes && globalThis.paiDesktop.live ? globalThis.paiDesktop : null;
let deskStatus = { active: null, recording: 'keine', liveAllowed: false, drops: {} };
const readModes = () => (DESK ? loadModeConfig({ format: MODES_FORMAT, active: deskStatus.active === 'B' ? MODE_B : deskStatus.active === 'A' ? 'offline-analyse' : null })
  : (() => { try { return loadModeConfig(localStorage.getItem(MODES_KEY)); } catch { return loadModeConfig(null); } })());
const recordingActive = () => (DESK ? deskStatus.recording !== 'keine'
  : (() => { try { const t = Number(localStorage.getItem(REC_KEY)); return Number.isFinite(t) && Date.now() - t < 10000; } catch { return true; } })());

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (x, d = 2) => (x == null || !Number.isFinite(x) ? '–' : x.toFixed(d).replace('.', ','));
const pct = (x, d = 0) => (x == null || !Number.isFinite(x) ? '–' : `${(x * 100).toFixed(d).replace('.', ',')} %`);
const signed = (x, d = 2) => (x == null || !Number.isFinite(x) ? '–' : `${x >= 0 ? '+' : '−'}${num(Math.abs(x), d)}`);
const cardsHtml = (cs) => cs.map((c) => { const s = cardStr(c); return `<span class="s-${s[1]}">${esc(s[0])}${{ c: '♣', d: '♦', h: '♥', s: '♠' }[s[1]]}</span>`; }).join(' ');
const dt = (ts) => (ts ? new Date(ts).toLocaleString('de-DE') : '–');
const day = (iso) => (iso ? new Date(iso).toLocaleDateString('de-DE') : '–');
const onoff = (b) => (b ? 'an' : 'aus');
/** Intervall in Alltagssprache: „wahrscheinlich zwischen a und b“ (95 %). */
const between = (lo, hi, f) => (lo == null || hi == null || !Number.isFinite(lo) || !Number.isFinite(hi) ? '–' : `wahrscheinlich zwischen ${f(Math.min(lo, hi))} und ${f(Math.max(lo, hi))}`);
const ciText = (c, d = 1) => (Array.isArray(c) ? `[${signed(c[0], d)}; ${signed(c[1], d)}]` : '–');
// Namensraum, eigener Schlüssel und Adresse der verbundenen eigenen Trainingsumgebung kommen vom Adapter (main → initAdapters)
let NS = null, SELF_KEY = null, PT_URL = null;
const ADP = { pt: { available: false, reason: 'noch nicht geladen' }, pth: { available: false, reason: 'noch nicht geladen' } };
const NA = (r) => `<span class="muted">nicht verfügbar – ${esc(r.reason || 'Adapter fehlt')}</span>`;
async function initAdapters() {
  [ADP.pt, ADP.pth] = await Promise.all([loadAdapter('pokertrainer'), loadAdapter('pokerth-log')]);
  if (ADP.pt.available) { NS = ADP.pt.descriptor.ns; SELF_KEY = `${NS}/hero`; PT_URL = ADP.pt.descriptor.url || null; }
}
const needAdapter = (r) => { if (!r.available) throw new Error(r.reason || 'Adapter nicht verfügbar'); return r.module; };
const REPO_URL = 'https://github.com/milkiasasmarome-eng/Assist';
/** Für welche Vorhersagearten der Fold-Kalibrator übernommen ist (src/strategy/data/fold-calibration.js): base, adaptive, adaptiveMl. */
const CAL_MODELS = Object.keys((CALIBRATION_DATA && CALIBRATION_DATA.adopted && CALIBRATION_DATA.models) || {});
/** Kalibrierung einer verwendeten Konfiguration in Worten – der Kalibrator wirkt nur für die Vorhersagearten, für die er validiert wurde. */
function calText(cfg) {
  if (!cfg.calibration) return 'Fold-Wahrscheinlichkeiten unkalibriert';
  const noMl = !cfg.mlModel && !CAL_MODELS.some((k) => k === 'base' || k === 'adaptive');
  return noMl ? `Fold-Wahrscheinlichkeiten ohne ML-Modell unkalibriert (Kalibrator ${cfg.calibration} ist nur für ${CAL_MODELS.join(', ') || '–'} übernommen)` : `Fold-Wahrscheinlichkeiten kalibriert (${cfg.calibration}, übernommen für ${CAL_MODELS.join(', ')})`;
}

// ---------------------------------------------------------------- Einstellungen (nur Komfort, pro Browser)
const VIEWS_LIST = ['dashboard', 'coach', 'analyse', 'memory', 'ml', 'versions', 'data', 'system'];
// Standardwerte aus der Strategie-Konfiguration (src/strategy/config.js), nicht hier festgelegt
const DEFAULTS = { expert: false, speech: false, rate: 1.05, mode: STANDARD.mode || 'robust', samples: 1500, useMl: STANDARD.ml !== false, view: 'dashboard' };
function loadSettings() {
  let st;
  try { st = { ...DEFAULTS, ...JSON.parse(localStorage.getItem('pai-settings') || '{}') }; } catch { st = { ...DEFAULTS }; }
  // ungeprüfte Werte aus dem Speicher begrenzen (Prüfrunde 3, N-7)
  if (!['robust', 'base', 'adaptive'].includes(st.mode)) st.mode = DEFAULTS.mode;
  st.samples = Math.min(20000, Math.max(200, Number(st.samples) || 1500));
  st.rate = Math.min(1.5, Math.max(0.7, Number(st.rate) || 1.05));
  if (!VIEWS_LIST.includes(st.view)) st.view = 'dashboard';
  for (const k of ['expert', 'speech', 'useMl']) st[k] = !!st[k];
  return st;
}
function saveSettings() { try { localStorage.setItem('pai-settings', JSON.stringify(S.settings)); } catch { /* ohne Speicher weiter */ } }

const S = { settings: loadSettings(), mem: null, backend: '–', storageError: null, session: null, worker: null, lastEventAt: null, events: 0, replay: null, mlInfo: null, mlStatus: null, engineCfg: null, registry: null, registryPublished: null, mlVerify: null, vergleich: null, lastVerify: null, log: [], playersCache: null, targetCache: new Map(), trendCache: new Map(), changeCache: new Map() };
const DB_NAME = 'pai-memory';
const OVERLAY_KEY = 'pai-ml-register-lokal';

function note(msg) { S.log.unshift(`${new Date().toLocaleTimeString('de-DE')} ${msg}`); S.log.length = Math.min(S.log.length, 50); }

// ---------------------------------------------------------------- Worker-RPC
let rpcId = 0;
const pending = new Map();
function startWorker() {
  try {
    S.worker = new Worker(new URL('./coach-worker.js', import.meta.url), { type: 'module' });
    S.worker.onmessage = (e) => {
      const m = e.data, p = pending.get(m.id);
      if (!p) return;
      if (m.progress != null) { p.onProgress && p.onProgress(m.progress); return; }
      pending.delete(m.id);
      if (m.ok && m.mlStatus) { S.mlInfo = m.ml; S.mlStatus = m.mlStatus; }
      if (m.ok && m.engine) S.engineCfg = m.engine; // Konfiguration der nächsten Entscheidung laut Engine (Prüfbefund B4)
      m.ok ? p.resolve(m) : p.reject(new Error(m.error));
    };
    S.worker.onerror = (e) => note(`Worker-Fehler: ${e.message}`);
  } catch (e) { S.worker = null; note(`Kein Modul-Worker: ${e.message}`); }
}
function call(cmd, payload, onProgress) {
  if (!S.worker) return Promise.reject(new Error('Rechen-Worker nicht verfügbar'));
  const id = ++rpcId;
  return new Promise((resolve, reject) => { pending.set(id, { resolve, reject, onProgress }); S.worker.postMessage({ id, cmd, ...payload }); });
}

// ---------------------------------------------------------------- Strategie und ML-Modell (transparent, aus src/strategy/config.js)
/** Lokales Modellregister nach einer Rückkehr (nur dieser Browser) oder null. */
function loadOverlay() { try { const o = JSON.parse(localStorage.getItem(OVERLAY_KEY) || 'null'); return o && typeof o.files === 'object' ? o : null; } catch { return null; } }
function saveOverlay(o) { try { if (o) localStorage.setItem(OVERLAY_KEY, JSON.stringify(o)); else localStorage.removeItem(OVERLAY_KEY); } catch { /* egal */ } }
/** Zustand des ML-Modells: geladen | fehlt | beschädigt | nicht verfügbar | aus | lädt. */
function mlStateNow() {
  if (!S.settings.useMl) return { state: 'aus', reason: 'in den Einstellungen abgeschaltet' };
  return S.mlStatus && S.mlStatus.state !== 'aus' ? S.mlStatus : { state: 'lädt', reason: null };
}
const ML_STATE_TEXT = { geladen: 'geladen', 'wird vorbereitet': 'geladen, wird vorbereitet (Rückfall ohne ML)', fehlt: 'fehlt', 'beschädigt': 'beschädigt', 'nicht verfügbar': 'nicht verfügbar', aus: 'abgeschaltet', 'lädt': 'wird geladen' };
/** Warum eine Konfiguration ohne ML rechnet (leer, wenn sie ML verwendet) – src/coach/status.js. */
function fallbackReason(cfg, ml = mlStateNow()) { return engineFallbackReason(cfg, ml, S.settings.useMl, STANDARD.mlModel); }
/** Zuletzt tatsächlich verwendete Konfiguration (result.config der jüngsten berechneten Entscheidung). */
function lastConfig() { const h = [...S.session.history].reverse().find((x) => x.result && x.result.config); return h ? h.result.config : null; }
/**
 * Konfiguration, mit der der Coach entscheidet (Prüfbefund B4): nur result.config der letzten Entscheidung und engineConfig()
 * des Workers für die nächste – nie aus dem Ladezustand des ML-Modells abgeleitet. „ML aktiv“ nur, wenn die Engine ML verwendet hat.
 */
function activeConfig() {
  const ml = mlStateNow();
  const st = strategyStatus({ last: lastConfig(), next: S.engineCfg, ml });
  const C = st.cfg ? (st.cfg.fallback ? FALLBACK : configFor(true)) : null;
  return { ...st, C, ml, reason: st.cfg ? fallbackReason(st.cfg, ml) : '' };
}
/** Belege für eine Konfiguration aus den vorhandenen Ergebnisdateien (app/data/vergleich.json): Variante gleicher Kennung, genannte Kriterien. */
function evidenceFor(C) {
  const out = [];
  for (const run of (S.vergleich && S.vergleich.runs) || []) {
    const v = run.variants.find((x) => x.id === C.id);
    const named = String(C.validated || '').includes(run.id);
    if (!v && !named) continue;
    const ref = run.variants.find((x) => x.id === 'tag');
    const crit = named ? run.criteria.filter((c) => new RegExp(`\\b${c.id.split(' ')[0]}\\b`).test(C.validated)) : [];
    out.push({ run, v, ref, crit });
  }
  return out;
}
function evidenceHtml(C) {
  const ev = evidenceFor(C);
  if (!S.vergleich) return '<span class="muted">Ergebnisdateien werden geladen …</span>';
  if (!ev.length) return '<span class="muted">keine Messung dieser Kennung in den vorhandenen Ergebnisdateien</span>';
  return `<ul class="plain">${ev.map(({ run, v, ref, crit }) => `<li>Lauf <strong>${esc(run.id)}</strong> (${day(run.date)}): ${v ? `${esc(v.id)} ${signed(v.bb100, 1)} BB/100, ${between(v.ci95?.[0], v.ci95?.[1], (x) => signed(x, 1))}` : 'Variante nicht enthalten'}${ref ? `; Referenz-Bot tag ${signed(ref.bb100, 1)}` : ''}${crit.map((c) => `; ${esc(c.id)}: ${esc(c.comparison || '')} ${c.diff != null ? `${signed(c.diff, 1)} ${ciText(c.ci95)}` : ''} ${esc(c.decision || c.verdict || (c.passed === true ? 'bestanden' : c.passed === false ? 'nicht bestanden' : ''))}`).join('')}</li>`).join('')}</ul>`;
}
async function loadVergleich() {
  if (S.vergleich) return S.vergleich;
  try { const r = await fetch('data/vergleich.json'); S.vergleich = r.ok ? await r.json() : { runs: [], error: `HTTP ${r.status}` }; } catch (e) { S.vergleich = { runs: [], error: e.message }; }
  return S.vergleich;
}
async function loadRegistry() {
  if (!S.registryPublished) { try { S.registryPublished = await (await fetch('../models/registry.json')).json(); } catch (e) { S.registryPublished = { error: e.message }; } }
  const o = loadOverlay();
  let local = null;
  if (o && typeof o.files['registry.json'] === 'string') { try { local = JSON.parse(o.files['registry.json']); } catch { local = null; } }
  S.registry = local ? { ...local, local: { at: o.at, from: o.from, to: o.to } } : S.registryPublished;
  return S.registry;
}
function updateCfgStatus() {
  const el = $('cfgStatus');
  if (!el) return;
  const a = activeConfig();
  el.textContent = a.text;
  el.classList.toggle('warn', !a.pending && a.fallback);
  el.title = a.pending ? '' : `${a.cfg.label}${a.reason ? ` – ${a.reason}` : ''}`;
}

// ---------------------------------------------------------------- Sprache
function voiceDe() { try { return speechSynthesis.getVoices().find((v) => /^de(-|_|$)/i.test(v.lang)) || null; } catch { return null; } }
function speak(text) {
  if (!S.settings.speech || typeof speechSynthesis === 'undefined') return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(`Empfehlung: ${text}`);
    u.lang = 'de-DE'; u.rate = S.settings.rate;
    const v = voiceDe(); if (v) u.voice = v;
    speechSynthesis.speak(u);
  } catch (e) { note(`Sprachausgabe: ${e.message}`); }
}
function cancelSpeech() { try { if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); } catch { /* egal */ } }

// ---------------------------------------------------------------- Gedächtnis und Coach
async function openMemory() {
  // Sicherung vor einer Formatmigration bereithalten (Prüfbefund C-16): Download in der Ansicht „Daten“
  // 0.6.0 (D5): Sicherung vor einer Formatumstellung – im Browser zum Herunterladen, in der Desktop-Anwendung zusätzlich dauerhaft als
  // geprüfte Dateikopie im Nutzerdatenordner (Hauptprozess); misslingt die Dateikopie, wird nicht migriert
  const onBeforeMigration = async (backup, ctx = {}) => {
    S.preMigrationBackup = backup;
    if (ctx.backend && ctx.backend.kind === 'sqlite-desktop' && typeof ctx.backend._backupFile === 'function') S.preMigrationFile = await ctx.backend._backupFile(`store-v${ctx.storeVersion}`);
  };
  // Einzige Auswahlstelle des Speichers (0.5.0): Desktop-Anwendung (preload stellt paiDesktop.db bereit) ⇒ SQLite im Hauptprozess
  // mit Übernahme einer vorhandenen IndexedDB; Browser ⇒ IndexedDB wie bisher.
  const desktopDb = globalThis.paiDesktop && globalThis.paiDesktop.db;
  try {
    if (desktopDb) await openDesktopMemory(desktopDb, onBeforeMigration);
    else { S.mem = await OpponentMemory.open(new IndexedDbBackend(DB_NAME), { onBeforeMigration }); S.backend = 'IndexedDB (dieser Browser)'; }
    S.storageError = null;
  }
  catch (e) {
    // Nicht still weiterarbeiten (Prüfrunde 3, H-1): Fehler sichtbar, Daten werden NICHT dauerhaft gespeichert
    S.storageError = e.message;
    S.mem = await OpponentMemory.open(new MemoryBackend());
    S.backend = 'nur Arbeitsspeicher – Daten gehen beim Schließen verloren';
    note(`Speicher konnte nicht geöffnet werden: ${e.message}`);
  }
}
/** IndexedDB dieses Profils vorhanden? (ohne sie anzulegen; ohne databases() wird angenommen, dass sie existiert) */
async function idbExists() {
  if (!globalThis.indexedDB) return false;
  if (typeof indexedDB.databases !== 'function') return true;
  return (await indexedDB.databases()).some((d) => d.name === DB_NAME);
}
/**
 * Desktop: SQLite öffnen und beim ersten Start eine vorhandene IndexedDB übernehmen (Sicherung, Import, Prüfung beider Seiten,
 * Vergleich; src/memory/idb-migration.js). Erst bei vollem Erfolg ist SQLite aktiv; sonst weiter IndexedDB (unverändert) mit
 * sichtbarer Meldung, und der nächste Start versucht es erneut.
 */
async function openDesktopMemory(desktopDb, onBeforeMigration) {
  const openIdb = () => OpponentMemory.open(new IndexedDbBackend(DB_NAME), { onBeforeMigration });
  let sql;
  try { sql = await OpponentMemory.open(new IpcProxyBackend((n, a) => desktopDb.call(n, a)), { onBeforeMigration }); }
  catch (e) {
    S.migration = { state: 'failed', stage: 'SQLite öffnen', error: e.message };
    S.mem = await openIdb(); S.backend = 'IndexedDB (Rückfall: SQLite nicht verfügbar)';
    note(`SQLite konnte nicht geöffnet werden (${e.message}); es wird weiter IndexedDB verwendet.`);
    return;
  }
  const state = { get: () => sql.b.migrationState(), set: (v) => sql.b.setMigrationState(v) };
  const r = await migrateFromIndexedDb({ target: sql, state, hasSource: idbExists, openSource: openIdb, saveBackup: (b) => sql.b.saveBackup(b) });
  S.migration = { state: r.state, stage: r.stage, error: r.error, report: r.report };
  if (r.state === 'failed') {
    await sql.close();
    S.mem = r.source || await openIdb();
    S.backend = 'IndexedDB (Rückfall: Übernahme nach SQLite fehlgeschlagen)';
    note(`Übernahme nach SQLite fehlgeschlagen (${r.stage}: ${r.error}). Es wird weiter IndexedDB verwendet; der nächste Start versucht es erneut.`);
    return;
  }
  S.mem = sql;
  S.backend = `SQLite (Desktop, Datei ${sql.b.info.file})`;
  if (r.state === 'done') note(`Gegnergedächtnis nach SQLite übernommen: ${r.report.hands} Hände, ${r.report.profiles} Profile geprüft und gleich; IndexedDB bleibt unverändert als Rückweg.`);
}
/** Datenbank dieses Browsers vollständig löschen (auch wenn sie sich nicht öffnen lässt). */
function deleteDatabase() {
  return new Promise((res, rej) => { const r = indexedDB.deleteDatabase(DB_NAME); r.onsuccess = () => res(); r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('Datenbank ist in einem anderen Tab geöffnet – diesen bitte schließen')); });
}

/** Belastbare Schlussfolgerungen der gezielten Muster je Gegner (aus Rohdaten, inkrementell fortgeschrieben; C-6). */
async function targetedOf(key) { return targetedIncremental(S.mem, key, S.targetCache); }
async function compute(ev, opts = {}) {
  const profiles = {}, hypotheses = {};
  if (!NS) throw new Error('Keine Trainingsumgebung mit Schnittstelle verfügbar (Adapter fehlt)');
  for (const k of opponentKeys(ev, NS)) {
    const p = await S.mem.rawProfile(k);
    if (!p) continue;
    profiles[k] = p;
    const t = await targetedOf(k, p.hands);
    if (Object.keys(t.conclusions).length) hypotheses[k] = t.conclusions;
  }
  const r = await call('decide', { ns: NS, event: ev, profiles, hypotheses, mode: S.settings.mode, samples: S.settings.samples, useMl: S.settings.useMl, extraTo: opts.extraTo || null });
  S.mlInfo = r.ml;
  return r.out;
}

let saveTimer = null;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => { try { await S.mem.b.setMeta('coachSnapshot', S.session.snapshot()); } catch (e) { note(`Speichern der Coach-Daten: ${e.message}`); } }, 1500);
}

/** ML-Brücke im Worker aus allen gespeicherten Händen aufbauen (Prüfbefund C H-1); erst danach gilt ML als bereit. */
async function primeMl() {
  if (!S.settings.useMl) return;
  try {
    const hands = await S.mem.allHands();
    const r = await call('ml', { on: true, hands, selfKey: SELF_KEY });
    S.mlInfo = r.ml;
  } catch (e) { note(`ML-Vorbereitung: ${e.message}`); }
}
/** Nach Löschen, Wiederherstellen oder Stapelimport: ML-Profile verwerfen und aus dem Gedächtnis neu aufbauen (abgeleitete Daten). */
async function reprimeMl() { if (!S.settings.useMl) return; try { await call('ml', { on: false }); } catch { /* Worker neu */ } await primeMl(); }
/** Nur tatsächlich übernommene Hände an die ML-Brücke (keine abgelehnten oder konfliktbehafteten; Dubletten zählt sie nicht doppelt). */
/** 0.6.0 (B6): quellenübergreifende Dubletten und zur Prüfung zurückgestellte Hände im Importbericht. */
const xs = (r) => `${r.crossDuplicates?.length ? `, ${r.crossDuplicates.length} bereits aus anderer Quelle (nicht doppelt gezählt)` : ''}${r.review?.length ? `, ${r.review.length} zur Prüfung zurückgestellt (Datenverwaltung → Prüfliste)` : ''}`;
const acceptedHands = (hands, r) => { const bad = new Set([...r.rejected, ...r.conflicts, ...(r.undecidable || []), ...(r.crossDuplicates || []), ...(r.review || [])].map((x) => x && x.id)); return hands.filter((h) => !bad.has(h.id)); };

async function onHand(record) {
  let h;
  try { h = needAdapter(ADP.pt).bridgeHandToPai(record); } catch (e) { note(`Hand abgelehnt: ${e.message}`); return; }
  const r = await S.mem.ingest([h]);
  if (r.rejected.length) note(`Hand abgelehnt: ${r.rejected[0].error}`);
  if (r.undecidable?.length) note(`Hand nicht übernommen (nicht abschließend validierbar): ${r.undecidable[0].error}`);
  if (r.conflicts.length) note(`Hand ${h.id}: Konflikt mit gespeicherter Fassung (nicht übernommen)`);
  S.playersCache = null;
  if (S.settings.useMl && r.added) call('observe', { hands: [h], selfKey: SELF_KEY }).catch(() => {});
}
// Hinweis: der Zwischenspeicher der gezielten Muster ist an die Handzahl des Profils gebunden (wird so automatisch erneuert).

function initSession() {
  S.session = new CoachSession({ compute, speak, cancelSpeech, onHand, onUpdate: () => { scheduleSave(); announce(); if (['coach', 'dashboard', 'analyse', 'memory'].includes(S.settings.view)) renderSoon(); } });
}

function listen() {
  if (!ADP.pt.available) { $('bridgeStatus').textContent = `Schnittstelle: nicht verfügbar (${ADP.pt.reason})`; return; }
  const accept = (data) => {
    try { assertLiveRecommendation({ config: readModes(), source: LIVE_SOURCE, recordingActive: recordingActive() }); }
    catch (err) { S.rejected = (S.rejected || 0) + 1; S.rejectReason = err.message; updateStatus(); return; }
    S.lastEventAt = Date.now(); S.events++; updateStatus(); S.session.onEvent(data).catch((err) => note(`Ereignis: ${err.message}`));
  };
  if (DESK) {
    DESK.modes.onStatus((st) => { if (st) deskStatus = st; updateStatus(); });
    DESK.modes.get().then((r) => { if (r && r.status) deskStatus = r.status; updateStatus(); }).catch(() => {});
    DESK.live.onEvent(accept); // nur vom Hauptprozess, nach Absender-, Größen-, Raten-, Form- und Betriebsartprüfung
  } else {
    if (typeof BroadcastChannel !== 'function') { $('bridgeStatus').textContent = 'Schnittstelle: vom Browser nicht unterstützt'; return; }
    S.browserLive = true; // Testbetrieb: gleicher Ursprung, ohne Herkunftsprüfung
    new BroadcastChannel(CHANNEL).onmessage = (e) => accept(e.data);
  }
  setInterval(updateStatus, 5000);
}
function updateStatus() {
  const el = $('bridgeStatus');
  const age = S.lastEventAt ? (Date.now() - S.lastEventAt) / 1000 : null;
  el.textContent = age == null ? 'Schnittstelle: wartet auf den PokerTrainer' : age < 120 ? `Schnittstelle: aktiv (${S.events} Ereignisse)` : `Schnittstelle: zuletzt vor ${Math.round(age / 60)} min`;
  if (S.rejected) el.textContent += ` · ${S.rejected} Ereignisse nicht verarbeitet (${S.rejectReason})`;
  const dropped = Object.entries(deskStatus.drops || {});
  if (DESK && dropped.length) el.textContent += ` · vom Hauptprozess verworfen: ${dropped.map(([k, v]) => `${v}× ${k}`).join(', ')}`;
  if (DESK && deskStatus.recording !== 'keine') el.textContent += ` · Aufnahme ${deskStatus.recording} – Betriebsart B gesperrt`;
  if (S.browserLive) el.textContent += ' · Browser-Testbetrieb (gleicher Ursprung, ohne Herkunftsprüfung)';
  const b = document.getElementById('bModeB');
  if (b) { const on = readModes().active === MODE_B; b.setAttribute('aria-pressed', String(on)); b.textContent = on ? 'Betriebsart B: an' : 'Betriebsart B: aus'; }
  el.classList.toggle('on', age != null && age < 120);
}

// ---------------------------------------------------------------- Live-Region (Screenreader) und gedrosseltes Neuzeichnen
let lastAnnounced = null;
function announce() {
  const e = S.session.displayEntry();
  if (!e || e === lastAnnounced || e.status !== 'angezeigt') return;
  lastAnnounced = e;
  const el = $('live'); if (el) el.textContent = `Empfehlung: ${e.result.best.label}`;
}
let renderTimer = null, lastRender = 0;
function renderSoon() {
  const wait = Math.max(0, 250 - (Date.now() - lastRender));
  clearTimeout(renderTimer);
  renderTimer = setTimeout(render, wait);
}
async function playersList() {
  if (!S.playersCache) S.playersCache = (await S.mem.players(NS ? { ns: NS } : {})).filter((p) => !p.self && p.key !== SELF_KEY);
  return S.playersCache;
}
const wrap = (table) => `<div class="tablewrap">${table}</div>`;

// ---------------------------------------------------------------- Ansichten
const VIEWS = {};

/** Karte „Aktive Strategie“ (Dashboard): Kennung, Bezeichnung, Validierung, ML-Zustand, Rückfall und Grund. */
function strategyCard() {
  const a = activeConfig();
  if (a.pending) return '<div class="card"><h3>Aktive Strategie</h3><div class="big">…</div><div class="muted">Die Engine meldet noch keine Konfiguration; danach steht fest, ob der Standard oder der Rückfall ohne ML gilt.</div></div>';
  const cfg = a.cfg;
  return `<div class="card${a.fallback ? ' warncard' : ''}"><h3>Aktive Strategie</h3><div class="big break">${esc(cfg.strategy)}</div><div class="muted">${esc(cfg.label)}</div>
    <p class="note">${esc(a.mlText)} · Validierungsnachweis: ${esc(cfg.validated || '–')} · ML-Modell ${esc(ML_STATE_TEXT[a.ml.state] || a.ml.state)}${a.ml.version && a.ml.state === 'geladen' ? ` (${esc(a.ml.version)})` : ''}</p>
    <p class="note">Grundlage: ${a.last ? `Konfiguration der letzten Entscheidung (result.config)${a.changed ? '; für die nächste Entscheidung geändert' : ''}` : 'Konfiguration der Engine für die nächste Entscheidung (noch keine Entscheidung berechnet)'}.</p>
    ${a.fallback ? `<p class="warnline"><strong>${esc(mlLabel(cfg))}.</strong> ${esc(a.reason)}</p>` : ''}</div>`;
}

VIEWS.dashboard = async () => {
  const players = await playersList();
  const hands = await S.mem.b.countHands();
  const lat = S.session.latency();
  const prof = S.session.errorProfile();
  const graded = prof.reduce((a, e) => a + e.n, 0);
  const loss = graded ? prof.reduce((a, e) => a + e.lossSum, 0) / graded : null;
  const empty = !hands && !S.session.history.length;
  return `
  ${S.migration && S.migration.state === 'failed' ? `<div class="card alert" role="alert"><h3>Übernahme nach SQLite fehlgeschlagen</h3><p>${esc(S.migration.stage)}: ${esc(S.migration.error)}</p><p>Das Gegnergedächtnis arbeitet weiter mit der unveränderten IndexedDB; beim nächsten Start wird die Übernahme wiederholt.</p></div>` : ''}
  ${S.storageError ? `<div class="card alert" role="alert"><h3>Speicher nicht verfügbar</h3><p>Das Gegnergedächtnis dieses Browsers ließ sich nicht öffnen: ${esc(S.storageError)}. PAI arbeitet nur im Arbeitsspeicher; neue Daten gehen beim Schließen verloren.</p><p>Abhilfe unter „Datenverwaltung“: Datenbank dieses Browsers löschen und neu beginnen (vorhandene Sicherungen danach wieder einspielen).</p></div>` : ''}
  ${empty ? `<div class="card"><h3>Erste Schritte</h3><ol>
    <li>${PT_URL ? `PokerTrainer öffnen: <a href="${PT_URL}" target="_blank" rel="noopener">${PT_URL}</a>.` : `Eigener Trainer: ${NA(ADP.pt)}`}</li>
    <li>Dort unter Einstellungen „PAI-Schnittstelle“ einschalten (nur im PokerTrainer-Zweig <code>pai-schnittstelle-2.1</code>; die veröffentlichten Versionen 2.1.0–2.3.0 enthalten die Schnittstelle nicht).</li>
    <li>Diese Seite offen lassen: PAI rechnet jede deiner Entscheidungen selbst und lernt die Gegner aus abgeschlossenen Händen.</li>
  </ol><p class="note">Ohne Trainer zum Ausprobieren: Ansicht „Coach“ → „Beispielsituation analysieren“.</p></div>` : ''}
  <div class="grid">
    <div class="card${S.storageError ? ' warncard' : ''}"><h3>Gegnergedächtnis</h3><div class="big">${hands}</div><div class="muted">Hände · ${players.length} Gegner</div><p class="note">Speicher: ${esc(S.backend)} · Integrität: ${S.lastVerify ? `${S.lastVerify.ok ? 'in Ordnung' : 'Abweichungen'} (${esc(S.lastVerify.kind)}, ${dt(S.lastVerify.at)})` : 'in dieser Sitzung nicht geprüft'} · Einzelheiten: „Datenverwaltung“ → Datenbankdiagnose</p></div>
    <div class="card"><h3>Coach-Entscheidungen</h3><div class="big">${S.session.stats.decisions}</div><div class="muted">${S.session.stats.shown} angezeigt · ${S.session.stats.stale} veraltet verworfen</div></div>
    <div class="card"><h3>Mittlerer EV-Verlust</h3><div class="big">${loss == null ? '–' : `${num(loss)} BB`}</div><div class="muted">${graded} bewertete Entscheidungen (eigene Nachbewertung)</div></div>
    <div class="card"><h3>Antwortzeit</h3><div class="big">${lat ? `${Math.round(lat.p95)} ms` : '–'}</div><div class="muted">${lat ? `95-%-Quantil, Median ${Math.round(lat.median)} ms, ${pct(lat.withinTarget)} ≤ ${TARGET_MS / 1000} s` : 'noch keine Messung'}</div></div>
    ${strategyCard()}
  </div>
  <div class="card mt"><h3>Größte Schwächen (Fehlerprofil)</h3>${errorTable(prof.slice(0, 5))}</div>`;
};

function errorTable(prof) {
  if (!prof.length) return '<div class="empty">Noch keine bewerteten Entscheidungen.</div>';
  return `<div class="tablewrap"><table><thead><tr><th>Situation</th><th class="num">Entscheidungen</th><th class="num">Ø EV-Verlust</th><th class="num">Fehlerquote</th><th class="num expert-only">Große Fehler</th></tr></thead><tbody>
    ${prof.map((e) => `<tr><td>${esc(e.key)}</td><td class="num">${e.n}</td><td class="num">${num(e.meanLossBB)} BB</td><td class="num">${pct(e.mistakeRate)}</td><td class="num expert-only">${e.big}</td></tr>`).join('')}</tbody></table></div>
    <p class="note">Fehler = EV-Verlust über 0,5 BB gegenüber der eigenen Empfehlung; Werte unter zwei Standardfehlern gelten als „Gut“. Modellschätzung.</p>`;
}

VIEWS.coach = async () => {
  const H = S.session.history;
  const cur = S.session.displayEntry();
  let main = `<div class="card empty">Keine Entscheidung. Warte auf den PokerTrainer … <div class="row center"><button data-action="demo">Beispielsituation analysieren</button></div></div>`;
  if (cur) {
    if (cur.status === 'rechnet') main = `<div class="card"><h3>Entscheidung ${esc(cur.id)}</h3><div class="rec">rechnet …</div></div>`;
    else if (cur.status === 'abgelehnt') main = `<div class="card"><h3>Ereignis abgelehnt</h3><p>${esc(cur.error)}</p><p class="note">Widersprüchliche oder unvollständige Ereignisse werden nie geraten oder ergänzt.</p></div>`;
    else {
      const hands = new Map((await playersList()).map((p) => [p.key, p.hands]));
      main = recommendationCard(cur, hands);
    }
  }
  const rows = [...H].reverse().slice(0, 30).map((h) => `<tr class="${h.status === 'veraltet' || h.status === 'gehandelt' ? 'stale' : ''}"><td>${esc(h.status)}</td><td>${h.view ? esc(situationKey(h.view)) : '–'}</td><td>${h.result ? esc(h.result.best.label) : '–'}</td><td>${h.grade ? esc(h.grade.matched) : h.chosen ? esc(h.chosen.t) : '–'}</td><td class="g${h.grade ? h.grade.level : ''}">${h.grade ? esc(h.grade.grade) : '–'}</td><td class="num">${h.grade ? num(h.grade.lossBB) : '–'}</td><td class="num">${h.latencyMs != null ? Math.round(h.latencyMs) : '–'}</td></tr>`).join('');
  const modeOpt = (m, t) => `<option value="${m}" ${S.settings.mode === m ? 'selected' : ''}>${t}${STANDARD.mode === m ? ' (Standard)' : ''}</option>`;
  return `<div class="row"><label><input type="checkbox" data-setting="speech" ${S.settings.speech ? 'checked' : ''}> Sprachausgabe</label>
    <label class="expert-only">Tempo <input type="range" min="0.7" max="1.5" step="0.05" data-setting="rate" value="${S.settings.rate}"></label>
    <label>Modell <select data-setting="mode">${modeOpt('robust', 'robust')}${modeOpt('base', 'nur Basismodell')}${modeOpt('adaptive', 'adaptiv ohne Robustheitsprüfung')}</select></label>
    <button data-action="speak-test">Sprache testen</button><button data-action="demo">Beispielsituation</button></div>
    ${main}
    <div class="card mt"><h3>Verlauf (eigene Nachbewertung)</h3>${rows ? `<div class="tablewrap"><table><thead><tr><th>Status</th><th>Situation</th><th>Empfehlung</th><th>Gewählt</th><th>Bewertung</th><th class="num">EV-Verlust (BB)</th><th class="num">ms</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<div class="empty">Noch kein Verlauf.</div>'}
    <p class="note">Vollständige Analysehistorie mit verwendeter Strategie und ML-Modell: Ansicht „Trainingsanalyse“.</p></div>`;
};

function recommendationCard(h, handsByKey = new Map()) {
  const r = h.result, v = h.view, stale = h.status === 'veraltet' || h.status === 'gehandelt';
  const cfg = r.config || {};
  const bestKey = (o) => o.type === r.best.type && (o.to ?? null) === (r.best.to ?? null);
  const opts = r.options.map((o) => `<tr class="${bestKey(o) ? 'best' : ''}"><td>${esc(o.label)}${bestKey(o) ? '<span class="sr-only"> (empfohlen)</span>' : ''}</td><td class="num">${signed(o.evBase)}</td><td class="num expert-only">± ${num(1.96 * o.seBase)}</td><td class="num">${o.evAdaptive == null ? '–' : signed(o.evAdaptive)}</td><td class="num expert-only">${o.evAdaptiveLo == null ? '–' : `${signed(Math.min(o.evAdaptiveLo, o.evAdaptiveHi))} … ${signed(Math.max(o.evAdaptiveLo, o.evAdaptiveHi))}`}</td><td class="num">${o.foldProb == null ? '–' : pct(o.foldProb)}</td><td class="num expert-only">${o.raiseProb == null ? '–' : pct(o.raiseProb)}</td></tr>`).join('');
  const a = r.adaptation;
  const best = r.options.find(bestKey);
  const eq = r.equity;
  const bb = (x) => `${signed(x)} BB`;
  const same = (x, y) => Math.abs(x - y) < 0.005;
  // Unsicherheit in Alltagssprache: Simulation (Monte Carlo, Stichprobengröße) und Unsicherheit über den Gegner (Grenzen des Profils)
  const plain = [
    `Equity: ${between(eq.value - 1.96 * eq.se, eq.value + 1.96 * eq.se, (x) => pct(Math.min(1, Math.max(0, x))))} (Simulation mit ${eq.samples ?? '–'} Stichproben gegen ${eq.versus ?? '–'} Gegner, 95 %).`,
    !best ? '' : best.seBase > 0 ? `Erwartungswert der Empfehlung mit allgemeinen Gegnerannahmen: ${between(best.evBase - 1.96 * best.seBase, best.evBase + 1.96 * best.seBase, bb)}.` : `Erwartungswert der Empfehlung: genau ${bb(best.evBase)} (ohne Simulationsunsicherheit).`,
    !best || best.evAdaptive == null || best.evAdaptiveLo == null ? ''
      : same(best.evAdaptiveLo, best.evAdaptiveHi) && same(best.evAdaptive, best.evBase) ? 'Gegnerbezogene Anpassung: keine verwertbaren Gegnerdaten – gleicher Wert wie mit allgemeinen Annahmen.'
        : `Mit gegnerbezogener Anpassung (Profil bzw. ML-Schätzung): ${bb(best.evAdaptive)}; bei vorsichtiger bis optimistischer Auslegung der Gegnerdaten ${same(best.evAdaptiveLo, best.evAdaptiveHi) ? `ebenfalls ${bb(best.evAdaptive)}` : `zwischen ${bb(Math.min(best.evAdaptiveLo, best.evAdaptiveHi))} und ${bb(Math.max(best.evAdaptiveLo, best.evAdaptiveHi))}`}.`,
    `Datenbasis je Gegner im Gedächtnis: ${r.opponents.map((o) => `${esc(o.pos)} ${handsByKey.get(o.key) ? `${handsByKey.get(o.key)} Hände` : 'noch keine Hände'}`).join(', ') || '–'}.`,
  ].filter(Boolean);
  const reason = cfg.fallback ? (fallbackReason(cfg) || 'Zum Zeitpunkt dieser Entscheidung war kein nutzbares ML-Modell geladen.') : '';
  // Abwehr: Standard mit einem anderen als dem validierten Modell darf es seit Prüfbefund B3 nicht geben; falls doch, sichtbar machen
  const comboWarn = usedMl(cfg) && STANDARD.mlModel && cfg.mlModel !== STANDARD.mlModel && cfg.strategy === STANDARD.id;
  // Wirkte die ML-Schätzung bei der empfohlenen Option? (engine: reaction.adaptive[].ml, nur bei eigenem Bet/Raise berechnet)
  const reacted = r.reaction && Array.isArray(r.reaction.adaptive) ? r.reaction.adaptive : null;
  const mlApplied = !usedMl(cfg) ? '' : reacted ? `ML-Schätzung bei der empfohlenen Option für ${reacted.filter((x) => x.ml).length} von ${reacted.length} Gegnern angewandt` : 'ML-Schätzung wirkt nur auf Fold-Wahrscheinlichkeiten nach eigenem Bet oder Raise – bei der empfohlenen Option nicht angewandt';
  return `<div class="card ${stale ? 'stale' : ''}">
    <h3>${h.status === 'gehandelt' ? `Vergangen – du hast gehandelt${h.grade ? ` (${esc(h.grade.grade)}, EV-Verlust ${num(h.grade.lossBB)} BB)` : ''}` : h.status === 'veraltet' ? 'Veraltet – du hast gehandelt, bevor die Berechnung fertig war' : 'Empfehlung'} · ${esc(situationKey(v))} · ${Math.round(h.latencyMs)} ms</h3>
    ${stale ? '<p class="stalebadge">Nicht mehr aktuell</p>' : ''}
    <div class="row"><span class="cards">${cardsHtml(v.hole)}</span>${v.board.length ? `<span class="muted">Board</span> <span class="cards">${cardsHtml(v.board)}</span>` : ''}</div>
    <div class="rec">${esc(r.best.label)}</div>
    <div class="row"><span class="chip">Equity ${pct(r.equity.value)} ± ${pct(1.96 * r.equity.se, 1)}</span>${r.potOdds ? `<span class="chip">nötig ${pct(r.potOdds.breakEven)}</span>` : ''}<span class="chip">Pot ${num(v.legal.pot / v.bb, 1)} BB</span><span class="chip">${r.inPosition ? 'in Position' : 'out of Position'}</span><span class="chip">${a.applied ? 'an Gegner angepasst' : 'Basismodell'}</span></div>
    <div class="row"><span class="chip">Strategie ${esc(cfg.strategy || '–')}</span><span class="chip">${esc(mlLabel(r.config ? cfg : null))}</span>${Number.isFinite(mlStateNow().runtimeErrors) && mlStateNow().runtimeErrors > 0 ? `<span class="chip">ML-Vorhersagefehler: ${mlStateNow().runtimeErrors} (dort ohne ML-Schätzung)</span>` : ''}<span class="chip expert-only">Regel ${esc(cfg.robustRule || '–')} · Kalibrierung ${esc(cfg.calibration || 'keine')}</span>${mlApplied ? `<span class="chip expert-only">${esc(mlApplied)}</span>` : ''}</div>
    ${cfg.fallback ? `<p class="warnline"><strong>${esc(mlLabel(cfg))}</strong> – ${esc(cfg.label || cfg.strategy)}. ${esc(reason)}</p>` : ''}
    ${comboWarn ? `<p class="warnline">Die Strategie ${esc(cfg.strategy)} wurde mit dem ML-Modell ${esc(STANDARD.mlModel)} validiert; verwendet wurde ${esc(cfg.mlModel)}. Diese Kombination ist nicht validiert.</p>` : ''}
    <p>${esc(S.settings.expert ? r.text.long : r.text.long.split('. ').slice(0, 3).join('. ') + '.')}</p>
    <h4>Unsicherheit in Worten</h4><ul class="plain">${plain.map((x) => `<li>${x}</li>`).join('')}</ul>
    <div class="tablewrap"><table><thead><tr><th>Option</th><th class="num">EV Basis (BB)</th><th class="num expert-only">95 % MC</th><th class="num">EV adaptiv</th><th class="num expert-only">Unsicherheit (lo … hi)</th><th class="num">alle folden</th><th class="num expert-only">Re-Raise</th></tr></thead><tbody>${opts}</tbody></table></div>
    <p class="note">${esc(MODEL_NOTE)} Anpassung: ${esc(a.reason)}${a.applied ? ` (Vorteil ${num(a.benefit / v.bb)} BB)` : ''}. ${esc(calText(cfg))}; Re-Raises ${cfg.reraise ? 'modelliert' : 'nicht modelliert'}${cfg.targeted ? `; ${cfg.targeted} belastbare(s) Muster berücksichtigt` : ''}. Validierungsnachweis: ${esc(cfg.validated || '–')}.</p>
    <div class="expert-only">${r.opponents.map((o) => `<span class="chip">${esc(o.pos)}: ${num(o.rangeCombos, 0)} Kombos, Fold vs C-Bet ${pct(o.params.foldToCbetFlop.mean)} (n ${o.params.foldToCbetFlop.n}, ${esc(o.params.foldToCbetFlop.source)})</span>`).join(' ')}</div>
  </div>`;
}

VIEWS.analyse = async () => {
  const prof = S.session.errorProfile();
  const H = S.session.history.filter((h) => h.grade);
  const dist = {};
  for (const h of H) dist[h.grade.grade] = (dist[h.grade.grade] || 0) + 1;
  const rp = S.replay;
  let rep = '<p class="note">Lade eine PokerTrainer-Sicherung (JSON). PAI spielt deine Entscheidungen mit der eigenen Regel-Engine nach und bewertet sie mit dem Basismodell. Die Bewertungen des Trainer-Coaches in der Datei werden nicht verwendet.</p>';
  if (rp && rp.running) rep += `<progress max="100" value="${Math.round(rp.progress * 100)}" aria-label="Fortschritt der Nachanalyse"></progress><p>Nachanalyse läuft …</p>`;
  else if (rp && rp.rows) {
    const ok = rp.rows.filter((x) => x.lossBB != null);
    const by = new Map();
    for (const x of ok) { const k = `${['Preflop', 'Flop', 'Turn', 'River'][x.street]} · ${x.toCall > 0 ? 'gegen Einsatz' : 'ohne Einsatz'}`; const e = by.get(k) || { k, n: 0, loss: 0, m: 0 }; e.n++; e.loss += x.lossBB; if (x.lossBB > 0.5) e.m++; by.set(k, e); }
    const worst = [...ok].sort((a, b) => b.lossBB - a.lossBB).slice(0, 10);
    rep += `<p>${ok.length} Entscheidungen bewertet${rp.rows.length - ok.length ? `, ${rp.rows.length - ok.length} nicht zuordenbar oder abgelehnt` : ''}.</p>
      <div class="tablewrap"><table><thead><tr><th>Situation</th><th class="num">n</th><th class="num">Ø EV-Verlust</th><th class="num">Fehlerquote</th></tr></thead><tbody>${[...by.values()].sort((a, b) => b.loss / b.n - a.loss / a.n).map((e) => `<tr><td>${esc(e.k)}</td><td class="num">${e.n}</td><td class="num">${num(e.loss / e.n)} BB</td><td class="num">${pct(e.m / e.n)}</td></tr>`).join('')}</tbody></table></div>
      <h4>Größte Abweichungen</h4><div class="tablewrap"><table><thead><tr><th>Hand</th><th>Empfehlung</th><th>Gewählt</th><th class="num">EV-Verlust</th></tr></thead><tbody>${worst.map((x) => `<tr><td>${esc(x.hand)}</td><td>${esc(x.rec)}</td><td>${esc(x.chosen)}</td><td class="num">${num(x.lossBB)} BB</td></tr>`).join('')}</tbody></table></div>`;
  }
  return `<div class="grid"><div class="card"><h3>Bewertungen dieser Sitzung</h3>${Object.keys(dist).length ? Object.entries(dist).map(([g, n]) => `<div class="row"><span class="lbl">${esc(g)}</span><meter min="0" max="${H.length}" value="${n}" aria-label="${esc(g)}: ${n} von ${H.length}"></meter><span class="num">${n}</span></div>`).join('') : '<div class="empty">Noch keine Bewertungen.</div>'}</div>
    <div class="card"><h3>Persönliches Fehlerprofil</h3>${errorTable(prof)}</div></div>
    ${historyCard()}
    <div class="card mt"><h3>Nachanalyse einer Trainings-Sicherung</h3><div class="row"><label>PokerTrainer-Sicherung (JSON) ${ADP.pt.available ? '<input type="file" accept="application/json,.json" data-action="replay-file">' : NA(ADP.pt)}</label></div>${rep}</div>`;
};

/** Analysehistorie: diese Sitzung (alle Status) und gespeicherte Bewertungen früherer Sitzungen, je mit Strategie und ML-Modell. */
function historyCard() {
  const cur = [...S.session.history].reverse().slice(0, 60).map((h) => ({
    at: h.event && Number.isFinite(h.event.ts) ? h.event.ts : null, situation: h.view ? situationKey(h.view) : '–', rec: h.result ? h.result.best.label : '–',
    chosen: h.grade ? h.grade.matched : h.chosen ? h.chosen.t : '–', grade: h.grade ? h.grade.grade : h.status, level: h.grade ? h.grade.level : null, loss: h.grade ? h.grade.lossBB : null,
    strategy: h.result && h.result.config ? h.result.config.strategy : null, mlModel: h.result && h.result.config ? h.result.config.mlModel : null,
    fallback: h.result && h.result.config ? !!h.result.config.fallback : null, src: 'diese Sitzung',
  }));
  const old = [...(S.session.archived || [])].reverse().slice(0, 60).map((h) => ({ at: h.ts ?? null, situation: h.situation || '–', rec: h.rec, chosen: h.chosen, grade: h.grade, level: null, loss: h.lossBB, strategy: h.strategy ?? null, mlModel: h.mlModel ?? null, fallback: h.fallback ?? null, src: 'frühere Sitzung' }));
  const rows = [...cur, ...old];
  if (!rows.length) return '<div class="card mt"><h3>Analysehistorie</h3><div class="empty">Noch keine Entscheidungen.</div></div>';
  const yn = (b) => (b == null ? '–' : b ? 'ja' : 'nein');
  return `<div class="card mt"><h3>Analysehistorie (${rows.length} Einträge)</h3><div class="tablewrap"><table><thead><tr><th>Zeitpunkt (Trainer)</th><th>Situation</th><th>Empfehlung</th><th>Gewählt</th><th>Bewertung / Status</th><th class="num">EV-Verlust (BB)</th><th>Strategie</th><th>ML-Modell</th><th>Rückfall</th><th class="expert-only">Quelle</th></tr></thead><tbody>
    ${rows.map((x) => `<tr><td>${dt(x.at)}</td><td>${esc(x.situation)}</td><td>${esc(x.rec)}</td><td>${esc(x.chosen)}</td><td class="g${x.level ?? ''}">${esc(x.grade)}</td><td class="num">${x.loss == null ? '–' : num(x.loss)}</td><td>${esc(x.strategy || '–')}</td><td>${esc(x.mlModel || (x.fallback ? 'ohne' : '–'))}</td><td>${yn(x.fallback)}</td><td class="expert-only">${esc(x.src)}</td></tr>`).join('')}</tbody></table></div>
    <p class="note">Gespeichert werden die bewerteten Entscheidungen (höchstens 200); ältere Einträge ohne Strategieangabe stammen aus Versionen vor 0.4.0 („–“ = nicht aufgezeichnet).</p></div>`;
}

// ---------------------------------------------------------------- Gegnergedächtnis
const KEY_STATS = ['vpip', 'pfr', 'threeBet', 'foldTo3Bet', 'cbetFlop', 'foldToCbetFlop', 'wtsd', 'afq'];
const WORD_STATS = ['vpip', 'pfr', 'threeBet', 'foldToCbetFlop'];
/** Sechs Statuskategorien für Beobachtungen und Hypothesen (Anzeige; Grundlage sind die Felder von src/patterns und src/memory). */
const CATS = [
  ['beobachtet', 'Gezählte Beobachtungen aus den gespeicherten Händen (bestätigte Zählung, keine Schätzung).'],
  ['geschätzt', 'Aus Beobachtungen und Annahmen berechneter Wert: Glättung mit dem Populationswert, Gewichtung nach Pausen, Korrektur der Auswahl am Showdown.'],
  ['unbestätigt', 'Vermutung aus den bisherigen Daten, noch nicht mit späteren, unabhängigen Händen bestätigt. Fließt nicht in die Empfehlung ein.'],
  ['belastbar gestützt', 'Mit späteren Händen nach einer vorab festgelegten Regel bestätigt (kontrollierte Fehlerrate). Bei gezielten Mustern fließen nur diese in die Empfehlung ein.'],
  ['widersprüchlich', 'Die späteren Hände sprechen statistisch gegen die Vermutung (Hypothese widerlegt).'],
  ['nachhaltige Veränderung', 'Gesicherter Bruch in der Spielweise (Bruchpunkt-Test bzw. Überwachung nach einer Schlussfolgerung). Ältere Beobachtungen bleiben gespeichert.'],
];
const catSlug = (c) => ({ beobachtet: 'obs', 'geschätzt': 'est', 'unbestätigt': 'open', 'belastbar gestützt': 'ok', 'widersprüchlich': 'contra', 'nachhaltige Veränderung': 'change' }[c] || 'obs');
const catBadge = (c, internal) => `<span class="cat cat-${catSlug(c)}">${esc(c)}</span>${internal && internal !== c ? ` <span class="muted">(${esc(internal)})</span>` : ''}`;
const catTargeted = (s) => ({ beobachtet: 'beobachtet', Hypothese: 'unbestätigt', belastbar: 'belastbar gestützt', 'verändert': 'nachhaltige Veränderung' }[s] || 'beobachtet');
/** Beleglage gezielter Muster (src/patterns/targeted.js evidenceState): Anzeige­text und Stil. „unzureichende Daten“ ≠ „nicht vorhanden“. */
const EVIDENCE = [
  ['vorhanden', 'vorhanden', 'ok'],
  ['ausgeschlossen', 'ausgeschlossen – nicht vorhanden', 'excl'],
  ['verändert', 'verändert', 'change'],
  ['unzureichende Daten', 'unzureichende Daten', 'insuff'],
  ['widersprüchlich', 'widersprüchlich', 'contra'],
];
const evBadge = (state) => { const e = EVIDENCE.find((x) => x[0] === state) || [state, state, 'obs']; return `<span class="cat cat-${e[2]}">${esc(e[1])}</span>`; };
/** Zeitspanne in Worten („vor 3 Tagen“), Grundlage: Zeitstempel der Hände (Trainer) und die Uhr dieses Geräts. */
function ago(ts, now = Date.now()) {
  if (!Number.isFinite(ts)) return '–';
  const d = Math.max(0, now - ts) / 1000;
  const t = d < 90 ? `${Math.round(d)} s` : d < 5400 ? `${Math.round(d / 60)} min` : d < 129600 ? `${Math.round(d / 3600)} h` : `${num(d / 86400, d < 864000 ? 1 : 0)} Tagen`;
  return `vor ${t}`;
}
/** Beleglage eines gezielten Musters in Worten – nur gemessene Zählwerte und Grenzen aus evidence(). */
function evidenceWords(r) {
  const e = r.evidence;
  if (!e) return 'Keine Beleglage verfügbar.';
  const cases = `${e.cases.known} bekannte Premium-Fälle (${e.cases.passive} passiv gespielt), ${e.unknownCards ?? r.unknownCards} Gelegenheiten mit unbekannten Karten`;
  const since = e.sinceConclusion ? `seit der Schlussfolgerung (${dt(e.sinceConclusion.at)}) ${e.sinceConclusion.known} bekannte Fälle, davon ${e.sinceConclusion.passive} bestätigend` : '';
  const lastC = e.lastConfirmingAt != null ? `letzter bestätigender Fall ${ago(e.lastConfirmingAt)} (${dt(e.lastConfirmingAt)})` : 'noch kein bestätigender Fall';
  const up = e.upper975 ? `${pct(e.upper975.corrected, 1)} (obere 97,5-%-Grenze, um die Auswahl am Showdown korrigiert)` : null;
  switch (e.state) {
    case 'vorhanden': return `Belastbar vorhanden und in der Empfehlung berücksichtigt: ${since}; ${lastC}. Grundlage: ${cases}.`;
    case 'ausgeschlossen': return `Nicht vorhanden (belastbar ausgeschlossen): Der Anteil passiv gespielter Premium-Hände liegt höchstens bei ${up || '–'} und damit unter der Relevanzgrenze ${pct(e.relevanceLimit)}. Grundlage: ${cases}; ${lastC}.`;
    case 'verändert': return `Früher belastbar, seither nicht mehr belegt und nicht mehr verwendet${e.sinceConclusion && e.sinceConclusion.changedAt ? ` (Veränderung erkannt ${dt(e.sinceConclusion.changedAt)})` : ''}: ${since || 'keine Fälle seit der Schlussfolgerung'}; ${lastC}.`;
    case 'widersprüchlich': return `Widersprüchlich: zugleich belastbar belegt und belastbar ausgeschlossen – mindestens eine Aussage ist falsch. Die Strategie verwendet die Schlussfolgerung weiter (Status „belastbar“); Grundlage: ${cases}; ${since}; ${lastC}.`;
    default: return `Unzureichende Daten – das heißt nicht „nicht vorhanden“: weder belegt noch ausgeschlossen. Bisher ${cases}${up ? `; obere Grenze derzeit ${up}, Relevanzgrenze ${pct(e.relevanceLimit)}` : ''}; ${lastC}.`;
  }
}
const catHypothesis = (s) => (String(s).startsWith('offen') || s === 'nicht bestätigt' ? 'unbestätigt' : { gestützt: 'belastbar gestützt', widerlegt: 'widersprüchlich', 'verändert': 'nachhaltige Veränderung' }[s] || 'unbestätigt');

/** Nachhaltige Veränderungen je Kennzahl (Bruchpunkt-Test aus src/patterns/change.js), zwischengespeichert je Handzahl. */
async function changesOf(key) {
  const nIds = (await S.mem.b.handIdsOf(key)).length;
  const c = S.changeCache.get(key);
  if (c && c.n === nIds) return c.res;
  const res = detectChanges(outcomeSequences(await S.mem.handsOf(key), key));
  S.changeCache.set(key, { n: nIds, res });
  return res;
}

VIEWS.memory = async () => {
  const players = [...(await playersList())].sort((a, b) => b.hands - a.hands);
  if (!players.length) return '<div class="card empty">Noch keine Gegner. Hände kommen über die Schnittstelle oder per Import (Datenverwaltung).</div>';
  const sel = S.memSel && players.find((p) => p.key === S.memSel) ? S.memSel : players[0].key;
  const pv = await S.mem.profile(sel, { detail: true, now: Date.now() });
  const name = (p) => Object.entries(p.names || {}).sort((a, b) => b[1] - a[1])[0]?.[0] || p.key;
  const list = players.slice(0, 200).map((p) => `<tr class="${p.key === sel ? 'best' : ''}"><td><button class="ghost" data-action="mem-select" data-key="${esc(p.key)}" ${p.key === sel ? 'aria-current="true"' : ''}>${esc(name(p))}</button></td><td class="num">${p.hands}</td><td>${dt(p.lastSeen)}</td></tr>`).join('');
  const rows = Object.values(pv.stats).filter((s) => s.kind !== 'ratio' && (S.settings.expert || KEY_STATS.includes(s.key))).map((s) => `<tr><td>${esc(s.label)}</td><td class="num">${s.n}</td><td class="num">${pct(s.rate)}</td><td class="num">${s.ci95 ? `${pct(s.ci95.lo)} – ${pct(s.ci95.hi)}` : '–'}</td><td class="num">${pct(s.smoothed)}</td><td class="num">${s.relevance && s.relevance.rate != null ? `${pct(s.relevance.rate)} (n≈${Math.round(s.relevance.effN)})` : '–'}</td><td class="num expert-only">${s.recent && s.recent.rate != null ? `${pct(s.recent.rate)} (n≈${Math.round(s.recent.effN)})` : '–'}</td><td>${esc(s.reliability)}</td></tr>`).join('');
  const words = (S.settings.expert ? KEY_STATS : WORD_STATS).map((k) => pv.stats[k]).filter((s) => s && s.kind !== 'ratio').map((s) => `<li><strong>${esc(s.label)}:</strong> ${s.n ? `${s.x} von ${s.n} Gelegenheiten (${pct(s.rate)}); der tatsächliche Wert liegt ${between(s.ci95?.lo, s.ci95?.hi, pct)} (95 %, Belastbarkeit: ${esc(s.reliability)}).` : 'noch keine Gelegenheit beobachtet – keine Aussage möglich.'}</li>`).join('');
  const rel = pv.stats.vpip && pv.stats.vpip.relevance;
  const pause = pv.pause || { sinceLastSeenDays: 0, epochs: [] };
  const t = await targetedOf(sel, pv.hands);
  const trend = await statTrend(sel);
  const changes = await changesOf(sel);
  const stored = await S.mem.b.hypothesesOf(sel).catch(() => []);
  const tRows = t.report.map((r) => { const e = r.evidence || {}; return `<tr><td>${esc(r.label)}</td><td>${e.state ? evBadge(e.state) : '–'}</td><td>${catBadge(catTargeted(r.status), r.status)}</td><td class="num expert-only">${r.observations.opportunities}</td><td class="num">${r.confirmedShowdowns.premium} (${r.confirmedShowdowns.passive} passiv)</td><td class="num">${r.unknownCards}</td><td class="num">${e.sinceConclusion ? `${e.sinceConclusion.known} (${e.sinceConclusion.passive} bestätigend)` : '–'}</td><td>${e.lastConfirmingAt != null ? `${ago(e.lastConfirmingAt)}` : 'keiner'}</td><td class="num">${e.upper975 ? `≤ ${pct(e.upper975.corrected, 1)} (Grenze ${pct(e.relevanceLimit)})` : '–'}</td><td class="num expert-only">${r.hypothesis.at ? dt(r.hypothesis.at) : '–'}</td><td class="num expert-only">${r.conclusion ? `E = ${num(r.conclusion.confirmation.e, 1)} ≥ ${r.conclusion.threshold}` : '–'}</td><td class="num expert-only">${r.estimate ? `${pct(r.estimate.corrected)} (beob. ${pct(r.estimate.observedShare)})` : '–'}</td></tr>`; }).join('');
  const tWords = t.report.map((r) => `<li><strong>${esc(r.label)}:</strong> ${r.evidence ? evBadge(r.evidence.state) : ''} ${esc(evidenceWords(r))}</li>`).join('');
  // Hypothesenstatus: gezielte Muster, gespeicherte allgemeine Hypothesen, Bruchpunkte je Kennzahl
  const hRows = [
    ...t.report.map((r) => ({ what: r.label, kind: 'gezieltes Muster', cat: catTargeted(r.status), internal: r.status, evState: r.evidence ? r.evidence.state : null, ev: `${r.confirmedShowdowns.premium} bestätigte Showdowns (${r.confirmedShowdowns.passive} bestätigend, ${r.confirmedShowdowns.premium - r.confirmedShowdowns.passive} widersprechend), ${r.unknownCards} Gelegenheiten mit unbekannten Karten${r.changed ? `; Veränderung seit ${dt(r.changed.at)}` : ''}` })),
    ...stored.map((hy) => ({ what: hy.description || hy.id, kind: 'Hypothese (Mustersuche)', cat: catHypothesis(hy.status), internal: hy.status, ev: `Formation ${hy.formation ? `${hy.formation.k}/${hy.formation.n}` : '–'}, Prüfdaten ${hy.holdout ? `${hy.holdout.k}/${hy.holdout.n}` : '–'}, unbekannt ${hy.unknown ?? '–'}${hy.decision ? `, p = ${num(hy.decision.pSupport, 3)}` : ''}` })),
    ...changes.filter((c) => c.changed).map((c) => ({ what: pv.stats[c.stat]?.label || c.stat, kind: 'Kennzahl', cat: 'nachhaltige Veränderung', internal: 'Bruchpunkt', ev: `vorher ${pct(c.before.rate)} (n ${c.before.n}), nachher ${pct(c.after.rate)} (n ${c.after.n}) ab ${dt(c.changeAt.ts)}; 2·LLR ${num(c.llr2, 1)} > ${num(c.threshold, 1)}` })),
  ];
  const testable = changes.filter((c) => c.llr2 !== undefined);
  const changeNote = `Bruchpunkt-Test für ${DEFAULT_CHANGE_STATS.length} Kennzahlen: ${testable.length} prüfbar (mindestens ${2 * CHANGE_DEFAULTS.minSegment} Gelegenheiten), ${changes.filter((c) => c.changed).length} mit nachhaltiger Veränderung, ${changes.length - testable.length} noch nicht prüfbar. Fehlalarmrate je Spieler ≈ 1 %.`;
  return `<div class="grid split">
    <div class="card"><h3>${players.length} Gegner</h3><div class="tablewrap"><table><thead><tr><th>Name</th><th class="num">Hände</th><th>zuletzt</th></tr></thead><tbody>${list}</tbody></table></div></div>
    <div class="card"><h3>${esc(name(pv))} · ${pv.hands} Hände · seit ${dt(pv.firstSeen)}</h3>
      <div class="row"><span class="chip">Langzeitgedächtnis: ${pv.hands} Hände, ${pv.sessions} Sitzungen, nichts gelöscht</span><span class="chip">zuletzt vor ${num(pause.sinceLastSeenDays, 1)} Tagen</span><span class="chip">Gewicht älterer Beobachtungen: ${rel && rel.weightOld != null ? pct(rel.weightOld) : '100 %'}</span>${pause.total ? `<span class="chip expert-only">${pause.total} Pausen ≥ 12 h</span>` : ''}</div>
      <div class="tablewrap"><table><thead><tr><th>Kennzahl</th><th class="num">Gelegenheiten</th><th class="num">beobachtet</th><th class="num">95-%-Intervall</th><th class="num">geglättet (geschätzt)</th><th class="num">aktuell relevant (geschätzt)</th><th class="num expert-only">jüngst (Hände)</th><th>Belastbarkeit</th></tr></thead><tbody>${rows}</tbody></table></div>
      <h4>In Worten</h4><ul class="plain">${words}</ul>
      <p class="note">Beobachtet = bestätigte Zählung (alle Hände); aktuell relevant = nach Händen und Pausen gewichtet – ältere Beobachtungen zählen nach einer Pause weniger, wenn das neue Verhalten nicht zu ihnen passt (Langzeitgedächtnis bleibt vollständig). Geglättet = Schätzung mit Populationswert als Prior. Aufgedeckte Hände: ${pv.shownCount}. Kein Kausalnachweis, nur Häufigkeiten.</p>
      <h4>Zeitliche Entwicklung</h4>${trend}
      <h4>Hypothesenstatus</h4>
      <div class="tablewrap"><table><thead><tr><th>Gegenstand</th><th>Art</th><th>Status</th><th>Beleglage</th></tr></thead><tbody>${hRows.map((x) => `<tr><td>${esc(x.what)}</td><td>${esc(x.kind)}</td><td>${catBadge(x.cat, x.internal)}</td><td>${x.evState ? `Beleglage: ${evBadge(x.evState)} · ` : ''}${esc(x.ev)}</td></tr>`).join('')}</tbody></table></div>
      <p class="note">${esc(changeNote)} Gespeicherte allgemeine Hypothesen: ${stored.length}.</p>
      <details class="legend"${S.settings.expert ? ' open' : ''}><summary>Bedeutung der Statusangaben</summary><dl>${CATS.map(([c, d]) => `<dt>${catBadge(c)}</dt><dd>${esc(d)}</dd>`).join('')}</dl></details>
      <h4>Gezielte Muster (Beleglage)</h4><div class="tablewrap"><table><thead><tr><th>Muster</th><th>Beleglage</th><th>Stufe</th><th class="num expert-only">Beobachtungen</th><th class="num">bekannte Premium-Fälle</th><th class="num">unbekannte Karten</th><th class="num">Fälle seit der Schlussfolgerung</th><th>letzter bestätigender Fall</th><th class="num">obere Grenze der Rate</th><th class="num expert-only">Hypothese seit</th><th class="num expert-only">Schlussfolgerung</th><th class="num expert-only">Schätzung</th></tr></thead><tbody>${tRows}</tbody></table></div>
      <ul class="plain">${tWords}</ul>
      <details class="legend evlegend"${S.settings.expert ? ' open' : ''}><summary>Bedeutung der Beleglage</summary><dl>${EVIDENCE.map(([k]) => `<dt>${evBadge(k)}</dt><dd>${esc(EVIDENCE_LABEL[k] || k)}</dd>`).join('')}</dl></details>
      <p class="note">Stufe: beobachtet → Hypothese (E-Wert ≥ ${num(1 / TARGETED_CFG.screenAlpha, 0)}) → belastbar (E-Wert ≥ ${num(t.report.length / TARGETED_CFG.alpha, 0)} nur aus späteren Händen). Nur belastbare Schlussfolgerungen fließen in die Empfehlung. „Verändert“ (Musterende) meldet ein e-CUSUM über die Fälle seit der Schlussfolgerung; es setzt sich nach bestätigenden Fällen zurück, daher unabhängig von der Vorgeschichte (falsches „verändert“ ≤ 2,5 % je Muster in den ersten 1.000 Fällen). „Unzureichende Daten“ heißt: weder belegt noch ausgeschlossen – das ist keine Aussage „nicht vorhanden“; „ausgeschlossen“ verlangt eine obere Grenze unter der Relevanzgrenze (falsche Ausschlüsse ≤ 2,5 % je Muster). Unbekannte Karten zählen nie als Beleg; die Auswahl am Showdown ist berücksichtigt. Bestätigender Fall = aufgedeckte Premium-Hand, die passiv gespielt wurde; Zeitangaben aus den Zeitstempeln der Hände.</p>
      <div class="expert-only"><h4>Häufigste Linien</h4>${pv.lines.map((l) => `<span class="chip">${esc(l.line)} × ${l.count}</span>`).join(' ')}</div>
      <div class="row"><button class="danger" data-action="mem-delete" data-key="${esc(sel)}">Diesen Spieler löschen …</button></div></div></div>`;
};

/** VPIP und PFR je Abschnitt der Hände eines Spielers (bis 10 Abschnitte), als Tabelle mit Balken. */
async function statTrend(key) {
  // Zwischenspeicher je Spieler und Handzahl (C-6): Neuberechnung nur, wenn neue Hände des Spielers dazugekommen sind
  const nIds = (await S.mem.b.handIdsOf(key)).length;
  const c = S.trendCache.get(key);
  if (c && c.n === nIds) return c.html;
  const html = await statTrendCompute(key);
  S.trendCache.set(key, { n: nIds, html });
  return html;
}
async function statTrendCompute(key) {
  const hands = await S.mem.handsOf(key);
  if (hands.length < 20) return '<div class="empty">Zu wenige Hände für einen Verlauf.</div>';
  const k = Math.min(10, Math.floor(hands.length / 10)), size = Math.ceil(hands.length / k);
  const rows = [];
  for (let i = 0; i < hands.length; i += size) {
    const part = hands.slice(i, i + size);
    const acc = { vpip: [0, 0], pfr: [0, 0] };
    for (const h of part) { const o = [...extractHand(h).values()].find((x) => x.key === key); if (!o) continue; for (const st of ['vpip', 'pfr']) if (o.stats[st]) { acc[st][0] += o.stats[st][0]; acc[st][1] += o.stats[st][1]; } }
    rows.push({ from: part[0].ts, n: part.length, vpip: acc.vpip[1] ? acc.vpip[0] / acc.vpip[1] : null, pfr: acc.pfr[1] ? acc.pfr[0] / acc.pfr[1] : null });
  }
  return `<div class="tablewrap"><table><thead><tr><th>ab</th><th class="num">Hände</th><th>VPIP</th><th>PFR</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${dt(r.from)}</td><td class="num">${r.n}</td><td><meter min="0" max="1" value="${r.vpip ?? 0}" aria-label="VPIP ${pct(r.vpip)}"></meter> ${pct(r.vpip)}</td><td><meter min="0" max="1" value="${r.pfr ?? 0}" aria-label="PFR ${pct(r.pfr)}"></meter> ${pct(r.pfr)}</td></tr>`).join('')}</tbody></table></div>`;
}

// ---------------------------------------------------------------- Modelle: Strategie, ML-Modell, Register
const CFG_LABELS = { id: 'Kennung', label: 'Bezeichnung', validated: 'Validierungsnachweis', mode: 'Entscheidungsmodus', robustRule: 'Robustheitsregel', ml: 'ML-Fold-Schätzung', mlModel: 'ML-Modell (validiert mit)', reraise: 'Re-Raise-Modell', foldCalibration: 'Fold-Kalibrierung', targeted: 'gezielte Muster', targetedEnd: 'Musterende (gezielte Muster)', engine: 'Engine', features: 'Engine-Merkmale' };
const REG_STATUS = { active: 'aktiv', archived: 'archiviert', candidate: 'Kandidat' };
const cfgValue = (v) => (v == null ? '–' : typeof v === 'boolean' ? onoff(v) : typeof v === 'object' ? Object.entries(v).map(([k, x]) => `${k} = ${typeof x === 'boolean' ? onoff(x) : x}`).join(', ') : String(v));

/** Modell einer Konfiguration wie in mlMatches geprüft: „ensemble-v8@0.2 (Register models/ref-0.2.0, Prüfsumme 34a429dd…)“ (Prüfbefund C M-4). */
function modelLabel(C) {
  if (!C || !C.mlModel) return 'ohne ML-Modell';
  const tag = C.mlRegistry ? C.mlRegistry.replace(/^ref-(\d+\.\d+)\.\d+$/, '$1') : null;
  return `${C.mlModel}${tag && tag !== C.mlRegistry ? `@${tag}` : ''} (Register ${C.mlRegistry ? `models/${C.mlRegistry}` : 'models/registry.json'}${C.mlChecksum ? `, Prüfsumme ${C.mlChecksum.slice(0, 8)}…` : ''})`;
}
/** Prüfsummen des Registers der Strategie (eigenes Verzeichnis), falls geprüft. */
function cfgVerifyHtml(V) {
  if (!V || !V.cfg) return '';
  const x = V.cfg.list.find((y) => y.id === STANDARD.mlModel);
  return `<p class="note" role="status">Register der Strategie models/${esc(V.cfg.registry)} (aktiv dort: ${esc(V.cfg.active)}): ${V.cfg.list.filter((y) => y.ok).length} von ${V.cfg.list.length} Versionen ladbar; Modell der Strategie ${esc(STANDARD.mlModel)}: ${x ? (x.ok ? 'in Ordnung' : `nicht ladbar – ${esc(x.error)}`) : 'nicht im Register'}.</p>`;
}

VIEWS.ml = async () => {
  const R = await loadRegistry();
  await loadVergleich();
  const a = activeConfig();
  const last = lastConfig();
  const keys = [...new Set([...Object.keys(CFG_LABELS), ...Object.keys(STANDARD), ...Object.keys(FALLBACK)])].filter((k) => k in STANDARD || k in FALLBACK);
  const cfgRows = keys.map((k) => `<tr class="${k === 'features' ? 'expert-only' : ''}"><th scope="row">${esc(CFG_LABELS[k] || k)}</th><td>${esc(cfgValue(STANDARD[k]))}</td><td>${esc(cfgValue(FALLBACK[k]))}</td></tr>`).join('');
  const activeCol = a.pending ? 'wird ermittelt' : a.fallback ? 'Rückfall' : 'Standard';
  const strategy = `<div class="card"><h3>Aktive Strategie (Modul G, aus der Konfiguration)</h3>
    <p><strong>${esc(a.pending ? '…' : a.cfg.label)}</strong> <span class="muted">(${esc(a.pending ? '' : a.cfg.strategy)})</span> – aktiv: ${esc(activeCol)} · ${esc(a.mlText)}${a.fallback && !a.pending ? `. <span class="warnline inline">${esc(a.reason)}</span>` : ''}</p>
    <div class="tablewrap"><table class="kv"><thead><tr><th>Angabe</th><th>Standard (mit ML)${!a.pending && !a.fallback ? ' – aktiv' : ''}</th><th>Rückfall ohne ML${!a.pending && a.fallback ? ' – aktiv' : ''}</th></tr></thead><tbody>${cfgRows}</tbody></table></div>
    <p class="note">Fold-Kalibrator ${esc(CALIBRATION_DATA.adopted ? CALIBRATION_DATA.version : 'keiner')}${CAL_MODELS.length ? `: übernommen nur für ${esc(CAL_MODELS.join(', '))}` : ''}. „Fold-Kalibrierung an“ heißt: der Kalibrator wird übergeben; er wirkt nur für diese Vorhersagearten.</p>
    <h4>Validierungsnachweis aus den Ergebnisdateien</h4>
    <p class="note">Standard ${esc(STANDARD.id)}:</p>${evidenceHtml(STANDARD)}
    <p class="note">Rückfall ${esc(FALLBACK.id)}:</p>${evidenceHtml(FALLBACK)}
    <p class="note">Regel: Mit funktionsfähigem ML-Modell in der validierten Version (${esc(STANDARD.mlModel || '–')}) gilt der Standard, sonst der Rückfall ohne ML (src/coach/compute.js, engineConfig). ${last ? `Letzte Entscheidung: Strategie ${esc(last.strategy)}, ${esc(mlLabel(last))}, Kalibrierung ${esc(last.calibration || 'keine')}.` : 'Noch keine Entscheidung berechnet.'}</p></div>`;
  const ml = a.ml;
  const local = R && R.local;
  const engineUse = a.pending ? 'wird ermittelt' : usedMl(a.cfg) ? (a.mlActive ? `ja – letzte Entscheidung mit ${a.last.mlModel}` : `vorgesehen für die nächste Entscheidung (${a.cfg.mlModel})`) : `nein – ${a.reason || 'Rückfall ohne ML'}`;
  const cfgModel = modelLabel(STANDARD);
  const mlCard = `<div class="card mt"><h3>ML-Modell der Strategie (Modul F)</h3>
    <div class="tablewrap"><table class="kv"><tbody>
      <tr><th scope="row">Konfiguriertes Modell</th><td>${esc(cfgModel)}</td></tr>
      <tr><th scope="row">Zustand</th><td><span class="cat cat-${ml.state === 'geladen' ? 'ok' : ['aus', 'lädt', 'wird vorbereitet'].includes(ml.state) ? 'obs' : 'contra'}">${esc(ML_STATE_TEXT[ml.state] || ml.state)}</span>${ml.reason && ml.state !== 'geladen' ? ` – ${esc(ml.reason)}` : ''}</td></tr>
      <tr><th scope="row">Geladen</th><td>${esc(ml.version ? `${ml.version}${ml.registry ? ` (Register models/${ml.registry})` : ''}${ml.checksum ? `, Prüfsumme ${ml.checksum.slice(0, 8)}…` : ''}${ml.source && ml.source !== 'active' ? ` – Ersatz innerhalb von Modul F (${ml.source}), nicht für die Strategie genutzt` : ''}` : '–')}</td></tr>
      <tr><th scope="row">Von der Engine verwendet</th><td>${esc(engineUse)}</td></tr>
      <tr><th scope="row">Vorhersagefehler zur Laufzeit</th><td>${Number.isFinite(ml.runtimeErrors) ? `${ml.runtimeErrors}${ml.runtimeErrors ? ' (in diesen Fällen ohne ML-Schätzung gerechnet)' : ''}` : '–'}</td></tr>
    </tbody></table></div>
    <div class="row"><label><input type="checkbox" data-setting="useMl" ${S.settings.useMl ? 'checked' : ''}> ML-Fold-Schätzung im Coach verwenden</label></div>
    <p class="note">Die Engine verwendet ML nur, wenn genau das konfigurierte Modell geladen ist (Quelle aktiv, Version und Prüfsumme, <code>mlMatches</code> in src/strategy/config.js) und die ML-Profile aus allen gespeicherten Händen aufgebaut sind; sonst entscheidet der Coach mit dem Rückfall ${esc(FALLBACK.id)} (Validierungsnachweis: ${esc(FALLBACK.validated || '–')}).</p></div>`;
  if (R.error) return `${strategy}${mlCard}<div class="card mt"><h3>Modellregister</h3><p>Modellregister nicht ladbar: ${esc(R.error)}</p></div>`;
  const V = S.mlVerify;
  const chk = (id) => { if (!V) return '<span class="muted">nicht geprüft</span>'; const x = V.list.find((y) => y.id === id); return !x ? '–' : x.ok ? '<span class="g0">in Ordnung</span>' : `<span class="g2">${esc(/fehlen|nicht gespeichert/.test(x.error) ? 'Gewichte fehlen' : 'beschädigt')}</span><span class="expert-only muted"> ${esc(x.error)}</span>`; };
  const rows = R.entries.map((m) => `<tr class="${m.id === R.active ? 'best' : ''}"><td>${esc(m.id)}${m.id === R.active ? '<span class="sr-only"> (aktiv)</span>' : ''}</td><td>${esc(m.label || m.kind)}</td><td>${esc(REG_STATUS[m.status] || m.status)}${m.rolledBack ? ' (zurückgenommen)' : ''}</td><td>${m.validated ? 'ja' : 'nein'}</td><td>${chk(m.id)}</td><td class="num">${m.metrics && m.metrics.testKnown ? num(m.metrics.testKnown.logLoss, 3) : '–'}</td><td class="num">${m.metrics && m.metrics.testUnseen ? num(m.metrics.testUnseen.logLoss, 3) : '–'}</td><td class="num">${m.metrics && m.metrics.testShift ? num(m.metrics.testShift.logLoss, 3) : '–'}</td><td class="num">${m.metrics && m.metrics.testNew ? num(m.metrics.testNew.logLoss, 3) : '–'}</td><td class="num expert-only">${m.metrics && m.metrics.testKnown ? num(m.metrics.testKnown.ece, 4) : '–'}</td></tr>`).join('');
  const hist = R.activeHistory || [];
  const prev = [...hist].reverse().find((id) => id !== R.active && R.entries.some((e) => e.id === id && e.validated && !e.rolledBack));
  return `${strategy}${mlCard}
  <div class="card mt"><h3>Hauptregister models/registry.json (Modul F) · aktiv dort: ${esc(R.active)}${local ? ' · lokal geändert' : ''}</h3>
    <p class="note">${R.active === STANDARD.mlModel && !STANDARD.mlRegistry ? 'Das aktive Modell des Hauptregisters ist das Modell der Strategie.' : `Das aktive Modell des Hauptregisters (${esc(R.active)}) wird von der Strategie ${esc(STANDARD.id)} <strong>nicht</strong> verwendet; sie nutzt ${esc(cfgModel)}. Eine Rückkehr im Hauptregister ändert daher nichts an den Empfehlungen.`}</p>
    <div class="tablewrap"><table><thead><tr><th>Version</th><th>Modell</th><th>Status</th><th>validiert</th><th>Prüfsumme</th><th class="num">Log Loss bekannt</th><th class="num">unbekannt</th><th class="num">Wechsel</th><th class="num">neue Gegner</th><th class="num expert-only">ECE</th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="row"><button data-action="ml-verify">Prüfsummen prüfen</button>${prev ? `<button data-action="ml-rollback">Zur validierten Vorversion ${esc(prev)} zurückkehren (nur dieser Browser)</button>` : '<span class="muted">keine frühere validierte Version für eine Rückkehr</span>'}${local ? '<button data-action="ml-reset">Veröffentlichtes Register wieder verwenden</button>' : ''}</div>
    <div id="mlOut" class="note" role="status">${V ? `Prüfsummen geprüft ${dt(V.at)}: ${V.list.filter((x) => x.ok).length} von ${V.list.length} Versionen in Ordnung${V.list.some((x) => !x.ok) ? ` (${V.list.filter((x) => !x.ok).map((x) => esc(x.id)).join(', ')} nicht ladbar)` : ''}.` : ''}</div>
    <p class="note">Welches Modell die Strategie verwendet, legt in 0.4.0 die Konfiguration fest (src/strategy/config.js, Übernahmeregel 3 in docs/STRATEGIE_WIEDERAUFBAU_0.4.md), nicht das aktive Modell des Hauptregisters. Die Rückkehr wählt im Hauptregister die zuletzt aktive, validierte und unbeschädigte frühere Version (ModelRegistry.rollback); sie gilt nur in diesem Browser, die veröffentlichten Dateien bleiben unverändert. Verlauf aktiver Modelle im Hauptregister: ${esc(hist.join(' → '))}. „neue Gegner“: Gegnerfamilien, die weder im Training noch in der Kalibrierung vorkamen. Synthetische Trainingsdaten, keine echten Spieler. Vergleich der Strategieversionen: Ansicht „Versionen“.</p>${cfgVerifyHtml(V)}</div>`;
};

// ---------------------------------------------------------------- Versionen: Vergleich früherer Strategie- und Modellversionen
VIEWS.versions = async () => {
  const D = await loadVergleich();
  if (D.error) return `<div class="card"><h3>Vergleich früherer Versionen</h3><p>Vergleichsdaten nicht ladbar: ${esc(D.error)}</p></div>`;
  if (!D.runs.length) return '<div class="card"><h3>Vergleich früherer Versionen</h3><div class="empty">Keine Ergebnisdateien vorhanden.</div></div>';
  const mark = (id) => (id === STANDARD.id ? ' <span class="cat cat-ok">Standard</span>' : id === FALLBACK.id ? ' <span class="cat cat-obs">Rückfall</span>' : '');
  const cards = D.runs.map((run) => {
    const vr = [...run.variants].sort((a, b) => (b.bb100 ?? -1e9) - (a.bb100 ?? -1e9)).map((v) => `<tr class="${v.id === run.standard ? 'best' : ''}"><td>${esc(v.id)}${mark(v.id)}${v.id === run.standard ? '<span class="sr-only"> (Standard nach diesem Lauf)</span>' : ''}</td><td>${esc(v.engine || (v.id === 'tag' ? 'Referenz-Bot' : '–'))}</td><td>${esc(v.ml || '–')}</td><td>${esc(v.robustRule || v.mode || '–')}</td><td class="num">${signed(v.bb100, 1)}</td><td>${v.ci95 ? between(v.ci95[0], v.ci95[1], (x) => signed(x, 1)) : '–'}</td><td class="expert-only">${esc(v.calibration || '–')}</td><td class="num expert-only">${v.foldPredicted != null ? `${num(v.foldPredicted, 3)} / ${num(v.foldObserved, 3)}` : '–'}</td><td class="num expert-only">${num(v.ece, 3)}</td><td class="num expert-only">${num(v.decisionMsP95, 1)}</td></tr>`).join('');
    const crit = run.criteria.map((c) => `<tr><td>${esc(c.id)}</td><td>${esc(c.comparison || '–')}${c.foldPredicted != null ? `: vorhergesagt ${num(c.foldPredicted, 3)}, beobachtet ${num(c.foldObserved, 3)}` : ''}${c.p95Ms != null ? `: ${num(c.p95Ms, 1)} ms` : ''}</td><td class="num">${c.diff != null ? signed(c.diff, 1) : '–'}</td><td>${c.ci95 ? between(c.ci95[0], c.ci95[1], (x) => signed(x, 1)) : '–'}</td><td>${esc(c.verdict || c.lineupCluster || (c.passed === true ? 'bestanden' : c.passed === false ? 'nicht bestanden' : '–'))}</td><td>${esc(c.decision || '–')}</td></tr>`).join('');
    const pr = run.paired.map((p) => `<tr><td>${esc(p.comparison)}</td><td class="num">${signed(p.diff, 1)}</td><td>${p.ci95 ? between(p.ci95[0], p.ci95[1], (x) => signed(x, 1)) : '–'}</td><td>${esc(p.verdict || '–')}</td><td class="expert-only">${esc(p.lineupCluster || '–')}</td></tr>`).join('');
    return `<div class="card mt"><h3>Lauf ${esc(run.id)} · ${day(run.date)} · ${esc(run.tables ?? '–')} Tische × ${esc(run.handsPerTable ?? '–')} Hände${run.lineups ? `, ${esc(run.lineups)} Besetzungen` : ''}${run.standard ? ` · Standard danach: ${esc(run.standard)}` : ''}</h3>
      <div class="tablewrap"><table><thead><tr><th>Variante</th><th>Engine</th><th>ML-Modell</th><th>Regel / Modus</th><th class="num">BB/100</th><th>95-%-Intervall</th><th class="expert-only">Kalibrierung</th><th class="num expert-only">Fold vorhergesagt / beobachtet</th><th class="num expert-only">ECE</th><th class="num expert-only">p95 ms</th></tr></thead><tbody>${vr}</tbody></table></div>
      ${crit ? `<h4>Vorab festgelegte Kriterien</h4><div class="tablewrap"><table><thead><tr><th>Kriterium</th><th>Vergleich</th><th class="num">Differenz BB/100</th><th>95-%-Intervall</th><th>Urteil</th><th>Entscheidung</th></tr></thead><tbody>${crit}</tbody></table></div>` : ''}
      ${pr ? `<h4>Gepaarte Vergleiche</h4><div class="tablewrap"><table><thead><tr><th>Vergleich</th><th class="num">Differenz BB/100</th><th>95-%-Intervall</th><th>Urteil</th><th class="expert-only">über Besetzungen</th></tr></thead><tbody>${pr}</tbody></table></div>` : ''}
      <p class="note expert-only">Quelle: ${esc(run.file)} (SHA-256 ${esc(run.sha256.slice(0, 16))}…)</p></div>`;
  }).join('');
  return `<div class="card"><h3>Vergleich früherer Strategie- und Modellversionen</h3><p class="note">${esc(D.note)} Gegner sind Simulator-Bots; „tag“ ist der Referenz-Bot. Ein Intervall, das 0 enthält, bedeutet: kein belegbarer Unterschied. Erzeugt mit ${esc(D.generatedBy)}. ML-Modellversionen im Vergleich: Ansicht „Modelle“ (Modellregister).</p></div>${versionOverview(D)}${cards}`;
};

/** Übersicht 0.1.0–0.4.0 aus app/data/vergleich.json (versions): nur gemessene Werte; ohne Ergebnisdatei „ausstehend“ bzw. „nicht gemessen“. */
function versionOverview(D) {
  const V = D.versions || [];
  if (!V.length) return '';
  const st = { gemessen: ['gemessen', 'ok'], ausstehend: ['ausstehend', 'open'], 'nicht gemessen': ['nicht gemessen', 'insuff'] };
  const rows = V.map((v) => {
    const [t, c] = st[v.status] || [v.status, 'obs'];
    const cells = v.measured.length ? `<ul class="plain">${v.measured.map((m) => `<li>Lauf <strong>${esc(m.run)}</strong>, Variante ${esc(m.variant)}: ${signed(m.bb100, 1)} BB/100, ${m.ci95 ? between(m.ci95[0], m.ci95[1], (x) => signed(x, 1)) : '–'}${m.tag != null ? ` (Referenz-Bot im selben Lauf ${signed(m.tag, 1)})` : ''}</li>`).join('')}</ul>` : esc(v.note || 'In den vorhandenen Ergebnisdateien nicht gemessen.');
    return `<tr><th scope="row">${esc(v.version)}</th><td>${esc(v.label)}</td><td><span class="cat cat-${c}">${esc(t)}</span></td><td>${cells}</td></tr>`;
  }).join('');
  return `<div class="card mt"><h3>Versionen 0.1.0 bis 0.4.0 im Überblick</h3><div class="tablewrap"><table><thead><tr><th>Version</th><th>Stand</th><th>Endergebnis</th><th>Messungen (BB/100, 95-%-Intervall in Worten)</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="note">Werte verschiedener Läufe sind nicht direkt vergleichbar (andere Gegnergruppen und Umfänge); verglichen wird innerhalb eines Laufs. Zuordnung der Varianten zu Versionen: <code>tools/ui-vergleich.js</code> (VERSIONS). 0.4.0 gilt erst mit der Ergebnisdatei des Abschlusstests <code>test5</code> als gemessen.</p></div>`;
}

// ---------------------------------------------------------------- Datenverwaltung und Datenbankdiagnose
VIEWS.data = async () => {
  const hands = await S.mem.b.countHands();
  // 0.6.0 (B6/D2): Prüfliste zurückgestellter Hände und Bericht zur Formatumstellung 3→4 (nicht zerstörend)
  const review = await S.mem.reviewList().catch(() => []);
  const m4 = await S.mem.b.getMeta('migration4Report').catch(() => null);
  const reviewCard = `<div class="card"><h3>Prüfliste (zurückgestellte Hände)</h3>${review.length ? `<p class="note">Diese Hände sind weder gespeichert noch in Profilen. Übernehmen nur, wenn es sich sicher um eine andere Hand handelt.</p><ul class="plain">${review.slice(0, 50).map((x) => `<li><code>${esc(x.id)}</code> – ${esc(x.reason)} (Regel ${esc(x.rule)}; Spieler: ${esc(x.players.join(', '))}) <button data-action="review-accept" data-id="${esc(x.id)}">als eigene Hand übernehmen</button> <button data-action="review-discard" data-id="${esc(x.id)}">verwerfen</button></li>`).join('')}</ul>${review.length > 50 ? `<p class="note">… ${review.length - 50} weitere</p>` : ''}` : '<p class="note">Keine zurückgestellten Hände.</p>'}
    ${m4 ? `<p class="note">Formatumstellung 0.6.0 (${esc(dt(Date.parse(m4.at)))}): ${m4.hands} Hände geprüft; Zeitart: ${esc(Object.entries(m4.timeKinds || {}).map(([k, v]) => `${k} ${v}`).join(', '))}; Kennungen mit mehreren Anzeigenamen (frühere Namenskürzung): ${m4.nameCollisionCount}${m4.nameCollisionCount ? ` – z. B. ${esc(m4.nameCollisions.slice(0, 3).map((c) => `${c.key}: ${c.names.join(' / ')}`).join('; '))}` : ''}; auf stabile Kennungen umgestellt: ${m4.renamedKeys || 0} Spieler in ${m4.rewrittenHands || 0} Händen (Anzeigenamen, Aktionen, Beträge unverändert; Sicherung vor der Umstellung). Dublettenindex für ${m4.indexed ?? m4.hands} Hände.</p>` : ''}</div>`;
  let est = '';
  try {
    if (S.mem.b.kind === 'sqlite-desktop') { const i = await S.mem.b.stats(); est = `${num((i.bytes + i.walBytes) / 1048576, 1)} MB (SQLite-Datei)`; }
    else { const e = await navigator.storage.estimate(); est = `${num(e.usage / 1048576, 1)} MB von ${num(e.quota / 1048576, 0)} MB`; }
  } catch { est = 'unbekannt'; }
  return `<div class="grid">${reviewCard}
    <div class="card"><h3>Speicher</h3>${S.storageError ? `<p class="g2" role="alert">Fehler beim Öffnen: ${esc(S.storageError)}</p>` : ''}<p>${esc(S.backend)}</p><p>${hands} Hände · belegt ${esc(est)}</p><p class="note">Speicherversion ${SCHEMA.store}, Handformat ${esc(SCHEMA.hand)}. Rohdaten sind unveränderlich; Profile werden daraus berechnet.</p></div>
    <div class="card"><h3>Import</h3><div class="row"><label>PokerTrainer-Sicherung ${ADP.pt.available ? '<input type="file" accept=".json" data-action="import-pt">' : NA(ADP.pt)}</label></div><div class="row"><label>PAI-Sicherung (nur in leeren Speicher) <input type="file" accept=".json" data-action="import-pai"></label></div><div class="row"><label>PokerTH-Handprotokoll (*.pdb, nur Desktop) ${ADP.pth.available ? '<input type="file" accept=".pdb" data-action="import-pokerth">' : NA(ADP.pth)}</label></div>${ADP.pth.available ? `<div class="row"><label>Eigener Spielername in PokerTH-Protokollen <input type="text" maxlength="40" data-setting="selfPokerTh" value="${esc(S.settings.selfPokerTh || '')}" placeholder="z. B. Human Player"></label><label><input type="checkbox" data-setting="selfPokerThNone" ${S.settings.selfPokerThNone ? 'checked' : ''}> ich bin in diesen Protokollen kein Spieler</label></div>` : ''}<p class="note">Dubletten werden erkannt, ungültige Hände abgelehnt und gemeldet.</p>
      <h4>Handhistorie (JSON Lines <code>pai.hands.jsonl/1</code>, auch gzip)</h4>
      <div class="row"><label><input type="checkbox" id="impAuth"> Ich bestätige, dass ich diese Handdaten analysieren darf (eigene oder zur Analyse berechtigte Daten, keine fremden Plattformen)</label></div>
      <div class="row"><label><input type="checkbox" id="impPseud" checked> pseudonymisieren (Spieler-IDs, Namen, Dateiname)</label><label><input type="checkbox" id="impDry"> nur prüfen (nichts speichern)</label></div>
      <div class="row"><label>Datei <input type="file" accept=".jsonl,.gz,.txt" data-action="import-jsonl"></label></div>
      <div id="importOut" class="note" role="status"></div></div>
    <div class="card"><h3>Sicherung und Prüfung</h3>${S.preMigrationBackup ? '<p class="note" role="status">Der Speicher wurde beim Öffnen auf ein neues Format umgestellt. Die Sicherung des alten Stands kann heruntergeladen werden.</p><div class="row"><button data-action="export-premig">Sicherung vor der Umstellung herunterladen</button></div>' : ''}<div class="row"><button data-action="export">Sicherung herunterladen</button><button data-action="verify">Integrität prüfen</button><button data-action="verify-sample">Stichprobe prüfen</button></div><div id="verifyOut" class="note" role="status">${S.lastVerify ? esc(S.lastVerify.text) : ''}</div></div>
    <div class="card"><h3>Löschen</h3><div class="row"><button class="danger" data-action="wipe">Datenbank dieses Browsers löschen …</button></div><p class="note">Einzelne Spieler: Ansicht „Gegnergedächtnis“. Heruntergeladene Sicherungen bleiben davon unberührt.</p></div>
  </div>${await dbDiagnosis(hands, est)}<div class="card mt"><h3>Protokoll</h3><pre class="log">${esc(S.log.join('\n')) || '–'}</pre></div>`;
};

/** Zustand der Übernahme IndexedDB → SQLite in Worten (nur gespeicherte bzw. gemessene Werte). */
function migrationText(m) {
  if (m.state === 'failed') return `fehlgeschlagen (${m.stage}: ${m.error}) – IndexedDB in Gebrauch, erneuter Versuch beim nächsten Start`;
  if (m.state === 'none') return 'nicht nötig (keine IndexedDB-Daten)';
  const r = m.report || {};
  if (r.state === 'wiped') return 'Daten gelöscht – keine erneute Übernahme';
  if (r.state === 'none') return `nicht nötig (${r.reason || 'keine IndexedDB-Daten'})`;
  if (r.state === 'done') return `${m.state === 'done' ? 'in dieser Sitzung' : 'am'} ${dt(r.at)}: ${r.hands} Hände, ${r.profiles} Profile, ${r.hypotheses} Hypothesen geprüft und gleich (größte relative Abweichung ${r.maxRelDiff}); IndexedDB unverändert als Rückweg; Sicherung ${r.backup && r.backup.file ? r.backup.file : '–'}`;
  return m.state;
}

/** Datenbankdiagnose: Formate, Zählwerte, Zustand, letzte Prüfungen – nur gemessene bzw. gespeicherte Werte. */
async function dbDiagnosis(hands, est) {
  const b = S.mem.b;
  const safe = async (f, d = null) => { try { return await f(); } catch { return d; } };
  const storeVersion = await safe(() => b.getMeta('storeVersion'));
  const profiles = await safe(async () => (await b.allProfiles()).length);
  const hyps = await safe(async () => (await b.allHypotheses()).length);
  const persisted = await safe(() => (navigator.storage && navigator.storage.persisted ? navigator.storage.persisted() : null));
  const yn = (x) => (x == null ? 'unbekannt' : x ? 'ja' : 'nein');
  const rows = [
    ['Speicherort', S.backend],
    ['Speicherversion (gespeichert / Software)', `${storeVersion ?? '–'} / ${SCHEMA.store}${storeVersion != null && storeVersion !== SCHEMA.store ? ' – abweichend' : ''}`],
    ['Profilformat · Handformat', `${PROFILE_VERSION} · ${SCHEMA.hand}`],
    ['Hände · Profile · gespeicherte Hypothesen', `${hands} · ${profiles ?? '–'} · ${hyps ?? '–'}`],
    ['Belegung', est],
    ['Dauerhafte Speicherung vom Browser zugesichert', yn(persisted)],
    ['Sperre für mehrere Tabs (Web Locks)', yn(!!(navigator.locks && navigator.locks.request))],
    ['Schreibzähler (generation)', String(S.mem.generation ?? '–')],
    ['Beim Lesen übersprungene beschädigte Datensätze', String(S.mem.corrupt ? S.mem.corrupt.size : 0)],
    ['Sicherung vor einer Formatumstellung', S.preMigrationBackup ? 'vorhanden (herunterladbar)' : 'keine Umstellung in dieser Sitzung'],
    ...(S.migration ? [['Übernahme IndexedDB → SQLite (Desktop)', migrationText(S.migration)]] : []),
    ['Letzte Prüfung in dieser Sitzung', S.lastVerify ? `${dt(S.lastVerify.at)}: ${S.lastVerify.ok ? 'in Ordnung' : 'Abweichungen'} (${S.lastVerify.kind})` : 'noch nicht geprüft'],
  ];
  return `<div class="card mt"><h3>Datenbankdiagnose (Module D/I)</h3><div class="tablewrap"><table class="kv"><tbody>${rows.map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table></div>
    <div class="row"><button data-action="db-log">Speicherprotokoll anzeigen</button></div>
    ${S.dbLog ? `<h4>Letzte Einträge im Speicherprotokoll</h4>${S.dbLog.length ? `<ul class="plain">${[...S.dbLog].reverse().map((e) => `<li>${dt(e.ts)} · ${esc(e.kind)}${e.added != null ? ` · ${esc(e.added)} neu, ${esc(e.duplicates ?? 0)} Dubletten` : ''}${e.hands != null ? ` · ${esc(e.hands)} Hände` : ''}${e.lines != null ? ` · ${e.lines} Zeilen` : ''}</li>`).join('')}</ul>` : '<p class="note">leer</p>'}` : ''}
    <p class="note">„Integrität prüfen“ rechnet alle Profile aus den Rohdaten neu und vergleicht Prüfsummen, Index und Populationswerte; die Stichprobe prüft jedes fünfte Profil mit zufälligem Versatz.</p></div>`;
}

// ---------------------------------------------------------------- Systemübersicht und Modulübersicht A–K
VIEWS.system = async () => {
  const cap = (ok) => (ok ? '<span class="g0">ja</span>' : '<span class="g2">nein</span>');
  const a = activeConfig();
  const C = a.C || FALLBACK;
  const ml = a.ml;
  const mods = [
    ['A', 'Trainingsdaten, Regel-Engine, Import, Simulation (Gegnerfamilien)', 'implementiert; Import über „Datenverwaltung“', 'A_Trainingsdaten.md'],
    ['B', 'Computer Vision Research (offline auf eigenen Aufnahmen)', 'Forschungsmodul, bewusst nicht mit dem Coach verbunden', 'B_Computer_Vision_Research.md'],
    ['C', 'Mathematik: Handbewertung, Equity, Odds, Statistik, E-Werte', 'implementiert; Equity im Coach per Monte Carlo', 'C_Mathematical_Intelligence.md'],
    ['D', 'Gegnergedächtnis: Langzeit, Relevanz nach Pausen', `implementiert; ${S.backend}`, 'D_I_Gegnergedaechtnis_Datenbank.md'],
    ['E', 'Mustererkennung: Mustersuche, Hypothesen, gezielte Muster, Bruchpunkte', 'implementiert; Status in „Gegnergedächtnis“', 'E_Pattern_Recognition.md'],
    ['F', 'Machine Learning: Fold-Schätzung, Modellregister', `implementiert; ML-Modell ${ML_STATE_TEXT[ml.state] || ml.state}${ml.state === 'geladen' ? ` (${ml.version})` : ''}; ${a.pending ? 'Nutzung wird ermittelt' : a.mlActive ? 'von der Engine verwendet' : usedMl(a.cfg) ? 'für die nächste Entscheidung vorgesehen' : 'von der Engine nicht verwendet'}`, 'F_Machine_Learning.md'],
    ['G', `Strategie-Engine ${ENGINE_VERSION}`, a.pending ? 'Konfiguration wird ermittelt' : `aktiv: ${a.cfg.strategy} (${a.mlText}); vereinfachtes Modell (method „model“)`, 'G_Strategic_Intelligence.md'],
    ['H', 'Coach, Schnittstelle pai-events-v1, Oberfläche', 'implementiert (diese App)', 'H_Coach.md'],
    ['I', 'Datenbank: IndexedDB (Browser), SQLite (Node)', `Speicherversion ${SCHEMA.store}`, 'D_I_Gegnergedaechtnis_Datenbank.md'],
    ['J', 'Benchmark-Austauschformat und Referenzdatensatz', `Format ${SCHEMA.benchmark} und pai.benchmark/2 (Werkzeuge im Repository)`, 'J_Benchmark.md'],
    ['K', 'Qualitätssicherung: Unit-, Referenz-, Oberflächen- und Barrierefreiheitstests', 'Tests im Repository', 'K_Quality_Assurance.md'],
  ];
  return `<div class="grid">
    <div class="card"><h3>Versionen</h3><p>PAI ${esc(VERSION)} (Entwicklungsfassung) · Engine ${esc(ENGINE_VERSION)} · Speicher v${SCHEMA.store}</p><p>Worker: ${cap(!!S.worker)} · BroadcastChannel: ${cap(typeof BroadcastChannel === 'function')} · Sprachausgabe: ${cap(typeof speechSynthesis !== 'undefined')} (deutsche Stimme: ${cap(!!voiceDe())}) · IndexedDB: ${cap(!!globalThis.indexedDB)} · Web Locks: ${cap(!!(navigator.locks && navigator.locks.request))}</p></div>
    <div class="card"><h3>Technische Diagnose</h3><p>Strategie ${esc(a.pending ? '…' : a.cfg.strategy)} · ${esc(a.mlText)} · Profilformat ${PROFILE_VERSION} · Robustheitsregel ${esc(a.pending ? C.robustRule : a.cfg.robustRule)} · Re-Raise-Modell ${onoff(a.pending ? C.reraise : a.cfg.reraise)} · Kalibrierung ${esc(a.pending ? '–' : a.cfg.calibration || 'keine')} · ML-Ladezustand ${esc(S.mlInfo || (S.settings.useMl ? 'wird geladen' : 'aus'))}</p><p>Antwortzeit: ${(() => { const l = S.session.latency(); return l ? `Median ${Math.round(l.median)} ms, 95 % ${Math.round(l.p95)} ms` : 'noch keine Messung'; })()} · Ereignisse ${S.events} · Gedächtnis: ${esc(S.backend)}</p><p class="note">Letzte Meldungen: ${esc(S.log.slice(0, 3).join(' | ') || '–')}</p></div>
    <div class="card"><h3>Datenfluss</h3><p class="note">PokerTrainer (System A) → Ereignis „decision“ (eigene Karten + öffentliche Aktionen) → PAI (System B): eigene Regel-Engine spielt nach → Strategie-Engine im Worker → Anzeige/Sprache → Ereignis „acted“ → Nachbewertung → Ereignis „hand“ → Gegnergedächtnis. PAI sendet nichts zurück.</p></div>
  </div>
  ${configDiagnosis(a)}
  <div class="card mt"><h3>Modulübersicht A–K</h3><div class="tablewrap"><table><thead><tr><th>Modul</th><th>Aufgabe</th><th>Stand in dieser App</th><th class="expert-only">Dokumentation</th></tr></thead><tbody>${mods.map((m) => `<tr><td>${m[0]}</td><td>${esc(m[1])}</td><td>${esc(m[2])}</td><td class="expert-only"><code>docs/module/${esc(m[3])}</code></td></tr>`).join('')}</tbody></table></div>
  <p class="note">Zehn Pflichtpunkte je Modul (Zweck, Eingaben, Ausgaben, Schnittstellen, Abhängigkeiten, Verfahren mit Kennzeichnung exact/monte-carlo/model, Grenzen, Tests mit Ergebnis, Konfiguration, offene Punkte): Abschnitt „Pflichtangaben“ der jeweiligen Datei, Übersicht <code>docs/module/README.md</code>. Dokumentation, Testprotokolle und Quellcode: <a href="${REPO_URL}" target="_blank" rel="noopener">github.com/milkiasasmarome-eng/Assist</a></p></div>`;
};

/** Diagnose: verwendete Konfiguration vollständig (alle Felder von result.config, auch künftig hinzukommende) und die der nächsten Entscheidung. */
function configDiagnosis(a) {
  const last = a.last, next = a.next;
  if (!last && !next) return '<div class="card mt"><h3>Diagnose: verwendete Konfiguration</h3><div class="empty">Die Engine hat noch keine Konfiguration gemeldet.</div></div>';
  const keys = [...new Set([...Object.keys(last || {}), ...Object.keys(next || {})])];
  const cell = (o, k) => (!o ? '–' : !(k in o) ? '<span class="muted">nicht angegeben</span>' : esc(cfgValue(o[k])));
  return `<div class="card mt"><h3>Diagnose: verwendete Konfiguration (result.config)</h3><div class="tablewrap"><table class="kv"><thead><tr><th>Feld</th><th>letzte Entscheidung (result.config)</th><th>nächste Entscheidung (Engine)</th></tr></thead><tbody>
    ${keys.map((k) => `<tr><th scope="row"><code>${esc(k)}</code></th><td>${cell(last, k)}</td><td>${cell(next, k)}</td></tr>`).join('')}</tbody></table></div>
    <p class="note">${esc(last ? mlLabel(last) : 'noch keine Entscheidung')}${usedMl(last) || usedMl(next) ? ` · Modell ${esc(modelLabel(STANDARD))}` : ''} · Vorhersagefehler der ML-Brücke seit dem Laden (runtimeErrors, Prüfbefund N-5): ${Number.isFinite(a.ml.runtimeErrors) ? a.ml.runtimeErrors : '–'}. „ML aktiv“ erscheint nur, wenn die Engine bei der Entscheidung ein ML-Modell verwendet hat (fallback = aus, mlModel gesetzt); der Ladezustand des Modells allein genügt nicht (Prüfbefund B4). <code>targeted</code> zählt die belastbaren Muster der Gegner im Pot und gibt es nur je Entscheidung.</p></div>`;
}

// ---------------------------------------------------------------- Rendern und Ereignisse
/** Scrollbare Bereiche (breite Tabellen, Protokoll) per Tastatur erreichbar machen – nur wenn sie tatsächlich scrollen. */
function markScrollables() {
  const used = new Map();
  for (const el of document.querySelectorAll('#main .tablewrap, #main pre.log')) {
    const scrolls = el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
    if (!scrolls) { el.removeAttribute('tabindex'); el.removeAttribute('role'); el.removeAttribute('aria-label'); continue; }
    let h = el.previousElementSibling;
    while (h && !/^H[2-4]$/.test(h.tagName)) h = h.previousElementSibling;
    if (!h) h = el.closest('.card') && el.closest('.card').querySelector('h3');
    let label = `${h ? h.textContent.trim() : 'Tabelle'} (scrollbar)`;
    const n = (used.get(label) || 0) + 1; used.set(label, n);
    if (n > 1) label = `${label} ${n}`;
    el.tabIndex = 0; el.setAttribute('role', 'region'); el.setAttribute('aria-label', label);
  }
}
let renderSeq = 0;
async function render() {
  const seq = ++renderSeq;
  const v = S.settings.view;
  document.querySelectorAll('.tabs button').forEach((b) => { const sel = b.dataset.view === v; b.setAttribute('aria-selected', String(sel)); b.tabIndex = sel ? 0 : -1; });
  document.body.classList.toggle('expert', !!S.settings.expert);
  $('bExpert').textContent = 'Expertenansicht';
  $('bExpert').setAttribute('aria-pressed', String(!!S.settings.expert));
  updateCfgStatus();
  let html;
  try { html = await VIEWS[v](); } catch (e) { html = `<div class="card">Fehler in der Ansicht: ${esc(e.message)}</div>`; }
  if (seq !== renderSeq) return;
  // Fokus über das Neuzeichnen erhalten (Prüfrunde 3, M-10)
  const a = document.activeElement, main = $('main');
  const key = a && main.contains(a) ? (a.dataset.action ? `[data-action="${a.dataset.action}"]${a.dataset.key ? `[data-key="${CSS.escape(a.dataset.key)}"]` : ''}` : a.dataset.setting ? `[data-setting="${a.dataset.setting}"]` : null) : null;
  const tab = document.querySelector(`.tabs button[data-view="${v}"]`);
  main.setAttribute('aria-labelledby', tab ? tab.id : '');
  // unsichtbare Überschrift der Ansicht: Gliederung h1 → h2 (Ansicht) → h3 (Karten) für Screenreader
  main.innerHTML = `<h2 class="sr-only">${esc(tab ? tab.textContent : v)}</h2>${html}`;
  lastRender = Date.now();
  markScrollables();
  if (key) { const el = main.querySelector(key); if (el) el.focus(); }
}

// 0.6.0 (R3): Sicherungen und Trainer-Sicherungen vor dem Lesen begrenzen (400 MB, unterhalb der Textgrenze); größere Bestände über
// Handhistorien (JSON Lines, in Teilen) übertragen
const MAX_JSON_FILE = 400 * 1048576;
async function readFile(input) { const f = input.files && input.files[0]; if (!f) return null; if (f.size > MAX_JSON_FILE) throw new Error(`Datei zu groß (${Math.round(f.size / 1048576)} MB; höchstens ${MAX_JSON_FILE / 1048576} MB)`); return { name: f.name, json: JSON.parse(await f.text()) }; }
function download(name, obj) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(obj)], { type: 'application/json' }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

async function onAction(el) {
  const act = el.dataset.action;
  try {
    if (act === 'demo') {
      // S6: Beispielsituation aus dem Programmpaket (keine Live-Daten); während einer Aufnahme wie alle Empfehlungen gesperrt
      if (recordingActive()) throw new Error('Während einer Bildschirmaufzeichnung keine Empfehlungen, auch nicht für Beispiele');
      const fx = await (await fetch('../tests/fixtures/pt-events.json')).json();
      const e = fx.decisions[Math.floor(Math.random() * fx.decisions.length)].event;
      await S.session.onEvent({ ...e, decisionId: `beispiel-${Date.now()}` });
    } else if (act === 'speak-test') { const old = S.settings.speech; S.settings.speech = true; speak('Raise auf zweieinhalb Big Blinds.'); S.settings.speech = old; }
    else if (act === 'mem-select') { S.memSel = el.dataset.key; render(); }
    else if (act === 'review-accept' || act === 'review-discard') {
      const r = await S.mem.resolveReview(el.dataset.id, act === 'review-accept' ? 'accept' : 'discard');
      S.playersCache = null; note(`Prüfliste: ${r.id} ${r.action === 'accept' ? `übernommen (${r.added} neu)` : 'verworfen'}`); render();
    }
    else if (act === 'mem-delete') {
      if (!confirm(`Spieler ${el.dataset.key} löschen? Profil und Hypothesen werden entfernt, in den Rohdaten wird er pseudonymisiert. Das lässt sich nicht rückgängig machen.`)) return;
      const r = await S.mem.deletePlayer(el.dataset.key); S.playersCache = null; S.targetCache.clear(); S.trendCache.clear(); S.changeCache.clear(); note(`Spieler gelöscht (${r.hands} Hände pseudonymisiert)${r.warning ? ` – ${r.warning}` : ''}`); S.memSel = null; await reprimeMl(); render();
    } else if (act === 'export-premig') { download(`pai-sicherung-vor-migration-${new Date().toISOString().slice(0, 10)}.json`, S.preMigrationBackup); note('Sicherung vor der Umstellung heruntergeladen'); }
    else if (act === 'export') { download(`pai-sicherung-${new Date().toISOString().slice(0, 10)}.json`, await S.mem.exportBackup()); note('Sicherung erstellt'); }
    else if (act === 'verify') { const r = await S.mem.verify(); const text = r.ok ? `In Ordnung: ${r.hands} Hände, Profile und Index stimmen mit den Rohdaten überein.` : `Abweichungen: ${JSON.stringify({ hash: r.hashErrors.length, ungültig: r.invalid.length, profile: r.profileMismatches.length, fehlend: r.missingProfiles.length, index: r.indexErrors.length, population: r.populationMismatch })}`; S.lastVerify = { at: Date.now(), ok: r.ok, kind: 'vollständig', text }; $('verifyOut').textContent = text; }
    else if (act === 'verify-sample') { const r = await S.mem.verifySample({ every: 5 }); const text = r.ok ? `Stichprobe in Ordnung: ${r.sampled} von ${r.profiles} Profilen (Versatz ${r.offset}) aus ${r.hands} Händen neu berechnet und gleich.` : `Stichprobe mit Abweichungen: ${r.mismatches.length} Profile, ${r.indexErrors.length} Indexfehler, ${r.corrupt.length} beschädigte Hände.`; S.lastVerify = { at: Date.now(), ok: r.ok, kind: 'Stichprobe', text }; $('verifyOut').textContent = text; }
    else if (act === 'wipe') {
      if (!confirm('Alle PAI-Daten in diesem Browser löschen (Gegnergedächtnis, Coach-Verlauf, Einstellungen)? Vorher eine Sicherung herunterladen. Nicht rückgängig zu machen.')) return;
      if (S.mem.b.kind === 'sqlite-desktop') { // SQLite leeren, Sicherungsdatei der Übernahme entfernen, keine erneute Übernahme
        await S.mem.clearAll(); await S.mem.b.compact(); await S.mem.b.removeBackups();
        await S.mem.b.setMigrationState({ state: 'wiped', at: Date.now() });
      }
      try { await S.mem.close(); } catch { /* bereits geschlossen */ }
      await deleteDatabase(); try { localStorage.removeItem('pai-settings'); localStorage.removeItem(OVERLAY_KEY); } catch { /* egal */ } location.reload();
    } else if (act === 'db-log') { S.dbLog = await S.mem.b.getLog(10); render();
    } else if (act === 'ml-verify') {
      const r = await call('ml-verify', {});
      S.mlVerify = { at: Date.now(), list: r.verify, local: r.local, cfg: r.cfgVerify || null };
      note(`Modellregister geprüft: ${r.verify.filter((x) => x.ok).length}/${r.verify.length} Versionen ladbar`);
      render();
    } else if (act === 'ml-rollback') {
      const r = await call('ml-rollback', {});
      saveOverlay({ files: r.overlay, at: Date.now(), from: r.rollback.from, to: r.rollback.to });
      S.mlVerify = null;
      note(`Rückkehr zur validierten Version ${r.rollback.to} (vorher ${r.rollback.from}), nur in diesem Browser${r.rollback.skipped.length ? `; übersprungen: ${r.rollback.skipped.map((x) => x.id).join(', ')}` : ''}`);
      if (!S.settings.useMl) await call('ml', { on: false });
      await loadRegistry(); render();
    } else if (act === 'ml-reset') {
      saveOverlay(null);
      await call('ml', { on: S.settings.useMl, overlay: null });
      S.mlVerify = null;
      note('Veröffentlichtes Modellregister wieder in Verwendung');
      await loadRegistry(); render();
    }
  } catch (e) { note(`Fehler: ${e.message}`); alert(`Fehler: ${e.message}`); }
}

/** Salz für die Pseudonymisierung beim Import: einmal je Browser zufällig erzeugt, damit dieselbe Person über mehrere Importe dasselbe Pseudonym erhält. */
function importSalt() {
  try {
    let s = localStorage.getItem('pai-import-salt');
    if (!s) { s = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join(''); localStorage.setItem('pai-import-salt', s); }
    return s;
  } catch { return [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join(''); }
}

async function onFile(el) {
  const act = el.dataset.action;
  if (act === 'import-jsonl') return onImportJsonl(el);
  if (act === 'import-pokerth') return onImportPokerTh(el);
  try {
    const f = await readFile(el); if (!f) return;
    if (act === 'import-pt') {
      const { hands, errors, meta } = needAdapter(ADP.pt).fromPokerTrainerBackup(f.json, { file: f.name });
      const r = await S.mem.ingest(hands);
      S.playersCache = null;
      note(`Import ${f.name}: ${r.added} neu, ${r.duplicates} Dubletten${xs(r)}, ${r.conflicts.length} Konflikte (gleiche ID, anderer Inhalt – nicht übernommen), ${r.rejected.length + errors.length} abgelehnt${r.undecidable?.length ? `, ${r.undecidable.length} nicht abschließend validierbar (zurückgestellt)` : ''}${meta.trainingSkipped ? `, ${meta.trainingSkipped} Trainingshände nicht übernommen` : ''}`);
      if (S.settings.useMl && r.added) call('observe', { hands: acceptedHands(hands, r), selfKey: SELF_KEY }).catch(() => {});
    } else if (act === 'import-pai') { const r = await S.mem.importBackup(f.json); note(`PAI-Sicherung wiederhergestellt: ${r.hands} Hände`); await reprimeMl(); }
    else if (act === 'replay-file') {
      const { hands } = needAdapter(ADP.pt).fromPokerTrainerBackup(f.json, { file: f.name });
      S.replay = { running: true, progress: 0 }; render();
      const r = await call('replay', { hands: hands.filter((h) => h.hero != null && h.heroCards), samples: 600 }, (p) => { S.replay.progress = p; render(); });
      S.replay = { rows: r.rows }; note(`Nachanalyse: ${r.rows.length} Entscheidungen`);
    }
  } catch (e) { note(`Fehler: ${e.message}`); alert(`Fehler: ${e.message}`); if (S.replay && S.replay.running) S.replay = null; }
  render();
}

/** PokerTH-Handprotokoll (Betriebsart A, 0.5.1): Datei vom Nutzer gewählt; der Hauptprozess liest die Tabellen, hier Umwandlung und
 * Regelprüfung je Hand (src/data/adapters/pokerth-log.js). Herkunft je Hand: Namensraum pokerth-log, Datei-Prüfsumme, Spiel, Hand. */
async function onImportPokerTh(el) {
  const file = el.files && el.files[0]; if (!file) return;
  try {
    if (!(globalThis.paiDesktop && globalThis.paiDesktop.pokerth)) throw new Error('PokerTH-Protokolle können nur in der Desktop-Anwendung gelesen werden');
    const r = await globalThis.paiDesktop.pokerth.read(new Uint8Array(await file.arrayBuffer()));
    if (!r || !r.ok) throw new Error(r && r.error || 'Lesefehler');
    const { fromPokerThLog, POKERTH_NS } = needAdapter(ADP.pth);
    // 0.6.0 (8.2): eigener Spieler muss feststehen (Name oder ausdrücklich „keiner“), sonst flössen eigene Daten als Gegnerverhalten ein
    const selfName = (S.settings.selfPokerTh || '').trim();
    if (!selfName && !S.settings.selfPokerThNone) throw new Error('Bitte zuerst den eigenen Spielernamen in PokerTH angeben oder „ich bin kein Spieler“ wählen');
    const names = new Set(r.rows.players.map((p) => String(p.Player)));
    if (selfName && !names.has(selfName)) throw new Error(`Eigener Name „${selfName}“ kommt in der Datei nicht vor (Namen: ${[...names].slice(0, 8).join(', ')})`);
    // Zeit (D3): Sitzungsbeginn ist Ortszeit ohne Zone; ts dient nur der Reihenfolge, die Hände tragen source.time.kind = 'sequence'
    const t0 = Date.parse(`${r.rows.session[0]?.Date}T${r.rows.session[0]?.Time || '00:00:00'}`);
    const { accepted, rejected } = fromPokerThLog(r.rows, { fileSha256: r.rows.fileSha256, baseTs: Number.isFinite(t0) ? t0 : 0, selfName: selfName || null });
    const m = await S.mem.ingest(accepted);
    S.playersCache = null;
    note(`PokerTH-Protokoll ${file.name}: ${accepted.length} Hände regelgeprüft, ${m.added} neu, ${m.duplicates} Dubletten${xs(m)}, ${rejected.length} abgelehnt${rejected.length ? ` (z. B. ${rejected[0].reasons[0]})` : ''}. Herkunft: ${POKERTH_NS}.`);
    if (S.settings.useMl && m.added) call('observe', { hands: acceptedHands(accepted, m), selfKey: SELF_KEY }).catch(() => {});
  } catch (e) { note(`Fehler: ${e.message}`); alert(`Fehler: ${e.message}`); }
  el.value = '';
  render();
}

async function onImportJsonl(el) {
  const out = document.getElementById('importOut');
  const file = el.files && el.files[0]; if (!file) return;
  try {
    if (!document.getElementById('impAuth').checked) throw new Error('Bitte zuerst bestätigen, dass diese Handdaten analysiert werden dürfen.');
    const pseud = document.getElementById('impPseud').checked, dry = document.getElementById('impDry').checked;
    const r = await importHistory(S.mem, new Uint8Array(await file.arrayBuffer()), { authorized: true, file: file.name, dryRun: dry, salt: pseud ? importSalt() : null, purpose: 'Import über die Oberfläche' });
    S.playersCache = null;
    const msg = `${dry ? 'Prüflauf' : 'Import'} ${pseud ? '(pseudonymisiert)' : file.name}: ${r.lines} Zeilen, ${r.valid} gültig, ${r.invalid} abgelehnt` +
      (dry ? `, davon bereits gespeichert ${r.alreadyStored}` : `, ${r.added} neu, ${r.duplicates} Dubletten, ${r.conflicts.length} Konflikte`) + ` · Prüfsumme ${r.fileSha256.slice(0, 12)}`;
    note(msg);
    if (!dry && r.added) await reprimeMl();
    if (out) out.innerHTML = `${esc(msg)}${r.warnings.length ? `<br>Hinweise: ${esc(r.warnings.join('; '))}` : ''}${r.errors.length ? `<br>Abgelehnt (erste ${Math.min(5, r.errors.length)}): ${esc(r.errors.slice(0, 5).map((e) => `${e.line ? `Zeile ${e.line}` : e.id}: ${e.error}`).join(' · '))}` : ''}`;
  } catch (e) { note(`Fehler: ${e.message}`); if (out) out.textContent = `Fehler: ${e.message}`; }
}

function onSetting(el) {
  const k = el.dataset.setting;
  S.settings[k] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? Number(el.value) : el.value;
  saveSettings();
  if (k === 'useMl') (S.settings.useMl ? primeMl() : call('ml', { on: false }).then((r) => { S.mlInfo = r.ml; })).then(() => render()).catch((e) => note(e.message));
  if (k === 'speech' && !S.settings.speech) cancelSpeech();
}

async function main() {
  $('ver').textContent = `${VERSION}`;
  startWorker();
  await initAdapters();
  // ML-Modell gleich beim Start laden, damit Strategie und Rückfall von Anfang an feststehen (nicht erst bei der ersten Entscheidung)
  const ov = loadOverlay();
  const mlReady = call('ml', { on: S.settings.useMl, overlay: ov ? ov.files : null }).catch((e) => { S.mlStatus = { state: 'nicht verfügbar', reason: e.message, version: null, source: null }; note(`ML-Modell: ${e.message}`); });
  await openMemory();
  primeMl().then(() => render()).catch(() => {});
  initSession();
  try { S.session.restore(await S.mem.b.getMeta('coachSnapshot')); } catch { /* ohne frühere Daten */ }
  listen();
  document.querySelector('.tabs').addEventListener('click', (e) => { const b = e.target.closest('button[data-view]'); if (!b) return; S.settings.view = b.dataset.view; saveSettings(); render(); });
  document.querySelector('.tabs').addEventListener('keydown', (e) => {
    const tabs = [...document.querySelectorAll('.tabs button')], i = tabs.findIndex((t) => t.dataset.view === S.settings.view);
    let n = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
    else if (e.key === 'Home') n = tabs[0];
    else if (e.key === 'End') n = tabs[tabs.length - 1];
    if (!n) return;
    S.settings.view = n.dataset.view; saveSettings(); render().then(() => n.focus()); e.preventDefault();
  });
  $('bExpert').addEventListener('click', () => { S.settings.expert = !S.settings.expert; saveSettings(); render(); });
  if (S.storageError) S.settings.view = S.settings.view || 'dashboard';
  $('main').addEventListener('click', (e) => { const el = e.target.closest('[data-action]'); if (el && el.tagName !== 'INPUT') onAction(el); });
  $('main').addEventListener('change', (e) => { const el = e.target; if (el.dataset.setting) onSetting(el); else if (el.dataset.action && el.type === 'file') onFile(el); });
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.onvoiceschanged = () => { if (S.settings.view === 'system') render(); };
  let rz = null;
  window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(markScrollables, 200); });
  updateStatus();
  render();
  loadVergleich().then(() => { if (['ml', 'versions'].includes(S.settings.view)) render(); });
  mlReady.then(() => render());
  window.__pai = S; // für automatisierte Oberflächentests
}
main();

// Umschalter Betriebsart B (Modul 11)
document.getElementById('bModeB')?.addEventListener('click', async () => {
  const on = readModes().active === MODE_B;
  if (DESK) {
    const r = await DESK.modes.set(on ? null : 'B').catch((e) => ({ ok: false, reason: e.message }));
    if (r && r.status) deskStatus = r.status;
    if (r && !r.ok) note(`Betriebsart nicht geändert: ${r.reason}`);
    updateStatus();
    return;
  }
  try { if (on) localStorage.removeItem(MODES_KEY); else localStorage.setItem(MODES_KEY, JSON.stringify({ format: MODES_FORMAT, active: MODE_B })); } catch { /* ohne Speicher bleibt B aus */ }
  updateStatus();
});
updateStatus();
