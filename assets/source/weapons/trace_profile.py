"""Relève le contour d'une arme sur sa photo de profil (Pillow + numpy, hors Blender).

  python trace_profile.py <dossier WP_...> --mask "<expression numpy>" [--rotate auto|<degrés>] [--axis x|y] [--eps 1.5]

--mask : expression avec r, g, b, lum, sat (tableaux 0-255) qui vaut vrai sur l'arme, ex. "(g-r>60)&(b-r>50)".
Écrit dans <dossier>/ref/ : matte.png (masque nettoyé, après rotation), trace.json :
  { "size": [w, h], "outline": [[x, y], ...] contour simplifié (pixels du masque tourné),
    "holes": [[cx, cy, r], ...] trous intérieurs (cercles équivalents), "rotate": angle appliqué,
    "origin": coin du recadrage dans la photo (tournée) }
--axis : sens de la longueur de l'arme dans l'image tournée (x = horizontale, y = verticale) ; le contour est
relevé par tranches perpendiculaires à cet axe (une seule bande pleine par tranche).
"""
import argparse, json, os
from collections import deque
import numpy as np
from PIL import Image, ImageFilter

ap = argparse.ArgumentParser()
ap.add_argument("folder")
ap.add_argument("--mask", required=True)
ap.add_argument("--rotate", default="0")
ap.add_argument("--axis", default="x")
ap.add_argument("--eps", type=float, default=1.5)
ap.add_argument("--min-hole", type=int, default=12, help="surface minimale d'un trou (pixels)")
a = ap.parse_args()

im = Image.open(os.path.join(a.folder, "ref", "photo.png"))
if im.mode == "RGBA":
    bg = Image.new("RGBA", im.size, (255, 255, 255, 255)); bg.alpha_composite(im); im = bg
im = im.convert("RGB")
arr = np.asarray(im).astype(int)
r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
lum, sat = arr.mean(2), arr.max(2) - arr.min(2)
m = eval(a.mask, {"np": np}, dict(r=r, g=g, b=b, lum=lum, sat=sat))
mi = Image.fromarray((m * 255).astype(np.uint8))
mi = mi.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3))


def components(mask):
    lab = np.zeros(mask.shape, int); comps = []
    for y, x in zip(*np.nonzero(mask)):
        if lab[y, x]: continue
        q = deque([(y, x)]); lab[y, x] = len(comps) + 1; pts = []
        while q:
            cy, cx = q.popleft(); pts.append((cy, cx))
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                ny, nx = cy + dy, cx + dx
                if 0 <= ny < mask.shape[0] and 0 <= nx < mask.shape[1] and mask[ny, nx] and not lab[ny, nx]:
                    lab[ny, nx] = len(comps) + 1; q.append((ny, nx))
        comps.append(pts)
    return comps


m = np.asarray(mi) > 0
best = max(components(m), key=len)
m = np.zeros(m.shape, bool)
for y, x in best: m[y, x] = True

# rotation : axe principal de la pièce sur l'horizontale (x) ou la verticale (y)
ang = 0.0
if a.rotate == "auto":
    ys, xs = np.nonzero(m)
    c = np.cov(np.vstack([xs - xs.mean(), ys - ys.mean()]))
    w, v = np.linalg.eigh(c); d = v[:, np.argmax(w)]
    ang = np.degrees(np.arctan2(d[1], d[0]))
    ang = ang if a.axis == "x" else ang - 90
    ang = (ang + 90) % 180 - 90
else:
    ang = float(a.rotate)
if ang:
    mi = Image.fromarray((m * 255).astype(np.uint8)).rotate(ang, resample=Image.BILINEAR, expand=True)
    m = np.asarray(mi) > 127
ys, xs = np.nonzero(m)
origin = [int(xs.min() - 4), int(ys.min() - 4)]   # coin du recadrage dans la photo (tournée)
m = m[ys.min() - 4: ys.max() + 5, xs.min() - 4: xs.max() + 5]
Image.fromarray((m * 255).astype(np.uint8)).save(os.path.join(a.folder, "ref", "matte.png"))

# trous : composantes vides qui ne touchent pas le bord
holes = []
for pts in components(~m):
    ys_, xs_ = zip(*pts)
    if min(ys_) == 0 or min(xs_) == 0 or max(ys_) == m.shape[0] - 1 or max(xs_) == m.shape[1] - 1: continue
    if len(pts) < a.min_hole: continue
    holes.append([round(float(np.mean(xs_)), 1), round(float(np.mean(ys_)), 1), round(float(np.sqrt(len(pts) / np.pi)), 1)])

# contour par tranches
full = m.copy()
if a.axis == "x":
    cols = [x for x in range(m.shape[1]) if m[:, x].any()]
    lo = [(x, int(np.nonzero(m[:, x])[0].min())) for x in cols]
    hi = [(x, int(np.nonzero(m[:, x])[0].max()) + 1) for x in cols]
else:
    rows = [y for y in range(m.shape[0]) if m[y].any()]
    lo = [(int(np.nonzero(m[y])[0].min()), y) for y in rows]
    hi = [(int(np.nonzero(m[y])[0].max()) + 1, y) for y in rows]


def dp(p, eps):
    if len(p) < 3: return p
    A, B = np.array(p[0], float), np.array(p[-1], float); d = B - A; n = np.hypot(*d) or 1
    dist = [abs(d[0] * (A[1] - q[1]) - d[1] * (A[0] - q[0])) / n for q in p]
    i = int(np.argmax(dist))
    if dist[i] > eps: return dp(p[:i + 1], eps)[:-1] + dp(p[i:], eps)
    return [p[0], p[-1]]


outline = dp(lo, a.eps) + dp(hi[::-1], a.eps)
json.dump({"size": [m.shape[1], m.shape[0]], "origin": origin, "rotate": round(ang, 2), "outline": [list(map(int, p)) for p in outline], "holes": holes},
          open(os.path.join(a.folder, "ref", "trace.json"), "w"))
print(a.folder, "taille", m.shape[::-1], "rotation", round(ang, 1), "points", len(outline), "trous", holes)
