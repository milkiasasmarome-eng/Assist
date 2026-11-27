#!/usr/bin/env python3
"""Modul B – Erkenner für Bilder der eigenen PokerTrainer-Tischansicht (offline).

Ablauf: Filz finden -> Tischrechteck (bekannte CSS-Geometrie) -> Kartenflächen per Farbsegmentierung
-> Rang- und Farb-Glyphen normieren -> Klassifikation (Template-Matching, logistische Regression oder kNN)
-> Sicherheit je Merkmal (temperaturskalierte Softmax) -> „nicht erkannt“ unter der Schwelle -> Positionen/Slots
-> Pot-Zeile lesen (Ziffernglyphen, Formatprüfung).

Arbeitet ausschließlich mit Bilddateien (eigener Generator oder vom Nutzer berechtigt aufgezeichnete Bilder des
eigenen Trainers). Keine Bildschirmaufnahme, keine Schnittstelle zum Coach oder zur Strategie-Engine.

Aufruf:
  python3 vision/recognize.py BILD.png [--model PFAD] [--method logreg|template|knn] [--json]
Das Modell entsteht mit `python3 vision/evaluate.py` (Training auf dem Trainingssplit).
"""
import argparse
import json
import os
import sys
import time

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pt_layout as L  # noqa: E402

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_MODEL = os.path.join(REPO, 'tests', 'results', 'vision', 'tmp', 'model-v1.npz')
FEATURE_VERSION = 1
MAP = 20                     # Kantenlänge der normierten Glyphenkarte
RANK_SPLIT = 0.42            # Trennzeile Rang/Farbsymbol relativ zur Kartenhöhe
TASKS = {'rank': L.RANK_CODES, 'suit': L.SUIT_CODES, 'pot': L.POT_GLYPHS}
METHODS = ['template', 'logreg', 'knn']
STRUCT8 = np.ones((3, 3), bool)

# Bereichsgrenzen für die Zuordnung zu Positionen (relativ zum Tischrechteck), aus pt_layout abgeleitet
ZONES = {'desktop': dict(board_du=0.25, board_v=(0.36, 0.60), hero_du=0.10, hero_v=0.60, s3_v=0.36, pitch=56 / 50.0, exp_pot_v=0.40),
         'mobile': dict(board_du=0.26, board_v=(0.36, 0.60), hero_du=0.10, hero_v=0.60, s3_v=0.36, pitch=38 / 35.0, exp_pot_v=0.43)}


def load_image(src):
    if isinstance(src, np.ndarray):
        return src
    img = Image.open(src)
    img.load()
    return np.asarray(img.convert('RGB'), np.uint8)


def lum(a):
    a = a.astype(np.float32)
    return 0.299 * a[..., 0] + 0.587 * a[..., 1] + 0.114 * a[..., 2]


# --------------------------------------------------------------------------------------------
# Tisch und Kartenflächen
# --------------------------------------------------------------------------------------------
def find_table(a):
    h, w = a.shape[:2]
    k = max(1, int(round(max(w, h) / 500.0)))
    hh, ww = h // k, w // k
    if hh < 10 or ww < 10:
        return None
    sm = a[:hh * k, :ww * k].astype(np.float32).reshape(hh, k, ww, k, 3).mean(axis=(1, 3))
    r, g, b = sm[..., 0], sm[..., 1], sm[..., 2]
    # Filzfarbton (blaugrün): (G-B) ≈ 0,2·(G-R); invariant gegen Kontrast/Helligkeit. Grüne Gewinner-Umrandung
    # (#1d7f47) und grüne Kreuz-Symbole (vierfarbiges Deck) liegen bei ≈ 0,6 und werden ausgeschlossen.
    gr = g - r
    mask = (gr > 15) & (g - b < 0.4 * gr) & (g - b > -0.15 * gr)
    mask = ndi.binary_opening(mask, structure=STRUCT8, iterations=1)
    lab, n = ndi.label(mask)
    if n == 0:
        return None
    sizes = ndi.sum(mask, lab, np.arange(1, n + 1))
    i = int(np.argmax(sizes)) + 1
    if sizes[i - 1] < 0.02 * mask.size:
        return None
    objs = ndi.find_objects(lab)
    sl = objs[i - 1]
    ey, ex = 0.05 * (sl[0].stop - sl[0].start), 0.05 * (sl[1].stop - sl[1].start)
    keep = [i]
    for j, o in enumerate(objs):   # durch Namensschilder/Karten abgetrennte Filzstücke wieder hinzunehmen
        if j + 1 == i or o is None or sizes[j] < 0.003 * sizes[i - 1]:
            continue
        if o[0].start < sl[0].stop + ey and o[0].stop > sl[0].start - ey and o[1].start < sl[1].stop + ex and o[1].stop > sl[1].start - ex:
            keep.append(j + 1)
    comp = np.isin(lab, keep)
    ys, xs = np.nonzero(comp)
    X, Y = (xs + 0.5) * k, (ys + 0.5) * k
    # Layout aus den sichtbaren Ausdehnungen: Desktop-Filz 1,45–1,66 breit wie hoch, Smartphone 0,75–1,05
    # (dort verdecken Namensschilder oben/unten Teile, das Verhältnis wird eher größer)
    layout = 'desktop' if (X.max() - X.min() + k) / (Y.max() - Y.min() + k) > 1.3 else 'mobile'
    fx0, fx1, fy0, fy1 = _fit_stadium(X, Y, k, horizontal=(layout == 'desktop'))
    tb = L.table_from_felt(layout, fx0, fy0, fx1, fy1)
    felt_L = float(np.median(lum(sm)[comp]))
    return dict(layout=layout, felt=[int(round(v)) for v in (fx0, fy0, fx1, fy1)], table=[float(v) for v in tb], felt_L=felt_L)


def _fit_stadium(X, Y, k, horizontal):
    """Engste Stadion-Form (border-radius:999px), die alle sichtbaren Filzpixel enthält.

    Jedes sichtbare Filzpixel liefert eine Schranke für die Lage des runden Endes; das Minimum (bzw. Maximum)
    über alle Pixel ergibt das wahre Ende, sobald irgendwo ein Randpixel sichtbar ist – auch wenn
    Namensschilder den äußersten Punkt verdecken."""
    h2 = k / 2.0
    if horizontal:
        y0, y1 = Y.min() - h2, Y.max() + h2
        r = (y1 - y0) / 2.0
        cy = (y0 + y1) / 2.0
        s_ = np.sqrt(np.maximum(r * r - (Y - cy) ** 2, 0))
        x0 = float(np.min(X - r + s_)) - h2
        x1 = float(np.max(X + r - s_)) + h2
        return min(x0, X.min() - h2), max(x1, X.max() + h2), y0, y1
    x0, x1 = X.min() - h2, X.max() + h2
    r = (x1 - x0) / 2.0
    cx = (x0 + x1) / 2.0
    s_ = np.sqrt(np.maximum(r * r - (X - cx) ** 2, 0))
    y0 = float(np.min(Y - r + s_)) - h2
    y1 = float(np.max(Y + r - s_)) + h2
    return x0, x1, min(y0, Y.min() - h2), max(y1, Y.max() + h2)


def _crop_box(table, a, margin=0.03):
    x0, y0, x1, y1 = table['table']
    TW = x1 - x0
    h, w = a.shape[:2]
    return (max(0, int(x0 - margin * TW)), max(0, int(y0 - margin * TW)), min(w, int(x1 + margin * TW)), min(h, int(y1 + margin * TW)))


def find_regions(a, table):
    """Kartenflächen (Vorderseite: helle, rechteckige Fläche; Rückseite: rote Streifenfläche)."""
    X0, Y0, X1, Y1 = _crop_box(table, a)
    sub = a[Y0:Y1, X0:X1]
    if sub.size == 0:
        return [], {}
    Ls = lum(sub)
    TW = table['table'][2] - table['table'][0]
    felt_L = table['felt_L']
    white_L = float(np.percentile(Ls, 99.7))
    info = dict(white_L=white_L, felt_L=felt_L, crop=[X0, Y0, X1, Y1])
    regions = []
    if white_L - felt_L < 40:
        info['warning'] = 'zu geringer Kontrast zwischen Karten und Filz'
        return regions, info
    hmin, hmax = 0.03 * TW, 0.22 * TW
    # Rückseiten
    s = sub.astype(np.float32)
    R, G, B = s[..., 0], s[..., 1], s[..., 2]
    red = (R - G > 30) & (R - B > 30) & (R > 1.25 * G)
    lab, n = ndi.label(red)
    backs = []
    for j, sl in enumerate(ndi.find_objects(lab)):
        if sl is None:
            continue
        hh, ww = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
        if hh < hmin * 0.85 or hh > hmax or not (0.5 <= ww / hh <= 0.95):
            continue
        comp = lab[sl] == j + 1
        if ndi.binary_fill_holes(comp).mean() < 0.9:   # Streifenfläche ist fast rechteckig, rote Symbole nicht
            continue
        e = 0.045 * hh
        bx = [sl[1].start - e + X0, sl[0].start - e + Y0, sl[1].stop + e + X0, sl[0].stop + e + Y0]
        backs.append(bx)
        regions.append(dict(kind='back', box=[int(round(v)) for v in bx]))
    # Vorderseiten
    thr = felt_L + 0.6 * (white_L - felt_L)
    chroma = sub.max(-1).astype(np.int16) - sub.min(-1).astype(np.int16)
    mask = (Ls > thr) & (chroma < 70)
    # dünne Brücken (Schrift der Aktionsplakette direkt unter Karten, Rauschen) trennen
    mask = ndi.binary_opening(mask, structure=STRUCT8)
    lab, n = ndi.label(mask)
    for j, sl in enumerate(ndi.find_objects(lab)):
        if sl is None:
            continue
        hh, ww = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
        if hh < hmin or hh > hmax * 1.3:
            continue
        comp = lab[sl] == j + 1
        filled = ndi.binary_fill_holes(comp)
        # auf das Kartenrechteck trimmen: nur Zeilen/Spalten, die zu mindestens 50 % gefüllt sind
        rows = np.nonzero(filled.mean(1) >= 0.5)[0]
        if rows.size == 0:
            continue
        r0, r1 = rows[0], rows[-1] + 1
        cols = np.nonzero(filled[r0:r1].mean(0) >= 0.5)[0]
        if cols.size == 0:
            continue
        c0, c1 = cols[0], cols[-1] + 1
        comp, filled = comp[r0:r1, c0:c1], filled[r0:r1, c0:c1]
        hh, ww = r1 - r0, c1 - c0
        if hh < hmin or hh > hmax:
            continue
        sl2 = (slice(sl[0].start + r0, sl[0].start + r1), slice(sl[1].start + c0, sl[1].start + c1))
        asp = ww / float(hh)
        if 1.2 <= asp <= 4.8:
            for bx in _split_merged(comp, sl2, X0, Y0):
                if not any(iou(bx, b) > 0.3 for b in backs):
                    regions.append(dict(kind='face', box=bx, split=True))
            continue
        # Kartenformat 0,69–0,74; enger Bereich, damit teilweise verdeckte Karten nicht mit verschobenem
        # Rang-/Symbolbereich gelesen werden
        if not (0.62 <= asp <= 0.81):
            continue
        if comp.mean() < 0.55 or filled.mean() < 0.85:
            continue
        bx = [sl2[1].start + X0, sl2[0].start + Y0, sl2[1].stop + X0, sl2[0].stop + Y0]
        if any(iou(bx, b) > 0.3 for b in backs):
            continue
        regions.append(dict(kind='face', box=[int(v) for v in bx]))
    return regions, info


def _split_merged(comp, sl, X0, Y0):
    """Nebeneinanderliegende Karten gleicher Höhe, die über helle Pixel in der Lücke verbunden sind
    (z. B. Pot-Schrift hinter den Karten), in n Karten teilen. Namensschilder werden über die Lückenprüfung
    abgewiesen: in den Lückenspalten muss die Fläche deutlich weniger gefüllt sein als in den Karten."""
    hh, ww = comp.shape
    if ndi.binary_fill_holes(comp).mean() < 0.75:
        return []
    fits = []
    for n in (2, 3, 4, 5):
        cw = ww / (n + (n - 1) * 0.1)
        if 0.66 <= cw / hh <= 0.77:
            fits.append((n, cw))
    if len(fits) != 1:
        return []
    n, cw = fits[0]
    g = 0.1 * cw
    colfill = ndi.binary_fill_holes(comp).mean(0)
    out = []
    for i in range(n):
        a_ = int(round(i * (cw + g)))
        b_ = int(round(i * (cw + g) + cw))
        if colfill[a_ + 1:max(a_ + 2, b_ - 1)].mean() < 0.9:
            return []
        if i < n - 1:
            ga, gb = b_, int(round((i + 1) * (cw + g)))
            gap = colfill[max(0, ga):max(ga + 1, gb)]
            if gap.size == 0 or gap.min() > 0.7:
                return []
        out.append([sl[1].start + X0 + a_, sl[0].start + Y0, sl[1].start + X0 + b_, sl[0].stop + Y0])
    return out


def iou(a, b):
    ix = max(0.0, min(a[2], b[2]) - max(a[0], b[0]))
    iy = max(0.0, min(a[3], b[3]) - max(a[1], b[1]))
    inter = ix * iy
    if inter <= 0:
        return 0.0
    ua = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter
    return inter / ua if ua > 0 else 0.0


# --------------------------------------------------------------------------------------------
# Merkmale
# --------------------------------------------------------------------------------------------
def _resize(arr, size):
    return np.asarray(Image.fromarray(arr.astype(np.float32), 'F').resize((size, size), Image.BILINEAR), np.float32)


def glyph_map(ink, ref_h, ref_w, mask=None, thr=0.4):
    """Normierte Glyphenkarte (MAP×MAP, Seitenverhältnis erhalten) und Formmerkmale."""
    m = (ink > thr) if mask is None else mask
    if m.sum() < 3:
        return None
    lab, n = ndi.label(m, structure=STRUCT8)
    if n > 1:
        sizes = ndi.sum(m, lab, np.arange(1, n + 1))
        keep = np.nonzero(sizes >= max(2.0, 0.15 * sizes.max()))[0] + 1
        m = np.isin(lab, keep)
    rows = np.nonzero(m.any(1))[0]
    cols = np.nonzero(m.any(0))[0]
    r0, r1, c0, c1 = rows[0], rows[-1] + 1, cols[0], cols[-1] + 1
    g = ink[r0:r1, c0:c1]
    if mask is not None:
        g = g * ndi.binary_dilation(m[r0:r1, c0:c1], structure=STRUCT8)
    gh, gw = g.shape
    side = max(gh, gw)
    sq = np.zeros((side, side), np.float32)
    oy, ox = (side - gh) // 2, (side - gw) // 2
    sq[oy:oy + gh, ox:ox + gw] = g
    gm = _resize(sq, MAP)
    extra = [gw / float(gh), gh / float(ref_h), gw / float(ref_w)]
    return gm.ravel(), extra, (int(r0), int(r1), int(c0), int(c1))


def card_features(a, box):
    """Merkmalsvektoren (Rang, Farbe) einer Kartenvorderseite; None, wenn keine lesbaren Glyphen."""
    x0, y0, x1, y1 = box
    crop = a[y0:y1, x0:x1].astype(np.float32)
    h, w = crop.shape[:2]
    if h < 8 or w < 6:
        return None, None, 'Kartenfläche zu klein'
    ix, iy = max(1, int(round(0.05 * w))), max(1, int(round(0.03 * h)))
    crop = crop[iy:h - iy, ix:w - ix]
    Lc = lum(crop)
    bg = float(np.percentile(Lc, 75))
    dk = float(np.percentile(Lc, 1))
    con = bg - dk
    if con < 25:
        return None, None, 'kein Glyphenkontrast'
    ink = np.clip((bg - Lc) / con, 0, 1)
    split = max(1, int(round(RANK_SPLIT * h)) - iy)
    r = glyph_map(ink[:split], h, w)
    s = glyph_map(ink[split:], h, w)
    if r is None or s is None:
        return None, None, 'Rang oder Farbsymbol fehlt'
    # Plausibilität der Lage: Glyphen liegen mittig und berühren den Kartenrand nicht. Eine fremde Fläche
    # (z. B. Ecke einer darüberliegenden Rückseite, Mauszeiger am Rand) verletzt das.
    W2 = ink.shape[1]
    for (r0, r1, c0, c1), H2, part in ((r[2], split, 'rank'), (s[2], ink.shape[0] - split, 'suit')):
        if c0 == 0 or c1 >= W2 or (part == 'rank' and r0 == 0) or (part == 'suit' and r1 >= H2):
            return None, None, 'Glyphe berührt den Kartenrand (Verdeckung?)'
        if abs((c0 + c1) / 2.0 - W2 / 2.0) > 0.12 * w:
            return None, None, 'Glyphe außermittig (Verdeckung?)'
    wgt = ink ** 2
    sw = float(wgt.sum()) + 1e-6
    R, G, B = crop[..., 0], crop[..., 1], crop[..., 2]
    col = [float(((R - G) * wgt).sum() / sw / con), float(((B - G) * wgt).sum() / sw / con), float(((R - B) * wgt).sum() / sw / con)]
    rx = np.concatenate([r[0], np.array([r[1][0], 5 * r[1][1], 5 * r[1][2]], np.float32)])
    sx = np.concatenate([s[0], np.array([s[1][0], 5 * s[1][1], 5 * s[1][2]] + [2 * c for c in col], np.float32)])
    return rx.astype(np.float32), sx.astype(np.float32), None


def pot_lines(a, table, regions, info):
    """Kandidaten für die Pot-Zeile: helle Textglyphen nahe der Tischmitte oberhalb des Boards."""
    tx0, ty0, tx1, ty1 = table['table']
    TW, TH = tx1 - tx0, ty1 - ty0
    cx = (tx0 + tx1) / 2.0
    z = ZONES[table['layout']]
    board = [r for r in regions if r.get('group') == 'board']
    ybot = min(r['box'][1] for r in board) if board else ty0 + 0.6 * TH
    X0, X1 = int(max(0, cx - 0.22 * TW)), int(min(a.shape[1], cx + 0.22 * TW))
    Y0, Y1 = int(max(0, ty0 + 0.18 * TH)), int(min(a.shape[0], ybot))
    if X1 - X0 < 10 or Y1 - Y0 < 10:
        return []
    sub = a[Y0:Y1, X0:X1]
    Ls = lum(sub)
    felt_L, white_L = info.get('felt_L', table['felt_L']), info.get('white_L', 250.0)
    thr = felt_L + 0.55 * (white_L - felt_L)
    chroma = sub.max(-1).astype(np.int16) - sub.min(-1).astype(np.int16)
    mask = (Ls > thr) & (chroma < 80)
    for r in regions:
        bx = r['box']
        e = 3
        a0, a1 = max(0, bx[1] - e - Y0), max(0, bx[3] + e - Y0)
        b0, b1 = max(0, bx[0] - e - X0), max(0, bx[2] + e - X0)
        mask[a0:a1, b0:b1] = False
    lab, n = ndi.label(mask, structure=STRUCT8)
    comps = []
    for j, sl in enumerate(ndi.find_objects(lab)):
        if sl is None:
            continue
        hh, ww = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
        if hh > 0.05 * TW or ww > 0.06 * TW:
            continue
        area = int((lab[sl] == j + 1).sum())
        if area < 2:
            continue
        comps.append(dict(id=j + 1, y0=sl[0].start, y1=sl[0].stop, x0=sl[1].start, x1=sl[1].stop))
    if not comps:
        return []
    comps.sort(key=lambda c: -(c['y1'] - c['y0']))
    lines = []
    for c in comps:
        ch = c['y1'] - c['y0']
        best = None
        for ln in lines:
            lh = ln['y1'] - ln['y0']
            ov = min(ln['y1'], c['y1']) - max(ln['y0'], c['y0'])
            gap = max(ln['x0'] - c['x1'], c['x0'] - ln['x1'], 0)
            small = ch < 0.5 * lh   # Komma/Punkt sitzen an der Grundlinie und ragen unter die Versalhöhe
            if ((ov >= 0.5 * min(ch, lh)) or (small and ov > 0 and c['y1'] <= ln['y1'] + 0.6 * lh)) and gap <= 2.5 * lh:
                best = ln
                break
        if best is None:
            lines.append(dict(y0=c['y0'], y1=c['y1'], x0=c['x0'], x1=c['x1'], comps=[c]))
        else:
            best['comps'].append(c)
            if ch >= 0.6 * (best['y1'] - best['y0']):
                best['y0'], best['y1'] = min(best['y0'], c['y0']), max(best['y1'], c['y1'])
            best['x0'], best['x1'] = min(best['x0'], c['x0']), max(best['x1'], c['x1'])
    out = []
    for ln in lines:
        cs = sorted(ln['comps'], key=lambda c: c['x0'])
        if not (6 <= len(cs) <= 16):
            continue
        lcx = X0 + (ln['x0'] + ln['x1']) / 2.0
        if abs(lcx - cx) > 0.08 * TW:
            continue
        hs = sorted(c['y1'] - c['y0'] for c in cs)
        lh = float(hs[-1])
        capc = [c for c in cs if (c['y1'] - c['y0']) >= 0.6 * lh]
        top = min(c['y0'] for c in capc)
        bot = max(c['y1'] for c in capc)
        lh = float(bot - top)
        if lh < 3:
            continue
        # Glyphen trennen, die durch Unschärfe verschmolzen sind
        glyph_boxes = []
        for c in cs:
            ww = c['x1'] - c['x0']
            k = int(round(ww / (0.78 * lh))) if ww > 1.25 * lh else 1
            for q in range(max(1, k)):
                gx0 = c['x0'] + q * ww / float(k)
                gx1 = c['x0'] + (q + 1) * ww / float(k)
                glyph_boxes.append((c['id'], int(np.floor(gx0)), int(np.ceil(gx1)), c['y0'], c['y1'], k > 1))
        ey0 = max(0, int(top - 0.35 * lh))
        ey1 = min(Ls.shape[0], int(bot + 0.35 * lh))
        ex0 = max(0, ln['x0'] - int(0.3 * lh))
        ex1 = min(Ls.shape[1], ln['x1'] + int(0.3 * lh))
        reg = Ls[ey0:ey1, ex0:ex1]
        lo, hi = float(np.percentile(reg, 30)), float(np.percentile(reg, 98))
        if hi - lo < 20:
            continue
        ink = np.clip((Ls - lo) / (hi - lo), 0, 1)
        glyphs = []
        for cid, gx0, gx1, gy0, gy1, was_split in glyph_boxes:
            gy0e, gy1e = max(0, gy0 - 1), min(Ls.shape[0], gy1 + 1)
            gx0e, gx1e = max(0, gx0 - 1), min(Ls.shape[1], gx1 + 1)
            m = lab[gy0e:gy1e, gx0e:gx1e] == cid
            gm = glyph_map(ink[gy0e:gy1e, gx0e:gx1e], lh, lh, mask=m)
            if gm is None:
                glyphs.append(None)
                continue
            gh = gy1 - gy0
            cyrel = ((gy0 + gy1) / 2.0 - (top + bot) / 2.0) / lh
            botrel = (gy1 - bot) / lh
            x = np.concatenate([gm[0], np.array([(gx1 - gx0) / lh, gh / lh, cyrel, botrel], np.float32)])
            glyphs.append(dict(x=x.astype(np.float32), box=[gx0 + X0, gy0 + Y0, gx1 + X0, gy1 + Y0], split=was_split))
        out.append(dict(box=[ln['x0'] + X0, top + Y0, ln['x1'] + X0, bot + Y0], cy=(top + bot) / 2.0 + Y0, glyphs=glyphs))
    return out


def assign_group(box, table):
    tx0, ty0, tx1, ty1 = table['table']
    u = ((box[0] + box[2]) / 2.0 - tx0) / (tx1 - tx0)
    v = ((box[1] + box[3]) / 2.0 - ty0) / (ty1 - ty0)
    z = ZONES[table['layout']]
    if abs(u - 0.5) < z['board_du'] and z['board_v'][0] <= v <= z['board_v'][1]:
        return 'board'
    if abs(u - 0.5) < z['hero_du'] and v > z['hero_v']:
        return 'hero'
    if abs(u - 0.5) < z['hero_du'] and v < z['s3_v']:
        return 's3'
    if u < 0.5:
        return 's1' if v > 0.5 else 's2'
    return 's5' if v > 0.5 else 's4'


def analyze(src):
    """Bildanalyse ohne Klassifikation: Tisch, Regionen mit Merkmalen, Pot-Zeilen-Kandidaten."""
    a = load_image(src)
    t0 = time.perf_counter()
    table = find_table(a)
    res = dict(size=[int(a.shape[1]), int(a.shape[0])], table=table, regions=[], pot_lines=[], info={})
    if table is None:
        res['info']['warning'] = 'kein Pokertisch (Filz) gefunden'
        return res
    regions, info = find_regions(a, table)
    for i, r in enumerate(regions):
        r['rid'] = i
        r['group'] = assign_group(r['box'], table)
        if r['kind'] == 'face':
            rx, sx, why = card_features(a, r['box'])
            r['rank_x'], r['suit_x'], r['why'] = rx, sx, why
    res['regions'] = regions
    res['info'] = info
    res['pot_lines'] = pot_lines(a, table, regions, info)
    res['t_analyze'] = time.perf_counter() - t0
    return res


# --------------------------------------------------------------------------------------------
# Klassifikatoren
# --------------------------------------------------------------------------------------------
def softmax(z):
    z = z - z.max(1, keepdims=True)
    e = np.exp(z)
    return e / e.sum(1, keepdims=True)


class Model:
    """Glyphenklassifikator; logits(X) / T -> Softmax. Methoden: template (NCC), logreg, knn."""

    def __init__(self, method, classes):
        self.method = method
        self.classes = list(classes)
        self.T = 1.0
        self.p = {}

    def fit(self, X, y, C=1.0, k=5):
        yi = np.array([self.classes.index(v) for v in y])
        if self.method == 'template':
            M = X[:, :MAP * MAP]
            M = M - M.mean(1, keepdims=True)
            M = M / (np.linalg.norm(M, axis=1, keepdims=True) + 1e-6)
            tpl = np.zeros((len(self.classes), M.shape[1]), np.float32)
            for c in range(len(self.classes)):
                if (yi == c).any():
                    t = M[yi == c].mean(0)
                    tpl[c] = t / (np.linalg.norm(t) + 1e-6)
            self.p = dict(tpl=tpl)
        else:
            mu = X.mean(0)
            sd = X.std(0) + 1e-3
            Xs = (X - mu) / sd
            if self.method == 'logreg':
                from sklearn.linear_model import LogisticRegression
                clf = LogisticRegression(C=C, max_iter=3000)
                clf.fit(Xs, yi)
                coef = np.zeros((len(self.classes), X.shape[1]), np.float32)
                icpt = np.full(len(self.classes), -30.0, np.float32)
                for j, c in enumerate(clf.classes_):
                    coef[c] = clf.coef_[j] if len(clf.classes_) > 2 else (clf.coef_[0] if j == 1 else -clf.coef_[0])
                    icpt[c] = clf.intercept_[j] if len(clf.classes_) > 2 else (clf.intercept_[0] if j == 1 else -clf.intercept_[0])
                self.p = dict(mu=mu.astype(np.float32), sd=sd.astype(np.float32), coef=coef, icpt=icpt)
            else:
                self.p = dict(mu=mu.astype(np.float32), sd=sd.astype(np.float32), Xs=Xs.astype(np.float32),
                              y=yi.astype(np.int16), k=np.array(k))
        return self

    def logits(self, X):
        X = np.asarray(X, np.float32)
        if X.ndim == 1:
            X = X[None]
        if self.method == 'template':
            M = X[:, :MAP * MAP]
            M = M - M.mean(1, keepdims=True)
            M = M / (np.linalg.norm(M, axis=1, keepdims=True) + 1e-6)
            return M @ self.p['tpl'].T
        Xs = (X - self.p['mu']) / self.p['sd']
        if self.method == 'logreg':
            return Xs @ self.p['coef'].T + self.p['icpt']
        k = int(self.p['k'])
        T_ = self.p['Xs']
        out = np.zeros((len(Xs), len(self.classes)), np.float32)
        tn = (T_ ** 2).sum(1)
        for i0 in range(0, len(Xs), 512):
            xb = Xs[i0:i0 + 512]
            d2 = (xb ** 2).sum(1)[:, None] + tn[None] - 2 * xb @ T_.T
            nn = np.argpartition(d2, k, axis=1)[:, :k]
            lab = self.p['y'][nn]
            for c in range(len(self.classes)):
                out[i0:i0 + 512, c] = (lab == c).sum(1)
        return np.log(out + 0.1)

    def proba(self, X):
        return softmax(self.logits(X) / self.T)

    def fit_temperature(self, X, y):
        yi = np.array([self.classes.index(v) for v in y])
        z = self.logits(X)
        best = (np.inf, 1.0)
        for T in np.logspace(-2.5, 1.5, 121):
            p = softmax(z / T)
            nll = -np.mean(np.log(p[np.arange(len(yi)), yi] + 1e-12))
            if nll < best[0]:
                best = (nll, float(T))
        self.T = best[1]
        return best

    def to_arrays(self, prefix):
        d = {prefix + 'T': np.array(self.T), prefix + 'classes': np.array(self.classes)}
        for k_, v in self.p.items():
            d[prefix + k_] = np.asarray(v)
        return d

    @classmethod
    def from_arrays(cls, method, arrs, prefix):
        m = cls(method, [str(c) for c in arrs[prefix + 'classes']])
        m.T = float(arrs[prefix + 'T'])
        for k_ in arrs.files:
            if k_.startswith(prefix) and k_[len(prefix):] not in ('T', 'classes'):
                m.p[k_[len(prefix):]] = arrs[k_]
        return m


def save_models(path, bundle):
    """bundle = dict(models={task:{method:Model}}, thresholds={task:{method:tau}}, selected=method, meta=dict)."""
    arrs = {}
    for task, ms in bundle['models'].items():
        for method, m in ms.items():
            arrs.update(m.to_arrays('%s/%s/' % (task, method)))
    arrs['meta_json'] = np.array(json.dumps(dict(thresholds=bundle['thresholds'], selected=bundle['selected'],
                                                 plaus=bundle.get('plaus', {}), meta=bundle.get('meta', {})), ensure_ascii=False))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    np.savez_compressed(path, **arrs)


def load_models(path):
    arrs = np.load(path, allow_pickle=False)
    meta = json.loads(str(arrs['meta_json']))
    models = {}
    for task in TASKS:
        models[task] = {}
        for method in METHODS:
            pre = '%s/%s/' % (task, method)
            if pre + 'T' in arrs.files:
                models[task][method] = Model.from_arrays(method, arrs, pre)
    return dict(models=models, thresholds=meta['thresholds'], selected=meta['selected'], plaus=meta.get('plaus', {}),
                meta=meta.get('meta', {}))


# --------------------------------------------------------------------------------------------
# Entscheidung: Klassifikation, Schwellen, Slots, Pot
# --------------------------------------------------------------------------------------------
def shape_ok(bundle, task, X, idx):
    """Formprüfung: Korrelation der Glyphe mit der Vorlage der vorhergesagten Klasse ≥ Mindestwert (aus Training)."""
    tm = bundle['models'][task].get('template')
    pl = bundle.get('plaus', {}).get(task)
    if tm is None or pl is None:
        return np.ones(len(idx), bool), np.ones(len(idx))
    ncc = tm.logits(X)[np.arange(len(idx)), idx]
    return ncc >= pl, ncc


def classify_regions(analysis, bundle, method):
    m_r, m_s = bundle['models']['rank'][method], bundle['models']['suit'][method]
    faces = [r for r in analysis['regions'] if r['kind'] == 'face' and r.get('rank_x') is not None]
    if faces:
        Xr = np.stack([r['rank_x'] for r in faces])
        Xs = np.stack([r['suit_x'] for r in faces])
        pr = m_r.proba(Xr)
        ps = m_s.proba(Xs)
        okr, nr = shape_ok(bundle, 'rank', Xr, pr.argmax(1))
        oks, ns = shape_ok(bundle, 'suit', Xs, ps.argmax(1))
        for i, r in enumerate(faces):
            r['rank_p'], r['suit_p'] = pr[i], ps[i]
            r['rank_shape'], r['suit_shape'] = bool(okr[i]), bool(oks[i])
            r['rank_ncc'], r['suit_ncc'] = float(nr[i]), float(ns[i])
    return faces


def _slot_board(cards, table):
    """Board-Slots: zentrierte Reihe (Abstand aus Kartenbreite); fehlende Slots als „nicht erkannt“ markieren."""
    if not cards:
        return cards, None
    z = ZONES[table['layout']]
    tx0, ty0, tx1, ty1 = table['table']
    cxt = (tx0 + tx1) / 2.0
    wcard = float(np.median([c['box'][2] - c['box'][0] for c in cards]))
    pitch = wcard * z['pitch']
    xs = sorted(((c['box'][0] + c['box'][2]) / 2.0, i) for i, c in enumerate(cards))
    for N in (3, 4, 5):
        if N < len(cards):
            continue
        slots = [cxt + (k - (N - 1) / 2.0) * pitch for k in range(N)]
        used, ok = {}, True
        for x, i in xs:
            k = int(np.argmin([abs(x - s_) for s_ in slots]))
            if abs(x - slots[k]) > 0.3 * pitch or k in used:
                ok = False
                break
            used[k] = i
        if ok:
            out = []
            for k in range(N):
                if k in used:
                    c = cards[used[k]]
                    c['slot'] = k
                    out.append(c)
                else:
                    out.append(dict(kind='missing', group='board', slot=k, box=None))
            return out, None
    for k, (x, i) in enumerate(xs):
        cards[i]['slot'] = k
    return [cards[i] for _, i in xs], 'Board-Anordnung unplausibel (%d Karten, Abstände passen nicht zu 3/4/5 Karten)' % len(cards)


def decide(analysis, bundle, method=None):
    method = method or bundle['selected']
    thr = {t: bundle['thresholds'][t][method] for t in TASKS}
    out = dict(format=L.RESULT_FORMAT, module_version=L.MODULE_VERSION, method='model', classifier=method,
               size=analysis['size'], table=None, cards=[], positions={}, pot=None, warnings=[],
               thresholds=thr)
    tb = analysis['table']
    if tb is None:
        out['warnings'].append(analysis['info'].get('warning', 'kein Tisch'))
        out['pot'] = dict(status='nicht erkannt', reason='kein Tisch')
        return out
    out['table'] = dict(layout=tb['layout'], box=[int(round(v)) for v in tb['table']])
    if analysis['info'].get('warning'):
        out['warnings'].append(analysis['info']['warning'])
    classify_regions(analysis, bundle, method)
    m_r, m_s = bundle['models']['rank'][method], bundle['models']['suit'][method]
    groups = {}
    for r in analysis['regions']:
        c = dict(group=r['group'], slot=None, box=r['box'], kind=r['kind'], rid=r['rid'])
        if r['kind'] == 'back':
            c.update(status='verdeckt', rank=None, suit=None)
        elif r.get('rank_x') is None:
            c.update(status='nicht erkannt', rank=None, suit=None, rank_conf=0.0, suit_conf=0.0, reason=r.get('why'))
        else:
            ri, si = int(np.argmax(r['rank_p'])), int(np.argmax(r['suit_p']))
            rc, sc = float(r['rank_p'][ri]), float(r['suit_p'][si])
            rank = m_r.classes[ri] if (rc >= thr['rank'] and r['rank_shape']) else None
            suit = m_s.classes[si] if (sc >= thr['suit'] and r['suit_shape']) else None
            c.update(rank=rank, suit=suit, rank_conf=round(rc, 4), suit_conf=round(sc, 4),
                     rank_best=m_r.classes[ri], suit_best=m_s.classes[si],
                     shape_check=dict(rank=r['rank_shape'], suit=r['suit_shape']),
                     status='erkannt' if (rank and suit) else ('teilweise erkannt' if (rank or suit) else 'nicht erkannt'))
            if not (rank and suit):
                c['reason'] = 'Formprüfung nicht bestanden' if not (r['rank_shape'] and r['suit_shape']) else 'Sicherheit unter der Schwelle'
        groups.setdefault(c['group'], []).append(c)
    cards = []
    for g in sorted(groups, key=L.card_order_key):
        lst = groups[g]
        if g == 'board':
            lst, warn = _slot_board([c for c in lst if c['kind'] == 'face'] + [c for c in lst if c['kind'] != 'face'], tb)
            if warn:
                out['warnings'].append(warn)
        else:
            lst.sort(key=lambda c: c['box'][0])
            for k, c in enumerate(lst):
                c['slot'] = k
            if g == 'hero' and len(lst) == 1:
                cxt = (tb['table'][0] + tb['table'][2]) / 2.0
                left = (lst[0]['box'][0] + lst[0]['box'][2]) / 2.0 < cxt
                lst[0]['slot'] = 0 if left else 1
                miss = dict(group='hero', slot=1 if left else 0, box=None, kind='missing')
                lst = [lst[0], miss] if left else [miss, lst[0]]
            elif g != 'hero' and len(lst) == 1:
                lst.append(dict(group=g, slot=None, box=None, kind='missing'))
            elif len(lst) > 2:
                out['warnings'].append('Position %s: %d Karten gefunden (erwartet höchstens 2)' % (g, len(lst)))
        for c in lst:
            if c['kind'] == 'missing':
                c.update(status='nicht erkannt', rank=None, suit=None,
                         reason='erwartete Karte nicht gefunden (verdeckt, abgeschnitten oder nicht lesbar)')
            cards.append(c)
    if 'hero' not in groups:
        out['warnings'].append('keine eigenen Karten (hero) gefunden')
    out['cards'] = cards
    for c in cards:
        if c['status'] == 'erkannt':
            v = c['rank'] + c['suit']
        elif c['status'] == 'verdeckt':
            v = 'verdeckt'
        else:
            v = None
        out['positions'].setdefault(c['group'], []).append(v)
    out['pot'] = decide_pot(analysis, bundle, method, thr['pot'])
    return out


def decide_pot(analysis, bundle, method, tau):
    lines = analysis.get('pot_lines') or []
    if not lines:
        return dict(status='nicht erkannt', reason='keine Pot-Zeile gefunden')
    m = bundle['models']['pot'][method]
    tb = analysis['table']
    tx0, ty0, tx1, ty1 = tb['table']
    board = [r for r in analysis['regions'] if r.get('group') == 'board']
    if board:
        top = min(r['box'][1] for r in board)
        bh = float(np.median([r['box'][3] - r['box'][1] for r in board]))
        exp_y = top - bh * (0.1 + 0.2)
    else:
        exp_y = ty0 + ZONES[tb['layout']]['exp_pot_v'] * (ty1 - ty0)
    best_fail = None
    for ln in sorted(lines, key=lambda l_: abs(l_['cy'] - exp_y)):
        if any(g is None for g in ln['glyphs']):
            best_fail = best_fail or 'Glyphe nicht lesbar'
            continue
        Xg = np.stack([g['x'] for g in ln['glyphs']])
        P = m.proba(Xg)
        idx = P.argmax(1)
        conf = P[np.arange(len(idx)), idx]
        okg, _ = shape_ok(bundle, 'pot', Xg, idx)
        punct = np.isin(np.array(m.classes)[idx], [',', '.'])   # Satzzeichen prüft das Zahlenformat
        conf = np.where(okg | punct, conf, 0.0)
        text = ''.join(m.classes[i] for i in idx)
        if not text.startswith('Pot'):
            continue
        cents = L.parse_cents(text[3:])
        cmin = float(conf.min())
        if cents is None:
            best_fail = 'Format ungültig (%s)' % text
            continue
        if cmin < tau:
            return dict(status='nicht erkannt', reason='Sicherheit unter der Schwelle', conf=round(cmin, 4), box=ln['box'])
        # 0.3.0 (L-35): Glyphenzählung über den Ziffernabstand. Der Trainer setzt Ziffern mit festen Breiten (tnum);
        # verschmolzene oder fehlende Ziffern zeigen sich als Abstand ≈ 2 Ziffernbreiten bzw. als zu breite Glyphe.
        # Ein gültiges Zahlenformat allein ist kein Beleg für die richtige Glyphenzahl ⇒ Status „unsicher“ (nicht akzeptiert).
        chk = digit_pitch_check([g['box'] for g in ln['glyphs']], [m.classes[i] for i in idx])
        if chk is not None:
            return dict(status='unsicher', reason=chk, text_guess=L.fmt_cents(cents), conf=round(cmin, 4), box=ln['box'])
        return dict(status='erkannt', cents=int(cents), text=L.fmt_cents(cents), conf=round(cmin, 4), box=ln['box'])
    return dict(status='nicht erkannt', reason=best_fail or 'keine Zeile beginnt mit „Pot“')


def digit_pitch_check(boxes, chars):
    """Prüft die Ziffernfolge nach „Pot“ auf gleichmäßige Abstände (Tabellenziffern). None = plausibel, sonst Grund."""
    d = [(b, c) for b, c in zip(boxes[3:], chars[3:])]
    digits = [(b, c) for b, c in d if c.isdigit()]
    if len(digits) < 3:
        return None
    widths = np.array([b[2] - b[0] for b, _ in digits], float)
    wmed = float(np.median(widths))
    if wmed <= 0:
        return 'Glyphenbreite unbestimmt'
    if widths.max() > 1.45 * wmed and widths.max() - wmed >= 2:
        return 'Glyphe zu breit (verschmolzene Ziffern?)'
    # 0.3.0 Nachtrag (L-41): Lücken zwischen aufeinanderfolgenden Glyphen der Zahl (auch neben Satzzeichen). Eine nicht
    # segmentierte Ziffer hinterlässt eine Lücke von etwa einer Ziffernbreite.
    gaps = [d[i][0][0] - d[i - 1][0][2] for i in range(1, len(d))]
    pos = [g for g in gaps if g > 0]
    gmed = float(np.median(pos)) if pos else 0.0
    if gaps and max(gaps) > max(3.0 * gmed + 1.0, 0.45 * wmed):
        return 'Lücke in der Zahl (fehlende Glyphe?)'
    # Abstände benachbarter Ziffern ohne Satzzeichen dazwischen
    steps = []
    for i in range(1, len(d)):
        (b0, c0), (b1, c1) = d[i - 1], d[i]
        if c0.isdigit() and c1.isdigit():
            steps.append(((b1[0] + b1[2]) - (b0[0] + b0[2])) / 2.0)
    if len(steps) < 2:
        return None
    pitch = float(np.median(steps))
    if pitch <= 0:
        return 'Ziffernabstand unbestimmt'
    if max(steps) > 1.5 * pitch or min(steps) < 0.6 * pitch:
        return 'Ziffernabstand unregelmäßig (fehlende oder zusätzliche Glyphe?)'
    return None


def recognize(src, bundle, method=None):
    t0 = time.perf_counter()
    an = analyze(src)
    res = decide(an, bundle, method)
    res['timing_ms'] = round((time.perf_counter() - t0) * 1000, 1)
    return res


def summary_text(res):
    lines = ['Tisch: %s' % ('nicht gefunden' if not res['table'] else res['table']['layout'])]
    names = {'board': 'Board', 'hero': 'Eigene Karten'}
    for g, vals in res['positions'].items():
        lines.append('%-14s %s' % (names.get(g, 'Platz ' + g[1:]) + ':', ' '.join(v or '??' for v in vals)))
    p = res['pot']
    lines.append('Pot:           %s' % (p['text'] + ' (Sicherheit %.3f)' % p['conf'] if p and p['status'] == 'erkannt'
                                       else 'nicht erkannt (%s)' % (p or {}).get('reason', '')))
    for c in res['cards']:
        if c['status'] in ('nicht erkannt', 'teilweise erkannt'):
            lines.append('  Hinweis: %s Slot %s – %s (%s)' % (c['group'], c['slot'], c['status'], c.get('reason', '')))
    for w in res['warnings']:
        lines.append('  Warnung: ' + w)
    lines.append('Verfahren: %s, Zeit %.0f ms' % (res['classifier'], res.get('timing_ms', 0)))
    return '\n'.join(lines)


def main(argv=None):
    ap = argparse.ArgumentParser(description='Offline-Erkennung von Karten und Pot in Bildern der eigenen PokerTrainer-Oberfläche')
    ap.add_argument('images', nargs='+')
    ap.add_argument('--model', default=DEFAULT_MODEL)
    ap.add_argument('--method', choices=METHODS, default=None, help='Standard: auf den Validierungsdaten ausgewähltes Verfahren')
    ap.add_argument('--json', action='store_true', help='Ergebnis als JSON ausgeben')
    a = ap.parse_args(argv)
    if not os.path.exists(a.model):
        print('Modelldatei fehlt: %s\nZuerst trainieren: python3 vision/generate.py && python3 vision/evaluate.py' % a.model, file=sys.stderr)
        return 2
    bundle = load_models(a.model)
    for p in a.images:
        res = recognize(p, bundle, a.method)
        res['image'] = os.path.basename(p)
        if a.json:
            print(json.dumps(res, ensure_ascii=False))
        else:
            print('== %s' % p)
            print(summary_text(res))
    return 0


if __name__ == '__main__':
    sys.exit(main())
