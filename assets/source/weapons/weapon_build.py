"""Outils communs pour construire une arme dans Blender à partir de son contour relevé (trace_profile.py).
À charger dans un script de phase après le gabarit du skill blender-image-to-3d :

    exec(open(os.path.join(WEAPONS_DIR, "weapon_build.py")).read())

Repère (le même que le fusil d'assaut) : plaque dans le plan YZ, épaisseur le long de X.
Photo : x -> Y (FORWARD = +1 si l'avant de l'arme est à droite sur la photo, -1 sinon), y -> -Z.
Origine = point de prise (GRIP, en pixels du contour) : c'est là que la main en C tient l'arme.
"""
import json


class Trace:
    def __init__(self, folder, px, grip, forward=1):
        d = json.load(open(os.path.join(folder, "ref", "trace.json")))
        self.outline, self.holes, self.size = d["outline"], d["holes"], d["size"]
        self.px, self.grip, self.fwd = px, grip, forward

    def Y(self, x): return (x - self.grip[0]) * self.px * self.fwd
    def Z(self, y): return (self.grip[1] - y) * self.px
    def L(self, n): return n * self.px          # longueur en pixels -> unités


def clip_y(pts, ymin=None, ymax=None):
    """Garde la partie du polygone entre ymin et ymax (Sutherland-Hodgman sur des droites horizontales)."""
    def clip(poly, keep, cut):
        out = []
        for i, a in enumerate(poly):
            b = poly[(i + 1) % len(poly)]
            ina, inb = keep(a), keep(b)
            if ina: out.append(a)
            if ina != inb:
                t = (cut - a[1]) / (b[1] - a[1])
                out.append((a[0] + t * (b[0] - a[0]), cut))
        return out
    if ymax is not None: pts = clip(pts, lambda p: p[1] <= ymax, ymax)
    if ymin is not None: pts = clip(pts, lambda p: p[1] >= ymin, ymin)
    return pts


def plate(tr, name, pts, thick, x0=None):
    """Plaque au contour pts (pixels), épaisseur thick (unités), centrée sur X = 0 par défaut."""
    x0 = -thick / 2 if x0 is None else x0
    bm = bmesh.new()
    vs = []
    for x, y in pts:
        v = (x0, tr.Y(x), tr.Z(y))
        if not vs or (Vector(v) - vs[-1].co).length > 1e-6:
            vs.append(bm.verts.new(v))
    if (vs[0].co - vs[-1].co).length < 1e-6:
        bm.verts.remove(vs.pop())
    face = bm.faces.new(vs)
    res = bmesh.ops.extrude_face_region(bm, geom=[face])
    top = [g for g in res["geom"] if isinstance(g, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=(thick, 0, 0), verts=top)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return new_mesh_object(name, bm, "LOW")


CUTTERS = []


def hole(tr, ob, cx, cy, r, depth=1.0):
    """Trou rond qui traverse la plaque (depth = 1 : de part en part)."""
    c = cylinder(f"CUT_{ob.name}_{len(CUTTERS)}", tr.L(r), depth, segments=24, axis="X", location=(0, tr.Y(cx), tr.Z(cy)))
    CUTTERS.append(c); boolean(ob, c)


def groove(tr, ob, a, b, width, depth, thick, sides=(-1, 1)):
    """Rainure en creux de a à b (pixels), largeur en pixels, profondeur en unités, sur une ou deux faces."""
    (xa, ya), (xb, yb) = a, b
    lg = math.hypot(xb - xa, yb - ya) * tr.px
    dy, dz = tr.Y(xb) - tr.Y(xa), tr.Z(yb) - tr.Z(ya)
    for s in sides:
        c = box(f"CUT_{ob.name}_{len(CUTTERS)}", (2 * depth, lg, tr.L(width)),
                location=(s * thick / 2, (tr.Y(xa) + tr.Y(xb)) / 2, (tr.Z(ya) + tr.Z(yb)) / 2),
                rotation=(math.atan2(dz, dy), 0, 0))
        CUTTERS.append(c); boolean(ob, c)


def lathe_z(tr, name, prof, segments=16):
    """Pièce ronde d'axe vertical : prof = [(rayon en unités, y en pixels), ...] de haut en bas."""
    pts = [(r, tr.Z(y)) for r, y in prof]
    ob = profile_spin(name, pts, steps=segments)
    return ob


def finish(ob, mat, bevel_w=0.0, smooth=False):
    if bevel_w:
        bevel(ob, width=bevel_w, segments=2, angle_limit=40, harden=False)
    apply_all_modifiers(ob)
    if smooth:
        shade_smooth(ob)
    assign(ob, mat)
    return ob


def remove_cutters():
    for c in CUTTERS:
        if c.name in bpy.data.objects:
            bpy.data.objects.remove(c, do_unlink=True)
    CUTTERS.clear()


def cut_poly(tr, ob, pts, depth=1.0, x=0.0):
    """Découpe le contour pts (pixels) à travers la plaque (depth = 1 : de part en part), centré sur X = x."""
    c = plate(tr, f"CUT_{ob.name}_{len(CUTTERS)}", pts, depth, x0=x - depth / 2)
    CUTTERS.append(c); boolean(ob, c)


def mirror_x(pts, cx):
    """Symétrique gauche-droite d'un contour (pixels) autour de la colonne cx."""
    return [(2 * cx - x, y) for x, y in reversed(pts)]
