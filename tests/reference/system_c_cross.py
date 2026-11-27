#!/usr/bin/env python3
"""System C – Gegenprüfung der Prototyp-Werte gegen eine dritte Quelle.

Aufruf (durch tools/system-c-prototype.js): python3 -I tests/reference/system_c_cross.py <aufgaben.json> <ergebnis.json>

Drittquellen: phevaluator, treys, eval7 (Handbewertung), scipy (Statistik), jsonschema (Formatprüfung).
Alle Aufzählungen, Pot-Aufteilungen und EV-Formeln sind hier eigenständig in Python geschrieben (rationale Arithmetik mit
fractions.Fraction); weder JavaScript-Code von System C noch von PAI wird verwendet. Für Regeln (Zulässigkeit von Aktionen)
gibt es keine Drittquelle; das wird ausdrücklich als "nicht geprüft" ausgewiesen.
Hinweis: eval7.py_hand_vs_range_exact wird bewusst NICHT verwendet (liefert bei unvollständigem Board abweichende Werte, siehe
Prüfung X0).
"""
import gzip, itertools, json, math, os, sys, time
from fractions import Fraction

RANKS, SUITS = "23456789TJQKA", "cdhs"
card_str = lambda c: RANKS[c >> 2] + SUITS[c & 3]


def parse(s):
    return [RANKS.index(s[i].upper()) * 4 + SUITS.index(s[i + 1]) for i in range(0, len(s), 2)]


results = {"date": time.strftime("%Y-%m-%d %H:%M"), "checks": []}


def record(cid, name, passed, detail, status=None):
    st = status or ("bestanden" if passed else "nicht bestanden")
    results["checks"].append({"id": cid, "name": name, "passed": bool(passed) if status is None else None, "status": st, "detail": detail})
    print(f"[{st}] {cid} {name}: {detail}")


def isomorphic(ref_higher_better, ours):
    pairs = set(zip(ref_higher_better, ours))
    u_ref, u_our = len(set(ref_higher_better)), len(set(ours))
    if not (len(pairs) == u_ref == u_our):
        return False, f"Gruppen ungleich: Paare {len(pairs)}, Referenz {u_ref}, System C {u_our}"
    srt = sorted(pairs)
    bad = sum(1 for (a, x), (b, y) in zip(srt, srt[1:]) if not x < y)
    return bad == 0, f"{bad} Ordnungsverletzungen, {len(srt)} Rangklassen"


def main():
    tasks = json.load(open(sys.argv[1]))
    out_path = sys.argv[2]
    t0 = time.time()
    import eval7
    from phevaluator import evaluate_cards
    from treys import Card as TCard, Evaluator as TEval

    E = [eval7.Card(card_str(c)) for c in range(52)]
    te = TEval()
    ev7 = lambda cs: eval7.evaluate([E[c] for c in cs])  # größer = besser

    # ---------------------------------------------------------------- X1 Ordnung der Handbewertung
    o = tasks["order"]
    n, flat, vals = o["n"], o["flat"], o["values"]
    hands = [flat[i * 7:(i + 1) * 7] for i in range(n)]
    ph = [-evaluate_cards(*[card_str(c) for c in h]) for h in hands]  # phevaluator: kleiner = besser
    ok, d = isomorphic(ph, vals)
    record("X1a", f"7-Karten-Ordnung gegen phevaluator ({n:,} Hände)".replace(",", "."), ok, d)
    e7 = [ev7(h) for h in hands]
    ok, d = isomorphic(e7, vals)
    record("X1b", f"7-Karten-Ordnung gegen eval7 ({n:,} Hände)".replace(",", "."), ok, d)
    m = min(n, 50000)
    tr = [-te.evaluate([TCard.new(card_str(h[0])), TCard.new(card_str(h[1]))], [TCard.new(card_str(c)) for c in h[2:]]) for h in hands[:m]]
    ok, d = isomorphic(tr, vals[:m])
    record("X1c", f"7-Karten-Ordnung gegen treys ({m:,} Hände)".replace(",", "."), ok, d)

    cases = [json.loads(l) for l in open(tasks["cases"]) if l.strip()]
    header, cases = cases[0], cases[1:]
    by = {}
    for c in cases:
        by.setdefault(c["category"], []).append(c)

    # ---------------------------------------------------------------- X2 Showdown und Randfälle der Rangfolge
    bad = 0
    for c in by.get("showdown", []):
        board = parse(c["input"]["board"])
        holes = [parse(h) for h in c["input"]["holes"]]
        for name, f in (("eval7", lambda cs: ev7(cs)), ("phevaluator", lambda cs: -evaluate_cards(*[card_str(x) for x in cs])),
                        ("treys", lambda cs: -te.evaluate([TCard.new(card_str(cs[0])), TCard.new(card_str(cs[1]))], [TCard.new(card_str(x)) for x in cs[2:]]))):
            v = [f(h + board) for h in holes]
            best = max(v)
            if [i for i, x in enumerate(v) if x == best] != c["expected"]["winners"]:
                bad += 1
    k = len(by.get("showdown", []))
    record("X2a", f"Showdown-Sieger/Split gegen eval7, phevaluator, treys ({k} Fälle × 3)", bad == 0, f"{3 * k - bad}/{3 * k} übereinstimmend")
    bad, tot = 0, 0
    for c in by.get("hand-ranking", []):
        if "a" not in c["input"]:
            continue
        a, b = ev7(parse(c["input"]["a"])), ev7(parse(c["input"]["b"]))
        tot += 1
        rel = (a > b) - (a < b)
        if rel != c["expected"]["relation"]:
            bad += 1
    record("X2b", f"Randfälle der Rangfolge (von Hand begründet) gegen eval7 ({tot})", bad == 0, f"{tot - bad}/{tot}")

    # ---------------------------------------------------------------- X3 Exakte Equity (rationale Enumeration in Python)
    def exact_equity(players, board):
        bd = parse(board) if board else []
        fixed, ranges = {}, {}
        for i, p in enumerate(players):
            if isinstance(p, str):
                fixed[i] = parse(p)
            else:
                ranges[i] = [(parse(x["cards"]), x.get("w", 1)) for x in p["combos"]]
        known = set(bd) | {c for h in fixed.values() for c in h}
        for i in ranges:
            ranges[i] = [(h, w) for h, w in ranges[i] if not (set(h) & known)]
        nP = len(players)
        L = 1
        for q in range(2, nP + 1):
            L = L * q // math.gcd(L, q)
        share = [0] * nP
        total = 0
        ridx = sorted(ranges)
        for assign in itertools.product(*[ranges[i] for i in ridx]):
            cards = [c for h, _ in assign for c in h]
            if len(set(cards)) != len(cards):
                continue
            w = 1
            for _, wi in assign:
                w *= wi
            hole = dict(fixed)
            for i, (h, _) in zip(ridx, assign):
                hole[i] = h
            used = known | set(cards)
            rest = [c for c in range(52) if c not in used]
            for add in itertools.combinations(rest, 5 - len(bd)):
                full = bd + list(add)
                sc = [ev7(hole[i] + full) for i in range(nP)]
                best = max(sc)
                win = [i for i in range(nP) if sc[i] == best]
                for i in win:
                    share[i] += w * L // len(win)
                total += w * L
        return [Fraction(s, total) for s in share]

    eq = by.get("equity", [])
    pre_limit = tasks.get("equityPreflopLimit", 2)
    checked = skipped = bad = 0
    pre_done = 0
    for c in eq:
        b = c["input"].get("board") or ""
        if len(b) == 0:
            if pre_done >= pre_limit:
                skipped += 1
                continue
            pre_done += 1
        got = exact_equity(c["input"]["players"], b)
        exp = [Fraction(f["num"], f["den"]) for f in c["expected"]["fractions"]]
        checked += 1
        if got != exp:
            bad += 1
    record("X3", f"Exakte Equity als Bruch gegen Python-Enumeration mit eval7 ({checked} Fälle, davon {pre_done} preflop; {skipped} preflop nicht nachgerechnet)", bad == 0, f"{checked - bad}/{checked} exakt gleich (Bruchvergleich)")

    # ---------------------------------------------------------------- X0 Hinweis: eval7.py_hand_vs_range_exact
    def lib_vs_random(h, b):
        dead = set(h + b)
        vil = [((E[a], E[c]), 1.0) for a, c in itertools.combinations(range(52), 2) if a not in dead and c not in dead]
        return eval7.py_hand_vs_range_exact([E[h[0]], E[h[1]]], vil, [E[x] for x in b])
    samples = [([21, 50], [32, 49, 19, 29]), ([50, 45], [0, 17, 30, 40, 8])]
    det = []
    for h, b in samples:
        ref = exact_equity([card_str(h[0]) + card_str(h[1]), {"combos": [{"cards": card_str(a) + card_str(c), "w": 1} for a, c in itertools.combinations(range(52), 2) if a not in set(h + b) and c not in set(h + b)]}], "".join(card_str(x) for x in b))[0]
        det.append(f"Board {len(b)} Karten: Enumeration {float(ref):.6f}, py_hand_vs_range_exact {lib_vs_random(h, b):.6f}")
    record("X0", "Bibliotheksfunktion eval7.py_hand_vs_range_exact (nur Beobachtung, nicht als Referenz verwendet)", None, "; ".join(det), status="Hinweis")

    # ---------------------------------------------------------------- X4 Side Pots (eigene Python-Formulierung über Stufen)
    def settle_py(contribs, values, button):
        seats = sorted(x["seat"] for x in contribs)
        amt = {x["seat"]: x["amount"] for x in contribs}
        folded = {x["seat"]: x["folded"] for x in contribs}
        order = sorted(amt, key=lambda s: -amt[s])
        collected = {s: 0 for s in seats}
        if len(order) > 1 and amt[order[0]] > amt[order[1]]:
            back = amt[order[0]] - amt[order[1]]
            collected[order[0]] += back
            amt[order[0]] -= back
        live = [s for s in seats if not folded[s]]
        levels = sorted({amt[s] for s in live if amt[s] > 0})
        pots, prev = [], 0
        for lv in levels:
            pots.append([sum(max(0, min(amt[s], lv) - prev) for s in seats), [s for s in live if amt[s] >= lv]])
            prev = lv
        rest = sum(max(0, amt[s] - prev) for s in seats)
        if rest:
            if not pots:
                pots.append([0, live])
            pots[-1][0] += rest
        b = seats.index(button)
        pos = lambda s: (seats.index(s) - b - 1) % len(seats)
        for amount, elig in pots:
            if len(live) == 1:
                win = live
            else:
                best = max(values[s] for s in elig)
                win = sorted([s for s in elig if values[s] == best], key=pos)
            q, r = divmod(amount, len(win))
            for i, s in enumerate(win):
                collected[s] += q + (1 if i < r else 0)
        return collected

    bad = 0
    sp = by.get("side-pot", [])
    for c in sp:
        inp = c["input"]
        if inp.get("holes"):
            bd = parse(inp["board"])
            values = {int(s): ev7(parse(h) + bd) for s, h in inp["holes"].items()}
        else:
            values = {int(s): v for s, v in (inp.get("values") or {}).items()}
        got = settle_py(inp["contributions"], values, inp["button"])
        exp = {int(k): v for k, v in c["expected"]["collected"].items()}
        if got != exp:
            bad += 1
    record("X4", f"Side Pots und Auszahlung gegen eigene Python-Implementierung mit eval7-Bewertung ({len(sp)} Fälle)", bad == 0, f"{len(sp) - bad}/{len(sp)} identisch")

    # ---------------------------------------------------------------- X5 Pot Odds und MDF (Bruchrechnung)
    bad, k = 0, 0
    for c in by.get("pot-odds", []) + by.get("mdf", []):
        inp, ex = c["input"], c["expected"]
        k += 1
        fr = lambda f: Fraction(f["num"], f["den"])
        if "potBeforeBet" in inp:
            P, B = inp["potBeforeBet"], inp["bet"]
            ok = fr(ex["mdf"]) == Fraction(P, P + B) and fr(ex["callBreakEven"]) == Fraction(B, P + 2 * B) and fr(ex["potOddsRatio"]) == Fraction(P + B, B)
        else:
            con = [dict(x) for x in inp["contributions"]]
            for x in con:
                if x["seat"] == inp["seat"]:
                    x["amount"] += inp["call"]
            cap = next(x["amount"] for x in con if x["seat"] == inp["seat"])
            winnable = sum(min(x["amount"], cap) for x in con)
            # nicht gecallter Überschuss eines anderen über den zweithöchsten Betrag bleibt außen vor (min(·, cap))
            ok = fr(ex["callBreakEven"]) == Fraction(inp["call"], winnable) and ex["winnable"] == winnable
        bad += not ok
    record("X5", f"Pot Odds, Break-even und MDF als Bruch ({k} Fälle)", bad == 0, f"{k - bad}/{k}")

    # ---------------------------------------------------------------- X6 Exakter EV von Entscheidungen
    bad, k = 0, 0
    for c in by.get("decision", []):
        inp = c["input"]
        hero, board = parse(inp["hero"]["cards"]), parse(inp["board"])
        combos = [(parse(x["cards"]), x.get("w", 1), x.get("vsRaise", "call")) for x in inp["villain"]["combos"]]
        combos = [x for x in combos if not (set(x[0]) & set(hero + board))]
        shares = []
        for vc, w, resp in combos:
            rest = [q for q in range(52) if q not in set(hero + board + vc)]
            s = Fraction(0)
            cnt = 0
            for add in itertools.combinations(rest, 5 - len(board)):
                full = board + list(add)
                a, b = ev7(hero + full), ev7(vc + full)
                s += 1 if a > b else Fraction(1, 2) if a == b else 0
                cnt += 1
            shares.append((Fraction(s, cnt), w, resp))
        W = sum(w for _, w, _ in shares)
        pot, hc, vc_, hs, vs = inp["pot"], inp["heroCommit"], inp["villainCommit"], inp["heroStack"], inp["villainStack"]
        for alt in c["expected"]["alternatives"]:
            t = alt["type"]
            tot = Fraction(0)
            for e, w, resp in shares:
                if t == "fold":
                    v = Fraction(0)
                elif t == "check":
                    v = e * pot
                elif t == "call":
                    owe = vc_ - hc
                    x = min(owe, hs)
                    v = e * (pot - (owe - x) + x) - x
                else:
                    T = alt["to"]
                    x = T - hc
                    if resp == "fold":
                        v = Fraction(pot)
                    else:
                        need = T - vc_
                        y = min(need, vs)
                        xe = x - (need - y)
                        v = e * (pot + xe + y) - xe
                tot += w * v
            k += 1
            if tot / W != Fraction(alt["ev"]["num"], alt["ev"]["den"]):
                bad += 1
    record("X6", f"Exakter EV je Alternative (Bruch) gegen Python-Neuberechnung mit eval7 ({k} Alternativen in {len(by.get('decision', []))} Fällen)", bad == 0, f"{k - bad}/{k} exakt gleich")

    record("X7", "Regelgültigkeit von Aktionen", None, "keine Drittquelle verfügbar (keine Regel-Bibliothek installiert); geprüft gegen von Hand begründete Fälle (P1) und gegen die PAI-Regel-Engine", status="nicht geprüft")

    # ---------------------------------------------------------------- X8 Statistik gegen scipy
    from scipy import stats as S
    st = tasks["stats"]
    rel_t = max(abs(x["q"] - S.t.ppf(x["p"], x["nu"])) / abs(S.t.ppf(x["p"], x["nu"])) for x in st["t"])
    record("X8a", f"t-Quantile (A&S-Reihen + Bisektion) gegen scipy ({len(st['t'])} Punkte, ν = 1…999)", rel_t <= 1e-10, f"größter relativer Fehler {rel_t:.1e}")
    err_n = max(abs(x["cdf"] - S.norm.cdf(x["z"])) / max(S.norm.cdf(x["z"]), 1e-300) for x in st["norm"])
    record("X8b", f"Normalverteilung (erf-Reihe/Kettenbruch) gegen scipy ({len(st['norm'])} Punkte, z = −8…6)", err_n <= 1e-12, f"größter relativer Fehler {err_n:.1e}")
    p, a = st["holm"]["p"], st["holm"]["alpha"]
    order = sorted(range(len(p)), key=lambda i: p[i])
    adj, run = [0] * len(p), 0
    for kk, i in enumerate(order):
        run = max(run, min(1, (len(p) - kk) * p[i]))
        adj[i] = run
    okh = all(abs(x - y) < 1e-15 for x, y in zip(adj, st["holm"]["adjusted"]))
    record("X8c", "Holm-Korrektur gegen eigene Python-Implementierung", okh, f"adjustiert {adj}")

    # ---------------------------------------------------------------- X9 Kalibrierungskennzahlen
    cal = tasks["calibration"]
    ps, ys = cal["ps"], cal["ys"]
    nn = len(ps)
    brier = sum((p_ - y) ** 2 for p_, y in zip(ps, ys)) / nn
    eps = 1e-12
    ll = -sum(math.log(min(1 - eps, max(eps, p_))) if y else math.log(1 - min(1 - eps, max(eps, p_))) for p_, y in zip(ps, ys)) / nn
    B = min(cal["maxBlocks"], nn // cal["minBlock"])
    idx = sorted(range(nn), key=lambda i: (ps[i], i))
    ece = 0.0
    for b in range(B):
        lo, hi = int(math.floor(b * nn / B + 0.5)), int(math.floor((b + 1) * nn / B + 0.5))
        blk = idx[lo:hi]
        ece += len(blk) / nn * abs(sum(ps[i] for i in blk) / len(blk) - sum(ys[i] for i in blk) / len(blk))
    mine = cal["mine"]
    try:
        from sklearn.metrics import brier_score_loss, log_loss
        sk = f", sklearn: Brier {abs(brier_score_loss(ys, ps) - mine['brier']):.1e}, Log Loss {abs(log_loss(ys, ps) - mine['logLoss']):.1e}"
    except Exception:
        sk = ", sklearn nicht installiert"
    dmax = max(abs(brier - mine["brier"]), abs(ll - mine["logLoss"]), abs(ece - mine["ece"]))
    record("X9", f"Brier, Log Loss, ECE (Blöcke gleicher Besetzung, Mindestgröße {cal['minBlock']}) gegen Python ({nn} Vorhersagen)", dmax <= 1e-12, f"größte Abweichung {dmax:.1e}{sk}")

    # ---------------------------------------------------------------- X10 JSON-Schema (jsonschema, Draft 2020-12)
    import jsonschema
    sch = json.load(open(tasks["schema"]["file"]))
    jsonschema.Draft202012Validator.check_schema(sch)
    val = jsonschema.Draft202012Validator(sch)
    nbad, nall = 0, 0
    first_err = None
    for path in tasks["schema"]["jsonl"]:
        for line in open(path):
            if not line.strip():
                continue
            nall += 1
            errs = list(val.iter_errors(json.loads(line)))
            if errs:
                nbad += 1
                first_err = first_err or f"{path}: {errs[0].message[:200]}"
    record("X10a", f"Eigene Dateien pai.benchmark/3 gegen das JSON-Schema ({nall} Zeilen)", nbad == 0, f"{nall - nbad}/{nall} gültig" + (f"; erster Fehler: {first_err}" if first_err else ""))
    v2 = [json.loads(l) for l in gzip.open(tasks["schema"]["v2"], "rt") if l.strip()]
    step = max(1, (len(v2) - 1) // tasks["schema"]["v2Sample"])
    sample = [v2[0]] + v2[1::step]
    nb = sum(1 for r in sample if list(val.iter_errors(r)))
    record("X10b", f"Abwärtskompatibilität: pai.benchmark/2-Datensätze aus pai-referenz-v1 gegen das Schema /3 ({len(sample)} Zeilen inkl. Kopf)", nb == 0, f"{len(sample) - nb}/{len(sample)} gültig")
    rc = json.loads(next(l for l in open(tasks["cases"]) if '"reference-case"' in l))
    dec = v2[1]
    neg = {
        "caseId fehlt": {k_: v for k_, v in rc.items() if k_ != "caseId"},
        "unbekannte Kategorie": {**rc, "category": "bluff"},
        "Siegel kein SHA-256": {**rc, "seal": "abc"},
        "falsches Format": {**dec, "format": "pai.benchmark/9"},
        "/2 ohne decisionTime": {k_: v for k_, v in dec.items() if k_ != "decisionTime"},
        "Board-Länge passt nicht zur Straße": {**dec, "decisionTime": {**dec["decisionTime"], "state": {**dec["decisionTime"]["state"], "board": [1, 2, 3]}}},
        "oracle im Entscheidungsteil": {**dec, "decisionTime": {**dec["decisionTime"], "oracle": {}}},
        "Fehlerklasse unbekannt": {"format": "pai.benchmark/3", "kind": "validation-result", "target": {"system": "B", "ref": "x"}, "validator": {"name": "c", "version": "1"}, "checks": [], "findings": [{"class": "E-SONST", "severity": "hoch", "message": "x", "proof": {}}]},
    }
    rejected = [k_ for k_, r in neg.items() if list(val.iter_errors(r))]
    record("X10c", f"Negativproben des Schemas ({len(neg)} absichtlich ungültige Datensätze)", len(rejected) == len(neg), f"{len(rejected)}/{len(neg)} abgelehnt" + ("" if len(rejected) == len(neg) else f"; angenommen: {[k_ for k_ in neg if k_ not in rejected]}"))

    results["seconds"] = round(time.time() - t0, 1)
    real = [c for c in results["checks"] if c["passed"] is not None]
    results["summary"] = {"checks": len(results["checks"]), "decided": len(real), "passed": all(c["passed"] for c in real), "passedCount": sum(1 for c in real if c["passed"]), "notChecked": [c["id"] for c in results["checks"] if c["status"] == "nicht geprüft"], "notes": [c["id"] for c in results["checks"] if c["status"] == "Hinweis"]}
    with open(out_path, "w") as f:
        json.dump(results, f, indent=1, ensure_ascii=False)
    print("GESAMT:", "bestanden" if results["summary"]["passed"] else "NICHT bestanden", f"({results['seconds']} s)")
    sys.exit(0 if results["summary"]["passed"] else 1)


if __name__ == "__main__":
    main()
