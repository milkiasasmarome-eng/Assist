#!/usr/bin/env python3
"""Modul B – Training, Kalibrierung und Auswertung der Offline-Erkennung (eigene PokerTrainer-Oberfläche).

Ablauf (alles reproduzierbar aus dem Manifest):
  1. Prüfsummen aller Bilder gegen das Manifest prüfen.
  2. Bildanalyse (Segmentierung + Merkmale) für train/val/test/robust.
  3. Drei Verfahren je Aufgabe (Rang, Farbe, Pot-Glyphe) auf train lernen: template, logreg, knn.
  4. Auf val: Temperatur (Kalibrierung), Schwellen für „nicht erkannt“, Auswahl des Verfahrens.
  5. Auf test, robust und den realen Bildschirmfotos auswerten; Kriterien (vorab festgelegt) prüfen.
  6. tests/results/vision/report.json und REPORT.md schreiben, Modell nach tests/results/vision/tmp/model-v1.npz.

Aufruf:
  nice -n 10 python3 vision/evaluate.py            # Abschlusslauf
  nice -n 10 python3 vision/evaluate.py --dev      # Entwicklung: nur train/val, keine Test-/Robustheitsdaten
"""
import argparse
import datetime
import hashlib
import json
import os
import resource
import sys
import time
import tracemalloc

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pt_layout as L  # noqa: E402
import recognize as R  # noqa: E402

REPO = R.REPO
OUT_DIR = os.path.join(REPO, 'tests', 'results', 'vision')
IMG_DIR = os.path.join(OUT_DIR, 'tmp', 'images')
MANIFEST = os.path.join(REPO, 'vision', 'dataset', 'manifest-v1.json')
REAL = os.path.join(REPO, 'vision', 'dataset', 'real-v1.json')
PT_DIR = os.environ.get('PAI_POKERTRAINER_DIR', os.path.join(os.path.dirname(REPO), 'milkiasasmarome-eng', 'pokertrainer'))

# ---- vor dem Abschlusslauf festgelegt (siehe docs/module/B_Computer_Vision_Research.md, Abschnitt 13) ----
TARGET_RISK = 0.001      # Zielfehlerrate akzeptierter Merkmale auf val bei der Schwellenwahl
TAU_FLOOR = 0.80         # Sicherheitsuntergrenze: darunter wird nie akzeptiert
UNOCC = 0.02             # „unverdeckt“: verdeckter Anteil ≤ 2 %
FULLOCC = 0.95           # „vollständig verdeckt“: verdeckter Anteil ≥ 95 %
LOGREG_C = (0.05, 0.5)
KNN_K = 5
PLAUS_Q = 0.001          # Formprüfung: Mindestkorrelation = 0,1-%-Quantil der richtigen Trainingsglyphen
# Während der Entwicklung für die Fehlersuche der Kartenfindung angesehene Robustheitsbilder – im Abschlusslauf ausgeschlossen
DEV_SEEN_ROBUST = {'robust-%05d' % i for i in (0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 1, 31)}
CRITERIA = [
    ('K1', 'Saubere Testbilder: vollständig richtig erkannte unverdeckte offene Karten', '>=', 0.99),
    ('K2', 'Standard-Testsplit: vollständig richtig erkannte unverdeckte offene Karten', '>=', 0.97),
    ('K3', 'Standard-Testsplit: Fehlerrate akzeptierter Merkmale (Maximum aus Rang und Farbe)', '<=', 0.005),
    ('K4', 'Test + Robustheit: erfundene Karten (akzeptierte Angaben ohne Sollkarte oder auf Rückseiten)', '<=', 0),
    ('K5', 'Test + Robustheit: akzeptierte Angaben zu vollständig verdeckten Karten', '<=', 0),
    ('K6', 'Standard-Testsplit: ECE der Sicherheit (Maximum aus Rang und Farbe)', '<=', 0.03),
    ('K7', 'Robustheitssplit: Fehlerrate akzeptierter Merkmale je Bedingung (Maximum)', '<=', 0.02),
    ('K8', 'Pot (Standard-Testsplit, unverdeckt): richtig gelesen', '>=', 0.95),
    ('K9', 'Pot (Test + Robustheit): Fehlerrate akzeptierter Pot-Werte', '<=', 0.005),
    ('K10', 'Laufzeit je Bild (gewähltes Verfahren, Standard-Testsplit): Median in ms', '<=', 300),
    ('K11', 'Laufzeit je Bild: 95-%-Quantil in ms', '<=', 1000),
    ('K12', 'Speicher eines Erkennungsaufrufs (größtes Testbild, tracemalloc) in MB', '<=', 250),
    ('K13', 'Reale Bildschirmfotos des eigenen Trainers: falsch akzeptierte Werte', '<=', 0),
    ('K14', 'Prüfsummen: abweichende oder fehlende Bilder', '<=', 0),
    # 0.3.0 – neuer, unabhängiger Testsplit test2 (manifest-test2.json, Seed 55; vor der Auswertung festgelegt)
    ('K15', 'test2 (alle Bedingungen): Fehlerrate akzeptierter Pot-Werte', '<=', 0.005),
    ('K16', 'test2, fremde Schriftarten (DejaVu, Carlito, DM Sans): falsch akzeptierte Pot-Werte', '<=', 0),
    ('K17', 'test2: erfundene Karten und akzeptierte Angaben auf Rückseiten', '<=', 0),
    ('K18', 'test2: Fehlerrate akzeptierter Kartenmerkmale (Maximum aus Rang und Farbe)', '<=', 0.005),
    # Nachtrag 0.3.0 (L-41, vor dem Lauf festgelegt): Lückenprüfung auf weiterem unabhängigem Split test2b (Seed 66)
    ('K19', 'test2b (alle Bedingungen): Fehlerrate akzeptierter Pot-Werte', '<=', 0.005),
    ('K20', 'test2b, starke Skalierung: falsch akzeptierte Pot-Werte', '<=', 0),
    ('K21', 'test2b, Standardbedingungen: Pot richtig gelesen (unverdeckt)', '>=', 0.90),
]


def sha_file(p):
    h = hashlib.sha256()
    with open(p, 'rb') as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def log(*a):
    print(*a, flush=True)


# --------------------------------------------------------------------------------------------
# Daten
# --------------------------------------------------------------------------------------------
def analyze_split(entries, img_dir, sha_stats):
    out = []
    for e in entries:
        p = os.path.join(img_dir, e['file'])
        if not os.path.exists(p):
            sha_stats['missing'] += 1
            continue
        if sha_file(p) != e['sha256']:
            sha_stats['mismatch'] += 1
            continue
        sha_stats['ok'] += 1
        an = R.analyze(p)
        out.append((e, an, match(e, an)))
    return out


def match(entry, an):
    """GT-Karten ↔ Regionen (IoU ≥ 0,5, gierig nach bestem IoU)."""
    pairs = []
    for gi, g in enumerate(entry['truth']['cards']):
        for r in an['regions']:
            v = R.iou(g[4], r['box'])
            if v >= 0.5:
                pairs.append((v, gi, r['rid']))
    pairs.sort(reverse=True)
    g2r, used = {}, set()
    for v, gi, rid in pairs:
        if gi in g2r or rid in used:
            continue
        g2r[gi] = rid
        used.add(rid)
    return g2r


def training_sets(data):
    X = {'rank': [], 'suit': [], 'pot': []}
    y = {'rank': [], 'suit': [], 'pot': []}
    skipped_pot = 0
    for e, an, g2r in data:
        regs = {r['rid']: r for r in an['regions']}
        for gi, g in enumerate(e['truth']['cards']):
            if g[2] == 'back' or g[5] > UNOCC or gi not in g2r:
                continue
            r = regs[g2r[gi]]
            if r['kind'] != 'face' or r.get('rank_x') is None:
                continue
            X['rank'].append(r['rank_x'])
            y['rank'].append(g[2])
            X['suit'].append(r['suit_x'])
            y['suit'].append(g[3])
        pt = e['truth']['pot']
        if pt['occluded'] > UNOCC:
            continue
        target = 'Pot' + pt['text']
        ln = pot_line_for(an, pt['box'])
        if ln is None or len(ln['glyphs']) != len(target) or any(gl is None for gl in ln['glyphs']):
            skipped_pot += 1
            continue
        for gl, ch in zip(ln['glyphs'], target):
            X['pot'].append(gl['x'])
            y['pot'].append(ch)
    return {k: np.stack(v) if v else np.zeros((0, 1)) for k, v in X.items()}, y, skipped_pot


def pot_line_for(an, box):
    best, bv = None, 0.0
    for ln in an['pot_lines']:
        b = ln['box']
        ix = max(0, min(b[2], box[2]) - max(b[0], box[0]))
        iy = max(0, min(b[3], box[3]) - max(b[1], box[1]))
        a_ = (b[2] - b[0]) * (b[3] - b[1])
        v = ix * iy / float(a_) if a_ > 0 else 0
        if v > bv:
            best, bv = ln, v
    return best if bv > 0.5 else None


def train_models(Xtr, ytr, Xva, yva):
    models = {t: {} for t in R.TASKS}
    info = {t: {} for t in R.TASKS}
    for task, classes in R.TASKS.items():
        for method in R.METHODS:
            t0 = time.time()
            if method == 'logreg':
                best = None
                for C in LOGREG_C:
                    m = R.Model(method, classes).fit(Xtr[task], ytr[task], C=C)
                    acc = float(np.mean(np.array(m.classes)[m.logits(Xva[task]).argmax(1)] == np.array(yva[task])))
                    nll = m.fit_temperature(Xva[task], yva[task])[0]
                    if best is None or (acc, -nll) > (best[0], -best[1]):
                        best = (acc, nll, C, m)
                m = best[3]
                info[task][method] = dict(C=best[2], val_top1=round(best[0], 5))
            else:
                m = R.Model(method, classes).fit(Xtr[task], ytr[task], k=KNN_K)
                info[task][method] = {}
            nll, T = m.fit_temperature(Xva[task], yva[task])
            info[task][method].update(T=round(T, 5), val_nll=round(float(nll), 5), train_s=round(time.time() - t0, 2),
                                      n_train=int(len(ytr[task])), n_val=int(len(yva[task])))
            models[task][method] = m
    plaus = {}
    for task in R.TASKS:
        tm = models[task]['template']
        yi = np.array([tm.classes.index(v) for v in ytr[task]])
        ncc = tm.logits(Xtr[task])[np.arange(len(yi)), yi]
        plaus[task] = round(float(np.quantile(ncc, PLAUS_Q)), 4)
        info[task]['plausibility_min_ncc'] = plaus[task]
    return models, info, plaus


def choose_tau(conf, correct):
    conf = np.asarray(conf, float)
    correct = np.asarray(correct, bool)
    grid = sorted(set([TAU_FLOOR] + [round(v, 4) for v in np.linspace(TAU_FLOOR, 0.999, 61)] + [0.9995, 0.9999]))
    for t in grid:
        acc = conf >= t
        n = int(acc.sum())
        if n == 0 or (~correct & acc).sum() <= TARGET_RISK * n:
            return float(t)
    return float(grid[-1])


# --------------------------------------------------------------------------------------------
# Auswertung
# --------------------------------------------------------------------------------------------
def eval_split(data, bundle, method, collect_conf=False):
    """Kennzahlen eines Splits für ein Verfahren; liefert auch Einzelfälle für Kalibrierung/Bedingungen."""
    rows = []      # je GT-Karte
    feats = {'rank': [], 'suit': []}  # (conf, correct, probvec, truth_idx)
    fp_invented = 0
    back_misread = 0
    pots = []
    times = []
    for e, an, g2r in data:
        t0 = time.perf_counter()
        res = R.decide(an, bundle, method)
        dt = time.perf_counter() - t0
        times.append((an.get('t_analyze', 0.0) + dt) * 1000.0)
        by_rid = {c['rid']: c for c in res['cards'] if c.get('rid') is not None}
        regs = {r['rid']: r for r in an['regions']}
        matched = set(g2r.values())
        for rid, c in by_rid.items():
            if rid not in matched and c['kind'] == 'face' and (c.get('rank') or c.get('suit')):
                fp_invented += 1
        for gi, g in enumerate(e['truth']['cards']):
            row = dict(id=e['id'], group=g[0], truth=g[2] if g[2] == 'back' else g[2] + g[3], occ=g[5],
                       cond=e['cond'], scene=e['scene'])
            rid = g2r.get(gi)
            c = by_rid.get(rid) if rid is not None else None
            if g[2] == 'back':
                row['kind'] = 'back'
                row['found'] = c is not None and c['kind'] == 'back'
                if c is not None and c['kind'] == 'face' and (c.get('rank') or c.get('suit')):
                    back_misread += 1
                    row['misread'] = True
                rows.append(row)
                continue
            row['kind'] = 'face'
            row['found'] = c is not None and c['kind'] == 'face'
            if not row['found']:
                row.update(rank_acc=False, suit_acc=False, rank_wrong=False, suit_wrong=False, status='nicht gefunden')
                if c is not None and c['kind'] == 'back':
                    row['status'] = 'als Rückseite erkannt'
                rows.append(row)
                continue
            r = regs[rid]
            row['features'] = r.get('rank_x') is not None
            rk, st = c.get('rank'), c.get('suit')
            row['rank_acc'] = rk is not None
            row['suit_acc'] = st is not None
            row['rank_wrong'] = rk is not None and rk != g[2]
            row['suit_wrong'] = st is not None and st != g[3]
            row['pred_rank'], row['pred_suit'] = rk, st
            row['full_ok'] = rk == g[2] and st == g[3]
            row['status'] = c['status']
            if row['features']:
                for task, truth in (('rank', g[2]), ('suit', g[3])):
                    p = r[task + '_p']
                    m = bundle['models'][task][method]
                    ti = m.classes.index(truth)
                    feats[task].append((float(p.max()), int(p.argmax()) == ti, p if collect_conf else None, ti,
                                        g[5], e['id']))
            rows.append(row)
        pt = e['truth']['pot']
        pr = res['pot']
        pots.append(dict(id=e['id'], occ=pt['occluded'], cents=pt['cents'], status=pr['status'],
                         got=pr.get('cents'), conf=pr.get('conf'), cond=e['cond']))
    return dict(rows=rows, feats=feats, fp_invented=fp_invented, back_misread=back_misread, pots=pots, times=times)


def card_metrics(rows):
    faces = [r for r in rows if r['kind'] == 'face']
    un = [r for r in faces if r['occ'] <= UNOCC]
    part = [r for r in faces if UNOCC < r['occ'] < FULLOCC]
    full = [r for r in faces if r['occ'] >= FULLOCC]
    backs = [r for r in rows if r['kind'] == 'back']

    def rate(lst, key):
        return round(sum(1 for r in lst if r.get(key)) / len(lst), 5) if lst else None

    acc_r = sum(r.get('rank_acc', False) for r in faces)
    acc_s = sum(r.get('suit_acc', False) for r in faces)
    wr_r = sum(r.get('rank_wrong', False) for r in faces)
    wr_s = sum(r.get('suit_wrong', False) for r in faces)
    return dict(
        n_face=len(faces), n_face_unocc=len(un), n_face_partial=len(part), n_face_full=len(full), n_back=len(backs),
        full_ok_unocc=rate(un, 'full_ok'), found_unocc=rate(un, 'found'),
        full_ok_partial=rate(part, 'full_ok'),
        wrong_any_partial=sum(1 for r in part if r.get('rank_wrong') or r.get('suit_wrong')),
        accepted_full_occ=sum(1 for r in full if r.get('rank_acc') or r.get('suit_acc')),
        rank_accepted=acc_r, suit_accepted=acc_s, rank_wrong=wr_r, suit_wrong=wr_s,
        rank_err_rate=round(wr_r / acc_r, 5) if acc_r else 0.0, suit_err_rate=round(wr_s / acc_s, 5) if acc_s else 0.0,
        cards_wrong=sum(1 for r in faces if r.get('rank_wrong') or r.get('suit_wrong')),
        back_found=rate(backs, 'found'),
        abstain_unocc=round(sum(1 for r in un if r.get('found') and not r.get('full_ok') and not (r.get('rank_wrong') or r.get('suit_wrong'))) / len(un), 5) if un else None,
        notfound_unocc=round(sum(1 for r in un if not r.get('found')) / len(un), 5) if un else None,
    )


def feature_metrics(feats):
    out = {}
    for task, lst in feats.items():
        if not lst:
            out[task] = None
            continue
        conf = np.array([x[0] for x in lst])
        cor = np.array([x[1] for x in lst])
        out[task] = dict(n=len(lst), top1=round(float(cor.mean()), 5))
    return out


def calibration(lst, n_classes, bins=10):
    conf = np.array([x[0] for x in lst])
    cor = np.array([x[1] for x in lst], float)
    P = np.stack([x[2] for x in lst])
    Y = np.zeros_like(P)
    Y[np.arange(len(lst)), [x[3] for x in lst]] = 1
    brier = float(np.mean(((P - Y) ** 2).sum(1)))
    brier_top = float(np.mean((conf - cor) ** 2))
    edges = np.linspace(0, 1, bins + 1)
    tab, ece = [], 0.0
    for i in range(bins):
        sel = (conf > edges[i]) & (conf <= edges[i + 1]) if i else (conf >= 0) & (conf <= edges[1])
        n = int(sel.sum())
        if n:
            mc, ac = float(conf[sel].mean()), float(cor[sel].mean())
            ece += n / len(conf) * abs(mc - ac)
            tab.append(dict(bin='%.1f–%.1f' % (edges[i], edges[i + 1]), n=n, mean_conf=round(mc, 4), accuracy=round(ac, 4)))
        else:
            tab.append(dict(bin='%.1f–%.1f' % (edges[i], edges[i + 1]), n=0, mean_conf=None, accuracy=None))
    return dict(n=len(lst), ece=round(ece, 5), brier=round(brier, 5), brier_top=round(brier_top, 5), bins=tab)


def pot_metrics(pots):
    un = [p for p in pots if p['occ'] <= UNOCC]
    acc = [p for p in pots if p['status'] == 'erkannt']
    wrong = [p for p in acc if p['got'] != p['cents']]
    return dict(n=len(pots), n_unocc=len(un),
                correct_unocc=round(sum(1 for p in un if p['status'] == 'erkannt' and p['got'] == p['cents']) / len(un), 5) if un else None,
                accepted=len(acc), wrong=len(wrong), err_rate=round(len(wrong) / len(acc), 5) if acc else 0.0,
                abstain_unocc=round(sum(1 for p in un if p['status'] != 'erkannt') / len(un), 5) if un else None)


def confusion(rows, task):
    classes = L.RANK_CODES if task == 'rank' else L.SUIT_CODES
    cols = classes + ['n.e.', 'n.g.']
    M = np.zeros((len(classes), len(cols)), int)
    for r in rows:
        if r['kind'] != 'face':
            continue
        t = r['truth'][0] if task == 'rank' else r['truth'][1]
        i = classes.index(t)
        if not r.get('found'):
            M[i, -1] += 1
            continue
        p = r.get('pred_rank' if task == 'rank' else 'pred_suit')
        M[i, classes.index(p) if p else -2] += 1
    return dict(labels=classes, columns=cols, matrix=M.tolist(),
                note='Zeilen Sollwert, Spalten Ausgabe nach Schwelle; n.e. = nicht erkannt (Sicherheit zu gering/keine Glyphen), n.g. = Karte nicht gefunden')


def condition_bins(rows, pots):
    """Robustheit je Bedingung im Standard-Testsplit."""
    def keyfuncs():
        return {
            'Auflösung (DPR)': lambda c, s: 'DPR %.2f' % c['dpr'],
            'Skalierung': lambda c, s: 'unskaliert' if c['scale'] == 1.0 else ('verkleinert' if c['scale'] < 1 else 'vergrößert'),
            'JPEG': lambda c, s: 'PNG' if not c['jpeg'] else ('JPEG 70–82' if c['jpeg'] <= 82 else 'JPEG 83–95'),
            'Unschärfe': lambda c, s: 'keine' if c['blur'] == 0 else ('σ 0,2–0,45' if c['blur'] <= 0.45 else 'σ 0,45–0,7'),
            'Rauschen': lambda c, s: 'kein' if c['noise'] == 0 else ('σ 1–3' if c['noise'] <= 3 else 'σ 3–5'),
            'Kontrast': lambda c, s: 'niedriger (0,85–0,95)' if c['contrast'] < 0.95 else ('höher (1,05–1,15)' if c['contrast'] > 1.05 else 'normal'),
            'Verdeckung (Szene)': lambda c, s: 'mit Verdeckungselement' if c['occlusion'] else 'ohne',
            'Layout': lambda c, s: s['layout'],
            'Darstellung': lambda c, s: s['theme'],
            'Deck': lambda c, s: 'vierfarbig' if s['four_color'] else 'zweifarbig',
        }
    out = {}
    for name, fn in keyfuncs().items():
        groups = {}
        for r in rows:
            groups.setdefault(fn(r['cond'], r['scene']), []).append(r)
        out[name] = {k: summarize_rows(v) for k, v in sorted(groups.items())}
    return out


def summarize_rows(rows):
    m = card_metrics(rows)
    return dict(n_face_unocc=m['n_face_unocc'], full_ok_unocc=m['full_ok_unocc'], notfound_unocc=m['notfound_unocc'],
                rank_err_rate=m['rank_err_rate'], suit_err_rate=m['suit_err_rate'], cards_wrong=m['cards_wrong'],
                back_found=m['back_found'])


def robust_by_condition(ev):
    groups = {}
    for r in ev['rows']:
        groups.setdefault(r['cond']['condition'], []).append(r)
    pots = {}
    for p in ev['pots']:
        pots.setdefault(p['cond']['condition'], []).append(p)
    out = {}
    for k in sorted(groups):
        m = card_metrics(groups[k])
        pm = pot_metrics(pots.get(k, []))
        out[k] = dict(m, pot_correct_unocc=pm['correct_unocc'], pot_wrong=pm['wrong'])
    return out


# --------------------------------------------------------------------------------------------
# Reale Bildschirmfotos
# --------------------------------------------------------------------------------------------
def eval_real(bundle, method):
    if not os.path.exists(REAL):
        return dict(status='nicht geprüft', reason='real-v1.json fehlt')
    spec = json.load(open(REAL, encoding='utf-8'))
    out = dict(status='geprüft', source_dir=PT_DIR, images=[], totals=dict(expected_face=0, correct=0, wrong=0, not_recognized=0,
                                                                           backs_expected=0, backs_found=0, pot_correct=0, pot_wrong=0, pot_not=0))
    tot = out['totals']
    for im in spec['images']:
        p = os.path.join(PT_DIR, im['file'])
        if not os.path.exists(p):
            out['images'].append(dict(file=im['file'], status='nicht geprüft (Datei fehlt)'))
            out['status'] = 'teilweise geprüft'
            continue
        if sha_file(p) != im['sha256']:
            out['images'].append(dict(file=im['file'], status='nicht geprüft (Prüfsumme weicht ab)'))
            out['status'] = 'teilweise geprüft'
            continue
        res = R.recognize(p, bundle, method)
        exp = im['expect']
        detail = dict(file=im['file'], remark=im.get('remark'), positions=res['positions'], pot=res['pot'],
                      warnings=res['warnings'], timing_ms=res.get('timing_ms'), checks=[])
        for grp in [g for g in exp if g not in ('backs', 'pot')]:
            want = exp[grp]
            got = [v for v in res['positions'].get(grp, []) if v != 'verdeckt']
            for k, w in enumerate(want):
                tot['expected_face'] += 1
                g_ = got[k] if k < len(got) else None
                if g_ is None:
                    tot['not_recognized'] += 1
                    detail['checks'].append('%s[%d] %s: nicht erkannt' % (grp, k, w))
                elif g_ == w:
                    tot['correct'] += 1
                    detail['checks'].append('%s[%d] %s: richtig' % (grp, k, w))
                else:
                    tot['wrong'] += 1
                    detail['checks'].append('%s[%d] %s: FALSCH (%s)' % (grp, k, w, g_))
            extra = [v for v in got[len(want):] if v]
            if extra:
                tot['wrong'] += len(extra)
                detail['checks'].append('%s: zusätzliche akzeptierte Karten %s' % (grp, extra))
        for grp, n in exp.get('backs', {}).items():
            tot['backs_expected'] += n
            tot['backs_found'] += min(n, sum(1 for v in res['positions'].get(grp, []) if v == 'verdeckt'))
        for grp, vals in res['positions'].items():
            if grp not in exp and any(v not in (None, 'verdeckt') for v in vals):
                tot['wrong'] += sum(1 for v in vals if v not in (None, 'verdeckt'))
                detail['checks'].append('%s: akzeptierte Karten an unerwarteter Position %s' % (grp, vals))
        pr = res['pot']
        if pr['status'] == 'erkannt':
            if pr['text'] == exp['pot']:
                tot['pot_correct'] += 1
            else:
                tot['pot_wrong'] += 1
                detail['checks'].append('Pot FALSCH: %s statt %s' % (pr['text'], exp['pot']))
        else:
            tot['pot_not'] += 1
        out['images'].append(detail)
    return out


# --------------------------------------------------------------------------------------------
# Hauptablauf
# --------------------------------------------------------------------------------------------
PLAUS = {}


def build_bundle(models, thresholds, selected, meta):
    return dict(models=models, thresholds=thresholds, selected=selected, meta=meta, plaus=PLAUS)


def main(argv=None):
    ap = argparse.ArgumentParser(description='Modul B: Training, Kalibrierung und Auswertung')
    ap.add_argument('--manifest', default=MANIFEST)
    ap.add_argument('--images', default=IMG_DIR)
    ap.add_argument('--out', default=OUT_DIR)
    ap.add_argument('--dev', action='store_true', help='nur train/val (Entwicklung); schreibt nach --out/dev')
    ap.add_argument('--extra-manifest', default=None, help='0.3.0: zusätzliches Manifest (Split test2)')
    a = ap.parse_args(argv)
    t_start = time.time()
    man = json.load(open(a.manifest, encoding='utf-8'))
    by_split = {}
    for e in man['images']:
        by_split.setdefault(e['split'], []).append(e)
    if a.extra_manifest and not a.dev:
        for mf in a.extra_manifest.split(','):
            for e in json.load(open(mf, encoding='utf-8'))['images']:
                by_split.setdefault(e['split'], []).append(e)
    sha_stats = dict(ok=0, mismatch=0, missing=0)
    data = {}
    excluded = sorted(e['id'] for e in by_split.get('robust', []) if e['id'] in DEV_SEEN_ROBUST)
    for sp in (['train', 'val'] if a.dev else ['train', 'val', 'test', 'robust'] + [x for x in ('test2', 'test2b') if x in by_split]):
        t0 = time.time()
        ents = [e for e in by_split.get(sp, []) if e['id'] not in DEV_SEEN_ROBUST]
        data[sp] = analyze_split(ents, a.images, sha_stats)
        log('Analyse %-6s %4d Bilder in %.1f s' % (sp, len(data[sp]), time.time() - t0))
    Xtr, ytr, skip_tr = training_sets(data['train'])
    Xva, yva, skip_va = training_sets(data['val'])
    log('Trainingsbeispiele: Rang %d, Farbe %d, Pot-Glyphen %d (Pot-Zeilen verworfen: %d)' % (len(ytr['rank']), len(ytr['suit']), len(ytr['pot']), skip_tr))
    models, train_info, plaus = train_models(Xtr, ytr, Xva, yva)
    PLAUS.update(plaus)
    log('Training fertig; Formprüfung (Mindestkorrelation): %s' % plaus)

    # Schwellen auf val: zuerst alles akzeptieren, dann je Aufgabe/Verfahren die kleinste Schwelle mit Zielrisiko
    zero = {t: {m: 0.0 for m in R.METHODS} for t in R.TASKS}
    thresholds = {t: {} for t in R.TASKS}
    for method in R.METHODS:
        ev = eval_split(data['val'], build_bundle(models, zero, method, {}), method)
        for task in ('rank', 'suit'):
            lst = [x for x in ev['feats'][task] if x[4] <= UNOCC]
            thresholds[task][method] = choose_tau([x[0] for x in lst], [x[1] for x in lst])
        pl = [p for p in ev['pots'] if p['status'] == 'erkannt' and p['occ'] <= UNOCC]
        thresholds['pot'][method] = choose_tau([p['conf'] for p in pl], [p['got'] == p['cents'] for p in pl])
    bundle = build_bundle(models, thresholds, None, {})

    # Auswahl des Verfahrens auf val
    selection = {}
    for method in R.METHODS:
        ev = eval_split(data['val'], bundle, method, collect_conf=True)
        cm = card_metrics(ev['rows'])
        cal = {t: calibration([x for x in ev['feats'][t]], len(R.TASKS[t]))['ece'] for t in ('rank', 'suit')}
        risk = max(cm['rank_err_rate'], cm['suit_err_rate'])
        selection[method] = dict(full_ok_unocc=cm['full_ok_unocc'], max_err_rate=risk, ece_max=max(cal.values()),
                                 pot_correct_unocc=pot_metrics(ev['pots'])['correct_unocc'])
    ok = [m for m in R.METHODS if selection[m]['max_err_rate'] <= TARGET_RISK]
    pool = ok or R.METHODS
    selected = max(pool, key=lambda m: (round((selection[m]['full_ok_unocc'] or 0) + (selection[m]['pot_correct_unocc'] or 0), 6),
                                        -selection[m]['ece_max']))
    bundle['selected'] = selected
    log('Gewähltes Verfahren (val): %s  %s' % (selected, selection))

    report = dict(format='pai.vision.report/1', module_version=L.MODULE_VERSION,
                  created=datetime.datetime.now().astimezone().isoformat(timespec='seconds'),
                  mode='dev' if a.dev else 'abschluss',
                  dataset=dict(manifest=os.path.relpath(a.manifest, REPO), manifest_sha256=sha_file(a.manifest),
                               counts={k: len(v) for k, v in by_split.items()}, sha_check=sha_stats),
                  settings=dict(TARGET_RISK=TARGET_RISK, TAU_FLOOR=TAU_FLOOR, UNOCC=UNOCC, FULLOCC=FULLOCC, PLAUS_Q=PLAUS_Q, plausibility=plaus,
                                LOGREG_C=list(LOGREG_C), KNN_K=KNN_K, MAP=R.MAP, RANK_SPLIT=R.RANK_SPLIT),
                  training=dict(n=dict(rank=len(ytr['rank']), suit=len(ytr['suit']), pot=len(ytr['pot'])),
                                pot_lines_skipped=dict(train=skip_tr, val=skip_va), models=train_info),
                  thresholds=thresholds, selection=dict(on='val', selected=selected, per_method=selection,
                                                        rule='höchste Summe aus Quote vollständig richtig erkannter unverdeckter Karten und Quote richtig gelesener unverdeckter Pots, unter Einhaltung des Zielrisikos; bei Gleichstand kleinere ECE',
                                                        excluded_dev_seen=excluded))
    splits_eval = ['val'] if a.dev else ['test', 'robust'] + [x for x in ('test2', 'test2b') if x in data]
    results = {}
    for sp in splits_eval:
        results[sp] = {}
        for method in R.METHODS:
            ev = eval_split(data[sp], bundle, method, collect_conf=True)
            cm = card_metrics(ev['rows'])
            entry = dict(cards=cm, features=feature_metrics(ev['feats']), invented=ev['fp_invented'], back_misread=ev['back_misread'],
                         pot=pot_metrics(ev['pots']),
                         calibration={t: calibration(ev['feats'][t], len(R.TASKS[t])) for t in ('rank', 'suit') if ev['feats'][t]},
                         time_ms=dict(median=round(float(np.median(ev['times'])), 1), p95=round(float(np.percentile(ev['times'], 95)), 1),
                                      mean=round(float(np.mean(ev['times'])), 1)))
            if sp in ('test', 'val'):
                clean = [r for r in ev['rows'] if r['cond']['scale'] == 1.0 and r['cond']['blur'] == 0 and r['cond']['noise'] == 0
                         and not r['cond']['jpeg'] and not r['cond']['occlusion']]
                entry['clean'] = card_metrics(clean)
                if method == selected:
                    entry['conditions'] = condition_bins(ev['rows'], ev['pots'])
                    entry['confusion'] = dict(rank=confusion(ev['rows'], 'rank'), suit=confusion(ev['rows'], 'suit'))
                    entry['errors'] = [dict(id=r['id'], group=r['group'], truth=r['truth'], pred=(r.get('pred_rank'), r.get('pred_suit')), occ=r['occ'])
                                       for r in ev['rows'] if r.get('rank_wrong') or r.get('suit_wrong')][:50]
            if sp in ('robust', 'test2', 'test2b'):
                entry['by_condition'] = robust_by_condition(ev)
                entry['pot_unsicher'] = sum(1 for p in ev['pots'] if p['status'] == 'unsicher')
                entry['pot_by_condition'] = {}
                for c in sorted({p['cond'].get('condition') for p in ev['pots']}):
                    entry['pot_by_condition'][c] = pot_metrics([p for p in ev['pots'] if p['cond'].get('condition') == c])
                if method == selected:
                    entry['errors'] = [dict(id=r['id'], cond=r['cond']['condition'], group=r['group'], truth=r['truth'],
                                            pred=(r.get('pred_rank'), r.get('pred_suit')), occ=r['occ'])
                                       for r in ev['rows'] if r.get('rank_wrong') or r.get('suit_wrong')][:50]
            results[sp][method] = entry
            log('%-6s %-8s unverdeckt richtig %s  Fehlerrate R/F %s/%s  erfunden %d  Pot %s' % (
                sp, method, cm['full_ok_unocc'], cm['rank_err_rate'], cm['suit_err_rate'], ev['fp_invented'],
                entry['pot']['correct_unocc']))
    report['results'] = results

    model_path = os.path.join(a.out, 'tmp', 'model-v1.npz') if not a.dev else os.path.join(a.out, 'dev', 'model-dev.npz')
    bundle['meta'] = dict(manifest_sha256=report['dataset']['manifest_sha256'], created=report['created'], feature_version=R.FEATURE_VERSION)
    R.save_models(model_path, bundle)
    report['model'] = dict(path=os.path.relpath(model_path, REPO), sha256=sha_file(model_path), size_bytes=os.path.getsize(model_path))

    if not a.dev:
        # Ressourcen: größtes Testbild, vollständiger Erkennungsaufruf unter tracemalloc
        big = max(data['test'], key=lambda t: t[0]['size'][0] * t[0]['size'][1])[0]
        p = os.path.join(a.images, big['file'])
        tracemalloc.start()
        t0 = time.perf_counter()
        R.recognize(p, bundle, selected)
        dt = (time.perf_counter() - t0) * 1000
        cur, peak = tracemalloc.get_traced_memory()
        tracemalloc.stop()
        report['resources'] = dict(largest_test_image=dict(id=big['id'], size=big['size'], time_ms_traced=round(dt, 1),
                                                           peak_mb=round(peak / 2 ** 20, 1)),
                                   process_max_rss_mb=round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024.0, 1),
                                   cpu_s=round(time.process_time(), 1), wall_s=round(time.time() - t_start, 1),
                                   note='Zeiten je Bild = Analyse + Entscheidung, ohne Laden des Bildes von der Festplatte; Rechner mit 2 Kernen, nice 10, parallel laufende andere Arbeiten')
        report['real'] = eval_real(bundle, selected)
        report['criteria'] = check_criteria(report, selected)
    else:
        report['resources'] = dict(cpu_s=round(time.process_time(), 1), wall_s=round(time.time() - t_start, 1))
    out_dir = a.out if not a.dev else os.path.join(a.out, 'dev')
    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(out_dir, 'report.json'), 'w', encoding='utf-8') as fh:
        json.dump(report, fh, ensure_ascii=False, indent=1, default=lambda o: o.tolist() if hasattr(o, 'tolist') else str(o))
    with open(os.path.join(out_dir, 'REPORT.md'), 'w', encoding='utf-8') as fh:
        fh.write(render_md(report))
    log('Bericht: %s (CPU %.1f s)' % (os.path.join(out_dir, 'report.json'), time.process_time()))
    if not a.dev:
        failed = [c for c in report['criteria'] if c['passed'] is False]
        log('Kriterien: %d bestanden, %d nicht bestanden, %d nicht geprüft' % (
            sum(1 for c in report['criteria'] if c['passed']), len(failed), sum(1 for c in report['criteria'] if c['passed'] is None)))
    return 0


def check_criteria(rep, sel):
    T = rep['results']['test'][sel]
    Rb = rep['results']['robust'][sel]
    real = rep['real']
    vals = {
        'K1': T['clean']['full_ok_unocc'],
        'K2': T['cards']['full_ok_unocc'],
        'K3': max(T['cards']['rank_err_rate'], T['cards']['suit_err_rate']),
        'K4': T['invented'] + T['back_misread'] + Rb['invented'] + Rb['back_misread'],
        'K5': T['cards']['accepted_full_occ'] + Rb['cards']['accepted_full_occ'],
        'K6': max(T['calibration']['rank']['ece'], T['calibration']['suit']['ece']),
        'K7': max(max(v['rank_err_rate'], v['suit_err_rate']) for v in Rb['by_condition'].values()),
        'K8': T['pot']['correct_unocc'],
        'K9': (T['pot']['wrong'] + Rb['pot']['wrong']) / float(max(1, T['pot']['accepted'] + Rb['pot']['accepted'])),
        'K10': T['time_ms']['median'],
        'K11': T['time_ms']['p95'],
        'K12': rep['resources']['largest_test_image']['peak_mb'],
        'K13': (real['totals']['wrong'] + real['totals']['pot_wrong']) if real.get('totals') and real['status'] != 'nicht geprüft' else None,
        'K14': rep['dataset']['sha_check']['mismatch'] + rep['dataset']['sha_check']['missing'],
    }
    T2 = rep['results'].get('test2', {}).get(sel)
    if T2:
        pb = T2['pot_by_condition']
        fonts = [pb[c] for c in ('schrift_dejavu', 'schrift_carlito', 'schrift_dmsans') if c in pb]
        vals.update({
            'K15': T2['pot']['wrong'] / float(max(1, T2['pot']['accepted'])),
            'K16': sum(x['wrong'] for x in fonts),
            'K17': T2['invented'] + T2['back_misread'],
            'K18': max(T2['cards']['rank_err_rate'], T2['cards']['suit_err_rate']),
        })
    T3 = rep['results'].get('test2b', {}).get(sel)
    if T3:
        pb = T3['pot_by_condition']
        vals.update({
            'K19': T3['pot']['wrong'] / float(max(1, T3['pot']['accepted'])),
            'K20': pb['skalierung_neu']['wrong'] if 'skalierung_neu' in pb else None,
            'K21': pb['standard_neu']['correct_unocc'] if 'standard_neu' in pb else None,
        })
    out = []
    for cid, text, op, thr in CRITERIA:
        v = vals.get(cid)
        if v is None:
            passed = None
        else:
            passed = bool(v >= thr) if op == '>=' else bool(v <= thr)
        out.append(dict(id=cid, text=text, op=op, threshold=thr, value=(round(v, 5) if isinstance(v, float) else v), passed=passed))
    return out


def pct(v, d=2):
    return '–' if v is None else ('%.*f %%' % (d, 100 * v)).replace('.', ',')


def num(v, d=4):
    return '–' if v is None else ('%.*f' % (d, v)).replace('.', ',')


def render_md(rep):
    sel = rep['selection']['selected']
    L_ = []
    w = L_.append
    w('# Modul B – Computer Vision Research: Auswertungsbericht\n')
    w('Automatisch erzeugt von `vision/evaluate.py` (%s), Modulversion %s, Modus **%s**.\n' % (rep['created'], rep['module_version'], rep['mode']))
    w('Datensatz: `%s` (SHA-256 `%s…`), Bilder: %s. Prüfsummen: %d in Ordnung, %d abweichend, %d fehlend.\n' % (
        rep['dataset']['manifest'], rep['dataset']['manifest_sha256'][:16], ', '.join('%s %d' % kv for kv in rep['dataset']['counts'].items()),
        rep['dataset']['sha_check']['ok'], rep['dataset']['sha_check']['mismatch'], rep['dataset']['sha_check']['missing']))
    w('Nur synthetische Bilder der eigenen PokerTrainer-Oberfläche und reale Bildschirmfotos des eigenen Trainers; keine Live-Erfassung.\n')
    if rep.get('criteria'):
        w('## Abnahmekriterien (vor dem Abschlusslauf festgelegt)\n')
        w('| ID | Kriterium | Grenze | Ergebnis | Status |')
        w('|---|---|---|---|---|')
        for c in rep['criteria']:
            v = c['value']
            vs = '–' if v is None else (num(v, 4) if isinstance(v, float) else str(v))
            st = 'nicht geprüft' if c['passed'] is None else ('bestanden' if c['passed'] else '**nicht bestanden**')
            w('| %s | %s | %s %s | %s | %s |' % (c['id'], c['text'], c['op'].replace('>=', '≥').replace('<=', '≤'), str(c['threshold']).replace('.', ','), vs, st))
        w('')
    w('## Verfahrensvergleich\n')
    w('Auswahl auf den Validierungsdaten: **%s** (%s).\n' % (sel, rep['selection']['rule']))
    w('| Verfahren | val: richtig (unverdeckt) | val: max. Fehlerrate | val: max. ECE | Schwellen Rang/Farbe/Pot |')
    w('|---|---|---|---|---|')
    for m, s in rep['selection']['per_method'].items():
        th = rep['thresholds']
        w('| %s | %s | %s | %s | %s / %s / %s |' % (m, pct(s['full_ok_unocc']), pct(s['max_err_rate'], 3), num(s['ece_max']),
                                                  num(th['rank'][m], 4), num(th['suit'][m], 4), num(th['pot'][m], 4)))
    w('')
    for sp, title in (('test', 'Standard-Testsplit'), ('robust', 'Robustheitssplit (im Training nicht vorkommende Bedingungen)'), ('val', 'Validierung (Entwicklung)')):
        if sp not in rep['results']:
            continue
        w('## %s\n' % title)
        w('| Verfahren | offene Karten unverdeckt | vollständig richtig | nicht gefunden | Fehlerrate Rang | Fehlerrate Farbe | falsche Karten | erfunden | Rückseiten gefunden | Pot richtig | Pot falsch | Zeit Median/95 % |')
        w('|---|---|---|---|---|---|---|---|---|---|---|---|')
        for m, e in rep['results'][sp].items():
            c = e['cards']
            w('| %s%s | %d | %s | %s | %s | %s | %d | %d | %s | %s | %d | %s / %s ms |' % (
                m, ' (gewählt)' if m == sel else '', c['n_face_unocc'], pct(c['full_ok_unocc']), pct(c['notfound_unocc']),
                pct(c['rank_err_rate'], 3), pct(c['suit_err_rate'], 3), c['cards_wrong'], e['invented'] + e['back_misread'],
                pct(c['back_found']), pct(e['pot']['correct_unocc']), e['pot']['wrong'], num(e['time_ms']['median'], 0), num(e['time_ms']['p95'], 0)))
        w('')
        e = rep['results'][sp][sel]
        c = e['cards']
        w('Gewähltes Verfahren: teilweise verdeckte offene Karten %d (vollständig richtig %s, davon falsch gelesen %d), vollständig verdeckte %d (akzeptierte Angaben: %d).\n' % (
            c['n_face_partial'], pct(c['full_ok_partial']), c['wrong_any_partial'], c['n_face_full'], c['accepted_full_occ']))
        if e.get('clean'):
            w('Saubere Bilder (ohne Skalierung, Unschärfe, Rauschen, JPEG, Verdeckungselement): %d unverdeckte offene Karten, vollständig richtig %s.\n' % (
                e['clean']['n_face_unocc'], pct(e['clean']['full_ok_unocc'])))
        if e.get('calibration'):
            w('Kalibrierung (gewähltes Verfahren, alle gefundenen offenen Karten, vor der Schwelle):\n')
            w('| Merkmal | n | ECE | Brier (mehrklassig) | Brier (Top-Label) |')
            w('|---|---|---|---|---|')
            for t, cal in e['calibration'].items():
                w('| %s | %d | %s | %s | %s |' % ('Rang' if t == 'rank' else 'Farbe', cal['n'], num(cal['ece']), num(cal['brier']), num(cal['brier_top'])))
            w('')
            for t, cal in e['calibration'].items():
                w('Reliability-Bins %s: ' % ('Rang' if t == 'rank' else 'Farbe') + '; '.join(
                    '%s: n=%d, Sicherheit %s, Trefferquote %s' % (b['bin'], b['n'], num(b['mean_conf'], 3), num(b['accuracy'], 3)) for b in cal['bins'] if b['n']) + '\n')
        if e.get('by_condition'):
            w('| Bedingung | offene Karten unverdeckt | vollständig richtig | nicht gefunden | Fehlerrate Rang | Fehlerrate Farbe | Rückseiten gefunden | Pot richtig | Pot falsch |')
            w('|---|---|---|---|---|---|---|---|---|')
            for k, v in e['by_condition'].items():
                w('| %s | %d | %s | %s | %s | %s | %s | %s | %d |' % (k, v['n_face_unocc'], pct(v['full_ok_unocc']), pct(v['notfound_unocc']),
                                                                 pct(v['rank_err_rate'], 3), pct(v['suit_err_rate'], 3), pct(v['back_found']),
                                                                 pct(v['pot_correct_unocc']), v['pot_wrong']))
            w('')
        if e.get('conditions'):
            w('### Robustheit je Bedingung im Standard-Testsplit (gewähltes Verfahren)\n')
            w('| Merkmal | Ausprägung | offene Karten unverdeckt | vollständig richtig | nicht gefunden | Fehlerrate Rang | Fehlerrate Farbe |')
            w('|---|---|---|---|---|---|---|')
            for name, groups in e['conditions'].items():
                for k, v in groups.items():
                    w('| %s | %s | %d | %s | %s | %s | %s |' % (name, k, v['n_face_unocc'], pct(v['full_ok_unocc']), pct(v['notfound_unocc']),
                                                           pct(v['rank_err_rate'], 3), pct(v['suit_err_rate'], 3)))
            w('')
        if e.get('confusion'):
            for t in ('rank', 'suit'):
                cf = e['confusion'][t]
                w('### Konfusionsmatrix %s (Standard-Testsplit, gewähltes Verfahren)\n' % ('Rang' if t == 'rank' else 'Farbe'))
                w('| Soll \\ Ausgabe | ' + ' | '.join(cf['columns']) + ' |')
                w('|' + '---|' * (len(cf['columns']) + 1))
                for lab, row in zip(cf['labels'], cf['matrix']):
                    w('| **%s** | ' % lab + ' | '.join(str(v) if v else '·' for v in row) + ' |')
                w('\n' + cf['note'] + '\n')
        if e.get('errors'):
            w('Falsch akzeptierte Karten (max. 50): ' + '; '.join('%s %s %s→%s%s (verdeckt %s)' % (
                x['id'], x['group'], x['truth'], x['pred'][0] or '?', x['pred'][1] or '?', num(x['occ'], 2)) for x in e['errors']) + '\n')
    if rep.get('real'):
        r = rep['real']
        w('## Reale Bildschirmfotos des eigenen Trainers\n')
        w('Status: %s. ' % r['status'])
        if r.get('totals'):
            t = r['totals']
            w('Erwartete offene Karten %d: richtig %d, nicht erkannt %d, **falsch %d**. Rückseiten %d von %d gefunden. Pot: richtig %d, nicht erkannt %d, falsch %d.\n' % (
                t['expected_face'], t['correct'], t['not_recognized'], t['wrong'], t['backs_found'], t['backs_expected'], t['pot_correct'], t['pot_not'], t['pot_wrong']))
            for im in r['images']:
                if 'checks' in im:
                    pot = im['pot']
                    w('- `%s` (%s): %s; Pot %s' % (im['file'].split('/')[-1], im.get('remark', ''), ', '.join(im['checks']) or 'keine offenen Karten erwartet',
                                                   pot.get('text') if pot['status'] == 'erkannt' else 'nicht erkannt (%s)' % pot.get('reason', '')))
                else:
                    w('- `%s`: %s' % (im['file'], im['status']))
            w('')
    if rep.get('resources'):
        res = rep['resources']
        w('## Ressourcen\n')
        if res.get('largest_test_image'):
            b = res['largest_test_image']
            w('Größtes Testbild %s (%d×%d): %s ms, Spitzenspeicher (tracemalloc) %s MB. Gesamter Auswertungsprozess: max. RSS %s MB, CPU %s s, Wandzeit %s s. %s\n' % (
                b['id'], b['size'][0], b['size'][1], num(b['time_ms_traced'], 0), num(b['peak_mb'], 1), num(res['process_max_rss_mb'], 0),
                num(res['cpu_s'], 0), num(res['wall_s'], 0), res['note']))
        else:
            w('CPU %s s, Wandzeit %s s.\n' % (num(res['cpu_s'], 0), num(res['wall_s'], 0)))
    if rep.get('model'):
        w('Modell: `%s` (%d Bytes, SHA-256 `%s…`), Trainingsbeispiele: Rang %d, Farbe %d, Pot-Glyphen %d.\n' % (
            rep['model']['path'], rep['model']['size_bytes'], rep['model']['sha256'][:16], rep['training']['n']['rank'],
            rep['training']['n']['suit'], rep['training']['n']['pot']))
    return '\n'.join(L_) + '\n'


if __name__ == '__main__':
    sys.exit(main())
