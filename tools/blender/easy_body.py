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
ARM_IN = 4.2              # mm : profondeur du pion d'epaule dans le torse
BUDGET = {"Body_V2": 2400, "Legs_V2": 1800, "Legs_with_Boots": 2600, "Arm_V2": 900, "Hand_V2": 700, "Head_V2": 2200}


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
    hits = []
    for i in range(50):
        y = lo.y + (hi.y - lo.y) * (i + 0.5) / 50
        for j in range(50):
            z = lo.z + (hi.z - lo.z) * (0.35 + 0.65 * (j + 0.5) / 50)
            o = Vector((hi.x + 1 if side > 0 else lo.x - 1, y, z))
            loc, n, idx, dist = bvh.ray_cast(o, Vector((-side, 0, 0)))
            if loc is None:
                continue
            hits.append((y, z, dist - 1, loc.x))
    depths = sorted(h[2] for h in hits)
    med = depths[len(depths) // 2]
    deep = [h for h in hits if h[2] > med + 2.5 * K]
    surf = [h for h in hits if abs(h[2] - med) < 1.0 * K]
    cy = sum(h[0] for h in deep) / len(deep)
    cz = sum(h[1] for h in deep) / len(deep)
    near = [h for h in surf if math.hypot(h[0] - cy, h[1] - cz) < 5 * K] or surf
    sx = sum(h[3] for h in near) / len(near)
    return cy, cz, sx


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
    make("Head", head, [MATS["Head"]], "head", parts, collection, uv=cyl_uv(bulb_bottom, HEAD_TOP))

    # ---------------------------------------------------------------- torse
    body = decimate(load(P("Body_V2")), BUDGET["Body_V2"])
    xf(body, Matrix.Scale(K, 4))
    lo, hi = box(body)
    neck = centroid(v for v in body.verts if v.co.z > hi.z - 1.5 * K)
    move(body, (-neck.x, -neck.y, bulb_bottom + 0.6 * K - hi.z))
    lo, hi = box(body)
    hy, hz, hx = side_hole(body, +1)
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
        # pions de hanche sous le trou du cou, pieds au sol
        move(bm, (-(lo.x + hi.x) / 2, -pin.y + hy * 0.0, -lo.z))
        lo, hi = box(bm)
        pin = pin_of(bm)
        out = {}
        for side, s in (("L", 1), ("R", -1)):
            half = bm.copy()
            geom = list(half.verts) + list(half.edges) + list(half.faces)
            bmesh.ops.bisect_plane(half, geom=geom, plane_co=(0, 0, 0), plane_no=(s, 0, 0), clear_inner=True)
            bmesh.ops.holes_fill(half, edges=[e for e in half.edges if e.is_boundary], sides=0)
            ankle = ankle_mm * K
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
    # le bras pend un peu en biais dans le STL : on le redresse autour de l'epaule pour qu'il longe le corps
    xf(arm, Matrix.Translation(peg) @ Matrix.Rotation(math.radians(ARM_TILT), 4, "Y") @ Matrix.Translation(-peg))
    lo, hi = box(arm)
    peg = centroid(v for v in arm.verts if v.co.x < lo.x + 1.5 * K)
    move(arm, (hx - ARM_IN * K - lo.x, hy - peg.y, hz - peg.z))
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
    move(hand, (hx2 - hpeg.x, hy2 - hpeg.y, hz2 + 3.5 * K - hi.z))
    hand_r = mirror_x(hand)
    make("Hand.L", hand, [MATS["Skin"]], "hand.L", parts, collection)
    make("Hand.R", hand_r, [MATS["Skin"]], "hand.R", parts, collection)
    return J
