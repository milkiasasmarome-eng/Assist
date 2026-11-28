#!/usr/bin/env python3
"""Unabhängige Referenz für die Stichprobenziehung der Engine (H0a-Korrektur, L-73).

Exakt: gemeinsame Verteilung der Gegnerhände ∝ Π w_i(h_i) über disjunkte Kombinationen (vollständige Enumeration), Hero-Equity
über alle Gegnerhände und alle Runouts mit eval7 (unabhängiger Handbewerter). Vergleich mit der JS-Stichprobe (Zurückweisung bzw.
SIR): Totalvariationsabstand je Gegner und Equity-Abweichung in Standardfehlern. Präregistrierte Grenzen: TV ≤ 0,03 (N = 20.000),
|Δ Equity| ≤ 4 SE. Negativkontrolle: ungewichtete Sequenz (naiv) muss bei Fall S2 die TV-Grenze verletzen.
"""
import itertools, json, math, subprocess, sys, os
import eval7

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CLI = os.path.join(ROOT, 'tests', 'reference', 'sir-cli.mjs')
RANKS = '23456789TJQKA'

def key(c):  # gleiche Schreibweise wie die CLI: höhere Karte zuerst (Kodierung rank*4+suit, Farben cdhs)
    cards = [c[0:2], c[2:4]]
    code = lambda x: RANKS.index(x[0]) * 4 + 'cdhs'.index(x[1])
    cards.sort(key=code, reverse=True)
    return cards[0] + cards[1]

def exact(case):
    known = set([case['hole'][i:i+2] for i in range(0, len(case['hole']), 2)] + [case['board'][i:i+2] for i in range(0, len(case['board']), 2)])
    seats = list(case['ranges'].keys())
    lists = [[(c, w) for c, w in case['ranges'][s] if c[0:2] not in known and c[2:4] not in known and w > 0] for s in seats]
    deck = [r + s for r in RANKS for s in 'cdhs' if r + s not in known]
    hero = [eval7.Card(case['hole'][i:i+2]) for i in (0, 2)]
    board = [eval7.Card(case['board'][i:i+2]) for i in range(0, len(case['board']), 2)]
    k = 5 - len(board)
    marg = [dict() for _ in seats]
    tot = 0.0; eq = 0.0
    for combo in itertools.product(*lists):
        cards = [x for c, _ in combo for x in (c[0:2], c[2:4])]
        if len(set(cards)) != len(cards): continue
        w = math.prod(wt for _, wt in combo)
        rest = [d for d in deck if d not in cards]
        runs = list(itertools.combinations(rest, k))
        e = 0.0
        for run in runs:
            full = board + [eval7.Card(x) for x in run]
            hs = eval7.evaluate(hero + full)
            vs = [eval7.evaluate([eval7.Card(c[0:2]), eval7.Card(c[2:4])] + full) for c, _ in combo]
            if max(vs) > hs: continue
            e += 1.0 / (1 + sum(1 for v in vs if v == hs))
        e /= len(runs)
        tot += w; eq += w * e
        for i, (c, _) in enumerate(combo): marg[i][key(c)] = marg[i].get(key(c), 0) + w
    if tot == 0: return None
    return {'marg': [{c: v / tot for c, v in m.items()} for m in marg], 'equity': eq / tot, 'seats': seats}

def naive(case, n, seed=1):
    """Negativkontrolle: Gegner nacheinander aus der Rest-Range ziehen, OHNE Importance-Gewicht."""
    import random
    rnd = random.Random(seed)
    known = set([case['hole'][i:i+2] for i in range(0, 4, 2)] + [case['board'][i:i+2] for i in range(0, len(case['board']), 2)])
    seats = list(case['ranges'].keys()); marg = [dict() for _ in seats]; got = 0
    while got < n:
        used = set(known); ok = True; pick = []
        for s in seats:
            opts = [(c, w) for c, w in case['ranges'][s] if c[0:2] not in used and c[2:4] not in used and w > 0]
            if not opts: ok = False; break
            c = rnd.choices([o[0] for o in opts], weights=[o[1] for o in opts])[0]
            used |= {c[0:2], c[2:4]}; pick.append(c)
        if not ok: continue
        got += 1
        for i, c in enumerate(pick): marg[i][key(c)] = marg[i].get(key(c), 0) + 1 / n
    return marg

def tv(p, q):
    ks = set(p) | set(q)
    return 0.5 * sum(abs(p.get(k, 0) - q.get(k, 0)) for k in ks)

def run_js(case, path, n=20000, seed=7):
    inp = dict(case, N=n, seed=seed, path=path)
    out = subprocess.run(['node', '--no-warnings', CLI], input=json.dumps(inp), capture_output=True, text=True, check=True).stdout
    return json.loads(out)

C = lambda txt, w=1.0: [[x, w] for x in txt.split()]
CASES = {
    # S1: normale Lage, Zurückweisung trifft (Kontrolle, dass die Referenz und die bisherige Stichprobe übereinstimmen)
    'S1-rejection': ({'hole': 'AhKh', 'board': 'Qs7d2c9h', 'ranges': {'1': C('QcQd JcJd TcTd AcQc KdQd'), '2': C('7c7h 9c9d AsAd KsKd QhJh')}}, 'sample'),
    # S2: asymmetrisch, SIR erzwungen (exakt P(G1 = AcKh) = 2/3; naive Sequenz 1/2)
    'S2-sir-asym': ({'hole': '2c3d', 'board': '7h8h9sTd', 'ranges': {'1': C('AsKh AcKh'), '2': C('AsKd AsKs AcKd')}}, 'sir'),
    # S3: drei Gegner mit überlappenden Ass-Ranges, SIR erzwungen, mit Gewichten
    'S3-sir-3way': ({'hole': 'Ac9c', 'board': 'Ad9h7d4s', 'ranges': {'2': C('AsKs AhKh AsQs', 0.5) + C('KcKd QcQd'), '3': C('AsJs AhJh JcJd'), '4': C('AhQh AsTs TcTh', 0.7)}}, 'sir'),
}

def main():
    res = {}; ok_all = True
    for name, (case, path) in CASES.items():
        ex = exact(case); js = run_js(case, path)
        se = math.sqrt(max(ex['equity'] * (1 - ex['equity']), 1e-9) / js['n'])
        tvs = {s: tv(ex['marg'][i], js['freq'][s]) for i, s in enumerate(ex['seats'])}
        ok = all(v <= 0.03 for v in tvs.values()) and abs(js['equity'] - ex['equity']) <= 4 * se
        r = {'path': js['diag']['method'], 'tv': {s: round(v, 4) for s, v in tvs.items()}, 'equityExact': round(ex['equity'], 5), 'equityJs': round(js['equity'], 5), 'se': round(se, 5), 'ok': ok}
        if name == 'S2-sir-asym':
            nv = naive(case, 20000)
            r['negativeControlTv'] = round(max(tv(ex['marg'][i], nv[i]) for i in range(len(ex['seats']))), 4)
            r['negativeControlDetected'] = r['negativeControlTv'] > 0.03
            ok = ok and r['negativeControlDetected']; r['ok'] = ok
        res[name] = r; ok_all &= ok
    print(json.dumps({'ok': ok_all, 'cases': res}, indent=2))
    sys.exit(0 if ok_all else 1)

if __name__ == '__main__':
    main()
