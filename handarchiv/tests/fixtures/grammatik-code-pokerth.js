// Adapter PokerTH 1.1 (0.6.0, Befund A2): Grammatik des sichtbaren Textprotokolls („Log“-Fenster des Clients) für die
// trainerneutrale Auswertung in src/vision/textlog.js. Alles PokerTH-Spezifische des Textprotokolls steht hier: Kopfzeile,
// Aktionswörter, Toleranzen für typische Lesefehler, Straßenzeilen, Zuordnung zu neutralen Aktionsarten, Zeitfenster.
// Neutrale Aktionsarten: sb, bb, fold, check, call, put (gesetzte Chips dieser Aktion), win, show, ignore.
const num = (s) => Number(String(s).replace(/,/g, ''));

export const GRAMMAR = Object.freeze({
  id: 'pokerth-1.1',
  label: 'PokerTH 1.1',
  street: /^(?:[^A-Za-z#]|\b\w{1,2}\b)*\s*(Flop|Turn|Tur|Tun|Tum|River|Rive)\b[^$]*\[/,
  streetOf: (word) => ({ F: 1, T: 2, R: 3 })[word[0]],
  // nach R7: Straßenzeile mit verlesenem Namen („Turm“, „Rivero“): Kartenklammer ohne Betrag und ohne Aktionswort ⇒ nächste Straße
  streetFallback: /^[^\[]{0,14}\[[^\]$]{2,}\]?\s*$/,
  notStreet: /\$|\b(shows|has|wins|posts|calls|bets|checks|folds)\b/i,
  // Zeilen mit diesen Wörtern zählen als „nicht lesbar“, wenn sie keiner Regel entsprechen (Showdown-Beschreibungen u. Ä. nicht)
  actionWords: /\b(posts|calls|bets|checks|folds|all in|wins|raises)\b/i,
  rules: Object.freeze([
    [/^## Game: (\d+) \| Hand: (\d+) ##$/, (m) => ({ kind: 'hand', game: +m[1], hand: +m[2] })],
    // „small“/„big“ tolerant (OCR liest „big“ oft als „hig“); entschieden über den Anfangsbuchstaben, Betrag streng
    [/^(.+?) posts (s\w{3,4}|[bhk][il1]g) blind \(\$([\d,]+)\)$/, (m) => (m[2][0] === 's'
      ? { kind: 'act', name: m[1], action: 'posts small blind', act: 'sb', amount: num(m[3]) }
      : { kind: 'act', name: m[1], action: 'posts big blind', act: 'bb', amount: num(m[3]) })],
    [/^(.+?) (checks|folds)\.$/, (m) => ({ kind: 'act', name: m[1], action: m[2], act: m[2] === 'checks' ? 'check' : 'fold' })],
    [/^(.+?) (calls|bets) \$([\d,]+)\.$/, (m) => ({ kind: 'act', name: m[1], action: m[2], act: m[2] === 'calls' ? 'call' : 'put', amount: num(m[3]) })],
    [/^(.+?) is all in with \$([\d,]+)\.$/, (m) => ({ kind: 'act', name: m[1], action: 'is all in with', act: 'put', amount: num(m[2]) })],
    [/^(.+?) wins \$([\d,]+)( \(side pot\))?$/, (m) => ({ kind: 'act', name: m[1], action: m[3] ? 'wins (side pot)' : 'wins', act: 'win', amount: num(m[2]) })],
    [/^(.+?) shows /, (m) => ({ kind: 'act', name: m[1], action: 'shows', act: 'show' })],
    [/^(.+?) sits out/, (m) => ({ kind: 'act', name: m[1], action: 'sits out', act: 'ignore' })],
    [/^(.+?) has \[/, (m) => ({ kind: 'info', name: m[1] })],
  ]),
  // Bildangaben je Hand: Startstacks aus dem letzten passenden Bild ≤ 3 s vor dem Handkopf; Dealer-Marke aus den ersten 6 Bildern
  timing: Object.freeze({ stackWindowMs: 3000, dealerFrames: 6 }),
});
