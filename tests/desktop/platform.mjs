// Gemeinsame Hilfen der Desktop-Tests (0.6.0, Windows-Selbsttest): Startargumente, Dateipfade, harter Prozessabbruch und Zeitgrenzen
// je Plattform. Linux (Container, als root, ohne Bildschirm): --no-sandbox und Ozone „headless“ wie bisher. Windows: echte Sandbox und
// sichtbare Fenster, keine Zusatzschalter. Die Tests laufen immer mit eigenem, leerem Nutzerdatenordner (--user-data-dir) – der
// Standard-Datenordner des Nutzers wird nie berührt.
import { _electron as electron } from 'playwright-core';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

export const WINDOWS = process.platform === 'win32';
/** Zeitfaktor für Obergrenzen und Wartezeiten (langsame virtuelle Maschine): Umgebungsvariable PAI_TEST_ZEITFAKTOR, Standard 1. */
export const SLOW = Math.min(10, Math.max(1, Number(process.env.PAI_TEST_ZEITFAKTOR) || 1));
export const T = (ms) => Math.round(ms * SLOW);
/** Echter Bildschirm vorhanden: Windows immer; Linux nur mit DISPLAY und PAI_TEST_BILDSCHIRM=1 (z. B. unter Xvfb). */
export const DISPLAY = WINDOWS || (process.platform === 'linux' && !!process.env.DISPLAY && process.env.PAI_TEST_BILDSCHIRM === '1');

export function launchArgs(userDataDir) {
  const args = [`--user-data-dir=${userDataDir}`];
  if (process.platform === 'linux') { if (!DISPLAY) args.unshift('--ozone-platform=headless'); args.unshift('--no-sandbox'); }
  return args;
}
/** Anwendung starten (eigener Nutzerdatenordner). */
export function launchApp(exe, userDataDir) {
  return electron.launch({ executablePath: exe, args: launchArgs(userDataDir), timeout: T(60000) });
}
/** Dateipfad einer Datei relativ zu einem Modul (unter Windows liefert URL.pathname keinen gültigen Pfad). */
export const fileOf = (rel, base) => fileURLToPath(new URL(rel, base));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
/**
 * Hauptprozess hart beenden (wie „Task beenden“ im Taskmanager bzw. SIGKILL). Unter Windows startet Playwright die Anwendung über die
 * Befehlszeile; app.process() ist dann nur deren Hülle, deshalb wird die Prozessnummer des Hauptprozesses selbst verwendet.
 */
export async function killHard(app) {
  const pid = await app.evaluate(() => process.pid);
  const shell = app.process();
  process.kill(pid, 'SIGKILL');
  for (let i = 0; i < 100 && alive(pid); i++) await sleep(50);
  if (WINDOWS && shell && shell.pid && shell.exitCode === null) {
    for (let i = 0; i < 60 && shell.exitCode === null; i++) await sleep(50);
    if (shell.exitCode === null) { try { execFileSync('taskkill', ['/PID', String(shell.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* schon beendet */ } }
  }
  return pid;
}
