"""
Generateur de la figurine OLIBIMTICY (modele original, construit 100 % en code).

Lancer :  blender --background --factory-startup --python tools/blender/build_figure.py -- <sortie.glb> [sortie.blend]

Contenu du GLB :
  - squelette "Rig" : root > hips > spine > head / arm.L > hand.L / arm.R > hand.R ; hips > leg.L / leg.R
    (pieces rigides comme un vrai jouet : chaque mesh est parente a UN os)
  - pieces fixes : Head (UV cylindrique pour le visage dessine en canvas), Neck, Torso (UV pour motifs),
    Hips, Leg.L/R, Shoe.L/R, Arm.L/R, Wrist.L/R, Hand.L/R
  - variantes : Hair_<id>*, Hat_<id>*, Skirt (le jeu affiche ou cache par nom)
  - animations (pistes NLA) : Idle, Walk, Run, Wave, Jump, Sit

Axes Blender : Z haut, face vers -Y. (glTF : Y haut, face vers +Z.) Hauteur totale ~1.0.
"""
import bpy, bmesh, math, sys, os, glob, json, re
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT_GLB = argv[0] if argv else "/tmp/figure.glb"
OUT_BLEND = argv[1] if len(argv) > 1 else None

TAU = math.pi * 2

# ----------------------------------------------------------------------------- scene
for ob in list(bpy.data.objects):
    bpy.data.objects.remove(ob, do_unlink=True)
for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.armatures, bpy.data.actions):
    for d in list(coll):
        coll.remove(d)
scene = bpy.context.scene
scene.render.fps = 24
col = scene.collection

# ----------------------------------------------------------------------------- materials
MATS = {}
def mat(name, rgb):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*rgb, 1)
    bsdf.inputs["Roughness"].default_value = 0.45
    m.diffuse_color = (*rgb, 1)
    MATS[name] = m
    return m

SKIN = (0.93, 0.62, 0.45)
mat("Skin", SKIN); mat("Head", SKIN); mat("Hair", (0.25, 0.10, 0.04))
mat("Shirt", (0.92, 0.92, 0.92)); mat("Torso", (0.92, 0.92, 0.92)); mat("Pants", (0.9, 0.9, 0.9))
mat("Shoes", (0.95, 0.95, 0.95)); mat("Hat", (0.8, 0.15, 0.1)); mat("Skirt", (0.6, 0.2, 0.5)); mat("Ink", (0.16, 0.09, 0.05))
mat("Teeth", (0.94, 0.93, 0.89))   # dents / doublure blanche des masques (objet "*dents*" dans le fichier source)

# ----------------------------------------------------------------------------- mesh helpers
def make_obj(name, bm, material, smooth=True, uv=None):
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    if smooth:
        me.shade_smooth()
    me.materials.append(MATS[material])
    ob = bpy.data.objects.new(name, me)
    col.objects.link(ob)
    if uv:
        uv(me)
    return ob

def bm_from(verts, faces):
    bm = bmesh.new()
    vs = [bm.verts.new(v) for v in verts]
    for f in faces:
        try:
            bm.faces.new([vs[i] for i in f])
        except ValueError:
            pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm

def lathe(profile_fn, segs=40, a0=-math.pi):
    """Surface de revolution fermee. profile_fn(a) -> liste de (r, z) ; meme nombre de points pour tout a.
    Premier et dernier point a r=0 => poles. a=0 = face (-Y)."""
    cols = []
    for i in range(segs):
        a = a0 + TAU * i / segs
        cols.append((a, profile_fn(a)))
    K = len(cols[0][1])
    verts, faces = [], []
    idx = {}
    top = len(verts); verts.append((0, 0, cols[0][1][0][1]))
    for i, (a, prof) in enumerate(cols):
        for k in range(1, K - 1):
            r, z = prof[k]
            idx[i, k] = len(verts)
            verts.append((r * math.sin(a), -r * math.cos(a), z))
    bot = len(verts); verts.append((0, 0, cols[0][1][-1][1]))
    for i in range(segs):
        j = (i + 1) % segs
        faces.append((top, idx[j, 1], idx[i, 1]))
        for k in range(1, K - 2):
            faces.append((idx[i, k], idx[j, k], idx[j, k + 1], idx[i, k + 1]))
        faces.append((idx[i, K - 2], idx[j, K - 2], bot))
    return bm_from(verts, faces)

def revolve_section(section, a0, a1, segs, cx=0, cy=0, cz=0):
    """Balaye une section fermee [(r, z)...] entre les angles a0..a1 (ouvert, avec bouchons)."""
    verts, faces = [], []
    sec_fn = section if callable(section) else (lambda a: section)
    n = len(sec_fn(a0))
    for i in range(segs + 1):
        a = a0 + (a1 - a0) * i / segs
        for r, z in sec_fn(a):
            verts.append((cx + r * math.sin(a), cy - r * math.cos(a), cz + z))
    for i in range(segs):
        for k in range(n):
            k2 = (k + 1) % n
            faces.append((i * n + k, i * n + k2, (i + 1) * n + k2, (i + 1) * n + k))
    faces.append(tuple(range(n))[::-1])
    faces.append(tuple(segs * n + k for k in range(n)))
    return bm_from(verts, faces)

def rounded_box(sx, sy, sz, bevel, segs=4, center=(0, 0, 0), taper_top=1.0, taper_top_y=1.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * sx, v.co.y * sy, v.co.z * sz))
    bmesh.ops.bevel(bm, geom=list(bm.verts) + list(bm.edges), offset=bevel, segments=segs,
                    profile=0.5, affect="EDGES", clamp_overlap=True)
    for v in bm.verts:
        t = (v.co.z / sz) + 0.5
        v.co.x *= 1 + (taper_top - 1) * t
        v.co.y *= 1 + (taper_top_y - 1) * t
        v.co += Vector(center)
    return bm

def capsule(r, length, center, axis=(0, 0, 1), segs=16):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=10, radius=r)
    for v in bm.verts:
        if v.co.z > 0:
            v.co.z += length / 2
        else:
            v.co.z -= length / 2
    rot = Vector((0, 0, 1)).rotation_difference(Vector(axis)).to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=Matrix.Translation(center) @ rot, verts=bm.verts)
    return bm

def sphere(r, center, scale=(1, 1, 1), segs=20):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=segs // 2, radius=r)
    for v in bm.verts:
        v.co = Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2])) + Vector(center)
    return bm

def cyl_uv(z0, z1, cx=0.0, cy=0.0, sx=1.0, sy=1.0):
    """UV cylindrique : u=0.5 face avant (-Y), couture derriere ; v = hauteur."""
    def apply(me):
        uvl = me.uv_layers.new(name="UVMap")
        for poly in me.polygons:
            us = []
            for li in poly.loop_indices:
                co = me.vertices[me.loops[li].vertex_index].co
                x, y = (co.x - cx) / sx, (co.y - cy) / sy
                if abs(x) < 1e-6 and abs(y) < 1e-6:
                    c = poly.center
                    x, y = c.x - cx, c.y - cy
                a = math.atan2(x, -y)  # 0 devant
                us.append(a / TAU + 0.5)
            if max(us) - min(us) > 0.5:
                us = [u + 1 if u < 0.5 else u for u in us]
            for li, u in zip(poly.loop_indices, us):
                co = me.vertices[me.loops[li].vertex_index].co
                uvl.data[li].uv = (u, (co.z - z0) / (z1 - z0))
    return apply

def smoothstep(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)

def ang_from_front(a):
    a = (a + math.pi) % TAU - math.pi
    return abs(a)  # 0 devant, pi derriere

# ----------------------------------------------------------------------------- dimensions
HEAD_Z0, HEAD_Z1, HEAD_R = 0.735, 0.935, 0.106
SHOULDER_Z = 0.672
ARM_X = 0.178
HIP_Z = 0.392
LEG_X = 0.068

PARTS = []  # (obj, bone)

def part(name, bm, material, bone, uv=None, smooth=True):
    ob = make_obj(name, bm, material, smooth=smooth, uv=uv)
    PARTS.append((ob, bone))
    return ob

# ----------------------------------------------------------------------------- body
def head_profile(a):
    return [(0, HEAD_Z0 - 0.002), (0.06, HEAD_Z0), (0.088, HEAD_Z0 + 0.01), (0.101, HEAD_Z0 + 0.028),
            (HEAD_R, HEAD_Z0 + 0.05), (HEAD_R, HEAD_Z0 + 0.1), (HEAD_R, HEAD_Z1 - 0.03),
            (0.101, HEAD_Z1 - 0.008), (0.08, HEAD_Z1), (0, HEAD_Z1 + 0.002)]
part("Head", lathe(head_profile, 48), "Head", "head", uv=cyl_uv(HEAD_Z0, HEAD_Z1))
part("Neck", lathe(lambda a: [(0, 0.70), (0.046, 0.70), (0.046, 0.745), (0, 0.745)], 20), "Skin", "head")
part("Collar", lathe(lambda a: [(0, 0.69), (0.07, 0.69), (0.064, 0.718), (0.054, 0.724), (0, 0.724)], 28), "Shirt", "spine")

# torse : boite arrondie, plus etroite en haut ; ourlet de chemise legerement evase
part("Torso", rounded_box(0.30, 0.165, 0.31, 0.045, 5, center=(0, 0, 0.555), taper_top=0.9, taper_top_y=0.95),
     "Torso", "spine", uv=cyl_uv(0.40, 0.71, sx=0.15, sy=0.0825))
part("Hips", rounded_box(0.272, 0.14, 0.085, 0.03, 3, center=(0, 0.005, 0.405)), "Pants", "hips")

for side, s in (("L", 1), ("R", -1)):
    # jambe : un bloc par jambe, pivot a la hanche (comme un vrai jouet, pas de genou)
    leg = rounded_box(0.104, 0.112, 0.36, 0.032, 4, center=(s * LEG_X, 0.008, 0.225), taper_top=1.2, taper_top_y=1.12)
    part(f"Leg.{side}", leg, "Pants", f"leg.{side}")
    part(f"Shoe.{side}", rounded_box(0.118, 0.2, 0.056, 0.027, 5, center=(s * LEG_X, -0.03, 0.028), taper_top=0.92), "Shoes", f"leg.{side}")

    # bras : manche arrondie, legerement ecartee du corps
    def arm_prof(a):
        return [(0, SHOULDER_Z + 0.04), (0.03, SHOULDER_Z + 0.036), (0.045, SHOULDER_Z + 0.014),
                (0.047, SHOULDER_Z - 0.03), (0.042, 0.50), (0.04, 0.462), (0.03, 0.452), (0, 0.45)]
    arm = lathe(arm_prof, 24)
    bmesh.ops.transform(arm, verts=arm.verts,
                        matrix=Matrix.Translation((s * ARM_X, 0, SHOULDER_Z)) @ Matrix.Rotation(s * math.radians(4), 4, "Y")
                        @ Matrix.Translation((0, 0, -SHOULDER_Z)))
    part(f"Arm.{side}", arm, "Shirt", f"arm.{side}")
    wx = s * (ARM_X + 0.012)
    part(f"Wrist.{side}", capsule(0.022, 0.03, (wx, 0, 0.445)), "Skin", f"hand.{side}")
    # main en C : anneau ouvert vers l'avant-interieur, axe vertical
    sec = []
    for k in range(10):
        t = TAU * k / 10
        sec.append((0.031 + 0.0135 * math.cos(t), 0.026 * math.sin(t)))
    gap_center = math.radians(-35 if s > 0 else 35)  # ouverture vers l'avant, un peu vers le corps
    gap = math.radians(70)
    hand = revolve_section(sec, gap_center + gap / 2, gap_center + TAU - gap / 2, 22, cx=wx, cy=-0.006, cz=0.398)
    part(f"Hand.{side}", hand, "Skin", f"hand.{side}")

# jupe (variante)
part("Skirt", lathe(lambda a: [(0, 0.44), (0.145, 0.44), (0.152, 0.41), (0.18, 0.33), (0.205, 0.255),
                               (0.19, 0.25), (0, 0.25)], 36), "Skirt", "hips")

# ----------------------------------------------------------------------------- cheveux
def hair_profile(bottom, top_z=0.986, r_top=0.088, r_out=0.121, r_bot=0.125, step=True, spikes=0, spike_h=0.0):
    """bottom(a) -> z du bas des cheveux a l'angle a."""
    def prof(a):
        b = bottom(a)
        sp = spike_h * max(0.0, math.cos(spikes * a)) ** 3 if spikes else 0.0
        pts = [(0, top_z + sp * 0.6)]
        if step:  # le 'chapeau' du dessus (marche) comme sur les figurines jouet
            pts += [(0.06, top_z + sp), (r_top, top_z - 0.006 + sp), (r_top + 0.004, top_z - 0.02),
                    (r_out - 0.004, top_z - 0.024), (r_out, top_z - 0.034)]
        else:
            pts += [(0.07, top_z + sp), (0.1, top_z - 0.012 + sp), (r_out - 0.006, top_z - 0.035), (r_out, top_z - 0.06)]
        mid = (top_z - 0.06 + b) / 2
        pts += [(r_out + (r_bot - r_out) * 0.4, mid), (r_bot, b + 0.008), (r_bot - 0.004, b), (HEAD_R + 0.002, b + 0.002),
                (HEAD_R - 0.002, HEAD_Z1 - 0.03), (0.08, HEAD_Z1 + 0.004), (0, HEAD_Z1 + 0.006)]
        return pts
    return prof

def jag(a, n=22, amp=0.012):
    t = (a / TAU * n) % 1.0
    return amp * (abs(t - 0.5) * 2)  # dents triangulaires

def bottom_fn(front, side, back, n=22, amp=0.012, open_face=0.0):
    def f(a):
        d = ang_from_front(a)
        z = front + (side - front) * smoothstep(math.radians(28), math.radians(75), d)
        z += (back - side) * smoothstep(math.radians(100), math.radians(160), d)
        return z - jag(a, n, amp)
    return f

HAIRS = {
    "court":   dict(bottom=bottom_fn(0.885, 0.80, 0.795, n=18, amp=0.017)),
    "long":    dict(bottom=bottom_fn(0.885, 0.70, 0.655, amp=0.008), r_bot=0.132),
    "carre":   dict(bottom=bottom_fn(0.885, 0.775, 0.77, n=30, amp=0.004), r_bot=0.13),
    "herisse": dict(bottom=bottom_fn(0.885, 0.82, 0.80, n=14, amp=0.02), step=False, spikes=7, spike_h=0.05, top_z=0.975),
    "queue":   dict(bottom=bottom_fn(0.885, 0.81, 0.81, n=26, amp=0.008)),
    "chignon": dict(bottom=bottom_fn(0.89, 0.79, 0.79, n=30, amp=0.003), step=False, top_z=0.972),
    "afro":    dict(bottom=bottom_fn(0.88, 0.79, 0.77, n=40, amp=0.006), step=False, top_z=1.02, r_out=0.15, r_bot=0.15),
    "meche":   dict(bottom=lambda a: (0.86 - 0.05 * smoothstep(-0.2, 0.9, -((a + math.pi) % TAU - math.pi)) if ang_from_front(a) < 1.2
                                      else 0.80) - jag(a, 18, 0.01)),
}
for hid, kw in HAIRS.items():
    part(f"Hair_{hid}", lathe(hair_profile(**kw), 56), "Hair", "head")
part("Hair_queue_tail", capsule(0.034, 0.12, (0, 0.135, 0.84), axis=(0, 0.35, -1)), "Hair", "head")
part("Hair_queue_tie", capsule(0.03, 0.0, (0, 0.122, 0.905), axis=(0, 1, 0)), "Hair", "head")
part("Hair_chignon_bun", sphere(0.06, (0, 0.06, 0.985), (1, 1, 0.85)), "Hair", "head")

# ----------------------------------------------------------------------------- chapeaux
part("Hat_casquette", lathe(lambda a: [(0, 1.02), (0.07, 1.015), (0.11, 0.99), (0.128, 0.95), (0.13, 0.925),
                                       (0.124, 0.925), (0, 0.93)], 40), "Hat", "head")
visor = bmesh.new()
vv = []
for i in range(13):
    a = math.radians(-70 + 140 * i / 12)
    for r in (0.12, 0.2):
        vv.append(visor.verts.new((r * math.sin(a) * (1 if r < 0.15 else 0.9), -r * math.cos(a), 0.93 - (r - 0.12) * 0.12)))
for i in range(12):
    visor.faces.new((vv[i * 2], vv[i * 2 + 1], vv[i * 2 + 3], vv[i * 2 + 2]))
bmesh.ops.solidify(visor, geom=list(visor.faces), thickness=0.012)
part("Hat_casquette_visor", visor, "Hat", "head")

part("Hat_haut", lathe(lambda a: [(0, 1.13), (0.095, 1.13), (0.1, 1.12), (0.094, 0.97), (0.175, 0.965),
                                  (0.18, 0.955), (0.175, 0.948), (0.11, 0.95), (0, 0.95)], 40), "Hat", "head")
part("Hat_cowboy", lathe(lambda a: [(0, 1.06 - 0.03 * math.cos(a) ** 2), (0.06, 1.07), (0.1, 1.04), (0.11, 0.965),
                                    (0.21, 0.965 + 0.03 * abs(math.sin(a)) ** 2), (0.215, 0.955 + 0.03 * abs(math.sin(a)) ** 2),
                                    (0.11, 0.95), (0, 0.95)], 48), "Hat", "head")
part("Hat_casque", lathe(lambda a: [(0, 1.035), (0.08, 1.025), (0.125, 0.98), (0.138, 0.93),
                                    (0.14, 0.88 + 0.04 * smoothstep(0.3, 0.9, 1 - ang_from_front(a) / math.pi) * 1.4),
                                    (0.128, 0.88 + 0.05 * smoothstep(0.3, 0.9, 1 - ang_from_front(a) / math.pi) * 1.4),
                                    (0.12, 0.95), (0, 0.96)], 48), "Hat", "head")
part("Hat_bonnet", lathe(lambda a: [(0, 1.04), (0.07, 1.035), (0.115, 1.0), (0.13, 0.94), (0.132, 0.905), (0.126, 0.9),
                                    (0, 0.91)], 40), "Hat", "head")
part("Hat_bonnet_pompon", sphere(0.035, (0, 0, 1.055)), "Hat", "head")

# ----------------------------------------------------------------------------- barbes 3D (couleur des cheveux)
def beard_sec(a):
    d = abs(a)
    top = 0.778 + 0.062 * smoothstep(0.35, 1.3, d)
    bot = 0.722 - 0.022 * (1 - smoothstep(0.0, 0.9, d))
    return [(0.101, top), (0.111, top + 0.003), (0.121, (top + bot) / 2 + 0.01), (0.121, bot + 0.014),
            (0.11, bot), (0.098, bot + 0.012)]
part("Beard_barbe", revolve_section(beard_sec, -1.62, 1.62, 40), "Hair", "head")
part("Beard_moustache", revolve_section(lambda a: [
    (z_r[0], z_r[1] - 0.012 * smoothstep(0.18, 0.46, abs(a))) for z_r in
    [(0.103, 0.797), (0.112, 0.796), (0.118, 0.803), (0.114, 0.812), (0.104, 0.813)]], -0.5, 0.5, 16), "Hair", "head")
part("Beard_bouc", revolve_section(lambda a: [
    (0.101, 0.778), (0.113, 0.777), (0.12, 0.752 - 0.01 * (1 - smoothstep(0, 0.3, abs(a)))),
    (0.112, 0.722 - 0.012 * (1 - smoothstep(0, 0.3, abs(a)))), (0.099, 0.73)], -0.38, 0.38, 14), "Hair", "head")

# ----------------------------------------------------------------------------- pieces externes (STL telecharges)
# Deposer les fichiers dans assets/source/hair|hat|beard/<id>.stl ; reglages optionnels dans assets/source/parts.json :
#   { "hair/boucles.stl": { "rot": [0, 0, 90], "scale": 1.0, "dx": 0, "dy": 0, "dz": 0, "label": "Boucles" } }
SRC = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "assets", "source"))
CFG = json.load(open(os.path.join(SRC, "parts.json"))) if os.path.exists(os.path.join(SRC, "parts.json")) else {}
FIT = {  # largeur visee (X), position : z du haut ou du bas, y de l'avant
    "hair": dict(width=0.258, top=0.99, mat="Hair", prefix="Hair"),
    "hat": dict(width=0.28, bottom=0.915, mat="Hat", prefix="Hat"),
    "beard": dict(width=0.215, top=0.83, mat="Hair", prefix="Beard", front=-0.124),
}
def import_external():
    for kind, fit in FIT.items():
        for path in sorted(glob.glob(os.path.join(SRC, kind, "*.stl")) + glob.glob(os.path.join(SRC, kind, "*.obj"))):
            rel = f"{kind}/{os.path.basename(path)}"
            c = CFG.get(rel, {})
            pid = re.sub(r"[^a-z0-9]", "", os.path.splitext(os.path.basename(path))[0].lower()) or "x"
            before = set(bpy.data.objects)
            if path.endswith(".stl"):
                bpy.ops.wm.stl_import(filepath=path)
            else:
                bpy.ops.wm.obj_import(filepath=path)
            new = [o for o in bpy.data.objects if o not in before and o.type == "MESH"]
            if not new:
                print("IMPORT FAILED", path); continue
            # un objet "*dents*" dans le fichier garde sa place et prend le materiau blanc Teeth ; le reste est ignore
            main = [o for o in new if "dents" not in o.name.lower()][:1] or new[:1]
            keep = main + [o for o in new if "dents" in o.name.lower() and o not in main]
            for extra in [o for o in new if o not in keep]:
                bpy.data.objects.remove(extra, do_unlink=True)
            for o in keep:
                o.data.materials.clear(); o.data.materials.append(MATS["Teeth"] if o not in main else MATS[fit["mat"]])
            ob = main[0]
            if len(keep) > 1:
                with bpy.context.temp_override(active_object=ob, selected_editable_objects=keep):
                    bpy.ops.object.join()
            me = ob.data
            rx, ry, rz = (math.radians(v) for v in c.get("rot", [0, 0, 0]))
            me.transform(ob.matrix_world @ Matrix.Rotation(rx, 4, "X") @ Matrix.Rotation(ry, 4, "Y") @ Matrix.Rotation(rz, 4, "Z"))
            ob.matrix_world = Matrix.Identity(4)
            xs = [v.co.x for v in me.vertices]; ys = [v.co.y for v in me.vertices]; zs = [v.co.z for v in me.vertices]
            real = c.get("real", False)
            k = (EASY_K if real else fit["width"] / max(1e-6, max(xs) - min(xs))) * c.get("scale", 1.0)
            cx, cy = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2
            for v in me.vertices:
                v.co = Vector(((v.co.x - cx) * k, (v.co.y - cy) * k, v.co.z * k))
            zs = [v.co.z for v in me.vertices]; ys = [v.co.y for v in me.vertices]
            if real:   # le plafond interieur de la piece repose sur le haut de la tete reelle
                from mathutils.bvhtree import BVHTree
                bm_ = bmesh.new(); bm_.from_mesh(me)
                bvh = BVHTree.FromBMesh(bm_); bm_.free()
                cxy = Vector((sum(v.co.x for v in me.vertices) / len(me.vertices), sum(v.co.y for v in me.vertices) / len(me.vertices)))
                ceil = []
                rr = 6.0 * EASY_K   # le rebord du haut de la tete est a 6 mm de l'axe
                for ox, oy in ((rr, 0), (-rr, 0), (0, rr), (0, -rr)):
                    o = Vector((cxy.x + ox, cxy.y + oy, max(zs) + 0.01)); hits = []
                    while True:
                        loc, n, i, d = bvh.ray_cast(o, Vector((0, 0, -1)))
                        if loc is None: break
                        hits.append(loc.z); o = loc - Vector((0, 0, 1e-4))
                    if len(hits) >= 2: ceil.append(hits[1])
                inner = sorted(ceil)[len(ceil) // 2] if ceil else max(zs) - 0.02
                dz = HEAD_TOP_REAL + c.get("gap_mm", 0.0) * EASY_K - inner
            else:
                dz = (fit["top"] - max(zs)) if "top" in fit else (fit["bottom"] - min(zs))
            dy = (fit["front"] - min(ys)) if "front" in fit else 0.0
            for v in me.vertices:
                v.co += Vector((c.get("dx", 0), dy + c.get("dy", 0), dz + c.get("dz", 0)))
            # allegement : les fichiers d'impression sont tres lourds
            tris = sum(len(p.vertices) - 2 for p in me.polygons)
            max_tris = c.get("max_tris", 3000)
            if tris > max_tris:
                bm = bmesh.new(); bm.from_mesh(me)
                bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0004)
                bm.to_mesh(me); bm.free()
                mod = ob.modifiers.new("dec", "DECIMATE"); mod.ratio = max_tris / tris
                dg = bpy.context.evaluated_depsgraph_get()
                new_me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
                ob.modifiers.clear(); ob.data = new_me; me = new_me
            me.shade_smooth()
            try:
                me.set_sharp_from_angle(angle=math.radians(40))
            except Exception:
                pass
            if not me.materials: me.materials.append(MATS[fit["mat"]])
            ob.name = me.name = f"{fit['prefix']}_{pid}"
            PARTS.append((ob, "head"))
            print("IMPORTED", path, "->", ob.name, "tris", sum(len(p.vertices) - 2 for p in me.polygons))
# ----------------------------------------------------------------------------- corps Easy Articulated (STL reels)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import easy_body
EASY_K, HEAD_TOP_REAL = easy_body.K, easy_body.HEAD_TOP
JOINTS = {}
EASY_DIR = os.path.join(SRC, "body")
if os.path.exists(os.path.join(EASY_DIR, "Body_V2.stl")):
    PROC = {"Head", "Neck", "Collar", "Torso", "Hips", "Leg.L", "Leg.R", "Shoe.L", "Shoe.R", "Arm.L", "Arm.R",
            "Wrist.L", "Wrist.R", "Hand.L", "Hand.R"}
    for ob, b in [p for p in PARTS if p[0].name in PROC]:
        PARTS.remove((ob, b))
        bpy.data.objects.remove(ob, do_unlink=True)
    JOINTS = easy_body.build(EASY_DIR, MATS, cyl_uv, PARTS, col)
    print("EASY JOINTS", JOINTS)
    # les jambes ont ete remontees sous le torse : on redescend toute la figurine pour que les pieds touchent le sol
    DROP = JOINTS["ground"]

import_external()

if JOINTS:
    for ob, b in PARTS:
        ob.location.z -= DROP
    bpy.context.view_layer.update()
    def _d(p): return (p[0], p[1], p[2] - DROP)
    for k in ("head", "spine", "arm", "hand"):
        JOINTS[k] = _d(JOINTS[k])
    JOINTS["legs"] = {s_: _d(p) for s_, p in JOINTS["legs"].items()}

# ----------------------------------------------------------------------------- squelette
arm_data = bpy.data.armatures.new("Rig")
rig = bpy.data.objects.new("Rig", arm_data)
col.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="EDIT")
eb = arm_data.edit_bones
def bone(name, head, length=0.06, parent=None):
    b = eb.new(name)
    b.head = head
    b.tail = (head[0], head[1], head[2] + length)
    b.roll = 0
    if parent:
        b.parent = eb[parent]
    return b
if JOINTS:   # articulations mesurees sur le corps Easy
    lp = JOINTS["legs"]["L"]
    hip_z = lp[2]
    bone("root", (0, 0, 0), 0.1)
    bone("hips", (0, lp[1], hip_z), 0.05, "root")
    bone("spine", JOINTS["spine"], 0.2, "hips")
    bone("head", JOINTS["head"], 0.2, "spine")
    ax, ay, az = JOINTS["arm"]; hx, hy, hz = JOINTS["hand"]
    for side, s in (("L", 1), ("R", -1)):
        bone(f"arm.{side}", (s * ax, ay, az), 0.06, "spine")
        bone(f"hand.{side}", (s * hx, hy, hz), 0.04, f"arm.{side}")
        bone(f"leg.{side}", JOINTS["legs"][side], 0.05, "hips")
else:
    bone("root", (0, 0, 0), 0.1)
    bone("hips", (0, 0, HIP_Z), 0.05, "root")
    bone("spine", (0, 0, 0.44), 0.2, "hips")
    bone("head", (0, 0, 0.705), 0.2, "spine")
    for side, s in (("L", 1), ("R", -1)):
        bone(f"arm.{side}", (s * ARM_X, 0, SHOULDER_Z), 0.06, "spine")
        bone(f"hand.{side}", (s * (ARM_X + 0.012), 0, 0.445), 0.04, f"arm.{side}")
        bone(f"leg.{side}", (s * LEG_X, 0.005, HIP_Z), 0.05, "hips")
bpy.ops.object.mode_set(mode="OBJECT")

bpy.context.view_layer.update()
for ob, bname in PARTS:
    mw = ob.matrix_world.copy()
    ob.parent = rig
    ob.parent_type = "BONE"
    ob.parent_bone = bname
    bpy.context.view_layer.update()
    ob.matrix_world = mw

# ----------------------------------------------------------------------------- animations
# Tous les os pointent vers +Z avec roll 0 : rotation X negative = vers l'avant (jambe/bras), Z = tourner.
for pb in rig.pose.bones:
    pb.rotation_mode = "XYZ"

R = math.radians
def make_action(name, length, keys):
    """keys: {frame: {bone: (rx, ry, rz) en degres | ('loc', (x,y,z))}}"""
    act = bpy.data.actions.new(name)
    rig.animation_data_create()
    rig.animation_data.action = act
    for f in sorted(keys):
        for pb in rig.pose.bones:
            pb.rotation_euler = (0, 0, 0)
            pb.location = (0, 0, 0)
        for bname, val in keys[f].items():
            pb = rig.pose.bones[bname]
            if isinstance(val, dict):
                if "rot" in val:
                    pb.rotation_euler = tuple(R(v) for v in val["rot"])
                if "loc" in val:
                    pb.location = val["loc"]
            else:
                pb.rotation_euler = tuple(R(v) for v in val)
        for pb in rig.pose.bones:
            pb.keyframe_insert("rotation_euler", frame=f)
            pb.keyframe_insert("location", frame=f)
    track = rig.animation_data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, 0, act)
    strip.frame_end = length
    rig.animation_data.action = None
    act.use_fake_user = True
    return act

def walk(amp_leg, amp_arm, bob, lean, n=24):
    k = {}
    for i in range(5):
        f = i * n / 4
        ph = i / 4 * TAU
        sw = math.sin(ph)
        k[f] = {
            "leg.L": (-amp_leg * sw, 0, 0), "leg.R": (amp_leg * sw, 0, 0),
            "arm.L": (amp_arm * sw, 0, 0), "arm.R": (-amp_arm * sw, 0, 0),
            "hips": {"loc": (0, bob * abs(math.cos(ph)), 0)},  # loc Y du bone = haut
            "spine": (-lean, 0, 2 * sw), "head": (lean * 0.5, 0, -2 * sw),
        }
    return k

# Rappel : pour un os vertical, location locale (x, y, z) = (X monde, Z monde, -Y monde)
make_action("Idle", 48, {
    0: {"spine": (0, 0, 0), "head": (0, 0, 0), "arm.L": (0, 0, 0), "arm.R": (0, 0, 0)},
    24: {"spine": (-1.5, 0, 0), "head": (2, 0, 4), "arm.L": (-3, 0, 2), "arm.R": (-3, 0, -2), "hips": {"loc": (0, -0.003, 0)}},
    48: {"spine": (0, 0, 0), "head": (0, 0, 0), "arm.L": (0, 0, 0), "arm.R": (0, 0, 0)},
})
make_action("Walk", 24, walk(28, 30, 0.012, 2))
make_action("Run", 16, walk(45, 60, 0.03, 10, n=16))
wave = {}
for i, f in enumerate((0, 6, 12, 18, 24, 30, 36)):
    up = 0 if i in (0, 6) else 1
    w = (-1) ** i * 14
    wave[f] = {"arm.R": (-10 * up if i not in (0, 6) else 0, 0, -165 + w if i not in (0, 6) else 0),
               "hand.R": (0, 0, 0), "head": (0, 0, -8 if i not in (0, 6) else 0)}
wave[6] = {"arm.R": (-5, 0, -90)}
make_action("Wave", 36, wave)
make_action("Jump", 20, {
    0: {"hips": {"loc": (0, -0.02, 0)}, "arm.L": (10, 0, 0), "arm.R": (10, 0, 0)},
    5: {"arm.L": (-150, 0, 10), "arm.R": (-150, 0, -10), "leg.L": (-15, 0, 0), "leg.R": (10, 0, 0)},
    14: {"arm.L": (-120, 0, 10), "arm.R": (-120, 0, -10), "leg.L": (-20, 0, 0), "leg.R": (15, 0, 0)},
    20: {"hips": {"loc": (0, 0, 0)}},
})
make_action("Sit", 2, {
    0: {"leg.L": (-90, 0, 0), "leg.R": (-90, 0, 0), "arm.L": (-20, 0, 0), "arm.R": (-20, 0, 0)},
    2: {"leg.L": (-90, 0, 0), "leg.R": (-90, 0, 0), "arm.L": (-20, 0, 0), "arm.R": (-20, 0, 0)},
})

for pb in rig.pose.bones:
    pb.rotation_euler = (0, 0, 0)
    pb.location = (0, 0, 0)

# ----------------------------------------------------------------------------- export
if OUT_BLEND:
    bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
bpy.ops.export_scene.gltf(
    filepath=OUT_GLB, export_format="GLB", export_yup=True, export_apply=False,
    export_animations=True, export_animation_mode="NLA_TRACKS", export_force_sampling=True,
    export_frame_step=1, export_optimize_animation_size=True, export_def_bones=False,
    export_materials="EXPORT", export_texcoords=True, export_normals=True, use_visible=False,
)
print("EXPORTED", OUT_GLB, len(PARTS), "parts")
