// System C (Prototyp) – unabhängiger Offline-Validator. Öffentliche Schnittstelle.
// Unabhängigkeit: Die Dateien in diesem Ordner importieren ausschließlich einander (Test V4-SC1 prüft das).
// Version des Prototyps, nicht von PAI.
export const VALIDATOR = Object.freeze({ name: 'systemc-validator', version: '0.1.0-prototyp' });

export * from './cards.js';
export { SeedRng } from './rng.js';
export { HandAccumulator, handValue, categoryOfValue, categoryNameOfValue, CATEGORY_NAMES } from './evaluator.js';
export { exactEquity, monteCarloVsRandom, DEFAULT_BUDGET } from './equity.js';
export { settlePots, buildPots, callOdds } from './pots.js';
export { BettingState, RuleViolation, replayActions, RULESET } from './rules.js';
export { showdownShares, exactActionEV, legalInCase, evaluateCase, checkDecision, terminalAfter } from './decision.js';
export { ERROR_CLASSES, SEVERITIES, finding, summarizeFindings, strategicSeverity, checkCompleteness } from './classify.js';
export * from './records.js';
export * from './stats.js';
export * from './calibration.js';
export { checkDecisionRecord } from './check-record.js';
