// Modul 06 – sichtbare lokale Bildschirmaufzeichnung (nur Browser/Electron-Renderer). Die Quelle wählt der Nutzer selbst
// (getDisplayMedia; in der Desktop-Anwendung über einen Auswahldialog des Hauptprozesses). Entzieht der Nutzer die Freigabe, endet
// die Aufnahme sofort. 0.6.0 (AP5/B4): In der Desktop-Anwendung schreibt ein „sink“ jedes Bild als PNG-Bytes sofort in die
// Aufzeichnungsdatei (SQLite, Hauptprozess); höchstens 2 Bilder sind unterwegs, sonst wird das Bild sichtbar als übersprungen gezählt.
// Handarchiv L-H20: PNG-Kodierung synchron (toDataURL) statt canvas.toBlob – toBlob kodiert in Leerlaufphasen der Seite und wartete
// ohne Leerlauf 0,5–1,8 s je Bild (zwei Drittel der Bilder übersprungen).
// Ohne sink (Browser-Testbetrieb) bleiben Bilder im Arbeitsspeicher, begrenzt auf 300 MB; jede Grenze beendet die Aufnahme mit Grund.
// Keine Analyse während der Aufnahme: Diese Datei importiert keine Erkennungs-, Strategie- oder Coach-Module.
import { newRecording, addFrame, finishRecording, MAX_FRAMES } from '../vision/recording.js';
import { encodePngLossless, losslessAvailable } from './png-rgb.js';

export const HEARTBEAT_KEY = 'pai-aufnahme-aktiv'; // vom Coach gelesen (keine Echtzeitempfehlungen während einer Aufnahme)

/**
 * PNG-Bytes eines Canvas, sofort kodiert (L-H20). Nicht canvas.toBlob: Chromium kodiert dort in Leerlaufphasen der Seite; fehlen diese
 * (gemessen: requestIdleCallback 1,4 s bei 61 Bildern/s der Seite), dauert jedes Bild 0,5–1,8 s statt rund 10 ms.
 * @param {{ toDataURL(type: string): string }} canvas
 * @returns {Uint8Array}
 */
export function pngBytes(canvas) {
  const url = canvas.toDataURL('image/png'), head = 'data:image/png;base64,';
  if (!url.startsWith(head)) throw new Error('kein PNG-Bild (leere Fläche?)');
  const b64 = url.slice(head.length);
  if (typeof Uint8Array.fromBase64 === 'function') return Uint8Array.fromBase64(b64);
  const s = atob(b64), b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return b;
}

export class ScreenRecorder {
  // Befund W-6: Vorgabe = Grenze des Aufzeichnungsformats (20.000 Bilder); die frühere Vorgabe 3600 beendete jede Aufnahme mit
  // 2 Bildern/s nach 30 Minuten, obwohl 4 Stunden zugesagt sind
  constructor({ fps = 2, region = null, maxFrames = MAX_FRAMES, onState = () => {}, hooks = {}, sink = null } = {}) {
    this.sink = sink; this.inflight = 0; this.skipped = 0; this.bytes = 0; this.failure = null;
    // K2 (M7-a): verlustfreie RGB-Kodierung (≈ 40 % kleiner); Anhängen streng in Bildreihenfolge; Rückfall toDataURL wird gezählt
    this.lossless = !!sink && losslessAvailable(); this.fallbacks = 0; this.queue = Promise.resolve();
    this.hooks = hooks; // 0.6.0: Herzschlag/Ende auch an die Betriebsartenverwaltung des Hauptprozesses (Desktop)
    this.fps = Math.min(5, Math.max(0.5, fps));
    this.region = region; // relativ {x,y,w,h} oder null = ganzes freigegebenes Bild
    this.maxFrames = Math.min(maxFrames, MAX_FRAMES);
    this.onState = onState;
    this.state = 'inaktiv';
    this.rec = null;
  }

  async start(trainer) {
    if (this.state !== 'inaktiv') throw new Error('Aufnahme läuft bereits');
    // Prüfbefund G1: Aufzeichnungsdatei vor der Freigabe öffnen – scheitert sie, wird gar nicht erst aufgenommen
    if (this.sink) await this.sink.open({ trainer, source: 'bildschirm', region: this.region, fps: this.fps });
    try { this.stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: this.fps }, audio: false }); }
    catch (e) {
      // Befund W-1: keine Freigabe (abgebrochen, keine Quelle, vom System verweigert) – die eben angelegte leere Aufzeichnung wieder
      // entfernen und den Grund verständlich melden (der Browser liefert nur eine englische Kurzmeldung)
      if (this.sink) await (this.sink.discard ? this.sink.discard() : this.sink.finish()).catch(() => {});
      throw new Error(`Bildschirmfreigabe nicht erteilt (abgebrochen, keine Quelle gewählt oder vom System verweigert${e && e.name ? `; ${e.name}` : ''})`, { cause: e });
    }
    const track = this.stream.getVideoTracks()[0];
    track.addEventListener('ended', () => { if (this.state !== 'inaktiv') this.stop('Freigabe beendet').catch(() => {}); });
    this.video = document.createElement('video');
    this.video.muted = true; this.video.srcObject = this.stream;
    await this.video.play();
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: this.lossless }); // Pixel werden je Bild gelesen (K2, M7-a)
    this.rec = this.sink ? { frames: { length: 0 } } : newRecording({ trainer, source: 'bildschirm', region: this.region });
    this.t0 = performance.now();
    this.state = 'läuft';
    this.timer = setInterval(() => this.grab(), 1000 / this.fps);
    this.beat = setInterval(() => this.heartbeat(), 2000); this.heartbeat();
    this.onState(this.status());
  }

  heartbeat() {
    if (this.state !== 'läuft' && this.state !== 'pausiert') return;
    if (this.hooks.beat) this.hooks.beat();
    try { localStorage.setItem(HEARTBEAT_KEY, String(Date.now())); } catch { /* Browser-Testbetrieb: Coach liest dann „Aufnahme unklar“ */ }
  }

  grab() {
    if (this.state !== 'läuft' || !this.video.videoWidth) return;
    const W = this.video.videoWidth, H = this.video.videoHeight;
    const r = this.region || { x: 0, y: 0, w: 1, h: 1 };
    // Kanten runden statt Ursprung und Breite getrennt (sonst ragt der Ausschnitt bis zu 1 px über den Rand ⇒ transparente Spalte/Zeile)
    const sx = Math.min(W - 1, Math.round(r.x * W)), sy = Math.min(H - 1, Math.round(r.y * H));
    const sw = Math.max(1, Math.min(W, Math.round((r.x + r.w) * W)) - sx), sh = Math.max(1, Math.min(H, Math.round((r.y + r.h) * H)) - sy);
    this.canvas.width = sw; this.canvas.height = sh;
    this.ctx.drawImage(this.video, sx, sy, sw, sh, 0, 0, sw, sh);
    const t = Math.round(performance.now() - this.t0);
    if (this.sink) {
      if (this.inflight >= 2) { this.skipped++; this.onState(this.status()); return; }
      let job;
      if (this.lossless) {
        const img = this.ctx.getImageData(0, 0, sw, sh); // Pixel jetzt festhalten (das nächste Bild überschreibt die Fläche)
        job = encodePngLossless(img).catch(() => { this.fallbacks++; return pngBytes(this._canvasOf(img)); });
      } else {
        try { job = Promise.resolve(pngBytes(this.canvas)); } catch (e) { this._fail(`Bild konnte nicht als PNG erzeugt werden: ${e.message}`); return; }
      }
      this.inflight++;
      // Kodierung darf parallel laufen, angehängt wird in Aufnahmereihenfolge (die Aufzeichnung verlangt steigende Zeiten)
      this.queue = this.queue.then(async () => {
        let png;
        try { png = await job; } catch (e) { this.inflight--; this._fail(`Bild konnte nicht als PNG erzeugt werden: ${e.message}`); return; }
        let r;
        try { r = await this.sink.append(t, png, sw, sh); } catch (e) { this.inflight--; this._fail(`Schreibfehler: ${e.message}`); return; }
        this.inflight--;
        if (r && r.ok) { this.rec.frames.length = r.frames; this.bytes = r.bytes; this.onState(this.status()); }
        else if (r && r.stop) this._fail(r.reason);
        else { this.skipped++; this.onState(this.status()); }
      });
      if (this.rec.frames.length + this.inflight >= this.maxFrames) this._fail('Höchstzahl der Bilder erreicht');
      return;
    }
    const url = this.canvas.toDataURL('image/png');
    this.bytes += url.length;
    addFrame(this.rec, t, url);
    if (this.rec.frames.length >= this.maxFrames) this._fail('Höchstzahl der Bilder erreicht');
    else if (this.bytes > 300 * 1048576) this._fail('Speichergrenze im Browser-Testbetrieb (300 MB) erreicht');
    this.onState(this.status());
  }

  /** Rückfall: festgehaltene Pixel auf eine eigene Fläche zeichnen (die Aufnahmefläche zeigt inzwischen ein späteres Bild). */
  _canvasOf(img) { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').putImageData(img, 0, 0); return c; }

  /** Grenze oder Fehler: Aufnahme sichtbar beenden (nie still); der Grund steht im Status und im Ergebnis. */
  _fail(reason) {
    if (this.failure || this.state === 'inaktiv') return;
    this.failure = reason;
    this.stop(reason).then((rec) => { this.lastResult = rec; this.onState({ ...this.status(), reason, result: rec }); }, (e) => this.onState({ ...this.status(), reason: `${reason}; Beenden fehlgeschlagen: ${e.message}` }));
  }

  pause() { if (this.state === 'läuft') { this.state = 'pausiert'; this.onState(this.status()); } }
  resume() { if (this.state === 'pausiert') { this.state = 'läuft'; this.onState(this.status()); } }

  /** Beendet die Aufnahme, gibt die Freigabe frei und liefert die abgeschlossene Aufzeichnung (mit Prüfsumme). */
  async stop(reason = 'beendet') {
    if (this.state === 'inaktiv') return null;
    clearInterval(this.timer); clearInterval(this.beat);
    for (const t of this.stream.getTracks()) t.stop();
    this.video.srcObject = null;
    this.state = 'inaktiv';
    try { localStorage.removeItem(HEARTBEAT_KEY); } catch { /* egal */ }
    if (this.hooks.stop) this.hooks.stop();
    let rec;
    if (this.sink) {
      for (let k = 0; this.inflight > 0 && k < 200; k++) await new Promise((r) => setTimeout(r, 50)); // laufende Kodierungen und Schreibvorgänge abwarten
      rec = await this.sink.finish();
    } else rec = await finishRecording(this.rec);
    this.onState({ ...this.status(), reason });
    return rec;
  }

  status() { return { state: this.state, frames: this.rec ? this.rec.frames.length : 0, seconds: this.rec && this.t0 ? Math.round((performance.now() - this.t0) / 1000) : 0, megabytes: Math.round(this.bytes / 1048576), bytes: this.bytes, fps: this.fps, skipped: this.skipped, fallbacks: this.fallbacks, failure: this.failure }; }
}
