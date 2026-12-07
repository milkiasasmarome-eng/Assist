// Betriebsart A – grafischer Kalibrierungsassistent (Modul 06). Bereiche werden mit der Maus oder der Tastatur auf dem Vorschaubild
// aufgezogen, ausgewählt, verschoben, in der Größe geändert und gelöscht. Die Rechenlogik (Treffer-Test, Normalisierung, Zuordnung
// zum Profil, Schrittstand) liegt in src/vision/regions.js und ist dort getestet. Lädt weder Coach noch Strategie.
import {
  hitTest, rectFromPoints, moveRect, resizeRect, nudge, centeredRect, toPixelRect, regionTypes, getRegion, setRegion, addSeat, listRegions,
  nextFreeType, STEPS, stepStatus, progress, frameReport, summarizeReports, sampleFrames, labelOf, kindOf,
} from '../src/vision/regions.js';
import { layoutStatus } from '../src/vision/layout.js';
import { recognizeFrame, learnCard, learnFace, learnNumber, learnName, learnWord, learnAction, learnButton, cardBounds } from '../src/vision/recognize.js';
import { meanColor } from '../src/vision/image.js';

const COLORS = { check: '#ffffff', card: '#ffcc00', number: '#ff66cc', name: '#33dd77', glyph: '#ff8800', action: '#66b3ff', button: '#ff4444', log: '#c39bff' };
const STATE_COLORS = { erkannt: '#2da44e', unsicher: '#e3a008', leer: '#8c959f', unpassend: '#cf222e' };
const pct = (v) => `${(v * 100).toFixed(1).replace('.', ',')} %`;
const describe = (r) => `links ${pct(r.x)}, oben ${pct(r.y)}, Breite ${pct(r.w)}, Höhe ${pct(r.h)}`;

/**
 * Bereichseditor auf einem Canvas. Rechtecke sind relativ (0..1) zum gezeichneten Rahmen (Canvasgröße).
 * opts: items() → [{ key, label, rect, color }], draw(ctx) zeichnet den Hintergrund, selected/select(key), activeType() → Schlüssel für
 * neue Rechtecke, change(key, rect), remove(key), create(key, rect), announce(text), enabled() → bool; moveInside: false = Ziehen
 * innerhalb eines Rechtecks zeichnet neu (nur Griffe des ausgewählten Rechtecks ändern die Größe).
 */
export function createEditor(canvas, opts) {
  const ctx = canvas.getContext('2d');
  let drag = null;
  const pos = (e) => { const b = canvas.getBoundingClientRect(); return { x: ((e.clientX - b.left) * canvas.width) / b.width, y: ((e.clientY - b.top) * canvas.height) / b.height }; };
  const W = () => canvas.width, H = () => canvas.height;
  const active = () => opts.items().filter((i) => !i.passive); // nur aktive Bereiche sind auswählbar
  function render() {
    opts.draw(ctx);
    const sel = opts.selected();
    for (const it of opts.items()) {
      const p = toPixelRect(it.rect, W(), H());
      ctx.lineWidth = it.key === sel ? 3 : 2;
      ctx.setLineDash(it.key === sel ? [] : [6, 3]);
      ctx.strokeStyle = '#000'; ctx.strokeRect(p.x - 1, p.y - 1, p.w + 2, p.h + 2); // dunkler Rand: auf hellem und dunklem Grund sichtbar
      ctx.strokeStyle = it.color; ctx.strokeRect(p.x, p.y, p.w, p.h);
      if (it.key === sel) {
        ctx.setLineDash([]);
        ctx.fillStyle = it.color;
        for (const [hx, hy] of [[0, 0], [0.5, 0], [1, 0], [1, 0.5], [1, 1], [0.5, 1], [0, 1], [0, 0.5]]) ctx.fillRect(p.x + hx * p.w - 4, p.y + hy * p.h - 4, 8, 8);
      }
      if (it.tag) {
        ctx.font = '12px system-ui, sans-serif'; ctx.setLineDash([]);
        const tw = ctx.measureText(it.tag).width + 6;
        ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.fillRect(p.x, Math.max(0, p.y - 16), tw, 15);
        ctx.fillStyle = '#fff'; ctx.fillText(it.tag, p.x + 3, Math.max(11, p.y - 4));
      }
    }
    ctx.setLineDash([]);
    if (drag && drag.mode === 'new' && drag.cur) {
      ctx.strokeStyle = '#00e0ff'; ctx.lineWidth = 2; ctx.setLineDash([4, 4]);
      ctx.strokeRect(drag.start.x, drag.start.y, drag.cur.x - drag.start.x, drag.cur.y - drag.start.y);
      ctx.setLineDash([]);
    }
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (!opts.enabled() || e.button !== 0) return;
    const p = pos(e);
    let hit = hitTest(active(), p.x, p.y, W(), H(), { selected: opts.selected(), tol: Math.max(5, W() / 120) });
    if (hit && hit.handle === 'move' && opts.moveInside === false) hit = null; // vergrößerte Karte: Ziehen zeichnet neu
    if (hit) {
      opts.select(hit.key);
      const it = opts.items().find((i) => i.key === hit.key);
      drag = { mode: hit.handle === 'move' ? 'move' : 'resize', handle: hit.handle, key: hit.key, start: p, orig: it.rect };
    } else if (opts.activeType()) drag = { mode: 'new', start: p, cur: p };
    else { opts.announce('Für diesen Schritt ist kein freier Bereichstyp gewählt.'); return; }
    canvas.setPointerCapture(e.pointerId);
    e.preventDefault();
    canvas.focus({ preventScroll: true }); // danach direkt mit der Tastatur weiter
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) {
      if (!opts.enabled()) return;
      const p = pos(e);
      const hit = hitTest(active(), p.x, p.y, W(), H(), { selected: opts.selected(), tol: Math.max(5, W() / 120) });
      const cur = { move: 'move', n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize', ne: 'nesw-resize', sw: 'nesw-resize', nw: 'nwse-resize', se: 'nwse-resize' };
      canvas.dataset.cursor = hit ? cur[hit.handle] : 'crosshair';
      return;
    }
    const p = pos(e);
    if (drag.mode === 'new') { drag.cur = p; render(); return; }
    const dx = (p.x - drag.start.x) / W(), dy = (p.y - drag.start.y) / H();
    const r = drag.mode === 'move' ? moveRect(drag.orig, dx, dy) : resizeRect(drag.orig, drag.handle, dx, dy, 3 / Math.min(W(), H()));
    opts.change(drag.key, r, { live: true });
  });
  const end = (e) => {
    if (!drag) return;
    const d = drag; drag = null;
    if (d.mode === 'new') {
      const r = rectFromPoints(d.start, pos(e), W(), H());
      if (r) opts.create(opts.activeType(), r); else render();
    } else opts.change(d.key, getItemRect(d.key) || d.orig, { live: false });
  };
  const getItemRect = (key) => (opts.items().find((i) => i.key === key) || {}).rect;
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', () => { drag = null; render(); });
  canvas.addEventListener('keydown', (e) => {
    if (!opts.enabled()) return;
    const sel = (opts.keySelected || opts.selected)();
    const it = sel && active().find((i) => i.key === sel);
    if (e.key.startsWith('Arrow')) {
      if (!it) { opts.announce('Kein Bereich ausgewählt – zuerst in der Liste wählen oder mit der Eingabetaste anlegen.'); e.preventDefault(); return; }
      const r = nudge(it.rect, e.key, { resize: e.ctrlKey || e.metaKey, step: e.shiftKey ? 10 : 1, W: W(), H: H() });
      opts.change(sel, r, { live: false, keyboard: true });
      e.preventDefault();
    } else if (e.key === 'Enter') {
      const t = opts.activeType();
      if (t) opts.create(t, centeredRect(0.12, 0.12)); else opts.announce('Kein freier Bereichstyp gewählt.');
      e.preventDefault();
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && it) { opts.remove(sel); e.preventDefault(); }
    else if (e.key === 'Escape') { drag = null; opts.select(null); e.preventDefault(); }
  });
  return { render };
}

/**
 * Assistent: verbindet Profil, Vorschaubild, Editor und Schritt-Oberfläche.
 * env: { $, getLayout(), setLayout(L), hasFrames(), frameImage(i), frameIndex(), frameCount(), setFrame(i), info(text) }
 */
export function createWizard(env) {
  const { $ } = env;
  const W = { step: 0, sel: null, img: null, zoomKey: null, zoomSel: null, lastReport: null };
  const step = () => STEPS[W.step];
  const L = () => env.getLayout();
  const announce = (t) => { $('calStatus').textContent = t; };
  const kinds = () => step().kinds;

  // ---------------------------------------------------------------- Hauptbild
  const mainItems = () => {
    if (!L() || !W.img) return [];
    const rep = step().id === 'control' && W.lastReport ? new Map(W.lastReport.map((e) => [e.key, e.state])) : null;
    const active = kinds();
    return listRegions(L()).map((t) => ({
      ...t,
      color: rep ? STATE_COLORS[rep.get(t.key)] || '#8c959f' : active.includes(t.kind) || (step().id === 'face' && t.kind === 'card') ? COLORS[t.kind] : 'rgba(200,200,200,0.55)',
      // Kontrolle: Beschriftung nur bei nicht erkannten Bereichen (Farbe allein trägt keine Information)
      tag: rep ? (rep.get(t.key) && rep.get(t.key) !== 'erkannt' ? `${t.label} – ${rep.get(t.key)}` : null) : t.key === W.sel ? t.label : null,
    }));
  };
  const editableKinds = () => (step().id === 'face' || step().id === 'learn' ? ['card'] : kinds());
  const main = createEditor($('preview'), {
    items: () => mainItems().map((i) => ({ ...i, passive: step().id === 'control' || !editableKinds().includes(i.kind) })),
    draw: (ctx) => { if (W.img) ctx.putImageData(W.img, 0, 0); },
    selected: () => W.sel,
    select: (k) => { W.sel = k; announceSel(); refreshList(); renderAll(); },
    // Handarchiv: auch im Schritt „Aktionen“ neue Bereiche aufziehen (Textprotokoll, Aktionsfelder, Button)
    activeType: () => (['checks', 'cards', 'numbers', 'names', 'actions'].includes(step().id) ? $('calType').value || null : null),
    enabled: () => !!(L() && W.img && step().id !== 'control'),
    change: (key, r, o) => { setRegion(L(), key, r); if (o.live) { renderAll(); return; } commit(`${labelOf(L(), key)}: ${describe(r)}`); },
    create: (key, r) => { const k = setRegion(L(), key, r); W.sel = k; const nxt = nextFreeType(L(), kinds(), k); commit(`${labelOf(L(), k)} angelegt: ${describe(r)}${nxt ? `. Nächster Bereich: ${labelOf(L(), nxt)}` : ''}`, nxt); },
    remove: (key) => removeRegion(key),
    announce,
  });
  function announceSel() {
    if (!W.sel) { announce('Kein Bereich ausgewählt.'); return; }
    const r = getRegion(L(), W.sel);
    announce(r ? `Ausgewählt: ${labelOf(L(), W.sel)} (${describe(r)})` : `Ausgewählt: ${labelOf(L(), W.sel)} (noch nicht festgelegt)`);
  }
  function removeRegion(key) {
    const label = labelOf(L(), key);
    try { setRegion(L(), key, null); } catch (e) { announce(e.message); return; }
    if (W.sel === key) W.sel = null;
    commit(`${label} gelöscht.`);
  }
  function commit(msg, nextType) {
    env.setLayout(L());
    if (nextType) $('calType').value = nextType;
    announce(msg);
  }

  // ---------------------------------------------------------------- vergrößerte Karte (Rang- und Farbfeld)
  const zoomCard = () => {
    const keys = listRegions(L(), ['card']).map((t) => t.key);
    if (W.sel && keys.includes(W.sel)) W.zoomKey = W.sel;
    if (!keys.includes(W.zoomKey)) W.zoomKey = keys[0] || null;
    return W.zoomKey;
  };
  const zoomFrame = () => {
    const key = zoomCard();
    if (!key || !W.img || !L().card.face) return null;
    return cardBounds(W.img, getRegion(L(), key), L());
  };
  const zoom = createEditor($('zoom'), {
    items: () => (zoomFrame() ? ['card.rank', 'card.suit'].map((k) => ({ key: k, label: labelOf(L(), k), rect: getRegion(L(), k), color: k === $('zoomType').value ? '#ff8800' : '#00b7ff', tag: k === 'card.rank' ? 'Rang' : 'Farbe' })) : []),
    draw: (ctx) => {
      const c = $('zoom');
      ctx.fillStyle = '#444'; ctx.fillRect(0, 0, c.width, c.height);
      const f = zoomFrame();
      if (!f) { ctx.fillStyle = '#fff'; ctx.font = '14px system-ui, sans-serif'; ctx.fillText(L() && L().card.face ? 'Keine Kartenfläche gefunden' : 'Zuerst Kartenvorderseite lernen', 10, 24); return; }
      const src = document.createElement('canvas'); src.width = W.img.width; src.height = W.img.height; src.getContext('2d').putImageData(W.img, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(src, f.x * W.img.width, f.y * W.img.height, f.w * W.img.width, f.h * W.img.height, 0, 0, c.width, c.height);
    },
    selected: () => W.zoomSel,
    keySelected: () => $('zoomType').value, // Tastatur wirkt immer auf das gewählte Feld
    select: (k) => { W.zoomSel = k; if (k) $('zoomType').value = k; zoom.render(); },
    moveInside: false,
    activeType: () => $('zoomType').value,
    enabled: () => !!zoomFrame(),
    change: (key, r, o) => { setRegion(L(), key, r); if (o.live) { zoom.render(); return; } commit(`${labelOf(L(), key)}: ${describe(r)}`); },
    create: (key, r) => { setRegion(L(), key, r); W.zoomSel = key; commit(`${labelOf(L(), key)} festgelegt: ${describe(r)}. Feinanpassung: Pfeiltasten, Strg + Pfeiltasten.`); },
    remove: () => announce('Rang- und Farbfeld können nur verändert, nicht gelöscht werden.'),
    announce,
  });
  $('zoomType').onchange = () => { W.zoomSel = null; zoom.render(); announce(`${labelOf(L(), $('zoomType').value)} gewählt – in der vergrößerten Karte neu aufziehen oder mit den Pfeiltasten verschieben (Strg + Pfeiltasten: Größe).`); };

  // ---------------------------------------------------------------- Liste, Schritte, Fortschritt
  function refreshList() {
    const ul = $('regionList');
    const ae = document.activeElement, focusKey = ae && ul.contains(ae) ? `${ae.dataset.key}|${ae.dataset.act}` : null;
    ul.textContent = '';
    if (!L()) return;
    const shown = regionTypes(L()).filter((t) => editableKinds().includes(t.kind) && t.kind !== 'glyph');
    for (const t of shown) {
      const r = getRegion(L(), t.key);
      if (!r && !kinds().includes(t.kind)) continue;
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'regionbtn'; b.dataset.key = t.key; b.dataset.act = 'sel';
      b.setAttribute('aria-pressed', String(W.sel === t.key));
      b.textContent = r ? `${t.label} – ${describe(r)}` : `${t.label} – noch nicht festgelegt`;
      b.onclick = () => { W.sel = t.key; if (!r && $('calType').querySelector(`option[value="${t.key}"]`)) $('calType').value = t.key; announceSel(); refreshList(); renderAll(); };
      li.append(b);
      if (r) {
        const d = document.createElement('button');
        d.type = 'button'; d.className = 'danger'; d.textContent = 'Löschen'; d.dataset.key = t.key; d.dataset.act = 'del';
        d.setAttribute('aria-label', `${t.label} löschen`);
        d.onclick = () => removeRegion(t.key);
        li.append(' ', d);
      }
      ul.append(li);
    }
    if (!ul.children.length) { const li = document.createElement('li'); li.className = 'muted'; li.textContent = 'Noch keine Bereiche.'; ul.append(li); }
    if (focusKey) { const [k, a] = focusKey.split('|'); const el = [...ul.querySelectorAll('button')].find((x) => x.dataset.key === k && (x.dataset.act === a || a === 'del')) || ul.querySelector('button'); if (el) el.focus(); }
  }
  function refreshTypes() {
    const sel = $('calType'), keep = sel.value;
    sel.textContent = '';
    if (!L()) return;
    for (const t of regionTypes(L()).filter((x) => kinds().includes(x.kind))) {
      const o = document.createElement('option'); o.value = t.key;
      o.textContent = `${t.label}${getRegion(L(), t.key) ? ' (vorhanden – wird ersetzt)' : ''}`;
      sel.append(o);
    }
    const free = nextFreeType(L(), kinds());
    sel.value = [...sel.options].some((o) => o.value === keep) && !getRegion(L(), keep) ? keep : free || (sel.options[0] && sel.options[0].value) || '';
  }
  function refreshSteps() {
    const ol = $('wizSteps'); ol.textContent = '';
    const has = !!L();
    STEPS.forEach((s, i) => {
      const st = has ? stepStatus(L(), s.id) : { done: false, optional: false };
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `stepbtn${st.done ? ' done' : ''}`;
      b.textContent = `${i + 1}. ${s.title}${st.optional ? ' (optional)' : ''}`;
      const mark = document.createElement('span'); mark.setAttribute('aria-hidden', 'true'); mark.textContent = st.done ? ' ✓' : '';
      const sr = document.createElement('span'); sr.className = 'sr-only'; sr.textContent = st.done ? ', erledigt' : ', offen';
      b.append(mark, sr);
      if (i === W.step) b.setAttribute('aria-current', 'step');
      b.disabled = !has;
      b.onclick = () => go(i);
      li.append(b); ol.append(li);
    });
    const n = has ? progress(L()) : 0;
    $('wizProgress').value = n;
    $('wizProgressTxt').textContent = `${n} von ${STEPS.length} Schritten erledigt`;
    $('wizTitle').textContent = `Schritt ${W.step + 1} von ${STEPS.length}: ${step().title}`;
    $('wizHint').textContent = has ? step().hint : 'Zuerst ein Profil anlegen oder laden und eine abgeschlossene Aufzeichnung laden.';
    const st = has ? stepStatus(L(), step().id) : null;
    let miss = '';
    if (st) {
      if (step().id === 'names') miss = st.missing.length ? 'Es fehlen: gelernte Namenszeichen.' : st.learned ? `Gelernte Zeichen: ${st.learned}${st.unknown ? ` · noch nicht gelernt: ${st.unknown}` : ''}. Namen mit nicht gelernten Zeichen bleiben „unsicher“.` : 'Keine Namensfelder (optional).';
      else miss = st.missing.length ? `Es fehlt noch: ${st.missing.slice(0, 30).join(', ')}${st.missing.length > 30 ? ' …' : ''}` : st.optional && !listRegions(L(), step().kinds).length ? 'Optional – keine Bereiche angelegt.' : 'Erledigt.';
    }
    $('wizMissing').textContent = miss;
    for (const el of document.querySelectorAll('[data-steps]')) el.hidden = !el.dataset.steps.split(' ').includes(step().id);
    $('bWizBack').disabled = W.step === 0;
    $('bWizNext').disabled = W.step === STEPS.length - 1;
    $('preview').hidden = !W.img;
    $('zoom').hidden = !(W.img && step().id === 'face');
  }
  function go(i) {
    W.step = Math.max(0, Math.min(STEPS.length - 1, i));
    if (W.sel && !editableKinds().includes(kindOf(W.sel))) W.sel = null;
    W.lastReport = null;
    refresh();
    if (env.redraw) env.redraw();
    $('wizTitle').focus();
  }
  $('bWizBack').onclick = () => go(W.step - 1);
  $('bWizNext').onclick = () => go(W.step + 1);
  $('bAddRect').onclick = () => {
    const t = $('calType').value;
    if (!L() || !W.img || !t) { announce('Zuerst Profil und Aufzeichnung laden.'); return; }
    const k = setRegion(L(), t, centeredRect(0.12, 0.08)); W.sel = k;
    commit(`${labelOf(L(), k)} in der Bildmitte angelegt. Mit dem Bild im Fokus: Pfeiltasten verschieben, Strg + Pfeiltasten ändern die Größe.`, nextFreeType(L(), kinds(), k));
    $('preview').focus();
  };
  $('bAddSeat').onclick = () => { if (!L()) return; try { const i = addSeat(L()); commit(`Sitz ${i + 1} hinzugefügt.`); } catch (e) { announce(e.message); } };

  // ---------------------------------------------------------------- Lernen
  async function withFrame(fn, ok) {
    if (!L() || !env.hasFrames()) { announce('Zuerst Aufzeichnung laden und Profil anlegen.'); return; }
    try { const r = fn(await env.frameImage(env.frameIndex())); env.setLayout(L()); announce(typeof r === 'string' ? r : ok); } catch (e) { announce(`Nicht gelernt: ${e.message}`); }
  }
  const selOf = (kind, what) => {
    if (!W.sel || kindOf(W.sel) !== kind || !getRegion(L(), W.sel)) throw new Error(`Bitte zuerst ${what} in der Liste wählen`);
    return getRegion(L(), W.sel);
  };
  $('bLearnChecks').onclick = () => withFrame((img) => {
    const rects = L().pendingChecks || L().checks.map((c) => c.rect);
    if (!rects.length) throw new Error('mindestens einen Prüfpunkt auf einer unveränderlichen Fläche (z. B. Filz) aufziehen');
    L().checks = rects.map((r) => ({ rect: r, color: meanColor(img, r), tol: 40 }));
    return `${rects.length} Prüfpunkt(e) gelernt.`;
  });
  $('bLearnFace').onclick = () => withFrame((img) => {
    const key = zoomCard();
    if (!key) throw new Error('zuerst in Schritt 2 Kartenbereiche festlegen');
    learnFace(img, getRegion(L(), key), L());
    return `Kartenvorderseite an ${labelOf(L(), key)} gelernt. Jetzt Rang- und Farbfeld in der vergrößerten Karte prüfen.`;
  });
  $('bLearnCard').onclick = () => withFrame((img) => {
    const label = $('calLabel').value.trim();
    if (!learnCard(img, selOf('card', 'eine Karte'), label, L())) throw new Error('kein Symbol im Bereich gefunden');
    return `Karte ${label} gelernt (${labelOf(L(), W.sel)}).`;
  });
  $('bLearnNum').onclick = () => withFrame((img) => { const t = $('calLabel').value.trim(); learnNumber(img, selOf('number', 'Pot oder einen Stack'), t, L()); return `Zahl ${t} gelernt.`; });
  $('bLearnAction').onclick = () => withFrame((img) => { const w = $('calLabel').value.trim(); learnAction(img, selOf('action', 'ein Aktionsfeld'), w, $('calActType').value, L()); return `Aktionswort „${w}“ als ${$('calActType').value} gelernt.`; });
  $('bLearnButton').onclick = () => withFrame((img) => { learnButton(img, selOf('button', 'einen Button-Bereich'), L()); return 'Button-Farbe gelernt.'; });
  $('calHeroSeat').onfocus = () => { const sel = $('calHeroSeat'); const v = sel.value; sel.textContent = ''; const o0 = document.createElement('option'); o0.value = ''; o0.textContent = '–'; sel.append(o0); (L() ? L().regions.seats : []).forEach((_, i) => { const o = document.createElement('option'); o.value = String(i); o.textContent = `Sitz ${i + 1}`; sel.append(o); }); sel.value = v; };
  $('calLogGrammar').onchange = () => { if (L()) { const v = $('calLogGrammar').value; if (v === '') delete L().logGrammar; else L().logGrammar = v; env.setLayout(L()); } };
  $('calHeroSeat').onchange = () => { if (L()) { const v = $('calHeroSeat').value; if (v === '') delete L().heroSeat; else L().heroSeat = Number(v); env.setLayout(L()); } };
  $('bLearnName').onclick = () => withFrame((img) => { const t = $('calLabel').value.trim(); const r = selOf('name', 'ein Namensfeld'); try { const n = learnName(img, r, t, L()); return `Name ${t} gelernt (${n} Zeichenvorlagen).`; } catch (e) { if (!/Glyphen/.test(e.message)) throw e; const k = learnWord(img, r, t, L()); return `Buchstaben berühren sich – Name ${t} als ganzes Wort gelernt (${k} Vorlagen).`; } });

  // ---------------------------------------------------------------- Kontrolle an mehreren Bildern
  $('bCheckFrames').onclick = async () => {
    const t = $('checkTable'); t.textContent = '';
    if (!L() || !env.hasFrames()) { $('checkInfo').textContent = 'Zuerst Aufzeichnung laden und Profil anlegen.'; return; }
    if (!layoutStatus(L()).calibrated) { $('checkInfo').textContent = `Profil noch nicht vollständig kalibriert – es fehlen: ${layoutStatus(L()).missing.slice(0, 12).join(', ')}.`; return; }
    const idx = sampleFrames(env.frameCount(), 6);
    const reports = [];
    for (const i of idx) reports.push(frameReport(recognizeFrame(await env.frameImage(i), L()), L()));
    const cols = [...new Map(reports.flat().map((e) => [e.key, e.label])).entries()];
    const head = document.createElement('tr');
    const th = (txt) => { const e = document.createElement('th'); e.scope = 'col'; e.textContent = txt; head.append(e); };
    th('Bild'); cols.forEach(([, l]) => th(l)); t.append(head);
    reports.forEach((rep, r) => {
      const tr = document.createElement('tr');
      const c0 = document.createElement('th'); c0.scope = 'row';
      const b = document.createElement('button'); b.type = 'button'; b.textContent = `Bild ${idx[r] + 1}`; b.setAttribute('aria-label', `Bild ${idx[r] + 1} anzeigen`);
      b.onclick = () => env.setFrame(idx[r]);
      c0.append(b); tr.append(c0);
      const m = new Map(rep.map((e) => [e.key, e]));
      for (const [k] of cols) {
        const td = document.createElement('td'); const e = m.get(k) || (rep[0].key === 'layout' ? rep[0] : null);
        if (e) { td.className = `st st-${e.state}`; td.textContent = `${e.text} (${e.state})`; } else td.textContent = '–';
        tr.append(td);
      }
      t.append(tr);
    });
    const s = summarizeReports(reports);
    $('checkInfo').textContent = `${idx.length} Bilder geprüft: ${s.erkannt} Bereiche erkannt, ${s.unsicher} unsicher, ${s.leer} leer${s.unpassend ? `, ${s.unpassend} Bilder mit unpassendem Layout` : ''}.`;
  };

  // ---------------------------------------------------------------- Aktualisieren
  function renderAll() {
    if (W.img) { const c = $('preview'); if (c.width !== W.img.width || c.height !== W.img.height) { c.width = W.img.width; c.height = W.img.height; } main.render(); }
    if (W.img && step().id === 'face') { const f = zoomFrame(); const c = $('zoom'); if (f) { c.width = 240; c.height = Math.max(120, Math.min(420, Math.round((240 * f.h * W.img.height) / (f.w * W.img.width)))); } zoom.render(); }
  }
  function refresh() {
    if (L()) $('calLogGrammar').value = L().logGrammar || '';
    refreshSteps();
    refreshTypes();
    refreshList();
    renderAll();
  }
  /** Neues Bild anzeigen (img = ImageData oder null); bei Kontrolle zusätzlich Ergebnis je Bereich einfärben. */
  function showFrame(img, res) {
    W.img = img;
    W.lastReport = res && L() ? frameReport(res, L()) : null;
    refresh();
  }
  refresh();
  return { refresh, showFrame, get step() { return step().id; } };
}
