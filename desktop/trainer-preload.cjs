// Preload des Trainerfensters (0.6.0, AP2): Der Trainer läuft im eigenen Ursprung trainer://local/ und einer eigenen Sitzung ohne
// Zugriff auf PAI. Er sendet die Ereignisse der Schnittstelle pai-events-v1 wie bisher über BroadcastChannel; ein kleiner Empfänger
// in der Seite gibt jede Nachricht an diese Brücke weiter, die sie (nach Größenprüfung) an den Hauptprozess sendet. Dort wird jede
// Nachricht als nicht vertrauenswürdig behandelt (Absender, Größe, Rate, Form, Betriebsart). Keine Rückrichtung zum Trainer.
'use strict';
const { contextBridge, ipcRenderer, webFrame } = require('electron');

const MAX = 256 * 1024;
// Prüfbefund M5: grobe Ratenbegrenzung schon hier (höchstens 60 Nachrichten je Sekunde), die verbindliche Prüfung macht der Hauptprozess
let win = 0, n = 0;
function forward(msg) {
  const t = Date.now(); if (t - win >= 1000) { win = t; n = 0; } if (++n > 60) return;
  let s;
  try { s = JSON.stringify(msg); } catch { return; }
  if (typeof s !== 'string' || s.length > MAX) return;
  ipcRenderer.send('pai:trainer-event', JSON.parse(s));
}
contextBridge.exposeInMainWorld('__paiTrainerRelay', forward);
webFrame.executeJavaScript("(function(){try{var c=new BroadcastChannel('pai-events-v1');c.onmessage=function(e){window.__paiTrainerRelay(e.data);};}catch(e){}})();");
