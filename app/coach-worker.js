// PAI – Web Worker für Coach-Berechnungen (hält die Oberfläche bedienbar).
// Erhält nur Trainer-Ereignisse (Wissen des Spielers) und PAI-eigene Profile; rechnet mit der eigenen Engine.
import { computeDecision } from '../src/coach/compute.js';
import { decisionEventsFromHand } from '../src/coach/replay.js';
import { gradeDecision } from '../src/coach/session.js';
import { configFor } from '../src/strategy/config.js';

// Prüfbefund C H-1 (0.4.0): Die ML-Profile müssen aus ALLEN gespeicherten Händen aufgebaut sein (wie in der Messung, wo ML-Profil und
// Gedächtnis gemeinsam wachsen). Bis die Oberfläche die gespeicherten Hände übergeben hat (cmd 'ml' mit hands), gilt ML als nicht bereit
// und der Coach entscheidet mit dem validierten Rückfall ohne ML.
let ml = null, mlState = 'aus', primed = false;
async function ensureMl(on) {
  if (!on) { ml = null; mlState = 'aus'; primed = false; return; }
  if (ml) return;
  try {
    const { createMlFold } = await import('../src/strategy/ml-bridge.js');
    const store = { read: async (name) => { const r = await fetch(new URL(`../models/${name}`, import.meta.url)); return r.ok ? r.text() : null; }, write: async () => {}, list: async () => [] };
    // 0.4.0: Register des konfigurierten Modells (STANDARD.mlRegistry, z. B. models/ref-0.2.0); der Coach prüft Version und Prüfsumme
    ml = await createMlFold({ store, subdir: configFor(true).mlRegistry });
    mlState = `${ml.version} (${ml.source})`;
  } catch (e) { ml = null; mlState = `nicht verfügbar: ${e.message}`; }
}

self.onmessage = async (e) => {
  const m = e.data || {};
  try {
    if (m.cmd === 'decide') {
      await ensureMl(!!m.useMl);
      const t0 = performance.now();
      const out = computeDecision(m.event, { profiles: m.profiles, hypotheses: m.hypotheses || null, mode: m.mode, samples: m.samples, ml: primed ? ml : null, extraTo: m.extraTo });
      self.postMessage({ id: m.id, ok: true, out, workerMs: performance.now() - t0, ml: ml && !primed ? `${mlState} – wird vorbereitet (Rückfall ohne ML)` : mlState });
    } else if (m.cmd === 'replay') {
      // Nachanalyse gespeicherter Hände (Batch), Fortschritt je Hand
      const rows = [];
      let i = 0;
      for (const h of m.hands) {
        for (const { event, actual } of decisionEventsFromHand(h)) {
          try {
            const out = computeDecision(event, { samples: m.samples || 600, mode: 'base' });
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
      self.postMessage({ id: m.id, ok: true });
    } else if (m.cmd === 'ml') {
      await ensureMl(!!m.on);
      if (ml && Array.isArray(m.hands) && !primed) { const n = ml.observeMany(m.hands, m.selfKey || null); primed = true; mlState = `${ml.version} (${ml.source}), ${n} gespeicherte Hände eingelesen`; }
      self.postMessage({ id: m.id, ok: true, ml: primed || !ml ? mlState : `${mlState} – wird vorbereitet` });
    }
  } catch (err) {
    self.postMessage({ id: m.id, ok: false, error: String(err && err.message || err) });
  }
};
