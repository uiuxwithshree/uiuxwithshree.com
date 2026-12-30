"""Split reference/hero-meadow.png into the layers the hero shader needs.

    python scripts/prepare-meadow.py <debug-dir>

Writes the layers to <debug-dir>, for encode-layers.mjs to turn into public/hero/*.webp, and src/hero/flowers.json.
The grass behind the flowers is kept in <debug-dir>/regrown.npz; delete that file to grow it again. Coordinates are pixels of the 1244 x 848 original.
"""
import sys
from pathlib import Path
import cv2
import numpy as np

import flowers as blossoms

ROOT = Path(__file__).resolve().parent.parent
OUT, DBG = ROOT / "public/hero", Path(sys.argv[1])
SCALE = 2520 / 1244            # 1440 CSS px at the 1.75 pixel-ratio cap
TOP = 488                      # first row of the plate
src = cv2.imread(str(ROOT / "reference/hero-meadow.png")).astype(np.float32)
H, W = src.shape[:2]
yy, xx = np.mgrid[:H, :W].astype(np.float32)


def poly(points, blur=0.45):
    """Antialiased polygon matte, supersampled 8x."""
    p = np.array(points, np.float32)
    x0, y0 = np.floor(p.min(0)).astype(int) - 3
    x1, y1 = np.ceil(p.max(0)).astype(int) + 3
    m = np.zeros(((y1 - y0) * 8, (x1 - x0) * 8), np.uint8)
    cv2.fillPoly(m, [np.round((p - (x0, y0)) * 8).astype(np.int32)], 255)
    m = cv2.resize(m, (x1 - x0, y1 - y0), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    full = np.zeros((H, W), np.float32)
    ya, xa = max(y0, 0), max(x0, 0)
    part = cv2.GaussianBlur(m, (0, 0), blur)[ya - y0:, xa - x0:][:H - ya, :W - xa]
    full[ya:ya + part.shape[0], xa:xa + part.shape[1]] = part
    return full


# ---------------------------------------------------------------- repair the grass behind butterflies
def clone(img, box, dx, dy, matte):
    """Copy the area at box+(dx,dy) over box, through a soft matte, matching local brightness."""
    x0, y0, x1, y1 = box
    a = matte[y0:y1, x0:x1, None]
    patch = img[y0 + dy:y1 + dy, x0 + dx:x1 + dx].copy()
    old = img[y0:y1, x0:x1]
    ring = (a[..., 0] < 0.05) & (old[..., 1] > old[..., 0] + 40) & (patch[..., 1] > patch[..., 0] + 40)   # grass only
    # Match tone row by row: the hill gets darker towards the viewer.
    rows = np.full((y1 - y0, 3), np.nan, np.float32)
    for i in range(y1 - y0):
        if ring[i].sum() > 6:
            rows[i] = np.median(old[i][ring[i]], 0) - np.median(patch[i][a[i, :, 0] > 0.02] if (a[i, :, 0] > 0.02).sum() > 6 else patch[i][ring[i]], 0)
    if np.isfinite(rows[:, 0]).any():
        for c in range(3):
            ok = np.isfinite(rows[:, c])
            rows[:, c] = np.interp(np.arange(len(rows)), np.arange(len(rows))[ok], rows[ok, c])
        patch += cv2.blur(rows, (1, 15))[:, None] * 0.85
    img[y0:y1, x0:x1] = img[y0:y1, x0:x1] * (1 - a) + patch * a


def soft(points, grow):
    m = (poly(points) > 0.02).astype(np.uint8)
    m = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * grow + 1,) * 2)).astype(np.float32)
    return cv2.GaussianBlur(m, (0, 0), 2.6)


work = src.copy()
B1 = [(140, 539), (150, 543), (163, 560), (172, 580), (182, 583), (182, 592), (170, 602), (155, 611), (140, 616),
      (128, 610), (120, 595), (120, 582), (129, 572), (131, 556)]
B4 = [(738, 517), (748, 527), (758, 547), (768, 556), (773, 567), (770, 582), (762, 594), (748, 594), (730, 590),
      (718, 584), (709, 580), (708, 573), (715, 568), (716, 548), (725, 528)]
clone(work, (106, 528, 200, 626), 770, 4, np.maximum(soft(B1, 3), soft([(180, 570), (200, 566), (200, 582), (180, 588)], 1)))
clone(work, (690, 552, 790, 612), 160, 2, np.maximum(soft(B4, 3), soft([(690, 566), (710, 566), (710, 576), (690, 576)], 1)))

# The daisy under the second butterfly was half hidden: set a whole one in its place.
hsv = cv2.cvtColor(src.astype(np.uint8), cv2.COLOR_BGR2HSV).astype(int)
dx0, dy0, dx1, dy1 = 532, 599, 580, 640
region = np.zeros((H, W), np.uint8)
sat, val, hue = hsv[..., 1], hsv[..., 2], hsv[..., 0]
region[dy0:dy1, dx0:dx1] = (((sat < 75) & (val > 165)) | ((hue < 29) & (sat > 90) & (val > 170)))[dy0:dy1, dx0:dx1]
region = cv2.morphologyEx(region, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
n, lab, st, _ = cv2.connectedComponentsWithStats(region)
region = (lab == 1 + np.argmax(st[1:, cv2.CC_STAT_AREA])).astype(np.float32)
a = cv2.GaussianBlur(region, (0, 0), 0.7)[dy0:dy1, dx0:dx1, None]
tx, ty = 726 - 557, 596 - 617
clone(work, (696, 580, 760, 612), 333, 10, soft([(700, 588), (712, 584), (740, 590), (751, 601), (735, 609), (715, 607), (702, 598)], 2))
t = work[dy0 + ty:dy1 + ty, dx0 + tx:dx1 + tx]
t[:] = t * (1 - a) + src[dy0:dy1, dx0:dx1] * a

# ---------------------------------------------------------------- matte: horizon, then flowers above it
green = np.minimum(work[..., 1] - work[..., 0], (work[..., 1] - work[..., 2]) * 1.6)   # high in grass only
hz = np.full(W, np.nan)
for x in range(W):
    col = cv2.GaussianBlur(green[528:660, x:x + 1], (1, 5), 0)[:, 0]
    hit = np.where((col[:-8] > 30) & (np.array([col[i:i + 8].min() for i in range(len(col) - 8)]) > 22))[0]
    if len(hit):
        hz[x] = 528 + hit[0]
for a0, a1 in [(112, 205), (214, 312), (385, 486), (466, 540), (625, 780), (1020, 1140)]:
    hz[a0:a1] = np.nan
good = ~np.isnan(hz)
med = np.array([np.nanmedian(hz[max(0, x - 12):x + 13]) if good[max(0, x - 12):x + 13].any() else np.nan for x in range(W)])
hz[np.abs(hz - med) > 3] = np.nan
good = ~np.isnan(hz)
hz = np.interp(np.arange(W), np.arange(W)[good], hz[good])
hz = cv2.GaussianBlur(np.pad(hz, 30, mode="edge")[None].astype(np.float32), (0, 0), 7)[0, 30:-30]
s = np.clip((yy - (hz[None] - 1.0)) / 5.0, 0, 1)
ground = s * s * (3 - 2 * s)

petals = [
    [(1053, 513), (1058, 508), (1063, 506), (1068, 508), (1073, 515), (1076, 521), (1070, 526), (1063, 524), (1058, 520)],
    [(1077, 519), (1079, 510), (1082, 506), (1085, 509), (1086, 518)],
    [(1087, 519), (1090, 504), (1093, 498), (1097, 495.5), (1101, 497), (1104, 497), (1104, 501), (1101, 508), (1098, 520)],
    [(1097, 519), (1102, 507), (1108, 499), (1113, 496.5), (1115, 498), (1113, 503), (1106, 512), (1100, 521)],
    [(1099, 521), (1108, 510), (1117, 502), (1123, 500), (1126, 501), (1123, 506), (1115, 513), (1106, 519), (1100, 524)],
    [(1099, 525), (1108, 518), (1118, 512), (1128, 508.5), (1133, 509), (1130, 513), (1120, 519), (1110, 524), (1100, 529)],
    [(1099, 528), (1110, 525), (1120, 523.7), (1129, 526), (1126, 528.3), (1115, 530), (1100, 532)],
    [(1098, 530), (1110, 532.5), (1120, 536.5), (1125, 541), (1126, 544.5), (1121, 544), (1110, 541), (1098, 538)],
    [(1088, 537), (1099, 534), (1101, 545), (1101, 553), (1100, 564), (1096, 567.5), (1092, 566), (1086, 560), (1082, 552), (1079, 539)],
    [(1071, 539), (1081, 539), (1076, 546), (1070.5, 551), (1068, 557), (1065.5, 559), (1065.5, 553), (1068, 546)],
    [(1068, 526), (1055, 528.5), (1040, 528), (1034, 530), (1030, 534), (1036, 536.5), (1035, 540), (1029, 542), (1025, 545.5),
     (1031, 547.5), (1042, 545), (1044, 549), (1053, 546.5), (1052, 550.5), (1060, 546), (1072, 540)],
    [(1067, 529), (1058, 527), (1050, 526), (1044, 523), (1043, 520.5), (1048, 520), (1056, 521.5), (1067, 526)],
]
flowers = np.zeros((H, W), np.float32)
for p in petals:
    flowers = np.maximum(flowers, poly(p))
disc = np.zeros((H, W), np.uint8)
cv2.ellipse(disc, (1082, 529), (20, 12), -12, 0, 360, 255, -1, cv2.LINE_AA)
flowers = np.maximum(flowers, cv2.GaussianBlur(disc.astype(np.float32) / 255, (0, 0), 0.6))
flowers = np.maximum(flowers, poly([(1086, 558), (1091, 558), (1094, 580), (1089, 580)]))
left_daisy = np.clip((src[..., 2] - 178) / 50, 0, 1)      # petals are far redder than the sky between them
flowers = np.maximum(flowers, left_daisy * poly([(222, 565), (223, 560), (226, 557), (232, 556), (237, 553.5), (242, 554), (246, 560), (252, 562),
                                    (257, 561), (261, 563), (262, 567), (270, 573), (276, 582), (222, 582)]))

# The violet cornflower: colour matte against the sky behind it.
box = np.s_[534:606, 384:488]
b, g, r = [src[box][..., i] for i in range(3)]
chroma = np.maximum(np.clip((182 - g) / 34, 0, 1), np.clip((r - g + 16) / 16, 0, 1))                    # sky and cloud are above 190 in green, petals below 150
stem = poly([(424, 582), (441, 582), (439, 600), (434, 606), (427, 606), (426, 598)])[box]
not_wing = (hsv[..., 0][box] > 60) | (yy[box] > 575)
flowers[box] = np.maximum(flowers[box], np.maximum(chroma * not_wing * ((xx[box] < 466) | (yy[box] > 557)) * (xx[box] < 482), stem))

alpha = np.maximum(ground, flowers)

# ---------------------------------------------------------------- lift every flower off the meadow, and grow grass behind it
sprites = blossoms.cut(work, {"flowers": flowers, "ground": ground}, SCALE)
hole = blossoms.footprint(sprites, SCALE, (H, W))
b, g, r = [work[..., i] for i in range(3)]
grassy = (ground > 0.96) & (g - r > -4) & (g - b > 8)
key = np.array([hole.sum(), np.flatnonzero(hole).sum(), int(work.sum())], np.float64)
cache = DBG / "regrown.npz"
if cache.exists() and np.array_equal(np.load(cache)["key"], key):
    bare = np.load(cache)["bare"]
else:
    bare = work.copy()
    bare[520:] = blossoms.regrow(work, hole, grassy, 520)
    np.savez(cache, bare=bare, key=key)

# Pull edge colour outwards from solid pixels, so no sky is left in the soft edge of the hill.
alpha = ground
solid = alpha > 0.93
k = np.clip((alpha - 0.80) / 0.2, 0, 1)[..., None]
colour = blossoms.bleed(bare, solid) * (1 - k) + bare * k
depth = np.clip((yy - hz[None]) / (H - hz[None]), 0, 1).astype(np.float32)    # 0 at the horizon, 1 at the bottom edge

# ---------------------------------------------------------------- write the plate, the depth map and the flowers
def up(img, interp=cv2.INTER_LANCZOS4, scale=SCALE):
    return cv2.resize(img, None, fx=scale, fy=scale, interpolation=interp)

plate = up(colour[TOP:])
plate = np.clip(plate + (plate - cv2.GaussianBlur(plate, (0, 0), 1.5)) * 0.6, 0, 255)
al = np.clip(up(alpha[TOP:].astype(np.float32), cv2.INTER_CUBIC), 0, 1)
rgba = np.dstack([plate, al * 255]).round().astype(np.uint8)
cv2.imwrite(str(DBG / "plate.png"), rgba)
cv2.imwrite(str(DBG / "depth.png"), (cv2.resize(depth[TOP:], None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA) * 255).round().astype(np.uint8))
import json
atlas, table = blossoms.pack(sprites, SCALE, work)
cv2.imwrite(str(DBG / "flowers.png"), atlas)
(ROOT / "src/hero/flowers.json").write_text("[\n" + ",\n".join(json.dumps(f, separators=(",", ":")) for f in table) + "\n]\n")
np.savetxt(DBG / "horizon.txt", hz[::62], fmt="%.1f")

# ---------------------------------------------------------------- butterfly wing, laid flat along the body axis
WING = [(717, 575), (714.5, 562), (716.5, 550), (720.5, 538), (726.5, 528.5), (733, 522), (738, 519.8), (743, 522.5), (749, 530.5),
        (754.5, 540), (757.3, 548), (757, 551.6), (763, 553), (767.5, 557.5), (770.6, 566), (769.6, 577), (766.6, 585), (761.5, 591.5),
        (755.5, 593), (745, 591.5), (735, 588), (726, 583)]
wa = poly(WING, 0.35)
ws = (wa > 0.9).astype(np.uint8)
_, wi = cv2.distanceTransformWithLabels(1 - ws, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
wl = np.zeros((wi.max() + 1, 3), np.float32)
wl[wi[ws > 0]] = src[ws > 0]
wc = wl[wi]
N, px = 256, 72 / 256                                      # texture covers u -30..42, v 0..72
u, v = np.meshgrid(-30 + (np.arange(N) + .5) * px, 72 - (np.arange(N) + .5) * px)
mx = (720 + u * 0.768 + v * 0.640).astype(np.float32)
my = (579 + u * 0.640 - v * 0.768).astype(np.float32)
wrgb = cv2.remap(wc, mx, my, cv2.INTER_LANCZOS4)
wal = cv2.remap(wa, mx, my, cv2.INTER_CUBIC)
cv2.imwrite(str(DBG / "wing.png"), np.dstack([np.clip(wrgb, 0, 255), np.clip(wal, 0, 1) * 255]).round().astype(np.uint8))

# ---------------------------------------------------------------- clouds, as density only so the shader can light them
red = src[..., 2]
base = cv2.GaussianBlur(cv2.erode(cv2.GaussianBlur(red, (0, 0), 3), np.ones((61, 61))), (0, 0), 22)
dens = np.clip((red - base - 14) / np.maximum(238 - base, 40), 0, 1)
dens = np.clip((dens - 0.10) / 0.9, 0, 1)
sunfade = np.clip((np.hypot(xx - 243, yy - 97) - 44) / 46, 0, 1)
boxes = [(0, 0, 236, 276), (86, 442, 180, 508), (452, 380, 656, 466), (584, 490, 724, 546), (850, 366, 1066, 448)]
atlas = np.zeros((512, 1024), np.float32)
slots = [(0, 0, 440, 512), (448, 0, 300, 210), (448, 224, 280, 136), (736, 224, 280, 136), (448, 368, 568, 140)]
for (x0, y0, x1, y1), (ax, ay, aw, ah) in zip(boxes, slots):
    d = (dens * sunfade)[y0:y1, x0:x1]
    h, w = d.shape
    e = 14
    ex = np.clip(np.minimum(np.arange(w), np.arange(w)[::-1]) / e, 0, 1)
    ey = np.clip(np.minimum(np.arange(h), np.arange(h)[::-1]) / e, 0, 1)
    d = d * (ex[None] * ey[:, None])
    if x0 == 0:                                            # the picture crops this cloud: wear its cut sides away in lumps
        lumps = cv2.GaussianBlur(np.random.default_rng(3).random((h, w)).astype(np.float32), (0, 0), 9)
        lumps = (lumps - lumps.mean()) / lumps.std()
        gx, gy = np.meshgrid(np.arange(w), np.arange(h))
        side = np.minimum(gx / 88.0, gy / 62.0) + lumps * 0.16
        d = d * np.clip((side - 0.22) / 0.62, 0, 1) ** 1.3
    atlas[ay:ay + ah, ax:ax + aw] = cv2.resize(d.astype(np.float32), (aw, ah), interpolation=cv2.INTER_CUBIC)
cv2.imwrite(str(DBG / "clouds.png"), (np.clip(atlas, 0, 1) * 255).round().astype(np.uint8))

# ---------------------------------------------------------------- checks at 200%
def on(bg, x0, y0, x1, y1):
    c = rgba[int((y0 - TOP) * SCALE):int((y1 - TOP) * SCALE), int(x0 * SCALE):int(x1 * SCALE)].astype(np.float32)
    k = c[..., 3:] / 255
    return (c[..., :3] * k + np.array(bg, np.float32) * (1 - k)).astype(np.uint8)
crops = [(384, 530, 490, 610), (1020, 490, 1140, 580), (214, 545, 320, 600), (690, 550, 790, 612), (100, 540, 210, 626)]
for name, bg in (("night", (48, 18, 10)), ("dusk", (91, 161, 246))):
    tiles = [cv2.resize(on(bg, *c), (520, 380)) for c in crops]
    tiles.append(cv2.resize(on(bg, 0, 490, 1244, 848), (520, 380)))
    cv2.imwrite(str(DBG / f"check-{name}.png"), np.vstack([np.hstack(tiles[:3]), np.hstack(tiles[3:])]))
print("flowers", len(table), "atlas", atlas.shape, "plate", rgba.shape, "horizon", hz.min().round(1), hz.max().round(1), "daisy px", int(region.sum()))
