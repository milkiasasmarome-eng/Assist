// Erzeugt tests/results/ml/REPORT.md ausschließlich aus compare.json (keine handgeschriebenen Zahlen).
// Aufruf: node tools/ml/report.js [compare.json] [REPORT.md]

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const f = (x, d = 4) => (x === null || x === undefined ? '–' : typeof x === 'number' ? (Number.isFinite(x) ? x.toFixed(d) : String(x)) : String(x));
const pct = (x, d = 1) => (x === null || x === undefined ? '–' : `${(x * 100).toFixed(d)} %`);
const ci = (d) => `${f(d.delta)} [${f(d.lo)}; ${f(d.hi)}]`;

export function renderReport(R) {
  const L = [];
  const p = (s = '') => L.push(s);
  const kinds = Object.keys(R.models);
  p('# Modul F – Modellvergleich (automatisch erzeugt)');
  p();
  p(`Erzeugt von \`tools/ml/report.js\` aus \`compare.json\` (Lauf ${R.date}, Modus **${R.mode}**, Node ${R.env.node}, ${R.env.platform}, ${R.env.cpus} Kerne). Laufzeit ${f(R.wallSeconds, 1)} s, CPU ${f(R.cpuSeconds, 1)} s. Alle Zahlen stammen aus diesem Lauf.`);
  p();
  p(`Prüfsummen: Kriterien \`${R.hashes.criteria.slice(0, 16)}\`, Konfiguration \`${R.hashes.config.slice(0, 16)}\`, unbekannte Strategien \`${R.hashes.unseenStrategies.slice(0, 16)}\`, Merkmale \`${R.hashes.features.slice(0, 16)}\`, Populations-Prior \`${String(R.hashes.prior).slice(0, 16)}\`, Datensatz gesamt \`${R.datasetHash.slice(0, 16)}\`.`);
  p();
  p('## 1. Ergebnis');
  p();
  const sel = R.selection.selected;
  p(`Aktives Modell nach den vorab festgelegten Kriterien: **${R.models[sel].label}** (\`${R.registry.active}\`). Die Vorhersage-API meldet Version \`${R.registry.predictorVersion}\` (Quelle: ${R.registry.predictorSource}).`);
  p();
  p('## 2. Daten');
  p();
  p(`Seed \`${R.data.seed}\`; Strategiewechsel nach ${R.data.shiftAt} eigenen Händen. Merkmale: ${R.features.count}.`);
  p();
  p('| Simulation | Hände | Spieler im Pool | Regelverstöße | Chipfehler |');
  p('|---|---|---|---|---|');
  for (const [k, s] of Object.entries(R.data.sims)) p(`| ${k} | ${s.hands} | ${s.players} | ${s.stats.violations} | ${s.stats.chipErrors} |`);
  p();
  p('| Datensatz | Zeilen | Spieler | Preflop / Flop / Turn / River | verworfen (Fold statt Check / nur eine Aktion) | SHA-256 |');
  p('|---|---|---|---|---|---|');
  for (const [k, d] of Object.entries(R.data.datasets)) p(`| ${k} | ${d.rows} | ${d.players} | ${d.byStreet.join(' / ')} | ${d.dropped.foldWhenCheck} / ${d.dropped.forced} | \`${d.hash.slice(0, 16)}\` |`);
  p();
  p(`Teilmengen Strategiewechsel: vor dem Wechsel ${R.data.shiftSubsets.pre} Zeilen, danach ${R.data.shiftSubsets.post}, davon in den ersten 150 Händen nach dem Wechsel ${R.data.shiftSubsets.postEarly}.`);
  p();
  p('## 3. Vorab festgelegte Kriterien');
  p();
  const A = R.criteria.accept;
  p(`Festgelegt: ${R.criteria.fixed}. Reihenfolge: ${R.criteria.order.join(' → ')}. Ein Modell ersetzt das bisher gewählte nur, wenn gegen dieses gilt: obere 95-%-Grenze ΔLL (bekannte Typen) < ${A.knownMaxUpper} und ΔLL ≤ ${A.knownMaxDelta}; obere Grenze ΔLL unbekannte Strategien < ${A.unseenMaxUpper}; obere Grenze ΔLL Strategiewechsel < ${A.shiftMaxUpper}; ECE (bekannt) ≤ ${A.maxEce}; Median der Vorhersagezeit ≤ ${A.maxPredictMs} ms; Gewichte ≤ ${(A.maxJsonBytes / 1e6).toFixed(0)} MB JSON. Bootstrap: ${R.criteria.bootstrap.B} Wiederholungen, Einheit ${R.criteria.bootstrap.unit}.`);
  p();
  p('## 4. Kennzahlen je Modell');
  p();
  p('Log Loss (LL) in nats je Entscheidung; Brier über alle Aktionen; ECE = Top-Label-ECE mit 15 Klassen; Latenz über `createPredictor().predict(ctx, profil)` (featurize + Modell).');
  p();
  p('| Modell | LL Val | LL bekannt | LL unbekannt | LL Wechsel | Brier bekannt | Genauigkeit bekannt | ECE bekannt | ECE unbekannt | T | Training | Latenz Median / p95 | Parameter | JSON |');
  p('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const k of kinds) {
    const m = R.models[k], M = m.metrics;
    p(`| ${k}${k === sel ? ' **(aktiv)**' : ''} | ${f(M.val.logLoss)} | ${f(M.testKnown.logLoss)} | ${f(M.testUnseen.logLoss)} | ${f(M.testShift.logLoss)} | ${f(M.testKnown.brier)} | ${pct(M.testKnown.accuracy)} | ${f(M.testKnown.ece)} | ${f(M.testUnseen.ece)} | ${f(m.temperature, 3)} | ${f(m.trainMs / 1000, 1)} s | ${f(m.latency.medianMs * 1000, 1)} / ${f(m.latency.p95Ms * 1000, 1)} µs | ${m.params} | ${f(m.jsonBytes / 1024, 0)} KB |`);
  }
  p();
  p('Strategiewechsel im Detail (LL):');
  p();
  p('| Modell | vor dem Wechsel | nach dem Wechsel | erste 150 Hände danach |');
  p('|---|---|---|---|');
  for (const k of kinds) { const M = R.models[k].metrics; p(`| ${k} | ${f(M.shift_pre.logLoss)} | ${f(M.shift_post.logLoss)} | ${f(M.shift_postEarly.logLoss)} |`); }
  p();
  p('LL nach Straße (bekannte Typen):');
  p();
  p('| Modell | Preflop | Flop | Turn | River |');
  p('|---|---|---|---|---|');
  for (const k of kinds) { const b = R.models[k].metrics.testKnown.byStreet; p(`| ${k} | ${f(b.preflop?.logLoss)} | ${f(b.flop?.logLoss)} | ${f(b.turn?.logLoss)} | ${f(b.river?.logLoss)} |`); }
  p();
  p(`Gleichheit Vorhersage-API gegen Zeilenvorhersage (größte absolute Abweichung über ${R.models[sel].latency.calls / 3} Entscheidungen): ${kinds.map((k) => `${k} ${R.models[k].latency.equivalenceMaxAbsDiff.toExponential(1)}`).join(', ')}.`);
  p();
  p('## 5. Auswahl (schrittweise)');
  p();
  p('ΔLL = LL(Kandidat) − LL(Referenz), negativ = besser; Klammern: 95-%-Bootstrap-Intervall über Spieler.');
  p();
  p('| Kandidat | Referenz | ΔLL bekannt | Spieler besser | ΔLL unbekannt | ΔLL Wechsel | nicht erfüllt | Ergebnis |');
  p('|---|---|---|---|---|---|---|---|');
  for (const s of R.selection.steps) {
    const fails = s.checks.filter((c) => !c.ok).map((c) => c.name).join('; ') || '–';
    p(`| ${s.candidate} | ${s.reference} | ${ci(s.deltaKnown)} | ${s.deltaKnown.playersBetter}/${s.deltaKnown.players} | ${ci(s.deltaUnseen)} | ${ci(s.deltaShift)} | ${fails} | ${s.passed ? '✅ angenommen' : '❌ abgelehnt'} |`);
  }
  p();
  p('## 6. Zusätzliche Vergleiche (nicht entscheidungsrelevant)');
  p();
  p('Jedes Modell gegen das Bayes-Basismodell:');
  p();
  p('| Modell | ΔLL bekannt | ΔLL unbekannt | ΔLL Wechsel |');
  p('|---|---|---|---|');
  for (const [k, d] of Object.entries(R.pairwise.vsBayes)) p(`| ${k} | ${ci(d.known)} | ${ci(d.unseen)} | ${ci(d.shift)} |`);
  p();
  if (Object.keys(R.pairwise.mlpVs).length) {
    p('Neuronales Netz gegen jedes einfachere Verfahren (ΔLL = LL(MLP) − LL(Vergleich)):');
    p();
    p('| Vergleich | ΔLL bekannt | ΔLL unbekannt | ΔLL Wechsel |');
    p('|---|---|---|---|');
    for (const [k, d] of Object.entries(R.pairwise.mlpVs)) p(`| MLP − ${k} | ${ci(d.known)} | ${ci(d.unseen)} | ${ci(d.shift)} |`);
    p();
  }
  p('## 7. Kalibrierung (klassenweise Reliability-Bins, bekannte Typen)');
  p();
  for (const k of [...new Set(['bayes', sel])]) {
    const rel = R.models[k].metrics.testKnown.reliability;
    p(`**${k}** (klassenweise ECE ${f(R.models[k].metrics.testKnown.classwiseEce)}):`);
    p();
    p('| Bereich p | Paare | mittlere Vorhersage | beobachtet |');
    p('|---|---|---|---|');
    for (const b of rel) if (b.n) p(`| ${b.bin} | ${b.n} | ${f(b.meanPred, 3)} | ${f(b.observed, 3)} |`);
    p();
  }
  p('## 8. Modellregister');
  p();
  p(`Verzeichnis \`${R.registry.dir}\`, aktiv \`${R.registry.active}\`, Verlauf ${R.registry.activeHistory.join(' → ')}.`);
  p();
  p('| Version | Art | Status | validiert | Annahme bestanden | Gewichte gespeichert | Parameter | Bytes | Prüfsumme | Prüfung |');
  p('|---|---|---|---|---|---|---|---|---|---|');
  const ver = Object.fromEntries(R.registry.verify.map((v) => [v.id, v]));
  for (const e of R.registry.entries) p(`| ${e.id} | ${e.kind} | ${e.status} | ${e.validated ? 'ja' : 'nein'} | ${e.passed === null ? '(Basis)' : e.passed ? 'ja' : 'nein'} | ${e.weightsStored ? 'ja' : 'nein'} | ${e.params} | ${e.bytes} | \`${e.checksum.slice(0, 12)}\` | ${ver[e.id].ok ? 'ok' : ver[e.id].error} |`);
  p();
  p('## 9. Verhaltensklassifizierung (Spielertyp aus Profilkennzahlen)');
  p();
  const B = R.behavior;
  p(`Eigener Datensatz: ${B.data.hands} Hände, Spieler Training/Validierung/Test ${B.data.players.train}/${B.data.players.val}/${B.data.players.test}. Logistische Regression (λ = ${B.lambda}, T = ${f(B.temperature, 3)}) über ${B.types.length} Grundtypen; Momentaufnahmen: Training ${B.snapshots.train}, Validierung ${B.snapshots.val}, Test ${B.snapshots.test}. Gleichverteilung als Vergleich: LL ${f(B.uniformLogLoss)}. Gewichte: \`${B.file}\` (SHA-256 \`${B.sha256.slice(0, 16)}\`). ECE bei kleinen Gruppen (n ≤ 100) ist nach oben verzerrt und nur grob aussagekräftig.`);
  p();
  const btab = (title, E) => {
    p(title);
    p();
    p('| Hände im Profil | n | LL | Genauigkeit | Brier | ECE |');
    p('|---|---|---|---|---|---|');
    for (const [h, g] of Object.entries(E.byHands)) p(`| ${h} | ${g.n} | ${f(g.logLoss)} | ${pct(g.accuracy)} | ${f(g.brier)} | ${f(g.ece)} |`);
    const o = E.overall;
    p(`| gesamt | ${o.n} | ${f(o.logLoss)} | ${pct(o.accuracy)} | ${f(o.brier)} | ${f(o.ece)} |`);
    p();
    if (o.eceIfCalibrated) { p(`ECE gesamt ${f(o.ece)}; bei perfekter Kalibrierung wäre mit n = ${o.n} im Mittel ${f(o.eceIfCalibrated.mean)} zu erwarten (95-%-Quantil ${f(o.eceIfCalibrated.q95)}, ${o.eceIfCalibrated.R} Simulationen). ${o.ece > o.eceIfCalibrated.q95 ? 'Die beobachtete ECE liegt darüber: Hinweis auf echte Fehlkalibrierung.' : 'Die beobachtete ECE ist mit perfekter Kalibrierung vereinbar.'}`); p(); }
  };
  btab('Testspieler des Verhaltensdatensatzes:', B.test);
  btab('Zusätzlich: Testspieler bekannter Typen aus dem Hauptdatensatz (andere Simulation):', B.testKnownMain);
  p('Strategiewechsler (Ziel = jeweils aktiver Grundtyp; das Profil enthält alle früheren Hände, reagiert also verzögert):');
  p();
  p('| Hände | n | LL | Genauigkeit |');
  p('|---|---|---|---|');
  for (const [h, g] of Object.entries(B.testShiftActiveType.byHands)) p(`| ${h} | ${g.n} | ${f(g.logLoss)} | ${pct(g.accuracy)} |`);
  p();
  p('Unbekannte Strategien (kein wahrer Grundtyp): mittlere Höchstwahrscheinlichkeit und Entropie der Zuordnung:');
  p();
  p('| Hände | n | mittleres max p | mittlere Entropie | häufigste Zuordnung |');
  p('|---|---|---|---|---|');
  for (const [h, g] of Object.entries(B.testUnseenConfidence)) p(`| ${h} | ${g.n} | ${f(g.meanMaxP, 3)} | ${f(g.meanEntropy, 3)} | ${Object.entries(g.argmax).map(([t, c]) => `${t} ${c}`).join(', ')} |`);
  p();
  p('## 10. Hyperparameter-Auswahl (Validierungsspieler)');
  p();
  for (const k of kinds) {
    let s = R.models[k].selection;
    if (!s) continue;
    if (Array.isArray(s) && s.length && 'rounds' in s[0]) {
      const best = s.reduce((a, b) => (b.valLogLoss < a.valLogLoss ? b : a));
      p(`**${k}**: Lernkurve mit ${s.length} Prüfpunkten, bestes Ergebnis nach ${best.rounds} Runden (val LL ${f(best.valLogLoss, 5)}); Training bis Runde ${s[s.length - 1].rounds}.`);
      p();
      continue;
    }
    p(`**${k}**: ${Array.isArray(s) ? s.map((x) => Object.entries(x).map(([a, b]) => `${a}=${typeof b === 'number' ? f(b, a.includes('LogLoss') ? 5 : 6).replace(/0+$/, '').replace(/\.$/, '') : JSON.stringify(b)}`).join(', ')).join(' · ') : JSON.stringify(s)}`);
    p();
  }
  return L.join('\n');
}

export function writeReport(R, file) { writeFileSync(file, renderReport(R)); }

/** Kurzfassung für den Steckbrief (docs/module/F_Machine_Learning.md), ebenfalls nur aus compare.json. */
export function renderSummary(R) {
  const L = [];
  const p = (s = '') => L.push(s);
  const sel = R.selection.selected, kinds = Object.keys(R.models);
  p(`${R.mode === 'final' ? 'Abschlusslauf' : 'Entwicklungslauf'} ${R.date} (Modus ${R.mode}, Node ${R.env.node}, ${R.env.cpus} Kerne): Laufzeit ${f(R.wallSeconds, 1)} s, CPU ${f(R.cpuSeconds, 1)} s. Prüfsumme der Kriterien im Lauf: \`${R.hashes.criteria}\`.`);
  p();
  p(`**Trainingsdatenmenge:** ${Object.entries(R.data.datasets).map(([k, d]) => `${k} ${d.rows} Entscheidungen von ${d.players} Spielern`).join('; ')}. Verhaltensklassifizierung: ${R.behavior.snapshots.train}/${R.behavior.snapshots.val}/${R.behavior.snapshots.test} Momentaufnahmen (Training/Validierung/Test).`);
  p();
  p(`**Aktives Modell: ${R.models[sel].label}** (\`${R.registry.active}\`), Verlauf ${R.registry.activeHistory.join(' → ')}.`);
  p();
  p('| Modell | LL bekannt | LL unbekannt | LL Wechsel | ECE bekannt | Genauigkeit bekannt | Latenz Median | Parameter | JSON | Auswahl |');
  p('|---|---|---|---|---|---|---|---|---|---|');
  const step = Object.fromEntries(R.selection.steps.map((s) => [s.candidate, s]));
  for (const k of kinds) {
    const M = R.models[k].metrics, s = step[k];
    const dec = k === R.criteria.baseline ? 'Basis' : s ? `${s.passed ? 'angenommen' : 'abgelehnt'} gegen ${s.reference}` : '–';
    p(`| ${k}${k === sel ? ' **(aktiv)**' : ''} | ${f(M.testKnown.logLoss)} | ${f(M.testUnseen.logLoss)} | ${f(M.testShift.logLoss)} | ${f(M.testKnown.ece)} | ${pct(M.testKnown.accuracy)} | ${f(R.models[k].latency.medianMs * 1000, 1)} µs | ${R.models[k].params} | ${f(R.models[k].jsonBytes / 1024, 0)} KB | ${dec} |`);
  }
  p();
  p('Begründung der Auswahl (ΔLL gegen das jeweils gewählte Modell, 95-%-Bootstrap-Intervall über Spieler):');
  p();
  for (const s of R.selection.steps) {
    const fails = s.checks.filter((c) => !c.ok).map((c) => c.name);
    p(`- ${s.candidate} gegen ${s.reference}: bekannt ${ci(s.deltaKnown)}, unbekannt ${ci(s.deltaUnseen)}, Wechsel ${ci(s.deltaShift)} ⇒ ${s.passed ? '**angenommen**' : `abgelehnt (${fails.join('; ')})`}`);
  }
  p();
  if (R.pairwise.mlpVs && Object.keys(R.pairwise.mlpVs).length) {
    p(`Neuronales Netz gegen einfachere Verfahren (ΔLL bekannt): ${Object.entries(R.pairwise.mlpVs).map(([k, d]) => `${k} ${ci(d.known)}`).join('; ')}.`);
    p();
  }
  const B = R.behavior.test.overall;
  p(`**Verhaltensklassifizierung** (Testspieler des Verhaltensdatensatzes): LL ${f(B.logLoss)} (Gleichverteilung ${f(R.behavior.uniformLogLoss)}), Genauigkeit ${pct(B.accuracy)}, ECE ${f(B.ece)} (bei perfekter Kalibrierung erwartet ${f(B.eceIfCalibrated.mean)}, 95-%-Quantil ${f(B.eceIfCalibrated.q95)}); nach Handzahl: ${Object.entries(R.behavior.test.byHands).map(([h, g]) => `${h} Hände ${pct(g.accuracy, 0)}`).join(', ')}.`);
  p();
  const ok = R.registry.verify.filter((v) => v.ok).length;
  p(`**Register:** ${R.registry.entries.length} Versionen, ${ok} mit gespeicherten und geprüften Gewichten; Vorhersage-API meldet \`${R.registry.predictorVersion}\` (${R.registry.predictorSource}). Gleichheit Vorhersage-API gegen Zeilenvorhersage: größte Abweichung ${Math.max(...kinds.map((k) => R.models[k].latency.equivalenceMaxAbsDiff)).toExponential(1)}.`);
  return L.join('\n');
}

/** Ersetzt den Ergebnisblock zwischen den Markierungen im Steckbrief. */
export function updateDocResults(R, docFile) {
  const s = readFileSync(docFile, 'utf8');
  const a = '<!-- ERGEBNISSE:START -->', b = '<!-- ERGEBNISSE:END -->';
  const i = s.indexOf(a), j = s.indexOf(b);
  if (i < 0 || j < i) throw new Error('Markierungen im Steckbrief fehlen');
  writeFileSync(docFile, `${s.slice(0, i + a.length)}\n${renderSummary(R)}\n${s.slice(j)}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const base = fileURLToPath(new URL('../../tests/results/ml/', import.meta.url));
  const src = process.argv[2] || `${base}compare.json`;
  const dst = process.argv[3] || `${base}REPORT.md`;
  const R = JSON.parse(readFileSync(src, 'utf8'));
  writeReport(R, dst);
  console.log(`geschrieben: ${dst}`);
  if (R.mode === 'final' && !process.argv[2]) {
    updateDocResults(R, fileURLToPath(new URL('../../docs/module/F_Machine_Learning.md', import.meta.url)));
    console.log('Ergebnisblock in docs/module/F_Machine_Learning.md aktualisiert');
  }
}
