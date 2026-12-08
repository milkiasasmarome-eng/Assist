// Poker-Handarchiv – Oberfläche (zehn Bereiche). Spricht nur über window.handarchiv (preload) mit dem Hauptprozess.
// Die Aufnahme verwendet ausschließlich src/capture/recorder.js; die Kalibrierung (Bilderkennung auf abgeschlossenen Aufzeichnungen)
// wird erst beim Öffnen ihres Bereichs nachgeladen. Während einer Aufnahme sperrt der Hauptprozess alle Spiel- und Spielerinhalte;
// die Oberfläche zeigt das zusätzlich an.
import { VERSION } from '../src/core/version.js';
import { ScreenRecorder } from '../src/capture/recorder.js';
import { encodePngLossless } from '../src/capture/png-rgb.js';
import { restSekunden } from '../src/capture/grenzen.js';

const $ = (id) => document.getElementById(id);
const H = globalThis.handarchiv;
$('ver').textContent = VERSION;

// ---------------------------------------------------------------- Hilfen
async function api(area, op, args) {
  if (!H) throw new Error('Nur in der Desktop-Anwendung verfügbar');
  const r = await H.call(area, op, args);
  if (!r || !r.ok) { const e = new Error((r && r.reason) || 'unbekannter Fehler'); e.gesperrt = !!(r && r.gesperrt); throw e; }
  return r.result !== undefined ? r.result : r;
}
function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.startsWith('on')) e[k] = v; else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null) e.append(k instanceof Node ? k : String(k));
  return e;
}
function table(t, cols, rows, { onRow = null, rowClass = null, empty = 'Keine Einträge.' } = {}) {
  t.textContent = '';
  t.append(el('thead', {}, el('tr', {}, cols.map((c) => el('th', { scope: 'col', class: c.num ? 'num' : null }, c.h)))));
  const tb = el('tbody');
  if (!rows.length) tb.append(el('tr', {}, el('td', { colspan: cols.length, class: 'muted' }, empty)));
  for (const r of rows) {
    const tr = el('tr', { class: [onRow ? 'click' : '', rowClass ? rowClass(r) : ''].join(' ').trim() || null },
      cols.map((c) => { let v; try { v = c.v(r); } catch { v = '–'; } return el('td', { class: c.num ? 'num' : null }, v instanceof Node ? v : v == null || v === '' ? '–' : String(v)); }));
    if (onRow) { tr.tabIndex = 0; tr.onclick = (e) => { if (e.target.closest('button, input, select, a')) return; onRow(r, tr); }; tr.onkeydown = (e) => { if (e.key === 'Enter' && e.target === tr) onRow(r, tr); }; }
    tb.append(tr);
  }
  t.append(tb);
}
const nf = (v, d = 0) => (v == null || !Number.isFinite(Number(v)) ? '–' : Number(v).toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d }));
const pct = (v, d = 1) => (v == null || !Number.isFinite(v) ? '–' : `${nf(v * 100, d)} %`);
const dt = (v) => { if (v == null || v === '') return '–'; const d = new Date(typeof v === 'number' ? v : String(v)); return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }); };
const dauer = (sek) => (sek >= 3600 ? `${Math.floor(sek / 3600)} h ${Math.floor((sek % 3600) / 60)} min` : `${Math.floor(sek / 60)} min`);
const mb = (b) => (b == null ? '–' : b < 1048576 ? `${nf(b / 1024, 0)} KB` : `${nf(b / 1048576, 1)} MB`);
const badge = (s) => el('span', { class: `badge b-${s}` }, s);
const rateTxt = (r) => (!r || !r.n ? 'keine Gelegenheit' : `${pct(r.rate)} (${r.x}/${r.n}; 95 %: ${pct(r.ci95.lo, 0)}–${pct(r.ci95.hi, 0)})${r.reliability ? ` · ${r.reliability}` : ''}`);
const btn = (text, fn, props = {}) => el('button', { type: 'button', ...props, onclick: async (e) => { e.stopPropagation(); const b = e.currentTarget; b.disabled = true; try { await fn(); } finally { b.disabled = false; } } }, text);
function say(id, text, cls = '') { const n = $(id); n.textContent = text; n.className = cls || n.className.replace(/\b(err|ok)\b/g, '').trim(); }
const fail = (id) => (e) => say(id, e.gesperrt ? e.message : `Fehler: ${e.message}`, 'err');

// ---------------------------------------------------------------- Navigation und Sperre während der Aufnahme
let ST = { recording: null, analysis: { queue: [], job: null, history: [] } };
let current = 'aufnahme';
const LOCKED = new Set([...document.querySelectorAll('nav button[data-lock]')].map((b) => b.dataset.area));
const renderers = {};
function show(area) {
  if (ST.recording && LOCKED.has(area)) area = 'aufnahme';
  current = area;
  for (const b of document.querySelectorAll('nav button')) b.toggleAttribute('aria-current', b.dataset.area === area), b.setAttribute('aria-current', b.dataset.area === area ? 'page' : 'false');
  for (const s of document.querySelectorAll('main > section')) s.classList.toggle('active', s.id === `s-${area}`);
  if (renderers[area]) renderers[area]().catch((e) => console.error(area, e));
}
for (const b of document.querySelectorAll('nav button')) b.onclick = () => show(b.dataset.area);
function applyStatus(st) {
  const wasRec = !!ST.recording;
  ST = st || ST;
  const pill = $('statusPill');
  pill.className = ST.recording ? 'rec' : ST.analysis.job ? 'busy' : '';
  pill.textContent = ST.recording ? `● Aufnahme läuft (${ST.recording.trainer}) – Auswertung und Profile gesperrt`
    : ST.restoring ? 'Wiederherstellung läuft …'
      : ST.analysis.job ? `Auswertung: ${ST.analysis.job.progress || ST.analysis.job.phase}${ST.analysis.queue.length ? ` · ${ST.analysis.queue.length} in Warteschlange` : ''}`
        : ST.analysis.queue.length ? `${ST.analysis.queue.length} Aufzeichnung(en) warten auf Auswertung` : 'Bereit';
  for (const b of document.querySelectorAll('nav button[data-lock]')) {
    b.disabled = !!ST.recording;
    b.title = ST.recording ? 'Während einer laufenden Aufnahme gesperrt' : '';
  }
  if (ST.recording && LOCKED.has(current)) show('aufnahme');
  if (current === 'status') renderStatusJob();
  if (wasRec && !ST.recording && current === 'aufnahme') renderers.aufnahme();
}
if (!H) { $('nobridge').hidden = false; for (const b of document.querySelectorAll('nav button')) b.disabled = true; }
else {
  H.onStatus(applyStatus);
  api('system', 'status').then(applyStatus).catch(() => {});
}

// ---------------------------------------------------------------- 1 · Aufnahme
const R = { recorder: null };
function sqliteSink(auto) {
  let id = null;
  return {
    open: async (meta) => {
      const r = await api('aufnahme', 'create', meta); id = r.id;
      // H1: Auswertbar nur für die beim Start freigegebenen Umgebungen
      say('recQuellen', r.quellen && r.quellen.length ? `Auswertbar für: ${r.quellen.join(', ')} (nachweislich freigegeben)` : 'Keine freigegebene Trainingsumgebung: Die Aufnahme wird gespeichert, aber erst nach Nachweis (Bereich 10) und Zuordnung (Bereich 2) ausgewertet.', r.quellen && r.quellen.length ? 'ok' : 'err');
    },
    append: (t, png, w, h) => H.call('aufnahme', 'append', { id, t, png, w, h }),
    finish: async () => ({ kind: 'sqlite', id, info: (await api('aufnahme', 'finish', { id, auswerten: auto })).info }),
    discard: async () => { if (!id) return; await api('aufnahme', 'finish', { id, auswerten: false }); await api('aufnahme', 'remove', { id }); },
  };
}
const parseRegion = (txt) => {
  if (!txt.trim()) return null;
  const v = txt.split(/[,;\s]+/).filter(Boolean).map(Number);
  if (v.length !== 4 || v.some((x) => !(x >= 0 && x <= 100)) || v[2] <= 0 || v[3] <= 0 || v[0] + v[2] > 100 || v[1] + v[3] > 100) throw new Error('Ausschnitt: vier Prozentwerte x, y, Breite, Höhe');
  return { x: v[0] / 100, y: v[1] / 100, w: v[2] / 100, h: v[3] / 100 };
};
function recUi(st) {
  const on = st.state !== 'inaktiv';
  $('recIndicator').hidden = !on;
  $('recIndicator').textContent = on ? `● Aufnahme ${st.state === 'pausiert' ? 'pausiert' : 'läuft'} – ${st.frames} Bilder, ${st.seconds} s, ${st.megabytes || 0} MB${st.skipped ? `, ${st.skipped} Bilder übersprungen` : ''}${st.fallbacks ? `, ${st.fallbacks} Bilder ohne Platzersparnis kodiert` : ''}${st.fps ? `, noch etwa ${dauer(restSekunden(st))} möglich` : ''}. Nur lokale Speicherung – keine Auswertung, keine Empfehlungen.` : '';
  $('bRecStart').disabled = on; $('bRecStop').disabled = !on;
  $('bRecPause').disabled = st.state !== 'läuft'; $('bRecResume').disabled = st.state !== 'pausiert';
  for (const id of ['recTrainer', 'recFps', 'recRegion', 'recAuto']) $(id).disabled = on;
  if (!on && st.result) recordingDone(st.result);
  if (!on && st.reason) say('recInfo', `Aufnahme beendet (${st.reason}).`);
}
function recordingDone(rec) {
  if (!rec || R.done === rec) return;
  R.done = rec; R.recorder = null;
  const i = rec.info || {};
  say('recInfo', `Aufzeichnung gespeichert: ${i.frames ?? '?'} Bilder, ${mb(i.bytes)}, Status ${i.status || '?'}. ${$('recAuto').checked ? 'Die Offline-Auswertung beginnt automatisch (Bereich 3).' : 'Auswertung manuell in der Aufnahmeverwaltung starten.'}`, 'ok');
}
$('bRecStart').onclick = async () => {
  try {
    const trainer = $('recTrainer').value.trim();
    if (!trainer) throw new Error('Bitte das Trainingsprogramm angeben');
    R.recorder = new ScreenRecorder({ fps: Number($('recFps').value), region: parseRegion($('recRegion').value), onState: recUi, sink: sqliteSink($('recAuto').checked) });
    await R.recorder.start(trainer);
    say('recInfo', '');
  } catch (e) { say('recInfo', `Aufnahme nicht gestartet: ${e.message}`, 'err'); R.recorder = null; recUi({ state: 'inaktiv' }); }
};
$('bRecPause').onclick = () => R.recorder && R.recorder.pause();
$('bRecResume').onclick = () => R.recorder && R.recorder.resume();
$('bRecStop').onclick = async () => {
  try { recordingDone(R.recorder && await R.recorder.stop('vom Nutzer beendet')); }
  catch (e) { say('recInfo', `Beenden fehlgeschlagen: ${e.message} – die Aufzeichnung bleibt als unvollständig erhalten und lässt sich in der Aufnahmeverwaltung wiederherstellen.`, 'err'); }
};
renderers.aufnahme = async () => {
  try {
    const envs = await api('archiv', 'umgebungen');
    const dl = $('recTrainerList'); dl.textContent = '';
    for (const e of envs) dl.append(el('option', { value: `${e.name}${e.version ? ` ${e.version}` : ''}` }));
  } catch { /* ohne Liste */ }
  const box = $('overview');
  if (ST.recording) { box.textContent = 'Während der Aufnahme nicht angezeigt.'; return; }
  try {
    const o = await api('archiv', 'uebersicht');
    const h = o.haende || {};
    box.textContent = `${o.aufnahmen} ausgewertete Aufzeichnungen · ${o.sitzungen} Trainingssitzungen · ${h['vollständig'] || 0} vollständige Hände · ${o.teilhaende} Teilbeobachtungen · ${h.verworfen || 0} verworfene Hände · ${o.spieler} Spieler · ${o.berichte} Trainingsberichte${o.zuletzt ? ` · zuletzt aktualisiert ${dt(o.zuletzt)}` : ''}`;
  } catch (e) { box.textContent = e.message; }
};

// ---------------------------------------------------------------- 2 · Aufnahmeverwaltung (inkl. Import)
// K2 (M7-a): verlustfrei als RGB-PNG wie bei der Aufnahme (kleiner; kein toBlob, das auf Leerlauf der Seite wartet, L-H20)
const toPng = (src, w, h) => { const c = el('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0); return encodePngLossless(g.getImageData(0, 0, w, h)); };
async function importFrames(meta, frames) {
  if (ST.recording) throw new Error('Während einer Aufnahme nicht möglich');
  const sink = sqliteSink(true); await sink.open(meta);
  let n = 0, skipped = 0, stop = null;
  try {
    for await (const { t, src, w, h } of frames) {
      const r = await sink.append(t, await toPng(src, w, h), w, h);
      if (!r.ok) { if (r.stop) { stop = r.reason; break; } skipped++; continue; }
      if (++n % 20 === 0) say('mgmtInfo', `Import: ${n} Bilder, ${mb(r.bytes)}`);
    }
  } finally { await sink.finish(); }
  say('mgmtInfo', `Import abgeschlossen: ${n} Bilder${skipped ? `, ${skipped} nicht übernommen` : ''}${stop ? ` – beendet: ${stop}` : ''}. Die Auswertung ist eingereiht.`, 'ok');
  renderers.verwaltung();
}
$('fImgs').onchange = async (e) => {
  const files = [...e.target.files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  if (!files.length) return;
  // Zeitstempel: aus Dateinamen „<ms>.png“, sonst 500 ms Abstand
  const tOf = (f, i) => { const m = /^(\d{1,9})\.(png|jpe?g)$/i.exec(f.name); return m ? Number(m[1]) : i * 500; };
  async function* gen() { let last = -1; for (const [i, f] of files.entries()) { const bmp = await createImageBitmap(f); let t = tOf(f, i); if (t <= last) t = last + 1; last = t; yield { t, src: bmp, w: bmp.width, h: bmp.height }; } }
  try { await importFrames({ trainer: $('recTrainer').value.trim() || 'Bildimport', source: 'bilddateien' }, gen()); } catch (err) { say('mgmtInfo', `Import fehlgeschlagen: ${err.message}`, 'err'); }
  e.target.value = '';
};
$('fVideo').onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  const v = el('video'); v.muted = true; v.src = URL.createObjectURL(f);
  try {
    await new Promise((r, j) => { v.onloadedmetadata = r; v.onerror = () => j(new Error('Video nicht lesbar')); });
    async function* gen() {
      for (let s = 0, n = 0; s < v.duration && n < 20000; s += 0.5, n++) {
        v.currentTime = s; await new Promise((r) => { v.onseeked = r; });
        yield { t: Math.round(s * 1000), src: v, w: v.videoWidth, h: v.videoHeight };
      }
    }
    await importFrames({ trainer: $('recTrainer').value.trim() || 'Videoimport', source: 'video' }, gen());
  } catch (err) { say('mgmtInfo', `Import fehlgeschlagen: ${err.message}`, 'err'); }
  finally { URL.revokeObjectURL(v.src); e.target.value = ''; }
};
$('bImpRec').onclick = async () => {
  try { const r = await api('aufnahme', 'importFile'); say('mgmtInfo', `Importiert: ${r.info.frames} Bilder (${r.info.trainer}). Auswertung eingereiht.`, 'ok'); renderers.verwaltung(); }
  catch (e) { if (e.message !== 'abgebrochen') fail('mgmtInfo')(e); }
};
$('bRecRefresh').onclick = () => renderers.verwaltung();
// K2 (M7-h): Speicherübersicht und Aufbewahrung (Vorgabe: nie löschen; Löschen nur nach Bestätigung und nur vollständig übernommener Aufzeichnungen)
const gib = (b) => (b == null ? 'unbekannt' : `${nf(b / 1073741824, 2)} GiB`);
async function speicherZeile() {
  try {
    const sp = await api('system', 'speicherUebersicht');
    const k = sp.kandidaten.length, kb = sp.kandidaten.reduce((n, x) => n + x.bytes, 0);
    $('speicherInfo').textContent = `Aufzeichnungen: ${sp.aufzeichnungen}, ${gib(sp.bytes)} · frei: ${gib(sp.frei)} · Aufbewahrung: ${sp.tage === null ? 'nie löschen (Vorgabe)' : `${sp.tage} Tage nach Übernahme`}${sp.tage === null ? '' : ` · zum Löschen vorgeschlagen: ${k} (${gib(kb)})`}`;
    if (document.activeElement !== $('aufbewahrungTage')) $('aufbewahrungTage').value = sp.tage === null ? '' : String(sp.tage);
    $('bSpeicherFrei').disabled = !k || !!ST.recording;
  } catch (e) { $('speicherInfo').textContent = e.message; }
}
$('bAufbewahrung').onclick = async () => {
  try { const t = await api('system', 'aufbewahrungSetzen', { tage: $('aufbewahrungTage').value.trim() || null }); say('mgmtInfo', t === null ? 'Aufbewahrung: nie löschen.' : `Aufbewahrung: Löschvorschlag ${t} Tage nach der Übernahme ins Archiv (gelöscht wird nur nach Ihrer Bestätigung).`, 'ok'); speicherZeile(); } catch (e) { fail('mgmtInfo')(e); }
};
$('bSpeicherFrei').onclick = async () => {
  try { const r = await api('system', 'aufbewahrungLoeschen'); say('mgmtInfo', `${r.geloescht} Aufzeichnung(en) gelöscht, ${gib(r.bytes)} frei geworden${r.fehler && r.fehler.length ? `; nicht gelöscht: ${r.fehler.join(', ')}` : ''}. Die Archivdaten bleiben erhalten.`, 'ok'); renderers.verwaltung(); } catch (e) { if (e.message !== 'abgebrochen') fail('mgmtInfo')(e); }
};
renderers.verwaltung = async () => {
  let files = [], arch = [];
  try { files = (await api('aufnahme', 'list')).list; } catch (e) { fail('mgmtInfo')(e); }
  try { arch = await api('archiv', 'aufnahmen'); } catch { /* während der Aufnahme ggf. leer */ }
  const byChain = new Map(arch.map((a) => [a.chain, a]));
  const busy = !!ST.recording;
  speicherZeile();
  const rows = files.map((f) => ({ ...f, archiv: byChain.get(f.chain) || null })).sort((a, b) => String(b.created).localeCompare(String(a.created)));
  table($('recTable'), [
    { h: 'Beginn', v: (r) => dt(r.created) }, { h: 'Programm', v: (r) => r.trainer }, { h: 'Quelle', v: (r) => r.source },
    { h: 'Bilder', num: true, v: (r) => nf(r.frames) }, { h: 'Größe', num: true, v: (r) => mb(r.fileBytes) },
    { h: 'Datei', v: (r) => (r.open ? 'Aufnahme läuft' : r.status === 'läuft' ? 'unvollständig (Abbruch)' : r.status) },
    { h: 'Archiv', v: (r) => (r.archiv ? (r.archiv.status === 'übernommen' && r.archiv.ergebnis_status && r.archiv.ergebnis_status !== 'ausgewertet' ? `übernommen ohne Daten (${{ 'kalibrierung-erforderlich': 'Kalibrierung erforderlich', 'ohne-handuebernahme': 'ohne Handübernahme' }[r.archiv.ergebnis_status] || r.archiv.ergebnis_status})` : r.archiv.status) : 'nicht ausgewertet') },
    { h: 'Aktionen', v: (r) => el('span', {}, ...actionsOf(r, busy)) },
  ], rows, { empty: 'Noch keine Aufzeichnungen.' });
};
/** H1: Aufzeichnung (Import, Altbestand) ausdrücklich freigegebenen Umgebungen zuordnen; danach wird sie ausgewertet. */
async function zuordnen(r) {
  try {
    const frei = await api('archiv', 'freigegebeneUmgebungen');
    if (!frei.length) { say('mgmtInfo', 'Keine Trainingsumgebung ist freigegeben. Zuerst in Bereich 10 den Nachweis anlegen (Programmdatei prüfen).', 'err'); return; }
    const box = $('quellenDialog'); box.textContent = '';
    box.append(el('p', {}, `Aufzeichnung vom ${dt(r.created)} (${r.trainer || 'ohne Angabe'}) folgenden freigegebenen Umgebungen zuordnen. Nur Bilder dieser Umgebungen werden ausgewertet:`));
    const checks = frei.map((e) => el('label', {}, el('input', { type: 'checkbox', value: e.id }), ` ${e.name}`));
    box.append(...checks.map((c) => el('div', {}, c)));
    box.append(btn('Zuordnen und auswerten', async () => {
      const ids = checks.map((c) => c.querySelector('input')).filter((i) => i.checked).map((i) => i.value);
      if (!ids.length) { say('mgmtInfo', 'Keine Umgebung gewählt.', 'err'); return; }
      try { await api('system', 'quellenZuordnen', { id: r.id, umgebungen: ids }); box.hidden = true; say('mgmtInfo', 'Zugeordnet; die Auswertung ist eingereiht.', 'ok'); show('status'); } catch (e) { fail('mgmtInfo')(e); }
    }), ' ', btn('Abbrechen', () => { box.hidden = true; }));
    box.hidden = false;
  } catch (e) { fail('mgmtInfo')(e); }
}
function actionsOf(r, busy) {
  const out = [];
  const closed = ['abgeschlossen', 'wiederhergestellt'].includes(r.status) && !r.open;
  if (r.open) return out;
  out.push(btn('Prüfen', async () => { const v = await api('aufnahme', 'verify', { id: r.id }); say('mgmtInfo', v.ok ? `Prüfkette bestätigt (${v.frames ?? r.frames} Bilder, ${String(v.chain).slice(0, 12)}…)` : `Prüfung fehlgeschlagen: ${v.reason}`, v.ok ? 'ok' : 'err'); }, { disabled: busy }), ' ');
  if (r.status === 'läuft') out.push(btn('Wiederherstellen', async () => { const x = await H.call('aufnahme', 'recover', { id: r.id }); say('mgmtInfo', x.ok ? `Wiederhergestellt: ${x.frames} vollständige Bilder.` : `Wiederherstellung fehlgeschlagen: ${x.reason}`, x.ok ? 'ok' : 'err'); renderers.verwaltung(); }, { disabled: busy }), ' ');
  if (closed && (!r.archiv || r.archiv.status !== 'übernommen')) out.push(btn('Quellen zuordnen …', () => zuordnen(r), { disabled: busy }), ' ');
  if (closed && !r.archiv) out.push(btn('Auswerten', async () => { await api('system', 'auswerten', { id: r.id }).catch(fail('mgmtInfo')); show('status'); }, { disabled: busy }), ' ');
  if (closed && r.archiv && r.archiv.status !== 'übernommen') out.push(btn('Erneut auswerten', async () => { await api('system', 'auswerten', { id: r.id }).catch(fail('mgmtInfo')); show('status'); }, { disabled: busy }), ' ');
  if (closed && r.archiv && r.archiv.status === 'übernommen') {
    out.push(btn('Neu auswerten …', async () => {
      if (!confirm('Alle aus dieser Aufzeichnung übernommenen Daten werden aus dem Archiv entfernt und neu ausgewertet (z. B. nach einer neuen Kalibrierung). Fortfahren?')) return;
      try { await api('archiv', 'aufnahmeDatenLoeschen', { id: r.archiv.id }); await api('system', 'auswerten', { id: r.id }); show('status'); } catch (e) { fail('mgmtInfo')(e); }
    }, { disabled: busy }), ' ');
  }
  if (r.archiv) out.push(btn('Archivdaten entfernen …', async () => {
    if (!confirm('Alle aus dieser Aufzeichnung übernommenen Hände, Teilbeobachtungen, Sitzungen und Berichte aus dem Archiv entfernen? Die Aufzeichnungsdatei bleibt erhalten. Vorher wird empfohlen, eine Sicherung zu erstellen.')) return;
    try { const x = await api('archiv', 'aufnahmeDatenLoeschen', { id: r.archiv.id }); say('mgmtInfo', `Entfernt: ${x.hands} Hände, ${x.sessions} Sitzungen.`, 'ok'); renderers.verwaltung(); } catch (e) { fail('mgmtInfo')(e); }
  }, { class: 'danger', disabled: busy }), ' ');
  out.push(btn('Datei löschen …', async () => {
    const fertig = r.archiv && r.archiv.status === 'übernommen' && r.archiv.ergebnis_status === 'ausgewertet'; // „übernommen“ auch bei Kalibrierung erforderlich
    // K2 (M7-h): deutliche Warnung, wenn aus der Aufzeichnung noch nichts (vollständig) ins Archiv übernommen wurde
    if (!confirm(fertig ? 'Aufzeichnungsdatei endgültig löschen? Die übernommenen Archivdaten bleiben erhalten; eine Neuauswertung ist danach nicht mehr möglich.'
      : `ACHTUNG: Diese Aufzeichnung ist noch nicht ausgewertet bzw. nicht übernommen (${r.archiv ? r.archiv.status : 'nicht ausgewertet'}). Beim Löschen gehen ihre Daten endgültig verloren. Trotzdem löschen?`)) return;
    try { await api('aufnahme', 'remove', { id: r.id }); renderers.verwaltung(); } catch (e) { fail('mgmtInfo')(e); }
  }, { class: 'danger', disabled: busy }));
  return out;
}

// ---------------------------------------------------------------- 3 · Offline-Auswertungsstatus
function renderStatusJob() {
  const a = ST.analysis || {};
  const box = $('jobInfo'); box.textContent = '';
  if (ST.recording) box.append(el('p', { class: 'lockbox' }, 'Eine Aufnahme läuft: Es wird nichts ausgewertet. Angehaltene Auswertungen setzen nach dem Ende der Aufnahme fort.'));
  box.append(el('p', {}, a.job ? `Läuft: Aufzeichnung ${a.job.id.slice(0, 8)} · ${a.job.phase} · ${a.job.progress || ''} (seit ${dt(a.job.started)})` : 'Keine Auswertung aktiv.'));
  box.append(el('p', { class: 'muted' }, `Warteschlange: ${a.queue && a.queue.length ? a.queue.map((x) => x.slice(0, 8)).join(', ') : 'leer'}`));
  if (a.last) {
    const s = a.last.summary || {};
    box.append(el('p', {}, `Letztes Ergebnis (${a.last.id.slice(0, 8)}): ${a.last.status === 'kalibrierung-erforderlich' ? 'kein bekanntes Layout – Kalibrierung erforderlich' : `${s.complete ?? 0} vollständig, ${s.partial ?? 0} Teilbeobachtungen, ${s.rejected ?? 0} verworfen, ${s.duplicates ?? 0} Dubletten`} · ${nf(a.last.frames)} Bilder, davon ${nf(a.last.unmatched)} ohne bekanntes Layout · ${nf((a.last.runtimeMs || 0) / 1000)} s`));
  }
  $('bJobStop').disabled = !a.job && !(a.queue && a.queue.length);
  table($('jobHistory'), [{ h: 'Zeit', v: (r) => dt(r.ts) }, { h: 'Aufzeichnung', v: (r) => (r.id ? r.id.slice(0, 8) : '–') }, { h: 'Ereignis', v: (r) => r.text }], [...(a.history || [])].reverse(), { empty: 'Noch keine Ereignisse.' });
}
$('bJobStop').onclick = () => api('system', 'auswertungAbbrechen').catch(() => {});
renderers.status = async () => {
  renderStatusJob();
  try {
    const rows = await api('archiv', 'auswertungen');
    table($('anaTable'), [
      { h: 'Nr.', num: true, v: (r) => r.nr }, { h: 'Aufzeichnung', v: (r) => String(r.aufnahme).slice(0, 8) }, { h: 'Programm', v: (r) => r.trainer },
      { h: 'Gestartet', v: (r) => dt(r.gestartet) }, { h: 'Beendet', v: (r) => dt(r.beendet) }, { h: 'Status', v: (r) => r.status },
      { h: 'Vollständig', num: true, v: (r) => r.zusammenfassung && r.zusammenfassung.complete }, { h: 'Teilbeob.', num: true, v: (r) => r.zusammenfassung && r.zusammenfassung.partial },
      { h: 'Verworfen', num: true, v: (r) => r.zusammenfassung && r.zusammenfassung.rejected }, { h: 'Dubletten', num: true, v: (r) => r.zusammenfassung && r.zusammenfassung.duplicates },
      { h: 'Fehler / Hinweis', v: (r) => r.fehler || (r.zusammenfassung && r.zusammenfassung.hinweis) || (r.status === 'unterbrochen' ? 'angehalten – wird fortgesetzt' : '') },
    ], rows, { empty: 'Noch keine Auswertungen.' });
  } catch (e) { table($('anaTable'), [{ h: 'Hinweis', v: () => e.message }], [{}]); }
};

// ---------------------------------------------------------------- 4 · Layoutkalibrierung (nachgeladen)
let cal = null;
let envSel = null;
renderers.kalibrierung = async () => {
  if (!cal) {
    const m = await import('./kalibrierung.js');
    cal = m.initCalibration({ $, api, el, say });
  }
  const envs = await api('archiv', 'umgebungen');
  table($('envTable'), [
    { h: '', v: (r) => el('input', { type: 'radio', name: 'envSel', checked: envSel === r.id, onchange: () => { envSel = r.id; }, 'aria-label': `${r.name} wählen` }) },
    { h: 'Programm', v: (r) => r.name }, { h: 'Version', v: (r) => r.version }, { h: 'Layoutprofil', v: (r) => r.layoutId },
    { h: 'Sitze', num: true, v: (r) => r.layout.seats }, { h: 'Grammatik', v: (r) => (r.grammatik ? r.grammatik.label : 'keine (keine Handübernahme)') },
    { h: 'Herkunft', v: (r) => (r.mitgeliefert ? 'mitgeliefert' : 'eigene Kalibrierung') }, { h: 'Aktiv', v: (r) => (r.aktiv ? 'ja' : 'nein') },
  ], envs, { empty: 'Keine Trainingsumgebungen.' });
  await cal.refreshRecordings();
  await cal.refreshGrammars();
};
$('bLFromEnv').onclick = async () => { if (!cal) return; if (!envSel) { say('layoutInfo', 'Bitte zuerst oben eine Trainingsumgebung wählen.'); return; } await cal.fromEnvironment(envSel); };

// ---------------------------------------------------------------- 5 · Handarchiv
const STREETS = ['Preflop', 'Flop', 'Turn', 'River'];
let sessSel = null;
renderers.haende = async () => {
  const rows = await api('archiv', 'sitzungen');
  table($('sessTable'), [
    { h: 'Beginn', v: (r) => dt(r.start_abs) }, { h: 'Programm', v: (r) => r.umgebung_name || r.umgebung }, { h: 'Dauer', num: true, v: (r) => `${nf((r.ende_ms - r.start_ms) / 60000, 1)} min` },
    { h: 'Bilder', num: true, v: (r) => nf(r.bilder) }, { h: 'Hände im Protokoll', num: true, v: (r) => r.qualitaet && r.qualitaet.handsInLog },
    { h: 'Protokolllücken', num: true, v: (r) => r.qualitaet && r.qualitaet.logGaps }, { h: 'Kartenabdeckung', num: true, v: (r) => r.qualitaet && pct(r.qualitaet.cardCoverage, 0) },
    { h: 'Sitzwechsel', num: true, v: (r) => (r.sitzwechsel || []).length }, { h: 'Hinweise', v: (r) => (r.hinweise || []).join('; ') },
  ], rows, { onRow: (r) => openSession(r), rowClass: (r) => (r.id === sessSel ? 'sel' : ''), empty: 'Noch keine Trainingssitzungen.' });
};
async function openSession(s) {
  sessSel = s.id; $('handCard').hidden = false; $('handDetail').textContent = '';
  $('handTitle').textContent = `Hände der Sitzung vom ${dt(s.start_abs)} (${s.umgebung_name || s.umgebung})`;
  const load = async () => {
    const r = await api('archiv', 'haende', { sitzung: s.id, status: $('handFilter').value || undefined, limit: 1000 });
    table($('handTable'), [
      { h: 'Spiel', num: true, v: (x) => x.spiel }, { h: 'Hand', num: true, v: (x) => x.hand }, { h: 'Zeit', v: (x) => dt(x.abs_ms) },
      { h: 'Status', v: (x) => badge(x.status) }, { h: 'Gründe / Hinweise', v: (x) => (x.gruende || []).join('; ') },
    ], r.rows, { onRow: (x) => openHand(x), empty: 'Keine Hände.' });
  };
  $('handFilter').onchange = load;
  await load();
  const parts = (await api('archiv', 'teilhaende', { mitErsetzten: true })).filter((p) => p.sitzung === s.id);
  table($('partTable'), [
    { h: 'Spiel', num: true, v: (p) => p.spiel }, { h: 'Hand', num: true, v: (p) => p.hand }, { h: 'Qualität', v: (p) => (p.qualitaet === 'aktionen' ? 'Aktionen mit Beträgen (Prüfsumme bestätigt)' : 'nur Preflop-Aktionsarten') },
    { h: 'Beobachtet bis', v: (p) => STREETS[p.max_strasse] }, { h: 'Inhalt', v: (p) => p.inhalt }, { h: 'Ersetzt durch vollständige Hand', v: (p) => (p.ersetzt_durch ? 'ja' : 'nein') },
  ], parts, { empty: 'Keine Teilbeobachtungen.' });
  renderers.haende();
}
async function openHand(x) {
  const box = $('handDetail'); box.textContent = '';
  if (!x.hand_id || x.status === 'teilweise' || x.status === 'verworfen') {
    box.append(el('div', { class: 'info' }, `Spiel ${x.spiel}, Hand ${x.hand}: ${x.status}. ${(x.gruende || []).join('; ')}`));
    return;
  }
  const { hand: h, status } = await api('archiv', 'hand', { id: x.hand_id });
  if (!h) { box.append(el('p', { class: 'err' }, 'Hand nicht im Archiv gefunden.')); return; }
  const name = new Map(h.seats.map((s) => [s.seat, s.name]));
  const rows = h.actions.filter((a) => a.type !== 'ante').map((a) => ({ ...a, name: name.get(a.seat) }));
  box.append(el('h3', {}, `Spiel ${x.spiel}, Hand ${x.hand} – ${status ? status.status : ''}`));
  box.append(el('dl', { class: 'kv' },
    el('dt', {}, 'Blinds'), el('dd', {}, h.game ? `${nf(h.game.sb)} / ${nf(h.game.bb)}` : '–'),
    el('dt', {}, 'Button'), el('dd', {}, name.get(h.button) || '–'),
    el('dt', {}, 'Plätze'), el('dd', {}, h.seats.map((s) => `${s.name} (${nf(s.stack)})`).join(', ')),
    el('dt', {}, 'Eigene Karten'), el('dd', {}, h.heroCards || '–'),
    el('dt', {}, 'Board'), el('dd', {}, (h.board || []).join(' ') || '–'),
    el('dt', {}, 'Aufgedeckt'), el('dd', {}, (h.shown || []).map((x) => `${name.get(x.seat)}: ${x.cards}`).join(', ') || '–'),
    el('dt', {}, 'Gewinne'), el('dd', {}, Object.entries((h.result && h.result.collected) || {}).map(([s, c]) => `${name.get(Number(s))}: ${nf(c)}`).join(', ') || '–'),
    el('dt', {}, 'Quelle'), el('dd', {}, `${h.source.ns} · Methode ${h.method || 'model'}`)));
  const t = el('table');
  table(t, [{ h: 'Straße', v: (a) => STREETS[a.st] }, { h: 'Spieler', v: (a) => a.name }, { h: 'Aktion', v: (a) => a.type }, { h: 'Betrag', num: true, v: (a) => (a.amount ? nf(a.amount) : '') }, { h: 'auf', num: true, v: (a) => (a.to ? nf(a.to) : '') }, { h: 'All-in', v: (a) => (a.allIn ? 'ja' : '') }], rows);
  box.append(el('div', { class: 'tablewrap' }, t));
}

// ---------------------------------------------------------------- 6 · Spielerarchiv
const picked = new Set();
renderers.spieler = async () => {
  const rows = await api('archiv', 'spieler');
  picked.clear();
  table($('playerTable'), [
    { h: '', v: (r) => el('input', { type: 'checkbox', 'aria-label': `${r.name} auswählen`, onchange: (e) => { if (e.target.checked) picked.add(r.key); else picked.delete(r.key); } }) },
    { h: 'Name', v: (r) => r.name }, { h: 'Programm', v: (r) => r.umgebung }, { h: 'Identität', v: (r) => (r.art === 'stabil' ? 'fest (über Sitzungen)' : 'je Sitzung') },
    { h: 'Generisch', v: (r) => (r.generisch ? 'ja' : '') }, { h: 'Eigener', v: (r) => (r.eigener ? 'ja' : '') },
    { h: 'Hände (vollst./teilw.)', num: true, v: (r) => (r.haende ? `${r.haende.complete} / ${r.haende.partial}` : '') }, { h: 'Sitzungen', num: true, v: (r) => r.sitzungen },
    { h: 'Erstmals', v: (r) => dt(r.erstmals) }, { h: 'Zuletzt', v: (r) => dt(r.zuletzt) },
    { h: 'Zusammengeführt in', v: (r) => r.zusammengefuehrtIn }, { h: 'Prüfhinweis', v: (r) => r.pruefung },
  ], rows, { empty: 'Noch keine Spieler.' });
  const sug = await api('archiv', 'vorschlaege');
  const box = $('mergeSugg'); box.textContent = '';
  if (!sug.length) box.append(el('p', { class: 'muted' }, 'Keine Vorschläge.'));
  for (const s of sug) box.append(el('div', { class: 'row' }, `„${s.name}“ in ${s.umgebung}: ${s.keys.length} Sitzungsidentitäten (${s.grund}) `,
    btn('Zusammenführen bestätigen', async () => { await api('archiv', 'zusammenfuehren', { keys: s.keys, ziel: s.keys[0], grund: 'Vorschlag bestätigt' }).catch(fail('playerInfo')); renderers.spieler(); })));
  const merges = await api('archiv', 'zusammenfuehrungen');
  table($('mergeTable'), [{ h: 'Spieler', v: (m) => m.key }, { h: 'Ziel', v: (m) => m.ziel }, { h: 'Bestätigt', v: (m) => dt(m.bestaetigt) }, { h: 'Grund', v: (m) => m.grund },
    { h: '', v: (m) => btn('Aufheben', async () => { await api('archiv', 'zusammenfuehrungAufheben', { key: m.key }).catch(fail('playerInfo')); renderers.spieler(); }) }], merges, { empty: 'Keine.' });
};
$('bMergeSel').onclick = async () => {
  const keys = [...picked];
  if (keys.length < 2) { say('playerInfo', 'Mindestens zwei Spieler derselben Trainingsumgebung auswählen.'); return; }
  if (!confirm(`${keys.length} Spieler als dieselbe Person zusammenführen? Die Zuordnung lässt sich wieder aufheben.`)) return;
  const merge = (nachweis) => api('archiv', 'zusammenfuehren', { keys, ziel: keys[0], grund: 'manuell bestätigt', nachweis });
  try { await merge(null); say('playerInfo', 'Zusammengeführt.', 'ok'); renderers.spieler(); }
  catch (e) {
    // M2-a: generische Namen nur mit Identitätsnachweis (Beschreibung des Nutzers)
    if (!/Identitätsnachweis/.test(e.message)) { fail('playerInfo')(e); return; }
    const nachweis = prompt('Generischer Name: Woran erkennen Sie, dass es dieselbe Identität ist? (Pflichtangabe, mindestens 10 Zeichen)', '');
    if (nachweis === null) return;
    try { await merge(nachweis); say('playerInfo', 'Zusammengeführt (mit Nachweis).', 'ok'); renderers.spieler(); } catch (e2) { fail('playerInfo')(e2); }
  }
};
$('bPlayerDel').onclick = async () => {
  const keys = [...picked];
  if (keys.length !== 1) { say('playerInfo', 'Genau einen Spieler auswählen.'); return; }
  if (!confirm('Spieler löschen? Der Name wird in allen Händen durch ein Pseudonym ersetzt, Profil und Zuordnungen werden entfernt. Vorher eine Sicherung erstellen.')) return;
  try { const r = await api('archiv', 'spielerLoeschen', { key: keys[0] }); say('playerInfo', `Gelöscht (${r.hands ?? 0} Hände pseudonymisiert).`, 'ok'); renderers.spieler(); } catch (e) { fail('playerInfo')(e); }
};

// ---------------------------------------------------------------- 7 · Profile
renderers.profile = async () => {
  const rows = (await api('archiv', 'spieler')).filter((r) => !r.zusammengefuehrtIn);
  const sel = $('profSel'), keep = sel.value;
  sel.textContent = '';
  sel.append(el('option', { value: '' }, '– Spieler wählen –'));
  for (const r of rows) sel.append(el('option', { value: r.key }, `${r.name} · ${r.umgebung}${r.art === 'sitzung' ? ' · Sitzung' : ''}${r.haende ? ` · ${r.haende.total} Hände` : ''}`));
  sel.value = keep;
  sel.onchange = () => showProfile(sel.value);
  if (keep) showProfile(keep);
};
async function showProfile(key) {
  const box = $('profView'); box.textContent = '';
  if (!key) return;
  box.append(el('p', { class: 'muted' }, 'Profil wird berechnet …'));
  let p, per;
  try { [p, per] = await Promise.all([api('archiv', 'profil', { key }), api('archiv', 'sitzungsstatistik', { key })]); } catch (e) { box.textContent = e.message; return; }
  box.textContent = '';
  const b = p.basic;
  box.append(el('div', { class: 'card' }, el('h3', {}, `${p.names.join(' / ')}${p.eigener ? ' (eigener Spieler)' : ''}`), el('dl', { class: 'kv' },
    el('dt', {}, 'Trainingsumgebung'), el('dd', {}, p.umgebung || '–'),
    el('dt', {}, 'Identität'), el('dd', {}, `${p.art === 'stabil' ? 'fester Name über Sitzungen' : 'je Sitzung'}${p.generisch ? ' · generischer Name' : ''}${p.keys.length > 1 ? ` · ${p.keys.length} bestätigt zusammengeführte Identitäten` : ''}`),
    el('dt', {}, 'Stichprobe'), el('dd', {}, `${p.hands.complete} vollständige Hände, ${p.hands.partial} Teilbeobachtungen (Anteil ${pct(p.coverage.partialShare, 0)}), ${p.sessions} Sitzungen`),
    // K2 (H3): Abdeckung = beobachtete von sicher anwesenden Händen; fehlen Hände selektiv, gibt es keine Belastbarkeit und keinen Stil
    el('dt', {}, 'Abdeckung'), el('dd', {}, p.coverage.bekannt ? `${pct(p.coverage.anteil, 0)} beobachtet von ${p.coverage.anwesend} anwesenden Händen (vollständig ${pct(p.coverage.anteilVollstaendig, 0)}) · ${p.coverage.selektion.grund}${p.coverage.selektion.selektiv ? ' – selektiv fehlend: Kennzahlen nur unter Vorbehalt' : ''}` : 'unbekannt (Daten vor Format /2) – Kennzahlen nur unter Vorbehalt'),
    el('dt', {}, 'Beobachtungszeitraum'), el('dd', {}, `${dt(p.firstSeen)} – ${dt(p.lastSeen)}`),
    el('dt', {}, 'Stilkategorie'), el('dd', {}, p.style ? `${p.style.text} (Methode ${p.style.method}; ${p.style.basis})` : '–'),
    el('dt', {}, 'Prüfhinweis'), el('dd', {}, p.pruefung || '–'),
    el('dt', {}, 'Methode'), el('dd', {}, `${p.method} · ${p.version} · Intervalle: Wilson 95 %`))));
  const g = el('div', { class: 'grid2' });
  const basic = el('table');
  const sch = (x) => (x.schranken ? ` · Schranken ${pct(x.schranken.lo, 0)}–${pct(x.schranken.hi, 0)} (${x.schranken.fehlend} Hände nicht beobachtet)` : '');
  table(basic, [{ h: 'Kennzahl', v: (r) => r.l }, { h: 'Wert (Gelegenheiten, 95 %-Intervall)', v: (r) => r.v }, { h: 'davon aus vollst. / teilw. Händen', v: (r) => r.q }], [
    { l: 'VPIP', v: `${rateTxt(b.vpip)}${sch(b.vpip)}`, q: `${b.vpip.quellen.vollstaendig.join('/')} · ${b.vpip.quellen.teilweise.join('/')}` },
    { l: 'PFR', v: `${rateTxt(b.pfr)}${sch(b.pfr)}`, q: `${b.pfr.quellen.vollstaendig.join('/')} · ${b.pfr.quellen.teilweise.join('/')}` },
    { l: b.af.label, v: b.af.value == null ? 'keine Gelegenheit' : `${b.af.value === Infinity ? '∞' : nf(b.af.value, 2)} (${b.af.bets} Bets/Raises, ${b.af.calls} Calls)`, q: '' },
    { l: b.afq.label, v: rateTxt(b.afq), q: '' },
    { l: 'Preflop-Raise auf … BB (Median)', v: b.preflopRaiseBB && b.preflopRaiseBB.n ? `${nf(b.preflopRaiseBB.median, 1)} BB (n = ${b.preflopRaiseBB.n})` : '–', q: '' },
  ]);
  g.append(el('div', { class: 'card' }, el('h3', {}, 'Grundkennzahlen (vollständige Hände + geprüfte Teilbeobachtungen)'), basic));
  const adv = el('table');
  const advAll = Object.values(p.advanced), advSeen = advAll.filter((r) => r.n > 0);
  table(adv, [{ h: 'Kennzahl', v: (r) => r.label }, { h: 'Wert', v: (r) => (r.kind === 'ratio' ? `${nf(r.value, 2)} (${r.x}/${r.n})` : rateTxt(r)) }], advSeen, { empty: 'Noch keine Gelegenheit für erweiterte Kennzahlen.' });
  g.append(el('div', { class: 'card' }, el('h3', {}, 'Erweiterte Kennzahlen (nur vollständige Hände)'), adv,
    advAll.length > advSeen.length ? el('p', { class: 'muted' }, `Ohne Gelegenheit (nicht berechenbar): ${advAll.filter((r) => !(r.n > 0)).map((r) => r.label).join(', ')}.`) : null));
  const st = el('table');
  table(st, [{ h: 'Straße', v: (r) => r.street }, { h: 'ohne / gegen Einsatz', num: true, v: (r) => `${r.ohneEinsatz} / ${r.gegenEinsatz}` },
    ...['check', 'bet'].map((t) => ({ h: `${t} (ohne Einsatz)`, num: true, v: (r) => (r.ohneEinsatz ? pct(r[t].rate, 0) : '–') })),
    ...['fold', 'call', 'raise'].map((t) => ({ h: `${t} (gegen Einsatz)`, num: true, v: (r) => (r.gegenEinsatz ? pct(r[t].rate, 0) : '–') }))], b.streets);
  g.append(el('div', { class: 'card' }, el('h3', {}, 'Aktionshäufigkeiten je Straße (beschreibend: Entscheidungen sind nicht unabhängig)'), st));
  const sz = el('table');
  table(sz, [{ h: 'Straße', v: (r) => r.street }, { h: 'Einsätze', num: true, v: (r) => r.n }, { h: 'Median (Anteil am Pot)', num: true, v: (r) => (r.n ? pct(r.median, 0) : '–') }, { h: 'Mittlere Hälfte', v: (r) => (r.n ? `${pct(r.q1, 0)} – ${pct(r.q3, 0)}` : '–') }],
    b.sizes.map((q, i) => ({ street: STREETS[i], ...(q || { n: 0 }) })));
  g.append(el('div', { class: 'card' }, el('h3', {}, 'Einsatzgrößen (Bet/Raise relativ zum Pot)'), sz));
  const re = el('table');
  table(re, [{ h: 'Einsatz des Gegners', v: (r) => r.k }, { h: 'Fälle', num: true, v: (r) => r.n }, { h: 'Fold', num: true, v: (r) => (r.n ? pct(r.fold / r.n, 0) : '–') }, { h: 'Call', num: true, v: (r) => (r.n ? pct(r.call / r.n, 0) : '–') }, { h: 'Raise', num: true, v: (r) => (r.n ? pct(r.raise / r.n, 0) : '–') }],
    Object.entries(b.reaction).map(([k, v]) => ({ k: { klein: 'klein (< 1/3 Pot)', mittel: 'mittel (≤ 2/3 Pot)', gross: 'groß (≤ 1 Pot)', ueberpot: 'Überpot (> 1 Pot)' }[k] || k, ...v })));
  g.append(el('div', { class: 'card' }, el('h3', {}, 'Reaktion auf Einsatzgrößen'), re));
  const pos = el('table');
  table(pos, [{ h: 'Position', v: (r) => r[0] }, { h: 'VPIP', v: (r) => rateTxt(r[1].vpip) }, { h: 'PFR', v: (r) => rateTxt(r[1].pfr) }], Object.entries(p.byPosition));
  g.append(el('div', { class: 'card' }, el('h3', {}, 'Nach Position (nur vollständige Hände)'), pos));
  box.append(g);
  const pat = el('table');
  table(pat, [{ h: 'Art', v: (r) => r.art }, { h: 'Muster', v: (r) => r.text }, { h: 'Beleg', v: (r) => r.beleg }, { h: 'Methode', v: (r) => r.method }], p.patterns || [], { empty: 'Keine Muster mit ausreichender Datenbasis.' });
  box.append(el('div', { class: 'card' }, el('h3', {}, 'Verhaltensmuster (nur bei eindeutigen Intervallen)'), pat));
  const ch = el('table');
  const LBL = { vpip: 'VPIP', pfr: 'PFR', threeBet: '3-Bet', cbetFlop: 'Continuation Bet Flop', foldToCbetFlop: 'Fold gegen C-Bet', wtsd: 'Went to Showdown', afq: 'Aggression Frequency' };
  table(ch, [
    { h: 'Kennzahl', v: (r) => LBL[r.stat] || r.stat }, { h: 'Gelegenheiten', num: true, v: (r) => r.n },
    { h: 'Ergebnis', v: (r) => (r.changed ? `Veränderung erkannt (Effekt ${pct(r.effect, 0)})` : r.before ? 'keine gesicherte Veränderung' : 'zu wenige Gelegenheiten für eine Prüfung') },
    { h: 'vorher → nachher', v: (r) => (r.before ? `${pct(r.before.rate, 0)} (n = ${r.before.n}) → ${pct(r.after.rate, 0)} (n = ${r.after.n})` : '–') },
    { h: 'ab', v: (r) => (r.changed && r.changeAt ? dt(r.changeAt.ts) : '–') },
  ], (p.changes && p.changes.results) || [], { empty: 'Keine Daten.' });
  box.append(el('div', { class: 'card' }, el('h3', {}, 'Veränderungen im Zeitverlauf'), el('p', { class: 'muted' }, p.changes ? `${p.changes.verfahren}; ${p.changes.basis}; Methode ${p.changes.method}` : ''), ch));
  const ps = el('table');
  table(ps, [{ h: 'Sitzung', v: (r) => dt(r.start) }, { h: 'Hände (inkl. Teilbeob.)', num: true, v: (r) => r.hands }, { h: 'VPIP', v: (r) => rateTxt(r.vpip) }, { h: 'PFR', v: (r) => rateTxt(r.pfr) }, { h: 'AF (Bets/Calls)', v: (r) => `${r.af.bets}/${r.af.calls}` }], Array.isArray(per) ? per : []);
  box.append(el('div', { class: 'card' }, el('h3', {}, 'Kennzahlen je Sitzung'), ps));
}

// ---------------------------------------------------------------- 8 · Trainingsanalyse
renderers.training = async () => {
  const reps = await api('archiv', 'berichte', {});
  table($('repTable'), [
    { h: 'Sitzung', v: (r) => dt(r.start) }, { h: 'Programm', v: (r) => r.umgebungName || r.umgebung }, { h: 'Hände (vollst.)', num: true, v: (r) => r.datengrundlage.vollstaendig },
    { h: 'mit eigenem Platz', num: true, v: (r) => r.datengrundlage.mitEigenemPlatz }, { h: 'Netto (BB)', num: true, v: (r) => nf(r.beobachtet.nettoBB, 2) },
    { h: 'VPIP', v: (r) => rateTxt(r.beobachtet.vpip) }, { h: 'PFR', v: (r) => rateTxt(r.beobachtet.pfr) }, { h: 'Entscheidungen', num: true, v: (r) => r.beobachtet.entscheidungen },
    { h: 'Erstellt', v: (r) => dt(r.erstellt) },
  ], reps, { onRow: (r) => openReport(r.sitzung), empty: 'Noch keine Trainingsberichte (nur Sitzungen mit erkanntem eigenem Platz).' });
};
async function openReport(sitzung) {
  const box = $('repDetail'); box.textContent = '';
  const r = await api('archiv', 'bericht', { sitzung });
  if (!r) return;
  box.append(el('div', { class: 'card' }, el('h3', {}, `Bericht ${dt(r.start)} · ${r.umgebungName || r.umgebung}`),
    el('dl', { class: 'kv' },
      el('dt', {}, 'Datengrundlage'), el('dd', {}, `${r.datengrundlage.haendeErkannt} erkannte Hände: ${r.datengrundlage.vollstaendig} vollständig, ${r.datengrundlage.teilweise} teilweise, ${r.datengrundlage.verworfen} verworfen, ${r.datengrundlage.dubletten} Dubletten; bewertet: ${r.datengrundlage.mitEigenemPlatz} mit eigenem Platz (${r.datengrundlage.mitEigenenKarten} mit eigenen Karten)`),
      el('dt', {}, 'Beobachtetes Ergebnis'), el('dd', {}, `${nf(r.beobachtet.nettoChips)} Chips (${nf(r.beobachtet.nettoBB, 2)} BB) – stark vom Zufall geprägt; ${r.beobachtet.basis || ''}${r.beobachtet.vorbehalt ? ` – ${r.beobachtet.vorbehalt}` : ''}`),
      el('dt', {}, 'Mathematische Bewertung'), el('dd', {}, `${r.mathematisch.entscheidungenGegenEinsatz} Entscheidungen gegen einen Einsatz; ${r.mathematisch.callsUnterBreakEvenGegenZufall} Calls lagen selbst gegen zufällige Hände unter der Break-even-Equity. ${r.mathematisch.hinweis}`),
      el('dt', {}, 'Methode'), el('dd', {}, `${r.method} · ${r.version}`)),
    el('ul', {}, r.hinweise.map((h) => el('li', {}, h)))));
  const rows = r.haende.flatMap((h) => h.decisions.map((d) => ({ ...d, hand: h.hand, heroCards: h.heroCards })));
  const t = el('table');
  table(t, [
    { h: 'Hand', num: true, v: (d) => d.hand }, { h: 'Straße', v: (d) => d.street }, { h: 'Position', v: (d) => d.position }, { h: 'Karten', v: (d) => d.heroCards }, { h: 'Board', v: (d) => d.board },
    { h: 'Beobachtet', v: (d) => `${d.beobachtet.aktion}${d.beobachtet.betrag ? ` ${nf(d.beobachtet.betrag)}` : ''}` },
    { h: 'Pot / zu zahlen / gewinnbar', num: true, v: (d) => `${nf(d.mathematisch.pot)} / ${nf(d.mathematisch.zuZahlen)}${d.mathematisch.gewinnbarerPot != null ? ` / ${nf(d.mathematisch.gewinnbarerPot)}` : ''}` },
    { h: 'Break-even', num: true, v: (d) => (d.mathematisch.potOdds ? pct(d.mathematisch.potOdds.breakEven) : '–') },
    { h: 'Equity gg. Zufallshände', num: true, v: (d) => (d.mathematisch.equityZufall ? `${pct(d.mathematisch.equityZufall.wert)}${d.mathematisch.equityZufall.ci95 ? ` ± ${pct(d.mathematisch.equityZufall.ci95)}` : ''} (${d.mathematisch.equityZufall.method})` : '–') },
    { h: 'Equity gg. Vorwissen', num: true, v: (d) => (d.mathematisch.equityVorwissen ? `${pct(d.mathematisch.equityVorwissen.wert)} (${d.mathematisch.equityVorwissen.method})` : '–') },
    { h: 'Hypothetische Alternative', v: (d) => (d.hypothetisch ? `${d.hypothetisch.vergleich}: ${d.hypothetisch.rechnung} – ${d.hypothetisch.hinweis} (${d.hypothetisch.method})` : '–') },
    { h: 'Unsichere Annahmen', v: (d) => (d.annahmen || []).join('; ') },
  ], rows, { empty: 'Keine eigenen Entscheidungen.' });
  box.append(el('div', { class: 'card' }, el('h3', {}, 'Entscheidungen'), el('div', { class: 'tablewrap' }, t)));
}

// ---------------------------------------------------------------- 9 · Excel-Export
renderers.export = async () => {};
$('bXlsx').onclick = async () => {
  say('expInfo', 'Export läuft …');
  try { const r = await api('system', 'exportXlsx'); say('expInfo', `Gespeichert: ${r.file} (${r.sheets.length} Blätter, ${mb(r.bytes)}).`, 'ok'); } catch (e) { if (e.message === 'abgebrochen') say('expInfo', ''); else fail('expInfo')(e); }
};
$('bCsv').onclick = async () => {
  say('expInfo', 'Export läuft …');
  try { const r = await api('system', 'exportCsv'); say('expInfo', `Gespeichert: ${r.files.length} CSV-Dateien in ${r.dir}.`, 'ok'); } catch (e) { if (e.message === 'abgebrochen') say('expInfo', ''); else fail('expInfo')(e); }
};

// ---------------------------------------------------------------- 10 · Einstellungen und Datensicherung
renderers.einstellungen = async () => {
  const s = await api('system', 'status');
  const kv = $('sysInfo'); kv.textContent = '';
  for (const [k, v] of [['Version', s.version], ['Build', s.build ? `${s.build.commit.slice(0, 10)} · ${dt(s.build.built)}` : 'Entwicklungsstand'], ['Datenordner', s.data], ['Betrieb', s.portable ? 'portabel (Daten neben dem Programm)' : 'Nutzerdatenordner']]) kv.append(el('dt', {}, k), el('dd', {}, v));
  const envs = await api('archiv', 'umgebungen');
  table($('envSetTable'), [
    { h: 'Programm', v: (e) => `${e.name}${e.version ? ` ${e.version}` : ''}` },
    { h: 'Spieleridentität', v: (e) => el('select', { onchange: (ev) => setEnv(e.id, { identitaet: ev.target.value }) }, el('option', { value: 'sitzung', selected: e.identitaet === 'sitzung' }, 'je Sitzung'), el('option', { value: 'stabil', selected: e.identitaet === 'stabil' }, 'feste Namen über Sitzungen')) },
    { h: 'Generische Namen fest', v: (e) => el('input', { type: 'checkbox', checked: e.generischStabil, onchange: (ev) => setEnv(e.id, { generischStabil: ev.target.checked }), 'aria-label': 'Generische Namen als feste Identitäten' }) },
    { h: 'Quelle', v: (e) => ({ 'eigenes-programm': 'eigenes Programm', synthetisch: 'synthetisch', 'fremdes-programm': 'fremdes Programm', unbekannt: 'unbekannt' })[e.quelle && e.quelle.quellklasse] || 'unbekannt' },
    { h: 'Freigabe (Nachweis)', v: (e) => el('span', {}, e.freigegeben ? '✔ freigegeben' : `✘ ${e.freigabeGrund}`, ' ',
      e.quelle && e.quelle.quellklasse === 'eigenes-programm' && !e.freigegeben ? btn('Programmdatei prüfen …', async () => { try { await api('system', 'quelleNachweisen', { id: e.id }); say('envSetInfo', 'Nachweis angelegt – Umgebung freigegeben.', 'ok'); renderers.einstellungen(); } catch (x) { if (x.message !== 'abgebrochen') fail('envSetInfo')(x); } }) : '',
      e.freigegeben ? btn('Widerrufen', async () => { if (!confirm('Freigabe widerrufen? Daten dieser Umgebung werden danach nicht mehr angezeigt, profiliert oder exportiert (sie bleiben gespeichert).')) return; try { await api('system', 'nachweisWiderrufen', { id: e.id }); renderers.einstellungen(); } catch (x) { fail('envSetInfo')(x); } }, { class: 'danger' }) : '') },
    { h: 'Eigener Spielername', v: (e) => el('span', {}, e.eigenerBestaetigt ? `${e.eigenerName} (bestätigt)` : 'nicht festgelegt', ' ', btn('Festlegen …', async () => { const n = prompt('Name, unter dem Sie selbst in diesem Programm spielen (wird über alle Sitzungen als „eigener Spieler“ geführt; leer = aufheben):', e.eigenerName || ''); if (n === null) return; try { await api('archiv', 'eigenerSpieler', { id: e.id, name: n.trim() || null }); renderers.einstellungen(); } catch (x) { fail('envSetInfo')(x); } })) },
    { h: 'Aktiv', v: (e) => el('input', { type: 'checkbox', checked: e.aktiv, onchange: (ev) => setEnv(e.id, { aktiv: ev.target.checked }), 'aria-label': 'Aktiv' }) },
    { h: '', v: (e) => (e.mitgeliefert ? '' : btn('Löschen', async () => { if (!confirm('Trainingsumgebung löschen?')) return; await api('archiv', 'umgebungLoeschen', { id: e.id }).then(() => renderers.einstellungen(), fail('envSetInfo')); }, { class: 'danger' })) },
  ], envs);
  try {
    const log = await api('archiv', 'protokoll', { limit: 200 });
    table($('logTable'), [{ h: 'Zeit', v: (r) => dt(r.ts) }, { h: 'Art', v: (r) => r.art }, { h: 'Angaben', v: (r) => JSON.stringify(r.daten).slice(0, 200) }], log);
  } catch (e) { table($('logTable'), [{ h: 'Hinweis', v: () => e.message }], [{}]); }
};
async function setEnv(id, s) {
  try { await api('archiv', 'umgebungFestlegung', { id, ...s }); say('envSetInfo', 'Gespeichert. Wirkt für künftige Auswertungen; bereits übernommene Sitzungen bleiben unverändert (bei Bedarf „Neu auswerten“).', 'ok'); }
  catch (e) { fail('envSetInfo')(e); }
}
$('bDataOpen').onclick = () => api('system', 'datenordnerOeffnen').catch(fail('dataInfo'));
$('bDataChoose').onclick = async () => { try { const r = await api('system', 'datenordnerWaehlen'); say('dataInfo', `${r.folder}: ${r.hinweis}`, 'ok'); } catch (e) { if (e.message !== 'abgebrochen') fail('dataInfo')(e); } };
$('bDataStd').onclick = async () => { try { const r = await api('system', 'datenordnerStandard'); say('dataInfo', `${r.folder}: ${r.hinweis}`, 'ok'); } catch (e) { fail('dataInfo')(e); } };
$('bLic').onclick = async () => { try { const r = await api('system', 'lizenzen'); if (r.hinweis) say('dataInfo', r.hinweis); } catch (e) { fail('dataInfo')(e); } };
$('bBackup').onclick = async () => {
  say('bakInfo', 'Sicherung läuft …');
  try { const r = await api('system', 'sicherung', { inhalt: $('bakName').value }); say('bakInfo', `Geprüfte Sicherung erstellt: ${r.file} (${mb(r.bytes)}, ${Object.keys(r.counts).length} Tabellen abgeglichen).`, 'ok'); } catch (e) { fail('bakInfo')(e); }
};
$('bRestore').onclick = async () => {
  try { const r = await api('system', 'wiederherstellen'); say('bakInfo', `Wiederhergestellt${r.ok ? ' und geprüft' : ' – Prüfung meldet Abweichungen'}. Vorheriger Stand gesichert: ${r.safety || '–'}.`, r.ok ? 'ok' : 'err'); } catch (e) { if (e.message !== 'abgebrochen') fail('bakInfo')(e); }
};
$('bVerify').onclick = async () => {
  try { const v = await api('archiv', 'pruefen'); say('bakInfo', v.ok ? 'Archiv geprüft: keine Fehler.' : `Prüfung: ${JSON.stringify(v).slice(0, 400)}`, v.ok ? 'ok' : 'err'); } catch (e) { fail('bakInfo')(e); }
};

show('aufnahme');
