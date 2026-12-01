// Modul 11 (0.6.0, AP2): verbindliche Betriebsartenverwaltung als vertrauenswürdige Instanz im Hauptprozess der Desktop-Anwendung.
// Die Oberfläche fragt und schaltet nur über IPC; Trainerinhalte haben keinen Zugriff. Grundsätze:
// - Genau eine Betriebsart (null | 'A' | 'B'); beim Start immer keine (nichts wird aus früheren Sitzungen übernommen).
// - Aufnahme nur in Betriebsart A und nur von der Offline-Seite; solange eine Aufnahme läuft oder ihr Zustand unklar ist (Herzschlag
//   ausgeblieben), ist Betriebsart B gesperrt (Prüfbefund S7: früher „fail open“). Freigegeben wird nur durch ausdrückliches Ende oder
//   das Ende des aufnehmenden Fensters (mit ihm endet die Bildschirmfreigabe).
// - Live-Ereignisse werden nur weitergegeben, wenn B aktiv ist, keine Aufnahme läuft, der Absender das autorisierte Trainerfenster ist,
//   die Größe und Rate in den Grenzen liegen und die Grundform stimmt (Prüfbefunde S2–S4). Jede Ablehnung wird mit Grund gezählt.
export const MODE_VALUES = Object.freeze([null, 'A', 'B']);
export const LIVE_LIMITS = Object.freeze({ maxBytes: 256 * 1024, ratePerSec: 20, burst: 40, decisionsPerSec: 8, heartbeatMs: 6000 });
const LIVE_TYPES = new Set(['decision', 'acted', 'hand']);
const ID_RE = /^[A-Za-z0-9_.:#-]{1,120}$/;

export function createModeAuthority({ now = () => Date.now(), limits = LIVE_LIMITS } = {}) {
  let active = null;
  let rec = null; // { owner, since, lastBeat }
  let trainer = null; // { owner } – autorisiertes Trainerfenster
  const drops = {};
  const bucket = { all: { tokens: limits.burst, t: now() }, decision: { tokens: limits.decisionsPerSec, t: now() } };
  const take = (b, rate, cap) => { const t = now(); b.tokens = Math.min(cap, b.tokens + ((t - b.t) / 1000) * rate); b.t = t; if (b.tokens < 1) return false; b.tokens -= 1; return true; };
  const drop = (reason) => { drops[reason] = (drops[reason] || 0) + 1; return { ok: false, reason }; };
  const recState = () => (!rec ? 'keine' : now() - rec.lastBeat > limits.heartbeatMs ? 'unklar' : 'läuft');
  const status = () => ({ active, recording: recState(), liveAllowed: active === 'B' && !rec, trainer: !!trainer, drops: { ...drops } });
  return {
    status,
    setMode(mode) {
      if (!MODE_VALUES.includes(mode)) return { ok: false, reason: 'unbekannte Betriebsart', status: status() };
      if (mode === 'B' && rec) return { ok: false, reason: `Aufnahme ${recState()} – Betriebsart B gesperrt`, status: status() };
      if (mode !== 'A' && rec) return { ok: false, reason: 'Aufnahme läuft – zuerst beenden', status: status() };
      active = mode;
      return { ok: true, status: status() };
    },
    recordingStart(owner) {
      if (active !== 'A') return { ok: false, reason: 'Aufnahme nur in Betriebsart A', status: status() };
      if (rec && rec.owner !== owner) return { ok: false, reason: 'Eine andere Aufnahme läuft bereits', status: status() };
      rec = { owner, since: now(), lastBeat: now() };
      return { ok: true, status: status() };
    },
    recordingBeat(owner) { if (rec && rec.owner === owner) { rec.lastBeat = now(); return { ok: true, status: status() }; } return { ok: false, reason: 'keine eigene Aufnahme', status: status() }; },
    recordingStop(owner) { if (rec && rec.owner === owner) rec = null; return { ok: true, status: status() }; },
    /** Fenster beendet, abgestürzt oder neu geladen: seine Aufnahme (Bildschirmfreigabe endet mit ihm) und Trainerrolle enden. */
    ownerGone(owner) { if (rec && rec.owner === owner) rec = null; if (trainer && trainer.owner === owner) trainer = null; },
    captureAllowed(owner) { return active === 'A' && !!rec && rec.owner === owner; },
    setTrainer(owner) { trainer = owner == null ? null : { owner }; },
    /** Prüft ein Ereignis des Trainerfensters; Ergebnis { ok, event } oder { ok:false, reason }. */
    admitLive(owner, msg) {
      if (!trainer || trainer.owner !== owner) return drop('Absender nicht das autorisierte Trainerfenster');
      // Prüfbefund M5: Rate vor jeder teuren Verarbeitung (Serialisierung) prüfen
      if (!take(bucket.all, limits.ratePerSec, limits.burst)) return drop('Rate überschritten');
      let json;
      try { json = JSON.stringify(msg); } catch { return drop('nicht serialisierbar'); }
      if (typeof json !== 'string' || json.length > limits.maxBytes) return drop('zu groß');
      if (!msg || typeof msg !== 'object' || Array.isArray(msg) || msg.v !== 1 || !LIVE_TYPES.has(msg.type)) return drop('unbekanntes Format');
      if (msg.type !== 'hand' && !(typeof msg.decisionId === 'string' && ID_RE.test(msg.decisionId))) return drop('ungültige decisionId');
      if (msg.type === 'decision' && !take(bucket.decision, limits.decisionsPerSec, limits.decisionsPerSec)) return drop('Rate überschritten');
      if (active !== 'B') return drop('Betriebsart B nicht aktiv');
      if (rec) return drop(`Aufnahme ${recState()}`);
      return { ok: true, event: JSON.parse(json) }; // tiefe Kopie, keine geteilten Objekte
    },
  };
}
