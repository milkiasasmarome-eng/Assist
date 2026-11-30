// PAI – Web Worker für Coach-Berechnungen (hält die Oberfläche bedienbar).
// Erhält nur Trainer-Ereignisse (Wissen des Spielers) und PAI-eigene Profile; rechnet mit der eigenen Engine.
import { computeDecision, engineConfig } from '../src/coach/compute.js';
import { decisionEventsFromHand } from '../src/coach/replay.js';
import { gradeDecision } from '../src/coach/session.js';
import { configFor } from '../src/strategy/config.js';
import { ModelRegistry } from '../src/ml/registry.js';

// Dateizugriff auf models/. Das Hauptregister (models/registry.json) kann in der Oberfläche zu einer früheren validierten Version
// zurückkehren (ModelRegistry.rollback); das geänderte registry.json liegt nur in `overlay` (vom Hauptthread in localStorage gehalten),
// die Modelldateien werden nie verändert. Das Modell der Strategie 0.4.0 liegt in einem eigenen Register (STANDARD.mlRegistry,
// z. B. models/ref-0.2.0) und wird von einer Rückkehr im Hauptregister nicht berührt.
let overlay = null;
const store = {
  read: async (name) => {
    if (overlay && typeof overlay[name] === 'string') return overlay[name];
    const r = await fetch(new URL(`../models/${name}`, import.meta.url), { cache: 'no-cache' });
    return r.ok ? r.text() : null;
  },
  write: async (name, text) => { overlay = { ...(overlay || {}), [name]: text }; },
  list: async () => [],
};

// Prüfbefund C H-1 (0.4.0): Die ML-Profile müssen aus ALLEN gespeicherten Händen aufgebaut sein (wie in der Messung, wo ML-Profil und
// Gedächtnis gemeinsam wachsen). Bis die Oberfläche die gespeicherten Hände übergeben hat (cmd 'ml' mit hands), gilt ML als nicht bereit
// und der Coach entscheidet mit dem validierten Rückfall ohne ML.
let ml = null, mlState = 'aus', primed = false, mlStatus = { state: 'aus' }, mlLoad = null;
// Prüfbericht E, M-1: Hände, die vor dem Aufbau eintreffen, werden gepuffert und danach übernommen (Dubletten zählen einmal)
let pending = [];

/**
 * Zustand des ML-Modells für die Anzeige: geladen | wird vorbereitet | fehlt | beschädigt | nicht verfügbar | aus.
 * Grundlage sind die Meldungen von Register und Vorhersage-API (src/ml/registry.js, src/ml/predictor.js); nichts wird geraten.
 */
function classify(fold, err) {
  if (!fold) return { state: 'nicht verfügbar', reason: err || 'unbekannter Fehler', version: null, source: null, checksum: null };
  const base = { version: fold.version, source: fold.source, checksum: fold.checksum || null, registry: configFor(true).mlRegistry || null };
  if (fold.source === 'active') return { ...base, state: primed ? 'geladen' : 'wird vorbereitet', reason: primed ? null : 'ML-Profile werden aus den gespeicherten Händen aufgebaut' };
  const why = fold.loadError || fold.reason || 'unbekannt';
  const state = /Prüfsumme|JSON|Registerformat|passt nicht/.test(why) ? 'beschädigt'
    : /fehlen|nicht gespeichert|kein aktives Modell/.test(why) ? 'fehlt' : 'nicht verfügbar';
  return { ...base, state, reason: why };
}

async function ensureMl(on) {
  if (!on) { ml = null; mlLoad = null; mlState = 'aus'; primed = false; mlStatus = { state: 'aus' }; pending = []; return; }
  if (!mlLoad) {
    // einmal laden, auch wenn mehrere Anfragen gleichzeitig eintreffen
    mlLoad = (async () => {
      try {
        const { createMlFold } = await import('../src/strategy/ml-bridge.js');
        // 0.4.0: Register des konfigurierten Modells (STANDARD.mlRegistry); der Coach prüft Version und Prüfsumme (mlMatches)
        ml = await createMlFold({ store, subdir: configFor(true).mlRegistry });
        mlState = `${ml.version} (${ml.source})`;
        mlStatus = classify(ml, null);
      } catch (e) { ml = null; mlState = `nicht verfügbar: ${e.message}`; mlStatus = classify(null, e.message); }
    })();
  }
  await mlLoad;
}
const mlText = () => (ml && !primed ? `${mlState} – wird vorbereitet (Rückfall ohne ML)` : mlState);
// engine: Konfiguration, mit der die nächste Entscheidung tatsächlich rechnet (engineConfig aus compute.js mit dem ML-Objekt, das die
// Engine erhält – vor dem Aufbau der Profile keines); die Oberfläche zeigt „ML aktiv“ nur danach bzw. nach result.config (Prüfbefund B4).
// runtimeErrors: Vorhersagefehler der ML-Brücke (Prüfbefund B5/N-5).
const reply = (id, extra = {}) => self.postMessage({ id, ok: true, ml: mlText(), mlStatus: { ...(ml ? classify(ml, null) : mlStatus), runtimeErrors: ml && Number.isFinite(ml.runtimeErrors) ? ml.runtimeErrors : 0 }, engine: engineConfig(primed ? ml : null).config, ...extra });

// Prüfbericht E, M-1: Nachrichten strikt nacheinander verarbeiten (kein Wettlauf zwischen Laden, Abschalten und Neuaufbau)
let chain = Promise.resolve();
self.onmessage = (e) => { if (e.data && e.data.cmd === 'replay') { handle(e); return; } chain = chain.then(() => handle(e)); }; // Nachanalyse blockiert den Live-Coach nicht
async function handle(e) {
  const m = e.data || {};
  try {
    if (m.cmd === 'decide') {
      await ensureMl(!!m.useMl);
      const t0 = performance.now();
      const out = computeDecision(m.event, { ns: m.ns, profiles: m.profiles, hypotheses: m.hypotheses || null, mode: m.mode, samples: m.samples, ml: primed ? ml : null, extraTo: m.extraTo });
      reply(m.id, { out, workerMs: performance.now() - t0 });
    } else if (m.cmd === 'replay') {
      // Nachanalyse gespeicherter Hände (Batch), Fortschritt je Hand
      const rows = [];
      let i = 0;
      for (const h of m.hands) {
        for (const { event, actual } of decisionEventsFromHand(h)) {
          try {
            const out = computeDecision(event, { ns: h.source && h.source.ns, samples: m.samples || 600, mode: 'base' });
            const g = gradeDecision(out.result, actual);
            rows.push({ hand: h.id, street: out.view.street, toCall: out.view.legal.toCall, live: out.view.players.filter((p) => !p.folded).length,
              rec: out.result.best.label, chosen: g ? g.matched : actual.t, grade: g ? g.grade : 'nicht zuordenbar', lossBB: g ? g.lossBB : null });
          } catch (err) { rows.push({ hand: h.id, error: err.message }); }
        }
        if (++i % 5 === 0) self.postMessage({ id: m.id, progress: i / m.hands.length });
      }
      self.postMessage({ id: m.id, ok: true, rows });
    } else if (m.cmd === 'observe') {
      // Hand-IDs zählen nur einmal (Prüfbefund C M-2); vor dem Aufbau aus den gespeicherten Händen nichts übernehmen
      if (ml && primed) ml.observeMany(m.hands, m.selfKey || null);
      else if (m.hands) pending.push(...m.hands.map((h) => [h, m.selfKey || null]));
      self.postMessage({ id: m.id, ok: true });
    } else if (m.cmd === 'ml') {
      // optional: lokales Hauptregister (Rückkehr) setzen oder entfernen – betrifft nicht das Modell der Strategie
      if ('overlay' in m) overlay = m.overlay && typeof m.overlay === 'object' ? m.overlay : null;
      // Aufbau mit gespeicherten Händen ersetzt immer die bisherigen Profile (neue Brücke), Prüfbericht E, M-1
      if (m.on && Array.isArray(m.hands)) { ml = null; mlLoad = null; primed = false; }
      await ensureMl(!!m.on);
      if (ml && Array.isArray(m.hands)) {
        let n = ml.observeMany(m.hands, m.selfKey || null);
        for (const [h, k] of pending) if (ml.observe(h, k)) n++;
        pending = []; primed = true; mlState = `${ml.version} (${ml.source}), ${n} gespeicherte Hände eingelesen`;
      }
      reply(m.id);
    } else if (m.cmd === 'ml-verify') {
      // Prüfsummen aller Versionen des Hauptregisters und des Registers der Strategie (falls eigenes Verzeichnis)
      const reg = await ModelRegistry.open(store);
      const sub = configFor(true).mlRegistry;
      let cfgVerify = null;
      if (sub) { const r2 = await ModelRegistry.open({ ...store, read: (name) => store.read(`${sub}/${name}`) }); cfgVerify = { registry: sub, active: r2.index.active, list: await r2.verify() }; }
      reply(m.id, { verify: await reg.verify(), index: reg.index, local: !!overlay, cfgVerify });
    } else if (m.cmd === 'ml-rollback') {
      // Rückkehr im Hauptregister zur zuletzt aktiven, validierten, unbeschädigten früheren Version (Regeln in ModelRegistry.rollback);
      // das Modell der Strategie (eigenes Register) bleibt unverändert geladen
      const reg = await ModelRegistry.open(store);
      const r = await reg.rollback({ note: 'Rückkehr über die Oberfläche (nur dieser Browser)' });
      reply(m.id, { rollback: r, overlay, index: reg.index });
    }
  } catch (err) {
    self.postMessage({ id: m.id, ok: false, error: String(err && err.message || err) });
  }
};
