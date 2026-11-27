// Gegner-Pools für die strategische Validierung.
// "dev": Typen, mit denen PAI entwickelt wurde. "test": NUR für Abschlussläufe, Strategien, die während der
// Entwicklung der Strategie-Engine nicht verwendet wurden (andere Parameterkombinationen, Wechsel, Zufall).

const dev = () => [
  { id: 'd1', type: 'fish' }, { id: 'd2', type: 'tag' }, { id: 'd3', type: 'lag' }, { id: 'd4', type: 'calling' }, { id: 'd5', type: 'nit' },
];

// Entwicklungsstudie "Wann schadet Anpassung?": häufige Strategiewechsel und Zufall (nur Entwicklung, nicht Abschlusstest).
const devshift = () => [
  { id: 's1', type: 'calling', shiftAt: 400, shiftTo: { type: 'nit' } },
  { id: 's2', type: 'nit', shiftAt: 400, shiftTo: { type: 'maniac' } },
  { id: 's3', type: 'lag' },
  { id: 's4', type: 'fish', shiftAt: 800, shiftTo: { type: 'tag' } },
  { id: 's5', type: 'random' },
];

// Unbekannte Strategien (Abschlusstest). Seeds und Parameter wurden vor dem ersten Lauf festgelegt.
const test = (t) => {
  const sets = [
    [
      { id: 't1', type: 'calling', params: { post: { foldWeak: 0.1, bluff: 0.02 } } },                  // Calling Station ohne Bluffs
      { id: 't2', type: 'lag', params: { post: { big: 1.2, sizeTell: 1, bluff: 0.4 } } },                // überaggressiv mit Größen-Tell
      { id: 't3', type: 'nit', params: { limpStrong: { prob: 0.85, classes: ['AA', 'KK', 'QQ', 'AKs'] } } }, // Fallen-Limper
      { id: 't4', type: 'fish', shiftAt: 1500, shiftTo: { type: 'maniac' } },                            // Strategiewechsel
      { id: 't5', type: 'random' },                                                                        // Zufall
    ],
    [
      { id: 'u1', type: 'tag', params: { post: { cbetBySuit: { monotone: 0 }, foldWeak: 0.85 } } },
      { id: 'u2', type: 'maniac', shiftAt: 1000, shiftTo: { type: 'nit' } },
      { id: 'u3', type: 'calling', params: { threeBet: 0.0, callOpen: 0.45 } },
      { id: 'u4', type: 'lag', params: { post: { foldWeak: 0.95, raiseStrong: 0.6 } } },
      { id: 'u5', type: 'fish', params: { limp: 0.5, post: { foldWeak: 0.2 } } },
    ],
  ];
  return sets[t % sets.length];
};

// Zweiter Test-Pool (festgelegt am 27.11.2026 nach Prüfrunde 3, Befund V-M1, vor jedem Lauf damit): keine Spieler,
// Typen oder Parameterkombinationen aus dev/devshift/test; alle Strategiewechsel innerhalb der ersten 1.000 Hände.
const test2 = (t) => {
  const sets = [
    [
      { id: 'w1', type: 'calling', params: { callOpen: 0.25, defend: 0.3, post: { foldWeak: 0.35, foldMedBig: 0.15, bluff: 0.08, big: 0.9 } } },
      { id: 'w2', type: 'tag', params: { threeBet: 0.09, post: { cbet: 0.85, barrel: 0.25, foldWeak: 0.6, small: 0.45 } } },
      { id: 'w3', type: 'nit', params: { open: { BTN: 0.3, CO: 0.2 }, post: { foldWeak: 0.9, raiseStrong: 0.7 } }, shiftAt: 400, shiftTo: { type: 'lag', params: { post: { bluff: 0.3 } } } },
      { id: 'w4', type: 'lag', params: { fourBet: 0.07, post: { checkRaise: 0.25, donk: 0.15, foldMedBig: 0.5 } } },
      { id: 'w5', type: 'fish', params: { limp: 0.25, overlimp: 0.55, post: { foldWeak: 0.5, bluff: 0.15 } }, shiftAt: 600, shiftTo: { type: 'calling', params: { threeBet: 0.04 } } },
    ],
    [
      { id: 'x1', type: 'maniac', params: { open: { UTG: 0.25, HJ: 0.3 }, post: { foldWeak: 0.4, big: 1.0, sizeTell: 1 } } },
      { id: 'x2', type: 'tag', params: { callOpen: 0.05, threeBet: 0.12, post: { cbet: 0.4, foldWeak: 0.75, cbetBySuit: { 'two-tone': 0.2 } } }, shiftAt: 500, shiftTo: { type: 'fish', params: { limp: 0.1 } } },
      { id: 'x3', type: 'calling', params: { threeBet: 0.03, post: { foldWeak: 0.3, raiseStrong: 0.05, checkRaise: 0.02 } } },
      { id: 'x4', type: 'nit', params: { limpStrong: { prob: 0.6, classes: ['AA', 'KK', 'AKo'] }, post: { cbet: 0.7, foldWeak: 0.8 } } },
      { id: 'x5', type: 'lag', params: { post: { stab: 0.65, barrel: 0.7, foldWeak: 0.55 } }, shiftAt: 300, shiftTo: { type: 'nit', params: { post: { foldWeak: 0.95 } } } },
    ],
  ];
  return sets[t % sets.length];
};

export const POOLS = { dev, devshift, test, test2 };
