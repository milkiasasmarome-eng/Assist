// Modul 06 – sichtbare lokale Bildschirmaufzeichnung (nur Browser/Electron-Renderer). Die Quelle wählt der Nutzer selbst
// (getDisplayMedia; in der Desktop-Anwendung über einen Auswahldialog des Hauptprozesses). Bilder bleiben im Arbeitsspeicher, bis der
// Nutzer die abgeschlossene Aufzeichnung ausdrücklich speichert. Entzieht der Nutzer die Freigabe, endet die Aufnahme sofort.
// Keine Analyse während der Aufnahme: Diese Datei importiert keine Erkennungs-, Strategie- oder Coach-Module.
import { newRecording, addFrame, finishRecording, MAX_FRAMES } from '../vision/recording.js';

export const HEARTBEAT_KEY = 'pai-aufnahme-aktiv'; // vom Coach gelesen (keine Echtzeitempfehlungen während einer Aufnahme)

export class ScreenRecorder {
  constructor({ fps = 2, region = null, maxFrames = 3600, onState = () => {} } = {}) {
    this.fps = Math.min(5, Math.max(0.5, fps));
    this.region = region; // relativ {x,y,w,h} oder null = ganzes freigegebenes Bild
    this.maxFrames = Math.min(maxFrames, MAX_FRAMES);
    this.onState = onState;
    this.state = 'inaktiv';
    this.rec = null;
  }

  async start(trainer) {
    if (this.state !== 'inaktiv') throw new Error('Aufnahme läuft bereits');
    this.stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: this.fps }, audio: false });
    const track = this.stream.getVideoTracks()[0];
    track.addEventListener('ended', () => { if (this.state !== 'inaktiv') this.stop('Freigabe beendet').catch(() => {}); });
    this.video = document.createElement('video');
    this.video.muted = true; this.video.srcObject = this.stream;
    await this.video.play();
    this.canvas = document.createElement('canvas');
    this.rec = newRecording({ trainer, source: 'bildschirm', region: this.region });
    this.t0 = performance.now();
    this.state = 'läuft';
    this.timer = setInterval(() => this.grab(), 1000 / this.fps);
    this.beat = setInterval(() => this.heartbeat(), 2000); this.heartbeat();
    this.onState(this.status());
  }

  heartbeat() { try { if (this.state === 'läuft' || this.state === 'pausiert') localStorage.setItem(HEARTBEAT_KEY, String(Date.now())); } catch { /* egal */ } }

  grab() {
    if (this.state !== 'läuft' || !this.video.videoWidth) return;
    const W = this.video.videoWidth, H = this.video.videoHeight;
    const r = this.region || { x: 0, y: 0, w: 1, h: 1 };
    const sx = Math.round(r.x * W), sy = Math.round(r.y * H), sw = Math.max(1, Math.round(r.w * W)), sh = Math.max(1, Math.round(r.h * H));
    this.canvas.width = sw; this.canvas.height = sh;
    this.canvas.getContext('2d').drawImage(this.video, sx, sy, sw, sh, 0, 0, sw, sh);
    addFrame(this.rec, Math.round(performance.now() - this.t0), this.canvas.toDataURL('image/png'));
    if (this.rec.frames.length >= this.maxFrames) this.stop('Höchstzahl der Bilder erreicht').catch(() => {});
    this.onState(this.status());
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
    const rec = await finishRecording(this.rec);
    this.onState({ ...this.status(), reason });
    return rec;
  }

  status() { return { state: this.state, frames: this.rec ? this.rec.frames.length : 0, seconds: this.rec && this.t0 ? Math.round((performance.now() - this.t0) / 1000) : 0 }; }
}
