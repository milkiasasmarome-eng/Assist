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

export const POOLS = { dev, devshift, test };
