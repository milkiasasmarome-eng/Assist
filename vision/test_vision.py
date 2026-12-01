"""Tests für Modul B (Computer Vision Research, offline). Aufruf: python3 -m pytest vision/test_vision.py -q

Tests, die ein trainiertes Modell brauchen, werden übersprungen (nicht als bestanden gewertet), wenn
tests/results/vision/tmp/model-v2.npz (0.4.0) fehlt; vorher `python3 vision/generate.py && python3 vision/evaluate.py`.
"""
import hashlib
import json
import os
import random
import sys

import numpy as np
import pytest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import generate as G  # noqa: E402
import pt_layout as L  # noqa: E402
import recognize as R  # noqa: E402

MANIFEST = G.DEFAULT_MANIFEST
MODEL = R.DEFAULT_MODEL


def clean_cond(dpr=1.25):
    return dict(dpr=dpr, scale=1.0, blur=0.0, contrast=1.0, brightness=0.0, noise=0.0, jpeg=None,
                occlusion=[], anim=None, condition='test')


def scene(tag, **want):
    for k in range(2000):
        sc = G.sample_scene(random.Random('pytest|%s|%d' % (tag, k)))
        if all(sc[a] == b for a, b in want.items()):
            return sc
    raise AssertionError('keine passende Szene')


def to_px(truth, cond):
    s = cond['dpr']
    ox, oy = truth['offset']
    return [(g, k, c, [x0 * s + ox, y0 * s + oy, x1 * s + ox, y1 * s + oy]) for g, k, c, (x0, y0, x1, y1) in truth['cards']]


@pytest.fixture(scope='module')
def bundle():
    if not os.path.exists(MODEL):
        pytest.skip('Modell fehlt (%s) – Test nicht ausgeführt, gilt als nicht geprüft' % MODEL)
    return R.load_models(MODEL)


# ---------------------------------------------------------------- Generator und Manifest
def test_generator_reproduzierbar():
    a = G.make_entry('test', 33, 7, 'standard')
    b = G.make_entry('test', 33, 7, 'standard')
    assert a[0] == b[0]
    assert a[1]['sha256'] == b[1]['sha256'] and a[1]['truth'] == b[1]['truth']
    c = G.make_entry('test', 33, 8, 'standard')
    assert c[1]['sha256'] != a[1]['sha256']


def test_robust_bedingungen_reproduzierbar():
    for i, cond in enumerate(G.ROBUST_CONDITIONS[:3]):
        a = G.make_entry('robust', 44, i * 30 + 5, 'robust', cond)
        b = G.make_entry('robust', 44, i * 30 + 5, 'robust', cond)
        assert a[1]['sha256'] == b[1]['sha256'] and a[1]['cond']['condition'] == cond


def test_manifest_aufbau_und_trennung():
    if not os.path.exists(MANIFEST):
        pytest.skip('Manifest fehlt – zuerst vision/generate.py ausführen')
    man = json.load(open(MANIFEST, encoding='utf-8'))
    assert man['format'] == L.DATASET_FORMAT
    ids = [e['id'] for e in man['images']]
    assert len(ids) == len(set(ids)) == man['count']
    seeds = {k: v['seed'] for k, v in man['splits'].items()}
    assert len(set(seeds.values())) == len(seeds), 'Splits brauchen verschiedene Seeds'
    by = {}
    for e in man['images']:
        by.setdefault(e['split'], set()).add(e['sha256'])
    sp = list(by)
    for i in range(len(sp)):
        for j in range(i + 1, len(sp)):
            assert not (by[sp[i]] & by[sp[j]]), 'identische Bilder in %s und %s' % (sp[i], sp[j])
    conds = {e['cond']['condition'] for e in man['images'] if e['split'] == 'robust'}
    assert conds == set(G.ROBUST_CONDITIONS)
    # Robustheitsbedingungen liegen außerhalb des Trainingsbereichs
    tr = [e['cond'] for e in man['images'] if e['split'] == 'train']
    assert max(c['blur'] for c in tr) < 1.0 and max(c['noise'] for c in tr) < 9 and min(c['jpeg'] or 100 for c in tr) >= 70
    assert all(c['anim'] is None for c in tr)


def test_manifest_pruefsummen():
    if not os.path.exists(MANIFEST):
        pytest.skip('Manifest fehlt')
    man = json.load(open(MANIFEST, encoding='utf-8'))
    root = G.DEFAULT_OUT
    checked = 0
    for e in man['images'][::25]:
        p = os.path.join(root, e['file'])
        if not os.path.exists(p):
            continue
        with open(p, 'rb') as fh:
            assert hashlib.sha256(fh.read()).hexdigest() == e['sha256'], e['id']
        checked += 1
    if not checked:
        pytest.skip('Bilder nicht vorhanden – Prüfsummen nicht geprüft')


def test_manifest_neu_erzeugt_identisch():
    if not os.path.exists(MANIFEST):
        pytest.skip('Manifest fehlt')
    ok, bad = G.verify(MANIFEST, 1)
    assert bad == 0 and ok >= 4


def test_betragsformat():
    for v, t in [(150, '1,50'), (123450, '1.234,50'), (5, '0,05'), (100000000, '1.000.000,00')]:
        assert L.fmt_cents(v) == t
        assert L.parse_cents(t) == v
    for bad in ('1,5', '1234,50', '12.34,50', 'Pot1,50', ''):
        assert L.parse_cents(bad) is None


# ---------------------------------------------------------------- Tisch- und Kartenfindung (ohne Modell)
def test_stadion_anpassung_bei_verdeckten_enden():
    # Stadion 400×200; die runden Enden sind bis auf einen schmalen Streifen in der Mitte verdeckt
    ys, xs = np.mgrid[0:240, 0:480].astype(float) + 0.5
    sd = G.stadium_sd(xs, ys, (40, 20, 440, 220))
    vis = (sd <= 0) & ~((xs < 140) & (np.abs(ys - 120) > 12))
    yy, xx = np.nonzero(vis)
    x0, x1, y0, y1 = R._fit_stadium(xx + 0.5, yy + 0.5, 1, horizontal=True)
    assert abs(x0 - 40) <= 2 and abs(x1 - 440) <= 2 and abs(y0 - 20) <= 1 and abs(y1 - 220) <= 1


def test_kein_tisch_im_bild():
    a = np.full((300, 400, 3), 230, np.uint8)
    an = R.analyze(a)
    assert an['table'] is None and not an['regions']


def test_karten_und_rueckseiten_gefunden():
    sc = scene('find', layout='desktop', street='flop', theme='light')
    cond = clean_cond()
    img, truth = G.render_scene(sc, cond)
    an = R.analyze(np.asarray(img))
    assert an['table'] is not None and an['table']['layout'] == 'desktop'
    for g, k, c, box in to_px(truth, cond):
        best = max(an['regions'], key=lambda r: R.iou(box, r['box'])) if an['regions'] else None
        assert best is not None and R.iou(box, best['box']) > 0.7, (g, k)
        assert best['kind'] == ('back' if c == -1 else 'face')
        assert best['group'] == g


# ---------------------------------------------------------------- Erkennung (Modell nötig)
def test_erkennung_saubere_bilder(bundle):
    total = ok = wrong = 0
    for k, (layout, theme, four) in enumerate([('desktop', 'light', False), ('desktop', 'dark', True), ('mobile', 'light', True),
                                               ('mobile', 'dark', False), ('desktop', 'light', True), ('mobile', 'light', False)]):
        sc = scene('clean%d' % k, layout=layout, theme=theme, four_color=four, street='river')
        sc['bets'] = {}   # Einsatz-Plaketten können eigene Karten überdecken (siehe Grenzen)
        sc['lastact'] = {}
        cond = clean_cond(1.0 + 0.25 * (k % 3))
        img, truth = G.render_scene(sc, cond)
        res = R.recognize(np.asarray(img), bundle)
        cards = [c for c in res['cards'] if c['kind'] == 'face']
        for g, slot, c, box in to_px(truth, cond):
            if c == -1:
                continue
            total += 1
            hit = [x for x in cards if R.iou(box, x['box']) > 0.5]
            want = L.RANK_CODES[c >> 2] + L.SUIT_CODES[c & 3]
            if hit and hit[0]['status'] == 'erkannt':
                if hit[0]['rank'] + hit[0]['suit'] == want:
                    ok += 1
                else:
                    wrong += 1
    assert wrong == 0
    assert ok / float(total) >= 0.95, '%d/%d' % (ok, total)


def test_vollstaendig_verdeckte_karte_nicht_erkannt(bundle):
    sc = scene('occ', layout='desktop', street='preflop', theme='dark')
    sc['bets'] = {}
    cond = clean_cond()
    cond['occlusion'] = [dict(type='panel', pick=0, fraction=1.2, side='left', extra=[4, 4, 4], tip=[0.5, 0.5])]
    img, truth = G.render_scene(sc, cond)
    hero0 = [b for g, k, c, b in to_px(truth, cond) if g == 'hero' and k == 0][0]
    res = R.recognize(np.asarray(img), bundle)
    for c in res['cards']:
        if c.get('box') and R.iou(hero0, c['box']) > 0.1:
            assert not c.get('rank') and not c.get('suit'), 'verdeckte Karte darf keinen Wert erhalten'
    hero = [c for c in res['cards'] if c['group'] == 'hero']
    assert any(c['status'] == 'nicht erkannt' for c in hero) or any('hero' in w for w in res['warnings'])
    assert res['positions'].get('hero', [None])[0] is None


def test_rueckseiten_ohne_wert(bundle):
    sc = scene('backs', layout='mobile', street='turn')
    cond = clean_cond()
    img, truth = G.render_scene(sc, cond)
    res = R.recognize(np.asarray(img), bundle)
    backs = [c for c in res['cards'] if c['kind'] == 'back']
    assert backs and all(c['status'] == 'verdeckt' and c['rank'] is None and c['suit'] is None for c in backs)


def test_ergebnisformat_und_kennzeichnung(bundle):
    sc = scene('fmt', layout='desktop', street='flop')
    img, _ = G.render_scene(sc, clean_cond())
    res = R.recognize(np.asarray(img), bundle)
    assert res['format'] == L.RESULT_FORMAT and res['method'] == 'model'
    assert res['classifier'] in R.METHODS and set(res['thresholds']) == set(R.TASKS)
    for c in res['cards']:
        if c['kind'] == 'face' and c['status'] != 'nicht erkannt' or c.get('rank_conf') is not None:
            assert 0.0 <= c.get('rank_conf', 0.0) <= 1.0 and 0.0 <= c.get('suit_conf', 0.0) <= 1.0
    json.dumps(res, ensure_ascii=False)


def test_pot_gelesen_oder_nicht_erkannt(bundle):
    wrong = ok = 0
    for k in range(4):
        sc = scene('pot%d' % k, street='flop')
        img, truth = G.render_scene(sc, clean_cond())
        res = R.recognize(np.asarray(img), bundle)
        if res['pot']['status'] == 'erkannt':
            if res['pot']['cents'] == sc['pot']:
                ok += 1
            else:
                wrong += 1
    assert wrong == 0 and ok >= 2


# ---------------------------------------------------------------- 0.4.0: Pot-Segmentierung, fremde Schriften, Datensätze
def _render_entry(split, idx, profile, cond=None):
    """Bild und Sollwerte eines Generator-Eintrags (ohne Datei)."""
    import io
    from PIL import Image
    data, entry, _ = G.make_entry(split, 4242, idx, profile, cond)
    return np.asarray(Image.open(io.BytesIO(data)).convert('RGB')), entry


def _pot_line(an, box):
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


def test_pot_segmentierung_zaehlt_glyphen_ohne_modell():
    """Wortweise Segmentierung (0.4.0): bei kleinen, unscharfen Darstellungen stimmt die Glyphenzahl der Pot-Zeile."""
    ok = n = 0
    for i in range(24):
        a, e = _render_entry('pytest-seg', i, 'standard')
        pt = e['truth']['pot']
        if pt['occluded'] > 0.02:
            continue
        an = R.analyze(a)
        ln = _pot_line(an, pt['box'])
        n += 1
        ok += ln is not None and len(ln['glyphs']) == len('Pot' + pt['text'])
    assert n >= 15 and ok / float(n) >= 0.9, '%d/%d' % (ok, n)


def test_satzzeichen_an_ziffer_wird_abgetrennt():
    """Ein mit der Ziffer verschmolzenes Komma (Spalten ohne Tinte im oberen Band, Tinte an der Grundlinie) wird abgetrennt;
    eine einzelne Ziffer normaler Breite (z. B. 1 mit Fuß) nicht."""
    LH, TOP, BOT = 30, 10, 40
    ink = np.zeros((60, 60), np.float32)
    ink[TOP:BOT, 4:27] = 1.0                 # „Ziffer“: volle Höhe, Breite 0,77·LH
    ink[BOT - 6:BOT + 6, 29:37] = 1.0        # „Komma“: unten, Breite ≈ 0,27·LH
    ink[BOT - 2:BOT, 27:29] = 1.0            # Brücke durch Unschärfe
    lab, _ = R.ndi.label(ink > 0.5)
    c = dict(ids=[1], y0=TOP, y1=BOT + 6, x0=4, x1=37)
    nd = lambda w: max(1, int(round((w + (R.POT_PITCH - R.POT_DIGIT_W) * LH) / (R.POT_PITCH * LH))))  # noqa: E731
    pieces = R._split_punct_tails(c, lab, ink, LH, TOP, BOT, nd)
    assert [k for _, _, k in pieces] == ['d', 'p'] and 25 <= pieces[0][1] <= 29
    ink2 = np.zeros((60, 60), np.float32)
    ink2[TOP:BOT, 12:18] = 1.0               # Stamm
    ink2[BOT - 4:BOT, 4:26] = 1.0            # breiter Fuß (Breite 0,73·LH)
    lab2, _ = R.ndi.label(ink2 > 0.5)
    c2 = dict(ids=[1], y0=TOP, y1=BOT, x0=4, x1=26)
    assert [k for _, _, k in R._split_punct_tails(c2, lab2, ink2, LH, TOP, BOT, nd)] == ['d']


def test_fremde_entwicklungsschrift_pot_nie_falsch(bundle):
    """Darstellung mit fremden Systemschriften (nur Entwicklungsschriften DejaVu/Carlito/DM Sans): Pot nie falsch akzeptiert."""
    wrong = n = 0
    for i, fam in enumerate(['dejavu', 'carlito', 'dmsans'] * 3):
        a, e = _render_entry('pytest-font', i, 'v4', 'sys_' + fam)
        res = R.recognize(a, bundle)
        n += 1
        if res['pot']['status'] == 'erkannt' and res['pot']['cents'] != e['truth']['pot']['cents']:
            wrong += 1
    assert n == 9 and wrong == 0


def test_manifest_test4_getrennt_und_reproduzierbar():
    """Abschlussdaten 0.4.0: eigene Seeds, Prüfschriften nur in test4v, keine Bildüberschneidung mit älteren Splits."""
    p4 = os.path.join(R.REPO, 'vision', 'dataset', 'manifest-test4.json')
    if not os.path.exists(p4):
        pytest.skip('manifest-test4.json fehlt – Abschlussdaten nicht erzeugt')
    man = json.load(open(p4, encoding='utf-8'))
    assert {e['split'] for e in man['images']} == {'test4s', 'test4v'}
    seeds = [v['seed'] for v in G.SPLITS.values()]
    assert len(seeds) == len(set(seeds))
    old = set()
    for f in ('manifest-v1.json', 'manifest-test2.json', 'manifest-test2b.json', 'manifest-dev4.json'):
        pf = os.path.join(R.REPO, 'vision', 'dataset', f)
        if os.path.exists(pf):
            m = json.load(open(pf, encoding='utf-8'))
            old |= {e['sha256_pixels'] for e in m['images']}
            if f == 'manifest-dev4.json':
                fams = {e['cond'].get('font_family') for e in m['images']} - {None}
                assert fams <= set(G.DEV_FAMILIES)
    assert not old & {e['sha256_pixels'] for e in man['images']}
    fams4 = {e['cond'].get('font_family') for e in man['images'] if e['split'] == 'test4v'} - {None}
    assert fams4 <= set(G.TEST_FAMILIES) and not fams4 & set(G.DEV_FAMILIES)
    assert all(e['cond']['condition'] == 'standard' for e in man['images'] if e['split'] == 'test4s')
    ok, bad = G.verify(p4, 1)
    assert bad == 0 and ok == 2
