// Bereich 4 – Layoutkalibrierung (wird erst beim Öffnen des Bereichs geladen). Arbeitet nur auf ABGESCHLOSSENEN Aufzeichnungen
// (der Hauptprozess liefert während einer Aufnahme keine Bilder). Verwendet den Kalibrierungsassistenten der Baseline
// (calibrate-ui.js) und speichert das Ergebnis als Trainingsumgebung (Layoutprofil + Grammatik + Festlegungen) im Archiv.
import { createWizard } from './calibrate-ui.js';
import { newLayout, validateLayout, exportLayout, layoutStatus } from '../src/vision/layout.js';
import { recognizeFrame } from '../src/vision/recognize.js';
import { compileGrammar } from '../src/layouts/grammar.js';

export function initCalibration({ $, api, el, say }) {
  const S = { rec: null, times: [], layout: null, cache: new Map(), grammars: new Map() };

  async function frameImage(i) {
    if (S.cache.has(i)) return S.cache.get(i);
    const r = await api('aufnahme', 'frame', { id: S.rec, seq: i });
    const bmp = await createImageBitmap(new Blob([r.frame.png], { type: 'image/png' }));
    const c = el('canvas'); c.width = bmp.width; c.height = bmp.height;
    const ctx = c.getContext('2d'); ctx.drawImage(bmp, 0, 0);
    const data = ctx.getImageData(0, 0, c.width, c.height);
    if (S.cache.size > 40) S.cache.delete(S.cache.keys().next().value);
    S.cache.set(i, data);
    return data;
  }
  function setLayout(L) {
    S.layout = L;
    const st = layoutStatus(L);
    const log = L.regions.log ? `Textprotokoll eingerahmt${L.logGrammar ? `, Grammatik ${L.logGrammar}` : ' – Grammatik fehlt'}` : 'kein Textprotokoll eingerahmt (ohne Protokoll werden keine Hände übernommen)';
    say('layoutInfo', `Profil ${L.id} (${L.trainer}): ${st.calibrated ? 'Bildbereiche vollständig kalibriert' : `nicht vollständig kalibriert – es fehlen: ${st.missing.slice(0, 12).join(', ')}${st.missing.length > 12 ? ' …' : ''}`} · ${L.checks.length} Prüfpunkte · ${log}.`);
    frameUi();
  }
  const wizard = createWizard({
    $, getLayout: () => S.layout, setLayout: (L) => setLayout(L), hasFrames: () => S.times.length > 0, frameImage: (i) => frameImage(i),
    frameIndex: () => +$('frameIdx').value, frameCount: () => S.times.length,
    setFrame: (i) => { $('frameIdx').value = String(i); frameUi(); $('preview').focus(); }, redraw: () => frameUi(),
  });
  let token = 0;
  async function frameUi() {
    const n = S.times.length;
    $('frameIdx').max = String(Math.max(0, n - 1));
    if (+$('frameIdx').value > n - 1) $('frameIdx').value = '0';
    if (!n) { $('frameLbl').textContent = ''; $('frameResult').textContent = ''; wizard.showFrame(null, null); return; }
    const i = +$('frameIdx').value, my = ++token;
    $('frameLbl').textContent = `Bild ${i + 1} von ${n}`;
    let img;
    try { img = await frameImage(i); } catch (e) { $('frameResult').textContent = e.message; return; }
    if (my !== token) return;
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

  async function refreshRecordings() {
    const sel = $('calRec'), keep = sel.value;
    sel.textContent = '';
    const list = (await api('aufnahme', 'list')).list.filter((r) => ['abgeschlossen', 'wiederhergestellt'].includes(r.status) && !r.open)
      .sort((a, b) => String(b.created).localeCompare(String(a.created)));
    if (!list.length) sel.append(el('option', { value: '' }, '– keine abgeschlossene Aufzeichnung –'));
    for (const r of list) sel.append(el('option', { value: r.id }, `${String(r.created || '').slice(0, 16).replace('T', ' ')} · ${r.trainer} · ${r.frames} Bilder`));
    if (keep) sel.value = keep;
  }
  async function refreshGrammars() {
    for (const g of await api('archiv', 'grammatiken')) if (!S.grammars.has(g.id)) S.grammars.set(g.id, g);
    const sel = $('calLogGrammar'), keep = (S.layout && S.layout.logGrammar) || sel.value;
    sel.textContent = '';
    sel.append(el('option', { value: '' }, '– kein Protokoll –'));
    for (const [id, g] of S.grammars) sel.append(el('option', { value: id }, g.label || id));
    sel.value = keep || '';
  }
  $('bCalLoad').onclick = async () => {
    const id = $('calRec').value;
    if (!id) return;
    try {
      S.rec = id; S.cache.clear();
      S.times = (await api('aufnahme', 'times', { id })).times;
      $('frameIdx').value = '0';
      say('calStatus', `${S.times.length} Bilder geladen.`);
      frameUi();
    } catch (e) { say('calStatus', `Bilder nicht ladbar: ${e.message}`, 'err'); }
  };
  $('bLNew').onclick = () => { try { setLayout(newLayout({ id: $('lId').value.trim(), trainer: $('lTrainer').value.trim(), seats: Number($('lSeats').value) || 0 })); } catch (e) { say('layoutInfo', e.message, 'err'); } };
  $('bLLoad').onclick = async () => {
    try { const r = await api('system', 'jsonLaden', { titel: 'Layoutprofil laden' }); setLayout(validateLayout(JSON.parse(r.text))); refreshGrammars(); }
    catch (e) { if (e.message !== 'abgebrochen') say('layoutInfo', `Profil abgelehnt: ${e.message}`, 'err'); }
  };
  $('bLExport').onclick = async () => {
    if (!S.layout) return;
    try { const r = await api('system', 'jsonSpeichern', { name: `layout-${S.layout.id}.json`, text: JSON.stringify(exportLayout(S.layout), null, 1) }); say('layoutInfo', `Exportiert: ${r.file}`, 'ok'); }
    catch (e) { if (e.message !== 'abgebrochen') say('layoutInfo', e.message, 'err'); }
  };
  $('bGrammarLoad').onclick = async () => {
    try {
      const r = await api('system', 'jsonLaden', { titel: 'Grammatik des Textprotokolls laden' });
      const g = JSON.parse(r.text);
      compileGrammar(g); // prüft Aufbau, Muster und Grenzen
      S.grammars.set(g.id, g);
      if (S.layout) { S.layout.logGrammar = g.id; }
      await refreshGrammars();
      if (S.layout) setLayout(S.layout);
      say('calStatus', `Grammatik ${g.id} geladen und geprüft.`, 'ok');
    } catch (e) { if (e.message !== 'abgebrochen') say('calStatus', `Grammatik abgelehnt: ${e.message}`, 'err'); }
  };
  $('bEnvSave').onclick = async () => {
    const L = S.layout;
    if (!L) { say('envInfo', 'Zuerst ein Profil anlegen oder laden.', 'err'); return; }
    if (!L.checks.length) { say('envInfo', 'Ohne gelernte Prüfpunkte kann das Layout in Aufzeichnungen nicht erkannt werden – bitte Schritt „Prüfpunkte“ abschließen.', 'err'); return; }
    const grammar = L.logGrammar ? S.grammars.get(L.logGrammar) || null : null;
    if (L.logGrammar && !grammar) { say('envInfo', `Grammatik ${L.logGrammar} nicht geladen.`, 'err'); return; }
    try {
      const r = await api('archiv', 'umgebungSpeichern', { layout: exportLayout(L), grammar, version: $('envVersion').value.trim() || null, identitaet: $('envIdent').value, generischStabil: $('envGenStable').checked, autorisiert: $('envAuth').checked });
      say('envInfo', `Gespeichert als Trainingsumgebung „${r.name}“ (${r.id}).${!L.regions.log || !grammar ? ' Hinweis: ohne Textprotokoll und Grammatik werden keine Hände übernommen.' : ''} Bereits ausgewertete Aufzeichnungen können in der Aufnahmeverwaltung neu ausgewertet werden.`, 'ok');
    } catch (e) { say('envInfo', `Nicht gespeichert: ${e.message}`, 'err'); }
  };
  async function fromEnvironment(id) {
    try {
      const e = await api('archiv', 'umgebungVoll', { id });
      if (e.grammatik) S.grammars.set(e.grammatik.id, e.grammatik);
      setLayout(validateLayout(e.layout));
      $('envVersion').value = e.version || ''; $('envIdent').value = e.identitaet; $('envGenStable').checked = e.generischStabil; $('envAuth').checked = e.autorisiert;
      await refreshGrammars();
    } catch (err) { say('layoutInfo', err.message, 'err'); }
  }
  return { refreshRecordings, refreshGrammars, fromEnvironment };
}
