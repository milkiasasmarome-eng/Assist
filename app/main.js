// PAI – Analyseoberfläche (Modul H/UI). Läuft vollständig im Browser; Daten bleiben in diesem Browserprofil (IndexedDB).
// Der Coach erhält Spielsituationen ausschließlich über die Ereignis-Schnittstelle des PokerTrainers ("pai-events-v1").
import { OpponentMemory } from '../src/memory/memory.js';
import { IndexedDbBackend } from '../src/memory/backends/indexeddb.js';
import { MemoryBackend } from '../src/memory/backends/memory.js';
import { fromPokerTrainerBackup } from '../src/data/adapters/pokertrainer.js';
import { CoachSession, CHANNEL, TARGET_MS, situationKey } from '../src/coach/session.js';
import { opponentKeys, bridgeHandToPai } from '../src/coach/compute.js';
import { ENGINE_VERSION, MODEL_NOTE } from '../src/strategy/engine.js';
import { VERSION, SCHEMA } from '../src/core/version.js';
import { cardStr } from '../src/core/cards.js';
import { extractHand } from '../src/memory/extract.js';
import { PROFILE_VERSION } from '../src/memory/profile.js';
import { STANDARD } from '../src/strategy/config.js';
import { CALIBRATION_DATA } from '../src/strategy/calibration.js';
import { targetedIncremental } from '../src/patterns/targeted.js';
import { importHistory } from '../src/memory/import-history.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (x, d = 2) => (x == null || !Number.isFinite(x) ? '–' : x.toFixed(d).replace('.', ','));
const pct = (x, d = 0) => (x == null || !Number.isFinite(x) ? '–' : `${(x * 100).toFixed(d).replace('.', ',')} %`);
const signed = (x, d = 2) => (x == null || !Number.isFinite(x) ? '–' : `${x >= 0 ? '+' : ''}${num(x, d)}`);
const cardsHtml = (cs) => cs.map((c) => { const s = cardStr(c); return `<span class="s-${s[1]}">${esc(s[0])}${{ c: '♣', d: '♦', h: '♥', s: '♠' }[s[1]]}</span>`; }).join(' ');
const dt = (ts) => (ts ? new Date(ts).toLocaleString('de-DE') : '–');
const NS = 'pokertrainer';
const SELF_KEY = `${NS}/hero`;
const PT_URL = 'https://milkiasasmarome-eng.github.io/pokertrainer/';

// ---------------------------------------------------------------- Einstellungen (nur Komfort, pro Browser)
const VIEWS_LIST = ['dashboard', 'coach', 'analyse', 'memory', 'ml', 'data', 'system'];
/** ML-Fold-Schätzung im Worker tatsächlich geladen (nicht „aus“, nicht „nicht verfügbar“). */
const mlActive = () => !!(S.mlInfo && S.mlInfo !== 'aus' && !S.mlInfo.startsWith('nicht verfügbar') && S.settings.useMl);
const DEFAULTS = { expert: false, speech: false, rate: 1.05, mode: 'robust', samples: 1500, useMl: true, view: 'dashboard' }; // useMl: Standard nach K8 im Abschlusstest 0.3.0 (docs/STRATEGIE_BERICHT_0.3.md)
function loadSettings() {
  let st;
  try { st = { ...DEFAULTS, ...JSON.parse(localStorage.getItem('pai-settings') || '{}') }; } catch { st = { ...DEFAULTS }; }
  // ungeprüfte Werte aus dem Speicher begrenzen (Prüfrunde 3, N-7)
  if (!['robust', 'base', 'adaptive'].includes(st.mode)) st.mode = 'robust';
  st.samples = Math.min(20000, Math.max(200, Number(st.samples) || 1500));
  st.rate = Math.min(1.5, Math.max(0.7, Number(st.rate) || 1.05));
  if (!VIEWS_LIST.includes(st.view)) st.view = 'dashboard';
  for (const k of ['expert', 'speech', 'useMl']) st[k] = !!st[k];
  return st;
}
function saveSettings() { try { localStorage.setItem('pai-settings', JSON.stringify(S.settings)); } catch { /* ohne Speicher weiter */ } }

const S = { settings: loadSettings(), mem: null, backend: '–', storageError: null, session: null, worker: null, lastEventAt: null, events: 0, replay: null, mlInfo: null, registry: null, log: [], playersCache: null, targetCache: new Map(), trendCache: new Map() };
const DB_NAME = 'pai-memory';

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
  const onBeforeMigration = (backup) => { S.preMigrationBackup = backup; };
  try { S.mem = await OpponentMemory.open(new IndexedDbBackend(DB_NAME), { onBeforeMigration }); S.backend = 'IndexedDB (dieser Browser)'; S.storageError = null; }
  catch (e) {
    // Nicht still weiterarbeiten (Prüfrunde 3, H-1): Fehler sichtbar, Daten werden NICHT dauerhaft gespeichert
    S.storageError = e.message;
    S.mem = await OpponentMemory.open(new MemoryBackend());
    S.backend = 'nur Arbeitsspeicher – Daten gehen beim Schließen verloren';
    note(`Speicher konnte nicht geöffnet werden: ${e.message}`);
  }
}
/** Datenbank dieses Browsers vollständig löschen (auch wenn sie sich nicht öffnen lässt). */
function deleteDatabase() {
  return new Promise((res, rej) => { const r = indexedDB.deleteDatabase(DB_NAME); r.onsuccess = () => res(); r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('Datenbank ist in einem anderen Tab geöffnet – diesen bitte schließen')); });
}

/** Belastbare Schlussfolgerungen der gezielten Muster je Gegner (aus Rohdaten, inkrementell fortgeschrieben; C-6). */
async function targetedOf(key) { return targetedIncremental(S.mem, key, S.targetCache); }
async function compute(ev, opts = {}) {
  const profiles = {}, hypotheses = {};
  for (const k of opponentKeys(ev, NS)) {
    const p = await S.mem.rawProfile(k);
    if (!p) continue;
    profiles[k] = p;
    const t = await targetedOf(k, p.hands);
    if (Object.keys(t.conclusions).length) hypotheses[k] = t.conclusions;
  }
  const r = await call('decide', { event: ev, profiles, hypotheses, mode: S.settings.mode, samples: S.settings.samples, useMl: S.settings.useMl, extraTo: opts.extraTo || null });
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
    const hands = (await S.mem.exportBackup()).payload.hands.map((x) => x.hand);
    const r = await call('ml', { on: true, hands, selfKey: SELF_KEY });
    S.mlInfo = r.ml;
  } catch (e) { note(`ML-Vorbereitung: ${e.message}`); }
}
/** Nach Löschen, Wiederherstellen oder Stapelimport: ML-Profile verwerfen und aus dem Gedächtnis neu aufbauen (abgeleitete Daten). */
async function reprimeMl() { if (!S.settings.useMl) return; try { await call('ml', { on: false }); } catch { /* Worker neu */ } await primeMl(); }
/** Nur tatsächlich übernommene Hände an die ML-Brücke (keine abgelehnten oder konfliktbehafteten; Dubletten zählt sie nicht doppelt). */
const acceptedHands = (hands, r) => { const bad = new Set([...r.rejected, ...r.conflicts].map((x) => x && x.id)); return hands.filter((h) => !bad.has(h.id)); };

async function onHand(record) {
  let h;
  try { h = bridgeHandToPai(record); } catch (e) { note(`Hand abgelehnt: ${e.message}`); return; }
  const r = await S.mem.ingest([h]);
  if (r.rejected.length) note(`Hand abgelehnt: ${r.rejected[0].error}`);
  if (r.conflicts.length) note(`Hand ${h.id}: Konflikt mit gespeicherter Fassung (nicht übernommen)`);
  S.playersCache = null;
  if (S.settings.useMl && r.added) call('observe', { hands: [h], selfKey: SELF_KEY }).catch(() => {});
}
// Hinweis: der Zwischenspeicher der gezielten Muster ist an die Handzahl des Profils gebunden (wird so automatisch erneuert).

function initSession() {
  S.session = new CoachSession({ compute, speak, cancelSpeech, onHand, onUpdate: () => { scheduleSave(); announce(); if (['coach', 'dashboard', 'analyse', 'memory'].includes(S.settings.view)) renderSoon(); } });
}

function listen() {
  if (typeof BroadcastChannel !== 'function') { $('bridgeStatus').textContent = 'Schnittstelle: vom Browser nicht unterstützt'; return; }
  const ch = new BroadcastChannel(CHANNEL);
  ch.onmessage = (e) => { S.lastEventAt = Date.now(); S.events++; updateStatus(); S.session.onEvent(e.data).catch((err) => note(`Ereignis: ${err.message}`)); };
  setInterval(updateStatus, 5000);
}
function updateStatus() {
  const el = $('bridgeStatus');
  const age = S.lastEventAt ? (Date.now() - S.lastEventAt) / 1000 : null;
  el.textContent = age == null ? 'Schnittstelle: wartet auf den PokerTrainer' : age < 120 ? `Schnittstelle: aktiv (${S.events} Ereignisse)` : `Schnittstelle: zuletzt vor ${Math.round(age / 60)} min`;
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
  if (!S.playersCache) S.playersCache = (await S.mem.players({ ns: NS })).filter((p) => !p.self && p.key !== SELF_KEY);
  return S.playersCache;
}
const wrap = (table) => `<div class="tablewrap">${table}</div>`;

// ---------------------------------------------------------------- Ansichten
const VIEWS = {};

VIEWS.dashboard = async () => {
  const players = await playersList();
  const hands = await S.mem.b.countHands();
  const lat = S.session.latency();
  const prof = S.session.errorProfile();
  const graded = prof.reduce((a, e) => a + e.n, 0);
  const loss = graded ? prof.reduce((a, e) => a + e.lossSum, 0) / graded : null;
  const empty = !hands && !S.session.history.length;
  return `
  ${S.storageError ? `<div class="card alert" role="alert"><h3>Speicher nicht verfügbar</h3><p>Das Gegnergedächtnis dieses Browsers ließ sich nicht öffnen: ${esc(S.storageError)}. PAI arbeitet nur im Arbeitsspeicher; neue Daten gehen beim Schließen verloren.</p><p>Abhilfe unter „Datenverwaltung“: Datenbank dieses Browsers löschen und neu beginnen (vorhandene Sicherungen danach wieder einspielen).</p></div>` : ''}
  ${empty ? `<div class="card"><h3>Erste Schritte</h3><ol>
    <li>PokerTrainer öffnen: <a href="${PT_URL}" target="_blank" rel="noopener">${PT_URL}</a> (gleiche Website wie diese Seite).</li>
    <li>Dort unter Einstellungen „PAI-Schnittstelle“ einschalten (ab PokerTrainer 2.1.0; diese Version ist derzeit eine Entwicklungsfassung und noch nicht veröffentlicht).</li>
    <li>Diese Seite offen lassen: PAI rechnet jede deiner Entscheidungen selbst und lernt die Gegner aus abgeschlossenen Händen.</li>
  </ol><p class="note">Ohne Trainer zum Ausprobieren: Ansicht „Coach“ → „Beispielsituation analysieren“.</p></div>` : ''}
  <div class="grid">
    <div class="card"><h3>Gegnergedächtnis</h3><div class="big">${hands}</div><div class="muted">Hände · ${players.length} Gegner</div></div>
    <div class="card"><h3>Coach-Entscheidungen</h3><div class="big">${S.session.stats.decisions}</div><div class="muted">${S.session.stats.shown} angezeigt · ${S.session.stats.stale} veraltet verworfen</div></div>
    <div class="card"><h3>Mittlerer EV-Verlust</h3><div class="big">${loss == null ? '–' : `${num(loss)} BB`}</div><div class="muted">${graded} bewertete Entscheidungen (eigene Nachbewertung)</div></div>
    <div class="card"><h3>Antwortzeit</h3><div class="big">${lat ? `${Math.round(lat.p95)} ms` : '–'}</div><div class="muted">${lat ? `95-%-Quantil, Median ${Math.round(lat.median)} ms, ${pct(lat.withinTarget)} ≤ ${TARGET_MS / 1000} s` : 'noch keine Messung'}</div></div>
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
    else main = recommendationCard(cur);
  }
  const rows = [...H].reverse().slice(0, 30).map((h) => `<tr class="${h.status === 'veraltet' || h.status === 'gehandelt' ? 'stale' : ''}"><td>${esc(h.status)}</td><td>${h.view ? esc(situationKey(h.view)) : '–'}</td><td>${h.result ? esc(h.result.best.label) : '–'}</td><td>${h.grade ? esc(h.grade.matched) : h.chosen ? esc(h.chosen.t) : '–'}</td><td class="g${h.grade ? h.grade.level : ''}">${h.grade ? esc(h.grade.grade) : '–'}</td><td class="num">${h.grade ? num(h.grade.lossBB) : '–'}</td><td class="num">${h.latencyMs != null ? Math.round(h.latencyMs) : '–'}</td></tr>`).join('');
  return `<div class="row"><label><input type="checkbox" data-setting="speech" ${S.settings.speech ? 'checked' : ''}> Sprachausgabe</label>
    <label class="expert-only">Tempo <input type="range" min="0.7" max="1.5" step="0.05" data-setting="rate" value="${S.settings.rate}"></label>
    <label>Modell <select data-setting="mode"><option value="robust" ${S.settings.mode === 'robust' ? 'selected' : ''}>robust (Standard)</option><option value="base" ${S.settings.mode === 'base' ? 'selected' : ''}>nur Basismodell</option><option value="adaptive" ${S.settings.mode === 'adaptive' ? 'selected' : ''}>adaptiv ohne Robustheitsprüfung</option></select></label>
    <button data-action="speak-test">Sprache testen</button><button data-action="demo">Beispielsituation</button></div>
    ${main}
    <div class="card mt"><h3>Verlauf (eigene Nachbewertung)</h3>${rows ? `<div class="tablewrap"><table><thead><tr><th>Status</th><th>Situation</th><th>Empfehlung</th><th>Gewählt</th><th>Bewertung</th><th class="num">EV-Verlust (BB)</th><th class="num">ms</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<div class="empty">Noch kein Verlauf.</div>'}</div>`;
};

function recommendationCard(h) {
  const r = h.result, v = h.view, stale = h.status === 'veraltet' || h.status === 'gehandelt';
  const bestKey = (o) => o.type === r.best.type && (o.to ?? null) === (r.best.to ?? null);
  const opts = r.options.map((o) => `<tr class="${bestKey(o) ? 'best' : ''}"><td>${esc(o.label)}</td><td class="num">${signed(o.evBase)}</td><td class="num expert-only">± ${num(1.96 * o.seBase)}</td><td class="num">${o.evAdaptive == null ? '–' : signed(o.evAdaptive)}</td><td class="num expert-only">${o.evAdaptiveLo == null ? '–' : `${signed(Math.min(o.evAdaptiveLo, o.evAdaptiveHi))} … ${signed(Math.max(o.evAdaptiveLo, o.evAdaptiveHi))}`}</td><td class="num">${o.foldProb == null ? '–' : pct(o.foldProb)}</td><td class="num expert-only">${o.raiseProb == null ? '–' : pct(o.raiseProb)}</td></tr>`).join('');
  const a = r.adaptation;
  return `<div class="card ${stale ? 'stale' : ''}">
    <h3>${h.status === 'gehandelt' ? `Vergangen – du hast gehandelt${h.grade ? ` (${esc(h.grade.grade)}, EV-Verlust ${num(h.grade.lossBB)} BB)` : ''}` : h.status === 'veraltet' ? 'Veraltet – du hast gehandelt, bevor die Berechnung fertig war' : 'Empfehlung'} · ${esc(situationKey(v))} · ${Math.round(h.latencyMs)} ms</h3>
    ${stale ? '<p class="stalebadge">Nicht mehr aktuell</p>' : ''}
    <div class="row"><span class="cards">${cardsHtml(v.hole)}</span>${v.board.length ? `<span class="muted">Board</span> <span class="cards">${cardsHtml(v.board)}</span>` : ''}</div>
    <div class="rec">${esc(r.best.label)}</div>
    <div class="row"><span class="chip">Equity ${pct(r.equity.value)} ± ${pct(1.96 * r.equity.se, 1)}</span>${r.potOdds ? `<span class="chip">nötig ${pct(r.potOdds.breakEven)}</span>` : ''}<span class="chip">Pot ${num(v.legal.pot / v.bb, 1)} BB</span><span class="chip">${r.inPosition ? 'in Position' : 'out of Position'}</span><span class="chip">${a.applied ? 'an Gegner angepasst' : 'Basismodell'}</span></div>
    <p>${esc(S.settings.expert ? r.text.long : r.text.long.split('. ').slice(0, 3).join('. ') + '.')}</p>
    <div class="tablewrap"><table><thead><tr><th>Option</th><th class="num">EV Basis (BB)</th><th class="num expert-only">95 % MC</th><th class="num">EV adaptiv</th><th class="num expert-only">Unsicherheit (lo … hi)</th><th class="num">alle folden</th><th class="num expert-only">Re-Raise</th></tr></thead><tbody>${opts}</tbody></table></div>
    <p class="note">${esc(MODEL_NOTE)} Anpassung: ${esc(a.reason)}${a.applied ? ` (Vorteil ${num(a.benefit / v.bb)} BB)` : ''}. Fold-Wahrscheinlichkeiten ${r.config && r.config.calibration ? 'kalibriert' : 'unkalibriert'}; Re-Raises ${r.config && r.config.reraise ? 'modelliert' : 'nicht modelliert'}${r.config && r.config.targeted ? `; ${r.config.targeted} belastbare(s) Muster berücksichtigt` : ''}.${mlActive() ? '' : ' Achtung: ohne ML-Fold-Schätzung erreichte die Strategie 0.3.0 in den Abschlusstests höchstens das Niveau des Referenz-Bots des Simulators (Strategie-Bericht 0.3.0).'}</p>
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
  if (rp && rp.running) rep += `<progress max="100" value="${Math.round(rp.progress * 100)}"></progress><p>Nachanalyse läuft …</p>`;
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
    <div class="card mt"><h3>Nachanalyse einer Trainings-Sicherung</h3><div class="row"><input type="file" accept="application/json,.json" data-action="replay-file"></div>${rep}</div>`;
};

const KEY_STATS = ['vpip', 'pfr', 'threeBet', 'foldTo3Bet', 'cbetFlop', 'foldToCbetFlop', 'wtsd', 'afq'];
VIEWS.memory = async () => {
  const players = [...(await playersList())].sort((a, b) => b.hands - a.hands);
  if (!players.length) return '<div class="card empty">Noch keine Gegner. Hände kommen über die Schnittstelle oder per Import (Datenverwaltung).</div>';
  const sel = S.memSel && players.find((p) => p.key === S.memSel) ? S.memSel : players[0].key;
  const pv = await S.mem.profile(sel, { detail: true, now: Date.now() });
  const name = (p) => Object.entries(p.names || {}).sort((a, b) => b[1] - a[1])[0]?.[0] || p.key;
  const list = players.slice(0, 200).map((p) => `<tr class="${p.key === sel ? 'best' : ''}"><td><button class="ghost" data-action="mem-select" data-key="${esc(p.key)}">${esc(name(p))}</button></td><td class="num">${p.hands}</td><td>${dt(p.lastSeen)}</td></tr>`).join('');
  const rows = Object.values(pv.stats).filter((s) => s.kind !== 'ratio' && (S.settings.expert || KEY_STATS.includes(s.key))).map((s) => `<tr><td>${esc(s.label)}</td><td class="num">${s.n}</td><td class="num">${pct(s.rate)}</td><td class="num">${s.ci95 ? `${pct(s.ci95.lo)} – ${pct(s.ci95.hi)}` : '–'}</td><td class="num">${pct(s.smoothed)}</td><td class="num">${s.relevance && s.relevance.rate != null ? `${pct(s.relevance.rate)} (n≈${Math.round(s.relevance.effN)})` : '–'}</td><td class="num expert-only">${s.recent && s.recent.rate != null ? `${pct(s.recent.rate)} (n≈${Math.round(s.recent.effN)})` : '–'}</td><td>${esc(s.reliability)}</td></tr>`).join('');
  const rel = pv.stats.vpip && pv.stats.vpip.relevance;
  const pause = pv.pause || { sinceLastSeenDays: 0, epochs: [] };
  const t = await targetedOf(sel, pv.hands);
  const trend = await statTrend(sel);
  const tRows = t.report.map((r) => `<tr><td>${esc(r.label)}</td><td>${esc(r.status)}</td><td class="num">${r.observations.opportunities}</td><td class="num">${r.confirmedShowdowns.premium} (${r.confirmedShowdowns.passive} passiv)</td><td class="num">${r.unknownCards}</td><td class="num">${r.hypothesis.at ? dt(r.hypothesis.at) : '–'}</td><td class="num">${r.conclusion ? `E = ${num(r.conclusion.confirmation.e, 1)} ≥ ${r.conclusion.threshold}` : '–'}</td><td class="num expert-only">${r.estimate ? `${pct(r.estimate.corrected)} (beob. ${pct(r.estimate.observedShare)})` : '–'}</td></tr>`).join('');
  return `<div class="grid split">
    <div class="card"><h3>${players.length} Gegner</h3><div class="tablewrap"><table><thead><tr><th>Name</th><th class="num">Hände</th><th>zuletzt</th></tr></thead><tbody>${list}</tbody></table></div></div>
    <div class="card"><h3>${esc(name(pv))} · ${pv.hands} Hände · seit ${dt(pv.firstSeen)}</h3>
      <div class="row"><span class="chip">Langzeitgedächtnis: ${pv.hands} Hände, ${pv.sessions} Sitzungen, nichts gelöscht</span><span class="chip">zuletzt vor ${num(pause.sinceLastSeenDays, 1)} Tagen</span><span class="chip">Gewicht älterer Beobachtungen: ${rel && rel.weightOld != null ? pct(rel.weightOld) : '100 %'}</span>${pause.total ? `<span class="chip expert-only">${pause.total} Pausen ≥ 12 h</span>` : ''}</div>
      <div class="tablewrap"><table><thead><tr><th>Kennzahl</th><th class="num">Gelegenheiten</th><th class="num">beobachtet</th><th class="num">95-%-Intervall</th><th class="num">geglättet</th><th class="num">aktuell relevant</th><th class="num expert-only">jüngst (Hände)</th><th>Belastbarkeit</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="note">Beobachtet = bestätigte Zählung (alle Hände); aktuell relevant = nach Händen und Pausen gewichtet – ältere Beobachtungen zählen nach einer Pause weniger, wenn das neue Verhalten nicht zu ihnen passt (Langzeitgedächtnis bleibt vollständig). Geglättet = Schätzung mit Populationswert als Prior. Aufgedeckte Hände: ${pv.shownCount}. Kein Kausalnachweis, nur Häufigkeiten.</p>
      <h4>Zeitliche Entwicklung</h4>${trend}
      <h4>Gezielte Muster (Beleglage)</h4><div class="tablewrap"><table><thead><tr><th>Muster</th><th>Status</th><th class="num">Beobachtungen</th><th class="num">bestätigte Showdowns</th><th class="num">unbekannte Karten</th><th class="num">Hypothese seit</th><th class="num">Schlussfolgerung</th><th class="num expert-only">Schätzung</th></tr></thead><tbody>${tRows}</tbody></table></div>
      <p class="note">Status: beobachtet → Hypothese (E-Wert ≥ 10) → belastbar (E-Wert ≥ 40 nur aus späteren Händen). Nur belastbare Schlussfolgerungen fließen in die Empfehlung. Unbekannte Karten zählen nie als Beleg; die Auswahl am Showdown ist berücksichtigt.</p>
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

VIEWS.ml = async () => {
  if (!S.registry) { try { S.registry = await (await fetch('../models/registry.json')).json(); } catch (e) { S.registry = { error: e.message }; } }
  const R = S.registry;
  if (R.error) return `<div class="card">Modellregister nicht ladbar: ${esc(R.error)}</div>`;
  const rows = R.entries.map((m) => `<tr class="${m.id === R.active ? 'best' : ''}"><td>${esc(m.id)}</td><td>${esc(m.label || m.kind)}</td><td>${esc(m.status)}</td><td class="num">${m.metrics && m.metrics.testKnown ? num(m.metrics.testKnown.logLoss, 3) : '–'}</td><td class="num">${m.metrics && m.metrics.testUnseen ? num(m.metrics.testUnseen.logLoss, 3) : '–'}</td><td class="num">${m.metrics && m.metrics.testShift ? num(m.metrics.testShift.logLoss, 3) : '–'}</td><td class="num">${m.metrics && m.metrics.testNew ? num(m.metrics.testNew.logLoss, 3) : '–'}</td><td class="num expert-only">${m.metrics && m.metrics.testKnown ? num(m.metrics.testKnown.ece, 4) : '–'}</td></tr>`).join('');
  return `<div class="card"><h3>Modellregister (Modul F) · aktiv: ${esc(R.active)}</h3>
    <div class="tablewrap"><table><thead><tr><th>Version</th><th>Modell</th><th>Status</th><th class="num">Log Loss bekannt</th><th class="num">unbekannt</th><th class="num">Wechsel</th><th class="num">neue Gegner</th><th class="num expert-only">ECE</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="note">Ein Modell ersetzt das aktive nur bei nachgewiesenem Gewinn auf unabhängigen Testdaten (vorab festgelegte Kriterien). Verlauf aktiver Modelle: ${esc((R.activeHistory || []).join(' → '))}. Synthetische Trainingsdaten, keine echten Spieler.</p>
    <div class="row"><label><input type="checkbox" data-setting="useMl" ${S.settings.useMl ? 'checked' : ''}> ML-Fold-Schätzung im Coach verwenden (abschaltbar; ohne sie in den Abschlusstests 0.3.0 höchstens auf dem Niveau des Referenz-Bots)</label><span class="muted">${esc(S.mlInfo || '')}</span></div>
    <p class="note">„neue Gegner“: Testgruppe aus Gegnerfamilien, die weder im Training noch in der Kalibrierung vorkamen (Modul F 0.3.0). Ob die ML-Schätzung Standard ist, entscheidet Kriterium K8 des Abschlusstests 0.3.0 (Standard derzeit: ${STANDARD.ml ? 'an' : 'aus'}). Fold-Wahrscheinlichkeiten werden zusätzlich kalibriert (${esc(CALIBRATION_DATA.adopted ? CALIBRATION_DATA.version : 'kein Kalibrator')}).</p></div>`;
};

VIEWS.data = async () => {
  const hands = await S.mem.b.countHands();
  let est = '';
  try { const e = await navigator.storage.estimate(); est = `${num(e.usage / 1048576, 1)} MB von ${num(e.quota / 1048576, 0)} MB`; } catch { est = 'unbekannt'; }
  return `<div class="grid">
    <div class="card"><h3>Speicher</h3>${S.storageError ? `<p class="g2" role="alert">Fehler beim Öffnen: ${esc(S.storageError)}</p>` : ''}<p>${esc(S.backend)}</p><p>${hands} Hände · belegt ${esc(est)}</p><p class="note">Speicherversion ${SCHEMA.store}, Handformat ${esc(SCHEMA.hand)}. Rohdaten sind unveränderlich; Profile werden daraus berechnet.</p></div>
    <div class="card"><h3>Import</h3><div class="row"><label>PokerTrainer-Sicherung <input type="file" accept=".json" data-action="import-pt"></label></div><div class="row"><label>PAI-Sicherung (nur in leeren Speicher) <input type="file" accept=".json" data-action="import-pai"></label></div><p class="note">Dubletten werden erkannt, ungültige Hände abgelehnt und gemeldet.</p>
      <h4>Handhistorie (JSON Lines <code>pai.hands.jsonl/1</code>, auch gzip)</h4>
      <div class="row"><label><input type="checkbox" id="impAuth"> Ich bestätige, dass ich diese Handdaten analysieren darf (eigene oder zur Analyse berechtigte Daten, keine fremden Plattformen)</label></div>
      <div class="row"><label><input type="checkbox" id="impPseud" checked> pseudonymisieren (Spieler-IDs, Namen, Dateiname)</label><label><input type="checkbox" id="impDry"> nur prüfen (nichts speichern)</label></div>
      <div class="row"><label>Datei <input type="file" accept=".jsonl,.gz,.txt" data-action="import-jsonl"></label></div>
      <div id="importOut" class="note"></div></div>
    <div class="card"><h3>Sicherung und Prüfung</h3>${S.preMigrationBackup ? '<p class="note" role="status">Der Speicher wurde beim Öffnen auf ein neues Format umgestellt. Die Sicherung des alten Stands kann heruntergeladen werden.</p><div class="row"><button data-action="export-premig">Sicherung vor der Umstellung herunterladen</button></div>' : ''}<div class="row"><button data-action="export">Sicherung herunterladen</button><button data-action="verify">Integrität prüfen</button><button data-action="verify-sample">Stichprobe prüfen</button></div><div id="verifyOut" class="note"></div></div>
    <div class="card"><h3>Löschen</h3><div class="row"><button class="danger" data-action="wipe">Datenbank dieses Browsers löschen …</button></div><p class="note">Einzelne Spieler: Ansicht „Gegnergedächtnis“. Heruntergeladene Sicherungen bleiben davon unberührt.</p></div>
  </div><div class="card mt"><h3>Protokoll</h3><pre class="log">${esc(S.log.join('\n')) || '–'}</pre></div>`;
};

VIEWS.system = async () => {
  const cap = (ok) => (ok ? '<span class="g0">ja</span>' : '<span class="g2">nein</span>');
  const mods = [
    ['A', 'Trainingsdaten & Simulation (inkl. 5 neuer Gegnerfamilien)', 'implementiert'], ['B', 'Computer Vision Research (offline, getrennt vom Coach)', 'Forschungsmodul, nicht in dieser App'],
    ['C', 'Mathematik (Equity, Handbewertung, Statistik, E-Werte)', 'implementiert'], ['D', 'Gegnergedächtnis (Langzeit + Relevanz nach Pausen)', 'implementiert'], ['E', 'Mustererkennung (allgemein + gezielte Muster)', 'implementiert'],
    ['F', 'Machine Learning', `implementiert, im Coach ${STANDARD.ml ? 'Standard' : 'optional'} (abschaltbar)`], ['G', `Strategie-Engine (${ENGINE_VERSION}, Re-Raise-Modell, Fold-Kalibrierung)`, 'implementiert, vereinfachtes Modell'],
    ['H', 'Coach & Schnittstelle pai-events-v1', 'implementiert'], ['I', 'Datenbank (IndexedDB/SQLite)', 'implementiert'], ['J', 'Benchmark-Format', 'implementiert'], ['K', 'Qualitätssicherung', 'Tests im Repository'],
  ];
  return `<div class="grid">
    <div class="card"><h3>Versionen</h3><p>PAI ${esc(VERSION)} (Entwicklungsfassung) · Engine ${esc(ENGINE_VERSION)} · Speicher v${SCHEMA.store}</p><p>Worker: ${cap(!!S.worker)} · BroadcastChannel: ${cap(typeof BroadcastChannel === 'function')} · Sprachausgabe: ${cap(typeof speechSynthesis !== 'undefined')} (deutsche Stimme: ${cap(!!voiceDe())}) · IndexedDB: ${cap(!!globalThis.indexedDB)} · Web Locks: ${cap(!!(navigator.locks && navigator.locks.request))}</p></div>
    <div class="card"><h3>Technische Diagnose</h3><p>Profilformat ${PROFILE_VERSION} · Robustheitsregel ${esc(STANDARD.robustRule)} · Re-Raise-Modell ${STANDARD.reraise ? 'an' : 'aus'} · Kalibrierung ${esc(CALIBRATION_DATA.adopted ? CALIBRATION_DATA.version : 'aus')} · ML ${esc(S.mlInfo || (S.settings.useMl ? 'wird geladen' : 'aus'))}</p><p>Antwortzeit: ${(() => { const l = S.session.latency(); return l ? `Median ${Math.round(l.median)} ms, 95 % ${Math.round(l.p95)} ms` : 'noch keine Messung'; })()} · Ereignisse ${S.events} · Gedächtnis: ${esc(S.backend)}</p><p class="note">Letzte Meldungen: ${esc(S.log.slice(0, 3).join(' | ') || '–')}</p></div>
    <div class="card"><h3>Datenfluss</h3><p class="note">PokerTrainer (System A) → Ereignis „decision“ (eigene Karten + öffentliche Aktionen) → PAI (System B): eigene Regel-Engine spielt nach → Strategie-Engine im Worker → Anzeige/Sprache → Ereignis „acted“ → Nachbewertung → Ereignis „hand“ → Gegnergedächtnis. PAI sendet nichts zurück.</p></div>
  </div>
  <div class="card mt"><h3>Module</h3><div class="tablewrap"><table><thead><tr><th>Modul</th><th>Inhalt</th><th>Stand</th></tr></thead><tbody>${mods.map((m) => `<tr><td>${m[0]}</td><td>${esc(m[1])}</td><td>${esc(m[2])}</td></tr>`).join('')}</tbody></table></div>
  <p class="note">Dokumentation, Testprotokolle und Quellcode: <a href="https://github.com/milkiasasmarome-eng/Assist" target="_blank" rel="noopener">github.com/milkiasasmarome-eng/Assist</a></p></div>`;
};

// ---------------------------------------------------------------- Rendern und Ereignisse
let renderSeq = 0;
async function render() {
  const seq = ++renderSeq;
  const v = S.settings.view;
  document.querySelectorAll('.tabs button').forEach((b) => { const sel = b.dataset.view === v; b.setAttribute('aria-selected', String(sel)); b.tabIndex = sel ? 0 : -1; });
  document.body.classList.toggle('expert', !!S.settings.expert);
  $('bExpert').textContent = 'Expertenansicht';
  $('bExpert').setAttribute('aria-pressed', String(!!S.settings.expert));
  let html;
  try { html = await VIEWS[v](); } catch (e) { html = `<div class="card">Fehler in der Ansicht: ${esc(e.message)}</div>`; }
  if (seq !== renderSeq) return;
  // Fokus über das Neuzeichnen erhalten (Prüfrunde 3, M-10)
  const a = document.activeElement, main = $('main');
  const key = a && main.contains(a) ? (a.dataset.action ? `[data-action="${a.dataset.action}"]${a.dataset.key ? `[data-key="${CSS.escape(a.dataset.key)}"]` : ''}` : a.dataset.setting ? `[data-setting="${a.dataset.setting}"]` : null) : null;
  main.innerHTML = html;
  lastRender = Date.now();
  if (key) { const el = main.querySelector(key); if (el) el.focus(); }
}

async function readFile(input) { const f = input.files && input.files[0]; if (!f) return null; return { name: f.name, json: JSON.parse(await f.text()) }; }
function download(name, obj) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(obj)], { type: 'application/json' }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

async function onAction(el) {
  const act = el.dataset.action;
  try {
    if (act === 'demo') {
      const fx = await (await fetch('../tests/fixtures/pt-events.json')).json();
      const e = fx.decisions[Math.floor(Math.random() * fx.decisions.length)].event;
      await S.session.onEvent({ ...e, decisionId: `beispiel-${Date.now()}` });
    } else if (act === 'speak-test') { const old = S.settings.speech; S.settings.speech = true; speak('Raise auf zweieinhalb Big Blinds.'); S.settings.speech = old; }
    else if (act === 'mem-select') { S.memSel = el.dataset.key; render(); }
    else if (act === 'mem-delete') {
      if (!confirm(`Spieler ${el.dataset.key} löschen? Profil und Hypothesen werden entfernt, in den Rohdaten wird er pseudonymisiert. Das lässt sich nicht rückgängig machen.`)) return;
      const r = await S.mem.deletePlayer(el.dataset.key); S.playersCache = null; S.targetCache.clear(); S.trendCache.clear(); note(`Spieler gelöscht (${r.hands} Hände pseudonymisiert)${r.warning ? ` – ${r.warning}` : ''}`); S.memSel = null; await reprimeMl(); render();
    } else if (act === 'export-premig') { download(`pai-sicherung-vor-migration-${new Date().toISOString().slice(0, 10)}.json`, S.preMigrationBackup); note('Sicherung vor der Umstellung heruntergeladen'); }
    else if (act === 'export') { download(`pai-sicherung-${new Date().toISOString().slice(0, 10)}.json`, await S.mem.exportBackup()); note('Sicherung erstellt'); }
    else if (act === 'verify') { const r = await S.mem.verify(); $('verifyOut').textContent = r.ok ? `In Ordnung: ${r.hands} Hände, Profile und Index stimmen mit den Rohdaten überein.` : `Abweichungen: ${JSON.stringify({ hash: r.hashErrors.length, ungültig: r.invalid.length, profile: r.profileMismatches.length, fehlend: r.missingProfiles.length, index: r.indexErrors.length, population: r.populationMismatch })}`; }
    else if (act === 'verify-sample') { const r = await S.mem.verifySample({ every: 5 }); $('verifyOut').textContent = r.ok ? `Stichprobe in Ordnung: ${r.sampled} von ${r.profiles} Profilen (Versatz ${r.offset}) aus ${r.hands} Händen neu berechnet und gleich.` : `Stichprobe mit Abweichungen: ${r.mismatches.length} Profile, ${r.indexErrors.length} Indexfehler, ${r.corrupt.length} beschädigte Hände.`; }
    else if (act === 'wipe') {
      if (!confirm('Alle PAI-Daten in diesem Browser löschen (Gegnergedächtnis, Coach-Verlauf, Einstellungen)? Vorher eine Sicherung herunterladen. Nicht rückgängig zu machen.')) return;
      try { await S.mem.close(); } catch { /* bereits geschlossen */ }
      await deleteDatabase(); try { localStorage.removeItem('pai-settings'); } catch { /* egal */ } location.reload();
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
  try {
    const f = await readFile(el); if (!f) return;
    if (act === 'import-pt') {
      const { hands, errors, meta } = fromPokerTrainerBackup(f.json, { file: f.name });
      const r = await S.mem.ingest(hands);
      S.playersCache = null;
      note(`Import ${f.name}: ${r.added} neu, ${r.duplicates} Dubletten, ${r.conflicts.length} Konflikte (gleiche ID, anderer Inhalt – nicht übernommen), ${r.rejected.length + errors.length} abgelehnt${meta.trainingSkipped ? `, ${meta.trainingSkipped} Trainingshände nicht übernommen` : ''}`);
      if (S.settings.useMl && r.added) call('observe', { hands: acceptedHands(hands, r), selfKey: SELF_KEY }).catch(() => {});
    } else if (act === 'import-pai') { const r = await S.mem.importBackup(f.json); note(`PAI-Sicherung wiederhergestellt: ${r.hands} Hände`); await reprimeMl(); }
    else if (act === 'replay-file') {
      const { hands } = fromPokerTrainerBackup(f.json, { file: f.name });
      S.replay = { running: true, progress: 0 }; render();
      const r = await call('replay', { hands: hands.filter((h) => h.hero != null && h.heroCards), samples: 600 }, (p) => { S.replay.progress = p; render(); });
      S.replay = { rows: r.rows }; note(`Nachanalyse: ${r.rows.length} Entscheidungen`);
    }
  } catch (e) { note(`Fehler: ${e.message}`); alert(`Fehler: ${e.message}`); if (S.replay && S.replay.running) S.replay = null; }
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
  await openMemory();
  primeMl().then(() => render()).catch(() => {});
  initSession();
  try { S.session.restore(await S.mem.b.getMeta('coachSnapshot')); } catch { /* ohne frühere Daten */ }
  listen();
  document.querySelector('.tabs').addEventListener('click', (e) => { const b = e.target.closest('button[data-view]'); if (!b) return; S.settings.view = b.dataset.view; saveSettings(); render(); });
  document.querySelector('.tabs').addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const tabs = [...document.querySelectorAll('.tabs button')], i = tabs.findIndex((t) => t.dataset.view === S.settings.view);
    const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
    S.settings.view = n.dataset.view; saveSettings(); render().then(() => n.focus()); e.preventDefault();
  });
  $('bExpert').addEventListener('click', () => { S.settings.expert = !S.settings.expert; saveSettings(); render(); });
  if (S.storageError) S.settings.view = S.settings.view || 'dashboard';
  $('main').addEventListener('click', (e) => { const el = e.target.closest('[data-action]'); if (el && el.tagName !== 'INPUT') onAction(el); });
  $('main').addEventListener('change', (e) => { const el = e.target; if (el.dataset.setting) onSetting(el); else if (el.dataset.action && el.type === 'file') onFile(el); });
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.onvoiceschanged = () => { if (S.settings.view === 'system') render(); };
  updateStatus();
  render();
  window.__pai = S; // für automatisierte Oberflächentests
}
main();
