// 0.4.0 Arbeitspaket 14 – Bedienbarkeit und technische Transparenz (Daten der Oberfläche, gespeicherte Analysehistorie).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildVergleich, OUT_REL, VERSIONS } from '../../tools/ui-vergleich.js';
import { CoachSession } from '../../src/coach/session.js';
import { computeDecision, engineConfig } from '../../src/coach/compute.js';
import { configFor, STANDARD, FALLBACK } from '../../src/strategy/config.js';
import { strategyStatus, mlLabel, usedMl, fallbackReason } from '../../src/coach/status.js';
import { TargetedTracker } from '../../src/patterns/targeted.js';
import { scanAll, scanDoc, FIELDS } from '../../tools/module-docs.js';

const ROOT = new URL('../../', import.meta.url);

test('V4-U1 Vergleichsdaten der Oberfläche entsprechen genau den vorhandenen Ergebnisdateien (node tools/ui-vergleich.js)', () => {
  const cur = JSON.parse(readFileSync(new URL(OUT_REL, ROOT), 'utf8'));
  const fresh = buildVergleich(new URL('.', ROOT).pathname);
  assert.deepEqual(cur, fresh, `${OUT_REL} ist nicht aktuell – node tools/ui-vergleich.js ausführen`);
  assert.ok(fresh.runs.length > 0);
  // jede Zahl stammt aus einer Datei, deren Prüfsumme festgehalten ist; Läufe ohne Ergebnisdatei erscheinen nicht
  for (const r of fresh.runs) {
    assert.match(r.sha256, /^[0-9a-f]{64}$/);
    const src = JSON.parse(readFileSync(new URL(r.file, ROOT), 'utf8'));
    for (const v of r.variants) assert.equal(v.bb100, Math.round(src.variants[v.id].bb100 * 100) / 100, `${r.id}/${v.id}`);
  }
});

test('V4-U2 Analysehistorie: gespeicherter Auszug enthält Strategie, ML-Modell und Rückfall je Entscheidung und behält frühere Sitzungen', async () => {
  const fx = JSON.parse(readFileSync(new URL('tests/fixtures/pt-events.json', ROOT)));
  const decs = fx.decisions.map((d) => d.event);
  const mk = () => new CoachSession({ compute: async (ev) => computeDecision(ev, { ns: 'pokertrainer', samples: 300 }) });
  const s1 = mk();
  for (const ev of decs.slice(0, 3)) {
    await s1.onEvent(ev);
    await s1.onEvent({ v: 1, type: 'acted', decisionId: ev.decisionId, handId: ev.handId, ts: 1, action: { t: 'fold', a: 0 } });
  }
  const snap1 = JSON.parse(JSON.stringify(s1.snapshot()));
  assert.equal(snap1.history.length, 3);
  const exp = configFor(false); // ohne ML-Objekt ⇒ Rückfall laut Konfiguration
  for (const h of snap1.history) {
    assert.equal(h.strategy, exp.id);
    assert.equal(h.mlModel, null);
    assert.equal(h.fallback, exp !== configFor(true));
    assert.ok(h.ts === null || Number.isFinite(h.ts));
  }
  // neue Sitzung: frühere Einträge bleiben im nächsten Auszug erhalten (vorher gingen sie beim ersten Speichern verloren)
  const s2 = mk();
  s2.restore(snap1);
  const ev = decs[5];
  await s2.onEvent(ev);
  await s2.onEvent({ v: 1, type: 'acted', decisionId: ev.decisionId, handId: ev.handId, ts: 1, action: { t: 'fold', a: 0 } });
  const snap2 = s2.snapshot();
  assert.equal(snap2.history.length, 4);
  assert.deepEqual(snap2.history.slice(0, 3).map((h) => h.id), snap1.history.map((h) => h.id));
  // Auszüge ohne die neuen Felder (vor 0.4.0) bleiben lesbar
  const s3 = mk();
  s3.restore({ v: 1, errors: [], stats: { latencies: [] }, history: [{ id: 'alt', rec: 'Fold', chosen: 'fold', grade: 'Gut', lossBB: 0, latencyMs: 5, situation: 'Preflop · gegen Einsatz · Heads-up' }] });
  assert.equal(s3.snapshot().history[0].id, 'alt');
});

test('V4-U3 Moduldokumentation A–K: zehn Pflichtpunkte (Zweck … Offene Punkte) in jeder Moduldatei, mit Inhalt (tools/module-docs.js)', () => {
  const res = scanAll(new URL('.', ROOT).pathname);
  assert.equal(res.length, 10);
  for (const r of res) assert.deepEqual(r.problems, [], `${r.mod} (${r.file}): ${r.problems.join('; ')}`);
  assert.deepEqual(FIELDS.map(([f]) => f), ['Zweck', 'Eingaben', 'Ausgaben', 'Schnittstellen', 'Abhängigkeiten', 'Verfahren (method)', 'Grenzen', 'Tests mit Ergebnis', 'Konfiguration', 'Offene Punkte']);
  // Gegenproben: ohne Abschnitt, Punkt fehlt, leerer Inhalt, Tests ohne Ergebnis, Verfahren ohne method; Fließtext zählt nicht
  assert.equal(scanDoc('# X\n\nZweck: etwas Sinnvolles im Fließtext.\n').section, false);
  const rows = FIELDS.map(([f], i) => `| P${i + 1} | ${f} | ${f === 'Tests mit Ergebnis' ? 'Unit 3/3 bestanden (Lauf 28.11.2026)' : f === 'Verfahren (method)' ? 'Equity `monte-carlo`, sonst `exact`' : 'ausreichend beschriebener Inhalt'} |`);
  const doc = (r) => `# X\n\n## Pflichtangaben (Stand 0.4.0, Arbeitspaket 14)\n\n| Nr. | Punkt | Inhalt |\n|---|---|---|\n${r.join('\n')}\n\n## Weiteres\n\n| P10 | Offene Punkte | außerhalb des Abschnitts |\n`;
  assert.deepEqual(scanDoc(doc(rows)).problems, []);
  assert.deepEqual(scanDoc(doc(rows.filter((_, i) => i !== 3))).problems, ['Schnittstellen fehlt']);
  assert.deepEqual(scanDoc(doc(rows.map((x, i) => (i === 9 ? '| P10 | Offene Punkte | – |' : x)))).problems, ['Offene Punkte: ohne Inhalt']);
  assert.match(scanDoc(doc(rows.map((x, i) => (i === 7 ? '| P8 | Tests mit Ergebnis | alles bestens getestet |' : x)))).problems.join(), /Tests mit Ergebnis: nennt ein Ergebnis/);
  assert.match(scanDoc(doc(rows.map((x, i) => (i === 5 ? '| P6 | Verfahren (method) | Statistik nach Lehrbuch |' : x)))).problems.join(), /Verfahren \(method\)/);
});


// ---------------------------------------------------------------- Prüfbefund B4: „ML aktiv“ nur, wenn die Engine ML verwendet hat
const EV = JSON.parse(readFileSync(new URL('tests/fixtures/pt-events.json', ROOT))).decisions[0].event;
const fakeMl = (version, source = 'active', checksum = null) => ({ version, source, checksum, predictFold: () => null, observe() {} });
const REG = JSON.parse(readFileSync(new URL('models/registry.json', ROOT)));
// „geladen, aber nicht das Modell der Konfiguration“: z. B. das aktive Modell des Hauptregisters, wenn der Standard ein anderes nutzt
const OTHER = REG.active !== STANDARD.mlModel ? REG.active : 'bayes-v1';
const GOOD = () => fakeMl(STANDARD.mlModel, 'active', STANDARD.mlChecksum || null);

test('V4-U4 Prüfbefund B4: Anzeige folgt result.config – geladenes, aber anderes ML-Modell ⇒ „Rückfall ohne ML (validiert …)“, nie „ML aktiv“', () => {
  const mlState = { state: 'geladen', version: OTHER, source: 'active', reason: null };
  const ml = fakeMl(OTHER);
  const next = engineConfig(ml).config;
  const r = computeDecision(EV, { ns: 'pokertrainer', ml, samples: 200 }).result;
  // engineConfig (Anzeige vor der Entscheidung) = result.config ohne die entscheidungsabhängige Angabe targeted
  const { targeted, ...cfgNoTargeted } = r.config;
  assert.deepEqual(cfgNoTargeted, next);
  assert.equal(typeof targeted, 'number');
  assert.equal(r.config.fallback, true); assert.equal(r.config.mlModel, null); assert.equal(r.config.strategy, FALLBACK.id);
  for (const st of [strategyStatus({ next }), strategyStatus({ last: r.config, next })]) {
    assert.equal(st.fallback, true); assert.equal(st.mlActive, false);
    assert.doesNotMatch(st.text, /ML aktiv/); assert.match(st.text, new RegExp(`Strategie: ${FALLBACK.id} · Rückfall ohne ML`));
  }
  assert.equal(mlLabel(r.config), `Rückfall ohne ML (validiert: ${FALLBACK.validated})`);
  assert.match(fallbackReason(r.config, mlState, true, STANDARD.mlModel), new RegExp(`Geladen ist ${OTHER}.*nur mit ${STANDARD.mlModel} validiert`));
  // Gegenprobe: die frühere Regel der Oberfläche (Strategie aus dem Ladezustand) hätte hier den Standard mit ML angezeigt
  const oldRule = configFor(mlState.state === 'geladen');
  assert.notEqual(oldRule.id, r.config.strategy, 'frühere Anzeige-Regel weicht von der Engine ab (der Fehler, den dieser Test findet)');
  // richtige Version, aber andere Prüfsumme ⇒ ebenfalls Rückfall (mlMatches)
  if (STANDARD.mlChecksum) assert.equal(engineConfig(fakeMl(STANDARD.mlModel, 'active', '0'.repeat(64))).config.fallback, true);
  // Modell geladen, ML-Profile noch nicht aufgebaut (Worker übergibt der Engine dann kein ML-Objekt) ⇒ „ML wird vorbereitet (Rückfall ohne ML)“
  const prep = strategyStatus({ next: engineConfig(null).config, ml: { state: 'wird vorbereitet', version: STANDARD.mlModel } });
  assert.equal(prep.mlText, 'ML wird vorbereitet (Rückfall ohne ML)'); assert.equal(prep.mlActive, false);
  assert.match(fallbackReason(engineConfig(null).config, { state: 'wird vorbereitet' }, true, STANDARD.mlModel), /gespeicherten Händen vorbereitet/);
  // konfiguriertes Modell geladen: vor der ersten Entscheidung „geladen, noch keine Entscheidung“, erst danach „ML aktiv“
  const good = GOOD();
  const n2 = engineConfig(good).config, r2 = computeDecision(EV, { ns: 'pokertrainer', ml: good, samples: 200 }).result;
  assert.equal(r2.config.fallback, false); assert.equal(r2.config.mlModel, STANDARD.mlModel); assert.ok(usedMl(r2.config));
  assert.equal(strategyStatus({ next: n2 }).mlActive, false);
  assert.doesNotMatch(strategyStatus({ next: n2 }).text, /ML aktiv/);
  assert.match(strategyStatus({ last: r2.config, next: n2 }).text, new RegExp(`ML aktiv \\(${STANDARD.mlModel}\\)`));
  // ML danach abgeschaltet: letzte Entscheidung mit ML, nächste ohne ⇒ nicht „ML aktiv“
  const off = strategyStatus({ last: r2.config, next: engineConfig(null).config });
  assert.equal(off.mlActive, false); assert.equal(off.changed, true); assert.match(off.text, /Rückfall ohne ML \(ab der nächsten Entscheidung\)/);
  assert.equal(fallbackReason(engineConfig(null).config, { state: 'aus' }, false, STANDARD.mlModel), 'Die ML-Fold-Schätzung ist in den Einstellungen abgeschaltet.');
  for (const m of [fakeMl(STANDARD.mlModel, 'fallback', STANDARD.mlChecksum), fakeMl('bayes-fallback', 'fallback'), null]) assert.equal(engineConfig(m).config.fallback, true);
  assert.equal(strategyStatus({}).pending, true);
  assert.equal(mlLabel(null), 'noch keine Entscheidung');
});

test('V4-U4b Worker meldet die Konfiguration der Engine (engine) mit jeder Antwort; die Oberfläche leitet die Strategie nicht aus dem Ladezustand ab', () => {
  const worker = readFileSync(new URL('app/coach-worker.js', ROOT), 'utf8');
  const main = readFileSync(new URL('app/main.js', ROOT), 'utf8');
  assert.match(worker, /engine: engineConfig\(primed \? ml : null\)\.config/);
  assert.match(worker, /ml: primed \? ml : null/);
  assert.match(main, /S\.engineCfg = m\.engine/);
  assert.match(main, /strategyStatus\(\{ last: lastConfig\(\), next: S\.engineCfg, ml \}\)/);
  assert.doesNotMatch(main, /configFor\(\s*ml\.state === 'geladen'\s*\)/);
});

// ---------------------------------------------------------------- Beleglage gezielter Muster (Anzeige)
const premium = (passive) => ({ pattern: 'limpPremium', passive, cls: 'AA', premium: true });
test('V4-U5 Beleglage: Fälle seit der Schlussfolgerung und letzter bestätigender Fall; „unzureichende Daten“ getrennt von „ausgeschlossen“', () => {
  const t = new TargetedTracker('sim/x'), S = t.states.limpPremium;
  let e = t.evidence('limpPremium');
  assert.equal(e.state, 'unzureichende Daten'); assert.equal(e.sinceConclusion, null); assert.equal(e.lastConfirmingAt, null); assert.equal(e.cases.known, 0);
  let ts = 100;
  while (S.status !== 'belastbar') t._case(S, premium(1), ts++);
  const concluded = S.concludedAt;
  e = t.evidence('limpPremium');
  assert.equal(e.state, 'vorhanden');
  assert.deepEqual(e.sinceConclusion, { at: concluded, known: 0, passive: 0, changedAt: null }); // der schlussfolgernde Fall zählt nicht mit
  assert.equal(e.lastConfirmingAt, concluded);
  t._case(S, premium(1), ts++); const lastPassive = ts - 1;
  t._case(S, premium(0), ts++); t._case(S, premium(0), ts++);
  e = t.evidence('limpPremium');
  assert.deepEqual([e.sinceConclusion.known, e.sinceConclusion.passive], [3, 1]);
  assert.equal(e.lastConfirmingAt, lastPassive); assert.equal(e.lastKnownAt, ts - 1);
  // nach „verändert“ zählen weitere Fälle weiter als „seit der Schlussfolgerung“
  while (S.status !== 'verändert') t._case(S, premium(0), ts++);
  const n0 = t.evidence('limpPremium').sinceConclusion.known;
  t._case(S, premium(0), ts++);
  e = t.evidence('limpPremium');
  assert.equal(e.sinceConclusion.known, n0 + 1); assert.equal(e.sinceConclusion.changedAt, S.changedAt);
  // unbekannte Karten sind keine Fälle und kein Ausschluss: viele Gelegenheiten ohne Karten bleiben „unzureichende Daten“
  const u = new TargetedTracker('sim/y'), U = u.states.limpPremium;
  for (let i = 0; i < 500; i++) u._case(U, { pattern: 'limpPremium', passive: 0, cls: null, premium: null }, i);
  e = u.evidence('limpPremium');
  assert.equal(e.state, 'unzureichende Daten'); assert.equal(e.unknownCards, 500); assert.equal(e.cases.known, 0); assert.equal(e.upper975, null);
  // dagegen 33 bekannte Fälle ohne Limp: „ausgeschlossen“ mit oberer Grenze unter der Relevanzgrenze
  for (let i = 0; i < 33; i++) u._case(U, premium(0), 1000 + i);
  e = u.evidence('limpPremium');
  assert.equal(e.state, 'ausgeschlossen'); assert.ok(e.upper975.corrected < e.relevanceLimit); assert.equal(e.lastConfirmingAt, null);
  // die Anzeige kennt alle fünf Zustände
  const main = readFileSync(new URL('app/main.js', ROOT), 'utf8');
  for (const st of ['vorhanden', 'ausgeschlossen', 'verändert', 'unzureichende Daten', 'widersprüchlich']) assert.ok(main.includes(`['${st}'`), st);
});

// ---------------------------------------------------------------- Versionsvergleich 0.1.0–0.4.0
test('V4-U6 Versionsübersicht: 0.1.0–0.3.0 nur aus Ergebnisdateien, 0.4.0 „ausstehend“ ohne Zahlen bis eine Ergebnisdatei test5 vorliegt', () => {
  const fresh = buildVergleich(new URL('.', ROOT).pathname);
  assert.deepEqual(fresh.versions.map((v) => v.version), ['0.1.0', '0.2.0', '0.3.0', '0.4.0']);
  for (const v of fresh.versions.slice(0, 3)) {
    assert.equal(v.status, 'gemessen', v.version);
    for (const m of v.measured) {
      const run = fresh.runs.find((r) => r.id === m.run);
      const src = JSON.parse(readFileSync(new URL(run.file, ROOT), 'utf8'));
      assert.equal(m.bb100, Math.round(src.variants[m.variant].bb100 * 100) / 100, `${v.version} ${m.run}/${m.variant}`);
    }
  }
  const v4 = fresh.versions[3];
  assert.equal(v4.status, 'ausstehend'); assert.deepEqual(v4.measured, []); assert.match(v4.note, /test5/);
  assert.ok(!fresh.runs.some((r) => r.pool === 'test5'), 'im Repository gibt es noch keine Ergebnisdatei test5');
  // Gegenprobe in einem leeren Verzeichnis: erst mit einer Ergebnisdatei test5 (Format des Auswertungswerkzeugs) gilt 0.4.0 als gemessen
  const dir = mkdtempSync(join(tmpdir(), 'pai-vgl-'));
  try {
    assert.ok(buildVergleich(dir).versions.every((v) => v.status !== 'gemessen'));
    mkdirSync(join(dir, 'tests/results/v04/test5'), { recursive: true });
    writeFileSync(join(dir, 'tests/results/v04/test5/ergebnis.json'), JSON.stringify({ pool: 'test5', date: '2026-12-01T00:00:00.000Z', tables: 50, handsPerTable: 2000,
      variants: { tag: { bb100: 40 }, 'pai-040': { bb100: 101.234, ci95: [90, 112], info: { engine: 'x' } } },
      hypotheses: { H1: { text: 'Nichtunterlegenheit', diff: 3.5, ci95: [-2, 9], belegt: true }, H0a: { passed: true } } }));
    const d = buildVergleich(dir);
    assert.equal(d.versions[3].status, 'gemessen');
    assert.deepEqual(d.versions[3].measured, [{ run: 'test5', variant: 'pai-040', bb100: 101.23, ci95: [90, 112], tag: 40 }]);
    assert.deepEqual(d.runs[0].criteria.map((c) => [c.id, c.passed]), [['H1', true], ['H0a', true]]);
    assert.equal(VERSIONS.length, 4);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
