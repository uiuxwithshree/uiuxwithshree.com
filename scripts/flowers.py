"""Cut every flower out of the meadow so each one can move on its own stem. Used by prepare-meadow.py.

Coordinates are pixels of the 1244 x 848 original. Each flower is
(kind, head x, head y, radius, stem), the stem running from the head down to the root.
"""
import cv2
import numpy as np

FLOWERS = [
    # far daisies
    ('daisy', 43, 567, 8, [(43, 571), (43, 584)]), ('daisy', 108, 580, 7, [(108, 584), (109, 597)]),
    ('daisy', 251, 608, 9, [(251, 613), (252, 628)]), ('daisy', 815, 603, 10, [(815, 608), (816, 624)]),
    ('daisy', 785, 607, 9, [(785, 612), (785, 627)]), ('daisy', 870, 607, 8, [(870, 611), (871, 626)]),
    ('daisy', 932, 594, 9, [(932, 599), (933, 614)]), ('daisy', 1121, 602, 9, [(1121, 607), (1122, 622)]),
    ('daisy', 890, 626, 10, [(890, 631), (891, 646)]), ('daisy', 921, 622, 10, [(921, 627), (922, 643)]),
    ('daisy', 628, 593, 8, [(628, 598), (628, 611)]), ('daisy', 307, 600, 10, [(307, 604), (307, 618)]),
    # nearer daisies
    ('daisy', 78, 580, 18, [(84, 588), (88, 605), (88, 625)]), ('daisy', 248, 573, 29, [(250, 588), (253, 606), (252, 630)]),
    ('daisy', 484, 600, 15, [(484, 610), (485, 634)]), ('daisy', 726, 596, 23, [(728, 606), (730, 644)]),
    ('daisy', 557, 617, 22, [(562, 630), (565, 642), (566, 660)]), ('daisy', 622, 628, 19, [(625, 638), (628, 664)]),
    ('daisy', 1204, 598, 22, [(1213, 608), (1219, 622), (1220, 646)]), ('daisy', 1238, 596, 22, [(1239, 610), (1241, 646)]),
    ('daisy', 291, 658, 20, [(291, 672), (293, 710)]),
    ('daisy', 1080, 528, 58, [(1089, 556), (1094, 610), (1092, 665), (1091, 695)]),
    ('daisy', 71, 715, 60, [(73, 745), (77, 800), (76, 846)]), ('daisy', 187, 718, 54, [(192, 740), (200, 795), (201, 846)]),
    ('daisy', 1083, 750, 52, [(1093, 775), (1104, 820), (1108, 852)]),
    # cornflowers, with the scaly cup under each head
    ('cornflower', 434, 566, 47, [(431, 602), (424, 650), (420, 715)]), ('cornflower', 371, 635, 48, [(374, 670), (375, 710), (377, 772)]),
    ('cornflower', 363, 725, 46, [(365, 754), (369, 790), (368, 838)]), ('cornflower', 461, 676, 46, [(452, 713), (445, 745), (440, 802)]),
    ('cornflower', 526, 740, 48, [(517, 768), (507, 800), (498, 838)]), ('cornflower', 677, 612, 48, [(664, 645), (648, 688), (637, 742)]),
    ('bud', 511, 615, 14, [(507, 627), (495, 650), (480, 692)]), ('bud', 463, 741, 17, [(466, 756), (468, 790), (466, 818)]),
    # poppies
    ('poppy', 522, 648, 25, [(523, 664), (527, 708)]), ('poppy', 997, 621, 27, [(999, 638), (1003, 698)]),
    ('poppy', 1163, 647, 37, [(1166, 668), (1172, 730)]),
    # clovers
    ('clover', 118, 653, 27, [(121, 675), (124, 725)]), ('clover', 207, 628, 32, [(200, 652), (194, 680), (192, 715)]),
    ('clover', 990, 693, 24, [(991, 709), (995, 748)]), ('clover', 1022, 721, 24, [(1024, 741), (1028, 768), (1030, 790)]),
    ('clover', 1148, 763, 20, [(1149, 775), (1151, 804)]),
    # buttercups and their buds
    ('buttercup', 571, 666, 36, [(582, 687), (601, 713), (636, 802)]), ('buttercup', 640, 725, 38, [(646, 749), (655, 790), (657, 832)]),
    ('buttercup', 672, 671, 28, [(675, 691), (677, 728), (693, 790)]), ('buttercup', 715, 691, 26, [(714, 708), (706, 745), (691, 802)]),
    ('buttercup', 750, 650, 26, [(742, 666), (736, 712), (729, 802)]), ('buttercup', 825, 646, 41, [(820, 675), (803, 728), (796, 822)]),
    ('buttercup', 814, 735, 30, [(822, 755), (825, 785), (824, 812)]), ('buttercup', 929, 689, 35, [(918, 711), (888, 750), (855, 786)]),
    ('buttercup', 906, 766, 30, [(906, 788), (905, 822)]), ('buttercup', 764, 709, 25, [(757, 727), (750, 747), (745, 792)]),
    ('buttercup', 868, 752, 22, [(866, 762), (862, 805)]),
    ('bud', 779, 675, 13, [(781, 686), (790, 705), (800, 762)]), ('bud', 877, 731, 13, [(876, 742), (868, 770), (860, 802)]),
]
CUPS = {(434, 566): (432, 592, 9, 13), (371, 635): (373, 661, 9, 12), (461, 676): (453, 705, 8, 12), (526, 740): (517, 764, 6, 7),
        (677, 612): (666, 636, 9, 14), (363, 725): (365, 752, 6, 6)}
SPLIT = {(434, 566), (1080, 528), (248, 573)}       # heads against the sky: prepare-meadow.py has a hand-made matte for them
BLADED = {(71, 715): 27, (363, 725): 21, (814, 735): 31}      # blades of grass or a stem cross these petals
# Heads that are half hidden or too small to read in the photo wear a whole one from nearby: source head, scale, mirrored.
COPIES = {(187, 718): (1080, 528, .93, True), (764, 709): (672, 671, .80, True), (868, 752): (715, 691, .84, True), (906, 766): (929, 689, .84, True),
          (108, 580): (43, 567, .85, False), (251, 608): (815, 603, .9, True), (870, 607): (785, 607, .9, True),
          (890, 626): (815, 603, 1., False), (921, 622): (785, 607, 1.1, False), (1121, 602): (932, 594, 1., True),
          (307, 600): (43, 567, 1.05, True)}


TRIM = {(461, 676): (433, 0), (1204, 598): (1187, 583)}       # nothing left of x or above y belongs to these heads


def guided(I, p, r, eps):
    """Guided filter: turn a hard mask into a soft one that follows the edges in the picture."""
    box = lambda a: cv2.blur(a, (2 * r + 1, 2 * r + 1))
    mi, mp = box(I), box(p)
    a = (box(I * p) - mi * mp) / (box(I * I) - mi * mi + eps)
    return box(a) * I + box(mp - a * mi)


def classes(img):
    hsv = cv2.cvtColor(np.clip(img, 0, 255).astype(np.uint8), cv2.COLOR_BGR2HSV).astype(int)
    h, s, v = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    yellow = (h >= 12) & (h <= 28) & (s > 130) & (v > 150)
    return {
        'daisy': ((s < 70) & (v > 160)) | yellow, 'buttercup': yellow,
        'cornflower': (h >= 110) & (h <= 160) & (s > 45) & (v > 40),
        'poppy': (((h <= 10) | (h >= 168)) & (s > 140) & (v > 70)) | (v < 45),
        'clover': (h >= 138) & (h <= 175) & (s > 35) & (v > 70),
    }, (h > 30) & (h < 82) & (s > 95)


def channels(img):
    return [cv2.GaussianBlur(img, (0, 0), .7)[..., i] for i in range(3)]


def on_petal(img, kind):
    """1 on petal colour, 0 on grass or sky, in between where a pixel holds some of each."""
    b, g, r = channels(img)
    if kind == 'daisy':
        p = np.maximum((62 - (g - b)) / 40, (14 - (g - r)) / 26 * (r > 170)) * np.clip((r - 148) / 30, 0, 1)
    elif kind == 'cornflower':
        p = np.minimum((b - g + 14) / 30, (r - g + 28) / 20)
    else:
        p = (12 - (g - r)) / 30
    return np.clip(p, 0, 1)


def bleed(img, solid):
    """Spread the colour of solid pixels outwards, so soft edges carry no grass."""
    _, idx = cv2.distanceTransformWithLabels(1 - solid.astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    lut = np.zeros((idx.max() + 1, 3), np.float32)
    lut[idx[solid]] = img[solid]
    return cv2.GaussianBlur(lut[idx], (0, 0), 0.8)


def cut(work, hand, scale):
    """Return [(rgba sprite, x0, y0, flower)] at `scale`, x0 y0 in picture px."""
    H, W = work.shape[:2]
    out = []
    for flower in FLOWERS:
        kind, cx, cy, rad, stem = flower
        pad = int(rad * 1.3 + 8)
        x0, y0, x1, y1 = max(0, cx - pad), cy - pad, min(W, cx + pad), min(H, cy + pad)
        size = (round((x1 - x0) * scale), round((y1 - y0) * scale))
        img = np.clip(cv2.resize(work[y0:y1, x0:x1], size, interpolation=cv2.INTER_LANCZOS4), 0, 255)
        sx, sy = size[0] / (x1 - x0), size[1] / (y1 - y0)
        yy, xx = np.mgrid[:size[1], :size[0]].astype(np.float32)
        px, py = xx / sx + x0, yy / sy + y0
        dist = np.hypot(px - cx, py - cy) / rad
        mine = dist < (1.02 if kind == 'daisy' and rad < 24 else 1.16)
        left, above = TRIM.get((cx, cy), (0, 0))
        if left:
            left = left + 1.6 * np.sin(py * .8) + 1.8 * np.sin(py * .31 + 1)           # a torn edge, not a ruled one
        mine &= (px > left) & (py > above)
        for other in FLOWERS:                                             # share touching heads out by distance
            if other is not flower and np.hypot(other[1] - cx, other[2] - cy) < rad + other[3] and other[0] == kind:
                mine &= dist <= np.hypot(px - other[1], py - other[2]) / other[3]
        kinds, grass = classes(img)
        cb, cg, cr = channels(img)
        cup = np.zeros(size[::-1], bool)
        if kind == 'cornflower':
            ux, uy, rx, ry = CUPS[cx, cy]
            cup = ((px - ux) / rx) ** 2 + ((py - uy) / ry) ** 2 < 1
        if kind == 'bud':
            tilt = 0.35 if cx == 511 else 0.0
            ux, uy = px - cx, py - cy
            sure = (((ux * np.cos(tilt) + uy * np.sin(tilt)) / (rad * .62)) ** 2 + ((uy * np.cos(tilt) - ux * np.sin(tilt)) / (rad * .86)) ** 2) < 1
            hard = sure.astype(np.uint8)
        else:
            sure = kinds[kind] & mine
            seeds = np.full(size[::-1], cv2.GC_BGD, np.uint8)
            seeds[mine] = cv2.GC_PR_BGD
            seeds[cv2.dilate(sure.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0] = cv2.GC_PR_FGD
            seeds[cv2.erode(sure.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0] = cv2.GC_FGD
            seeds[~mine] = cv2.GC_BGD
            seeds[grass & ~sure] = cv2.GC_BGD
            hard = np.zeros(size[::-1], np.uint8)
            cv2.grabCut(img.astype(np.uint8), seeds, None, np.zeros((1, 65)), np.zeros((1, 65)), 3, cv2.GC_INIT_WITH_MASK)
            hard[(seeds == cv2.GC_FGD) | (seeds == cv2.GC_PR_FGD)] = 1
            hard[cup] = 1
            hard[(np.hypot(px - cx, py - cy) < rad * .3) & (kind != 'buttercup')] = 1      # the eye of the flower
        # keep the head itself, drop loose specks, close pinholes
        hard = cv2.morphologyEx(hard, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
        n, lab, st, _ = cv2.connectedComponentsWithStats(hard)
        keep = [i for i in range(1, n) if st[i, cv2.CC_STAT_AREA] > max(12, .06 * st[1:, cv2.CC_STAT_AREA].max())]
        hard = np.isin(lab, keep).astype(np.uint8) & ((px > left) & (py > above))
        holes = np.zeros_like(hard)
        if (cx, cy) in BLADED:
            k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (BLADED[cx, cy],) * 2)
            closed = cv2.morphologyEx(cv2.copyMakeBorder(hard, 50, 50, 50, 50, cv2.BORDER_CONSTANT), cv2.MORPH_CLOSE, k)[50:-50, 50:-50]
            holes = ((closed > 0) & (dist < .9) & ((hard == 0) | (cg - cr > 4) if kind != 'cornflower' else (closed > 0) & (dist < .9) & (cg > cb - 6))).astype(np.uint8)
            holes = cv2.dilate(holes, np.ones((5, 5), np.uint8)) & closed
            hard = np.maximum(hard, holes)
        inv = 1 - hard                                                    # fill enclosed holes
        n, lab, st, _ = cv2.connectedComponentsWithStats(inv)
        for i in range(1, n):
            x, y, w, h, area = st[i]
            if x > 0 and y > 0 and x + w < size[0] and y + h < size[1] and area < 160:
                hard[lab == i] = 1
        grey = cv2.cvtColor(img.astype(np.uint8), cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
        guide = {'daisy': img[..., 2] / 255, 'poppy': img[..., 2] / 255, 'buttercup': img[..., 2] / 255}.get(kind, (img[..., 0] / 255))
        soft = guided(guide if kind != 'bud' else grey, hard.astype(np.float32), 3, 3e-3)
        a = np.clip((soft - .28) / .6, 0, 1)
        a *= cv2.GaussianBlur(cv2.dilate(hard, np.ones((3, 3), np.uint8)).astype(np.float32), (0, 0), .8)
        if holes.any():
            img = cv2.inpaint(img.astype(np.uint8), holes, 7, cv2.INPAINT_TELEA).astype(np.float32)
        petal = on_petal(img, kind)
        inside = cv2.distanceTransform(hard, cv2.DIST_L2, 5)
        rim = (inside < 5) & ~cup & (kind != 'bud')
        a = np.where(rim, np.minimum(a, petal), a).astype(np.float32)
        if (cx, cy) in SPLIT:
            h = np.clip(cv2.resize(hand['flowers'][y0:y1, x0:x1], size, interpolation=cv2.INTER_CUBIC), 0, 1)
            sky = 1 - np.clip(cv2.resize(hand['ground'][y0:y1, x0:x1], size, interpolation=cv2.INTER_CUBIC), 0, 1)
            a = a * (1 - sky) + h * (mine | cup) * sky
        solid = (a > .93) & ((inside > 1.5) | (rad < 12)) & ((petal > .95) | cup | (kind == 'bud') | (inside > 6))
        if solid.sum() < 6:
            solid = a > .7
        far = bleed(img, solid)
        k = (np.clip((a - .8) / .2, 0, 1) * np.where(cup | (kind == 'bud') | (inside > 6), 1, petal ** 2))[..., None]
        rgb = far * (1 - k) + img * k
        rgb = np.clip(rgb + (rgb - cv2.GaussianBlur(rgb, (0, 0), 1.5)) * .6, 0, 255)
        out.append((np.dstack([rgb, a * 255]).round().astype(np.uint8), x0, y0, flower))
    whole = {(f[1], f[2]): (s, x0, y0) for s, x0, y0, f in out}
    for i, (_, _, _, f) in enumerate(out):
        if (f[1], f[2]) in COPIES:
            hx, hy, size, mirrored = COPIES[f[1], f[2]]
            s, x0, y0 = whole[hx, hy]
            ax = hx - x0
            if mirrored:
                s, ax = s[:, ::-1], s.shape[1] / scale - ax
            s = cv2.resize(s, None, fx=size, fy=size, interpolation=cv2.INTER_AREA)
            out[i] = (s, f[1] - ax * size, f[2] - (hy - y0) * size, f)
    return out


def footprint(sprites, scale, shape):
    """Everything that has to be painted out of the meadow: heads and stems, a little wider than they are."""
    m = np.zeros(shape, np.uint8)
    for s, x0, y0, (kind, cx, cy, rad, stem) in sprites:
        if (cx, cy) in COPIES:
            cv2.circle(m, (cx, cy), round(rad * (1.0 if rad > 40 else 1.2)) + 2, 1, -1)
        else:
            a = (s[..., 3] > 6).astype(np.float32)
            a = cv2.resize(a, (round(a.shape[1] / scale), round(a.shape[0] / scale)), interpolation=cv2.INTER_AREA) > .05
            h, w = a.shape
            m[y0:y0 + h, x0:x0 + w] |= a[:shape[0] - y0, :shape[1] - x0].astype(np.uint8)
        if rad > 12:
            cv2.polylines(m, [np.array([(cx, cy)] + stem, np.int32)], False, 1, 7 if rad > 20 else 4)
    return cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)))


def regrow(img, hole, ok, top, seed=5):
    """Grow grass over `hole` from grass elsewhere in the picture at about the same distance (PatchMatch, coarse to fine)."""
    rng = np.random.default_rng(seed)
    img, hole, ok = img[top:].astype(np.float32), hole[top:].astype(bool), ok[top:].astype(bool)
    P = 3
    off = np.stack(np.meshgrid(np.arange(-P, P + 1), np.arange(-P, P + 1), indexing='ij'), -1).reshape(-1, 2)
    nnf = None
    levels = [8, 4, 2, 1]
    for li, f in enumerate(levels):
        h, w = img.shape[0] // f, img.shape[1] // f
        good = (~hole).astype(np.float32)
        clean = cv2.resize((~hole & ok).astype(np.float32), (w, h), interpolation=cv2.INTER_AREA)
        den = cv2.resize(good, (w, h), interpolation=cv2.INTER_AREA)
        I = cv2.resize(img * good[..., None], (w, h), interpolation=cv2.INTER_AREA) / np.maximum(den, 1e-3)[..., None]
        H = cv2.resize(hole.astype(np.float32), (w, h), interpolation=cv2.INTER_AREA) > .01
        OK = (clean > .99) & ~H
        # a source patch must be grass all the way across
        src = cv2.erode(OK.astype(np.uint8), np.ones((2 * P + 1,) * 2, np.uint8), borderValue=0) > 0
        src[:P] = src[-P:] = False; src[:, :P] = src[:, -P:] = False
        pts = np.argwhere(cv2.dilate(H.astype(np.uint8), np.ones((2 * P + 1,) * 2, np.uint8)) > 0)
        pts = pts[(pts[:, 0] >= P) & (pts[:, 0] < h - P) & (pts[:, 1] >= P) & (pts[:, 1] < w - P)]
        index = np.full((h, w), -1); index[pts[:, 0], pts[:, 1]] = np.arange(len(pts))
        cand = np.argwhere(src)
        reach = max(3, 26 // f)
        def near_row(rows):                                               # a random source within reach of the same height
            pick = cand[rng.integers(0, len(cand), len(rows))]
            for _ in range(12):
                bad = np.abs(pick[:, 0] - rows) > reach
                if not bad.any(): break
                pick[bad] = cand[rng.integers(0, len(cand), bad.sum())]
            return pick
        if nnf is None:
            best = near_row(pts[:, 0])
            I[H] = I[best[index[H.nonzero()].clip(0), 0], best[index[H.nonzero()].clip(0), 1]]
        else:
            old, old_pts_index = nnf
            q = np.minimum(pts // 2, np.array(old_pts_index.shape) - 1)
            at = old_pts_index[q[:, 0], q[:, 1]]
            best = np.where(at[:, None] >= 0, old[at.clip(0)] * 2 + pts % 2, -1)
            bad = (best < 0).any(1) | (best[:, 0] >= h) | (best[:, 1] >= w)
            best[bad] = 0
            bad |= ~src[best[:, 0], best[:, 1]]
            best[bad] = near_row(pts[bad, 0])
            inner = index[H.nonzero()]
            has = inner >= 0
            hy, hx = H.nonzero()
            I[hy[has], hx[has]] = I[best[inner[has], 0], best[inner[has], 1]]
        known = np.where(H, .35, 1.)
        def cost(sel, b):
            c = np.zeros(len(sel), np.float32)
            for dy, dx in off:
                p, s = pts[sel], b
                k = known[p[:, 0] + dy, p[:, 1] + dx]
                c += k * ((I[p[:, 0] + dy, p[:, 1] + dx] - I[s[:, 0] + dy, s[:, 1] + dx]) ** 2).sum(1)
            return c + ((pts[sel][:, 0] - b[:, 0]) * f) ** 2 * 6.
        for it in range([6, 4, 2, 2][li]):
            everyone = np.arange(len(pts))
            c = cost(everyone, best)
            for sweep in range(2):
                for dy, dx in [(0, 1), (0, -1), (1, 0), (-1, 0)]:
                    n = index[(pts[:, 0] + dy).clip(0, h - 1), (pts[:, 1] + dx).clip(0, w - 1)]
                    b = best[n.clip(0)] - (dy, dx)
                    v = (n >= 0) & (b >= 0).all(1) & (b[:, 0] < h) & (b[:, 1] < w)
                    v[v] &= src[b[v][:, 0], b[v][:, 1]]
                    sel = everyone[v]; nc = cost(sel, b[v]); win = nc < c[sel]
                    best[sel[win]] = b[v][win]; c[sel[win]] = nc[win]
                for radius in (w // 2, w // 8, w // 32, 3):
                    b = best + np.stack([rng.integers(-min(radius, reach), min(radius, reach) + 1, len(pts)), rng.integers(-radius, radius + 1, len(pts))], 1)
                    v = (b >= 0).all(1) & (b[:, 0] < h) & (b[:, 1] < w)
                    v[v] &= src[b[v][:, 0], b[v][:, 1]]
                    sel = everyone[v]; nc = cost(sel, b[v]); win = nc < c[sel]
                    best[sel[win]] = b[v][win]; c[sel[win]] = nc[win]
            weight = np.exp(-c / (2 * np.percentile(c, 60) + 1e-3) * 2)
            last = li == len(levels) - 1 and it >= 1
            acc, tot = np.zeros((h, w, 3)), np.zeros((h, w))
            for dy, dx in off:
                if last and max(abs(dy), abs(dx)) > 1: continue           # finish crisp: only the middle of each patch votes
                g = weight * np.exp(-(dy * dy + dx * dx) / 6.)
                yx = (pts[:, 0] + dy, pts[:, 1] + dx)
                np.add.at(acc, yx, g[:, None] * I[best[:, 0] + dy, best[:, 1] + dx])
                np.add.at(tot, yx, g)
            fill = H & (tot > 0)
            I[fill] = acc[fill] / tot[fill][:, None]
        nnf = (best, index)
    soft = np.clip(cv2.GaussianBlur(cv2.dilate(hole.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(np.float32), (0, 0), 1.2) * 1.4, 0, 1)[..., None]
    return np.where(hole[..., None], I, img * (1 - soft) + I * soft)


def pack(sprites, scale, work, width=1536, pad=4):
    """Trim the sprites into one texture. Returns the atlas and the table the hero reads."""
    items = []
    for s, x0, y0, (kind, cx, cy, rad, stem) in sprites:
        ys, xs = np.where(s[..., 3] > 8)
        a, b, c, d = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        items.append((s[c:d, a:b], x0 + a / scale, y0 + c / scale, kind, cx, cy, rad, stem))
    x = y = shelf = 0
    spots = {}
    for i in sorted(range(len(items)), key=lambda i: -items[i][0].shape[0]):
        h, w = items[i][0].shape[:2]
        if x + w + 2 * pad > width:
            x, y, shelf = 0, y + shelf, 0
        spots[i] = (x + pad, y + pad)
        x, shelf = x + w + 2 * pad, max(shelf, h + 2 * pad)
    height = int(np.ceil((y + shelf) / 16) * 16)
    atlas, table = np.zeros((height, width, 4), np.uint8), []
    for i, (s, px, py, kind, cx, cy, rad, stem) in enumerate(items):
        (ax, ay), (h, w) = spots[i], s.shape[:2]
        cell = cv2.copyMakeBorder(s, pad, pad, pad, pad, cv2.BORDER_REPLICATE)
        cell[:pad, :, 3] = cell[-pad:, :, 3] = 0
        cell[:, :pad, 3] = cell[:, -pad:, 3] = 0
        atlas[ay - pad:ay + h + pad, ax - pad:ax + w + pad] = cell
        # the colour of the photographed stem
        line = np.concatenate([np.linspace(p, q, 12) for p, q in zip(stem[:-1], stem[1:])]).round().astype(int)
        line = line[(line[:, 1] < work.shape[0]) & (line[:, 0] < work.shape[1])]
        tone = np.percentile(work[line[:, 1], line[:, 0]], 38, axis=0)[::-1].clip(30, 170)
        table.append({'x': cx, 'y': cy, 'r': rad, 'stem': [list(p) for p in stem[::-1]],
                      'uv': [int(ax), int(ay), int(w), int(h)], 'at': [round(float(v), 1) for v in (px, py, w / scale, h / scale)],
                      'tone': [round(float(v) / 255, 2) for v in tone]})
    return atlas, table
