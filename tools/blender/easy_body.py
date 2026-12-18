"""
Assemble le corps "Easy Articulated Playmobil 2.0" (MadSoul3D, CC BY-NC-SA, thingiverse.com/thing:2741512)
a partir des STL d'impression (pieces a plat, a l'envers, non assemblees) et le cale sur le squelette du jeu.

Toutes les pieces sont a l'echelle 1:1 (mm) : on les met a l'echelle K pour que la tete fasse le meme
diametre que l'ancienne tete du jeu (0.212), ainsi coiffures, chapeaux et barbes restent compatibles.
Les articulations sont MESUREES sur la geometrie (trous d'epaule du torse, pions de hanche, douilles des poignets).
"""
import bpy, bmesh, math, os
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

K = 0.212 / 16.0          # mm -> unites du jeu (tete Easy = 16 mm de diametre)
HEAD_TOP = 0.94           # haut de la tete (aligne sur les coiffures/chapeaux du jeu)
ARM_TILT = 9.0            # degres : ramene le bras le long du torse
ARM_GAP = 0.25            # mm : jeu entre la face interieure du bras et le flanc du torse
WRIST_IN = 5.5            # mm : longueur du pion de la main enfoncee dans la manche
PIN_ABOVE_HEM = 3.0       # mm : le bas des pions de hanche se cache au-dessus de l'ourlet (le torse est creux)
BUDGET = {"Body_V2": 2400, "Legs_V2": 1800, "Legs_with_Boots": 2600, "Arm_V2": 900, "Hand_V2": 700, "Head_V2": 99999}


def load(path):
    before = set(bpy.data.objects)
    bpy.ops.wm.stl_import(filepath=path)
    ob = [o for o in bpy.data.objects if o not in before][0]
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.transform(ob.matrix_world)
    me = ob.data
    bpy.data.objects.remove(ob, do_unlink=True)
    bpy.data.meshes.remove(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.005)
    return bm


def decimate(bm, target):
    tris = sum(len(f.verts) - 2 for f in bm.faces)
    if tris <= target:
        return bm
    me = bpy.data.meshes.new("tmp")
    bm.to_mesh(me)
    ob = bpy.data.objects.new("tmp", me)
    bpy.context.scene.collection.objects.link(ob)
    mod = ob.modifiers.new("d", "DECIMATE")
    mod.ratio = target / tris
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    nb = bmesh.new()
    nb.from_mesh(ev.to_mesh())
    ev.to_mesh_clear()
    bpy.data.objects.remove(ob, do_unlink=True)
    bpy.data.meshes.remove(me)
    bm.free()
    return nb


def xf(bm, M):
    bmesh.ops.transform(bm, matrix=M, verts=bm.verts)


def move(bm, d):
    xf(bm, Matrix.Translation(Vector(d)))


def box(bm):
    lo = Vector((min(v.co.x for v in bm.verts), min(v.co.y for v in bm.verts), min(v.co.z for v in bm.verts)))
    hi = Vector((max(v.co.x for v in bm.verts), max(v.co.y for v in bm.verts), max(v.co.z for v in bm.verts)))
    return lo, hi


def centroid(vs):
    vs = list(vs)
    return sum((v.co for v in vs), Vector()) / max(1, len(vs))


def mirror_x(bm):
    nb = bm.copy()
    xf(nb, Matrix.Diagonal((-1, 1, 1, 1)))
    bmesh.ops.reverse_faces(nb, faces=nb.faces)
    return nb


def side_hole(bm, side):
    """Trou d'epaule sur le flanc (side=+1 : +X). Rayons tires de l'exterieur : la ou ils s'enfoncent loin = le trou."""
    bvh = BVHTree.FromBMesh(bm)
    lo, hi = box(bm)
    hits, through = [], []
    for i in range(50):
        y = lo.y + (hi.y - lo.y) * (i + 0.5) / 50
        for j in range(50):
            z = lo.z + (hi.z - lo.z) * (0.35 + 0.65 * (j + 0.5) / 50)
            o = Vector((hi.x + 1 if side > 0 else lo.x - 1, y, z))
            loc, n, idx, dist = bvh.ray_cast(o, Vector((-side, 0, 0)))
            if loc is None:
                through.append((y, z))  # traverse tout le corps : soit le trou d'epaule (traversant), soit a cote
                continue
            hits.append((y, z, dist - 1, loc.x))
    depths = sorted(h[2] for h in hits)
    med = depths[len(depths) // 2]
    # le trou de l'Easy body traverse le torse de part en part : les rayons qui ne touchent rien ET sont entoures
    # de surface (pas au bord de la silhouette) sont le trou.
    ys = [h[0] for h in hits]
    def inside(y, z):
        row = [h[0] for h in hits if abs(h[1] - z) < 1e-6]
        return row and min(row) < y < max(row)
    deep = [(y, z, 0, 0) for (y, z) in through if inside(y, z)]
    if not deep:
        deep = [h for h in hits if h[2] > med + 2.5 * K]
    surf = [h for h in hits if abs(h[2] - med) < 1.0 * K]
    cy = sum(h[0] for h in deep) / len(deep)
    cz = sum(h[1] for h in deep) / len(deep)
    near = [h for h in surf if math.hypot(h[0] - cy, h[1] - cz) < 5 * K] or surf
    sx = sum(h[3] for h in near) / len(near)
    return cy, cz, sx


def sculpted_face(bm, z0):
    """Repere les creux du visage (yeux + sourire) : faces nettement sous la surface locale de la tete.
    Leur material_index passe a 1 (encre). Retourne les centres des yeux (angle, z) pour aligner lunettes, cils..."""
    # pour chaque sommet : rayon de la tete a la MEME hauteur (fine bande de z) dans une fenetre de +-3.5 mm autour de lui.
    # Les facettes ont leurs sommets sur la surface : seul un vrai creux (yeux, sourire) a tous ses sommets en dessous.
    zstep = 0.15 * K
    rows = {}
    for v in bm.verts:
        a = math.atan2(v.co.x, -v.co.y)
        rows.setdefault(int(v.co.z // zstep), []).append((a, math.hypot(v.co.x, v.co.y)))
    win = 3.5 / 8.0  # radians (~3.5 mm sur une tete de 8 mm de rayon)
    deficit_v = {}
    for v in bm.verts:
        a = math.atan2(v.co.x, -v.co.y)
        r = math.hypot(v.co.x, v.co.y)
        row = rows.get(int(v.co.z // zstep), [])
        ref = max((rr for aa, rr in row if abs(aa - a) < win), default=r)
        deficit_v[v] = ref - r
    info = []
    for f in bm.faces:
        c = f.calc_center_median()
        a = math.atan2(c.x, -c.y)
        info.append((f, c, a, sum(deficit_v[v] for v in f.verts) / len(f.verts)))
    eyes = []
    zt = max(v.co.z for v in bm.verts)
    for f, c, a, deficit in info:
        if abs(a) > math.radians(58) or c.z < z0 + 1.0 * K or c.z > zt - 3.5 * K:
            continue
        if deficit > 0.1 * K:
            f.material_index = 1
            eyes.append((c, a))
    # yeux = creux au-dessus du milieu de la hauteur du visage, de chaque cote
    zmid = sorted(c.z for c, a in eyes)[len(eyes) // 2] if eyes else 0
    out = {}
    for side, sg in (("L", 1), ("R", -1)):
        pts = [(c, a) for c, a in eyes if c.z > zmid and a * sg > 0.12]
        if pts:
            out[side] = (sum(a for c, a in pts) / len(pts), sum(c.z for c, a in pts) / len(pts))
    print("FACE ink faces", len(eyes), "eyes (angle rad, z)", out)
    return out


def make(name, bm, mats, bone, parts, collection, uv=None, mat_fn=None):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if mat_fn:
        for f in bm.faces:
            f.material_index = mat_fn(f.calc_center_median())
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m)
    me.shade_smooth()
    try:
        me.set_sharp_from_angle(angle=math.radians(48))
    except Exception:
        pass
    ob = bpy.data.objects.new(name, me)
    collection.objects.link(ob)
    if uv:
        uv(me)
    parts.append((ob, bone))
    return ob


def build(src, MATS, cyl_uv, parts, collection):
    P = lambda n: os.path.join(src, n + ".stl")
    J = {}

    # ---------------------------------------------------------------- tete (imprimee a l'envers)
    head = decimate(load(P("Head_V2")), BUDGET["Head_V2"])
    xf(head, Matrix.Rotation(math.pi, 4, "Y"))
    xf(head, Matrix.Scale(K, 4))
    lo, hi = box(head)
    axis = centroid(v for v in head.verts if v.co.z > hi.z - 2 * K)
    move(head, (-axis.x, -axis.y, HEAD_TOP - hi.z))
    bulb_bottom = min(v.co.z for v in head.verts if math.hypot(v.co.x, v.co.y) > 4.2 * K)
    J["head"] = (0, 0, bulb_bottom)
    ink = sculpted_face(head, bulb_bottom)
    make("Head", head, [MATS["Head"], MATS["Ink"]], "head", parts, collection, uv=cyl_uv(bulb_bottom, HEAD_TOP),
         mat_fn=None)
    J["face"] = ink
    # position des yeux sculptes dans la texture du visage (u, et y canvas 0 = haut de la tete) -> src/look.js
    print("FACE UV", {k: (round(a_ / (2 * math.pi) + 0.5, 4), round(1 - (z - bulb_bottom) / (HEAD_TOP - bulb_bottom), 4))
                      for k, (a_, z) in ink.items()})

    # ---------------------------------------------------------------- torse
    body = decimate(load(P("Body_V2")), BUDGET["Body_V2"])
    xf(body, Matrix.Scale(K, 4))
    lo, hi = box(body)
    neck = centroid(v for v in body.verts if v.co.z > hi.z - 1.5 * K)
    move(body, (-neck.x, -neck.y, bulb_bottom + 0.6 * K - hi.z))
    lo, hi = box(body)
    hy, hz, hx = side_hole(body, +1)
    torso_pts = [v.co.copy() for v in body.verts if v.co.x > 0]
    J["torso"] = (lo.z, hi.z)
    J["spine"] = (0, 0, lo.z + (hi.z - lo.z) * 0.25)
    make("Torso", body, [MATS["Torso"]], "spine", parts, collection,
         uv=cyl_uv(lo.z, hi.z, sx=(hi.x - lo.x) / 2, sy=(hi.y - lo.y) / 2, cy=(hi.y + lo.y) / 2))

    # ---------------------------------------------------------------- jambes (une piece) -> coupees en deux
    def legs(fname, prefix, ankle_mm):
        bm = decimate(load(P(fname)), BUDGET[fname])
        xf(bm, Matrix.Scale(K, 4))
        lo, hi = box(bm)
        def pin_of(bm):   # pions de hanche : sur les cotes, dans le haut (les pieds sont plus larges !)
            lo, hi = box(bm)
            top = [v for v in bm.verts if v.co.z > lo.z + (hi.z - lo.z) * 0.6]
            mx = max(v.co.x for v in top)
            return centroid(v for v in top if v.co.x > mx - 1.0 * K)
        pin = pin_of(bm)
        top = [v for v in bm.verts if v.co.z > lo.z + (hi.z - lo.z) * 0.6]
        mx = max(v.co.x for v in top)
        pin_bottom = min(v.co.z for v in top if v.co.x > mx - 1.0 * K)
        # tout le bloc du haut (pions compris) remonte dans le torse creux, juste au-dessus de l'ourlet
        dz = J["torso"][0] + PIN_ABOVE_HEM * K - pin_bottom
        if "ground" in J:   # variante (bottes) : memes pieds au sol, le surplus remonte dans le torse creux
            dz = J["ground"] - lo.z
        move(bm, (-(lo.x + hi.x) / 2, -pin.y, dz))
        lo, hi = box(bm)
        J.setdefault("ground", lo.z)
        print("LEGS", prefix, "bottom", round(lo.z / K, 2), "mm")
        pin = pin_of(bm)
        out = {}
        for side, s in (("L", 1), ("R", -1)):
            half = bm.copy()
            geom = list(half.verts) + list(half.edges) + list(half.faces)
            bmesh.ops.bisect_plane(half, geom=geom, plane_co=(0, 0, 0), plane_no=(s, 0, 0), clear_inner=True)
            bmesh.ops.holes_fill(half, edges=[e for e in half.edges if e.is_boundary], sides=0)
            ankle = lo.z + ankle_mm * K
            make(f"{prefix}.{side}", half, [MATS["Pants"], MATS["Shoes"]], f"leg.{side}", parts, collection,
                 mat_fn=lambda c: 1 if c.z < ankle else 0)
            out[side] = (s * pin.x, pin.y, pin.z)
        bm.free()
        return out
    J["legs"] = legs("Legs_V2", "Leg", 5.0)
    if os.path.exists(P("Legs_with_Boots")):
        legs("Legs_with_Boots", "LegBoots", 9.5)

    # ---------------------------------------------------------------- bras (a plat, pion vers le bas) -> pendant, pion vers le corps
    arm = decimate(load(P("Arm_V2")), BUDGET["Arm_V2"])
    xf(arm, Matrix.Rotation(math.pi / 2, 4, "Y"))
    xf(arm, Matrix.Scale(K, 4))
    lo, hi = box(arm)
    peg = centroid(v for v in arm.verts if v.co.x < lo.x + 1.5 * K)
    move(arm, (0, hy - peg.y, hz - peg.z))
    # le bras du STL s'ecarte du corps : on le fait pivoter autour du pion pour qu'il suive la pente du flanc du torse,
    # puis on colle la colonne du bras contre le flanc (le pion et le haut de l'epaule rentrent dans le torse).
    z1, z2 = hz - 6 * K, hz - 15 * K
    def arm_x(z): return min(v.co.x for v in arm.verts if abs(v.co.z - z) < 1.0 * K)
    def torso_x(z): return max(p.x for p in torso_pts if abs(p.z - z) < 1.0 * K)
    ang = math.atan2(arm_x(z2) - arm_x(z1), z1 - z2) - math.atan2(torso_x(z2) - torso_x(z1), z1 - z2)
    pivot = Vector((arm_x(z1), hy, hz))
    xf(arm, Matrix.Translation(pivot) @ Matrix.Rotation(ang, 4, "Y") @ Matrix.Translation(-pivot))
    # deux contraintes : la colonne du bras contre le flanc, et la calotte d'epaule (hors pion) contre le flanc
    # au niveau du trou. On prend la plus "rentree" des deux : plus aucun jour entre bras et torse.
    pg = centroid(v for v in arm.verts if v.co.x < min(w.co.x for w in arm.verts) + 1.5 * K)
    cap = min(v.co.x for v in arm.verts if 3.6 * K < math.hypot(v.co.y - pg.y, v.co.z - pg.z) < 6.5 * K
              and v.co.z > hz - 3 * K)
    dx = min(torso_x(z1) + ARM_GAP * K - arm_x(z1), hx + ARM_GAP * K - cap)
    move(arm, (dx, 0, 0))
    print("ARM tilt deg", round(math.degrees(ang), 1), "torso side", round(torso_x(z1), 4))
    if os.environ.get("EASY_DEBUG"):
        print("DBG hx hy hz", hx / K, hy / K, hz / K, "dx", dx / K, "colmn", (torso_x(z1) + ARM_GAP * K - arm_x(z1)) / K)
        for zz in range(-8, 10):
            z = hz + zz * K
            pts = [p for p in torso_pts if abs(p.z - z) < 0.5 * K and abs(p.y - hy) < 3 * K]
            am = [v.co.x for v in arm.verts if abs(v.co.z - z) < 0.5 * K and abs(v.co.y - hy) < 3 * K]
            print("DBG z", zz, "torso maxx", round(max((p.x for p in pts), default=0) / K, 2),
                  "arm minx", round(min(am, default=0) / K, 2))
    lo, hi = box(arm)
    sock = centroid(v for v in arm.verts if v.co.z < lo.z + 1.0 * K)
    J["arm"] = (hx, hy, hz)
    J["hand"] = (sock.x, sock.y, lo.z)
    arm_r = mirror_x(arm)
    make("Arm.L", arm, [MATS["Shirt"]], "arm.L", parts, collection)
    make("Arm.R", arm_r, [MATS["Shirt"]], "arm.R", parts, collection)

    # ---------------------------------------------------------------- mains (a plat) -> pion vers le haut, C vers le bas
    hand = decimate(load(P("Hand_V2")), BUDGET["Hand_V2"])
    M = Matrix(((0, -1, 0, 0), (0, 0, 1, 0), (-1, 0, 0, 0), (0, 0, 0, 1)))
    xf(hand, M)
    xf(hand, Matrix.Scale(K, 4))
    lo, hi = box(hand)
    hpeg = centroid(v for v in hand.verts if v.co.z > hi.z - 1.0 * K)
    hx2, hy2, hz2 = J["hand"]
    move(hand, (hx2 - hpeg.x, hy2 - hpeg.y, hz2 + WRIST_IN * K - hi.z))
    hand_r = mirror_x(hand)
    make("Hand.L", hand, [MATS["Skin"]], "hand.L", parts, collection)
    make("Hand.R", hand_r, [MATS["Skin"]], "hand.R", parts, collection)
    return J
