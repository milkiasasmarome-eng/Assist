#!/usr/bin/env python3
"""Abgleich der JavaScript-Engine mit unabhängigen Referenzen.

Referenzen (pip): phevaluator, treys, eval7 (Handbewertung), scipy (Statistik).
Die Enumeration in diesem Skript ist bewusst eigenständig in Python geschrieben,
damit weder Bewertungs- noch Aufzählungslogik aus der JavaScript-Engine stammt.

Ergebnis: tests/results/reference.json und Exit-Code 0 nur bei vollständigem Bestehen.
"""
import itertools, json, os, subprocess, sys, tempfile, time
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
RANKS, SUITS = "23456789TJQKA", "cdhs"
card_str = lambda c: RANKS[c >> 2] + SUITS[c & 3]


def run_engine(tasks):
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as f:
        json.dump(tasks, f)
        path = f.name
    try:
        out = subprocess.run(["node", "--max-old-space-size=4096", os.path.join(HERE, "engine-cli.mjs"), path], capture_output=True, text=True)
        if out.returncode != 0:
            raise RuntimeError("Engine-Fehler: " + out.stderr[-2000:])
    finally:
        os.unlink(path)
    return json.loads(out.stdout)


results = {"date": time.strftime("%Y-%m-%d %H:%M"), "checks": []}


def record(cid, name, passed, detail):
    results["checks"].append({"id": cid, "name": name, "passed": bool(passed), "detail": detail})
    print(("OK  " if passed else "FEHLER ") + f"{cid} {name}: {detail}")


# ---------------------------------------------------------------- C3: Reihenfolge
def check_order(n_hands=1_000_000, n_treys=200_000):
    from phevaluator import evaluate_cards
    from treys import Card as TCard, Evaluator as TEval
    rng = np.random.default_rng(20261126)
    hands = np.array([rng.choice(52, 7, replace=False) for _ in range(n_hands)], dtype=np.int64)
    ours = np.array(run_engine([{"type": "eval", "n": 7, "flat": hands.ravel().tolist()}])[0]["scores"], dtype=np.int64)
    strs = [[card_str(int(c)) for c in h] for h in hands]
    t0 = time.time()
    ph = np.array([evaluate_cards(*s) for s in strs], dtype=np.int64)  # kleiner = besser
    t_ph = time.time() - t0

    def isomorphic(ref, our):
        pairs = set(zip(ref.tolist(), our.tolist()))
        u_ref, u_our = len(set(ref.tolist())), len(set(our.tolist()))
        if not (len(pairs) == u_ref == u_our):
            return False, f"Gruppen ungleich: Paare {len(pairs)}, Referenz {u_ref}, eigen {u_our}"
        srt = sorted(pairs)  # Referenz aufsteigend = Stärke absteigend
        bad = sum(1 for (a, x), (b, y) in zip(srt, srt[1:]) if not x > y)
        return bad == 0, f"{bad} Ordnungsverletzungen zwischen {len(srt)} Rangklassen"

    ok1, d1 = isomorphic(ph, ours)
    record("C3a", f"Ordnung gegen phevaluator ({n_hands:,} Hände; ≙ alle Paarvergleiche)".replace(",", "."), ok1, d1 + f", {t_ph:.1f} s")
    te = TEval()
    sub = strs[:n_treys]
    tr = np.array([te.evaluate([TCard.new(s[0]), TCard.new(s[1])], [TCard.new(x) for x in s[2:]]) for s in sub], dtype=np.int64)
    ok2, d2 = isomorphic(tr, ours[:n_treys])
    record("C3b", f"Ordnung gegen treys ({n_treys:,} Hände)".replace(",", "."), ok2, d2)


# ---------------------------------------------------------------- C4/C5/C10: Equity
def parse(s):
    return [RANKS.index(s[i].upper()) * 4 + SUITS.index(s[i + 1]) for i in range(0, len(s), 2)]


def ref_equity(players, board):
    """Exakte Enumeration mit eval7 als Bewerter. players: Liste von Kombo-Listen [(a,b,w)]."""
    import eval7
    E = [eval7.Card(card_str(c)) for c in range(52)]
    bd = parse(board)
    n = len(players)
    eq = [0.0] * n
    wtot = 0.0
    for assign in itertools.product(*players):
        cards = [c for a, b, _ in assign for c in (a, b)]
        if len(set(cards + bd)) != len(cards) + len(bd):
            continue
        w = 1.0
        for _, _, wi in assign:
            w *= wi
        rest = [c for c in range(52) if c not in cards and c not in bd]
        hole = [[E[a], E[b]] for a, b, _ in assign]
        bE = [E[c] for c in bd]
        for add in itertools.combinations(rest, 5 - len(bd)):
            full = bE + [E[c] for c in add]
            sc = [eval7.evaluate(h + full) for h in hole]  # größer = besser
            best = max(sc)
            win = [i for i in range(n) if sc[i] == best]
            for i in win:
                eq[i] += w / len(win)
            wtot += w
    return [x / wtot for x in eq]


def combos_from_spec(spec):
    if spec.startswith("R:"):
        import eval7
        out = []
        for (c1, c2), w in eval7.HandRange(spec[2:]).hands:
            a, b = parse(str(c1) + str(c2))
            out.append((a, b, float(w)))
        return out
    a, b = parse(spec)
    return [(a, b, 1.0)]


def check_equity():
    hu = [
        (["AhAs", "KdKc"], ""), (["AhKh", "2c2d"], ""), (["Td9d", "7h7c"], ""), (["AcKd", "QsJs"], ""),
        (["AhKh", "QsQd"], "7c8d2s"), (["9h8h", "AcKd"], "Th7h2c"), (["AsKs", "QhQc"], "Qs7s2d"), (["5c5d", "AhKc"], "Ad9c5h"),
        (["JhTh", "AsAd"], "9h8c2h"), (["KcKd", "AhQh"], "Ac7h3c"), (["7s6s", "AcAh"], "5s4d2c"), (["2c3c", "AdKd"], "4c5h9s"),
        (["AhKh", "QsQd"], "7c8d2s9h"), (["9h8h", "AcKd"], "Th7h2cAs"), (["JhTh", "AsAd"], "9h8c2h3c"), (["KcKd", "AhQh"], "Ac7h3c2s"),
        (["7s6s", "AcAh"], "5s4d2cKh"), (["2c3c", "AdKd"], "4c5h9sTd"), (["Qc Jc".replace(" ", ""), "Td9d"], "8c7d2h3s"), (["AhAd", "KhKs"], "2c7d9hJs"),
    ]
    tasks = [{"type": "equity", "players": p, "board": b} for p, b in hu]
    ours = run_engine(tasks)
    worst, fails = 0.0, 0
    for (p, b), o in zip(hu, ours):
        ref = ref_equity([combos_from_spec(x) for x in p], b)
        d = max(abs(x - y) for x, y in zip(ref, o["equity"]))
        worst = max(worst, d)
        if d > 1e-9 or o["method"] != "exact":
            fails += 1
    record("C4", f"Exakte Heads-up-Equity gegen eval7-Enumeration ({len(hu)} Matchups)", fails == 0, f"größte Abweichung {worst:.2e}, Fehler {fails}")

    mw = [(["AhAs", "KdKc", "QhQc"], "2c7d9h"), (["AhKh", "7c7d", "9s8s"], "Th7h2c"), (["AcAd", "KhQh", "JsTs"], "9h8c2h3c"),
          (["5c5d", "AhKc", "QdJd"], "Ad9c5h"), (["2c2d", "3h3s", "4c4d"], "AhKs7c2h"), (["AhAs", "KdKc", "QhQc"], "")]
    ours = run_engine([{"type": "equity", "players": p, "board": b} for p, b in mw])
    worst, fails = 0.0, 0
    for (p, b), o in zip(mw, ours):
        ref = ref_equity([combos_from_spec(x) for x in p], b)
        d = max(abs(x - y) for x, y in zip(ref, o["equity"]))
        worst = max(worst, d)
        fails += d > 1e-9
    record("C5", f"Exakte Multiway-Equity gegen Python-Enumeration ({len(mw)} Matchups, inkl. 3-Wege-Preflop)", fails == 0, f"größte Abweichung {worst:.2e}")

    rr = [(["R:QQ+,AKs", "R:JJ-99,AQs"], "Kc7d2h"), (["R:AA,KK", "R:AKs,AQs,KQs"], "Ah9h4c"), (["AhKh", "R:QQ+,AKs"], "Kc7d2h"),
          (["R:TT+,AK", "R:77-99,AJs+"], "Td8c3s2h"), (["R:A5s-A2s", "R:KK,QQ"], "5h4h9c")]
    ours = run_engine([{"type": "equity", "players": p, "board": b} for p, b in rr])
    worst, fails = 0.0, 0
    for (p, b), o in zip(rr, ours):
        ref = ref_equity([combos_from_spec(x) for x in p], b)
        d = max(abs(x - y) for x, y in zip(ref, o["equity"]))
        worst = max(worst, d)
        fails += d > 1e-9
    record("C10", f"Exakte Range-gegen-Range-Equity gegen Python-Enumeration ({len(rr)} Fälle)", fails == 0, f"größte Abweichung {worst:.2e}")


# ---------------------------------------------------------------- C9: Statistik
def check_stats():
    from scipy import special, stats
    rng = np.random.default_rng(7)
    bi = [[float(rng.uniform(0.001, 0.999)), float(rng.uniform(0.2, 200)), float(rng.uniform(0.2, 200))] for _ in range(300)]
    bq = [[float(rng.uniform(0.001, 0.999)), float(rng.uniform(0.5, 300)), float(rng.uniform(0.5, 300))] for _ in range(300)]
    nq = [float(x) for x in rng.uniform(1e-6, 1 - 1e-6, 300)] + [0.975, 0.5, 0.025, 1e-9]
    nc = [float(x) for x in rng.uniform(-8, 8, 300)]
    wl = [[int(x), int(n)] for n in rng.integers(1, 2000, 300) for x in [rng.integers(0, n + 1)]]
    bu = [[int(x), int(n), float(p)] for n, p in zip(rng.integers(1, 500, 300), rng.uniform(0.01, 0.99, 300)) for x in [rng.integers(0, n + 1)]]
    o = run_engine([{"type": "stats", "betaInc": bi, "betaQ": bq, "normQ": nq, "normCdf": nc, "wilson": wl, "binUpper": bu, "binLower": bu}])[0]
    def wilson_ref(x, n, z=stats.norm.ppf(0.975)):
        p = x / n; den = 1 + z * z / n; c = (p + z * z / (2 * n)) / den
        h = z * np.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / den
        return max(0, c - h), min(1, c + h)
    diffs = {
        "betaInc": max(abs(a - special.betainc(b, c, x)) for a, (x, b, c) in zip(o["betaInc"], bi)),
        "betaQuantile": max(abs(a - stats.beta.ppf(p, b, c)) for a, (p, b, c) in zip(o["betaQ"], bq)),
        "normalQuantile": max(abs(a - stats.norm.ppf(p)) for a, p in zip(o["normQ"], nq)),
        "normalCdf": max(abs(a - stats.norm.cdf(x)) for a, x in zip(o["normCdf"], nc)),
        "wilson": max(max(abs(w["lo"] - r[0]), abs(w["hi"] - r[1])) for w, r in zip(o["wilson"], [wilson_ref(x, n) for x, n in wl])),
        "binomialUpper": max(abs(a - stats.binom.sf(x - 1, n, p)) for a, (x, n, p) in zip(o["binUpper"], bu)),
        "binomialLower": max(abs(a - stats.binom.cdf(x, n, p)) for a, (x, n, p) in zip(o["binLower"], bu)),
    }
    worst = max(diffs.values())
    record("C9", "Statistische Funktionen gegen scipy (je 300 Zufallsfälle)", worst <= 1e-7, ", ".join(f"{k} {v:.1e}" for k, v in diffs.items()))
    # C9b (nach unabhängiger Prüfung, Befund N-5): RELATIVER Fehler in den Randbereichen
    tails_bin = [[5, 100, 0.5], [10, 200, 0.5], [0, 50, 0.3], [2, 400, 0.2], [30, 1000, 0.1]]
    tails_up = [[95, 100, 0.5], [190, 200, 0.5], [50, 50, 0.7], [380, 400, 0.8]]
    tails_x = [-10.0, -8.0, -6.5, -5.0, -3.0, 4.0]
    tails_q = [1e-12, 1e-9, 1e-6, 1 - 1e-9]
    o2 = run_engine([{"type": "stats", "betaInc": [], "betaQ": [], "normQ": tails_q, "normCdf": tails_x, "wilson": [], "binUpper": tails_up, "binLower": tails_bin}])[0]
    rel = lambda a, b: abs(a - b) / abs(b) if b != 0 else abs(a)
    rd = {
        "binomialLower": max(rel(a, stats.binom.cdf(x, n, p)) for a, (x, n, p) in zip(o2["binLower"], tails_bin)),
        "binomialUpper": max(rel(a, stats.binom.sf(x - 1, n, p)) for a, (x, n, p) in zip(o2["binUpper"], tails_up)),
        "normalCdf": max(rel(a, stats.norm.cdf(x)) for a, x in zip(o2["normCdf"], tails_x)),
        "normalQuantile": max(rel(a, stats.norm.ppf(p)) for a, p in zip(o2["normQ"], tails_q)),
    }
    record("C9b", "Randbereiche: relativer Fehler gegen scipy", max(rd.values()) <= 1e-7, ", ".join(f"{k} {v:.1e}" for k, v in rd.items()))


if __name__ == "__main__":
    t0 = time.time()
    check_stats()
    check_equity()
    check_order()
    results["seconds"] = round(time.time() - t0, 1)
    results["passed"] = all(c["passed"] for c in results["checks"])
    with open(os.path.join(ROOT, "tests", "results", "reference.json"), "w") as f:
        json.dump(results, f, indent=1, ensure_ascii=False)
    print("GESAMT:", "bestanden" if results["passed"] else "NICHT bestanden", f"({results['seconds']} s)")
    sys.exit(0 if results["passed"] else 1)
